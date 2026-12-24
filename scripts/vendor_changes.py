#!/usr/bin/env python3
"""What a vendor pays, after Blizzard changed it: every page's own copy follows the game's item table.

  python3 scripts/vendor_changes.py            # puts today's vendor price in every page's data file
  python3 scripts/vendor_changes.py --check    # changes nothing, lists what is old and exits 1 (site-checks)
  python3 scripts/vendor_changes.py --diff old.csv … new.csv   # reads ItemSparse of several builds, oldest first
                                               # (https://wago.tools/db2/ItemSparse/csv?build=1.60.1.71619), and writes the list again

22 Dec: Flips and deals said "Best now: Bottled Screams, +1g 99s each". Blizzard had cut what a vendor pays for it from 2g 50s to 50s on
9 December, and Felblood Soul Bag from 8g to 50s on the 14th; the pages still had November's. scripts/data/vendor-changes.json lists every item
whose price changed since 3 November: {id: [name, what vendors pay now, [what they paid before]]}. Only a number that is one of the old ones is
replaced, so prices we know from the game itself (hotfixes the item table does not have) stay.

  python3 scripts/vendor_changes.py --table <folder>    # the folder of a build (own-items/1.60.1.71619): ItemSparse.csv, DBCache.bin; its parent: Item.csv,
                                               # isparse.py; and prices/: ItemPriceBase, ImportPriceQuality, ImportPriceArmor, ImportPriceShield, ImportPriceWeapon, ItemClass

24 Dec: 2,166 item pages showed another "Sell Price" than the game (Dreamstaff 6s, a vendor pays 3g 37s). The number in the item table counts only for
items marked "price set by hand" (Flags_1 0x4000). For gear without that mark the game works it out: ItemPriceBase of its item level x quality x armor type or
weapon hand x its own two factors x 0.2. scripts/vendor-prices.json = 1,353 prices the game itself showed. That file is
our only proof: vendor_ref.py alone writes it, never this script. --check compares every one with the rule and lists each difference;
what Blizzard changed after the game showed it stands in scripts/data/vendor-since.json: {item id: [the game showed, it is now, why]}.
scripts/data/vendor-sell.json is the result; it wins over the list above. What a vendor ASKS for such gear follows the same rule: vendor_ask.py."""
import csv, glob, hashlib, json, os, re, struct, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, SRC, dump, js_const, put, read
SEEN = os.path.join(HERE, 'vendor-prices.json'); SINCE = os.path.join(HERE, 'data/vendor-since.json'); LIST = os.path.join(HERE, 'data/vendor-changes.json'); TABLE = os.path.join(HERE, 'data/vendor-sell.json')


def diff(files):
    was, now = {}, {}
    for f in files:
        now = {r['ID']: (r['Display_lang'], int(r['SellPrice'])) for r in csv.DictReader(open(f, newline='', encoding='utf-8'))}
        for i, (n, v) in now.items(): was.setdefault(i, []).append(v)
    out = {i: [n, v, sorted(set(was[i]) - {v})] for i, (n, v) in now.items() if set(was[i]) - {v}}
    rows = ',\n'.join('%s:%s' % (json.dumps(i), dump(out[i])) for i in sorted(out, key=int))
    open(LIST, 'w', encoding='utf-8').write('{\n' + rows + '\n}\n'); print(len(out), 'items changed')


def ask(r, c, tab):
    """what a vendor asks for a piece of gear without the mark, as the game works it out (None: the item table's own number counts);
    r = its ItemSparse row, c = (class, subclass) of Item"""
    if int(r['Flags_1']) & 0x4000: return None
    inv, q = int(r['InventoryType']), int(r['OverallQualityID']); inv = 5 if inv == 20 else inv; base = tab['ItemPriceBase'].get(int(r['ItemLevel']))
    hand = {21: 1, 22: 2, 13: 3, 17: 4, 15: 5, 26: 5, 28: 5}.get(inv)
    if hand: kind = tab['ImportPriceWeapon'][hand]['Data']
    elif inv in (1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 16): kind = tab['ImportPriceArmor'][inv][{2: 'LeatherModifier', 3: 'ChainModifier', 4: 'PlateModifier'}.get(c[1], 'ClothModifier')] if c[1] < 5 else 1
    elif inv == 14: kind = tab['ImportPriceShield'][2]['Data']
    elif inv == 23: kind = 1
    else: return None   # (no gear)
    return float(r['PriceVariance']) * float(kind) * float(base['Weapon' if inv in (13, 15, 17, 21, 22, 25, 26) else 'Armor']) * float(tab['ImportPriceQuality'][q + 1]['Data']) * float(r['PriceRandomValue'])


