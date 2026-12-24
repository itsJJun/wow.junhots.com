#!/usr/bin/env python3
"""Second step after tune.py (22 Dec): the weights learn from whole sets the sim itself chose.

For each damage spec and weight bracket the full-set search (best-list/best_table.py improve, polish.py) finds the fastest
set at the bracket's first and last level, one for each side. Where the set the weights pick levels more than LEARN slower, the weights are moved so that
the sim's own pieces score best in their slots (a perceptron over the slots: small steps, each weight kept within a quarter
and four times what the probes measured), and go in only when the sets they then pick level faster. The numbers reported are
from a level in between, one nothing was chosen on, with a search of its own: old weights, new weights, both against the sim's set.
  python3 learn.py CLASS:spec ...      (after tune.py, same OW_OUT)
Writes $OW_OUT/learn_<CLASS>_<spec>.json: {bracket: {w, which, sets: {...}, report: [[level, side, old%, new%], ...]}}."""
import fcntl, glob, json, math, os, sys, time
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
import tune as U
BT, PO, T = U.BT, U.PO, U.T
LEARN = 0.004; LO, HI = 0.25, 4.0


def search(C, J, L, pool, w):
    """The fastest whole set we can find: from the weights' picks, by slot, then by what each stat is worth there."""
    by = {}; w = dict(w, **J.fx)
    for x in pool:
        if x['c'] == 4 and BT.armor_slot(x): by.setdefault(BT.armor_slot(x), []).append(x)
    a, k = BT.improve(C, L, T.picks(pool, w, U.at(C, L)), by, w, None, J.n, pool, 2)
    for _ in range(2):
        lw = PO.local_weights(C, L, a, PO.stat_keys(by, C.get('lock')), J.n)
        a, k, sw = PO.polish_pass(C, L, a, by, lw, J.n, k)
        if not sw: break
    J.seen[(L, tuple(sorted((str(s), x['i']) for s, x, _ in a)))] = k
    return a, k


def learn(w, sets, epochs=60, fx={}):
    """w moved until the sim's pieces score best: sets = [(pool, chosen)]. Main stats stay (they set the scale)."""
    w = dict(w); w0 = dict(w); avg = {k: 0.0 for k in w}; n = 0; free = [k for k in w if k not in U.SAME and not k.lower().endswith(('dps', 'speed', 'ref')) and k != (max((m for m in U.MAIN if w.get(m)), key=lambda m: w[m], default=None))]
    ex = []
    for pool, a in sets:
        ids = {x['i'] for s, x, _ in a}
        for s, x, _ in a:
            if s is not None: continue
            ex.append((x, [y for y in pool if y['c'] == 4 and BT.armor_slot(y) == BT.armor_slot(x) and y['i'] not in ids]))
    for e in range(epochs):
        step = 0.10 * (1 - e / epochs)
        for x, alts in ex:
            if not alts: continue
            v = dict(w, **fx) if fx else w   # (fx: what item effects add, effects.py; they stay)
            sx = T.score(x, v); y = max(alts, key=lambda y: T.score(y, v)); sy = T.score(y, v)
            if sy <= sx: continue
            d = {k: (x['st'].get(k, 0) - y['st'].get(k, 0)) * w[k] for k in free}; m = max((abs(v) for v in d.values()), default=0)
            if not m: continue
            for k in free:
                if d[k]: w[k] = min(HI * max(w0[k], 0.02), max(LO * w0[k], w[k] * math.exp(step * d[k] / m)))
        for k in U.SAME:
            if k in w and U.SAME[k] in w and w0.get(U.SAME[k]): w[k] = w0[k] * w[U.SAME[k]] / w0[U.SAME[k]]
        if e >= epochs // 2:
            n += 1
            for k in w: avg[k] += w[k]
    return {k: round(v / n, 3) for k, v in avg.items()}


def rules(cls, spec, up, w, old):
    """No weight leaves a quarter to four times what the probes measured, and the board's rules stay (check_weights.py 5, 6)."""
    w = {k: v if k.lower().endswith(('dps', 'speed', 'ref')) or v == old[k] else round(min(HI * max(old[k], 0.02), max(LO * old[k], v)), 3) for k, v in w.items()}
    agi = w.get('agi', 0)
    if cls == 'HUNTER' and up < 30:
        for k, m in (('spi', 0.8), ('manargn', 0.8)) + (() if spec == 'marksmanship' else (('int', 0.14),)):
            if w.get(k, 0) > m * agi and w[k] != old[k]: w[k] = round(max(old[k], m * agi), 3)
    if cls in ('HUNTER', 'ROGUE') and w.get('spi', 0) > 0.95 * agi and up >= 10: w['spi'] = round(0.95 * agi, 3)
    return w


# several runs may share one spec (each takes the next bracket nobody has): a bracket is claimed by a file with the run's id
def done(path): return json.load(open(path)) if os.path.exists(path) else {}


