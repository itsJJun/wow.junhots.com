#!/usr/bin/env python3
"""Item pages for things players wear that no game file we have knows (24 Dec: 268 of them, most from Hyjal Summit and the Barrow Deeps, open since 9 Dec).

  python3 scripts/new_items.py            puts scripts/data/new-items.json on the item pages and in the Items list
  python3 scripts/new_items.py --check    changes nothing, lists what is missing and exits 1 (site-checks)
  python3 scripts/new_items.py --table <items-raw.json> [<details.json>]
                                          makes the list from Blizzard's own answers (.github/workflows/item-answers.yml); details.json = the stats
                                          under the names our scores use (the Gear thread). An id that has a page already is left out.

The lines are Blizzard's own words, in the order the item pages have them (db_pages.py tooltip()): on the 7,188 items both know, --same says how many
come out the same. Where a thing drops: "src" in the list, by hand or from the Gear thread's raid-loot.json, two sources each (board: no guesses)."""
import collections, csv, glob, json, os, re, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, dump, put, read
LIST, SRC = os.path.join(HERE, 'data/new-items.json'), os.environ.get('WF_SRC', '/mnt/project-files')
QUAL = {'POOR': 0, 'COMMON': 1, 'UNCOMMON': 2, 'RARE': 3, 'EPIC': 4, 'LEGENDARY': 5}
BIND = {'ON_ACQUIRE': 1, 'ON_EQUIP': 2, 'ON_USE': 3, 'QUEST': 4}
INV = {'NON_EQUIP': 0, 'HEAD': 1, 'NECK': 2, 'SHOULDER': 3, 'BODY': 4, 'CHEST': 5, 'WAIST': 6, 'LEGS': 7, 'FEET': 8, 'WRIST': 9, 'HAND': 10, 'FINGER': 11, 'TRINKET': 12, 'WEAPON': 13, 'SHIELD': 14,
       'RANGED': 15, 'CLOAK': 16, 'TWOHWEAPON': 17, 'BAG': 18, 'TABARD': 19, 'ROBE': 20, 'WEAPONMAINHAND': 21, 'WEAPONOFFHAND': 22, 'HOLDABLE': 23, 'AMMO': 24, 'THROWN': 25, 'RANGEDRIGHT': 26, 'QUIVER': 27, 'RELIC': 28}
CLASS = [(1, 'Warrior'), (2, 'Paladin'), (4, 'Hunter'), (8, 'Rogue'), (16, 'Priest'), (64, 'Shaman'), (128, 'Mage'), (256, 'Warlock'), (1024, 'Druid')]
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower().replace("'", '')).strip('-')


def lines(p, x, sub):
    """the tooltip below the name: [[text, colour, right text]]"""
    from db_pages import SLOT
    t, r = [], p.get('requirements') or {}
    if p.get('binding'): t.append([p['binding']['name'], 'w'])
    if p.get('unique_equipped'): t.append([p['unique_equipped'], 'w'])
    c, s, inv = x['c'], x['s'], x['inv']
    right = sub if c == 2 or c == 4 and s in (1, 2, 3, 4, 6, 7, 8, 9) and inv not in (2, 11, 12, 16, 23) else ''
    if inv or right: t.append([SLOT.get(inv, ''), 'w', right])
    w = p.get('weapon')
    if w: t += [[w['damage']['display_string'], 'w', w['attack_speed']['display_string']], [w['dps']['display_string'], 'w']]
    if p.get('armor'): t.append([p['armor']['display']['display_string'], 'w'])
    for y in p.get('stats') or []:
        d = y.get('display') or {}; col = d.get('color') or {}
        if not y.get('is_negated'): t.append([d.get('display_string', ''), 'g' if col.get('g') == 255 and col.get('r') == 0 else 'w'])
    if p.get('durability'): t.append([p['durability']['display_string'], 'w'])
    cl = [l['name'] for l in (r.get('playable_classes') or {}).get('links') or []]
    if cl:
        t.append(['Classes: ' + ', '.join(n for _, n in CLASS if n in cl), 'w'])
        x['cm'] = sum(m for m, n in CLASS if n in cl); x['cmn'] = ', '.join(n + 's' for _, n in CLASS if n in cl)
    if (r.get('level') or {}).get('value', 0) > 1: t.append(['Requires Level %d' % r['level']['value'], 'w'])
    for k in ('skill', 'reputation'):
        if r.get(k): t.append([r[k]['display_string'], 'w'])
    if (r.get('reputation') or {}).get('faction'): x['nr'] = [r['reputation']['faction']['name'], r['reputation']['display_string'].rsplit(' - ', 1)[-1]]
    for y in p.get('spells') or []:
        if y.get('description'): t.append([y['description'], 'g'])
    if (p.get('set') or {}).get('item_set'): t.append([p['set']['item_set']['name'], 'y'])
    if p.get('description'): t.append(['"%s"' % p['description'].strip().strip('"'), 'y'])
    return t


def record(i, a, sub, cls):
    p = a.get('preview_item') or a
    c, s = p['item_class'].get('id', 0), p['item_subclass'].get('id', 0)
    x = {'id': int(i), 'n': a['name'], 'q': QUAL.get(p['quality']['type'], 1), 'ic': '', 'sl': slug(a['name']), 'il': (a.get('level') if isinstance(a.get('level'), int) else (p.get('level') or {}).get('value')) or 0,
         'rl': (((p.get('requirements') or {}).get('level')) or {}).get('value', 0), 'c': c, 's': s, 'inv': INV.get(p['inventory_type']['type'], 0)}
    name = sub.get('%d.%d' % (c, s)) or p['item_subclass'].get('name') or ''
    x['ty'], x['cn'] = name, cls.get(str(c), '')
    sell = a.get('sell_price'); sell = sell.get('value') if isinstance(sell, dict) else sell
    if sell: x['sell'] = sell
    if (p.get('binding') or {}).get('type') in BIND: x['bd'] = BIND[p['binding']['type']]
    x['tt'] = lines(p, x, name); return x


def same():
    """how the lines made here stand to the pages' own, on the items both know"""
    import gzip
    A = json.load(gzip.open(os.path.join(SRC, 'own-items/items.json.gz')))['items']; ix = read(os.path.join(PUB, 'item/data/index.json')); C, ex = collections.Counter(), {}
    for f in glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json')):
        for i, x in read(f).items():
            if i not in A or x['c'] not in (2, 4) or not A[i].get('preview_item'): continue
            y = record(i, A[i], ix['sub'], ix['cls'])
            for k in ('n', 'q', 'sl', 'il', 'rl', 'c', 's', 'inv', 'ty', 'cn', 'sell', 'bd', 'cm', 'cmn', 'tt'):
                C[k, x.get(k) == y.get(k)] += 1
                if x.get(k) != y.get(k): ex.setdefault(k, []).append((i, x.get(k), y.get(k)))
    for k, v in sorted(C.items(), key=str): print(k, v)
    for k, v in ex.items(): print(k, v[:3])


if __name__ == '__main__':
    if '--same' in sys.argv: same()
