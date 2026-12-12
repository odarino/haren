import { describe, it, expect } from "bun:test";
import { getHost, listHosts } from "../../hosts/registry";

describe("exec argv", () => {
  const input = {
    prompt: "do it",
    cwd: "/w",
    model: "m1",
    env: { ANTHROPIC_BASE_URL: "http://x" },
  };
  it("builds argv per host; env is not part of argv", () => {
    const claudeFlags = [
      "claude",
      "-p",
      "--permission-mode",
      "acceptEdits",
      "--allowedTools",
      "Bash",
    ];
    expect(getHost("claude-code")!.exec!(input)).toEqual({
      argv: [...claudeFlags, "--model", "m1"],
      stdin: "do it",
    });
    expect(getHost("claude-code")!.exec!({ prompt: "p", cwd: "/w" })).toEqual({
      argv: claudeFlags,
      stdin: "p",
    });
    expect(getHost("cursor")!.exec!(input)).toEqual([
      "agent",
      "--print",
      "--trust",
      "--force",
      "--model",
      "m1",
      "do it",
    ]);
    expect(getHost("codex")!.exec!(input)).toEqual({
      argv: ["codex", "exec", "-m", "m1", "-C", "/w", "-s", "workspace-write", "-"],
      stdin: "do it",
    });
    expect(getHost("qwen-code")!.exec!(input)).toEqual([
      "qwen",
      "-p",
      "do it",
      "-m",
      "m1",
      "--approval-mode",
      "auto-edit",
      "--allowed-tools",
      "run_shell_command",
    ]);
    expect(getHost("opencode")!.exec!(input)).toEqual([
      "opencode",
      "run",
      "--model",
      "m1",
      "do it",
    ]);
    expect(getHost("kimi-code")!.exec!(input)).toEqual(["kimi", "-p", "do it", "-m", "m1"]);
    expect(getHost("antigravity")!.exec!(input)).toEqual({
      argv: [
        "agy",
        "--mode",
        "accept-edits",
        "--settings",
        '{"permissions":{"allow":["command(*)","read_file(*)"]}}',
        "--model",
        "m1",
      ],
      stdin: "do it",
    });
  });
  it("hosts without a non-interactive mode have no exec", () => {
    expect(getHost("agents-md")!.exec).toBeUndefined();
    expect(
      listHosts()
        .filter((h) => !h.exec)
        .map((h) => h.id),
    ).toEqual(["agents-md"]);
  });
});
