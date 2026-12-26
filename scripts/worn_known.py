#!/usr/bin/env python3
"""Everything 5 or more players wear has to be known to the gear file (Gear upgrades, Best gear and jj Gear score from it).

26 Dec: Signet of the Zhevra (9 wearers), Masterwork Crimson Hammer (7) and Verek's Loyal Wraps (7) had an item page but no list named
them, and nothing said so. This does: scripts/data/worn-items.json holds what the counted characters wear, and "but" says why a piece may be
missing (raid loot is on the Dungeons page only; PvP gear has its own lists).

  python3 scripts/worn_known.py                      # the check (site-checks): exits 1 and names every piece nobody decided about
  python3 scripts/worn_known.py --from worn-gear.json [--raid raid-loot.json]   # a new count: takes its items in, then checks
Ammo, shirts, tabards, bags and white or grey pieces need no reason: the item pages say what they are."""
import collections, glob, json, os, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); F = os.path.join(REPO, 'scripts/data/worn-items.json')
LEAST, PLAIN = 5, (4, 18, 19, 24)   # (shirt, bag, tabard, ammo)


def pages():
    out = {}
    for f in glob.glob(os.path.join(REPO, 'public/item/data/i[0-9][0-9].json')): out.update(json.load(open(f, encoding='utf-8')))
    return out


def unknown(d, gear, pg):
    """-> [(wearers, id, name)] of the worn pieces that are in no list and that nobody decided about."""
    ok = {i for ids in d['but'].values() for i in ids}; out = []
    for k, n in d['items'].items():
        x = pg.get(k) or {}
        if n < LEAST or int(k) in gear or int(k) in ok or x and (x.get('inv') in PLAIN or x.get('q', 0) < 2): continue
        out.append((n, int(k), x.get('n') or '(no item page)'))
    return sorted(out, reverse=True)


def main(a):
    import best_gear
    gear = {x['i'] for x in best_gear.gear_db()['items']}; pg = pages(); d = json.load(open(F, encoding='utf-8')) if os.path.exists(F) else {'but': {}}
    if '--from' in a:
        w = json.load(open(a[a.index('--from') + 1], encoding='utf-8')); c = collections.Counter()
        for r in w['rows']:
            for l in r['items'].values():
                for x in l: c[x[0]] += x[1]
        d.update(at=w['at'], n=w['n'], items={str(i): n for i, n in sorted(c.items()) if n >= LEAST})
        raid = {int(i) for v in json.load(open(a[a.index('--raid') + 1], encoding='utf-8')).values() for i in v['items']} if '--raid' in a else set()
        for why, has in (('raid loot: on the Dungeons page only', lambda i: i in raid), ('PvP gear: its own lists', lambda i: (pg.get(str(i)) or {}).get('n', '').startswith('Premier '))):
            d['but'][why] = sorted(set(d['but'].get(why) or []) | {i for i in map(int, d['items']) if i not in gear and has(i)})
        json.dump(d, open(F, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); open(F, 'a').write('\n')
    bad = unknown(d, gear, pg)
    old = [i for ids in d['but'].values() for i in ids if i in gear]   # (a reason for a piece the lists do have by now: out with it)
    for n, i, name in bad: print('worn by %d, in no list: %d %s' % (n, i, name))
    if old: print('has a reason to be missing but is in the gear file:', old)
    print('%d items worn by %d or more of %d players (%s): %d unknown' % (sum(n >= LEAST for n in d['items'].values()), LEAST, d['n'], d['at'], len(bad)))
    return 1 if bad or old or len(d['items']) < 1000 else 0


if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
