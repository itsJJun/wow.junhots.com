#!/usr/bin/env python3
"""Quest pages (3 Dec, Jun: "our own info page, better than Wowhead, so I never have to Google a quest").

One page per quest on Forever (in Blizzard's Forever data, test quests left out), at /quest/<id>/<slug>. The page itself is /quest/index.html
(drawn by /assets/quest.js); the Worker (src/quest.js) serves it for every quest address with the quest's own title,
description and link preview put in. This script writes the data the page reads:

  public/quest/data/q<NN>.json   100 files, quest id % 100: {id: record}  (record keys: see rec() below)
  public/quest/data/index.json   {"q": {id: [name, level, where, faction, slug, req level, kinds, classes, xp]}}  for the Find page
                                 (kinds and classes: bits, see index_row())

Same data as the Level route, so the two can never disagree:
  level-route/data quests-all.json (who, where, chain, flags), route-meta.json (objective spots on the route),
  routes/*.json (on the route, at what level), travel.json (zones, flight points), maps/mini.json (zone bounds)
  dungeons/data/dungeons.json (dungeon of each dungeon quest), /data/items.json + npcs.json (hover cards)
  Blizzard's Forever static data (quest text, XP, money)       <SRC>/blizzard-static/static-*.json.gz
  QuestieDB (objectives, quest items, spawns)                  <SRC>/level-route/qdb-28nov-questie.json
  CMaNGOS classic-db, GPL-3.0 (counts, rewards, drop chances)  <SRC>/farm-finder/src/cdb.sql.gz   (Classic 1.12: Forever may differ)
  wago.tools Item.csv + ManifestInterfaceData.csv (item icons) <SRC>/farm-finder/src/

Run: python3 scripts/quest_pages.py   (build_site.py runs it too)
"""
import collections, csv, glob, gzip, json, math, os, re, statistics, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
LR = os.path.join(PUB, 'level-route/data')
OUT = os.path.join(PUB, 'quest/data')
CACHE = os.environ.get('QP_CACHE', '/tmp/quest-pages-cdb.json')
def index_row(r, where):
    """One quest on the Quests page (/quest/): what its filters and columns need. kinds: 1 dungeon, 2 raid, 4 class quest,
    8 elite, 16 PvP, 32 on our Level route. classes: bit i = LIST_CLASSES[i] (only for class quests)."""
    ty = r.get('ty') or ''
    k = (1 if r.get('dn') or ty == 'Dungeon' else 0) | (2 if ty == 'Raid' else 0) | (4 if r.get('c') else 0) | (8 if ty == 'Elite' else 0) \
        | (16 if ty == 'PvP' else 0) | (32 if r.get('rt') else 0)
    cm = sum(1 << i for i, n in enumerate(LIST_CLASSES) if n in (r.get('c') or []))
    return [r['n'], r['lv'], where, r['f'], r['sl'], r.get('rl') or r['lv'], k, cm, r.get('xp') or 0]


LIST_CLASSES = ['Warrior', 'Paladin', 'Hunter', 'Rogue', 'Priest', 'Shaman', 'Mage', 'Warlock', 'Druid']
CLASSES = [(1, 'Warrior'), (2, 'Paladin'), (4, 'Hunter'), (8, 'Rogue'), (16, 'Priest'), (64, 'Shaman'), (128, 'Mage'), (256, 'Warlock'), (1024, 'Druid')]
ALL_CLASSES = sum(m for m, _ in CLASSES)
# (no "test" or "copy": every quest named so that Blizzard's Forever data has is a real one, such as The Test of Skulls (Horde
#  Onyxia attunement), Test of Lore, The Gordok Taste Test, Toxic Test; the "quest names" check keeps them)
JUNK = re.compile(r'\b(unused|deprecated|nyi|zzold|placeholder|reuseme)\b|[\[\]<>]|\(\d+\)|(?-i:^z+[A-Z])', re.I)   # (zzOLD only: with re.I it took every quest starting with Z, e.g. Zombie Juice)
# continent bounds (UiMapAssignment), world map 947 placement of each continent: same numbers as the route page
CONT = {0: [-16000, 7466.6, -19199.9, 16000], 1: [-11733.3, 12799.9, -19733.2, 17066.6]}
W947 = {0: [.5505, .0994, .8966, .8691, -16000, 6933.3, -7466.7, 8000], 1: [.0399, .0855, .4083, .9234, -12800, 12266.7, -9600, 6933.3]}



def dropped_report(kind, rows):
    """scripts/data/dropped-<kind>.json: every name the junk filter leaves out although Blizzard's Forever data has it. The site checks ("name filters") fail on any of them that has no dev marker such as <NYI> or DEPRECATED,
    so a word filter can never quietly drop a real quest again (5 Dec: The Test of Skulls, Zombie Juice)."""
    p = os.path.join(REPO, 'scripts/data/dropped-%s.json' % kind)
    d = {kind: sorted(rows)}
    open(p, 'w').write('{\n' + ',\n'.join('%s: [\n%s\n]' % (json.dumps(k), ',\n'.join(json.dumps(r, ensure_ascii=False) for r in v))
                                   for k, v in sorted(d.items())) + '\n}\n')   # (one name per line, easy to read in a diff)

def slug(s):
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', s.lower().replace("'", ''))).strip('-') or 'quest'


# ------------------------------------------------------------------ CMaNGOS (parsed once, cached)
PROFS = ('Alchemy', 'Blacksmithing', 'Enchanting', 'Engineering', 'Leatherworking', 'Tailoring', 'Cooking', 'First Aid', 'Jewelcrafting', 'Mining')


