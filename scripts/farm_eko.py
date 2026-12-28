#!/usr/bin/env python3
"""Farm finder: Winterspring's E'ko (28 Dec). Every monster there drops one kind while the Cache of Mau'ari is in your bags, 1 in 5 kills for most,
and they sell (Winterfall E'ko 88 silver, Frostmaul E'ko 3 gold 68 on 28 Dec), but the page knew none of them.

  python3 scripts/farm_eko.py [--check]     # after db_pages.py, or when farm-finder/data/mobs.json is new

mobs.json m[10] = [[item, chance %, 1, 1, ""]], read like the skinning rows m[8]; the item pages' own "Dropped by" is the source (Classic's data)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recipe_skill import PUB, dump, read


def main(write):
    p = os.path.join(PUB, 'farm-finder/data/mobs.json'); D, A, want, bad = read(p), read(os.path.join(PUB, 'farm-finder/data/items-all.json')), {}, []
    for i in range(12430, 12437):
        x = read(os.path.join(PUB, 'item/data/i%02d.json' % (i % 100)))[str(i)]
        if D['i'].get(str(i)) != A[str(i)]: D['i'][str(i)] = A[str(i)]; bad.append(x['n'])
        for r in x['src']['d']: want.setdefault(r[0], []).append([i, r[7], 1, 1, ''])
    for m in D['m']:
        w = want.pop(m[0], None)
        if (m[10] if len(m) > 10 else None) != w: m[10:] = [w] if w else []; bad.append(m[1])
    if write and bad: open(p, 'w', encoding='utf-8').write(dump(D))
    if want: print('not in the Farm finder:', sorted(want))
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; bad = main(not check); print("E'ko:", len(bad), 'monsters and items differ' if check else 'changed', bad[:5])
    if check and bad: sys.exit(1)
