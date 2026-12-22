#!/usr/bin/env python3
"""What a vendor pays, after Blizzard changed it: every page's own copy follows the game's item table.

  python3 scripts/vendor_changes.py            # puts today's vendor price in every page's data file
  python3 scripts/vendor_changes.py --check    # changes nothing, lists what is old and exits 1 (site-checks)
  python3 scripts/vendor_changes.py --diff old.csv … new.csv   # reads ItemSparse of several builds, oldest first
                                               # (https://wago.tools/db2/ItemSparse/csv?build=1.60.1.71619), and writes the list again

22 Dec: Flips and deals said "Best now: Bottled Screams, +1g 99s each". Blizzard had cut what a vendor pays for it from 2g 50s to 50s on
9 December, and Felblood Soul Bag from 8g to 50s on the 14th; the pages still had November's. scripts/data/vendor-changes.json lists every item
whose price changed since 3 November: {id: [name, what vendors pay now, [what they paid before]]}. Only a number that is one of the old ones is
replaced, so prices we know from the game itself (hotfixes the item table does not have) stay."""
import csv, glob, hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, SRC, dump, js_const, put, read
LIST = os.path.join(HERE, 'data/vendor-changes.json')


def diff(files):
    was, now = {}, {}
    for f in files:
        now = {r['ID']: (r['Display_lang'], int(r['SellPrice'])) for r in csv.DictReader(open(f, newline='', encoding='utf-8'))}
        for i, (n, v) in now.items(): was.setdefault(i, []).append(v)
    out = {i: [n, v, sorted(set(was[i]) - {v})] for i, (n, v) in now.items() if set(was[i]) - {v}}
    rows = ',\n'.join('%s:%s' % (json.dumps(i), dump(out[i])) for i in sorted(out, key=int))
    open(LIST, 'w', encoding='utf-8').write('{\n' + rows + '\n}\n'); print(len(out), 'items changed')


def main(write):
    C = read(LIST); bad, out = [], {}
    def new(where, i, v):   # today's price when v is an old one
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
    # what the checks compare with
    f = os.path.join(HERE, 'vendor-prices.json'); n = len(bad); d = read(f)
    for i, v in d.items(): d[i] = new('scripts/vendor-prices.json', i, v)
    if seen(n): out[f] = json.dumps(d, separators=(',', ':'))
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
    if '--diff' in sys.argv: diff(sys.argv[sys.argv.index('--diff') + 1:]); sys.exit()
    check = '--check' in sys.argv; bad = main(not check)
    print('\n'.join(bad[:300])); print('%d vendor prices %s' % (len(bad), 'are old' if check else 'put right'))
    if check: sys.exit(1 if bad else 0)
