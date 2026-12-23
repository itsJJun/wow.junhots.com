"""Polish pass on the sim-checked table (v3, 5 Dec).

best_table.py only tries armor the bracket weights rank near the top of a slot (NEAR, MAXALT). An item the weights
undervalue at this level is never tried (rogue 28: Tunic of Westfall, +0.30% in the sim, below the cut). This pass asks the
sim itself what each stat is worth with the gear you'd have at that level (one probe per stat: the set plus a median-sized
dose of that stat), ranks every item in each armor slot by those local values, and judges the top ones that the local
values say beat what's there. Accepted only when the full-set sim says faster (GAIN). Walks levels in order, so a better
set carries to the next level like in best_table.py. No FLB data is read here.
  python3 polish.py CLASS:spec[,CLASS:spec...] [side=1|2|both] [from=10] [to=60]
Updates table/<CLASS>_<spec>_<side>.json in place: v=3, pol = swaps made at that level."""
import json, os, statistics, sys, time
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
import pool as T
import best_table as BT
VERSION = 3; TOP = 2; FULL_EVERY = 5
HERE = os.path.dirname(os.path.abspath(__file__))

def ent(i): return dict(T.OURS_BY_ID[i], st=T.OURS_BY_ID[i].get('st') or {})

def stat_keys(by, lock):
    vals = {}
    for its in by.values():
        for x in its:
            for k, v in (x.get('st') or {}).items():
                if v and (k in BT.LOCK_KEY if lock else (k in T.KEYMAP and k != 'splheal')): vals.setdefault(k, []).append(abs(v))
    return {k: statistics.median(v) for k, v in vals.items() if len(v) >= 3}

def local_weights(C, L, a, amt, n):
    base = BT.judge(C, L, a, n); lw = {}
    for k, v in amt.items():
        probe = (None, {'i': -1, 'st': {k: v}}, 'probe')
        lw[k] = (BT.judge(C, L, a + [probe], n) - base) / v
    return lw

def lscore(x, lw): return sum(v * lw.get(k, 0) for k, v in (x.get('st') or {}).items())

def polish_pass(C, L, a, by, lw, n, best):
    swaps = 0
    for j in range(len(a)):
        s, x, kind = a[j]
        if s is not None: continue
        taken = {y['i'] for _, y, _ in a}; cur = lscore(x, lw)
        alts = sorted((y for y in by.get(BT.armor_slot(x), []) if y['i'] not in taken and lscore(y, lw) > cur), key=lambda y: -lscore(y, lw))
        for y in alts[:TOP]:
            c = list(a); c[j] = (s, y, kind); k = BT.judge(C, L, c, n)
            if k > best * BT.GAIN: best, a, swaps = k, c, swaps + 1
    return a, best, swaps

def run(cls, spec, side, lo, hi):
    C = BT.lock_cfg(spec) if cls == 'WARLOCK' else T.classes.ALL[cls][spec]; cid = T.CLASS_ID[cls]
    T.CID_NOW[0] = cid; T.RACE_NOW[0] = T.RACE_BIT.get(C['race'], 1)
    path = os.path.join(BT.OUT, '%s_%s_%d.json' % (cls, spec, side))
    res = json.load(open(path))
    if any(v.get('how') == 'weights' for v in res.values()): print('weights-only list, skipped', cls, spec, side); return
    allp = []
    for x in T.D['items']:
        o = T.ours_obtain(x, side)
        if o is not None: allp.append(dict(x, r=o, st=x.get('st') or {}))
    brk = {u + 1 for u, _ in T.W[cls][spec]['b']}
    prev, lw = None, None
    for L in range(lo, hi + 1):
        if str(L) not in res: continue
        r = res[str(L)]
        a = [(s, ent(i), k) for s, i, k in r['set']]
        bad = [j for j, (s, x, _) in enumerate(a) if s is None and x.get('rs')]   # profession-only picks (built before usable() left them out)
        if r.get('v') == VERSION and not bad: prev = a; continue
        t = time.time(); n = [0]
        pool = [x for x in allp if T.usable(x, cid, L, C['race'])]
        ids = {x['i'] for x in pool}
        by = {}
        for x in pool:
            if x['c'] == 4 and BT.armor_slot(x): by.setdefault(BT.armor_slot(x), []).append(x)
        fixed = 0
        if bad:   # replace each by the sim's own pick among the top local-weight items for that slot
            lw = local_weights(C, L, a, stat_keys(by, C.get('lock')), n)
            for j in bad:
                s0, x0, kind = a[j]
                taken = {y['i'] for _, y, _ in a}
                alts = sorted((y for y in by.get(BT.armor_slot(x0), []) if y['i'] not in taken), key=lambda y: -lscore(y, lw))[:3]
                tries = [(BT.judge(C, L, a[:j] + [(s0, y, kind)] + a[j + 1:], n), y) for y in alts]
                if tries: a = a[:j] + [(s0, max(tries, key=lambda q: q[0])[1], kind)] + a[j + 1:]; fixed += 1
        best = BT.judge(C, L, a, n); k0 = best
        if prev:   # the polished set of the level before (its armor, this level's weapons)
            c = [p for p in prev if p[0] is None and p[1]['i'] in ids] + [p for p in a if p[0] is not None]
            if len([p for p in c if p[0] is None]) == len([p for p in a if p[0] is None]) and [p[1]['i'] for p in c] != [p[1]['i'] for p in a]:
                kc = BT.judge(C, L, c, n)
                if kc > best * BT.GAIN: a, best = c, kc
        full = lw is None or L in brk or (L - lo) % FULL_EVERY == 0 or bool(bad)
        if full: lw = local_weights(C, L, a, stat_keys(by, C.get('lock')), n)
        swaps = 0
        for _ in range(2 if full else 1):
            a, best, sw = polish_pass(C, L, a, by, lw, n, best); swaps += sw
            if not sw: break
        r.update(set=[(s, x['i'], kind) for s, x, kind in a], k=round(best, 3), v=VERSION, pol=swaps, sims=r.get('sims', 0) + n[0])
        json.dump(res, open(path, 'w'), separators=(',', ':'))
        print('%s %s side %d L%d: %.2f -> %.2f (%+.2f%%) %d swaps %d sims %.0fs%s%s' % (cls, spec, side, L, k0, best, 100 * (best / k0 - 1), swaps, n[0], time.time() - t, ' full' if full else '', ' (%d profession items replaced)' % fixed if fixed else ''), flush=True)
        prev = a

if __name__ == '__main__':
    opt = dict(a.split('=', 1) for a in argv[1:] if '=' in a)
    sides = [1, 2] if opt.get('side', 'both') == 'both' else [int(opt['side'])]
    for cs in argv[0].split(','):
        cls, spec = cs.split(':')
        for side in sides: run(cls, spec, side, int(opt.get('from', 10)), int(opt.get('to', 60)))
