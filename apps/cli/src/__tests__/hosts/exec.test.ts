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
    expect(getHost("claude-code")!.exec!(input)).toEqual([
      "claude",
      "-p",
      "do it",
      "--model",
      "m1",
    ]);
    expect(getHost("claude-code")!.exec!({ prompt: "p", cwd: "/w" })).toEqual([
      "claude",
      "-p",
      "p",
    ]);
    expect(getHost("cursor")!.exec!(input)).toEqual([
      "agent",
      "--print",
      "--trust",
      "--model",
      "m1",
      "do it",
    ]);
    expect(getHost("codex")!.exec!(input)).toEqual([
      "codex",
      "exec",
      "-m",
      "m1",
      "-C",
      "/w",
      "-s",
      "workspace-write",
      "do it",
    ]);
    expect(getHost("qwen-code")!.exec!(input)).toEqual([
      "qwen",
      "-p",
      "do it",
      "-m",
      "m1",
      "--approval-mode",
      "auto-edit",
    ]);
    expect(getHost("opencode")!.exec!(input)).toEqual([
      "opencode",
      "run",
      "--model",
      "m1",
      "do it",
    ]);
    expect(getHost("kimi-code")!.exec!(input)).toEqual(["kimi", "-p", "do it", "-m", "m1"]);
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
