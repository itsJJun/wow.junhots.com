#!/usr/bin/env python3
"""After effects_in.py (23 Dec): the levels where another list still levels faster than ours. Jun's rule is better or at least equal.

IN.json holds [{cls, spec, side, L, lists: [[item ids], ...]}]: at that level these whole sets (Forever Leveling BiS's, or our own
last list) beat the set our weights pick. Their bracket is done once more as in mend.py: the weights learn from the faster set
where it is the fastest known, the sim's own search starts from it too, and new weights go in only when the lost levels get better,
the levels chosen on level faster together and no other level of the bracket lost more than 0.1% on average.
  python3 rival.py IN.json [CLASS:spec ...]
Writes $OW_OUT/rival_<CLASS>_<spec>.json as mend.py does; tuned.py puts them in."""
import json, math, os, sys, time
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
import tune as U
import learn as LN
from learn import claim, done, save, shared
T, BT = U.T, U.BT
STEP = (0.5, 0.7, 0.85, 1.2, 1.5, 2.0)
ROWS = json.load(open(argv[0]))


def as_set(ids, pool, C, L):
    """Item ids as a set the judge wears, None when a piece isn't in our list (a source we leave out)."""
    by = {x['i']: x for x in pool}
    if any(i not in by for i in ids): return None
    out, hand = [], 0
    for i in ids:
        x = by[i]
        if x['c'] == 4 and x['v'] in BT.SLOT: out.append((None, x, None)); continue
        v = x['v']
        if v == 17: out.append((14, x, '2h'))
        elif v in (15, 25, 26): out.append(('wand', x, 'wand') if x.get('s') == 19 else (16, x, 'ranged'))
        elif v in (14, 23): out.append((15, x, 'shield' if v == 14 else 'held'))
        else: out.append((14 + hand, x, '1h')); hand += 1
    return out


