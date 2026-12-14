import { existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import { mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { getHost } from "../hosts/registry";
import { type HostAdapter, toExecSpec } from "../hosts/types";
import { resolveContentDir } from "../lib/content-dir";
import { appendEvent } from "../workspace/events";
import { runGit } from "../workspace/git";
import { type Manifest, normalizeRepos, parseManifest } from "../workspace/manifest";
import { type Progress, readProgress } from "../workspace/progress";
import { renderBrief } from "./brief";
import {
  type ExecutorConfig,
  readExecutorConfig,
  referencedVars,
  requireMultiModel,
  resolveEnv,
} from "./config";
import {
  getDriver,
  type LauncherDriver,
  readLauncherState,
  runInLauncher,
  type Sh,
  sessionName,
} from "./launcher";
import {
  type ExecResult,
  checkRunAllowed,
  isPass,
  nextRun,
  quotaRunCount,
  writeResult,
} from "./runs";
import { resolvePosixShell } from "./shell";
import { runWithTimeout } from "./spawn";
import { type PlanTask, findTask, resolveTaskRepo } from "./task";
import { findViolations } from "./violations";
import {
  assertClean,
  baseBranch,
  baseStatus,
  commitAll,
  diffInfo,
  ensureWorktree,
  removeWorktree,
  worktreePath,
} from "./worktree";

export type HostLookup = (id: string) => HostAdapter | undefined;

export interface ExecTarget {
  harenDir: string;
  module: string;
  task: number;
  resolveHost?: HostLookup;
  /** Test override: runs the launcher tool commands. */
  launcherSh?: Sh;
  /** Test override: finds a binary on PATH. */
  which?: (bin: string) => string | null;
  /** Test override: the POSIX shell (default: resolvePosixShell()). */
  shell?: string;
  /** Test override: the home folder for runner settings (trustWorktree). */
  home?: string;
}

export interface RunExecOptions extends ExecTarget {
  retry?: boolean;
  /** Path of a feedback file; its text goes into the brief. */
  feedbackPath?: string;
  processEnv?: Record<string, string | undefined>;
  now?: () => Date;
  /** Test override for the timeout (timeoutMinutes cannot go below 1). */
  timeoutMs?: number;
  killGraceMs?: number;
  /** Set by haren when it reruns after a quota stop: the model to use instead. */
  quotaModel?: string;
  /** Test override: how often the quota watch reads the logs. */
  quotaPollMs?: number;
}

const RUN_STATUSES = ["planned", "implementing"];

async function readManifest(harenDir: string): Promise<Manifest> {
  const path = join(harenDir, "manifest.yaml");
  if (!existsSync(path)) throw new Error(`No manifest.yaml in ${harenDir}`);
  return parseManifest(await readFile(path, "utf-8"));
}

function checkModuleStatus(progress: Progress, module: string): void {
  const status = progress.modules?.[module]?.status;
  if (!status) throw new Error(`Module "${module}" is not in progress.json`);
  if (!RUN_STATUSES.includes(status)) {
    throw new Error(
      `Module "${module}" has status "${status}"; haren exec needs ${RUN_STATUSES.join(" or ")}. Run the plan phase first.`,
    );
  }
}

/** Active plan folder: `iteration-<N>/` when iterations are on and the folder exists. */
export function activePlanDir(
  harenDir: string,
  manifest: Manifest,
  progress: Progress,
  module: string,
): string {
  const root = join(harenDir, "artifacts", "04-plans", module);
  const it = manifest.iterations as { enabled?: unknown } | undefined;
  const n = progress.currentIteration;
  if (it && it.enabled === true && (typeof n === "number" || typeof n === "string")) {
    const dir = join(root, `iteration-${n}`);
    if (existsSync(join(dir, "tasks.md"))) return dir;
  }
  return root;
}

async function frontMatterRepos(harenDir: string, module: string): Promise<string[]> {
  const path = join(harenDir, "artifacts", "03-modules", module, "module.md");
  if (!existsSync(path)) return [];
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(await readFile(path, "utf-8"));
  if (!m) return [];
  const data = Bun.YAML.parse(m[1]) as { repos?: unknown } | null;
  const repos = data?.repos;
  if (Array.isArray(repos)) return repos.filter((r): r is string => typeof r === "string");
  if (repos && typeof repos === "object") return Object.keys(repos);
  return [];
}

/** Module repo keys: progress.json `modules.<m>.repos`, else `module.md` front matter. */
async function moduleRepoKeys(harenDir: string, progress: Progress, module: string) {
  const fromProgress = progress.modules?.[module]?.repos;
  if (fromProgress && fromProgress.length > 0) return fromProgress;
  return frontMatterRepos(harenDir, module);
}

/** Repo key → absolute repo folder. `default` (or no repos) = the git repo holding the haren folder. */
async function repoPath(harenDir: string, manifest: Manifest, key: string): Promise<string> {
  const repos = normalizeRepos(manifest.repos);
  const entry = repos[key];
  if (entry) return resolve(harenDir, entry.path);
  if (key !== "default") throw new Error(`Repo "${key}" is not in manifest.yaml repos`);
  const r = await runGit(["rev-parse", "--show-toplevel"], harenDir);
  if (!r.ok || !r.stdout) {
    throw new Error(`${harenDir} is not inside a git repository; add the module's repo to repos`);
  }
  return r.stdout;
}

interface TaskContext {
  manifest: Manifest;
  planDir: string;
  task: PlanTask;
  repo: string;
}

async function loadTask(t: ExecTarget, manifest: Manifest, progress: Progress) {
  const planDir = activePlanDir(t.harenDir, manifest, progress, t.module);
  const tasksPath = join(planDir, "tasks.md");
  if (!existsSync(tasksPath)) throw new Error(`No tasks.md at ${tasksPath}`);
  const task = findTask(await readFile(tasksPath, "utf-8"), t.task);
  if (!task) throw new Error(`Task ${t.task} not found in ${tasksPath}`);
  const key = resolveTaskRepo(task, await moduleRepoKeys(t.harenDir, progress, t.module));
  const repo = await repoPath(t.harenDir, manifest, key);
  return { planDir, task, repo };
}

async function loadContext(t: ExecTarget): Promise<TaskContext & { progress: Progress }> {
  const manifest = await readManifest(t.harenDir);
  const progress = await readProgress(join(t.harenDir, "progress.json"));
  return { manifest, progress, ...(await loadTask(t, manifest, progress)) };
}

export function execDir(harenDir: string, module: string, n: number): string {
  return join(harenDir, "artifacts", "05-exec", module, String(n));
}

async function briefTemplate(harenDir: string): Promise<string> {
  const local = join(harenDir, "templates", "task-brief.md");
  if (existsSync(local)) return readFile(local, "utf-8");
  return readFile(join(resolveContentDir(), "templates", "task-brief.md"), "utf-8");
}

function real(p: string): string {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
}

/** Haren folder relative to the repo root, or null when it is outside the repo. */
function harenDirInRepo(repo: string, harenDir: string): string | null {
  const rel = relative(real(repo), real(harenDir));
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return null;
  return rel.split("\\").join("/");
}

async function writeBrief(
  opts: RunExecOptions,
  ctx: TaskContext,
  dir: string,
  run: number,
): Promise<string> {
  const feedback = opts.feedbackPath ? await readFile(opts.feedbackPath, "utf-8") : undefined;
  const brief = renderBrief(await briefTemplate(opts.harenDir), {
    task: ctx.task,
    specPath: join(opts.harenDir, "artifacts", "03-modules", opts.module, "spec.md"),
    designPath: join(ctx.planDir, "design.md"),
    harenDir: harenDirInRepo(ctx.repo, opts.harenDir) ?? opts.harenDir,
    feedback,
  });
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `brief-${run}.md`), brief);
  return brief;
}

