/**
 * Templates for files haren generates. `{{harenDir}}` is the haren folder
 * path relative to the workspace root (for example `haren` or `haren-rules`).
 */
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";

export const HAREN_DIR_TOKEN = "{{harenDir}}";

export function renderTemplate(template: string, harenDirName: string): string {
  return template.replaceAll(HAREN_DIR_TOKEN, harenDirName);
}

/** The gate hook command. `host` is passed only for hosts after 1.7.0 (claude-code and cursor keep the old form). */
export function gateCommand(harenDirName: string, host?: string): string {
  return `bun ${harenDirName}/hooks/brainstorm-gate.ts${host ? ` --host ${host}` : ""}`;
}

/**
 * The Claude Code gate command. Claude Code runs hooks in the shell's current folder, which
 * can be a repo below the workspace: $CLAUDE_PROJECT_DIR makes the path absolute.
 */
export function claudeGateCommand(harenDirName: string): string {
  return `bun "$CLAUDE_PROJECT_DIR/${harenDirName}/hooks/brainstorm-gate.ts"`;
}

export const editorConfigTemplate = `## Haren Framework

This workspace uses the Haren agentic SDLC framework.

**On every session start, you MUST:**
1. Read \`{{harenDir}}/skill.md\` — this is your operating manual
2. Follow its instructions for session orientation
3. Read \`{{harenDir}}/manifest.yaml\` and \`{{harenDir}}/progress.json\` before taking any action

All project documentation, specs, plans, and artifacts are managed inside \`{{harenDir}}/\`.
Write outside \`{{harenDir}}/\` only in the module's repos (see "Repos and Git" in \`{{harenDir}}/skill.md\`), only from the \`planned\` status on (implement phase) or when qa-engineer writes tests in \`$E2E\`. For a change the user explicitly asks for, use the gate override (see below).

## Brainstorming Gate

Before writing ANY code outside \`{{harenDir}}/\`:
1. Read \`{{harenDir}}/progress.json\` and \`{{harenDir}}/manifest.yaml\`
2. Write code only inside the repos of a module with status \`planned\`, \`implementing\`, \`evaluating\`, \`completed\`, or \`released\` (the module's \`repos\` keys in progress.json)
3. \`discovered\` and \`decomposed\` do NOT allow code. If no module is at \`planned\` or later, STOP and tell the user to run the plan phase.
4. Exception: the user explicitly asks for a change (for example a hotfix). Run \`haren track override on --reason "<what the user asked>"\`, make the change, then run \`haren track override off\`.

Design specs are written to Haren artifact folders, NOT to docs/superpowers/specs/.
`;

