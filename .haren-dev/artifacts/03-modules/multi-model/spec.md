---
module: multi-model
date: 2026-11-28
status: approved
owner: BA
---

# Spec: multi-model

## Changelog

| Date | Story | Change | Reason |
|------|-------|--------|--------|
| 2026-11-28 | all | First version | Brainstorm with the user: Claude plans and reviews, another model writes code, behind an experimental flag |
| 2026-11-30 | STORY-002, STORY-009 | `--task <n>` is the number of `## Task <n>` in tasks.md (not `1`). Each task has a `**Test:**` line; with `multi-model` on, `haren exec` fails if it is missing | Plan decision 1 |
| 2026-11-30 | STORY-002, STORY-007 | A task runs in one repo: `**Repo:** <key>` line, optional when the module has one repo. Worktree `<repo>/.haren-worktrees/<module>-<n>` | Plan decision 2 |
| 2026-11-30 | STORY-002, STORY-007 | Base branch = branch checked out in the repo at run time, saved as `baseBranch` in the result; detached HEAD is refused; the skill merges into `baseBranch` | Plan decision 3 |
| 2026-11-30 | STORY-002, STORY-003 | After the run, the CLI commits all worktree changes on `exec/<module>/<n>` (`exec(<module>): task <n> run <k>`); diff and violations use `baseBranch...exec/<module>/<n>` | Plan decision 4 |
| 2026-11-30 | STORY-005, STORY-007 | `--clean` moves run files to `cleaned-<time>/` and the next run starts at 1; `--retry` and `--feedback` go together | Evaluation attempt 1: after `--clean` a task could not run again |

## Requirements

### Functional
1. The feature runs only when `manifest.yaml` has `multi-model` in `experimental`. It also needs `multi-host`, because it uses the host registry.
2. `manifest.yaml` accepts a `models.executor` block:
   ```yaml
   models:
     executor:
       runner: codex          # id of a host that has exec()
       model: gpt-5.4         # optional
       env:                   # optional
         ANTHROPIC_BASE_URL: https://api.deepseek.com/anthropic
         ANTHROPIC_AUTH_TOKEN: ${DEEPSEEK_API_KEY}
       maxRetries: 2          # default 2
       timeoutMinutes: 30     # default 30
   ```
3. Secrets never sit in `manifest.yaml`. An `env` key whose name contains `KEY`, `TOKEN` or `SECRET` must have a `${VAR}` value. Otherwise the command fails. The CLI reads `${VAR}` from the process env at run time. Error messages show the variable name, never the value.
4. `haren exec --module <m> --task <id>`:
   1. Checks the flag, the module status (`planned` or `implementing`), the runner and its `exec()`.
   2. Creates the worktree `<repo>/.haren-worktrees/<module>-<task>` on the branch `exec/<module>/<task>`, from the branch checked out in the task's repo (`baseBranch`). Refuses a detached HEAD. The task's repo comes from its `**Repo:**` line, or the module's only repo.
   3. Writes the brief `artifacts/05-exec/<module>/<task>/brief-<n>.md` from the spec, design, task and the template.
   4. Runs `adapter.exec()` in the worktree with the timeout. On timeout it kills the whole process group.
   5. Commits all worktree changes on `exec/<module>/<task>` with the message `exec(<module>): task <task> run <n>`.
   6. Runs the task's test command (its `**Test:**` line) in the worktree.
   7. Checks the diff `baseBranch...exec/<module>/<task>` for forbidden paths: the haren folder, and any path outside the module's repos.
   8. Writes `result-<n>.json` and the log.
   9. Records `exec.started` and `exec.finished` events.
   10. Prints the result path and exits. It does not review.
5. `haren exec --retry --feedback <file>` (the two flags go together) runs steps 3–10 again in the same worktree. The new brief includes the feedback. The command refuses to run when the run count would exceed `1 + maxRetries`.
6. `haren exec --clean --module <m> --task <id>` removes the worktree and the `exec/...` branch, and moves the run files to `artifacts/05-exec/<module>/<task>/cleaned-<time>/`. The next run starts at 1.
7. Result file:
   ```json
   {
     "run": 1,
     "runner": "codex",
     "model": "gpt-5.4",
     "exitCode": 0,
     "timedOut": false,
     "tests": { "command": "bun test", "exitCode": 0 },
     "violations": [],
     "diffStat": { "files": 3, "insertions": 40, "deletions": 5 },
     "baseBranch": "feat/multi-model",
     "branch": "exec/multi-model/3",
     "worktree": ".haren-worktrees/multi-model-3",
     "commit": "<sha or null when no change>",
     "log": "artifacts/05-exec/multi-model/3/run-1.log",
     "retriesLeft": 2
   }
   ```
   A run with `timedOut: true`, a non-zero test exit code or any violation is a FAIL, even when the executor exit code is 0.
8. Skill `haren-implement`, when `multi-model` is on and the runner is not `claude-code` with no `env`:
   1. Calls `haren exec` for the task. It does not write the code itself.
   2. Reads the result and the diff, and reviews the diff against the spec and the task.
   3. PASS: merges `exec/<module>/<task>` into `baseBranch`, runs `haren exec --clean`, and updates tracking as usual.
   4. FAIL with retries left: writes feedback and calls `haren exec --retry`.
   5. FAIL with no retries left: asks the user to choose: Claude fixes the task in the worktree, skip the task, or the user handles it. Claude never fixes the task without this answer.