def cdb():
    src = os.path.join(SRC, 'farm-finder/src/cdb.sql.gz')
    st = os.stat(src)
    key = 'v4-%d-%d' % (st.st_size, int(st.st_mtime))
    if os.path.exists(CACHE):
        try:
            c = json.load(open(CACHE))
            if c.get('key') == key: return c
        except Exception: pass
    sql = gzip.open(src, 'rt', encoding='utf-8', errors='replace').read()
    tok = re.compile(r"\(|\)|'((?:[^'\\]|\\.)*)'|(-?[0-9][0-9.eE+-]*)|NULL")
    def table(name, want):
        cols = re.findall(r"^\s+`(\w+)`", re.search(r"CREATE TABLE `%s` \((.*?)\n\)" % name, sql, re.S).group(1), re.M)
        idx = [cols.index(w) for w in want]
        rows = []
        for mm in re.finditer(r"INSERT INTO `%s` VALUES (.*?);\n" % name, sql, re.S):
            r = None
            for t in tok.finditer(mm.group(1)):
                s = t.group(0)
                if s == '(': r = []
                elif s == ')': rows.append([r[i] for i in idx]); r = None
                elif r is not None:
                    if s.startswith("'"): r.append(t.group(1).replace("\\'", "'").replace('\\n', '\n'))
                    elif s == 'NULL': r.append(None)
                    else: r.append(float(s) if re.search(r'[.eE]', s) else int(s))
        return rows
    qcols = (['entry'] + ['ReqItemId%d' % k for k in range(1, 5)] + ['ReqItemCount%d' % k for k in range(1, 5)] +
             ['ReqCreatureOrGOId%d' % k for k in range(1, 5)] + ['ReqCreatureOrGOCount%d' % k for k in range(1, 5)] +
             ['ObjectiveText%d' % k for k in range(1, 5)] + ['RewChoiceItemId%d' % k for k in range(1, 7)] + ['RewChoiceItemCount%d' % k for k in range(1, 7)] +
             ['RewItemId%d' % k for k in range(1, 5)] + ['RewItemCount%d' % k for k in range(1, 5)] + ['RewOrReqMoney', 'SrcItemId', 'Objectives', 'Details'])
    Q = {}
    for r in table('quest_template', qcols):
        d = dict(zip(qcols, r))
        Q[d['entry']] = {
            'it': [[d['ReqItemId%d' % k], d['ReqItemCount%d' % k]] for k in range(1, 5) if d['ReqItemId%d' % k] and d['ReqItemCount%d' % k]],
            'cr': [[d['ReqCreatureOrGOId%d' % k], d['ReqCreatureOrGOCount%d' % k], d['ObjectiveText%d' % k] or ''] for k in range(1, 5) if d['ReqCreatureOrGOId%d' % k] and d['ReqCreatureOrGOCount%d' % k]],
            'ch': [[d['RewChoiceItemId%d' % k], d['RewChoiceItemCount%d' % k]] for k in range(1, 7) if d['RewChoiceItemId%d' % k]],
            'rw': [[d['RewItemId%d' % k], d['RewItemCount%d' % k]] for k in range(1, 5) if d['RewItemId%d' % k]],
            'm': d['RewOrReqMoney'] or 0, 'src': d['SrcItemId'] or 0}
    C = {}
    loot = collections.defaultdict(list)
    for e, n, lo, hi, model, rank, lid in table('creature_template', ['Entry', 'Name', 'MinLevel', 'MaxLevel', 'ModelId1', 'Rank', 'LootId']):
        C[e] = [n, lo, hi, model, rank]
        if lid: loot[lid].append(e)
    G = {}
    gloot = collections.defaultdict(list)
    for e, n, ty, d1 in table('gameobject_template', ['entry', 'name', 'type', 'data1']):
        if re.match(r'(Solid |Heavy )?(Fel Iron|Adamantite|Felsteel)( Bound)? Chest$', n): continue   # Outland's chests: not in this world
        G[e] = n
        if ty in (3, 25) and d1: gloot[d1].append(e)
    # drops of quest items and of items that start a quest (keeps the cache small): item -> [[npc, chance %, avg count, quest only 1/0]], objects the same
    want = set()
    for q in Q.values():
        for i, _ in q['it']: want.add(i)
    for e, sq in table('item_template', ['entry', 'startquest']):
        if sq: want.add(e)
    # spawns (world x, y per map), a few per NPC / object: for givers and mobs Questie has no spot for
    CS, GS = collections.defaultdict(list), collections.defaultdict(list)
    for tab, out in (('creature', CS), ('gameobject', GS)):
        for e, mp, x, y in table(tab, ['id', 'map', 'position_x', 'position_y']):
            if len(out[e]) < 12: out[e].append([mp, round(x, 1), round(y, 1)])
    D, GD = collections.defaultdict(list), collections.defaultdict(list)
    for tab, by, out in (('creature_loot_template', loot, D), ('gameobject_loot_template', gloot, GD)):
        for e, it, ch, mn, mx in table(tab, ['entry', 'item', 'ChanceOrQuestChance', 'mincountOrRef', 'maxcount']):
            if it not in want or not ch or mn < 0: continue
            avg = (mn + max(mn, mx)) / 2.0
            for x in by.get(e, []): out[it].append([x, round(abs(ch), 2), avg, 1 if ch < 0 else 0])
    # who gives / takes each quest (for quests Questie has no giver for)
    REL = {}
    for tab, kk in (('creature_questrelation', 'sn'), ('gameobject_questrelation', 'so'), ('creature_involvedrelation', 'tn'), ('gameobject_involvedrelation', 'to')):
        for e, qq in table(tab, ['id', 'quest']):
            REL.setdefault(str(qq), {}).setdefault(kk, []).append(e)
    c = {'key': key, 'Q': Q, 'C': C, 'G': G, 'D': D, 'GD': GD, 'CS': CS, 'GS': GS, 'REL': REL}
    try: json.dump(c, open(CACHE, 'w'))
    except Exception: pass
    return json.loads(json.dumps(c))   # (same int-to-str keys as from the cache)


