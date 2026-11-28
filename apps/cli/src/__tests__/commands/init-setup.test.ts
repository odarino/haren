import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "fs/promises";
import { join, resolve } from "path";
import { tmpdir } from "os";

const CLI = resolve(import.meta.dir, "..", "..", "index.ts");
const MANIFEST = 'haren:\n  version: "1.7.0"\nlayout: monorepo\nproject: p\n';
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "haren-setup-"));
  await mkdir(join(dir, "haren"), { recursive: true });
  await writeFile(join(dir, "haren", "manifest.yaml"), MANIFEST);
  await writeFile(join(dir, "haren", "progress.json"), "{}");
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function init(extra: string[]): Promise<number> {
  const proc = Bun.spawn(
    [
      "bun",
      CLI,
      "init",
      "--dir",
      dir,
      "--experimental",
      "multi-host",
      "--hosts",
      "codex",
      ...extra,
    ],
    { stdin: "ignore", stdout: "pipe", stderr: "pipe", env: { ...process.env, HAREN_DIR: "" } },
  );
  await new Response(proc.stdout).text();
  return proc.exited;
}

describe("init on an existing haren folder", () => {
  it("does not change manifest.yaml when the plan is not confirmed", async () => {
    expect(await init([])).not.toBe(0);
    expect(await readFile(join(dir, "haren", "manifest.yaml"), "utf-8")).toBe(MANIFEST);
  });

  it("does not change manifest.yaml on --dry-run", async () => {
    expect(await init(["--dry-run"])).toBe(0);
    expect(await readFile(join(dir, "haren", "manifest.yaml"), "utf-8")).toBe(MANIFEST);
  });

  it("writes experimental and hosts after confirmation", async () => {
    expect(await init(["--yes"])).toBe(0);
    const text = await readFile(join(dir, "haren", "manifest.yaml"), "utf-8");
    expect(text).toContain("experimental: [multi-host]");
    expect(text).toContain("hosts: [codex]");
  });
});
