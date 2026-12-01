---
type: release-plan
date: 2026-12-01
status: approved
---

# Release Plan

<!-- Newest release first. Keep old releases below. -->

## Release 1.8.0 — 2026-12-01

**Modules:** multi-host, multi-model (both behind `experimental` flags)
**Status:** in progress

### Preconditions
- [x] Every feature of each module is `passing`
- [x] Each module branch is merged into `main` (PR #5, PR #6)
- [x] multi-model depends on multi-host; both are in this release
- [x] Seed data and fixtures use synthetic data only

### Steps

| # | Module | Repo | Branch / tag | Preconditions | Deploy command | Verify command | Rollback | Owner | Result |
|---|--------|------|--------------|---------------|----------------|----------------|----------|-------|--------|
| 1 | multi-host, multi-model | default | `release/1.8.0` → `main`, tag `v1.8.0` | 807 tests pass, build OK | push branch, PR, merge, `git tag -a v1.8.0`, `gh release create v1.8.0` | `gh release view v1.8.0` | delete the release and tag | user | pending |
| 2 | multi-host, multi-model | default | `v1.8.0` | step 1 done, tarball has no sensitive terms | `cd apps/cli && npm publish --access public` | `npm view @odarino/haren version` = 1.8.0 | `npm deprecate @odarino/haren@1.8.0 "<reason>"` | user | pending |

### Notes
- Both features stay experimental. With the flags off, behavior is the same as 1.7.0.
