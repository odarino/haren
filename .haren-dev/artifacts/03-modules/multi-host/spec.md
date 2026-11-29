---
module: multi-host
date: 2026-11-28
status: draft
owner: BA
---

# Spec: multi-host

## Changelog

| Date | Story | Change | Reason |
|------|-------|--------|--------|
| 2026-11-28 | all | First version | Brainstorm with the user: support more coding agents than Claude Code and Cursor, behind an experimental flag |
| 2026-11-29 | STORY-002 | NFR1 clarified: byte-identical output applies to host files; `init` and `upgrade` now also write `hosts:` to manifest.yaml | Review finding: the `hosts:` list (design decision) adds one manifest line |
| 2026-11-29 | STORY-004, STORY-005 | Experimental hosts get only the 11 core phase and tracking skills in `.agents/skills/`; other skills stay in `<harenDir>/skills/` | Codex drops skill descriptions and skills above a 2% context budget; 23+ skills exceeded it |

## Requirements

### Functional
1. `manifest.yaml` accepts an optional `experimental` list. Known values: `multi-host`, `multi-model`. An unknown value prints a warning and is ignored. It does not fail the command.
2. `haren init --experimental <a,b>` writes the list. `haren experimental enable <name>`, `disable <name>` and `list` change or show it in an existing workspace.
3. A host registry in `apps/cli/src/hosts/` replaces the `Editor` union and the `useClaude` / `useCursor` branches in `root-files.ts`.
4. Stable hosts: `claude-code`, `cursor`. Experimental hosts: `agents-md`, `codex`, `qwen-code`, `opencode`, `kimi-code`.
5. `haren init --hosts <list>` installs files for each listed host. `--editor claude-code|cursor|both` keeps working and maps to `--hosts`.
6. An experimental host in `--hosts` fails when `multi-host` is not enabled. The error tells the user how to enable it.
7. Host support levels:
   - Level 1 (instructions): `agents-md`.
   - Level 2 (instructions + skills/agents): `opencode`, `kimi-code`.
   - Level 3 (level 2 + gate hook): `codex`, `qwen-code`, if the host has a pre-tool hook API. If it has none, the adapter falls back to level 2.
8. Several hosts can need `AGENTS.md`. The CLI writes one haren block in it, with the same marker logic as `CLAUDE.md`.
9. Each adapter's `detect()` finds an installed host, so `haren upgrade` updates the files of every installed host.
10. Each host that can run non-interactively has `exec(input: ExecInput): string[]`, which returns argv. The `claude-code` adapter passes `env` (for example `ANTHROPIC_BASE_URL`) so that Anthropic-compatible providers (DeepSeek, Kimi, GLM, MiniMax) can run through it. This module does not call `exec()`.
11. `cli-detector.ts` and `cli-executor.ts` read the registry instead of fixed lists.
12. When a host has no hook API, `init` prints: the brainstorming gate works only through the instructions for that host.

### Non-Functional
1. Host files written by `init` and `upgrade` for `claude-code`, `cursor` and `both` stay byte-identical to version 1.7.0. `manifest.yaml` gains a `hosts:` line.
2. All existing tests pass.
3. Before any adapter code, the plan phase checks each host's instruction file, skills folder, hook API and non-interactive command against official docs (`ctx7` or the vendor repo), and records the result in design.md.
4. Adding a new host needs one new adapter file and one registry line.

## User Stories

### STORY-001: Enable experimental features
- As a haren user, I want to turn experimental features on and off in my workspace so that I can try them without changing stable behavior.
- Acceptance:
  - `haren init --experimental multi-host` writes `experimental: [multi-host]` to `manifest.yaml`.
  - `haren experimental enable multi-model` adds the value once; running it twice does not add a duplicate.
  - `haren experimental disable multi-host` removes the value.
  - An unknown value in `manifest.yaml` prints a warning and other commands still run.

