import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { rm } from "fs/promises";
import { getHost } from "../../hosts/registry";
import { fixtureWorkspace } from "./fixture";

describe("antigravity host", () => {
  let ws: string;
  let run: Awaited<ReturnType<typeof fixtureWorkspace>>["run"];
  beforeEach(async () => {
    ({ ws, run } = await fixtureWorkspace());
  });
  afterEach(async () => {
    await rm(ws, { recursive: true, force: true });
  });

  it("writes AGENTS.md, .agents/skills and .agents/agents", async () => {
    const files = await run(["antigravity"]);
    expect(files.map((f) => f.path)).toEqual([
      "AGENTS.md",
      ".agents/skills/haren-plan/SKILL.md",
      ".agents/agents/haren-developer.md",
    ]);
  });

  it("shares AGENTS.md and .agents with kimi-code", async () => {
    const files = await run(["kimi-code", "antigravity"]);
    expect(files.filter((f) => f.path === "AGENTS.md")).toHaveLength(1);
  });

  it("is level 2 and sends the brief on stdin, with no -p", () => {
    const h = getHost("antigravity")!;
    expect(h.level).toBe(2);
    expect(h.gateNote).toBeDefined();
    expect(h.exec!({ prompt: "p", cwd: "/w" })).toEqual({
      argv: [
        "agy",
        "--mode",
        "accept-edits",
        "--settings",
        '{"permissions":{"allow":["command(*)","read_file(*)"]}}',
      ],
      stdin: "p",
    });
  });

  it("starts the TUI on a short prompt in a launcher session", () => {
    const spec = getHost("antigravity")!.exec!({
      prompt: "long brief",
      cwd: "/w",
      interactive: { briefPath: "/x/brief-1.md", doneFile: "C:\\x\\run-1.done" },
    }) as { argv: string[]; stdin?: string; tty?: boolean };
    expect(spec.tty).toBe(true);
    expect(spec.stdin).toBeUndefined();
    expect(spec.argv.at(-2)).toBe("-i");
    expect(spec.argv.at(-1)).toContain("/x/brief-1.md");
    expect(spec.argv.at(-1)).toContain("Your working directory is /w");
    expect(spec.argv.at(-1)).toContain('echo done > "C:/x/run-1.done"');
  });

  it("passes model and effort, never --print", () => {
    const spec = getHost("antigravity")!.exec!({
      prompt: "p",
      cwd: "/w",
      model: "gemini-4-neon-medium",
      effort: "high",
    }) as { argv: string[] };
    expect(spec.argv.slice(-4)).toEqual(["--model", "gemini-4-neon-medium", "--effort", "high"]);
    expect(spec.argv).not.toContain("--print");
    expect(spec.argv).not.toContain("-p");
  });
});
