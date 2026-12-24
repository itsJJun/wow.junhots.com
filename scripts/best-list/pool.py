"""The items, rules and judge the sim's full-set search works with (best_table.py, polish.py): the same pool of items
the site and jj Gear show (../best_gear.py: every way to get one that Best gear has on by default), judged in the
MythicSim Forever engine by kills per hour while questing (../own-weights, the model the stat weights come from)."""
import collections, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(os.path.dirname(HERE)); OW = os.path.join(REPO, 'scripts', 'own-weights')
sys.path[:0] = [OW, os.path.join(REPO, 'scripts')]
import lvl
lvl.TMP = os.path.join(os.environ.get('BT_TMP', '/tmp'), 'best_list_req_%d.json' % os.getpid())
import best_gear, gen, runner, classes
from kit import KEYMAP, CLASS_ID
from runner import PHYS
D = best_gear.gear_db()
W = json.load(open(os.path.join(OW, 'own_weights.json')))['W']

CID_NOW = [0]; RACE_NOW = [0]
# Dungeon Set 2 upgrade chain (level 60 quests that need the whole Dungeon Set 1 and level 60 dungeons): not leveling gear,
# left out of both lists (FLB lists Forever's copies at level 58, ours has the Classic ones for Alliance)
T05 = {'Saving the Best for Last', "Anthion's Parting Words", 'Just Compensation'}
def bit(mask, n): return (mask >> (n - 1)) & 1
def ours_obtain(x, side):
    """The level you can get it from (best_gear.py's ways, as Best gear counts them), or None: world drops are off there by
    default, an item with a random roll has no stats of its own, and what only its maker can wear is no pick for everyone."""
    if not best_gear.scored(x): return None
    lv = []
    for w in best_gear.item_ways(D, x, lambda n: n):
        if w[0] == 'b' or w[0] == 'c' and w[6]: continue
        if w[2] and w[2] != side or w[3] and not bit(w[3], CID_NOW[0]): continue
        if w[0] == 'q' and (w[7] and not bit(w[7], RACE_NOW[0]) or w[4] in T05): continue
        lv.append(w[1])
    return max(x.get('r') or 0, min(lv)) if lv else None

# ---------- shared rules ----------
RANGED_V = {15, 25, 26}
def bracket(sw, L):
    for u, st in sw['b']:
        if L <= u: return st
    return sw['b'][-1][1]
def score(it, w, hand='main'):   # the site's page.js score() shape
    s = sum(v * w.get(k, 0) for k, v in (it.get('st') or {}).items())
    if hand != 'off' or it['v'] not in RANGED_V: s += (w.get('fo' if hand == 'off' else 'fx') or {}).get(str(it['i']), 0)   # (its effect: effects.py)
    if it.get('w'):
        dps, spd = it['w'][:2]; ranged = it['v'] in RANGED_V
        if hand == 'off':
            if ranged: return s
            dw = w.get('ohDps', 0.5 * w.get('dps', 0)); key = 'ohSpeed'
        else:
            dw = w.get('rangedDps', 0) if ranged else w.get('dps', 0); key = 'rangedSpeed' if ranged else 'speed'
        sp = 0
        if w.get(key) and spd:
            ref = w.get(key + 'Ref') or (3.3 if it['v'] == 17 else 2.8 if ranged else 2.4)
            sp = (spd - ref) * 10 * w[key]
        s += max(0, dps * dw + sp)
    return s
RACE_BIT = {'RaceOrc': 2, 'RaceUndead': 5, 'RaceTauren': 6, 'RaceHuman': 1, 'RaceTroll': 8, 'RaceDwarf': 3, 'RaceNightElf': 4, 'RaceGnome': 7}
def usable(it, cid, L, race):
    if it.get('rs'): return False   # worn only with a profession (Engineering goggles): not a list pick for everyone (5 Dec)
    if it.get('cm') and not (it['cm'] >> (cid - 1)) & 1: return False
    if it.get('rm') and not (it['rm'] >> (RACE_BIT.get(race, 1) - 1)) & 1: return False
    if (it.get('r') or 0) > L: return False
    if it['c'] == 2:
        if it['v'] == 22 and cid not in (1, 3, 4): return False
        return it['s'] in D['wprof'][str(cid)] and it['s'] != 20
    sc = it['s']
    if it['v'] == 16 or sc is None or sc <= 0: return True
    if sc == 6: return cid in (1, 2, 7)
    if sc in (7, 8, 9): return {7: 2, 8: 11, 9: 7}[sc] == cid
    m = D['aprof'][str(cid)]
    if m >= 3 and L < 40: m -= 1
    return 1 <= sc <= m
ARMOR_SLOTS = {1: 'head', 2: 'neck', 3: 'shoulder', 16: 'back', 5: 'chest', 20: 'chest', 9: 'wrist', 10: 'hands', 6: 'waist', 7: 'legs', 8: 'feet', 11: 'finger', 12: 'trinket'}

