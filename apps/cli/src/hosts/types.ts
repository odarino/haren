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
  env?: Record<string, string>;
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
  exec?(input: ExecInput): string[];
  /** Printed by init when level < 3. */
  gateNote?: string;
}
