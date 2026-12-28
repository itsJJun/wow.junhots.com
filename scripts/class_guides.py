#!/usr/bin/env python3
"""Class leveling guides (/hunter-guide/ first, 16 Dec board item "class guides for other classes").

  public/<class>-guide/data/guide.json   drawn by /assets/class-guide.js (+ class-guide.css) on the page build_site.py makes

What the page shows and where it comes from:
  talent trees and the talent order   Talent planner data (Forever's own talent tree, 1.60.1) + the order in
                                      scripts/class_guide_text.py, checked here: one point a level from 10, rows open by
                                      points in that tree, the talent above at full rank, no rank past its max
  trainer by level, costs, spell text public/class-spells/data/<class>.json (Forever game files)
  best ranged weapon by level         public/item/data (the Items pages' Best gear by level data) and our stat weights
                                      (w.json), scored like /assets/gear-score.js; quests, dungeons and vendors only
  wands (Warlock, Mage, Priest)       scripts/guide_wands.cjs: Best gear by level's own picks, only the real steps up;
                                      the Warlock's go into public/warlock-guide/index.html between /*wands*/ and /*end*/
  stat values                         our stat weights for the spec (w.json), per level band
  dungeons                            public/dungeons/data/dungeons.json
  pet skills and who teaches them     public/hunter-pets/data/pets.json
  racials                             Forever's game files (SkillLineAbility, Spell texts) via class_spells.Book
  macros                              public/class-spells/data/macros.json (every spell name checked there)
Every {Spell} in the written text must be a spell, talent, pet skill or racial of the class, learned by the level it is
shown at. Anything that breaks a rule stops the build.

Run: python3 scripts/class_guides.py --gear [--check]   stats and weapon lists only, from the committed gear scores (after every new w.json)
     python3 scripts/class_guides.py   (needs the project files for the talents and racials; CI does not run it)
"""
import collections, json, os, re, subprocess, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
sys.path.insert(0, os.path.join(REPO, 'scripts'))
import class_guide_text as T

CID = {'WARRIOR': 1, 'PALADIN': 2, 'HUNTER': 3, 'ROGUE': 4, 'PRIEST': 5, 'SHAMAN': 7, 'MAGE': 8, 'WARLOCK': 9, 'DRUID': 11}
CMASK = {1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 7: 64, 8: 128, 9: 256, 11: 1024}
NAME = {'WARRIOR': 'Warrior', 'PALADIN': 'Paladin', 'HUNTER': 'Hunter', 'ROGUE': 'Rogue', 'PRIEST': 'Priest', 'SHAMAN': 'Shaman',
        'MAGE': 'Mage', 'WARLOCK': 'Warlock', 'DRUID': 'Druid'}
COLOR = {'WARRIOR': '#c79c6e', 'PALADIN': '#f58cba', 'HUNTER': '#abd473', 'ROGUE': '#fff569', 'PRIEST': '#ffffff', 'SHAMAN': '#0070de',
         'MAGE': '#69ccf0', 'WARLOCK': '#9482c9', 'DRUID': '#ff7d0a'}
# the weapon road each class follows on the My level tab: inventory types, weapon subclasses
# (melee: scored with the main-hand dps and speed weights; a weapon type the class's races don't start with is usable from
# the level a weapon master can teach it: 10, or the game's own later level, polearms at 20)
ROAD = {'HUNTER': {'name': 'ranged weapon', 'inv': (15, 26), 'sub': (2, 3, 18), 'icon': 'inv_weapon_bow_02'},
        'PALADIN': {'name': 'two-handed weapon', 'inv': (17,), 'sub': (1, 5, 6, 8), 'icon': 'inv_hammer_04', 'melee': True},
        'DRUID': {'name': 'two-handed weapon', 'inv': (17,), 'sub': (5, 6, 10), 'icon': 'inv_staff_08', 'melee': True},
        'WARRIOR': {'name': 'one-handed weapon', 'inv': (13, 21), 'sub': (0, 4, 7, 13, 15), 'icon': 'inv_sword_04', 'melee': True},
        'MAGE': {'name': 'staff', 'inv': (17,), 'sub': (10,), 'icon': 'inv_staff_08', 'melee': True, 'cast': True},
        'ROGUE': {'name': 'main-hand weapon', 'inv': (13, 21), 'sub': (0, 4, 7, 13), 'icon': 'inv_sword_04', 'melee': True},
        'SHAMAN': {'name': 'two-handed weapon', 'inv': (17,), 'sub': (1, 5, 10), 'icon': 'inv_hammer_04', 'melee': True},
        'PRIEST': {'name': 'wand', 'icon': 'inv_wand_01'}}   # (its rows: guide_wands.cjs)
