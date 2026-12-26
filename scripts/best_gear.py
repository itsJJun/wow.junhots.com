#!/usr/bin/env python3
"""Best gear by level: the one pool of items and the one list of picks that the site's "Best gear by level"
(/item/?v=best, db.js bestPage) and jj Gear's Best gear window (BestData.lua, built from these files) both read, so the
same character gets the same answer on both (board, 22 Dec: site parity, tests/check: scripts/check_best_parity.py).

  public/item/data/g.json     every wearable item with fixed stats from Gear upgrades' data, each place to get it and the
                              level you can get it there
  public/item/data/roll.json  the items with a random roll and the game's roll tables (the picks can't count on a roll)
  public/item/data/best.json  the slots, and which specs' picks are estimates

g.json  {v: 2, p: [place names], i: {id: [stats, dps, speed, class mask, [ways], profession [line, rank] or 0, race mask or 0]}}
  ways  [kind, level, side 0/1/2, class mask, ...]: kind q quest (+ name, place, quest id, race mask), d boss / t any
        monster in a dungeon (+ boss, place, area id), c crafted (+ profession, skill, 1 = binds when picked up: you must
        make it), b world drop, r a world rare's own loot (+ rare, place, npc id, Rares page zone key), v vendor
        (+ vendor, place, [faction, standing, faction id] or 0, price)
best.json  {v: 1, slots: [17 slot keys], est: {"CLASS:spec": "healers" | "tanks"}, T: {}}   (T: pages opened before 23 Dec still read it)

Rules both sides follow (best-pick.js WSBEST.pick, jj Gear Best.lua ns.ScoreRow):
  - the pick for a slot is the highest score (Gear upgrades' score) among the items open to you: your class can wear it at
    that level, and your filters allow a way to get it that is your side's, class's and race's, or you have it already;
    ties to the lower level, then the lower item id; weapons by the setup whose hands score most
  - one score for the list and for every "+6%" on both sides, so no row says best while its own number says another item is
    better. Until 22 Dec the lists were the sim's own sets from 5 Dec, made with fewer items and other weights: 98 of 174
    outfits had an item the score called better. The sim now sets the scores instead (scripts/own-weights/tune.py, learn.py)
  - the way named is the easiest open one: lowest level, then quest, boss, any monster, vendor, crafted, rare, world drop
Run: python3 scripts/best_gear.py   (db_pages.py runs it too)
"""
import gzip, json, os, re

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SLOTS = ['head', 'neck', 'shoulder', 'back', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet', 'finger1', 'finger2',
         'trinket1', 'trinket2', 'mainhand', 'offhand', 'ranged']
ARMOR = {1: 'head', 2: 'neck', 3: 'shoulder', 16: 'back', 5: 'chest', 20: 'chest', 9: 'wrist', 10: 'hands', 6: 'waist', 7: 'legs',
         8: 'feet', 11: 'finger', 12: 'trinket'}
WSLOT = {14: 'mainhand', 15: 'offhand', 16: 'ranged', 'wand': 'ranged', 'rstat': 'ranged'}
# dungeon wings: their own lowest level (Scarlet Monastery's four, Dire Maul's three...): a boss by name
WINGS = (('Scarlet Monastery: Graveyard', 30, 'Interrogator Vishas|Bloodmage Thalnos|Azshir the Sleepless|Fallen Champion|Ironspine'),
         ('Scarlet Monastery: Library', 33, 'Houndmaster Loksey|Arcanist Doan'), ('Scarlet Monastery: Armory', 36, 'Herod'),
         ('Scarlet Monastery: Cathedral', 38, 'High Inquisitor Fairbanks|Scarlet Commander Mograine|High Inquisitor Whitemane'),
         ('Dire Maul: East', 0, 'Zevrim Thornhoof|Hydrospawn|Lethtendris|Pimgib|Alzzin the Wildshaper|Isalien'),
         ('Dire Maul: West', 0, "Tendris Warpwood|Illyanna Ravenoak|Magister Kalendris|Immol'thar|Prince Tortheldrin|Tsu'zee"),
         ('Dire Maul: North', 0, "Captain Kromcrush|Cho'Rush the Observer|King Gordok"),
         ('Lower Blackrock Spire', 0, "Highlord Omokk|Shadow Hunter Vosh'gajin|War Master Voone|Mother Smolderweb|Urok Doomhowl|Quartermaster Zigris|Gizrul the Slavener|Halycon|Overlord Wyrmthalak|Bannok Grimaxe|Crystal Fang|Ghok Bashguud|Spirestone Battle Lord|Spirestone Butcher|Spirestone Lord Magus|Burning Felguard"),
         ('Upper Blackrock Spire', 0, 'Pyroguard Emberseer|Solakar Flamewreath|Jed Runewatcher|Warchief Rend Blackhand|Gyth|The Beast|General Drakkisath|Lord Valthalak'),
         ('Stratholme: Living', 0, 'Timmy the Cruel|Cannon Master Willey|Archivist Galford|Hearthsinger Forresten|Malor the Zealous|Skul|The Unforgiven|Postmaster Malown'),
         ('Stratholme: Undead', 0, "Magistrate Barthilas|Baroness Anastari|Nerub'enkan|Maleki the Pallid|Ramstein the Gorger|Baron Rivendare|Stonespine"),
         ('Maraudon: Orange', 0, 'Noxxion|Razorlash'), ('Maraudon: Purple', 0, 'Lord Vyletongue|Meshlok the Harvester|Celebras the Cursed'),
         ('Maraudon: Inner', 0, 'Tinkerer Gizlock|Landslide|Rotgrip|Princess Theradras'))
