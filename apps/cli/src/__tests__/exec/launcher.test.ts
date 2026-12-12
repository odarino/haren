import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  herdrDriver,
  type LauncherDriver,
  orcaDriver,
  runInLauncher,
  runScript,
  type Sh,
  sessionName,
  tmuxDriver,
  writeEnvFile,
} from "../../exec/launcher";

let dir: string;
beforeEach(async () => {
  // A space and a quote in the path check the quoting.
  dir = await mkdtemp(join(tmpdir(), "haren launcher 'q' "));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Records every command and answers from `reply`. */
function recordingSh(reply: (argv: string[]) => string = () => "") {
  const calls: string[][] = [];
  const sh: Sh = async (argv) => {
    calls.push(argv);
    return { code: 0, stdout: reply(argv), stderr: "" };
  };
  return { sh, calls };
}

/** Runs the script as a detached `sh`, like a launcher would; stop kills it. */
function processDriver() {
  const pids = new Map<string, number>();
  const log: string[] = [];
  const driver: LauncherDriver = {
    id: "tmux",
    binary: "sh",
    installHint: "",
    async start(s) {
      log.push(`start ${s.name}`);
      const child = spawn("sh", [s.script], { detached: true, stdio: "ignore" });
      child.unref();
      pids.set(s.name, child.pid!);
      return undefined;
    },
    async stop(name) {
      log.push(`stop ${name}`);
      const pid = pids.get(name);
      if (pid) {
        try {
          process.kill(-pid, "SIGKILL");
        } catch {}
      }
    },
    async remove(name) {
      log.push(`remove ${name}`);
    },
  };
  return { driver, log };
}

describe("sessionName", () => {
  test("sanitizes and limits to 32 characters", () => {
    expect(sessionName("Exec Launcher", 3)).toBe("haren-exec-launcher-3");
    const long = sessionName("a-very-long-module-name-that-goes-on", 12);
    expect(long.length).toBe(32);
    expect(long.endsWith("-12")).toBe(true);
  });
});

describe("runScript", () => {
  test("runs argv in cwd with stdin from the file, logs, and writes the exit code", async () => {
    const stdinFile = join(dir, "brief-1.md");
    await writeFile(stdinFile, "brief text\n");
    const logPath = join(dir, "run-1.log");
    const exitPath = join(dir, "run-1.exit");
    const script = join(dir, "run-1.sh");
    const argv = ["sh", "-c", 'pwd; cat; echo "it\'s"; exit 3'];
    await writeFile(script, runScript({ cwd: dir, argv, stdinFile, logPath, exitPath }));
    await new Promise((r) => spawn("sh", [script]).on("close", r));
    expect((await readFile(exitPath, "utf8")).trim()).toBe("3");
    const log = await readFile(logPath, "utf8");
    expect(log).toContain(dir);
    expect(log).toContain("brief text");
    expect(log).toContain("it's");
    expect(existsSync(`${exitPath}.tmp`)).toBe(false);
  });
});

describe("writeEnvFile", () => {
  test("rejects a key that is not a variable name", async () => {
    await expect(writeEnvFile({ "A;rm -rf ~": "x" })).rejects.toThrow("not a valid variable name");
  });

  test("writes a 0600 file in the OS temp folder; none for empty env", async () => {
    expect(await writeEnvFile({})).toBeUndefined();
    const path = (await writeEnvFile({ API_KEY: "s'ecret" }))!;
    try {
      expect(path.startsWith(tmpdir())).toBe(true);
      expect(statSync(path).mode & 0o777).toBe(0o600);
      expect(await readFile(path, "utf8")).toBe("export API_KEY='s'\\''ecret'\n");
    } finally {
      await rm(dirname(path), { recursive: true, force: true });
    }
  });
});

describe("drivers", () => {
  const spec = { name: "haren-m-1", cwd: "/w t", repo: "/r", script: "/d/run-1.sh" };

  test("tmux sets remain-on-exit in the same call as new-session", async () => {
    const { sh, calls } = recordingSh();
    const d = tmuxDriver(sh);
    expect(await d.start(spec)).toBeUndefined();
    expect(calls[0]).toEqual([
      "tmux",
      "new-session",
      "-d",
      "-s",
      "haren-m-1",
      "-c",
      "/w t",
      ";",
      "set-option",
      "-t",
      "=haren-m-1:",
      "remain-on-exit",
      "on",
      ";",
      "respawn-pane",
      "-k",
      "-t",
      "=haren-m-1:",
      "sh '/d/run-1.sh'",
    ]);
    await d.remove("haren-m-1");
    expect(calls[1]).toEqual(["tmux", "kill-session", "-t", "=haren-m-1"]);
  });

  test("herdr starts a named background terminal in the worktree", async () => {
    const { sh, calls } = recordingSh();
    const d = herdrDriver(sh, {});
    await d.start(spec);
    expect(calls[0]).toEqual([
      "hc",
      "run",
      "--bg",
      "--no-parent",
      "--name",
      "haren-m-1",
      "--cwd",
      "/w t",
      "sh",
      "/d/run-1.sh",
    ]);
    await d.remove("haren-m-1");
    expect(calls.slice(1)).toEqual([
      ["hc", "kill", "haren-m-1"],
      ["hc", "rm", "haren-m-1"],
    ]);
  });

  test("herdr puts the terminal in the caller's herdr space, so it shows as a tab", async () => {
    const { sh, calls } = recordingSh((argv) =>
      argv[1] === "get"
        ? JSON.stringify({ labels: { "herdr.space": "spa1", where: "ws / 1" } })
        : "",
    );
    await herdrDriver(sh, { HC_TERMINAL_ID: "t6q" }).start(spec);
    expect(calls[0]).toEqual(["hc", "get", "t6q", "--json"]);
    expect(calls[1]!.slice(0, 8)).toEqual([
      "hc",
      "run",
      "--bg",
      "--no-parent",
      "--name",
      "haren-m-1",
      "--label",
      "herdr.space=spa1",
    ]);
  });

  test("herdr runs the script with the given shell", async () => {
    const { sh, calls } = recordingSh();
    await herdrDriver(sh, {}).start({ ...spec, shell: "C:\\Program Files\\Git\\bin\\bash.exe" });
    expect(calls[0]!.slice(-2)).toEqual(["C:\\Program Files\\Git\\bin\\bash.exe", "/d/run-1.sh"]);
  });

  test("orca registers the repo, creates the terminal and returns its handle", async () => {
    const { sh, calls } = recordingSh((argv) => {
      if (argv[1] === "status") return '{"result":{"app":{"running":true}}}';
      if (argv[2] === "create") return '{"ok":true,"result":{"terminal":{"handle":"term_1"}}}';
      return '{"ok":true}';
    });
    const d = orcaDriver(sh);
    expect(await d.start(spec)).toBe("term_1");
    expect(calls.map((c) => c.slice(1, 3).join(" "))).toEqual([
      "status --json",
      "repo add",
      "repo set",
      "terminal create",
    ]);
    expect(calls[3]).toContain("path:/w t");
    expect(calls[3]).toContain("sh '/d/run-1.sh'");
    await d.remove("haren-m-1", "term_1");
    expect(calls[4]).toEqual(["orca", "terminal", "close", "--terminal", "term_1", "--json"]);
  });

  test("orca opens the app when it is not running", async () => {
    const { sh, calls } = recordingSh((argv) =>
      argv[2] === "create"
        ? '{"result":{"terminal":{"handle":"t"}}}'
        : '{"result":{"app":{"running":false}}}',
    );
    await orcaDriver(sh).start(spec);
    expect(calls[1]).toEqual(["orca", "open", "--json"]);
  });

  test("a failing start command throws with its output", async () => {
    const sh: Sh = async () => ({ code: 1, stdout: "", stderr: "duplicate session" });
    await expect(tmuxDriver(sh).start(spec)).rejects.toThrow("duplicate session");
  });
});

describe("runInLauncher", () => {
  const base = () => ({
    name: "haren-m-1",
    cwd: dir,
    repo: dir,
    dir,
    run: 1,
    logPath: join(dir, "run-1.log"),
    pollMs: 50,
  });

  test("returns the runner exit code and keeps the env out of the run files", async () => {
    const { driver, log } = processDriver();
    const r = await runInLauncher({
      ...base(),
      driver,
      argv: ["sh", "-c", 'echo "key=$API_KEY"; exit 3'],
      env: { API_KEY: "sk-secret-1" },
      timeoutMs: 10_000,
    });
    expect(r).toEqual({ exitCode: 3, timedOut: false });
    expect(log).toEqual(["remove haren-m-1", "start haren-m-1"]);
    expect(await readFile(join(dir, "run-1.log"), "utf8")).toContain("key=sk-secret-1");
    expect(await readFile(join(dir, "run-1.sh"), "utf8")).not.toContain("sk-secret-1");
    expect(await readFile(join(dir, "launcher.json"), "utf8")).not.toContain("sk-secret-1");
    expect(JSON.parse(await readFile(join(dir, "launcher.json"), "utf8"))).toEqual({
      launcher: "tmux",
      name: "haren-m-1",
    });
  });

  test("stops the session on timeout", async () => {
    const { driver, log } = processDriver();
    const r = await runInLauncher({ ...base(), driver, argv: ["sleep", "30"], timeoutMs: 300 });
    expect(r).toEqual({ exitCode: null, timedOut: true });
    expect(log).toContain("stop haren-m-1");
  });

  test("a start error becomes the result error", async () => {
    const { driver } = processDriver();
    driver.start = async () => {
      throw new Error("no server");
    };
    const r = await runInLauncher({ ...base(), driver, argv: ["true"], timeoutMs: 1000 });
    expect(r).toEqual({ exitCode: null, timedOut: false, error: "no server" });
  });
});

describe.skipIf(!Bun.which("tmux"))("tmux (real)", () => {
  test("runs in a named session that stays after the run", async () => {
    const name = `haren-test-${process.pid}`;
    const d = tmuxDriver();
    try {
      const r = await runInLauncher({
        driver: d,
        name,
        cwd: dir,
        repo: dir,
        dir,
        run: 1,
        logPath: join(dir, "run-1.log"),
        argv: ["sh", "-c", "echo from-tmux; exit 4"],
        timeoutMs: 10_000,
        pollMs: 50,
      });
      expect(r).toEqual({ exitCode: 4, timedOut: false });
      expect(await readFile(join(dir, "run-1.log"), "utf8")).toContain("from-tmux");
      expect(await Bun.spawn(["tmux", "has-session", "-t", `=${name}`]).exited).toBe(0);
    } finally {
      await d.remove(name);
    }
  });
});
