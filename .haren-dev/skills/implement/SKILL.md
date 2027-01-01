---
name: implement
description: Implement a module's planned features one at a time
type: sequential
agent: developer
delegates:
  - superpowers:subagent-driven-development
  - superpowers:test-driven-development
---

# Implement

Execute the implementation plan for a module, one feature at a time.

## Pre-Implementation (every session)

1. Run read-context skill to orient
2. Read tasks and `checklist.md` from the **active plan path** (see skill.md Plan Paths convention). If checklist.md is missing, tell the user and ask to run the plan skill or continue without it
3. Read `artifacts/03-modules/component-catalog.md` if it exists. Use its entries before you write new UI components, services or functions
4. Read `progress.json` to find current feature status
5. Read `artifacts/05-implementation/{module}/task-{N}-{slug}.md` if it exists for the target feature (previous session context)
6. If iterations enabled, also read the **master plan path** for broader module context if needed
7. Pick the highest-priority feature in "pending" status
8. Set up the module branch. Follow skill.md "Repos and Git":
   - Read the module's repos from the `repos:` front matter of `artifacts/03-modules/{module}/module.md`. If it lists no repos, follow "No repos listed" in skill.md "Repos and Git"
   - For each repo: if it has uncommitted changes, stop and ask the user what to do. Changes inside the haren folder do not count as uncommitted changes for this check
   - For each repo: if the branch `feat/{module-slug}` does not exist, create it from the repo's `default_branch`, or from the current branch if `default_branch` is not set. Then switch to it
   - If the module depends on a module that is not merged yet, follow skill.md "Dependent modules" for the base branch
   - If the module status is `planned`, set it to `implementing` with `haren track status <module> implementing`

### Migration mode only

- Read `artifacts/03-modules/deviation-log.md` before each task.
- Never change behavior that has an `approved` deviation row back to the legacy behavior.
- After all tasks of a unit pass, run `haren track unit <module> <unit> built`.

## Implementation Loop

For each feature:

1. Update feature status: `haren track feature <module> <feature> in-progress`
2. Choose the path by task size (see "Fast path" below):
   - **Small task:** implement it directly in the main session with superpowers:test-driven-development
   - **Other tasks:** delegate to superpowers:subagent-driven-development. Pass the full task description from tasks.md, the checklist section of the task and the design context from design.md. Ensure TDD discipline via superpowers:test-driven-development. Follow "Haren rules over superpowers" below
3. Before the code commit, go through the task's section in `checklist.md`. Tick an item (`- [x]`) only when you verified it in the code or in a test run. Do not tick from the design alone. If the code differs from the item, keep it unticked and add `— changed: {what and why}`. If an item does not apply or you cannot do it, keep it unticked and add `— skipped: {reason}`. Do not commit while an item is unticked without a reason. The main session ticks the items, also when a subagent wrote the code
4. After implementation:
   - (a) Commit the code in each repo that the feature changed: `git -C <repo> commit` with a descriptive message. In the monorepo layout, make one code commit for all repo keys; see skill.md "Repos and Git"
   - (b) Record each new commit SHA in `lastCommit.<repoKey>`. The repo key is a key of manifest.yaml `repos`, or `default` when `repos` is empty. Never guess a key such as `backend`: `haren track commit <module> <repoKey> <sha>`
   - Run the collect-components skill in incremental mode on the new code commits. It updates `artifacts/03-modules/component-catalog.md`
   - Update feature status: `haren track feature <module> <feature> evaluating`
   - Append to task session log (`task-{N}-{slug}.md`): what was done, decisions made, any deviations from plan, and the commit SHA for each repo
   - Append the "feature-ready" event: `haren track event feature-ready --module <module> --phase implement --feature <feature>`
   - (c) Commit the haren files (session log, `checklist.md`, `component-catalog.md`, `progress.json` and `events/events.jsonl`) in the haren repo. List the code commits in the message, for example `docs(checkout): task 2 session log — backend@abc1234, frontend@def5678`. In the monorepo layout the haren folder is in the same repo, so (a) and (c) are two commits on the same branch: the code commit first, then the haren commit. In the workspace layout, commit the haren files on the haren repo's current branch. Do not create a module branch in the haren repo.
   - Never push

## Multi-model executor (experimental)

