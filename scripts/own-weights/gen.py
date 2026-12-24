#!/usr/bin/env python3
"""Leveling stat weights for any class: kills per hour from the MythicSim Forever engine + a resting/death model.
Same model as lvl.py (the Warlock version), made class-generic: melee weapons, rage/energy, pets that tank, hunters."""
import os
import copy, json, math, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lvl
from lvl import EXP, PES, GO, DRINK, FOOD, rate, run, mob_dps, danger, p_death, DEATH_COST, REST_STOP, MIX

FIX = lvl.ENG + '/fixtures/levels/'
_TPL = {}
def tpl(name):
    if name not in _TPL: _TPL[name] = json.load(open(FIX + name + '.request.json'))
    return _TPL[name]

# Level 1 attributes (str, agi, sta, int, spi): classic race base + class bonus. Skyborne races not used.
RACE1 = {'RaceHuman': (20, 20, 20, 20, 21), 'RaceOrc': (23, 17, 22, 17, 23), 'RaceDwarf': (22, 16, 23, 19, 19),
         'RaceNightElf': (17, 25, 19, 20, 20), 'RaceUndead': (19, 18, 21, 18, 25), 'RaceTauren': (25, 15, 22, 15, 22),
         'RaceGnome': (15, 23, 19, 24, 20), 'RaceTroll': (21, 22, 21, 16, 21)}
CLASS1 = {'ClassWarrior': (3, 0, 2, 0, 0), 'ClassPaladin': (2, 0, 2, 0, 1), 'ClassHunter': (0, 3, 1, 0, 1),
          'ClassRogue': (1, 3, 1, 0, 0), 'ClassPriest': (0, 0, 0, 2, 3), 'ClassShaman': (1, 0, 1, 1, 2),
          'ClassMage': (0, 0, 0, 3, 2), 'ClassWarlock': (0, 0, 1, 2, 2), 'ClassDruid': (1, 0, 0, 2, 2)}
ATTR = ['str', 'agi', 'sta', 'int', 'spi']
GOKEY = {'str': 'Strength', 'agi': 'Agility', 'sta': 'Stamina', 'int': 'Intellect', 'spi': 'Spirit'}

BASE_CURVE = 1.24
def base_attrs(ckey, race, L):
    b60 = GO['base_stats'][ckey][race]
    l1 = [a + b for a, b in zip(RACE1[race], CLASS1[ckey])]
    # growth from level 1 to 60 is not linear: ((L-1)/59)^1.24, fitted to the 14 in-game Forever character sheets in the engine's
    # level fixtures (fixtures/levels/*, MythicSim addon exports; within about 3% for 12 of them, all stats share the curve)
    f = ((L - 1) / 59.0) ** BASE_CURVE
    return {k: round(l1[i] + (b60[GOKEY[k]] - l1[i]) * f) for i, k in enumerate(ATTR)}, b60

# (hp5: health every 5 seconds on gear, in a fight and out of it: no engine stat, kph1 adds it itself)
OWN = ('hp5', 'haste')
STAT = {'str': 0, 'agi': 1, 'sta': 2, 'int': 3, 'heal': 4, 'sp': 5, 'arcane': 6, 'fire': 7, 'frost': 8, 'holy': 9, 'nature': 10,
        'shadow': 11, 'spi': 16, 'ap': 17, 'rap': 18, 'armor': 30, 'mana': 33, 'mp5': 34, 'exp': 24, 'def': 25}
# percent stats: spell hit/crit; physical hit/crit go on melee AND ranged (the engine stores ranged as "over melee")
PSEUDO = {'hitP': [13], 'critP': [15], 'mhitP': [12, 24], 'mcritP': [14, 25]}
MH, OH, RANGED = 14, 15, 16
STRIKE = {'1h': (943, 3.0), '2h': (1897, 5.0), 'ranged': (33, 3.0)}   # Striking / Lesser Impact / Accurate Scope: +N weapon damage

def ammo(L):
    return 'RazorArrow' if L < 40 else 'JaggedArrow' if L < 55 else 'IceThreadedArrow'

_CONST = {}
PWS = [(6, 45, 45), (12, 87, 80), (18, 155, 130), (24, 227, 175), (30, 292, 210), (36, 369, 250), (42, 471, 300), (48, 592, 355),
       (54, 750, 425), (60, 929, 500)]   # Power Word: Shield ranks (Forever client): level, absorb, mana; +10% of spell power