WING = {n: (nm, lv) for nm, lv, npcs in WINGS for n in npcs.split('|')}
# a boss the list above lacks, or has in the wrong part: the Dungeons page says which part he is in (24 Dec: Mor Grayhoof stood in Upper
# Blackrock Spire, and Balnazzar, Goraluk Anvilcrack and the Gordok guards in no part at all)
_LV = {nm: lv for nm, lv, _ in WINGS}
for _d in json.load(open(os.path.join(PUB, 'dungeons/data/dungeons.json'), encoding='utf-8'))['d']:
    if _d['n'] in _LV: WING.update({b['n']: (_d['n'], _LV[_d['n']]) for b in _d.get('b') or [] if b['n'] != 'Trash Drops'})
DSIDE = {16919: 1, 717: 1, 2437: 2}   # Hall of Thanes, Stockade: Alliance; Ragefire Chasm: Horde (Gear upgrades' DUNGEON_SIDE)


# healers and tanks: their weights wait for real fights to be measured (Jun's combat logs), so both sides say their picks
# are estimates ("estimated for healers"); take a spec out of here when its measured weights land (board, 22 Dec)
EST = {'DRUID:restoration': 'healers', 'SHAMAN:restoration': 'healers', 'PALADIN:holy': 'healers', 'PRIEST:holy': 'healers',
       'PRIEST:discipline': 'healers', 'PALADIN:protection': 'tanks', 'WARRIOR:protection': 'tanks', 'DRUID:bear': 'tanks',
       'HUNTER:survivalmelee': 'melee Survival'}


def effects(): return json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data/effect_items.json')))

# a seller who is only there while an event is on: the event is the place (jj Guide 23 Dec: Lhara stood in Mulgore all year)
EVENT = {'Lhara': 'Darkmoon Faire'}
def craft_lv(sk): return 0 if not sk or sk <= 75 else 10 if sk <= 150 else 20 if sk <= 225 else 35


def quest_lv(sr):
    """A quest reward: from the quest's lowest level (its min level, else its level - 3), never below its required level."""
    return max(sr.get('rq') or 0, ((sr['ml'] + 3) if sr.get('ml') else (sr.get('ql') or 0)) - 3)


