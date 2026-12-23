#!/usr/bin/env python3
"""What a vendor asks for ONE of a thing: every page's own copy follows the game's item table.

  python3 scripts/vendor_buy.py            # puts it in every page's data file
  python3 scripts/vendor_buy.py --check    # changes nothing, lists what is wrong and exits 1 (site-checks)
  python3 scripts/vendor_buy.py --table new.csv   # reads the item table of a new build first
                                           # (https://wago.tools/db2/ItemSparse/csv?build=1.60.1.71619) and writes the list again

22 Dec, two mistakes: (1) Profession leveling and the Craft finder had 18 prices 10% too low, read in game by a character with a
reputation discount (Coarse Thread 9c, it is 10c). (2) The game sells some things by the 5 (vials, water, spices): the table's BuyPrice is
for the whole stack, and the recipe pages counted it for one (Crystal Vial 25s instead of 5s). scripts/data/vendor-buy.json:
{id: [name, copper for one, how many he sells at once]}, for everything sold by the stack and every material the two planners know."""
import csv, glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, SRC, dump, js_const, put, read
LIST = os.path.join(HERE, 'data/vendor-buy.json')
def pages(p): return sorted(glob.glob(os.path.join(PUB, p)))
def js(slug, name):
    f = pages('data/%s-%s-*.js' % (slug, name)); assert len(f) == 1, f
    return f[0], js_const(open(f[0], encoding='utf-8').read())
def whole(v): return int(v) if v == int(v) else round(v, 2)


def table(f):
    T = {r['ID']: (r['Display_lang'], int(r['BuyPrice']), max(1, int(r['VendorStackCount']))) for r in csv.DictReader(open(f, newline='', encoding='utf-8'))}
    ids = {i for p in pages('item/data/i[0-9][0-9].json') for i, x in read(p).items() if x.get('buy') and i in T and T[i][2] > 1}
    ids |= {i for i, x in js('profession-leveling', 'DATA')[1][1]['items'].items() if x.get('v')} | set(js('tailoring-finder', 'BUILTIN')[1][1]['vendor'])
    rows = ['%s:%s' % (json.dumps(i), dump([T[i][0], whole(T[i][1] / T[i][2]), T[i][2]])) for i in sorted(ids, key=int) if T[i][1]]
    open(LIST, 'w', encoding='utf-8').write('{\n' + ',\n'.join(rows) + '\n}\n'); print(len(rows), 'items in the list')


def main(write):
    B = read(LIST); bad, out = [], {}
    def one(where, i, v):   # the price for one; 0 or none stays (he has only a few, or none sells it)
        b = B.get(str(i))
        if not b or not v or abs(v - b[1]) < 0.01: return v
        bad.append('%s: %s says %sc, a vendor asks %sc for one' % (where, b[0], v, b[1])); return b[1]
    def seen(n): return len(bad) > n
    def leveling(L, where):
        for i, x in L['items'].items():
            if x.get('v'): x['v'] = one(where, i, x['v'])
    def finder(F, where):
        for i in F.get('vendor') or {}: F['vendor'][i] = one(where, i, F['vendor'][i])
    for slug, name, fn, where in (('profession-leveling', 'DATA', leveling, 'Profession leveling'), ('tailoring-finder', 'BUILTIN', finder, 'Craft finder')):
        n = len(bad); f, (h, D, t) = js(slug, name); fn(D, where)
        if seen(n): out[f] = h + dump(D) + t
    # item pages: the price of the stack, and how many are in it ("Costs 25s for 5")
    for f in pages('item/data/i[0-9][0-9].json'):
        n = len(bad); d = read(f)
        for i, x in d.items():
            b = B.get(i); want = b[2] if b and b[2] > 1 and x.get('buy') else None
            if x.get('bs') != want:
                bad.append('item page: %s is sold %s at a time' % (x['n'], want or 1))
                if want: x['bs'] = want
                else: x.pop('bs', None)
        if seen(n): out[f] = dump(d)
    # recipe pages and the Recipes list
    for f in pages('recipe/data/r[0-9][0-9].json'):
        n = len(bad); d = read(f)
        for x in d.values():
            for r in x.get('r') or []: r[5] = one('recipe page', r[0], r[5])
        if seen(n): out[f] = dump(d)
    f = os.path.join(PUB, 'recipe/data/index.json'); n = len(bad); d = read(f)
    for v in d['r'].values():
        for a in (v[10] if len(v) > 10 else None) or []:
            if len(a) > 2: a[2] = one('Recipes list', a[0], a[2])
    if seen(n): out[f] = dump(d)
    f = os.path.join(PUB, 'waylaid-crates/data/crates.json'); n = len(bad); d = read(f)
    for i in d['vend']: d['vend'][i] = one('Waylaid Crates', i, d['vend'][i])
    if seen(n): out[f] = dump(d)
    if write:
        put(out)
        for p, fn in (('profession-leveling/data.json', leveling), ('tailoring-finder/data.json', finder)):   # so the next rebuild keeps them
            p = os.path.join(SRC, p)
            if not os.path.exists(p): continue
            d = read(p); n = len(bad); fn(d, 'project'); k = len(bad) - n; del bad[n:]
            if k: open(p, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':')))
            print('project: %s, %d numbers' % (p, k))
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv: table(sys.argv[sys.argv.index('--table') + 1])
    check = '--check' in sys.argv; bad = main(not check)
    print('\n'.join(bad[:60])); print('%d prices %s' % (len(bad), 'are wrong' if check else 'put right'))
    if check: sys.exit(1 if bad else 0)
