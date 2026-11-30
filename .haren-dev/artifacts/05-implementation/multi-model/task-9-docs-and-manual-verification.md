## Session 2026-11-30

### Working on: task-9-docs-and-manual-verification
- README "Multi-model (experimental)" section; CHANGELOG Unreleased entry; dogfood upgrade (task-brief.md template now in `.haren-dev/templates/`).
- Manual run with Codex 0.172.0, model gpt-6-luna, on a sample monorepo (module `calc`, one task `sub(a, b)`): `haren exec` PASS in 44 s, diff reviewed, merged with `--no-ff`, `--clean` removed worktree and branch.
- Skipped: claude-code runner with an Anthropic-compatible base URL (no key name given).
- Commit: default@123bab2 (docs and upgrade)

### Next up
All features complete. Next phase: evaluate.
