#!/usr/bin/env python3
"""Regression checks for our leveling stat weights (run on every PR by .github/workflows/site-checks.yml). Each guards a
fix from the 5 Dec re-compare with Forever Leveling BiS 1.12.1 and GearQuest 1.4.6, so it can't quietly come back:

1. Spirit's health regen follows Forever's measured rule (regen.py), not the old private-server formula that valued Spirit
   up to 2x too high: known in-game ticks (Jun's level 48 Warlock; forum readings, level 8 Warrior, level 14 Paladin).
2. Enhancement Shamans score Nature/Fire spell damage and Retribution Paladins Holy spell damage (both were 0).
3. Melee and hunter weapons carry a weapon speed weight with the speed it was measured at (there was none).
4. Weapon speed weights may be below 0 and survive own_weights.py and sane.py (every other weight stays >= 0).
"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import regen, sane

bad = []
def ok(cond, msg):
    if not cond: bad.append(msg)

# 1. measured Forever ticks (standing, out of combat)
for cls, L, spi, tick, tol, who in [
        ('WARLOCK', 48, 118, 13.5, 0.06, "Jun's level 48 Warlock, 26 Nov"),
        ('WARRIOR', 8, 25, 12.0, 0.10, 'level 8 Warrior, forum 12 Oct'),
        ('PALADIN', 14, 30, 9.0, 0.10, 'level 14 Paladin, forum 12 Oct'),
        ('WARRIOR', 60, 100, 9.48 + 0.758 * 100, 0.02, 'level 60 Warrior, wowsims/forever EV-0158')]:
    got = regen.hp_tick(cls, spi, L)
    ok(abs(got - tick) <= tol * tick, 'Spirit health tick %s: %.1f, measured %.1f (%s)' % (cls, got, tick, who))
ok(regen.hp_tick('WARRIOR', 100, 60) - regen.hp_tick('WARRIOR', 99, 60) < 0.8, 'Warrior Spirit above 50 must give ~0.76 a tick, not 1.26')

W = json.load(open(os.path.join(HERE, 'own_weights.json')))['W']
def brackets(c, s): return [(up, st) for up, st in W[c][s]['b'] if up >= 20]

# 2. spell schools for melee hybrids
for up, st in brackets('SHAMAN', 'enhancement'):
    ok(st.get('natsplpwr', 0) > 0 or st.get('firsplpwr', 0) > 0, 'Enhancement up to %d scores no Nature/Fire spell damage' % up)
for up, st in brackets('PALADIN', 'retribution'):
    ok(st.get('holsplpwr', 0) > 0, 'Retribution up to %d scores no Holy spell damage' % up)

# 3. weapon speed
for c, s, key in [('WARRIOR', 'arms', 'speed'), ('WARRIOR', 'fury', 'speed'), ('ROGUE', 'combat', 'speed'),
                  ('SHAMAN', 'enhancement', 'speed'), ('HUNTER', 'marksmanship', 'rangedSpeed'), ('PALADIN', 'retribution', 'speed')]:
    for up, st in brackets(c, s):
        ok(key in st and key + 'Ref' in st, '%s %s up to %d has no %s weight' % (c, s, up, key))

# 4. negative speed passes the daily job's sanity check; other negatives don't
base = {k: 1.0 for k in ('str', 'agi', 'sta', 'int', 'spi', 'armor', 'atkpwr', 'hitPct', 'critPct', 'speed')}
def one(**kw): return {'W': {'X': {'y': {'b': [[9, dict(base, **kw)]]}}}}
ok(not sane.check(one(), one(speed=-1.0)), 'sane.py refuses a negative weapon speed weight')
ok(sane.check(one(), one(str=-1.0)), 'sane.py lets a negative Strength weight through')

for b in bad: print('FAIL', b)
print('stat weight checks: %d failed' % len(bad))
sys.exit(1 if bad else 0)
