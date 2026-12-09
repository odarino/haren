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
  gateNote:
    "Qwen Code loads project hooks only in a trusted folder. Set security.folderTrust.enabled in ~/.qwen/settings.json and trust this folder, or run qwen here once and approve the hook. Until then the gate works only through the instructions.",
  detect: (ws) => existsSync(join(ws, ".qwen")),
  /**
   * cwd is set by the caller when it spawns the process. Headless auto-edit drops the shell
   * tool, so allow it explicitly: the executor must run the test command.
   */
  exec: ({ prompt, model }) => [
    "qwen",
    "-p",
    prompt,
    ...(model ? ["-m", model] : []),
    "--approval-mode",
    "auto-edit",
    "--allowed-tools",
    "run_shell_command",
  ],
};
