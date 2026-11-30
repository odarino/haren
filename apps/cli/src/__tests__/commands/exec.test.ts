import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { rm } from "node:fs/promises";
import { exec, parseExecArgs } from "../../commands/exec";
import { parseArgs } from "../../index";
import { fakeHost, makeWorkspace, type Workspace } from "../exec/helpers";

let ws: Workspace | undefined;
afterEach(async () => {
  if (ws) await rm(ws.repo, { recursive: true, force: true });
  ws = undefined;
});

const host = fakeHost(() => "fail");
const deps = (cwd: string) => ({
  cwd,
  resolveHost: (id: string) => (id === "fake" ? host : undefined),
  processEnv: { FAKE_SECRET: "x" },
});

describe("haren exec", () => {
  test("is a known top-level command", () => {
    expect(parseArgs(["exec", "--module", "m"])).toEqual({
      command: "exec",
      args: ["--module", "m"],
    });
  });

  test("--task is required and must be a positive integer", () => {
    expect(() => parseExecArgs(["--module", "m"])).toThrow(/--task is required/);
    expect(() => parseExecArgs(["--module", "m", "--task", "0"])).toThrow(/positive integer/);
    expect(() => parseExecArgs(["--module", "m", "--task", "1.5"])).toThrow(/positive integer/);
    expect(() => parseExecArgs(["--task", "1"])).toThrow(/--module is required/);
    expect(
      parseExecArgs(["--module", "m", "--task", "3", "--retry", "--feedback", "f.md"]),
    ).toMatchObject({ module: "m", task: 3, retry: true, clean: false, feedback: "f.md" });
    expect(() => parseExecArgs(["--module", "m", "--task", "3", "--retry"])).toThrow(/go together/);
    expect(() => parseExecArgs(["--module", "m", "--task", "3", "--feedback", "f.md"])).toThrow(
      /go together/,
    );
  });

  test("flag off fails with an enable hint", async () => {
    ws = await makeWorkspace({ experimental: "multi-host" });
    await expect(
      exec(["--module", "m", "--task", "1", "--haren-dir", ws.harenDir], deps(ws.repo)),
    ).rejects.toThrow("haren experimental enable multi-model");
  });

  test("module status decomposed fails", async () => {
    ws = await makeWorkspace({ status: "decomposed" });
    await expect(
      exec(["--module", "m", "--task", "1", "--haren-dir", ws.harenDir], deps(ws.repo)),
    ).rejects.toThrow(/status "decomposed"/);
  });

  test("prints the result path and FAIL, no throw on a FAIL result", async () => {
    ws = await makeWorkspace();
    const log = spyOn(console, "log").mockImplementation(() => {});
    try {
      await exec(["--module", "m", "--task", "1", "--haren-dir", ws.harenDir], deps(ws.repo));
      const out = log.mock.calls.map((c) => String(c[0]));
      expect(out).toContain("  haren/artifacts/05-exec/m/1/result-1.json");
      expect(out).toContain("  FAIL");
    } finally {
      log.mockRestore();
    }
  });
});
