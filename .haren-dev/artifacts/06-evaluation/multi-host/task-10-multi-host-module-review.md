---
module: multi-host
verdict: pass-with-findings
attempt: 1
range: 1c40576..6a002a4
date: 2026-11-29
---

# Review: multi-host (module-level)

Tests: `bun test` 705 pass / 0 fail (59 files, 7 snapshots). `bunx tsc --noEmit -p .` clean.

## Stories
| Story | Result | Evidence |
|---|---|---|
| 001 experimental | PASS | commands/experimental.ts, workspace/experimental.ts; __tests__/commands/experimental.test.ts, workspace/experimental.test.ts |
| 002 no change | PASS | snapshot file only touched in 0a5e2b3 (before 4560477 refactor); upgrade.test.ts |
| 003 agents-md | PASS | hosts/agents-md.ts; __tests__/hosts/agents-md.test.ts |
| 004 codex/qwen | PASS | hosts/codex.ts, hosts/qwen-code.ts; codex.test.ts, qwen-code.test.ts |
| 005 opencode/kimi | PASS | hosts/opencode.ts, kimi-code.ts; opencode/kimi-code tests (gate note) |
| 006 one AGENTS.md block | PASS | root-files.ts computeRootFiles dedupe by path; opencode.test.ts |
| 007 exec argv | PASS | __tests__/hosts/exec.test.ts |
| 008 flag gating | PASS | hosts/registry.ts resolveHosts; init-args/codex tests; interactive prompt shows only editors when flag off |

## Findings
1. minor — commands/init.ts runSetup (experimental + hosts write before buildPlan/confirm) — manifest.yaml changed even if user declines. Move both writes after confirm (keep dry-run guard).
2. minor — workspace/templates.ts patchTargets — ignores `*** Move to:` targets and an apply_patch with no recognized key yields target "" (allowed). Add Move-to parsing; deny/guess when apply_patch text is unparsable.
3. minor — commands/upgrade.ts planMigration — resolveHosts(saved, multiHost) throws if user disabled multi-host while an experimental host is in hosts:; upgrade aborts. Warn and skip experimental hosts instead.
4. minor — hosts/kimi-code.ts detect checks `.kimi-code` which this adapter never writes (detect only for legacy, low impact). Align or document.
5. minor — NFR1: manifest.yaml now gets `hosts:` on init (root host files are byte-identical). Accept as intended or note in spec.
6. info — DoD `verify-with-agent` in Codex/Qwen not run (skipped, manual). Codex `.codex/hooks.json` path and `cursor-agent -p` remain unverified against official docs.

## Risks
- (a) confirmed (finding 1). (b) refuted: 439767c progress/events lines are all multi-host. (c) confirmed unverified, cursor.ts:27. (d) confirmed, design.md:76. (e) confirmed: whole README command table reflowed; content change is real, cosmetic only.

## Checked OK
Hook merge keeps user hooks (withoutGate); isSafeRootPath uses resolve(), `../x` rejected; TOML multiline escapes `\` and `"`; `--host` parsing falls back on unknown; upgrade writes `hosts:` when missing; checklist unticked items have reasons.

## Assumptions
Module-level review in one file (no per-task split). Unverified host facts treated as non-blocking because hosts are experimental.
