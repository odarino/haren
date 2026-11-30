#!/bin/sh
sleep 300 &
echo $! > "$1"
echo "tree-stdout"
echo "tree-stderr" >&2
wait
