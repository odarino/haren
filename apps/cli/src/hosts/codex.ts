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
  detect: (ws) => existsSync(join(ws, ".codex")),
  exec: ({ prompt, cwd, model }) => [
    "codex",
    "exec",
    ...(model ? ["-m", model] : []),
    "-C",
    cwd,
    "-s",
    "workspace-write",
    prompt,
  ],
};
