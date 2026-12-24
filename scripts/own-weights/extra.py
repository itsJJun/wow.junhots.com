#!/usr/bin/env python3
"""What Expertise and Health per 5 sec. are worth to every damage spec (23 Dec: 20 and 65 of our items have them, no score counted
them): how much faster a set levels with some of it, over what one point of the spec's main stat adds there. Put in by
effects_in.py as `extra`, on top of the tuned weights (tune.py and learn.py don't move them).
  OW_OUT=... python3 extra.py [CLASS:spec ...]   -> $OW_OUT/extra_<CLASS>_<spec>.json {bracket: {stat: weight}}"""
import json, math, os, sys
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
import lvl
import tune as U
T, BT = U.T, U.BT
lvl.ITERS = 1500
NOT = ('protection', 'bear', 'holy', 'discipline', 'restoration', 'survivalmelee')   # (tanks and healers: tank_heal.py's job)
SEEDS = ('42', '1007'); AMT = {'exprtng': 20, 'healthrgn': 20}


def run(cls, spec):
    C, pool = U.setup(cls, spec, 2); out = {}; lo = 1
    for up, w in T.W[cls][spec]['b']:
        b = min(60, up); L = max(10, (lo + b + 1) // 2) if up < 60 else 60; lo = up + 1
        w = {k: v for k, v in w.items() if k not in ('fx', 'fo')}; ref = max((m for m in U.MAIN if w.get(m)), key=lambda m: w[m])
        p = [y for y in pool if T.usable(y, T.CLASS_ID[cls], L, C['race'])]; a = T.picks(p, w, U.at(C, L)); D = max(8, L // 2); r = {}
        for key, v in [('', 0), (ref, D)] + [(k, max(4, round(n * L / 60))) for k, n in AMT.items() if k != 'exprtng' or C.get('phys')]:
            s = []
            for lvl.SEED in SEEDS: s.append(math.log(BT.judge(C, L, a + [(None, dict(i=-1, c=4, v=0, st={key: v} if v else {}, n=''), None)], [0])))
            r[key] = (sum(s) / len(s), v)
        base = r.pop('')[0]; sl = (r[ref][0] - base) / (D * w[ref]); q = {}
        for k in AMT:
            if k in r and sl > 0:
                g = r[k][0] - base; q[k] = round(max(0.0, g) / r[k][1] / sl, 3)
                if g < 0.0005: q[k] = 0
        out[str(up)] = q; json.dump(out, open(os.path.join(U.OUT, 'extra_%s_%s.json' % (cls, spec)), 'w'))
        print(cls, spec, up, ref, w[ref], q, 'hit %s spi %s' % (w.get('hitPct'), w.get('spi')), flush=True)


if __name__ == '__main__':
    for a in argv or ['%s:%s' % (c, s) for c, v in T.W.items() for s in v if (T.classes.ALL.get(c, {}).get(s) or c == 'WARLOCK') and s not in NOT]: run(*a.split(':'))
