## Session 2026-11-29

### Working on: opencode-kimi-exec-docs
- hosts/opencode.ts (level 2, .opencode/agents with description + mode: subagent; tools/model dropped because their format differs) and hosts/kimi-code.ts (level 2, .agents/agents). Both have gateNote; init prints notes.
- exec for claude-code (claude -p [--model]) and cursor (cursor-agent -p [--model]); agents-md has none.
- cli-detector/cli-executor read the registry (cliName/hostForCli keep 'claude'/'cursor').
- Docs: skill.md template line (in init.ts scaffoldSkillMd; content/skill.md does not exist), README host table, CHANGELOG Unreleased.
- verify-with-agent manual run skipped (needs user). Tests: 705 pass.
- Commit: default@59723ef

### Next up
all features complete