### STORY-002: Host registry with no change for current users
- As a current Claude Code or Cursor user, I want haren to behave as before so that the refactor does not break my workspace.
- Acceptance:
  - Snapshot tests of `init` with `--editor claude-code`, `cursor` and `both` match the 1.7.0 output.
  - `haren upgrade` on a 1.7.0 workspace changes no host file except for template updates.

### STORY-003: Install haren for AGENTS.md tools
- As a user of OpenCode, Copilot CLI or another tool that reads `AGENTS.md`, I want haren instructions in `AGENTS.md` so that my agent follows the haren flow.
- Acceptance:
  - With `multi-host` enabled, `haren init --hosts agents-md` writes a haren block in `AGENTS.md` that points to `.haren-dev/skill.md`.
  - Text outside the block stays unchanged on `init` and `upgrade`.

### STORY-004: Install haren for Codex and Qwen Code
- As a Codex or Qwen Code user, I want haren skills, agents and the gate hook installed so that I get the same flow as in Claude Code.
- Acceptance:
  - `haren init --hosts codex` writes the instruction file, the skills and, if the host supports hooks, the gate hook config.
  - `haren init --hosts qwen-code` does the same for Qwen Code.
  - If a hook API is missing, `init` prints the warning from requirement 12.

### STORY-005: Install haren for OpenCode and Kimi Code
- As an OpenCode or Kimi Code user, I want haren skills and agents installed so that my agent can run haren skills.
- Acceptance:
  - `haren init --hosts opencode` and `--hosts kimi-code` write instructions and skills in each host's folder.
  - `init` prints the warning from requirement 12.

### STORY-006: Several hosts share AGENTS.md
- As a team with mixed tools, I want to install several hosts at once so that each member can use their own agent.
- Acceptance:
  - `haren init --hosts agents-md,codex,opencode` writes exactly one haren block in `AGENTS.md`.

### STORY-007: Exec argv per host
- As the multi-model module, I want each host to build its non-interactive command so that `haren exec` can run any executor.
- Acceptance:
  - `getHost("codex").exec({prompt, cwd})` returns the documented argv.
  - `getHost("claude-code").exec({prompt, cwd, model, env})` returns argv for `claude -p`, and the caller can pass `env` to the process.
  - A host with no non-interactive mode has no `exec`.

### STORY-008: Experimental host needs the flag
- As a maintainer, I want experimental hosts blocked unless the flag is on so that users do not get unstable hosts by mistake.
- Acceptance:
  - `haren init --hosts codex` without `multi-host` exits non-zero and prints `haren experimental enable multi-host`.

## Interface Contracts

### Exposed by this module
```ts
type ExperimentalFeature = "multi-host" | "multi-model";
function isExperimental(manifest: Manifest, name: ExperimentalFeature): boolean;

interface ExecInput {
  prompt: string;
  cwd: string;
  model?: string;
  env?: Record<string, string>;
}

interface HostAdapter {
  id: string;
  experimental: boolean;
  level: 1 | 2 | 3;
  files(ctx: InstallContext): FileSpec[];
  detect(workspaceDir: string): boolean;
  exec?(input: ExecInput): string[];
}

function getHost(id: string): HostAdapter | undefined;
function listHosts(): HostAdapter[];
```

### Required from other modules
None.

## Definition of Done
- [ ] All stories pass their acceptance criteria
- [ ] Snapshot tests prove byte-identical output for `claude-code`, `cursor`, `both`
- [ ] design.md records the verified facts for each host (files, skills folder, hook API, exec command, doc link)
- [ ] `verify-with-agent` run of `haren-plan` in Codex and Qwen Code on a sample project
- [ ] CHANGELOG.md entry marks the feature as experimental
- [ ] Fixtures, examples, seeds and screenshots use synthetic data. They contain no real third-party personal data

<!-- SPEC EDIT RULE: Any edit to this file that changes business logic,
     requirements, stories, or acceptance criteria MUST add a new row to the
     Changelog table above (Date, Story if applicable, Change summary, Reason).
     Agents: validate the Changelog was updated before finishing a spec touch. -->
