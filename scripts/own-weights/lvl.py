#!/usr/bin/env python3
"""Leveling stat weights from the MythicSim Forever engine: kills per hour per stat point (test run)."""
import copy, csv, json, math, subprocess, sys, os
from statistics import NormalDist
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import regen as hpregen
ENG = os.environ['MSE_ENGINE']
BIN = ENG + '/target/release/forever-engine'
OUT = os.environ.get('OW_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'))
os.makedirs(OUT, exist_ok=True)
TMP = os.path.join(OUT, 'req.json')
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data') + '/'
TEMPLATE = json.load(open(ENG + '/fixtures/levels/affliction-warlock-L30.request.json'))
GO = json.load(open(ENG + '/data/go-tables.json'))
EXP = {int(r['Lvl']): r for r in csv.DictReader(open(W + 'ExpectedStat.csv')) if r['ExpansionID'] == '-2' and r['ContentSetID'] == '0'}
PES = {(int(r['Level']), int(r['ClassID'])): r for r in csv.DictReader(open(W + 'PlayerExpectedStat.csv'))}
STAT = {'str': 0, 'agi': 1, 'sta': 2, 'int': 3, 'heal': 4, 'sp': 5, 'shadow': 11, 'fire': 7, 'hitR': 12, 'critR': 13, 'spi': 16,
        'ap': 17, 'armor': 30, 'mp5': 34}
WAND = 0
LIFE_TAP = [(6, 20), (16, 65), (26, 130), (36, 210), (46, 300), (56, 420)]  # Forever client SpellEffect base
TAP_BASE = True
TANK_PETS = {'Voidwalker', 'Felguard'}
PSEUDO = {'hitP': 13, 'critP': 15, 'mhitP': 12, 'mcritP': 14}
# drinks / food (Forever client: ItemEffect -> SpellEffect, per 5 s; usable level)
# best vendor drink/food usable at each level (Forever client ItemSparse.RequiredLevel; amount per 5 s from the item's spell)
# Refreshing Spring Water, Ice Cold Milk, Melon Juice, Sweet Nectar, Moonberry Juice, Morning Glory Dew
# (these are Classic's amounts, times 1.25: Blizzard's hotfix of 1 December 2026, "Mana gained from drinks increased by 25%",
# "Health granted by bandages, food, and healing potions ... increased by 25%")
DRINK = [(lv, v * 1.25) for lv, v in ((1, 42), (5, 104), (15, 174), (25, 249), (35, 332), (45, 489))]
# Tough Hunk of Bread, Freshly Baked Bread, Moist Cornbread, Mulgore Spice Bread, Soft Banana Bread, Homemade Cherry Pie
FOOD = [(lv, v * 1.25) for lv, v in ((1, 17), (5, 58), (15, 115), (25, 162), (35, 232), (45, 358))]
rate = lambda tab, L: max([v for lv, v in tab if lv <= L] or [tab[0][1]]) / 5.0
# Orc warlock: level 1 = classic character creation (approx.), 60 = engine's go-tables base
L1 = {'str': 23, 'agi': 17, 'sta': 23, 'int': 19, 'spi': 25}

def base_attrs(L, cls='ClassWarlock', race='RaceOrc'):
    b60 = GO['base_stats'][cls][race]; key = {'str': 'Strength', 'agi': 'Agility', 'sta': 'Stamina', 'int': 'Intellect', 'spi': 'Spirit'}
    f = ((L - 1) / 59.0) ** 1.24   # same in-game-fitted growth curve as gen.base_attrs
    return {k: round(L1[k] + (b60[key[k]] - L1[k]) * f) for k in key}, b60

ITERS = 1000
SEED = '42'
def mob_dps(e): return 1.2 * float(e['CreatureAutoAttackDps'])   # "Damage done by all outdoor world enemies increased by 20%" (1 December 2026)
def sta_health(sta): return sta + 14 * max(0, sta - 20)   # 15 health a point above 20 (Blizzard's hotfix of 1 December 2026, was 10); the first 20 give 1 each
GAP = 0   # mob level minus player level for the current run
MIX = {-1: 0.25, 0: 0.5, 1: 0.25}   # typical questing pulls: mostly your level, some a level below/above (assumption)

