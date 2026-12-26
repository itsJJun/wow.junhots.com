#!/usr/bin/env python3
"""Put changed item rows (Blizzard's hotfixes, a new build) into the gear file the Gear upgrades page loads.

  python3 scripts/gear_rows.py rows.json      # {"rows": [{i, n, q, v, c, s, l, r, src, st, w, ...}]}: the gear file's own row shape
                                              # "drop": [ids] takes items out (season items Forever has not); "fac": {id: name}
A row replaces the item of that id; a new id goes in by its place. Then: python3 scripts/best_gear.py, scripts/jjgear/build_gear.py and
build_best.py, scripts/check_guide_gear.py --fix (README "Item rows")."""
import gzip, hashlib, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PAGE = os.path.join(REPO, 'public/gear-upgrades/index.html')


def main(src):
    page = open(PAGE, encoding='utf-8').read(); m = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', page)
    db = json.loads(gzip.decompress(open(os.path.join(REPO, 'public/data', m.group(1)), 'rb').read()))
    at = {x['i']: n for n, x in enumerate(db['items'])}; new = old = 0
    todo = json.load(open(src)); drop = set(todo.get('drop') or [])
    db['fac'].update(todo.get('fac') or {})   # (a vendor's faction the file did not know: {id: name})
    for r in todo.get('rows') or []:
        if r['i'] in at: db['items'][at[r['i']]] = r; old += 1
        else: db['items'].append(r); new += 1
    was = len(db['items']); db['items'] = [x for x in db['items'] if x['i'] not in drop]
    raw = gzip.compress(json.dumps(db, separators=(',', ':')).encode(), 9, mtime=0)
    name = 'gear-%s.bin' % hashlib.sha1(raw).hexdigest()[:14]
    open(os.path.join(REPO, 'public/data', name), 'wb').write(raw)
    open(PAGE, 'w', encoding='utf-8').write(page.replace(m.group(1), name))
    print('%d rows changed, %d new, %d taken out: %s -> %s' % (old, new, was - len(db['items']), m.group(1), name))
    pages(db['items'])


def pages(items, check=False):
    """The item pages score with the same stats as the gear file (x['st'], x['w']); a page made without them gets its Armor line too.
    (23 Dec: three new quest rewards said nothing under "Upgrade for you?", five crafted epics were scored on their old stats)"""
    from recipe_skill import PUB, dump, read
    src = open(os.path.join(REPO, 'scripts/db_pages.py'), encoding='utf-8').read(); BITS = eval(re.search(r'^STATBITS = (\[.*?\)\])$', src, re.S | re.M).group(1))
    IX = os.path.join(PUB, 'item/data/index.json'); ix = read(IX); bits = lambda st: sum(1 << n for n, ks in enumerate(BITS) if any(st.get(k) for k in ks))
    by, behind = {x['i']: x for x in items}, []
    for n in range(100):
        f = os.path.join(PUB, 'item/data/i%02d.json' % n); d = read(f); ch = False
        for i, x in d.items():
            g = by.get(int(i))
            if not g or (g.get('st') or {}) == (x.get('st') or {}) and (g.get('w') or [])[:2] == (x.get('w') or []) and (i not in ix['i'] or ix['i'][i][10] == bits(g.get('st') or {})): continue
            if i in ix['i']: ix['i'][i][10] = bits(g.get('st') or {})   # (the Items list's stat filter)
            behind.append(int(i)); ch = True; x['st'] = g.get('st') or {}
            if g.get('w'): x['w'] = g['w'][:2]
            if x['st'].get('armor') and not any(re.match(r'[\d,]+ Armor$', str(t[0])) for t in x['tt']):
                x['tt'].insert(next(k for k, t in enumerate(x['tt']) if len(t) > 2 or k and t[1] == 'w' and not t[0].startswith('Binds')) + 1, ['{:,} Armor'.format(int(x['st']['armor'])), 'w'])
        if ch and not check: open(f, "w", encoding="utf-8").write(dump(d))
    if behind and not check: open(IX, 'w', encoding='utf-8').write(dump(ix))
    print('item pages: %d with other stats than the gear file%s %s' % (len(behind), '' if check else ', put right:', behind[:12] or ''))
    return behind


if __name__ == '__main__':
    if sys.argv[1] in ('--pages', '--check'):   # the item pages alone: put right, or only looked at (exits 1 when one is behind)
        m = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', open(PAGE, encoding='utf-8').read())
        b = pages(json.loads(gzip.decompress(open(os.path.join(REPO, 'public/data', m.group(1)), 'rb').read()))['items'], sys.argv[1] == '--check')
        sys.exit(1 if b and sys.argv[1] == '--check' else 0)
    main(sys.argv[1])
