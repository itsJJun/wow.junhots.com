#!/usr/bin/env python3
"""Item and recipe pages (5 Dec, wowf.io study ideas #4 and #5): /item/<id>/<slug> and /recipe/<spell id>/<slug>.

One page each (public/item/index.html, public/recipe/index.html, drawn by /assets/db.js); the Worker (src/dbpage.js)
serves them for every address with the item's or recipe's own title and link preview. This script writes the data:

  public/item/data/i<NN>.json    100 files, item id % 100: {id: record}   (record keys: see item_rec())
  public/item/data/index.json    {"i": {id: [name, quality, icon, item level, req level, class, subclass, slot, sources, slug]}}
  public/recipe/data/r<NN>.json  100 files, spell id % 100: {id: record}  (see recipe_rec())
  public/recipe/data/index.json  {"r": {id: [name, prof, learn skill, icon, quality, how, category, slug, product id, made per craft,
                                  [[reagent id, count, vendor price or 0]]]}, "p": profs}
  public/item/data/w.json        stat weights per class/spec/level (the Gear upgrades page's own, for "Upgrade for you?")

Sources (what each fact comes from; Forever's own data first):
  game files (wago.tools db2, product wowf 1.60.1.71139) + the game's hotfix cache   <SRC>/own-items/
     names, quality, level, slot, type, binding, prices, stats, use/equip effects (spell text, numbers filled in)
  Blizzard's Forever item data (API)                     <SRC>/own-items/items.json.gz    tooltip lines of 7,188 items
  Gear upgrades' item data (/data/gear-*.bin)            Forever stats of every wearable item, weights
  Forever Dungeon Journal                                <SRC>/level-route/fdj_db.json    boss loot, Forever tooltips
  QuestieDB (Forever)                                    <SRC>/level-route/qdb-28nov-questie.json   who drops / sells it
  quest pages (public/quest/data)                        quest rewards, objectives, on the Level route
  Profession leveling data (wowtbc.gg, Forever)          <SRC>/profession-leveling/data.json   recipes, how to learn
  CMaNGOS classic-db, GPL-3.0 (scripts/db_cdb.py)        drop chances, vendor stock, trainer prices: Classic 1.12, marked
Run: python3 scripts/db_pages.py
"""
import collections, csv, glob, gzip, json, math, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
OWN = os.path.join(SRC, 'own-items')
EXTRA = os.path.join(REPO, 'scripts/data/db2')   # small db2 tables own-items lacks (ItemClass, ItemSubClass, SpellDuration, SpellAuraOptions)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import db_cdb, disenchant_source, fish_source, recipe_skill, recipe_source, world_drops

rows = lambda f: csv.DictReader(open(f, encoding='utf-8'))
# ("High Test": High Test Eternium Fishing Line is a real Stranglethorn fishing prize)
JUNK = re.compile(r'(?<!High )\btest\b|\b(unused|deprecated|nyi|zzold|placeholder|reuseme|debug)\b|^monster -|^\[|^zz|^tes |\(old\)|^template item$', re.I)   # (Template Item: a blank green chest with no icon, 12 Dec sweep)
JUNK2 = re.compile(r'\bPH\b|^OLD\b|\bQA\b|\bDEV\b|^NPC |\bDNT\b|\bTMP\b|\bUNUSED\b|^\d+ (Green|Blue|Epic|Purple)\b')
QUAL = {'poor': 0, 'common': 1, 'uncommon': 2, 'rare': 3, 'epic': 4, 'legendary': 5}
SLOT = {1: 'Head', 2: 'Neck', 3: 'Shoulder', 4: 'Shirt', 5: 'Chest', 6: 'Waist', 7: 'Legs', 8: 'Feet', 9: 'Wrist', 10: 'Hands',
        11: 'Finger', 12: 'Trinket', 13: 'One-Hand', 14: 'Off Hand', 15: 'Ranged', 16: 'Back', 17: 'Two-Hand', 18: 'Bag', 19: 'Tabard',
        20: 'Chest', 21: 'Main Hand', 22: 'Off Hand', 23: 'Held In Off-hand', 24: 'Ammo', 25: 'Thrown', 26: 'Ranged', 27: 'Quiver', 28: 'Relic'}
BIND = {1: 'Binds when picked up', 2: 'Binds when equipped', 3: 'Binds when used', 4: 'Quest Item'}
CLASSES = [(1, 'Warrior'), (2, 'Paladin'), (4, 'Hunter'), (8, 'Rogue'), (16, 'Priest'), (64, 'Shaman'), (128, 'Mage'), (256, 'Warlock'), (1024, 'Druid')]
ALLC = sum(m for m, _ in CLASSES)
PROF_KEY = {164: 'blacksmithing', 165: 'leatherworking', 171: 'alchemy', 182: 'herbalism', 185: 'cooking', 186: 'mining', 197: 'tailoring',
            202: 'engineering', 333: 'enchanting', 356: 'fishing', 393: 'skinning', 129: 'firstaid'}
PROF_NAME = {'blacksmithing': 'Blacksmithing', 'leatherworking': 'Leatherworking', 'alchemy': 'Alchemy', 'herbalism': 'Herbalism', 'cooking': 'Cooking',
             'mining': 'Mining', 'tailoring': 'Tailoring', 'engineering': 'Engineering', 'enchanting': 'Enchanting', 'fishing': 'Fishing',
             'skinning': 'Skinning', 'firstaid': 'First Aid'}
PROF_ICON = {'blacksmithing': 'trade_blacksmithing', 'leatherworking': 'inv_misc_armorkit_17', 'alchemy': 'trade_alchemy', 'herbalism': 'trade_herbalism',
             'cooking': 'inv_misc_food_15', 'mining': 'trade_mining', 'tailoring': 'trade_tailoring', 'engineering': 'trade_engineering',
             'enchanting': 'trade_engraving', 'fishing': 'trade_fishing', 'skinning': 'inv_misc_pelt_wolf_01', 'firstaid': 'spell_holy_sealofsacrifice'}
STN = {'sta': 'Stamina', 'int': 'Intellect', 'spi': 'Spirit', 'str': 'Strength', 'agi': 'Agility', 'armorbonus': 'Bonus Armor',
       'splpwr': 'Spell Power', 'spldmg': 'Spell Damage', 'shasplpwr': 'Shadow Damage', 'firsplpwr': 'Fire Damage', 'frosplpwr': 'Frost Damage',
       'arcsplpwr': 'Arcane Damage', 'natsplpwr': 'Nature Damage', 'holsplpwr': 'Holy Damage', 'splheal': 'Healing', 'critPct': '% Crit',
       'hitPct': '% Hit', 'splcritPct': '% Spell Crit', 'splhitPct': '% Spell Hit', 'rgdhitPct': '% Ranged Hit', 'rgdcritPct': '% Ranged Crit',
       'dodgePct': '% Dodge', 'parryPct': '% Parry', 'blockPct': '% Block', 'block': 'Block Value', 'manargn': 'Mana per 5',
       'healthrgn': 'Health per 5', 'atkpwr': 'Attack Power', 'rgdatkpwr': 'Ranged Attack Power', 'feratkpwr': 'Feral Attack Power',
       'defrtng': 'Defense', 'exprtng': 'Expertise', 'splpen': 'Spell Penetration', 'hastertng': 'Haste', 'natres': 'Nature Resistance',
       'firres': 'Fire Resistance', 'frores': 'Frost Resistance', 'shares': 'Shadow Resistance', 'arcres': 'Arcane Resistance'}
VS = {125: 'Attack Power Vs Humanoids', 127: 'Attack Power Vs Demons', 128: 'Attack Power Vs Undead', 131: 'Attack Power Vs Beasts',
      132: 'Attack Power Vs Mechanical', 135: 'Spell Damage Vs Demons', 136: 'Spell Damage Vs Undead'}
