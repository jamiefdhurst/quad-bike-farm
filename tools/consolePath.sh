#!/bin/sh
# Run console lines against the real command table and tree before giving them to anyone, one line per argument:
#   tools/consolePath.sh 'lane.kids on' 'tp me 105 -17' 'tp me to barn' 'tp oil-bottle to yard' 'mist vauclair' weather.time
# ok or NO for each, with the reason. A folder prints what is inside it. The game behind it is a stand-in (tests/consolePaths.test.js says
# what it knows): it knows me, the vehicles, the girls and every item `tp` can move (read from the game's own list in src/console/gameHost.ts),
# so a line that moves any of them can be checked. Paths under `vehicle.<id>` and `girl.<name>` can't be checked this way, so read their
# branches in src/console/tree/ (vehicles.ts, girls.ts) for those.
set -eu
# With no lines it checks the examples above, so the header can't show a line that doesn't run.
[ $# -gt 0 ] || set -- 'lane.kids on' 'tp me 105 -17' 'tp me to barn' 'tp oil-bottle to yard' 'mist vauclair' weather.time
cd "$(dirname "$0")/.."
CONSOLE_LINES=$(printf '%s\n' "$@") npx vitest run tests/consolePaths.test.js 2>&1 | grep -E '^(ok|NO|skip) '
