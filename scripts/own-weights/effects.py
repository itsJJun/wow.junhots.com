#!/usr/bin/env python3
"""What an item's effect is worth (a proc, a chance on hit, a Use), in points of the item score: measured, not guessed.

For each damage spec and weight bracket the set the weights pick is put through the leveling sim twice for every item with an
effect (effect_items.py): once wearing the item, once wearing its twin, the same item without the effect (ids + 9,000,000 in a
second build of the engine, twins.py). The difference in leveling speed, over what one point of score adds there, is its worth;
three runs of dice each (one when the first shows under 0.15%); 0 when it is not clearly more than their noise. A weapon is tried in each hand it goes in.
An effect that adds exactly nothing in both is listed under "none": the engine doesn't know it (the site and jj Gear go on saying
"effect not counted"), or this spec never sets it off, a hunter's axe say (0; effects_in.py tells the two apart). Items far under the best of their slot at that level are left out too (their worth changes nothing).
  OW_SERVE=<engine with twins> OW_OUT=... python3 effects.py CLASS:spec ...
Writes $OW_OUT/fx_<CLASS>_<spec>.json: {bracket: {"fx"|"fo": {item: [points, % faster, noise %]}, "none": [item]}}; effects_in.py puts them in.
  OW_SERVE=<engine with twins> OW_OUT=<same> python3 effects.py --cap CLASS:spec ...
A weapon's effect may not lift it further over other weapons than the whole weapon is in the sim (4th number, see cap()).
  OW_SERVE=<engine with twins, CHANCE_ON_HIT_PPM about 0> OW_OUT=<same> python3 effects.py --assumed
Which of these rest on a guess: how often a "chance on hit" goes off is counted from public logs for some weapons only, the engine
gives all others the same 1.08 a minute. Each item's best case is run once more without that number; what is gone then was a guess.
Writes $OW_OUT/assumed.json: [item]."""
import json, math, os, sys, time
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
import lvl
import tune as U
T, BT = U.T, U.BT
lvl.ITERS = 1500   # (three runs of it; effects_in.py evens a bracket out with its neighbours)
TWIN = 9000000; SMALL = 0.0015; SEEDS = ('42', '1007', '7919'); LOW = 0.5   # LOW: an armor piece or weapon under half of its slot's best is left out
SLOT = {1: 0, 2: 1, 3: 2, 16: 3, 5: 4, 20: 4, 9: 5, 10: 6, 6: 7, 7: 8, 8: 9, 11: 10, 12: 12}   # inventory type -> the engine's slot
EFFECTS = set(json.load(open(os.path.join(os.path.dirname(U.HERE), 'data/effect_items.json'))))


def wear(C, L, base, x):
    """The set with x in its slot, by its id: [(the others, slot, kind, 'fx' or 'fo')]; [] where this spec can't wear it."""
    v = x['v']; dual = 'dual' in U.at(C, L)['wsets']; rest = list(base)
    if x['c'] == 4 and v in SLOT:
        same = [i for i, (s, y, k) in enumerate(rest) if s is None and y['c'] == 4 and SLOT.get(y['v']) == SLOT[v]]
        if same: rest.pop(same[-1])
        return [(rest, SLOT[v] + (1 if v in (11, 12) else 0), None, 'fx')]
    if v == 17: return [([r for r in rest if r[0] not in (14, 15) and r[1]['v'] not in (14, 23)], 14, '2h', 'fx')]
    out = []
    if v in (13, 21):
        two = any(s == 14 and y['v'] == 17 for s, y, k in rest)   # (a two-hander comes off)
        out.append(([r for r in rest if r[0] != 14 and not (two and r[0] == 15)], 14, '1h', 'fx'))
    if v in (13, 22) and dual and any(s == 14 and y['v'] != 17 for s, y, k in rest):
        out.append(([r for r in rest if r[0] != 15], 15, '1h', 'fo'))
    if v in (15, 25, 26) and x.get('s') != 19: out.append(([r for r in rest if r[0] != 16], 16, 'ranged', 'fx'))
    return out


def gain(C, L, rest, slot, x, kind, n):
    """log(speed with the effect / without), one per roll of the dice; None when the engine knows no such effect."""
    out = []
    for lvl.SEED in SEEDS:
        a, b = (BT.judge(C, L, rest + [(slot, y, kind)], n) for y in (x, dict(x, i=x['i'] + TWIN)))
        g = math.log(a / b); out.append(g)
        if abs(g) < 1e-9: return None
        if len(out) == 1 and abs(g) < SMALL: return [g, g, g]   # (nothing worth two more runs)
    return out


