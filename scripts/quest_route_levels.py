#!/usr/bin/env python3
"""The "On the route at level N" line of every quest page, kept in step with the Level route.

The quest pages (public/quest/data, made by quest_pages.py) say at what level our routes take a quest, on how many of
them, and the quest list marks the quests on our route. A route update never touched them, so they fell behind.
This reads the same thing from the routes as they are (public/level-route/data/routes, no -opt files) and writes only
those fields: quest record rt = [median level you pick it up at, routes that have it, routes], index row kinds + 32.
The item pages (public/item/data, made by db_pages.py) say the same of the quest that gives the item: the last number
of each "src.q" row is that level (0 = not on a route), and rt = the earliest of those quests.

  python3 scripts/quest_route_levels.py            write them (run it after every route data change)
  python3 scripts/quest_route_levels.py --check    exit 1 when a page and the routes disagree (Site checks runs this)
"""
import collections, glob, json, os, statistics, sys
PUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
QD, RD = os.path.join(PUB, 'quest/data'), os.path.join(PUB, 'level-route/data/routes')
ON_ROUTE = 32


def route_levels():
    at, n = collections.defaultdict(list), 0
    for p in sorted(glob.glob(os.path.join(RD, '*.json'))):
        if p.endswith('-opt.json'): continue
        n += 1; seen = set()
        for s in json.load(open(p, encoding='utf-8')).get('steps', []):
            if s.get('t') == 'accept' and s.get('q') and s['q'] not in seen:
                seen.add(s['q']); at[s['q']].append(s.get('lv') or 0)
    return {q: [round(statistics.median(v), 1), len(v), n] for q, v in at.items()}


def put(r, rt):
    """r with rt set or gone, its other fields in their order (rt sits right before sl, where quest_pages.py puts it)"""
    o = {}
    for k, v in r.items():
        if k == 'rt': continue
        if k == 'sl' and rt: o['rt'] = rt
        o[k] = v
    if rt and 'rt' not in o: o['rt'] = rt
    return o


def main(check):
    want, wrong = route_levels(), []
    files = sorted(glob.glob(os.path.join(QD, 'q[0-9]*.json')))
    if not files or not want: sys.exit('quest route levels: no quest pages or no routes found')
    idx_p = os.path.join(QD, 'index.json'); idx = json.load(open(idx_p, encoding='utf-8')); pages = 0
    def save(p, d):
        with open(p, 'w', encoding='utf-8') as f: json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    for p in files:
        d = json.load(open(p, encoding='utf-8')); touched = False
        for k, r in d.items():
            pages += 1; rt = want.get(int(k))
            if r.get('rt') != rt:
                wrong.append('%s %s: the page says %s, the routes say %s' % (k, r.get('n'), r.get('rt'), rt)); d[k] = put(r, rt); touched = True
            row = idx['q'].get(k)
            if row and bool(row[6] & ON_ROUTE) != bool(rt):
                wrong.append('%s %s: the quest list %s' % (k, r.get('n'), 'misses the route mark' if rt else 'marks it on the route, no route has it'))
                row[6] = row[6] & ~ON_ROUTE | (ON_ROUTE if rt else 0)
        if touched and not check: save(p, d)
    if wrong and not check: save(idx_p, idx)
    items = 0
    for p in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9]*.json'))):
        d = json.load(open(p, encoding='utf-8')); touched = False
        for k, x in d.items():
            qs = (x.get('src') or {}).get('q') if isinstance(x, dict) else None
            if not qs: continue
            items += 1; new = [r[:6] + [round(want[r[0]][0]) if r[0] in want else 0] for r in qs]
            on = sorted((r for r in new if r[6]), key=lambda r: r[6]); rt = on[0][:3] + [on[0][6]] if on else None
            if new == qs and x.get('rt') == rt: continue
            wrong.append('item %s: the page says %s, the routes say %s' % (k, x.get('rt'), rt)); touched = True; x['src']['q'] = new
            if rt: x['rt'] = rt
            else: x.pop('rt', None)
        if touched and not check: save(p, d)
    print('quest pages %d, items from quests %d, on a route %d, %s %d' % (pages, items, sum(1 for q in want), 'out of step' if check else 'set', len(wrong)))
    if check and wrong:
        print('\n'.join(wrong[:20])); print('FAIL: run python3 scripts/quest_route_levels.py and commit public/quest/data and public/item/data'); return 1
    return 0


if __name__ == '__main__':
    sys.exit(main('--check' in sys.argv[1:]))
