#!/usr/bin/env bash
# Put the waiting stat weights (branch own-weights/update, made by the daily job) into the site, the jj Gear download
# and the jj Guide download together, for a jj Gear release. See README.md "Taking new weights".
#   scripts/own-weights/take.sh        then copy Data.lua and BestData.lua from the download into jj Gear's source
set -euo pipefail
cd "$(dirname "$0")/../.."
git fetch -q origin own-weights/update
new=$(mktemp); git show FETCH_HEAD:scripts/own-weights/own_weights.json > "$new"
python3 scripts/own-weights/sane.py scripts/own-weights/own_weights.json "$new"
cp "$new" scripts/own-weights/own_weights.json; rm -f "$new"
python3 scripts/own-weights/apply.py
python3 scripts/own-weights/picks_changed.py
python3 scripts/check_guide_gear.py --fix
python3 scripts/check_best_parity.py --fix --data-only
