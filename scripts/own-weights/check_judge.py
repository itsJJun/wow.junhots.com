#!/usr/bin/env python3
"""The whole-set judge must notice health and armor (23 Dec: every set had been given the same number of deaths, so Stamina
looked worthless in the full-set search, for every class but warlocks; and a hunter behind a pet never died at all).
For every damage spec, at three levels: typical gear, then the same gear with 60 Stamina on one piece, 600 armor, or 60
Stamina less. More must level faster, less slower; armor counts below 60 only (boss damage nobody can stop at 60)."""
import os, sys
sys.argv = sys.argv[:1] + sys.argv[1:]; only = [a for a in sys.argv[1:] if ':' in a]; sys.argv = sys.argv[:1]
import tune as U
T, BT = U.T, U.BT; bad = []; n = 0
for cls, specs in T.W.items():
    for spec, x in specs.items():
        if only and cls + ':' + spec not in only: continue
        if not (cls == 'WARLOCK' and spec in BT.LOCK_SPECS or T.classes.ALL.get(cls, {}).get(spec)): continue
        C, pool = U.setup(cls, spec, 1); row = []
        for L in (20, 42, 60):
            w = next((w for up, w in x['b'] if L <= up), x['b'][-1][1])
            a = T.picks([i for i in pool if T.usable(i, T.CLASS_ID[cls], L, C['race'])], w, T.classes.at(C, L))
            def k(**plus):
                j = next(j for j, (s, i, _) in enumerate(a) if s is None); s, i, q = a[j]; st = dict(i['st'])
                for key, v in plus.items(): st[key] = st.get(key, 0) + v
                return BT.judge(C, L, a[:j] + [(s, dict(i, st=st, i=-1), q)] + a[j + 1:], [0])
            k0 = k(); up = 100 * (k(sta=60) / k0 - 1); down = 100 * (k(sta=-60) / k0 - 1); arm = 100 * (k(armor=600) / k0 - 1); n += 1
            row.append('L%d %+.2f%% %+.2f%% %+.2f%%' % (L, up, down, arm))
            if up < 0.02 or down > -0.02 or (L < 60 and arm < 0.01): bad.append('%s %s L%d: 60 Stamina more %+.2f%%, less %+.2f%%, 600 armor %+.2f%%' % (cls, spec, L, up, down, arm))
        print('%-8s %-13s %s' % (cls, spec, '  '.join(row)), flush=True)
print('%d sets: %s' % (n, 'every one dies less with more health and armor' if not bad else '%d do not notice it' % len(bad)))
for b in bad: print('  BAD', b)
sys.exit(1 if bad else 0)
