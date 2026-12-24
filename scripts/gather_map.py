#!/usr/bin/env python3
"""Gathering map data (5 Dec, idea #1 from the wowf.io study): every herb and ore spot on WoW Forever, per zone.

  public/gathering-map/data/nodes.json
    n: [[key, name, kind ('herb'|'ore'), skill or null, item id, icon, new in Forever 0/1, object ids, how many one pick gives], ...]
    z: {uiMap: [name, continent, {node index: count}]}
    d: {uiMap: {node index: [x, y, x, y, ...]}}    (percent of the zone map, as Questie stores them)
    u: {uiMap: {node index: how many stand at one time}}   (about 1 in 5 spots, see standing(); what a zone is worth goes by this)

Sources (WF_SRC, default /mnt/project-files):
  level-route/qdb-28nov-questie.json   Questie Forever: every object's spawns per zone
  farm-finder/src/cdb.sql.gz           CMaNGOS classic-db: each node's lock (gameobject_template data0)
  website/gather/Lock.csv              the game's Lock table (wago.tools, build 1.60.1.71139): lock -> skill needed
  farm-finder/src/Item.csv, ItemSparse.csv, ManifestInterfaceData.csv   item ids and icons
  public/level-route/data/travel.json, public/data/npcs.json            zone (area) -> uiMap, as quest pages use
Nodes new in Forever have no lock in CMaNGOS: their skill stays null ("new in Forever") until we can read it
from the game, never guessed.

Run: python3 scripts/gather_map.py   (build_site.py runs it too)
"""
import collections, csv, gzip, json, os, re

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
OUT = os.path.join(PUB, 'gathering-map', 'data')

HERBS = ['Peacebloom', 'Silverleaf', 'Earthroot', 'Mageroyal', 'Briarthorn', 'Stranglekelp', 'Bruiseweed', 'Wild Steelbloom', 'Grave Moss',
         'Kingsblood', 'Liferoot', 'Fadeleaf', 'Goldthorn', "Khadgar's Whisker", 'Wintersbite', 'Firebloom', 'Purple Lotus', "Arthas' Tears",
         'Sungrass', 'Blindweed', 'Ghost Mushroom', 'Gromsblood', 'Golden Sansam', 'Dreamfoil', 'Mountain Silversage', 'Plaguebloom', 'Icecap',
         'Black Lotus', 'Wilted Peacebloom', 'Stunted Silverleaf', 'Star Lotus']
ORE_RE = re.compile(r'(Vein|Deposit)$')
# the ore a vein gives, by its name (Ooze Covered / Small / Rich / Heavy / Hakkari / Poor are kinds of the same ore)
ORE_OF = [('Thorium', 'Thorium Ore'), ('Dark Iron', 'Dark Iron Ore'), ('Truesilver', 'Truesilver Ore'), ('Mithril', 'Mithril Ore'),
          ('Gold', 'Gold Ore'), ('Silver', 'Silver Ore'), ('Iron', 'Iron Ore'), ('Tin', 'Tin Ore'), ('Copper', 'Copper Ore'),
          ('Incendicite', 'Incendicite Ore'), ('Lesser Bloodstone', 'Lesser Bloodstone Ore'), ('Indurium', 'Indurium Ore')]
SKIP = re.compile(r'Khadgar$|Kirin Tor|^Archmage')


def table(sql, name, want):
    tok = re.compile(r"\(|\)|'((?:[^'\\]|\\.)*)'|(-?[0-9][0-9.eE+-]*)|NULL")
    cols = re.findall(r"^\s+`(\w+)`", re.search(r"CREATE TABLE `%s` \((.*?)\n\)" % name, sql, re.S).group(1), re.M)
    idx = [cols.index(w) for w in want]
    for mm in re.finditer(r"INSERT INTO `%s` VALUES (.*?);\n" % name, sql, re.S):
        r = None
        for t in tok.finditer(mm.group(1)):
            s = t.group(0)
            if s == '(': r = []
            elif s == ')': yield [r[i] for i in idx]; r = None
            elif r is not None: r.append(t.group(1) if s.startswith("'") else None if s == 'NULL' else float(s) if re.search(r'[.eE]', s) else int(s))


