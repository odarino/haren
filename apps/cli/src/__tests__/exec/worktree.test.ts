import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { runGit } from "../../workspace/git";
import {
  assertClean,
  baseBranch,
  commitAll,
  diffInfo,
  ensureWorktree,
  execBranch,
  removeWorktree,
  worktreePath,
} from "../../exec/worktree";

let repo: string;

async function git(args: string[], cwd = repo): Promise<string> {
  const r = await runGit(args, cwd);
  if (!r.ok) throw new Error(r.stderr);
  return r.stdout;
}

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "haren-wt-"));
  await git(["init", "-b", "main"]);
  await git(["config", "user.name", "Test"]);
  await git(["config", "user.email", "test@example.com"]);
  await writeFile(join(repo, "a.txt"), "one\ntwo\n");
  await writeFile(join(repo, "gone.txt"), "bye\n");
  await git(["add", "-A"]);
  await git(["commit", "-m", "init"]);
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("names", () => {
  test("path and branch", () => {
    expect(worktreePath("/r", "m", 2)).toBe("/r/.haren-worktrees/m-2");
    expect(worktreePath("/p/r", "m", 2, "sibling")).toBe("/p/r-wt-m-2");
    expect(execBranch("m", 2)).toBe("exec/m/2");
  });
});

describe("baseBranch", () => {
  test("returns current branch", async () => {
    expect(await baseBranch(repo)).toBe("main");
  });
  test("detached HEAD errors", async () => {
    await git(["checkout", "--detach"]);
    await expect(baseBranch(repo)).rejects.toThrow(/check out a branch/i);
  });
});

describe("assertClean", () => {
  test("dirty tracked file errors with file name", async () => {
    await writeFile(join(repo, "a.txt"), "changed\n");
    await expect(assertClean(repo)).rejects.toThrow(/a\.txt/);
  });
  test("untracked files allowed", async () => {
    await writeFile(join(repo, "new.txt"), "x\n");
    await assertClean(repo);
  });
  test("changes in the haren folder do not count", async () => {
    await mkdir(join(repo, ".haren-dev"), { recursive: true });
    await writeFile(join(repo, ".haren-dev", "progress.json"), "{}\n");
    await git(["add", "."]);
    await git(["commit", "-qm", "haren"]);
    await writeFile(join(repo, ".haren-dev", "progress.json"), '{"x":1}\n');
    await assertClean(repo, ".haren-dev");
    await expect(assertClean(repo)).rejects.toThrow(/progress\.json/);
  });
});

describe("ensureWorktree", () => {
  test("creates then reuses; exclude line written once", async () => {
    const first = await ensureWorktree(repo, "m", 1, "main");
    expect(first.created).toBe(true);
    expect(first.branch).toBe("exec/m/1");
    expect(existsSync(join(first.path, "a.txt"))).toBe(true);
    const second = await ensureWorktree(repo, "m", 1, "main");
    expect(second.created).toBe(false);
    expect(second.path).toBe(first.path);
    const exclude = await readFile(join(repo, ".git", "info", "exclude"), "utf8");
    const lines = exclude.split("\n").filter((l) => l.trim() === ".haren-worktrees/");
    expect(lines.length).toBe(1);
    // repo stays clean with the worktree folder inside
    await assertClean(repo);
    expect(await git(["status", "--porcelain"])).toBe("");
  });

  test("reuses existing branch without worktree", async () => {
    await git(["branch", "exec/m/3", "main"]);
    const wt = await ensureWorktree(repo, "m", 3, "main");
    expect(wt.created).toBe(true);
    expect(await git(["rev-parse", "--abbrev-ref", "HEAD"], wt.path)).toBe("exec/m/3");
  });
});

describe("commitAll and diffInfo", () => {
  test("commit sha then null; diff lists changes; base untouched", async () => {
    const baseSha = await git(["rev-parse", "main"]);
    const wt = await ensureWorktree(repo, "m", 1, "main");
    await writeFile(join(wt.path, "a.txt"), "one\nTWO\nthree\n");
    await writeFile(join(wt.path, "added.txt"), "new\n");
    await rm(join(wt.path, "gone.txt"));
    const sha = await commitAll(wt.path, "work");
    expect(sha).toMatch(/^[0-9a-f]{40}$/);
    expect(await commitAll(wt.path, "again")).toBeNull();

    const info = await diffInfo(repo, "main", wt.branch);
    expect(info.paths.sort()).toEqual(["a.txt", "added.txt", "gone.txt"]);
    expect(info.files).toBe(3);
    expect(info.insertions).toBe(3);
    expect(info.deletions).toBe(2);
    expect(await git(["rev-parse", "main"])).toBe(baseSha);
  });

  test("diffInfo empty gives zeros", async () => {
    const wt = await ensureWorktree(repo, "m", 1, "main");
    expect(await diffInfo(repo, "main", wt.branch)).toEqual({
      paths: [],
      files: 0,
      insertions: 0,
      deletions: 0,
    });
  });

  test("commitAll works without git identity", async () => {
    const home = await mkdtemp(join(tmpdir(), "haren-home-"));
    const saved = {
      HOME: process.env.HOME,
      XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
      GIT_CONFIG_NOSYSTEM: process.env.GIT_CONFIG_NOSYSTEM,
      GIT_CONFIG_GLOBAL: process.env.GIT_CONFIG_GLOBAL,
    };
    try {
      const wt = await ensureWorktree(repo, "m", 1, "main");
      await git(["config", "--unset", "user.name"]);
      await git(["config", "--unset", "user.email"]);
      process.env.HOME = home;
      process.env.XDG_CONFIG_HOME = home;
      process.env.GIT_CONFIG_NOSYSTEM = "1";
      process.env.GIT_CONFIG_GLOBAL = join(home, "none");
      await writeFile(join(wt.path, "x.txt"), "x\n");
      const sha = await commitAll(wt.path, "anon");
      expect(sha).toMatch(/^[0-9a-f]{40}$/);
      expect(await git(["log", "-1", "--format=%ae", sha!], wt.path)).toBe("exec@haren.local");
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await rm(home, { recursive: true, force: true });
    }
  });
});

describe("sibling layout", () => {
  test("creates the worktree next to the repo, and removeWorktree finds it", async () => {
    const wt = await ensureWorktree(repo, "m", 1, "main", "sibling");
    expect(wt.path).toBe(worktreePath(repo, "m", 1, "sibling"));
    expect(existsSync(join(wt.path, ".git"))).toBe(true);
    await removeWorktree(repo, "m", 1);
    expect(existsSync(wt.path)).toBe(false);
  });
});

describe("removeWorktree", () => {
  test("removes worktree and branch; twice without error", async () => {
    const wt = await ensureWorktree(repo, "m", 1, "main");
    await removeWorktree(repo, "m", 1);
    expect(existsSync(wt.path)).toBe(false);
    expect((await runGit(["rev-parse", "--verify", "exec/m/1"], repo)).ok).toBe(false);
    await removeWorktree(repo, "m", 1);
  });
});
