#!/usr/bin/env python3
"""Forever's own recipes whose page was missing (24 Dec): the Formulas of the Frozen, Molten and Dormant Heart of the Mountain drop from
three bosses of Blackrock Spire, and nothing on the site said what they make or what it takes. db_pages.py adds a craft of the game
files only when the auction house has seen what it makes; what binds when picked up is never there.

  python3 scripts/new_recipes.py [--check]    # db_pages.py takes the crafts of BOUND too; recipe_mats.py after it ("Used in")

BOUND: {recipe spell: the item that teaches it}, only where our own drop data knows somebody who has that item.
What it takes: scripts/data/recipe-mats.json, from the game's own table. Skill and colors: SKILL, from SkillLineAbility and the Formula."""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import recipe_source, recipe_mats as RM
PUB = RM.PUB
BOUND = {1249107: 249519, 1249112: 249520, 1249114: 249521}
SKILL = {1249107: [265, [285, 305, 325]], 1249112: [265, [285, 305, 325]], 1249114: [265, [285, 305, 325]]}
PLACE = {1249107: ('enchanting', 'Curios'), 1249112: ('enchanting', 'Curios'), 1249114: ('enchanting', 'Curios')}


def main(write):
    bad, out = [], {}
    sh = lambda kind, i: os.path.join(PUB, '%s/data/%s%02d.json' % (kind, kind[0], int(i) % 100))
    def get(f):
        if f not in out: out[f] = RM.read(f)
        return out[f]
    item = lambda i: get(sh('item', i))[str(i)]
    card = lambda i: (lambda x: [int(i), x['n'], x['q'], x['ic']])(item(i))
    T = RM.read(RM.LIST); ix = os.path.join(PUB, 'recipe/data/index.json'); im = os.path.join(PUB, 'item/data/index.json')
    price = {a[0]: a[5] for f in RM.pages() for x in get(f).values() for a in x['r']}
    for sp, pid in BOUND.items():
        P = item(pid); of = next(i for i, v in get(im)['i'].items() if P['n'].split(': ')[1] == v[0]); M = item(of)
        l, sk = SKILL[sp]; p, cat = PLACE[sp]; link = [sp, M['n'], p, l, M['sl']]
        x = {'id': sp, 'n': M['n'], 'sl': M['sl'], 'p': p, 'cat': cat, 'l': l, 'sk': sk,
             'r': [card(a) + [c, price.get(a, 0)] for a, c in T['mats'][str(sp)]], 'ic': M['ic'], 'it': card(of) + [T['made'].get(str(sp), 1)], 'tt': M['tt']}
        if M.get('sell'): x['isell'] = M['sell']
        if M.get('bd') in (1, 4): x['ibop'] = 1
        x['new'] = 1
        x['how'] = {'t': 'item', 'it': card(pid), **{k: P['src'][k] for k in ('v', 'vn', 'd', 'dn', 'q', 'b', 'o', 'ct') if k in P.get('src', {})}}
        if P.get('bd') == 1: x['how']['bop'] = 1
        row = [x['n'], p, l, x['ic'], x['it'][2], recipe_source.bits(x['how']), cat, x['sl'], int(of), x['it'][4], [[a[0], a[4], a[5]] for a in x['r']], 0, sk]
        R, I, N = get(sh('recipe', sp)), get(ix), get(im)
        if R.get(str(sp)) != x: bad.append('recipe page: %s' % x['n']); R[str(sp)] = x
        if I['r'].get(str(sp)) != row: bad.append('Recipes list: %s' % x['n']); I['r'][str(sp)] = row
        if (M.get('src') or {}).get('c') != [link]: bad.append('item page: %s, how it is made' % M['n']); M.setdefault('src', {})['c'] = [link]
        if (P.get('use') or {}).get('t') != link: bad.append('item page: %s, what it teaches' % P['n']); P.setdefault('use', {})['t'] = link
        if not N['i'][of][8] & 4: bad.append('Items list: %s is made' % M['n']); N['i'][of][8] |= 4
    for b in bad: print(b)
    if write and bad:
        for f, d in out.items():
            t = RM.dump(d)
            if t != open(f, encoding='utf-8').read(): open(f, 'w', encoding='utf-8').write(t)
    print('%s recipes without a page: %d things' % ('put right:' if write else 'checked:', len(bad)))
    return len(bad)


if __name__ == '__main__': sys.exit(1 if main('--check' not in sys.argv) and '--check' in sys.argv else 0)
