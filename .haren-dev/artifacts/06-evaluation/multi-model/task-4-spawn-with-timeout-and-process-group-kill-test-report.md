---
module: multi-model
feature: task-4-spawn-with-timeout-and-process-group-kill
task: 4
date: 2026-11-30
---

## Attempt 3 (2026-11-30)

**Attempt:** 3

- `bunx tsc --noEmit -p apps/cli`: exit 0
- `cd apps/cli && bun test`: 807 pass, 0 fail, 72 files (62 s)
- Scratch repro r4.ts (closed stdio, open stdio, TERM-ignoring leader) under CPU load (6x `yes`), 10 runs: 0 uncaught, all `timedOut: true`.
- r3.ts (10 sequential timed-out runs) x3: all ok. r2.ts openstdio/leadertrap/plain: resolved in 320-835 ms, markers m1/m2/m3 not created, no leftover `sleep 100`.

## Attempt 2 (2026-11-30)

- `bunx tsc --noEmit -p apps/cli`: exit 0
- `cd apps/cli && bun test`: 806 pass, 0 fail, 72 files (75 s)
- Scratch repro (outside repo, not committed): 3 timed-out runs in sequence. TERM-ignoring grandchild: killed in all variants (pass). Under CPU load: uncaught `EPERM` from `spawn.ts:24` via `finish()` in 6 of 8 processes (fail). Without load: 0 of 15.

---

# Attempt 1

# Test report: multi-model — Task 4: Spawn with timeout and process group kill

- `bunx tsc --noEmit -p apps/cli`: exit 0. Full `cd apps/cli && bun test`: 798 pass, 2 fail (both `install/install-sh.test.ts`, 5 s timeouts; install.sh is not touched by this module, unrelated).
- Task tests: spawn.test.ts pass. Extra scratch test (removed after run) reproduced the surviving grandchild.
