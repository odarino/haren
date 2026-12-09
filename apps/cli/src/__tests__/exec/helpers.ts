import { copyFile, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { HostAdapter } from "../../hosts/types";
import { runGit } from "../../workspace/git";

export const FAKE_RUNNER = resolve(import.meta.dir, "fixtures", "fake-runner.sh");
const CONTENT = resolve(import.meta.dir, "..", "..", "..", "..", "..", "content");

export async function git(args: string[], cwd: string): Promise<string> {
  const r = await runGit(args, cwd);
  if (!r.ok) throw new Error(r.stderr);
  return r.stdout;
}

export interface Workspace {
  repo: string;
  harenDir: string;
}

export interface WorkspaceOptions {
  experimental?: string;
  status?: string;
  executor?: string;
}

const TASKS = `# Tasks

## Task 1: Write done file

**Story:** STORY-001
**Test:** \`test -f src/done.txt\`
**Description:** Create src/done.txt.
**Files:**
- Create: \`src/done.txt\`

---

## Task 2: No test

**Story:** STORY-001
**Description:** Nothing.
**Files:**
- Create: \`src/x.txt\`
`;

const DEFAULT_EXECUTOR = `models:
  executor:
    runner: fake
    model: fake-1
    maxRetries: 2
    env:
      FAKE_API_KEY: \${FAKE_SECRET}
`;

/** A git repo with a haren folder `haren/` inside it, committed on `main`. */
export async function makeWorkspace(o: WorkspaceOptions = {}): Promise<Workspace> {
  const repo = await mkdtemp(join(tmpdir(), "haren-exec-"));
  const harenDir = join(repo, "haren");
  await git(["init", "-b", "main"], repo);
  await git(["config", "user.name", "Test"], repo);
  await git(["config", "user.email", "test@example.com"], repo);
  const mod = join(harenDir, "artifacts", "03-modules", "m");
  const plan = join(harenDir, "artifacts", "04-plans", "m");
  await mkdir(mod, { recursive: true });
  await mkdir(plan, { recursive: true });
  await mkdir(join(harenDir, "templates"), { recursive: true });
  await writeFile(
    join(harenDir, "manifest.yaml"),
    `haren:\n  version: "1.7.0"\nproject: p\nlayout: monorepo\nexperimental: [${o.experimental ?? "multi-host, multi-model"}]\n${o.executor ?? DEFAULT_EXECUTOR}`,
  );
  await writeFile(
    join(harenDir, "progress.json"),
    JSON.stringify({
      project: "p",
      version: 3,
      modules: {
        m: {
          status: o.status ?? "implementing",
          currentPhase: "implement",
          features: {},
          lastCommit: {},
          lastUpdated: "2026-01-01",
        },
      },
      dependencies: {},
    }),
  );
  await writeFile(join(mod, "module.md"), "---\nid: m\nrepos: []\n---\n# m\n");
  await writeFile(join(mod, "spec.md"), "# spec\n");
  await writeFile(join(plan, "design.md"), "# design\n");
  await writeFile(join(plan, "tasks.md"), TASKS);
  await copyFile(
    join(CONTENT, "templates", "task-brief.md"),
    join(harenDir, "templates", "task-brief.md"),
  );
  await writeFile(join(repo, "README.md"), "hi\n");
  await git(["add", "-A"], repo);
  await git(["commit", "-m", "init"], repo);
  return { repo, harenDir };
}

/** A host stub whose exec() runs the fake runner with `mode`. */
export function fakeHost(mode: () => string, harenRel = "haren"): HostAdapter {
  return {
    id: "fake",
    label: "Fake",
    experimental: true,
    level: 1,
    roots: [],
    files: () => [],
    detect: () => false,
    // The brief goes on stdin, like the claude-code and codex runners.
    exec: ({ prompt }) => ({ argv: ["sh", FAKE_RUNNER, mode(), "-", harenRel], stdin: prompt }),
  };
}
