import { existsSync } from "fs";
import { join } from "path";
import { agentFiles, GATE_NOTE_NO_HOOK, instructionBlock, skillFiles } from "./shared";
import type { HostAdapter } from "./types";

export const kimiCode: HostAdapter = {
  id: "kimi-code",
  label: "Kimi Code CLI",
  experimental: true,
  level: 2,
  roots: ["AGENTS.md", ".agents/"],
  files: (ctx) => [
    instructionBlock("AGENTS.md", ctx),
    ...skillFiles(".agents", ctx),
    ...agentFiles(".agents/agents", ctx),
  ],
  detect: (ws) => existsSync(join(ws, ".agents", "agents")),
  /** cwd is set by the caller. `--yolo` cannot be combined with `-p` (Task 1). */
  exec: ({ prompt, model }) => ["kimi", "-p", prompt, ...(model ? ["-m", model] : [])],
  gateNote: GATE_NOTE_NO_HOOK,
};