def worth(r, c, tab):
    """what a vendor pays for an item"""
    v = ask(r, c, tab)
    return int(r['SellPrice']) if v is None else int(v * float(tab['ItemClass'][c[0]]['PriceModifier']) + 1e-3)


def tables(folder):
    """(item table rows, {id: (class, subclass)}, the price tables) of a build"""
    up = os.path.dirname(os.path.abspath(folder.rstrip('/'))); rows = lambda f: csv.DictReader(open(f, newline='', encoding='utf-8'))
    key = {'ItemPriceBase': 'ItemLevel', 'ItemClass': 'ClassID'}; tab = {n: {int(r[key.get(n, 'ID')]): r for r in rows(os.path.join(folder, 'prices', n + '.csv'))} for n in ('ItemPriceBase', 'ImportPriceQuality', 'ImportPriceArmor', 'ImportPriceShield', 'ImportPriceWeapon', 'ItemClass')}
    kind = {r['ID']: (int(r['ClassID']), int(r['SubclassID'])) for r in rows(os.path.join(up, 'Item.csv'))}; R = {r['ID']: r for r in rows(os.path.join(folder, 'ItemSparse.csv'))}
    here = os.getcwd(); sys.path.insert(0, up); os.chdir(up); import isparse; os.chdir(here)   # (it reads ItemSparse.dbd next to it)
    R.update((str(i), r) for i, r in isparse.load(os.path.join(folder, 'DBCache.bin')).items())   # what only the game's own cache has
    return R, kind, tab


def table(folder):
    R, kind, tab = tables(folder)
    S = {}
    for f in glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json')):
        S.update((i, worth(R[i], kind[i], tab)) for i in read(f) if i in R and i in kind)
    game = read(SEEN); off = [i for i, v in game.items() if i in S and S[i] != v]
    line = lambda d: ',\n'.join(','.join('"%s":%d' % (i, d[i]) for i in l) for ks in [sorted(d, key=int)] for l in (ks[k:k + 20] for k in range(0, len(ks), 20)))
    open(TABLE, 'w', encoding='utf-8').write('{\n%s\n}\n' % line(S))
    print(len(S), 'items;', len(off), 'of', len(game), 'prices the game showed differ:', off[:9])


def proof(T):
    """every price the game itself showed against the rule; a later change by Blizzard is a named exception, with both numbers"""
    X = read(SINCE); out = []
    for i, v in read(SEEN).items():
        ok = X[i][1] if i in X and X[i][0] == v else v
        if i in T and T[i] != ok: out.append('the game showed %sc for item %s, vendor-sell.json says %sc' % (v, i, T[i]))
    return out


