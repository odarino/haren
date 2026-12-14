import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LauncherId } from "./config";
import { toShPath, toShPathList } from "./shell";
import type { SpawnResult } from "./spawn";

export type ShResult = { code: number; stdout: string; stderr: string };
/** Runs one command of a launcher tool. Injected so tests can check the commands. */
export type Sh = (argv: string[]) => Promise<ShResult>;

export interface StartSpec {
  name: string;
  /** Worktree: the session's working directory. */
  cwd: string;
  /** Git repo that owns the worktree (orca registers it). */
  repo: string;
  /** Absolute path of run-<n>.sh. */
  script: string;
  /** POSIX shell that runs the script: `sh`, or bash.exe on Windows. */
  shell?: string;
}

/** The shell command line that runs the script (tmux and orca take one string). */
function scriptCommand(s: StartSpec): string {
  const shell = s.shell ?? "sh";
  return `${shell === "sh" ? "sh" : shQuote(toShPath(shell))} ${shQuote(toShPath(s.script))}`;
}

export interface LauncherDriver {
  id: Exclude<LauncherId, "none">;
  binary: string;
  installHint: string;
  /** Starts the session; returns a handle when the tool needs one to address it later. */
  start(s: StartSpec): Promise<string | undefined>;
  /** Stops the program in the session (timeout). */
  stop(name: string, handle?: string): Promise<void>;
  /** Removes the session. No error when it is gone. */
  remove(name: string, handle?: string): Promise<void>;
}

/** Plain child process, no shell. */
export const realSh: Sh = (argv) =>
  new Promise((resolve) => {
    const [cmd, ...args] = argv;
    const child = spawn(cmd!, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => resolve({ code: 127, stdout, stderr: stderr + e.message }));
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });

