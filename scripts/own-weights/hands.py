#!/usr/bin/env python3
"""After learn.py (23 Dec): two weapons or one two-hander, for the specs that may wear either (Fury, hunters).

`ohDps` is measured on somebody who already fights with two weapons: what one more point in the off hand adds. Taking up the
second weapon also costs something no single point shows: with two weapons every swing misses more often. So the score could
call a pair of one-handers better where the two-hander levels faster (Fury at 22: 6.8% slower than the sim's own set, 23 Dec).
Here, for each weight bracket, the best pair and the best two-hander the weights pick are both put through the leveling sim,
at three levels, for both sides, with everything open and with a random part of it, and `ohDps` is moved to the value whose
choice of hands loses the least. The levels between them say how much slower the picks were, and are, than the faster choice.
Run twice: before learn.py (on tune.py's weights, so whole sets are learned with the right hands) and after it.
  python3 hands.py first|last CLASS:spec ...      (same OW_OUT)
Writes $OW_OUT/hands1_ or hands_<CLASS>_<spec>.json: {bracket: {ohDps: [before, after], loss: [..], other: [..], report: [...]}}."""
import json, math, os, sys, time
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
import tune as U
from learn import claim, done, save, shared
T = U.T
STEPS = (0.08, 0.15, 0.3, 0.45, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.35, 1.5, 1.75, 2.0)
ENOUGH = 0.0015   # a change must save this much (a share of the leveling speed), else the value stays
LEAST = 0.08      # of the probes' value: a weapon in the off hand is never worth nothing


def pair(C, J, S):
    """[(level, pool, {ohDps step: picks' log speed}, faster of the two)]: loss(d) = how much slower than the faster hands."""
    def loss(w):
        out = []
        for L, p in S:
            k = math.log(J.kph(L, T.picks(p, w, U.at(C, L))))
            alt = [math.log(J.kph(L, T.picks(p, w, dict(C, wsets=[h])))) for h in ('2h', 'dual')]
            out.append(max(k, *alt) - k)
        return out
    return loss


def run(cls, spec, first):
    get = lambda n: json.load(open(os.path.join(U.OUT, '%s_%s_%s.json' % (n, cls, spec))))
    path = os.path.join(U.OUT, '%s_%s_%s.json' % ('hands1' if first else 'hands', cls, spec)); res = json.load(open(path)) if os.path.exists(path) else {}
    lr = get('tune' if first else 'learn'); pools = {}
    for s in (1, 2): C, pools[s] = U.setup(cls, spec, s)
    if not {'2h', 'dual'} <= set(C['wsets']): return print(cls, spec, 'has no choice of hands')
    lo = 1
    for up, old in T.W[cls][spec]['b']:
        lo0, lo = lo, up + 1
        if up < 20 or str(up) in res or str(up) not in lr or not old.get('ohDps'): continue   # (warriors and hunters learn the second weapon at 20; a hunter at range swings neither at 60)
        if str(up) in done(path) or not claim(path, up): continue   # (another run has it: learn.py)
        t = time.time(); r = lr[str(up)]; w = r['w'] if r['w'] and (not first or r['h1'] >= r['h0'] - 0.0005) else old; J = U.Judge(C); a, b = max(20, lo0), min(60, up)
        lv = sorted({a, (a + b) // 2, b}); held = [L for L in range(a, b + 1) if L not in lv] or lv
        S = U.samples(cls, C, pools, lv, 21, 6 if len(lv) > 1 else 2, 6); S2 = U.samples(cls, C, pools, held, 22, 4, 4)
        L1, L2 = pair(C, J, S), pair(C, J, S2); mean = lambda v: sum(v) / len(v)
        d0, base = w['ohDps'], old['ohDps']; v = sorted({round(base * x, 3) for x in STEPS} | {max(d0, round(LEAST * base, 3))})
        f = {x: mean(L1(dict(w, ohDps=x))) for x in v}; stay = max(d0, round(LEAST * base, 3))
        low = min(f.values()); x = min((x for x in v if f[x] <= low + 0.0002), key=lambda x: abs(x - stay))
        if f[stay] - f[x] < ENOUGH: x = stay
        w2 = dict(w, ohDps=x); h0, h1 = L2(w), L2(w2)
        if mean(h1) > mean(h0) + 0.0005: x, w2, h1 = stay, dict(w, ohDps=stay), h0   # (other levels say it is slower: stays)
        rep = []
        for L, s, o, n in r.get('report', ()):   # learn.py's own check, a set the sim searched, with the new hands
            p = [y for y in pools[s] if T.usable(y, T.CLASS_ID[cls], L, C['race'])]
            k0, k1 = (J.kph(L, T.picks(p, v, U.at(C, L))) for v in (w, w2)); rep.append([L, s, o, round(100 * ((1 + n / 100) * k1 / k0 - 1), 2)])
        res[str(up)] = dict(ohDps=[d0, w2['ohDps']], loss=[round(100 * f[stay], 2), round(100 * f[x], 2)], other=[round(100 * mean(h0), 2), round(100 * mean(h1), 2), round(100 * max(h1), 2)], report=rep, sims=J.n[0])
        save(path, up, res[str(up)])
        print('%s %s to %d: ohDps %.2f > %.2f; wrong hands cost %.2f%% > %.2f%%, on other levels %.2f%% > %.2f%% (worst %.2f%%); against the sim\'s set %s (was %s)  %d sims %.0fs' % (
            cls, spec, up, d0, w2['ohDps'], *res[str(up)]['loss'], *res[str(up)]['other'], ' '.join('L%d %+.2f' % (q[0], q[3]) for q in rep), ' '.join('%+.2f' % q[3] for q in r.get('report', ())), J.n[0], time.time() - t), flush=True)


if __name__ == '__main__':
    for x in argv[1:]: shared(lambda: run(*x.split(':'), argv[0] == 'first'), '%s_%s_%s.json' % ('hands1' if argv[0] == 'first' else 'hands', *x.split(':')))
