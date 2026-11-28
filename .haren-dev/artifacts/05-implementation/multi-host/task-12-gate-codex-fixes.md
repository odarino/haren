## Session 2026-11-29

### Working on: gate fixes for Codex payloads (round 2)
- Bug B: with --host codex or qwen-code, allow exits 0 with no stdout; deny exits 2 with stderr only. Cursor and no --host keep their JSON output.
- Bug A: could not reproduce with the current gate script in mh-sample (relative path with payload cwd gives exit 0). Hardened patch parsing: patch text as a string or argv array (["apply_patch", "<patch>"]), CRLF line ends, leading spaces. Paths resolve against payload cwd (relative and absolute both tested). Possible cause of the repro: an argv-form or CRLF command, or an older gate script.
- Tests: haren-folder writes via apply_patch (relative from root and from haren/, absolute, argv, CRLF) allowed; repo write denied; stdout empty for codex/qwen allow and deny.
- Commit: default@4dd3bd5. Tests: 720 pass, tsc clean.

### Next up
evaluate
