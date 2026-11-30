import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdtemp, rm } from "fs/promises";
import { join, resolve } from "path";
import { tmpdir } from "os";
import { gateNotes } from "../../commands/init";
import { getHost } from "../../hosts/registry";
import { BLOCK_BEGIN } from "../../workspace/root-files";
import { fixtureWorkspace } from "./fixture";

describe("opencode host", () => {
  let ws: string;
  let run: Awaited<ReturnType<typeof fixtureWorkspace>>["run"];
  beforeEach(async () => {
    ({ ws, run } = await fixtureWorkspace());
  });
  afterEach(async () => {
    await rm(ws, { recursive: true, force: true });
  });

  it("writes AGENTS.md, .agents/skills and subagents", async () => {
    const files = await run(["opencode"]);
    expect(files.map((f) => f.path)).toEqual([
      "AGENTS.md",
      ".agents/skills/haren-plan/SKILL.md",
      ".opencode/agents/haren-developer.md",
    ]);
    const agent = files[2]!.content;
    expect(agent).toStartWith('---\ndescription: "Builds \\"things\\""\nmode: "subagent"\n---\n');
    const fm = Bun.YAML.parse(agent.split("---")[1]!) as Record<string, string>;
    expect(fm).toEqual({ description: 'Builds "things"', mode: "subagent" });
  });

  it("is level 2 with a gate note and exec", () => {
    const h = getHost("opencode")!;
    expect(h.level).toBe(2);
    expect(h.exec!({ prompt: "p", cwd: "/w" })).toEqual(["opencode", "run", "p"]);
    expect(h.exec!({ prompt: "p", cwd: "/w", model: "anthropic/claude" })).toEqual([
      "opencode",
      "run",
      "--model",
      "anthropic/claude",
      "p",
    ]);
  });

  it("agents-md, codex and opencode write exactly one haren block in AGENTS.md", async () => {
    const files = await run(["agents-md", "codex", "opencode"]);
    const agents = files.filter((f) => f.path === "AGENTS.md");
    expect(agents).toHaveLength(1);
    expect(agents[0]!.content.split(BLOCK_BEGIN).length - 1).toBe(1);
  });
});

describe("gate notes", () => {
  it("are listed for level 1 and 2 hosts only", () => {
    const notes = gateNotes(["claude-code", "opencode", "kimi-code", "agents-md"]);
    expect(notes).toHaveLength(3);
    expect(
      notes.every((n) => n.includes("brainstorming gate works only through the instructions")),
    ).toBe(true);
  });

  it("tells qwen-code users to trust the folder", () => {
    const [note] = gateNotes(["qwen-code"]);
    expect(note).toContain("security.folderTrust.enabled");
  });

  it("tells codex users to review the hook", () => {
    const [note] = gateNotes(["codex"]);
    expect(note).toContain("/hooks");
  });

  it("init prints the note for opencode", async () => {
    const dir = await mkdtemp(join(tmpdir(), "haren-init-oc-"));
    try {
      const proc = Bun.spawn(
        [
          "bun",
          resolve(import.meta.dir, "..", "..", "index.ts"),
          "init",
          "--dir",
          dir,
          "--hosts",
          "opencode,kimi-code",
          "--experimental",
          "multi-host",
          "--yes",
          "--layout",
          "monorepo",
        ],
        { stdout: "pipe", stderr: "pipe", env: { ...process.env, HAREN_DIR: "" } },
      );
      const out = await new Response(proc.stdout).text();
      expect(await proc.exited).toBe(0);
      expect(out).toContain("OpenCode: no workspace hook API");
      expect(out).toContain("Kimi Code CLI: no workspace hook API");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
