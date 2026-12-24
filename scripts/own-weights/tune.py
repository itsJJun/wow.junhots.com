#!/usr/bin/env python3
"""Measure the damage specs' stat weights again in the gear those weights pick (22 Dec).

runner.py and warlock.py say what one more point of a stat is worth on a typical kit. A stat can stop paying long before the
best gear: a level 30 Fury Warrior's first Spirit is worth 3.2 Strength each, the hundredth 0.7, so the best score was
healers' boots, and 6% slower (kills per hour, with eating, drinking and deaths) than what the full-set sim chose. So every
stat is measured a second time on the set the weights pick, the two are averaged, and once more on what the average picks.
The average (or the second reading alone) goes in only when whole sets it picks level faster: from everything open to you at
the bracket's levels, both sides, and from random thirds of it, as nobody has everything.

  python3 tune.py [CLASS:spec ...]     (all damage specs without one; needs MSE_ENGINE and OW_GEAR_DB, as run.sh sets them)
Reads own_weights.json, writes $OW_OUT/tune_<CLASS>_<spec>.json: {bracket: {w: the new weights or null, f: {...}}}; a
bracket already there is not done again. Tanks and healers have no kills to count: never tuned."""
import json, math, os, random, sys, time
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'best-list'))
import best_table as BT
import polish as PO
import pool as T
import lvl
at = T.classes.at
OUT = os.environ.get('OW_OUT', os.path.join(HERE, 'out'))
GAIN = 0.001       # the picked sets must level this much faster (0.1%) for new weights
MAIN = ('str', 'agi', 'atkpwr', 'rgdatkpwr', 'splpwr', 'shasplpwr', 'firsplpwr', 'frosplpwr', 'arcsplpwr', 'natsplpwr', 'holsplpwr')
SAME = {'spldmg': 'splpwr', 'splcritPct': 'critPct', 'splhitPct': 'hitPct', 'rgdhitPct': 'hitPct', 'feratkpwr': 'atkpwr'}   # tested as one stat (own_weights.aliases)


def setup(cls, spec, side):
    C = BT.lock_cfg(spec) if cls == 'WARLOCK' else T.classes.ALL[cls][spec]
    T.CID_NOW[0] = T.CLASS_ID[cls]; T.RACE_NOW[0] = T.RACE_BIT.get(C['race'], 1)
    out = []
    for x in T.D['items']:
        o = T.ours_obtain(x, side)
        if o is not None: out.append(dict(x, r=o, st=x.get('st') or {}))
    return C, out


def samples(cls, C, pools, lv, seed, full, part):
    """Ways the weights are used: everything open to you (full times) and a random third of it (part times), sides in turn."""
    rnd = random.Random('%s %s %s %s' % (cls, C.get('spec'), lv, seed)); out = []
    for n in range(full + part):
        L = lv[n % len(lv)]; pool = [x for x in pools[1 + (n + n // len(lv)) % 2] if T.usable(x, T.CLASS_ID[cls], L, C['race'])]
        out.append((L, pool if n < full else [x for x in pool if rnd.random() < 0.33]))
    return out


FX = ('fx', 'fo')   # item effects (effects.py): not weights, they stay as they are and count in every pick
def split(w): return {k: v for k, v in w.items() if k not in FX}, {k: w[k] for k in FX if k in w}

class Judge:
    def __init__(self, C, fx={}): self.C, self.seen, self.n, self.fx = C, {}, [0], fx
    def picks(self, p, w, L): return T.picks(p, dict(w, **self.fx), at(self.C, L))
    def kph(self, L, a):
        k = (L, tuple(sorted((str(s), x['i']) for s, x, _ in a)))
        if k not in self.seen: self.seen[k] = BT.judge(self.C, L, a, self.n)
        return self.seen[k]
    def f(self, S, w): return sum(math.log(max(1e-6, self.kph(L, self.picks(p, w, L)))) for L, p in S) / len(S)


def measure(C, L, pool, w, n, fx={}):
    """What one more point of each stat is worth on the set these weights pick, on w's scale (its main stats' values)."""
    a = T.picks(pool, dict(w, **fx), at(C, L)); by = {}
    for x in pool: by.setdefault(x['v'], []).append(x)
    amt = {k: 2 * v for k, v in PO.stat_keys(by, C.get('lock')).items() if k in w and k not in SAME}
    it = lvl.ITERS; lvl.ITERS = 2000
    try: lw = PO.local_weights(C, L, a, amt, n)
    finally: lvl.ITERS = it
    m = [k for k in MAIN if w.get(k) and k in lw]
    den = sum(lw[k] * lw[k] for k in m); sc = sum(w[k] * lw[k] for k in m) / den if den else 0
    if sc <= 0: return None
    out = dict(w)
    for k in w:
        q = SAME.get(k, k)
        if q in lw: out[k] = max(0.0, lw[q] * sc)
    return out


def tune(C, J, S, w):
    n = J.n; cand = {'typical gear': w}; mid = w
    mix = lambda a, b: {k: round((a[k] + b[k]) / 2, 3) for k in a}
    for i in range(2):
        L, pool = S[i]; m = measure(C, L, pool, mid, n, J.fx)
        if not m: break
        m0 = mix(m, m0) if i else m
        mid = mix(w, m0); cand['both %d' % (i + 1)] = mid
        if i: cand['picked gear'] = m0
    f = {k: J.f(S, v) for k, v in cand.items()}
    best = max(f, key=f.get)
    if f[best] < f['typical gear'] + GAIN: best = 'typical gear'
    return best, cand[best], f


def run(cls, spec):
    path = os.path.join(OUT, 'tune_%s_%s.json' % (cls, spec)); res = json.load(open(path)) if os.path.exists(path) else {}
    pools = {}
    for s in (1, 2): C, pools[s] = setup(cls, spec, s)
    lo = 1
    for up, w in T.W[cls][spec]['b']:
        lo0, lo = lo, up + 1
        if up < 10 or str(up) in res: continue
        t = time.time(); w, fx = split(w); J = Judge(C, fx); a, b = max(10, lo0), min(60, up)
        lv = sorted({a, (a + b) // 2, b}); held = [L for L in range(a, b + 1) if L not in lv] or lv
        S = samples(cls, C, pools, lv, 1, 4, 5)
        name, w2, f = tune(C, J, S, w)
        S2 = samples(cls, C, pools, held, 2, 2, 4)   # levels and random parts nothing was chosen on
        h0, h1 = J.f(S2, w), J.f(S2, w2)
        res[str(up)] = dict(w=w2 if w2 is not w else None, which=name, f=f, h0=h0, h1=h1, sims=J.n[0])
        json.dump(res, open(path, 'w'))
        ch = ' '.join('%s %.2f>%.2f' % (k, w[k], w2[k]) for k in w if abs(w[k] - w2[k]) > 0.05 * max(w[k], 0.2))
        pc = lambda x, y: 100 * (math.exp(x - y) - 1)
        print('%s %s to %d: %s %+.2f%% (other levels %+.2f%%) [%s] %s  %d sims %.0fs' % (cls, spec, up, name, pc(f[name], f['typical gear']), pc(h1, h0),
              ' '.join('%+.2f' % pc(v, f['typical gear']) for v in f.values()), ch, J.n[0], time.time() - t), flush=True)


if __name__ == '__main__':
    todo = [a.split(':') for a in argv] or [(c, s) for c, v in T.W.items() for s in v if BT.T.classes.ALL.get(c, {}).get(s) or c == 'WARLOCK']
    for c, s in todo: run(c, s)