/** POSIX single-quote quoting. */
export function shQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** `haren-<module>-<task>`, limited to [a-z0-9_-] and 32 characters (herdr's limit). */
export function sessionName(module: string, task: number): string {
  const base = `haren-${module}`.toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  const suffix = `-${task}`;
  return base.slice(0, 32 - suffix.length) + suffix;
}

async function must(sh: Sh, argv: string[]): Promise<ShResult> {
  const r = await sh(argv);
  if (r.code !== 0) {
    const detail = (r.stderr || r.stdout).trim().split("\n").slice(-3).join(" ");
    throw new Error(`${argv.slice(0, 3).join(" ")} failed (exit ${r.code}): ${detail}`);
  }
  return r;
}

export function tmuxDriver(sh: Sh = realSh): LauncherDriver {
  return {
    id: "tmux",
    binary: "tmux",
    installHint: "install tmux (brew install tmux, apt install tmux)",
    async start(s) {
      // remain-on-exit is set before the script starts, so a fast exit keeps the pane.
      await must(sh, [
        "tmux",
        "new-session",
        "-d",
        "-s",
        s.name,
        "-c",
        s.cwd,
        ";",
        "set-option",
        "-t",
        `=${s.name}:`,
        "remain-on-exit",
        "on",
        ";",
        "respawn-pane",
        "-k",
        "-t",
        `=${s.name}:`,
        scriptCommand(s),
      ]);
      return undefined;
    },
    async stop(name) {
      await sh([
        "tmux",
        "respawn-pane",
        "-k",
        "-t",
        name,
        "echo 'haren: timed out, program stopped'",
      ]);
    },
    async remove(name) {
      await sh(["tmux", "kill-session", "-t", `=${name}`]);
    },
  };
}

/**
 * The herdr space of the terminal haren runs in. A terminal with this label shows as a new
 * tab in that space of the herdr app; with no label it is detached (reachable by `hc attach`).
 */
async function herdrSpace(sh: Sh, terminalId: string | undefined): Promise<string | undefined> {
  if (!terminalId) return undefined;
  const r = await sh(["hc", "get", terminalId, "--json"]);
  if (r.code !== 0) return undefined;
  try {
    const space = (JSON.parse(r.stdout) as { labels?: Record<string, string> }).labels?.[
      "herdr.space"
    ];
    return typeof space === "string" && space ? space : undefined;
  } catch {
    return undefined;
  }
}

export function herdrDriver(
  sh: Sh = realSh,
  env: Record<string, string | undefined> = process.env,
): LauncherDriver {
  return {
    id: "herdr",
    binary: "hc",
    installHint: "install herdr-core: curl -fsSL https://releases.herdr.dev/core/install.sh | sh",
    async start(s) {
      const space = await herdrSpace(sh, env.HC_TERMINAL_ID);
      await must(sh, [
        "hc",
        "run",
        "--bg",
        "--no-parent",
        "--name",
        s.name,
        ...(space ? ["--label", `herdr.space=${space}`] : []),
        "--cwd",
        s.cwd,
        s.shell ?? "sh",
        toShPath(s.script),
      ]);
      return undefined;
    },
    async stop(name) {
      await sh(["hc", "kill", name]);
    },
    async remove(name) {
      await sh(["hc", "kill", name]);
      await sh(["hc", "rm", name]);
    },
  };
}

export function orcaDriver(sh: Sh = realSh): LauncherDriver {
  return {
    id: "orca",
    binary: "orca",
    installHint:
      "install Orca (brew install --cask stablyai/orca/orca, or https://orca.dev/download)",
    async start(s) {
      const status = await sh(["orca", "status", "--json"]);
      if (!/"running"\s*:\s*true/.test(status.stdout)) await must(sh, ["orca", "open", "--json"]);
      // A repo that is already added gives an error here; the next call checks it is known.
      await sh(["orca", "repo", "add", "--path", s.repo, "--json"]);
      await must(sh, [
        "orca",
        "repo",
        "set",
        "--repo",
        `path:${s.repo}`,
        "--external-worktree-visibility",
        "show",
        "--json",
      ]);
      const r = await must(sh, [
        "orca",
        "terminal",
        "create",
        "--worktree",
        `path:${s.cwd}`,
        "--title",
        s.name,
        "--command",
        scriptCommand(s),
        "--json",
      ]);
      const handle = (JSON.parse(r.stdout) as { result?: { terminal?: { handle?: string } } })
        .result?.terminal?.handle;
      if (!handle) throw new Error("orca terminal create returned no terminal handle");
      return handle;
    },
    async stop(_name, handle) {
      // Orca has no "stop the program" call: close the terminal, which ends its shell and the
      // runner with it (not confirmed by Orca). The log file keeps the output.
      if (handle) await sh(["orca", "terminal", "close", "--terminal", handle, "--json"]);
    },
    async remove(_name, handle) {
      if (handle) await sh(["orca", "terminal", "close", "--terminal", handle, "--json"]);
    },
  };
}

export function getDriver(id: LauncherId, sh: Sh = realSh): LauncherDriver | undefined {
  if (id === "tmux") return tmuxDriver(sh);
  if (id === "herdr") return herdrDriver(sh);
  if (id === "orca") return orcaDriver(sh);
  return undefined;
}

export interface RunScriptInput {
  cwd: string;
  argv: string[];
  /** File fed to the runner's stdin, or none. */
  stdinFile?: string;
  envFile?: string;
  logPath: string;
  exitPath: string;
  /** TUI mode: the runner writes this file when it is done. */
  doneFile?: string;
}

/** The script every launcher starts. It holds paths and argv only, never env values. */
export function runScript(i: RunScriptInput, platform: NodeJS.Platform = process.platform): string {
  const q = (p: string) => shQuote(toShPath(p, platform));
  const cmd = i.argv.map(shQuote).join(" ") + (i.stdinFile ? ` < ${q(i.stdinFile)}` : "");
  const lines = ["#!/bin/sh", `cd ${q(i.cwd)} || exit 1`];
  if (i.envFile) {
    const f = q(i.envFile);
    lines.push(`if [ -f ${f} ]; then set -a; . ${f}; set +a; rm -f ${f}; fi`);
  }
  const tmp = q(`${i.exitPath}.tmp`);
  const exit = q(i.exitPath);
  if (i.doneFile) {
    // TUI runner: it needs the terminal, so no pipe. It does not exit after its turn: a
    // watcher writes exit 0 when the runner writes the done file. The TUI stays open to read.
    const done = q(i.doneFile);
    const log = q(i.logPath);
    lines.push(
      `rm -f ${done}`,
      `echo "haren: interactive run, output is in this session" >> ${log}`,
      `( while [ ! -f ${done} ]; do sleep 2; done; echo "haren: done file written" >> ${log}; echo 0 > ${tmp}; mv ${tmp} ${exit} ) &`,
      "watcher=$!",
      i.argv.map(shQuote).join(" "),
      "code=$?",
      'kill "$watcher" 2>/dev/null',
      `if [ ! -f ${exit} ]; then echo "haren: runner exited $code before the done file" >> ${log}; echo "$code" > ${tmp}; mv ${tmp} ${exit}; fi`,
      "",
    );
    return lines.join("\n");
  }
  lines.push(
    `{ ${cmd}; echo $? > ${tmp}; } 2>&1 | tee -a ${q(i.logPath)}`,
    `mv ${tmp} ${q(i.exitPath)}`,
    "",
  );
  return lines.join("\n");
}

/** Writes env to a 0600 file in the OS temp folder. Returns its path, or undefined for no env. */
export async function writeEnvFile(env: Record<string, string>): Promise<string | undefined> {
  const entries = Object.entries(env);
  if (entries.length === 0) return undefined;
  for (const [k] of entries) {
    // The key goes into shell code: allow variable names only.
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k))
      throw new Error(`env key ${JSON.stringify(k)} is not a valid variable name`);
  }
  const dir = await mkdtemp(join(tmpdir(), "haren-env-"));
  await chmod(dir, 0o700);
  const path = join(dir, "env");
  const body = entries.map(([k, v]) => `export ${k}=${shQuote(v)}`).join("\n") + "\n";
  await writeFile(path, body, { mode: 0o600 });
  return path;
}

