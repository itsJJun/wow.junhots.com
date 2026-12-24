#!/usr/bin/env python3
"""The drop chance of a dungeon boss's loot is one number on the Dungeons page and the item pages.

  python3 scripts/boss_chance.py            # puts the Dungeons page's chances on the item pages
  python3 scripts/boss_chance.py --check    # changes nothing, lists what differs and exits 1 (site-checks)

24 Dec: Mantle of Doan said 47% on the Dungeons page and 25% on its own; 126 drops had a chance there and none here. The Dungeons page has the Dungeon
Journal addon's count, made on Forever; the item pages had Classic's table. A source from Forever wins (board, 24 Dec). A boss whose chance the Journal
does not know keeps the item page's number, Classic's. (Not shown on the Dungeons page: Forever gave many bosses more loot, Plaguemaw's two old drops are 60% and
40% there and he has three now.) r[8] = 2: counted on Forever; every other chance on an item page is Classic's and says so. db_pages.py calls it at the end."""
import glob, os, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, dump, read


def chances():
    """{item: {boss: %}}; a boss that stands in two dungeons with two numbers: the higher count is unknown, so none"""
    out = {}
    for d in read(os.path.join(PUB, 'dungeons/data/dungeons.json'))['d']:
        for b in d['b']:
            for l in b['l']:
                if len(l) > 1 and l[1]: out.setdefault(str(l[0]), {}).setdefault(b['n'], set()).add(l[1])
    return {i: {n: min(v) for n, v in m.items() if len(v) == 1} for i, m in out.items()}


RANK = lambda r: (0 if r[4] and not r[5] else 1 if r[4] else 2, -(r[7] or 0) * (0.5 if r[3] else 1), r[1])   # (db_pages.py's order of a page's drops)


def main(write):
    C, bad = chances(), []
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        d, n = read(f), len(bad)
        for i in set(d) & set(C):
            l = (d[i].get('src') or {}).get('d') or []; m = len(bad)
            for r in l:
                p = C[i].get(r[1])
                if p and (r[7], r[8]) != (p, 2): bad.append('%s from %s: item page %s, Dungeons page %s%%' % (d[i]['n'], r[1], '%s%%' % r[7] if r[7] is not None else 'nothing', p)); r[7], r[8] = p, 2
            if len(bad) > m: l.sort(key=RANK)
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(dump(d))
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; b = main(not check)
    if b and check: print('\n'.join(b[:8]))
    print(len(b), 'boss drops have two chances' if check else 'boss drops put right'); sys.exit(1 if b and check else 0)
