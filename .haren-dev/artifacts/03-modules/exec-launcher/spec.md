---
module: exec-launcher
date: 2026-12-09
status: approved
owner: BA
---

# Spec: exec-launcher

## Changelog

| Date | Story | Change | Reason |
|------|-------|--------|--------|
| 2026-12-09 | all | First version | Brainstorm with the user: the executor should run in a session the user can manage (herdr, orca, tmux), headless only in v1, session kept after the run |

## Requirements

### Functional
1. `models.executor.launcher` accepts `none`, `tmux`, `herdr`, `orca`. Default `none`: the run works exactly as before.
2. With a launcher other than `none`, `haren exec` checks that the tool's binary is on PATH (`tmux`, `hc`, `orca`). If not, it fails before it creates the worktree, with an install hint.
3. haren writes `run-<n>.sh` in the task's exec folder. The script runs the runner argv in the worktree, feeds the brief file on stdin when the runner reads stdin, appends stdout and stderr to `run-<n>.log` (and shows them in the session), and writes the runner's exit code to `run-<n>.exit` (write to a temp file, then rename).
4. The session is named `haren-<module>-<task>` (characters outside `a-z0-9-_` become `-`, max 32 characters). A session left from an earlier run of the same task is removed before the new one starts.
5. haren waits for `run-<n>.exit`. The exit code becomes `exitCode` in the result. On timeout haren stops the program in the session, and the result has `timedOut: true`.
6. After the run the session stays, so the user can read the output. `haren exec --clean` removes it. A missing session is not an error.
7. The executor env (`models.executor.env`, with secrets) reaches the runner without being written to the exec folder or to argv. It goes to a file with mode 0600 in the OS temp folder; the script reads it and deletes it before it starts the runner.
8. The rest of the run does not change: commit, test command, violations, result file, events.
9. Per tool:
   - tmux: detached session in the worktree, `remain-on-exit on` set before the command runs.
   - herdr: `hc run --bg --no-parent --name <name> --cwd <worktree>`. Removal: `hc kill`, then `hc rm`.
   - orca: registers the task's repo once (`orca repo add`, external worktree visibility `show`), then `orca terminal create --worktree path:<worktree> --title <name> --command <script>`. The terminal handle is saved in `launcher.json`. Removal: `orca terminal close --terminal <handle>`. Orca must be running (`orca open` starts it).

### Non-functional
- No secret value in any file under the haren folder, in argv, or in an error message.
- Unit tests do not need tmux, herdr or orca. A tmux integration test runs when `tmux` is on PATH.

## User Stories

- **STORY-001** As a developer, I set `launcher: tmux|herdr|orca` and `haren exec` runs the executor in a named session that I can open and watch.
- **STORY-002** As a developer, I read the output of a finished run in the session, and `haren exec --clean` removes the session.
- **STORY-003** As a developer, a run in a launcher gives the same result file as a run without one (exit code, timeout, tests, violations).
- **STORY-004** As a developer, my executor secrets never land in the haren folder or in a process list.

## Acceptance Criteria
- STORY-001: with each launcher, the start command has the session name and the worktree as cwd (unit test on the built commands). With tmux on PATH, a real run creates `haren-m-1`.
- STORY-002: `cleanExec` calls the launcher's remove with the saved handle; no error when the session is gone.
- STORY-003: exit code 3 from the runner gives `exitCode: 3`; a runner that sleeps past the timeout gives `timedOut: true` and the session's program is stopped.
- STORY-004: the run script and `launcher.json` contain no env value; the temp env file is gone after the script starts.

## Out of scope
- Interactive runners (typing into the agent). v1 stays headless.
- Windows: the launchers need a POSIX shell; `none` stays the only choice on Windows.