PRIMARY = ('str', 'agi', 'sta', 'int', 'spi', 'natres', 'firres', 'frores', 'shares', 'arcres')
# Items list stat filter (bit n = STATBITS[n]); the page has the same names in the same order (db.js STATF)
STATBITS = [('sta',), ('int',), ('spi',), ('str',), ('agi',), ('splpwr', 'spldmg', 'shasplpwr', 'firsplpwr', 'frosplpwr', 'arcsplpwr', 'natsplpwr', 'holsplpwr'),
            ('splheal',), ('critPct', 'splcritPct', 'rgdcritPct'), ('hitPct', 'splhitPct', 'rgdhitPct'), ('atkpwr', 'rgdatkpwr', 'feratkpwr'),
            ('manargn',), ('defrtng', 'dodgePct', 'parryPct', 'blockPct', 'block'), ('natres', 'firres', 'frores', 'shares', 'arcres')]
DGI = {}   # dungeon name -> number in the item index's 'dg' list



def dropped_report(rows):
    """scripts/data/dropped-items.json: every item the junk filters leave out although Blizzard's Forever item data or the
    auction house has it. The site checks ("item names") fail on any without a dev marker such as "Test ...", "Monster - ..."
    or DEPRECATED, so a word filter can never quietly drop a real item (5 Dec: "test" took High Test Eternium Fishing Line)."""
    open(os.path.join(REPO, 'scripts/data/dropped-items.json'), 'w').write(
        '{\n"items": [\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in sorted(rows)) + '\n]\n}\n')   # (one per line)

def whole(rows, most):
    """a long list keeps its best rows; one with only a few more is kept whole (never "25 of 26 listed", 23 Dec)"""
    return rows if len(rows) <= most + 6 else rows[:most]


