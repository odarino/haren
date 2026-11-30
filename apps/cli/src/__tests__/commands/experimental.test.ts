import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { experimental } from "../../commands/experimental";
import { parseArgs } from "../../index";

let root: string;
let harenDir: string;
const manifest = () => readFile(join(harenDir, "manifest.yaml"), "utf-8");

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "haren-exp-"));
  harenDir = join(root, "haren");
  await mkdir(harenDir, { recursive: true });
  await writeFile(
    join(harenDir, "manifest.yaml"),
    'haren:\n  version: "1.7.0"\nproject: p   # keep\n',
  );
  await writeFile(join(harenDir, "progress.json"), "{}");
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("haren experimental", () => {
  it("is a known top-level command", () => {
    expect(parseArgs(["experimental", "list"])).toEqual({
      command: "experimental",
      args: ["list"],
    });
  });

  it("enable is idempotent and disable removes", async () => {
    await experimental(["enable", "multi-host"], root);
    await experimental(["enable", "multi-host"], root);
    expect(await manifest()).toBe(
      'haren:\n  version: "1.7.0"\nproject: p   # keep\n\nexperimental: [multi-host]\n',
    );
    await experimental(["enable", "multi-model"], root);
    expect(await manifest()).toContain("experimental: [multi-host, multi-model]\n");
    await experimental(["disable", "multi-host"], root);
    expect(await manifest()).toContain("experimental: [multi-model]\n");
  });

  it("disable of an absent value is a no-op", async () => {
    const before = await manifest();
    await experimental(["disable", "multi-host"], root);
    expect(await manifest()).toBe(before);
  });

  it("list prints each feature with its state", async () => {
    await experimental(["enable", "multi-host"], root);
    const log = spyOn(console, "log").mockImplementation(() => {});
    await experimental(["list"], root);
    const out = log.mock.calls.map((c) => String(c[0])).join("\n");
    log.mockRestore();
    expect(out).toContain("multi-host");
    expect(out).toMatch(/multi-host\s+on/);
    expect(out).toMatch(/multi-model\s+off/);
  });

  it("an unknown name fails with the known names", async () => {
    await expect(experimental(["enable", "nope"], root)).rejects.toThrow(
      "Unknown experimental feature 'nope'. Known: multi-host, multi-model",
    );
  });

  it("fails clearly without a manifest", async () => {
    const empty = await mkdtemp(join(tmpdir(), "haren-exp-none-"));
    try {
      await expect(experimental(["enable", "multi-host"], empty)).rejects.toThrow(
        "No haren folder found",
      );
    } finally {
      await rm(empty, { recursive: true, force: true });
    }
  });
});
