#!/usr/bin/env python3
"""Quest pages: an item the quest data has no source for, while the item's own page knows it (23 Dec: "Source not in our data"
under Runecloth). Sets "it" on that objective in public/quest/data/q*.json: 1 = its page says where, 2 = and it can be traded,
3 = the quest's own objective says how you get it, the page shows it (SAYS, read one by one), or ["Warsong Gulch", f | w | l] = a battleground gives it.
Run after quest_pages.py and db_pages.py: python3 scripts/quest_item_source.py [--check]"""
import glob, json, os, sys

SAYS = {'76160', '76240', '94497', '94499', '94500', '1016', '81733', '81734', '81735', '3638', '3640', '3642', '5051', '93830', '6022', '4729', '5526',
        '95926', '8201', '7361', '8620'}   # "Fill the Empty Red Waterskin at Stonewatch Falls", "Use the Mortar and Pestle to grind the Living Rot into ..."
PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')


def main():
    check, old, n = '--check' in sys.argv, 0, 0
    items = json.load(open(PUB + '/item/data/index.json', encoding='utf-8'))['i']
    bg = {}
    for f in glob.glob(PUB + '/item/data/i[0-9]*.json'):
        for i, x in json.load(open(f, encoding='utf-8')).items():
            if (x.get('src') or {}).get('bg'): bg[int(i)] = x['src']['bg']
    for f in sorted(glob.glob(PUB + '/quest/data/q[0-9]*.json')):
        d, ch = json.load(open(f, encoding='utf-8')), False
        for qi, q in d.items():
            for o in q.get('o', []):
                fl = (items.get(str(o.get('id'))) or [0] * 9)[8] if o.get('k') == 'i' and not o.get('src') else 0
                it = 0 if not fl & 383 or any(o.get(k) for k in ('g', 'gv', 'fq', 'inn', 'mk', 'bu')) else 2 if fl & 128 else bg.get(o['id'], 1)
                if not it and qi in SAYS and o.get('k') == 'i' and q.get('ot') and not o.get('src') and not any(o.get(k) for k in ('g', 'gv', 'fq', 'inn', 'mk', 'bu')): it = 3
                n += bool(it)
                if o.get('it', 0) != it:
                    ch = True; old += 1
                    if it: o['it'] = it
                    else: del o['it']
        if ch and not check: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('%d objectives whose item page knows the source, %d %s' % (n, old, 'out of date' if check else 'changed'))
    if check and old: sys.exit('run python3 scripts/quest_item_source.py')


if __name__ == '__main__':
    main()
