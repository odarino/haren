---
module: exec-launcher
date: 2026-12-09
design: artifacts/04-plans/exec-launcher/design.md
owner: Dev
---

# Tasks: exec-launcher

## Task 1: Launcher setting

**Story:** STORY-001
**Test:** `bun test apps/cli/src/__tests__/exec/config.test.ts`
**Description:** `readExecutorConfig` reads `launcher` (default `none`; other values error and list the four).
**Files:**
- `apps/cli/src/exec/config.ts`
- `apps/cli/src/__tests__/exec/config.test.ts`
**Dependencies:** none
**Estimated size:** small

## Task 2: Run script, env file, drivers

**Story:** STORY-001, STORY-002, STORY-004
**Test:** `bun test apps/cli/src/__tests__/exec/launcher.test.ts`
**Description:** `sessionName`, `shQuote`, `writeRunScript`, `writeEnvFile`, and the three drivers with an injected `Sh`. Tests check the exact commands, quoting, that the script has no env value, and that the env file is 0600.
**Files:**
- `apps/cli/src/exec/launcher.ts`
- `apps/cli/src/__tests__/exec/launcher.test.ts`
**Dependencies:** none
**Estimated size:** medium

## Task 3: runInLauncher and the run flow

**Story:** STORY-002, STORY-003
**Test:** `bun test apps/cli/src/__tests__/exec`
**Description:** `runInLauncher` (start, save `launcher.json`, poll exit file, stop on timeout). `runExec` uses it when `launcher != none`, after the binary check. `cleanExec` removes the session. `harenSnapshot` skips the new files. Tests: a fake driver that runs the script with `sh` (exit 3, timeout); a real tmux run when tmux is on PATH.
**Files:**
- `apps/cli/src/exec/launcher.ts`
- `apps/cli/src/exec/run.ts`
- `apps/cli/src/__tests__/exec/launcher.test.ts`
- `apps/cli/src/__tests__/exec/run.test.ts`
**Dependencies:** Task 1, Task 2
**Estimated size:** medium

## Task 4: Docs

**Story:** all
**Test:** `npx prettier --check README.md CHANGELOG.md`
**Description:** README multi-model section and CHANGELOG `## Unreleased`.
**Files:**
- `README.md`
- `CHANGELOG.md`
**Dependencies:** Task 3
**Estimated size:** small
