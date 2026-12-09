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
  JSON.stringify({ permissions: { allow: ["command(*)"] } }),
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
   * A piped prompt with no `-p` starts print mode, so the brief stays out of argv
   * (`-p` takes the next word as the prompt). cwd is set by the caller. Headless runs
   * auto-deny what needs approval: accept-edits allows workspace edits, and the allow
   * rule lets the executor run the test command. Edits outside the workspace stay denied.
   */
  exec: ({ prompt, model }) => ({
    argv: ["agy", ...AGY_FLAGS, ...(model ? ["--model", model] : [])],
    stdin: prompt,
  }),
  gateNote: GATE_NOTE_NO_HOOK,
};
