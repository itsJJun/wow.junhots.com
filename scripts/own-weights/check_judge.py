#!/usr/bin/env python3
"""The whole-set judge must notice health and armor (23 Dec: every set had been given the same number of deaths, so Stamina
looked worthless in the full-set search, for every class but warlocks; and a hunter behind a pet never died at all).
For every damage spec, at three levels: typical gear, then the same gear with Stamina on one piece (a point a level), ten times
that in armor, or as much Stamina less. More must level faster, less slower; armor counts below 60 only (boss damage nobody can stop at 60)."""
import os, sys
sys.argv = sys.argv[:1] + sys.argv[1:]; only = [a for a in sys.argv[1:] if ':' in a]; sys.argv = sys.argv[:1]
import tune as U
import lvl, gen
T, BT = U.T, U.BT; bad = []; n = 0
# the damage a fight counts (own + pet) must be the sum of its parts, everything the player and their pets do (23 Dec: the engine's
# number for a player has the pet in it, and it was added once more; Dragon's Call is worn too, for its whelp)
SEEN = []; run0 = lvl.run
def run(r, cmd='sim'):
    d = run0(r, cmd)
    # (a mage at 60 is tried with other spells too, one of them does nothing: the last fight with damage in it)
    # (... or next to nothing: a fight under a tenth of the best one tried isn't the one that counts)
    avg = d['result']['raidMetrics'].get('dps', {}).get('avg') if cmd == 'sim' and r['simOptions']['iterations'] > 1 else 0
    if avg and (not SEEN or avg > SEEN[0][2] / 10): SEEN[:] = [(r, d['result'], max(avg, SEEN[0][2] if SEEN else 0))]
    return d
lvl.run = gen.run = run
def parts(C):
    r, d, _ = SEEN[0]; p = d['raidMetrics']['parties'][0]['players'][0]; it = d['iterationsDone'] * r['encounter']['duration']
    dmg = lambda u: sum(z.get('damage', 0) for m in u['actions'] for z in m['targets']) / it
    run_ = lvl.run; lvl.run = gen.run = lambda *a: {'result': d}
    try: f = lvl.fight(r) if C.get('lock') else gen.fight(r)
    finally: lvl.run = gen.run = run_
    return f['dps'] + f['pet'], dmg(p) + sum(map(dmg, p.get('pets', []))), sum(map(dmg, p.get('pets', [])))
for cls, specs in T.W.items():
    for spec, x in specs.items():
        if only and cls + ':' + spec not in only: continue
        if spec in ('restoration', 'discipline', 'holy'): continue   # (healers do no damage here: their picks are estimates)
        if not (cls == 'WARLOCK' and spec in BT.LOCK_SPECS or T.classes.ALL.get(cls, {}).get(spec)): continue
        C, pool = U.setup(cls, spec, 1); row = []
        for L in (20, 42, 60):
            w = next((w for up, w in x['b'] if L <= up), x['b'][-1][1])
            a = T.picks([i for i in pool if T.usable(i, T.CLASS_ID[cls], L, C['race'])], w, T.classes.at(C, L))
            def k(**plus):
                j = next(j for j, (s, i, _) in enumerate(a) if s is None); s, i, q = a[j]; st = dict(i['st'])
                for key, v in plus.items(): st[key] = st.get(key, 0) + v
                return BT.judge(C, L, a[:j] + [(s, dict(i, st=st, i=-1), q)] + a[j + 1:], [0])
            SEEN.clear(); k0 = k(); n += 1
            if not SEEN: bad.append('%s %s L%d: no damage in any fight' % (cls, spec, L)); continue
            got, want, pet = parts(C)
            if abs(got / want - 1) > 0.04: bad.append('%s %s L%d: a fight counts %.1f damage a second, its parts are %.1f (pets %.1f)' % (cls, spec, L, got, want, pet))
            up = 100 * (k(sta=L) / k0 - 1); down = 100 * (k(sta=-L) / k0 - 1); arm = 100 * (k(armor=10 * L) / k0 - 1); n += 1
            row.append('L%d %+.2f%% %+.2f%% %+.2f%%%s' % (L, up, down, arm, ' pet %.0f%%' % (100 * pet / want) if pet else ''))
            full = -0.001 <= up < 0.02 and down < -0.3   # (a hunter at 20 behind a pet has enough: less hurts, more does nothing)
            if not full and (up < 0.02 or down > -0.02 or (L < 60 and arm < 0.01)): bad.append('%s %s L%d: %d Stamina more %+.2f%%, less %+.2f%%, %d armor %+.2f%%' % (cls, spec, L, L, up, down, 10 * L, arm))
        print('%-8s %-13s %s' % (cls, spec, '  '.join(row)), flush=True)
# (no rotation presses the cannon's Use: effects_in.py leaves it "not counted"; its sum must still hold the day one does)
for cls, spec, L, i, slot, kind, who in (('ROGUE', 'combat', 56, 10847, 14, '1h', "Dragon's Call's whelp"), ('WARRIOR', 'fury', 60, 13382, 12, None, "Cannonball Runner's cannon")):
    if only and cls + ':' + spec not in only: continue
    C, pool = U.setup(cls, spec, 1); w = next(w for up, w in T.W[cls][spec]['b'] if L <= up); x = T.OURS_BY_ID[i]
    a = T.picks([y for y in pool if T.usable(y, T.CLASS_ID[cls], L, C['race'])], w, T.classes.at(C, L))
    a = [q for q in a if (q[0] not in (14, 15) if slot == 14 else q[1]['v'] != 12)] + [(slot, x, kind)]
    BT.judge(C, L, a, [0]); got, want, pet = parts(C); n += 1; print("%-22s %s: %.1f damage a second, its parts %.1f, of it %.1f" % (cls + ' ' + spec, who, got, want, pet), flush=True)
    if abs(got / want - 1) > 0.04 or not (pet or i == 13382): bad.append('%s %s L%d with %s: %.1f damage a second, its parts are %.1f (%.1f)' % (cls, spec, L, who, got, want, pet))
print('%d checks: %s' % (n, 'every set dies less with more health and armor, every fight is the sum of its parts' if not bad else '%d wrong' % len(bad)))
for b in bad: print('  BAD', b)
sys.exit(1 if bad else 0)
