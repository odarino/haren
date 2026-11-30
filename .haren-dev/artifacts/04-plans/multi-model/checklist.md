---
module: multi-model
date: 2026-11-30
tasks: artifacts/04-plans/multi-model/tasks.md
owner: Dev
---

# Implementation Checklist: multi-model

The developer ticks each item before the code commit of the task. The reviewer checks each ticked item against the code. An item that is not ticked and has no reason is a finding.

Tick an item only after you verify it in the code or a test run. If the code differs from the item, keep it unticked and add `— changed: {what and why}`. To skip an item, keep it unticked and add `— skipped: {reason}`.

## Task 1: Executor config and secret rules

- [x] Tests: `config.test.ts` covers defaults (`maxRetries` 2, `timeoutMinutes` 30); out-of-range values (`maxRetries` 6, `timeoutMinutes` 0); unknown runner and a runner without `exec()` (error lists valid runners); `ANTHROPIC_AUTH_TOKEN: sk-...` rejected; `ANTHROPIC_BASE_URL` plain value accepted; `resolveEnv` with one missing var names only that var; `requireMultiModel` fails when `multi-host` or `multi-model` is off
- [x] Reuse: `parseManifest` (`workspace/manifest.ts`), `isExperimental` (`workspace/experimental.ts`), `getHost`/`listHosts` (`hosts/registry.ts`). No second YAML parser
- [x] Files: `apps/cli/src/exec/config.ts`, `apps/cli/src/__tests__/exec/config.test.ts`
- [x] Contract: `ExecutorConfig {runner, model?, env, maxRetries, timeoutMinutes}` as in design Data Model
- [x] Security: no error message or log line contains an env value; tests assert the secret value is absent from the error text
- [x] Quality: lint, type check and the full test suite pass

## Task 2: Task parser and tasks template lines

- [x] Tests: `task.test.ts` covers a task with all lines; a task without `**Repo:**` and `**Test:**`; `## Task 10` not matched by `n = 1`; missing task returns undefined; `resolveTaskRepo` with one repo, with a valid `**Repo:**`, with an unknown repo key, with several repos and no `**Repo:**`
- [x] Files: `apps/cli/src/exec/task.ts`, `content/templates/tasks.md`, `apps/cli/src/__tests__/exec/task.test.ts`
- [x] Contract: return shape `{number, title, stories, repo?, test?, files, body}`; `**Test:**` value read without backticks
- [x] Template: new lines marked optional; existing plans without them still parse
- [x] Quality: lint, type check and the full test suite pass

## Task 3: Worktree helpers

- [x] Tests: `worktree.test.ts` on a temp repo covers detached HEAD error; dirty tracked file error; untracked file allowed; create then reuse (same path, no error); `.git/info/exclude` line written once after two calls; `commitAll` returns sha, and null with no changes; `diffInfo` lists added, changed and deleted paths; `removeWorktree` removes worktree and branch, and runs twice without error
- [x] Reuse: `runGit` and `gitEnv` from `workspace/git.ts`. No direct `Bun.spawn("git")`
- [x] Files: `apps/cli/src/exec/worktree.ts`, `apps/cli/src/__tests__/exec/worktree.test.ts`
- [x] Contract: path `<repo>/.haren-worktrees/<module>-<n>`, branch `exec/<module>/<n>`
- [ ] Edge cases: commit works without a global git identity — changed: `commitAll` passes `-c user.name=haren-exec -c user.email=exec@haren.local` when `user.email` is empty, because `gitEnv` has no author; tested with an empty HOME and GIT_CONFIG_GLOBAL
- [x] Quality: lint, type check and the full test suite pass

## Task 4: Spawn with timeout and process group kill

- [x] Tests: `spawn.test.ts` covers exit code passthrough; timeout kills the script and its background `sleep` child (child pid gone); `timedOut: true` on timeout; stdout and stderr in the log file; env var visible in child, absent from `process.env` after the run
- [x] Reuse: none. `plugins/adapter-run.ts` `runAdapter` kills only the parent (design Existing Code: supersede for exec)
- [x] Files: `apps/cli/src/exec/spawn.ts`, `apps/cli/src/__tests__/exec/spawn.test.ts`, `apps/cli/src/__tests__/exec/fixtures/spawn-tree.sh`
- [x] Contract: `node:child_process` `spawn` with `detached: true`; SIGTERM to `-pid`, SIGKILL after 5 s
- [x] Edge cases: missing binary returns an error result, not an unhandled exception; the test timeout stays short (under 10 s)
- [x] Quality: lint, type check and the full test suite pass

## Task 5: Violations, run numbers and result files

