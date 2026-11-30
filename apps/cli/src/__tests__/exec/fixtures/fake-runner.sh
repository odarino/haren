#!/bin/sh
# Fake executor for run.test.ts. Usage: fake-runner.sh <mode> <prompt> [harenDir]
mode="$1"
prompt="$2"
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
