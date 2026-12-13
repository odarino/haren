import { existsSync, realpathSync } from "fs";
import { appendFile, mkdir, readFile } from "fs/promises";
import { basename, dirname, join, resolve } from "path";
import { runGit } from "../workspace/git";

export const WORKTREE_DIR = ".haren-worktrees";

export const WORKTREE_LAYOUTS = ["nested", "sibling"] as const;
export type WorktreeLayout = (typeof WORKTREE_LAYOUTS)[number];

/**
 * nested: `<repo>/.haren-worktrees/<module>-<n>`.
 * sibling: `<repo-parent>/<repo>-wt-<module>-<n>`, at the same depth as the repo, so
 * relative paths to sibling repos (`../other`) resolve the same as in the repo.
 */
export function worktreePath(
  repo: string,
  module: string,
  n: number,
  layout: WorktreeLayout = "nested",
): string {
  if (layout === "sibling")
    return join(dirname(resolve(repo)), `${basename(resolve(repo))}-wt-${module}-${n}`);
  return join(repo, WORKTREE_DIR, `${module}-${n}`);
}

export function execBranch(module: string, n: number): string {
  return `exec/${module}/${n}`;
}

async function git(args: string[], cwd: string): Promise<string> {
  const r = await runGit(args, cwd);
  if (!r.ok) throw new Error(r.stderr || `git ${args.join(" ")} failed`);
  return r.stdout;
}

export async function baseBranch(repo: string): Promise<string> {
  const r = await runGit(["symbolic-ref", "--short", "-q", "HEAD"], repo);
  if (r.ok && r.stdout) return r.stdout;
  throw new Error(`${repo} is on a detached HEAD. Check out a branch first, then run again.`);
}

/**
 * `git status --porcelain` lines of the base checkout, all untracked files included.
 * The worktree folder and `ignoreDir` (the haren folder) do not count.
 */
export async function baseStatus(repo: string, ignoreDir?: string | null): Promise<Set<string>> {
  const spec = ["--", ".", `:(exclude)${WORKTREE_DIR}`];
  if (ignoreDir) spec.push(`:(exclude)${ignoreDir}`);
  const out = await git(["status", "--porcelain", "--untracked-files=all", ...spec], repo);
  return new Set(out.split("\n").filter((l) => l.trim()));
}

/** Tracked changes block a run. Changes under `ignoreDir` (the haren folder) do not count. */
export async function assertClean(repo: string, ignoreDir?: string | null): Promise<void> {
  const spec = ignoreDir ? ["--", ".", `:(exclude)${ignoreDir}`] : [];
  const out = await git(["status", "--porcelain", "--untracked-files=no", ...spec], repo);
  if (!out) return;
  const files = out
    .split("\n")
    .map((l) => l.trim().replace(/^\S+\s+/, ""))
    .filter(Boolean);
  throw new Error(
    `${repo} has uncommitted changes to tracked files: ${files.join(", ")}. Commit or stash them first.`,
  );
}

async function branchExists(repo: string, branch: string): Promise<boolean> {
  return (await runGit(["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], repo)).ok;
}

async function isRegisteredWorktree(repo: string, path: string): Promise<boolean> {
  const out = await git(["worktree", "list", "--porcelain"], repo);
  const want = resolve(path);
  return out
    .split("\n")
    .filter((l) => l.startsWith("worktree "))
    .some((l) => {
      const p = l.slice("worktree ".length);
      return resolve(p) === want || resolveReal(p) === resolveReal(want);
    });
}

function resolveReal(p: string): string {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
}

async function ensureExclude(repo: string): Promise<void> {
  const common = resolve(repo, await git(["rev-parse", "--git-common-dir"], repo));
  const infoDir = join(common, "info");
  const file = join(infoDir, "exclude");
  const line = `${WORKTREE_DIR}/`;
  const current = existsSync(file) ? await readFile(file, "utf8") : "";
  if (current.split("\n").some((l) => l.trim() === line)) return;
  await mkdir(infoDir, { recursive: true });
  const prefix = current && !current.endsWith("\n") ? "\n" : "";
  await appendFile(file, `${prefix}${line}\n`);
}

export async function ensureWorktree(
  repo: string,
  module: string,
  n: number,
  base: string,
  layout: WorktreeLayout = "nested",
): Promise<{ path: string; branch: string; created: boolean }> {
  const path = worktreePath(repo, module, n, layout);
  const branch = execBranch(module, n);
  await ensureExclude(repo);
  if (existsSync(path) && (await isRegisteredWorktree(repo, path))) {
    return { path, branch, created: false };
  }
  await git(["worktree", "prune"], repo);
  if (await branchExists(repo, branch)) {
    await git(["worktree", "add", path, branch], repo);
  } else {
    await git(["worktree", "add", "-b", branch, path, base], repo);
  }
  return { path, branch, created: true };
}

export async function commitAll(wt: string, message: string): Promise<string | null> {
  await git(["add", "-A"], wt);
  const diff = await runGit(["diff", "--cached", "--quiet"], wt);
  if (diff.ok) return null;
  const email = await runGit(["config", "user.email"], wt);
  const identity =
    email.ok && email.stdout
      ? []
      : ["-c", "user.name=haren-exec", "-c", "user.email=exec@haren.local"];
  await git([...identity, "commit", "--no-verify", "-m", message], wt);
  return git(["rev-parse", "HEAD"], wt);
}

export async function diffInfo(
  repo: string,
  base: string,
  branch: string,
): Promise<{ paths: string[]; files: number; insertions: number; deletions: number }> {
  const range = `${base}...${branch}`;
  const names = await git(["diff", "--name-only", "--no-renames", range], repo);
  const stat = await git(["diff", "--shortstat", "--no-renames", range], repo);
  const num = (re: RegExp) => Number(stat.match(re)?.[1] ?? 0);
  return {
    paths: names ? names.split("\n").filter(Boolean) : [],
    files: num(/(\d+) files? changed/),
    insertions: num(/(\d+) insertions?\(\+\)/),
    deletions: num(/(\d+) deletions?\(-\)/),
  };
}

/** Removes the worktree in either layout, so a change of `worktreeDir` leaves nothing behind. */
export async function removeWorktree(repo: string, module: string, n: number): Promise<void> {
  const branch = execBranch(module, n);
  for (const layout of WORKTREE_LAYOUTS) {
    const path = worktreePath(repo, module, n, layout);
    if (existsSync(path) || (await isRegisteredWorktree(repo, path))) {
      await git(["worktree", "remove", "--force", path], repo);
    }
  }
  await git(["worktree", "prune"], repo);
  if (await branchExists(repo, branch)) {
    await git(["branch", "-D", branch], repo);
  }
}
