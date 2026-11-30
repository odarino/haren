import { describe, expect, test } from "bun:test";
import { findTask, resolveTaskRepo, type PlanTask } from "../../exec/task";

const TASKS = `# Tasks: demo

## Task 1: Executor config

**Story:** STORY-001, STORY-008
**Repo:** api
**Test:** \`bun test a.test.ts\`
**Description:** Reads config.
**Files:**
- Create: \`src/config.ts\`, \`src/env.ts\`
- Modify: \`src/config.ts\`
- Test: \`src/__tests__/config.test.ts\`
**Dependencies:** none

---

## Task 2: Plain task

**Story:** STORY-009
**Description:** No repo or test.
**Files:**
- Create: \`src/task.ts\`

## Task 10: Tenth task

**Story:** STORY-010
**Files:**
- Create: \`src/ten.ts\`
`;

describe("findTask", () => {
  test("parses a full task", () => {
    const t = findTask(TASKS, 1)!;
    expect(t.number).toBe(1);
    expect(t.title).toBe("Executor config");
    expect(t.stories).toEqual(["STORY-001", "STORY-008"]);
    expect(t.repo).toBe("api");
    expect(t.test).toBe("bun test a.test.ts");
    expect(t.files).toEqual(["src/config.ts", "src/env.ts", "src/__tests__/config.test.ts"]);
    expect(t.body.startsWith("**Story:**")).toBe(true);
    expect(t.body.endsWith("**Dependencies:** none")).toBe(true);
  });

  test("task without Repo and Test", () => {
    const t = findTask(TASKS, 2)!;
    expect(t.repo).toBeUndefined();
    expect(t.test).toBeUndefined();
    expect(t.files).toEqual(["src/task.ts"]);
    expect(t.body).not.toContain("Task 10");
  });

  test("Task 10 does not match n=1", () => {
    const text = TASKS.replace(/## Task 1: [\s\S]*?---\n/, "");
    expect(findTask(text, 1)).toBeUndefined();
    expect(findTask(TASKS, 10)?.title).toBe("Tenth task");
  });

  test("missing task returns undefined", () => {
    expect(findTask(TASKS, 7)).toBeUndefined();
  });
});

describe("resolveTaskRepo", () => {
  const base: PlanTask = { number: 1, title: "x", stories: [], files: [], body: "" };
  test("one repo", () => {
    expect(resolveTaskRepo(base, ["default"])).toBe("default");
    expect(resolveTaskRepo(base, [])).toBe("default");
  });
  test("valid Repo", () => {
    expect(resolveTaskRepo({ ...base, repo: "web" }, ["api", "web"])).toBe("web");
  });
  test("unknown key", () => {
    expect(() => resolveTaskRepo({ ...base, repo: "zzz" }, ["api", "web"])).toThrow(
      /zzz[\s\S]*api, web/,
    );
  });
  test("several repos without Repo line", () => {
    expect(() => resolveTaskRepo(base, ["api", "web"])).toThrow(/\*\*Repo:\*\*[\s\S]*api, web/);
  });
});
