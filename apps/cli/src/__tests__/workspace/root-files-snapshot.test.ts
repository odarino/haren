import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { computeRootFiles, type Editor } from "../../workspace/root-files";
import { writePlugins } from "../../plugins/state";

/**
 * Baseline of computeRootFiles output on 1.7.0, made before the host registry
 * refactor. These snapshots must stay byte-identical.
 */
describe("computeRootFiles snapshot baseline (1.7.0)", () => {
  let ws: string;
  let harenDir: string;
  beforeEach(async () => {
    ws = await mkdtemp(join(tmpdir(), "haren-snap-"));
    harenDir = join(ws, "haren");
    await mkdir(join(harenDir, "skills", "plan"), { recursive: true });
    await mkdir(join(harenDir, "agents"), { recursive: true });
    await writeFile(
      join(harenDir, "skills", "plan", "SKILL.md"),
      "---\nname: plan\ndescription: Plan a module\n---\n# Plan\n",
    );
    await writeFile(join(harenDir, "skills", "plan", "notes.md"), "extra notes\n");
    await writeFile(
      join(harenDir, "agents", "developer.md"),
      '---\nname: developer\ndescription: Dev\n---\nBody with """ and \\ chars\n',
    );
    const dir = join(harenDir, ".plugins", "backlog");
    await mkdir(join(dir, "skills", "board"), { recursive: true });
    await mkdir(join(dir, "agents"), { recursive: true });
    await writeFile(
      join(dir, "haren-plugin.json"),
      JSON.stringify({
        name: "backlog",
        version: "1.0.0",
        harenApi: "1",
        skills: ["skills/board"],
        agents: ["agents/syncer.md"],
      }),
    );
    await writeFile(join(dir, "skills", "board", "SKILL.md"), "---\nname: board\n---\n# Board\n");
    await writeFile(join(dir, "agents", "syncer.md"), "---\nname: syncer\n---\nSync\n");
    await writePlugins(harenDir, {
      version: 1,
      plugins: { backlog: { source: "file:x", version: "1.0.0", enabled: true, config: {} } },
    });
  });
  afterEach(async () => {
    await rm(ws, { recursive: true, force: true });
  });

  const run = (editor: Editor) =>
    computeRootFiles({ workspaceDir: ws, harenDir, editor, contentDir: join(ws, "none") });

  for (const editor of ["claude-code", "cursor", "both"] as const) {
    it(`fresh workspace, editor ${editor}`, async () => {
      expect(await run(editor)).toMatchSnapshot();
    });
    it(`existing user files, editor ${editor}`, async () => {
      await writeFile(join(ws, "CLAUDE.md"), "# My project\n\nUser rules here.\n");
      await writeFile(join(ws, ".cursorrules"), "Use tabs.\n");
      await mkdir(join(ws, ".claude"), { recursive: true });
      await mkdir(join(ws, ".cursor"), { recursive: true });
      await writeFile(
        join(ws, ".claude", "settings.json"),
        JSON.stringify({
          model: "opus",
          hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "x" }] }] },
        }),
      );
      await writeFile(
        join(ws, ".cursor", "hooks.json"),
        JSON.stringify({ version: 1, hooks: { beforeShellExecution: [{ command: "y" }] } }),
      );
      expect(await run(editor)).toMatchSnapshot();
    });
  }
});
