---
module: exec-launcher
date: 2026-12-09
tasks: artifacts/04-plans/exec-launcher/tasks.md
owner: Dev
---

# Implementation Checklist: exec-launcher

Tick an item only after you verify it in the code or a test run. If the code differs, keep it unticked and add `— changed: {what and why}`. To skip, add `— skipped: {reason}`.

## Task 1: Launcher setting
- [ ] Tests: default `none`; `tmux`, `herdr`, `orca` accepted; `screen` rejected with the list
- [ ] Contract: `ExecutorConfig.launcher` as in design

## Task 2: Run script, env file, drivers
- [ ] Tests: exact start/stop/remove commands per driver; session name sanitized and ≤ 32 chars; quoting of a path with a space and a `'`
- [ ] Security: script and `launcher.json` contain no env value; env file mode 0600 and in the OS temp folder
- [ ] tmux sets `remain-on-exit` in the same call as `new-session`

## Task 3: runInLauncher and the run flow
- [ ] Tests: exit 3 → `exitCode: 3`; timeout → `timedOut: true` and `stop` called; `launcher: none` path unchanged
- [ ] Missing binary fails before the worktree is created
- [ ] `cleanExec` removes the session with the saved handle; no error when it is gone
- [ ] `harenSnapshot` skips `run-<k>.sh`, `run-<k>.exit`, `launcher.json`
- [ ] Real tmux run (when tmux is on PATH) keeps the session after the run

## Task 4: Docs
- [ ] README and CHANGELOG describe the setting, the session name, `--clean`, and the env file
