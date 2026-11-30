## Session 2026-11-29

### Working on: review fixes (round 1)
Review: artifacts/06-evaluation/multi-host/task-10-multi-host-module-review.md
1. init runSetup: experimental and hosts are written only after the plan is confirmed (also in the no-op and plugin-restore paths, never on --dry-run). Test init-setup.test.ts: not confirmed / dry-run leave manifest.yaml unchanged; --yes writes it.
2. Gate: patchTargets also reads `*** Move to:` lines; every apply_patch target is checked (allow moves on to the next target). Unreadable patch text gives no target and runs the normal deny path. Patch text key is `tool_input.command` (verified in codex source). Template test now checks `await run()`.
3. upgrade: usableHosts() warns and skips experimental hosts while multi-host is off, and unknown hosts.
4. kimi-code detect looks for `.agents/agents` (what it writes). detect.test.ts checks each host: false on empty, true after its files are written.
5. spec.md: Changelog row + NFR1 note (host files byte-identical; manifest gains hosts:).
6. Cursor exec: `agent --print --trust [--model M] <prompt>` per cursor.com/docs/cli. `cursor-agent` alias not confirmed, dropped.
7. design.md: Codex hooks.json loader and apply_patch payload sources.
- Commit: default@d19d673
- Tests: 718 pass, tsc clean.

### Next up
evaluate
