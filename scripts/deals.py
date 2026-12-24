"""Keeps score of the deals on /vendor-flips/ (22 Dec, board): once a day it picks the same deals the page shows on US house 113 (the one
house whose sales are logged one by one, blizzard_prices.py LIFE_HOUSE), follows what those items really sell for in the next 3 days, and
counts how many made gold after the 5% cut. The history goes out with two more lines (site.js wsHist .deals):
  d,home,<made gold>,<of>    bought on your own auction house        d,bb,<made gold>,<of>    bought in Booty Bay
over the last 14 days. The page's words follow that count, and under 7 in 10 it hides the lists.
The rule's numbers are read from the page, so there is one place to change them; check-site.cjs `deals` checks both pick the same.
  python3 scripts/deals.py --pick history.txt prices.txt [from-prices.txt]     the picks for those files (the format of /api/blizh, /api/bliz)"""
import json, math, os, re, statistics, sys
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, '..', 'public')
KEEP, WAIT = 14, 3        # days of score, days a deal has to sell

def rule():
    s = re.search(r'const (CUT = [^;]+);', open(os.path.join(PUB, 'vendor-flips/index.html'), encoding='utf-8').read()).group(1)
    return {k: eval(v, {'__builtins__': {}}) for k, v in re.findall(r'([A-Z]+) = ([\d. *]+)', s)}

def names(): return set(json.load(open(os.path.join(PUB, 'item/data/index.json'), encoding='utf-8'))['i'])
def vendors(): return json.load(open(os.path.join(PUB, 'data/vendor-sold.json'), encoding='utf-8'))

def read_hist(t):
    """-> today, {item: [[day, lowest, usual, most listed, gone, ran out, tsm sold, market, historical, sale rate, average], ...]}"""
    L = t.split('\n'); today = (int(L[0][1:].split(',')[0]) - 1577836800) // 86400; out = {}
    num = lambda v: float(v) if v not in ('', None) else None
    for l in L[1:]:
        f = l.split(',')
        if f[0] == 'h': out[f[1]] = [(lambda x: [int(x[0])] + [num(v) for v in x[1:]] + [None] * (11 - len(x)))(d.split(':')) for d in f[2].split(';')]
    return today, out

def read_prices(t):
    items, ladder, sfx = {}, {}, set()
    for l in t.split('\n')[1:]:
        f = l.split(',')
        if f[0] == 'i': items[f[1]] = [int(f[2]), int(f[3])]
        elif f[0] == 'l': ladder[f[1]] = [tuple(map(int, x.split('x'))) for x in f[2:]]
        elif f[0] == 's': sfx.add(f[1])
    return items, ladder, sfx

def picks(hist, mine, frm=None, side='H', known=None, sold=None):
    """hist: read_hist(), mine/frm: read_prices() of your house and of the one to buy at -> [[item, pieces, cost in all, price it sells at], ...]"""
    from blizzard_prices import paid
    r = rule(); today, H = hist; A = mine[0]; away = frm is not None; src = frm or mine; known = known if known is not None else names(); sold = sold if sold is not None else vendors()
    first = min((d[0] for h in H.values() for d in h if d[4] is not None), default=None); full = today - first - 1 if first is not None else 0
    out = []
    for i, e in src[0].items():
        if i not in known or i in mine[2] or i in src[2]: continue
        h = H.get(i) or []; d = [x for x in h if today - 7 <= x[0] < today and x[2]]
        if len(d) < 3: continue
        u = sorted(x[2] for x in d); U = int(statistics.median(u)); v = sold.get(i)
        if v and side in v[1] and v[0] < U: continue
        if d[-1][2] < r['STEADY'] * U or sum(x[3] or 0 for x in d) < r['LISTED'] * len(d): continue
        t = next((x for x in reversed(h) if today - x[0] <= 3 and x[6] is not None), None)   # (site.js wsTsm)
        if not t: continue
        spd = t[6]
        if spd > 0 and full >= 3:
            g = sum(x[4] or 0 for x in h if first < x[0] < today); spd = min(spd, g / full if g > 0 else 0.05)
        if spd < r['SELLS'] or (t[9] is not None and t[9] / 1000 < 0.15): continue
        k = paid(U, [x[1] for x in d if x[1]], round(sum(x[4] or 0 for x in h if first < x[0] < today) / full * 10) / 10 if full > 0 else None)   # what people really pay (site.js wsWorth)
        R = min(U, A[i][0]) if away and i in A else U
        if k: R = min(R, int(U * k / 100 + 0.5))
        top, cap, n, cost = min(U * r['CHEAP'], u[0] * r['LOWEST'], R * r['CHEAP']), math.ceil(spd / 2), 0, 0
        for p, q in src[1].get(i) or [tuple(e)]:
            if p > top or n >= cap: break
            k = min(q, cap - n); n += k; cost += p * k
        gain = math.floor(R * r['CUT'] * n - cost)
        if n and gain >= r['EACH'] * n: out.append((gain, [i, n, cost, R]))
    out.sort(key=lambda x: -x[0])
    return [x[1] for x in out[:r['SHOW']]]

def middle(v):
    v = sorted(v); T = sum(n for _, n in v); c = 0
    for u, n in v:
        c += n
        if c * 2 >= T: return u

def keep(state, snap, log, hist_text, mine_text, bb_text):
    """one hourly run. state: {'open': [[day, 'home'|'bb', item, cost of one, [[price, units] sold since], hours followed], ...], 'done': {day: {'home': [made, of], 'bb': [...]}}, 'day': last picked}"""
    today = (snap - 1577836800) // 86400; s = state.setdefault('deals', {'open': [], 'done': {}, 'day': 0}); r = rule()
    rows = {}
    for _, i, n, u, how in log or []:
        if how in ('sold', 'part'): rows.setdefault(str(i), []).append([u, n])
    for o in s['open']:   # from the next day on, so the cheap ones themselves being bought don't count
        if o[0] < today <= o[0] + WAIT and log: o[4] += rows.get(o[2], []); o[5] += 1
    left = []
    for o in s['open']:
        if today - o[0] < WAIT + 1: left.append(o); continue
        if o[5] < WAIT * 16: continue   # too many hours missed (the job or Blizzard was down): says nothing
        e = s['done'].setdefault(o[0], {'home': [0, 0], 'bb': [0, 0]})[o[1]]; e[1] += 1; e[0] += bool(o[4]) and middle(o[4]) * r['CUT'] > o[3]
    s['open'] = left
    for d in [d for d in s['done'] if d <= today - KEEP - WAIT]: del s['done'][d]
    if s['day'] != today and (snap % 86400) // 3600 >= 18:   # once a day, at noon in the US
        H, M, B, known, sold = read_hist(hist_text), read_prices(mine_text), read_prices(bb_text) if bb_text else None, names(), vendors()
        for k, frm in (('home', None), ('bb', B)):
            if k == 'bb' and not B: continue
            s['open'] += [[today, k, i, cost / n, [], 0] for i, n, cost, _ in picks(H, M, frm, 'H', known, sold)]
        s['day'] = today
    return s

def lines(state):
    s = state.get('deals') or {}; out = ''
    for k in ('home', 'bb'):
        t = [e[k] for e in (s.get('done') or {}).values()]
        if sum(x[1] for x in t): out += 'd,%s,%d,%d\n' % (k, sum(x[0] for x in t), sum(x[1] for x in t))
    return out

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--pick']:
        f = [open(p, encoding='utf-8').read() for p in a[1:]]
        print(json.dumps(picks(read_hist(f[0]), read_prices(f[1]), read_prices(f[2]) if len(f) > 2 else None)))