def main(write):
    C, T = read(LIST), read(TABLE); bad, out = [], {}
    for x in proof(T): bad.append(x)
    def new(where, i, v):   # today's price: the game's own rule, or for an item it doesn't have, when v is an old one
        t = T.get(str(i))
        if t is not None:
            if v is not None and v != t: bad.append('%s: %s says %sc, a vendor pays %sc' % (where, i, v, t))
            return v if v is None else t
        c = C.get(str(i))
        if not c or v is None or v not in c[2]: return v
        bad.append('%s: %s says %sc, a vendor pays %sc now' % (where, c[0], v, c[1])); return c[1]
    def js(slug, name):
        f = glob.glob(os.path.join(PUB, 'data/%s-%s-*.js' % (slug, name))); assert len(f) == 1, f
        return f[0], js_const(open(f[0], encoding='utf-8').read())
    def seen(n): return len(bad) > n
    # Flips and deals
    n = len(bad); flips, (h, V, t) = js('vendor-flips', 'DATA')
    for i, x in V['items'].items(): x[1] = new('Flips and deals', i, x[1])
    if seen(n): out[flips] = h + dump(V) + t
    # Profession leveling and the Craft finder
    def leveling(L, where):
        for i, x in L['items'].items():
            if x.get('vs') is not None: x['vs'] = new(where, i, x['vs'])
        for q in L['profs'].values():
            for r in q['recipes']:
                if r.get('it') and r.get('sell') is not None: r['sell'] = new(where, r['it'], r['sell'])
    def finder(F, where):
        for r in F['recipes']:
            if r.get('s') is not None: r['s'] = new(where, r['id'], r['s'])
    n = len(bad); f, (h, L, t) = js('profession-leveling', 'DATA'); leveling(L, 'Profession leveling')
    if seen(n): out[f] = h + dump(L) + t
    n = len(bad); f, (h, F, t) = js('tailoring-finder', 'BUILTIN'); finder(F, 'Craft finder')
    if seen(n): out[f] = h + dump(F) + t
    # item and recipe pages
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        n = len(bad); d = read(f)
        for i, x in d.items():
            v = new('item page', i, x.get('sell', 0))
            if v: x['sell'] = v
            else: x.pop('sell', None)
        if seen(n): out[f] = dump(d)
    for f in sorted(glob.glob(os.path.join(PUB, 'recipe/data/r[0-9][0-9].json'))):
        n = len(bad); d = read(f)
        for x in d.values():
            if x.get('it'):
                v = new('recipe page', x['it'][0], x.get('isell', 0))
                if v: x['isell'] = v
                else: x.pop('isell', None)
        if seen(n): out[f] = dump(d)
    # Farm finder
    for f, at in (('mobs.json', 'i'), ('items-all.json', None)):
        f = os.path.join(PUB, 'farm-finder/data', f); n = len(bad); d = read(f)
        for i, x in (d[at] if at else d).items(): x[3] = new('Farm finder', i, x[3])
        if seen(n): out[f] = dump(d)
    if write:
        v = out.pop(flips, None); put(out)
        if v:   # (its name carries its content, like the others')
            new_ = 'vendor-flips-DATA-%s.js' % hashlib.sha1(v.encode()).hexdigest()[:14]; pg = os.path.join(PUB, 'vendor-flips/index.html'); s = open(pg, encoding='utf-8').read()
            assert s.count(os.path.basename(flips)) == 1
            open(pg, 'w', encoding='utf-8').write(s.replace(os.path.basename(flips), new_)); os.remove(flips); open(os.path.join(PUB, 'data', new_), 'w', encoding='utf-8').write(v); print(os.path.basename(flips), '->', new_)
        # the page makers' own data in the project folder, so the next rebuild keeps them
        for p, fn in (('profession-leveling/data.json', leveling), ('tailoring-finder/data.json', finder)):
            p = os.path.join(SRC, p)
            if not os.path.exists(p): continue
            d = read(p); n = len(bad); fn(d, 'project'); k = len(bad) - n; del bad[n:]
            if k: open(p, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':')))
            print('project: %s, %d numbers' % (p, k))
        p = os.path.join(SRC, 'vendor-flips/data.json')
        if os.path.exists(p):
            d = read(p); n = len(bad)
            for i, x in d['items'].items(): x[1] = new('project', i, x[1])
            k = len(bad) - n; del bad[n:]
            if k: open(p, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':')))
            print('project: %s, %d numbers' % (p, k))
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv: table(sys.argv[sys.argv.index('--table') + 1]); sys.exit()
    if '--diff' in sys.argv: diff(sys.argv[sys.argv.index('--diff') + 1:]); sys.exit()
    check = '--check' in sys.argv; bad = main(not check)
    print('\n'.join(bad[:300])); print('%d vendor prices %s' % (len(bad), 'are old' if check else 'put right'))
    if check: sys.exit(1 if bad else 0)