DUR_VAR = 0.0   # fight length spread (share of the fight); the weapon speed weight sets it so swing counts don't step
FSR = 5.0   # five-second rule: Spirit's mana regen starts 5 s after the last mana spent (the engine's casting vs not-casting regen)
APPROACH = 3.0   # seconds a ranged class casts before the mob reaches it (assumption: about 2 casts)

# Out-of-combat health regen from Spirit: regen.py (Forever's measured rule, by class and level). Sitting x1.33.
from regen import hp_regen, SIT

# Self-healing between pulls: hybrids heal with mana and drink it back, which beats eating (more health per second of rest).
# The heal each class levels with, and the form it must leave to cast it (that form's mana cost is paid again after).
SELF_HEAL = {'PALADIN': 'Holy Light', 'SHAMAN': 'Healing Wave', 'DRUID': 'Healing Touch', 'PRIEST': 'Flash Heal'}
FORMS = {'feral': 'Cat Form', 'bear': 'Bear Form', 'shadow': 'Shadowform'}
_HEALS = {}
def _spells():
    if not _HEALS:
        tr = {}
        for l in open(lvl.ENG + '/data/forever-trainer-spells.jsonl'):
            x = json.loads(l); tr[x['id']] = x['level']
        want = set(SELF_HEAL.values()) | set(FORMS.values()) | {'Mend Pet'}
        for l in open(lvl.ENG + '/data/spells.jsonl'):
            x = json.loads(l)
            if x.get('Name') in want: _HEALS.setdefault(x['Name'], []).append((tr.get(x['ID'], x.get('SpellLevel', 0)), x))
    return _HEALS

def heal_spell(name, L, heal_power):
    """(health per cast, mana per cast, cast seconds) of the highest rank trained by level L, from the engine's game data:
    base points (average of the random spread) + growth per level + the spell's coefficient of +healing. None if not trained."""
    best = None
    for lv, s in _spells().get(name, []):
        e = [e for e in s.get('Effects', []) if e.get('Type') == 10]
        if lv > L or not e or not s.get('Powers') or 'Cost' not in s['Powers'][0]: continue
        if best is None or lv > best[0]: best = (lv, s, e[0])
    if best is None: return None
    lv, s, e = best
    grow = e.get('PPL', 0.0) * max(0, min(L, e.get('MaxLevel') or L) - e.get('SpellLevel', 0))
    amt = e['BasePoints'] * (1 + e.get('Variance', 0.0) / 2) + grow + e.get('SPCoef', 0.0) * heal_power
    return amt, float(s['Powers'][0]['Cost']), max(1.5, s.get('CastTimeMs', 0) / 1000.0)

def mend_pet_hpm(L):
    """Health per mana of the best Mend Pet rank trained by level L (client data: a heal every 1 s for 5 s), 0 if none."""
    best = None
    for lv, s in _spells().get('Mend Pet', []):
        e = [e for e in s.get('Effects', []) if e.get('Type') == 6 and e.get('PeriodMs')]
        if lv > L or not e or not s.get('Powers') or 'Cost' not in s['Powers'][0]: continue
        if best is None or lv > best[0]: best = (lv, s, e[0])
    if best is None: return 0.0
    lv, s, e = best
    # (1.25: "Mend Pet healing increased by 25%", hotfix of 8 December 2026)
    return 1.25 * (e['BasePoints'] + 1) * s['DurationMs'] / e['PeriodMs'] / float(s['Powers'][0]['Cost'])

def form_cost(spec, L, base_mana):
    """Mana to shift back into the spec's form after healing (percent of base mana), 0 when it has none yet."""
    name = FORMS.get(spec)
    for lv, s in _spells().get(name, []) if name else []:
        if lv <= L and s.get('Powers'): return s['Powers'][0].get('CostPct', 0) / 100.0 * base_mana
    return 0.0

TAP_SECONDS = 15.0   # Forever Spirit Tap (spell 15271): +100% Spirit for 15 s after a kill