def main():
    QA = json.load(open(os.path.join(LR, 'quests-all.json')))
    QAZ = QA['z']; QA = QA['q']
    RM = json.load(open(os.path.join(LR, 'route-meta.json')))['quests']
    TR = json.load(open(os.path.join(LR, 'travel.json')))
    MINI = json.load(open(os.path.join(LR, 'maps/mini.json')))['um']
    NPCS = json.load(open(os.path.join(PUB, 'data/npcs.json')))
    ITEMS = json.load(open(os.path.join(PUB, 'data/items.json')))['i']
    DUNS = json.load(open(os.path.join(PUB, 'dungeons/data/dungeons.json')))['d']
    BS = json.load(gzip.open(sorted(glob.glob(os.path.join(SRC, 'blizzard-static/static-*.json.gz')))[-1]))['quests']
    QD = json.load(open(os.path.join(SRC, 'level-route/qdb-28nov-questie.json')))
    QQ, QN, QO, QI = QD['Quest'], QD['Npc'], QD['Object'], QD['Item']
    CD = cdb()

    # item icons + quality from the game files (wago.tools)
    icon_of, qual, tradeable = {}, {}, set()
    files = {}
    for r in csv.DictReader(open(os.path.join(SRC, 'farm-finder/src/ManifestInterfaceData.csv'), encoding='utf-8')):
        files[r['ID']] = r['FileName'].rsplit('.', 1)[0].lower()
    gather = {}   # trade goods: herb (7/9) or metal and stone (7/7): gathered with Herbalism / Mining
    for r in csv.DictReader(open(os.path.join(SRC, 'farm-finder/src/Item.csv'), encoding='utf-8')):
        f = files.get(r['IconFileDataID'])
        if f: icon_of[int(r['ID'])] = f
        if r['ClassID'] == '7' and r['SubclassID'] in ('7', '9'): gather[int(r['ID'])] = 'herb' if r['SubclassID'] == '9' else 'ore'
    # icons that table lacks (Forever's hotfixed items, e.g. White Bandit Mask; 12 Dec sweep): the item pages' own list
    ip = os.path.join(REPO, 'public/item/data/index.json')
    if os.path.exists(ip):
        for k, v in json.load(open(ip, encoding='utf-8'))['i'].items():
            if v[2] and int(k) not in icon_of: icon_of[int(k)] = v[2]
    for r in csv.DictReader(open(os.path.join(SRC, 'farm-finder/src/ItemSparse.csv'), encoding='utf-8')):
        qual[int(r['ID'])] = int(r['OverallQualityID'] or 1)
        if r.get('Bonding') in ('0', '2', '3'): tradeable.add(int(r['ID']))   # (not bind on pickup / quest item: the AH can have it)
    # crafted items: the game's own recipe tables (spell "create item" -> profession)
    made = collections.defaultdict(set)
    OWN = os.path.join(SRC, 'own-items')
    try:
        skill = {r['ID']: r['DisplayName_lang'] for r in csv.DictReader(open(os.path.join(OWN, 'SkillLine.csv'), encoding='utf-8'))}
        sp2sk = {}
        for r in csv.DictReader(open(os.path.join(OWN, 'SkillLineAbility.csv'), encoding='utf-8')):
            if skill.get(r['SkillLine']) in PROFS: sp2sk.setdefault(r['Spell'], skill[r['SkillLine']])
        for r in csv.DictReader(open(os.path.join(OWN, 'SpellEffect.csv'), encoding='utf-8')):
            if r['Effect'] == '24' and r['SpellID'] in sp2sk and r['EffectItemType'] not in ('', '0'): made[int(r['EffectItemType'])].add(sp2sk[r['SpellID']])
    except FileNotFoundError: pass

    # zones: area id -> [uiMap, continent, name]
    A2U, UNAME, UCONT = {}, {}, {}
    for z in TR['zones']:
        um, cont, name, area = z[0], z[1], z[6], z[7]
        A2U.setdefault(area, um); UNAME[um] = name; UCONT[um] = cont
    for a, zz in NPCS['z'].items():
        name, um = zz[0], zz[1]
        if um: A2U.setdefault(int(a), um); UNAME.setdefault(um, name)
    # two area ids Questie has no name for: their other people stand in these dungeons (8890 Anvilrage Warden, 14566 Ancient Equine Spirit)
    QAZ.setdefault('1585', 'Blackrock Depths'); QAZ.setdefault('10024', 'Dire Maul: West')
    zname = lambda a: QAZ.get(str(a)) or (NPCS['z'].get(str(a)) or [''])[0] or UNAME.get(A2U.get(a), '')
    DUN = {}
    for d in DUNS:
        floors = sorted(os.path.basename(p) for p in glob.glob(os.path.join(PUB, 'dungeons/data/maps/%s-*.webp' % d['s'])))
        for q in d.get('q', []):
            DUN[q['id']] = {'n': d['n'], 's': d['s'], 'ent': d.get('ent'), 'fl': floors, 'p': q.get('p', ''), 't': q.get('t', ''), 'pick': q.get('pick')}
    DUNNAME = {d['n']: d for d in DUNS}

    def world(um, x, y):
        b = MINI.get(str(um))
        if not b or x is None or x < 0: return None
        c, x0, y0, x1, y1 = b
        return c, x1 - y / 100 * (x1 - x0), y1 - x / 100 * (y1 - y0)
    def pins(um, x, y):
        """zone % -> [world map 947 %, continent, continent %]"""
        w = world(um, x, y)
        if not w: return None
        c, wx, wy = w
        b0, b1, b2, b3, b4, b5, b6, b7 = W947[c]
        k4, k5, k6, k7 = CONT[c]
        return [round(100 * (b0 + (b7 - wy) / (b7 - b6) * (b2 - b0)), 2), round(100 * (b1 + (b5 - wx) / (b5 - b4) * (b3 - b1)), 2), c,
                round((k7 - wy) / (k7 - k6) * 100, 2), round((k5 - wx) / (k5 - k4) * 100, 2)]
    # CMaNGOS world spot -> zone: the zone of the nearest Questie spot (98.5% right on 5,900 NPCs that have both;
    # zone rectangles overlap, so "the smallest rectangle" was wrong 1 time in 5)
    NEAR = collections.defaultdict(list)
    for tab, key in ((QN, '7'), (QO, '4')):
        for i, n in tab.items():
            sp = n.get(key)
            if isinstance(sp, list): sp = {str(j + 1): v for j, v in enumerate(sp) if v}
            for a, l in (sp or {}).items():
                um = A2U.get(int(a))
                if not um: continue
                for p in l[:40]:
                    if p and p[0] is not None and p[0] >= 0:
                        w = world(um, p[0], p[1])
                        if w: NEAR[(w[0], int(w[1] // 200), int(w[2] // 200))].append((w[1], w[2], um))
    def zone_of(mp, wx, wy):
        """world spot -> [uiMap, x %, y %], or None"""
        best = None
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for px, py, um in NEAR.get((mp, int(wx // 200) + dx, int(wy // 200) + dy), ()):
                    d = math.hypot(px - wx, py - wy)
                    if best is None or d < best[0]: best = (d, um)
        if not best: return None
        c, x0, y0, x1, y1 = MINI[str(best[1])]
        return [best[1], round((y1 - wy) / (y1 - y0) * 100, 1), round((x1 - wx) / (x1 - x0) * 100, 1)]
    TAXI = [(int(k), v) for k, v in TR['taxi'].items()]
    def fly(um, x, y):
        """nearest flight point for each faction: [[name, yards], [name, yards]] (Horde, Alliance), straight line"""
        w = world(um, x, y)
        if not w: return None
        out = []
        for f in ('H', 'A'):
            best = None
            for _, t in TAXI:
                if t[0] != w[0] or t[4] not in (f, 'N'): continue
                d = math.hypot(t[1] - w[1], t[2] - w[2])
                if best is None or d < best[1]: best = [t[3].split(',')[0], d]
            out.append([best[0], int(round(best[1] / 50.0) * 50)] if best else None)
        return out

    # route: every route that has the quest, and the level you take it at
    ROUTE = collections.defaultdict(list)
    nroutes = 0
    for p in glob.glob(os.path.join(LR, 'routes/*.json')):
        if p.endswith('-opt.json'): continue
        nroutes += 1
        seen = set()
        for s in json.load(open(p)).get('steps', []):
            if s.get('t') == 'accept' and s.get('q') and s['q'] not in seen:
                seen.add(s['q']); ROUTE[s['q']].append(s.get('lv') or 0)
    NEXT_OF = collections.defaultdict(list)
    for k, v in QA.items():
        if v[12]: NEXT_OF[v[12]].append(int(k))
    RW_OF = collections.defaultdict(list)   # Questie: item -> quests that reward it (fallback when CMaNGOS has no data)
    for i, v in QI.items():
        for q in v.get('6') or []: RW_OF[q].append(int(i))

    def spawns(tab, i):
        x = tab.get(str(i)) or {}
        sp = x.get('7') if tab is QN else x.get('4')
        if isinstance(sp, list): sp = {str(j + 1): v for j, v in enumerate(sp) if v}
        return sp or {}
    def mob(i):
        """[name, level text, elite 0/1, display id]"""
        c = CD['C'].get(str(i)); n = QN.get(str(i)) or {}
        name = n.get('1') or (c and c[0]) or ''
        lo, hi = (n.get('4') or (c and c[1]) or 0), (n.get('5') or (c and c[2]) or 0)
        rank = (c and c[4]) if c else (n.get('6') or 0)
        disp = ((NPCS['n'].get(str(i)) or [None] * 5)[4]) or (c and c[3]) or 0
        return [name, ('%d' % lo if lo == hi else '%d-%d' % (lo, hi)) if lo else '', 1 if rank in (1, 2, 3) else 0, disp]
    def item_card(i):
        i = int(i); x = ITEMS.get(str(i))
        if x:   # gear: the same card as everywhere on the site
            return [i, x[0], x[1], x[2], x[3], x[4], x[6], x[7]]
        q = QI.get(str(i)) or {}
        return [i, q.get('1') or 'Item %d' % i, qual.get(i, 1), icon_of.get(i, ''), '', '', [], '']
    def pts_in(sp, cap=160):
        """{area: [[x, y]...]} -> [[uiMap, [x, y, x, y...]]] biggest zone first, dungeon spots (-1) as [area, []]"""
        out = collections.OrderedDict()
        for a, l in sp.items():
            um = A2U.get(int(a))
            ok = [p for p in l if p and p[0] is not None and p[0] >= 0]
            if not ok:
                if l: out.setdefault(('in', int(a)), [])
                continue
            if not um: continue
            out.setdefault(um, []).extend(ok)
        res = []
        for um, l in sorted(out.items(), key=lambda kv: -len(kv[1])):
            if isinstance(um, tuple): res.append([0, [], um[1]]); continue
            if len(l) > cap: l = l[::int(math.ceil(len(l) / float(cap)))]
            res.append([um, [round(v, 1) for p in l for v in p[:2]]])
        return res
    def count_in(name, text):
        if not name or not text: return None
        w = name.lower().split()
        for k in range(len(w), 0, -1):
            pre = ' '.join(w[:k])
            m = re.search(r'(\d+)\s+(?:more\s+)?' + re.escape(pre).replace(r'\ ', r'\s+'), text.lower())
            if m and (k == len(w) or k >= 2): return int(m.group(1))
        return None
    def place(kind, i):
        """where an NPC / object is: [uiMap, x, y] or [0, area] inside a dungeon, or None"""
        sp = spawns(QN if kind == 'n' else QO, i)
        for a, l in sp.items():
            for p in l:
                if p and p[0] is not None and p[0] >= 0 and A2U.get(int(a)): return [A2U[int(a)], round(p[0], 1), round(p[1], 1)]
            if l: return [0, int(a)]
        for mp, wx, wy in (CD['CS' if kind == 'n' else 'GS'].get(str(i)) or [])[:1]:   # (CMaNGOS spot: Questie has none)
            z = zone_of(mp, wx, wy)
            if z: return z + ['c']
        return None

    recs, index = {}, {}
    DROPPED = []
    for k, v in QA.items():
        bs = BS.get(k)
        if bs and (JUNK.search(v[0] or '') or JUNK.search(bs.get('title') or '')): DROPPED.append([int(k), bs.get('title') or v[0]])
        if not bs or JUNK.search(v[0] or '') or JUNK.search(bs.get('title') or ''): continue   # (not on Forever, or a test quest)
        q = int(k); qd = QQ.get(k) or {}; cq = CD['Q'].get(k)
        name = v[0] or bs.get('title') or 'Quest %d' % q
        r = {'id': q, 'n': name, 'lv': v[1], 'rl': v[2], 'f': v[3]}
        cm = v[13] or 0
        if cm and cm & ALL_CLASSES != ALL_CLASSES: r['c'] = [n for m, n in CLASSES if cm & m]
        if v[21] & 1: r['e'] = 1
        ty = ((bs.get('type') or {}).get('name') or '')
        if ty and ty not in ('Normal',): r['ty'] = ty
        dn = DUN.get(q)
        if not dn and v[21] & 4:
            an = (bs.get('area') or {}).get('name')
            d = DUNNAME.get(an)
            if d: dn = {'n': d['n'], 's': d['s'], 'ent': d.get('ent'), 'fl': sorted(os.path.basename(p) for p in glob.glob(os.path.join(PUB, 'dungeons/data/maps/%s-*.webp' % d['s'])))}
        if dn:
            r['dn'] = {'n': dn['n'], 's': dn['s'], 'fl': dn['fl'][:1], 'p': dn.get('p', ''), 't': dn.get('t', '')}
            if dn.get('ent'): r['dn']['ent'] = [dn['ent']['um'], round(dn['ent']['x'] * 100, 1), round(dn['ent']['y'] * 100, 1)]
        # start and end: NPC / object / item, with its spot
        def who(field, nm, area, x, y):
            l = qd.get(field) or []
            if isinstance(l, dict): l = [l.get(str(j + 1)) for j in range(3)]
            kind, wid = None, None
            for j, kk in ((0, 'n'), (1, 'o'), (2, 'i')):
                if len(l) > j and l[j]: kind, wid = kk, l[j][0]; break
            cmg = False
            if not wid:   # Questie has nobody: CMaNGOS's quest relations
                rel = CD['REL'].get(k) or {}
                for kk in ('n', 'o'):
                    ids = rel.get(('s' if field == '2' else 't') + kk) or []
                    if ids:
                        kind, wid, cmg = kk, ids[0], True
                        nm = nm or (mob(wid)[0] if kk == 'n' else CD['G'].get(str(wid)) or '')
                        break
            w = {'n': nm or '', 'k': kind or 'n'}
            if cmg: w['cg'] = 1   # (who: CMaNGOS Classic data)
            if wid: w['id'] = wid
            pl = None
            if x is not None and x >= 0 and A2U.get(area): pl = [A2U[area], x, y]
            elif kind in ('n', 'o') and wid: pl = place(kind, wid)
            if pl and pl[0]:
                w['um'], w['x'], w['y'] = pl[:3]; w['z'] = UNAME.get(pl[0], zname(area))
                if len(pl) > 3: w['cs'] = 1   # (spot from CMaNGOS Classic data)
            else: w['z'] = zname(area) if area else ''; w['in'] = 1 if (x is not None and x < 0) or (pl and not pl[0]) else 0
            if kind == 'i' and wid:
                it = QI.get(str(wid)) or {}
                w['n'] = it.get('1') or w['n']; w['ic'] = icon_of.get(wid, '')
                srcs = [mob(n)[0] for n in (it.get('2') or [])[:3]] or [(QO.get(str(o)) or {}).get('1') for o in (it.get('3') or [])[:2]]
                w['src'] = [s for s in srcs if s and s != w['n']]
                if not w.get('um'):   # where the item is found: its first mob or object with a spot
                    for kk2, ids in (('n', it.get('2') or []), ('o', it.get('3') or [])):
                        pl = next((place(kk2, j) for j in ids[:4] if place(kk2, j) and place(kk2, j)[0]), None)
                        if pl:
                            w['um'], w['x'], w['y'] = pl[:3]; w['z'] = UNAME.get(pl[0], ''); w.pop('in', None)
                            if len(pl) > 3: w['cs'] = 1
                            break
            if kind == 'n' and wid:
                m = mob(wid); w['d'] = m[3]
            return w
        r['s'] = who('2', v[4], v[5], v[6], v[7])
        r['t'] = who('3', v[8], v[9], (v[18] or [None])[0] if v[18] else None, (v[18] or [None, None])[1] if v[18] else None)
        if r['t'].get('um') is None and v[9] == v[5] and r['s'].get('um') and r['t'].get('n') == r['s'].get('n'):
            for kk in ('um', 'x', 'y', 'z'): r['t'][kk] = r['s'][kk]
        # objectives
        obs = []
        otext = ' '.join(qd.get('8') or []) if isinstance(qd.get('8'), list) else (qd.get('8') or '')
        rmo = {o[0]: o[1] for o in ((RM.get(k) or [None] * 9)[8] or [])}
        def spots_for(nm, fallback):
            if nm in rmo:   # the route's own spots
                res = []
                for z in rmo[nm]:
                    a, l = z[0], z[1:]
                    um = A2U.get(a)
                    if um and l: res.append([um, l])
                if res: return res
            return fallback
        if cq and (cq['it'] or cq['cr']):
            for i, n in cq['it']:
                it = QI.get(str(i)) or {}
                o = {'k': 'i', 'id': i, 'n': it.get('1') or 'Item %d' % i, 'c': n, 'ic': icon_of.get(i, '')}
                drops = sorted(CD['D'].get(str(i), []), key=lambda d: -d[1])
                gd = sorted(CD['GD'].get(str(i), []), key=lambda d: -d[1])
                src, sp = [], {}
                top = max([d[1] for d in drops + gd] or [0])
                low = max(2, top / 10.0) if top >= 20 else 0   # (a herb a few rare mobs also drop: the herb is the answer)
                if any(d[1] >= 50 for d in gd): drops = [d for d in drops if d[1] >= 50]
                for d in [d for d in drops if d[1] >= low][:6]:
                    m = mob(d[0]); src.append({'n': m[0], 'id': d[0], 'lv': m[1], 'e': m[2], 'p': d[1], 'a': d[2], 'qo': d[3], 'd': m[3]})
                    for a, l in spawns(QN, d[0]).items(): sp.setdefault(a, []).extend(l)
                gseen = set()
                for d in [d for d in gd if d[1] >= low][:4]:
                    gn = CD['G'].get(str(d[0])) or (QO.get(str(d[0])) or {}).get('1') or ''
                    if gn not in gseen: src.append({'n': gn, 'id': d[0], 'o': 1, 'p': d[1], 'a': d[2], 'qo': d[3]}); gseen.add(gn)
                    for a, l in spawns(QO, d[0]).items(): sp.setdefault(a, []).extend(l)
                if not src:   # Questie: drops / objects / vendors without chances
                    for n2 in (it.get('2') or [])[:6]:
                        m = mob(n2); src.append({'n': m[0], 'id': n2, 'lv': m[1], 'e': m[2], 'd': m[3]})
                        for a, l in spawns(QN, n2).items(): sp.setdefault(a, []).extend(l)
                    for o2 in (it.get('3') or [])[:4]:
                        src.append({'n': (QO.get(str(o2)) or {}).get('1') or '', 'id': o2, 'o': 1})
                        for a, l in spawns(QO, o2).items(): sp.setdefault(a, []).extend(l)
                    for n2 in (it.get('14') or [])[:3]:
                        m = mob(n2); src.append({'n': m[0], 'id': n2, 'v': 1, 'd': m[3]})
                o['src'] = [s for s in src if s['n']]
                o['sp'] = spots_for(o['n'], pts_in(sp))
                obs.append(o)
            for i, n, txt in cq['cr']:
                if i > 0:
                    m = mob(i); o = {'k': 'k', 'id': i, 'n': txt or m[0], 'c': n, 'src': [{'n': m[0], 'id': i, 'lv': m[1], 'e': m[2], 'd': m[3]}]}
                    o['sp'] = spots_for(o['n'], pts_in(spawns(QN, i)))
                else:
                    g = -i; gn = CD['G'].get(str(g)) or (QO.get(str(g)) or {}).get('1') or ''
                    o = {'k': 'o', 'id': g, 'n': txt or gn, 'c': n}
                    o['sp'] = spots_for(o['n'], pts_in(spawns(QO, g)))
                obs.append(o)
        else:
            ob = qd.get('10') or {}
            if isinstance(ob, list): ob = {str(j + 1): x for j, x in enumerate(ob)}
            for c in ob.get('1') or []:
                m = mob(c[0]); nm = (c[1] if len(c) > 1 and c[1] else m[0])
                o = {'k': 'k', 'id': c[0], 'n': nm, 'c': count_in(m[0], otext), 'src': [{'n': m[0], 'id': c[0], 'lv': m[1], 'e': m[2], 'd': m[3]}]}
                o['sp'] = spots_for(nm, pts_in(spawns(QN, c[0]))); obs.append(o)
            for c in ob.get('2') or []:
                nm = (c[1] if len(c) > 1 and c[1] else (QO.get(str(c[0])) or {}).get('1') or '')
                o = {'k': 'o', 'id': c[0], 'n': nm, 'c': None}
                o['sp'] = spots_for(nm, pts_in(spawns(QO, c[0]))); obs.append(o)
            for c in ob.get('3') or []:
                it = QI.get(str(c[0])) or {}
                nm = it.get('1') or ''
                o = {'k': 'i', 'id': c[0], 'n': nm, 'c': count_in(nm, otext), 'ic': icon_of.get(c[0], ''), 'src': []}
                sp = {}
                for n2 in (it.get('2') or [])[:6]:
                    m = mob(n2); o['src'].append({'n': m[0], 'id': n2, 'lv': m[1], 'e': m[2], 'd': m[3]})
                    for a, l in spawns(QN, n2).items(): sp.setdefault(a, []).extend(l)
                for o2 in (it.get('3') or [])[:4]:
                    o['src'].append({'n': (QO.get(str(o2)) or {}).get('1') or '', 'id': o2, 'o': 1})
                    for a, l in spawns(QO, o2).items(): sp.setdefault(a, []).extend(l)
                for n2 in (it.get('14') or [])[:3]:
                    m = mob(n2); o['src'].append({'n': m[0], 'id': n2, 'v': 1, 'd': m[3]})
                o['src'] = [s for s in o['src'] if s['n']]
                o['sp'] = spots_for(nm, pts_in(sp)); obs.append(o)
            for c in ob.get('5') or []:   # kill credit: [[npcs], credit npc, text]
                try:
                    ids, txt = c[0], c[2] if len(c) > 2 else ''
                    m = mob(ids[0]); sp = {}
                    for n2 in ids[:6]:
                        for a, l in spawns(QN, n2).items(): sp.setdefault(a, []).extend(l)
                    o = {'k': 'k', 'id': ids[0], 'n': txt or m[0], 'c': count_in(txt or m[0], otext), 'src': [{'n': mob(n2)[0], 'id': n2, 'lv': mob(n2)[1], 'e': mob(n2)[2], 'd': mob(n2)[3]} for n2 in ids[:4]]}
                    o['sp'] = spots_for(o['n'], pts_in(sp)); obs.append(o)
                except Exception: pass
        te = qd.get('9')   # explore / event: [text, {area: [[x, y]]}]
        if isinstance(te, list) and len(te) > 1 and isinstance(te[1], dict):
            obs.append({'k': 'e', 'n': te[0] or 'Go to the spot', 'sp': pts_in(te[1])})
        # quest-only items: one per quest drop is plenty to say it
        for o in obs:
            o['sp'] = [s for s in o.get('sp') or [] if s[0] or len(s) > 2]
            for s in o['sp']:
                if s[0]:
                    p = pins(s[0], s[1][0], s[1][1]) if s[1] else None
                    if p: s.append(p)
            if o['k'] == 'i' and gather.get(o['id']) and any(x.get('o') for x in o.get('src') or []): o['g'] = gather[o['id']]
            if o['k'] == 'i':
                qi = QI.get(str(o['id'])) or {}
                if qi.get('13') == 8 or (qi.get('15') and q in qi['15']): o['qi'] = 1
        for w in (r['s'], r['t']):   # inside a dungeon: say which, and where its door is
            if w.get('in'):
                w['z'] = r['dn']['n'] if r.get('dn') else ((bs.get('area') or {}).get('name') or w.get('z') or '')
        if r['s'].get('k') == 'i':   # "bring the item that started it" is no step of its own
            obs = [o for o in obs if not (o['k'] == 'i' and o.get('id') == r['s'].get('id'))]
        r['o'] = obs
        r['ot'] = otext
        r['zn'] = {}
        for o in obs:
            for sp in o['sp']:
                if sp[0]: r['zn'][sp[0]] = UNAME.get(sp[0], '')
        for w in (r['s'], r['t']):
            if w.get('um'):
                w['pin'] = pins(w['um'], w['x'], w['y']); w['fly'] = fly(w['um'], w['x'], w['y'])
            if w.get('k') == 'n' and str(w.get('id')) in NPCS['n']: w['h'] = 1   # (the site's NPC card knows it)
        if r.get('dn', {}).get('ent'):
            e = r['dn']['ent']; r['dn']['pin'] = pins(*e); r['dn']['fly'] = fly(*e); r['dn']['ez'] = UNAME.get(e[0], '')
        for o in obs:
            for x in o.get('src') or []:
                if not x.get('o') and str(x.get('id')) in NPCS['n']: x['h'] = 1
        for o in obs:
            s0 = next((s for s in o['sp'] if s[0] and s[1]), None)
            if s0:
                xs, ys = s0[1][0::2], s0[1][1::2]
                cx, cy = sorted(xs)[len(xs) // 2], sorted(ys)[len(ys) // 2]   # (median point: the fly line and world pin)
                o['ctr'] = [s0[0], cx, cy]; o['fly'] = fly(s0[0], cx, cy); o['pin'] = pins(s0[0], cx, cy)
        # rewards
        rw = (bs.get('rewards') or {})
        r['xp'] = rw.get('experience') or v[17] or 0
        r['m'] = (rw.get('money') or {}).get('value') or (cq and max(0, cq['m'])) or 0
        # Forever's own reward list (QuestieDB Forever: it has Forever's added items); CMaNGOS says which are always given
        cnt = dict((cq['ch'] + cq['rw']) if cq else [])
        given = set(i for i, _ in (cq['rw'] if cq else []))
        qr = sorted(RW_OF.get(q, []), key=lambda i: (i not in cnt, i)) or [i for i, _ in (cq['ch'] + cq['rw'] if cq else [])]
        ch = [i for i in qr if i not in given]; gv = [i for i in qr if i in given]
        if len(ch) == 1 and not (cq and cq['ch']): gv, ch = gv + ch, []
        if ch: r['rc'] = [item_card(i) + [cnt.get(i, 1)] for i in ch[:6]]
        if gv: r['rg'] = [item_card(i) + [cnt.get(i, 1)] for i in gv[:4]]
        # chain
        r['pa'] = [[p, (QA.get(str(p)) or ['Quest %d' % p])[0]] for p in v[10] if str(p) in QA]
        r['po'] = [[p, (QA.get(str(p)) or ['Quest %d' % p])[0]] for p in v[11] if str(p) in QA]
        r['nx'] = [[p, QA[str(p)][0]] for p in ([v[12]] if v[12] and str(v[12]) in QA else [])]
        r['pv'] = [[p, QA[str(p)][0]] for p in NEXT_OF.get(q, []) if not QA[str(p)][21] & 8 and [p, QA[str(p)][0]] not in r['pa']]
        d = bs.get('description') or ''
        # (only a placeholder text is left out: 77 real quests say "test" in their story, e.g. Tiger Mastery, Test of Lore)
        if d and not re.fullmatch(r'\W*(test|punk)\b[\w ]{0,12}\W*', d, re.I): r['d'] = d
        lv = ROUTE.get(q)
        if lv: r['rt'] = [round(statistics.median(lv), 1), len(lv), nroutes]
        r['sl'] = slug(name)
        recs[q] = r
        where = r['dn']['n'] if r.get('dn') else (r['s'].get('z') or zname(v[5]) or '')
        index[q] = index_row(r, where)

    # items nobody drops: say where they come from instead (given on accept, another quest's reward, inside a container, crafted)
    def link(x): return [x, recs[x]['n'], recs[x]['sl']]
    for q, r in recs.items():
        qd = QQ.get(str(q)) or {}; cq = CD['Q'].get(str(q))
        for o in r['o']:
            if o['k'] != 'i' or o.get('src') or o.get('g'): continue
            i = o['id']; it = QI.get(str(i)) or {}
            if str(qd.get('11')) == str(i) or (cq and cq['src'] == i): o['gv'] = 1; o['sp'] = []; continue
            fq = [x for x in (it.get('6') or []) if x in recs and x != q][:3]
            if fq: o['fq'] = [link(x) for x in fq]
            inn = [(QI.get(str(x)) or {}).get('1') for x in (it.get('4') or [])[:2]]
            if any(inn): o['inn'] = [x for x in inn if x]
            if made.get(i): o['mk'] = sorted(made[i])
            if i in tradeable and (o.get('mk') or not (fq or o.get('inn'))): o['bu'] = 1
        w = r['s']
        if w.get('k') == 'i' and w.get('id') and not w.get('src'):   # start item: CMaNGOS drops when Questie has none
            ds = sorted(CD['D'].get(str(w['id']), []), key=lambda d: -d[1])[:3]
            gs = sorted(CD['GD'].get(str(w['id']), []), key=lambda d: -d[1])[:2]
            w['src'] = [mob(d[0])[0] for d in ds] + [CD['G'].get(str(d[0])) or '' for d in gs]
            w['src'] = [x for x in dict.fromkeys(w['src']) if x]
            if not w.get('um'):
                for kk2, ids in (('n', [d[0] for d in ds]), ('o', [d[0] for d in gs])):
                    pl = next((place(kk2, j) for j in ids if place(kk2, j) and place(kk2, j)[0]), None)
                    if pl:
                        w['um'], w['x'], w['y'] = pl[:3]; w['z'] = UNAME.get(pl[0], ''); w.pop('in', None)
                        w['pin'] = pins(w['um'], w['x'], w['y']); w['fly'] = fly(w['um'], w['x'], w['y'])
                        if len(pl) > 3: w['cs'] = 1
                        break
            if w.get('src'): w['dc'] = 1   # (drops from CMaNGOS Classic data)
        if w.get('k') == 'i' and w.get('id') and not w.get('src'):
            st = (QI.get(str(w['id'])) or {})
            fq = [x for x in (st.get('6') or []) if x in recs and x != q][:2]
            if fq: w['fq'] = [link(x) for x in fq]
            inn = [(QI.get(str(x)) or {}).get('1') for x in (st.get('4') or [])[:2]]
            if any(inn): w['inn'] = [x for x in inn if x]
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(os.path.join(OUT, 'q*.json')): os.remove(f)
    # chain links only to quests that have a page here (12 Dec sweep: Furen's Armor, Khan Shaka, Arena Grandmaster and
    # A Bubbling Cauldron are not in Blizzard's Forever data, so their links were 404s)
    for r in recs.values():
        for k in ('pa', 'po', 'nx', 'pv'): r[k] = [p for p in r.get(k) or [] if p[0] in recs]
    import quest_official   # name, XP, rewards and classes as Blizzard's Forever data has them (23 Dec)
    for q in quest_official.fix(recs, BS, item_card, quest_official.classic(SRC)): index[q] = index_row(recs[q], index[q][2])
    import gear_source   # rewards the Dungeons page knows and Blizzard's list leaves out (24 Dec)
    for q in gear_source.rewards(recs, item_card): index[q] = index_row(recs[q], index[q][2])
    quest_official.names(recs)
    import quest_sides   # Blizzard's side, and the right one of a giver's places (23 Dec)
    for q in quest_sides.fix(recs, BS, QN, QO, TR, NPCS):
        r = recs[q]; index[q] = index_row(r, r['dn']['n'] if r.get('dn') else (r['s'].get('z') or index[q][2]))
    import set2   # Dungeon Set 2 as Forever sells it: what each hand-in gives, and the ten nobody had a page for (26 Dec)
    for q in set2.quests(recs, item_card): index[q] = index_row(recs[q], recs[q]['s'].get('z') or index[q][2])
    import quest_chain; quest_chain.add_chains(recs)   # numbered chain on each page (Jun 4 Dec)
    import quest_tips; quest_tips.add_tips(recs)       # "Good to know" tips (5 Dec)
    import npc_sea_spots; npc_sea_spots.fix_quests(recs, TR['taxi'])   # people off the zone map: real spot (13 Dec)
    shards = collections.defaultdict(dict)
    for q, r in recs.items(): shards[q % 100][q] = r
    for s, d in shards.items():
        json.dump(d, open(os.path.join(OUT, 'q%02d.json' % s), 'w'), separators=(',', ':'), ensure_ascii=False)
    json.dump({'q': index}, open(os.path.join(OUT, 'index.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    import quest_mine; quest_mine.write_mine(recs)      # Your quests: whole chains for the Quests page (12 Dec)
    import quest_from; quest_from.main()               # a quest in a chain needs what the quests before it need (23 Dec)
    import season_items; season_items.quests(True)     # no rune of Season of Discovery as a reward (23 Dec)
    import quest_starter; quest_starter.main(True)     # the item that starts a quest nobody gives (23 Dec)
    import quest_given; quest_given.main(True)         # what the quest gives you is no hunt (24 Dec)
    import quest_drops; quest_drops.main(True)         # a step names monsters of the quest's level and zone (23 Dec)
    import quest_words; quest_words.main(True)         # steps that are no kill (23 Dec)
    import quest_when; quest_when.main(True)           # "Only during the Feast of Winter Veil" (24 Dec)
    import drop_needs; drop_needs.main(True)           # "Drops only while you wear ..." on the steps (24 Dec)
    import quest_inside; quest_inside.main(True)       # a step in another dungeon or raid says which (23 Dec)
    import quest_twins; quest_twins.main()             # quests that share a name: what sets them apart (23 Dec)
    import quest_flight; quest_flight.main()           # "Fly to X": the nearest flight point on foot (24 Dec)
    import quest_lands; quest_lands.main()             # people in both sides' lands (24 Dec)
    import quest_faces; quest_faces.main(True)        # everybody's own picture (24 Dec)
    dropped_report('quests', DROPPED)
    print('Quest pages: %d quests, %d data files' % (len(recs), len(shards)))
    return recs


if __name__ == '__main__':
    main()
