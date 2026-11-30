export interface PlanTask {
  number: number;
  title: string;
  stories: string[];
  repo?: string;
  test?: string;
  files: string[];
  body: string;
}

/** Find `## Task <n>: <title>` in a tasks.md text and parse its fields. */
export function findTask(tasksText: string, n: number): PlanTask | undefined {
  const lines = tasksText.split(/\r?\n/);
  const heading = new RegExp(`^## Task ${n}:\\s*(.*)$`);
  const start = lines.findIndex((l) => heading.test(l));
  if (start === -1) return undefined;
  const title = (lines[start].match(heading)?.[1] ?? "").trim();

  const bodyLines: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ") || /^---\s*$/.test(line)) break;
    bodyLines.push(line);
  }
  const body = bodyLines.join("\n").trim();

  const field = (name: string) =>
    bodyLines
      .find((l) => l.startsWith(`**${name}:**`))
      ?.slice(name.length + 5)
      .trim();

  const stories = field("Story")?.match(/STORY-\d+/g) ?? [];
  const repo = field("Repo") || undefined;
  const testRaw = field("Test");
  const test = testRaw ? testRaw.replace(/^`+|`+$/g, "").trim() : undefined;

  const files: string[] = [];
  const filesAt = bodyLines.findIndex((l) => l.startsWith("**Files:**"));
  if (filesAt !== -1) {
    for (const line of bodyLines.slice(filesAt + 1)) {
      if (!/^\s*-\s/.test(line)) break;
      for (const m of line.matchAll(/`([^`]+)`/g)) {
        if (!files.includes(m[1])) files.push(m[1]);
      }
    }
  }

  return {
    number: n,
    title,
    stories,
    ...(repo ? { repo } : {}),
    ...(test ? { test } : {}),
    files,
    body,
  };
}

/** Pick the repo key a task runs in. */
export function resolveTaskRepo(task: PlanTask, moduleRepos: string[]): string {
  const repos = moduleRepos.length > 0 ? moduleRepos : ["default"];
  if (task.repo) {
    if (repos.includes(task.repo)) return task.repo;
    throw new Error(
      `Task ${task.number}: repo "${task.repo}" is not a repo of this module. Valid keys: ${repos.join(", ")}`,
    );
  }
  if (repos.length === 1) return repos[0];
  throw new Error(
    `Task ${task.number} needs a **Repo:** line because the module has several repos: ${repos.join(", ")}`,
  );
}
