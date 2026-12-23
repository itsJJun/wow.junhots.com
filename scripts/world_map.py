#!/usr/bin/env python3
"""World map data (5 Dec, Wowhead idea #5: "one map with every layer"; Jun: "the wowhead one has a full path of the zep boat").

  public/world-map/data/world.json
    z: {uiMap: [name, continent]}                         zones we have a map for
    L: [[key, label, group, icon, [[uiMap, x, y, name, sub, faction], ...]], ...]   pins (x, y: percent of the zone map)
    T: [[kind, faction, [[continent, worldX, worldY, name], ...]], ...]             boats, zeppelins, tram: stops in order
    F: {n: [[continent, worldX, worldY, name, faction], ...], e: [[a, b], ...]}     flight masters and their routes

Faction: 'A', 'H', or 'N' (both). Sources, all already in the repo or the project files (same as the other pages):
  public/level-route/data/travel.json   flight points + routes, boats / zeppelins / tram (our Travel data)
  QuestieDB Forever (Npc)               innkeepers, bankers, auctioneers, stable masters, vendors, trainers (npc flags, sub names)
  public/quest/data                     quest givers (the quest pages' own giver spots)
  public/dungeons/data/dungeons.json    dungeon doors;  public/rares/data/rares.json   rares

Run: python3 scripts/world_map.py
"""
import collections, glob, json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
OUT = os.path.join(PUB, 'world-map', 'data')

# classic npc flags (QuestieDB field 15)
VENDOR, FLIGHT, TRAINER, INN, BANK, AUCTION, STABLE = 4, 8, 16, 128, 256, 4096, 8192
CLASSES = ['Warrior', 'Paladin', 'Hunter', 'Rogue', 'Priest', 'Shaman', 'Mage', 'Warlock', 'Druid']
CLASS_IC = {'Warrior': 'classicon_warrior', 'Paladin': 'classicon_paladin', 'Hunter': 'classicon_hunter', 'Rogue': 'classicon_rogue',
            'Priest': 'classicon_priest', 'Shaman': 'classicon_shaman', 'Mage': 'classicon_mage', 'Warlock': 'classicon_warlock', 'Druid': 'classicon_druid'}
# profession trainers by their sub name ("Journeyman Tailor", "Herbalism Trainer", "Expert Alchemist", ...)
PROFS = [('Alchemy', r'Alchem', 'trade_alchemy'), ('Blacksmithing', r'Blacksmith', 'trade_blacksmithing'), ('Enchanting', r'Enchant', 'trade_engraving'),
         ('Engineering', r'Engineer', 'trade_engineering'), ('Herbalism', r'Herbalis', 'trade_herbalism'), ('Leatherworking', r'Leatherwork', 'trade_leatherworking'),
         ('Mining', r'Mining|Miner\b', 'trade_mining'), ('Skinning', r'Skinn', 'inv_misc_pelt_wolf_01'), ('Tailoring', r'Tailor', 'trade_tailoring'),
         ('Cooking', r'Cook', 'inv_misc_food_15'), ('First Aid', r'First Aid', 'spell_holy_sealofsacrifice'), ('Fishing', r'Fishing|Fisherman', 'trade_fishing')]


def quest_pins(ok):
    """quest givers: one pin per giver and place, the quests it gives there (from the quest pages' data)"""
    giv = collections.OrderedDict()
    for f in sorted(glob.glob(os.path.join(PUB, 'quest/data/q[0-9][0-9].json'))):
        for q in json.load(open(f)).values():
            s = q.get('s') or {}
            if s.get('k') != 'n' or not s.get('um') or s.get('x') is None or not ok(s['um']) or q.get('dn'): continue
            k = (s['um'], s['x'], s['y'], s['n'])
            g = giv.setdefault(k, [q.get('f') or 'N', []])
            if g[0] != (q.get('f') or 'N'): g[0] = 'N'
            g[1].append((q['lv'], q['n'], q['id'], q['sl']))
    qpts = []
    for (um, x, y, n), (f, ql) in giv.items():
        ql.sort()
        qpts.append([um, round(x, 1), round(y, 1), n, '; '.join('%d %s|%d/%s' % (lv, nm, i, sl) for lv, nm, i, sl in ql[:6]) + ('; +%d more' % (len(ql) - 6) if len(ql) > 6 else ''), f])
    return qpts


