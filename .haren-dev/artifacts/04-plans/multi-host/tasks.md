---
module: multi-host
date: 2026-11-29
total_tasks: 10
owner: Dev
---

# Tasks: multi-host

Spec: `artifacts/03-modules/multi-host/spec.md`
Design: `artifacts/04-plans/multi-host/design.md`

## Task 1: Close the unverified host facts

**Story:** STORY-004, STORY-007
**Description:** Check the facts marked "Still unverified" in design.md against the official repo source or the installed CLI (`codex exec --help`, `codex` hook docs, Kimi skill docs). Fix the "Verified host facts" table. No code.
**Files:**
- Modify: `.haren-dev/artifacts/04-plans/multi-host/design.md`
**Dependencies:** none
**Estimated size:** small

---

## Task 2: Snapshot baseline for current hosts

**Story:** STORY-002
**Description:** Before any refactor, add snapshot tests of `computeRootFiles` for `claude-code`, `cursor`, `both` (with and without existing CLAUDE.md/.cursorrules user text, with a plugin). These snapshots must not change in later tasks.
**Files:**
- Test: `apps/cli/src/__tests__/workspace/root-files.test.ts`, `__snapshots__/`
**Dependencies:** none
**Estimated size:** small

---

## Task 3: Experimental and hosts fields in the manifest

**Story:** STORY-001
**Description:** Add `workspace/experimental.ts`: `EXPERIMENTAL_FEATURES`, `readExperimental` (known/unknown), `isExperimental`, `readHosts`, and a writer that sets a top-level list in manifest.yaml and keeps comments and other keys. Unknown values print one warning per command.
**Files:**
- Create: `apps/cli/src/workspace/experimental.ts`
- Modify: `apps/cli/src/workspace/manifest.ts`
- Test: `apps/cli/src/__tests__/workspace/experimental.test.ts`
**Dependencies:** none
**Estimated size:** small

---

## Task 4: `haren experimental` command and `init --experimental`

**Story:** STORY-001
**Description:** `haren experimental enable|disable|list <name>`; enable is idempotent; unknown name fails with the list of known names. `haren init --experimental a,b` writes the list. Add help text in `index.ts`.
**Files:**
- Create: `apps/cli/src/commands/experimental.ts`
- Modify: `apps/cli/src/commands/init.ts`, `apps/cli/src/index.ts`
- Test: `apps/cli/src/__tests__/commands/experimental.test.ts`, `init-args.test.ts`
**Dependencies:** Task 3
**Estimated size:** small

---

## Task 5: Host registry and the two stable adapters

**Story:** STORY-002
**Description:** Create `hosts/types.ts`, `hosts/shared.ts`, `hosts/registry.ts`, `hosts/claude-code.ts`, `hosts/cursor.ts`. Move the `useClaude`/`useCursor` bodies of `computeRootFiles` into the adapters. `computeRootFiles` takes `hosts: string[]` (the `editor` option maps to it), merges specs by path, and derives `isSafeRootPath` from adapter `roots`. Gate command gets `--host <id>` only for new hosts; claude-code and cursor keep the old command so snapshots stay identical.
**Files:**
- Create: `apps/cli/src/hosts/{types,shared,registry,claude-code,cursor}.ts`
- Modify: `apps/cli/src/workspace/root-files.ts`
- Test: `apps/cli/src/__tests__/hosts/registry.test.ts`; Task 2 snapshots unchanged
**Dependencies:** Task 2
**Estimated size:** medium

---

## Task 6: `init --hosts`, `hosts:` in manifest, upgrade migration

**Story:** STORY-002, STORY-008
**Description:** `init --hosts a,b` (and `--editor` mapped to hosts) validates ids, fails for experimental hosts when `multi-host` is off with the message `haren experimental enable multi-host`, and writes `hosts:`. Interactive prompt lists only stable hosts unless `multi-host` is on. `upgrade` reads `hosts:`; with none, it uses `detectEditor` once and writes `hosts:`.
**Files:**
- Modify: `apps/cli/src/commands/init.ts`, `apps/cli/src/commands/upgrade.ts`
- Test: `apps/cli/src/__tests__/commands/{init-args,init,upgrade}.test.ts`
**Dependencies:** Task 3, Task 5
**Estimated size:** medium

---

## Task 7: `agents-md` adapter and shared AGENTS.md

**Story:** STORY-003, STORY-006
**Description:** `hosts/agents-md.ts` (level 1): haren block in `AGENTS.md` via `instructionBlock`. Test that several hosts produce one block and user text outside the block is kept.
**Files:**
- Create: `apps/cli/src/hosts/agents-md.ts`
- Modify: `apps/cli/src/hosts/registry.ts`
- Test: `apps/cli/src/__tests__/hosts/agents-md.test.ts`
**Dependencies:** Task 5
**Estimated size:** small

---

## Task 8: Gate script `--host` and Qwen tool names

**Story:** STORY-004
**Description:** Gate script reads `--host <id>`. For `codex`, `qwen-code` it uses the Claude output path (exit 2 + stderr). It maps Qwen `run_shell_command` → shell, `edit`/`write_file` → write. Without `--host`, the current guess stays.
**Files:**
- Modify: `apps/cli/src/workspace/templates.ts`
- Test: `apps/cli/src/__tests__/hooks/brainstorm-gate.test.ts`
**Dependencies:** none
**Estimated size:** small

---

## Task 9: Codex and Qwen Code adapters (level 3)

**Story:** STORY-004, STORY-007
**Description:** `hosts/codex.ts`: `AGENTS.md`, `.agents/skills/`, `.codex/agents/*.toml` (converter), `.codex/hooks.json` via `claudeStyleHook`, `exec()`. `hosts/qwen-code.ts`: `AGENTS.md`, `.agents/skills/`, `.qwen/agents/*.md`, `.qwen/settings.json` hook with matcher `run_shell_command|edit|write_file`, `exec()`. Both merge into existing JSON and remove an old haren gate entry.
**Files:**
- Create: `apps/cli/src/hosts/{codex,qwen-code}.ts`
- Modify: `apps/cli/src/hosts/shared.ts`, `apps/cli/src/hosts/registry.ts`
- Test: `apps/cli/src/__tests__/hosts/{codex,qwen-code}.test.ts`
**Dependencies:** Task 5, Task 7, Task 8
**Estimated size:** medium

---

## Task 10: OpenCode and Kimi Code adapters (level 2), exec for all, portal lists, docs

**Story:** STORY-005, STORY-007
**Description:** `hosts/opencode.ts` (`.opencode/agents/*.md` with `mode: subagent`) and `hosts/kimi-code.ts` (`.agents/agents/*.md`), both with `gateNote` printed by init. Add `exec()` for `claude-code` (`claude -p`, `--model`; `env` passed by caller). `agent/cli-detector.ts` and `cli-executor.ts` use the registry and keep `claude`/`cursor` names. Fix Cursor argv to the verified command. Update `content/skill.md` (one line), README and CHANGELOG (experimental).
**Files:**
- Create: `apps/cli/src/hosts/{opencode,kimi-code}.ts`
- Modify: `apps/cli/src/hosts/{claude-code,cursor,registry}.ts`, `apps/cli/src/agent/{cli-detector,cli-executor}.ts`, `content/skill.md`, `README.md`, CHANGELOG
- Test: `apps/cli/src/__tests__/hosts/{opencode,kimi-code,exec}.test.ts`, `apps/cli/src/__tests__/agent/*`
**Dependencies:** Task 5, Task 7
**Estimated size:** medium
