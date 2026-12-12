#!/bin/sh
# Fake executor for run.test.ts. Usage: fake-runner.sh <mode> <prompt|-> [harenDir]
# A prompt of "-" means: read the prompt from stdin.
mode="$1"
prompt="$2"
if [ "$prompt" = "-" ]; then prompt="$(cat)"; fi
echo "fake-runner mode=$mode"
echo "brief-first-line: $(printf '%s\n' "$prompt" | head -n 1)"
case "$mode" in
  pass)
    mkdir -p src && echo done > src/done.txt
    ;;
  fail)
    mkdir -p src && echo other > src/other.txt
    ;;
  haren)
    mkdir -p src && echo done > src/done.txt
    mkdir -p "$3" && echo bad > "$3/hacked.md"
    ;;
  base)
    # Edits the main checkout (the worktree is <repo>/.haren-worktrees/<name>).
    mkdir -p ../../src && echo done > ../../src/done.txt
    ;;
  sleep)
    sleep 30
    ;;
  noop)
    ;;
  exit3)
    exit 3
    ;;
esac
exit 0
