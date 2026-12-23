#!/usr/bin/env python3
"""A recipe you can make only every so often (Mooncloth, the transmutes): every page has the game's own cooldown.

  python3 scripts/recipe_cd.py            # puts it in every page's data file
  python3 scripts/recipe_cd.py --check    # changes nothing, lists what is wrong and exits 1 (site-checks)
  python3 scripts/recipe_cd.py --table SpellCooldowns.csv   # reads a new build's table first
                                          # (https://wago.tools/db2/SpellCooldowns/csv?build=1.60.1.71619) and writes the list again

23 Dec: Profession leveling's Alchemy route said to make Transmute: Iron to Gold 187 times from 225 to 280. In Forever it works once an hour.
Only Mooncloth had its cooldown in the planner's data, and the recipe pages said "once a day (Classic)". scripts/data/recipe-cd.json:
{spell id: [name, seconds]}. The game counts an hour less for the long ones (23 hours = once a day), so those are rounded up to the day."""
import csv, glob, hashlib, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, SRC, dump, js_const, put, read
LIST = os.path.join(HERE, 'data/recipe-cd.json')
def pages(): return sorted(glob.glob(os.path.join(PUB, 'recipe/data/r[0-9][0-9].json')))
def js(slug, nm):
    f = glob.glob(os.path.join(PUB, 'data/%s-%s-*.js' % (slug, nm))); assert len(f) == 1, f
    return f[0], js_const(open(f[0], encoding='utf-8').read())


def table(f):
    T = {}
    for r in csv.DictReader(open(f, newline='', encoding='utf-8')):
        t = max(int(r['CategoryRecoveryTime']), int(r['RecoveryTime'])) // 1000
        if t: T[r['SpellID']] = -(-t // 86400) * 86400 if t % 86400 >= 82000 else t
    out = {i: [x['n'], T[i]] for p in pages() for i, x in read(p).items() if i in T}
    open(LIST, 'w', encoding='utf-8').write('{\n' + ',\n'.join('%s:%s' % (json.dumps(i), dump(out[i])) for i in sorted(out, key=int)) + '\n}\n'); print(len(out), 'recipes have a cooldown')


def main(write):
    CD = read(LIST); bad, out = [], {}
    prof = {}   # Flips' rows have no spell id: profession + name
    for f in pages():
        n = len(bad); d = read(f)
        for i, x in d.items():
            c = CD.get(i); want = [c[1], 'g'] if c else None
            if c: prof[(x['p'], x['n'])] = c[1]
            if x.get('cd') != want:
                bad.append('recipe page: %s' % x['n'])
                if want: x['cd'] = want
                else: x.pop('cd', None)
        if len(bad) > n: out[f] = dump(d)
    f = os.path.join(PUB, 'recipe/data/index.json'); n = len(bad); d = read(f)
    for i, v in d['r'].items():
        want = CD[i][1] if i in CD else 0
        if v[11] != want: bad.append('Recipes list: %s' % v[0]); v[11] = want
    if len(bad) > n: out[f] = dump(d)
    def each(rows, key, where):   # rows with their own cd
        for r in rows:
            c = CD.get(str(r.get(key))); want = c[1] if c else None
            if r.get('cd') != want:
                bad.append('%s: %s' % (where, r['n']))
                if want: r['cd'] = want
                else: r.pop('cd', None)
    def finder(F): each(F['recipes'], 'sp', 'Craft finder')
    def leveling(L): each([r for q in L['profs'].values() for r in q['recipes']], 'id', 'Profession leveling')
    def flips(V):
        for r in V['recipes']:
            want = [prof[(r[0], r[1])]] if (r[0], r[1]) in prof else []
            if r[8:] != want: r[8:] = want; bad.append('Flips and deals: %s' % r[1])
    for slug, nm, fn in (('tailoring-finder', 'BUILTIN', finder), ('profession-leveling', 'DATA', leveling)):
        n = len(bad); f, (h, D, t) = js(slug, nm); fn(D)
        if len(bad) > n: out[f] = h + dump(D) + t
    n = len(bad); f, (h, V, t) = js('vendor-flips', 'DATA'); flips(V); flip = len(bad) > n
    if write:
        put(out)
        if flip:   # (its name carries its content, like the others')
            v = h + dump(V) + t; new = 'vendor-flips-DATA-%s.js' % hashlib.sha1(v.encode()).hexdigest()[:14]; pg = os.path.join(PUB, 'vendor-flips/index.html'); s = open(pg, encoding='utf-8').read()
            assert s.count(os.path.basename(f)) == 1
            open(pg, 'w', encoding='utf-8').write(s.replace(os.path.basename(f), new)); os.remove(f); open(os.path.join(PUB, 'data', new), 'w', encoding='utf-8').write(v); print(os.path.basename(f), '->', new)
        for p, fn in (('tailoring-finder/data.json', finder), ('profession-leveling/data.json', leveling), ('vendor-flips/data.json', flips)):   # the page makers' own data, so the next rebuild keeps them
            p = os.path.join(SRC, p)
            if os.path.exists(p):
                d = read(p); n = len(bad); fn(d); k = len(bad) - n; del bad[n:]
                if k: open(p, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':'))); print('project: %s, %d' % (p, k))
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv: table(sys.argv[sys.argv.index('--table') + 1])
    check = '--check' in sys.argv; bad = main(not check); print('\n'.join(bad[:60])); print(len(bad), 'recipes', 'have the wrong cooldown' if check else 'put right')
    if check: sys.exit(1 if bad else 0)
