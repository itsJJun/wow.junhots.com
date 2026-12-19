#!/usr/bin/env python3
"""Boat and zeppelin rides on their real paths for the route page's trip map (board row "boat, zeppelin and lift trips
with exact paths", 19 Dec): the Junhots Travel addon's ride frames (Frames.lua: the game's own TaxiPathNode paths, timed
by its gen_transport.py) cut between each pair of docks.
  python3 scripts/route-ridepaths.py <JunhotsTravel dir>   -> public/level-route/data/rides.json
rides.json: {"<from dock>:<to dock>": [[continent, x, y] | null, ...]}   (null: the ship jumps, e.g. to another map)
Dock numbers are travel.json's docks (the same as the addon's)."""
import json, os, re, sys
A = sys.argv[1].rstrip('/') + '/'
data, frames = open(A + 'Data.lua').read(), open(A + 'Frames.lua').read()
blk = data[data.index('D.routes = {'):data.index('D.portals')]
rows = re.findall(r'\t\{ "(\w+)", "\w", (\d+), \{ (.*) \} \},\n', blk)
out = {}
for ri, (kind, per, st) in enumerate(rows, 1):
    if kind not in ('boat', 'zeppelin'): continue
    stops = [tuple(map(int, x)) for x in re.findall(r'\{ (\d+), (\d+), (\d+) \}', st)]
    m = re.search(r'\t\[%d\] = \{[^\n]*\n\t\t(.*) \},\n' % ri, frames)
    fr = [[float(v) for v in f.split(',')] for f in re.findall(r'\{ ([-0-9., ]+) \}', m[1])]
    # fr: arrive, depart, continent, x, y[, jump]
    at = {}
    for dock, a, d in stops:
        k = [i for i, f in enumerate(fr) if round(f[0]) % int(per) == a or round(f[1]) % int(per) == d]
        if not k: sys.exit('route %d dock %d: no stop frame at %d' % (ri, dock, a))
        at[dock] = k[0]
    order = [s[0] for s in stops]
    for i, a in enumerate(order):
        for j in range(1, len(order)):
            b = order[(i + j) % len(order)]; i0, i1 = at[a], at[b]
            idx = list(range(i0, i1 + 1)) if i1 >= i0 else list(range(i0, len(fr))) + list(range(0, i1 + 1))
            pts = []
            for n, k in enumerate(idx):
                f = fr[k]
                if n and (len(f) > 5 and f[5] == 1 or f[2] != fr[idx[n - 1]][2]): pts.append(None)
                pts.append([int(f[2]), round(f[3], 1), round(f[4], 1)])
            key = '%d:%d' % (a, b)
            if key not in out or len(pts) < len(out[key]): out[key] = pts   # (two ships between the same docks: the shorter way)
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/level-route/data/rides.json')
json.dump(out, open(dst, 'w'), separators=(',', ':'))
print('rides:', len(out), 'dock pairs,', sum(len(v) for v in out.values()), 'points')
