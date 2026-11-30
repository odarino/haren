---
module: multi-model
date: 2026-11-30
status: approved
---

# Design: multi-model

Spec: `artifacts/03-modules/multi-model/spec.md`
Depends on: multi-host (completed, PR #5)

## Architecture Overview

`haren exec` is a CLI command. It does all the mechanical work of a run. The `haren-implement` skill does the review and the decisions.

```
haren-implement (Claude, in session)
  │  haren exec --module m --task 3            ┌─────────────────────────────┐
  ├────────────────────────────────────────────▶ exec/run.ts                 │
  │                                            │ 1 config + flag checks      │
  │                                            │ 2 task parse (tasks.md)     │
  │                                            │ 3 worktree + branch         │
  │                                            │ 4 brief-<k>.md              │
  │                                            │ 5 spawn executor (timeout,  │
  │                                            │   process group kill)       │
  │                                            │ 6 git add -A + commit       │
  │                                            │ 7 test command              │
  │                                            │ 8 diff + violations         │
  │                                            │ 9 result-<k>.json + events  │
  │  ◀── prints result path, exit 0 ───────────┴─────────────────────────────┘
  │  read result + git diff baseBranch...exec/m/3
  │  PASS → git merge --no-ff exec/m/3 into baseBranch; haren exec --clean
  │  FAIL, retriesLeft > 0 → write feedback; haren exec --retry --feedback f.md
  │  FAIL, retriesLeft = 0 → ask user: Claude fixes / skip / user handles
```

Units inside `apps/cli/src/exec/`. Each unit has one job and has its own tests:

| Unit | Job | Depends on |
|------|-----|-----------|
| `config.ts` | Read and check `models.executor`; resolve `${VAR}` from env | `workspace/manifest.ts`, `hosts/registry.ts` |
| `task.ts` | Find `## Task <n>` in tasks.md; read its Story, Files, Test, Repo lines and body | none |
| `worktree.ts` | Base branch, create/reuse worktree and branch, commit, diff stat, changed files, remove | `workspace/git.ts` |
| `brief.ts` | Render `task-brief.md` from task, spec path, design path, feedback | `workspace/templates.ts` |
| `spawn.ts` | Run argv with env, cwd, timeout; kill the process group; write the log | `node:child_process` |
| `violations.ts` | Changed paths → forbidden list (haren folder, outside the repo, `.haren-worktrees/`) | none |
| `runs.ts` | Next run number, retry limit, result file read/write | none |
| `run.ts` | The 10 steps; returns the result | all above |
| `commands/exec.ts` | Arg parse, `--retry`, `--feedback`, `--clean`, print | `exec/run.ts` |

Exit code of `haren exec`: 0 when a result file was written (PASS or FAIL is in the file). 1 for a setup error (flag off, bad config, task not found, retries used up, dirty or detached repo). The skill reads `pass` from the result, not the exit code.

## Data Model

### manifest.yaml

```yaml
experimental: [multi-host, multi-model]
models:
  executor:
    runner: codex            # host id with exec()
    model: gpt-6-luna        # optional
    env:                     # optional; KEY/TOKEN/SECRET names need ${VAR}
      ANTHROPIC_BASE_URL: https://api.deepseek.com/anthropic
      ANTHROPIC_AUTH_TOKEN: ${DEEPSEEK_API_KEY}
    maxRetries: 2            # default 2, integer 0..5
    timeoutMinutes: 30       # default 30, integer 1..240
```

```ts
interface ExecutorConfig {
  runner: string;
  model?: string;
  env: Record<string, string>;   // raw values, ${VAR} not resolved
  maxRetries: number;
  timeoutMinutes: number;
}
```

`resolveEnv(env, process.env)` returns the resolved map, or an error that names the missing variables. It never prints a value. A secret-like key (`/KEY|TOKEN|SECRET/i`) with a value that is not exactly `${NAME}` fails validation.

### tasks.md task lines

```markdown
## Task 3: Worktree helpers
**Story:** STORY-002
**Repo:** default            ← optional when the module has one repo
**Test:** `bun test apps/cli/src/__tests__/exec/worktree.test.ts`
**Files:** ...
```

### Paths

| Item | Path |
|------|------|
| Worktree | `<repo>/.haren-worktrees/<module>-<n>` (added to `<repo>/.git/info/exclude`) |
| Branch | `exec/<module>/<n>` |
| Brief | `<haren>/artifacts/05-exec/<module>/<n>/brief-<k>.md` |
| Log | `<haren>/artifacts/05-exec/<module>/<n>/run-<k>.log` |
| Result | `<haren>/artifacts/05-exec/<module>/<n>/result-<k>.json` |

`k` = 1 + the number of `result-*.json` files. `--retry` is refused when `k > 1 + maxRetries`. A first run (no `--retry`) is refused when `result-1.json` exists: use `--retry` or `--clean`.

### Result

As in spec requirement 7, plus `baseBranch`, `commit`, `pass`. `pass = exitCode === 0 && !timedOut && tests.exitCode === 0 && violations.length === 0`.

### Events

`exec.started {module, feature: "<n>", data: {run, runner, model}}` and `exec.finished {…, data: {run, runner, pass, timedOut}}` through `appendEvent`. Both names go in `EVENT_TYPES`.

## Existing Code

| Table / side effect | Existing writer or caller (file:line) | Verdict | Note |
|---------------------|---------------------------------------|---------|------|
| Executor argv | `hosts/registry.ts` `getHost()`, each adapter `exec()` | reuse | multi-host contract |
| Experimental flag | `workspace/experimental.ts:47` `isExperimental` | reuse | |
| Manifest parse | `workspace/manifest.ts:37` `parseManifest`, `normalizeRepos` | reuse | add `readExecutorConfig` next to `readMigrationConfig` |
| Git calls | `workspace/git.ts:28` `runGit`, `gitEnv` | reuse | add worktree helpers in `exec/worktree.ts` |
| Events file | `workspace/events.ts:54` `appendEvent`, `EVENT_TYPES:19` | extend | add `exec.started`, `exec.finished` |
| Process with timeout | `plugins/adapter-run.ts:77` `runAdapter` | supersede for exec | kills only the parent (`proc.kill`); exec needs the group. New `exec/spawn.ts` with `detached: true` + `process.kill(-pid)` |
| Template render | `workspace/templates.ts` `renderTemplate` | reuse | |
| Worktrees | none found: `grep -rn "worktree" apps/cli/src` | new | |
| Templates folder sync | `content/templates/` copied by `upgrade` | reuse | new `task-brief.md` ships the same way |

## Key Decisions

| Decision | Choice | Alternatives Considered | Rationale |
|----------|--------|------------------------|-----------|
| Task id and test command | `--task <n>` = number of `## Task <n>`; `**Test:**` line per task; missing line fails exec | `T-001` ids for all plans; one module-wide test command | No format change for existing plans; per-task tests are fast and precise (user, decision 1) |
| Multi-repo modules | One repo per task, `**Repo:** <key>` line, optional for one-repo modules | One worktree per repo; one-repo modules only | Simple, fits most tasks, does not block multi-repo workspaces (user, decision 2) |
| Base branch | Branch checked out in the repo at run time, saved as `baseBranch`; detached HEAD refused | `branch` field in progress.json; `--base` flag | Fits the `feat/...` per-module flow; no tracking schema change (user, decision 3) |
| Who commits | CLI runs `git add -A` and commits on `exec/...` after the executor; brief says "do not commit" | Executor must commit; no commit and copy the diff | Same result for every runner; merge keeps history (user, decision 4) |
| Process kill | `node:child_process.spawn` with `detached: true`, kill `-pid` with SIGTERM, then SIGKILL after 5 s | `Bun.spawn` + `proc.kill` | Bun.spawn has no process group option; executors start child processes (spec STORY-004) |
| Dirty base repo | Refuse when the repo has uncommitted changes in tracked files | Stash; ignore | The worktree is made from the base commit; uncommitted work would be missing and the later merge could conflict |
| Merge | Skill runs `git merge --no-ff exec/<m>/<n>` | squash; rebase | One merge commit per task shows what the executor did; NFR2 says the CLI never merges |
| Brief location | Haren folder, not the worktree | Inside the worktree | The executor must not change haren files; it reads the brief from its prompt |
| Prompt | Brief text is the prompt; argv from `exec()` | Pass a file path | Every host takes a prompt string; no file read tool needed |

## File Structure

```
apps/cli/src/
  exec/
    config.ts        readExecutorConfig, resolveEnv
    task.ts          findTask
    worktree.ts      baseBranch, ensureWorktree, commitAll, diffInfo, removeWorktree
    brief.ts         renderBrief
    spawn.ts         runWithTimeout
    violations.ts    findViolations
    runs.ts          nextRun, readResults, writeResult
    run.ts           runExec
  commands/exec.ts
  index.ts                          (+ exec command and help)
  workspace/events.ts               (+ exec.* types)
  __tests__/exec/*.test.ts
  __tests__/exec/fake-runner.sh     (integration: writes a file, sleeps, exits n)
content/
  templates/task-brief.md
  templates/tasks.md                (+ optional Repo and Test lines)
  skills/implement/SKILL.md         (+ multi-model branch)
  skills/plan/SKILL.md              (+ self-contained task rule)
CHANGELOG.md                         (Unreleased: experimental multi-model)
```

## External Dependencies
- None new. `git` (worktree support, 2.5+) and the runner CLI on PATH.
