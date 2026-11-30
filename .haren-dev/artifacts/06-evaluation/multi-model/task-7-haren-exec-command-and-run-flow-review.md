---
module: multi-model
feature: task-7-haren-exec-command-and-run-flow
task: 7
verdict: fail
attempt: 1
date: 2026-11-30
reviewer: haren-reviewer
---

# Review: multi-model — Task 7: haren exec command and run flow

**Verdict:** fail
**Attempt:** 1
**Date:** 2026-11-30

## Summary
Run flow follows spec 4.1-4.10; secrets are absent from brief, result, events and errors; base branch gets no commit; failed runs keep the worktree; never pushes or merges. One real bug: after `--clean`, the task can never run again, and the error tells the user to use `--clean`.

## Criteria

| Criterion | Result | Detail |
|-----------|--------|--------|
| Functionality | fail | `--clean` then a new run is refused (reproduced) |
| Completeness | pass | `changed:` on command tests acceptable |
| Correctness | fail | No test for run after clean |
| Integration | pass | Events `exec.started`/`exec.finished` with run, runner, pass |
| Screens | n.a. |  |
| Privacy | pass |  |

## Issues
1. important: `apps/cli/src/exec/run.ts:274-277` (`cleanExec`) removes only the worktree and branch; `runs.ts:41-43` (`nextRun`) counts `result-*.json`, which stay. So after `haren exec --clean`, `haren exec --module m --task 1` fails with "Task already has a result. Use --retry to run again, or --clean to start over." (`runs.ts:47-50`). Reproduced with the test helpers. The message sends the user in a loop. `--retry` then starts a fresh worktree with run 2 and a reduced retry budget, and skips the dirty check. Fix: make `--clean` archive or delete the run files (e.g. move `05-exec/<m>/<n>` to `05-exec/<m>/<n>/archive-<ts>/`), or count runs only while the worktree/branch exists; fix the message accordingly; add a test (run, clean, run again = run 1).
2. minor: `run.ts:239-240` comment says the test command does not see executor secrets, but `spawn.ts:66` merges `process.env`, which holds the `${VAR}` source values. Either fix the comment or strip the referenced variable names from the test env.
3. minor: `commands/exec.ts:34-36` accepts `--retry` without `--feedback` and `--feedback` without `--retry` (feedback lands in brief-1). Spec form is `--retry --feedback <file>`. Suggest: require them together.

## Assumptions made
- Checked against spec.md (approved, 2026-11-30 changelog). Exit code 0 on a FAIL result is accepted: the spec says the command prints the path and exits.

## Test Report
See `task-7-haren-exec-command-and-run-flow-test-report.md`. run.test.ts, commands/exec.test.ts pass. Scratch test (removed) reproduced issue 1.
