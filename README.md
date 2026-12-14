```
 ██╗  ██╗  █████╗  ██████╗  ███████╗ ███╗   ██╗
 ██║  ██║ ██╔══██╗ ██╔══██╗ ██╔════╝ ████╗  ██║
 ███████║ ███████║ ██████╔╝ █████╗   ██╔██╗ ██║
 ██╔══██║ ██╔══██║ ██╔══██╗ ██╔══╝   ██║╚██╗██║
 ██║  ██║ ██║  ██║ ██║  ██║ ███████╗ ██║ ╚████║
 ╚═╝  ╚═╝ ╚═╝  ╚═╝ ╚═╝  ╚═╝ ╚══════╝ ╚═╝  ╚═══╝
        agentic SDLC framework · brainstorm → plan → build
```

# haren

> Minimal, skill-based agentic SDLC framework.

`haren` scaffolds a structured workspace — agents, skills, templates, and an
auto-managed state file — that drives an AI coding agent (Claude Code or Cursor)
through a disciplined software-development lifecycle:

```
research → discover → decompose → plan → implement → evaluate
```

Instead of letting an LLM jump straight to code, haren enforces a phased
workflow: brainstorm and research first, decompose into modules, write a plan,
_then_ implement. The result is fewer wasted tokens, fewer half-built features,
and a paper trail of decisions you can actually review.

---

## Why

LLM coding agents are eager. Ask for a feature and they'll start writing files
before anyone has agreed on _what_ is being built. haren adds the missing
front-half of the SDLC and **gates implementation behind planning** — a module
cannot be coded until it has reached `planned` status. The gate is enforced by a
hook, not just a prompt, so the discipline holds even when the model forgets.

Everything lives in a single haren folder (`haren/` by default) you can read, diff, and commit.

---

## Requirements