export interface LauncherState {
  launcher: string;
  name: string;
  handle?: string;
}

export async function readLauncherState(path: string): Promise<LauncherState | undefined> {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(await readFile(path, "utf-8")) as LauncherState;
  } catch {
    return undefined;
  }
}

export interface RunInLauncherOptions {
  driver: LauncherDriver;
  name: string;
  cwd: string;
  repo: string;
  argv: string[];
  stdinFile?: string;
  env?: Record<string, string>;
  /** Folder of the task's run files. */
  dir: string;
  run: number;
  logPath: string;
  timeoutMs: number;
  pollMs?: number;
  /** POSIX shell that runs run-<n>.sh (default `sh`). */
  shell?: string;
  /** TUI mode: see RunScriptInput.doneFile. */
  doneFile?: string;
  /** Stops the session; the result says `aborted`. */
  signal?: AbortSignal;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs the runner in a launcher session and waits for its exit file.
 * Same result shape as runWithTimeout. The session stays after the run.
 */
export async function runInLauncher(o: RunInLauncherOptions): Promise<SpawnResult> {
  const script = join(o.dir, `run-${o.run}.sh`);
  const exitPath = join(o.dir, `run-${o.run}.exit`);
  const statePath = join(o.dir, "launcher.json");
  let envFile: string | undefined;
  const cleanupEnv = async () => {
    if (envFile) await rm(join(envFile, ".."), { recursive: true, force: true });
  };
  try {
    // The session gets the launcher server's env, which can be older than haren's: pass PATH too.
    // On Windows the PATH is `;`-separated with drive letters: convert it for the POSIX shell.
    const path: Record<string, string> = process.env.PATH
      ? { PATH: toShPathList(process.env.PATH) }
      : {};
    envFile = await writeEnvFile({ ...path, ...o.env });
    await writeFile(
      script,
      runScript({
        cwd: o.cwd,
        argv: o.argv,
        stdinFile: o.stdinFile,
        envFile,
        logPath: o.logPath,
        exitPath,
        doneFile: o.doneFile,
      }),
      { mode: 0o700 },
    );
    const old = await readLauncherState(statePath);
    await o.driver.remove(o.name, old?.name === o.name ? old.handle : undefined);
    const handle = await o.driver.start({
      name: o.name,
      cwd: o.cwd,
      repo: o.repo,
      script,
      shell: o.shell,
    });
    const state: LauncherState = { launcher: o.driver.id, name: o.name };
    if (handle) state.handle = handle;
    await writeFile(statePath, JSON.stringify(state, null, 2) + "\n");

    const deadline = Date.now() + o.timeoutMs;
    while (Date.now() < deadline) {
      if (existsSync(exitPath)) {
        const code = Number.parseInt((await readFile(exitPath, "utf-8")).trim(), 10);
        return { exitCode: Number.isNaN(code) ? null : code, timedOut: false };
      }
      if (o.signal?.aborted) {
        await o.driver.stop(o.name, handle);
        return { exitCode: null, timedOut: false, aborted: true };
      }
      await sleep(o.pollMs ?? 500);
    }
    await o.driver.stop(o.name, handle);
    return { exitCode: null, timedOut: true };
  } catch (e) {
    return { exitCode: null, timedOut: false, error: (e as Error).message };
  } finally {
    // The script deletes the env file when it starts; this covers a session that never started.
    await cleanupEnv();
  }
}
