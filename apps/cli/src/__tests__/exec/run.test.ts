import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, realpathSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cleanExec, execDir, runExec, type RunExecOptions } from "../../exec/run";
import { execBranch, worktreePath } from "../../exec/worktree";
import { readEvents } from "../../workspace/events";
import { fakeHost, git, makeWorkspace, type Workspace } from "./helpers";

const SECRET = "sk-very-secret-value-123";
let ws: Workspace;
let mode = "pass";

function opts(extra: Partial<RunExecOptions> = {}): RunExecOptions {
  const host = fakeHost(() => mode);
  return {
    harenDir: ws.harenDir,
    module: "m",
    task: 1,
    resolveHost: (id) => (id === "fake" ? host : undefined),
    processEnv: { FAKE_SECRET: SECRET },
    ...extra,
  };
}

beforeEach(async () => {
  ws = await makeWorkspace();
  mode = "pass";
});
afterEach(async () => {
  await rm(ws.repo, { recursive: true, force: true });
});

describe("runExec", () => {
  test("PASS run writes brief, log, result and events; base branch unchanged", async () => {
    const head = await git(["rev-parse", "main"], ws.repo);
    const { result, resultPath } = await runExec(opts());
    expect(result.pass).toBe(true);
    expect(result).toMatchObject({
      run: 1,
      runner: "fake",
      model: "fake-1",
      exitCode: 0,
      timedOut: false,
      tests: { command: "test -f src/done.txt", exitCode: 0 },
      violations: [],
      baseBranch: "main",
      branch: "exec/m/1",
      worktree: ".haren-worktrees/m-1",
      log: "artifacts/05-exec/m/1/run-1.log",
      retriesLeft: 2,
    });
    expect(result.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(result.diffStat.files).toBe(1);
    const dir = execDir(ws.harenDir, "m", 1);
    expect(resultPath).toBe(join(dir, "result-1.json"));
    expect(existsSync(join(dir, "brief-1.md"))).toBe(true);
    const log = await readFile(join(dir, "run-1.log"), "utf8");
    expect(log).toContain("brief-first-line: # Task 1: Write done file");
    expect(await git(["rev-parse", "main"], ws.repo)).toBe(head);

    const events = await readEvents(join(ws.harenDir, "events", "events.jsonl"));
    expect(events.map((e) => e.type)).toEqual(["exec.started", "exec.finished"]);
    expect(events[0]).toMatchObject({ module: "m", feature: "1", phase: "implement" });
    expect(events[1].data).toEqual({ run: 1, runner: "fake", pass: true, timedOut: false });

    for (const f of ["brief-1.md", "run-1.log", "result-1.json"]) {
      expect(await readFile(join(dir, f), "utf8")).not.toContain(SECRET);
    }
    expect(await readFile(join(ws.harenDir, "events", "events.jsonl"), "utf8")).not.toContain(
      SECRET,
    );
  });

  test("test FAIL gives pass false", async () => {
    mode = "fail";
    const { result } = await runExec(opts());
    expect(result.tests.exitCode).not.toBe(0);
    expect(result.pass).toBe(false);
  });

  test("write into the haren folder is a violation", async () => {
    mode = "haren";
    const { result } = await runExec(opts());
    expect(result.tests.exitCode).toBe(0);
    expect(result.violations.map((v) => v.path)).toEqual(["haren/hacked.md"]);
    expect(result.violations[0].reason).toContain("haren folder");
    expect(result.pass).toBe(false);
  });

  test("timeout kills the runner and fails", async () => {
    mode = "sleep";
    const { result } = await runExec(opts({ timeoutMs: 300, killGraceMs: 100 }));
    expect(result.timedOut).toBe(true);
    expect(result.pass).toBe(false);
  }, 15000);

  test("retry with feedback writes brief-2.md and reuses the worktree", async () => {
    mode = "fail";
    const first = await runExec(opts());
    const feedback = join(ws.repo, "..", `fb-${Date.now()}.md`);
    await writeFile(feedback, "Create src/done.txt, not other.txt");
    mode = "pass";
    const second = await runExec(opts({ retry: true, feedbackPath: feedback }));
    await rm(feedback);
    expect(second.result.run).toBe(2);
    expect(second.result.worktree).toBe(first.result.worktree);
    expect(second.result.pass).toBe(true);
    expect(second.result.retriesLeft).toBe(1);
    const brief = await readFile(join(execDir(ws.harenDir, "m", 1), "brief-2.md"), "utf8");
    expect(brief).toContain("Create src/done.txt, not other.txt");
  });

  test("fourth run is refused with maxRetries 2", async () => {
    mode = "fail";
    await runExec(opts());
    await runExec(opts({ retry: true }));
    await runExec(opts({ retry: true }));
    await expect(runExec(opts({ retry: true }))).rejects.toThrow(/over the limit/);
  }, 20000);

  test("second run without --retry is refused", async () => {
    await runExec(opts());
    await expect(runExec(opts())).rejects.toThrow(/--retry/);
  });

  test("task without **Test:** is refused before a worktree is made", async () => {
    await expect(runExec(opts({ task: 2 }))).rejects.toThrow("Task 2 has no **Test:** line");
    expect(existsSync(worktreePath(ws.repo, "m", 2))).toBe(false);
  });

  test("missing task is refused", async () => {
    await expect(runExec(opts({ task: 9 }))).rejects.toThrow(/Task 9 not found/);
  });

  test("dirty repo is refused before a worktree is made", async () => {
    await writeFile(join(ws.repo, "README.md"), "changed\n");
    await expect(runExec(opts())).rejects.toThrow(/uncommitted changes/);
    expect(existsSync(worktreePath(ws.repo, "m", 1))).toBe(false);
  });

  test("missing env variable is refused and names it only", async () => {
    await expect(runExec(opts({ processEnv: {} }))).rejects.toThrow(/FAKE_SECRET/);
  });

  test("cleanExec removes worktree and branch, keeps artifacts", async () => {
    await runExec(opts());
    await cleanExec(opts());
    expect(existsSync(worktreePath(ws.repo, "m", 1))).toBe(false);
    const branches = await git(["branch", "--list", execBranch("m", 1)], ws.repo);
    expect(branches).toBe("");
    const dir = execDir(ws.harenDir, "m", 1);
    expect(existsSync(join(dir, "result-1.json"))).toBe(false);
    const archived = (await readdir(dir)).filter((n) => n.startsWith("cleaned-"));
    expect(archived).toHaveLength(1);
    expect(existsSync(join(dir, archived[0] ?? "", "result-1.json"))).toBe(true);
  });

  test("run, clean, run again starts at run 1", async () => {
    await runExec(opts());
    await cleanExec(opts());
    const { result } = await runExec(opts());
    expect(result.run).toBe(1);
    expect(result.pass).toBe(true);
  });

  test("a run that left only a brief does not reuse its number", async () => {
    const dir = execDir(ws.harenDir, "m", 1);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "brief-1.md"), "x");
    await expect(runExec(opts())).rejects.toThrow(/already has a run/);
  });

  test("writes to the real haren folder are a violation", async () => {
    const host = fakeHost(() => "haren", join(ws.harenDir, "artifacts"));
    const { result } = await runExec(
      opts({ resolveHost: (id) => (id === "fake" ? host : undefined) }),
    );
    expect(result.pass).toBe(false);
    expect(result.violations).toContainEqual({
      path: join("artifacts", "hacked.md"),
      reason: "haren folder changed during the run",
    });
  });
});

