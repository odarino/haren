---
module: multi-model
feature: task-3-worktree-helpers
task: 3
date: 2026-11-30
---

# Test report: multi-model — Task 3: Worktree helpers

- `bunx tsc --noEmit -p apps/cli`: exit 0. Full `cd apps/cli && bun test`: 798 pass, 2 fail (both `install/install-sh.test.ts`, 5 s timeouts; install.sh is not touched by this module, unrelated).
- Task tests: worktree.test.ts pass.
