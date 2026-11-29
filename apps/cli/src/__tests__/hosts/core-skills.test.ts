import { describe, it, expect } from "bun:test";
import { CORE_SKILLS, skillFiles } from "../../hosts/shared";
import type { InstallContext } from "../../hosts/types";

describe("skillFiles for experimental hosts", () => {
  it("copies only core skills, with all their files", () => {
    const ctx = {
      harenName: "haren",
      framework: [
        { path: "skills/haren-plan/SKILL.md", content: "p", group: "skills" },
        { path: "skills/haren-plan/ref.md", content: "r", group: "skills" },
        { path: "skills/haren-ui-review/SKILL.md", content: "u", group: "skills" },
        { path: "skills/backlog-sync/SKILL.md", content: "b", group: "skills" },
        { path: "agents/haren-developer.md", content: "a", group: "agents" },
      ],
    } as unknown as InstallContext;
    expect(skillFiles(".agents", ctx).map((f) => f.path)).toEqual([
      ".agents/skills/haren-plan/SKILL.md",
      ".agents/skills/haren-plan/ref.md",
    ]);
  });

  it("keeps the core list small", () => {
    expect(CORE_SKILLS.size).toBeLessThanOrEqual(12);
    expect(CORE_SKILLS.has("haren-plan")).toBe(true);
  });
});
