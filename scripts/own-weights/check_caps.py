#!/usr/bin/env python3
"""Engine check for the level 60 boss model (gen.DUNGEON), run by run.sh (needs MSE_ENGINE): Hit is worth little once
past the hit cap against a boss 2-3 levels above you. For each spec, 1% hit at the kit's own hit vs 1% hit 20% higher;
the second must be under 15% of the first. (Fury is left out: dual-wield white hits only cap near 28%.)"""
import copy, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lvl
lvl.ITERS = 2000
lvl.TMP = os.path.join(lvl.OUT, 'req_caps_%d.json' % os.getpid())
import runner, gen, classes
from run_class import talents_at

bad = []
for cls, spec, key in (('MAGE', 'frost', 'hitP'), ('DRUID', 'balance', 'hitP'), ('HUNTER', 'survival', 'mhitP')):
    C = classes.ALL[cls][spec]; L = 60
    g = runner.gear_at(C, L); wpn, _ = runner.weapons(C, L) or ({}, []); tal = talents_at(C['talents'], C['main'], L)
    k0, cal = gen.kph(C, L, g, wpn, tal)
    K = lambda extra: gen.kph(C, L, g, wpn, tal, bonus={key: extra} if extra else None, cal=copy.deepcopy(cal))[0]
    at_kit = (K(2) - k0) / 2; past = (K(22) - K(20)) / 2
    ok = at_kit > 0 and past < 0.15 * at_kit
    print('%s %s: 1%% hit %.2f at the kit, %.2f past the cap %s' % (cls, spec, at_kit, past, 'ok' if ok else 'FAIL'))
    if not ok: bad.append(spec)
sys.exit(1 if bad else 0)
