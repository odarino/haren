import type { FrameworkFile } from "../workspace/root-files";

export interface InstallContext {
  workspaceDir: string;
  harenDir: string;
  /** The haren folder path relative to the workspace, with "/" separators. */
  harenName: string;
  framework: FrameworkFile[];
}

export interface FileSpec {
  path: string;
  make: (old: string | null) => string;
  markdown?: boolean;
  group?: string;
}

export interface ExecInput {
  prompt: string;
  cwd: string;
  model?: string;
  /** Reasoning effort (models.executor.effort); hosts with no effort flag ignore it. */
  effort?: string;
  env?: Record<string, string>;
  /**
   * Set when the run is in a launcher session and the host supports `interactive`: start the
   * runner's TUI on a short prompt that points at the brief file, and tell it to create
   * `doneFile` as its last step (the TUI does not exit by itself).
   */
  interactive?: { briefPath: string; doneFile: string };
}

/** argv plus an optional stdin payload. Hosts that read the prompt from stdin keep it out of argv. */
export interface ExecSpec {
  argv: string[];
  stdin?: string;
  /** The runner needs the terminal (TUI): no stdin redirect and no pipe to the log. */
  tty?: boolean;
}

/** Normalize an exec() result: a bare argv has no stdin. */
export function toExecSpec(spec: string[] | ExecSpec): ExecSpec {
  return Array.isArray(spec) ? { argv: spec } : spec;
}

export interface HostAdapter {
  id: string;
  label: string;
  experimental: boolean;
  level: 1 | 2 | 3;
  /** Paths this host may write. An entry ending in "/" is a folder; others are files. */
  roots: string[];
  files(ctx: InstallContext): FileSpec[];
  /** Only used for legacy workspaces with no `hosts:` list. */
  detect(workspaceDir: string): boolean;
  exec?(input: ExecInput): string[] | ExecSpec;
  /** Shown when the exec binary is not on PATH. */
  execInstallHint?: string;
  /** Log lines that mean the run did not finish cleanly (the runner can still exit 0). */
  execFailure?: RegExp[];
  /**
   * How to see that the runner stopped on a usage quota. haren reads the run log and, when
   * `logDir` is set, the runner's own log files written during the run.
   */
  execQuota?: { pattern: RegExp; resets?: RegExp; logDir?: (home: string) => string };
  /** exec() honors `interactive` (a TUI in launcher sessions). */
  interactive?: boolean;
  /**
   * Opt-in (`models.executor.trustWorktree`): mark `path` as trusted in the runner's own
   * settings before the run. Returns the undo, which removes only what it added.
   */
  trustWorkspace?(path: string, home?: string): Promise<() => Promise<void>>;
  /** Printed by init when level < 3. */
  gateNote?: string;
}
