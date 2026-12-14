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
  quota)
    # The runner hits its usage quota and hangs, like agy.
    echo "E1213 22:47:44.264366     746 errorreport.go:287] agent executor error: generating and executing: transport error (ResourceExhausted, HTTP 429): Individual quota reached. Resets in 1h44m54s.: RESOURCE_EXHAUSTED"
    sleep 30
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
