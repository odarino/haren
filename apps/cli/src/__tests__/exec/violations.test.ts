import { describe, expect, test } from "bun:test";
import { findViolations } from "../../exec/violations";

const opts = { harenDirRel: ".haren-dev" };

describe("findViolations", () => {
  test("flags haren folder", () => {
    expect(findViolations([".haren-dev/progress.json", ".haren-dev"], opts)).toEqual([
      { path: ".haren-dev/progress.json", reason: "haren folder" },
      { path: ".haren-dev", reason: "haren folder" },
    ]);
  });
  test("flags worktree folder", () => {
    expect(findViolations([".haren-worktrees/x"], opts)[0]?.reason).toBe("worktree folder");
  });
  test("flags absolute paths", () => {
    expect(findViolations(["/etc/passwd"], opts)[0]?.reason).toBe("absolute path");
    expect(findViolations(["C:/x"], opts)[0]?.reason).toBe("absolute path");
  });
  test("flags .. segments", () => {
    const v = findViolations(["../x", "a/../b"], opts);
    expect(v.map((x) => x.reason)).toEqual(["outside the repo", "outside the repo"]);
  });
  test("normal paths not flagged", () => {
    expect(findViolations(["src/a.ts", "./src/b.ts", ".haren-devx/a"], opts)).toEqual([]);
  });
  test("normalizes ./ prefix", () => {
    expect(findViolations(["./.haren-dev/a"], opts)).toHaveLength(1);
  });
  test("harenDirRel null", () => {
    expect(findViolations([".haren-dev/a", "haren/a"], { harenDirRel: null })).toEqual([]);
  });
});
