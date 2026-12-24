#!/usr/bin/env python3
"""Regression checks for our leveling stat weights (run on every PR by .github/workflows/site-checks.yml). Each guards a
fix from the 5 Dec re-compare with Forever Leveling BiS 1.12.1 and GearQuest 1.4.6, so it can't quietly come back:

1. Spirit's health regen follows Forever's measured rule (regen.py), not the old private-server formula that valued Spirit
   up to 2x too high: known in-game ticks (Jun's level 48 Warlock; forum readings, level 8 Warrior, level 14 Paladin).
2. Enhancement Shamans score Nature/Fire spell damage and Retribution Paladins Holy spell damage (both were 0).
3. Melee and hunter weapons carry a weapon speed weight with the speed it was measured at (there was none).
4. Weapon speed weights may be below 0 and survive own_weights.py and sane.py (every other weight stays >= 0).
5. Hunters keep only their best mana shots and may do any share of a kill with free shots, so under level 30 their mana
   stats stay under 15% of Agility; and the weights come from an engine with Forever's measured Spirit mana rule for every class.
6. Spirit stays below Agility for Rogues and ranged Hunters on every bracket (5 Dec board review). Ranged hunters
   55-59 are computed again (no longer held): the five-second rule (gen.FSR) fixed their Spirit spike. Warriors are left
   out on purpose: Forever's measured health regen (check 1) makes Spirit worth more than Strength there.
7. Level 60 is scored on boss fights, not leveling (gen.DUNGEON): no health back between fights, so warriors and rogues
   get no Spirit there; damage dealers still value Stamina (dying to raid-wide damage) and casters value hit (bosses are
   2-3 levels above you). check_caps.py (engine, run by run.sh) checks that hit stops counting past the cap.
8. Level 60 board review (5 Dec): ranged hunters stand at range at a boss, so their melee weapon's damage is worth ~0;
   running short of mana is a smooth split between two ways to fight (boss.mix), never all or nothing; Balance values
   mana there (its kit weapon was Energetic Rod, 48 mana back on every spell, so mana never counted; such weapons are
   left out of the weight kit, runner.ENERGIZERS).
9. A rogue with a dagger uses Backstab at a boss (boss.behind): every Sinister Strike and Hemorrhage becomes Backstab,
   so none fires in the energy gap below Backstab's cost; the leveling rotations stay without it.
10. The daily job checks engine.patch still fits the newest engine before building (12 Dec: it stopped fitting and every
    run failed for 5 days); when it doesn't, it opens an issue and skips the sims. engine.patch keeps both our changes.
11. The daily job keeps new weights on the branch own-weights/update for the next jj Gear release (22 Dec): it never changes
    the site by itself, or the site and jj Gear name different picks until the addon's next release.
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

# 5. hunters don't spend mana that slows their leveling (5 Dec): the sim keeps only the mana shots with the best damage per
#    mana and may do any share of a kill with free shots (auto shot, pet), paying Mend Pet mana for what the pet takes.
#    So below level 30 Spirit and mp5 stay under Agility (they were 2-3x Agility when the sim fired every shot on every
#    mob) and Intellect next to nothing, except Marksmanship, whose Careful Aim talent turns Intellect into ranged attack
#    power. Until 23 Dec Spirit and mp5 were held under 15% of Agility: measured on whole sets at 20 to 24, both sides, they
#    are worth half of it (+0.7 to +1.0% faster, better on all 30 lists).
for s in ('marksmanship', 'beastmastery', 'survival'):
    for up, st in W['HUNTER'][s]['b']:
        if 20 <= up <= 29:
            agi = st.get('agi', 1)
            for k, m in (('spi', 0.81), ('manargn', 0.81)) + (() if s == 'marksmanship' else (('int', 0.15),)):
                ok(st.get(k, 0) < m * agi, 'Hunter %s up to %d: %s %.2f vs Agility %.2f (mana shots slow leveling)' % (s, up, k, st.get(k, 0), agi))
ok(json.load(open(os.path.join(HERE, 'own_weights.json')))['meta'].get('commit', '')[:7] not in ('27573ac',),
   'weights come from engine 27573ac, which gives hunters, paladins, druids and warlocks the old Spirit mana rule (EV-0253)')

# 6. Spirit below Agility on every bracket (5 Dec board review)
for c, specs in (('ROGUE', ('combat', 'assassination', 'subtlety')), ('HUNTER', ('marksmanship', 'beastmastery', 'survival'))):
    for s in specs:
        for up, st in W[c][s]['b']:
            ok(st.get('spi', 0) < st.get('agi', 0) or up < 10, '%s %s up to %d: Spirit %.2f is not below Agility %.2f' % (c, s, up, st.get('spi', 0), st.get('agi', 0)))
for c, specs in json.load(open(os.path.join(HERE, 'held.json')))['W'].items():
    for s, h in specs.items():
        ok(h['from'] >= 50 or s == 'survivalmelee', 'held.json holds %s %s from level %d: only level 50+ (and Survival melee) may be held' % (c, s, h['from']))

# 7. level 60 = boss fights
ROLE = {('WARRIOR', 'protection'), ('PALADIN', 'protection'), ('PALADIN', 'holy'), ('DRUID', 'bear'), ('DRUID', 'restoration'),
        ('PRIEST', 'holy'), ('PRIEST', 'discipline'), ('SHAMAN', 'restoration'), ('HUNTER', 'survivalmelee')}
for c, specs in W.items():
    for s, v in specs.items():
        if (c, s) in ROLE: continue
        up, st = v['b'][-1]
        ok(up == 60 and st.get('sta', 0) > 0, '%s %s at level 60: Stamina %.2f (dying to raid-wide damage gives it a value)' % (c, s, st.get('sta', 0)))
        if c in ('WARRIOR', 'ROGUE'): ok(st.get('spi', 0) == 0, '%s %s at level 60: Spirit %.2f (no health back between boss fights)' % (c, s, st.get('spi', 0)))
for c, s in (('MAGE', 'arcane'), ('PRIEST', 'shadow'), ('WARLOCK', 'demonology'), ('DRUID', 'balance'), ('SHAMAN', 'elemental')):
    ok(W[c][s]['b'][-1][1].get('hitPct', 0) > 1.0, '%s %s at level 60: hit %.2f against a boss 2-3 levels up' % (c, s, W[c][s]['b'][-1][1].get('hitPct', 0)))

# 8. level 60 board review
from boss import mix
for s in ('beastmastery', 'marksmanship', 'survival'):
    st = W['HUNTER'][s]['b'][-1][1]
    ok(st.get('dps', 0) <= 0.02 * st.get('rangedDps', 0), 'HUNTER %s at level 60: melee weapon damage %.2f vs ranged %.2f (a hunter stands at range at a boss)' % (s, st.get('dps', 0), st.get('rangedDps', 0)))
lo, hi, D = (200.0, 5.0), (300.0, 50.0), 240.0
ys = [mix(D, M, lo, hi) for M in range(0, 15001)]   # 1 mana steps
ok(all(y2 >= y1 - 1e-9 for y1, y2 in zip(ys, ys[1:])), 'boss.mix: more mana must never do less damage')
ok(max(y2 - y1 for y1, y2 in zip(ys, ys[1:])) < 0.5, 'boss.mix: no jump as mana runs short (all or nothing)')
ok(abs(mix(D, hi[1] * D, lo, hi) - hi[0]) < 1e-9 and abs(mix(D, lo[1] * D, lo, hi) - lo[0]) < 1e-9, 'boss.mix: ends at each tier')
ok(W['DRUID']['balance']['b'][-1][1].get('manargn', 0) > 0, 'DRUID balance at level 60: mp5 %.2f (mana must count at a boss)' % W['DRUID']['balance']['b'][-1][1].get('manargn', 0))

# 9. a rogue with a dagger Backstabs a boss (5 Dec): every Sinister Strike and Hemorrhage becomes Backstab, none is left to
#    fire between their cost and Backstab's (a first try kept Sinister Strike and cast Backstab twice a fight)
import apls
from boss import behind, BACKSTAB, FILLERS
ids = lambda rot: [x['action'].get('castSpell', {}).get('spellId', {}).get('spellId') for x in rot['priorityList']]
for name in ('ROGUE_SS', 'ROGUE_HEMO'):
    rot = getattr(apls, name)
    ok(BACKSTAB in ids(behind(rot)) and not set(FILLERS) & set(ids(behind(rot))), 'boss.behind(apls.%s): Backstab replaces every Sinister Strike and Hemorrhage' % name)
    ok(BACKSTAB not in ids(rot), 'boss.behind must not change apls.%s itself (leveling: the mob faces you)' % name)
ok(ids(behind(apls.WARRIOR_DPS)) == ids(apls.WARRIOR_DPS), 'boss.behind leaves other rotations alone')

# 10. engine.patch drift (12 Dec): the engine's author rewrote the lines engine.patch edits and every daily run failed
#     at "Build engine" for 5 days. The job must check the patch fits before building, warn with an issue and skip
#     the sims (never a half-built run), and the patch must keep both of our changes.
import re
wf = open(os.path.join(HERE, '..', '..', '.github', 'workflows', 'own-weights.yml')).read()
steps = re.findall(r'^      - (?:name: (.+)|uses: )', wf, re.M)
ok('Does our engine patch still fit?' in steps and steps.index('Does our engine patch still fit?') < steps.index('Build engine'),
   'own-weights.yml: "Does our engine patch still fit?" must run before "Build engine"')
for name in ('Build engine', 'Run the sims', 'Whose picks change?', 'Keep them for the next release'):
    m = re.search(r'- name: %s\n(?:        id: .+\n)?        if: (.+)' % re.escape(name), wf)
    ok(m and "steps.fit.outputs.ok == '1'" in m.group(1), 'own-weights.yml: "%s" must only run when the patch fits' % name)
pt = open(os.path.join(HERE, 'engine.patch')).read()
ok(re.findall(r'^\+\+\+ b/(\S+)', pt, re.M) == ['src/prepare/character.rs', 'src/prepare/items.rs'] and 'MSE_SPEED_OVERRIDE' in pt
   and 'index != 4' in pt and 'index != 5' in pt, 'engine.patch: must keep both changes (bonus hit/crit/dodge/parry %%, MSE_SPEED_OVERRIDE)')

# 11. new weights wait for the jj Gear release, which takes them for the site and the addon together (take.sh)
ok('gh pr create' not in wf and 'gh pr merge' not in wf, 'own-weights.yml: must not open or merge a PR, a jj Gear release takes the weights')
ok(set(re.findall(r'git push (.+)', wf)) == {'origin --delete own-weights/update', '-f origin own-weights/update'},
   'own-weights.yml: may push only the branch own-weights/update')
ok(re.findall(r'git add (\S+)', wf) == ['"$f"'] and 'f=scripts/own-weights/own_weights.json' in wf,
   'own-weights.yml: keeps the weights file alone (the release builds the rest)')

# 12. two weapons (23 Dec): the sim gave warriors and hunters below 20 a second weapon, which no trainer teaches them yet, and
#     a bracket measured with a two-hander had no off-hand weight, which the smoothing read as 0 (Marksmanship 25-29: 0.48).
#     hands.py then sets it from whole sets.
from boss import at
for c, lv in (('WARRIOR', 20), ('HUNTER', 20), ('ROGUE', 10)):
    for ws in (['dual'], ['2h', 'dual']):
        C = dict(cls=c, wsets=ws)
        ok('dual' not in at(C, lv - 1)['wsets'] and at(C, lv - 1)['wsets'] and at(C, lv) is C, '%s: Dual Wield is taught at %d' % (c, lv))
    for s in W[c]:
        if not any('ohDps' in st for _, st in W[c][s]['b']): continue
        for up, st in W[c][s]['b']:
            if up >= lv and st.get('dps'):
                q = st.get('ohDps', 0) / st['dps']
                ok(0.02 < q < 1.0, '%s %s up to %d: an off-hand weapon counts %.2f of a main hand' % (c, s, up, q))

# 13. hunters (23 Dec, live since 5 Dec): "+18 Attack Power" on gear is ranged attack power too (the game's equip spells state
#     both), but the probes raise the two apart, so it counted 0.3 to 1.7 instead of 1 to 2.7, and nothing at 60. And a hunter
#     with a pet stays at range: the sim's rotation ran in and out for melee swings, so a melee weapon's damage counted a third
#     of the bow's (at 20 a harpoon for its damage came before a staff that levels 2% faster)
for s in W['HUNTER']:
    for up, st in W['HUNTER'][s]['b']:
        ok(st.get('atkpwr', 0) >= st['rgdatkpwr'] + 0.99 * st.get('str', 0), 'HUNTER %s up to %d: attack power on gear %.2f, but the bow\'s half alone is worth %.2f' % (s, up, st.get('atkpwr', 0), st['rgdatkpwr']))
        if s != 'survivalmelee' and up >= 10:
            ok(0 < st.get('dps', 0) <= 0.02 * st['rangedDps'], 'HUNTER %s up to %d: melee weapon damage %.2f vs ranged %.2f (a hunter with a pet stays at range)' % (s, up, st.get('dps', 0), st['rangedDps']))
            ok(not st.get('speed'), 'HUNTER %s up to %d: a melee weapon at range has no swing speed that counts' % (s, up))

# 14. item effects (23 Dec): a Use, a proc or a chance on hit had no worth at all, so Combat at 52 passed over Dragon's Call (4% faster
#     there). Every damage spec has measured ones (effects.py), and the sword counts for a rogue in its best levels. A dagger's
#     effect is measured with Backstab in both runs: with Sinister Strike in the twin's, Black Amnesty was 6% better than itself.
E = json.load(open(os.path.join(HERE, 'effects.json')))
for c, specs in W.items():
    for s, v in specs.items():
        if (c, s) in ROLE:
            ok(not any('fx' in st for _, st in v['b']), '%s %s: effects are measured for damage specs only' % (c, s)); continue
        ok(any(st.get('fx') for up, st in v['b'] if up >= 44), '%s %s: no item effect has a measured worth (effects.py)' % (c, s))
        for up, st in v['b']:
            for h in ('fx', 'fo'):
                ok(all(x >= 0 for x in st.get(h, {}).values()), '%s %s up to %d: an item effect with a worth below 0' % (c, s, up))
for up, st in W['ROGUE']['combat']['b']:
    if up == 54: ok(st.get('fx', {}).get('10847', 0) > 50, "ROGUE combat up to 54: Dragon's Call's whelp counts %s" % st.get('fx', {}).get('10847'))
    ok(st.get('fx', {}).get("19166", 0) <= 5, 'ROGUE combat up to %d: Black Amnesty counts %s (Backstab in one run only?)' % (up, st.get('fx', {}).get("19166")))
ok(18321 in E['guess'], "effects.json: Energetic Rod says \"chance\" and the game's files state 100%: its worth is an estimate")

# (reviewer 0.2.66: "counted, worth nothing" for all 20 specs = its Use was never pressed; Force of Will: +8% speed for some, nothing for a rogue)
FXV = {}
for c in W:
    for s, v in W[c].items():
        for up, st in v['b']:
            for h in ('fx', 'fo'):
                for i, x in st.get(h, {}).items(): FXV[i] = max(FXV.get(i, 0), x)
ok(FXV and all(x > 0 for x in FXV.values()), 'item effects counted as nothing for everyone: %s' % [i for i, x in FXV.items() if x <= 0])
ok('11810' not in FXV and '13382' not in FXV, 'Force of Will or Cannonball Runner has a worth again: see effects_in.py OUT')

# 15. pets count once (23 Dec): the engine's damage a second of a player has the pets' in it, and the sims added the pets' once more:
#     hunters and warlocks looked faster than they are, and their own damage worth less beside Stamina and mana
from boss import own_and_pet
ok(own_and_pet({'dps': {'avg': 125.2}, 'pets': [{'dps': {'avg': 56.8}}, {}]}) == (125.2 - 56.8, 56.8), 'boss.own_and_pet: a pet counts twice')
ok(own_and_pet({'dps': {'avg': 90.0}}) == (90.0, 0), 'boss.own_and_pet: no pet')
for f in ('gen.py', 'lvl.py'):
    t = open(os.path.join(HERE, f)).read()
    ok("['dps']['avg']" not in t and "get('dps')" not in t and 'own_and_pet(p)' in t, '%s reads a player\'s damage without own_and_pet' % f)

for b in bad: print('FAIL', b)
print('stat weight checks: %d failed' % len(bad))
sys.exit(1 if bad else 0)
