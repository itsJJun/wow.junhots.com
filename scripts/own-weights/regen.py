"""Out-of-combat health regen from Spirit on Forever (measured, not the old vmangos formula).

Forever's out-of-combat Spirit tick = 1.517 x the TBC Classic regen tables (data/hp_regen_spirit.tsv: a rate for each of
the first 50 Spirit and one for each above, by class and level), every 2.02 s; sitting about 1.33x; nothing in combat.
Source: wowsims/forever docs/evidence/EV-0158 (combat logs of every class, levels 8-60; MIT). It matches Jun's own
reading (level 48 Warlock, 118 Spirit, standing: 13 and 14 a tick = 13.5; this gives 13.9) and the forum readings
(level 8 Warrior, level 14 Paladin) within about 5%.
"""
import os

SCALE = 1.517     # Forever tick / table rate, every class (EV-0158)
TICK = 2.02       # seconds between regen ticks (EV-0158)
SIT = 1.33        # sitting (eating sits you down): ticks about a third higher (EV-0158 sitting ticks; ForeverDB "a third higher")

_T = {}
def _table():
    if not _T:
        rows = [l.rstrip('\n').split('\t') for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'hp_regen_spirit.tsv'))
                if l.strip() and not l.startswith('#')]
        head = rows[0]
        for r in rows[1:]:
            L = int(r[0])
            for i in range(1, len(head), 2):
                _T[(head[i][:-5], L)] = (float(r[i]), float(r[i + 1]))
    return _T

def hp_tick(cls, spirit, L):
    """Health one out-of-combat tick gives, standing."""
    base, above = _table()[(cls, max(1, min(60, int(L))))]
    return SCALE * (base * min(spirit, 50.0) + above * max(spirit - 50.0, 0.0))

def hp_regen(cls, spirit, L):
    """Health per second from Spirit, standing, out of combat."""
    return hp_tick(cls, max(0.0, spirit), L) / TICK
