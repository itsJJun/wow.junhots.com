#!/usr/bin/env python3
"""Best gear by level: the one pool of items and the one list of picks that the site's "Best gear by level"
(/item/?v=best, db.js bestPage) and jj Gear's Best gear window (BestData.lua, built from these files) both read, so the
same character gets the same answer on both (board, 22 Dec: site parity, tests/check: scripts/check_best_parity.py).

  public/item/data/g.json     every wearable item with fixed stats from Gear upgrades' data, each place to get it and the
                              level you can get it there
  public/item/data/best.json  the sim-checked picks (scripts/data/best_table, made by the gear-addon flb-swap
                              best_table.py + polish.py: weight picks that the full-set sim then improved), one row of
                              17 slots per class, spec, side and level, for the specs whose sims judge leveling speed

g.json  {v: 2, p: [place names], i: {id: [stats, dps, speed, class mask, [ways], profession [line, rank] or 0, race mask or 0]}}
  ways  [kind, level, side 0/1/2, class mask, ...]: kind q quest (+ name, place, quest id, race mask), d boss / t any
        monster in a dungeon (+ boss, place, area id), c crafted (+ profession, skill, 1 = binds when picked up: you must
        make it), b world drop, r a world rare's own loot (+ rare, place, npc id, Rares page zone key), v vendor
        (+ vendor, place, [faction, standing, faction id] or 0, price)
best.json  {v: 1, slots: [17 slot keys], est: {"CLASS:spec": "healers" | "tanks"}, T: {"CLASS:spec:side": {f: first level, t: last, r: {L: row}}}}: the first
        level's row is all 17 item ids (0 = nothing), every later level's only the slots that changed {slot number: id}

Rules both sides follow (db.js pick, jj Gear Best.lua ns.ShownRow):
  - the pick for a slot is best.json's where that list has one and the item is open to you (your class can wear it at
    that level, a way to get it that your filters allow, your side, class and race); otherwise the highest score among
    the items open to you (Gear upgrades' score), ties to the lower level, then the lower item id
  - a 0 in the list for any slot but the hands = the sim never tried that slot (ranged for rogues, warriors and relic
    classes, trinkets before 20): the highest score there too (22 Dec, jj Gear 0.2.62)
  - with no best.json list (tanks, healers, Survival melee: their sims don't judge leveling speed): the score picks
    every slot, weapons by the setup whose hands score most
  - the way named is the easiest open one: lowest level, then quest, boss, any monster, vendor, crafted, rare, world drop
Run: python3 scripts/best_gear.py   (db_pages.py runs it too)
"""
import glob, gzip, json, os, re

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
TABLE = os.path.join(REPO, 'scripts', 'data', 'best_table')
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
         ('Upper Blackrock Spire', 0, 'Pyroguard Emberseer|Solakar Flamewreath|Jed Runewatcher|Warchief Rend Blackhand|Gyth|The Beast|General Drakkisath|Lord Valthalak|Mor Grayhoof'),
         ('Stratholme: Live', 0, 'Timmy the Cruel|Cannon Master Willey|Archivist Galford|Hearthsinger Forresten|Malor the Zealous|Skul|The Unforgiven|Postmaster Malown'),
         ('Stratholme: Undead', 0, "Magistrate Barthilas|Baroness Anastari|Nerub'enkan|Maleki the Pallid|Ramstein the Gorger|Baron Rivendare|Stonespine"),
         ('Maraudon: Orange', 0, 'Noxxion|Razorlash'), ('Maraudon: Purple', 0, 'Lord Vyletongue|Meshlok the Harvester|Celebras the Cursed'),
         ('Maraudon: Inner', 0, 'Tinkerer Gizlock|Landslide|Rotgrip|Princess Theradras'))
WING = {n: (nm, lv) for nm, lv, npcs in WINGS for n in npcs.split('|')}
DSIDE = {16919: 1, 717: 1, 2437: 2}   # Hall of Thanes, Stockade: Alliance; Ragefire Chasm: Horde (Gear upgrades' DUNGEON_SIDE)


# healers and tanks: their weights wait for real fights to be measured (Jun's combat logs), so both sides say their picks
# are estimates ("estimated for healers"); take a spec out of here when its measured weights land (board, 22 Dec)
EST = {'DRUID:restoration': 'healers', 'SHAMAN:restoration': 'healers', 'PALADIN:holy': 'healers', 'PRIEST:holy': 'healers',
       'PRIEST:discipline': 'healers', 'PALADIN:protection': 'tanks', 'WARRIOR:protection': 'tanks', 'DRUID:bear': 'tanks',
       'HUNTER:survivalmelee': 'melee Survival'}


def craft_lv(sk): return 0 if not sk or sk <= 75 else 10 if sk <= 150 else 20 if sk <= 225 else 35


def quest_lv(sr):
    """A quest reward: from the quest's lowest level (its min level, else its level - 3), never below its required level."""
    return max(sr.get('rq') or 0, ((sr['ml'] + 3) if sr.get('ml') else (sr.get('ql') or 0)) - 3)


