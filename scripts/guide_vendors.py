#!/usr/bin/env python3
"""scripts/data/guide-vendors.json: who repairs and who sells arrows or bullets, for the Guide's one quiet vendor line
(0.3.161). Made from jj Travel's Services.lua (repairers) and Supply.lua (which ammo, from what level; event sellers)
and jj Market's Data_Vendors.lua (ammo sellers with unlimited stock). Sources there: QuestieDB Forever and CMaNGOS
classic-db (GPL-3.0), the game's own item data.
    python3 scripts/guide_vendors.py <JunhotsTravel folder> <JunhotsMarket folder>
[[continent, x, y, side, repairs 0/1, least arrow level or 0, least bullet level or 0], ...] in world yards"""
import json, os, re, sys
if len(sys.argv) != 3: sys.exit(__doc__)
T, M = sys.argv[1:]
rd = lambda *p: open(os.path.join(*p), encoding='utf-8').read()
out = {}
rep = re.search(r'^\s*repair = \{(.*)\},?$', rd(T, 'Services.lua'), re.M)[1]
for c, x, y, side in re.findall(r'\{(\d+),(-?\d+),(-?\d+),"([AHN])","(?:[^"\\]|\\.)*"\}', rep):
    out.setdefault((int(c), int(x), int(y), side), [0, 0, 0])[0] = 1
sup = rd(T, 'Supply.lua')
ammo = {int(i): (k, int(l)) for i, k, l in re.findall(r'\[(\d+)\]\s*=\s*\{\s*"([ab])",\s*(\d+)', sup)}
event = {int(i) for i in re.findall(r'\[(\d+)\] = true', sup[sup.index('EVENT_NPC'):])}
v = rd(M, 'Data_Vendors.lua')
npc = re.findall(r'^\{"((?:[^"\\]|\\.)*)","([AHN])",(\d+),(-?\d+),(-?\d+),"[^"]*",(\d+)\}', v[v.index('ns.VNPC'):], re.M)
for i, lst in re.findall(r'\[(\d+)\]\s*=\s*\{([\d,\s]*)\}', v[v.index('ns.VSUPPLY'):]):
    if int(i) not in ammo: continue
    k, lv = ammo[int(i)]
    for n in lst.split(','):
        if not n.strip(): continue
        _, side, c, x, y, nid = npc[int(n) - 1]
        if int(nid) in event: continue
        o = out.setdefault((int(c), int(x), int(y), side), [0, 0, 0]); j = 1 if k == 'a' else 2
        o[j] = min(o[j] or lv, lv)
rows = [list(k) + o for k, o in sorted(out.items())]
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'guide-vendors.json')
open(p, 'w').write('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows) + '\n]\n')
print('%d places: %d repair, %d sell arrows, %d sell bullets' % (len(rows), sum(r[4] for r in rows), sum(r[5] > 0 for r in rows), sum(r[6] > 0 for r in rows)))
