"""What vendors sell for gold, and which side can buy it there: public/data/vendor-sold.json {"<item id>": [price in copper, "A"|"H"|"AH"]}.
Flips and deals (and scripts/deals.py, which keeps its score) never call something a deal when a vendor of your side sells it for less than its
usual price: the usual price is no guide then (22 Dec, board). Made from the item pages' data (public/item/data/i00.json ...).
python3 scripts/vendor_sold.py [--check]"""
import glob, json, os, sys
PUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public'); OUT = os.path.join(PUB, 'data', 'vendor-sold.json')

def build():
    out = {}
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        for i, x in json.load(open(f, encoding='utf-8')).items():
            s = x.get('src') or {}; v = s.get('v')
            if not v or not x.get('buy'): continue
            side = ''.join(sorted(set(''.join(r[5] or 'AH' for r in v))))
            one = x['buy'] / x.get('bs', 1)   # for one (vials are sold by the 5)
            out[i] = [int(one) if one == int(one) else round(one, 2), 'AH' if (s.get('vn') or 0) > len(v) else side]   # more vendors than the page lists: either side
    return json.dumps(dict(sorted(out.items(), key=lambda e: int(e[0]))), separators=(',', ':'))

if __name__ == '__main__':
    t = build()
    if '--check' in sys.argv:
        old = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
        print('up to date' if old == t else 'public/data/vendor-sold.json is old: python3 scripts/vendor_sold.py'); sys.exit(old != t)
    open(OUT, 'w', encoding='utf-8').write(t); print(len(json.loads(t)), 'items,', len(t), 'bytes')
