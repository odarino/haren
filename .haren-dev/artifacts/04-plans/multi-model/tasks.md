---
module: multi-model
date: 2026-11-30
total_tasks: 9
owner: Dev
status: approved
---

# Tasks: multi-model

Spec: `artifacts/03-modules/multi-model/spec.md`
Design: `artifacts/04-plans/multi-model/design.md`

All tasks: repo `default`. Paths are relative to the repo root.

## Task 1: Executor config and secret rules

**Story:** STORY-001, STORY-008
**Test:** `bun test apps/cli/src/__tests__/exec/config.test.ts`
**Description:** `readExecutorConfig(manifest)` reads `models.executor`, applies defaults (`maxRetries` 2, `timeoutMinutes` 30), checks ranges, checks that `runner` is a host with `exec()` (error lists valid runners), and rejects a KEY/TOKEN/SECRET env value that is not exactly `${NAME}`. `resolveEnv(env, processEnv)` resolves `${NAME}` and fails with the missing names only. `requireMultiModel(manifest)` fails unless both `multi-model` and `multi-host` are on.
**Files:**
- Create: `apps/cli/src/exec/config.ts`
- Test: `apps/cli/src/__tests__/exec/config.test.ts`
**Dependencies:** none
**Estimated size:** small

---

## Task 2: Task parser and tasks template lines

