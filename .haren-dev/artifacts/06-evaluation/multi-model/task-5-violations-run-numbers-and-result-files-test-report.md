---
module: multi-model
feature: task-5-violations-run-numbers-and-result-files
task: 5
date: 2026-11-30
---

# Test report: multi-model — Task 5: Violations, run numbers and result files

- `bunx tsc --noEmit -p apps/cli`: exit 0. Full `cd apps/cli && bun test`: 798 pass, 2 fail (both `install/install-sh.test.ts`, 5 s timeouts; install.sh is not touched by this module, unrelated).
- Task tests: violations.test.ts, runs.test.ts pass.