def gear_db():
    page = open(os.path.join(PUB, 'gear-upgrades/index.html'), encoding='utf-8').read()
    gb = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', page).group(1)
    return json.loads(gzip.decompress(open(os.path.join(PUB, 'data', gb), 'rb').read()))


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
            lv = (w[1] if w and w[1] else d[1] if d else 0)
            ss.append(['d' if t == 'd' else 't', lv, DSIDE.get(sr['z'], 0), 0, sr.get('npc') or '', pl(place), sr['z']])
        elif t == 'c':
            ss.append(['c', craft_lv(sr.get('sk')), 0, 0, sr['p'], sr.get('sk') or 0, 1 if sr.get('bop') else 0])
        elif t == 'b':
            ss.append(['b', 0, 0, 0])
        elif t == 'r':
            ss.append(['r', (sr.get('lv') or [0])[0], 0, 0, sr['npc'], pl(GDB['zones'].get(str(sr.get('z')), '')), sr['id'], sr.get('zk') or ''])
        elif t == 'v':
            rp = sr.get('rp')
            ss.append(['v', 0, sr.get('sd') if sr.get('sd') in (1, 2) else 0, 0, sr['npc'], pl(GDB['zones'].get(str(sr.get('z')), '')),
                       [GDB.get('fac', {}).get(str(rp[0]), ''), rp[1], rp[0]] if rp else 0, sr.get('p') or 0])
    return ss


def scored(g):
    """In the Best gear pool: fixed stats (a random-suffix item has none until it drops, so no list can pick it)."""
    return not g.get('x') and bool(g.get('st') or g.get('w'))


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


def place_row(set_, by, prev=None):
    """17 ids in SLOTS order. A ring or trinket that stays from the level before keeps its row, so rows don't swap."""
    row = [0] * len(SLOTS); pairs = {'finger': [], 'trinket': []}
    for s, i, kind in set_:
        x = by.get(i)
        if s is None:
            k = ARMOR.get(x['v']) if x else None
            if k in pairs: pairs[k].append(i); continue
        else: k = WSLOT.get(s)
        if k: row[SLOTS.index(k)] = i
    for k, ids in pairs.items():
        a, b = SLOTS.index(k + '1'), SLOTS.index(k + '2')
        keep = {p: prev[p] for p in (a, b) if prev and prev[p] in ids}
        rest = [i for i in ids if i not in keep.values()]
        for p in (a, b):
            row[p] = keep[p] if p in keep else (rest.pop(0) if rest else 0)
    return row


def table(GDB):
    """best.json T: the lists whose every level the sim judged (how = sim)."""
    by = {x['i']: x for x in GDB['items']}
    T = {}
    for path in sorted(glob.glob(os.path.join(TABLE, '*.json'))):
        cls, spec, side = os.path.basename(path)[:-5].rsplit('_', 2)
        res = json.load(open(path))
        lv = sorted(int(k) for k in res)
        if not lv or any(res[str(L)].get('how') != 'sim' for L in lv): continue
        t, prev = {'f': lv[0], 't': lv[-1], 'r': {}}, None
        for L in lv:
            row = place_row(res[str(L)]['set'], by, prev)
            t['r'][L] = row if prev is None else {p + 1: row[p] for p in range(len(row)) if row[p] != prev[p]}
            prev = row
        T['%s:%s:%s' % (cls, spec, side)] = t
    return T


def write(GDB=None, pub=PUB):
    GDB = GDB or gear_db()
    places, gi = pool(GDB)
    os.makedirs(os.path.join(pub, 'item/data'), exist_ok=True)
    gp = os.path.join(pub, 'item/data/g.json')
    open(gp, 'w').write(json.dumps({'v': 2, 'p': places, 'i': gi}, ensure_ascii=False, separators=(',', ':')))
    # what the item pages' upgrade verdict needs beside the item files (the same facts jj Gear's Data.lua has): unique,
    # the profession rank it needs, the races it is only for. { id: [unique 0|1, skill line, rank, race mask] }
    gx = {str(x['i']): [x.get('u', 0) and 1, (x.get('rs') or [0, 0])[0], (x.get('rs') or [0, 0])[1], x.get('rm', 0)]
          for x in GDB['items'] if x.get('u') or x.get('rs') or x.get('rm')}
    # h: every one-hander and off-hand item (which of your bag items could go beside another: G.bagItems in gear-score.js)
    hands = sorted(x['i'] for x in GDB['items'] if x['v'] in (13, 14, 21, 22, 23))
    open(os.path.join(pub, 'item/data/gx.json'), 'w').write(json.dumps({'v': 1, 'i': gx, 'h': hands}, separators=(',', ':')))
    T = table(GDB)
    bp = os.path.join(pub, 'item/data/best.json')
    open(bp, 'w').write(json.dumps({'v': 1, 'slots': SLOTS, 'est': EST, 'T': T}, separators=(',', ':')))
    print('  best gear: %d items, %d KB; %d sim-checked lists, %d KB' % (len(gi), os.path.getsize(gp) // 1024, len(T), os.path.getsize(bp) // 1024))


if __name__ == '__main__':
    write()