from boss import own_and_pet
WORN = {}   # slot -> (item id, its stats): pieces with an effect, worn by their id. Their stats are in `gear` too (the engine adds an item's own)
def request(L, gear, talents, summon, rotation, dur, bonus=None, iters=None):
    iters = iters or ITERS
    r = copy.deepcopy(TEMPLATE)
    r['encounter']['duration'] = dur; r['encounter']['durationVariation'] = 0
    t = r['encounter']['targets'][0]; M = max(10, min(63, L + GAP)); e = EXP[M]
    t['level'] = M; t['name'] = 'Level %d mob' % M
    st = [0.0] * len(t['stats']); st[30] = float(e['CreatureArmor']); st[32] = float(e['CreatureHealth']); t['stats'] = st
    t['minBaseDamage'] = mob_dps(e) * 2.0; t['swingSpeed'] = 2.0
    if summon not in TANK_PETS:
        r['raid']['tanks'] = [{'type': 'Player', 'index': 0}]; t['tankIndex'] = 0
    p = r['raid']['parties'][0]['players'][0]
    p['level'] = L; p['race'] = 'RaceOrc'; p['talentsString'] = talents; p['equipment'] = {'items': [{} for _ in range(16)] + [{'id': WAND}] if WAND else []}
    p['warlock']['options']['classOptions'] = {'armor': 'DemonArmor', 'summon': summon}
    p['rotation'] = rotation; p['consumables'] = {}; p.pop('profession1', None)
    p['inFrontOfTarget'] = True   # the mob faces its tank (the pet): pet attacks can be parried
    base, b60 = base_attrs(L)
    allg = dict(gear)
    for k, v in (bonus or {}).items(): allg[k] = allg.get(k, 0) + v
    tot = {k: base[k] + allg.get(k, 0) for k in base}
    pes = PES[(L, 9)]; e = EXP[L]
    hp_base = b60['Health'] * float(e['PlayerHealth']) / float(EXP[60]['PlayerHealth'])
    sheet = {'attributes': [tot['str'], tot['agi'], tot['sta'], tot['int'], tot['spi']],
             'base': [base['str'], base['agi'], base['sta'], base['int'], base['spi']],
             'equipment': {'items': []}, 'level': L,
             'health': round(hp_base + sta_health(tot['sta'])), 'mana': round(float(pes['BaseMana']) + 15 * tot['int']),
             'meleeCrit': 2.0 + allg.get('mcritP', 0), 'spellCrit': [round(b60['SpellCritPercent'] + 100 * tot['int'] * float(pes['SpellCritPerIntellect']) + allg.get('critP', 0), 4)] * 6}
    p['characterSheet'] = sheet
    bs = [0.0] * 41
    ps = [0.0] * 30
    own = dict(allg)
    for slot, (iid, st) in WORN.items():
        p['equipment']['items'] += [{} for _ in range(slot + 1 - len(p['equipment']['items']))]; p['equipment']['items'][slot] = {'id': iid}
        for k, v in st.items(): own[k] = own.get(k, 0) - v
    for k, v in own.items():
        if k in PSEUDO: ps[PSEUDO[k]] += v
        elif k == 'haste': bs[14] += 10 * v; bs[22] += 10 * v   # (as gen.py)
        elif k != 'hp5': bs[STAT[k]] += v   # (hp5: health every 5 seconds, kph adds it itself)
    p['bonusStats'] = {'stats': bs, 'pseudoStats': ps}
    r['simOptions'] = {'iterations': iters, 'randomSeed': SEED}
    return r

