import { mkdir, writeFile, readdir, copyFile, readFile } from "fs/promises";
import { existsSync, realpathSync } from "fs";
import { homedir } from "os";
import { basename, join, resolve } from "path";
import { resolveContentDir } from "../lib/content-dir";
import { writeGateScript } from "../workspace/templates";
import {
  buildManifestText,
  normalizeRepos,
  parseManifest,
  renderReposBlock,
  type Layout,
  type RepoEntry,
} from "../workspace/manifest";
import { checkFeature } from "./experimental";
import {
  type ExperimentalFeature,
  isExperimental,
  readExperimental,
  readHosts,
  writeManifestList,
} from "../workspace/experimental";
import { type Editor, detectEditor, editorHosts, writeRootFiles } from "../workspace/root-files";
import { getHost, listHosts, resolveHosts } from "../hosts/registry";
import { detectLayout, inferLayout, type Detection } from "../workspace/detect";
import { buildPlan, isNoop, renderPlan, type Plan } from "../workspace/plan";
import { cloneRepo, gitInit, hasGitDir } from "../workspace/git";
import type { HarenLocation } from "../workspace/resolve";
import { PROGRESS_VERSION } from "../workspace/progress";
import { HAREN_VERSION } from "../lib/version";
import { installPlugin, missingPlugins, restorePlugins } from "../plugins/install";
import { REGISTRY } from "../plugins/registry";

type Mode = "blueprint" | "explore" | "inherit" | "migration" | "undecided";

interface IterationConfig {
  enabled: true;
  duration: string;
  startDate: string;
  demoDay: string;
}

interface InitOptions {
  project: string;
  mode: Mode;
  language: string;
  iterations?: IterationConfig;
  editor?: Editor;
  /** Host ids; wins over `editor`. */
  hosts?: string[];
  layout?: Layout;
  repos?: Record<string, RepoEntry>;
  experimental?: ExperimentalFeature[];
  /** Runs after the framework files are copied and before the root files are written. */
  beforeRootFiles?: () => Promise<void>;
}

const MODES = ["blueprint", "explore", "inherit", "migration", "undecided"] as const;

const EDITORS = ["claude-code", "cursor", "both"] as const;
const EDITOR_DESCRIPTIONS: Record<string, string> = {
  "claude-code": "Claude Code CLI / IDE extension",
  cursor: "Cursor AI editor",
  both: "Both Claude Code and Cursor",
};

const MODE_DESCRIPTIONS: Record<string, string> = {
  blueprint: "Greenfield project with existing docs",
  explore: "Greenfield project from scratch",
  inherit: "Brownfield project with existing code",
  migration: "Rewrite of a legacy system with parity as the bar",
  undecided: "Decide later — LLM will help you choose",
};

function readLine(): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    stdin.resume();
    stdin.setEncoding("utf-8");

    const onData = (data: string) => {
      stdin.removeListener("data", onData);
      stdin.pause();
      resolve(data.toString().trim());
    };

    stdin.on("data", onData);
  });
}

async function prompt(question: string, defaultValue?: string): Promise<string> {
  const suffix = defaultValue ? ` \x1b[2m(${defaultValue})\x1b[0m` : "";
  process.stdout.write(`  \x1b[36m?\x1b[0m ${question}${suffix} `);

  const value = await readLine();
  return value || defaultValue || "";
}

export type SelectKey = "up" | "down" | "enter" | "abort";

