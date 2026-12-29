#!/usr/bin/env python3
"""Item pages for things no game file we have describes: what players wear without a page (24 Dec: 268), and all loot of Hyjal Summit and the Barrow Deeps.

  python3 scripts/new_items.py            puts scripts/data/new-items.json on the item pages and in the Items list (db_pages.py calls it too)
  python3 scripts/new_items.py --check    changes nothing, lists what is missing and exits 1 (site-checks)
  python3 scripts/new_items.py --table <items-worn.json> <db2 folder> [<details.json> <raid-loot.json> <open-raids.json>]
                                          adds to the list from what Blizzard says about an item on whoever wears it (item_answers.py, worn_enchants.py).
                                          db2 = Item, ItemModifiedAppearance, ItemAppearance.csv of the newest build (wago.tools): icon and kind.
                                          details = the stats under the names our scores use, raid-loot, open-raids = the boss (all from the Gear thread)
  python3 scripts/new_items.py --same     how the lines made here stand to the pages' own, on the items both know

The lines are Blizzard's own words, in the order the item pages have them (db_pages.py tooltip()).
Where a thing drops: raid and boss only when two sources name them, the raid alone when two name the raid but not the boss (board: no guesses)."""
import collections, csv, glob, json, os, re, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from effect_items import effect
from recipe_skill import PUB, dump, put, read
LIST, MORE, SRC = os.path.join(HERE, 'data/new-items.json'), os.path.join(HERE, 'data/item-sources.json'), os.environ.get('WF_SRC', '/mnt/project-files')
QUAL = {'POOR': 0, 'COMMON': 1, 'UNCOMMON': 2, 'RARE': 3, 'EPIC': 4, 'LEGENDARY': 5}
BIND = {'ON_ACQUIRE': 1, 'ON_EQUIP': 2, 'ON_USE': 3, 'QUEST': 4}
INV = {'NON_EQUIP': 0, 'HEAD': 1, 'NECK': 2, 'SHOULDER': 3, 'BODY': 4, 'CHEST': 5, 'WAIST': 6, 'LEGS': 7, 'FEET': 8, 'WRIST': 9, 'HAND': 10, 'FINGER': 11, 'TRINKET': 12, 'WEAPON': 13, 'SHIELD': 14,
       'RANGED': 15, 'CLOAK': 16, 'TWOHWEAPON': 17, 'BAG': 18, 'TABARD': 19, 'ROBE': 20, 'WEAPONMAINHAND': 21, 'WEAPONOFFHAND': 22, 'HOLDABLE': 23, 'AMMO': 24, 'THROWN': 25, 'RANGEDRIGHT': 26, 'QUIVER': 27, 'RELIC': 28}
RAIDS = ('Hyjal Summit', 'The Barrow Deeps')   # (Onyxia's Lair is no choice in the Items list: her older loot isn't under one either)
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
    if p.get('durability'): t.append([re.sub(r'\d+ / (\d+)', r'\1 / \1', p['durability']['display_string']), 'w'])   # (the wearer's is worn down)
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


KEY = {'STAMINA': 'sta', 'INTELLECT': 'int', 'SPIRIT': 'spi', 'STRENGTH': 'str', 'AGILITY': 'agi', 'SPELL_POWER': 'splpwr', 'SPELL_DAMAGE_DONE': 'spldmg', 'SPELL_HEALING_DONE': 'splheal', 'ATTACK_POWER': 'atkpwr',
       'RANGED_ATTACK_POWER': 'rgdatkpwr', 'DEFENSE_SKILL_RATING': 'defrtng', 'EXPERTISE_RATING': 'exprtng', 'HASTE_RATING': 'hastertng', 'MANA_REGENERATION': 'manargn', 'HEALTH_REGEN': 'healthrgn', 'BLOCK_VALUE': 'block',
       'EXTRA_ARMOR': 'armorbonus', 'SPELL_PENETRATION': 'splpen', 'NATURE_RESISTANCE': 'natres', 'FROST_RESISTANCE': 'frores', 'FIRE_RESISTANCE': 'firres', 'SHADOW_RESISTANCE': 'shares', 'ARCANE_RESISTANCE': 'arcres',
       'BONUS_STAT_HOLY_DAMAGE_DONE': 'holsplpwr', 'BONUS_STAT_SHADOW_DAMAGE_DONE': 'shasplpwr', 'BONUS_STAT_NATURE_DAMAGE_DONE': 'natsplpwr'}
PCT = {'HIT_RATING': ('hitPct', 10), 'CRIT_RATING': ('critPct', 14)}   # so much rating is 1%