**Story:** STORY-009
**Test:** `bun test apps/cli/src/__tests__/exec/task.test.ts`
**Description:** `findTask(tasksText, n)` returns `{number, title, stories, repo?, test?, files, body}` for `## Task <n>`, or undefined. `resolveTaskRepo(task, moduleRepos)` returns the repo key: the `**Repo:**` value (must be in the module's repos), or the only repo; else an error. Add the optional `**Repo:**` and `**Test:**` lines to `content/templates/tasks.md`.
**Files:**
- Create: `apps/cli/src/exec/task.ts`
- Modify: `content/templates/tasks.md`
- Test: `apps/cli/src/__tests__/exec/task.test.ts`
**Dependencies:** none
**Estimated size:** small

---

## Task 3: Worktree helpers

**Story:** STORY-002, STORY-007
**Test:** `bun test apps/cli/src/__tests__/exec/worktree.test.ts`
**Description:** On a temp git repo: `baseBranch(repo)` (error on detached HEAD), `assertClean(repo)` (tracked changes → error), `ensureWorktree(repo, module, n, base)` (creates `.haren-worktrees/<module>-<n>` on `exec/<module>/<n>`, reuses it on retry, adds `.haren-worktrees/` to `.git/info/exclude` once), `commitAll(wt, message)` (returns sha or null when nothing changed), `diffInfo(repo, base, branch)` (changed paths + stat), `removeWorktree(repo, module, n)` (worktree and branch; no error if absent). Uses `runGit`.
**Files:**
- Create: `apps/cli/src/exec/worktree.ts`
- Test: `apps/cli/src/__tests__/exec/worktree.test.ts`
**Dependencies:** none
**Estimated size:** medium

---

## Task 4: Spawn with timeout and process group kill

**Story:** STORY-004, STORY-008
**Test:** `bun test apps/cli/src/__tests__/exec/spawn.test.ts`
**Description:** `runWithTimeout(argv, {cwd, env, timeoutMs, logPath})` spawns with `node:child_process` `detached: true`, merges `env` into the child env only, writes stdout and stderr to the log, and on timeout sends SIGTERM to `-pid`, then SIGKILL after 5 s. Returns `{exitCode, timedOut}`. Test: a script that starts a background `sleep` child is killed with its child (check the child pid is gone); env var visible in the child and not in `process.env`.
**Files:**
- Create: `apps/cli/src/exec/spawn.ts`
- Test: `apps/cli/src/__tests__/exec/spawn.test.ts`, `apps/cli/src/__tests__/exec/fixtures/spawn-tree.sh`
**Dependencies:** none
**Estimated size:** small

---

## Task 5: Violations, run numbers and result files

**Story:** STORY-003, STORY-005
**Test:** `bun test apps/cli/src/__tests__/exec/violations.test.ts apps/cli/src/__tests__/exec/runs.test.ts`
**Description:** `findViolations(paths, {harenDirRel})` flags paths under the haren folder, under `.haren-worktrees/`, absolute paths, and paths with `..`. `nextRun(dir)`, `checkRunAllowed({run, retry, maxRetries})` (first run with existing results → error; run > 1 + maxRetries → error with a clear message), `writeResult(dir, result)` and `readLatestResult(dir)`. `isPass(result)` as in the design.
**Files:**
- Create: `apps/cli/src/exec/violations.ts`, `apps/cli/src/exec/runs.ts`
- Test: `apps/cli/src/__tests__/exec/violations.test.ts`, `apps/cli/src/__tests__/exec/runs.test.ts`
**Dependencies:** none
**Estimated size:** small

---

## Task 6: Brief template and renderer

**Story:** STORY-005, STORY-009
**Test:** `bun test apps/cli/src/__tests__/exec/brief.test.ts`
**Description:** New `content/templates/task-brief.md` with sections: Goal, Acceptance criteria (stories), Files to read (spec, design paths), Files to change, Interfaces, Test command, Rules (no writes to the haren folder, no commits, no other branches, no files outside the repo), Feedback (only on retry). `renderBrief({task, specPath, designPath, feedback?})` fills it and fails if a required section would be empty.
**Files:**
- Create: `content/templates/task-brief.md`, `apps/cli/src/exec/brief.ts`
- Test: `apps/cli/src/__tests__/exec/brief.test.ts`
**Dependencies:** Task 2
**Estimated size:** small

---

## Task 7: `haren exec` command and run flow

**Story:** STORY-002, STORY-003, STORY-004, STORY-005, STORY-008
**Test:** `bun test apps/cli/src/__tests__/exec/run.test.ts apps/cli/src/__tests__/commands/exec.test.ts`
**Description:** `runExec()` runs the 10 steps of spec requirement 4 with the units of Tasks 1–6. Add `exec.started` and `exec.finished` to `EVENT_TYPES`. `commands/exec.ts` parses `--module`, `--task`, `--retry`, `--feedback`, `--clean`, `--haren-dir`; checks the module status (`planned` or `implementing`); prints the result path. Help text in `index.ts`. Integration test with a fake runner (a host stub whose `exec()` returns `fake-runner.sh`): PASS run, test FAIL, violation (writes into the haren folder), timeout, retry with feedback writes `brief-2.md`, fourth run refused, `--clean` removes worktree and branch, base branch has no new commit after a run.
**Files:**
- Create: `apps/cli/src/exec/run.ts`, `apps/cli/src/commands/exec.ts`, `apps/cli/src/__tests__/exec/fixtures/fake-runner.sh`
- Modify: `apps/cli/src/index.ts`, `apps/cli/src/workspace/events.ts`
- Test: `apps/cli/src/__tests__/exec/run.test.ts`, `apps/cli/src/__tests__/commands/exec.test.ts`
**Dependencies:** Task 1, Task 2, Task 3, Task 4, Task 5, Task 6
**Estimated size:** medium

---

## Task 8: Implement and plan skills

**Story:** STORY-006, STORY-007, STORY-009
**Test:** `bun test apps/cli/src/__tests__/content`
**Description:** `content/skills/implement/SKILL.md`: a section used only when `multi-model` is on and the runner is not `claude-code` without `env`. Loop: `haren exec` → read result and `git diff baseBranch...branch` → review against spec and task → PASS: `git merge --no-ff`, `haren exec --clean`, tracking as usual → FAIL with retries left: write feedback file, `haren exec --retry --feedback` → no retries left: ask the user with three options (Claude fixes in the worktree / skip task / user handles) and wait. `content/skills/plan/SKILL.md`: with `multi-model` on, each task has Files, Interfaces, `**Test:**`, and `**Repo:**` for multi-repo modules. With the flag off, both skills read as in 1.7.0 (the new text sits in one guarded section each). Add a content test that the sections exist and name the commands.
**Files:**
- Modify: `content/skills/implement/SKILL.md`, `content/skills/plan/SKILL.md`
- Test: `apps/cli/src/__tests__/content/multi-model-skills.test.ts`
**Dependencies:** Task 7
**Estimated size:** small

---

## Task 9: Docs and manual verification

**Story:** STORY-001, STORY-008
**Test:** `bun test`
**Description:** CHANGELOG `## Unreleased`: experimental multi-model. README: a short "Multi-model (experimental)" section with the manifest block and the `${VAR}` rule. Run `bun apps/cli/src/index.ts upgrade --haren-dir .haren-dev --yes` so the dogfood copy gets the new skills and template. Manual: `verify-with-agent` on a sample project with runner `codex`, and with runner `claude-code` + an Anthropic-compatible `ANTHROPIC_BASE_URL` (if the user gives a key name).
**Files:**
- Modify: `CHANGELOG.md`, `README.md`
**Dependencies:** Task 8
**Estimated size:** small