def request(C, L, gear, wpn, talents, dur, bonus=None, iters=None, gap=0, const=None, strike=None):
    """C: class/spec config. gear: kit stats (no weapon stats). wpn: {slot: (item id, stats, kind)}.
    const: (melee crit, spell crit) parts that don't come from agility/intellect, from a first prepare (see consts)."""
    iters = iters or lvl.ITERS
    r = copy.deepcopy(tpl(C['tmpl']))
    r['raid']['buffs'] = {}; r['raid']['debuffs'] = {}
    r['encounter']['duration'] = dur; r['encounter']['durationVariation'] = round(DUR_VAR * dur, 2)
    t = r['encounter']['targets'][0]; M = max(10, min(63, L + gap)); e = EXP[M]
    t['level'] = M; t['name'] = 'Level %d mob' % M
    st = [0.0] * 41; st[30] = float(e['CreatureArmor']); st[32] = float(e['CreatureHealth']); t['stats'] = st
    t['minBaseDamage'] = mob_dps(e) * 2.0; t['swingSpeed'] = 2.0; t['canCrush'] = False
    if not C.get('pet_tanks', lambda L: False)(L) and C.get('tank_engine', True):
        r['raid']['tanks'] = [{'type': 'Player', 'index': 0}]; t['tankIndex'] = 0
    p = r['raid']['parties'][0]['players'][0]
    p['level'] = L; p['race'] = C['race']; p['talentsString'] = talents; p['buffs'] = {}
    items = [{} for _ in range(17)]
    for slot, (iid, _, kind) in wpn.items():
        items[slot] = {'id': iid}
        if strike and slot in strike and kind in STRIKE: items[slot]['enchant'] = STRIKE['ranged' if slot == RANGED else kind][0]
    p['equipment'] = {'items': items}
    opts = p[C['opts_key']]['options']
    opts['classOptions'] = dict(opts.get('classOptions') or {}, **C.get('opts', {}))
    if C['ckey'] == 'ClassHunter': opts['classOptions']['ammo'] = ammo(L)
    if 'opts_fn' in C: C['opts_fn'](opts['classOptions'], L)
    # a hunter with a pet stays at range (no weaving: survivalmelee is the spec that fights close by)
    p['rotation'] = at_range(C['rot']) if C['cls'] == 'HUNTER' and C.get('ranged') and L >= 10 else C['rot']; p['consumables'] = {}; p.pop('profession1', None)
    p['inFrontOfTarget'] = True   # solo questing and tanking: the mob faces you, so it can parry (and block)
    p.update(C.get('player_fields', {}))
    base, b60 = base_attrs(C['ckey'], C['race'], L)
    allg = dict(gear)
    for slot, (_, ws, _) in wpn.items():
        for k, v in ws.items(): allg[k] = allg.get(k, 0) + v
    bon = dict(gear)                                   # weapon stats come with the item itself
    for k, v in (bonus or {}).items():
        allg[k] = allg.get(k, 0) + v; bon[k] = bon.get(k, 0) + v
    tot = {k: base[k] + allg.get(k, 0) for k in base}
    pes = PES[(L, C['cid'])]; e0 = EXP[L]
    hp_base = b60['Health'] * float(e0['PlayerHealth']) / float(EXP[60]['PlayerHealth'])
    mana = round(float(pes['BaseMana']) + 15 * tot['int']) if float(pes['BaseMana']) > 0 else 0
    cm, cs = const if const else (0.0, 0.0)
    sheet = {'attributes': [tot[k] for k in ATTR], 'base': [base[k] for k in ATTR], 'equipment': {'items': []}, 'level': L,
             'health': round(hp_base + lvl.sta_health(tot['sta'])), 'mana': mana,
             'meleeCrit': round(cm + 100 * tot['agi'] * float(pes['CritPerAgility']) + (bonus or {}).get('mcritP', 0), 4) if const else 0.0,
             'spellCrit': [round(cs + 100 * tot['int'] * float(pes['SpellCritPerIntellect']) + (bonus or {}).get('critP', 0), 4) if const else 0.0] * 6}
    p['characterSheet'] = sheet
    bs = [0.0] * 41; ps = [0.0] * 30
    for k, v in bon.items():
        if k in PSEUDO:
            for i in PSEUDO[k]: ps[i] += v
        elif k in STAT: bs[STAT[k]] += v
        elif k == 'haste': bs[14] += 10 * v; bs[22] += 10 * v   # (+v% attack and casting speed: ten points of rating are 1% in the engine)
    p['bonusStats'] = {'stats': bs, 'pseudoStats': ps}
    r['simOptions'] = {'iterations': iters, 'randomSeed': lvl.SEED}
    return r

