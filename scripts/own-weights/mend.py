#!/usr/bin/env python3
"""After learn.py and hands.py (23 Dec): the brackets whose picks still level slower than they should.

learn.py checks each bracket on one level nothing was chosen on. Where the picks there level more than BAD slower than the
sim's own set, or clearly slower than what the old weights picked, the bracket is done once more: that level now counts too,
with sets the sim searches from the old and the new weights, and more ways to move are tried: what other specs of the class use
in the bracket, and one stat at a time up or down. A change goes in only when it levels faster on the levels it was chosen on
and is not slower on two others, which are the levels reported from then on.
  python3 mend.py CLASS:spec ...      (same OW_OUT, after everything else for that class is done)
Writes $OW_OUT/mend_<CLASS>_<spec>.json: {bracket: {w, which, short: [...], report: [[level, side, old, new], ...], was: [...]}}."""
import json, math, os, sys, time
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
import tune as U
import learn as LN
from learn import claim, done, save, shared
T = U.T
BAD, WORSE = 1.0, 0.3      # % behind the sim's set; % behind what the old weights picked
STEP = (0.6, 0.8, 1.25, 1.6)


def load(n, cls, spec): return done(os.path.join(U.OUT, '%s_%s_%s.json' % (n, cls, spec)))


def now(cls, spec, up, base):
    """The weights learn.py and hands.py ended on, and their report."""
    r = load('learn', cls, spec).get(up); h = load('hands', cls, spec).get(up)
    if not r: return None, None
    w = r['w'] or base
    return (dict(w, ohDps=h['ohDps'][1]), h['report']) if h else (w, r['report'])


def needs(rep): return any(n < -BAD or n < o - WORSE for L, s, o, n in rep)


def run(cls, spec):
    path = os.path.join(U.OUT, 'mend_%s_%s.json' % (cls, spec)); pools = {}; lo = 1
    for up, old in T.W[cls][spec]['b']:
        lo0, lo = lo, up + 1
        w, rep0 = now(cls, spec, str(up), old)
        if not w or not needs(rep0) or lo0 >= up or str(up) in done(path) or not claim(path, up): continue
        for s in (1, 2):
            if s not in pools: C, pools[s] = U.setup(cls, spec, s)
        t = time.time(); old, fx = U.split(old); w = U.split(w)[0]; J = U.Judge(C, fx); a, b, H = max(10, lo0), min(60, up), rep0[0][0]
        lv = sorted({a, H, b}); held = [L for L in range(a, b + 1) if L not in lv][:2]
        open_to = lambda L, s: [x for x in pools[s] if T.usable(x, T.CLASS_ID[cls], L, C['race'])]
        def best(L, p, *ws): return max((LN.search(C, J, L, p, v) for v in ws), key=lambda r: r[1])
        full = [(L, open_to(L, rep0[0][1] if L == H else 1 + i % 2)) for i, L in enumerate(lv)]
        sets = [(p,) + best(L, p, w, old) for L, p in full]
        S = full + U.samples(cls, C, pools, lv, 31, 3, 6)
        gap = lambda v: [100 * (1 - J.kph(L, J.picks(p, v, L)) / k) for (L, p), (_, _, k) in zip(full, sets)]
        cand = {'as it was': w, 'before': old}; chosen = [(p, c) for p, c, _ in sets]
        for n, v in (('learned', w), ('learned from before', old)):
            l1 = LN.rules(cls, spec, up, LN.learn(v, chosen, fx=J.fx), old); cand[n] = l1; cand['half ' + n] = {k: round((v[k] + l1[k]) / 2, 3) for k in v}
        for s2, v in T.W[cls].items():   # (a sibling's weights: the same stats, on its own scale)
            o2 = dict(v['b']).get(up) if s2 != spec else None; w2 = now(cls, s2, str(up), o2)[0] if o2 else None; w2 = U.split(w2)[0] if w2 else None
            if w2 and set(w2) == set(w): cand[s2 + "'s"] = LN.rules(cls, spec, up, w2, old)
        f = {k: J.f(S, v) for k, v in cand.items()}; name = max(f, key=f.get)
        big = sorted((k for k in w if k not in U.SAME and not k.lower().endswith(('speed', 'ref')) and w[k]), key=lambda k: -max(x['st'].get(k, 0) * w[k] for x in full[0][1]) if not k.lower().endswith('dps') else -1e9)[:7]
        for turn in range(2):   # one stat at a time, from the best so far
            v0, f0, n0 = cand[name], f[name], name
            for k in big:
                for m in STEP:
                    v = dict(v0); v[k] = round(v0[k] * m, 3)
                    for q, o in U.SAME.items():
                        if o == k and q in v: v[q] = round(v0[q] * m, 3)
                    v = LN.rules(cls, spec, up, v, old); n = '%s, %s x%s' % (n0, k, m)
                    if v != v0: cand[n] = v; f[n] = J.f(S, v)
            name = max(f, key=f.get)
            if f[name] < f0 + 0.0003: name = n0; break
        rep, was = [], []
        for i, L in enumerate(held):
            s = 1 + (up + i) % 2; p = open_to(L, s); _, k = best(L, p, w, cand[name], old)
            g = lambda v: round(100 * (J.kph(L, J.picks(p, v, L)) / k - 1), 2)
            rep.append([L, s, g(old), g(cand[name])]); was.append([L, s, g(old), g(w)])
        mean = lambda r: sum(q[3] for q in r) / max(1, len(r))
        if f[name] < f['as it was'] + U.GAIN or mean(rep) < mean(was) - 0.05: name, rep = 'as it was', was
        g0, g1 = gap(w), gap(cand[name])
        save(path, up, dict(w=cand[name], which=name, short=[round(sum(gap(old)) / len(full), 2), round(sum(g1) / len(g1), 2)], report=rep, was=was,
                            at=[[L, round(-x, 2), round(-y, 2)] for (L, _), x, y in zip(full, g0, g1)], f=f, sims=J.n[0]))
        print('%s %s to %d: %s; behind the sim\'s own sets %s, was %s; two levels not used %s, was %s  %d sims %.0fs' % (cls, spec, up, name,
              ' '.join('L%d %.2f' % (L, x) for (L, _), x in zip(full, g1)), ' '.join('%.2f' % x for x in g0),
              ' '.join('L%d %+.2f' % (q[0], q[3]) for q in rep), ' '.join('%+.2f' % q[3] for q in was), J.n[0], time.time() - t), flush=True)


if __name__ == '__main__':
    for x in argv: shared(lambda: run(*x.split(':')), 'mend_%s_%s.json' % tuple(x.split(':')))
