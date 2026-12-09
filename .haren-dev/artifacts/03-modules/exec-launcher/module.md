---
name: exec-launcher
repos: [default]
dependencies: [multi-model]
complexity: medium
---

# Module: exec-launcher

## Description
Run the `haren exec` executor in a session the user can see and manage, instead of a hidden child process. `models.executor.launcher` picks `none` (default, as today), `tmux`, `herdr` or `orca`. The session is named `haren-<module>-<task>`, stays after the run so the user can read the output, and `haren exec --clean` removes it.

## Responsibilities
- The `models.executor.launcher` setting
- The run script that every launcher starts (runner, brief on stdin, log, exit file)
- One launcher driver per tool: start, stop on timeout, remove
- `--clean` removes the session

## Interfaces

### Exposed

| Interface | Type | Description |
|-----------|------|-------------|
| `models.executor.launcher: none\|tmux\|herdr\|orca` | Config | Where the executor runs |
| `artifacts/05-exec/<module>/<task>/run-<n>.sh`, `run-<n>.exit`, `launcher.json` | Files | Run script, exit code, session handle |

### Consumed

| Dependency | Interface | Description |
|------------|-----------|-------------|
| multi-model | `runExec()`, `cleanExec()`, `runWithTimeout()` result shape | The run flow that the launcher plugs into |
| multi-host | `toExecSpec()` | argv and stdin of the runner |

## Target Repos
- default: `apps/cli/src/exec/launcher.ts`, `apps/cli/src/exec/config.ts`, `apps/cli/src/exec/run.ts`, `README.md`, `CHANGELOG.md`

## Related Artifacts
- Spec: `artifacts/03-modules/exec-launcher/spec.md`
