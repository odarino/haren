---
module: multi-model
feature: task-7-haren-exec-command-and-run-flow
task: 7
date: 2026-11-30
---

## Attempt 2 (2026-11-30)

- `bunx tsc --noEmit -p apps/cli`: exit 0
- `cd apps/cli && bun test`: 806 pass, 0 fail, 72 files (75 s)
- New tests pass: run/clean/run = run 1; clean archives result; brief-only run keeps number; haren folder write is a violation; --retry/--feedback pairing; unsetEnv.

---

# Attempt 1

# Test report: multi-model — Task 7: haren exec command and run flow

- `bunx tsc --noEmit -p apps/cli`: exit 0. Full `cd apps/cli && bun test`: 798 pass, 2 fail (both `install/install-sh.test.ts`, 5 s timeouts; install.sh is not touched by this module, unrelated).
- Task tests: run.test.ts, commands/exec.test.ts pass. Scratch test (removed) reproduced issue 1.