TRAIN_LEVEL = 10   # /assets/gear-score.js TRAIN_LEVEL
BASE = {'*': {'Attack': 'ability_meleedamage'}, 'HUNTER': {'Auto Shot': 'ability_whirlwind'}, 'PRIEST': {'Shoot': 'ability_shootwand'}}   # every character has these at 1
RACE_LINE = {'Human': 754, 'Orc': 125, 'Dwarf': 101, 'Night Elf': 126, 'Undead': 220, 'Tauren': 124, 'Gnome': 753, 'Troll': 733,
             'High Order Skyborne': 2980, 'Windshaper Skyborne': 2980}
RACE_IC = {'Human': 'achievement_character_human_male', 'Orc': 'achievement_character_orc_male', 'Dwarf': 'achievement_character_dwarf_male',
           'Night Elf': 'achievement_character_nightelf_male', 'Undead': 'achievement_character_undead_male', 'Tauren': 'achievement_character_tauren_male',
           'Gnome': 'achievement_character_gnome_male', 'Troll': 'achievement_character_troll_male',
           'High Order Skyborne': 'spell_nature_cyclone', 'Windshaper Skyborne': 'spell_nature_cyclone'}   # (no Skyborne portrait on the icon site: a wind icon)
KS = {'q': 'Quest', 'd': 'Dungeon', 't': 'Dungeon', 'v': 'Vendor'}


def die(msg):
    sys.exit('class_guides: ' + msg)


def load(p):
    return json.load(open(os.path.join(PUB, p)))


def talents(cls):
    d = json.load(open(os.path.join(SRC, 'talent-planner/data.json')))
    c = next(c for c in d['classes'] if c['id'] == cls)
    ids = {n['id']: n for t in c['tabs'] for n in t['nodes']}
    trees = []
    for ti, t in enumerate(c['tabs']):
        nodes = []
        for n in t['nodes']:
            # an edge from a lower row is the other end of it; a same-row edge counts one way only (Mind Flay -> Improved Mind Flay)
            pre = [ids[p]['n'] for p in n['pre'] if ids[p]['r'] < n['r'] or (ids[p]['r'] == n['r'] and n['id'] not in ids[p]['pre'])]
            nodes.append({'n': n['n'], 'r': n['r'], 'c': n['c'], 'max': n['max'], 'need': n['need'], 'ic': n['ic'], 'd': n['d'][-1], 'd1': n['d'][0], 'pre': pre, 't': ti})
        for x in nodes:   # the guide draws arrows straight down a column or rightwards along a row only
            for pn in x['pre']:
                a = next(y for y in nodes if y['n'] == pn)
                if not ((a['c'] == x['c'] and a['r'] < x['r']) or (a['r'] == x['r'] and a['c'] < x['c'])):
                    die('%s %s: arrow from %s is not straight down or rightwards' % (cls, x['n'], pn))
        trees.append({'name': t['name'], 'nodes': nodes, 'bg': t['bg'][4:], 'ic': SPEC_IC[cls][t['name']]})
    return trees


def check_plan(g, trees):
    tal = {n['n']: n for t in trees for n in t['nodes']}
    by_level, spent, per_tree, learned = {}, collections.Counter(), [0, 0, 0], {}
    for p in g['plan']:
        a, b, name = p[0], p[1], p[2]
        if name not in tal: die('%s: no talent named %r on Forever' % (g['cls'], name))
        for L in range(a, b + 1):
            if L in by_level: die('level %d has two talents' % L)
            n = tal[name]
            if per_tree[n['t']] < n['need']: die('%s at %d: needs %d points in %s, has %d' % (name, L, n['need'], trees[n['t']]['name'], per_tree[n['t']]))
            for q in n['pre']:
                if spent[q] < tal[q]['max']: die('%s at %d: needs %s at full rank first' % (name, L, q))
            spent[name] += 1
            if spent[name] > n['max']: die('%s at %d: past its %d ranks' % (name, L, n['max']))
            per_tree[n['t']] += 1
            by_level[L] = name
            learned.setdefault(name, L)
    if sorted(by_level) != list(range(10, 61)): die('the plan must give one talent a level from 10 to 60')
    if '/'.join(map(str, per_tree)) != g['spec']['split']: die('plan ends %s, spec says %s' % (per_tree, g['spec']['split']))
    return learned, per_tree


