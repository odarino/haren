import { existsSync } from "fs";
import { join } from "path";
import { gateCommand } from "../workspace/templates";
import { agentFiles, claudeStyleHook, instructionBlock, skillFiles } from "./shared";
import type { HostAdapter } from "./types";

export const qwenCode: HostAdapter = {
  id: "qwen-code",
  label: "Qwen Code CLI",
  experimental: true,
  level: 3,
  roots: ["AGENTS.md", ".agents/", ".qwen/"],
  files: (ctx) => [
    instructionBlock("AGENTS.md", ctx),
    ...skillFiles(".agents", ctx),
    ...agentFiles(".qwen/agents", ctx),
    claudeStyleHook(
      ".qwen/settings.json",
      "run_shell_command|edit|write_file",
      gateCommand(ctx.harenName, "qwen-code"),
    ),
  ],
  detect: (ws) => existsSync(join(ws, ".qwen")),
  /** cwd is set by the caller when it spawns the process. */
  exec: ({ prompt, model }) => [
    "qwen",
    "-p",
    prompt,
    ...(model ? ["-m", model] : []),
    "--approval-mode",
    "auto-edit",
  ],
};