def consts(C, L, gear, wpn, talents):
    """Crit not from agility/intellect (base + talents + gear), so the sheet can carry the right crit per agility/intellect
    at this level (the engine solves crit per point from the sheet; with the sheet's crit at 0 it keeps its level 60 value)."""
    key = (C['cls'], C['spec'], L, talents, json.dumps(gear, sort_keys=True), json.dumps(wpn, sort_keys=True, default=str))
    if key not in _CONST:
        r = request(C, L, gear, wpn, talents, 10.0, iters=1)
        prep = run(r, 'prepare')['player']['stats']
        base, _ = base_attrs(C['ckey'], C['race'], L)
        A = r['raid']['parties'][0]['players'][0]['characterSheet']['attributes']
        km, ks = GO['crit_per_agi_max_level'][C['ckey']], GO['crit_per_int_max_level'][C['ckey']]
        _CONST[key] = (prep['PhysicalCritPercent'] - km * prep['Agility'], prep['SpellCritPercent'] - ks * prep['Intellect'])
    return _CONST[key]

def fight(r):
    d = run(r)['result']; it = d['iterationsDone']; dur = r['encounter']['duration']
    p = d['raidMetrics']['parties'][0]['players'][0]
    own, pet = own_and_pet(p); res = p['resources']
    mana = sum(x.get('actualGain', 0) for x in res if x['type'] == 'ResourceTypeMana') / it
    hp = sum(x.get('actualGain', 0) for x in res if x['type'] == 'ResourceTypeHealth') / it
    dot = sum(t.get('tickDamage', 0) for a in p['actions'] for t in a.get('targets', [])) / it / dur
    by = {}                                                      # spell id -> (damage, casts) a fight
    for a in p['actions']:
        sid = (a.get('id') or {}).get('spellId')
        if sid: x = by.get(sid, (0.0, 0.0)); by[sid] = (x[0] + sum(t.get('damage', 0) for t in a.get('targets', [])) / it,
                                                       x[1] + sum(t.get('casts', 0) for t in a.get('targets', [])) / it)
    return {'dps': own, 'pet': pet, 'mana': mana, 'hp': hp, 'dot': dot, 'by': by}

_COST, _RANGE = {}, {}
def _spell_data():
    if not _COST:
        for l in open(lvl.ENG + '/data/spells.jsonl'):
            x = json.loads(l)
            _RANGE[x['ID']] = x.get('MaxRange')
            p = (x.get('Powers') or [{}])[0]
            if p and p.get('Type', 0) == 0 and not x.get('Name', '').startswith('Aspect'):   # Type 0 = mana
                _COST[x['ID']] = (p.get('Cost', 0), p.get('CostPct', 0))

def spell_cost(sid, base_mana):
    """Mana a cast of the spell costs (client data; a percent cost is of base mana). Aspects count as free: they stay up
    between pulls. Rage, energy and other powers count as free here."""
    _spell_data()
    c, pct = _COST.get(sid, (0, 0))
    return c or pct / 100.0 * base_mana

def sid(x): return x['action'].get('castSpell', {}).get('spellId', {}).get('spellId')

def trim(rot, keep, base_mana):
    """The rotation with only the mana-costing spells in keep (opener included); free actions all stay."""
    r = copy.deepcopy(rot)
    for k in ('priorityList', 'prepullActions'):
        r[k] = [x for x in r.get(k, []) if sid(x) in keep or not spell_cost(sid(x), base_mana)]
    return r

def drop(rot, ids):
    """The rotation without the spells in ids (opener included)."""
    r = copy.deepcopy(rot)
    for k in ('priorityList', 'prepullActions'):
        r[k] = [x for x in r.get(k, []) if sid(x) not in ids]
    return r

def at_range(rot):
    """A ranged class at a boss stands at range: no steps into melee range, no melee-range spells (client range 5 yards
    or less, like Raptor Strike), so its melee weapon never swings."""
    _spell_data(); r = copy.deepcopy(rot)
    for k in ('priorityList', 'prepullActions'):
        r[k] = [x for x in r.get(k, []) if 'move' not in x['action'] and not (_RANGE.get(sid(x)) or 99) <= 5]
    return r

def rest_time(M, H, d, fo, tap, tap_left, heal):
    """Seconds to win back M mana and H health at one rest stop: eat and drink at once (d mana/s, fo health/s), plus Spirit
    Tap's tap mana/s for its first tap_left seconds. heal = (health, mana, cast s, form mana) lets a hybrid turn mana into
    health instead: the best split of H between food and heals (casts can't overlap drinking, so their time adds)."""
    def drink(need):   # seconds to drink `need` mana
        if need <= 0: return 0.0
        if d <= 0: return float('inf')
        fast = d + tap
        return need / fast if need <= fast * tap_left else tap_left + (need - fast * tap_left) / d
    best = max(drink(M), H / fo if fo > 0 else float('inf'))
    if heal and H > 0:
        amt, cost, cast, shift = heal
        for i in range(1, 21):                     # share of H healed by spells, 5% steps
            Hs = H * i / 20.0; casts = Hs / amt
            t = max(drink(M + casts * cost + shift), (H - Hs) / fo if fo > 0 else 0.0) + casts * cast + (3.0 if shift else 0.0)
            best = min(best, t)
    return best


