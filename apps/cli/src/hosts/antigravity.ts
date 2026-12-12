import { existsSync } from "fs";
import { join } from "path";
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
      ...(effort ? ["--effort", effort] : []),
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
  execInstallHint:
    "install the Antigravity CLI; on Windows run `agy install` or add %LOCALAPPDATA%\\agy\\bin to PATH",
  gateNote: GATE_NOTE_NO_HOOK,
};
