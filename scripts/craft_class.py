#!/usr/bin/env python3
"""What kind of item each craft makes, for Craft finder's "Time to sell" (site.js wsSellTime): weapons and armor, and single things
(bags, recipes, odds and ends); all else stacks. Ids are written as gaps in base 36 between the craft-class marks of the page.

  python3 scripts/craft_class.py          write it again after new recipes
  python3 scripts/craft_class.py --check  is it up to date?"""
import glob, json, re, sys

PAGE = 'public/tailoring-finder/index.html'
KIND = {2: 'g', 4: 'g', 1: 'o', 9: 'o', 15: 'o'}


def b36(n):
    s = ''
    while n:
        n, r = divmod(n, 36)
        s = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + s
    return s or '0'


def main():
    page = open(PAGE, encoding='utf-8').read()
    src = open('public/' + re.search(r'src="/(data/tailoring-finder-BUILTIN-\w+\.js)"', page).group(1), encoding='utf-8').read()
    recipes = json.loads(src[src.index('{'):src.rindex('}') + 1])['recipes']
    items = json.load(open('public/item/data/index.json', encoding='utf-8'))['i']
    out = {'g': set(), 'o': set()}
    for r in recipes:
        it = items.get(str(r['id']))
        if it and it[5] in KIND:
            out[KIND[it[5]]].add(int(r['id']))
    gaps = {}
    for k, ids in out.items():
        last, g = 0, []
        for i in sorted(ids):
            g.append(b36(i - last)); last = i
        gaps[k] = ' '.join(g)
    line = '/*craft-class*/' + json.dumps(gaps, separators=(',', ':')) + '/*end*/'
    new, n = re.subn(r'/\*craft-class\*/.*?/\*end\*/', lambda m: line, page)
    assert n == 1, 'the craft-class marks are missing in ' + PAGE
    if '--check' in sys.argv:
        print('up to date' if new == page else 'OUT OF DATE: run scripts/craft_class.py'); sys.exit(new != page)
    open(PAGE, 'w', encoding='utf-8').write(new)
    print('%d weapons and armor, %d single things of %d crafts' % (len(out['g']), len(out['o']), len(recipes)))


main()