from boss import own_and_pet, DUNGEON, die_share, mix, behind, _phi, _z   # level 60 boss fights (pure parts)

INNERVATE = 29166
FLUSH = 100000.0   # mana added for a run that must never run dry

def dungeon_request(r):
    """A boss: the group's tank holds it, you stand behind it."""
    r['raid']['tanks'] = []; r['encounter']['targets'][0].pop('tankIndex', None)
    r['raid']['parties'][0]['players'][0]['inFrontOfTarget'] = False
    return r

DAGGER = 15   # item subclass 15 = dagger
_ITEMS = None
def dagger(wpn):
    """True when the main hand is a dagger."""
    global _ITEMS
    if _ITEMS is None:
        from kit import DB   # the gear file the kits come from
        _ITEMS = {x['i']: x for x in DB['items']}
    mh = (wpn or {}).get(MH)
    return bool(mh) and _ITEMS.get(mh[0] % 9000000, {}).get('s') == DAGGER   # (% : an item's twin without its effect, twins.py)

def boss_rot(C, wpn=None):
    """The rotation at a boss: the class's boss rotation if it has one (the leveling one may leave spells out only because
    the mob hits you), at range for a ranged class, from behind for a rogue with a dagger. Innervate goes out once a fight
    (its condition reads current mana, which a run that never runs dry can't reach; the mana it gives is the same whenever
    it is cast)."""
    rot = copy.deepcopy(C.get('boss_rot') or C['rot'])
    if C.get('ranged'): rot = at_range(rot)
    if C['cls'] == 'ROGUE' and dagger(wpn): rot = behind(rot)
    for x in rot.get('priorityList', []):
        if sid(x) == INNERVATE: x['action']['condition'] = {'cmp': {'op': 'OpGt', 'lhs': {'remainingTime': {}}, 'rhs': {'const': {'val': '20s'}}}}
    return rot

def best_pair(dur, M, tiers):
    """The two ways to fight (tier -> damage, mana a second) that do the most damage with M mana, each its own share of the fight."""
    pairs = [(i, i) for i in tiers] + [(i, j) for i in tiers for j in tiers if tiers[i][1] < tiers[j][1] and tiers[i][0] < tiers[j][0]]
    return max(pairs, key=lambda p: mix(dur, M, tiers[p[0]], tiers[p[1]]))

