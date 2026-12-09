import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdir, rm, writeFile } from "fs/promises";
import { join } from "path";
import { getHost } from "../../hosts/registry";
import { fixtureWorkspace } from "./fixture";

describe("qwen-code host", () => {
  let ws: string;
  let run: Awaited<ReturnType<typeof fixtureWorkspace>>["run"];
  beforeEach(async () => {
    ({ ws, run } = await fixtureWorkspace());
  });
  afterEach(async () => {
    await rm(ws, { recursive: true, force: true });
  });

  it("writes AGENTS.md, .agents/skills, .qwen/agents and settings", async () => {
    const files = await run(["qwen-code"]);
    expect(files.map((f) => f.path)).toEqual([
      "AGENTS.md",
      ".agents/skills/haren-plan/SKILL.md",
      ".qwen/agents/haren-developer.md",
      ".qwen/settings.json",
    ]);
    expect(files[2]!.content).toContain("name: haren-developer");
  });

  it("merges .qwen/settings.json: keeps user settings and hooks, replaces the old entry", async () => {
    await mkdir(join(ws, ".qwen"), { recursive: true });
    await writeFile(
      join(ws, ".qwen", "settings.json"),
      JSON.stringify({
        model: { name: "qwen3" },
        hooks: {
          PreToolUse: [
            { matcher: "edit", hooks: [{ type: "command", command: "lint" }] },
            {
              matcher: "edit",
              hooks: [{ type: "command", command: "bun x/hooks/brainstorm-gate.ts" }],
            },
          ],
        },
      }),
    );
    const files = await run(["qwen-code"]);
    const data = JSON.parse(files.find((f) => f.path === ".qwen/settings.json")!.content);
    expect(data.model).toEqual({ name: "qwen3" });
    expect(data.hooks.PreToolUse).toEqual([
      { matcher: "edit", hooks: [{ type: "command", command: "lint" }] },
      {
        matcher: "run_shell_command|edit|write_file",
        hooks: [
          { type: "command", command: "bun haren/hooks/brainstorm-gate.ts --host qwen-code" },
        ],
      },
    ]);
  });

  it("exec argv matches the design table", () => {
    const h = getHost("qwen-code")!;
    expect(h.exec!({ prompt: "p", cwd: "/w" })).toEqual([
      "qwen",
      "-p",
      "p",
      "--approval-mode",
      "auto-edit",
      "--allowed-tools",
      "run_shell_command",
    ]);
    expect(h.exec!({ prompt: "p", cwd: "/w", model: "qwen3" })).toEqual([
      "qwen",
      "-p",
      "p",
      "-m",
      "qwen3",
      "--approval-mode",
      "auto-edit",
      "--allowed-tools",
      "run_shell_command",
    ]);
  });

  it("codex + qwen-code share one AGENTS.md and one .agents/skills copy", async () => {
    const files = await run(["codex", "qwen-code"]);
    const paths = files.map((f) => f.path);
    expect(paths.filter((p) => p === "AGENTS.md")).toHaveLength(1);
    expect(paths.filter((p) => p === ".agents/skills/haren-plan/SKILL.md")).toHaveLength(1);
  });
});