async function emit(
  opts: RunExecOptions,
  type: "exec.started" | "exec.finished" | "exec.quota",
  data: Record<string, unknown>,
): Promise<void> {
  const dir = join(opts.harenDir, "events");
  await mkdir(dir, { recursive: true });
  await appendEvent(join(dir, "events.jsonl"), {
    type,
    module: opts.module,
    feature: String(opts.task),
    phase: "implement",
    timestamp: (opts.now ?? (() => new Date()))().toISOString(),
    data,
  });
}

function loadConfig(manifest: Manifest, opts: RunExecOptions) {
  requireMultiModel(manifest);
  const lookup = opts.resolveHost ?? getHost;
  const config = readExecutorConfig(manifest, lookup);
  const host = lookup(config.runner);
  if (!host?.exec) throw new Error(`Runner ${config.runner} has no exec()`);
  return { config, host: host as HostAdapter & Required<Pick<HostAdapter, "exec">> };
}

async function prepareRun(opts: RunExecOptions, ctx: TaskContext, config: ExecutorConfig) {
  if (!ctx.task.test) throw new Error(`Task ${ctx.task.number} has no **Test:** line`);
  const base = await baseBranch(ctx.repo);
  const dir = execDir(opts.harenDir, opts.module, opts.task);
  const run = await nextRun(dir);
  // Runs that stopped on a quota do not count; a quota rerun needs no --retry.
  const quotaRuns = await quotaRunCount(dir);
  const counted = run - quotaRuns;
  checkRunAllowed({
    run: counted,
    retry: opts.retry === true || (opts.quotaModel !== undefined && counted > 1),
    maxRetries: config.maxRetries,
  });
  // A new worktree starts from the base commit: uncommitted base work would be missing.
  const exists = existsSync(worktreePath(ctx.repo, opts.module, opts.task, config.worktreeDir));
  if (run === 1 || !exists) await assertClean(ctx.repo, harenDirInRepo(ctx.repo, opts.harenDir));
  const wt = await ensureWorktree(ctx.repo, opts.module, opts.task, base, config.worktreeDir);
  return { base, dir, run, wt, quotaRuns };
}