def stats(p):
    """-> (the stats under the names our scores use, False when some of it can't be told from Blizzard's answer). For things details.json doesn't have"""
    st, sure = {}, True
    for y in p.get('stats') or []:
        t, v = y['type']['type'].strip(','), y['value']
        if t in KEY: st[KEY[t]] = st.get(KEY[t], 0) + v
        elif t in PCT: st[PCT[t][0]] = round(v / PCT[t][1], 2)
        elif ' VS ' not in t.replace('_', ' ') and not t.endswith('_SKILL'): sure = False
    for y in p.get('spells') or []:
        m = re.match(r'Equip: Increases healing done by up to (\d+) and damage done by up to (\d+) for all magical spells', y.get('description') or '')
        if m: st['splheal'], st['spldmg'] = st.get('splheal', 0) + int(m[1]), st.get('spldmg', 0) + int(m[2])
    if p.get('armor'): st['armor'] = p['armor']['value']
    # a caster's weapon has spell power that the answer leaves out (the game works it out from the item level)
    if p.get('weapon') and not any(k in st for k in ('str', 'agi', 'atkpwr', 'rgdatkpwr')): sure = False
    return st, sure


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


def table(worn, db2, details=None, loot=None, raids=None):
    rows = lambda n: csv.DictReader(open(os.path.join(db2, n + '.csv'), encoding='utf-8'))
    A, D, L = read(worn), read(details) if details else {}, read(loot) if loot else {}
    ITEM = {r['ID']: r for r in rows('Item')}; LOOK, ICON = {}, {r['ID']: r['DefaultIconFileDataID'] for r in rows('ItemAppearance')}
    for r in rows('ItemModifiedAppearance'):
        if r['ItemID'] not in LOOK or r['ItemAppearanceModifierID'] == '0': LOOK[r['ItemID']] = r['ItemAppearanceID']
    FILE = {r['ID']: r['FileName'].rsplit('.', 1)[0].lower().replace(' ', '-') for r in csv.DictReader(open(os.path.join(SRC, 'own-items/ManifestInterfaceData.csv'), encoding='utf-8', errors='replace'))}
    ix = read(os.path.join(PUB, 'item/data/index.json')); old = read(LIST) if os.path.exists(LIST) else {'items': {}, 'src': {}}
    for i, a in A.items():
        if i in ix['i'] and i not in old['items']: continue
        x = record(i, a, ix['sub'], ix['cls']); r = ITEM.get(i)
        if r: x['c'], x['s'], x['inv'] = int(r['ClassID']), int(r['SubclassID']), int(r['InventoryType']); f = r['IconFileDataID']; x['ic'] = FILE.get(f if f != '0' else ICON.get(LOOK.get(i), '0'), '')
        d = D.get(i); sure = True
        if d is None: st, sure = stats(a); d = {'st': st}; w = a.get('weapon'); d.update({'w': [round(w['dps']['value'], 2), w['attack_speed']['value'] / 1000]} if w else {})
        if d.get('st'): x['st'] = d['st']
        if not x['il'] and d.get('l') and not x['n'].startswith('Premier '): x['il'] = d['l']   # (right on 650 of 650 others the site knows; the Premier PvP sets went up in a later build)
        if d.get('w'): x['w'] = d['w']
        if x['c'] in (2, 4) and (x['inv'] == 28 or not sure or any(effect(l[0]) for l in x['tt'])): x['fx'] = 1   # (its number leaves an effect out: db.js says "effect not counted")
        if not x['ic']: x['ic'] = 'inv_misc_questionmark'   # (no file names it: the game's own sign for that)
        old['items'][i] = x
    old['src'] = {i: [r['name'], v['boss'][0] if len(v['boss']) == 1 else ''] for r in L.values() for i, v in r['items'].items() if len(v['src']) > 1} or old['src']
    for q in (read(raids)['raids'] if raids else []):   # [raid, boss, ...]: a second boss where two sources each name another one
        for boss, ids in q['bosses']:
            for i in map(str, ids):
                e = old['src'].setdefault(i, [q['name'], ''])
                if e[0] != q['name']: sys.exit('new_items: %s stands in two raids' % i)
                if boss and boss not in e: e[1:] = [b for b in e[1:] if b] + [boss]
    json.dump({k: dict(sorted(v.items(), key=lambda y: int(y[0]))) for k, v in old.items()}, open(LIST, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(old['items']), 'items,', len(old['src']), 'with a raid; without an icon:', [i for i, x in old['items'].items() if x['ic'] == 'inv_misc_questionmark'])


def more(x, M, card):
    """what scripts/data/item-sources.json says about this item: ({key of src: value}, {key of use: value}, bits of the list, its raid)"""
    i, inv = x['id'], str({20: 5}.get(x['inv'], x['inv'])); src, use, bits, raid = {}, {}, 0, None
    if i in M['onyxia']: src, bits = {'d': [[10184, 'Onyxia', '63', 1, "Onyxia's Lair", '', 1, None, 0]], 'dn': 1}, 1
    if inv in M['token'] and any(l[0] in M['set'] for l in x['tt']):   # a class set's piece: a raid boss's token, then a quest
        name, icon, boss, raid, quest, where = M['token'][inv]; g = next(g for g, who in M['group'].items() if x['cmn'] in who)
        src, bits = {'tk': ['%s of the %s' % (name, g), icon, boss, raid, quest, where]}, 64
    if str(i) in M['sword']: s, w, k = M['sword'][str(i)]; src, bits = {'up': [s, card(w), k]}, 64
    for k, (raw, read_) in ((k, v) for k, v in M['scroll'].items() if k != '_'):
        if i in read_: src, bits = {'dc': [int(k), [card(r) for r in raw]]}, 64
        if i in raw:
            use = {'dc': [card(r) for r in read_]}
            for s, (scroll, w, k2) in M['sword'].items():
                if k2 == int(k): use['dr'] = [scroll, card(w), card(int(s))]
    return src, use, bits, raid


def main(write=False):
    from db_pages import STATBITS
    T, M, ip = read(LIST), read(MORE),  os.path.join(PUB, 'item/data/index.json'); ix, bad, S = read(ip), [], {}
    T['src'] = {**T['src'], **M['raid']}; told = {str(i) for i in M['onyxia'] + [y for k, v in M['scroll'].items() if k != '_' for l in v for y in l]} | set(M['sword'])
    dg = {n: k for k, n in enumerate(ix['dg'])}
    for i in sorted(set(T['items']) | set(T['src']) | told, key=int):
        p = os.path.join(PUB, 'item/data/i%02d.json' % (int(i) % 100)); d = S.setdefault(p, read(p)); was = d.get(i)
        x = json.loads(json.dumps(was or T['items'].get(i))) if was or i in T['items'] else None
        if not x: continue   # raid loot nobody was seen wearing yet
        if i in T['src']:
            raid, *boss = T['src'][i]; b = x.setdefault('src', {}).setdefault('b', [])
            if boss[0]: b[:] = [r for r in b if r[:2] != [raid, '']]   # (the raid alone was all we knew)
            b += [[raid, y] for y in boss if [raid, y] not in [r[:2] for r in b]]
        a, u, bits, raid = more(x, M, lambda y: [y, *ix['i'][str(y)][:3]])
        if a and not ('d' in a and any(r[0] == 10184 for r in (x.get('src') or {}).get('d') or [])): x.setdefault('src', {}).update(a)
        if u: x.setdefault('use', {}).update(u)
        for r in ((x.get('src') or {}).get('b') or []) + ([[raid]] if raid in RAIDS else []): dg.setdefault(r[0], len(dg))
        row = ix['i'].get(i); n = list(row) if row else [x['n'], x['q'], x['ic'], x['il'], x['rl'], x['c'], x['s'], x['inv'], 0 if x.get('bd') in (1, 4) else 128, x['sl'],
                                                         sum(1 << k for k, keys in enumerate(STATBITS) if any((x.get('st') or {}).get(y) for y in keys)), 0]
        if (x.get('src') or {}).get('b'): n[8] |= 33; n[11] = sorted(set(n[11] or []) | {dg[r[0]] for r in x['src']['b']})
        n[8] |= bits
        if raid in RAIDS: n[11] = sorted(set(n[11] or []) | {dg[raid]})
        if x != was or n != row: bad.append(i); d[i] = x; ix['i'][i] = n
    if write and bad:
        ix['dg'] = sorted(dg, key=dg.get); ix['i'] = dict(sorted(ix['i'].items(), key=lambda y: int(y[0])))
        for p, d in S.items(): open(p, 'w', encoding='utf-8').write(dump(d))
        open(ip, 'w', encoding='utf-8').write(dump(ix))
    bare = [i for i, x in T['items'].items() if x['c'] in (2, 4) and not x.get('st') and any(re.match(r'\+\d+ (Stamina|Intellect|Spirit|Strength|Agility|Spell Power)$', l[0]) for l in x['tt'])]
    if bare: print('no numbers to score with:', bare[:8]); bad += bare   # (26 Dec: 54 were on their way like that, "Upgrade for you?" would have counted nothing)
    print('new_items:', len(bad), 'written' if write else 'missing or different', bad[:8]); return bad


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
    elif '--table' in sys.argv: table(*sys.argv[sys.argv.index('--table') + 1:])
    else: sys.exit(1 if main('--check' not in sys.argv) and '--check' in sys.argv else 0)
