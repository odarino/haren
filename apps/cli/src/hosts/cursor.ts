import { existsSync } from "fs";
import { join } from "path";
import { mergeCursorHooks } from "../workspace/root-files";
import { cursorRuleTemplate, gateCommand, renderTemplate } from "../workspace/templates";
import { frameworkCopies, instructionBlock } from "./shared";
import type { HostAdapter } from "./types";

export const cursor: HostAdapter = {
  id: "cursor",
  label: "Cursor AI editor",
  experimental: false,
  level: 3,
  roots: [".cursorrules", ".cursor/"],
  files(ctx) {
    const command = gateCommand(ctx.harenName);
    return [
      instructionBlock(".cursorrules", ctx),
      {
        path: ".cursor/rules/haren.mdc",
        make: () => renderTemplate(cursorRuleTemplate, ctx.harenName),
      },
      { path: ".cursor/hooks.json", make: (old) => mergeCursorHooks(old, command) },
      ...frameworkCopies(".cursor", ctx),
    ];
  },
  /**
   * Cursor CLI print mode (cursor.com/docs/cli/headless): binary `agent`; cwd is set by the caller.
   * Without --force, print mode rejects actions that need approval, such as the test command.
   * permissions.deny still applies.
   */
  exec: ({ prompt, model }) => [
    "agent",
    "--print",
    "--trust",
    "--force",
    ...(model ? ["--model", model] : []),
    prompt,
  ],
  detect: (ws) => existsSync(join(ws, ".cursorrules")) || existsSync(join(ws, ".cursor")),
};