- **[Bun](https://bun.com) ≥ 1.2.21** — installed and on your `PATH`.
  haren runs on the Bun runtime; Node.js alone is not sufficient.
  The one-line installer below installs Bun for you if it is missing.
- An AI coding agent: **[Claude Code](https://claude.com/claude-code)** or
  **[Cursor](https://cursor.com)** (or both).

## Install

**macOS / Linux**

```bash
curl -fsSL https://raw.githubusercontent.com/odarino/haren/main/install.sh | bash
```

**Windows (PowerShell)**

```powershell
irm https://raw.githubusercontent.com/odarino/haren/main/install.ps1 | iex
```

The script does these steps:

1. It installs Bun with the official Bun installer if Bun is missing. The Bun
   installer can add Bun to your shell profile or your user `PATH`.
2. It installs `@odarino/haren` with `bun add -g`.
3. If `haren` on your `PATH` is missing or is a different copy, it prints the
   line to add. It always runs the `haren` that Bun installed.
4. It asks for your workspace folder and runs `haren init --dir <folder>`.
   It does not use your home folder as the workspace.

Step 4 runs only when the script can ask you a question: it needs a terminal,
and `CI` must be empty, `false` or `0`. In other cases the script only installs
and prints the next step. These cases include CI and a script with redirected
input (for example `ssh host "..."` without `-t`).

Pin a version with `HAREN_VERSION`. The default is `latest`. The `1.2.0`
example works only after version 1.2.0 is published to npm.

```bash
curl -fsSL https://raw.githubusercontent.com/odarino/haren/main/install.sh | HAREN_VERSION=1.2.0 bash
```

```powershell
try { $env:HAREN_VERSION = '1.2.0'; irm https://raw.githubusercontent.com/odarino/haren/main/install.ps1 | iex } finally { Remove-Item Env:HAREN_VERSION }
```

The `finally` part clears the variable, also when the install fails. A later
install in the same PowerShell window then gets `latest` again.

After the release is tagged, you can also download the script from a release
tag, for example `.../haren/v1.2.0/install.sh`.

**With a package manager** (Bun must be installed):

```bash
npm install -g @odarino/haren
# or run without installing:
npx @odarino/haren init
```

---

## Quick start

```bash
cd your-project
haren init          # scaffold a haren folder (interactive)
```

`init` detects your layout (see [Layouts](#layouts)), asks a few questions
(project name, mode, language, editor), and shows a plan. After you confirm, it
creates the haren folder plus the editor config your agent reads on every
session. Then open the project (the workspace root) in your editor and run
`/haren-onboard`, or say:

> **"what's next?"**

The agent reads `skill.md` in the haren folder, orients itself from `manifest.yaml` and
`progress.json`, and guides you into the right phase.

---

## Plugins

Plugins connect other tools to the haren workflow. A plugin installs a tool, sets it up in the project, and reacts to haren hooks.

```bash
haren init --plugin backlog      # install during init
haren plugin add backlog         # install later
haren plugin list | remove <name> | doctor
```

Example: the `backlog` plugin syncs haren tasks with a Backlog.md board in `<haren folder>/backlog/`.

**In a team:** commit `plugins.json` and `.plugin-data/`. haren adds `.plugins/` (the fetched code) to `.gitignore`. A teammate clones the haren folder and runs `haren init` or `haren upgrade`. haren then installs each missing plugin again.

See [PLUGINS.md](PLUGINS.md) for the details, the backlog plugin, and how to write a plugin.

---

## Layouts

haren supports two project layouts. `haren init` detects which one you have.

**Monorepo** — one git repo. The haren folder lives inside it.

```
my-app/              (.git)
├── backend/
├── frontend/
├── haren/
├── CLAUDE.md        # generated, committed with the repo
└── .claude/
```

**Multi-repo workspace** — a plain folder (no `.git`) with several git repos.
haren is its own repo next to the code repos.

```
workspace/           (no .git)
├── backend/         (.git)
├── frontend/        (.git)
├── haren-rules/   (.git — the haren repo, any folder name)
├── CLAUDE.md        # generated per machine, not versioned
└── .claude/         # generated per machine, not versioned
```

The haren folder can have any name. haren finds it by the top-level `haren:`
marker in its `manifest.yaml`, not by its name. Open your editor at the
**workspace root** (the folder that holds all the repos), so one session sees
every repo.

---

## Commands

| Command              | What it does                                                                                                                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `haren init`         | Set up haren in the current directory: scaffold a new haren folder, or set up a cloned one. Interactive, or pass flags (below).                                                                                                                                                                                                |
| `haren upgrade`      | Update framework files in an existing haren folder to the installed version, and migrate old `manifest.yaml` / `progress.json`. It also restores missing plugins from `plugins.json`, and prints what's new since your old version (from [CHANGELOG.md](CHANGELOG.md)). Use `--yes` to accept plugins from unofficial sources. |
| `haren plugin`       | Manage plugins: `add <name\|source>`, `remove <name>`, `list`, `doctor`, `run <hook>`. See [PLUGINS.md](PLUGINS.md).                                                                                                                                                                                                           |
| `haren migrate`      | Migration mode only: `inventory [--module m]`, `extract <unit>`, `gate <unit> [--approve]`. It runs the adapter commands. See [Migration mode](#migration-mode).                                                                                                                                                               |
| `haren experimental` | Turn experimental features on or off: `enable <name>`, `disable <name>`, `list`. Known: `multi-host`, `multi-model`. See [More coding agents](#more-coding-agents-experimental).                                                                                                                                               |
| `haren exec`         | _(experimental, `multi-model`)_ Run one task with the executor model in its own git worktree: `--module <m> --task <n> [--retry --feedback <file>] [--clean]`. See [Multi-model](#multi-model-experimental).                                                                                                                   |
| `haren agent`        | Manage the local agent bridge _(experimental — for the in-progress Haren Portal)_.                                                                                                                                                                                                                                             |

`haren agent` works in both layouts. It uses the git remote of the haren repo as
the Portal project key.

Run `haren` with no arguments for help.

### `init` flags (skip the prompts)

```bash
haren init \
  --project "my-app" \
  --mode blueprint \          # blueprint | explore | inherit | migration | undecided
  --language English \
  --editor both \             # claude-code | cursor | both (or --hosts, see below)
  --iterations \              # enable iteration-based planning
  --duration "2 weeks" --start-date 2026-06-08 --demo-day Friday
```

Layout and folder flags:

| Flag                           | Effect                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `--dir <path>`                 | Run in this directory instead of the current one.                                                             |
| `--layout monorepo\|workspace` | Skip layout detection.                                                                                        |
| `--haren-dir <name>`           | Name of the new haren folder (default `haren`).                                                               |
| `--yes`                        | Accept the defaults and skip the confirm prompt. Required when there is no terminal.                          |
| `--dry-run`                    | Print the plan and exit. Nothing is written.                                                                  |
| `--plugin <name\|source>`      | Install a plugin. Repeat the flag for more plugins.                                                           |
| `--force`                      | Re-scaffold an existing haren folder. It keeps the folder name, the layout, and the repos in `manifest.yaml`. |

### The plan preview

`init` writes nothing until you confirm. It prints a plan first:

```
Plan:
  /path/to/workspace/
  ├── haren-rules/         + create   (git init, own repo)
  │   ├── manifest.yaml      + create   layout: workspace
  │   ├── artifacts/         + create
  │   └── hooks/             + create
  ├── CLAUDE.md              + create   (generated, not versioned)
  ├── backend/               = keep
  └── frontend/              = keep

? Apply this plan? (Y)es / (n)o / (e)dit selection
```

Markers: `+` create, `~` modify, `=` keep, `↓` clone, `!` warning (for example a
folder that is not a git repo, or a repo with no remote to clone).

In a workspace, `init` runs `git init` in the new haren folder. It makes no
commit. The root files (`CLAUDE.md`, `.cursorrules`, `.claude/`, `.cursor/`) are
generated per machine and are not versioned. If you already have content in
`CLAUDE.md` or `.cursorrules`, haren keeps it. haren writes only between
`<!-- haren:begin -->` and `<!-- haren:end -->`.

### Set up a teammate

The haren repo is the source of truth. A teammate does not run a full init.

```bash
git clone <haren-repo-url> workspace/haren-rules
cd workspace/haren-rules
haren init
```

`init` finds the manifest, clones each missing repo from its `remote`, and
generates the root files in the parent folder. Then open the workspace root in
the editor and run `/haren-onboard`. If a clone fails, `init` continues with the
other repos, then exits with code 1. Run `haren init` again to retry only the
missing repos. If all is in place, `init` prints "Already set up".

### `/haren-onboard`

A skill for a new developer or a new workspace. It does three things:

1. **Analyze repos.** It reads the build files of each repo and proposes `stack`,
   `test_cmd`, `default_branch`, and `role`. It writes them to `manifest.yaml`
   only after you approve.
2. **Health check.** It reports repos that are missing, not git repos, dirty, or
   on a branch other than `default_branch`.
3. **Briefing.** It summarizes the current phase, the active modules, and the
   next step.

It never clones and never changes git state. To clone a missing repo, run
`haren init`.

### Migration mode

Use `--mode migration` to rewrite a legacy system when parity with the old system is the bar.
The legacy repo has `role: legacy` and `readOnly: true` in `manifest.yaml`. The code gate blocks all Edit and Write calls into it. The gate override does not lift this block.
For Bash commands, the guard is best effort: it blocks common writes (redirects, `sed -i`, `rm`, `git commit`, and so on), but a shell can hide a write. Also make the legacy repo read-only at the filesystem or git level where possible, for example a read-only checkout or a clone with no push access.

The unit is the work item, for example one screen. Each unit has a status: `inventoried`, `extracted`, `spec-draft`, `spec-approved`, `built`, `verified`, `parity-signed`. The side statuses are `blocked` and `static-review-only`. Use `haren track unit <module> <unit> <status>` to move it. A module cannot pass a stage while a unit is below it.

An adapter plugin reads the legacy format. Install one with `haren plugin add <source>`. Then run:

```bash
haren migrate inventory [--module m]   # list units, write unit-map.md
haren migrate extract <unit>           # extract the unit, then write the spec
haren migrate gate <unit> [--approve]  # run the spec gate; --approve records the human approval
haren track check                      # also checks unit rules in migration mode
```

`haren migrate gate` exit codes: 0 = the gate passed and the spec is approved. 1 = a gate FAIL or an adapter error. 3 = the gate passed but the spec is not approved yet (no TTY and no `--approve`). Exit 3 is not a failure: review the spec, then re-run with `--approve`. An agent must ask the user on exit 3. With a TTY, declining the approval prompt exits 0 with "Not approved". Exit 3 is only the no-TTY case without `--approve`.

A gate FAIL and an adapter error are different results. An adapter error changes no status. A gate FAIL on a `spec-approved` unit moves it back to `spec-draft`. An adapter command stops after 300 seconds by default. Set `HAREN_ADAPTER_TIMEOUT_MS` to change the limit.

#### Write an adapter

An adapter is a plugin with `harenApi: "2"` and an `adapter` block in `haren-plugin.json`. The block has `unitKind`, `commands` (`inventory`, `extract`, `gate`), `skills.spec`, and an optional `semantics` file.
Each command is a string. The CLI splits it into arguments and does not use a shell. It replaces these placeholders: `{legacyRoot}`, `{unit}`, `{unitDir}`, `{specPath}`.
Each command prints one JSON object on stdout. The CLI checks the shape:

```jsonc
// inventory
{ "units": [ { "id": "SCR_A001", "parent": null, "family": "order", "title": "Order list" } ] }
// extract
{ "unit": "SCR_A001", "files": ["ir.xml", "view.txt"] }
// gate
{ "unit": "SCR_A001", "pass": false,
  "findings": [ { "severity": "error", "rule": "missing-binding", "message": "..." } ] }
```

A non-zero exit code or a wrong shape is an adapter error. See `examples/adapters/sample` for a working adapter with a fake screen format and a fixture legacy repo.

### `haren track`

Use `haren track` to update `progress.json`, the artifact index, and
`events/events.jsonl`. Do not edit these files by hand with `jq` or `sed`.
The command finds the haren folder from the current folder. Use `--haren-dir <path>`
or `HAREN_DIR` to choose one. It keeps all other keys in `progress.json`.

```bash
haren track status <module> <status> [--branch <name>] [--repos <key1,key2>]
haren track feature <module> <feature> [status]
haren track commit <module> <repoKey> <sha>
haren track artifact <id> --type <type> --path <path> [--module <m>] [--status <s>]
haren track event <type> [--module m] [--phase p] [--feature f] [--data '<json object>']
haren track unit <module> <unit> <status>   # migration mode only
haren track depends <module> [dep ...]      # set module dependencies; rejects a cycle
haren track override on --reason "<text>" [--hours <n>]
haren track override off
haren track check          # manifest repos + artifact index consistency; exits 1 on FAIL
```

- `status` checks the module transition. It creates a missing module only at
  `discovered` or `decomposed`. Transitions:
  `discovered → decomposed → planned → implementing → evaluating → completed → released`.
  `implementing` and `evaluating` can go to `blocked`. `blocked` goes back to
  `implementing` or `planned`. `--branch` sets the module branch. `--repos` sets the module
  repos. Each repo key must exist in `manifest.yaml`. With the same status as the module,
  the command only updates the branch and repos.
- `feature` without a status adds the feature as `pending`. With a status it checks
  the transition: `pending → in-progress → evaluating → passing | fixing | blocked`,
  `fixing → evaluating`, `blocked → in-progress`.
- `commit` sets `lastCommit[repoKey]`, adds `repoKey` to the module `repos`, and
  sets `branch` to `feat/<module>` if it has no value.
- `artifact` adds or updates the row with this ID in
  `artifacts/_registry/artifact-index.md`. `--type` is free text. `--status`
  defaults to `draft`.
- `override on` lets the code gate allow all writes for a fix that the user asked
  for. It sets `gateOverride: { reason, until }` in `progress.json`. `--hours`
  defaults to 2. After the time ends, the gate ignores the override. Run
  `override off` when the fix is done. `HAREN_GATE=off` has the same effect for
  one process.

The command exits with code 1 and a message for an invalid transition, an unknown
module, or a bad option.

#### Code gate

The `brainstorm-gate` hook allows a write outside the haren folder only inside
the repos of a module at `planned`, `implementing`, `evaluating`, `completed`, or
`released` (the keys in the module `repos`). A repo with `role: e2e` is allowed
when any module is at `planned` or later. A module with no `repos`, or with the
key `default`, allows all files. Files outside the workspace folder follow the
same "any planned module" rule. An active override allows all writes.

#### `events/events.jsonl`

One JSON object per line. Fields:

| Field       | Value                                         |
| ----------- | --------------------------------------------- |
| `type`      | Event type (required)                         |
| `timestamp` | ISO time (required, `haren track` sets it)    |
| `module`    | Module name                                   |
| `phase`     | One of the phase values below                 |
| `feature`   | Feature name                                  |
| other       | Data for the event type (see below, `--data`) |

Phase values: `ideate`, `discover`, `research`, `decompose`, `plan`, `implement`,
`evaluate`, `release`, `blocked`.

Event types that `haren track` writes:

| Type             | Written by       | Other fields                                        |
| ---------------- | ---------------- | --------------------------------------------------- |
| `module-status`  | `track status`   | `from` (null for a new module), `to`, `phase`       |
| `feature-status` | `track feature`  | `feature`, `from` (null for a new feature), `to`    |
| `commit`         | `track commit`   | `repo`, `sha`                                       |
| `artifact`       | `track artifact` | `id`, `artifactType`, `path`, `status`              |
| `gate-override`  | `track override` | `action` (`on` or `off`), `reason` and `until` (on) |

Skills also write these types with `haren track event`: `ideate-complete`,
`discover-complete`, `feature-ready`, `escalate-human`, `iteration-complete`,
`release-step`. Any other type is accepted.

### Visual companion

The visual companion shows UI mockups in a browser. The plan and evaluate phases use it
when the UI mode allows it. Choose the UI mode with `haren track ui-mode <ask|ascii|browser|artifact>`.
The mode is stored in `manifest.yaml` as `ui.mockups`. The default is `ask`.

| Mode      | What happens                                                       |
| --------- | ------------------------------------------------------------------ |
| `ask`     | The agent offers the browser before it shows a screen.             |
| `ascii`   | The agent shows ASCII wireframes in the terminal only.             |
| `browser` | The agent shows option screens in the browser. You click a choice. |

```bash
haren companion start [--open] [--foreground] [--host <h>] [--url-host <h>] \
                      [--idle-timeout-minutes <n>] [--port <n>] [--key <k>] [--no-owner-watch] \
                      [--owner-grace-minutes <n>]
haren companion status    # exit 0 when a server runs, 1 when not
haren companion stop
```

- `start` prints one JSON line:
  `{"type":"server-started","port","url","screen_dir","state_dir"}`.
- A restart of a stopped session reuses its folder, key and port. It also reuses
  `--host`, `--url-host`, `--idle-timeout-minutes` and `--owner-grace-minutes` from `state/options.json`. If the
  port is busy, the server takes a new port and prints a note on stderr.
- When the agent process that started the server exits, a grace period starts
  (default 10 minutes, `--owner-grace-minutes <n>`). The server stops after the grace
  period only when no browser tab is connected and no request came in. Use
  `--no-owner-watch` to keep it running. Both minute flags must be positive integers.
  With `--open` in a print-mode run, the browser tab stays connected, so the server keeps
  running until the user closes the tab (then the grace period applies) or runs `haren companion stop`.
- A restart moves old screens to `content/archive/<epoch>/`.
- `stop` with no running server prints `No companion server is running.` and exits 0.
- Session files are in `<haren folder>/.companion/<pid>-<epoch>/`. The agent writes
  HTML screens to `content/`. Your clicks go to `state/events` as JSON lines:
  `{"type":"click","choice","text","timestamp"}`.
- The `visual-companion` skill drives the server. The `ui-review` skill checks a
  screen against a rubric. The plan, evaluate and generate-mockup skills use the mode.

Security notes:

- The server binds to `127.0.0.1`.
- A secret key is in the URL. The server then sets a `SameSite=Strict` cookie.
  The key is in `state/key` (mode 0600). The key is not on the server command line.
- The session folders are mode 0700. The state files are mode 0600.
- The server sends `Referrer-Policy: no-referrer`.
- The `/files` route serves only the `content/` folder.
- `.companion/` is in `.gitignore`. Do not commit it.

The companion server is adapted from the visual companion in
[Superpowers](https://github.com/obra/superpowers) by Jesse Vincent (MIT license).
See `apps/cli/src/companion/NOTICE`.

---

## How it works

### Modes

You pick a mode at init that matches where your project stands:

| Mode        | When                                                         |
| ----------- | ------------------------------------------------------------ |
| `blueprint` | Greenfield project that already has docs/specs to work from. |
| `explore`   | Greenfield project starting from just an idea.               |
| `inherit`   | Brownfield project with an existing codebase.                |
| `undecided` | Let the agent help you choose on first session.              |

### Phases & the code gate

Each module progresses through phases **in order** — you can't skip ahead:

```
discovered → specified → planned → implementing → evaluating → completed
```

A `brainstorm-gate` hook blocks `Edit`/`Write` on any file **outside the haren folder**
until at least one module reaches `planned`. Discovery docs and specs are not
enough — planning must be done first. (Writes _inside_ the haren folder are always
allowed so the planning phases can produce their artifacts.)

### Agents

haren ships role-specific agent definitions that your LLM adopts per phase —
including a **researcher**, **ideator**, **architect**, **planner**,
**developer**, **reviewer**, and **qa-engineer**. Each has a focused scope so the
model behaves like the right specialist at the right time.

### Skills

Skills are the procedures the agent follows — `discover` (brainstorming),
`research`, `decompose`, `plan`, `implement`, `evaluate`, `extract-stories`,
`generate-mockup`, `collect-components` (catalog of common UI components,
shared services and functions, updated after each task), and a set of artifact-management helpers
(`create-artifact`, `validate-artifact`, `search-artifact`, `update-tracking`,
and more).

### The haren folder

```
haren/                 # any folder name works
├── manifest.yaml      # project config (layout, repos, mode, language, sources)
├── progress.json      # auto-managed state — phases & module status
├── skill.md           # the LLM's operating manual (read every session)
├── FEEDBACK.md        # append-only log of framework friction
├── agents/            # agent role definitions
├── skills/            # phase + helper procedures
├── templates/         # artifact templates (spec, design, tasks, research, …)
├── hooks/             # brainstorm-gate.ts (the code gate)
└── artifacts/         # phase outputs, organised by stage
    ├── 00-baseline/   # input docs
    ├── 01-research/   ├── 02-discovery/   ├── 03-modules/
    ├── 04-plans/      ├── 05-implementation/   └── 06-evaluation/
```

### manifest.yaml

```yaml
haren:
  version: 1.2.0 # the marker; haren finds the folder by this key
layout: workspace # monorepo | workspace
project: shop
mode: blueprint
language: English

repos:
  backend:
    path: ../backend # relative to the haren folder
    remote: git@github.com:acme/shop-backend.git
    default_branch: main
    role: backend # frontend | backend | e2e | other
    stack: node-express # role, stack, test_cmd, default_branch: set by /haren-onboard
    test_cmd: bun test
  frontend:
    path: ../frontend
    remote: git@github.com:acme/shop-frontend.git
    default_branch: main
    role: frontend
```

In a monorepo, `remote` is empty and each `path` points inside the same repo.

### Git conventions

When a module touches code, haren follows these rules:

- A module uses the branch `feat/<module-slug>` in **every repo it touches**.
- Code is committed in each code repo. haren files (artifacts, session log,
  `progress.json`) are committed in the haren repo. In a monorepo, that is a
  second commit on the same branch.
- `progress.json` records `branch`, `repos`, and a `lastCommit` per repo key.
- haren never pushes and never opens a pull request unless you ask.

### E2E tests

The `qa-engineer` agent writes Playwright tests in the UI repo, which is the
`repos` entry with `role: frontend`. In a workspace, the tests live in
`<frontend repo>/e2e/<module>/`. In a monorepo, they live in `e2e/` at the repo
root.

### Editor integration

`init` wires up whichever editor(s) you choose:

- **Claude Code** → `CLAUDE.md` + `.claude/settings.json` (registers the gate as
  a `PreToolUse` hook).
- **Cursor** → `.cursorrules` + `.cursor/rules/haren.mdc` + `.cursor/hooks.json`
  (registers the gate via `beforeFileEdit`/`preToolUse`).

#### More coding agents (experimental)

With the `multi-host` experimental feature, `--hosts <a,b>` installs haren for
more agents. The list is saved as `hosts:` in `manifest.yaml`, and
`haren upgrade` refreshes each host. `--editor` still works and maps to
`--hosts`.

```bash
haren experimental enable multi-host        # or: haren init --experimental multi-host
haren init --hosts claude-code,codex,opencode
```

| Host          | Files                                                                       | Gate hook               |
| ------------- | --------------------------------------------------------------------------- | ----------------------- |
| `claude-code` | `CLAUDE.md`, `.claude/`                                                     | yes                     |
| `cursor`      | `.cursorrules`, `.cursor/`                                                  | yes                     |
| `agents-md`   | `AGENTS.md`                                                                 | no (instructions only)  |
| `codex`       | `AGENTS.md`, `.agents/skills/`, `.codex/agents/*.toml`, `.codex/hooks.json` | yes                     |
| `qwen-code`   | `AGENTS.md`, `.agents/skills/`, `.qwen/agents/`, `.qwen/settings.json`      | yes                     |
| `opencode`    | `AGENTS.md`, `.agents/skills/`, `.opencode/agents/`                         | no (init prints a note) |
| `kimi-code`   | `AGENTS.md`, `.agents/skills/`, `.agents/agents/`                           | no (init prints a note) |
| `antigravity` | `AGENTS.md`, `.agents/skills/`, `.agents/agents/`                           | no (init prints a note) |

Several hosts share one haren block in `AGENTS.md` and one copy of the skills
in `.agents/skills/`. `haren experimental list` shows the features.

#### Multi-model (experimental)

With `multi-model` (it also needs `multi-host`), Claude plans and reviews, and
another coding agent writes the code. Add an executor to `manifest.yaml`:

```yaml
experimental: [multi-host, multi-model]
models:
  executor:
    runner: codex # any host with a non-interactive mode
    model: gpt-5.4 # optional
    env: # optional, passed only to the executor
      ANTHROPIC_BASE_URL: https://api.example.com/anthropic
      ANTHROPIC_AUTH_TOKEN: ${EXECUTOR_API_KEY}
    maxRetries: 2 # default 2
    timeoutMinutes: 30 # default 30
    launcher: tmux # optional: none (default) | tmux | herdr | orca
    effort: medium # optional: none | low | medium | high | xhigh | max (antigravity only)
    trustWorktree: false # optional, antigravity only, default false (see below)
    worktreeDir: nested # optional: nested (default) | sibling
    fallbackModels: [claude-sonnet-5-5-medium] # optional: tried in order on a quota stop
```

To run Gemini on your Google AI Pro / Ultra quota, use `runner: antigravity`
(binary `agy`, model names from `agy models`). On Windows, the installer puts
`agy.exe` in `%LOCALAPPDATA%\agy\bin`: run `agy install` or add that folder to PATH.
`haren exec` stops before it makes a worktree when the runner binary is not on PATH.

> **Warning:** do not put a folder that contains the repo (for example its parent
> folder) in `trustedWorkspaces` of agy (`~/.gemini/antigravity-cli/settings.json`).
> agy can then take the main checkout as its workspace and edit it instead of the
> worktree. haren reports such edits as a violation, but you must clean the checkout.

By default the worktree is `<repo>/.haren-worktrees/<module>-<task>`, two levels
deeper than the repo. When the repo uses relative paths to sibling repos (for
example `path = "../other"` in `Cargo.toml`), set `worktreeDir: sibling`: the
worktree is then `<repo-parent>/<repo>-wt-<module>-<task>`, at the same depth as
the repo. Caution: haren then creates folders in the repo's parent folder;
`haren exec --clean` removes them (in either layout). The brainstorm gate treats a
`<repo>-wt-*` folder as part of that repo.

When the runner stops on a usage quota (agy logs `agent executor error: ...
ResourceExhausted, HTTP 429` and then waits), haren reads the run log and agy's
own log files (`~/.gemini/antigravity-cli/log/`), stops the run and records
`quotaExhausted` (with the reset time) in the result. It then starts the next run
with the next model of `fallbackModels`, in the same worktree. Runs stopped on a
quota do not count against `maxRetries`. With no model left, the run ends and
`haren exec --retry` goes on later. agy model ids can hold the effort
(`gemini-4-neon-medium`): haren then does not pass `--effort`.

agy trusts exact paths only, not their subfolders, so each new worktree asks for
trust. With `trustWorktree: true`, haren adds the exact worktree path to
`trustedWorkspaces` before the run and removes it after the run; other entries stay.
Caution: this edits your agy settings file, agy then runs in the worktree without
the trust question, and a run that is killed (not a timeout) can leave the path in
the file. Remove such an entry by hand.

Each runner gets the permissions it needs to edit files and run the test
command without a prompt: `claude --permission-mode acceptEdits --allowedTools Bash`,
`agent --force`, `qwen --allowed-tools run_shell_command`,
`agy --mode accept-edits` with `command(*)` and `read_file(*)` allow rules. Deny rules and admin policies still apply.
`claude-code`, `codex` and `antigravity` read the brief from stdin, so it does
not show in `ps` and does not hit the Windows command-line limit.

With `launcher: tmux`, `herdr` or `orca`, the executor runs in a session you
can open and watch, named `haren-<module>-<task>` (an Orca terminal with that
title). With herdr, run haren from a herdr terminal: the session opens as a new
tab in the same space (outside herdr it is detached; use `hc attach`). The `antigravity` runner
runs its TUI in the session (`agy -i`) and writes `run-<n>.done` when it is done; the
TUI stays open. agy can ask to trust a new worktree: confirm it in the session, or set
`trustWorktree: true`. The session stays after the run so you can read the output;
`haren exec --clean` removes it. haren writes `run-<n>.sh` next to the log and
waits for `run-<n>.exit`. The executor env goes to a temporary 0600 file that
the script deletes before the runner starts, so secrets never land in the haren
folder or in argv. The launcher needs its CLI on PATH (`tmux`, `hc` from
herdr-core, or `orca`) and a POSIX shell. On Windows haren uses `bash` or `sh` on
PATH (not the WSL one), else Git Bash (`C:\Program Files\Git\bin\bash.exe`), and
gives it `/c/...` paths. Orca must be installed and is opened
when it is not running. The session starts with the launcher server's
environment plus `PATH` and the executor env. On timeout, tmux and herdr stop
the program; Orca has no such call, so haren closes the terminal.

Secrets never go in `manifest.yaml`. An `env` key with `KEY`, `TOKEN` or
`SECRET` in its name must have a `${VAR}` value. The CLI reads the variable
at run time and never prints it.

`haren exec --module <m> --task <n>` runs one task of `tasks.md` in its own
git worktree (`.haren-worktrees/<m>-<n>`, branch `exec/<m>/<n>`), runs the
task's `**Test:**` command, checks that no file in the haren folder changed,
and writes `artifacts/05-exec/<m>/<n>/result-<k>.json`. `--retry --feedback <file>`
runs it again with review notes. `--clean` removes the worktree and the branch.
The `haren-implement` skill drives this loop: it reviews each diff, merges a
passing task with `git merge --no-ff`, and asks you before it fixes a task
that failed every retry. `haren exec` never merges and never pushes.

Both editors also get every haren skill and agent in their native folders:
`.claude/skills/haren-<skill>/`, `.claude/agents/haren-<agent>.md`, and the same
under `.cursor/`. The `haren-` prefix keeps them apart from your own skills and
agents (for example `/haren-plan`, agent `haren-developer`). `haren upgrade`
refreshes these copies from the haren folder.

These files go in the workspace root (the parent of the haren folder). Existing
config files are kept: haren writes only inside its marked block.

---

## Upgrading

```bash
cd your-workspace      # or the project root, or the haren folder itself
haren upgrade
```

This refreshes the agents, skills, templates, and the gate hook in the haren
folder to match the installed CLI version, leaving your artifacts untouched. It
also migrates an older project:

- `manifest.yaml` gets the `haren:` marker and `layout`. A `repos` list becomes
  a map with `remote` values.
- `progress.json` moves to version 2: `lastCommit` becomes one commit per repo.
- The root files (`CLAUDE.md`, `.claude/`, `.cursor/`, and so on) are
  regenerated.
- From 1.8.0, `manifest.yaml` gets a `hosts:` list (the coding agents haren is
  installed for). Experimental features stay off until you turn them on.
- 1.9.0 changes no workspace files. The new `antigravity` host and
  `models.executor.launcher` are opt-in.

Run `haren upgrade --dry-run` to see every step without writing anything. The
upgrade needs Bun ≥ 1.2.21.

---

## Credits

haren's workflow philosophy is heavily inspired by
**[Superpowers](https://github.com/obra/superpowers)** by Jesse Vincent — the
discipline of _brainstorm → write a plan → execute with fresh subagents → review_,
the test-driven and YAGNI-minded approach, and the idea of gating implementation
behind an approved design all trace back to that work. haren packages a similar
philosophy into a phased, artifact-driven SDLC for product teams. Many thanks.

---

## Support

If haren saves you time, you can support its development:

- [GitHub Sponsors](https://github.com/sponsors/odarino)
- [Ko-fi](https://ko-fi.com/odarino)

---

## License

MIT — see [LICENSE](./LICENSE).
