#!/usr/bin/env python3
"""The Dungeons page's loot filter data: public/dungeons/data/dungeons.json "f": {item id: [class, subclass, slot, stats]}.

  python3 scripts/dungeon_loot_filter.py     (run again after the dungeon data or our item data is rebuilt)

From our own item data (public/item/data/iNN.json, scripts/db_pages.py): item class and subclass (armour or weapon type),
inventory slot, and one number whose bits say which stats it has, in the page's order (STATS below; the page has the same
list). Items we have no data for are left out, and the page shows them whatever the filter says.
"""
import json, os

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(REPO, 'public/dungeons/data/dungeons.json')
# bit -> the item stat keys that set it. Spell power for damage and healing ("splpwr") counts for both.
STATS = [
    ('str', ['str']), ('agi', ['agi']), ('sta', ['sta']), ('int', ['int']), ('spi', ['spi']),
    ('sp', ['splpwr', 'spldmg', 'shasplpwr', 'firsplpwr', 'frosplpwr', 'arcsplpwr', 'holsplpwr', 'natsplpwr']),
    ('heal', ['splheal', 'splpwr']), ('ap', ['atkpwr', 'rgdatkpwr']), ('crit', ['critPct', 'splcritPct']),
    ('hit', ['hitPct', 'rgdhitPct']), ('def', ['defrtng']), ('mp5', ['manargn']), ('hp5', ['healthrgn']),
    ('fire', ['firres']), ('nature', ['natres']), ('frost', ['frores']), ('shadow', ['shares']), ('arcane', ['arcres']),
]

def main():
    D = json.load(open(P))
    shards, out, miss = {}, {}, 0
    for k in sorted(D['it'], key=int):
        n = int(k) % 100
        if n not in shards:
            shards[n] = json.load(open(os.path.join(REPO, 'public/item/data/i%02d.json' % n)))
        x = shards[n].get(k)
        if not x or x.get('c') not in (2, 4):
            miss += x is None
            continue
        st, bits = x.get('st') or {}, 0
        for b, (_, keys) in enumerate(STATS):
            if any(st.get(s) for s in keys): bits |= 1 << b
        out[k] = [x['c'], x.get('s', 0), x.get('inv', 0), bits]
    D['f'] = out
    json.dump(D, open(P, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f'{len(out)} of {len(D["it"])} dungeon items have filter data ({miss} not in our item data)')

if __name__ == '__main__':
    main()
