#!/usr/bin/env python3
"""Put changed item rows (Blizzard's hotfixes, a new build) into the gear file the Gear upgrades page loads.

  python3 scripts/gear_rows.py rows.json      # {"rows": [{i, n, q, v, c, s, l, r, src, st, w, ...}]}: the gear file's own row shape
                                              # "drop": [ids] takes items out (season items Forever has not)
A row replaces the item of that id; a new id goes in by its place. Then: python3 scripts/best_gear.py, scripts/jjgear/build_gear.py and
build_best.py, scripts/check_guide_gear.py --fix (README "Item rows")."""
import gzip, hashlib, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PAGE = os.path.join(REPO, 'public/gear-upgrades/index.html')


def main(src):
    page = open(PAGE, encoding='utf-8').read(); m = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', page)
    db = json.loads(gzip.decompress(open(os.path.join(REPO, 'public/data', m.group(1)), 'rb').read()))
    at = {x['i']: n for n, x in enumerate(db['items'])}; new = old = 0
    todo = json.load(open(src)); drop = set(todo.get('drop') or [])
    for r in todo.get('rows') or []:
        if r['i'] in at: db['items'][at[r['i']]] = r; old += 1
        else: db['items'].append(r); new += 1
    was = len(db['items']); db['items'] = [x for x in db['items'] if x['i'] not in drop]
    raw = gzip.compress(json.dumps(db, separators=(',', ':')).encode(), 9, mtime=0)
    name = 'gear-%s.bin' % hashlib.sha1(raw).hexdigest()[:14]
    open(os.path.join(REPO, 'public/data', name), 'wb').write(raw)
    open(PAGE, 'w', encoding='utf-8').write(page.replace(m.group(1), name))
    print('%d rows changed, %d new, %d taken out: %s -> %s' % (old, new, was - len(db['items']), m.group(1), name))


if __name__ == '__main__': main(sys.argv[1])
