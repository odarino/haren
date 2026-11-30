---
module: multi-model
feature: task-7-haren-exec-command-and-run-flow
task: 7
verdict: pass
attempt: 2
date: 2026-11-30
reviewer: haren-reviewer
---

# Review: multi-model — Task 7: haren exec command and run flow

## Attempt 2

**Verdict:** pass
**Attempt:** 2
**Date:** 2026-11-30

### Summary
All three attempt-1 issues are fixed and covered by tests. Checked against spec requirements 5 and 6 (changed 2026-11-30). tsc clean, full suite 806/806 pass.

### Verified fixed
1. `--clean` loop: `cleanExec` (`apps/cli/src/exec/run.ts:290-304`) moves `result|brief|run|feedback-N.*` into `cleaned-<ISO>/`; `nextRun` (`runs.ts:43-52`) reads only the top folder, so the next run is 1. Test `run, clean, run again starts at run 1` passes. Matches requirement 6.
2. Test env secrets: `referencedVars` (`config.ts:115-120`) plus `unsetEnv` remove the `${VAR}` sources from the test command env (`run.ts:251-252`).
3. `--retry`/`--feedback` pairing: `commands/exec.ts:31-35` refuses one without the other; usage string updated. Matches requirement 5.

Claimed minor fixes from tasks 3, 5, 8:
- Dirty check when a retry recreates the worktree: `run.ts:220-222`. Verified in code.
- Run number reuse: a run with only `brief-N.md`/`run-N.log` keeps its number (`RUN_FILE_RE`, `runs.ts:24`); test passes.
- Haren folder outside the repo: snapshot of size+mtime before and after the runner (`run.ts:245-247`, `305-333`) skips `artifacts/05-exec` and `events`, which are the only places exec writes. The brief and event are written before the first snapshot. No false positive from exec's own writes. Test `writes to the real haren folder are a violation` passes.
- Implement skill option A now commits on the exec branch (`content/skills/implement/SKILL.md`).

### Issues
1. minor: the snapshot (`run.ts:305-325`) flags any change in the haren folder during the run, also one made by the user or the orchestrating Claude session (for example a session log or `progress.json` via `haren track`) while the executor runs (up to `timeoutMinutes`). That gives a false FAIL. Suggest: document in the implement skill that Claude must not write to the haren folder during `haren exec`, or exclude `sessions/`.
2. minor: size+mtime can miss a same-size rewrite within the file system's mtime granularity (1 s on HFS+/FAT, ns on APFS). Acceptable as best effort; note it in a comment.
3. dependency: the timeout path of `runExec` uses `runWithTimeout`, which can crash with uncaught EPERM (task 4 attempt 2, issue 1). The fix belongs to task 4.

### Assumptions made
- Task 4 issue is judged under task 4, not here.
- Concurrent writes by the orchestrator are treated as a minor, because the spec says only that a run that edits the haren folder is a FAIL.

---

# Attempt 1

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