def run(cls, spec, redo=None, only=None):   # redo: only the main hand weapons of this item subclass, only: these items; in the brackets that are done
    path = os.path.join(U.OUT, 'fx_%s_%s.json' % (cls, spec)); res = json.load(open(path)) if os.path.exists(path) else {}
    pools = {}
    for s in (1, 2): C, pools[s] = U.setup(cls, spec, s)
    all_ = {x['i']: x for s in (1, 2) for x in pools[s]}; lo = 1; dead = set()
    for up, w in T.W[cls][spec]['b']:
        lo0, lo = lo, up + 1
        if (str(up) in res) != bool(redo or only): continue
        t = time.time(); n = [0]; r = {'fx': {}, 'fo': {}, 'none': []}; b = min(60, up); mid = max(10, (lo0 + b + 1) // 2); base = {}
        w = {k: v for k, v in w.items() if k not in ('fx', 'fo')}
        ref = max((m for m in U.MAIN if w.get(m)), key=lambda m: w[m])
        for x in sorted(all_.values(), key=lambda x: x['i']):
            if x['i'] not in EFFECTS or x['i'] in dead or redo and (x['c'] != 2 or x.get('s') != redo) or only and x['i'] not in only: continue
            for h in ('fx', 'fo') if only else ('fx',) if redo else (): res[str(up)][h].pop(str(x['i']), None)
            L = next((l for l in (mid, b) if T.usable(x, T.CLASS_ID[cls], l, C['race'])), None)
            if not L: continue
            if L not in base:
                pool = [y for y in pools[2] if T.usable(y, T.CLASS_ID[cls], L, C['race'])]
                a = T.picks(pool, w, U.at(C, L)); D = max(8, L // 2); s = []
                for lvl.SEED in SEEDS:
                    k = BT.judge(C, L, a, n); k2 = BT.judge(C, L, a + [(None, dict(i=-1, c=4, v=0, st={ref: D}, n=''), None)], n)
                    s.append(math.log(k2 / k) / (D * w[ref]))
                top = {}
                for y in pool: top[y['v']] = max(top.get(y['v'], 0), T.score(y, w))
                base[L] = (a, sum(s) / len(s), top)
            a, sl, top = base[L]
            if sl <= 0: continue
            if x['v'] not in (12, 28) and T.score(x, w) < LOW * top.get(x['v'], 0): continue
            for rest, slot, kind, hand in wear(C, L, a, x):
                if redo and hand != 'fx': continue
                try: g = gain(C, L, rest, slot, x, kind, n)
                except RuntimeError as e: print('  the engine takes no', x['i'], x['n'], hand, e, flush=True); g = None
                if g is None:   # (nothing in the engine: at no level)
                    if hand == 'fx': dead.add(x['i']); r['none'].append(x['i'])
                    break
                m = sum(g) / len(g); se = math.sqrt(sum((v - m) ** 2 for v in g) / (len(g) - 1) / len(g))
                r[hand][str(x['i'])] = [round(m / sl, 1) if m > SMALL and m > 2 * se else 0, round(100 * m, 2), round(100 * se, 2)]
        if redo or only: res[str(up)]['fx'].update(r['fx']); res[str(up)]['fo'].update(r['fo']); res[str(up)]['none'] = sorted(set(res[str(up)]['none']) | set(r['none']) - {int(i) for i in res[str(up)]['fo']}); r = res[str(up)]
        res[str(up)] = r; json.dump(res, open(path, 'w'))
        top = sorted(((v, i) for h in ('fx', 'fo') for i, v in r[h].items()), reverse=True)[:4]
        print(cls, spec, up, '%d + %d effects, %d sims, %.0fs' % (len(r['fx']), len(r['fo']), n[0], time.time() - t), [(all_[int(i)]['n'], v) for v, i in top], flush=True)


def assumed(k=0, of=1):
    """The items (of part k) whose measured worth goes away without the engine's one number for uncounted chances."""
    best = {}
    for f in sorted(os.listdir(U.OUT)):
        if not (f.startswith('fx_') and f.endswith('.json')): continue
        cls, spec = f[3:-5].split('_')
        for up, r in json.load(open(os.path.join(U.OUT, f))).items():
            for hand in ('fx', 'fo'):
                for i, v in r[hand].items():
                    if v[0] and v[1] > best.get(int(i), (0,))[0]: best[int(i)] = (v[1], cls, spec, int(up), hand)
    out = []
    for i, (g0, cls, spec, up, hand) in sorted(best.items(), key=lambda t: t[1][1:3])[k::of]:
        C, pool = U.setup(cls, spec, 2); C1, p1 = U.setup(cls, spec, 1); x = next(y for y in pool + p1 if y['i'] == i)
        b = T.W[cls][spec]['b']; j = next(n for n, (u, w) in enumerate(b) if u == up); b0 = min(60, up); mid = max(10, ((b[j - 1][0] + 1 if j else 1) + b0 + 1) // 2)
        L = next((l for l in (mid, b0) if T.usable(x, T.CLASS_ID[cls], l, C['race'])), b0); w = {q: v for q, v in b[j][1].items() if q not in ('fx', 'fo')}
        a = T.picks([y for y in pool if T.usable(y, T.CLASS_ID[cls], L, C['race'])], w, U.at(C, L))
        for rest, slot, kind, h in wear(C, L, a, x):
            if h != hand: continue
            g = gain(C, L, rest, slot, x, kind, [0]); m = 100 * sum(g) / 3 if g else 0
            if m < 0.4 * g0: out.append(i)
            print(x['n'], cls, spec, up, hand, 'with the number %.2f%%, without %.2f%%' % (g0, m), 'A GUESS' if i in out else 'counted', flush=True)
    return out


def cap(cls, spec):
    """A weapon's own points say little about its speed and kind (a fast main hand is weak for Sinister Strike): an effect measured
    against its twin alone would lift such a weapon over better ones. So the most an effect may add: what leaves the whole weapon,
    effect and all, as far behind the set's own weapons and the three best of its kind as it is in the sim. Never under a quarter of
    what was measured. 4th number."""
    path = os.path.join(U.OUT, 'fx_%s_%s.json' % (cls, spec)); res = json.load(open(path)); pools = {}; t = time.time(); cut = 0
    for s in (1, 2): C, pools[s] = U.setup(cls, spec, s)
    all_ = {x['i']: x for s in (1, 2) for x in pools[s]}; lo = 1; cid = T.CLASS_ID[cls]
    plain = lambda y: dict(y, i=y['i'] + TWIN) if y['i'] in EFFECTS else y
    for up, w in T.W[cls][spec]['b']:
        lo0, lo = lo, up + 1; r = res.get(str(up)); b = min(60, up); mid = max(10, (lo0 + b + 1) // 2); n = [0]; base = {}; seen = {}
        w = {k: v for k, v in w.items() if k not in ('fx', 'fo')}
        def speed(L, s, slot, i, y, kind, rest):
            k = (L, s, slot, i, kind, tuple(q['i'] for _, q, _ in rest))
            if k not in seen:
                lvl.SEED = s; seen[k] = math.log(BT.judge(C, L, rest + ([(slot, y, kind)] if y else []), n))
            return seen[k]
        for i in sorted({i for h in ('fx', 'fo') for i in r[h]}, key=int) if r else ():
            x = all_[int(i)]
            if x['c'] != 2 or not any(r[h].get(i, [0])[0] for h in ('fx', 'fo')): continue
            L = next((l for l in (mid, b) if T.usable(x, cid, l, C['race'])), b)
            if L not in base:
                pool = [y for y in pools[2] if T.usable(y, cid, L, C['race'])]; a = T.picks(pool, w, U.at(C, L))
                base[L] = (pool, [(s, plain(y), k) for s, y, k in a])
            pool, a = base[L]
            for rest, slot, kind, hand in wear(C, L, a, x):
                v = r[hand].get(i)
                if not v or not v[0]: continue
                r[hand][i] = v = v[:3]
                sl = v[1] / 100 / v[0]; vs = (17,) if kind == '2h' else (15, 25, 26) if slot == 16 else (13, 21) if hand == 'fx' else (13, 22)
                own = T.score(x, w); S = own + sum(T.score(q, w) for _, q, _ in rest)
                kx = [speed(L, s, slot, x['i'], x, kind, rest) for s in SEEDS]; ways = [(sum(T.score(q, w) for _, q, _ in a), None, a)]
                for y in sorted((y for y in pool if y['c'] == 2 and y['v'] in vs and y['i'] != x['i'] and y.get('s') != 19 and y.get('w')), key=lambda y: -T.score(y, w))[:3]:
                    ways.append((S - own + T.score(y, w), plain(y), rest))
                most = None
                for S2, y, others in ways:
                    try: g = sum(k - speed(L, s, slot if y else None, y['i'] if y else None, y, kind, others) for k, s in zip(kx, SEEDS)) / 3
                    except RuntimeError: continue
                    if g < 0: c = S2 + g / sl - S; most = c if most is None else min(most, c)   # (only what really beats it)
                if most is None: continue
                r[hand][i] = v[:3] + [round(max(0.25 * v[0], most), 1)]   # (it does something: never nothing)
                if most < v[0] * 0.98: cut += 1
        if r: json.dump(res, open(path, 'w'))
    print(cls, spec, 'capped %d, %.0fs' % (cut, time.time() - t), flush=True)


if __name__ == '__main__':
    if argv[:1] == ['--cap']:   # --cap ROGUE:combat ...: after everything else is measured
        for a in argv[1:]: cap(*a.split(':'))
    elif argv[:1] == ['--assumed']:
        k, of = (int(v) for v in argv[1].split('/')) if len(argv) > 1 else (0, 1)
        json.dump(sorted(assumed(k, of)), open(os.path.join(U.OUT, 'assumed%s.json' % (k if of > 1 else '')), 'w'))
    elif argv[:1] == ['--redo']:   # --redo 15 ROGUE:combat ...: a subclass of main hand weapons again
        for a in argv[2:]: run(*a.split(':'), int(argv[1]))
    elif argv[:1] == ['--only']:   # --only 10847,18321 ROGUE:combat ...: these items again
        for a in argv[2:]: run(*a.split(':'), None, {int(i) for i in argv[1].split(',')})
    else:
        for a in argv: run(*a.split(':'))