def run(cls, spec):
    path = os.path.join(U.OUT, 'rival_%s_%s.json' % (cls, spec)); pools = {}; lo = 1
    for s in (1, 2): C, pools[s] = U.setup(cls, spec, s)
    for up, old in T.W[cls][spec]['b']:
        lo0, lo = lo, up + 1
        lost = [r for r in ROWS if r['cls'] == cls and r['spec'] == spec and lo0 <= r['L'] <= up]
        if not lost or str(up) in done(path) or not claim(path, up): continue
        t = time.time(); old, fx = U.split(old); w = old; J = U.Judge(C, fx); a, b = max(10, lo0), min(60, up); pk = J.picks
        open_to = lambda L, s: [x for x in pools[s] if T.usable(x, T.CLASS_ID[cls], L, C['race'])]
        at = sorted({(r['L'], r['side']) for r in lost}); lv = sorted({a, b} | {L for L, s in at})
        full = [(L, s, open_to(L, s)) for L, s in sorted(set(at) | {(L, 1 + i % 2) for i, L in enumerate(lv)})]
        held = [(L, s) for L in range(a, b + 1) for s in (1, 2) if (L, s) not in {(q[0], q[1]) for q in full}]
        held = held[::max(1, len(held) // 4)][:5]
        sets, src = [], []
        for L, s, p in full:
            c, k = LN.search(C, J, L, p, w); n = 'sim'
            for r in lost:
                if (r['L'], r['side']) != (L, s): continue
                for ids in r['lists']:
                    e = as_set(ids, p, C, L)
                    if not e: print('  a piece of the faster list is not in ours', cls, spec, L, [i for i in ids if i not in {x['i'] for x in p}], flush=True); continue
                    k2 = J.kph(L, e)
                    if k2 > k: c, k, n = e, k2, 'rival'
                    by = {}
                    for x in p:
                        if x['c'] == 4 and BT.armor_slot(x): by.setdefault(BT.armor_slot(x), []).append(x)
                    e2, k3 = BT.improve(C, L, e, by, dict(w, **fx), None, J.n, p, 1)   # (from there on)
                    if k3 > k: c, k, n = e2, k3, 'rival, improved'
            sets.append((p, c, k)); src.append(n)
        chosen = [(p, c) for p, c, _ in sets]
        S = [(L, p) for L, s, p in full]; X = U.samples(cls, C, pools, lv, 51, 1, 4)
        one = lambda q, v: math.log(max(1e-6, J.kph(q[0], pk(q[1], v, q[0]))))
        f_ = lambda v: sum(one(q, v) * (3 if (q[0], s) in at else 1) for q, (_, s, _) in zip(S, full)) / sum(3 if (L, s) in at else 1 for L, s, _ in full) + 0.5 * sum(one(q, v) for q in X) / len(X)
        gap = lambda v: [100 * (1 - J.kph(L, pk(p, v, L)) / k) for (L, s, p), (_, _, k) in zip(full, sets)]
        only = [(p, c) for (L, s, _), (p, c, _) in zip(full, sets) if (L, s) in at]
        cand = {'as it was': w}; mix = lambda v, q: {k: round((v[k] + q[k]) / 2, 3) for k in v}
        for n, z in (('learned', chosen), ('learned from the lost levels', only)):
            l1 = LN.rules(cls, spec, up, LN.learn(w, z, fx=fx), old); cand[n] = l1; cand['half ' + n] = mix(w, l1)
        f = {k: f_(v) for k, v in cand.items()}; name = max(f, key=f.get)
        big = sorted((k for k in w if k not in U.SAME and not k.lower().endswith(('speed', 'ref')) and w[k]), key=lambda k: -max(x['st'].get(k, 0) * w[k] for x in full[0][2]) if not k.lower().endswith('dps') else -1e9)[:9]
        for turn in range(3):
            v0, f0, n0 = cand[name], f[name], name
            for k in big:
                for m in STEP:
                    v = dict(v0); v[k] = round(v0[k] * m, 3)
                    for q, o in U.SAME.items():
                        if o == k and q in v: v[q] = round(v0[q] * m, 3)
                    v = LN.rules(cls, spec, up, v, old); n = '%s, %s x%s' % (n0, k, m)
                    if v != v0: cand[n] = v; f[n] = f_(v)
            name = max(f, key=f.get)
            if f[name] < f0 + 0.0002: name = n0; break
        H = [(L, open_to(L, s)) for L, s in held]
        dh = 100 * sum(one(q, cand[name]) - one(q, w) for q in H) / max(1, len(H))
        if dh < -0.1:   # (no good on levels it was not chosen on: the best one that is)
            ok = [k for k in sorted(f, key=f.get, reverse=True)[:12] if f[k] > f['as it was'] + 0.0002 and 100 * sum(one(q, cand[k]) - one(q, w) for q in H) / max(1, len(H)) >= -0.1]
            name = ok[0] if ok else 'as it was'; dh = 100 * sum(one(q, cand[name]) - one(q, w) for q in H) / max(1, len(H))
        g0, g1 = gap(w), gap(cand[name])
        save(path, up, dict(w=cand[name], which=name, other=round(dh, 2), at=[[L, s, n, round(-x, 2), round(-y, 2)] for (L, s, _), n, x, y in zip(full, src, g0, g1)], sims=J.n[0]))
        print('%s %s to %d: %s; behind the fastest known set %s, was %s; levels not used %+.2f%%  %d sims %.0fs' % (cls, spec, up, name,
              ' '.join('L%d/%d %.2f (%s)' % (L, s, y, n) for (L, s, _), n, y in zip(full, src, g1)), ' '.join('%.2f' % x for x in g0), dh, J.n[0], time.time() - t), flush=True)


if __name__ == '__main__':
    for x in argv[1:] or sorted({r['cls'] + ':' + r['spec'] for r in ROWS}): shared(lambda: run(*x.split(':')), 'rival_%s_%s.json' % tuple(x.split(':')))