def both_sides(vl, most):
    """the vendors of an item, Alliance, Horde, then everybody's, by name; a long list keeps as many of each side (Mining Pick, 138 vendors:
    the 20 on the page were all the Alliance's, so a Horde player saw none of theirs; 23 Dec)"""
    vl = sorted(vl, key=lambda r: (r[5] or 'Z', r[1]))
    if len(vl) <= most + 6: return vl
    # one zone once before a zone twice: twenty different places help more than three people in Stormwind
    def pick(rows, n):
        seen, a, b = set(), [], []
        for r in rows: (b if r[4] in seen or not r[4] else a).append(r); seen.add(r[4])
        return (a + b)[:n]
    A, H, Z = ([r for r in vl if t(r[5] or '')] for t in (lambda f: f == 'A', lambda f: f == 'H', lambda f: f not in ('A', 'H')))
    z = pick(Z, max(most // 5, most - len(A) - len(H))); half = (most - len(z)) // 2
    a = pick(A, max(half, most - len(z) - len(H))); h = pick(H, most - len(z) - len(a))
    keep = {id(r) for r in a + h + z}
    return [r for r in vl if id(r) in keep]


def slug(s):
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', s.lower().replace("'", ''))).strip('-') or 'item'


def num(v):
    return ('%g' % round(v, 2)) if isinstance(v, float) else str(v)


# ------------------------------------------------------------------ spell text: "$s1 health over $d" -> numbers
class SpellText:
    def __init__(self):
        self.desc = {int(r['ID']): r['Description_lang'] for r in rows(os.path.join(OWN, 'Spell.csv'))}
        self.name = {int(r['ID']): r['Name_lang'] for r in rows(os.path.join(OWN, 'SpellName.csv'))}
        self.eff = collections.defaultdict(dict)
        self.teach = {}; self.teach_all = {}
        for r in rows(os.path.join(OWN, 'SpellEffect.csv')):
            if r['DifficultyID'] not in ('0', ''): continue
            s = int(r['SpellID']); self.eff[s][int(r['EffectIndex'])] = r
            if r['Effect'] == '36' and r['EffectTriggerSpell'] not in ('', '0'):
                self.teach[s] = int(r['EffectTriggerSpell']); self.teach_all.setdefault(s, []).append(int(r['EffectTriggerSpell']))   # one spell can teach two (Goblin Mortar + its rank)
        dur = {r['ID']: int(r['Duration']) for r in rows(os.path.join(EXTRA, 'SpellDuration.csv'))}
        self.dur = {}
        for r in rows(os.path.join(OWN, 'SpellMisc.csv')):
            if r['DifficultyID'] in ('0', '') and r['DurationIndex'] not in ('', '0'): self.dur[int(r['SpellID'])] = dur.get(r['DurationIndex'], 0)
        self.proc = {}
        for r in rows(os.path.join(EXTRA, 'SpellAuraOptions.csv')):
            if r['DifficultyID'] in ('0', '') and int(r['ProcChance'] or 0) and int(r['ProcChance']) <= 100: self.proc[int(r['SpellID'])] = int(r['ProcChance'])

    @staticmethod
    def fdur(ms):
        if ms <= 0: return None
        s = ms / 1000.0
        if s >= 3600 and s % 3600 == 0: return '%d hour%s' % (s // 3600, '' if s == 3600 else 's') if s < 86400 else '%d day%s' % (s // 86400, '' if s == 86400 else 's')
        if s >= 60 and s % 30 == 0: return '%s min' % num(s / 60.0)
        return '%s sec' % num(round(s, 1))

    def val(self, sp, key, i):
        e = self.eff.get(sp, {}).get(i - 1)
        if key in ('s', 'm', 'M'):
            if not e: return None
            if float(e.get('EffectRealPointsPerLevel') or 0): return None   # grows with the caster's level: the tooltip number isn't fixed
            v = abs(float(e['EffectBasePointsF'] or 0)); var = float(e.get('Variance') or 0)
            if var and key == 's':   # a range: base x (1 -/+ variance / 2), the way the game's own tooltip shows it
                lo, hi = math.floor(v * (1 - var / 2) + 0.5), math.floor(v * (1 + var / 2) + 0.5)
                if lo != hi: return '%s to %s' % (format(lo, ','), format(hi, ','))
            return format(int(v), ',') if v == int(v) else num(round(v, 1))
        if key == 'o':
            if not e: return None
            per = int(e['EffectAuraPeriod'] or 0); d = self.dur.get(sp, 0)
            if not per or not d: return None
            v = abs(float(e['EffectBasePointsF'] or 0)) * (d // per)
            return format(int(v), ',') if v == int(v) else num(round(v, 1))
        if key == 't':
            if not e or not int(e['EffectAuraPeriod'] or 0): return None
            return num(round(int(e['EffectAuraPeriod']) / 1000.0, 1))
        if key == 'd': return self.fdur(self.dur.get(sp, 0))
        if key == 'h': return str(self.proc[sp]) if sp in self.proc else None
        if key == 'x':
            return (e['EffectChainTargets'] or None) if e else None
        return None

    def text(self, sp):
        """the spell's tooltip text with its numbers filled in, or None when any part can't be filled in exactly"""
        d = self.desc.get(sp) or ''
        if not d: return None
        ok = [True]
        def sub(m):
            other, key, i = m.group(1), m.group(2), m.group(3)
            v = self.val(int(other) if other else sp, key, int(i) if i else 1)
            if v is None: ok[0] = False; return ''
            return v
        def expr(m):   # "${$s1/10}.1": a sum worked out, shown with that many decimals (the game's own tooltip format)
            inner = re.sub(r'\$(\d+)?([smM])(\d)?', lambda q: (lambda v: v.replace(',', '') if v and re.fullmatch(r'[\d,.]+', v) else 'X')(
                self.val(int(q.group(1)) if q.group(1) else sp, q.group(2), int(q.group(3)) if q.group(3) else 1)), m.group(1))
            if not re.fullmatch(r'[\d.\s+\-*/()]+', inner): ok[0] = False; return ''
            try: v = eval(inner, {'__builtins__': {}})
            except Exception: ok[0] = False; return ''
            n = int(m.group(2) or 0)
            return format(round(abs(v), n), ',.%df' % n)   # the game shows the size, as with $s ("by 0.2 sec", not -0.2)
        d = re.sub(r'\$\{([^}]*)\}(?:\.(\d))?', expr, d)
        out = re.sub(r'\$(\d+)?([smMotdhx])(\d)?', sub, d)
        # "$lsingular:plural;" after a number: the form that number takes
        out = re.sub(r'([\d,.]+)(\D{0,12}?)\$[lL]([^:;]*):([^;]*);', lambda m: m.group(1) + m.group(2) + (m.group(3) if m.group(1) == '1' else m.group(4)), out)
        if not ok[0] or '$' in out or '{' in out: return None
        return re.sub(r'\s+', ' ', out).strip()


# ------------------------------------------------------------------ main
def main():
    print('db_pages: loading game files...')
    ST = SpellText()
    SPARSE = {int(r['ID']): r for r in rows(os.path.join(OWN, 'ItemSparse.csv'))}
    ITEM = {int(r['ID']): r for r in rows(os.path.join(OWN, 'Item.csv'))}
    cwd = os.getcwd(); os.chdir(OWN); sys.path.insert(0, OWN)
    import isparse, hitem   # (own-items: read their files from that folder)
    from wdps import dps as wdps   # the game's weapon damage tables (ItemDamage*) by item level and quality
    HOT = hitem.H
    os.chdir(cwd)
    num_row = lambda r: {k: (v if k.endswith('_lang') else float(v) if '.' in v else int(v)) if v != '' else 0 for k, v in r.items()}
    SUBN = {(int(r['ClassID']), int(r['SubClassID'])): (r['VerboseName_lang'] or r['DisplayName_lang']) for r in rows(os.path.join(EXTRA, 'ItemSubClass.csv'))}
    CLSN = {int(r['ClassID']): r['ClassName_lang'] for r in rows(os.path.join(EXTRA, 'ItemClass.csv'))}
    SKILL = {int(r['ID']): r['DisplayName_lang'] for r in rows(os.path.join(OWN, 'SkillLine.csv'))}
    MID = {r['ID']: r['FileName'].rsplit('.', 1)[0].lower().replace(' ', '-') for r in rows(os.path.join(OWN, 'ManifestInterfaceData.csv'))}
    IMA = {}
    for r in rows(os.path.join(OWN, 'ItemModifiedAppearance.csv')):
        i = int(r['ItemID'])
        if i not in IMA or r['ItemAppearanceModifierID'] == '0': IMA[i] = r['ItemAppearanceID']
    IAP = {r['ID']: r['DefaultIconFileDataID'] for r in rows(os.path.join(OWN, 'ItemAppearance.csv'))}
    def icon(i):
        it = ITEM.get(i)
        f = it['IconFileDataID'] if it else '0'
        if f == '0': f = IAP.get(IMA.get(i), '0')
        return MID.get(f, '')
    IXE = collections.defaultdict(list)
    for r in rows(os.path.join(OWN, 'ItemXItemEffect.csv')): IXE[int(r['ItemID'])].append(int(r['ItemEffectID']))
    IEF = {int(r['ID']): r for r in rows(os.path.join(OWN, 'ItemEffect.csv'))}
    SETS = {}
    for r in rows(os.path.join(OWN, 'ItemSet.csv')):
        mem = [int(r['ItemID_%d' % k]) for k in range(17) if r.get('ItemID_%d' % k) not in (None, '', '0')]
        for i in mem: SETS[i] = [r['Name_lang'], mem]
    API = {int(k): v for k, v in json.load(gzip.open(os.path.join(OWN, 'items.json.gz')))['items'].items()}
    page = open(os.path.join(PUB, 'gear-upgrades/index.html'), encoding='utf-8').read()
    gb = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', page).group(1)
    GDB = json.loads(gzip.decompress(open(os.path.join(PUB, 'data', gb), 'rb').read()))
    GEAR = {x['i']: x for x in GDB['items']}
    FDJ = json.load(open(os.path.join(SRC, 'level-route/fdj_db.json')))
    QD = json.load(open(os.path.join(SRC, 'level-route/qdb-28nov-questie.json')))
    QI, QN, QO = QD['Item'], QD['Npc'], QD['Object']
    NPCS = json.load(open(os.path.join(PUB, 'data/npcs.json')))
    if os.path.exists(os.path.join(PUB, 'data/npcs-mobs.json')):   # mobs that drop or sell things (scripts/npc_mobs.py): cards on item/recipe pages
        _m = json.load(open(os.path.join(PUB, 'data/npcs-mobs.json')))
        for _k in ('z', 'n'): NPCS[_k] = {**_m[_k], **NPCS[_k]}
    CD = db_cdb.load()
    PL = json.load(open(os.path.join(SRC, 'profession-leveling/data.json')))
    AREA = {int(r['ID']): r['AreaName_lang'] for r in rows(os.path.join(OWN, 'AreaTable.csv'))}
    zname = lambda a: (NPCS['z'].get(str(a)) or [None])[0] or AREA.get(int(a), '')
    MAPN = {int(r['ID']): r['MapName_lang'] for r in rows(os.path.join(OWN, 'Map.csv'))}
    AH_SEEN = set(json.load(open(os.path.join(OWN, 'ah_seen.json'))))

    # ---- the items: every named item in the game files and the hotfix cache (Forever's new ones), test items left out
    def raw(i):
        return HOT.get(i) or (num_row(SPARSE[i]) if i in SPARSE else None)
    ids = sorted(set(SPARSE) | set(HOT))
    base, DROPPED = {}, []
    for i in ids:
        h = raw(i); it = ITEM.get(i)
        if not h or not it: continue
        n = (h.get('Display_lang') or '').strip()
        if n and (JUNK.search(n) or JUNK2.search(n)) and (i in API or i in AH_SEEN or str(i) in AH_SEEN): DROPPED.append([i, n])
        if not n or JUNK.search(n) or JUNK2.search(n): continue
        base[i] = h
    print('  %d items with a name' % len(base))
    dropped_report(DROPPED)

    # ---- quests (our quest pages): rewards, objectives, starts, route levels
    QREW, QNEED, QSTART, QROUTE = collections.defaultdict(list), collections.defaultdict(list), {}, {}
    QNAME = {}
    for f in sorted(glob.glob(os.path.join(PUB, 'quest/data/q*.json'))):
        for k, q in json.load(open(f)).items():
            qid = int(k); QNAME[qid] = [qid, q['n'], q['sl'], q['lv'], q.get('f', '')]
            rt = q.get('rt')
            for kind, key in (('g', 'rg'), ('c', 'rc')):
                for x in q.get(key) or []: QREW[x[0]].append([qid, q['n'], q['sl'], q['lv'], kind, q.get('f', ''), round(rt[0]) if rt else 0])
            for o in q.get('o') or []:
                if o.get('k') == 'i' and o.get('id'):
                    if o.get('gv'): continue
                    QNEED[o['id']].append([qid, q['n'], q['sl'], q['lv'], o.get('c') or 1, q.get('f', '')])
    for i, v in QI.items():
        if v.get('5') and int(v['5']) in QNAME: QSTART[int(i)] = QNAME[int(v['5'])][:4]

    # ---- people and places
    def npc_info(nid):
        """[id, name, level text, elite, zone, faction, on site card 1/0]"""
        q = QN.get(str(nid)) or {}; c = CD['C'].get(str(nid)); s = NPCS['n'].get(str(nid))
        name = (s and s[0]) or q.get('1') or (c and c[0]) or ''
        lo, hi = q.get('4') or (c and c[2]) or 0, q.get('5') or (c and c[3]) or 0
        rank = (c and c[4]) or q.get('6') or 0
        zone = ''
        mp = CD['M'].get(str(nid))
        if s and s[3]: zone = zname(s[3][0][0])
        elif mp not in (None, 0, 1) and MAPN.get(mp): zone = MAPN[mp]   # inside a dungeon or raid
        else:
            sp = q.get('7') or {}
            if isinstance(sp, list): sp = {str(j + 1): v for j, v in enumerate(sp) if v}
            best = max(sp.items(), key=lambda kv: len(kv[1] or []), default=None)
            if best: zone = zname(best[0])
        fac = (s and s[2]) or ''
        return [int(nid), name, ('%d' % lo if lo == hi else '%d-%d' % (lo, hi)) if lo else '', 1 if rank in (1, 2, 3) else 0, zone, fac, 1 if s else 0]
    def obj_info(oid):
        q = QO.get(str(oid)) or {}
        name = q.get('1') or CD['G'].get(str(oid)) or ''
        sp = q.get('4') or {}
        if isinstance(sp, list): sp = {str(j + 1): v for j, v in enumerate(sp) if v}
        best = max(sp.items(), key=lambda kv: len(kv[1] or []), default=None)
        return [int(oid), name, zname(best[0]) if best else '']

    # ---- dungeon boss loot (Forever Dungeon Journal)
    DLOOT, FTIP = collections.defaultdict(list), {}
    for dn, d in FDJ.items():
        for b in d.get('bosses', []):
            loot = b.get('loot')
            if isinstance(loot, str):
                try: loot = __import__('ast').literal_eval(loot)
                except Exception: loot = []
            for l in loot or []:
                iid = l[0] if isinstance(l, list) else l.get('1')
                if not iid: continue
                DLOOT[int(iid)].append([dn, b.get('name', ''), int(b.get('npcID') or 0)])
                if isinstance(l, dict) and l.get('tip'): FTIP[int(iid)] = l['tip']

    # ---- recipes (Profession leveling data: every crafting profession on Forever) + Mining's smelting from the game files
    RECIPES = {}
    for pk, p in PL['profs'].items():
        for r in p['recipes']:
            RECIPES.setdefault(r['id'], dict(r, p=pk))
    SLA = collections.defaultdict(list)
    for r in rows(os.path.join(OWN, 'SkillLineAbility.csv')):
        SLA[int(r['Spell'])].append(r)
    for sp, ls in SLA.items():
        for r in ls:
            if int(r['SkillLine']) != 186 or sp in RECIPES: continue
            e = ST.eff.get(sp, {}).get(0)
            if not e or e['Effect'] != '24' or e['EffectItemType'] in ('', '0'): continue
            it = int(e['EffectItemType']); nm = ST.name.get(sp, '')
            if not nm or JUNK.search(nm) or JUNK2.search(nm) or it not in base: continue
            reag = []
            RECIPES[sp] = {'id': sp, 'n': nm, 'ic': icon(it), 'cat': 'Smelting', 'l': int(r['MinSkillLineRank'] or 1),
                           's': [int(r['TrivialSkillLineRankLow'] or 0), (int(r['TrivialSkillLineRankLow'] or 0) + int(r['TrivialSkillLineRankHigh'] or 0)) // 2, int(r['TrivialSkillLineRankHigh'] or 0)],
                           'r': reag, 'src': 'trainer', 'it': it, 'cnt': 1, 'p': 'mining'}
    # smelting reagents: SpellReagents is not in our files; Blizzard's Forever recipe data has them
    BS = json.load(gzip.open(sorted(glob.glob(os.path.join(SRC, 'blizzard-static/static-*.json.gz')))[-1]))
    # crafts the Profession leveling data leaves out (Mooncloth, Rune Edge, Ironvine...: board review 5 Dec): every
    # profession recipe in the game files (SkillLineAbility) that Blizzard's Forever recipe data also lists (same id)
    CRAFT_LINES = {171: 'alchemy', 164: 'blacksmithing', 333: 'enchanting', 202: 'engineering', 165: 'leatherworking', 197: 'tailoring', 185: 'cooking', 129: 'firstaid'}
    INPROF = {}   # recipe id -> its category, for recipes the game's profession window lists (Blizzard data)
    for bp in BS.get('professions', []):
        for t in bp.get('tiers', []):
            for c in t.get('categories', []):
                for rr in c.get('recipes', []): INPROF[str(rr)] = c.get('name') or ''
    made = {r.get('it') for r in RECIPES.values()}
    import new_recipes   # crafts that bind when picked up, so no auction house has seen them (24 Dec)
    ADDED = set()
    added = []
    for sp, ls in sorted(SLA.items()):
        for r in ls:
            pk = CRAFT_LINES.get(int(r['SkillLine']))
            if not pk or sp in RECIPES: continue
            e = ST.eff.get(sp, {}).get(0); b = BS['recipes'].get(r['ID'])
            if not e or e['Effect'] != '24' or not b or not b.get('reagents') or r['ID'] not in INPROF: continue
            it = int(e['EffectItemType'] or 0); nm = ST.name.get(sp, '')
            # only what Forever really has: the item has been on Forever's auction house, and no other recipe makes it already
            if not nm or JUNK.search(nm) or JUNK2.search(nm) or it not in base or b.get('item') != it or (it not in AH_SEEN and int(sp) not in new_recipes.BOUND) or it in made: continue
            made.add(it)
            lo, hi = int(r['TrivialSkillLineRankLow'] or 0), int(r['TrivialSkillLineRankHigh'] or 0)
            RECIPES[sp] = {'id': sp, 'n': nm, 'ic': icon(it), 'cat': INPROF[r['ID']], 'l': int(r['MinSkillLineRank'] or 1), 's': [lo, (lo + hi) // 2, hi],
                           'r': [[int(a), int(c)] for a, c in b['reagents']], 'it': it, 'cnt': int(b.get('qty') or 1), 'p': pk}
            added.append(nm); ADDED.add(sp)
    print('  %d recipes added from the game files: %s' % (len(added), ', '.join(sorted(added))))
    by_item = {}
    for rid, r in BS['recipes'].items():
        if r.get('item'): by_item.setdefault(r['item'], r)
    for sp, r in list(RECIPES.items()):
        if r['p'] == 'mining':
            b = by_item.get(r['it'])
            if b and b.get('reagents'): r['r'] = [[int(a), int(c)] for a, c in b['reagents']]
            else: del RECIPES[sp]
    # what a recipe needs and how many it makes: the game's newest tables (scripts/recipe_mats.py; Blizzard changes them)
    import item_changes; CHANGED = json.load(open(item_changes.LIST, encoding='utf-8'))['i']
    MATS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data/recipe-mats.json'), encoding='utf-8'))
    for sp, r in RECIPES.items():
        if str(sp) in MATS['mats']: r['r'] = [list(a) for a in MATS['mats'][str(sp)]]; r['cnt'] = MATS['made'].get(str(sp), 1)
    MADE = collections.defaultdict(list)    # item -> recipes that make it
    REAG = collections.defaultdict(list)    # item -> recipes that use it
    TEACH = {}                              # recipe item -> recipe spell
    for sp, r in RECIPES.items():
        if r.get('it'): MADE[r['it']].append(sp)
        for a, c in r.get('r') or []: REAG[a].append([sp, c])
        pid = (r.get('how') or {}).get('pid')
        if pid: TEACH.setdefault(pid, sp)
    # recipe items the profession data doesn't name: the item's own "learn" spell (game files)
    for i in base:
        if int(ITEM[i]['ClassID']) != 9 or i in TEACH: continue
        for e in IXE.get(i, []):
            r = IEF.get(e); sp = r and int(r['SpellID'])
            for cand in (sp, ST.teach.get(sp)):
                if cand in RECIPES: TEACH[i] = cand
    TAUGHT_BY = collections.defaultdict(list)
    for pid, sp in TEACH.items(): TAUGHT_BY[sp].append(pid)
    # Forever's own files win; Classic's number goes in the hover when it differs (new crafts only, as before)
    for sp in RECIPES:
        if sp not in ADDED and not RECIPES[sp].get('new'): continue
        rk = recipe_skill.item_skill(sp)
        crk = [int(CD['IRS'].get(str(pid)) or 0) for pid in TAUGHT_BY.get(sp, [])]
        if rk and crk and max(crk) and max(crk) != rk: RECIPES[sp]['lc'] = max(crk)
    # trainer prices (Classic data): a trainer's spell teaches the recipe (game files: effect 36 "learn spell")
    SKILLN = {int(r['ID']): r['DisplayName_lang'] for r in rows(os.path.join(OWN, 'SkillLine.csv'))}
    TEACHES = lambda t: ST.teach_all.get(int(t)) or ([CD['LRN'][str(t)]] if str(t) in CD['LRN'] else [int(t)])   # Forever's files first, then Classic's learn spells
    CTRAIN = {x for t in CD['T'] for x in TEACHES(t)}
    # Forever trainer prices: What's Training addon's Forever recipe files (MIT, notice in public/recipe/data/WhatsTraining-LICENSE.txt),
    # read by the Junhots Recipes builder into one table so the site and the addon show the same price
    WTP = json.load(open(os.path.join(SRC, 'recipes-addon/tools/data/wt_trainer_prices.json')))
    TRAIN = collections.defaultdict(list)
    for t, l in CD['T'].items():
        for learned in TEACHES(t):
            for npc, cost, rs, rv, rl in l: TRAIN[learned].append([npc, cost, rv, rl])
    # the skill a recipe needs (scripts/recipe_skill.py): the item's own number when an item teaches it. unsaid: ours is the
    # game file's 1 that means "not said here" (smelting, and the crafts added from the game files)
    for sp, r in RECIPES.items():
        how = {'t': 'item'}
        if any(int(a.get('AcquireMethod') or 0) == 1 for a in SLA.get(sp, [])): how['t'] = 'start'
        elif str(sp) in WTP or (sp in TRAIN and (r.get('src') == 'trainer' or not TAUGHT_BY.get(sp))): how['t'] = 'trainer'
        elif TAUGHT_BY.get(sp): how['it'] = [TAUGHT_BY[sp][0]]
        if TRAIN.get(sp): how['rq'] = max(c[2] for c in TRAIN[sp])
        unsaid = sp in ADDED or r['p'] == 'mining' or (bool(r.get('new')) and r.get('src') == 'recipe')
        r['l'] = recipe_skill.page_skill(sp, {'l': r.get('l', 1), 'sk': r.get('s'), 'how': how}, unsaid)
    print('  %d recipes, %d recipe items' % (len(RECIPES), len(TEACH)))

    # ---- tooltip
    def stat_lines(st, green):
        out = []
        for k in sorted(st, key=lambda k: list(STN).index(k) if k in STN else 99):
            if k in ('armor',) or not st[k]: continue
            lab = STN.get(k, k); v = st[k]
            txt = ('%+g%s' if lab.startswith('%') else '%+g %s') % (round(v, 2), lab)
            if k in PRIMARY: out.append([txt, 'w'])
            elif green: out.append([txt if not lab.startswith('%') else 'Equip: ' + txt.lstrip('+'), 'g'])   # "+16 Attack Power", as Blizzard's own tooltips
        return out
    def spells_of(i, trig):
        out = []
        for e in IXE.get(i, []):
            r = IEF.get(e)
            if not r or int(r['TriggerType']) != trig: continue
            t = ST.text(int(r['SpellID']))
            cd = max(int(r['CoolDownMSec'] or 0), int(r['CategoryCoolDownMSec'] or 0)) // 1000
            if t and trig == 0 and cd > 1:   # the game's "(5 Min Cooldown)"
                t += ' (%s Cooldown)' % ('%d Hr' % (cd // 3600) if cd % 3600 == 0 else ' '.join(p for p in ('%d Min' % (cd // 60) if cd >= 60 else '', '%d Sec' % (cd % 60) if cd % 60 else '') if p))
            if t: out.append(t)
            elif ST.desc.get(int(r['SpellID'])): return None   # (can't fill in its numbers: leave the effect lines out, don't guess)
        return out
    COLOR = {'1eff00': 'g', 'ffffff': 'w', 'ffd100': 'y', '9d9d9d': 'k', 'ff2020': 'r'}
    def fdj_tip(lines):
        out = []
        for ln in lines:
            m = re.match(r'\|c(?:ff)?([0-9a-fA-F]{6})(.*?)\|r$', ln)
            out.append([m.group(2), COLOR.get(m.group(1).lower(), 'w')] if m else [ln, 'w'])
        return out
    def tooltip(i, h, x):
        """game tooltip lines below the name: [[text, colour, right text]]; colour w white, g green, y yellow (flavour), k grey"""
        a = API.get(i); p = (a or {}).get('preview_item') or {}
        t = []
        bd = h.get('Bonding') or 0
        if bd in BIND: t.append([BIND[bd], 'w'])
        if h.get('MaxCount') == 1: t.append(['Unique', 'w'])
        elif (h.get('Flags_0') or 0) & 0x80000: t.append(['Unique-Equipped', 'w'])
        c, s, inv = x['c'], x['s'], x['inv']
        left = SLOT.get(inv, '') if inv else ''
        if c == 1 and h.get('ContainerSlots'): left = '%d Slot %s' % (h['ContainerSlots'], 'Bag' if s == 0 else SUBN.get((c, s), 'Bag'))
        right = ''
        if c == 2: right = SUBN.get((2, s), '')
        elif c == 4 and s in (1, 2, 3, 4, 6, 7, 8, 9) and inv not in (2, 11, 12, 16, 23): right = SUBN.get((4, s), '')
        if inv == 16: right = ''
        if left or right: t.append([left, 'w', right])
        w = p.get('weapon')
        if w:
            t.append([w['damage']['display_string'], 'w', w['attack_speed']['display_string']])
            t.append([w['dps']['display_string'], 'w'])
        elif x.get('w'):
            # items Blizzard's data lacks (Forever's new ones): the damage range from the game's damage tables, the way the Gear upgrades
            # list works out its dps. Same as Blizzard's own line on 815 of 816 plain weapons (not caster, rare or lower, fixed level,
            # 33 of 33 hotfix-cache ones); caster, epic and level-scaling weapons keep the dps line only (5 Dec, Jun: no damage line)
            d = wdps(s, inv, h.get('ItemLevel') or 0, h.get('OverallQualityID') or 0) if c == 2 and s != 16 else None
            sp_, v_ = (h.get('ItemDelay') or 0) / 1000.0, h.get('DmgVariance') or 0
            if d and sp_ and not ((h.get('Flags_4') or 0) >> 8) & 7 and (h.get('OverallQualityID') or 0) <= 3 and not h.get('PlayerLevelToItemLevelCurveID') and (h.get('ItemLevel') or 0) > 1:
                mn, mx = max(1, math.floor(d * sp_ * (1 - v_ / 2))), math.floor(d * sp_ * (1 + v_ / 2) + 0.5)
                t.append(['%d - %d Damage' % (mn, mx), 'w', 'Speed %.2f' % sp_])
                t.append(['(%s damage per second)' % num(round((mn + mx) / 2.0 / sp_, 1)), 'w'])
            else: t.append(['(%s damage per second)' % num(round(x['w'][0], 1)), 'w', 'Speed %.2f' % x['w'][1]])
        if p.get('armor'): t.append([p['armor']['display']['display_string'], 'w'])
        elif x.get('st', {}).get('armor'): t.append(['{:,} Armor'.format(int(x['st']['armor'])), 'w'])
        if p.get('stats'):
            for sline in p['stats']:
                d = sline.get('display') or {}; col = d.get('color') or {}
                if sline.get('is_negated'): continue
                t.append([d.get('display_string', ''), 'g' if col.get('g') == 255 and col.get('r') == 0 else 'w'])
        else:
            own = hitem.stats(h) if (h.get('StatModifier_bonusStat_0') is not None) else {}
            t += stat_lines(own, True)
            # "Vs" stats the Gear upgrades list doesn't score (game stat ids, named from Blizzard's own tooltips on items that have them;
            # 125 from Gravespike Repeater: Wowhead Forever shows +9 Attack Power against Humanoids, the same 9 this works out)
            if h.get('StatModifier_bonusStat_0') is not None:
                b = hitem.budget(h)
                for n in range(10):
                    k, a_ = h.get('StatModifier_bonusStat_%d' % n), h.get('StatPercentEditor_%d' % n)
                    if k in VS and a_:
                        v = math.floor(abs(a_) * b / 10000 + 0.5) * (1 if a_ >= 0 else -1)
                        if v: t.append(['%+d %s' % (v, VS[k]), 'g'])
        if p.get('durability'): t.append([p['durability']['display_string'], 'w'])   # (Blizzard's data only: it isn't in the game files)
        cm = h.get('AllowableClass') or -1
        if cm not in (-1, 0) and (cm & ALLC) != ALLC and cm & ALLC:
            t.append(['Classes: ' + ', '.join(n for m, n in CLASSES if cm & m), 'w'])
            x['cm'] = cm & ALLC; x['cmn'] = ', '.join(n + 's' for m, n in CLASSES if cm & m)   # for "upgrade for you?"
        if h.get('RequiredLevel', 0) > 1: t.append(['Requires Level %d' % h['RequiredLevel'], 'w'])
        if h.get('RequiredSkill'): t.append(['Requires %s (%d)' % (SKILL.get(h['RequiredSkill'], 'skill'), h.get('RequiredSkillRank') or 0), 'w'])
        if p.get('spells'):
            for sp in p['spells']:
                d = sp.get('description') or ''
                if d: t.append([d, 'g'])
        else:
            eq, use, hit = spells_of(i, 1), spells_of(i, 0), spells_of(i, 2)
            if eq is None or use is None or hit is None: x['nofx'] = 1
            for pre, l in (('Equip: ', eq), ('Use: ', use), ('Chance on hit: ', hit)):
                for d in l or []: t.append([pre + d, 'g'])
        if i in SETS: t.append([SETS[i][0], 'y'])
        d = (p.get('description') or h.get('Description_lang') or '').strip()
        if d: t.append(['"' + d + '"', 'y'])
        return t

    # ---- records
    def card(i):
        h = base.get(i)
        if not h: return None
        return [i, h['Display_lang'], h.get('OverallQualityID', 1), icon(i)]
    CARD = {}
    def cardc(i):
        if i not in CARD: CARD[i] = card(i)
        return CARD[i]
    FISH = fish_source.sources()   # where it hangs on the line
    WDROP = world_drops.rows()   # green gear any monster of its level can drop
    DESRC = disenchant_source.source(cardc)   # what you disenchant for a dust, an essence, a shard (one table with Profession leveling)
    def rec_link(sp):
        r = RECIPES[sp]
        return [sp, r['n'], r['p'], r.get('l', 1), slug(r['n'])]
    items, index = {}, {}
    for i, h in base.items():
        it = ITEM[i]
        x = {'id': i, 'n': h['Display_lang'], 'q': h.get('OverallQualityID', 1), 'ic': icon(i), 'sl': slug(h['Display_lang']),
             'il': h.get('ItemLevel') or 0, 'rl': h.get('RequiredLevel') or 0, 'c': int(it['ClassID']), 's': int(it['SubclassID']),
             'inv': h.get('InventoryType') or 0}
        g = GEAR.get(i)
        if g:
            x['st'] = g.get('st') or {}
            if g.get('w'): x['w'] = g['w'][:2]
        x['ty'] = (SUBN.get((x['c'], x['s'])) or CLSN.get(x['c'], ''))
        x['cn'] = CLSN.get(x['c'], '')
        if h.get('SellPrice'): x['sell'] = h['SellPrice']
        if h.get('Stackable', 1) > 1: x['stk'] = h['Stackable']
        bd = h.get('Bonding') or 0
        if bd: x['bd'] = bd
        x['tt'] = fdj_tip(FTIP[i][3:]) if i in FTIP and i not in API and i not in SPARSE else tooltip(i, h, x)
        if str(i) in CHANGED: item_changes.apply(x, CHANGED[str(i)])   # Blizzard's updates since the item data was taken (scripts/item_changes.py)
        src, use = {}, {}
        # drops: QuestieDB (Forever) first, Classic chances where the same NPC has one
        cl = collections.defaultdict(dict)
        for kind, who, ch, mn, mx, qo in CD['L'].get(str(i), []): cl[kind][who] = max(ch, cl[kind].get(who, 0))
        q = QI.get(str(i)) or {}
        npcs = {int(n): None for n in (q.get('2') or [])}
        for who, ch in cl['n'].items(): npcs[int(who)] = ch
        dl = []
        for n, ch in npcs.items():
            info = npc_info(n)
            if not info[1]: continue
            dl.append(info + [ch if ch is not None else cl['n'].get(n), 0 if n in [int(v) for v in (q.get('2') or [])] else 1])
        # best to farm first: monsters you can fight (not a town's people), with a known place, highest chance
        # (elites count at half their chance: a group or a dungeon makes them slower to farm)
        rank = lambda r: (0 if r[4] and not r[5] else 1 if r[4] else 2, -(r[7] or 0) * (0.5 if r[3] else 1), r[1])
        dl.sort(key=rank)
        if dl:
            chs = sorted((r[7] or 0) for r in dl)
            if len(dl) >= 30 and chs[len(chs) // 2] < 2:   # a world drop: hundreds of monsters at a tiny chance
                src['wd'] = [len(dl), *world_drops.near([[int(v) for v in r[2].split('-')] for r in dl if r[2]])]
                dl = [r for r in dl if (r[7] or 0) >= 2][:8]
            elif len(dl) >= 40:   # many monsters: their usual levels (the middle 80%), for a one-line summary
                lv = sorted(int(r[2].split('-')[-1]) for r in dl if r[2] and r[2].split('-')[-1].isdigit() and not r[5])
                if len(lv) >= 20: src['ds'] = [lv[len(lv) // 10], lv[len(lv) * 9 // 10]]
            if dl: src['d'] = whole(dl, 25)
            src['dn'] = len(npcs)
        sk = [npc_info(int(n)) + [ch] for n, ch in cl['s'].items()]
        sk = sorted((r for r in sk if r[1]), key=rank)
        if sk: src['sk'] = whole(sk, 15); src['skn'] = len(sk)
        objs = {int(o): None for o in (q.get('3') or [])}
        for who, ch in cl['o'].items(): objs[int(who)] = ch
        ol = sorted(([*obj_info(o), ch] for o, ch in objs.items()), key=lambda r: -(r[3] or 0))
        ol = [r for r in ol if r[1]]
        if ol and 'wd' in src:   # a world drop is in chests everywhere too: name only the real chances
            low = [r for r in ol if (r[3] or 0) < 1]
            if len(low) >= 5: ol = [r for r in ol if (r[3] or 0) >= 1]; src['ow'] = len(low)
        if ol: src['o'] = whole(ol, 15); src['on'] = len(ol)
        cont = {int(c): None for c in (q.get('4') or [])}
        for who, ch in cl['i'].items(): cont[int(who)] = ch
        ct = [cardc(c) + [ch] for c, ch in cont.items() if cardc(c)]
        if ct: src['ct'] = sorted(ct, key=lambda r: -(r[4] or 0))[:15]
        vend = {int(v): 0 for v in (q.get('14') or [])}
        for nid, mc in CD['V'].get(str(i), []): vend[int(nid)] = mc   # (how many he has; QuestieDB doesn't know it)
        vl = [npc_info(v) + [mc] for v, mc in vend.items()]
        vl = [r for r in vl if r[1]]
        if vl:
            src['v'] = both_sides(vl, 20); src['vn'] = len(vl)
            if h.get('BuyPrice'):
                x['buy'] = h['BuyPrice']   # for the whole stack he sells at once (vials, water: 5)
                if h.get('VendorStackCount', 1) > 1: x['bs'] = h['VendorStackCount']
        if i in QREW: src['q'] = QREW[i]
        if i in MADE: src['c'] = [rec_link(sp) for sp in MADE[i]]
        if i in DLOOT: src['b'] = DLOOT[i][:10]
        if i in DESRC: src |= DESRC[i]
        src |= disenchant_source.said(x)
        fish = [r for r in FISH.get(i, []) if r[2] >= 1 or not src]
        if fish: src['f'] = fish
        if not src and i in WDROP: src['wd'] = WDROP[i]
        if src: x['src'] = src
        if i in REAG: use['r'] = sorted(([*rec_link(sp), c, (cardc(RECIPES[sp].get('it')) or [0, '', 1, RECIPES[sp].get('ic', '')])[3]] for sp, c in REAG[i]), key=lambda r: (r[2], r[3])); use['rn'] = len(REAG[i])
        if i in QNEED: use['q'] = QNEED[i]
        if i in QSTART: use['sq'] = QSTART[i]
        if i in TEACH: use['t'] = rec_link(TEACH[i])
        if use: x['use'] = use
        # on the Level route: a quest that gives it, taken on some route (median level)
        rt = [r for r in QREW.get(i, []) if r[6]]
        if rt: x['rt'] = sorted(rt, key=lambda r: r[6])[0][:3] + [sorted(rt, key=lambda r: r[6])[0][6]]
        items[i] = x
        # 1 drops (dn alone: a world drop), 2 quest, 4 crafted, 8 vendor, 16 in a box, 32 dungeon boss, 64 chest or node: a source we know. 128: not bound, so it can be sold. 256 from disenchanting
        sb = (1 if 'd' in src or 'b' in src or 'sk' in src or src.get('dn') or 'wd' in src else 0) | (2 if 'q' in src else 0) | (4 if 'c' in src else 0) | (8 if 'v' in src else 0) \
            | (16 if 'ct' in src else 0) | (32 if 'b' in src else 0) | (64 if 'o' in src or 'f' in src else 0) | (128 if bd not in (1, 4) else 0) | (256 if 'de' in src or 'dt' in src else 0)
        # Items list filters (5 Dec, after wowf.io's item database): which stats it has (bits, see STATBITS) and the dungeons whose bosses drop it
        stb = sum(1 << n for n, keys in enumerate(STATBITS) if any(x.get('st', {}).get(k) for k in keys))
        dgs = sorted({DGI.setdefault(r[0], len(DGI)) for r in DLOOT.get(i, []) if r[0]})
        index[i] = [x['n'], x['q'], x['ic'], x['il'], x['rl'], x['c'], x['s'], x['inv'], sb, x['sl'], stb, dgs or 0]
    # keep items a player can meet: any source, any use, or tradeable gear/goods with a sell price (the rest are leftovers)
    keep = {i for i, x in items.items() if x.get('src') or x.get('use') or i in GEAR or i in QI or i in API or i in AH_SEEN or i in DLOOT or i == 6948 or x['n'].startswith('Conjured ')}
    print('  %d items kept (%d left out: no source, no use)' % (len(keep), len(items) - len(keep)))

    # ---- recipe records
    def vbuy(a):   # a vendor sells it without running out: its price (0 = none)
        # a seller with only 1-5 at a time (Felcloth from Vi'el, herbs from Hula'mahi) isn't a price you can build on
        # (board review 5 Dec); a vendor item with no Classic stock data (Forever's own) counts
        x = items.get(a) or {}
        if not (x.get('src') or {}).get('v'): return 0
        cap = CD['V'].get(str(a))
        return round(x.get('buy', 0) / x.get('bs', 1), 2) if not cap or any(int(mc) == 0 for _, mc in cap) else 0   # for one
    recs, rindex = {}, {}
    RCD = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data/recipe-cd.json'), encoding='utf-8'))
    for sp, r in RECIPES.items():
        how = r.get('how') or {}
        x = {'id': sp, 'n': r['n'], 'sl': slug(r['n']), 'p': r['p'], 'cat': r.get('cat', ''), 'l': r.get('l', 1), 'sk': r.get('s') or [],
             'r': [(cardc(a) or [a, 'Item %d' % a, 1, '']) + [c, vbuy(a)] for a, c in r.get('r') or []], 'ic': r.get('ic', '')}
        if r.get('it') and cardc(r['it']):
            x['it'] = cardc(r['it']) + [r.get('cnt') or 1]
            tip = items.get(r['it'], {}).get('tt')
            if tip: x['tt'] = tip
            if items.get(r['it'], {}).get('sell'): x['isell'] = items[r['it']]['sell']
            if items.get(r['it'], {}).get('bd') in (1, 4): x['ibop'] = 1
        if r.get('txt'): x['txt'] = r['txt']
        if r.get('lc'): x['lc'] = r['lc']
        if str(sp) in RCD: x['cd'] = [RCD[str(sp)][1], 'g']   # the game's own cooldown (scripts/recipe_cd.py)
        if r.get('tools'): x['tools'] = r['tools']
        # "New in Forever" only when Classic has no pattern or trainer for it (craft_extra.py marks every craft it copies back new)
        if r.get('new') and not any(str(pid) in CD['IRS'] for pid in TAUGHT_BY.get(sp, [])) and sp not in CTRAIN: x['new'] = 1
        # how you learn it, each from evidence (board 5 Dec: no unproven "trainer" labels):
        #   AcquireMethod 1 in the game's SkillLineAbility = it comes with the profession (Apprentice); a trainer only when
        #   Forever's trainer list (What's Training) or Classic's trainer data has it; else the recipe item that teaches it
        if any(int(a.get('AcquireMethod') or 0) == 1 for a in SLA.get(sp, [])):
            x['how'] = {'t': 'start'}
        elif str(sp) in WTP or (sp in TRAIN and (r.get('src') == 'trainer' or not TAUGHT_BY.get(sp))):
            t = TRAIN.get(sp) or []
            costs = sorted({c[1] for c in t})
            x['how'] = {'t': 'trainer', 'ev': 'f' if str(sp) in WTP else 'c'}   # evidence: Forever trainer list, or Classic trainer data
            if str(sp) in WTP: x['how']['cost'] = WTP[str(sp)]['copper']; x['how']['cf'] = 1   # Forever's trainer price wins
            elif costs: x['how']['cost'] = costs[0]
            if t: x['how']['rq'] = max(c[2] for c in t)
            x['how'] = recipe_source.trainer_how(x['how'], str(sp) in WTP, {c[0]: (CD['C'].get(str(c[0])) or ['', '?'])[1] for c in t}, npc_info)
        else:
            pids = TAUGHT_BY.get(sp) or ([how['pid']] if how.get('pid') else [])
            x['how'] = {'t': 'item'}
            # no recipe item: a quest that gives it, or an NPC who teaches it when you talk to them (Classic data, board 5 Dec)
            lsp = [str(sp)] + [l for l, v in CD['LRN'].items() if v == sp]
            gq = [q for l in lsp for q in CD['QRS'].get(l, [])]
            gn = [n for l in lsp for n in CD['GSP'].get(l, [])]
            if not pids and gq:
                x['how'] = {'t': 'quest', 'q': [QNAME.get(q[0]) or [q[0], q[1], '', 0, ''] for q in {q[0]: q for q in gq}.values()][:6]}
            elif not pids and gn:
                x['how'] = {'t': 'npc', 'n': [npc_info(n) for n in dict.fromkeys(g[0] for g in gn)][:4]}
                nd = gn[0][1]   # what the first NPC asks before teaching it (Classic gossip conditions), named only when plain
                if nd: x['how']['need'] = [(['q', QNAME[k[1]][1], k[1], QNAME[k[1]][2]] if k[1] in QNAME else ['q', k[2], 0, '']) if k[0] == 'q'
                                           else ['s', '%s %d' % (SKILLN.get(k[1], ''), k[2])] if k[0] == 's' else ['k', k[2]] for k in nd
                                           if (k[0] != 's' or SKILLN.get(k[1])) and k[-1]]
            if x['how']['t'] in ('quest', 'npc') and x['l'] <= 1 and (x.get('sk') or [0])[0] > 1: x['l'] = x['sk'][0]   # game files say 1: the skill colours say when it turns orange
            if pids and cardc(pids[0]):
                pid = pids[0]; x['how']['it'] = cardc(pid)
                pi = items.get(pid) or {}
                ps = pi.get('src') or {}
                for k in ('v', 'vn', 'd', 'dn', 'q', 'b', 'o', 'ct'):
                    if k in ps: x['how'][k] = ps[k]
                if pi.get('buy'): x['how']['buy'] = pi['buy']
                if pi.get('bd') == 1: x['how']['bop'] = 1
                keep.add(pid)
            if how.get('rep'): x['how']['rep'] = how['rep']
            if x['how'] == {'t': 'item'} and r.get('src') == 'trainer': x['how'] = {'t': 'trainer', 'ev': 'w'}   # only the Forever recipe list says so
        if recipe_skill.second_number(sp, x): del x['how']['rq']
        recipe_skill.flag(x, recipe_skill.estimated(sp, x, r.get('src') == 'trainer' and not r.get('le')))
        recs[sp] = x
        hb = recipe_source.bits(x['how'])
        rindex[sp] = [x['n'], x['p'], x['l'], (x.get('it') or [0, '', 1, x['ic']])[3] or x['ic'], (x.get('it') or [0, '', r.get('q') and QUAL.get(r['q'], 1) or 1])[2], hb, x['cat'], x['sl'], (x.get('it') or [0])[0], (x.get('it') or [0, 0, 0, 0, 1])[4], [[a[0], a[4], a[5]] for a in x['r']]]
        # [11] cooldown seconds (0 = none), [12] the skill colours [yellow, green, grey] (16 Dec: the Recipes list shows the
        # orange-yellow-green-grey strip, and with your game file the colour the recipe is for you, as the trainer shows it)
        rindex[sp].append(x['cd'][0] if x.get('cd') else 0)
        rindex[sp].append(list(x.get('sk') or []))

    # a box named under "Comes in" gets its own page too, with what's inside (12 Dec sweep: 1,368 "Comes in" links to
    # 149 boxes went to a 404 page: Sturdy Junkbox, the Darkmoon prizes, Message in a Bottle, Small Locked Chest...)
    inside = collections.defaultdict(list)
    for i in sorted(keep):
        for r in (items[i].get('src') or {}).get('ct') or []: inside[r[0]].append(cardc(i) + [r[4]])
    for c, got in inside.items():
        if c not in items: continue
        items[c]['in'] = sorted(got, key=lambda r: (-(r[4] or 0), r[1]))[:100]
        if len(got) > 100: items[c]['inn'] = len(got)
        keep.add(c)

    # ---- write
    for d in ('item/data', 'recipe/data'): os.makedirs(os.path.join(PUB, d), exist_ok=True)
    def shards(prefix, recs_):
        sh = collections.defaultdict(dict)
        for k, v in recs_.items(): sh[k % 100][k] = v
        for n in range(100):
            open(os.path.join(PUB, prefix + '%02d.json' % n), 'w').write(json.dumps(sh.get(n, {}), ensure_ascii=False, separators=(',', ':')))
    shards('item/data/i', {i: items[i] for i in keep})
    open(os.path.join(PUB, 'item/data/index.json'), 'w').write(json.dumps({'v': 1, 'i': {i: index[i] for i in sorted(keep)},
        'cls': {c: n for c, n in CLSN.items()}, 'dg': sorted(DGI, key=DGI.get), 'sub': {'%d.%d' % k: v for k, v in SUBN.items() if k[0] in (0, 1, 2, 4, 7, 9, 15, 12)}}, ensure_ascii=False, separators=(',', ':')))
    shards('recipe/data/r', recs)
    profs = {k: [PROF_NAME[k], PROF_ICON[k]] for k in sorted({r['p'] for r in recs.values()})}
    open(os.path.join(PUB, 'recipe/data/index.json'), 'w').write(json.dumps({'v': 1, 'r': rindex, 'p': profs}, ensure_ascii=False, separators=(',', ':')))
    open(os.path.join(PUB, 'item/data/w.json'), 'w').write(json.dumps({'W': GDB['W'], 'aprof': GDB['aprof'], 'wprof': GDB['wprof'], 'startw': GDB['startw'], 'wtrain': GDB['wtrain']}, separators=(',', ':')))
    import new_items; new_items.main(True)       # things only the players who wear them tell us about, raid loot too (26 Dec)
    import rep_sellers; rep_sellers.main(True)   # who sells what a standing opens
    import pvp_gear; pvp_gear.main(True)         # the Premier sets and where Classic's rank gear leads
    import page_stats; page_stats.main(True)     # the numbers of Forever's own gear, from the lines above
    import quest_given; quest_given.main(True)   # "Comes with a quest"
    import made_source; made_source.main(True)   # camping things, Craftsman's Writs, Waylaid Crates, what a mage conjures
    import source_tidy; source_tidy.main(True)   # monsters and chests without a place or with a stand-in level
    import tip_marks; tip_marks.main(True)       # colour marks and money icons in tooltips (23 Dec)
    import tip_stats; tip_stats.main(True)   # a caster weapon's spell power, tooltips without slot and armor (24 Dec)
    import effect_text; effect_text.main(True)   # what food, drink, poisons and more do; the newest build's numbers (24 Dec)
    import gear_source; gear_source.main(True)   # who sells the Theramore Expeditionary Force's gear (24 Dec)
    import set2; set2.main()   # Dungeon Set 2 as Forever sells it (26 Dec)
    import item_needs; item_needs.main(True)     # "Requires Timbermaw Hold - Revered", "Requires Knight-Captain" (24 Dec)
    import vendor_changes; vendor_changes.main(True)   # what a vendor pays, by the game's own rule (24 Dec)
    import loot_rolls; loot_rolls.main(True)   # loot rolled two or three times counts every roll (24 Dec)
    import boss_chance; boss_chance.main(True)   # a dungeon boss's drop chance = the Dungeons page's (24 Dec)
    import drop_needs; drop_needs.main(True)   # "Drops only while you wear the Argent Dawn Commission" (24 Dec)
    import vendor_ask; vendor_ask.main(True)     # what a vendor asks for gear (24 Dec)
    import subprocess; subprocess.run([sys.executable, os.path.join(REPO, 'scripts/rares.py'), '--loot'], check=True)   # a rare's loot = what these pages say (24 Dec)
    import season_items; season_items.items(True)   # Season of Discovery's runes: nobody can get them on Forever
    import seller_order; seller_order.table(); seller_order.main(True)   # the capitals first (24 Dec)
    # Best gear by level (5 Dec, wowf.io idea 11): g.json + best.json, shared with jj Gear (scripts/best_gear.py)
    import best_gear
    best_gear.write(GDB, PUB)
    sz = sum(os.path.getsize(p) for p in glob.glob(os.path.join(PUB, 'item/data/i*.json')))
    print('  wrote %d item pages (%d KB in shards, index %d KB), %d recipe pages (index %d KB)' % (
        len(keep), sz // 1024, os.path.getsize(os.path.join(PUB, 'item/data/index.json')) // 1024, len(recs),
        os.path.getsize(os.path.join(PUB, 'recipe/data/index.json')) // 1024))


if __name__ == '__main__':
    main()