/** The launcher driver, or undefined for `none`. Fails when the tool is not on PATH. */
function launcherFor(config: ExecutorConfig, t: ExecTarget): LauncherDriver | undefined {
  const driver = getDriver(config.launcher, t.launcherSh);
  if (!driver) return undefined;
  const which = t.which ?? ((b: string) => Bun.which(b));
  if (!which(driver.binary)) {
    throw new Error(
      `launcher ${driver.id} needs \`${driver.binary}\` on PATH: ${driver.installHint}`,
    );
  }
  return driver;
}

/** Fails before any worktree is made when the runner's binary is not on PATH. */
function checkRunnerOnPath(host: HostAdapter, config: ExecutorConfig, t: ExecTarget): void {
  const bin = toExecSpec(host.exec!({ prompt: "", cwd: "", model: config.model })).argv[0];
  const which = t.which ?? ((b: string) => Bun.which(b));
  if (bin && !which(bin)) {
    const hint = host.execInstallHint ? `: ${host.execInstallHint}` : "";
    throw new Error(`runner ${host.id} needs \`${bin}\` on PATH${hint}`);
  }
}

type QuotaHit = { line: string; resets?: string };

/** Size of each file in the runner's log folder now: the watch reads only what comes after. */
function logOffsets(host: HostAdapter, logPath: string, home: string): Map<string, number> {
  const sizes = new Map<string, number>();
  const dir = host.execQuota?.logDir?.(home);
  const files = [logPath];
  if (dir && existsSync(dir)) for (const n of readdirSync(dir)) files.push(join(dir, n));
  for (const f of files) {
    try {
      sizes.set(f, statSync(f).size);
    } catch {}
  }
  return sizes;
}

/**
 * Reads what the run log and the runner's own log files got after the run started, until
 * it finds a quota line. Old text stays out: an earlier run's quota line (an agy log file
 * that is still written to, or the shared cli.log) must not stop this run.
 */
function watchQuota(
  host: HostAdapter,
  logPath: string,
  home: string,
  offsets: Map<string, number>,
  pollMs: number,
): { stop: () => void; signal: AbortSignal; hit: () => QuotaHit | undefined } {
  const ctl = new AbortController();
  let found: QuotaHit | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const q = host.execQuota;
  const check = async (): Promise<void> => {
    if (!q) return;
    const files = [logPath];
    const dir = q.logDir?.(home);
    if (dir && existsSync(dir)) for (const n of await readdir(dir)) files.push(join(dir, n));
    for (const f of files) {
      if (!existsSync(f)) continue;
      const m = q.pattern.exec(
        await Bun.file(f)
          .slice(offsets.get(f) ?? 0)
          .text(),
      );
      if (m) {
        const line = m[0].trim();
        const resets = q.resets?.exec(line)?.[1];
        found = resets ? { line, resets } : { line };
        ctl.abort();
        return;
      }
    }
  };
  const loop = async () => {
    await check().catch(() => {});
    if (!found && !stopped) timer = setTimeout(loop, pollMs);
  };
  if (q) timer = setTimeout(loop, pollMs);
  return {
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
    signal: ctl.signal,
    hit: () => found,
  };
}

