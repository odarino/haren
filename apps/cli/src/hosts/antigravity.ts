import { existsSync } from "fs";
import { mkdir, readFile, writeFile } from "fs/promises";
import { homedir } from "os";
import { dirname, join } from "path";
import { agentFiles, GATE_NOTE_NO_HOOK, instructionBlock, skillFiles } from "./shared";
import type { HostAdapter } from "./types";

/**
 * Google Antigravity CLI (binary `agy`). It reads AGENTS.md, `.agents/skills/` and
 * `.agents/agents/`. It uses the Google AI Pro / Ultra quota, not an API key.
 */
const AGY_FLAGS = [
  "--mode",
  "accept-edits",
  "--settings",
  // read_file(*): the brief points at specs outside the worktree, and a headless read
  // outside the workspace is auto-denied (agy then exits 0 with no output).
  JSON.stringify({ permissions: { allow: ["command(*)", "read_file(*)"] } }),
];

/** agy keeps its trust list here; it trusts exact paths only, not subfolders (agy 1.5.x). */
export function agySettingsPath(home: string = homedir()): string {
  return join(home, ".gemini", "antigravity-cli", "settings.json");
}

async function readSettings(file: string): Promise<Record<string, unknown>> {
  if (!existsSync(file)) return {};
  const text = await readFile(file, "utf8");
  let data: unknown;
  try {
    data = text.trim() ? JSON.parse(text) : {};
  } catch {
    throw new Error(`cannot parse ${file}; trustWorktree leaves it unchanged`);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(`${file} is not a JSON object; trustWorktree leaves it unchanged`);
  }
  return data as Record<string, unknown>;
}

function trustList(s: Record<string, unknown>, file: string): string[] {
  const list = s.trustedWorkspaces ?? [];
  if (!Array.isArray(list)) throw new Error(`${file}: trustedWorkspaces is not a list`);
  return list as string[];
}

/** Add the exact path to trustedWorkspaces. The undo reads the file again and removes only that path. */
export async function trustAgyWorkspace(path: string, home?: string): Promise<() => Promise<void>> {
  const file = agySettingsPath(home);
  const settings = await readSettings(file);
  const list = trustList(settings, file);
  if (list.includes(path)) return async () => {};
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    JSON.stringify({ ...settings, trustedWorkspaces: [...list, path] }, null, 2) + "\n",
  );
  return async () => {
    const now = await readSettings(file);
    const rest = trustList(now, file).filter((p) => p !== path);
    await writeFile(file, JSON.stringify({ ...now, trustedWorkspaces: rest }, null, 2) + "\n");
  };
}

const EFFORT_SUFFIX = /-(?:none|low|medium|high|xhigh|max)$/;

export function modelHasEffort(model?: string): boolean {
  return !!model && EFFORT_SUFFIX.test(model);
}

export const antigravity: HostAdapter = {
  id: "antigravity",
  label: "Antigravity CLI",
  experimental: true,
  level: 2,
  roots: ["AGENTS.md", ".agents/"],
  files: (ctx) => [
    instructionBlock("AGENTS.md", ctx),
    ...skillFiles(".agents", ctx),
    ...agentFiles(".agents/agents", ctx),
  ],
  detect: (ws) => existsSync(join(ws, ".agents", "agents")),
  /**
   * A prompt on stdin (pipe or file) with no `-p` starts print mode, so the brief stays out
   * of argv. Do not add `--print`: it takes the next word as the prompt (checked on agy 1.5.27). cwd is set by the caller. Headless runs
   * auto-deny what needs approval: accept-edits allows workspace edits, and the allow
   * rule lets the executor run the test command. Edits outside the workspace stay denied.
   */
  exec: ({ prompt, cwd, model, effort, interactive }) => {
    const argv = [
      "agy",
      ...AGY_FLAGS,
      ...(model ? ["--model", model] : []),
      // A model id can hold the effort (gemini-4-neon-medium): agy then rejects --effort.
      ...(effort && !modelHasEffort(model) ? ["--effort", effort] : []),
    ];
    if (!interactive) return { argv, stdin: prompt };
    // In a launcher session: the TUI shows the work live. It does not exit after the turn,
    // so the last step writes the done file (`echo >` works in sh, cmd and PowerShell) that ends the run for haren.
    // The TUI can take the main checkout as its workspace (seen on Windows): name the worktree.
    const start =
      `Your working directory is ${cwd} (a git worktree). Create and edit files only under it, ` +
      `never in the main checkout of the same repo. ` +
      `Read the task brief at ${interactive.briefPath} and do the task it describes. ` +
      `When everything is finished and no background task is left, run this shell command as your last step: ` +
      `echo done > "${interactive.doneFile.replace(/\\/g, "/")}"`;
    return { argv: [...argv, "-i", start], tty: true };
  },
  execFailure: [/^.*no output produced.*$/m, /^.*waiting for \d+ background task.*$/m],
  interactive: true,
  // The agent loop error, not the startup side call that also logs a 429 and is harmless.
  execQuota: {
    pattern: /^E\d{4} .*agent executor error: .*ResourceExhausted, HTTP 429.*$/m,
    resets: /Resets in ([0-9hms]+)/,
    logDir: (home) => join(home, ".gemini", "antigravity-cli", "log"),
  },
  trustWorkspace: trustAgyWorkspace,
  execInstallHint:
    "install the Antigravity CLI; on Windows run `agy install` or add %LOCALAPPDATA%\\agy\\bin to PATH",
  gateNote: GATE_NOTE_NO_HOOK,
};
