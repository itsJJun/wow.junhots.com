#!/usr/bin/env python3
"""Who sells what a standing opens, where no file of ours named him (28 Dec): 48 recipes of the Nightclaw Druids, 16 rings of The Watchers,
three patterns of the Argent Dawn and two plans of Timbermaw Hold said "We don't know who sells it yet".

  python3 scripts/rep_sellers.py [--check]     # after new_items.py; db_pages.py calls main() on a rebuild. After it: recipe_source.py

Each seller is named by two or more: rankedboost.com's reward lists of all four factions; Warcraft Tavern (Vayn Moongaze's stock), theclick.gg and
metabot.gg (Nelanna Keeneye), metabot.gg (the Argent Dawn's quartermasters, Meilosh). A recipe costs four times what a vendor pays for it (the game's
own rule, and rankedboost's prices are that to the copper); the rings' prices are rankedboost's, metabot has the first four at the same.
Still open: Cenarion Circle's 12 new patterns (nobody says which of its five sells them) and Naxxramas' and Ahn'Qiraj's plans."""
import glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import recipe_source
from recipe_skill import PUB, dump, read
VAYN, NELANNA, MEILOSH = [254151, 'Vayn Moongaze', '10', 0, 'Zephras Isle', 'AH', 1, 0], [266861, 'Nelanna Keeneye', '60', 0, 'Winterspring', 'AH', 1, 0], [11557, 'Meilosh', '55', 0, 'Felwood', '', 1, 0]
DAWN = [[10856, 'Argent Quartermaster Hasana', '58', 0, 'Tirisfal Glades', 'AH', 1, 0], [10857, 'Argent Quartermaster Lightspark', '58', 0, 'Western Plaguelands', 'AH', 1, 0]]
RING = {'Friendly': 50000, 'Honored': 80000, 'Revered': 120000, 'Exalted': 200000}


def seller(i, x):
    """([vendors], price) or None"""
    rep = x.get('nr') or ['', '']
    if rep[0] == 'Nightclaw Druids' and x['c'] == 9: return [VAYN], x['sell'] * 4
    if rep[0] == 'The Watchers' and x['inv'] == 11: return [NELANNA], RING[rep[1]]
    if i in ('227895', '227896', '227897'): return DAWN, x['sell'] * 4
    if i in ('251469', '251470'): return [MEILOSH], x['sell'] * 4


def main(write):
    ip, rp = (os.path.join(PUB, p) for p in ('item/data/index.json', 'recipe/data/index.json')); ix, rx, bad = read(ip), read(rp), []
    rf = {f: read(f) for f in glob.glob(os.path.join(PUB, 'recipe/data/r[0-9]*.json'))}; teach = {}
    for d in rf.values():
        for r in d.values():
            if (r.get('how') or {}).get('it'): teach.setdefault(str(r['how']['it'][0]), []).append(r)
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9]*.json'))):
        d = read(f); n = len(bad)
        for i, x in d.items():
            s = seller(i, x)
            if not s: continue
            v = {'v': s[0], 'vn': len(s[0])}; how = [r for r in teach.get(i, []) if any(r['how'].get(k) != y for k, y in {**v, 'buy': s[1]}.items())]
            if (x.get('src') or {}).get('v') == s[0] and x.get('buy') == s[1] and ix['i'][i][8] & 8 and not how: continue
            bad.append(x['n']); x.setdefault('src', {}).update(v); x['buy'] = s[1]; ix['i'][i][8] |= 8
            for r in how: r['how'].update(v, buy=s[1]); rx['r'][str(r['id'])][5] = recipe_source.bits(r['how'])
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(dump(d))
    if write and bad:
        for f, d in rf.items(): open(f, 'w', encoding='utf-8').write(dump(d))
        open(ip, 'w', encoding='utf-8').write(dump(ix)); open(rp, 'w', encoding='utf-8').write(dump(rx))
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; bad = main(not check); print('what a standing opens:', len(bad), 'things without their seller' if check else 'things have their seller', bad[:5])
    if check and bad: sys.exit(1)
