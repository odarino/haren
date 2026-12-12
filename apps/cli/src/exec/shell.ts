import { existsSync } from "node:fs";
import { win32 } from "node:path";

export interface ShellEnv {
  platform: NodeJS.Platform;
  which: (bin: string) => string | null;
  exists: (path: string) => boolean;
  env: Record<string, string | undefined>;
}

const realShellEnv = (): ShellEnv => ({
  platform: process.platform,
  which: (b) => Bun.which(b),
  exists: existsSync,
  env: process.env,
});

/** WSL's bash.exe sees a different file system: never use it. */
function isWslBash(path: string): boolean {
  return /\\(system32|windowsapps)\\/i.test(path);
}

/**
 * The POSIX shell that runs run-<n>.sh and the task's test command.
 * `sh` on POSIX. On Windows: bash/sh on PATH (not WSL), else Git Bash. Throws when none is found.
 */
export function resolvePosixShell(e: ShellEnv = realShellEnv()): string {
  if (e.platform !== "win32") return "sh";
  for (const bin of ["bash", "sh"]) {
    const p = e.which(bin);
    if (p && !isWslBash(p)) return p;
  }
  const roots = [
    e.env.ProgramFiles,
    e.env["ProgramFiles(x86)"],
    e.env.LOCALAPPDATA && win32.join(e.env.LOCALAPPDATA, "Programs"),
  ].filter((r): r is string => !!r);
  if (!roots.includes("C:\\Program Files")) roots.push("C:\\Program Files");
  for (const root of roots) {
    const p = win32.join(root, "Git", "bin", "bash.exe");
    if (e.exists(p)) return p;
  }
  throw new Error(
    "haren exec needs a POSIX shell (bash or sh) for the run script and the test command: install Git for Windows (Git Bash) or put bash on PATH",
  );
}

/** A path as the POSIX shell sees it: `C:\a\b` becomes `/c/a/b` on Windows. */
export function toShPath(p: string, platform: NodeJS.Platform = process.platform): string {
  if (platform !== "win32") return p;
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(p);
  const rest = (m ? m[2]! : p).replace(/\\/g, "/");
  return m ? `/${m[1]!.toLowerCase()}/${rest}` : rest;
}

/** A Windows PATH (`;`-separated) as a POSIX PATH. */
export function toShPathList(list: string, platform: NodeJS.Platform = process.platform): string {
  if (platform !== "win32") return list;
  return list
    .split(";")
    .filter(Boolean)
    .map((p) => toShPath(p, platform))
    .join(":");
}
