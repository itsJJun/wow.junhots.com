#!/usr/bin/env python3
"""What a vendor asks for a piece of gear: the game's own rule, on the item pages, in the gear file (Gear upgrades, jj Gear) and in g.json.

  python3 scripts/vendor_ask.py                    # puts it everywhere
  python3 scripts/vendor_ask.py --check            # changes nothing, lists what is wrong and exits 1 (site-checks)
  python3 scripts/vendor_ask.py --table <folder>   # a new build (own-items/1.60.1.71619): writes scripts/data/vendor-ask.json again

24 Dec: 80 pieces said another price than the vendor asks (Darkspear Voodoo Seal 3g 45s, he asks 7g 5s). Without the mark "price set by hand" the item
table's BuyPrice does not count, as with what a vendor pays (vendor_changes.py): the game works it out from item level, quality and slot.
Proof, scripts/data/vendor-ask-seen.json: prices players saw in a vendor's window, on Wowhead's item pages: {id: [[copper seen, ...], name]}. He asks
5, 10, 15 or 20% less with a standing, and every one is the rule's price with such a discount, to the copper; none fits the item table.
scripts/data/vendor-coin.json: who takes no gold (Pix Xizzix: Tarnished Undermine Reals); x['cu'] = [how many, coin's item id, its name], no x['buy'].
scripts/data/vendor-favor.json: the 14 sellers of the two trade hubs take Merchant's Favor for their recipes (food, spices and wood are for gold: others sell
those too): x['cu'] = [how many (0 = not known), 0, "Merchant's Favor", standing 0 none | 1 Friendly | 2 Honored]. A recipe page's how.buy / how.cu are its item's."""
import csv, gzip, hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import best_gear
from recipe_skill import PUB, dump, read
from vendor_buy import pages
TABLE = os.path.join(HERE, 'data/vendor-ask.json'); COIN = os.path.join(HERE, 'data/vendor-coin.json'); SEEN = os.path.join(HERE, 'data/vendor-ask-seen.json'); FAVOR = os.path.join(HERE, 'data/vendor-favor.json')


def table(folder):
    import vendor_changes as V
    R, kind, tab = V.tables(folder); T = {}
    for f in pages('item/data/i[0-9][0-9].json'):
        for i, x in read(f).items():
            if i in R and i in kind and int(R[i]['BuyPrice']) and x['c'] in (2, 4) and x.get('buy'):
                v = V.ask(R[i], kind[i], tab)
                if v: T[i] = round(v, 2)
    ids = sorted(T, key=int); rows = [','.join('"%s":%s' % (i, T[i]) for i in ids[k:k + 12]) for k in range(0, len(ids), 12)]
    open(TABLE, 'w', encoding='utf-8').write('{\n' + ',\n'.join(rows) + '\n}\n'); print(len(T), 'pieces of gear a vendor sells')


def main(write):
    T, C, F, bad = read(TABLE), read(COIN), read(FAVOR), []; P = {}
    for n in F['who']: C[n] = {'coin': F['coin'], 'n': F['n'], 'favor': 1}
    for i, (l, n) in read(SEEN).items():   # the rule against what players saw at the vendor
        for v in l:
            if i not in T or not any(abs(T[i] * d - v) < 1 for d in (1, .95, .9, .85, .8)): bad.append('%s was seen for %sc, the rule says %s' % (n, v, T.get(i)))
    if bad: print('\n'.join(bad)); print('the rule does not fit what was seen'); return bad
    for f in pages('item/data/i[0-9][0-9].json'):
        d, n = read(f), len(bad)
        for i, x in d.items():
            v = {r[1] for r in (x.get('src') or {}).get('v') or []}
            if v and all(n in C for n in v):   # no gold
                c = C[min(v)]; cu = [c['n'][i], *c['coin']] if i in c.get('n', {}) else None
                if c.get('favor'): a = c['n'].get(i, [0, 0]); cu = [a[0], *c['coin'], a[1]]
                if x.get('buy') or x.get('cu') != cu:
                    bad.append('item page: %s says a price in gold, %s takes %s' % (x['n'], min(v), cu or 'tokens')); x.pop('buy', None); x.pop('cu', None)
                    if cu: x['cu'] = cu
            if i in T and x.get('buy') and x['buy'] != int(T[i]): bad.append('item page: %s says %sc, a vendor asks %sc' % (x['n'], x['buy'], int(T[i]))); x['buy'] = int(T[i])
            if x['c'] == 9: P[i] = x.get('buy'), x.get('cu')
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(dump(d))
    for f in pages('recipe/data/r[0-9][0-9].json'):
        d, n = read(f), len(bad)
        for x in d.values():
            h = x.get('how') or {}; i = str((h.get('it') or [0])[0])
            if not h.get('v') or i not in P or (h.get('buy'), h.get('cu')) == P[i]: continue
            bad.append('recipe page: %s: %s, its recipe item: %s' % (x['n'], h.get('cu') or h.get('buy'), P[i][1] or P[i][0]))
            for k, v in zip(('buy', 'cu'), P[i]):
                h.pop(k, None)
                if v: h[k] = v
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(dump(d))
    page = os.path.join(PUB, 'gear-upgrades/index.html'); G, n = best_gear.gear_db(), len(bad)
    for g in G['items']:
        for s in g['src']:
            t = T.get(str(g['i']))
            if s['t'] == 'v' and s.get('p') and t and s['p'] != int(t): bad.append('gear file: %s says %sc, a vendor asks %sc' % (g['n'], s['p'], int(t))); s['p'] = int(t)
    if write and len(bad) > n:
        s = open(page, encoding='utf-8').read(); old = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', s).group(1)
        raw = gzip.compress(json.dumps(G, separators=(',', ':')).encode(), 9, mtime=0); new = 'gear-%s.bin' % hashlib.sha1(raw).hexdigest()[:14]
        open(os.path.join(PUB, 'data', new), 'wb').write(raw); open(page, 'w', encoding='utf-8').write(s.replace(old, new)); os.remove(os.path.join(PUB, 'data', old))
        best_gear.write(G); print(old, '->', new)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv: table(sys.argv[sys.argv.index('--table') + 1]); sys.exit()
    check = '--check' in sys.argv; b = main(not check)
    if b and check: print('\n'.join(b[:8]))
    print(len(b), 'asking prices are wrong' if check else 'asking prices put right'); sys.exit(1 if b and check else 0)
