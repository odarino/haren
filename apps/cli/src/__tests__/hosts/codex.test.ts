import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdir, rm, writeFile } from "fs/promises";
import { join, resolve } from "path";
import { mkdtemp } from "fs/promises";
import { tmpdir } from "os";
import { getHost } from "../../hosts/registry";
import { fixtureWorkspace } from "./fixture";

describe("codex host", () => {
  let ws: string;
  let run: Awaited<ReturnType<typeof fixtureWorkspace>>["run"];
  beforeEach(async () => {
    ({ ws, run } = await fixtureWorkspace());
  });
  afterEach(async () => {
    await rm(ws, { recursive: true, force: true });
  });

  it("writes AGENTS.md, .agents/skills, TOML agents and the hook", async () => {
    const files = await run(["codex"]);
    expect(files.map((f) => f.path)).toEqual([
      "AGENTS.md",
      ".agents/skills/haren-plan/SKILL.md",
      ".codex/agents/haren-developer.toml",
      ".codex/hooks.json",
    ]);
  });

  it("writes TOML that parses and keeps quotes and backslashes", async () => {
    const files = await run(["codex"]);
    const toml = files.find((f) => f.path.endsWith(".toml"))!.content;
    const data = Bun.TOML.parse(toml) as Record<string, string>;
    expect(data.name).toBe("haren-developer");
    expect(data.description).toBe('Builds "things"');
    expect(data.model).toBe("opus");
    expect(data.developer_instructions).toBe('Use """ and C:\\path\\x here.\nLast line "quoted"\n');
  });

  it("merges .codex/hooks.json: keeps user hooks, replaces an old haren entry", async () => {
    await mkdir(join(ws, ".codex"), { recursive: true });
    await writeFile(
      join(ws, ".codex", "hooks.json"),
      JSON.stringify({
        hooks: {
          PreToolUse: [
            { matcher: "Bash", hooks: [{ type: "command", command: "my-check" }] },
            {
              matcher: "Bash",
              hooks: [{ type: "command", command: "bun old/hooks/brainstorm-gate.ts" }],
            },
          ],
        },
      }),
    );
    const files = await run(["codex"]);
    const data = JSON.parse(files.find((f) => f.path === ".codex/hooks.json")!.content);
    expect(data.hooks.PreToolUse).toEqual([
      { matcher: "Bash", hooks: [{ type: "command", command: "my-check" }] },
      {
        matcher: "Bash|apply_patch",
        hooks: [{ type: "command", command: "bun haren/hooks/brainstorm-gate.ts --host codex" }],
      },
    ]);
  });

  it("exec argv matches the design table", () => {
    const h = getHost("codex")!;
    expect(h.level).toBe(3);
    expect(h.exec!({ prompt: "do it", cwd: "/w" })).toEqual([
      "codex",
      "exec",
      "-C",
      "/w",
      "-s",
      "workspace-write",
      "do it",
    ]);
    expect(h.exec!({ prompt: "p", cwd: "/w", model: "o3" })).toEqual([
      "codex",
      "exec",
      "-m",
      "o3",
      "-C",
      "/w",
      "-s",
      "workspace-write",
      "p",
    ]);
  });
});

describe("haren init --hosts codex", () => {
  it("fails without multi-host and names the enable command", async () => {
    const dir = await mkdtemp(join(tmpdir(), "haren-init-codex-"));
    try {
      const proc = Bun.spawn(
        [
          "bun",
          resolve(import.meta.dir, "..", "..", "index.ts"),
          "init",
          "--dir",
          dir,
          "--hosts",
          "codex",
          "--yes",
        ],
        { stdout: "pipe", stderr: "pipe", env: { ...process.env, HAREN_DIR: "" } },
      );
      const err = await new Response(proc.stderr).text();
      expect(await proc.exited).not.toBe(0);
      expect(err).toContain("haren experimental enable multi-host");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("works with --experimental multi-host and writes hosts:", async () => {
    const dir = await mkdtemp(join(tmpdir(), "haren-init-codex-"));
    try {
      const proc = Bun.spawn(
        [
          "bun",
          resolve(import.meta.dir, "..", "..", "index.ts"),
          "init",
          "--dir",
          dir,
          "--hosts",
          "codex",
          "--experimental",
          "multi-host",
          "--yes",
          "--layout",
          "monorepo",
        ],
        { stdout: "pipe", stderr: "pipe", env: { ...process.env, HAREN_DIR: "" } },
      );
      await new Response(proc.stdout).text();
      expect(await proc.exited).toBe(0);
      const manifest = await Bun.file(join(dir, "haren", "manifest.yaml")).text();
      expect(manifest).toContain("hosts: [codex]");
      expect(manifest).toContain("experimental: [multi-host]");
      expect(await Bun.file(join(dir, ".codex", "hooks.json")).exists()).toBe(true);
      expect(await Bun.file(join(dir, "AGENTS.md")).exists()).toBe(true);
      expect(await Bun.file(join(dir, "CLAUDE.md")).exists()).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
