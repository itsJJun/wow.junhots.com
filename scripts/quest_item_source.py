#!/usr/bin/env python3
"""Quest pages: an item the quest data has no source for, while the item's own page knows it (23 Dec: "Source not in our data"
under Runecloth). Sets "it" on that objective in public/quest/data/q*.json: 1 = its page says where, 2 = and it can be traded,
"how" = in the quest's own words how you get it (data/quest-how.json, read one by one),
3 = the quest's own objective says how you get it, the page shows it (SAYS, read one by one), or ["Warsong Gulch", f | w | l] = a battleground gives it.
The other way round (28 Dec): 37 things for a quest whose own page said "We don't know a source" while the quest says how you come by them
(Electropellers: "Fish them out of a lake or stream in Darkshore"). src.qh = [quest id, its name, its address words, what it says].
Run after quest_pages.py and db_pages.py: python3 scripts/quest_item_source.py [--check]"""
import glob, json, os, sys

SAYS = {'76160', '76240', '94497', '94499', '94500', '1016', '81733', '81734', '81735', '3638', '3640', '3642', '5051', '93830', '6022', '4729', '5526',
        '95926', '8201', '7361', '8620'}   # "Fill the Empty Red Waterskin at Stonewatch Falls", "Use the Mortar and Pestle to grind the Living Rot into ..."
PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')


def told(check):
    """the items only a quest tells the way to: puts src.qh on their pages"""
    HOW = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data/quest-how.json'), encoding='utf-8')); says, told.bad = {}, []
    for f in sorted(glob.glob(PUB + '/quest/data/q[0-9]*.json')):
        for qi, q in json.load(open(f, encoding='utf-8')).items():
            for o in q.get('o', []):
                i = str(o.get('id')); t = (HOW.get(qi) or {}).get(i) or (qi in SAYS and not o.get('src') and not any(o.get(k) for k in ('g', 'gv', 'fq', 'inn', 'mk', 'bu')) and q.get('ot'))
                if o.get('k') == 'i' and t: says.setdefault(i, [q['id'], q['n'], q['sl'], t])
    ip = PUB + '/item/data/index.json'; ix = json.load(open(ip, encoding='utf-8')); out = []
    for f in sorted(glob.glob(PUB + '/item/data/i[0-9]*.json')):
        d = json.load(open(f, encoding='utf-8')); n = len(told.bad)
        for i, x in d.items():
            s = x.get('src') or {}; w = says.get(i) if not set(s) - {'qh'} else None
            if w: out.append(i)
            if s.get('qh') == w and (not w or ix['i'][i][8] & 64): continue
            told.bad.append(i); s = {k: v for k, v in s.items() if k != 'qh'} | ({'qh': w} if w else {}); ix['i'][i][8] = ix['i'][i][8] | 64 if w else ix['i'][i][8]
            if s: x['src'] = s
            else: x.pop('src', None)
        if len(told.bad) > n and not check: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    if told.bad and not check: json.dump(ix, open(ip, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return out


def main():
    check, old, n = '--check' in sys.argv, 0, 0
    items = json.load(open(PUB + '/item/data/index.json', encoding='utf-8'))['i']
    want = {(qi, o['id']): o['c'] for f in glob.glob(PUB + '/quest/data/q[0-9]*.json') for qi, q in json.load(open(f, encoding='utf-8')).items() for o in q.get('o', []) if o.get('k') == 'i' and o.get('c')}
    bg = {}; HOW = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data/quest-how.json'), encoding='utf-8'))
    for f in glob.glob(PUB + '/item/data/i[0-9]*.json'):
        d, ch = json.load(open(f, encoding='utf-8')), False
        for i, x in d.items():
            if (x.get('src') or {}).get('bg'): bg[int(i)] = x['src']['bg']
            for e in (x.get('use') or {}).get('q') or []:   # "needed for Jarl Needs Eyes, 20": as many as the quest says
                c = want.get((str(e[0]), int(i)))
                if c and (e[4] or 1) != c: e[4] = c; ch = True; old += 1
        if ch and not check: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    said = {str(i) for i in told(check)}; old += len(told.bad)
    for f in sorted(glob.glob(PUB + '/quest/data/q[0-9]*.json')):
        d, ch = json.load(open(f, encoding='utf-8')), False
        for qi, q in d.items():
            for o in q.get('o', []):
                fl = (items.get(str(o.get('id'))) or [0] * 9)[8] if o.get('k') == 'i' and not o.get('src') and str(o.get('id')) not in said else 0
                it = 0 if not fl & 383 or any(o.get(k) for k in ('g', 'gv', 'fq', 'inn', 'mk', 'bu')) else 2 if fl & 128 else bg.get(o['id'], 1)
                if not it and qi in SAYS and o.get('k') == 'i' and q.get('ot') and not o.get('src') and not any(o.get(k) for k in ('g', 'gv', 'fq', 'inn', 'mk', 'bu')): it = 3
                n += bool(it); how = (HOW.get(qi) or {}).get(str(o.get('id')))
                if o.get('how') != how:
                    ch = True; old += 1; o.pop('how', None)
                    if how: o['how'] = how
                if o.get('it', 0) != it:
                    ch = True; old += 1
                    if it: o['it'] = it
                    else: del o['it']
        if ch and not check: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('%d objectives whose item page knows the source, %d %s' % (n, old, 'out of date' if check else 'changed'))
    if check and old: sys.exit('run python3 scripts/quest_item_source.py')


if __name__ == '__main__':
    main()