# a mage's city teleports and portals: one faction each (the trainer file has no faction), shown only to that side
# each tree's spec icon (Classic Era TalentTab, as the talent planner's titles) and its in-game background art:
# public/assets/talent-bg/<bg>.webp = Forever's Interface/TalentFrame/<Spec>-TopLeft/TopRight/BottomLeft/BottomRight joined
SPEC_IC = {'MAGE': {'Arcane': 'spell_holy_magicalsentry', 'Fire': 'spell_fire_firebolt02', 'Frost': 'spell_frost_frostbolt02'},
           'WARRIOR': {'Arms': 'ability_rogue_eviscerate', 'Fury': 'ability_warrior_innerrage', 'Protection': 'inv_shield_06'},
           'ROGUE': {'Assassination': 'ability_rogue_eviscerate', 'Combat': 'ability_backstab', 'Subtlety': 'ability_stealth'},
           'PRIEST': {'Discipline': 'spell_holy_wordfortitude', 'Holy': 'spell_holy_guardianspirit', 'Shadow': 'spell_shadow_shadowwordpain'},
           'SHAMAN': {'Elemental': 'spell_nature_lightning', 'Enhancement': 'spell_nature_lightningshield', 'Restoration': 'spell_nature_magicimmunity'},
           'DRUID': {'Balance': 'spell_nature_starfall', 'Feral Combat': 'ability_racial_bearform', 'Restoration': 'spell_nature_healingtouch'},
           'WARLOCK': {'Affliction': 'spell_shadow_deathcoil', 'Demonology': 'spell_shadow_metamorphosis', 'Destruction': 'spell_shadow_rainoffire'},
           'HUNTER': {'Beast Mastery': 'ability_hunter_beasttaming', 'Marksmanship': 'ability_marksmanship', 'Survival': 'ability_hunter_swiftstrike'},
           'PALADIN': {'Holy': 'spell_holy_holybolt', 'Protection': 'spell_holy_devotionaura', 'Retribution': 'spell_holy_auraoflight'}}
CITY_SIDE = {'Orgrimmar': 'H', 'Undercity': 'H', 'Thunder Bluff': 'H', 'Silvermoon': 'H', 'Stormwind': 'A', 'Ironforge': 'A', 'Darnassus': 'A', 'Exodar': 'A'}


def race_only(cls):   # spell id -> (side, race names) for a spell only some of the class's races learn (priest racial spells)
    import class_spells as CS
    races = [r for r in gear_db()['races'] if CID[cls] in r['cl']]
    out = {}
    for a in CS.rd(CS.F, 'SkillLineAbility.csv'):
        m = int(a['RaceMasks_0'] or 0)
        if m <= 0: continue
        have = [r for r in races if m & (1 << (r['id'] - 1))]
        if not have or len(have) == len(races): continue
        sides = set(r['f'] for r in have)
        out[int(a['Spell'])] = ({'Horde': 'H', 'Alliance': 'A'}[sides.pop()] if len(sides) == 1 else '', ', '.join(r['n'] for r in have))
    return out


def trainer(cls):
    d = load('class-spells/data/%s.json' % cls.lower())
    d['s'] = [x for x in d['s'] if (d['w'].get(str(x[4][0][0])) or [0])[0] != '?']   # (a spell nobody has found yet is no tip: Aspect of the Viper)
    ro = race_only(cls)
    learn, icon, train, text = {}, {}, collections.defaultdict(list), {}
    for s in d['s']:
        name, ic = s[0], s[2]
        m = re.match(r'(?:Teleport|Portal): (.+)$', name); m = m if m and m.group(1) in CITY_SIDE else None
        icon[name] = ic
        for r in s[4]:
            lv, cost = r[1] or 1, r[2]
            if name not in learn or lv < learn[name][0]: learn[name] = (lv, cost)
            text.setdefault(name, re.sub('[\x01\x02]', '', r[3] or ''))
            if cost:   # sold by the trainer (talent ranks and free level-1 spells are not)
                side, who = ro.get(r[0], ('', ''))
                row = [name, ic, r[9] or '', cost, CITY_SIDE[m.group(1)] if m else side, who]
                while row and not row[-1] and len(row) > 4: row.pop()
                train[lv].append(row)
    return learn, icon, train, text


