import { describe, test, expect } from "bun:test";
import { detectCLIs, checkCLI } from "../../agent/cli-detector";

describe("cli-detector", () => {
  test("detectCLIs returns an array", async () => {
    const clis = await detectCLIs();
    expect(Array.isArray(clis)).toBe(true);
  });

  test("checkCLI returns true for existing command", async () => {
    // `echo` is a shell builtin on Windows; use a real executable on every OS.
    const result = await checkCLI(process.platform === "win32" ? "cmd" : "sh");
    expect(result).toBe(true);
  });

  test("checkCLI returns false for nonexistent command", async () => {
    const result = await checkCLI("nonexistent-cli-xyz-12345");
    expect(result).toBe(false);
  });
});

import { knownCLIs } from "../../agent/cli-detector";
import { buildCLIArgs } from "../../agent/cli-executor";

describe("cli lists from the host registry", () => {
  test("lists hosts with exec and keeps the claude and cursor names", () => {
    expect(knownCLIs()).toEqual([
      { name: "claude", binary: "claude" },
      { name: "cursor", binary: "agent" },
      { name: "codex", binary: "codex" },
      { name: "qwen-code", binary: "qwen" },
      { name: "opencode", binary: "opencode" },
      { name: "kimi-code", binary: "kimi" },
      { name: "antigravity", binary: "agy" },
      { name: "github-copilot-cli", binary: "github-copilot-cli" },
    ]);
  });
  test("buildCLIArgs uses the host exec", () => {
    expect(buildCLIArgs("claude", "hi")).toEqual({
      argv: ["claude", "-p", "--permission-mode", "acceptEdits", "--allowedTools", "Bash"],
      stdin: "hi",
    });
    expect(buildCLIArgs("cursor", "hi")).toEqual({
      argv: ["agent", "--print", "--trust", "--force", "hi"],
    });
    expect(buildCLIArgs("codex", "hi")).toEqual({
      argv: ["codex", "exec", "-C", process.cwd(), "-s", "workspace-write", "-"],
      stdin: "hi",
    });
    expect(buildCLIArgs("github-copilot-cli", "hi")).toEqual({
      argv: ["github-copilot-cli", "hi"],
    });
  });
});
