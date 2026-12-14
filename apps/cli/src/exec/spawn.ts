import { type ChildProcess, spawn } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface SpawnResult {
  exitCode: number | null;
  timedOut: boolean;
  /** Stopped through `signal` (for example a quota error in the runner's log). */
  aborted?: boolean;
  error?: string;
}

export interface RunWithTimeoutOptions {
  cwd: string;
  env?: Record<string, string>;
  timeoutMs: number;
  logPath: string;
  /** Delay between SIGTERM and SIGKILL. Default 5000. */
  killGraceMs?: number;
  /** Names removed from the inherited env (for example the executor secrets). */
  unsetEnv?: string[];
  /** Written to the child's stdin, then stdin is closed. Without it, stdin is ignored. */
  stdin?: string;
  /** Stops the process group like a timeout, but the result says `aborted`. */
  signal?: AbortSignal;
}

/**
 * Best effort: ESRCH (group gone) and EPERM (macOS, only zombies left) are
 * normal at this point, and a throw here would leave the run without a result.
 */
function killGroup(pid: number, signal: NodeJS.Signals): boolean {
  try {
    process.kill(-pid, signal);
    return true;
  } catch {
    return false;
  }
}

/**
 * Run argv in its own process group. On timeout, SIGTERM the whole group,
 * then SIGKILL after killGraceMs. stdout and stderr are appended to logPath.
 */
export function runWithTimeout(argv: string[], opts: RunWithTimeoutOptions): Promise<SpawnResult> {
  const killGraceMs = opts.killGraceMs ?? 5000;
  mkdirSync(dirname(opts.logPath), { recursive: true });
  const log = createWriteStream(opts.logPath, { flags: "a" });

  return new Promise<SpawnResult>((resolve) => {
    let timedOut = false;
    let aborted = false;
    let error: string | undefined;
    let settled = false;
    let termTimer: ReturnType<typeof setTimeout> | undefined;
    let killTimer: ReturnType<typeof setTimeout> | undefined;
    let child: ChildProcess | undefined;

    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      // The leader can exit on SIGTERM while a child ignores it: kill the rest of the group now.
      if ((timedOut || aborted) && child?.pid !== undefined) killGroup(child.pid, "SIGKILL");
      if (termTimer) clearTimeout(termTimer);
      if (killTimer) clearTimeout(killTimer);
      const result: SpawnResult = { exitCode, timedOut };
      if (aborted) result.aborted = true;
      if (error !== undefined) result.error = error;
      log.end(() => resolve(result));
    };

    const [cmd, ...args] = argv;
    if (!cmd) {
      error = "empty argv";
      log.write(`[spawn error] ${error}\n`);
      finish(null);
      return;
    }

    const env: Record<string, string | undefined> = { ...process.env, ...opts.env };
    for (const name of opts.unsetEnv ?? []) delete env[name];
    child = spawn(cmd, args, {
      cwd: opts.cwd,
      env,
      stdio: [opts.stdin === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      detached: true,
    });

    child.stdout?.pipe(log, { end: false });
    child.stderr?.pipe(log, { end: false });

    child.on("error", (err) => {
      error = err.message;
      log.write(`[spawn error] ${err.message}\n`);
      // On spawn failure 'close' may not follow; finish here.
      if (child.pid === undefined) finish(null);
    });

    child.on("close", (code) => finish(code));

    if (opts.stdin !== undefined && child.stdin) {
      // A child that exits before it reads stdin gives EPIPE: log it, do not crash the run.
      child.stdin.on("error", (err) => log.write(`[stdin error] ${err.message}\n`));
      child.stdin.end(opts.stdin);
    }

    const stop = (why: "timeout" | "abort") => {
      const pid = child.pid;
      if (pid === undefined || settled || termTimer === undefined) return;
      if (why === "timeout") timedOut = true;
      else aborted = true;
      clearTimeout(termTimer);
      // Always arm SIGKILL: SIGTERM can fail (EPERM) while the leader still runs.
      killGroup(pid, "SIGTERM");
      killTimer = setTimeout(() => {
        killGroup(pid, "SIGKILL");
      }, killGraceMs);
    };
    termTimer = setTimeout(() => stop("timeout"), opts.timeoutMs);
    if (opts.signal?.aborted) stop("abort");
    else opts.signal?.addEventListener("abort", () => stop("abort"), { once: true });
  });
}