def pet_data():
    d = load('hunter-pets/data/pets.json')
    zones = d['z']
    teach = collections.defaultdict(list)   # (key, rank index) -> beasts
    for b in d['b']:
        for key, ri in b[8]:
            teach[(key, ri)].append(b)
    abil = []
    for key, a in d['a'].items():
        ranks = []
        for ri, r in enumerate(a[4]):
            who = {}   # continent -> the lowest beast that knows it (not below the rank's own level - 2)
            for b in sorted(teach.get((key, ri), []), key=lambda b: (b[2], b[0])):
                z = zones.get(str(b[6]))
                if not z: continue
                if z[1] not in who and b[2] >= r[1] - 2: who[z[1]] = [b[1], b[2], b[3], z[0]]
            ranks.append([r[1], re.sub('[\x01\x02]', '', r[2]), who.get(0), who.get(1)])
        abil.append([key, a[0], a[1], ranks])
    fams = [[f[1], f[2], f[4]] for f in d['f']]
    return abil, fams


def racials(cls):
    import class_spells as CS
    book = CS.Book(CS.F)
    gear = json.load(open(os.path.join(SRC, 'crafted-upgrades/gear_db.json')))
    cid = CID[cls]
    sla = CS.rd(CS.F, 'SkillLineAbility.csv')
    out = []
    for r in gear['races']:
        if cid not in r['cl']: continue
        line = RACE_LINE.get(r['n'])
        rows = []
        for a in sla:
            if int(a['SkillLine']) != line: continue
            cm = int(a['ClassMask'])
            if cm > 0 and not cm & CMASK[cid]: continue
            sid = a['Spell']
            txt = book.text(sid, 60)[0]
            if not txt: continue
            dur = book.facts(sid)[4]
            txt = re.sub(r' for \.', (' for %s.' % dur) if dur else '.', txt)   # a duration the text leaves blank
            txt = re.sub(r'\s*Lasts \.', '', txt)
            passive = int(CS.num(book.misc.get(sid, {}).get('Attributes_0', 0))) & 0x40
            rows.append([book.name.get(sid, '?'), 'Passive' if passive else 'Button', txt])
        out.append([r['n'], r['f'], RACE_IC.get(r['n'], ''), rows])
    return out


_WANDS = None
def wands():   # the wands worth getting, for the Warlock, Mage and Priest guides: Best gear by level's own picks (28 Dec)
    global _WANDS
    if _WANDS is None: _WANDS = json.loads(subprocess.run(['node', os.path.join(REPO, 'scripts/guide_wands.cjs')], capture_output=True, text=True, check=True).stdout)
    return _WANDS


def wand_page(write):   # the Warlock guide is a page of its own: the rows stand in it
    p = os.path.join(PUB, 'warlock-guide/index.html'); t = open(p, encoding='utf-8').read()
    new = re.sub(r'(?<=/\*wands\*/)[^\n]*(?=/\*end\*/)', lambda m: json.dumps(wands()['WARLOCK'], separators=(',', ':'), ensure_ascii=False), t)
    if write and new != t: open(p, 'w', encoding='utf-8').write(new)
    return new == t and '/*wands*/' in t