- [x] Tests: `violations.test.ts` covers a path under the haren folder; under `.haren-worktrees/`; absolute path; `../x`; a normal `src/` path not flagged. `runs.test.ts` covers `nextRun` on an empty and a filled folder; first run with `result-1.json` refused; run 4 with `maxRetries` 2 refused with a clear message; `maxRetries` 0 allows only run 1; write then read latest result; `isPass` false for each of the four conditions
- [x] Files: `apps/cli/src/exec/violations.ts`, `apps/cli/src/exec/runs.ts`, both tests
- [x] Contract: result fields as in spec requirement 7 plus `baseBranch`, `commit`, `pass`
- [x] Quality: lint, type check and the full test suite pass

## Task 6: Brief template and renderer

- [x] Tests: `brief.test.ts` covers a full render; Feedback section present only with feedback; error when the task has no Files or no Test; rules section always present
- [ ] Reuse: `renderTemplate` from `workspace/templates.ts` — changed: `renderTemplate` only replaces `{{harenDir}}`; `renderBrief` takes the template text and fills `{{key}}` placeholders itself
- [x] Files: `content/templates/task-brief.md`, `apps/cli/src/exec/brief.ts`, `apps/cli/src/__tests__/exec/brief.test.ts`
- [x] Contract: sections Goal, Acceptance criteria, Files to read, Files to change, Interfaces, Test command, Rules, Feedback
- [x] Rules text: no writes to the haren folder, no commits, no other branches, no files outside the repo
- [x] Quality: lint, type check and the full test suite pass

## Task 7: `haren exec` command and run flow

- [ ] Tests: `run.test.ts` with a fake runner covers PASS; test FAIL; violation (fake runner writes into the haren folder); timeout; retry with feedback writes `brief-2.md` and reuses the worktree; fourth run refused; `--clean` removes worktree and branch; base branch has no new commit after a run; `exec.started` and `exec.finished` in events. `commands/exec.ts` test covers flag off (exit 1), module not `planned`/`implementing` (exit 1), missing `--task`, result path printed, exit 0 on a FAIL result — changed: command tests run in-process like the other command tests; they check that setup errors throw and a FAIL run returns, and `main()` maps a throw to exit 1. All other cases are tested
- [x] Reuse: `appendEvent` and `EVENT_TYPES` (`workspace/events.ts`); units of Tasks 1–6. No logic copied into `run.ts`
- [ ] Files: `apps/cli/src/exec/run.ts`, `apps/cli/src/commands/exec.ts`, `fixtures/fake-runner.sh`, `index.ts`, `workspace/events.ts`, both tests — changed: also `__tests__/exec/helpers.ts` (shared temp workspace), `exec/config.ts` (optional host lookup) and `exec/worktree.ts` (`assertClean` ignores the haren folder, so changed `progress.json` does not block a run)
- [x] Contract: 10 steps in the order of spec requirement 4; exit code 0 when a result file is written, 1 on setup error
- [x] Edge cases: dirty repo and detached HEAD refused before any worktree is made; task without `**Test:**` refused; resolved env never written to the log or the result
- [x] Help text in `index.ts` lists all flags
- [x] Quality: lint, type check and the full test suite pass

## Task 8: Implement and plan skills

- [x] Tests: `multi-model-skills.test.ts` checks that the implement skill section names `haren exec`, `--retry`, `--feedback`, `--clean`, `git merge --no-ff`, and the three user options; the plan skill section names `**Test:**` and `**Repo:**`
- [x] Files: `content/skills/implement/SKILL.md`, `content/skills/plan/SKILL.md`, the test
- [x] Guard: new text in one section per skill, which starts with the `multi-model` flag condition; text outside the section unchanged (diff check)
- [x] Edit `content/` only. Do not edit `.haren-dev/skills` or `.claude/skills`
- [x] Quality: lint, type check and the full test suite pass

## Task 9: Docs and manual verification

- [x] CHANGELOG `## Unreleased` entry marks multi-model as experimental
- [x] README section shows the manifest block and the `${VAR}` rule; no real key or client name
- [x] Dogfood upgrade run; `.haren-dev/templates/task-brief.md` exists
- [x] Manual: `verify-with-agent` with runner `codex` on a sample project: one task PASS, merge done, `--clean` done — sample in scratchpad `mm-sample`: Codex (gpt-6-luna) run 1 PASS, tests 0, no violations; main session reviewed the diff, `git merge --no-ff`, `haren exec --clean` removed worktree and branch; artifacts and both events kept. The CLI loop was driven by hand by the main session, as the implement skill says
- [ ] Manual: runner `claude-code` with an Anthropic-compatible base URL — skipped: no provider key name given; argv and env pass-through are covered by unit tests
- [x] Sample project and temp trust entries cleaned up after the test — no Codex trust entry was added (non-interactive run); sample stays in the session scratchpad only
- [x] Quality: lint, type check and the full test suite pass
