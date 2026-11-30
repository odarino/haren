---
module: multi-model
feature: task-4-spawn-with-timeout-and-process-group-kill
task: 4
verdict: pass
attempt: 3
date: 2026-11-30
reviewer: haren-reviewer
---

# Review: multi-model — Task 4: Spawn with timeout and process group kill

## Attempt 3

**Verdict:** pass
**Attempt:** 3
**Date:** 2026-11-30

### Summary
Fix 2f757e0 makes `killGroup` best effort (returns false on any error). The attempt-2 EPERM crash is gone: 10 runs of the 3-case repro under CPU load (6x `yes`) gave 0 uncaught exceptions; all runs resolved with `timedOut: true`. The attempt-1 case (TERM-ignoring grandchild) is still killed: no marker file in any variant, no leftover `sleep 100`. New test stubs `process.kill` to throw EPERM and checks the promise resolves.

### Criteria

| Criterion | Result | Detail |
|-----------|--------|--------|
| Functionality | pass | STORY-004 / req 4.4: group killed on timeout, run resolves |
| Completeness | pass | |
| Correctness | pass | tsc exit 0; 807/807 tests pass |
| Integration | pass | `runExec` always gets a result on timeout |
| Screens | n.a. | |
| Privacy | pass | |

### Issues
1. minor: `apps/cli/src/exec/spawn.ts:97`: `if (!killGroup(pid, "SIGTERM")) return;` now also returns on non-ESRCH errors (for example EPERM while the leader is still alive). Then no SIGKILL timer is set, and if the leader does not exit, the promise never resolves. Before the fix this path threw, so it is not a regression, and I could not reproduce it (own-uid detached group). Suggested fix: always schedule `killTimer` after a timeout, whatever SIGTERM returns, or return early only on ESRCH.

### Swallowed-error check
- `finish()` (`:56`): runs only after `close`, so the leader is gone; a failed SIGKILL there can leave only processes the OS already refused to signal. No hidden problem found.
- `killTimer` (`:99`): a failed SIGKILL is ignored, but the leader `close` then calls `finish()`, which tries again. Acceptable.
- `termTimer` (`:97`): see issue 1.

### Assumptions made
- The minor issue is not blocking: it is theoretical, not reproduced, and not a regression.

---

## Attempt 2

**Verdict:** fail
**Attempt:** 2
**Date:** 2026-11-30

### Summary
Fix 77be7a3 kills a SIGTERM-ignoring grandchild: the attempt-1 case now passes (new test in spawn.test.ts, and my own repro with closed and open stdio, and with a TERM-ignoring leader). `unsetEnv` works. But the new `killGroup(child.pid, "SIGKILL")` in `finish()` throws `EPERM` on macOS when the group holds only exiting or zombie processes. The throw happens inside the `close` handler, so it is an uncaught exception and the promise never resolves.

### Criteria

| Criterion | Result | Detail |
|-----------|--------|--------|
| Functionality | fail | Timeout path can crash with uncaught EPERM (reproduced) |
| Completeness | pass | |
| Correctness | fail | tsc clean, 806/806 tests pass, but repro fails under load |
| Integration | fail | `runExec` (task 7) calls this on every run; a timed-out run can crash `haren exec` with no result file |
| Screens | n.a. | |
| Privacy | pass | |

### Issues
1. important: `apps/cli/src/exec/spawn.ts:53` (`finish`) calls `killGroup(pid, "SIGKILL")`, and `killGroup` (`:22-30`) rethrows every error except `ESRCH`. On macOS `kill(-pgid)` returns `EPERM` when the group members are zombies. Reproduced: 3 timed-out runs in a row (closed-stdio grandchild, open-stdio grandchild, TERM-ignoring leader; timeoutMs 300, killGraceMs 500) with CPU load (6x `yes`): `UNCAUGHT EPERM` in 6 of 8 processes. Also seen once without extra load in the first repro, which then hung. Without load: 0 of 15. Fix: make the kill best effort. In `killGroup`, return false on `EPERM` too (or wrap the call in `finish()` and the `killTimer` callback in try/catch). Add a test that stubs `process.kill` to throw EPERM and checks that the promise resolves with `timedOut: true`.

### Verified fixed
- Attempt-1 issue 1 (TERM-ignoring grandchild survives): fixed. Marker file not created in all repro variants.
- `unsetEnv` removes inherited names (test `unsetEnv removes inherited names`).

### Assumptions made
- An intermittent crash on the timeout path counts as a fail: the spec requires a timed-out run to give a FAIL result, not a crash.

---

# Attempt 1

# Review: multi-model — Task 4: Spawn with timeout and process group kill

**Verdict:** fail
**Attempt:** 1
**Date:** 2026-11-30

## Summary
Process group kill works for children that obey SIGTERM. A child that ignores SIGTERM survives when the group leader exits on SIGTERM, because `finish()` clears the SIGKILL timer. STORY-004 requires the runner to be killed with its child processes.

## Criteria

| Criterion | Result | Detail |
|-----------|--------|--------|
| Functionality | fail | STORY-004 not met for TERM-ignoring descendants (reproduced) |
| Completeness | pass |  |
| Correctness | fail | Existing spawn.test.ts passes but does not cover this case |
| Integration | pass |  |
| Screens | n.a. |  |
| Privacy | pass |  |

## Issues
1. important: `apps/cli/src/exec/spawn.ts:46-50` and `:88-90`. On timeout, SIGTERM goes to the group. The leader exits, `close` fires, `finish()` clears `killTimer`, and SIGKILL is never sent. A grandchild with `trap '' TERM` and closed stdio keeps running. Reproduced: `sh -c "(trap '' TERM; sleep 3; touch marker) >/dev/null 2>&1 </dev/null & exec sleep 100"`, timeoutMs 300, killGraceMs 500: result `timedOut: true`, marker file created after 3 s. Fix: when `timedOut` is true, do not clear `killTimer` in `finish()` (or send `killGroup(pid, 'SIGKILL')` in `finish()` when timedOut). Add a test with a TERM-ignoring grandchild.

## Assumptions made
- Checked against spec.md (approved, 2026-11-30 changelog). Exit code 0 on a FAIL result is accepted: the spec says the command prints the path and exits.

## Test Report
See `task-4-spawn-with-timeout-and-process-group-kill-test-report.md`. spawn.test.ts pass. Extra scratch test (removed after run) reproduced the surviving grandchild.