def claim(path, up):
    f = '%s.%s.claim' % (path, up)
    me = '%s.%d' % (path, os.getpid()); open(me, 'w').write(str(os.getpid()))
    try: os.link(me, f); return True
    except FileExistsError:
        if os.path.exists('/proc/%s' % open(f).read()): return False
        os.remove(f); return claim(path, up)
    finally:
        if os.path.exists(me): os.remove(me)


def save(path, up, r):
    with open(path + '.lock', 'w') as lk:
        fcntl.flock(lk, fcntl.LOCK_EX); res = done(path); res[str(up)] = r
        json.dump(res, open(path + '.new', 'w')); os.replace(path + '.new', path)
    os.remove('%s.%s.claim' % (path, up))


def shared(f, name):
    f()
    while glob.glob(os.path.join(U.OUT, name) + '.*.claim'): time.sleep(10); f()   # (another run still works on this spec)


def run(cls, spec):
    path = os.path.join(U.OUT, 'learn_%s_%s.json' % (cls, spec)); res = json.load(open(path)) if os.path.exists(path) else {}
    tn = json.load(open(os.path.join(U.OUT, 'tune_%s_%s.json' % (cls, spec))))
    hands = os.path.join(U.OUT, 'hands1_%s_%s.json' % (cls, spec)); hands = json.load(open(hands)) if os.path.exists(hands) else {}   # (hands.py)
    pools = {}
    for s in (1, 2): C, pools[s] = U.setup(cls, spec, s)
    lo = 1
    for up, old in T.W[cls][spec]['b']:
        lo0, lo = lo, up + 1
        if up < 10 or str(up) in done(path) or not claim(path, up): continue
        t = time.time(); old, fx = U.split(old); J = U.Judge(C, fx); a, b = max(10, lo0), min(60, up); r = tn.get(str(up)) or {}
        # (what the first step chose, unless other levels said it is slower)
        w = r['w'] if r.get('w') and r['h1'] >= r['h0'] - 0.0005 else old
        if w is not old: w = rules(cls, spec, up, w, old)
        w0 = old   # (what was, with the right hands)
        if str(up) in hands and hands[str(up)]['ohDps'][1] != w['ohDps']: w, w0 = (dict(v, ohDps=hands[str(up)]['ohDps'][1]) for v in (w, old))
        open_to = lambda L, s: [x for x in pools[s] if T.usable(x, T.CLASS_ID[cls], L, C['race'])]
        lv = sorted({a, b}) if b - a > 1 else [b]; held = [L for L in range(a, b + 1) if L not in lv] or [b]
        full = [(L, open_to(L, 1 + i % 2)) for i, L in enumerate(lv)]
        sets = [(p,) + search(C, J, L, p, w) for L, p in full]
        S = full + U.samples(cls, C, pools, lv, 11, 1, 5)
        best_k = [math.log(k) for _, _, k in sets]
        short = lambda v: sum(k - math.log(J.kph(L, J.picks(p, v, L))) for (L, p), k in zip(full, best_k)) / len(full)
        cand = {'as tuned': w}
        if short(w) > LEARN:
            l1 = rules(cls, spec, up, learn(w, [(p, c) for p, c, _ in sets], fx=J.fx), old); cand['learned'] = l1
            cand['half learned'] = {k: round((w[k] + l1[k]) / 2, 3) for k in w}
            if w is not old: cand['before'] = w0; cand['learned from before'] = rules(cls, spec, up, learn(w0, [(p, c) for p, c, _ in sets], fx=J.fx), old)
        f = {k: J.f(S, v) for k, v in cand.items()}; name = max(f, key=f.get)
        if f[name] < f['as tuned'] + U.GAIN: name = 'as tuned'
        w2 = cand[name]; rep = []
        for L in (held[len(held) // 2],):
            s = 2 - up % 2; p = open_to(L, s); _, k = search(C, J, L, p, w2)
            _, k0 = search(C, J, L, p, old) if w2 is not old else (0, k); k = max(k, k0)
            rep.append([L, s] + [round(100 * (J.kph(L, J.picks(p, v, L)) / k - 1), 2) for v in (old, w2)])
        res[str(up)] = dict(w=None if w2 is old else w2, which=name, short=[round(100 * short(v), 2) for v in (old, w2)], f=f, report=rep, sims=J.n[0],
                            sets={'%d' % L: [x['i'] for _, x, _ in c] for (L, _), (_, c, _) in zip(full, sets)})
        save(path, up, res[str(up)])
        print('%s %s to %d: %s; behind the sim\'s own sets by %.2f%%, was %.2f%%; other levels %s  %d sims %.0fs' % (cls, spec, up, name, 100 * short(w2), 100 * short(old),
              ' '.join('L%d %+.2f (was %+.2f)' % (L, n, o) for L, s, o, n in rep), J.n[0], time.time() - t), flush=True)


if __name__ == '__main__':
    for x in argv: shared(lambda: run(*x.split(':')), 'learn_%s_%s.json' % tuple(x.split(':')))
