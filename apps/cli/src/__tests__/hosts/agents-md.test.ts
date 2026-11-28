import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { getHost } from "../../hosts/registry";
import { BLOCK_BEGIN, BLOCK_END, computeRootFiles } from "../../workspace/root-files";

describe("agents-md host", () => {
  let ws: string;
  beforeEach(async () => {
    ws = await mkdtemp(join(tmpdir(), "haren-agmd-"));
  });
  afterEach(async () => {
    await rm(ws, { recursive: true, force: true });
  });
  const run = (hosts: string[]) =>
    computeRootFiles({
      workspaceDir: ws,
      harenDir: join(ws, "haren"),
      hosts,
      contentDir: join(ws, "none"),
    });

  it("is an experimental level 1 host with a gate note", () => {
    const h = getHost("agents-md")!;
    expect(h.experimental).toBe(true);
    expect(h.level).toBe(1);
    expect(h.gateNote).toContain("instructions");
    expect(h.exec).toBeUndefined();
  });

  it("writes one haren block that points to skill.md", async () => {
    const files = await run(["agents-md"]);
    expect(files.map((f) => f.path)).toEqual(["AGENTS.md"]);
    const text = files[0]!.content;
    expect(text).toContain("haren/skill.md");
    expect(text.split(BLOCK_BEGIN).length - 1).toBe(1);
  });

  it("keeps user text before and after the block", async () => {
    await writeFile(
      join(ws, "AGENTS.md"),
      `# Team rules\n\nbefore\n\n${BLOCK_BEGIN}\nold\n${BLOCK_END}\n\nafter\n`,
    );
    const f = (await run(["agents-md"]))[0]!;
    expect(f.content.startsWith("# Team rules\n\nbefore\n\n")).toBe(true);
    expect(f.content.endsWith(`${BLOCK_END}\n\nafter\n`)).toBe(true);
    expect(f.content).not.toContain("\nold\n");
    expect(f.userContent).toBe(true);
  });

  it("fails clearly on broken markers", async () => {
    await writeFile(join(ws, "AGENTS.md"), `# x\n\n${BLOCK_BEGIN}\nold\n`);
    await expect(run(["agents-md"])).rejects.toThrow("AGENTS.md has a broken haren block");
  });
});