export const cursorRuleTemplate = `---
description: Haren agentic SDLC framework - project workflow and artifact management
globs:
  - {{harenDir}}/**
  - .cursorrules
alwaysApply: true
---

# Haren Framework — MANDATORY RULES

## RULE #1: NEVER WRITE WITHOUT ASKING (highest priority)

**You MUST ask the user questions and get answers BEFORE writing ANY artifact or code.**

This applies to ALL phases — planning, designing, implementing, everything.

**The process is ALWAYS:**
1. Read existing artifacts (spec.md, module.md, context-brief.md, architecture.md)
2. Identify unresolved decisions
3. **ASK the user one question at a time — present 2-3 options with trade-offs**
4. **WAIT for the user's answer**
5. Repeat until ALL decisions are resolved
6. **ONLY THEN write files**

**NEVER do this:**
- Write artifacts first, then say "let me know if you want changes" — WRONG
- Make assumptions about technical decisions — WRONG
- Dump all questions at once — WRONG, ask ONE at a time
- Skip asking because you think the answer is obvious — WRONG

**If you are about to call the write/edit tool and you have not asked the user any questions yet in this conversation, STOP. You are violating this rule.**

---

## RULE #2: Code Gate — code only in the repos of a \`planned\` module

**BEFORE writing ANY file outside \`{{harenDir}}/\`, read \`{{harenDir}}/progress.json\` and \`{{harenDir}}/manifest.yaml\`:**

1. Write code only inside the repos of a module with status \`planned\`, \`implementing\`, \`evaluating\`, \`completed\`, or \`released\`
2. \`discovered\` and \`decomposed\` do NOT allow code. Discovery docs and specs are NOT sufficient.
3. **If no such module owns the file → STOP. DO NOT WRITE CODE.**

**When blocked, respond ONLY with:**
- No modules: "No modules found. Run the discover phase first."
- No planned modules: "No module has reached 'planned' status yet. Run the plan phase first."

**Only exception:** the user explicitly asks for the change (for example a hotfix). Run \`haren track override on --reason "<what the user asked>"\`, make the change, then run \`haren track override off\`.

---

## On Every Session Start

1. Read \`{{harenDir}}/skill.md\` — this is your operating manual
2. Follow its instructions for session orientation
3. Read \`{{harenDir}}/manifest.yaml\` and \`{{harenDir}}/progress.json\` before taking any action

All project documentation, specs, plans, and artifacts are managed inside \`{{harenDir}}/\`.
Write outside \`{{harenDir}}/\` only in the module's repos (see "Repos and Git" in \`{{harenDir}}/skill.md\`), only from the \`planned\` status on (implement phase) or when qa-engineer writes tests in \`$E2E\`. For a change the user explicitly asks for, use the gate override (see below).

## Phase Progression (MANDATORY)

Modules MUST progress through phases in order. You CANNOT skip phases.

\`\`\`
discovered → decomposed → planned → implementing → evaluating → completed → released
\`\`\`

**Before taking ANY action on a module, read \`{{harenDir}}/progress.json\` and check the module's current status. Then follow the dispatch rules in \`{{harenDir}}/skill.md\`.**

Key dispatch rules:
- Module at \`decomposed\` → user says "plan" → you MUST run the \`plan/\` skill first (read \`{{harenDir}}/skills/plan/SKILL.md\`)
- Module at \`discovered\` or no module → user says "plan" or "build" → you MUST run \`discover/\` skill first (brainstorming)
- Module at \`planned\` → user says "implement" or "build" → proceed with implementation
- **You CANNOT jump from \`decomposed\` directly to \`implementing\`**
- **You CANNOT skip brainstorming/discovery for new features**

## Rules

- Always read progress.json before taking action
- Write outside \`{{harenDir}}/\` only in the module's repos (see "Repos and Git" in \`{{harenDir}}/skill.md\`), only from the \`planned\` status on (implement phase) or when qa-engineer writes tests in \`$E2E\`. For a change the user explicitly asks for, use the gate override (see below).
- Update progress.json after every phase transition
- Append to FEEDBACK.md when you encounter framework friction
`;

export const GATE_SCRIPT_PATH = "hooks/brainstorm-gate.ts";

/** Writes (or refreshes) the brainstorm gate hook in <harenDir>/hooks/. */
export async function writeGateScript(harenDir: string): Promise<void> {
  await mkdir(join(harenDir, "hooks"), { recursive: true });
  await writeFile(join(harenDir, GATE_SCRIPT_PATH), brainstormGateScript);
}

