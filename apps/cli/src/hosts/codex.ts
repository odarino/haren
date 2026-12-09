import { existsSync } from "fs";
import { join } from "path";
import { gateCommand } from "../workspace/templates";
import { agentFiles, agentToToml, claudeStyleHook, instructionBlock, skillFiles } from "./shared";
import type { HostAdapter } from "./types";

export const codex: HostAdapter = {
  id: "codex",
  label: "OpenAI Codex CLI",
  experimental: true,
  level: 3,
  roots: ["AGENTS.md", ".agents/", ".codex/"],
  files: (ctx) => [
    instructionBlock("AGENTS.md", ctx),
    ...skillFiles(".agents", ctx),
    ...agentFiles(".codex/agents", ctx, agentToToml, "toml"),
    claudeStyleHook(".codex/hooks.json", "Bash|apply_patch", gateCommand(ctx.harenName, "codex")),
  ],
  gateNote:
    "Codex runs a new project hook only after you review it. Run codex here once, open /hooks and trust the haren gate. Until then the gate works only through the instructions.",
  detect: (ws) => existsSync(join(ws, ".codex")),
  /** PROMPT `-` makes codex read the brief from stdin, so it stays out of argv. */
  exec: ({ prompt, cwd, model }) => ({
    argv: [
      "codex",
      "exec",
      ...(model ? ["-m", model] : []),
      "-C",
      cwd,
      "-s",
      "workspace-write",
      "-",
    ],
    stdin: prompt,
  }),
};