SERVE = None
def run(r, cmd='sim'):
    """The engine's answer to a request. OW_SERVE = the engine kept open for many fights (serve.rs), else one start each."""
    global SERVE
    if os.environ.get('OW_SERVE') and not os.environ.get('MSE_SPEED_OVERRIDE'):   # (the engine reads the speed override from its own start)
        if SERVE is None: SERVE = subprocess.Popen([os.environ['OW_SERVE']], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        SERVE.stdin.write(cmd + ' ' + json.dumps(r) + '\n'); SERVE.stdin.flush()
        import select
        if not select.select([SERVE.stdout], [], [], 90)[0]:   # (a fight the engine never ends: Retribution at a boss with some weapon, 23 Dec)
            SERVE.kill(); SERVE = None; raise RuntimeError('the engine hangs')
        d = json.loads(SERVE.stdout.readline())
        if 'error' in d: raise RuntimeError(d['error'])
        return d
    json.dump(r, open(TMP, 'w'))
    out = subprocess.run([BIN, cmd, '--request', TMP], capture_output=True, text=True)
    if out.returncode: raise RuntimeError(out.stdout[-2000:] + out.stderr[-2000:])
    return json.loads(out.stdout)

def fight(r):
    d = run(r)['result']; it = d['iterationsDone']
    p = d['raidMetrics']['parties'][0]['players'][0]
    own, pet = own_and_pet(p)
    mana = sum(x.get('actualGain', 0) for x in p['resources'] if x['type'] == 'ResourceTypeMana') / it
    hp = sum(x.get('actualGain', 0) for x in p['resources'] if x['type'] == 'ResourceTypeHealth') / it
    return {'dps': own, 'pet': pet, 'mana': mana, 'hp': hp}

import math
ADD_CHANCE = 0.10   # share of pulls where a second mob joins (assumption, only used without calibration)
DEATHS_PER_HOUR = 0.5 * float(os.environ.get("OW_DEATHS", 1))  # baseline: a typical character dies about once per 2 hours of questing (assumption);
                       # the add chance is set per level so the baseline matches, then held fixed for the stat tests
DEATH_COST = 150.0 # seconds lost per death: corpse run, rez, rest (assumption)
REST_STOP = 4.0   # seconds to sit down, eat/drink, buff, stand up: once per rest stop

DOTS = {11712, 11671, 11713, 25311, 172, 980}   # warlock CoA / Corruption ranks seen (by id the engine reports)

def fight_full(r):
    d = run(r)['result']; it = d['iterationsDone']; dur = r['encounter']['duration']
    p = d['raidMetrics']['parties'][0]['players'][0]
    own, pet = own_and_pet(p)
    res = p['resources']
    mana = sum(x.get('actualGain', 0) for x in res if x['type'] == 'ResourceTypeMana') / it
    hp = sum(x.get('actualGain', 0) for x in res if x['type'] == 'ResourceTypeHealth') / it
    dot = 0.0
    for a in p['actions']:
        sid = a['id'].get('spellId')
        if sid in DOTS or (a['id'].get('tag') in (1, 2) and sid is not None and sid in DOTS):
            dot += sum(t.get('damage', 0) for t in a.get('targets', [])) / it
    return {'dps': own, 'pet': pet, 'mana': mana, 'hp': hp, 'dot': dot / dur}

def p_death(D, have):
    """Chance that damage D kills somebody with this much health (it varies 35% around its size)."""
    return 0.5 * (1 + math.erf((D - have) / (0.35 * D * math.sqrt(2)))) if D > 0 else 0.0

BAD_PULLS = 0.02   # at most one pull in 50 goes wrong (about two an hour; assumption)
PET_TANK = 0.5     # a pet that holds the mob halves the deaths (assumption: with one mob more on you, a hunter hardly ever dies)
def danger(D, have, cyc, hitters=2):
    """(chance that a pull goes wrong, how much harder it then hits) so that typical gear dies DEATHS_PER_HOUR times an hour.
    D: a second mob's damage, have: your health, cyc: seconds from pull to pull, hitters: 1 behind a pet that tanks.
    A pull that goes wrong brings a second mob; where BAD_PULLS of those can't kill often enough (a hunter behind a pet), the bad pull is a worse one: more damage.
    Without it such a spec never died, and Stamina and armor were worth nothing."""
    need = DEATHS_PER_HOUR * (PET_TANK if hitters == 1 else 1) * cyc / 3600.0; pd = p_death(D, have)
    if D <= 0 or BAD_PULLS * pd >= need: return (need / pd if pd else 0.0), 1.0
    return BAD_PULLS, max(1.0, have / max(0.2, 1 - 0.35 * NormalDist().inv_cdf(min(0.99, need / BAD_PULLS))) / D)

def kph(L, gear, talents, summon, rot, bonus=None, travel=10.0, verbose=False, dur=None, tap=1.0, wand=0.0, typical=None):
    """typical: what this returned for typical gear at this level, for its chance of a second mob (gen.kph).
    Kills per hour averaged over the MIX of mob levels. dur: None (calibrate) or the dict this returned for the baseline."""
    global GAP
    from gen import DUNGEON, dungeon_request, die_share     # level 60: boss fights (gen.py DUNGEON)
    if DUNGEON and L >= DUNGEON['from']:
        cal = {k: dict(v) for k, v in dur.get('boss', {}).items()} if isinstance(dur, dict) else {}
        tot = 0.0
        for d, gap, wt in DUNGEON['fights']:
            GAP = gap
            try:
                f = fight_full(dungeon_request(request(L, gear, talents, summon, rot, d, bonus)))
                health = run(request(L, gear, talents, summon, rot, d, bonus, iters=1), 'prepare')['player']['stats']['Health']
            finally: GAP = 0
            lost = die_share(health, cal.setdefault(d, dict((typical or {}).get('boss', {}).get(d, {}))))
            tot += wt * (f['dps'] + f['pet']) * (1 - lost)
            if verbose: print('  L%d boss (level %d, %.0f s): dps %.1f pet %.1f mana %+.0f health %.0f dies %.1f%%' % (L, L + gap, d, f['dps'], f['pet'], f['mana'], health, 200 * lost))
        return tot, {'mix': {}, 'boss': cal}
    cals = dur if isinstance(dur, dict) and 'mix' in dur else {'mix': {}}
    tot = 0.0
    for gap, wt in MIX.items():
        GAP = gap
        k, c = kph1(L, gear, talents, summon, rot, bonus, travel, verbose, cals['mix'].get(gap), tap, wand, (typical or {}).get('mix', {}).get(gap))
        cals['mix'][gap] = c; tot += wt * k
    GAP = 0
    return tot, cals

def kph1(L, gear, talents, summon, rot, bonus=None, travel=10.0, verbose=False, dur=None, tap=1.0, wand=0.0, typ=None):
    e = EXP[max(10, min(63, L + GAP))]; mobhp = float(e['CreatureHealth'])
    cal = dur if isinstance(dur, dict) else None
    if cal: dur = cal['dur']
    if dur is None:
        dur = typ['dur'] if typ else 20.0
        for _ in range(1 if typ else 2):
            f = fight_full(request(L, gear, talents, summon, rot, dur, bonus))
            dur = max(6.0, min(60.0, round(mobhp / (f['dps'] + f['pet']), 1)))
    f = fight_full(request(L, gear, talents, summon, rot, dur, bonus))
    prep = run(request(L, gear, talents, summon, rot, dur, bonus, iters=1), 'prepare')['player']
    regen = prep['mana']['regen_per_second_not_casting']
    cregen = prep['mana'].get('regen_per_second_casting', 0.0)   # inside the five-second rule (see gen.FSR)
    maxm, maxh = prep['mana']['max'], prep['stats']['Health']
    crit = prep['stats']['SpellCritPercent'] / 100.0
    W = wand * 0.95 * (1 + 0.5 * crit)                       # wand: no mana, not helped by spell power
    dS = f['dps'] + f['pet']; mS = -f['mana'] / dur; hS = -f['hp'] / dur
    dW = W + f['pet'] + f['dot']
    d, fo, c = rate(DRINK, L) + regen, rate(FOOD, L), tap
    hpr = hpregen.hp_regen('WARLOCK', prep['stats']['Spirit'], L)   # warlock health from Spirit out of combat (regen.py)
    fo += hpregen.SIT * hpr                                      # sitting, on top of food
    hp5 = gear.get('hp5', 0) / 5.0
    if hp5: hS = max(0.0, hS - hp5); hpr += hp5; fo += hp5
    armor = prep['stats']['Armor']
    red = armor / (armor + 400.0 + 85.0 * (L + GAP))          # classic armor formula vs the mob's level
    mob = mob_dps(e) * 0.92 * (1 - red)   # one mob's damage per second on you
    hitters = 1 if summon in TANK_PETS else 2                  # with an add, how many mobs hit you
    add = mob * hitters * 2                                    # two mobs take about twice as long
    set_before = cal is not None
    have = 0.85 * maxh
    if cal is None:   # calibrate the add chance so this baseline dies DEATHS_PER_HOUR times an hour
        addc, sev = (typ['addc'], typ['sev']) if typ else danger(add * mobhp / dS, have, mobhp / dS + travel + 15.0, hitters)
        cal = {'dur': dur, 'addc': addc, 'sev': sev}
    spirit = prep['stats']['Spirit']
    tr = [(lv, b) for lv, b in LIFE_TAP if lv <= L]
    tapb = (tr[-1][1] + (L - tr[-1][0])) if tr else 0   # Life Tap base + 1 per level above the rank (client SpellEffect PPL 1)
    # typical gear: the danger is set again for the kill time it chose (finishing with a wand takes longer)
    for again in range(1 if typ or set_before else 4):
        if again: cal['addc'], cal['sev'] = danger(add * best[2], have, best[2] + travel + best[5], hitters)
        best = None
        for frac in ([0.0, 0.2, 0.4, 0.6] if wand else [0.0]):   # share of the mob's health done while wanding
            ts = (1 - frac) * mobhp / dS; tw = frac * mobhp / dW if frac else 0.0
            T = ts + tw
            f5 = min(travel, max(0.0, 5.0 - tw))   # travel seconds still inside the five-second rule after the last spell
            M = max(0.0, mS * ts - cregen * f5 - regen * (travel - f5)); H = max(0.0, hS * T - hpr * travel)
            t = max(M / d, H / fo)                                # eat + drink, no tapping
            if TAP_BASE and c > 0 and M / d > (H / fo if H else 0):
                t1 = (M + c * H) / (d + c * fo)                    # tap health into mana while eating
                x = max(0.0, fo * t1 - H)                          # health tapped
                t1 += 1.5 * x / (c * (tapb + spirit))              # one 1.5 s cast per tap
                t = min(t, t1)
            per = M + c * H
            n = max(1.0, (maxm + c * 0.6 * maxh) / per) if per > 0 else 50.0
            rest = t + REST_STOP / n
            k = 3600.0 / (T + travel + rest + cal['addc'] * p_death(add * T * cal['sev'], have) * DEATH_COST)
            if best is None or k > best[0]: best = (k, frac, T, M, H, rest, n)
    k, frac, T, M, H, rest, n = best
    pdeath = p_death(add * T * cal['sev'], have); death = cal['addc'] * pdeath * DEATH_COST
    if verbose: print('  L%d%+d dps %.1f pet %.1f dot %.1f wand %.1f | wand share %.0f%% kill %.1fs mana/kill %.0f hp/kill %.0f rest %.1fs (%.1f kills/stop) death %.1fs (p %.2f) -> %.1f kills/h' % (L, GAP, f['dps'], f['pet'], f['dot'], W, frac * 100, T, M, H, rest, n, death, pdeath, k))
    return k, cal
