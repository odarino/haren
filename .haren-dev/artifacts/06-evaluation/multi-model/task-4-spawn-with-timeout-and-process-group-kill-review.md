---
module: multi-model
feature: task-4-spawn-with-timeout-and-process-group-kill
task: 4
verdict: fail
attempt: 1
date: 2026-11-30
reviewer: haren-reviewer
---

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