def standing(sql, tr, out_n, Z, D):
    """{uiMap: {node index: how many stand at one time}} (24 Dec, board: Worth counted every spot as if a plant stood there, so the zones with
    Black Lotus came first). Most spots stand empty: the game puts one plant on a group of three to six spots, and one spot can hold
    several kinds (a silver vein in a tin vein's place). CMaNGOS has the groups: pool_gameobject + pool_pool + pool_template (max_limit) and
    spawn_group (MaxCount) + spawn_group_entry (Chance). From its spots in a zone comes how often a place there is filled; the filled places
    are split among the kinds a place can hold by how often each stands in Classic. Black Lotus: one in each of its zones (spawn_group "Winterspring
    - Black Lotus (176589) (1)", MaxCount 1, 12 to 32 spots)."""
    T = lambda name, *cols: table(sql, name, cols)
    node = {o: i for i, n in enumerate(out_n) for o in n[7]}
    many = collections.defaultdict(list)
    for g, e in T('gameobject_spawn_entry', 'guid', 'entry'): many[g].append(e)
    pool, limit = {g: (p, c) for g, p, c in T('pool_gameobject', 'guid', 'pool_entry', 'chance')}, dict(T('pool_template', 'entry', 'max_limit'))
    mother = {p: (m, c) for p, m, c in T('pool_pool', 'pool_id', 'mother_pool', 'chance')}
    gmax = {i: m for i, t, m in T('spawn_group', 'Id', 'Type', 'MaxCount') if t == 1}
    group = {g: i for i, g in T('spawn_group_spawn', 'Id', 'Guid') if i in gmax}
    kinds = collections.defaultdict(list)
    for i, e, c in T('spawn_group_entry', 'Id', 'Entry', 'Chance'): kinds[i].append((e, c))

    def share(l, lim):   # how likely each member is the one (or one of lim) that stands: a chance of its own, the others alike
        if not lim: return {k: 1 for k, _ in l}
        own = sum(c for _, c in l)
        if own:   # each of the lim draws goes by the chances (a gold vein among mithril: 4 of 100), also where more than one stands
            rest = max(0, 100 - own) / 100 / (sum(1 for _, c in l if not c) or 1)
            return {k: min(1, lim * (c / max(100, own) if c else rest)) for k, c in l}
        return {k: min(1, lim / len(l)) for k, _ in l}
    mem, kids, size = collections.defaultdict(list), collections.defaultdict(list), collections.Counter(group.values())
    for g, (p, c) in pool.items(): mem[p].append((g, c))
    for p, (m, c) in mother.items(): kids[m].append((p, c))
    in_pool, in_mother = {p: share(l, limit.get(p, 1)) for p, l in mem.items()}, {m: share(l, limit.get(m, 1)) for m, l in kids.items()}

    def up(g):
        if g in pool:
            p = pool[g][0]; v = in_pool[p][g]
            while p in mother: v *= in_mother[mother[p][0]][p]; p = mother[p][0]
            return v
        return min(1, gmax[group[g]] / size[group[g]]) if g in group and gmax[group[g]] else 1

    def what(g, i):   # which kinds a spot holds, and how often
        if i: return {i: 1}
        if many.get(g): return {e: 1 / len(many[g]) for e in many[g]}
        return share(kinds[group[g]], 1) if g in group else {}
    near = collections.defaultdict(list)   # (zone, kind, rough place) -> [(x, y, node)]
    for um, d in D.items():
        for i, l in d.items():
            for x, y in zip(l[::2], l[1::2]): near[(um, out_n[i][2], int(x), int(y))].append((x, y, i))
    LOTUS = next(i for i, n in enumerate(out_n) if n[1] == 'Black Lotus')
    here, world, place = collections.defaultdict(lambda: [0, 0.0]), collections.defaultdict(lambda: [0, 0.0]), collections.defaultdict(lambda: [set(), 0.0])
    for g, i, m, x, y in T('gameobject', 'guid', 'id', 'map', 'position_x', 'position_y'):
        w = {node[e]: q for e, q in what(g, i).items() if e in node}
        if not w or LOTUS in w: continue
        k, v, best = out_n[next(iter(w))][2], up(g), None
        for n, q in w.items(): world[n][0] += 1; world[n][1] += v * q
        for z in tr['zones']:   # [uiMap, continent, x from, to, y from, to, ...]
            if z[1] != m or not (z[2] <= x <= z[3] and z[4] <= y <= z[5]): continue
            px, py = (z[5] - y) / (z[5] - z[4]) * 100, (z[3] - x) / (z[3] - z[2]) * 100
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    for X, Y, n in near.get((z[0], k, int(px) + a, int(py) + b), ()):
                        d = max(abs(X - px), abs(Y - py))
                        if d < .35 and (best is None or d < best[0]): best = (d, z[0])
        if best:
            for n, q in w.items(): here[(best[1], n)][0] += 1; here[(best[1], n)][1] += v * q
            c = place[(best[1], k)]; c[0].add((round(x / 3), round(y / 3))); c[1] += v
    filled = {k: sum(c[1] for (_, kk), c in place.items() if kk == k) / sum(len(c[0]) for (_, kk), c in place.items() if kk == k) for k in ('herb', 'ore')}
    # a kind Classic does not know (None) counts like the others at its place
    rate = lambda i, um: here[(um, i)][1] / here[(um, i)][0] if here[(um, i)][0] >= 8 else world[i][1] / world[i][0] if world[i][0] else None
    # A silver, gold or truesilver vein stands in a common vein's place. CMaNGOS' newer groups give each of them 5 of 100 (all 300 of them); its
    # older pools have a third each for copper, tin and silver, or nothing but gold (16 in Tanaris, their iron is lost): nobody measured those.
    # So 5 of 100 everywhere (Market and board, 24 Dec: 21 gold veins in Tanaris at one time, three times the next zone).
    rare = {i for i, n in enumerate(out_n) if n[2] == 'ore' and re.search(r'Silver|Gold|Truesilver', n[1]) and "Fool's" not in n[1]}
    out = {}
    for um in Z:
        for k in ('herb', 'ore'):
            c = place[(um, k)]; p = min(1, c[1] / len(c[0])) if len(c[0]) >= 20 else filled[k]
            spots, grid = [], {}
            for x, y, i in sorted((x, y, i) for i, l in D.get(um, {}).items() if out_n[i][2] == k and i != LOTUS for x, y in zip(l[::2], l[1::2])):   # spots under 0.35 apart are one place
                s = next((s for a in (-1, 0, 1) for b in (-1, 0, 1) for s in grid.get((int(x * 2) + a, int(y * 2) + b), ()) if abs(s[0] - x) <= .35 and abs(s[1] - y) <= .35), None)
                if s: s[2].add(i)
                else: s = (x, y, {i}); spots.append(s); grid.setdefault((int(x * 2), int(y * 2)), []).append(s)
            for _, _, s in spots:
                o = out.setdefault(um, {}); few = s & rare
                for i in few: o[i] = o.get(i, 0) + p * .05
                if not s - rare: continue
                w = {i: rate(i, um) for i in s - rare}; known = [v for v in w.values() if v is not None]; mid = sum(known) / len(known) if known else 1
                w = {i: mid if v is None else max(v, 1e-4) for i, v in w.items()}; t = sum(w.values())
                for i, v in w.items():
                    q = p * (1 - .05 * len(few)) * v / t
                    if 'Dark Iron' in out_n[i][1] and world[i][0]: q = min(q, max(rate(i, um), world[i][1] / world[i][0]))   # never more often than in Classic
                    o[i] = o.get(i, 0) + q
        if LOTUS in Z[um][2]: out.setdefault(um, {})[LOTUS] = 1
    print('  standing at one time: %d of %d spots; herbs %d%%, ore %d%% of the places' % (sum(sum(o.values()) for o in out.values()), sum(sum(z[2].values()) for z in Z.values()), 100 * filled['herb'], 100 * filled['ore']))
    return {um: {i: round(v, 1) for i, v in sorted(o.items())} for um, o in out.items()}


