## Session 2026-11-29

### Working on: host-registry
- hosts/{types,shared,registry,claude-code,cursor}.ts; computeRootFiles takes hosts (editor maps via editorHosts), merges specs by path (first wins); isSafeRootPath derives from adapter roots.
- mergeClaudeSettings now wraps the new mergeClaudeStyleHook(path, matcher); helpers stay in root-files.ts and are exported (no copies).
- Task 2 snapshots unchanged (git shows no .snap diff). Gate command for claude-code/cursor unchanged.
- Commit: default@4560477

### Next up
task 6
