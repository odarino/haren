import { mergeClaudeStyleHook, upsertBlock } from "../workspace/root-files";
import { editorConfigTemplate, renderTemplate } from "../workspace/templates";
import type { FileSpec, InstallContext } from "./types";

/** The haren block in a markdown instruction file (CLAUDE.md, AGENTS.md, ...). */
export function instructionBlock(file: string, ctx: InstallContext): FileSpec {
  const config = renderTemplate(editorConfigTemplate, ctx.harenName);
  return { path: file, make: (old) => upsertBlock(old, config, file), markdown: true };
}

/** Framework skills and agents copied as they are into `dir` (".claude"). */
export function frameworkCopies(dir: string, ctx: InstallContext): FileSpec[] {
  return ctx.framework.map((f) => ({
    path: `${dir}/${f.path}`,
    make: () => f.content,
    group: `${dir}/${f.group}/`,
  }));
}

/**
 * Phase and tracking skills installed for experimental hosts. Codex limits
 * skill metadata to a small share of context, so the other skills stay in
 * `<harenDir>/skills/` and the agent reads them from there.
 */
export const CORE_SKILLS = new Set([
  "haren-ideate",
  "haren-discover",
  "haren-decompose",
  "haren-plan",
  "haren-implement",
  "haren-evaluate",
  "haren-extract",
  "haren-release",
  "haren-read-context",
  "haren-update-tracking",
  "haren-onboard",
]);

/** Core framework skills only, copied into `<dir>/skills/`. */
export function skillFiles(dir: string, ctx: InstallContext): FileSpec[] {
  return frameworkCopies(dir, {
    ...ctx,
    framework: ctx.framework.filter(
      (f) => f.group === "skills" && CORE_SKILLS.has(f.path.split("/")[1] ?? ""),
    ),
  });
}

/** Framework agents written as `<dir>/<name>.<ext>`, optionally converted. */
export function agentFiles(
  dir: string,
  ctx: InstallContext,
  convert: (content: string, name: string) => string = (c) => c,
  ext = "md",
): FileSpec[] {
  return ctx.framework
    .filter((f) => f.group === "agents")
    .map((f) => {
      const name = f.path.replace(/^agents\//, "").replace(/\.md$/, "");
      return {
        path: `${dir}/${name}.${ext}`,
        make: () => convert(f.content, name),
        group: `${dir}/`,
      };
    });
}

/** A Claude-style `hooks.PreToolUse` gate entry in the JSON file at `path`. */
export function claudeStyleHook(path: string, matcher: string, command: string): FileSpec {
  return { path, make: (old) => mergeClaudeStyleHook(old, path, matcher, command) };
}

function splitFrontmatter(text: string): { data: Record<string, unknown>; body: string } {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!fm) return { data: {}, body: text };
  let data: unknown;
  try {
    data = Bun.YAML.parse(fm[1] ?? "");
  } catch {
    data = {};
  }
  return {
    data: data && typeof data === "object" ? (data as Record<string, unknown>) : {},
    body: text.slice(fm[0].length),
  };
}

/** A TOML basic string (JSON escapes are valid TOML escapes). */
function tomlString(value: string): string {
  return JSON.stringify(value);
}

/** A TOML multi-line basic string. Backslashes and quotes are escaped, so `"""` in the body is safe. */
function tomlMultiline(value: string): string {
  return `"""\n${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"""`;
}

/** Convert a markdown agent (frontmatter + body) to a Codex agent TOML file. */
export function agentToToml(content: string, name: string): string {
  const { data, body } = splitFrontmatter(content);
  const lines = [`name = ${tomlString(name)}`];
  const description = typeof data.description === "string" ? data.description : name;
  lines.push(`description = ${tomlString(description)}`);
  if (typeof data.model === "string" && data.model) lines.push(`model = ${tomlString(data.model)}`);
  lines.push(`developer_instructions = ${tomlMultiline(body)}`);
  return `${lines.join("\n")}\n`;
}

/** Rebuild the frontmatter of a markdown agent with only the given fields. */
export function withFrontmatter(
  content: string,
  pick: (data: Record<string, unknown>, name: string) => Record<string, string>,
  name: string,
): string {
  const { data, body } = splitFrontmatter(content);
  const fields = Object.entries(pick(data, name))
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
    .join("\n");
  return `---\n${fields}\n---\n${body}`;
}

export const GATE_NOTE_NO_HOOK =
  "no workspace hook API; the brainstorming gate works only through the instructions in AGENTS.md.";
