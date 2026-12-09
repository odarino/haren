---
module: exec-launcher
date: 2026-12-09
tasks: artifacts/04-plans/exec-launcher/tasks.md
owner: Dev
---

# Implementation Checklist: exec-launcher

Tick an item only after you verify it in the code or a test run. If the code differs, keep it unticked and add `— changed: {what and why}`. To skip, add `— skipped: {reason}`.

## Task 1: Launcher setting
- [x] Tests: default `none`; `tmux`, `herdr`, `orca` accepted; `screen` rejected with the list
- [x] Contract: `ExecutorConfig.launcher` as in design

## Task 2: Run script, env file, drivers
- [x] Tests: exact start/stop/remove commands per driver; session name sanitized and ≤ 32 chars; quoting of a path with a space and a `'`
- [x] Security: script and `launcher.json` contain no env value; env file mode 0600 and in the OS temp folder
- [x] tmux sets `remain-on-exit` in the same call as `new-session`

## Task 3: runInLauncher and the run flow
- [x] Tests: exit 3 → `exitCode: 3`; timeout → `timedOut: true` and `stop` called; `launcher: none` path unchanged — changed: on timeout Orca closes the terminal (it has no call to stop only the program); tmux respawns the pane with a note, herdr runs `hc kill`. The log file keeps the output
- [x] Missing binary fails before the worktree is created
- [x] `cleanExec` removes the session with the saved handle; no error when it is gone
- [x] `harenSnapshot` skips `run-<k>.sh`, `run-<k>.exit`, `launcher.json`
- [x] Real tmux run (when tmux is on PATH) keeps the session after the run. herdr and orca also verified by hand on 2026-12-09 (exit 3, env reached the runner, session removed)

## Task 4: Docs
- [x] README and CHANGELOG describe the setting, the session name, `--clean`, and the env file
