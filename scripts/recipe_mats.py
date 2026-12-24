#!/usr/bin/env python3
"""What a recipe needs, and how many it makes: every page has the game's own numbers.

  python3 scripts/recipe_mats.py            # puts them in every page's data file
  python3 scripts/recipe_mats.py --check    # changes nothing, lists what is wrong and exits 1 (site-checks)
  python3 scripts/recipe_mats.py --table SpellReagents.csv SpellEffect.csv ItemSparse.csv   # reads a new build's tables first
                                            # (https://wago.tools/db2/SpellReagents/csv?build=1.60.1.71619) and writes the list again

23 Dec: Blizzard made 217 recipes cheaper this month (191 on 8 Dec, the potions and flasks on 18 Dec: "the crafting cost of many
recipes from reputations have been significantly reduced"), and every page still counted the old materials: Flask of the Titans
said 30 Gromsblood, it takes 20. Smelt Bronze makes 2 bars, the pages said 1.
scripts/data/recipe-mats.json: {"build", "mats": {spell id: [[item, how many]...]}, "made": {spell id: how many, where it is not 1}}.
Read it again after every patch, with recipe_cd.py's, vendor_buy.py's and vendor_changes.py's tables."""
import collections, csv, glob, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, SRC, dump, js_const, put, read
LIST = os.path.join(HERE, 'data/recipe-mats.json')
GONE = {'30021': 'Crystal Infused Bandage: takes item 23567, "DEPRECATED ITEM" in Blizzard\'s own table'}   # nobody can make these: off every page (24 Dec; "Item 23567" stood there)
def pages(): return sorted(glob.glob(os.path.join(PUB, 'recipe/data/r[0-9][0-9].json')))
def js(nm):
    f = glob.glob(os.path.join(PUB, 'data/%s-*.js' % nm)); assert len(f) == 1, f
    return f[0], js_const(open(f[0], encoding='utf-8').read())


def table(reag, eff, sparse):
    """The recipes that have a page. A thing players never see (a schematic's hidden part: no name in ItemSparse) is left out."""
    R = {i: x for p in pages() for i, x in read(p).items()}
    known = {r['ID'] for r in csv.DictReader(open(sparse, newline='', encoding='utf-8'))}
    mats, made = {}, {}
    for r in csv.DictReader(open(reag, newline='', encoding='utf-8')):
        if r['SpellID'] not in R: continue
        m = [[int(r['Reagent_%d' % k]), int(r['ReagentCount_%d' % k])] for k in range(8) if int(r['Reagent_%d' % k]) > 0 and int(r['ReagentCount_%d' % k]) > 0]
        mats[r['SpellID']] = [a for a in m if str(a[0]) in known]
        if len(mats[r['SpellID']]) < len(m): print('left out:', R[r['SpellID']]['n'], [a for a in m if str(a[0]) not in known])
    for r in csv.DictReader(open(eff, newline='', encoding='utf-8')):
        x = R.get(r['SpellID'])
        if x and r['Effect'] == '24' and x.get('it') and int(r['EffectItemType']) == x['it'][0]:
            n = int(float(r['EffectBasePointsF'] or 0)) or 1
            if n != 1: made[r['SpellID']] = n
    build = (re.search(r'(\d+)\.csv$', reag) or [0, ''])[1]
    line = lambda d: '{\n' + ',\n'.join('%s:%s' % (json.dumps(i), dump(d[i])) for i in sorted(d, key=int)) + '\n}'
    open(LIST, 'w', encoding='utf-8').write('{"build":%s,\n"mats":%s,\n"made":%s}\n' % (json.dumps(build), line(mats), line(made)))
    print(len(mats), 'recipes,', len(made), 'make more than one; without a row in the game\'s table:', [x['n'] for i, x in R.items() if i not in mats])


def in_order(was, now):
    """The game's numbers in the order the page had them, new ones last."""
    at = {a: k for k, a in enumerate(was)}
    return sorted(now, key=lambda a: at.get(a[0], 99))


