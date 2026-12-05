#!/usr/bin/env python3
"""Map cards for the mobs that drop or sell things on the item and recipe pages: public/data/npcs-mobs.json.

  python3 scripts/npc_mobs.py            (then python3 scripts/db_pages.py, which marks these rows as having a card)

public/data/npcs.json (scripts/npc_data.py) only holds NPCs friendly to a faction or that you deal with, so a hostile
mob that drops a recipe had no card and no map. This adds every NPC named in a drop or seller row of /item/ and /recipe/
that npcs.json lacks, in the same shape ({"z", "t", "n"}), loaded by assets/npc.js only on those pages.
Spots: QuestieDB (Forever) spawns; per zone (most spawns first, up to 3) the spawn nearest the middle of the group,
so the pin lands where the mobs are, not on the first one in the list. Pictures: AzerothCore model ids, only where
AzerothCore's name matches (as npc_data.py). Zone names: the game's AreaTable.
"""
import csv, glob, json, os, re, subprocess

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
QDB = os.path.join(SRC, 'level-route/qdb-28nov-questie.json')
LR = os.path.join(SRC, 'level-route/data')
W = os.environ.get('NPC_WORK', '/tmp/npc-mobs')
os.makedirs(W, exist_ok=True)

AREA = {int(r['ID']): r['AreaName_lang'] for r in csv.DictReader(open(os.path.join(SRC, 'own-items/AreaTable.csv'), encoding='utf-8'))}
T = json.load(open(os.path.join(LR, 'travel.json')))
A2U = {}
for z in T['zones']: A2U.setdefault(z[7], z[0])
HAVE_MAP = {int(f[:-5]) for f in os.listdir(os.path.join(LR, 'maps')) if f.endswith('.webp')}
DUNS = {d['n']: d['s'] for d in json.load(open(os.path.join(PUB, 'dungeons/data/dungeons.json')))['d']}

AC = 'https://raw.githubusercontent.com/azerothcore/azerothcore-wotlk/master/data/sql/base/db_world/'
for f in ('creature_template_model.sql', 'creature_template.sql'):
    p = os.path.join(W, f)
    if not os.path.exists(p) or os.path.getsize(p) < 200: subprocess.run(['curl', '-s', '-m', '300', '-o', p, AC + f], check=True)
unq = lambda s: s.replace("\\'", "'").replace('\\"', '"')
DISP = {int(m[1]): int(m[2]) for m in re.finditer(r"\((\d+),0,(\d+),", open(os.path.join(W, 'creature_template_model.sql'), encoding='utf-8').read())}
ACNAME = {int(m[1]): unq(m[2]) for m in re.finditer(r"\((\d+),\d+,\d+,\d+,\d+,\d+,'((?:[^'\\]|\\.)*)'", open(os.path.join(W, 'creature_template.sql'), encoding='utf-8').read())}

HAVE = json.load(open(os.path.join(PUB, 'data/npcs.json')))['n']
NEED = set()
def walk(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k in ('d', 'v', 'n') and isinstance(v, list):
                for row in v:
                    if isinstance(row, list) and len(row) > 6 and isinstance(row[0], int) and isinstance(row[1], str): NEED.add(row[0])
            else: walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
for f in glob.glob(os.path.join(PUB, 'item/data/i[0-9]*.json')) + glob.glob(os.path.join(PUB, 'recipe/data/r[0-9]*.json')):
    walk(json.load(open(f)))

def asmap(x):
    if x is None: return {}
    return {str(j + 1): v for j, v in enumerate(x) if v} if isinstance(x, list) else x

# dungeon NPCs: Questie files many of them under its own zone ids (e.g. 10022) with no spot; the Classic data says which
# dungeon map they are on, and the map's name is its zone in the game's AreaTable
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import db_cdb
CMAP = db_cdb.load()['M']
BYNAME = {}
for a, n in sorted(AREA.items()): BYNAME.setdefault(n, a)
MAPZ = {int(r['ID']): BYNAME.get(r['MapName_lang']) for r in csv.DictReader(open(os.path.join(SRC, 'own-items/Map.csv'), encoding='utf-8'))}
Q = json.load(open(QDB))['Npc']
N, Z = {}, {}
for i in sorted(NEED):
    if str(i) in HAVE: continue
    r = Q.get(str(i))
    if not r or not r.get('1'): continue
    zs = []
    for z, pts in asmap(r.get('7')).items():
        z = int(z)
        if not AREA.get(z): continue
        pts = [p for p in (pts or []) if isinstance(p, list) and len(p) >= 2 and p[0] is not None]
        ok = [p for p in pts if p[0] >= 0]
        if ok:
            mx = sorted(p[0] for p in ok)[len(ok) // 2]; my = sorted(p[1] for p in ok)[len(ok) // 2]
            b = min(ok, key=lambda p: (p[0] - mx) ** 2 + (p[1] - my) ** 2)
            zs.append((len(ok), [z, round(b[0], 1), round(b[1], 1), 0]))
        elif pts: zs.append((len(pts), [z, -1, -1, 0]))   # inside a dungeon: Questie has no map spot
    if not zs and MAPZ.get(CMAP.get(str(i))) and CMAP.get(str(i)) not in (0, 1): zs.append((1, [MAPZ[CMAP[str(i)]], -1, -1, 0]))
    if not zs: continue
    sp = [s for _, s in sorted(zs, key=lambda t: -t[0])][:3]
    for s in sp: Z[s[0]] = [AREA[s[0]], A2U.get(s[0], 0) if A2U.get(s[0], 0) in HAVE_MAP else 0] + ([DUNS[AREA[s[0]]]] if AREA[s[0]] in DUNS else [])
    lo, hi = r.get('4') or 0, r.get('5') or 0
    N[i] = [r['1'], r.get('14') or '', r.get('13') or '', sp, DISP.get(i, 0) if ACNAME.get(i) == r['1'] else 0,
            ('%d' % lo if lo == hi else '%d-%d' % (lo, hi)) if lo else '']   # level, for the "Enemy · level" tag
p = os.path.join(PUB, 'data/npcs-mobs.json')
json.dump({'z': {str(k): v for k, v in sorted(Z.items())}, 't': {}, 'n': {str(k): v for k, v in sorted(N.items())}},
          open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('%d NPCs named on item/recipe pages, %d new cards (%d with a picture, %d with a map), %d left without a spot, %d KB -> %s' % (
    len(NEED), len(N), sum(1 for v in N.values() if v[4]), sum(1 for v in N.values() if v[3][0][1] >= 0 and Z[v[3][0][0]][1]),
    len([i for i in NEED if str(i) not in HAVE and i not in N]), os.path.getsize(p) // 1024, p))
