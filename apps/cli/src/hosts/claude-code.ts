import { existsSync } from "fs";
import { join } from "path";
import { mergeClaudeSettings } from "../workspace/root-files";
import { gateCommand } from "../workspace/templates";
import { frameworkCopies, instructionBlock } from "./shared";
import type { HostAdapter } from "./types";

export const claudeCode: HostAdapter = {
  id: "claude-code",
  label: "Claude Code CLI / IDE extension",
  experimental: false,
  level: 3,
  roots: ["CLAUDE.md", ".claude/"],
  files(ctx) {
    const command = gateCommand(ctx.harenName);
    return [
      instructionBlock("CLAUDE.md", ctx),
      { path: ".claude/settings.json", make: (old) => mergeClaudeSettings(old, command) },
      ...frameworkCopies(".claude", ctx),
    ];
  },
  detect: (ws) =>
    existsSync(join(ws, "CLAUDE.md")) || existsSync(join(ws, ".claude", "settings.json")),
};
