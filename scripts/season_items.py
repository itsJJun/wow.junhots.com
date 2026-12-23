#!/usr/bin/env python3
"""Season of Discovery's runes are still in the game's files, but WoW Forever has no engraving: nobody can get or use them (23 Dec, board: "yes").
"Rune of the Felguard, sold by the Rune Broker in Durotar" sent a Warlock to a vendor who isn't there.

  python3 scripts/season_items.py [--check]     # db_pages.py, quest_pages.py, rares.py and world_map.py call their part on a rebuild

A rune = its own text says Engraving or Runecarving, or the Rune Broker sells it (he sells nothing else): scripts/data/season-items.json, item ids.
- its page stays for old links and says so (item data "sod": 1, no places to get it); without a source it is not in Items, the search or the count
- it leaves the loot of rares, the rewards of quests and what a bag holds, and the Rune Broker leaves the World map
The season's "Waylaid Supplies: ..." (99) are gone too ("sod": 2). Forever does this with Waylaid Crates: its quests 91899-91907 take the
crates' sealed ones, none takes the supplies, and the same six people (Dokimi, Gishah, Jornah, Marcy Baker, Tamelyn Aldridge, Elaine Compton)
stand under new ids in two trade hubs (the Barrens, Redridge Mountains). Their old selves in the six capitals (OFFICERS) leave every page.
The rest of that season's things stay as they are: Forever does use some of its people and quests (Aeonas, Nami, Sebastian Jurgens), so an id proves nothing"""
import glob, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public'); DATA = os.path.join(REPO, 'scripts/data/season-items.json'); BROKER = 'Rune Broker'
OFFICERS = {213077, 214070, 214096, 214098, 214099, 214101}; SIX = {'Elaine Compton', 'Jornah', 'Dokimi', 'Gishah', 'Tamelyn Aldridge', 'Marcy Baker'}
HUBS = (1413, 1433)   # the Barrens, Redridge Mountains: where Forever's six stand
rd = lambda p: json.load(open(p, encoding='utf-8'))
def wr(p, d): json.dump(d, open(p, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
ids = lambda: set(rd(DATA))


def rune(x):
    if x['n'].startswith('Waylaid Supplies: '): return 2
    return x.get('sod') or int(any(re.search('Engraving|Runecarving', t[0]) for t in x.get('tt') or []) or any(r[1] == BROKER for r in (x.get('src') or {}).get('v') or []))


def unsold(h):   # the old Supply Officers leave a list of sellers (an item's "src", a recipe's "how")
    v = [r for r in h.get('v') or [] if r[0] not in OFFICERS]; m = len(h.get('v') or []) - len(v)
    if m and v: h['v'] = v; h['vn'] = h.get('vn', m + len(v)) - m
    elif m:
        for k in ('v', 'vn', 'buy'): h.pop(k, None)
    return m


def items(write):
    ip = os.path.join(PUB, 'item/data/index.json'); idx = rd(ip); S = {f: rd(f) for f in sorted(glob.glob(PUB + '/item/data/i[0-9][0-9].json'))}
    R = {i: k for d in S.values() for i, x in d.items() for k in [rune(x)] if k}; bad = []
    for f, d in S.items():
        n = len(bad)
        for i, x in d.items():
            if i in R:
                if x.get('src') or x.get('sod') != R[i]: x.pop('src', None); x['sod'] = R[i]; bad.append(i)
            elif unsold(x.get('src') or {}):
                bad.append(i)
                if not x['src']: del x['src']
            elif any(str(r[0]) in R for r in x.get('in') or []):
                x['in'] = [r for r in x['in'] if str(r[0]) not in R]; bad.append(i)
                if not x['in']: del x['in']
        if write and len(bad) > n: wr(f, d)
    m = [i for i in R if idx['i'].get(i) and (idx['i'][i][8] or idx['i'][i][11] or len(idx['i'][i]) < 13)]
    for i in m: idx['i'][i][8] = idx['i'][i][11] = 0; idx['i'][i][12:] = [1]   # the 1 at the end: Items never lists it, not even by name
    if write and m: wr(ip, idx)
    for f in sorted(glob.glob(PUB + '/recipe/data/r[0-9][0-9].json')):
        d = rd(f); n = [k for k, x in d.items() if unsold(x.get('how') or {})]; bad += n
        if write and n: wr(f, d)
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
    for l in d['L']: k = [p for p in l[4] if p[3] != BROKER and (p[3] not in SIX or p[0] in HUBS)]; n += len(l[4]) - len(k); l[4] = k
    return n


def people(d):   # npcs.json, the cards of people
    gone = [k for k, x in d['n'].items() if x[0] == BROKER or int(k) in OFFICERS]
    for k in gone: del d['n'][k]
    for name in SIX | {BROKER}:   # a name leads to a card when only one person has it
        k = [int(i) for i, x in d['n'].items() if x[0] == name]
        if len(k) == 1 and d['k'].get(name) != k[0]: d['k'][name] = k[0]; gone.append(name)
        elif len(k) != 1 and d['k'].pop(name, None): gone.append(name)
    d['k'] = dict(sorted(d['k'].items())); return len(gone)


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
    n, bad = items(write); say = ['%d runes and supplies, %d changes' % (n, len(bad))]
    for p, fix in (('rares/data/rares.json', rares), ('world-map/data/world.json', world), ('data/npcs.json', people)):
        p = os.path.join(PUB, p); d = rd(p); m = fix(d); say.append('%s %d' % (os.path.basename(p), m)); bad += [p] * bool(m)
        if write and m: wr(p, d)
    m = quests(write); say.append('quest rewards %d' % m); bad += ['quest rewards'] * bool(m)
    print('; '.join(say)); return not bad


if __name__ == '__main__': sys.exit(0 if main('--check' not in sys.argv) or '--check' not in sys.argv else 1)