def road(cls, spec):
    if cls not in ROAD: return {}
    if cls == 'PRIEST': return wands()[cls]
    R = ROAD[cls]
    g, ix, W = load('item/data/g.json'), load('item/data/index.json')['i'], load('item/data/w.json')['W']
    bands = W[cls][spec]['b']
    def wts(L):
        for up, w in bands:
            if L <= up: return w
        return bands[-1][1]
    pre = '' if R.get('melee') else 'ranged'
    def score(w, st, dps, sp, i):   # /assets/gear-score.js G.score for a main-hand or ranged weapon
        s = sum(v * w.get(k, 0) for k, v in (st or {}).items()) + (w.get('fx') or {}).get(str(i), 0)
        if dps:
            k = (pre + 'Speed') if pre else 'speed'
            wt, ref = w.get(k, 0), w.get(k + 'Ref', 2.8 if pre else 3.3)
            s += max(0, dps * w.get(pre + 'Dps' if pre else 'dps', 0) + ((sp - ref) * 10 * wt if wt and sp else 0))
        return s
    mask = CMASK[CID[cls]]
    gdb = gear_db()
    wprof = set(gdb['wprof'][str(CID[cls])])
    out = {}
    for side, key in ((2, 'H'), (1, 'A')):
        # weapon types every race of this class and faction starts with; any other from the weapon master's level
        races = [r for r in gdb['races'] if CID[cls] in r['cl'] and r['f'] == ('Horde' if side == 2 else 'Alliance')]
        start = set.intersection(*[set((gdb['startw'].get(str(r['id'])) or {}).get(str(CID[cls])) or []) for r in races]) if races else set()
        def from_lv(sub):
            if sub in start or not R.get('melee'): return 1
            return max(TRAIN_LEVEL, int((gdb['wtrain'] or {}).get(str(sub), 0)))
        cand = []
        for k, e in g['i'].items():
            x = ix.get(k)
            if not x or x[5] != 2 or x[7] not in R['inv'] or x[6] not in R['sub'] or x[6] not in wprof: continue
            at = None
            for s in e[4]:
                if s[0] not in KS or (s[2] and s[2] != side) or (s[3] and not s[3] & mask): continue
                lv = max(x[4] or 0, s[1], from_lv(x[6]))
                if at is None or lv < at[0] or (lv == at[0] and s[0] == 'q' and at[1][0] != 'q'): at = (lv, s)
            if at: cand.append((k, x, e, at))
        rows, cur, seen = [], None, set()
        for L in range(1, 61):
            w = wts(L)
            best = max(((score(w, e[0], e[1], e[2], k), k, x, e, at) for k, x, e, at in cand if at[0] <= L), default=None, key=lambda t: t[0])
            if not best or best[1] in seen: continue
            cs = score(w, cur[3][0], cur[3][1], cur[3][2], cur[1]) if cur else 0
            if cur and best[0] < cs * 1.05: continue   # under 5% better: not worth a line
            sc, k, x, e, at = best
            s = at[1]
            where = s[4]
            if s[0] in 'dt':
                dn = g['p'][s[5]] if isinstance(s[5], int) and s[5] < len(g['p']) else ''
                where = 'Trash in ' + dn if s[4] == 'Trash Drops' else s[4] + ', ' + dn
            rows.append([L, int(k), x[0], x[2], x[1], KS[s[0]], where, round(e[1] or 0, 1), e[2] or 0, e[0] or {}, x[9], round(sc)])
            seen.add(k); cur = best
        out[key] = rows
    return out


_GDB = None
def gear_db():   # Gear upgrades' item data: weapon types by class, start weapons by race, weapon master levels
    global _GDB
    if _GDB is None:
        import gzip   # the file Gear upgrades loads now
        src = re.search(r'id="gdb"[^>]*data-src="/(data/gear-[0-9a-f]+\.bin)"', open(os.path.join(PUB, 'gear-upgrades', 'index.html')).read()).group(1)
        _GDB = json.loads(gzip.open(os.path.join(PUB, src)).read())
    return _GDB


def stats(cls, spec):
    W = load('item/data/w.json')['W'][cls][spec]['b']
    keep = ['agi', 'str', 'atkpwr', 'rgdatkpwr', 'splpwr', 'critPct', 'hitPct', 'sta', 'int', 'spi', 'manargn']
    return [[up, {k: round(w[k], 2) for k in keep if w.get(k)}] for up, w in W]


def dungeons():
    d = load('dungeons/data/dungeons.json')
    side = {'hall-of-thanes': 'A', 'the-stockade': 'A', 'ragefire-chasm': 'H'}   # (gear-score.js DUNGEON_SIDE)
    return [[x['n'], x['s'], x['lv'][0], x['lv'][1], x['ic'], x['z'], side.get(x['s'], '')] for x in d['d']]