export const brainstormGateScript = `/**
 * Brainstorm Gate Hook
 * Blocks Edit/Write tool use outside the haren folder unless a module that
 * owns the target repo has reached 'planned' status (or later).
 * For shell commands (Bash) it only blocks writes into readOnly repos (best effort).
 *
 * Override (for a fix the user asked for): HAREN_GATE=off, or
 * progress.json "gateOverride": { "reason": "...", "until": "<ISO>" }
 * (set it with: haren track override on --reason "...").
 *
 * Works with both Claude Code and Cursor:
 * - Exit 0 = allow
 * - Exit 2 = block
 * - Other exit codes = hook failure, action proceeds (fail-open)
 */

import { existsSync, realpathSync } from "fs";
import { basename, dirname, join, resolve, sep } from "path";

// The hook lives in <harenDir>/hooks/, so the haren folder is one level up.
// This works for any folder name. Use the real path so symlinks compare equal.
const harenDir = realpathSync(resolve(import.meta.dir, ".."));
const workspaceDir = dirname(harenDir);

const IMPLEMENTABLE = ["planned", "implementing", "evaluating", "completed", "released"];
const OVERRIDE_HINT =
  "If the user explicitly asked for this change, run \`haren track override on --reason \\"...\\"\` (or set HAREN_GATE=off) and try again.";

// Editors send logical paths that can go through symlinks. Resolve the nearest
// existing ancestor to its real path, then add back the missing segments.
function realTarget(abs: string): string {
  const rest: string[] = [];
  let dir = abs;
  while (!existsSync(dir) && dirname(dir) !== dir) {
    rest.unshift(basename(dir));
    dir = dirname(dir);
  }
  try {
    return join(realpathSync(dir), ...rest);
  } catch {
    return abs;
  }
}

function inside(path: string, root: string): boolean {
  return path === root || path.startsWith(root.endsWith(sep) ? root : root + sep);
}

// haren exec with worktreeDir: sibling puts the worktree at <repo-parent>/<repo>-wt-<module>-<task>.
function insideRepo(path: string, root: string): boolean {
  if (inside(path, root)) return true;
  const prefix = join(dirname(root), basename(root) + "-wt-");
  if (!path.startsWith(prefix)) return false;
  const name = path.slice(prefix.length).split(sep)[0];
  return !!name;
}

// apply_patch can touch several files: each target is checked, and allow()
// moves on to the next target until the last one.
class AllowNext extends Error {}
let deferAllow = false;

function allow(): never {
  if (deferAllow) throw new AllowNext();
  // Claude-protocol hosts named by --host parse stdout JSON against their own schema: print nothing.
  if (quietHost) process.exit(0);
  console.log(JSON.stringify({
    allow: true,           // Claude Code
    permission: "allow",   // Cursor
  }));
  process.exit(0);
}

// Set by readInput(). "unknown" writes both the Claude and the Cursor denial.
let source: "claude" | "cursor" | "unknown" = "unknown";

// --host <id> in the hook command names the host exactly. Hosts with a
// Claude-style hook API (exit 2 + stderr) use the Claude output path.
const CLAUDE_STYLE_HOSTS = ["claude-code", "codex", "qwen-code"];
// codex and qwen-code: allow = exit 0 with no stdout, deny = exit 2 with stderr only.
const QUIET_HOSTS = ["codex", "qwen-code"];
const quietHost = (() => {
  const i = process.argv.indexOf("--host");
  return i >= 0 && QUIET_HOSTS.includes(process.argv[i + 1] ?? "");
})();

function hostArg(): typeof source | null {
  const i = process.argv.indexOf("--host");
  const id = i >= 0 ? process.argv[i + 1] : undefined;
  if (!id) return null;
  if (CLAUDE_STYLE_HOSTS.includes(id)) return "claude";
  if (id === "cursor") return "cursor";
  return null; // unknown value: fall back to the guess
}

// Qwen Code tool names: run_shell_command is a shell call; edit and write_file write a file.
const SHELL_TOOLS = ["Bash", "run_shell_command"];

// Codex apply_patch sends the patch text; its file headers (and Move to lines) name the targets.
// Unreadable patch text gives no target: the normal gate path runs (no silent allow).
function patchTargets(raw: unknown): string[] {
  // The patch text can come as a string or as an argv array (["apply_patch", "<patch>"]).
  const patch = Array.isArray(raw) ? raw.filter((x) => typeof x === "string").join("\\n") : raw;
  if (typeof patch !== "string") return [];
  const out: string[] = [];
  for (const m of patch.matchAll(/^[ \\t]*\\*\\*\\* (?:(?:Add|Update|Delete) File|Move to): (.+?)\\r?$/gm)) out.push(m[1].trim());
  return out;
}

// Claude Code sends hook_event_name "PreToolUse" with session_id and transcript_path.
// Cursor sends its own hook_event_name values (beforeShellExecution, preToolUse, ...).
function detectSource(input: any): typeof source {
  const event = input?.hook_event_name;
  if (event === "PreToolUse") return "claude";
  if (typeof event === "string" && event) return "cursor";
  if (typeof input?.session_id === "string" && typeof input?.transcript_path === "string") return "claude";
  return "unknown";
}

function deny(message: string): never {
  if (source !== "cursor") {
    // Claude Code reads stderr on exit 2 and shows it to the model.
    console.error(message);
  }
  if (source !== "claude") {
    console.log(JSON.stringify({
      permission: "deny",        // Cursor
      user_message: message,     // Cursor — shown in UI
      agent_message: message,    // Cursor — sent to model
    }));
  }
  process.exit(2);
}

interface Repo { path: string; role?: string; readOnly?: boolean }

// Same rules as the CLI: repos is a map key -> {path} | key -> string, or an array.
function normalizeRepos(repos: unknown): Record<string, Repo> {
  const out: Record<string, Repo> = {};
  if (Array.isArray(repos)) {
    for (const item of repos) {
      const path = typeof item === "string" ? item : item?.path;
      if (typeof path === "string" && path) out[basename(path)] = { path, role: item?.role, readOnly: item?.readOnly === true };
    }
  } else if (repos && typeof repos === "object") {
    for (const [key, value] of Object.entries(repos as Record<string, any>)) {
      if (typeof value === "string") out[key] = { path: value };
      else if (value && typeof value === "object" && typeof value.path === "string") {
        out[key] = { path: value.path, role: value.role, readOnly: value.readOnly === true };
      }
    }
  }
  return out;
}

const BROKEN_MANIFEST_MESSAGE =
  "manifest.yaml does not parse and declares a readOnly repo. Fix manifest.yaml first.";

// brokenReadOnly: the manifest does not parse but its text declares a readOnly repo.
// Then writes outside the haren folder are blocked (fail-closed). Otherwise fail-open.
async function readManifest(): Promise<{ repos: Record<string, Repo>; brokenReadOnly: boolean }> {
  const file = Bun.file(join(harenDir, "manifest.yaml"));
  let text = "";
  try {
    if (!(await file.exists())) return { repos: {}, brokenReadOnly: false };
    text = await file.text();
    const data: any = Bun.YAML.parse(text);
    return { repos: normalizeRepos(data?.repos), brokenReadOnly: false };
  } catch {
    return { repos: {}, brokenReadOnly: /readOnly\\s*:\\s*true/.test(text) };
  }
}

async function readRepos(): Promise<Record<string, Repo>> {
  return (await readManifest()).repos;
}

function realRoot(path: string): string {
  return realTarget(resolve(harenDir, path));
}

function overrideActive(progress: any): boolean {
  if (process.env.HAREN_GATE === "off") return true;
  const o = progress?.gateOverride;
  if (!o || typeof o !== "object" || typeof o.reason !== "string") return false;
  if (o.until === undefined || o.until === null || o.until === "") return true;
  const until = Date.parse(o.until);
  return !Number.isNaN(until) && until > Date.now();
}

// --- Shell commands (Bash tool, Cursor beforeShellExecution) ---
// Best effort: only the readOnly repo check applies to shell commands. It looks
// for a write signal that touches a readOnly repo. A shell can always hide a write,
// so keep the legacy repo read-only at the filesystem or git level too.

const GIT_WRITES = ["commit", "add", "rm", "mv", "checkout", "reset", "apply", "am", "stash", "clean", "restore"];
const PKG_MANAGERS = ["npm", "bun", "pnpm", "yarn"];
const PLAIN_WRITERS = ["rm", "rmdir", "mv", "touch", "mkdir", "chmod", "chown", "ln", "truncate", "tee"];

interface Segment { words: string[]; redirects: string[] }

// Splits a command into segments (&&, ||, ;, |, &, newline) with quote awareness.
// Quotes are removed from words. Redirect targets (> f, >> f, 2> f) go to redirects;
// fd duplications (>&2, 2>&1) are dropped.
function parseShell(command: string): Segment[] {
  const segments: Segment[] = [];
  let seg: Segment = { words: [], redirects: [] };
  let word = "";
  let hasWord = false;
  let quote = "";
  let redirectNext = false;
  const endWord = () => {
    if (hasWord) {
      if (redirectNext) seg.redirects.push(word);
      else seg.words.push(word);
      redirectNext = false;
    }
    word = "";
    hasWord = false;
  };
  const endSegment = () => {
    endWord();
    redirectNext = false;
    if (seg.words.length || seg.redirects.length) segments.push(seg);
    seg = { words: [], redirects: [] };
  };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) {
      if (c === quote) quote = "";
      else word += c;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      hasWord = true;
      continue;
    }
    if (c === "\\\\" && i + 1 < command.length) {
      word += command[++i];
      hasWord = true;
      continue;
    }
    if (c === ";" || c === "\\n" || c === "|" || c === "&") {
      if (c === "&" && command[i - 1] === ">") continue;
      if ((c === "|" || c === "&") && command[i + 1] === c) i++;
      endSegment();
      continue;
    }
    if (c === ">") {
      if (/^\\d+$/.test(word)) {
        word = "";
        hasWord = false;
      } else endWord();
      if (command[i + 1] === ">") i++;
      if (command[i + 1] === "&") {
        // fd duplication: skip the fd target.
        i++;
        while (i + 1 < command.length && /[\\w-]/.test(command[i + 1])) i++;
        continue;
      }
      redirectNext = true;
      continue;
    }
    if (c === " " || c === "\\t" || c === "<") {
      endWord();
      continue;
    }
    word += c;
    hasWord = true;
  }
  endSegment();
  return segments;
}

// A token refers to a root only when it resolves (relative to cwd) into the root
// (or a sibling exec worktree of it) and not into an excluded folder.
function makeRefersTo(roots: string[], exclude: string[] = []) {
  return (token: string, cwd: string): boolean => {
    if (!token || token.startsWith("-")) return false;
    const abs = realTarget(resolve(cwd, token));
    if (exclude.some((dir) => inside(abs, dir))) return false;
    return roots.some((root) => insideRepo(abs, root));
  };
}

// Drops git commit message values (-m/--message/-F/--file and their = forms).
// -C/-c <commit> (reuse the message of a commit) take a commit, not a path.
function gitPathArgs(sub: string, args: string[]): string[] {
  if (sub !== "commit") return args;
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "-m" || a === "--message" || a === "-F" || a === "--file" || a === "-C" || a === "-c") i++;
    else if (/^(-m|-F)./.test(a) || /^--(message|file)=/.test(a)) continue;
    else out.push(a);
  }
  return out;
}

/** True when the command looks like it writes into one of the roots. */
function shellWritesTo(command: string, startCwd: string, roots: string[], exclude: string[] = []): boolean {
  const refersTo = makeRefersTo(roots, exclude);
  let cwd = startCwd;
  let cwdInRoot = refersTo(cwd, cwd);
  for (const segment of parseShell(command)) {
    if (segment.redirects.some((target) => refersTo(target, cwd))) return true;
    let words = segment.words;
    while (words.length && (/^\\w+=/.test(words[0]) || words[0] === "sudo" || words[0] === "env")) words = words.slice(1);
    if (!words.length) continue;
    const [cmd, ...args] = words;
    const name = basename(cmd);
    const anyArg = () => args.some((a) => refersTo(a, cwd));
    if (name === "cd") {
      if (args[0]) {
        cwdInRoot = refersTo(args[0], cwd);
        cwd = resolve(cwd, args[0]);
      }
      continue;
    }
    if (PLAIN_WRITERS.includes(name) && anyArg()) return true;
    if (name === "cp") {
      const operands = args.filter((a) => !a.startsWith("-"));
      const t = args.indexOf("-t");
      const target = t >= 0 ? args[t + 1] : operands[operands.length - 1];
      if (target && refersTo(target, cwd)) return true;
    }
    if (name === "sed" && args.some((a) => a === "--in-place" || /^-[a-zA-Z]*i/.test(a)) && anyArg()) return true;
    if (name === "perl" && args.some((a) => /^-[a-zA-Z]*i/.test(a)) && anyArg()) return true;
    if (name === "dd" && args.some((a) => a.startsWith("of=") && refersTo(a.slice(3), cwd))) return true;
    if (name === "git") {
      let dir = cwd;
      let inLegacy = cwdInRoot;
      let i = 0;
      while (i < args.length && args[i].startsWith("-")) {
        if (args[i] === "-C" && args[i + 1]) {
          inLegacy = refersTo(args[i + 1], dir);
          dir = resolve(dir, args[i + 1]);
          i += 2;
        } else i += 1;
      }
      const sub = args[i] || "";
      if (GIT_WRITES.includes(sub) && (inLegacy || gitPathArgs(sub, args.slice(i + 1)).some((a) => refersTo(a, dir)))) return true;
    }
    if (PKG_MANAGERS.includes(name) && (args.includes("install") || args.includes("i"))) {
      if (cwdInRoot || anyArg()) return true;
    }
  }
  return false;
}

// shell: the payload is a shell event (Claude Bash, Cursor beforeShellExecution).
interface HookInput { target: string; targets?: string[]; command: string | null; cwd: string; shell: boolean }

async function readInput(): Promise<HookInput> {
  try {
    const stdin = await Bun.stdin.text();
    if (!stdin) return { target: "", command: null, cwd: process.cwd(), shell: false };
    const input = JSON.parse(stdin);
    source = hostArg() ?? detectSource(input);
    const cwd0 = typeof input?.cwd === "string" && input.cwd ? input.cwd : process.cwd();
    if (input?.tool_name === "apply_patch") {
      const paths = patchTargets(input?.tool_input?.command)
        .map((p) => realTarget(resolve(cwd0, p)));
      return { target: paths[0] ?? "", targets: paths, command: null, cwd: cwd0, shell: false };
    }
    const shell = SHELL_TOOLS.includes(input?.tool_name)
      || input?.hook_event_name === "beforeShellExecution"
      || (input !== null && typeof input === "object" && "command" in input);
    const cwd = typeof input?.cwd === "string" && input.cwd ? input.cwd : process.cwd();
    // Claude Code Bash: tool_input.command. Cursor beforeShellExecution: command.
    const command = typeof input?.tool_input?.command === "string"
      ? input.tool_input.command
      : typeof input?.command === "string" ? input.command : null;
    const filePath = input?.tool_input?.file_path
      || input?.tool_input?.path
      || input?.file_path
      || input?.path
      || "";
    return {
      target: filePath ? realTarget(resolve(cwd, filePath)) : "",
      command: filePath ? null : command,
      cwd,
      shell: shell && !filePath,
    };
  } catch {
    return { target: "", command: null, cwd: process.cwd(), shell: false }; // stdin parse failed — continue with gate check
  }
}

const READ_ONLY_MESSAGE =
  "This repo is read-only (manifest readOnly: true). It is the legacy source of truth. The gate override does not lift this block.";

async function main(input: HookInput) {
  const { target, command, cwd, shell } = input;

  // Shell commands: only the readOnly repo check applies. Everything else is allowed.
  // A shell event without a usable command is allowed too (not the Edit/Write gate).
  if (command !== null || shell) {
    if (command === null) allow();
    const manifest = await readManifest();
    const roots = Object.values(manifest.repos)
      .filter((repo) => repo.readOnly)
      .map((repo) => realRoot(repo.path));
    // Broken manifest with a readOnly repo: the repo can be anywhere, so any write
    // outside the haren folder (and /dev) is blocked.
    if (manifest.brokenReadOnly && shellWritesTo(command, cwd, [resolve("/")], [harenDir, realTarget("/dev")])) {
      deny(BROKEN_MANIFEST_MESSAGE);
    }
    if (roots.length && shellWritesTo(command, cwd, roots)) {
      deny(READ_ONLY_MESSAGE + " Shell commands that write into it are blocked too.");
    }
    allow();
  }

  // Allow writes inside the haren folder — planning/discovery phases write artifacts there
  if (target && inside(target, harenDir)) allow();

  if ((await readManifest()).brokenReadOnly) deny(BROKEN_MANIFEST_MESSAGE);

  // Read-only repos (legacy source of truth) are blocked before any override check.
  if (target) {
    for (const repo of Object.values(await readRepos())) {
      if (repo.readOnly && insideRepo(target, realRoot(repo.path))) {
        deny(READ_ONLY_MESSAGE);
      }
    }
  }

  if (process.env.HAREN_GATE === "off") allow();

  // A file outside the workspace (another project, temp files) is not ours to gate.
  if (target && !inside(target, workspaceDir)) allow();

  const progressFile = Bun.file(resolve(harenDir, "progress.json"));
  if (!(await progressFile.exists())) allow();

  const progress = await progressFile.json();
  if (overrideActive(progress)) allow();

  const modules: Record<string, any> = progress.modules || {};
  const hasModules = Object.keys(modules).length > 0;
  const active = Object.entries(modules).filter(([, m]) =>
    IMPLEMENTABLE.includes(m?.status || m?.currentPhase),
  );

  if (active.length === 0) {
    const message = !hasModules
      ? "No modules or discovery found. Run the discover phase first. Say \\"let's build X\\" or \\"start discovery\\" to begin. " + OVERRIDE_HINT
      : "No module has reached 'planned' status yet. Run the plan phase on a module before writing code. " + OVERRIDE_HINT;
    deny(message);
  }

  // No file path: legacy rule.
  if (!target) allow();

  const repos = await readRepos();
  const roots: string[] = [];
  const described: string[] = [];
  for (const [name, m] of active) {
    const keys: unknown = m?.repos;
    if (!Array.isArray(keys) || keys.length === 0) allow(); // no repo info: allow all
    const paths: string[] = [];
    for (const key of keys) {
      if (key === "default" || typeof key !== "string" || !repos[key]) allow();
      paths.push(repos[key].path);
      roots.push(realRoot(repos[key].path));
    }
    described.push(name + " (" + paths.join(", ") + ")");
  }
  for (const repo of Object.values(repos)) {
    if (repo.role === "e2e") roots.push(realRoot(repo.path));
  }

  if (roots.some((root) => insideRepo(target, root))) allow();

  deny(
    "This file is outside the repos of the modules at 'planned' or later. Active modules: " +
      described.join("; ") + ". " + OVERRIDE_HINT,
  );
}

// Top-level await: on Windows, Bun exits early (code 0, no output) if main() is
// not awaited while it waits on stdin, which would allow every write.
async function run() {
  const input = await readInput();
  const targets = input.targets?.length ? input.targets : [input.target];
  for (let i = 0; i < targets.length; i++) {
    deferAllow = i < targets.length - 1;
    try {
      await main({ ...input, target: targets[i] });
    } catch (err) {
      if (err instanceof AllowNext) continue;
      throw err;
    }
  }
}

await run().catch((err) => {
  console.error("brainstorm-gate hook error:", err);
  process.exit(1);
});
`;
