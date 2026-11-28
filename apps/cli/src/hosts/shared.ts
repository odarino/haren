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

/** Framework skills only, copied into `<dir>/skills/`. */
export function skillFiles(dir: string, ctx: InstallContext): FileSpec[] {
  return frameworkCopies(dir, {
    ...ctx,
    framework: ctx.framework.filter((f) => f.group === "skills"),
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
