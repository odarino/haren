import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runWithTimeout } from "../../exec/spawn";

const FIXTURE = join(import.meta.dir, "fixtures", "spawn-tree.sh");

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

describe("runWithTimeout", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "spawn-test-"));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test("passes exit code through", async () => {
    const r = await runWithTimeout(["sh", "-c", "exit 3"], {
      cwd: dir,
      timeoutMs: 5000,
      logPath: join(dir, "log", "a.log"),
    });
    expect(r).toEqual({ exitCode: 3, timedOut: false });
  });

  test("writes the stdin payload to the child", async () => {
    const logPath = join(dir, "stdin.log");
    const big = "x".repeat(200_000);
    const r = await runWithTimeout(["sh", "-c", "wc -c"], {
      cwd: dir,
      timeoutMs: 5000,
      logPath,
      stdin: big,
    });
    expect(r.exitCode).toBe(0);
    expect(readFileSync(logPath, "utf8").trim()).toBe("200000");
  });

  test("a child that exits without reading stdin does not crash the run", async () => {
    const r = await runWithTimeout(["sh", "-c", "exit 0"], {
      cwd: dir,
      timeoutMs: 5000,
      logPath: join(dir, "epipe.log"),
      stdin: "y".repeat(1_000_000),
    });
    expect(r.exitCode).toBe(0);
  });

  test("writes stdout and stderr to log", async () => {
    const logPath = join(dir, "nested", "b.log");
    const r = await runWithTimeout(["sh", "-c", "echo out-line; echo err-line >&2"], {
      cwd: dir,
      timeoutMs: 5000,
      logPath,
    });
    expect(r.exitCode).toBe(0);
    const log = readFileSync(logPath, "utf8");
    expect(log).toContain("out-line");
    expect(log).toContain("err-line");
  });

  test("passes env without mutating process.env", async () => {
    const logPath = join(dir, "c.log");
    await runWithTimeout(["sh", "-c", "echo $FOO_X"], {
      cwd: dir,
      env: { FOO_X: "bar-value-123" },
      timeoutMs: 5000,
      logPath,
    });
    expect(readFileSync(logPath, "utf8")).toContain("bar-value-123");
    expect(process.env.FOO_X).toBeUndefined();
  });

  test("timeout kills the process group including background children", async () => {
    const pidFile = join(dir, "bg.pid");
    const logPath = join(dir, "d.log");
    const r = await runWithTimeout([FIXTURE, pidFile], {
      cwd: dir,
      timeoutMs: 1000,
      killGraceMs: 200,
      logPath,
    });
    expect(r.timedOut).toBe(true);
    expect(existsSync(pidFile)).toBe(true);
    const bgPid = Number(readFileSync(pidFile, "utf8").trim());
    expect(bgPid).toBeGreaterThan(0);
    const deadline = Date.now() + 3000;
    while (isAlive(bgPid) && Date.now() < deadline) {
      await Bun.sleep(50);
    }
    expect(isAlive(bgPid)).toBe(false);
    const log = readFileSync(logPath, "utf8");
    expect(log).toContain("tree-stdout");
    expect(log).toContain("tree-stderr");
  }, 10000);

  test("timeout kills a child that ignores SIGTERM after the leader exits", async () => {
    const marker = join(dir, "marker");
    const r = await runWithTimeout(
      [
        "sh",
        "-c",
        `(trap '' TERM; sleep 1; touch '${marker}') >/dev/null 2>&1 </dev/null & exec sleep 100`,
      ],
      { cwd: dir, timeoutMs: 300, killGraceMs: 2000, logPath: join(dir, "f.log") },
    );
    expect(r.timedOut).toBe(true);
    await Bun.sleep(1500);
    expect(existsSync(marker)).toBe(false);
  }, 10000);

  test("a kill error (EPERM) does not stop the run from resolving", async () => {
    const real = process.kill;
    process.kill = ((pid: number, sig?: string | number) => {
      if (pid < 0) throw Object.assign(new Error("kill EPERM"), { code: "EPERM" });
      return real(pid, sig);
    }) as typeof process.kill;
    try {
      const r = await runWithTimeout(["sh", "-c", "sleep 1"], {
        cwd: dir,
        timeoutMs: 100,
        killGraceMs: 100,
        logPath: join(dir, "h.log"),
      });
      expect(r.timedOut).toBe(true);
    } finally {
      process.kill = real;
    }
  }, 10000);

  test("unsetEnv removes inherited names", async () => {
    process.env.HAREN_SPAWN_SECRET_X = "s3cret";
    try {
      const logPath = join(dir, "g.log");
      await runWithTimeout(["sh", "-c", 'echo "v=${HAREN_SPAWN_SECRET_X:-none}"'], {
        cwd: dir,
        timeoutMs: 5000,
        logPath,
        unsetEnv: ["HAREN_SPAWN_SECRET_X"],
      });
      expect(readFileSync(logPath, "utf8")).toContain("v=none");
    } finally {
      delete process.env.HAREN_SPAWN_SECRET_X;
    }
  });

  test("missing binary resolves with error", async () => {
    const logPath = join(dir, "e.log");
    const r = await runWithTimeout(["definitely-not-a-real-binary-xyz"], {
      cwd: dir,
      timeoutMs: 5000,
      logPath,
    });
    expect(r.exitCode).toBeNull();
    expect(r.timedOut).toBe(false);
    expect(r.error).toBeString();
    expect(readFileSync(logPath, "utf8")).toContain(r.error!);
  });
});