Use this section only when `manifest.yaml` has `multi-model` in `experimental` and a `models.executor` block, and the runner is not `claude-code` with no `env`. In all other cases, skip this section.

In this mode another model writes the code. You review it. Replace step 2 of the Implementation Loop with these steps for each task:

1. Run `haren exec --module <module> --task <n>`. Do not write the code yourself. Do not write to the haren folder while it runs (no session log, no `haren track`): the CLI reports any change there as a violation.
2. Read the result file that the command prints (`artifacts/05-exec/<module>/<n>/result-<k>.json`). Read the diff: `git -C <repo> diff <baseBranch>...<branch>`, with `baseBranch` and `branch` from the result.
3. Review the diff against the spec stories and the task. A result with `pass: false` is a FAIL. A result with `pass: true` can still FAIL your review.
4. PASS:
   - Run `git -C <repo> merge --no-ff <branch>` on `baseBranch`.
   - Run `haren exec --clean --module <module> --task <n>`. It removes the worktree and the branch, and moves the run files to `cleaned-<time>/`.
   - Go on with step 3 of the Implementation Loop (checklist, tracking, session log). The merge commit is the code commit of the task.
5. FAIL and `retriesLeft` > 0:
   - Write the review points to `artifacts/05-exec/<module>/<n>/feedback-<k>.md`. Each point names the file, the problem and the expected behavior.
   - Run `haren exec --module <module> --task <n> --retry --feedback <that file>`. Then go back to step 2.
6. FAIL and `retriesLeft` = 0: stop. Ask the user to choose one option, and wait for the answer:
   - A) Claude fixes the task in the worktree. Commit the fix on `<branch>` in the worktree (`git -C <worktree> commit`), then merge as in step 4.
   - B) Skip the task: `haren track feature <module> <feature> blocked`.
   - C) The user handles the task.
   Never fix the task yourself without this answer.

The CLI counts the retries. Do not count them yourself. `haren exec` never merges and never pushes. A failed run keeps its worktree, so you and the user can read it.

## Fast path

A task is **small** when it changes about 30 lines or fewer, adds no new external dependency and has no schema migration. The plan marks a small module (see the plan skill). For a small task, skip superpowers:subagent-driven-development. Write the failing test, implement, verify and commit in the main session. TDD and the commit steps stay the same. If the user asks for the full path, use superpowers:subagent-driven-development for every task.

## Haren rules over superpowers

Superpowers 7 decides plan conflicts itself and goes on. In haren, these rules have priority:

- **Blocked task or wrong plan:** if the spec does not answer the question, do not make a ruling. Run `haren track feature <module> <feature> blocked` and ask the user.
- **Branch:** stay on `feat/{module-slug}`. Do not create another branch for the plan.
- **Rulings and deferred minors:** copy every `Ruling:` and `minor (deferred)` line from the superpowers ledger to the task session log before the ledger is deleted.
- **End of the work:** do not use superpowers:finishing-a-development-branch. Go on with step 3 of the Implementation Loop. The evaluate and release phases finish the branch.

## Session Log

Each task gets its own session log file under `artifacts/05-implementation/{module}/`:

- **Convention:** `task-{number}-{slug}.md` where slug matches the feature key in `progress.json`
- **Examples:** `task-1-scaffold.md`, `task-2-sync-skills-api.md`, `task-5-analytics.md`
- This allows parallel development — each developer owns their task file with no merge conflicts

If iterations are enabled (check manifest.yaml for `iterations` block), include the **Iteration:** field in session log header with the value of `currentIteration` from progress.json. If not enabled, omit it.

```markdown
## Session {date} {time}

### Working on: {feature-name}
- Key decisions made and why
- Files created/modified
- Commit SHA per repo (for example backend@abc1234)
- Any deviations from the plan

### Next up
{next feature or "all features complete"}
```

## Rules

- One feature at a time — finish and commit before starting the next
- Always write tests before implementation (TDD)
- If blocked, run `haren track feature <module> <feature> blocked` and surface to user — don't guess
- If you need to deviate from the plan, document why in the session log
- Never modify files in the haren folder except session logs, the ticks in `checklist.md` and `component-catalog.md` (through the collect-components skill). Change `progress.json` and `events/events.jsonl` only with `haren track` (see update-tracking skill). Never edit them with sed or jq
- Never push. Never create pull requests unless the user asks