async function findRunnerError(host: HostAdapter, logPath: string): Promise<string | undefined> {
  if (!host.execFailure?.length) return undefined;
  const log = Bun.file(logPath);
  if (!(await log.exists())) return undefined;
  const text = await log.text();
  for (const re of host.execFailure) {
    const m = re.exec(text);
    if (m) return m[0].trim();
  }
  return undefined;
}

export async function runExec(
  opts: RunExecOptions,
): Promise<{ result: ExecResult; resultPath: string }> {
  const manifest = await readManifest(opts.harenDir);
  const { config, host } = loadConfig(manifest, opts);
  const progress = await readProgress(join(opts.harenDir, "progress.json"));
  checkModuleStatus(progress, opts.module);
  const ctx = { manifest, ...(await loadTask(opts, manifest, progress)) };
  const env = resolveEnv(config.env, opts.processEnv ?? process.env);
  const driver = launcherFor(config, opts);
  const shell = opts.shell ?? resolvePosixShell();
  const model = opts.quotaModel ?? config.model;
  checkRunnerOnPath(host, config, opts);

  const { base, dir, run, wt, quotaRuns } = await prepareRun(opts, ctx, config);
  const brief = await writeBrief(opts, ctx, dir, run);
  const briefPath = join(dir, `brief-${run}.md`);
  const doneFile = join(dir, `run-${run}.done`);
  const interactive = driver && host.interactive ? { briefPath, doneFile } : undefined;
  const spec = host.exec({
    prompt: brief,
    cwd: wt.path,
    model,
    effort: config.effort,
    env,
    ...(interactive ? { interactive } : {}),
  });
  const { argv, stdin, tty } = toExecSpec(spec);
  await emit(opts, "exec.started", { run, runner: config.runner, model: model ?? null });

  const logPath = join(dir, `run-${run}.log`);
  const timeoutMs = opts.timeoutMs ?? config.timeoutMinutes * 60_000;
  const spawnOpts = { cwd: wt.path, env, timeoutMs, logPath, killGraceMs: opts.killGraceMs };
  const before = await harenSnapshot(opts.harenDir);
  const harenRel = harenDirInRepo(ctx.repo, opts.harenDir);
  // A runner can pick the main checkout as its workspace: watch it too.
  const baseBefore = await baseStatus(ctx.repo, harenRel);
  const untrust =
    config.trustWorktree && host.trustWorkspace
      ? await host.trustWorkspace(wt.path, opts.home)
      : undefined;
  const home = opts.home ?? homedir();
  const quota = watchQuota(
    host,
    logPath,
    home,
    logOffsets(host, logPath, home),
    opts.quotaPollMs ?? 5000,
  );
  let exec: Awaited<ReturnType<typeof runWithTimeout>>;
  try {
    exec = driver
      ? await runInLauncher({
          driver,
          name: sessionName(opts.module, opts.task),
          cwd: wt.path,
          repo: ctx.repo,
          argv,
          // The brief file holds the same text as stdin.
          stdinFile: stdin === undefined || tty ? undefined : briefPath,
          doneFile: tty ? doneFile : undefined,
          env,
          dir,
          run,
          logPath,
          timeoutMs,
          shell,
          signal: quota.signal,
        })
      : await runWithTimeout(argv, { ...spawnOpts, stdin, signal: quota.signal });
  } finally {
    quota.stop();
    await untrust?.();
  }
  const quotaHit = quota.hit();
  const runnerError = await findRunnerError(host, logPath);
  const harenChanged = diffSnapshot(before, await harenSnapshot(opts.harenDir));
  const baseAfter = await baseStatus(ctx.repo, harenRel);
  const baseChanged = [...baseAfter].filter((l) => !baseBefore.has(l)).map((l) => l.slice(3));
  const commit = await commitAll(wt.path, `exec(${opts.module}): task ${opts.task} run ${run}`);
  const test = ctx.task.test ?? "";
  // The test command gets no executor env and not the variables it reads, so tests never see the secrets.
  const unsetEnv = referencedVars(config.env);
  // After a quota stop the work is unfinished: the next model goes on in the same worktree.
  const tests = quotaHit
    ? { exitCode: null }
    : await runWithTimeout([shell, "-c", test], { ...spawnOpts, env: {}, unsetEnv });

  const diff = await diffInfo(ctx.repo, base, wt.branch);
  const violations = [
    ...findViolations(diff.paths, { harenDirRel: harenDirInRepo(ctx.repo, opts.harenDir) }),
    ...harenChanged.map((path) => ({ path, reason: "haren folder changed during the run" })),
    ...baseChanged.map((path) => ({
      path,
      reason:
        "base checkout changed during the run (the runner edited the main repo, not the worktree)",
    })),
  ];
  const partial: Omit<ExecResult, "pass"> = {
    run,
    runner: config.runner,
    ...(model ? { model } : {}),
    exitCode: exec.exitCode,
    ...(runnerError ? { runnerError } : {}),
    ...(quotaHit ? { quotaExhausted: quotaHit } : {}),
    timedOut: exec.timedOut,
    tests: { command: test, exitCode: tests.exitCode },
    violations,
    diffStat: { files: diff.files, insertions: diff.insertions, deletions: diff.deletions },
    baseBranch: base,
    branch: wt.branch,
    worktree: relative(ctx.repo, wt.path),
    commit,
    log: relative(opts.harenDir, logPath),
    // Quota runs (earlier ones and this one) do not use a retry.
    retriesLeft: Math.max(0, 1 + config.maxRetries - (run - quotaRuns - (quotaHit ? 1 : 0))),
  };
  const result: ExecResult = { ...partial, pass: isPass(partial) };
  const resultPath = await writeResult(dir, result);
  await emit(opts, "exec.finished", {
    run,
    runner: config.runner,
    pass: result.pass,
    timedOut: result.timedOut,
  });
  if (quotaHit) {
    const chain = [config.model, ...config.fallbackModels];
    const next = chain[chain.indexOf(model) + 1];
    await emit(opts, "exec.quota", { run, model: model ?? null, next: next ?? null });
    if (next !== undefined) {
      return runExec({ ...opts, quotaModel: next, feedbackPath: undefined });
    }
  }
  return { result, resultPath };
}

