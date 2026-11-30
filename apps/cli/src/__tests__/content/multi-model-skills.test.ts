import { describe, expect, it } from "bun:test";
import { readFileSync } from "fs";
import { resolve } from "path";

const CONTENT = resolve(import.meta.dir, "..", "..", "..", "..", "..", "content");
const read = (rel: string) => readFileSync(resolve(CONTENT, rel), "utf-8");

describe("content: multi-model skills", () => {
  it("implement has one guarded multi-model section with the exec loop", () => {
    const text = read("skills/implement/SKILL.md");
    const start = text.indexOf("## Multi-model executor (experimental)");
    expect(start).toBeGreaterThan(-1);
    const section = text.slice(start, text.indexOf("\n## ", start + 1));
    expect(section).toContain("`multi-model` in `experimental`");
    expect(section).toContain("In all other cases, skip this section");
    for (const s of [
      "haren exec --module <module> --task <n>",
      "--retry --feedback",
      "haren exec --clean",
      "merge --no-ff",
      "retriesLeft",
      "A) Claude fixes the task in the worktree",
      "Commit the fix on `<branch>`",
      "B) Skip the task",
      "C) The user handles the task",
      "Never fix the task yourself without this answer",
    ]) {
      expect(section).toContain(s);
    }
    expect(text.split("haren exec").length - 1).toBe(section.split("haren exec").length - 1);
  });

  it("plan asks for self-contained tasks only with the flag", () => {
    const text = read("skills/plan/SKILL.md");
    const at = text.indexOf("**Multi-model (experimental):**");
    expect(at).toBeGreaterThan(-1);
    const block = text.slice(at, text.indexOf("\n\n", at));
    expect(block).toContain("`multi-model` in `experimental`");
    for (const s of ["`**Test:**`", "`**Interfaces:**`", "`**Files:**`", "`**Repo:**`"]) {
      expect(block).toContain(s);
    }
  });
});
