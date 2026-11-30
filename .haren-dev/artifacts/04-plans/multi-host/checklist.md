---
module: multi-host
date: 2026-11-29
tasks: artifacts/04-plans/multi-host/tasks.md
owner: Dev
---

# Implementation Checklist: multi-host

The developer ticks each item before the code commit of the task. The reviewer checks each ticked item against the code. An item that is not ticked and has no reason is a finding.

Tick an item only after you verify it in the code or a test run. If the code differs from the item, keep it unticked and add `— changed: {what and why}`. To skip an item, keep it unticked and add `— skipped: {reason}`.

## Task 1: Close the unverified host facts

- [x] Codex sandbox values and `PreToolUse` edit tool names checked in `codex-rs` source, with links
- [x] Codex and Kimi skill frontmatter fields checked
- [x] design.md table updated; "Still unverified" list empty or each item marked with the reason

## Task 2: Snapshot baseline for current hosts

- [x] Tests: snapshots for `claude-code`, `cursor`, `both`; with existing user text in CLAUDE.md and .cursorrules; with one enabled plugin
- [x] Snapshots made on the code of 1.7.0, before any refactor commit
- [x] Quality: lint, type check and the full test suite pass

## Task 3: Experimental and hosts fields in the manifest

- [x] Tests: known/unknown split; `isExperimental` true/false; missing field; non-list value; writer keeps comments and other keys
- [x] Reuse: `parseManifest` from `workspace/manifest.ts`. No second YAML parser
- [x] Contract: `ExperimentalFeature` = `multi-host` | `multi-model`
- [x] Edge cases: unknown value warns once and does not fail
- [x] Quality: lint, type check and the full test suite pass

## Task 4: `haren experimental` command and `init --experimental`

- [x] Tests: enable twice gives one entry; disable removes; list prints; unknown name fails with known names; `init --experimental multi-host` writes the list
- [x] Files: `commands/experimental.ts`, `init.ts`, `index.ts` help
- [x] Edge cases: no manifest → clear error; disable of an absent value is a no-op
- [x] Quality: lint, type check and the full test suite pass

## Task 5: Host registry and the two stable adapters

- [x] Tests: Task 2 snapshots unchanged; `getHost`/`listHosts`; merge of two specs with the same path; `isSafeRootPath` accepts adapter roots and rejects `../x`
- [x] Reuse: `upsertBlock`, `frameworkFiles`, `pluginFiles`, `mergeClaudeSettings`, `mergeCursorHooks`, `withoutGate`. No copies
- [x] Contract: `HostAdapter` matches design.md Data Model
- [x] Edge cases: claude-code and cursor hook commands stay without `--host`
- [x] Quality: lint, type check and the full test suite pass

## Task 6: `init --hosts`, `hosts:` in manifest, upgrade migration

- [x] Tests: `--hosts codex` without flag fails and prints `haren experimental enable multi-host`; `--editor both` = `--hosts claude-code,cursor`; unknown host fails with list; upgrade of a 1.7.0 workspace writes `hosts:` and changes no host file except template updates (CLI test with `codex` added in Task 9: `__tests__/hosts/codex.test.ts`)
- [x] Contract: `hosts:` written in manifest.yaml by init and upgrade
- [x] Edge cases: both `--editor` and `--hosts` given → error; empty list → error
- [x] Quality: lint, type check and the full test suite pass

## Task 7: `agents-md` adapter and shared AGENTS.md

- [x] Tests: block written; user text before/after kept; `agents-md,codex,opencode` → exactly one block; broken markers → clear error (the `agents-md,codex,opencode` one-block test is in `__tests__/hosts/opencode.test.ts`, Task 10)
- [x] Reuse: `upsertBlock`, `hasUserContent`
- [x] Quality: lint, type check and the full test suite pass

## Task 8: Gate script `--host` and Qwen tool names

- [x] Tests: `--host codex` blocks with exit 2 + stderr; `--host qwen-code` with `run_shell_command` and `write_file` payloads; no `--host` keeps Claude and Cursor behavior
- [x] Edge cases: unknown `--host` value falls back to the guess
- [x] Quality: lint, type check and the full test suite pass

## Task 9: Codex and Qwen Code adapters (level 3)

- [x] Tests: file list per adapter; TOML agent output parses (`Bun.TOML.parse`) and keeps `"""`/backslashes in the body; `.codex/hooks.json` and `.qwen/settings.json` merge keeps user hooks and replaces an old haren entry; `exec()` argv matches the design table
- [x] Reuse: `skillFiles`, `claudeStyleHook`, `parseJson`, `withoutGate` (through `mergeClaudeStyleHook`)
- [x] Contract: hook command `bun <haren>/hooks/brainstorm-gate.ts --host <id>`
- [x] Quality: lint, type check and the full test suite pass

## Task 10: OpenCode and Kimi Code adapters (level 2), exec for all, portal lists, docs

- [x] Tests: file lists; `mode: subagent` in OpenCode agents; init prints the gate note for both; `exec()` argv for claude-code, codex, qwen-code, opencode, kimi-code; portal detector lists registry hosts with `exec`
- [x] Contract: hosts without a non-interactive mode have no `exec`
- [ ] Files: `content/skill.md` (one line), README, CHANGELOG marks multi-host as experimental — changed: there is no `content/skill.md`; skill.md is generated by `scaffoldSkillMd` in `commands/init.ts`, so the line is there. CHANGELOG is the root `CHANGELOG.md` (`## Unreleased`)
- [x] Manual: `verify-with-agent` in Codex 0.172 (gpt-6-luna) and Qwen Code 0.29 on a sample project — changed: tested the gate and skill loading, not a full `haren-plan` run. Both: gate denies a write to `src/` and allows `haren/artifacts/`; 11 core skills visible. Both hosts load a project hook only after user trust (Codex: hook review in the TUI; Qwen: `security.folderTrust.enabled` + trusted folder), now in each `gateNote`
- [x] Fixtures use synthetic data only
- [x] Quality: lint, type check and the full test suite pass
