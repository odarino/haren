import { describe, expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkRunAllowed,
  type ExecResult,
  isPass,
  nextRun,
  readLatestResult,
  writeResult,
} from "../../exec/runs";

const tmp = () => mkdtemp(join(tmpdir(), "runs-"));

function make(over: Partial<ExecResult> = {}): ExecResult {
  return {
    run: 1,
    runner: "claude",
    exitCode: 0,
    timedOut: false,
    tests: { command: "bun test", exitCode: 0 },
    violations: [],
    diffStat: { files: 1, insertions: 2, deletions: 0 },
    baseBranch: "main",
    branch: "haren/x",
    worktree: "/w",
    commit: "abc",
    log: "log.txt",
    retriesLeft: 2,
    pass: true,
    ...over,
  };
}

describe("nextRun", () => {
  test("missing and empty dir", async () => {
    const d = await tmp();
    expect(await nextRun(join(d, "nope"))).toBe(1);
    expect(await nextRun(d)).toBe(1);
  });
  test("counts result files", async () => {
    const d = await tmp();
    await writeFile(join(d, "result-1.json"), "{}");
    await writeFile(join(d, "result-2.json"), "{}");
    await writeFile(join(d, "other.json"), "{}");
    expect(await nextRun(d)).toBe(3);
  });
});

describe("checkRunAllowed", () => {
  test("first run with existing result refused", () => {
    expect(() => checkRunAllowed({ run: 2, retry: false, maxRetries: 2 })).toThrow(
      "Task already has a run. Use --retry --feedback <file> to run again, or --clean to start over.",
    );
  });
  test("retry with no earlier run refused", () => {
    expect(() => checkRunAllowed({ run: 1, retry: true, maxRetries: 2 })).toThrow(
      "No earlier run to retry.",
    );
  });
  test("over limit refused", () => {
    expect(() => checkRunAllowed({ run: 4, retry: true, maxRetries: 2 })).toThrow(
      "Run 4 is over the limit of 3 runs (maxRetries 2)",
    );
    expect(() => checkRunAllowed({ run: 3, retry: true, maxRetries: 2 })).not.toThrow();
  });
  test("maxRetries 0 allows only run 1", () => {
    expect(() => checkRunAllowed({ run: 1, retry: false, maxRetries: 0 })).not.toThrow();
    expect(() => checkRunAllowed({ run: 2, retry: true, maxRetries: 0 })).toThrow("limit");
  });
});

describe("results", () => {
  test("write then read latest numerically", async () => {
    const d = join(await tmp(), "sub");
    const p = await writeResult(d, make({ run: 2 }));
    expect(p).toBe(join(d, "result-2.json"));
    expect((await Bun.file(p).text()).endsWith("}\n")).toBe(true);
    await writeResult(d, make({ run: 10 }));
    expect((await readLatestResult(d))?.run).toBe(10);
  });
  test("readLatestResult missing dir", async () => {
    expect(await readLatestResult(join(await tmp(), "x"))).toBeUndefined();
  });
});

describe("isPass", () => {
  test("true when all ok", () => expect(isPass(make())).toBe(true));
  test("false for each failure", () => {
    expect(isPass(make({ exitCode: 1 }))).toBe(false);
    expect(isPass(make({ timedOut: true }))).toBe(false);
    expect(isPass(make({ tests: { command: "t", exitCode: 1 } }))).toBe(false);
    expect(isPass(make({ violations: [{ path: "/a", reason: "absolute path" }] }))).toBe(false);
  });
});
