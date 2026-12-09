---
module: exec-launcher
date: 2026-12-09
spec: artifacts/03-modules/exec-launcher/spec.md
owner: Dev
---

# Design: exec-launcher

## Architecture Overview

`runExec` today calls `runWithTimeout(argv, {cwd, env, stdin, timeoutMs, logPath})`. With a launcher, it calls `runInLauncher(...)` instead, which returns the same `SpawnResult`. Everything after the run is unchanged.

```
runExec ──► launcher == none ? runWithTimeout(argv)            (as today)
                             : runInLauncher(driver, argv, …)
                                 1. write run-<n>.sh (+ brief already on disk)
                                 2. write env to $TMPDIR/haren-env-XXXX (0600)
                                 3. driver.remove(name, old handle)   (earlier run)
                                 4. driver.start({name, cwd, script}) → handle
                                 5. save launcher.json {launcher, name, handle}
                                 6. poll run-<n>.exit every 500 ms until timeout
                                 7. timeout → driver.stop(name, handle)
```

## Data Model

```ts
type LauncherId = "none" | "tmux" | "herdr" | "orca";
interface ExecutorConfig { …; launcher: LauncherId }   // default "none"

interface LauncherDriver {
  id: Exclude<LauncherId, "none">;
  binary: string;                       // tmux | hc | orca
  installHint: string;
  start(s: { name: string; cwd: string; repo: string; script: string }): Promise<string | undefined>; // handle
  stop(name: string, handle?: string): Promise<void>;
  remove(name: string, handle?: string): Promise<void>;   // no error if absent
}
type Sh = (argv: string[]) => Promise<{ code: number; stdout: string; stderr: string }>;
```

Drivers get an injected `Sh`, so unit tests check the exact commands without the tools.

### run-<n>.sh

```sh
#!/bin/sh
cd '<worktree>' || exit 1
if [ -f '<envfile>' ]; then set -a; . '<envfile>'; set +a; rm -f '<envfile>'; fi
{ '<argv0>' '<argv1>' … < '<brief-n.md>'; echo $? > '<exit>.tmp'; } 2>&1 | tee -a '<log>'
mv '<exit>.tmp' '<exit>'
```

All values go through one `shQuote` (single quotes, `'` → `'\''`). The env file has `export KEY='value'` lines; `stdin` is fed from the brief file that `writeBrief` already wrote (the same text as `ExecSpec.stdin`). When the runner has no stdin, there is no `<` redirect.

### Paths
- `artifacts/05-exec/<m>/<n>/run-<k>.sh`, `run-<k>.exit`, `launcher.json`. `cleanExec` already moves `run-<k>.*` files; it reads `launcher.json` first and moves it too.
- The haren snapshot that detects writes to the haren folder must skip `run-<k>.sh`, `run-<k>.exit` and `launcher.json`, like it skips the other exec files.

## Key Decisions
1. **One script for all launchers.** The exit file gives one way to get the exit code; orca has no other way.
2. **Env through a temp 0600 file, deleted by the script.** tmux `-e`, herdr and orca would put values in argv or have no env flag.
3. **Session name** `haren-<module>-<task>`, sanitized to `[a-z0-9_-]`, max 32 (herdr's limit).
4. **Kept after the run.** tmux `remain-on-exit on` (set in the same tmux call as `new-session`, via `set-option` before `respawn-pane`, so no race); herdr keeps finished terminals; orca's shell stays.
5. **Timeout** stops the program (`tmux kill-session`, `hc kill`, `orca terminal close`); the log file still has the output.
6. **tmux start**: `tmux new-session -d -s <name> -c <cwd> \; set-option -t <name> remain-on-exit on \; respawn-pane -k -t <name> 'sh <script>'`.
7. **orca start**: `orca open --json` if `orca status` shows it is not running; `orca repo add --path <repo>` (ignore "already added"); `orca repo set --repo path:<repo> --external-worktree-visibility show`; `orca terminal create --worktree path:<cwd> --title <name> --command 'sh <script>' --json` → `result.terminal.handle`.

## Existing Code
- `exec/spawn.ts` `SpawnResult`, `exec/run.ts` `runExec`/`cleanExec`/`harenSnapshot`, `exec/config.ts` `readExecutorConfig`, `hosts/types.ts` `toExecSpec`.

## File Structure
- New: `apps/cli/src/exec/launcher.ts`, `apps/cli/src/__tests__/exec/launcher.test.ts`
- Changed: `exec/config.ts`, `exec/run.ts`, `README.md`, `CHANGELOG.md`

## External Dependencies
tmux ≥ 3.0, herdr-core `hc` ≥ 0.1.23, Orca ≥ 1.4 (CLI on PATH). Verified by hand on 2026-12-09.
