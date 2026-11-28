---
name: multi-model
repos: [default]
dependencies: [multi-host]
complexity: large
---

# Module: multi-model

## Description
Let Claude plan and review while another model writes the code. `haren exec` runs one task with an external executor (any host adapter with `exec()`) in its own git worktree, and records the result. The `haren-implement` skill reviews the result in the session, asks for fixes up to `maxRetries` times, and then asks the user before Claude fixes the task itself. Everything sits behind the `multi-model` experimental flag.

## Responsibilities
- The `models.executor` block in `manifest.yaml` (runner, model, env, maxRetries, timeoutMinutes)
- The `haren exec` command: worktree, brief, executor run, test run, result file, retry count, tracking events
- The task brief template and the planner rules for self-contained tasks
- The review loop in the `haren-implement` skill

## Interfaces

### Exposed

| Interface | Type | Description |
|-----------|------|-------------|
| `haren exec --module <m> --task <id> [--retry --feedback <file>]` | CLI | Run one task with the executor |
| `artifacts/05-exec/<module>/<task>/result-<n>.json` | File | Run result for the reviewer |
| `exec.started`, `exec.finished` | Events | Tracking events |
| `content/templates/task-brief.md` | Template | Brief given to the executor |

### Consumed

| Dependency | Interface | Description |
|------------|-----------|-------------|
| multi-host | `HostAdapter.exec()`, `getHost()` | Build the executor argv |
| multi-host | `isExperimental()` | Gate the feature |

## Target Repos
- default: `apps/cli/src/commands/exec.ts`, `apps/cli/src/exec/`, `apps/cli/src/workspace/manifest.ts`, `content/skills/implement/`, `content/skills/plan/`, `content/templates/task-brief.md`

## Related Artifacts
- Spec: `artifacts/03-modules/multi-model/spec.md`