def quests_only():
    """python3 scripts/world_map.py quests: only the quest givers of the world.json that is there (after quest_sides.py)"""
    p = os.path.join(OUT, 'world.json'); d = json.load(open(p, encoding='utf-8'))
    new, seen = [], set()
    for q in quest_pins(lambda um: str(um) in d['z']):
        k = (q[0], round(q[1]), round(q[2]), q[3])
        if k not in seen: seen.add(k); new.append(q)
    lay = next(l for l in d['L'] if l[0] == 'quest')
    old, lay[4] = lay[4], new
    import npc_sea_spots; npc_sea_spots.fix_world(d)
    json.dump(d, open(p, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('Quest givers on the world map: %d, %d changed' % (len(new), sum(q not in old for q in new)))


def main():
    tr = json.load(open(os.path.join(PUB, 'level-route/data/travel.json')))
    npcs = json.load(open(os.path.join(PUB, 'data/npcs.json')))
    mini = json.load(open(os.path.join(PUB, 'level-route/data/maps/mini.json')))['um']
    qd = json.load(open(os.path.join(SRC, 'level-route/qdb-28nov-questie.json')))
    A2U, UNAME, UCONT = {}, {}, {}
    for z in tr['zones']:
        A2U.setdefault(z[7], z[0]); UNAME[z[0]] = z[6]; UCONT[z[0]] = z[1]
    for a, zz in npcs['z'].items():
        if zz[1]: A2U.setdefault(int(a), zz[1]); UNAME.setdefault(zz[1], zz[0])
    for um, b in mini.items():
        UCONT.setdefault(int(um), b[0])
    def ok(um): return str(um) in mini and um in UNAME
    zones = {um: [UNAME[um], UCONT[um]] for um in UNAME if str(um) in mini and um in UCONT}   # every zone with a map: each can be opened
    def keep(um):
        zones[um] = [UNAME[um], UCONT[um]]

    def spots(n, cap=6):
        sp = n.get('7')
        if isinstance(sp, list): sp = {str(j + 1): v for j, v in enumerate(sp) if v}
        out = []
        for a, l in (sp or {}).items():
            um = A2U.get(int(a))
            if not um or not ok(um): continue
            for p in l[:cap]:
                if p and p[0] is not None and 0 <= p[0] <= 100 and 0 <= p[1] <= 100: out.append([um, round(p[0], 1), round(p[1], 1)])
        return out
    fac = lambda n: {'A': 'A', 'H': 'H', 'AH': 'N'}.get(n.get('13'), None)

    L = []
    def layer(key, label, group, icon, pts):
        pts = [p for p in pts if p]
        seen, uniq = set(), []
        for p in pts:   # the same NPC twice on one spot (two spawn tables) is one pin
            k = (p[0], round(p[1]), round(p[2]), p[3])
            if k in seen: continue
            seen.add(k); uniq.append(p); keep(p[0])
        if uniq: L.append([key, label, group, icon, uniq])

    N = qd['Npc']
    def npc_pins(test, sub=None):
        out = []
        for i, n in N.items():
            f = n.get('15') or 0
            if not test(f, n.get('14') or '') or fac(n) is None: continue
            for um, x, y in spots(n, 3):
                out.append([um, x, y, n.get('1') or '', sub(n) if sub else (n.get('14') or ''), fac(n)])
        return out

    # services
    layer('inn', 'Innkeepers', 'Services', 'inv_drink_04', npc_pins(lambda f, s: f & INN))
    layer('bank', 'Bankers', 'Services', 'inv_misc_bag_10_blue', npc_pins(lambda f, s: f & BANK))
    layer('ah', 'Auctioneers', 'Services', 'inv_misc_coin_02', npc_pins(lambda f, s: f & AUCTION))
    layer('stable', 'Stable masters', 'Services', 'ability_hunter_beasttraining', npc_pins(lambda f, s: f & STABLE))
    layer('vendor', 'Vendors', 'Services', 'inv_misc_bag_09', npc_pins(lambda f, s: f & VENDOR))
    # trainers
    for c in CLASSES:
        rx = re.compile(r'^%s Trainer$' % c)
        layer('c-' + c.lower(), c, 'Class trainers', CLASS_IC[c], npc_pins(lambda f, s, rx=rx: f & TRAINER and rx.match(s)))
    for name, rx, ic in PROFS:
        r = re.compile(rx)
        layer('p-' + name.lower().replace(' ', ''), name, 'Profession trainers', ic,
              npc_pins(lambda f, s, r=r: f & TRAINER and r.search(s) and not re.search(r'Supplies|Supplier|Vendor', s)))

    # dungeons: the door
    dpts = []
    for d in json.load(open(os.path.join(PUB, 'dungeons/data/dungeons.json')))['d']:
        e = d.get('ent') or {}
        if e.get('um') and ok(e['um']):
            lv = d.get('lv') or []
            dpts.append([e['um'], round(e['x'] * 100, 1), round(e['y'] * 100, 1), d['n'], ('Level %d-%d' % (lv[0], lv[1]) if len(lv) == 2 else '') + '|/dungeons/#' + d['s'], 'N'])
    layer('dun', 'Dungeons', 'Places', 'inv_misc_key_06', dpts)

    qpts = quest_pins(ok)
    layer('quest', 'Quest givers', 'Places', 'inv_misc_note_01', qpts)

    # rares
    rr = json.load(open(os.path.join(PUB, 'rares/data/rares.json')))
    rpts = []
    for r in rr['r']:
        um, pts = r[6], r[7]
        if not isinstance(um, int) or not ok(um) or len(pts) < 2: continue
        rpts.append([um, pts[0], pts[1], r[1], 'Level %s' % (r[2] if r[2] == r[3] else '%s-%s' % (r[2], r[3])) + '|/rares/', 'N'])
    layer('rare', 'Rares', 'Places', 'inv_misc_head_dragon_01', rpts)

    # travel: flight masters and their routes, boats, zeppelins, the tram (world spots: the page projects them)
    ids = sorted(tr['taxi'], key=int)
    ix = {k: j for j, k in enumerate(ids)}
    Fn = [[v[0], round(v[1], 1), round(v[2], 1), v[3], v[4]] for v in (tr['taxi'][k] for k in ids)]
    E = set()
    for a, b, _ in tr['tpaths']:
        a, b = str(a), str(b)
        if a in ix and b in ix: E.add(tuple(sorted((ix[a], ix[b]))))
    # the tram runs inside its own map (369): draw it between its two doors in Stormwind and Ironforge (our Travel passages)
    tdoor = [p for p in tr['portals'] if p['a'][0] == 369 and p['b'][0] == 0]
    def door(d):
        if d[0] != 369 or not tdoor: return d
        p = min(tdoor, key=lambda p: (p['a'][1] - d[1]) ** 2 + (p['a'][2] - d[2]) ** 2)
        return [0, p['b'][1], p['b'][2], 'Deeprun Tram, ' + p['n'].replace('Passage to ', '')]
    T, seenT = [], set()
    for r in tr['routes']:
        if r['k'] not in ('boat', 'zeppelin', 'tram'): continue
        st = []
        for s in r['st']:
            d = tr['docks'].get(str(s[0]))
            if d: d = door(d); st.append([d[0], round(d[1], 1), round(d[2], 1), d[3]])
        sig = (r['k'], tuple(sorted(x[3] for x in st)))
        if len(st) >= 2 and sig not in seenT: seenT.add(sig); T.append([r['k'], r.get('f') or 'N', st])   # (the tram's two cars are one line)

    os.makedirs(OUT, exist_ok=True)
    out = {'z': {str(k): v for k, v in sorted(zones.items())}, 'L': L, 'T': T, 'F': {'n': Fn, 'e': sorted(E)}}
    import season_items; season_items.world(out)
    import npc_sea_spots; npc_sea_spots.fix_world(out)   # people off the zone map at their real spot (13 Dec)
    json.dump(out, open(os.path.join(OUT, 'world.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('World map: %d layers, %d pins, %d boat/zeppelin/tram lines, %d flight masters, %d flight routes, %d KB' % (
        len(L), sum(len(l[4]) for l in L), len(T), len(Fn), len(E), os.path.getsize(os.path.join(OUT, 'world.json')) // 1024))
    for l in L: print('  %-22s %-20s %d' % (l[2], l[1], len(l[4])))


if __name__ == '__main__':
    quests_only() if 'quests' in sys.argv else main()
