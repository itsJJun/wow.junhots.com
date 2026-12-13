#!/usr/bin/env python3
"""World rares' own gear in Gear upgrades' item data (board 13 Dec: 67 BoP pieces that 61 rares drop had no stats anywhere).

Own-items (<SRC>/own-items/build_items.py) now gives every piece a world rare drops a source of its own:
  {'t': 'r', 'npc': name, 'id': npc id, 'z': area id, 'zk': the Rares page's zone key, 'lv': [min, max], 'el': 1 rare elite}
(read from public/rares/data/rares.json, scripts/rares.py). A full Gear rebuild carries them; this script copies them into the
gear file the page uses now, without one: pieces it lacks come in whole (stats from the game files and hotfix cache, the same
rules as every other item), pieces it has get the rare as one more source. Re-running it changes nothing.

Writes public/data/gear-<hash>.bin and points public/gear-upgrades/index.html at it. Then run scripts/db_pages.py
(item pages read the gear file for stats) and scripts/rares.py (the Rares page's "upgrade for you" fields).
Run: python3 scripts/gear_rares.py
"""
import gzip, hashlib, json, os, re

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
PAGE = os.path.join(PUB, 'gear-upgrades/index.html')
GDB = re.compile(r'data-src="/data/(gear-[0-9a-f]+\.bin)"')


def main():
    page = open(PAGE, encoding='utf-8').read()
    old = GDB.search(page).group(1)
    db = json.loads(gzip.decompress(open(os.path.join(PUB, 'data', old), 'rb').read()))
    own = json.load(open(os.path.join(SRC, 'own-items/own_items.json'), encoding='utf-8'))
    have = {x['i']: x for x in db['items']}
    added = sourced = 0
    for x in own['items']:
        rs = [s for s in x['src'] if s['t'] == 'r']
        if not rs: continue
        for s in rs: db['zones'].setdefault(str(s['z']), own['zones'].get(str(s['z']), ''))
        g = have.get(x['i'])
        if g is None:
            db['items'].append(x); have[x['i']] = x; added += 1
            continue
        known = {(s.get('t'), s.get('id')) for s in g['src']}
        new = [s for s in rs if ('r', s['id']) not in known]
        if new: g['src'] += new; sourced += 1
    if not added and not sourced:
        print('gear_rares: %s already has every rare drop' % old); return
    db['meta']['n'] = len(db['items'])
    raw = gzip.compress(json.dumps(db, separators=(',', ':')).encode(), 9, mtime=0)   # (as scripts/own-weights/apply.py packs it)
    name = 'gear-%s.bin' % hashlib.sha1(raw).hexdigest()[:14]
    open(os.path.join(PUB, 'data', name), 'wb').write(raw)
    open(PAGE, 'w', encoding='utf-8').write(page.replace(old, name))
    print('gear_rares: %d pieces added, %d more with a rare source -> %s' % (added, sourced, name))


if __name__ == '__main__':
    main()
