#!/usr/bin/env python3
"""What each stat does to a tank's threat, for jj Gear's "less threat" line (0.2.66): the tank sims of tank_heal.py at the
same typical gear, one stat up at a time; the change in threat per second, in percent of the whole, for one more point.
The weights themselves count threat only while the group is held back by it, so a set can score higher and hold less.
  MSE_ENGINE=... OW_OUT=out python3 threat.py [CLASS:spec ...]  ->  threat.json  {CLASS: {spec: [[up to level, {stat: % per point}], ...]}}"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lvl, gen, runner, tank_heal as th
from run_class import talents_at
from tank_heal import FIRST, LEVELS, TANK_SITE

def at(C, L):
    g = th.gear_at(C, L); wpn, _ = runner.weapons(C, L) or ({}, [])
    tal = talents_at(C['talents'], C['main'], L); const = gen.consts(C, L, g, wpn, tal)
    tps = lambda bonus=None, strike=None: th.tank_fight(th.tank_request(C, L, g, wpn, tal, bonus, const, strike=strike))['tps']
    t0 = tps(); out = {}
    # twice the step of the weights: threat has little noise left at 2% to 5% changes
    for s, d in C['delta'].items(): out[s] = (tps({s: 2 * d}) / t0 - 1) * 100 / (2 * d)
    if gen.MH in wpn and wpn[gen.MH][2] in ('1h', '2h'):
        dmg = gen.STRIKE[wpn[gen.MH][2]][1]
        spd = C.get('form_speed') or next(x['w'][1] for x in runner.DB['items'] if x['i'] == wpn[gen.MH][0])
        out['dps'] = (tps(None, {gen.MH}) / t0 - 1) * 100 / (dmg / spd)
    res = {}
    for s, v in out.items():
        for key in TANK_SITE.get(s, [s]) + (['feratkpwr'] if s == 'ap' and C['cls'] == 'DRUID' else []):
            if abs(v) >= 0.0005: res[key] = round(v, 4)
    return t0, res

if __name__ == '__main__':
    lvl.TMP = os.path.join(lvl.OUT, 'req_threat_%d.json' % os.getpid()); lvl.ITERS = int(os.environ.get('ITERS', 3000))
    p = os.path.join(lvl.OUT, 'threat.json'); R = json.load(open(p)) if os.path.exists(p) else {}
    for (cls, spec), C in th.configs()[0].items():
        if sys.argv[1:] and '%s:%s' % (cls, spec) not in sys.argv[1:]: continue
        rows = []
        for up, L in [FIRST] + LEVELS:
            t = time.time(); t0, w = at(C, L); rows.append([up, w])
            print(cls, spec, 'L%d tps %.1f' % (L, t0), w, '%.0fs' % (time.time() - t), flush=True)
        R.setdefault(cls, {})[spec] = rows
        json.dump(R, open(p, 'w'))