9. New template `content/templates/task-brief.md`: goal, acceptance criteria, files to read, files to change, interfaces, test command, rules (no writes to the haren folder, no commits on other branches, no files outside the module repos), and a feedback section for retries.
10. Skill `haren-plan`, when `multi-model` is on, writes each task so that the brief can be built from it alone: files, interfaces, a `**Test:**` line, and a `**Repo:**` line when the module has more than one repo.

### Non-Functional
1. With `multi-model` off, `haren-implement` and `haren-plan` behave as in version 1.7.0.
2. `haren exec` never pushes and never merges.
3. The retry count and the violation check live in CLI code and have unit tests. The skill does not count retries.
4. A failed or timed-out run leaves the worktree in place for the reviewer and the user.

## User Stories

### STORY-001: Configure an executor
- As a haren user, I want to choose the executor model in `manifest.yaml` so that a cheaper or stronger coding model writes the code.
- Acceptance:
  - `runner: codex` with `multi-model` and `multi-host` on passes validation.
  - `runner: cursor` fails if the cursor adapter has no `exec()`, and the error lists valid runners.
  - `ANTHROPIC_AUTH_TOKEN: sk-123` fails; `ANTHROPIC_AUTH_TOKEN: ${DEEPSEEK_API_KEY}` passes.
  - A missing `DEEPSEEK_API_KEY` at run time fails and prints only the name.

### STORY-002: Run one task with the executor
- As the implement skill, I want to run one task in an isolated worktree so that a bad run never touches `baseBranch`.
- Acceptance:
  - `haren exec --module m --task 1` creates the worktree and branch, writes `brief-1.md`, `run-1.log`, `result-1.json`.
  - The module branch has no new commits after the run.
  - `exec.started` and `exec.finished` appear in `events/events.jsonl`.

### STORY-003: Detect forbidden changes
- As a reviewer, I want runs that touch forbidden paths marked FAIL so that an executor cannot change haren state.
- Acceptance:
  - A run that edits a file under the haren folder has a violation and counts as FAIL, even when tests pass.

### STORY-004: Timeout
- As a user, I want a stuck executor stopped so that a run never hangs.
- Acceptance:
  - A runner that sleeps past `timeoutMinutes` is killed with its child processes, and the result has `timedOut: true`.

### STORY-005: Retry with feedback
- As the implement skill, I want to send review feedback back to the executor so that it can fix its own work.
- Acceptance:
  - `--retry --feedback f.md` writes `brief-2.md` with the feedback and `result-2.json`.
  - With `maxRetries: 2`, the fourth run is refused with a clear message.

### STORY-006: Ask before Claude takes over
- As a user, I want to decide what happens when the executor keeps failing so that I control cost and can judge the executor.
- Acceptance:
  - After the last allowed FAIL, the skill asks the user with three options and waits.
  - Claude edits the worktree only after the user picks "Claude fixes".

### STORY-007: Merge on PASS
- As the implement skill, I want a passing task merged and cleaned up so that `baseBranch` moves on.
- Acceptance:
  - On PASS, the skill merges `exec/<module>/<task>` into `baseBranch` and `haren exec --clean` removes the worktree and branch.

### STORY-008: Chinese models through Claude Code
- As a user, I want to run DeepSeek, Kimi, GLM or MiniMax as the executor so that I can use cheap models without a new host.
- Acceptance:
  - `runner: claude-code` with `env.ANTHROPIC_BASE_URL` and `env.ANTHROPIC_AUTH_TOKEN: ${VAR}` runs `claude -p` with those variables set for the child process only.

### STORY-009: Self-contained tasks
- As a planner, I want tasks written so that an executor with no haren knowledge can do them.
- Acceptance:
  - With `multi-model` on, every task in tasks.md lists files, interfaces and a test command.
  - The brief built from such a task has no empty template section.

## Interface Contracts

### Exposed by this module
- CLI: `haren exec --module <m> --task <id> [--retry --feedback <file>] [--clean]`
- Files: `artifacts/05-exec/<module>/<task>/{brief-<n>.md, run-<n>.log, result-<n>.json}`
- Events: `exec.started`, `exec.finished` (with `run`, `runner`, `pass`)
- Template: `content/templates/task-brief.md`

### Required from other modules
- multi-host: `getHost(id)`, `HostAdapter.exec(input: ExecInput): string[]`, `isExperimental(manifest, name)`

## Definition of Done
- [ ] All stories pass their acceptance criteria
- [ ] Integration test runs the full flow with a fake runner script (worktree, result, retry, refuse, clean)
- [ ] `verify-with-agent` run with runner `codex` and with runner `claude-code` + an Anthropic-compatible `baseUrl` on a sample project
- [ ] With `multi-model` off, implement and plan skills produce the same behavior as 1.7.0
- [ ] CHANGELOG.md entry marks the feature as experimental
- [ ] Fixtures, examples, seeds and screenshots use synthetic data. They contain no real third-party personal data

<!-- SPEC EDIT RULE: Any edit to this file that changes business logic,
     requirements, stories, or acceptance criteria MUST add a new row to the
     Changelog table above (Date, Story if applicable, Change summary, Reason).
     Agents: validate the Changelog was updated before finishing a spec touch. -->
