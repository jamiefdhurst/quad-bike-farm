#!/bin/sh
# Brings the main checkout up to date with origin/main. Slash commands (/todo, /tidy, /perf) are read from it, so a checkout that is
# behind runs old rules without anyone noticing (#721). It only ever fast-forwards, and only on main: other sessions work in that checkout.
#
#   tools/upToDate.sh    prints "ok" (after saying what it pulled, if it was behind), or why it couldn't (exit 1)
set -eu

main=$(git rev-parse --path-format=absolute --git-common-dir | sed 's|/\.git$||')
git -C "$main" fetch -q origin main
behind=$(git -C "$main" rev-list --count HEAD..origin/main)
if [ "$behind" -gt 0 ]; then
  branch=$(git -C "$main" branch --show-current)
  if [ "$branch" != main ]; then
    echo "The main checkout ($main) is on '$branch', not main, and $behind commits behind origin/main, so the slash commands are out of date."
    exit 1
  fi
  if ! git -C "$main" merge -q --ff-only origin/main; then
    echo "The main checkout ($main) is $behind commits behind origin/main and won't fast-forward, so the slash commands are out of date."
    exit 1
  fi
  echo "pulled $behind commits into $main: read the command's file again"
fi
echo ok
