#!/usr/bin/env python3
"""Who sells it: your own capital first (24 Dec: Coarse Thread has 122 sellers, the page keeps 20 of them by the alphabet, so an Orc in Orgrimmar read
"Abigail Shiel, Tirisfal Glades" first and nobody in Thunder Bluff at all).

  PROJECT_FILES=... python3 scripts/seller_order.py    # `src.v` of the item pages, `how.v` of the recipe pages (after db_pages.py, source_tidy.py)
  python3 scripts/seller_order.py --check              # the order, and every capital that data/seller-cities.json knows

A list that keeps only some of its sellers has one in each capital of each side, where one sells it there (data/seller-cities.json: item -> those people, written
from QuestieDB and CMaNGOS by the first form); they take the place of the side's last ones. Sorted: Alliance, Horde, everybody's; capitals first, then by name.

And who has only a few of it ("limited", row[7] = how many, CMaNGOS `maxcount`): 1,100 of 1,241 such rows didn't say so, because the number was dropped wherever QuestieDB
named the seller too. data/seller-limited.json: item -> {person: how many}."""
import glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, '..', 'public'); DATA = os.path.join(HERE, 'data', 'seller-cities.json'); FEW = os.path.join(HERE, 'data', 'seller-limited.json')
CAP = {'A': ['Stormwind City', 'Ironforge', 'Darnassus'], 'H': ['Orgrimmar', 'Undercity', 'Thunder Bluff']}; CITY = {z: i for l in CAP.values() for i, z in enumerate(l)}
rd = lambda p: json.load(open(p, encoding='utf-8'))
files = lambda: sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))) + sorted(glob.glob(os.path.join(PUB, 'recipe/data/r[0-9][0-9].json')))
key = lambda r: (r[5] or 'Z', CITY.get(r[4], 9), r[1])


def lists():
    """every list of sellers: (item, the thing that holds v and vn)"""
    for f in files():
        d = rd(f); yield f, d, [(str((x.get('how') or {}).get('it', [i])[0]) if '/recipe/' in f else i, h) for i, x in d.items() for h in [x.get('how') if '/recipe/' in f else x.get('src')] if isinstance(h, dict) and h.get('v')]


def table():
    import db_cdb
    src = os.environ.get('PROJECT_FILES', '/mnt/project-files'); QD = rd(sorted(glob.glob(os.path.join(src, 'level-route/qdb-*questie.json')))[-1]); CD = db_cdb.load(); N, Z = {}, {}
    for f in ('npcs-mobs.json', 'npcs.json'): d = rd(os.path.join(PUB, 'data', f)); N.update(d['n']); Z.update(d['z'])
    out, few = {}, {}
    for f, d, l in lists():
        for i, h in l:
            m = {str(n): int(mc) for n, mc in CD['V'].get(i, []) if int(mc)}
            if m: few[i] = m
            if (h.get('vn') or 0) <= len(h['v']) or i in out: continue
            who = {int(v): 0 for v in ((QD['Item'].get(i) or {}).get('14') or [])}
            for n, mc in CD['V'].get(i, []): who.setdefault(int(n), mc)
            best = {}
            for n, mc in sorted(who.items()):
                c = N.get(str(n)); q = QD['Npc'].get(str(n)) or {}; z = c and c[3] and (Z.get(str(c[3][0][0])) or [''])[0]
                if not z or z not in CITY or z not in CAP.get(c[2], []): continue
                lo, hi = q.get('4') or 0, q.get('5') or 0
                best.setdefault(z, [n, c[0], ('%d' % lo if lo == hi else '%d-%d' % (lo, hi)) if lo else '', 0, z, c[2], 1, mc])
            if best: out[i] = sorted(best.values(), key=key)
    for p, o in ((FEW, few), (DATA, out)): open(p, 'w', encoding='utf-8').write('{\n' + ',\n'.join('"%s": %s' % (i, json.dumps(v, ensure_ascii=False, separators=(',', ':'))) for i, v in sorted(o.items(), key=lambda t: int(t[0]))) + '\n}\n'); return len(out)


def right(i, h, T, few):
    v = list(h['v'])
    if (h.get('vn') or 0) > len(v):
        for r in T.get(i, []):
            if any(o[4] == r[4] and o[5] == r[5] for o in v) or any(o[0] == r[0] for o in v): continue
            out = [o for o in sorted(v, key=key) if o[5] == r[5] and o[4] not in CITY]   # (the side's last one makes room)
            if out: v.remove(out[-1])
            v.append(r)
    m = few.get(i, {}); return sorted([[*r[:7], m.get(str(r[0]), r[7] if len(r) > 7 else 0), *r[8:]] for r in v], key=key)


def main(write):
    T, few, bad = rd(DATA), rd(FEW), []
    for f, d, l in lists():
        n = len(bad)
        for i, h in l:
            v = right(i, h, T, few)
            if v != h['v']: bad.append('item %s: %s first, not %s, or a seller with only a few' % (i, v[0][1], h['v'][0][1])); h['v'] = v
        if write and len(bad) > n: json.dump(d, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv
    if not check: print(table(), 'items with sellers in the capitals')
    b = main(not check); print('\n'.join(b[:6] + ['%d lists of sellers %s' % (len(b), 'out of order: python3 scripts/seller_order.py' if check else 'put in order')])); sys.exit(1 if check and b else 0)