def main():
    qd = json.load(open(os.path.join(SRC, 'level-route/qdb-28nov-questie.json')))['Object']
    # zones: area -> uiMap (same rule as scripts/quest_pages.py)
    tr = json.load(open(os.path.join(PUB, 'level-route/data/travel.json')))
    npcs = json.load(open(os.path.join(PUB, 'data/npcs.json')))
    mini = json.load(open(os.path.join(PUB, 'level-route/data/maps/mini.json')))['um']
    A2U, UNAME = {}, {}
    for z in tr['zones']:
        A2U.setdefault(z[7], z[0]); UNAME[z[0]] = z[6]
    for a, zz in npcs['z'].items():
        if zz[1]: A2U.setdefault(int(a), zz[1]); UNAME.setdefault(zz[1], zz[0])
    # locks: node -> skill needed (Lock type 2 = skill lock; index 2 = herbalism, 3 = mining)
    lock_skill = {}
    for r in csv.DictReader(open(os.path.join(SRC, 'website/gather/Lock.csv'), encoding='utf-8')):
        for k in range(8):
            if r['Type_%d' % k] == '2' and r['_Index_%d' % k] in ('2', '3'): lock_skill[int(r['ID'])] = int(r['Skill_%d' % k]); break
    sql = gzip.open(os.path.join(SRC, 'farm-finder/src/cdb.sql.gz'), 'rt', encoding='utf-8', errors='replace').read()
    go_skill = {e: lock_skill[d0] for e, ty, d0 in table(sql, 'gameobject_template', ['entry', 'type', 'data0']) if ty == 3 and d0 in lock_skill}
    # what one pick gives in Classic: herbs 1 to 3, a vein 1 ore and 2 to 4 taps (gameobject_template data4, data5), {object: {item: average}}
    loot, ref = collections.defaultdict(list), collections.defaultdict(list)
    for e, *x in table(sql, 'gameobject_loot_template', ['entry', 'item', 'ChanceOrQuestChance', 'mincountOrRef', 'maxcount']): loot[e].append(x)
    for e, *x in table(sql, 'reference_loot_template', ['entry', 'item', 'ChanceOrQuestChance', 'mincountOrRef', 'maxcount']): ref[e].append(x)
    gives = {}
    for e, d1, a, b in table(sql, 'gameobject_template', ['entry', 'data1', 'data4', 'data5']):
        if e in go_skill: gives[e] = {i: c / 100 * (lo + hi) / 2 * max(1, (a + b) / 2) for l in loot.get(d1, []) for i, c, lo, hi in (ref.get(-l[2], []) if l[2] < 0 else [l]) if lo > 0}
    # items: name -> id (trade goods), icons
    files = {r['ID']: r['FileName'].rsplit('.', 1)[0].lower() for r in csv.DictReader(open(os.path.join(SRC, 'farm-finder/src/ManifestInterfaceData.csv'), encoding='utf-8'))}
    icon, goods = {}, set()
    for r in csv.DictReader(open(os.path.join(SRC, 'farm-finder/src/Item.csv'), encoding='utf-8')):
        f = files.get(r['IconFileDataID'])
        if f: icon[int(r['ID'])] = f
        if r['ClassID'] == '7': goods.add(int(r['ID']))
    by_name, any_name, names = {}, {}, {}
    for r in csv.DictReader(open(os.path.join(SRC, 'farm-finder/src/ItemSparse.csv'), encoding='utf-8')):
        i = int(r['ID'])
        any_name.setdefault(r['Display_lang'], i); names[i] = r['Display_lang']
        if i in goods: by_name.setdefault(r['Display_lang'], i)

    def item_of(name, kind, new):
        exact = name if kind == 'herb' else ORE_RE.sub('', name).strip() + ' Ore'
        if new: return by_name.get(exact) or any_name.get(exact)   # new in Forever: only an item with exactly that name, no guessing
        if kind == 'herb':
            return by_name.get(name) or any_name.get(name)
        for k, ore in ORE_OF:
            if k in name and (by_name.get(ore) or any_name.get(ore)): return by_name.get(ore) or any_name[ore]
        return by_name.get(exact) or any_name.get(exact)

    nodes = collections.OrderedDict()   # name -> {ids, kind, skill, spawns: {um: [..]}}
    for k, v in qd.items():
        n = v.get('1') or ''
        if SKIP.search(n): continue
        kind = 'herb' if n in HERBS else 'ore' if ORE_RE.search(n) and ('Vein' in n or 'Deposit' in n) else None
        if not kind: continue
        sp = v.get('4')
        if not isinstance(sp, dict): continue
        e = nodes.setdefault(n, {'ids': [], 'kind': kind, 'skill': None, 'sp': collections.defaultdict(list)})
        e['ids'].append(int(k))
        s = go_skill.get(int(k))
        if s is not None: e['skill'] = s if e['skill'] is None else min(e['skill'], s)
        for a, pts in sp.items():
            um = A2U.get(int(a))
            if not um or str(um) not in mini: continue
            for p in pts or []:
                if p and p[0] is not None and p[0] >= 0: e['sp'][um].append((round(p[0], 1), round(p[1], 1)))
    # Questie's list lacks a few kinds in a whole zone (Iron Deposit in Tanaris): CMaNGOS names the zone of a group ("Tanaris - Iron Deposit |
    # Silver Vein | Gold Vein (1) Ore 000") and says where its spots are (24 Dec)
    of = {i: n for n, e in nodes.items() for i in e['ids']}; zone = {n: u for u, n in UNAME.items()}
    gz = {i: zone.get(n.replace("\\'", "'").replace("Un'goro", "Un'Goro").split(' - ')[0]) for i, n, t in table(sql, 'spawn_group', ['Id', 'Name', 'Type']) if t == 1}
    where = {g: (m, x, y) for g, m, x, y in table(sql, 'gameobject', ['guid', 'map', 'position_x', 'position_y'])}
    holds, add = collections.defaultdict(list), collections.defaultdict(list)
    for i, o in table(sql, 'spawn_group_entry', ['Id', 'Entry']):
        if gz.get(i) and o in of: holds[i].append(of[o])
    for i, g in table(sql, 'spawn_group_spawn', ['Id', 'Guid']):
        for z in tr['zones']:
            if i in holds and g in where and z[0] == gz[i] and z[1] == where[g][0]:
                x, y = round((z[5] - where[g][2]) / (z[5] - z[4]) * 100, 1), round((z[3] - where[g][1]) / (z[3] - z[2]) * 100, 1)
                if 0 <= x <= 100 and 0 <= y <= 100:
                    for n in holds[i]: add[(n, z[0])].append((x, y))
    for (n, um), l in sorted(add.items()):
        if len(l) >= 8 and str(um) in mini and not nodes[n]['sp'].get(um): nodes[n]['sp'][um] = l; print('  + %s in %s: %d spots' % (n, UNAME[um], len(set(l))))
    out_n, Z, D = [], {}, {}
    order = sorted(nodes.items(), key=lambda kv: (kv[1]['kind'] != 'herb', kv[1]['skill'] if kv[1]['skill'] is not None else 999, kv[0]))
    for n, e in order:
        tot = sum(len(set(l)) for l in e['sp'].values())
        if not tot: continue
        it = item_of(n, e['kind'], e['skill'] is None)
        got = [gives[o] for o in e['ids'] if o in gives]
        if got and it and not any(it in g for g in got):   # two items of one name (Dark Iron Ore 11099 is an old one nobody has): the one the vein gives
            it = next((i for g in got for i in g if names.get(i) == names[it]), it)
        avg = [g[it] for g in got if it in g]
        idx = len(out_n)
        out_n.append([re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-'), n, e['kind'], e['skill'], it or 0, icon.get(it, ''), 1 if e['skill'] is None else 0, e['ids'][:6], round(sum(avg) / len(avg), 1) if avg else 1])
        for um, l in e['sp'].items():
            l = sorted(set(l))
            Z.setdefault(um, [UNAME.get(um, ''), mini[str(um)][0], {}])[2][idx] = len(l)
            D.setdefault(um, {})[idx] = [v for p in l for v in p]
    os.makedirs(OUT, exist_ok=True)
    json.dump({'n': out_n, 'z': Z, 'd': D, 'u': standing(sql, tr, out_n, Z, D)}, open(os.path.join(OUT, 'nodes.json'), 'w'), separators=(',', ':'))
    n_sp = sum(sum(c.values()) for _, _, c in Z.values())
    print('Gathering map: %d node types (%d new in Forever), %d spots in %d zones' % (len(out_n), sum(x[6] for x in out_n), n_sp, len(Z)))
    for x in out_n:
        if not x[4]: print('  no item for', x[1])


if __name__ == '__main__':
    main()
