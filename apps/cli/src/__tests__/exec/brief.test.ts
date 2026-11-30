import { describe, expect, test } from "bun:test";
import { join } from "path";
import { renderBrief } from "../../exec/brief";
import { findTask } from "../../exec/task";

const TEMPLATE = await Bun.file(
  join(import.meta.dir, "../../../../../content/templates/task-brief.md"),
).text();

const TASKS = `## Task 3: Worktree helpers

**Story:** STORY-002, STORY-007
**Test:** \`bun test worktree.test.ts\`
**Description:** Create and remove worktrees.
**Interfaces:** \`ensureWorktree(repo, module, n, base)\`
**Files:**
- Create: \`src/worktree.ts\`
- Test: \`src/worktree.test.ts\`

## Task 4: No test line

**Story:** STORY-004
**Description:** Spawn.
**Files:**
- Create: \`src/spawn.ts\`
`;

const base = {
  specPath: "haren/artifacts/03-modules/m/spec.md",
  designPath: "haren/artifacts/04-plans/m/design.md",
  harenDir: "haren",
};

describe("renderBrief", () => {
  test("fills every section", () => {
    const out = renderBrief(TEMPLATE, { ...base, task: findTask(TASKS, 3)! });
    expect(out).toContain("# Task 3: Worktree helpers");
    expect(out).toContain("Create and remove worktrees.");
    expect(out).toContain("STORY-002, STORY-007");
    expect(out).toContain("`haren/artifacts/03-modules/m/spec.md`");
    expect(out).toContain("- `src/worktree.ts`\n- `src/worktree.test.ts`");
    expect(out).toContain("`ensureWorktree(repo, module, n, base)`");
    expect(out).toContain("bun test worktree.test.ts");
    expect(out).not.toMatch(/\{\{\w+\}\}/);
  });

  test("rules section is always present", () => {
    const out = renderBrief(TEMPLATE, { ...base, task: findTask(TASKS, 3)! });
    expect(out).toContain("## Rules");
    expect(out).toContain("Do not write to the haren folder (`haren`)");
    expect(out).toContain("Do not commit");
    expect(out).toContain("outside this repo");
  });

  test("feedback section only with feedback", () => {
    const task = findTask(TASKS, 3)!;
    expect(renderBrief(TEMPLATE, { ...base, task })).not.toContain("## Feedback");
    expect(renderBrief(TEMPLATE, { ...base, task, feedback: "  " })).not.toContain("## Feedback");
    const out = renderBrief(TEMPLATE, { ...base, task, feedback: "- fix the null case" });
    expect(out).toContain("## Feedback from the last review");
    expect(out).toContain("- fix the null case");
  });

  test("fails when the task has no Test line", () => {
    expect(() => renderBrief(TEMPLATE, { ...base, task: findTask(TASKS, 4)! })).toThrow(
      "**Test:**",
    );
  });

  test("fails when the task has no Files", () => {
    const task = { ...findTask(TASKS, 3)!, files: [] };
    expect(() => renderBrief(TEMPLATE, { ...base, task })).toThrow("**Files:**");
  });
});