def picks(pool, w, C):
    """#1 per slot (2 rings, 2 trinkets), best weapon setup, ranged/wand. Returns [(gen slot or None, item, kind)]."""
    out = []
    by = collections.defaultdict(list)
    for x in pool:
        if x['c'] == 4 and x['v'] in ARMOR_SLOTS: by[ARMOR_SLOTS[x['v']]].append(x)
    for slot, its in by.items():
        its = sorted(its, key=lambda x: -score(x, w))
        n = 2 if slot in ('finger', 'trinket') else 1
        got = []
        for x in its:
            if len(got) == n: break
            if any(g['i'] == x['i'] for g in got) or (x.get('u') and any(g['i'] == x['i'] for g in got)): continue
            if score(x, w) > 0: got.append(x)
        out += [(None, x, 'armor') for x in got]
    best = lambda f, hand='main': max((x for x in pool if f(x)), key=lambda x: score(x, w, hand), default=None)
    melee = lambda x: x['c'] == 2 and x.get('w') and x['v'] in (13, 17, 21, 22)
    two = best(lambda x: melee(x) and x['v'] == 17); mh = best(lambda x: melee(x) and x['v'] in (13, 21))
    sets = []
    if two and '2h' in C['wsets']: sets.append(([(gen.MH, two, '2h')], score(two, w)))
    if mh and 'dual' in C['wsets']:
        oh = best(lambda x: melee(x) and x['v'] in (13, 22) and x['i'] != mh['i'], 'off')
        # (the best one does its most in the off hand at times, as the whelp of Dragon's Call does: the same two hands as Best.lua's)
        alt = mh['v'] == 13 and best(lambda x: melee(x) and x['v'] in (13, 21) and x['i'] != mh['i'])
        if alt and score(alt, w) + score(mh, w, 'off') > score(mh, w) + (score(oh, w, 'off') if oh else 0) + 1e-9: mh, oh = alt, mh
        if oh: sets.append(([(gen.MH, mh, '1h'), (gen.OH, oh, '1h')], score(mh, w) + score(oh, w, 'off')))
    if mh and 'shield' in C['wsets']:
        sh = best(lambda x: x['c'] == 4 and x['s'] == 6)
        if sh: sets.append(([(gen.MH, mh, '1h'), (gen.OH, sh, 'shield')], score(mh, w) + score(sh, w)))
    if mh and 'held' in C['wsets']:
        hd = best(lambda x: x['v'] == 23)
        sets.append(([(gen.MH, mh, '1h')] + ([(gen.OH, hd, 'held')] if hd else []), score(mh, w) + (score(hd, w) if hd else 0)))
    if not sets and mh: sets.append(([(gen.MH, mh, '1h')], score(mh, w)))
    if sets: out += max(sets, key=lambda s: s[1])[0]
    if C['cls'] == 'HUNTER':
        rg = best(lambda x: x['c'] == 2 and x['s'] in (2, 3, 18) and x.get('w'))
        if rg: out.append((gen.RANGED, rg, 'ranged'))
    elif C.get('wand'):
        wd = best(lambda x: x['c'] == 2 and x['s'] == 19 and x.get('w'))
        if wd: out.append(('wand', wd, 'wand'))
    return out

JUDGE_DUR_VAR = 0.5   # pull length spread for the judge (the weight speed fit uses the same). With none, cast counts step:
                      # frost mage 28 with +6 Int fell 2.7% (a frostbolt no longer fit in the fight), so set-vs-set results jumped.
def typical(C, L):
    """The typical gear at this level (kit.py, what the stat weights are measured on) says how often a second mob joins, so
    every set is judged by the same danger: more Stamina or armor = fewer deaths. (23 Dec: each set set its own danger, so all
    died equally often and Stamina looked worthless for everyone but Warlocks.)"""
    if L not in C.setdefault('typical', {}):
        w = runner.weapons(C, L)
        _, cal = gen.kph(C, L, runner.gear_at(C, L), w[0] if w else {}, runner.talents_at(C['talents'], C['main'], L), wand=runner.wand_dps(L) if C.get('wand') else 0.0)
        C['typical'][L] = cal

def judge(C, L, chosen):
    """Kills per hour with this gear (gen.kph, the same request the weights use, with pull lengths spread)."""
    gen.DUR_VAR = JUDGE_DUR_VAR
    typical(C, L)
    g = {}; wpn = {}; wand = 0.0
    for slot, x, kind in chosen:
        x = OURS_BY_ID.get(x['i'], x)   # judge with the stats we verified (game hotfix cache) where we have the item
        st = {}
        for k, v in (x.get('st') or {}).items():
            if k == 'splheal' or k not in KEYMAP: continue
            kk = KEYMAP[k]; kk = PHYS.get(kk, kk) if C['phys'] else kk
            st[kk] = st.get(kk, 0) + v
            if k == 'atkpwr' and C['cls'] == 'HUNTER' and slot is None: st['rap'] = st.get('rap', 0) + v   # (attack power on gear is ranged attack power too: its spells state both, 23 Dec; a weapon goes in by its id and brings its own)
        if slot == 'wand': wand = x['w'][0]; slot = None
        if slot is None:
            for k, v in st.items(): g[k] = g.get(k, 0) + v
        else:
            if 'hp5' in st: g['hp5'] = g.get('hp5', 0) + st.pop('hp5')   # (no engine stat: kph1 adds it)
            wpn[slot] = (x['i'], st, kind)
    g = {k: (round(v * 2) / 2 if k in gen.PSEUDO else round(v)) for k, v in g.items() if k in gen.STAT or k in gen.PSEUDO or k in gen.OWN}
    g = {k: v for k, v in g.items() if v}
    tal = runner.talents_at(C['talents'], C['main'], L)
    k, _ = gen.kph(C, L, g, wpn, tal, wand=wand if C.get('wand') else 0.0)
    return k

OURS_BY_ID = {x['i']: x for x in D['items']}
