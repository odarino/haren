import { existsSync } from "fs";
import { join } from "path";
import { mergeClaudeSettings } from "../workspace/root-files";
import { claudeGateCommand } from "../workspace/templates";
import { frameworkCopies, instructionBlock } from "./shared";
import type { HostAdapter } from "./types";

export const claudeCode: HostAdapter = {
  id: "claude-code",
  label: "Claude Code CLI / IDE extension",
  experimental: false,
  level: 3,
  roots: ["CLAUDE.md", ".claude/"],
  files(ctx) {
    const command = claudeGateCommand(ctx.harenName);
    return [
      instructionBlock("CLAUDE.md", ctx),
      { path: ".claude/settings.json", make: (old) => mergeClaudeSettings(old, command) },
      ...frameworkCopies(".claude", ctx),
    ];
  },
  /** `env` (for example ANTHROPIC_BASE_URL) is passed by the caller to the process. */
  /**
   * Headless mode refuses edits and shell without a permission mode. The brief goes on stdin:
   * argv is visible to `ps` and hits the Windows command-line limit.
   */
  exec: ({ prompt, model }) => ({
    argv: [
      "claude",
      "-p",
      "--permission-mode",
      "acceptEdits",
      "--allowedTools",
      "Bash",
      ...(model ? ["--model", model] : []),
    ],
    stdin: prompt,
  }),
  detect: (ws) =>
    existsSync(join(ws, "CLAUDE.md")) || existsSync(join(ws, ".claude", "settings.json")),
};
