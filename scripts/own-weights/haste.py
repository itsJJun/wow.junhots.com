#!/usr/bin/env python3
"""What 1% haste (attack and casting speed, as Enchant Gloves - Minor Haste gives) is worth to every damage spec: no item had it when
the scores were made, so an enchant with it scored 0. The set the spec's weights pick goes through the leveling sim (at 60: boss
fights) with 1, 3, 5 and 7% more speed, three rolls of the dice each; the slope between them, over what one point of the spec's main stat
adds there. Never from 0%: a 3.0 second swing falls in step with the 1.5 second global cooldown there, and the first bit of haste breaks a
rhythm nobody plays to (an Enhancement Shaman's first 1% read -1%, every one after it +0.2%).
A wand shoots faster too (the sims take a wand as damage a second); a hunter's or warlock's pet does not.
--tanks: the tanks, by tank_heal.py's way (dungeon pulls an hour) -> $OW_OUT/haste_tanks.json {CLASS: {spec: {bracket: weight}}}
Healers: not here. Casting faster heals no more per mana, and mana is what our healer score counts (tank_heal.py).
  OW_OUT=... python3 haste.py [CLASS:spec ...]   -> $OW_OUT/haste_<CLASS>_<spec>.json {bracket: [weight, % faster for 1%, noise of that, level]}"""
import json, math, os, sys
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
import lvl
import tune as U
T, BT = U.T, U.BT
lvl.ITERS = 1500
NOT = ('protection', 'bear', 'holy', 'discipline', 'restoration')   # (tanks and healers)
SEEDS = ('42', '1007', '7919'); STEPS = (1, 3, 5, 7)


def faster(a, h):
    """The set with h% haste on top; its wand shoots that much faster."""
    a = [(s, dict(x, w=[x['w'][0] * (1 + h / 100)] + x['w'][1:]) if s == 'wand' else x, k) for s, x, k in a]
    return a + [(None, dict(i=-1, c=4, v=0, st={'haste': h}, n=''), None)]


def run(cls, spec):
    C, pool = U.setup(cls, spec, 2); out = {}; lo = 1
    for up, w in T.W[cls][spec]['b']:
        b = min(60, up); L = max(10, (lo + b + 1) // 2) if up < 60 else 60; lo = up + 1
        w = {k: v for k, v in w.items() if k not in ('fx', 'fo')}; ref = max((m for m in U.MAIN if w.get(m)), key=lambda m: w[m])
        p = [y for y in pool if T.usable(y, T.CLASS_ID[cls], L, C['race'])]; a = T.picks(p, w, U.at(C, L)); D = max(8, L // 2); sl = []; hs = []
        for lvl.SEED in SEEDS:
            f = lambda x: math.log(BT.judge(C, L, x, [0]))
            k0 = f(a); sl.append((f(a + [(None, dict(i=-1, c=4, v=0, st={ref: D}, n=''), None)]) - k0) / (D * w[ref]))
            mid = sum(STEPS) / len(STEPS); hs.append(sum((h - mid) * f(faster(a, h)) for h in STEPS) / sum((h - mid) ** 2 for h in STEPS))
        m = sum(hs) / 3; s = sum(sl) / 3; se = math.sqrt(sum((v - m) ** 2 for v in hs) / 6)
        out[str(up)] = [round(max(0, m) / s, 2) if s > 0 and m > 2 * se else 0, round(100 * m, 2), round(100 * se, 2), L]
        json.dump(out, open(os.path.join(U.OUT, 'haste_%s_%s.json' % (cls, spec)), 'w'))
        print(cls, spec, up, ref, out[str(up)], 'hit %s crit %s' % (w.get('hitPct'), w.get('critPct')), flush=True)


def tanks():
    import tank_heal as TH
    cfg = TH.configs
    def only():   # (the ref and haste alone)
        t, h = cfg(); return {k: dict(C, delta={C['ref']: 20, 'haste': 4}) for k, C in t.items()}, h
    TH.configs = only; lvl.ITERS = 3000; all_ = []
    # 24 to 36 seconds: in a pull of exactly 30 a bear's 2.5 second swing fits one time more from 1% on, and no second one until 8% (a level 60
    # bear read 14.9 from 0% and 0 from 1%). The damage specs' judge spreads its fights already (pool.py JUDGE_DUR_VAR)
    TH.gen.DUR_VAR = 0.2
    gear = TH.gear_at; TH.gear_at = lambda *a, **k: dict(gear(*a, **k), haste=1)   # (from 1% to 5%, see above)
    for lvl.SEED in SEEDS: all_.append(TH.run_all(['WARRIOR:protection', 'PALADIN:protection', 'DRUID:bear']))
    out = {}
    for (cls, spec), (o, _) in all_[0].items():
        by = [dict(r[(cls, spec)][0]['b']) for r in all_]
        out.setdefault(cls, {})[spec] = {str(up): round(sum(b[up].get('haste', 0) for b in by) / len(by), 2) for up, _ in o['b']}; print(cls, spec, out[cls][spec], flush=True)
    json.dump(out, open(os.path.join(U.OUT, 'haste_tanks.json'), 'w'))


if __name__ == '__main__':
    if argv == ['--tanks']: tanks(); sys.exit()
    for a in argv or ['%s:%s' % (c, s) for c, v in T.W.items() for s in v if (T.classes.ALL.get(c, {}).get(s) or c == 'WARLOCK') and s not in NOT]: run(*a.split(':'))
