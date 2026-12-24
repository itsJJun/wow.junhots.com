#!/usr/bin/env python3
"""Quest pages: "Fly to X, 1,300 yd" is the flight point with the shortest way on foot, not the nearest one through a mountain (24 Dec).

A level 1 dwarf in Coldridge Valley was sent to Thorium Point (Searing Gorge, the other side of the mountains), a tauren in Red Cloud Mesa to
Camp Mojache in Feralas, a quest in Alterac to Aerie Peak. The ways come from our own walking map of the game's ground (jj Travel, Walk_0/1.lua).

  python3 scripts/quest_flight.py [--check]              # last of the quest scripts: it goes over every `fly` on a quest page
  python3 scripts/quest_flight.py --table <folder with Walk_0.lua and Walk_1.lua>     # scripts/data/quest-flights.json anew (needs lupa)

fly = [Horde, Alliance], each [name, yards] on foot, or [name, yards, 1] = in a straight line (minus in the table), where no way on foot is known (islands, the open sea).
"""
import collections, glob, heapq, json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, '..', 'public'); DATA = os.path.join(HERE, 'data', 'quest-flights.json')
rd = lambda f: json.load(open(f, encoding='utf-8'))
files = lambda: sorted(glob.glob(os.path.join(PUB, 'quest/data/q*.json')))


def spots(o):
    """every object on a quest page that has a flight point, with its spot [uiMap, x, y]"""
    if isinstance(o, dict):
        if o.get('fly'): yield o, o.get('ctr') or o.get('ent') or [o.get('um'), o.get('x'), o.get('y')]
        for v in o.values(): yield from spots(v)
    elif isinstance(o, list):
        for v in o: yield from spots(v)


key = lambda at: '%s,%s' % (at[1], at[2])


T = None


def on_foot(at, fly):
    """the flight points of a spot as the table knows them; a side it doesn't know keeps its straight line, marked 1"""
    global T
    T = T or rd(DATA); w = T['at'].get(str(at[0]), {}).get(key(at)) if at[0] else None
    return [[T['names'][w[2 * i]], abs(w[2 * i + 1])] + [1] * (w[2 * i + 1] < 0) if w and w[2 * i] is not None else v and v[:2] + [1] for i, v in enumerate(fly)]


def put(d, bad=None):
    """the same for every spot in a piece of quest data (quest_drops.py and quest_starter.py put theirs through this too)"""
    for o, at in spots(d):
        new = on_foot(at, o['fly'])
        if new != o['fly']:
            if bad is not None: bad.append('%s: %s' % (o.get('n'), next(b[0] if b else 'none' for a, b in zip(o['fly'], new) if a != b)))
            o['fly'] = new
    return d


def main(write=True):
    bad = []
    for f in files():
        d, n = rd(f), len(bad); put(d, bad)
        if write and len(bad) > n: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


def foe():
    """a flight point in the slot of a side that can't use it ([Horde, Alliance]); travel.json knows whose each one is"""
    own = collections.defaultdict(set)
    for t in rd(os.path.join(PUB, 'level-route/data/travel.json'))['taxi'].values(): own[t[3].split(',')[0]].add(t[4])
    return sorted({'%s for the %s' % (v[0], ('Horde', 'Alliance')[i]) for f in files() for o, _ in spots(rd(f)) for i, v in enumerate(o['fly']) if v and not own[v[0]] & {'HA'[i], 'N'}})


# a starting zone's own city: taken as long as it is no more than a third farther than another zone's flight point (Camp Narache: Thunder Bluff 3,300 yd, Camp Taurajo in the Barrens 3,150)
HOME = {1411: 'Orgrimmar', 1412: 'Thunder Bluff', 1420: 'Undercity', 1426: 'Ironforge', 1429: 'Stormwind', 1438: "Rut'theran Village"}


