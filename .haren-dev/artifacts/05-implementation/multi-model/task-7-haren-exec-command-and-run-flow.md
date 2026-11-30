## Session 2026-11-30

### Working on: task-7-haren-exec-command-and-run-flow
- `exec/run.ts` (`runExec`, `cleanExec`, `activePlanDir`, `execDir`), `commands/exec.ts`, `exec` in `index.ts`, `exec.*` in `EVENT_TYPES`.
- Plan path: iteration folder when iterations are on and it has tasks.md, else `04-plans/<m>/`.
- Repos: progress.json `modules.<m>.repos`, else module.md front matter. `default` = git toplevel of the haren folder; other keys = `resolve(harenDir, entry.path)`.
- All setup checks (flag, config, status, task, Test line, missing env, base branch, run limit, clean repo) run before the worktree is made.
- Commit: default@f5b79ff
- Deviations (review fixes in the main session):
  - `assertClean` ignores the haren folder; a changed progress.json in a monorepo blocked every first run.
  - The test command runs without the executor env, so tests never see executor secrets.
  - `readExecutorConfig` takes an optional host lookup for the test stub.
- Subagent wrote code with TDD; 800 tests pass, tsc clean.

### Next up
Task 8 (skills).

## Session 2026-11-30 (fix after review attempt 1)

- Fixed the findings of the attempt 1 review in default@77be7a3 (all important and minor items).
- Spec requirement 5 and 6 updated with a changelog row (clean archives run files; retry and feedback go together).
- 806 tests pass, tsc clean.