_ZLOW = {}
# in Booty Bay, a short walk from the boat out of Ratchet in the Barrens: no fight on the way (Sun Shades: 101 armor for 1 gold)
_PORT = {'Rix Xizzix': 10}
def vendor_lv(g, sr):
    """A vendor's piece: from its required level (the item's own, checked elsewhere); one the game gives none is on nobody's
    list before the zone he stands in: the level nine in ten of its creatures have (Felwood 49: a level 1 Priest was told to
    buy Gorn One Eye's pouch; reviewer, 23 Dec)."""
    if (g.get('r') or 0) > 1 or (g.get('l') or 0) < 10: return 0
    if sr['npc'] in _PORT: return _PORT[sr['npc']]
    if not _ZLOW:
        low = {}
        for m in json.load(open(os.path.join(PUB, 'data/npcs-mobs.json'), encoding='utf-8'))['n'].values():
            lv = re.match(r'\d+', str(m[5])) if len(m) > 5 else None
            for z in {p[0] for p in m[3]} if lv else (): low.setdefault(z, []).append(int(lv.group()))
        _ZLOW.update({z: sorted(v)[len(v) // 10] for z, v in low.items()})
    return _ZLOW.get(sr.get('z'), 0)


def gear_db():
    page = open(os.path.join(PUB, 'gear-upgrades/index.html'), encoding='utf-8').read()
    gb = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', page).group(1)
    return json.loads(gzip.decompress(open(os.path.join(PUB, 'data', gb), 'rb').read()))


_SH = {}


def boss_chance(i, boss):
    """How often this boss drops it, in %, as its item page says; 100 where nobody has counted."""
    n = '%02d' % (i % 100)
    if n not in _SH: _SH[n] = json.load(open(os.path.join(PUB, 'item/data/i%s.json' % n)))
    c = [r[7] for r in ((_SH[n].get(str(i)) or {}).get('src') or {}).get('d') or [] if r[1] == boss and r[7]]
    return c[0] if c else 100


def item_ways(GDB, g, pl):
    """One item's ways to get it, as g.json writes them (pl: place name -> its index in the place list)."""
    ss = []
    for sr in g['src']:
        t = sr['t']
        if t == 'q':
            ss.append(['q', quest_lv(sr), sr.get('sd') if sr.get('sd') in (1, 2) else 0, sr.get('rc') or 0, sr['n'],
                       pl(GDB['zones'].get(str(sr.get('z')), '')), sr['id'], sr.get('rr') or 0])
        elif t == 'd' or (t == 'b' and sr.get('dg')):
            d = GDB['dun'].get(str(sr['z'])); w = WING.get(sr.get('npc'))
            place = w[0] if w else (d[0] if d else GDB['zones'].get(str(sr['z']), ''))
            place = {"The Temple of Atal'Hakkar": 'Sunken Temple'}.get(place, place)   # the name its own page has
            lv = (w[1] if w and w[1] else d[1] if d else 0)
            # (a piece that binds when worn with a boss of its own, Lightforge Gauntlets of Timmy the Cruel, is that boss's drop: it read "Any
            #  monster", 24 Dec; what any monster drops is no boss's, whichever kind the gear file says, and so is what the boss has as rarely as
            #  they do: Spellshock Leggings, 0.02% from Antu'sul and 13 others)
            any_ = sr.get('npc') in (None, '', 'Trash Drops') or t == 'b' and boss_chance(g['i'], sr['npc']) < 1
            ss.append(['t' if any_ else 'd', lv, DSIDE.get(sr['z'], 0), 0, sr.get('npc') or '', pl(place), sr['z']])
        elif t == 'c':
            ss.append(['c', craft_lv(sr.get('sk')), 0, 0, sr['p'], sr.get('sk') or 0, 1 if sr.get('bop') else 0])
        elif t == 'b':
            ss.append(['b', 0, 0, 0])
        elif t == 'r':
            ss.append(['r', (sr.get('lv') or [0])[0], 0, 0, sr['npc'], pl(GDB['zones'].get(str(sr.get('z')), '')), sr['id'], sr.get('zk') or ''])
        elif t == 'v':
            rp = sr.get('rp')
            ss.append(['v', vendor_lv(g, sr), sr.get('sd') if sr.get('sd') in (1, 2) else 0, 0, sr['npc'], pl(EVENT.get(sr['npc']) or GDB['zones'].get(str(sr.get('z')), '')),
                       [GDB.get('fac', {}).get(str(rp[0]), ''), rp[1], rp[0]] if rp else 0, sr.get('p') or 0] + ([sr['co']] if sr.get('co') else []))   # (co: so many Tarnished Undermine Reals in place of gold)
    return ss


def scored(g):
    """In the Best gear pool: fixed stats (a random-suffix item has none until it drops, so no list can pick it), and not a rank
    you hand in for the next (Stormpike and Frostwolf Insignia: two ranks stood in the two trinket slots, 23 Dec)."""
    return not g.get('x') and bool(g.get('st') or g.get('w')) and not OLD_RANK.search(g.get('n') or '')
OLD_RANK = re.compile(r'Insignia Rank [1-5]$')


def pool(GDB):
    """(place names, {id: entry}) as in g.json. Every wearable item with fixed stats: armor-only pieces too (an empty slot
    is worse; the score decides) and race-only ones (with their race mask)."""
    places, gi = {}, {}
    pl = lambda n: places.setdefault(n, len(places))
    for g in GDB['items']:
        if not scored(g): continue
        ss = item_ways(GDB, g, pl)
        if not ss: continue
        gi[g['i']] = [g.get('st') or {}, g['w'][0] if g.get('w') else 0, g['w'][1] if g.get('w') else 0, g.get('cm') or 0, ss,
                      g.get('rs') or 0, g.get('rm') or 0]
    return sorted(places, key=places.get), gi


def ways_only(GDB, places):
    """(place names, {id: ways}) for the items the pool leaves out (random-suffix ones, ones with no stats): no list picks
    them, but jj Gear still names them and says where they come from (a tooltip, Find an item, the auction list).
    places: g.json's place list; new names go after it, so g.json's indexes stay right."""
    places = list(places); at = {n: k for k, n in enumerate(places)}
    def pl(n):
        if n not in at: at[n] = len(places); places.append(n)
        return at[n]
    wo = {}
    for g in GDB['items']:
        if scored(g): continue
        ss = item_ways(GDB, g, pl)
        if ss: wo[g['i']] = ss
    return places, wo


def rolls(GDB, places):
    """roll.json's body: the items with a random roll ("of the Boar"), which the pool leaves out because their
    stats aren't known before they drop. Best gear says what the best roll would do, "if it rolls", or sells one that is
    on the auction house now. Entries as g.json's, then the roll table, item level and quality; trees, suf and bud: the
    game's own roll tables (gear-score.js G.suffixes, jj Gear's ns.Suffixes). places: g.json's list; p: the names that go after it."""
    places = list(places); n0 = len(places); at = {n: k for k, n in enumerate(places)}
    def pl(n):
        if n not in at: at[n] = len(places); places.append(n)
        return at[n]
    ri = {}
    for g in GDB['items']:
        if not g.get('x') or not GDB['trees'].get(str(g['x'])): continue
        ss = item_ways(GDB, g, pl); w = g.get('w') or [0, 0]
        if ss: ri[g['i']] = [g.get('st') or {}, w[0], w[1], g.get('cm') or 0, ss, g.get('rs') or 0, g.get('rm') or 0, g['x'], g['l'], g['q'], w[2] if len(w) > 2 else 0]
    used = {str(e[7]) for e in ri.values()}; sf = {str(i) for t in used for i in GDB['trees'][t]}; lv = {str(e[8]) for e in ri.values()}
    return {'v': 1, 'p': places[n0:], 'i': ri, 'trees': {k: v for k, v in GDB['trees'].items() if k in used}, 'suf': {k: v for k, v in GDB['suf'].items() if k in sf},
                    'bud': {k: v for k, v in GDB['bud'].items() if k in lv}}


def limits(GDB):
    """The game's own limit categories with a limit of one (scripts/data/limits.json, from the game's ItemLimitCategory and ItemSparse: quantity 1, "Unique-Equipped"; run by hand after a new build): { group: [name, [ids in the gear file]] }"""
    have = {x['i'] for x in GDB['items']}
    out = {g: [n, [i for i in l if i in have]] for g, (n, l) in json.load(open(os.path.join(REPO, 'scripts/data/limits.json'))).items()}
    return {g: v for g, v in sorted(out.items(), key=lambda t: int(t[0])) if len(v[1]) > 1}


def write(GDB=None, pub=PUB):
    GDB = GDB or gear_db()
    places, gi = pool(GDB)
    os.makedirs(os.path.join(pub, 'item/data'), exist_ok=True)
    gp = os.path.join(pub, 'item/data/g.json')
    rl = rolls(GDB, places)
    open(os.path.join(pub, 'item/data/roll.json'), 'w').write(json.dumps(rl, ensure_ascii=False, separators=(',', ':')))
    open(gp, 'w').write(json.dumps({'v': 2, 'p': places, 'i': gi}, ensure_ascii=False, separators=(',', ':')))
    # what the item pages' upgrade verdict needs beside the item files (the same facts jj Gear's Data.lua has): unique,
    # the profession rank it needs, the races it is only for. { id: [unique 0|1, skill line, rank, race mask] }
    gx = {str(x['i']): [x.get('u', 0) and 1, (x.get('rs') or [0, 0])[0], (x.get('rs') or [0, 0])[1], x.get('rm', 0)]
          for x in GDB['items'] if x.get('u') or x.get('rs') or x.get('rm')}
    # e: the items with an effect no score counts (scripts/effect_items.py)
    # h: every one-hander and off-hand item (which of your bag items could go beside another: G.bagItems in gear-score.js)
    hands = sorted(x['i'] for x in GDB['items'] if x['v'] in (13, 14, 21, 22, 23))
    # one: "Unique-Equipped: Artisan's Tier (1)", the pieces of which you wear one at a time (scripts/data/limits.json: G.setLimits)
    open(os.path.join(pub, 'item/data/gx.json'), 'w').write(json.dumps({'v': 1, 'i': gx, 'h': hands, 'e': effects(), 'one': limits(GDB)}, ensure_ascii=False, separators=(',', ':')))
    bp = os.path.join(pub, 'item/data/best.json')
    open(bp, 'w').write(json.dumps({'v': 1, 'slots': SLOTS, 'est': EST, 'T': {}}, separators=(',', ':')))
    print('  best gear: %d items, %d KB' % (len(gi), os.path.getsize(gp) // 1024))


if __name__ == '__main__':
    write()
