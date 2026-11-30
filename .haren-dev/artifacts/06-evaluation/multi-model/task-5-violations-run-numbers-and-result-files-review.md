---
module: multi-model
feature: task-5-violations-run-numbers-and-result-files
task: 5
verdict: pass
attempt: 1
date: 2026-11-30
reviewer: haren-reviewer
---

# Review: multi-model — Task 5: Violations, run numbers and result files

**Verdict:** pass
**Attempt:** 1
**Date:** 2026-11-30

## Summary
`findViolations` flags haren folder, `.haren-worktrees`, absolute and `..` paths. `checkRunAllowed` limit is `1 + maxRetries` (maxRetries 2: run 4 refused, correct). `isPass` treats timeout, test failure and violations as FAIL. Result file has all spec fields plus `pass`.

## Criteria

| Criterion | Result | Detail |
|-----------|--------|--------|
| Functionality | pass | STORY-003, STORY-005 limit, spec req 7 |
| Completeness | pass |  |
| Correctness | pass | violations/runs tests pass; no off-by-one |
| Integration | pass |  |
| Screens | n.a. |  |
| Privacy | pass |  |

## Issues
1. minor: the check sees only the exec branch diff. When the haren folder is outside the task repo (`harenDirInRepo` returns null, `run.ts:156-160`), or when the executor writes to the main checkout (`../../.haren-dev/...`) instead of the worktree copy, nothing is flagged. Spec 4.7 defines the check as diff-based, so this is not a spec breach. Suggest: record `git status --porcelain` / a hash of the real haren folder before and after the run and add a violation on change.
2. minor: `runs.ts:41-43` counts result files. A run that throws after spawn (no result) reuses its number on the next call, overwrites `brief-N.md` and appends to `run-N.log`.

## Assumptions made
- Checked against spec.md (approved, 2026-11-30 changelog). Exit code 0 on a FAIL result is accepted: the spec says the command prints the path and exits.

## Test Report
See `task-5-violations-run-numbers-and-result-files-test-report.md`. violations.test.ts, runs.test.ts pass.
