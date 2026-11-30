import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { rm } from "fs/promises";
import { getHost } from "../../hosts/registry";
import { fixtureWorkspace } from "./fixture";

describe("kimi-code host", () => {
  let ws: string;
  let run: Awaited<ReturnType<typeof fixtureWorkspace>>["run"];
  beforeEach(async () => {
    ({ ws, run } = await fixtureWorkspace());
  });
  afterEach(async () => {
    await rm(ws, { recursive: true, force: true });
  });

  it("writes AGENTS.md, .agents/skills and .agents/agents", async () => {
    const files = await run(["kimi-code"]);
    expect(files.map((f) => f.path)).toEqual([
      "AGENTS.md",
      ".agents/skills/haren-plan/SKILL.md",
      ".agents/agents/haren-developer.md",
    ]);
    expect(files[2]!.content).toContain("name: haren-developer\ndescription:");
  });

  it("is level 2 with a gate note", () => {
    const h = getHost("kimi-code")!;
    expect(h.level).toBe(2);
    expect(h.gateNote).toBeDefined();
  });
});