def build(cls):
    g = dict(T.CLASSES[cls]); g['cls'] = cls
    trees = talents(cls)
    learned_tal, split = check_plan(g, trees)
    learn, icon, train, text = trainer(cls)
    abil, fams = pet_data() if cls == 'HUNTER' else ([], [])
    races = racials(cls)
    # every name the written text may use, with the level you have it
    known = {n: lv for n, (lv, _) in learn.items()}
    # a talent's spell is yours only from the level the plan takes it (the trainer data also lists it, from the spell's own
    # level), and its higher ranks are trained only once you have it: a rank before that level moves to it, a talent the
    # plan never takes leaves the trainer list
    tal_names = {n['n'] for t in trees for n in t['nodes']}
    for n in tal_names - set(learned_tal): known.pop(n, None)
    for t in trees:
        for n in t['nodes']:
            if n['n'] in learned_tal: known[n['n']] = max(known.get(n['n'], 0), learned_tal[n['n']]); icon.setdefault(n['n'], n['ic'])
    moved = collections.defaultdict(list)
    for L in list(train):
        keep = []
        for x in train[L]:
            if x[0] not in tal_names: keep.append(x)
            elif x[0] in learned_tal: (keep if learned_tal[x[0]] <= L else moved[learned_tal[x[0]]]).append(x)
        train[L] = keep
    for L, xs in moved.items(): train[L] = train.get(L, []) + xs
    for L in [L for L in train if not train[L]]: del train[L]
    for k, ic in dict(BASE['*'], **BASE.get(cls, {})).items(): known[k] = 1; icon[k] = ic
    for a in abil: known.setdefault(a[1], a[3][0][0] if a[3] else 1); icon.setdefault(a[1], a[2])
    for r in races:
        for x in r[3]: known.setdefault(x[0], 1)

    def need(name, lv, where):
        if name == 'Pet': return
        if name not in known: die('%s: %r is not a %s spell, talent or pet skill on Forever' % (where, name, NAME[cls]))
        if known[name] > lv: die('%s: %r is used at %d but you get it at %d' % (where, name, lv, known[name]))

    def marks(txt, lv, where):
        for m in re.findall(r'\{([^}]+)\}', txt): need(m, lv, where)

    for b in g['bands']:
        for name, _ in b['one']: need(name, b['from'], 'band %s' % b['name'])
        for n in b['notes']:
            m = re.search(r'\((\d+)\)', n)
            marks(n, int(m.group(1)) if m else b['from'], 'band note')
    two = g.get('two')
    if two:
        for x in two['steps']: need(x[0], 60 if len(x) < 3 else x[2], 'two enemies')   # (the page shows a step from the level you have it)
        for lv, old, new, _ in two.get('swap', []):
            if old not in [x[0] for x in two['steps']]: die('two enemies swap: no step %r' % old)
            need(new, lv, 'two enemies')
        for lv, name, txt in two.get('late', []): need(name, lv, 'two enemies'); marks(txt, lv, 'two enemies')
        marks(two['early'], 60, 'two enemies')
        for t in [two['early']] + two['rules'] + [x[2] for x in two.get('late', [])]:   # shown as written: a "(N)" level mark would show raw
            if re.search(r'\(\d+\)', t): die('two enemies: no "(N)" level marks here: %r' % t)
        for r in two['rules']: marks(r, two['from'], 'two enemies rule')
    for k in g.get('keep', []): need(k[0], k[1], 'keep up')
    pack = g.get('pack')
    if pack:
        for lv, old, new, _ in pack.get('swap', []):
            if old not in [x[0] for x in pack['steps']]: die('pack swap: no step %r' % old)
            need(new, lv, 'pack')
        for x in pack['steps']: need(x[0], 60 if len(x) < 3 else x[2], 'pack')   # the page shows a step only from the level you have it
        for name, lv, _ in pack.get('from30', []): need(name, lv, 'pack')
        for r in pack['rules']:
            m = re.search(r'\((\d+)\)', r)
            marks(r, int(m.group(1)) if m else 13, 'pack rule')
    for lv, m in g['milestones'].items(): marks(m.split('|', 1)[1], lv, 'milestone %d' % lv)
    for t in g['tips']:
        marks(t[1], 60, 'tip')
        if t[2] and t[2] != 'game' and t[2] not in g['sources']: die('tip source %r unknown' % t[2])
    for p in g['plan']:
        if len(p) > 4 and p[2] not in g.get('differ', {}): die('plan %s marked differ without a note' % p[2])

    macros = load('class-spells/data/macros.json').get(cls, [])
    out = {
        'v': 1, 'cls': cls, 'name': NAME[cls], 'color': COLOR[cls], 'spec': g['spec'], 'hero': g['hero'], 'split': split,
        'trees': [{'name': t['name'], 'bg': t['bg'], 'ic': t['ic'],
                   'nodes': [[n['n'], n['r'], n['c'], n['max'], n['ic'], n['d'], n['d1'], n['need'], n['pre']] for n in t['nodes']]} for t in trees],
        'plan': [p[:4] + ([1] if len(p) > 4 else []) for p in g['plan']], 'differ': g.get('differ', {}),
        'train': {str(k): v for k, v in sorted(train.items())},
        'known': known, 'icon': icon,
        'text': dict(text, **{n['n']: n['d'] for t in trees for n in t['nodes'] if n['n'] in learned_tal}, **{x[0]: x[2] for r in races for x in r[3]},
                     **{a[1]: a[3][0][1] for a in abil if a[3]}),
        'bands': g['bands'], 'keep': g.get('keep', []), 'two': two, 'pack': pack, 'milestones': {str(k): v for k, v in g['milestones'].items()}, 'tips': g['tips'],
        **({'wands': wands()[cls]} if cls == 'MAGE' else {}), 'road': road(cls, g['spec']['key']), 'roadName': ROAD.get(cls, {}).get('name', ''), 'roadIcon': ROAD.get(cls, {}).get('icon', ''), 'roadCast': bool(ROAD.get(cls, {}).get('cast')),
        'stats': stats(cls, g['spec']['key']), 'dungeons': dungeons(), 'races': races, 'macros': macros,
        'pets': {'abil': abil, 'fams': fams, 'note': g.get('pet_note', '')} if abil else None,
        'sources': g['sources'], 'updated': g['updated'],
    }
    d = os.path.join(PUB, '%s-guide' % cls.lower(), 'data')
    os.makedirs(d, exist_ok=True)
    json.dump(out, open(os.path.join(d, 'guide.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('%s guide: %d talents, %d trainer levels, %d road H / %d A, %d races, %d macros' % (
        NAME[cls], len(g['plan']), len(train), len(out['road'].get('H', [])), len(out['road'].get('A', [])), len(races), len(macros)))
    return out


def gear(write):   # only what comes from the gear scores: runs alone on the committed files, after every change of item/data/w.json or g.json
    bad = []
    for cls in T.CLASSES:
        p = os.path.join(PUB, '%s-guide' % cls.lower(), 'data', 'guide.json'); d = json.load(open(p)); key = T.CLASSES[cls]['spec']['key']
        new = json.loads(json.dumps({'road': road(cls, key), 'stats': stats(cls, key), **({'wands': wands()[cls]} if cls == 'MAGE' else {})}))
        old = {k: d.get(k) for k in new}
        if new == old: continue
        for side in new['road']:
            a, b = [x[2] for x in old['road'].get(side, [])], [x[2] for x in new['road'][side]]
            if a != b: bad.append('%s %s weapons: + %s, - %s' % (NAME[cls], side, ', '.join(x for x in b if x not in a) or 'none', ', '.join(x for x in a if x not in b) or 'none'))
        if new['stats'] != old['stats']: bad.append('%s stats: level 60 %s, was %s' % (NAME[cls], new['stats'][-1][1], old['stats'][-1][1]))
        elif new.get('wands') != old.get('wands'): bad.append('%s wands' % NAME[cls])
        elif new['road'] != old['road'] and not any(b.startswith(NAME[cls]) for b in bad): bad.append('%s weapon scores' % NAME[cls])
        d.update(new)
        if write: json.dump(d, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
    if not wand_page(write): bad.append('Warlock wands')
    print('\n'.join(bad + [('%d parts of the class guides ' % len(bad)) + ('taken from the gear scores again' if write else 'are not what the gear scores say (run class_guides.py --gear)')])); return not bad


if __name__ == '__main__':
    if '--gear' in sys.argv: w = '--check' not in sys.argv; sys.exit(0 if gear(w) or w else 1)
    for c in (sys.argv[1:] or T.CLASSES):
        build(c.upper())
