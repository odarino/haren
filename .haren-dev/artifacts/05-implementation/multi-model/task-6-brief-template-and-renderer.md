## Session 2026-11-30

### Working on: task-6-brief-template-and-renderer
- `content/templates/task-brief.md` and `exec/brief.ts` `renderBrief(template, {task, specPath, designPath, harenDir, feedback?})`.
- Required lines: Description, Story, Files, Test. Interfaces line optional (falls back to "follow the design").
- Commit: default@b03f040
- Deviation: `renderBrief` fills `{{key}}` itself; `renderTemplate` only knows `{{harenDir}}`. Caller passes the template text, read from `<haren>/templates/task-brief.md`.
- Test and code written in the same step in the main session (small task), not strict red-first.

### Next up
Task 7 (`haren exec`).
