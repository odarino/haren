import type { PlanTask } from "./task";

export interface BriefInput {
  task: PlanTask;
  specPath: string;
  designPath: string;
  /** Haren folder name as the executor sees it, for the rules section. */
  harenDir: string;
  feedback?: string;
}

function line(body: string, name: string): string | undefined {
  const l = body.split(/\r?\n/).find((x) => x.startsWith(`**${name}:**`));
  return l?.slice(name.length + 5).trim() || undefined;
}

/** Fill the task-brief template. Fails when a required section would be empty. */
export function renderBrief(template: string, input: BriefInput): string {
  const { task } = input;
  const missing: string[] = [];
  const description = line(task.body, "Description");
  if (!description) missing.push("**Description:**");
  if (task.files.length === 0) missing.push("**Files:**");
  if (!task.test) missing.push("**Test:**");
  if (task.stories.length === 0) missing.push("**Story:**");
  if (missing.length > 0) {
    throw new Error(`Task ${task.number} has no ${missing.join(", ")} line; add it to tasks.md`);
  }
  const feedback = input.feedback?.trim()
    ? `\n## Feedback from the last review\n\nFix these points first:\n\n${input.feedback.trim()}\n`
    : "";
  const values: Record<string, string> = {
    number: String(task.number),
    title: task.title,
    description: description!,
    stories: task.stories.join(", "),
    specPath: input.specPath,
    designPath: input.designPath,
    files: task.files.map((f) => `- \`${f}\``).join("\n"),
    interfaces:
      line(task.body, "Interfaces") ?? "Follow the interfaces in the design and the spec.",
    test: task.test!,
    harenDir: input.harenDir,
    feedback,
  };
  return template.replace(/\{\{(\w+)\}\}/g, (m, k: string) => values[k] ?? m);
}
