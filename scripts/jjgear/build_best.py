"""Builds jj Gear's BestData.lua from the website's own Best gear files, so the game and the site give the same answer
(board 22 Dec, site parity): public/item/data/g.json (every item, each way to get it, from which level) and
public/item/data/best.json (the slots, and whose picks are estimates), both written by the repo's scripts/best_gear.py.

  python3 build_best.py [REPO] [OUT_LUA] [WAYS_JSON]
  REPO defaults to this checkout (its working tree: build after scripts/best_gear.py has run there)

BestData.lua:
  JunhotsGearBest = { slots = {17 slot keys}, est = { ["CLASS:spec"] = "healers" | "tanks" },
    S = { [id] = { name, { way, ... } } }, Z = { place names }, fac = { [faction id] = name },
    O = { [id] = "roll" | "use" | true }: in S for its name and ways only (a random roll, only a use effect, nothing to
    count): no list or choice picks it }
    closed = { [id] = { name, raid } }: nobody can make it yet, that raid is not open on Forever
  a way: { kind, a, b, x, y, side, level, class mask, race mask, map, x, y [, map, x, y] }, easiest first (as the site
  names it: lowest level, then quest, boss, any monster, vendor, crafted, rare, world drop)
    q quest:  a = quest, b = place, x = quest id; map x y = who gives it, then who takes it in (jj Travel)
    d boss:   a = boss, b = place; map = the dungeon's instance       t any monster: b = place, map = instance
    v vendor: a = vendor, b = place, x = faction id, y = standing 4-7; map x y = the vendor
    c crafted: a = profession, x = skill, y = 1 when it binds when picked up (only if you have the profession)
    r rare:   a = the rare, b = place, x = its NPC id                 b world drop (auction house)
"""
import gzip, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] != '-' else os.path.dirname(os.path.dirname(HERE))   # (this checkout)
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(REPO, 'build', 'JunhotsGear', 'BestData.lua')
WAYS = sys.argv[3] if len(sys.argv) > 3 else os.path.join(REPO, 'scripts', 'data', 'jjgear', 'ways.json')   # (quest givers, vendors, instances: their map spots)
G = json.load(open(os.path.join(REPO, 'public/item/data/g.json')))
BJ = json.load(open(os.path.join(REPO, 'public/item/data/best.json')))
page = open(os.path.join(REPO, 'public/gear-upgrades/index.html'), encoding='utf-8').read()
gb = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', page).group(1)
D = json.loads(gzip.decompress(open(os.path.join(REPO, 'public/data', gb), 'rb').read()))
BY = {x['i']: x for x in D['items']}
WY = json.load(open(WAYS))
assert G.get('v') == 2 and BJ.get('v') == 1, 'g.json v2 / best.json v1 expected (scripts/best_gear.py)'
KORD = {'q': 0, 'd': 1, 't': 2, 'v': 3, 'c': 4, 'r': 5, 'b': 6}   # (db.js getAt's order, ties at one level)
SIDE = {0: 'N', 1: 'A', 2: 'H'}

def lua(v):
    if isinstance(v, dict):
        return '{' + ','.join(('[%s]=' % (k if isinstance(k, int) else ('"%s"' % k if not str(k).lstrip('-').isdigit() else k))) + lua(x) for k, x in v.items()) + '}'
    if isinstance(v, (list, tuple)): return '{' + ','.join(lua(x) for x in v) + '}'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return str(v)
    if v is None: return 'nil'
    return '"%s"' % str(v).replace('\\', '\\\\').replace('"', '\\"')

sys.path.insert(0, os.path.join(REPO, 'scripts'))
from best_gear import EVENT   # (sellers who come with an event: nobody to walk to)
def spot(p): return list(p) if p else [0, 0, 0]