def dungeon(C, L, gear, wpn, talents, bonus=None, verbose=False, strike=None, cal=None):
    """Damage per second over the boss fights (DUNGEON). Mana: a player who would run dry leaves out the spells that give
    the least damage per mana first (any class, not only hunters). Each way to fight (tier k = the k least worth-it mana
    spells left out) is simmed with mana that never runs out, for its damage and its mana per second; then the fight is
    split between the two tiers that do the most damage with the mana there is (full at the pull). So mana stats buy more
    time in the better tier, a smooth slope, not all or nothing. The tiers are chosen on the base gear."""
    const = consts(C, L, gear, wpn, talents)
    cal = {k: (dict(v) if isinstance(v, dict) else v) for k, v in (cal or {}).items()}
    rot0 = boss_rot(C, wpn)
    tot = 0.0
    for dur, gap, wt in DUNGEON['fights']:
        req = lambda rot, b, it=None: dungeon_request(request(dict(C, rot=rot), L, gear, wpn, talents, dur, b, it, gap, const, strike))
        prep = run(req(rot0, bonus, 1), 'prepare')['player']
        bm, M = (prep.get('mana') or {}).get('base', 0.0), (prep.get('mana') or {}).get('max', 0.0)
        flush = dict(bonus or {}); flush['mana'] = flush.get('mana', 0) + FLUSH
        seen = {}; it = None if gap == DUNGEON['fights'][0][1] else round(lvl.ITERS * DUNGEON['fights'][0][0] / dur)   # (a long fight evens out by itself: as many seconds fought in all)
        def tier(ids):
            k = tuple(ids)
            if k not in seen: f = fight(req(drop(rot0, ids), flush, it)); seen[k] = (f['dps'] + f['pet'], max(0.0, -f['mana'] / dur))
            return seen[k]
        typ = C.get('typical', {}).get(L, {}).get(dur, {})
        c = cal.setdefault(dur, {k: v for k, v in typ.items() if k in ('burst', 'order')})   # (dies as at typical health)
        spells = sorted({sid(x) for k in ('priorityList', 'prepullActions') for x in rot0.get(k, []) if spell_cost(sid(x), bm) > 0}) if M > 0 else []
        if spells and 'drops' not in c:
            drops, tiers, left = ([], [], []) if 'order' in c else ([], [tier([])], list(spells))
            if 'order' in c:   # (which spell goes next hardly changes with the gear: typical gear's order; how many do is this set's own, looked for from typical gear's on)
                drops = list(c['order']); lo, hi = max(0, min(typ['pair']) - 1), min(len(drops), max(typ['pair']) + 1)
                tiers = {i: tier(drops[:i]) for i in range(lo, hi + 1)}
                while True:
                    a, b = best_pair(dur, M, tiers)
                    if lo and lo in (a, b): lo -= 1; tiers[lo] = tier(drops[:lo])
                    elif hi < len(drops) and hi in (a, b): hi += 1; tiers[hi] = tier(drops[:hi])
                    else: break
            while left:   # leave out next the spell that loses the least damage per mana it saves
                best = None
                for s in left:
                    t = tier(drops + [s]); saved = tiers[-1][1] - t[1]
                    if saved > 0.05:
                        cost = (tiers[-1][0] - t[0]) / saved
                        if best is None or cost < best[0]: best = (cost, s, t)
                if best is None: break
                drops.append(best[1]); tiers.append(best[2]); left.remove(best[1])
            if 'order' not in c: tiers = dict(enumerate(tiers)); a, b = best_pair(dur, M, tiers)
            c['drops'], c['pair'], c['order'] = drops, (a, b), list(drops)
            if verbose:
                for k, t in sorted(tiers.items()): print('    %.0f s tier %d (leaves out %s): dps %.1f, mana %.1f/s%s' % (dur, k, drops[:k], t[0], t[1], ' <' if k in (a, b) else ''))
        if 'drops' in c:
            a, b = c['pair']; ta = tier(c['drops'][:a]); tb = ta if b == a else tier(c['drops'][:b])
            dps = mix(dur, M, ta, tb)
        else:
            f = fight(req(rot0, bonus)); dps = f['dps'] + f['pet']
        lost = die_share(prep['stats']['Health'], c)
        tot += wt * dps * (1 - lost)
        if verbose: print('  L%d boss (level %d, %.0f s): dps %.1f mana %.0f health %.0f dies %.1f%%' % (L, L + gap, dur, dps, M, prep['stats']['Health'], 200 * lost))
    return tot, cal

def kph(C, L, gear, wpn, talents, bonus=None, cal=None, verbose=False, strike=None, travel=10.0, wand=0.0):
    if DUNGEON and L >= DUNGEON['from']: return dungeon(C, L, gear, wpn, talents, bonus, verbose, strike, cal)
    # C['typical'][L] = what this returned for typical gear at this level: whole sets are judged with that gear's chance of a
    # second mob, so a set with more health or armor dies less often than it does (own calibration = every set dies as often)
    cals = cal if cal else {}
    tot = 0.0
    for gap, wt in MIX.items():
        k, c = kph1(C, L, gear, wpn, talents, bonus, cals.get(gap), verbose, strike, travel, gap, wand)
        cals[gap] = c; tot += wt * k
    return tot, cals

