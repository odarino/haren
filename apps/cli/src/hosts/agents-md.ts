import { existsSync } from "fs";
import { join } from "path";
import { instructionBlock } from "./shared";
import type { HostAdapter } from "./types";

export const GATE_NOTE_INSTRUCTIONS =
  "no hook API; the brainstorming gate works only through the instructions in AGENTS.md.";

/** Any tool that reads AGENTS.md (Copilot CLI, Jules, Aider, ...). Level 1: instructions only. */
export const agentsMd: HostAdapter = {
  id: "agents-md",
  label: "Any agent that reads AGENTS.md",
  experimental: true,
  level: 1,
  roots: ["AGENTS.md"],
  files: (ctx) => [instructionBlock("AGENTS.md", ctx)],
  detect: (ws) => existsSync(join(ws, "AGENTS.md")),
  gateNote: GATE_NOTE_INSTRUCTIONS,
};
