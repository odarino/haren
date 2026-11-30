import { existsSync } from "fs";
import { join } from "path";
import {
  agentFiles,
  GATE_NOTE_NO_HOOK,
  instructionBlock,
  skillFiles,
  withFrontmatter,
} from "./shared";
import type { HostAdapter } from "./types";

/** OpenCode agent frontmatter: the file name is the agent name; `tools` and `model` differ from Claude's, so they are dropped. */
function toOpencodeAgent(content: string, name: string): string {
  return withFrontmatter(
    content,
    (data) => ({
      description: typeof data.description === "string" ? data.description : name,
      mode: "subagent",
    }),
    name,
  );
}

export const opencode: HostAdapter = {
  id: "opencode",
  label: "OpenCode",
  experimental: true,
  level: 2,
  roots: ["AGENTS.md", ".agents/", ".opencode/"],
  files: (ctx) => [
    instructionBlock("AGENTS.md", ctx),
    ...skillFiles(".agents", ctx),
    ...agentFiles(".opencode/agents", ctx, toOpencodeAgent),
  ],
  detect: (ws) => existsSync(join(ws, ".opencode")),
  /** cwd is set by the caller when it spawns the process. */
  exec: ({ prompt, model }) => ["opencode", "run", ...(model ? ["--model", model] : []), prompt],
  gateNote: GATE_NOTE_NO_HOOK,
};