/** Split raw terminal input into the keys a select prompt uses. Other keys are dropped. */
export function parseSelectKeys(data: string): SelectKey[] {
  const keys: SelectKey[] = [];
  for (const [token] of data.matchAll(/\x1b\[[A-D]|\x1bO[A-D]|\r\n|[\s\S]/g)) {
    if (token === "\x1b[A" || token === "\x1bOA") keys.push("up");
    else if (token === "\x1b[B" || token === "\x1bOB") keys.push("down");
    else if (token === "\r" || token === "\n" || token === "\r\n") keys.push("enter");
    else if (token === "\x03") keys.push("abort");
  }
  return keys;
}

/** Move the highlight one step. It wraps from the last option to the first and back. */
export function moveSelection(index: number, key: "up" | "down", count: number): number {
  return key === "up" ? (index - 1 + count) % count : (index + 1) % count;
}

/** Rows the lines take on screen. A line longer than the terminal wraps onto more rows. */
export function listRows(lines: string[], columns: number | undefined): number {
  const width = columns && columns > 0 ? columns : Infinity;
  return lines.reduce((rows, l) => {
    const visible = l.replace(/\x1b\[[0-9;?]*[A-Za-z]|\r/g, "").length;
    return rows + Math.max(1, Math.ceil(visible / width));
  }, 0);
}

async function promptSelect(
  question: string,
  options: readonly string[],
  descriptions: Record<string, string>,
  defaultValue: string,
): Promise<string> {
  const out = process.stdout;
  const stdin = process.stdin;
  let index = Math.max(0, options.indexOf(defaultValue));
  const line = (i: number) => {
    const opt = options[i]!;
    const marker = i === index ? "\x1b[36m>\x1b[0m" : " ";
    const label = i === index ? `\x1b[1m${opt}\x1b[0m` : opt;
    return `\r\x1b[2K    ${marker} ${label}  \x1b[2m— ${descriptions[opt]}\x1b[0m`;
  };
  const draw = () => out.write(options.map((_, i) => line(i)).join("\n"));

  out.write(`  \x1b[36m?\x1b[0m ${question} \x1b[2m(↑/↓, Enter)\x1b[0m\n\x1b[?25l`);
  draw();

  return new Promise((resolve) => {
    const finish = (abort: boolean) => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      out.write("\x1b[?25h\n");
      if (abort) process.exit(130);
      resolve(options[index]!);
    };
    const onData = (data: Buffer | string) => {
      for (const key of parseSelectKeys(data.toString())) {
        if (key === "abort") return finish(true);
        if (key === "enter") return finish(false);
        index = moveSelection(index, key, options.length);
        // Go back to the first option row and draw the list again.
        const up =
          listRows(
            options.map((_, i) => line(i)),
            out.columns,
          ) - 1;
        if (up > 0) out.write(`\x1b[${up}A`);
        draw();
      }
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

/**
 * Parse an answer to the repo picker. Enter keeps the defaults, `0` or `none`
 * selects no repos, and numbers are 1-based. Returns null for invalid input.
 */
export function parseRepoSelection(
  value: string,
  count: number,
  defaults: number[],
): number[] | null {
  const answer = value.trim().toLowerCase();
  if (!answer) return defaults;
  if (answer === "0" || answer === "none") return [];
  const picked = answer.split(",").map((s) => Number(s.trim()) - 1);
  if (!picked.every((n) => Number.isInteger(n) && n >= 0 && n < count)) return null;
  return [...new Set(picked)];
}

async function promptMultiSelect(
  question: string,
  labels: string[],
  defaults: number[],
): Promise<number[]> {
  console.log(`  \x1b[36m?\x1b[0m ${question}`);
  labels.forEach((label, i) => {
    const mark = defaults.includes(i) ? "\x1b[36m◉\x1b[0m" : "◯";
    console.log(`    ${mark} ${i + 1}. ${label}`);
  });
  process.stdout.write(
    `  \x1b[2m  numbers, comma-separated; 0 or none = no repos (enter = keep defaults):\x1b[0m `,
  );
  while (true) {
    const picked = parseRepoSelection(await readLine(), labels.length, defaults);
    if (picked) return picked;
    process.stdout.write(
      `  \x1b[31m!\x1b[0m Invalid. Use numbers 1-${labels.length}, or 0 for none: `,
    );
  }
}

async function promptConfirm(allowEdit: boolean): Promise<"yes" | "no" | "edit"> {
  const choices = allowEdit ? "(Y)es / (n)o / (e)dit selection" : "(Y)es / (n)o";
  process.stdout.write(`  \x1b[36m?\x1b[0m Apply this plan? ${choices} `);
  while (true) {
    const value = (await readLine()).toLowerCase();
    if (value === "" || value === "y" || value === "yes") return "yes";
    if (value === "n" || value === "no") return "no";
    if (allowEdit && (value === "e" || value === "edit")) return "edit";
    process.stdout.write(`  \x1b[31m!\x1b[0m Choose ${choices}: `);
  }
}

function getDirectories(iterations: boolean): string[] {
  const dirs = [
    "agents",
    "skills/research",
    "skills/discover",
    "skills/decompose",
    "skills/plan",
    "skills/implement",
    "skills/evaluate",
    "skills/read-context",
    "skills/create-artifact",
    "skills/validate-artifact",
    "skills/search-artifact",
    "skills/resolve-next-id",
    "skills/update-links",
    "skills/update-tracking",
    "skills/generate-mockup",
    "skills/visual-companion",
    "skills/ui-review",
    "skills/collect-components",
    "skills/onboard",
    "artifacts/_registry",
    "artifacts/00-baseline",
    "artifacts/01-research",
    "artifacts/02-discovery",
    "artifacts/03-modules",
    "artifacts/04-plans",
    "artifacts/05-implementation",
    "artifacts/06-evaluation",
    "events",
    "templates",
    "hooks",
  ];

  if (iterations) {
    dirs.push("artifacts/07-iterations");
  }

  return dirs;
}

async function copyRecursive(src: string, dest: string): Promise<void> {
  const entries = await readdir(src, { withFileTypes: true });
  await mkdir(dest, { recursive: true });

  for (const entry of entries) {
    const srcPath = join(src, entry.name);
    const destPath = join(dest, entry.name);

    if (entry.isDirectory()) {
      await copyRecursive(srcPath, destPath);
    } else {
      await copyFile(srcPath, destPath);
    }
  }
}

export async function scaffoldWorkspace(targetDir: string, options: InitOptions): Promise<void> {
  // Create all directories
  for (const dir of getDirectories(!!options.iterations)) {
    await mkdir(join(targetDir, dir), { recursive: true });
  }

  // Write manifest.yaml
  let manifestText = buildManifestText({
    version: HAREN_VERSION,
    layout: options.layout ?? "monorepo",
    project: options.project,
    mode: options.mode,
    language: options.language,
    repos: options.repos ?? {},
    iterations: options.iterations,
  });
  if (options.experimental?.length) {
    manifestText = writeManifestList(manifestText, "experimental", options.experimental);
  }
  const hosts = options.hosts ?? editorHosts(options.editor ?? "claude-code");
  manifestText = writeManifestList(manifestText, "hosts", hosts);
  await writeFile(join(targetDir, "manifest.yaml"), manifestText);

  // Write progress.json
  const progressData: Record<string, unknown> = {
    project: options.project,
    version: PROGRESS_VERSION,
    phase: "init",
    status: "active",
    modules: {},
    dependencies: {},
  };

  if (options.iterations) {
    progressData.currentIteration = 1;
  }

  await writeFile(join(targetDir, "progress.json"), JSON.stringify(progressData, null, 2));

  // Write FEEDBACK.md
  await writeFile(
    join(targetDir, "FEEDBACK.md"),
    `# Haren Framework Feedback

Append-only log of framework improvement suggestions captured during usage.

---
`,
  );

  // Write artifact-index.md
  await writeFile(
    join(targetDir, "artifacts", "_registry", "artifact-index.md"),
    `# Artifact Index

Master registry of all artifacts in this Haren workspace.

| ID | Type | Module | Status | Path |
|----|------|--------|--------|------|
`,
  );

  // Write events placeholder
  await writeFile(join(targetDir, "events", "events.jsonl"), "");

  // Keep agent state (team code, user id) out of the haren repo
  const gitignore = join(targetDir, ".gitignore");
  if (!existsSync(gitignore))
    await writeFile(gitignore, ".agent.json\n.agent.pid\n.plugins/\n.companion/\n");

  // Write brainstorm-gate hook script (works with both Claude Code and Cursor)
  await writeGateScript(targetDir);

  // Write skill.md entry point
  await scaffoldSkillMd(targetDir);

  // Copy content files from the package
  const contentDir = resolveContentDir();
  await copyRecursive(join(contentDir, "agents"), join(targetDir, "agents"));
  await copyRecursive(join(contentDir, "skills"), join(targetDir, "skills"));
  await copyRecursive(join(contentDir, "templates"), join(targetDir, "templates"));

  await options.beforeRootFiles?.();

  await writeRootFiles({
    workspaceDir: resolve(targetDir, ".."),
    harenDir: targetDir,
    hosts,
  });
  printGateNotes(hosts);
}

/** For hosts without a gate hook, say that the gate works only through the instructions. */
export function gateNotes(hosts: string[]): string[] {
  return hosts.flatMap((id) => {
    const host = getHost(id);
    return host?.gateNote ? [`${host.label}: ${host.gateNote}`] : [];
  });
}

function printGateNotes(hosts: string[]): void {
  for (const note of gateNotes(hosts)) console.log(`  \x1b[33m!\x1b[0m ${note}`);
}

/** Hosts from --hosts or --editor; undefined when neither was given. */
export function selectHosts(opts: InitArgs, multiHost: boolean): string[] | undefined {
  if (opts.hosts) return resolveHosts(opts.hosts, multiHost);
  if (opts.editor) return editorHosts(opts.editor);
  return undefined;
}

async function promptHosts(multiHost: boolean): Promise<string[]> {
  if (!multiHost) {
    const editor = (await promptSelect(
      "Which editors do you use?",
      EDITORS,
      EDITOR_DESCRIPTIONS,
      "claude-code",
    )) as Editor;
    return editorHosts(editor);
  }
  const hosts = listHosts();
  const picked = await promptMultiSelect(
    "Which coding agents do you use?",
    hosts.map((h) => `${h.id.padEnd(12)} ${h.label}${h.experimental ? " (experimental)" : ""}`),
    [0],
  );
  const ids = picked.map((i) => hosts[i]!.id);
  return ids.length > 0 ? ids : ["claude-code"];
}

export async function scaffoldSkillMd(targetDir: string): Promise<void> {
  await writeFile(
    join(targetDir, "skill.md"),
    `---
name: haren
description: Agentic SDLC framework — orchestrates AI agents through structured phases
---

# Haren

You are operating within the Haren agentic SDLC framework.

## On Session Start

1. Read \`manifest.yaml\` to understand the project
2. Read \`progress.json\` to understand current state
3. Read \`artifacts/_registry/artifact-index.md\` for artifact inventory
   - Run \`haren track check\`. It reports repo keys missing from \`manifest.yaml\` and artifacts missing from the index. Tell the user about each FAIL line before other work
4. **Scan \`artifacts/00-baseline/\`** for documents (PDFs, docs, markdown, etc.)
   - If docs found and mode is \`undecided\` → auto-recommend \`blueprint\` mode
   - If docs found and discovery hasn't started → suggest starting discover phase
   - If new docs added since last session → flag them and ask about re-discovery
5. **If mode is "undecided" and no baseline docs found:** Help the user choose a mode. Ask them:
   - What do you want to build? (get a brief description)
   - Do you already have documentation or specs for it?
   - Do you have an existing codebase to build on?
   Based on their answers, recommend a mode and update \`manifest.yaml\`:
   - Has docs/specs → tell them to drop docs in \`artifacts/00-baseline/\` then \`blueprint\`
   - Starting from scratch, just an idea → \`explore\`
   - Has existing code → \`inherit\`
   - Rewrite of a legacy system with parity as the bar → \`migration\`
6. Suggest next action based on current state

Visual questions follow the ui mode in manifest.yaml (\`ui.mockups\`: ask | ascii | browser | artifact). See the visual-companion skill.
Experimental features are listed in manifest.yaml \`experimental:\` (\`multi-host\`, \`multi-model\`); the installed coding agents are in \`hosts:\`.

## Available Actions

| Intent | Skill | Agent |
|--------|-------|-------|
| Design a feature | discover/ (brainstorming) | Researcher |
| Start a new project | discover/ | Researcher |
| Research a topic | research/ | Researcher |
| Extract legacy units into specs (migration) | extract/ | Researcher |
| Break into modules | decompose/ | Architect |
| Extract stories from docs | extract-stories/ | Researcher |
| Plan a module | plan/ | Planner |
| Implement a module | implement/ | Developer |
| Evaluate a module | evaluate/ | Reviewer |
| Check project status | read-context/ | — |
| Search artifacts | search-artifact/ | — |
| Release completed modules | release/ | Architect |
| Draw a UI wireframe or compare screen options | generate-mockup/ | — |
| Show mockups or options in a browser tab | visual-companion/ (\`haren companion\`) | — |
| Review a screen against UX heuristics | ui-review/ | — |
| Catalog common UI components, shared services and functions | collect-components/ | Developer |
| Update status, artifacts, events | update-tracking/ (\`haren track\`) | — |
| Onboard to the project / check the workspace | onboard/ (\`/haren-onboard\`) | — |

## How to dispatch

- User says "let's build X" or describes a new feature → discover/ skill (triggers brainstorming)
- User says "what's next?" → read \`progress.json\` → suggest action
- User says "extract <unit>" or "spec the legacy screen" (migration mode) → extract/ skill
- User says "extract stories" or "break down the PRD" or "create stories from docs" → extract-stories/ skill
- User says "let's work on {module}" → check module phase → dispatch appropriate skill
- User says "I need to research X" → research/ skill
- User says "status" or "where are we?" → read-context/ skill
- User says "start" or "init" → discover/ skill
- User asks about an artifact → search-artifact/ skill
- User says "release", "deploy" or "ship {module}" → release/ skill (plans the order; never deploys by itself)
- User runs \`/haren-onboard\`, is new to the project, or asks "is my workspace set up?" → onboard/ skill

## Phases

\`ideate\` → \`discover\` → \`research\` → \`decompose\` → \`plan\` → \`implement\` → \`evaluate\` → \`release\`. A module that is stuck is in \`blocked\`. These are also the allowed \`phase\` values in \`events/events.jsonl\`.

Module status: \`discovered → decomposed → planned → implementing → evaluating → completed → released\`.

## Tracking

Change \`progress.json\`, \`events/events.jsonl\` and \`artifacts/_registry/artifact-index.md\` only with \`haren track\` (see update-tracking/ skill). Never edit them by hand, with sed or with jq.

## Artifact Ownership

| Artifact | Owner | Location |
|----------|-------|----------|
| Spec (requirements, stories) | BA | \`artifacts/03-modules/{module}/spec.md\` |
| Module definition | Discover phase | \`artifacts/03-modules/{module}/module.md\` |
| Design (architecture) | Dev | \`artifacts/04-plans/{module}/design.md\` |
| Tasks (implementation) | Dev | \`artifacts/04-plans/{module}/[iteration-{N}/]tasks.md\` |
| Implementation checklist | Dev | \`artifacts/04-plans/{module}/[iteration-{N}/]checklist.md\` |
| Component catalog | Dev | \`artifacts/03-modules/component-catalog.md\` |

## Plan Paths

All skills that read or write plan artifacts MUST resolve paths using this convention:

**Spec path (BA-owned, always the same):**
- \`artifacts/03-modules/{module}/spec.md\` — requirements, user stories (STORY-IDs), acceptance criteria
- BA updates this file and adds a row to the Changelog table
- Devs read this but never write to it

**If \`manifest.yaml\` has \`iterations.enabled: true\`:**
- Read \`currentIteration\` from \`progress.json\`
- **Active plan path:** \`artifacts/04-plans/{module}/iteration-{N}/\` — design + tasks for current iteration
- **Master plan path:** \`artifacts/04-plans/{module}/\` — full module design
- The plan skill writes to BOTH master and active paths (it is the only skill that does this)

**If no \`iterations\` block in manifest.yaml:**
- **Active plan path:** \`artifacts/04-plans/{module}/\` — contains design.md, tasks.md, checklist.md
- **Master plan path:** (same as active)

When a skill says "read the spec", it means from \`artifacts/03-modules/{module}/spec.md\`.
When a skill says "read tasks" or "read design", it means from the **active plan path**.
When a skill says "read the master plan" or needs full module context, it means from the **master plan path**.

## Repos and Git

\`manifest.yaml\` has \`layout\` (\`monorepo\` or \`workspace\`) and a \`repos\` map. Each repo has a \`path\` relative to this haren folder (for example \`../backend\`). A repo can also have \`remote\`, \`default_branch\`, \`role\` (\`frontend\`, \`backend\`, \`e2e\` or \`other\`), \`stack\` and \`test_cmd\`.

- **Repo folder:** \`<this haren folder>/<path>\`. Run git with \`git -C <repo folder> ...\`.
- **Workspace layout:** each repo is its own git repository, and this haren folder is one more. Commit code in the code repo. Commit artifacts, session logs and \`progress.json\` in the haren repo.
- **Monorepo layout:** the repos and this haren folder share one git repository and one module branch. Commit code first, then commit the haren files (session log, \`progress.json\`, \`events/events.jsonl\`) as a second commit on the same branch. Make one code commit for all repo keys. Stage only paths outside this haren folder (for example \`git -C <repo root> add -- . ':(exclude)<haren folder>'\`, where \`<haren folder>\` is relative to the repo root). Record that one SHA under each repo key the feature changed.
- **Module repos:** the \`repos:\` keys in the module's \`module.md\` front matter. Copy them to \`progress.json\` \`modules.<module>.repos\`.
- **No repos listed:** if \`repos\` is empty, or the module's \`module.md\` lists no repos (common in the monorepo layout), use the git repository that holds this haren folder as the module's only repo, with the key \`default\`. In the workspace layout, this haren folder is its own repo and holds no code: ask the user which repo to use, and add it to \`repos\`.
- **Branch:** a module uses the branch \`feat/<module-slug>\` in every repo it touches. Record it in \`modules.<module>.branch\`.
- **lastCommit:** \`modules.<module>.lastCommit\` maps a repo key to the last commit SHA that haren recorded, for example \`{ "backend": "abc1234" }\`. It is never a plain string. The key \`default\` comes from an old progress file. In the monorepo layout, it means the repo that holds this haren folder. In the workspace layout, it means the module's first repo.
- Never push. Never create pull requests unless the user asks. Never clone repos — tell the user to run \`haren init\`.

### Dependent modules

The decompose skill records module dependencies with \`haren track depends <module> <dep>\` (for example \`haren track depends web api\`). They are stored in \`progress.json\` \`dependencies\`. If module B depends on module A:

- **A is merged:** create \`feat/<B>\` from the default branch as usual.
- **A is not merged yet:** create \`feat/<B>\` from \`feat/<A>\`. Record the base in the session log, for example "baseBranch: feat/<A>". Merge A into the default branch first. Then rebase or merge B onto the default branch, and only then merge B.
- **Monorepo layout:** both modules share one repository. When possible, merge A before you start B, so that B starts from the default branch.
- Never merge B before A.

## Rules

- Always read progress.json before taking action
- Write outside this haren folder only in the module's repos (see "Repos and Git"), only from the \`planned\` status on (implement phase) or when qa-engineer writes tests in \`$E2E\`, or when the user explicitly asks. For a user request outside the module flow (for example a hotfix), first run \`haren track override on --reason "<what the user asked>"\`, and run \`haren track override off\` when the change is done
- The code gate allows code only inside the repos of modules at \`planned\` or later. Do not edit other repos without the override
- Update progress.json after every phase transition with \`haren track status\`
- Append to FEEDBACK.md when you encounter framework friction
- Validate artifacts before phase transitions (validate-artifact/ skill)
`,
  );
}

export interface InitArgs {
  project?: string;
  mode?: Mode;
  language?: string;
  iterations?: IterationConfig;
  editor?: Editor;
  force: boolean;
  dir?: string;
  layout?: Layout;
  harenDir?: string;
  yes: boolean;
  dryRun: boolean;
  plugins: string[];
  experimental?: ExperimentalFeature[];
  hosts?: string[];
}

export function parseInitArgs(args: string[]): InitArgs {
  const out: InitArgs = {
    force: args.includes("--force"),
    yes: args.includes("--yes") || args.includes("-y"),
    dryRun: args.includes("--dry-run"),
    plugins: [],
  };
  for (let i = 0; i < args.length; i++) {
    const value = args[i + 1];
    switch (args[i]) {
      case "--project":
        out.project = value;
        i++;
        break;
      case "--language":
        out.language = value;
        i++;
        break;
      case "--dir":
        out.dir = value;
        i++;
        break;
      case "--haren-dir":
        if (value === undefined || value === "" || value.startsWith("-")) {
          throw new Error("--haren-dir needs a path");
        }
        out.harenDir = value;
        i++;
        break;
      case "--plugin":
        if (value === undefined || value === "" || value.startsWith("-")) {
          throw new Error("--plugin needs a name or source");
        }
        out.plugins.push(value);
        i++;
        break;
      case "--experimental": {
        if (value === undefined || value === "" || value.startsWith("-")) {
          throw new Error("--experimental needs a comma list, for example multi-host");
        }
        const names = value
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean);
        out.experimental = [...new Set(names.map(checkFeature))];
        i++;
        break;
      }
      case "--mode":
        if (!MODES.includes(value as Mode)) {
          throw new Error(
            `Invalid mode: ${value}. Must be blueprint, explore, inherit, migration, or undecided.`,
          );
        }
        out.mode = value as Mode;
        i++;
        break;
      case "--hosts":
        if (value === undefined || value === "" || value.startsWith("-")) {
          throw new Error("--hosts needs a comma list, for example claude-code,codex");
        }
        out.hosts = value
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean);
        if (out.hosts.length === 0) throw new Error("--hosts needs at least one host");
        for (const id of out.hosts) resolveHosts([id], true);
        i++;
        break;
      case "--editor":
        if (value !== "claude-code" && value !== "cursor" && value !== "both") {
          throw new Error(`Invalid editor: ${value}. Must be claude-code, cursor, or both.`);
        }
        out.editor = value;
        i++;
        break;
      case "--layout":
        if (value !== "monorepo" && value !== "workspace") {
          throw new Error(`Invalid layout: ${value}. Must be monorepo or workspace.`);
        }
        out.layout = value;
        i++;
        break;
      case "--iterations":
        out.iterations = {
          enabled: true,
          duration: "2 weeks",
          startDate: new Date().toISOString().split("T")[0],
          demoDay: "Friday",
        };
        break;
      case "--duration":
        if (out.iterations) out.iterations.duration = value;
        i++;
        break;
      case "--start-date":
        if (out.iterations) out.iterations.startDate = value;
        i++;
        break;
      case "--demo-day":
        if (out.iterations) out.iterations.demoDay = value;
        i++;
        break;
    }
  }
  if (out.editor && out.hosts) throw new Error("Use --editor or --hosts, not both.");
  return out;
}

export async function applyClones(plan: Plan, rootDir: string): Promise<string[]> {
  const failed: string[] = [];
  for (const item of plan.items) {
    if (item.action !== "clone" || !item.remote) continue;
    console.log(`  \x1b[36m↓\x1b[0m Cloning ${item.path} ...`);
    const result = await cloneRepo(item.remote, join(rootDir, item.path));
    if (!result.ok) {
      console.error(`  \x1b[31m✗\x1b[0m ${item.path}: ${result.stderr.split("\n").pop()}`);
      failed.push(item.path);
    }
  }
  return failed;
}

function canPrompt(opts: InitArgs): boolean {
  return !opts.yes && process.stdin.isTTY === true;
}

async function setupPlugins(
  opts: InitArgs,
  workspaceDir: string,
  harenDir: string,
  project: string,
): Promise<void> {
  let refs = opts.plugins;
  if (refs.length === 0 && canPrompt(opts) && REGISTRY.length > 0) {
    const picked = await promptMultiSelect(
      "Install plugins?",
      REGISTRY.map((e) => `${e.name.padEnd(12)} ${e.description}`),
      [],
    );
    refs = picked.map((i) => REGISTRY[i].name);
  }
  for (const ref of refs) {
    try {
      await installPlugin(ref, {
        workspaceDir,
        harenDir,
        project,
        io: {
          confirm: async (q) => {
            console.log(`  ${q}`);
            return opts.yes || (canPrompt(opts) && (await promptConfirm(false)) === "yes");
          },
          log: (l) => console.log(`  ${l}`),
        },
      });
    } catch (err) {
      console.error(`  \x1b[31m✗\x1b[0m plugin ${ref}: ${(err as Error).message}`);
    }
  }
}

/** Install plugins listed in plugins.json whose .plugins/<name>/ folder is missing. */
async function restoreMissing(
  opts: InitArgs,
  location: HarenLocation,
  project: string,
): Promise<void> {
  await restorePlugins(
    {
      workspaceDir: location.workspaceDir,
      harenDir: location.harenDir,
      project,
      io: {
        confirm: async (q) => {
          console.log(`  ${q}`);
          return opts.yes || (canPrompt(opts) && (await promptConfirm(false)) === "yes");
        },
        log: (l) => console.log(`  ${l}`),
      },
    },
    {
      warn: (l) => console.warn(`  \x1b[33m!\x1b[0m ${l}`),
      error: (l) => console.error(`  \x1b[31m✗\x1b[0m ${l}`),
    },
  );
}

async function confirmOrExit(opts: InitArgs, allowEdit: boolean): Promise<"yes" | "no" | "edit"> {
  if (opts.yes) return "yes";
  if (!process.stdin.isTTY) {
    console.error("  No terminal to confirm the plan. Re-run with --yes to apply.");
    process.exit(1);
  }
  return promptConfirm(allowEdit);
}

function printNextSteps(): void {
  console.log("");
  console.log(
    "  \x1b[36mNext:\x1b[0m open the workspace root in your editor and run \x1b[1m/haren-onboard\x1b[0m.",
  );
  console.log("");
}

function printBanner(): void {
  console.log("");
  console.log(
    "\x1b[36m" +
      `
            ╱\\
           ╱  \\
          ╱ ◆  \\
         ╱ ╱  ╲ \\
        ╱ ╱    ╲ \\
       ╱══╧════╧══\\
          ║    ║
          ║    ║
     ██╗  ║██╗ ║█████╗ ██████╗ ███████╗███╗   ██╗
     ██║  ║██║ ║██╔══██╗██╔══██╗██╔════╝████╗  ██║
     █████║██║ ║███████║██████╔╝█████╗  ██╔██╗ ██║
     ██╔══║██║ ║██╔══██║██╔══██╗██╔══╝  ██║╚██╗██║
     ██║  ║██║ ║██║  ██║██║  ██║███████╗██║ ╚████║
     ╚═╝  ╚══╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═══╝
  ` +
      "\x1b[0m",
  );
  console.log(`\x1b[2m     Agentic SDLC Framework v${HAREN_VERSION}\x1b[0m`);
  console.log("");
}

async function promptIterations(): Promise<IterationConfig | undefined> {
  const enable = await promptSelect(
    "Enable iteration planning?",
    ["no", "yes"] as const,
    {
      no: "flat planning, one pass per module",
      yes: "iteration-based planning with scoped deliverables",
    },
    "no",
  );
  if (enable !== "yes") return undefined;
  const duration = await prompt("Iteration duration:", "2 weeks");
  const today = new Date().toISOString().split("T")[0];
  const startDate = await prompt("Start date:", today);
  const demoDay = await prompt("Demo day:", "Friday");
  return { enabled: true, duration, startDate, demoDay };
}

async function runSetup(location: HarenLocation, opts: InitArgs): Promise<void> {
  if (location.legacy) {
    console.log(`  Found a haren folder without a version marker: ${location.harenDir}`);
    console.log("  Run 'haren upgrade' to migrate it.");
    return;
  }
  const manifestPath = join(location.harenDir, "manifest.yaml");
  const manifestText = await readFile(manifestPath, "utf-8");
  const manifest = parseManifest(manifestText);
  const layout: Layout = manifest.layout ?? "workspace";
  // Manifest changes (experimental, hosts) are written only after the plan is confirmed.
  const knownExp = readExperimental(manifest).known;
  const mergedExp = [...new Set([...knownExp, ...(opts.experimental ?? [])])];
  if (mergedExp.length !== knownExp.length) manifest.experimental = mergedExp;
  const multiHost = isExperimental(manifest, "multi-host");
  const saved = readHosts(manifest);
  const detected = detectEditor(location.workspaceDir);
  const hosts =
    selectHosts(opts, multiHost) ??
    (saved ? resolveHosts(saved, multiHost) : undefined) ??
    (detected ? editorHosts(detected) : undefined) ??
    (canPrompt(opts) ? await promptHosts(multiHost) : ["claude-code"]);
  const saveManifest = async () => {
    let text = manifestText;
    if (mergedExp.length !== knownExp.length) {
      text = writeManifestList(text, "experimental", mergedExp);
    }
    if ((saved ?? []).join(",") !== hosts.join(",")) text = writeManifestList(text, "hosts", hosts);
    if (text !== manifestText) await writeFile(manifestPath, text);
  };

  const plan = await buildPlan({
    rootDir: location.workspaceDir,
    harenDir: location.harenDir,
    layout,
    createHaren: false,
    repos: normalizeRepos(manifest.repos),
    hosts,
  });
  console.log(`  Found haren folder: ${location.harenDir}`);
  const missing = await missingPlugins(location.harenDir);
  if (isNoop(plan) && opts.plugins.length === 0) {
    if (missing.length === 0) {
      if (!opts.dryRun) await saveManifest();
      console.log("  Already set up. Run 'haren upgrade' to update framework files.");
      return;
    }
    if (opts.dryRun) {
      console.log(`  Plugins to restore: ${missing.join(", ")}`);
      return;
    }
    await saveManifest();
    await restoreMissing(opts, location, manifest.project ?? "");
    await writeRootFiles({
      workspaceDir: location.workspaceDir,
      harenDir: location.harenDir,
      hosts,
    });
    return;
  }
  console.log("");
  console.log(renderPlan(plan));
  console.log("");
  if (opts.dryRun) return;
  if ((await confirmOrExit(opts, false)) === "no") return;

  await saveManifest();
  const failed = await applyClones(plan, location.workspaceDir);
  await restoreMissing(opts, location, manifest.project ?? "");
  await setupPlugins(opts, location.workspaceDir, location.harenDir, manifest.project ?? "");
  await writeRootFiles({
    workspaceDir: location.workspaceDir,
    harenDir: location.harenDir,
    hosts,
  });
  printGateNotes(hosts);
  printNextSteps();
  if (failed.length > 0) {
    console.error(
      `  ${failed.length} repo(s) failed to clone: ${failed.join(", ")}. Run 'haren init' again to retry.`,
    );
    process.exit(1);
  }
}

function manifestIterations(
  manifest: ReturnType<typeof parseManifest>,
): IterationConfig | undefined {
  const it = manifest.iterations as Record<string, unknown> | null | undefined;
  if (!it || typeof it !== "object" || it.enabled !== true) return undefined;
  const text = (v: unknown, fallback: string) =>
    typeof v === "string" && v ? v : v instanceof Date ? v.toISOString().split("T")[0] : fallback;
  return {
    enabled: true,
    duration: text(it.duration, "2 weeks"),
    startDate: text(it.start_date, new Date().toISOString().split("T")[0]),
    demoDay: text(it.demo_day, "Friday"),
  };
}

function realPath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

export async function init(args: string[]): Promise<void> {
  let opts: InitArgs;
  try {
    opts = parseInitArgs(args);
  } catch (err) {
    console.error(`  ${(err as Error).message}`);
    process.exit(1);
  }

  const cwdRoot = resolve(
    opts.dir?.replace(/^~(?=$|\/)/, process.env.HOME ?? "~") ?? process.cwd(),
  );
  // The folder is created only when the plan is applied (mkdir harenDir below).

  // Pressing Enter in the installer from ~ would scaffold the home folder:
  // ~/CLAUDE.md, a hook in the global ~/.claude/settings.json, every repo under ~.
  if (!opts.force && realPath(cwdRoot) === realPath(homedir())) {
    console.error(
      "  Refusing to set up haren in your home folder. Choose a project folder, for example ~/my-project (or pass --force).",
    );
    process.exit(1);
  }

  printBanner();

  // --haren-dir selects an existing folder only when it already has a manifest;
  // otherwise it is the name of the folder to create.
  const explicitHarenDir =
    opts.harenDir && existsSync(join(cwdRoot, opts.harenDir, "manifest.yaml"))
      ? opts.harenDir
      : undefined;

  let detection: Detection;
  try {
    detection = await detectLayout(cwdRoot, { harenDir: explicitHarenDir, env: process.env });
  } catch (err) {
    console.error(`  ${(err as Error).message}`);
    process.exit(1);
  }

  if (detection.kind === "existing" && !opts.force) {
    await runSetup(detection.location!, opts);
    return;
  }

  // --force on an existing haren folder re-scaffolds it in place: it keeps the
  // folder, the layout, and the tracked repos from its manifest.
  let existingManifest: ReturnType<typeof parseManifest> | undefined;
  let existingRepos: Record<string, RepoEntry> | undefined;
  let existingLayout: Layout | undefined;
  if (detection.kind === "existing" && detection.location) {
    const loc = detection.location;
    existingManifest = parseManifest(await readFile(join(loc.harenDir, "manifest.yaml"), "utf-8"));
    existingRepos = normalizeRepos(existingManifest.repos);
    existingLayout =
      existingManifest.layout ?? (await inferLayout(loc.workspaceDir)).layout ?? "workspace";
  }

  const existingLoc = detection.kind === "existing" ? detection.location : null;
  // From a subfolder (for example the haren folder itself), work on the
  // workspace root that holds the existing haren folder.
  const rootDir = existingLoc ? existingLoc.workspaceDir : cwdRoot;
  const interactive = canPrompt(opts);
  const layout: Layout =
    opts.layout ??
    existingLayout ??
    (detection.kind === "monorepo"
      ? "monorepo"
      : detection.kind === "workspace-new"
        ? "workspace"
        : interactive
          ? ((await promptSelect(
              "Layout:",
              ["workspace", "monorepo"] as const,
              {
                workspace: "several git repos side by side; haren is its own repo",
                monorepo: "one git repo; haren is a folder inside it",
              },
              "workspace",
            )) as Layout)
          : "workspace");
  console.log(
    `  Layout detected: ${layout === "monorepo" ? "monorepo (inside a git repo)" : "multi-repo workspace (no .git at root)"}`,
  );
  console.log("");

  const harenDirName =
    opts.harenDir ??
    (existingLoc
      ? basename(existingLoc.harenDir)
      : interactive
        ? await prompt("haren folder name:", "haren")
        : "haren");
  const harenDir =
    existingLoc && !opts.harenDir ? existingLoc.harenDir : join(rootDir, harenDirName);

  const children = (existingRepos ? [] : detection.childRepos).filter(
    (r) => r.name !== harenDirName,
  );
  const defaults = children.flatMap((r, i) => (r.remote ? [i] : []));
  let selected = defaults;

  const project =
    opts.project ??
    existingManifest?.project ??
    (interactive ? await prompt("Project name:", basename(rootDir)) : basename(rootDir));
  const existingMode = MODES.find((m) => m === existingManifest?.mode);
  const mode =
    opts.mode ??
    existingMode ??
    (interactive
      ? ((await promptSelect("Mode:", MODES, MODE_DESCRIPTIONS, "undecided")) as Mode)
      : "undecided");
  const language =
    opts.language ??
    existingManifest?.language ??
    (interactive ? await prompt("Preferred language:", "English") : "English");
  // --force on an existing folder keeps its iterations and editor: no prompts.
  const iterations =
    opts.iterations ??
    (existingManifest
      ? manifestIterations(existingManifest)
      : interactive
        ? await promptIterations()
        : undefined);
  const multiHost =
    (opts.experimental ?? []).includes("multi-host") ||
    (existingManifest ? isExperimental(existingManifest, "multi-host") : false);
  let hosts: string[];
  try {
    const saved = existingManifest ? readHosts(existingManifest) : undefined;
    hosts =
      selectHosts(opts, multiHost) ??
      (saved ? resolveHosts(saved, multiHost) : undefined) ??
      (existingLoc
        ? editorHosts(detectEditor(existingLoc.workspaceDir) ?? "claude-code")
        : undefined) ??
      (interactive ? await promptHosts(multiHost) : ["claude-code"]);
  } catch (err) {
    console.error(`  ${(err as Error).message}`);
    process.exit(1);
  }

  while (true) {
    if (layout === "workspace" && children.length > 0 && interactive) {
      selected = await promptMultiSelect(
        "Select code repos to track:",
        children.map((r) => `${r.name.padEnd(12)} ${r.remote ?? "(no remote)"}`),
        selected,
      );
    }
    const repos: Record<string, RepoEntry> = { ...existingRepos };
    for (const i of selected) {
      const child = children[i];
      repos[child.name] = child.remote
        ? { path: `../${child.name}`, remote: child.remote }
        : { path: `../${child.name}` };
    }

    const plan = await buildPlan({
      rootDir,
      harenDir,
      layout,
      createHaren: true,
      repos,
      hosts,
      manifestPreview: `layout: ${layout}\n${renderReposBlock(repos)}`,
    });
    console.log("");
    console.log(renderPlan(plan));
    console.log("");
    if (opts.dryRun) return;

    const answer = await confirmOrExit(opts, layout === "workspace" && children.length > 0);
    if (answer === "no") return;
    if (answer === "edit") continue;

    // --force on an existing workspace: clone tracked repos that are missing.
    const failed = layout === "workspace" ? await applyClones(plan, rootDir) : [];
    await mkdir(harenDir, { recursive: true });
    await scaffoldWorkspace(harenDir, {
      project,
      mode,
      language,
      iterations,
      hosts,
      layout,
      repos,
      experimental: [
        ...new Set([
          ...(existingManifest ? readExperimental(existingManifest).known : []),
          ...(opts.experimental ?? []),
        ]),
      ],
      beforeRootFiles: () => setupPlugins(opts, rootDir, harenDir, project),
    });
    if (layout === "workspace" && !hasGitDir(harenDir)) {
      const result = await gitInit(harenDir);
      if (!result.ok) {
        console.error(`  git init failed in ${harenDir}: ${result.stderr}`);
        process.exit(1);
      }
    }
    console.log(`  \x1b[32m✓\x1b[0m Created ${harenDirName}/ (${layout})`);
    printNextSteps();
    if (failed.length > 0) {
      console.error(
        `  ${failed.length} repo(s) failed to clone: ${failed.join(", ")}. Run 'haren init' again to retry.`,
      );
      process.exit(1);
    }
    return;
  }
}
