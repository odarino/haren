import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { agySettingsPath, trustAgyWorkspace } from "../../hosts/antigravity";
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
      model: "gemini-4-neon",
      effort: "high",
    }) as { argv: string[] };
    expect(spec.argv.slice(-4)).toEqual(["--model", "gemini-4-neon", "--effort", "high"]);
    expect(spec.argv).not.toContain("--print");
    expect(spec.argv).not.toContain("-p");
  });

  it("drops --effort when the model id holds the effort (agy rejects both)", () => {
    const spec = getHost("antigravity")!.exec!({
      prompt: "p",
      cwd: "/w",
      model: "gemini-4-neon-medium",
      effort: "high",
    }) as { argv: string[] };
    expect(spec.argv.slice(-2)).toEqual(["--model", "gemini-4-neon-medium"]);
    expect(spec.argv).not.toContain("--effort");
  });

  it("matches the agent loop quota error, not the startup side-call 429", () => {
    const q = getHost("antigravity")!.execQuota!;
    const hit =
      "E1213 22:47:44.264366     746 errorreport.go:287] agent executor error: generating and executing: transport error (ResourceExhausted, HTTP 429): Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 1h44m54s.: RESOURCE_EXHAUSTED (code 429";
    const side =
      'I1213 00:28:59.178875 1 x.go:1] Failed to make code assist backend request (https://x/v1internal:writeTrajectoryAcls): { "error": { "code": 429, "message": "Resource has been exhausted (e.g. check quota).", "status": "RESOURCE_EXHAUSTED" } }';
    expect(q.pattern.test(hit)).toBe(true);
    expect(q.pattern.test(side)).toBe(false);
    expect(q.resets!.exec(hit)?.[1]).toBe("1h44m54s");
  });
});

describe("trustAgyWorkspace", () => {
  let home: string;
  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "agy-home-"));
  });
  afterEach(async () => {
    await rm(home, { recursive: true, force: true });
  });
  const read = async () => JSON.parse(await readFile(agySettingsPath(home), "utf8"));

  it("adds the exact path, keeps other settings, and the undo removes only that path", async () => {
    await mkdir(join(home, ".gemini", "antigravity-cli"), { recursive: true });
    await writeFile(
      agySettingsPath(home),
      JSON.stringify({ theme: "dark", trustedWorkspaces: ["/a"] }),
    );
    const undo = await trustAgyWorkspace("/repo/.haren-worktrees/m-1", home);
    expect(await read()).toEqual({
      theme: "dark",
      trustedWorkspaces: ["/a", "/repo/.haren-worktrees/m-1"],
    });
    // The user adds a path during the run: the undo keeps it.
    const now = await read();
    await writeFile(
      agySettingsPath(home),
      JSON.stringify({ ...now, trustedWorkspaces: [...now.trustedWorkspaces, "/b"] }),
    );
    await undo();
    expect(await read()).toEqual({ theme: "dark", trustedWorkspaces: ["/a", "/b"] });
  });

  it("creates the file when missing, and leaves a path the user trusted before", async () => {
    const undo = await trustAgyWorkspace("/w", home);
    expect(await read()).toEqual({ trustedWorkspaces: ["/w"] });
    const noop = await trustAgyWorkspace("/w", home);
    await noop();
    expect(await read()).toEqual({ trustedWorkspaces: ["/w"] });
    await undo();
    expect(await read()).toEqual({ trustedWorkspaces: [] });
  });

  it("refuses to touch a file it cannot parse", async () => {
    await mkdir(join(home, ".gemini", "antigravity-cli"), { recursive: true });
    await writeFile(agySettingsPath(home), "{oops");
    await expect(trustAgyWorkspace("/w", home)).rejects.toThrow("cannot parse");
    expect(await readFile(agySettingsPath(home), "utf8")).toBe("{oops");
  });
});