def main(write):
    T = read(LIST); M, MADE = T['mats'], T['made']; bad, out = [], {}
    IX = read(os.path.join(PUB, 'item/data/index.json'))['i']
    R, rows, vend = {}, {}, {}
    for f in pages():
        d = read(f); n = len(bad)
        for i in GONE:
            if d.pop(i, None): bad.append('recipe page: nobody can make %s' % GONE[i])
        if len(bad) > n: out[f] = dump(d)
        for i, x in d.items():
            R[i] = x
            for a in x['r']: rows[a[0]] = a; vend[a[0]] = a[5]
    def row(i, n):     # a material's row on a recipe page: [item, name, quality, icon, how many, a vendor's price]
        if i in rows: a = rows[i]
        else:
            v = IX[str(i)]; a = [i, v[0], v[1], v[2], 0, 0]
        return [*a[:4], n, a[5]]
    prof = {}          # Flips' rows have no spell id
    changed = {}       # material -> {recipe: how many now, 0 = no longer}
    for f in pages():
        n = len(bad); d = {i: x for i, x in read(f).items() if i not in GONE}
        for i, x in d.items():
            if i not in M: continue
            want = in_order([a[0] for a in x['r']], M[i]); was = {a[0]: a[4] for a in x['r']}; c = MADE.get(i, 1)
            if x.get('it'): prof[(x['p'], x['n'], x['it'][0])] = (want, c)
            if [[a[0], a[4]] for a in x['r']] != want:
                bad.append('recipe page: %s needs %s, not %s' % (x['n'], want, [[a[0], a[4]] for a in x['r']])); x['r'] = [row(*a) for a in want]
            if x.get('it') and x['it'][4] != c: bad.append('recipe page: %s makes %d, not %d' % (x['n'], c, x['it'][4])); x['it'][4] = c
            R[i] = x
        if len(bad) > n: out[f] = dump(d)
    f = os.path.join(PUB, 'recipe/data/index.json'); n = len(bad); d = read(f)
    for i in GONE:
        if d['r'].pop(i, None): bad.append('Recipes list: nobody can make %s' % GONE[i])
    for i, v in d['r'].items():
        if i not in M: continue
        want = [[a, c, row(a, 0)[5]] for a, c in in_order([a[0] for a in v[10]], M[i])]
        if [a[:2] for a in v[10]] != [a[:2] for a in want]: bad.append('Recipes list: %s' % v[0]); v[10] = want
        if v[8] and v[9] != MADE.get(i, 1): bad.append('Recipes list: %s makes %d' % (v[0], MADE.get(i, 1))); v[9] = MADE.get(i, 1)
    if len(bad) > n: out[f] = dump(d)
    # item pages: "Used in", 60 recipes at most, rn = how many there are
    use = collections.defaultdict(list); nomake = []
    for i, x in R.items():
        for a in x['r']: use[a[0]].append([int(i), x['n'], x['p'], x['l'], x['sl'], a[4], (x.get('it') or [0, '', 1, x['ic']])[3]] + ([1] if x.get('le') else []))   # (a last 1 = "about" this skill)
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        n = len(bad); d = read(f)
        for i, x in d.items():
            c = (x.get('src') or {}).get('c') or []
            if any(str(r[0]) in GONE for r in c):
                bad.append('item page: nobody can make %s' % x['n']); c = [r for r in c if str(r[0]) not in GONE]
                if c: x['src']['c'] = c
                else: x['src'].pop('c'); nomake.append(i)
                if not x['src']: x.pop('src')
            u = x.get('use') or {}; old = u.get('r') or []; new = use.get(int(i), [])
            if u.get('rn', 0) == len(new) and {(a[0], a[5]) for a in old} <= {(a[0], a[5]) for a in new}: continue
            bad.append('item page: %s is used in %d recipes' % (x['n'], len(new)))
            at = {a[0]: k for k, a in enumerate(old)}; keep = {a[0]: a for a in old}
            got = [[*keep[a[0]][:5], a[5], *keep[a[0]][6:]] if a[0] in keep else a for a in new]
            if new: u['r'] = sorted(got, key=lambda a: (a[2], a[3], at.get(a[0], 999)))[:60]; u['rn'] = len(new); x['use'] = u
            else:
                u.pop('r', None); u.pop('rn', None)
                if not u: x.pop('use', None)
        if len(bad) > n: out[f] = dump(d)

    if nomake:
        f = os.path.join(PUB, 'item/data/index.json'); d = read(f)
        for i in nomake: d['i'][i][8] &= ~4   # 4 = crafted
        out[f] = dump(d)
    f = os.path.join(PUB, 'sitemap.xml'); was = open(f, encoding='utf-8').read(); now = re.sub(r'<url><loc>[^<]*/recipe/(?:%s)/[^\n]*\n' % '|'.join(GONE), '', was)
    if now != was: bad.append('sitemap: nobody can make it'); out[f] = now

    def finder(F):
        n = len(F['recipes']); F['recipes'] = [r for r in F['recipes'] if str(r['sp']) not in GONE]
        if len(F['recipes']) < n: bad.append('Craft finder: a recipe nobody can make')
        for r in F['recipes']:
            i = str(r['sp'])
            if i not in M: continue
            want = [[str(a), c] for a, c in in_order([int(a[0]) for a in r['r']], M[i])]; c = MADE.get(i, 1)
            if r['r'] != want: bad.append('Craft finder: %s' % r['n']); r['r'] = want
            if (r.get('c') or 1) != c:
                bad.append('Craft finder: %s makes %d' % (r['n'], c)); r['c'] = c
            for a, _ in want:
                if a in IX: F['names'].setdefault(a, IX[a][0])
    def leveling(L):
        for q in L['profs'].values():
            n = len(q['recipes']); q['recipes'] = [r for r in q['recipes'] if str(r['id']) not in GONE]
            if len(q['recipes']) < n: bad.append('Profession leveling: a recipe nobody can make')
            for r in q['recipes']:
                i = str(r['id'])
                if i not in M: continue
                want = in_order([a[0] for a in r['r']], M[i])
                if r['r'] != want: bad.append('Profession leveling: %s' % r['n']); r['r'] = want
                if r.get('it') and (r.get('cnt') or 1) != MADE.get(i, 1): bad.append('Profession leveling: %s makes %d' % (r['n'], MADE.get(i, 1))); r['cnt'] = MADE.get(i, 1)
                for a, _ in want:
                    if str(a) in IX and str(a) not in L['items']: L['items'][str(a)] = {'n': IX[str(a)][0], 'i': IX[str(a)][2]}
    def flips(V):
        for r in V['recipes']:
            p = prof.get((r[0], r[1], r[4]))
            if not p: continue
            want = in_order([a[0] for a in r[3]], p[0])
            if r[3] != want or r[5] != p[1]: bad.append('Flips and deals: %s' % r[1]); r[3], r[5] = want, p[1]
    def enchants(D):
        price = {m[0]: m[3] for e in D['ench'] for m in e['mats']}
        for e in D['ench']:
            i = str(e['id'])
            if i not in M: continue
            want = in_order([m[0] for m in e['mats']], M[i])
            if [[m[0], m[2]] for m in e['mats']] == want: continue
            bad.append('Enchants: %s' % e['n']); e['mats'] = [[a, IX[str(a)][0], c, price[a]] for a, c in want]
            e['cost'] = sum(m[2] * m[3] for m in e['mats'])
    each = (('tailoring-finder-BUILTIN', finder), ('profession-leveling-DATA', leveling), ('vendor-flips-DATA', flips), ('enchants-D', enchants))
    for nm, fn in each:
        n = len(bad); f, (h, D, t) = js(nm); fn(D)
        if len(bad) > n: out[f] = h + dump(D) + t
    if write:
        put(out)
        for p, fn in zip(('tailoring-finder', 'profession-leveling', 'vendor-flips', 'enchant-priority'), (e[1] for e in each)):   # the page makers' own data
            p = os.path.join(SRC, p, 'data.json')
            if os.path.exists(p):
                d = read(p); n = len(bad); fn(d); k = len(bad) - n; del bad[n:]
                if k: open(p, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':'))); print('project: %s, %d' % (p, k))
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv: k = sys.argv.index('--table'); table(*sys.argv[k + 1:k + 4])
    check = '--check' in sys.argv; bad = main(not check); print('\n'.join(b[:220] for b in bad[:60])); print(len(bad), 'places', 'have other materials than the game' if check else 'put right')
    if check: sys.exit(1 if bad else 0)
