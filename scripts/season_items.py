#!/usr/bin/env python3
"""Season of Discovery's runes are still in the game's files, but WoW Forever has no engraving: nobody can get or use them (23 Dec, board: "yes").
"Rune of the Felguard, sold by the Rune Broker in Durotar" sent a Warlock to a vendor who isn't there.

  python3 scripts/season_items.py [--check]     # db_pages.py, quest_pages.py, rares.py and world_map.py call their part on a rebuild

A rune = its own text says Engraving or Runecarving, or the Rune Broker sells it (he sells nothing else): scripts/data/season-items.json, item ids.
- its page stays for old links and says so (item data "sod": 1, no places to get it); without a source it is not in Items, the search or the count
- it leaves the loot of rares, the rewards of quests and what a bag holds, and the Rune Broker leaves the World map
The rest of that season's things stay as they are: Forever does use some of its people and quests (Aeonas, Nami, Sebastian Jurgens), so an id proves nothing"""
import glob, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public'); DATA = os.path.join(REPO, 'scripts/data/season-items.json'); BROKER = 'Rune Broker'
rd = lambda p: json.load(open(p, encoding='utf-8'))
def wr(p, d): json.dump(d, open(p, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
ids = lambda: set(rd(DATA))


def rune(x):
    return x.get('sod') or any(re.search('Engraving|Runecarving', t[0]) for t in x.get('tt') or []) or any(r[1] == BROKER for r in (x.get('src') or {}).get('v') or [])


def items(write):
    ip = os.path.join(PUB, 'item/data/index.json'); idx = rd(ip); S = {f: rd(f) for f in sorted(glob.glob(PUB + '/item/data/i[0-9][0-9].json'))}
    R = {i for d in S.values() for i, x in d.items() if rune(x)}; bad = []
    for f, d in S.items():
        n = len(bad)
        for i, x in d.items():
            if i in R:
                if x.get('src') or not x.get('sod'): x.pop('src', None); x['sod'] = 1; bad.append(i)
            elif any(str(r[0]) in R for r in x.get('in') or []):
                x['in'] = [r for r in x['in'] if str(r[0]) not in R]; bad.append(i)
                if not x['in']: del x['in']
        if write and len(bad) > n: wr(f, d)
    m = [i for i in R if idx['i'].get(i) and (idx['i'][i][8] or idx['i'][i][11])]
    for i in m: idx['i'][i][8] = idx['i'][i][11] = 0
    if write and m: wr(ip, idx)
    want = sorted(map(int, R))
    if not os.path.exists(DATA) or rd(DATA) != want:
        bad.append('season-items.json')
        if write: wr(DATA, want)
    return len(R), bad + m


def rares(d):   # what a rare drops, and the names under it
    R = ids(); n = 0
    for r in d['r']:
        k = [i for i in r[8] if i not in R]; n += len(r[8]) - len(k); r[8] = k
    for i in R & {int(k) for k in d['i']}: del d['i'][str(i)]; n += 1
    return n


def world(d):   # the World map's pins
    n = 0
    for l in d['L']: k = [p for p in l[4] if p[3] != BROKER]; n += len(l[4]) - len(k); l[4] = k
    return n


def quests(write):   # Blizzard's own list gives The Horn of Xelthos a ring where the rune was
    R = ids(); n = 0
    for f in glob.glob(PUB + '/quest/data/q[0-9]*.json'):
        d = rd(f); m = 0
        for q in d.values():
            for k in ('rc', 'rg'):
                l = [r for r in q.get(k) or [] if r[0] not in R]; m += len(q.get(k) or []) - len(l)
                if q.get(k) and l: q[k] = l
                elif q.get(k): del q[k]
        n += m
        if write and m: wr(f, d)
    return n


def main(write):
    n, bad = items(write); say = ['%d runes, %d changes' % (n, len(bad))]
    for p, fix in (('rares/data/rares.json', rares), ('world-map/data/world.json', world)):
        p = os.path.join(PUB, p); d = rd(p); m = fix(d); say.append('%s %d' % (os.path.basename(p), m)); bad += [p] * bool(m)
        if write and m: wr(p, d)
    m = quests(write); say.append('quest rewards %d' % m); bad += ['quest rewards'] * bool(m)
    print('; '.join(say)); return not bad


if __name__ == '__main__': sys.exit(0 if main('--check' not in sys.argv) or '--check' not in sys.argv else 1)