def kph1(C, L, gear, wpn, talents, bonus, cal, verbose, strike, travel, gap, wand=0.0):
    e = EXP[max(10, min(63, L + gap))]; mobhp = float(e['CreatureHealth'])
    const = consts(C, L, gear, wpn, talents)
    R = lambda dur, it=None: request(C, L, gear, wpn, talents, dur, bonus, it, gap, const, strike)
    typ = C.get('typical', {}).get(L, {}).get(gap) if cal is None else None
    if cal is None:
        dur = typ['dur'] if typ else 20.0
        for _ in range(1 if typ else 2):
            f = fight(R(dur)); dur = max(6.0, min(60.0, round(mobhp / max(1.0, f['dps'] + f['pet']), 1)))
    else: dur = cal['dur']
    f = fight(R(dur))
    prep = run(R(dur, 1), 'prepare')['player']
    # Leaner ways to fight (C['lean']): a player drops the shots that give the least damage per mana first, because drinking
    # costs time. Tier k keeps the k best mana spells (the full fight's damage per mana); tier 0 keeps none (auto shot, pet).
    # Below, the main tier is mixed with tier 0 like the wand: whichever tier and share of each kill levels fastest.
    tiers = {}
    if C.get('lean'):
        bm = prep['mana'].get('base', 0.0)
        if cal is not None and 'tier' in cal: order = cal['order']; ks = [cal['tier']]
        else:
            val = {i: dmg / (n * spell_cost(i, bm)) for i, (dmg, n) in f['by'].items() if n > 0 and spell_cost(i, bm) > 0}
            order = sorted(val, key=lambda i: -val[i]); ks = list(range(1, len(order) + 1)) or [0]
        Rk = lambda keep: fight(request(dict(C, rot=trim(C['rot'], keep, bm)), L, gear, wpn, talents, dur, bonus, None, gap, const, strike))
        tiers[0] = Rk([])
        tier_of = lambda k: f if k == len(order) else Rk(order[:k])
        # (a whole set is looked at from typical gear's own number of spells on, and from the fewest and the most: further only next to the best one)
        if typ and typ.get('tier') and len(ks) > 3: ks = [k for k in ks if k in (1, len(order)) or abs(k - min(typ['tier'], len(order))) <= 1]
        for k in ks: tiers[k] = tier_of(k)
    regen = prep['mana']['regen_per_second_not_casting'] if prep.get('mana') else 0.0
    cregen = prep['mana'].get('regen_per_second_casting', 0.0) if prep.get('mana') else 0.0
    maxm = prep['mana']['max'] if prep.get('mana') else 0.0
    maxh = prep['stats']['Health']
    dS = max(1.0, f['dps'] + f['pet']); mS = max(0.0, -f['mana'] / dur); hS = max(0.0, -f['hp'] / dur)
    ps = prep['stats']
    d, fo = rate(DRINK, L) + regen, rate(FOOD, L)
    armor = prep['stats']['Armor']
    red = armor / (armor + 400.0 + 85.0 * (L + gap))
    mob = mob_dps(e) * 0.92 * (1 - red)
    if not C.get('pet_tanks', lambda L: False)(L) and not C.get('tank_engine', True):
        # the engine can't sim this class being hit (an aura it can't follow): the mob's swings, worked out here
        avoid = min(0.6, 0.05 + (ps.get('DodgePercent', 0) + ps.get('ParryPercent', 0)) / 100.0)
        hS = mob * (1 - avoid)
    hitters = 1 if C.get('pet_tanks', lambda L: False)(L) else 2
    have = 0.85 * maxh
    # an add on a kill that lasts T seconds: the damage taken before it dies (a longer kill, e.g. wanding, is riskier)
    set_before = cal is not None
    p_dead = lambda T: p_death(mob * hitters * 2 * T * cal['sev'], have)
    if cal is None:
        addc, sev = (typ['addc'], typ['sev']) if typ else danger(mob * hitters * 2 * mobhp / dS, have, mobhp / dS + travel + 15.0, hitters)
        cal = {'dur': dur, 'addc': addc, 'sev': sev}
    if C.get('ranged'):   # the first casts land while the mob runs at you: no swings for APPROACH seconds
        T0 = mobhp / dS; hS *= max(0.0, T0 - APPROACH) / T0
    if C.get('shadowform') and L >= 40: hS *= 0.85        # Shadowform: 15% less physical damage taken (client spell 15473)
    absorb = shield_mana = 0.0
    if C.get('pws'):                                       # Power Word: Shield before each pull
        rk = [x for x in PWS if x[0] <= L]
        if rk: absorb = rk[-1][1] + 0.1 * ps.get('SpellDamage', 0); shield_mana = rk[-1][2]
    # Spirit Tap doubles Spirit (so Spirit's own mana regen) for 15 s after each kill: the walk to the next mob and, after the
    # last kill before a stop, the first seconds of that rest. Its "50% of regen while casting" part is left out.
    tap = prep['mana'].get('spirit_regen_per_second', 0.0) if (C.get('spirit_tap') and L >= 15 and prep.get('mana')) else 0.0
    hpr = hp_regen(C['cls'], ps.get('Spirit', 0.0), L)        # health from Spirit: standing while walking, x1.33 sitting
    fo += SIT * hpr
    hp5 = gear.get('hp5', 0) / 5.0
    if hp5: hS = max(0.0, hS - hp5); hpr += hp5; fo += hp5
    heal = None
    if C['cls'] in SELF_HEAL and maxm > 0:
        h = heal_spell(SELF_HEAL[C['cls']], L, ps.get('HealingPower', 0.0))
        if h:
            shift = 0.0
            if C['spec'] in ('feral', 'bear') or (C['spec'] == 'shadow' and C.get('shadowform') and L >= 40):
                shift = form_cost('shadow' if C['spec'] == 'shadow' else C['spec'], L if C['spec'] != 'shadow' else 60,
                                  prep['mana'].get('base', 0.0))
            heal = h + (shift,)
    crit = prep['stats']['SpellCritPercent'] / 100.0
    Wd = wand * 0.95 * (1 + 0.5 * crit)                         # wand: no mana, not helped by spell power
    dW = Wd + f['pet'] + f['dot']                                # while wanding, pet and dots keep going
    mW = 0.0
    if tiers:                                                    # tier 0 takes the wand's place
        dW = max(1.0, tiers[0]['dps'] + tiers[0]['pet']); mW = max(0.0, -tiers[0]['mana'] / dur)
    # A pet that tanks takes the mob's swings, healed back with Mend Pet between pulls (mana; pet health regen left out:
    # not measured on Forever, and leaving it out leans against the free-shot side)
    hpm = mend_pet_hpm(L) if C['cls'] == 'HUNTER' and C.get('pet_tanks', lambda L: False)(L) else 0.0
    pet_hit = mob_dps(e) * 0.92 if hpm else 0.0
    fracs = [i / 20.0 for i in range(21)] if tiers else ([0.0, 0.2, 0.4, 0.6] if wand else [0.0])
    if tiers and 'frac' in cal: fracs = [cal['frac']]   # stat variants keep the base fight's tier and mix: a smooth slope
    mains = [(k, x) for k, x in tiers.items() if k] or [(None, f)]
    # typical gear: the danger is set again for the kill time it chose (finishing with a wand or free shots takes longer)
    more = lambda: next((k for k in (best[8] - 1, best[8] + 1) if 1 <= k <= len(order) and k not in tiers), None) if tiers and typ and best[8] else None
    for again in range(20 if tiers and typ else 1 if typ or set_before else 4):
        if again and typ:
            k = more()
            if k is None: break
            tiers[k] = tier_of(k); mains = [(k, x) for k, x in tiers.items() if k]
        elif again: cal['addc'], cal['sev'] = danger(mob * hitters * 2 * best[2], have, best[2] + travel + best[5], hitters)
        best = None
        for (tk, fm), frac in [(m, fr) for m in mains for fr in fracs]:   # share of the mob's health done while wanding (or tier 0)
            dS = max(1.0, fm['dps'] + fm['pet']); mS = max(0.0, -fm['mana'] / dur)
            ts = (1 - frac) * mobhp / dS; tw = frac * mobhp / dW if frac else 0.0
            T = ts + tw
            walk = min(travel, TAP_SECONDS)
            f5 = min(travel, max(0.0, FSR - tw))   # travel seconds still inside the five-second rule after the last mana spell
            Mk = max(0.0, mS * ts + mW * tw + (pet_hit * T / hpm if hpm else 0.0) + shield_mana
                     - cregen * f5 - regen * (travel - f5) - tap * max(0.0, walk - f5))
            Hk = max(0.0, hS * T - absorb - hpr * travel)                                   # per kill
            n = min(maxm / Mk if Mk > 0 else 50.0, 0.6 * maxh / Hk if Hk > 0 else 50.0, 50.0)
            n = max(1.0, n)
            rest = rest_time(n * Mk, n * Hk, d, fo, tap, max(0.0, TAP_SECONDS - travel), heal) / n + REST_STOP / n
            death = cal['addc'] * p_dead(T) * DEATH_COST
            k = 3600.0 / (T + travel + rest + death)
            if best is None or k > best[0]: best = (k, frac, T, Mk, Hk, rest, n, death, tk, fm)
    k, frac, T, Mk, Hk, rest, n, death, tk, fm = best
    if tiers and 'tier' not in cal: cal.update(frac=frac, tier=tk, order=order)
    pdeath = p_dead(T)
    if verbose:
        if tiers: print('    keeps %d of %d mana spells: %s' % (tk, len(order), order[:tk]))
        print(('  L%d%+d dps %.1f pet %.1f ' + ('free shots' if tiers else 'wand') + ' %.0f%% | kill %.1fs mana/kill %.0f hp/kill %.0f rest %.1fs (%.1f kills/stop) death %.1fs (p %.2f) -> %.1f kills/h')
              % (L, gap, fm['dps'], fm['pet'], frac * 100, T, Mk, Hk, rest, n, death, pdeath, k))
    return k, cal
