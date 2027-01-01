# Changelog

Each section lists what changed in one release. `haren upgrade` prints the sections between your old version and the new one.

## 1.9.11

Synced with superpowers 7.1.0 (was 6.2.0).

### Added

- **Companion, keyboard selection**: Tab to an option and press Enter or Space. Screen readers can tell which option is selected.

### Fixed

- **Companion, mockups in cards**: `.card-image` stacks its children from top to bottom, so a navigation bar does not push the content off the card.
- **Implement skill with superpowers 7**: subagent-driven-development 7 decides plan conflicts itself. The skill now says to mark the feature as blocked and ask the user, to copy rulings and deferred findings to the session log, and not to run finishing-a-development-branch.
- **Explore mode with superpowers 7**: brainstorming always writes the design file, uses the haren companion, and does not start superpowers:writing-plans.
- **Evaluate skill**: the review runs also when subagent-driven-development reviewed the task already.
- **Companion on Cursor**: the visual-companion skill tells how to keep the server alive (`--foreground` with `block_until_ms: 0`).

## 1.9.10

### Fixed

- **Read-only repos, shell commands and sibling worktrees**: the gate blocked Edit and Write in a `<repo>-wt-*` folder next to a `readOnly` repo, but a shell command could still write there. The shell check now treats that folder as the read-only repo too. Run `haren upgrade` to get the new hook.

## 1.9.9

### Fixed

- **Quota watch read old log text**: the fallback run was stopped after a few seconds with the previous run's quota line, because the watch read whole agy log files changed since the run started (the earlier run's file and the shared `cli.log` were still written to). haren now notes the size of each log file at the start of the run and reads only text added after that.
- **Quota runs used retries**: `retriesLeft` counted runs stopped on a quota. It now leaves them out, as the run limit check already did.

## 1.9.8

### Fixed

- **Brainstorm gate and sibling worktrees**: with `worktreeDir: sibling`, the gate refused edits in `<repo-parent>/<repo>-wt-<module>-<task>` because the folder is outside the repo. The gate now treats a `<repo>-wt-*` folder next to a repo as that repo: allowed for a module at `planned` or later, blocked for a `readOnly` repo. Run `haren upgrade` to get the new hook.

## 1.9.7

### Added

- **Quota stop and `models.executor.fallbackModels`**: agy logs `agent executor error: ... ResourceExhausted, HTTP 429` when the model quota runs out and then hangs until the timeout. haren now watches the run log and agy's own log files, stops the run at once and records `quotaExhausted` (the line and the reset time) with `pass: false` and no test run. With `fallbackModels` set, haren starts the next run with the next model in the same worktree. Quota runs do not count against `maxRetries`. The harmless 429 that agy logs on a startup side call does not match.

### Fixed

- **`--effort` with an effort model id**: agy model ids such as `gemini-4-neon-medium` hold the effort, and agy logged "--effort is not supported for model". haren now passes `--effort` only when the model id has no effort suffix.

## 1.9.6

### Added

- **`models.executor.worktreeDir`** (`nested` default, or `sibling`): the nested worktree `<repo>/.haren-worktrees/<module>-<task>` breaks relative paths to sibling repos (`../other` in `Cargo.toml` and similar), so tests fail before they compile. With `sibling`, the worktree is `<repo-parent>/<repo>-wt-<module>-<task>`, at the same depth as the repo. `haren exec --clean` removes the worktree in either layout.

## 1.9.5

### Added

- **`models.executor.trustWorktree`** (antigravity only, default `false`): agy trusts exact paths only, so each new worktree asked for trust and blocked the run. When `true`, haren adds the exact worktree path to `trustedWorkspaces` in `~/.gemini/antigravity-cli/settings.json` before the run and removes only that path after it. Other settings stay; an unreadable settings file stops the run unchanged. A killed run can leave the path in the file.

### Docs

- README warns not to put a folder that contains the repo in agy's `trustedWorkspaces`: agy can then edit the main checkout instead of the worktree.

## 1.9.4

### Fixed

- **Edits in the main checkout are caught**: on Windows the agy TUI edited the main checkout instead of the worktree. haren now compares `git status` of the base checkout before and after the run; a new change there is a violation ("base checkout changed during the run"), so the run fails. The agy prompt and the task brief name the worktree as the only place to edit.
- **haren folder check ignores `.git/`**: git can write objects there on its own (gc, a commit just before the run), which was reported as "haren folder changed during the run".

## 1.9.3

### Fixed

- **herdr launcher session shows in the herdr app**: `hc run --no-parent` made a detached terminal with no tab, reachable only by `hc attach`. When haren runs inside a herdr terminal, the session now gets that terminal's `herdr.space` label and opens as a new tab in the same space. Outside herdr it stays detached.

- **Antigravity runs live in launcher sessions**: with `launcher` set, the `antigravity` runner starts the agy TUI (`agy -i`) on a short prompt that points at the brief file, so you see the work in the session. agy does not exit after its turn: it writes `run-<n>.done` as its last step, haren then records exit 0 and goes on; the TUI stays open to read. The log holds only haren's markers in this mode. agy can ask to trust a new worktree folder: confirm it in the session, or add the repo to `trustedWorkspaces` in agy's settings.
- **Background tasks**: the task brief tells the executor to wait for or stop every background task before it stops. When agy's log ends with "waiting for N background task(s)", the result gets that line as `runnerError` and `pass: false`, so the reviewer can tell it from a test failure.

## 1.9.2

### Fixed

