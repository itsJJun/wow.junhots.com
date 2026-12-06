#!/usr/bin/env python3
"""The Dungeons page's shared loot tables: public/dungeons/data/dungeons.json "sl".

  python3 scripts/dungeon_shared_loot.py     (run again after the dungeon data or the item pages' data is rebuilt)

Some bosses carry a whole dungeon-wide table: Scholomance's six side-room bosses each list the same 27 drops (the
Necropile, Cadaverous, Bloodmail and Deathbone sets and more), and the three Gordok guards share 13. The page folds such a
table into one line under each boss (board 5 Dec: Instructor Malicia opened to 28 items). A drop is shared when 3 or more
bosses of the dungeon list it, and the table is folded only when it has MIN or more drops.

"sl" = {dungeon slug: {"ids": [shared item ids], "n": how many bosses share them, "sets": [[set name, [its shared piece ids]], ...]}}
       set names come from the item's own tooltip (its yellow set line), the sets with 2 or more shared pieces
"""
import collections, glob, json, os

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(REPO, 'public/dungeons/data/dungeons.json')
ITEMS = os.path.join(REPO, 'public/item/data')
MIN = 8


def main():
    D = json.load(open(P))
    items = {}
    for f in glob.glob(os.path.join(ITEMS, 'i*.json')): items.update(json.load(open(f)))
    out = {}
    for d in D['d']:
        bosses = [b for b in d['b'] if not b.get('tr') and not b.get('ch')]
        c = collections.Counter(x[0] for b in bosses for x in b['l'])
        ids = [x[0] for b in bosses for x in b['l'] if c[x[0]] >= 3]
        ids = list(dict.fromkeys(ids))   # the Journal's order
        if len(ids) < MIN: continue
        n = sum(1 for b in bosses if any(x[0] in ids for x in b['l']))
        sets = collections.Counter()
        for i in ids:
            s = next((t[0] for t in items.get(str(i), {}).get('tt', []) if len(t) > 1 and t[1] == 'y'), None)
            if s: sets[s] += 1
        order = []
        for i in ids:
            s = next((t[0] for t in items.get(str(i), {}).get('tt', []) if len(t) > 1 and t[1] == 'y'), None)
            if s and sets[s] >= 2:
                if s not in [o[0] for o in order]: order.append([s, []])
                next(o for o in order if o[0] == s)[1].append(i)
        out[d['s']] = {'ids': ids, 'n': n, 'sets': order}
    D['sl'] = out
    json.dump(D, open(P, 'w'), separators=(',', ':'), ensure_ascii=False)
    for k, v in out.items(): print('%s: %d drops shared by %d bosses, sets %s' % (k, len(v['ids']), v['n'], [(s, len(i)) for s, i in v['sets']]))


if __name__ == '__main__':
    main()
