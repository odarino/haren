import { relative, resolve } from "node:path";
import { cleanExec, type HostLookup, runExec } from "../exec/run";
import { harenDirFlag, resolveHarenDir } from "../workspace/resolve";

export const EXEC_USAGE =
  "Usage: haren exec --module <m> --task <n> [--retry --feedback <file>] [--clean] [--haren-dir <dir>]";

export interface ExecArgs {
  module: string;
  task: number;
  retry: boolean;
  clean: boolean;
  feedback?: string;
  harenDir?: string;
}

function value(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  if (i === -1) return undefined;
  const v = args[i + 1];
  if (v === undefined || v === "" || v.startsWith("--")) throw new Error(`${flag} needs a value`);
  return v;
}

export function parseExecArgs(args: string[]): ExecArgs {
  const module = value(args, "--module");
  if (!module) throw new Error(`--module is required\n${EXEC_USAGE}`);
  const rawTask = value(args, "--task");
  if (!rawTask) throw new Error(`--task is required\n${EXEC_USAGE}`);
  if (!/^[1-9]\d*$/.test(rawTask)) throw new Error("--task must be a positive integer");
  const retry = args.includes("--retry");
  const feedback = value(args, "--feedback");
  if (retry !== (feedback !== undefined)) {
    throw new Error("--retry and --feedback <file> go together");
  }
  return {
    module,
    task: Number(rawTask),
    retry,
    clean: args.includes("--clean"),
    feedback,
    harenDir: harenDirFlag(args),
  };
}

export interface ExecDeps {
  cwd?: string;
  resolveHost?: HostLookup;
  processEnv?: Record<string, string | undefined>;
}

export async function exec(args: string[], deps: ExecDeps = {}): Promise<void> {
  const cwd = deps.cwd ?? process.cwd();
  const a = parseExecArgs(args);
  const location = await resolveHarenDir(cwd, { harenDir: a.harenDir, env: process.env });
  if (!location) throw new Error("No haren folder found. Run `haren init` first.");
  const target = {
    harenDir: location.harenDir,
    module: a.module,
    task: a.task,
    resolveHost: deps.resolveHost,
  };
  if (a.clean) {
    await cleanExec(target);
    console.log(
      `  Removed the worktree and branch of ${a.module} task ${a.task}; run files moved to cleaned-<time>/`,
    );
    return;
  }
  const { result, resultPath } = await runExec({
    ...target,
    retry: a.retry,
    feedbackPath: a.feedback ? resolve(cwd, a.feedback) : undefined,
    processEnv: deps.processEnv,
  });
  console.log(`  ${relative(cwd, resultPath)}`);
  console.log(`  ${result.pass ? "PASS" : "FAIL"}`);
}
