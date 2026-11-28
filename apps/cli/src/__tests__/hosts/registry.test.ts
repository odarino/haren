import { describe, it, expect, afterEach } from "bun:test";
import { mkdtemp, rm } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { getHost, listHosts } from "../../hosts/registry";
import { computeRootFiles, isSafeRootPath } from "../../workspace/root-files";

describe("host registry", () => {
  let ws: string | undefined;
  afterEach(async () => {
    if (ws) await rm(ws, { recursive: true, force: true });
  });

  it("finds stable hosts", () => {
    expect(getHost("claude-code")?.experimental).toBe(false);
    expect(getHost("cursor")?.level).toBe(3);
    expect(getHost("nope")).toBeUndefined();
    expect(listHosts().map((h) => h.id)).toContain("cursor");
  });

  it("keeps the old gate command for claude-code and cursor", async () => {
    ws = await mkdtemp(join(tmpdir(), "haren-reg-"));
    const files = await computeRootFiles({
      workspaceDir: ws,
      harenDir: join(ws, "haren"),
      hosts: ["claude-code", "cursor"],
      contentDir: join(ws, "none"),
    });
    for (const p of [".claude/settings.json", ".cursor/hooks.json"]) {
      const text = files.find((f) => f.path === p)!.content;
      expect(text).toContain('"bun haren/hooks/brainstorm-gate.ts"');
      expect(text).not.toContain("--host");
    }
  });

  it("merges specs with the same path: first one wins, one entry", async () => {
    ws = await mkdtemp(join(tmpdir(), "haren-reg-"));
    const files = await computeRootFiles({
      workspaceDir: ws,
      harenDir: join(ws, "haren"),
      hosts: ["claude-code", "claude-code"],
      contentDir: join(ws, "none"),
    });
    const paths = files.map((f) => f.path);
    expect(paths.length).toBe(new Set(paths).size);
  });

  it("fails on an unknown host", async () => {
    ws = await mkdtemp(join(tmpdir(), "haren-reg-"));
    await expect(
      computeRootFiles({ workspaceDir: ws, harenDir: join(ws, "haren"), hosts: ["nope"] }),
    ).rejects.toThrow("Unknown host: nope");
  });

  it("isSafeRootPath accepts adapter roots and rejects escapes", () => {
    expect(isSafeRootPath("/w", ".cursor/hooks.json")).toBe(true);
    expect(isSafeRootPath("/w", ".cursorrules")).toBe(true);
    expect(isSafeRootPath("/w", "CLAUDE.md")).toBe(true);
    expect(isSafeRootPath("/w", "../x")).toBe(false);
    expect(isSafeRootPath("/w", ".claude")).toBe(false);
    expect(isSafeRootPath("/w", "src/x.ts")).toBe(false);
  });
});
