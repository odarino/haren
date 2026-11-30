import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export interface ExecResult {
  run: number;
  runner: string;
  model?: string;
  exitCode: number | null;
  timedOut: boolean;
  tests: { command: string; exitCode: number | null };
  violations: { path: string; reason: string }[];
  diffStat: { files: number; insertions: number; deletions: number };
  baseBranch: string;
  branch: string;
  worktree: string;
  commit: string | null;
  log: string;
  retriesLeft: number;
  pass: boolean;
}

const RESULT_RE = /^result-(\d+)\.json$/;

export function isPass(r: Omit<ExecResult, "pass"> | ExecResult): boolean {
  return r.exitCode === 0 && !r.timedOut && r.tests.exitCode === 0 && r.violations.length === 0;
}

async function resultRuns(dir: string): Promise<number[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  return names
    .map((n) => RESULT_RE.exec(n))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[1]));
}

export async function nextRun(dir: string): Promise<number> {
  return 1 + (await resultRuns(dir)).length;
}

export function checkRunAllowed(opts: { run: number; retry: boolean; maxRetries: number }): void {
  const { run, retry, maxRetries } = opts;
  if (!retry && run > 1) {
    throw new Error(
      "Task already has a result. Use --retry to run again, or --clean to start over.",
    );
  }
  if (retry && run === 1) throw new Error("No earlier run to retry.");
  const limit = 1 + maxRetries;
  if (run > limit) {
    throw new Error(`Run ${run} is over the limit of ${limit} runs (maxRetries ${maxRetries})`);
  }
}

export async function writeResult(dir: string, result: ExecResult): Promise<string> {
  await mkdir(dir, { recursive: true });
  const path = join(dir, `result-${result.run}.json`);
  await writeFile(path, `${JSON.stringify(result, null, 2)}\n`);
  return path;
}

export async function readLatestResult(dir: string): Promise<ExecResult | undefined> {
  const runs = await resultRuns(dir);
  if (runs.length === 0) return undefined;
  const max = Math.max(...runs);
  return (await Bun.file(join(dir, `result-${max}.json`)).json()) as ExecResult;
}