describe("runExec with a launcher", () => {
  const withLauncher = (launcher: string) => `models:
  executor:
    runner: fake
    launcher: ${launcher}
    env:
      FAKE_API_KEY: \${FAKE_SECRET}
`;

  test("an edit in the base checkout is a violation", async () => {
    mode = "base";
    const { result } = await runExec(opts());
    expect(result.pass).toBe(false);
    expect(result.violations).toContainEqual({
      path: "src/done.txt",
      reason:
        "base checkout changed during the run (the runner edited the main repo, not the worktree)",
    });
  });

  test("trustWorktree trusts the worktree path during the run and undoes it after", async () => {
    await writeFile(
      join(ws.harenDir, "manifest.yaml"),
      (await readFile(join(ws.harenDir, "manifest.yaml"), "utf8")).replace(
        "    maxRetries: 2\n",
        "    maxRetries: 2\n    trustWorktree: true\n",
      ),
    );
    const calls: string[] = [];
    const host = {
      ...fakeHost(() => mode),
      trustWorkspace: async (path: string, home?: string) => {
        calls.push(`trust ${path} ${home}`);
        return async () => {
          calls.push("undo");
        };
      },
    };
    await runExec(opts({ resolveHost: (id) => (id === "fake" ? host : undefined), home: "/h" }));
    expect(calls).toEqual([`trust ${realpathSync(worktreePath(ws.repo, "m", 1))} /h`, "undo"]);
  });

  test("a quota stop reruns with the next fallback model and does not use a retry", async () => {
    await writeFile(
      join(ws.harenDir, "manifest.yaml"),
      (await readFile(join(ws.harenDir, "manifest.yaml"), "utf8")).replace(
        "    maxRetries: 2\n",
        "    maxRetries: 0\n    fallbackModels: [fake-2]\n",
      ),
    );
    // A runner log folder with an old quota line, as left by an earlier run: it must not count.
    const logDir = join(ws.repo, "agy-log");
    await mkdir(logDir, { recursive: true });
    await writeFile(
      join(logDir, "cli.log"),
      "E1213 00:00:00.000000 1 errorreport.go:287] agent executor error: x (ResourceExhausted, HTTP 429): old\n",
    );
    const base = fakeHost(() => mode);
    const host = {
      ...base,
      execQuota: {
        logDir: () => logDir,
        pattern: /^E\d{4} .*agent executor error: .*HTTP 429.*$/m,
        resets: /Resets in ([0-9hms]+)/,
      },
      exec: (i: Parameters<NonNullable<typeof base.exec>>[0]) => {
        mode = i.model === "fake-2" ? "pass" : "quota";
        return base.exec!(i);
      },
    };
    const { result } = await runExec(
      opts({ resolveHost: (id) => (id === "fake" ? host : undefined), quotaPollMs: 100 }),
    );
    expect(result).toMatchObject({ run: 2, model: "fake-2", pass: true });
    const first = JSON.parse(
      await readFile(join(execDir(ws.harenDir, "m", 1), "result-1.json"), "utf8"),
    );
    expect(first.model).toBe("fake-1");
    expect(first.quotaExhausted.resets).toBe("1h44m54s");
    expect(first.timedOut).toBe(false);
    expect(first.pass).toBe(false);
    // Quota runs do not use a retry: maxRetries 0 still leaves the fallback run its attempt.
    expect(first.retriesLeft).toBe(1);
    expect(result.retriesLeft).toBe(0);
  });

  test("a quota stop with no fallback left ends the run", async () => {
    mode = "quota";
    const host = {
      ...fakeHost(() => mode),
      execQuota: { pattern: /agent executor error: .*HTTP 429/ },
    };
    const { result } = await runExec(
      opts({ resolveHost: (id) => (id === "fake" ? host : undefined), quotaPollMs: 100 }),
    );
    expect(result.run).toBe(1);
    expect(result.quotaExhausted?.line).toContain("HTTP 429");
    expect(result.tests.exitCode).toBeNull();
  });

  test("a runner failure line in the log fails the run even with exit 0", async () => {
    const host = { ...fakeHost(() => mode), execFailure: [/^fake-runner mode=pass$/m] };
    const { result } = await runExec(
      opts({ resolveHost: (id) => (id === "fake" ? host : undefined) }),
    );
    expect(result.exitCode).toBe(0);
    expect(result.runnerError).toBe("fake-runner mode=pass");
    expect(result.pass).toBe(false);
  });

  test("a missing runner binary fails before the worktree exists, with the host hint", async () => {
    const host = { ...fakeHost(() => mode), execInstallHint: "install it" };
    await expect(
      runExec(
        opts({
          resolveHost: (id) => (id === "fake" ? host : undefined),
          which: () => null,
        }),
      ),
    ).rejects.toThrow(/runner fake needs `.+` on PATH: install it/);
    expect(existsSync(worktreePath(ws.repo, "m", 1))).toBe(false);
  });

  test("a missing launcher binary fails before the worktree exists", async () => {
    await rm(ws.repo, { recursive: true, force: true });
    ws = await makeWorkspace({ executor: withLauncher("herdr") });
    await expect(runExec(opts({ which: () => null }))).rejects.toThrow(
      "launcher herdr needs `hc` on PATH",
    );
    expect(existsSync(worktreePath(ws.repo, "m", 1))).toBe(false);
  });

  test.skipIf(!Bun.which("tmux"))(
    "tmux: same result as a plain run, session kept, --clean removes it",
    async () => {
      await rm(ws.repo, { recursive: true, force: true });
      ws = await makeWorkspace({ executor: withLauncher("tmux") });
      const tmuxHas = async (name: string) =>
        (await Bun.spawn(["tmux", "has-session", "-t", `=${name}`]).exited) === 0;
      try {
        const { result } = await runExec(opts());
        expect(result).toMatchObject({ pass: true, exitCode: 0, timedOut: false });
        const dir = execDir(ws.harenDir, "m", 1);
        expect(await readFile(join(dir, "run-1.log"), "utf8")).toContain(
          "brief-first-line: # Task 1: Write done file",
        );
        for (const f of ["run-1.sh", "launcher.json", "run-1.log"]) {
          expect(await readFile(join(dir, f), "utf8")).not.toContain(SECRET);
        }
        expect(await tmuxHas("haren-m-1")).toBe(true);
        await cleanExec(opts());
        expect(await tmuxHas("haren-m-1")).toBe(false);
        expect(existsSync(join(dir, "launcher.json"))).toBe(false);
      } finally {
        await Bun.spawn(["tmux", "kill-session", "-t", "=haren-m-1"]).exited;
      }
    },
  );
});
