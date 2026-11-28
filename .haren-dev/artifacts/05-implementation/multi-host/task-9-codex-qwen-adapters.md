## Session 2026-11-29

### Working on: codex-qwen-adapters
- hosts/codex.ts (AGENTS.md, .agents/skills, .codex/agents/*.toml via agentToToml, .codex/hooks.json matcher Bash|apply_patch, exec) and hosts/qwen-code.ts (.qwen/agents/*.md, .qwen/settings.json matcher run_shell_command|edit|write_file, exec). Registered.
- shared.ts: agentFiles (dir, convert, ext), agentToToml (all quotes and backslashes escaped in a multi-line basic string; parsed with Bun.TOML in tests).
- Added CLI spawn tests for init --hosts codex (fails without flag; works with --experimental multi-host). This closes the Task 6 deferred item.
- Deviation: Codex matcher is Bash|apply_patch (Task 1: edits arrive as apply_patch).
- Commit: default@bd7547e

### Next up
task 10
