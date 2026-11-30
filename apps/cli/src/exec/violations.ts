export interface Violation {
  path: string;
  reason: string;
}

function under(p: string, dir: string): boolean {
  return p === dir || p.startsWith(`${dir}/`);
}

export function findViolations(paths: string[], opts: { harenDirRel: string | null }): Violation[] {
  const harenDir = opts.harenDirRel?.replace(/^(\.\/)+/, "").replace(/\/+$/, "") || null;
  const out: Violation[] = [];
  for (const path of paths) {
    const p = path.replace(/^(\.\/)+/, "");
    let reason: string | undefined;
    if (p.startsWith("/") || /^[A-Za-z]:[\\/]/.test(p)) reason = "absolute path";
    else if (p.split(/[\\/]/).includes("..")) reason = "outside the repo";
    else if (harenDir && under(p, harenDir)) reason = "haren folder";
    else if (under(p, ".haren-worktrees")) reason = "worktree folder";
    if (reason) out.push({ path, reason });
  }
  return out;
}