def ways(i, e):
    """g.json's ways as BestData rows, easiest first (the level is never below the item's own required level)."""
    rl = (BY.get(i) or {}).get('r') or 0
    rows = []
    for s in e[4]:
        k, lv, sd, cm = s[0], max(rl, s[1]), s[2], s[3]
        if k == 'q':
            rows.append(['q', s[4], s[5] + 1, s[6], 0, sd, lv, cm, s[7]] + spot(WY['s'].get(str(s[6]))) + spot(WY['q'].get(str(s[6]))))
        elif k in ('d', 't'):
            rows.append([k, s[4] if k == 'd' else '', s[5] + 1, 0, 0, sd, lv, 0, 0, WY['z'].get(str(s[6]), 0), 0, 0])
        elif k == 'v':
            rp = s[6] or [0, 0, 0]
            rows.append(['v', s[4], s[5] + 1, rp[2], rp[1], sd, lv, 0, 0] + spot(None if s[4] in EVENT else WY['n'].get('%s|%s' % (s[4], SIDE[sd])) or WY['n'].get(s[4] + '|N')))
        elif k == 'c':
            rows.append(['c', s[4], 0, s[5], s[6], 0, lv, 0, 0])
        elif k == 'r':
            rows.append(['r', s[4], s[5] + 1, s[6], 0, 0, lv, 0, 0])
        elif k == 'b':
            rows.append(['b', '', 0, 0, 0, 0, lv, 0, 0])
    rows.sort(key=lambda r: (r[6], KORD[r[0]]))   # (stable: the data's own order within a tie)
    return rows

S = {}
for k, e in G['i'].items():
    i = int(k)
    S[i] = [(BY.get(i) or {}).get('n', ''), ways(i, e)]
# (the items no list can pick, random-suffix ones and ones with no stats, keep their name and ways: tooltips, Find an
# item and the auction list name them; 0.2.53 had them, 0.2.54's first build lost 1,779)
sys.path.insert(0, os.path.join(REPO, 'scripts'))
import best_gear
Z, WO = best_gear.ways_only(D, G['p'])
for i, ss in WO.items():
    if i not in S: S[i] = [(BY.get(i) or {}).get('n', ''), ways(i, [0, 0, 0, 0, ss])]
facs = {r[3] for _, rows in S.values() for r in rows if r[0] == 'v' and r[3]}
L = ['-- jj Gear: best gear for every level, from the wow.junhots.com Best gear files (scripts/best_gear.py). Do not edit.',
     'JunhotsGearBest = {', 'slots = %s,' % lua(BJ['slots']), 'est = %s,' % lua(BJ.get('est') or {})]
L.append('S = {' + ',\n'.join('[%d]=%s' % (i, lua(r)) for i, r in sorted(S.items())) + '},')
L.append('Z = %s,' % lua(Z))
# (named only: no list picks them, as the site's g.json leaves them out; Best.lua's choices skip them, and a list's own
#  pick of one says why: "roll" a random roll adds to its stats, "use" only a use effect (its item page's tooltip has a
#  "Use:" line), else true: nothing to count)
TT, BUY = {}, {}
import glob
for f in glob.glob(os.path.join(REPO, 'public/item/data/i[0-9][0-9].json')):
    for k, v in json.load(open(f)).items():
        if isinstance(v, dict) and v.get('tt'): TT[int(k)] = v['tt']
        if isinstance(v, dict) and v.get('buy') and v.get('c') in (2, 4): BUY[int(k)] = v['buy']
def why(i):
    if (BY.get(i) or {}).get('x'): return 'roll'
    if any(isinstance(l, list) and l and str(l[0]).startswith('Use:') for l in TT.get(i, [])): return 'use'
    return True
L.append('O = {' + ','.join('[%d]=%s' % (i, lua(why(i))) for i in sorted(WO) if str(i) not in G['i']) + '},')
# what a vendor asks in copper, before a discount (JunhotsGearAPI.GetToWear, for jj Guide's plan at 60; 0.2.66)
L.append('buy = {' + ','.join('[%d]=%d' % (i, BUY[i]) for i, (_, rows) in sorted(S.items()) if i in BUY and any(r[0] == 'v' for r in rows)) + '},')
# (so many Tarnished Undermine Reals in place of gold: Pix Xizzix, 0.2.77)
L.append('coin = {' + ','.join('[%d]=%d' % (int(i), s[8]) for i, e in sorted([*G['i'].items(), *((str(k), [0, 0, 0, 0, v]) for k, v in WO.items())], key=lambda x: int(x[0])) for s in e[4] if s[0] == 'v' and len(s) > 8) + '},')
# (crafted with what only a raid Forever has not opened drops: out of the lists, but still named on an old wish list: 0.2.77)
sys.path.insert(0, os.path.dirname(HERE)); import closed_raids
L.append('closed = %s,' % lua({i: list(w) for i, w in sorted(closed_raids.needs(json.load(open(closed_raids.F, encoding='utf-8'))).items()) if i not in S}))
L.append('fac = %s,' % lua({f: D.get('fac', {}).get(str(f), '') for f in sorted(facs)}))
L.append('}')
open(out, 'w').write('\n'.join(L) + '\n')
print('%s: %d items, %d KB' % (out, len(S), os.path.getsize(out) // 1024))
