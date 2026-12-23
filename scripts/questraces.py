#!/usr/bin/env python3
# The race limits of public/level-route/data/quests-all.json are the game's own: Blizzard's quest data (scripts/data/quest-reqs.json) wins
# over the old addon data they came from (Guide thread, 22 Dec: Trial of the Lake said "Not for your race." to a Skyborne druid).
#   python3 scripts/questraces.py          writes them      --check   exit 1 when one differs
import json, os, sys
B = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(B, 'public/level-route/data/quests-all.json')
BIT = {'Human': 1, 'Orc': 2, 'Dwarf': 4, 'Night Elf': 8, 'Undead': 16, 'Tauren': 32, 'Gnome': 64, 'Troll': 128, 'High Order Skyborne': 4294967296, 'Windshaper Skyborne': 8589934592}
D = json.load(open(P)); R = json.load(open(os.path.join(B, 'scripts/data/quest-reqs.json')))['q']; n = 0
for k, (races, classes) in R.items():
    x = D['q'].get(k)
    if not x: continue
    try: m = sum(BIT[r] for r in races)
    except KeyError as e: sys.exit('unknown race name %s on quest %s' % (e, k))
    if not m and (x[14] or 0) in (8589934770, 4294967373): continue   # (one whole faction: the quest's faction says the same)
    if all((x[14] or 0) & b == m & b or (not m and not x[14]) for b in BIT.values()) and bool(x[14]) == bool(m): continue
    n += 1
    if '-v' in sys.argv or '--check' in sys.argv: print(k, x[0], x[14], '->', m, races)
    x[14] = m
if '--check' in sys.argv: print('quests-all race limits that differ from the game:', n); sys.exit(1 if n else 0)
if n: json.dump(D, open(P, 'w'), separators=(',', ':'), ensure_ascii=False)
print('race limits put right:', n)
