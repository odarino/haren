---
module: multi-model
feature: task-2-task-parser-and-tasks-template-lines
task: 2
verdict: pass
attempt: 1
date: 2026-11-30
reviewer: haren-reviewer
---

# Review: multi-model — Task 2: Task parser and tasks template lines

**Verdict:** pass
**Attempt:** 1
**Date:** 2026-11-30

## Summary
`findTask` parses `## Task <n>` with Story, Repo, Test (backticks stripped), Files. `resolveTaskRepo` handles single repo, explicit repo and the multi-repo error. Template has the optional Repo and Test lines.

## Criteria

| Criterion | Result | Detail |
|-----------|--------|--------|
| Functionality | pass | Matches spec changelog decisions 1-2 |
| Completeness | pass |  |
| Correctness | pass | task.test.ts passes |
| Integration | pass | Used by run.ts and brief.ts |
| Screens | n.a. |  |
| Privacy | pass |  |

## Issues
None.

## Assumptions made
- Checked against spec.md (approved, 2026-11-30 changelog). Exit code 0 on a FAIL result is accepted: the spec says the command prints the path and exits.

## Test Report
See `task-2-task-parser-and-tasks-template-lines-test-report.md`. task.test.ts pass.