- **Antigravity runner reads files outside the worktree**: headless `agy` auto-denied `read_file` outside its workspace (the brief points at specs in the haren folder), so it exited 0 with no output. The runner now also allows `read_file(*)`. Edits outside the workspace stay denied.
- **A runner that did no work fails the run**: when the log has agy's "no output produced" line, the result gets `runnerError` and `pass: false`, even with exit code 0.

## 1.9.1

### Fixed

- **Launchers on Windows**: `models.executor.launcher` (tmux, herdr, orca) no longer refuses Windows. haren uses `bash` or `sh` on PATH (not WSL's), else Git Bash, to run `run-<n>.sh` and the test command, and writes `/c/...` paths and a POSIX `PATH` into the script.
- **Claude Code gate hook path**: `.claude/settings.json` now runs `bun "$CLAUDE_PROJECT_DIR/<haren>/hooks/brainstorm-gate.ts"`, so the hook works when the shell is in a repo below the workspace. Run `haren upgrade` to replace the old entry.
- **Missing runner binary**: `haren exec` stops before it makes a worktree and names the binary. For `antigravity` it says to run `agy install` or add `%LOCALAPPDATA%\agy\bin` to PATH on Windows.

### New

- **`models.executor.effort`** (`none | low | medium | high | xhigh | max`): passed as `agy --effort`. Other runners ignore it.

## 1.9.0

Both new features are experimental and off by default. The runner fixes apply to every `haren exec` run.

### New

- **Antigravity runner (experimental, `multi-host`)**: host `antigravity` (binary `agy`) installs `AGENTS.md`, `.agents/skills/` and `.agents/agents/`, and can be `models.executor.runner`. With it, the executor runs Gemini on the Google AI Pro / Ultra quota.

- **Executor launchers (experimental, `multi-model`)**: `models.executor.launcher: tmux | herdr | orca` runs `haren exec` in a session you can watch, named `haren-<module>-<task>`. The session stays after the run, and `haren exec --clean` removes it. Default `none` keeps the hidden child process.

### Fixed

- `haren exec` runners can now edit files and run the test command in headless mode. Before, `claude -p` with default settings refused both, and the run ended with no change. New flags: `claude-code` gets `--permission-mode acceptEdits --allowedTools Bash`, `cursor` gets `--force`, `qwen-code` gets `--allowed-tools run_shell_command`, `antigravity` runs with `--mode accept-edits` and a `command(*)` allow rule.
- `claude-code` and `codex` runners read the brief from stdin, not from argv. A long brief no longer hits the Windows command-line limit, and other users cannot read it with `ps`.

## 1.8.0

Both new features are experimental and off by default. With the flags off, haren behaves as in 1.7.0.

### New

- **Experimental features** (`experimental:` in `manifest.yaml`): `haren experimental enable|disable|list <name>` and `haren init --experimental <a,b>`. Known: `multi-host`, `multi-model`. An unknown value prints a warning.
- **More coding agents (experimental, `multi-host`)**: `haren init --hosts <a,b>` installs haren for `agents-md`, `codex`, `qwen-code`, `opencode` and `kimi-code`, next to `claude-code` and `cursor`. The list is saved as `hosts:` in `manifest.yaml`; `haren upgrade` adds it to existing workspaces. Output for Claude Code and Cursor does not change.
- The brainstorm gate accepts `--host <id>` and understands Qwen Code and Codex tool names.
- **Multi-model (experimental, `multi-model`)**: Claude plans and reviews while another agent writes the code. `models.executor` in `manifest.yaml` names the runner (any host with a non-interactive mode), the model, env (`${VAR}` only for secrets), `maxRetries` and `timeoutMinutes`. `haren exec --module <m> --task <n> [--retry --feedback <file>] [--clean]` runs one task in its own git worktree, runs its `**Test:**` command, checks for writes to the haren folder and writes a result file. `haren-implement` reviews, merges or asks for a retry. New template `task-brief.md`; `tasks.md` gains optional `**Repo:**` and `**Test:**` lines.

### Changed

- `haren upgrade` adds the `hosts:` list to `manifest.yaml` of existing workspaces.

## 1.7.0

### New

- **Component catalog** (`collect-components` skill): one file, `artifacts/03-modules/component-catalog.md`, lists the common UI components (with a short ASCII sketch), shared services and shared functions of your repos. The plan reads it before it designs new code. Implement updates it after each task.
- **Implementation checklist**: the plan writes `checklist.md` next to `tasks.md`, with concrete checks per task (tests, reuse, files, contract, edge cases). Implement ticks only what it verified. A difference from the plan is written as `— changed: {what and why}`, and a skip as `— skipped: {reason}`. Evaluate checks each tick.
- **Choose the mockup format**: with `ui.mockups: ask`, `generate-mockup` asks before the first mockup: ASCII, Claude Artifact or a local browser tab.
- **`artifact` UI mode**: `haren track ui-mode artifact` shows mockup options as a private Claude Artifact page (Claude Code with claude.ai only).
- **`haren track commit <module> <repoKey> --remove`** removes a stale repo key from `progress.json`.
- **What's new**: `haren upgrade` prints this changelog for the versions you skipped.

### Fixed

- `haren track status` no longer crashes on a module status from an old `progress.json` (for example `specified`). Such a module can move to `decomposed` or `planned`.
- `track status --repos`, `track commit` and `track check` use the same repo key rule. When `manifest.yaml` has no `repos`, the key is `default`.
- The brainstorm gate no longer blocks writes to files outside the workspace.
