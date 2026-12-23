"""Level 60 boss fights (see gen.dungeon): the fight mix, dying to burst, and the mana split. Pure Python, so the
regression checks can test it without the engine."""
import math

# Level 60 gives no more XP: gear there is for dungeons and raids, so the level 60 weight is damage per second (yours + pet)
# over boss fights, started at full mana (regen only in combat; see gen.dungeon() for running short), the group's tank holding the boss
# and a ranged class standing at range:
# a dungeon boss (90 s, 2 levels above you) and a raid boss (240 s, 3 above), half each. A damage dealer can still die to
# damage nobody can stop (raid-wide hits): DIE of kit-geared players die in a boss fight (assumption, like the leveling
# deaths an hour), each losing half the fight on average; the burst that kills is spread SPREAD around its typical size,
# so more health makes dying rarer (Stamina's value at 60).
DUNGEON = {'from': 60, 'fights': ((90.0, 2, 0.5), (240.0, 3, 0.5)), 'die': 0.05, 'spread': 0.35}

def _phi(x): return 0.5 * (1 + math.erf(x / math.sqrt(2)))
def _z(p):   # inverse of _phi, by bisection
    lo, hi = -8.0, 8.0
    for _ in range(80):
        mid = (lo + hi) / 2; lo, hi = (mid, hi) if _phi(mid) < p else (lo, mid)
    return (lo + hi) / 2

def die_share(health, cal):
    """Expected share of a boss fight's damage lost to dying (see DUNGEON). Calibrated on the base gear's health."""
    sp = DUNGEON['spread']
    if 'burst' not in cal: cal['burst'] = health / (1 - sp * _z(DUNGEON['die']))
    B = cal['burst']
    return 0.5 * _phi((B - health) / (sp * B))

def mix(D, M, a, b):
    """Damage per second over D seconds with M mana to spend, from two ways to fight a = (dps, mana/s) and b (b does more
    damage and costs more): all b if the mana lasts, else b until the mana that a needs is left, then a."""
    if b[1] * D <= M: return b[0]
    if a[1] * D >= M: return a[0] * M / (a[1] * D) if a[1] > 0 else a[0]
    tb = (M - D * a[1]) / (b[1] - a[1])
    return (a[0] * (D - tb) + b[0] * tb) / D


# A rogue with a dagger stands behind a boss (the tank holds it) and uses Backstab (rank 9, level 60) instead of Sinister
# Strike or Hemorrhage. Questing solo the mob faces you, so the leveling rotations have no Backstab.
BACKSTAB, FILLERS = 25300, (11294, 17348)   # Sinister Strike, Hemorrhage

def behind(rot):
    """Every Sinister Strike or Hemorrhage becomes Backstab. All of them: one left in would fire whenever energy sits
    between its cost (45 or 35) and Backstab's (60), and Backstab would barely be cast."""
    import copy
    rot = copy.deepcopy(rot)
    for x in rot.get('priorityList', []):
        sp = x['action'].get('castSpell', {}).get('spellId', {})
        if sp.get('spellId') in FILLERS: sp['spellId'] = BACKSTAB
    return rot


DUAL_FROM = {'WARRIOR': 20, 'HUNTER': 20, 'ROGUE': 10}   # the level the trainer teaches Dual Wield (Forever's trainer prices)
def at(C, L):
    """The class as it is at this level: no second weapon before it is taught."""
    if 'dual' not in C['wsets'] or L >= DUAL_FROM.get(C['cls'], 1): return C
    C.setdefault('typical', {})   # (shared: pool.typical() fills it)
    return dict(C, wsets=[x for x in C['wsets'] if x != 'dual'] or ['1h'])


def own_and_pet(p):
    """(the player's own damage a second, their pets') from the engine's metrics of a player, whose dps has the pets' in it. Until
    23 Dec 2026 the two were added: a hunter's cat, a warlock's succubus and Dragon's Call's whelp counted twice."""
    pet = sum((x.get('dps') or {}).get('avg', 0.0) for x in p.get('pets', []))
    return max(0.0, (p.get('dps') or {}).get('avg', 0.0) - pet), pet
