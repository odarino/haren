## Session 2026-11-30

### Working on: task-3-worktree-helpers
- exec/worktree.ts: baseBranch, assertClean, ensureWorktree (prunes first, realpath compare), commitAll, diffInfo (--no-renames), removeWorktree.
- Commit: default@233a64b
- Subagent wrote code with TDD; main session reviewed code, ran full suite (775 pass) and tsc.
- Deviation: commit author fallback via -c user.name/email instead of gitEnv (gitEnv sets no author).

### Next up
Task 6 (brief), then Task 7.