def ground(folder, m, T):
    """the walking map of one continent: spots, ways between them (and lifts, portals, the Feathermoon ferry), a finder of spots, and per side the way from its nearest flight point"""
    import lupa
    L = lupa.LuaRuntime(unpack_returned_tuples=True); L.execute('unpack = unpack or table.unpack'); ns = L.eval('{}')
    L.eval('function(s) local f, e = (loadstring or load)(s, "w") if not f then error(e) end return f end')(open('%s/Walk_%d.lua' % (folder, m), encoding='utf-8').read())('x', ns)
    g = ns.W[m]; n, e, d = (list(t.values()) if t else [] for t in (g.n, g.e, g.d)); count = len(n) // 3; ways = [[] for _ in range(count)]
    for a, b, c in zip(e[::3], e[1::3], e[2::3]): ways[int(a) - 1].append((int(b) - 1, c)); ways[int(b) - 1].append((int(a) - 1, c))
    for a, b, c in zip(d[::4], d[1::4], d[2::4]): ways[int(a) - 1].append((int(b) - 1, c))   # (down a ledge: one way)
    cell = collections.defaultdict(list)
    for i in range(count): cell[int(n[3 * i] // 100), int(n[3 * i + 1] // 100)].append(i)
    def close(x, y, r):
        k = int(r // 100) + 1
        return sorted((math.hypot(n[3 * i] - x, n[3 * i + 1] - y), i) for a in range(-k, k + 1) for b in range(-k, k + 1) for i in cell.get((int(x // 100) + a, int(y // 100) + b), ()) if abs(n[3 * i] - x) <= r and abs(n[3 * i + 1] - y) <= r and n[3 * i + 2] > -400)   # (deeper is the empty ground under the sea)
    def join(A, B, c):
        for x, i in A:
            for y, j in B: ways[i].append((j, x + y + c)); ways[j].append((i, x + y + c))
    docks = {k: v for k, v in T['docks'].items() if v[0] == m}
    for v in docks.values():
        if v[3].endswith('(top)'):
            l = close(v[1], v[2], 80); z = [n[3 * i + 2] for _, i in l]; join([t for t in l if n[3 * t[1] + 2] > max(z) - 25], [t for t in l if n[3 * t[1] + 2] < min(z) + 12], 40)
    for p in T['portals']:
        if p['a'][0] == p['b'][0] == m: join(close(*p['a'][1:], 40)[:4], close(*p['b'][1:], 40)[:4], 5)
    if m == 1: a, b = docks['15'], docks['16']; join(close(a[1], a[2], 90)[:4], close(b[1], b[2], 90)[:4], math.hypot(a[1] - b[1], a[2] - b[2]))
    def ways_from(taxi):
        D, S, h = [math.inf] * count, [None] * count, []
        for t in taxi: h += [(x, i, t[3].split(',')[0]) for x, i in close(t[1], t[2], 70)]
        heapq.heapify(h)
        while h:
            x, i, s = heapq.heappop(h)
            if x >= D[i]: continue
            D[i], S[i] = x, s
            for j, c in ways[i]:
                if x + c < D[j]: heapq.heappush(h, (x + c, j, s))
        return D, S
    here = [t for t in T['taxi'].values() if t[0] == m]
    return close, [ways_from([t for t in here if t[4] in (side, 'N')]) for side in 'HA'], {um: ways_from(l) for um, n in HOME.items() for l in [[t for t in here if t[3].split(',')[0] == n]] if l}


def table(folder):
    T = rd(os.path.join(PUB, 'level-route/data/travel.json')); M = rd(os.path.join(PUB, 'level-route/data/maps/mini.json'))['um']; G = {m: ground(folder, m, T) for m in (0, 1)}
    names, at = [], {}
    for f in files():
        for o, a in spots(rd(f)):
            if not a[0] or str(a[0]) not in M or M[str(a[0])][0] not in G: continue
            c, x0, y0, x1, y1 = M[str(a[0])]; x, y = x1 - a[2] / 100 * (x1 - x0), y1 - a[1] / 100 * (y1 - y0); close, sides, home = G[c]; row = []
            for D, S in sides:
                l = next((l for r in (160, 260) for l in [[(g, i) for g, i in close(x, y, r) if D[i] < math.inf]] if l), None); own = (a[0] in (1426, 1429, 1438)) == (len(row) == 2)
                if not l:   # (inside a mountain: Gnomeregan's door is no way from Menethil Harbor)
                    v = [t for t in T['taxi'].values() if own and t[3].split(',')[0] == HOME.get(a[0])]
                    if v and HOME[a[0]] not in names: names.append(HOME[a[0]])
                    row += [names.index(HOME[a[0]]), -max(50, int(round(math.hypot(v[0][1] - x, v[0][2] - y) / 50) * 50))] if v else [None, None]; continue
                w, s = min((D[i] + g, S[i]) for g, i in l if g <= l[0][0] + 12)   # (the ground nearest to the spot; how high the spot is, no file says)
                D, S = home.get(a[0], ([], [])); v = min([D[i] + g for g, i in l if D and g <= l[0][0] + 12] or [math.inf])
                if v <= w * 4 / 3 and own: w, s = v, HOME[a[0]]
                if s not in names: names.append(s)
                row += [names.index(s), int(round(w / 50) * 50)]
            if row != [None] * 4: at.setdefault(str(a[0]), {})[key(a)] = row
    return {'names': names, 'at': {k: dict(sorted(v.items())) for k, v in sorted(at.items())}}


if __name__ == '__main__':
    if '--table' in sys.argv:
        t = table(sys.argv[sys.argv.index('--table') + 1])
        open(DATA, 'w', encoding='utf-8').write('{"names":%s,\n"at":{\n%s\n}}\n' % (json.dumps(t['names'], ensure_ascii=False), ',\n'.join('"%s":%s' % (k, json.dumps(v, separators=(',', ':'))) for k, v in t['at'].items()))); print(sum(map(len, t['at'].values())), 'spots')
    check = '--check' in sys.argv; bad = main(not check); print(len(bad), 'flight points' + (' are not the nearest on foot' if check else ' changed'), '; '.join(bad[:4]))
    wrong = foe()
    if wrong: print(len(wrong), "flight points of the other side:", '; '.join(wrong[:4]))
    if check and (bad or wrong): sys.exit(1)