/**
 * Remove the worktree and the `exec/...` branch. The run files move to
 * `cleaned-<time>/`, so the next run starts again at 1 and the evidence stays.
 */
export async function cleanExec(opts: ExecTarget & { now?: () => Date }): Promise<void> {
  const { repo } = await loadContext(opts);
  await removeWorktree(repo, opts.module, opts.task);
  const dir = execDir(opts.harenDir, opts.module, opts.task);
  // The session of a launcher run stays for the user to read; --clean removes it.
  const state = await readLauncherState(join(dir, "launcher.json"));
  const driver = state
    ? getDriver(state.launcher as ExecutorConfig["launcher"], opts.launcherSh)
    : undefined;
  if (state && driver) await driver.remove(state.name, state.handle);
  const runFiles = existsSync(dir)
    ? (await readdir(dir)).filter(
        (n) => /^(?:result|brief|run|feedback)-\d+\./.test(n) || n === "launcher.json",
      )
    : [];
  if (runFiles.length === 0) return;
  const stamp = (opts.now ?? (() => new Date()))().toISOString().replace(/[:.]/g, "-");
  const archive = join(dir, `cleaned-${stamp}`);
  await mkdir(archive, { recursive: true });
  for (const n of runFiles) await rename(join(dir, n), join(archive, n));
}

/** Files of the haren folder with size and mtime, except the files exec itself writes. */
async function harenSnapshot(harenDir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  // .git: git writes objects there on its own (gc, a commit just before the run).
  const skip = [join("artifacts", "05-exec"), "events", ".git"];
  const walk = async (rel: string): Promise<void> => {
    if (skip.includes(rel)) return;
    let names: string[];
    try {
      names = await readdir(join(harenDir, rel));
    } catch {
      return;
    }
    for (const n of names) {
      const r = rel ? join(rel, n) : n;
      const st = await stat(join(harenDir, r)).catch(() => null);
      if (!st) continue;
      if (st.isDirectory()) await walk(r);
      else out.set(r, `${st.size}:${st.mtimeMs}`);
    }
  };
  await walk("");
  return out;
}

function diffSnapshot(a: Map<string, string>, b: Map<string, string>): string[] {
  const changed = new Set<string>();
  for (const [k, v] of a) if (b.get(k) !== v) changed.add(k);
  for (const k of b.keys()) if (!a.has(k)) changed.add(k);
  return [...changed].sort();
}
