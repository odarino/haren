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
}

/** argv plus an optional stdin payload. Hosts that read the prompt from stdin keep it out of argv. */
export interface ExecSpec {
  argv: string[];
  stdin?: string;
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
  /** A log line that means the runner did no work (it can still exit 0). */
  execFailure?: RegExp;
  /** Printed by init when level < 3. */
  gateNote?: string;
}
