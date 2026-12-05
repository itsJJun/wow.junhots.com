#!/usr/bin/env python3
"""Gathering map data (5 Dec, idea #1 from the wowf.io study): every herb and ore spot on WoW Forever, per zone.

  public/gathering-map/data/nodes.json
    n: [[key, name, kind ('herb'|'ore'), skill or null, item id, icon, new in Forever 0/1, object ids], ...]
    z: {uiMap: [name, continent, {node index: count}]}
    d: {uiMap: {node index: [x, y, x, y, ...]}}    (percent of the zone map, as Questie stores them)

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
    del sql
    # items: name -> id (trade goods), icons
    files = {r['ID']: r['FileName'].rsplit('.', 1)[0].lower() for r in csv.DictReader(open(os.path.join(SRC, 'farm-finder/src/ManifestInterfaceData.csv'), encoding='utf-8'))}
    icon, goods = {}, set()
    for r in csv.DictReader(open(os.path.join(SRC, 'farm-finder/src/Item.csv'), encoding='utf-8')):
        f = files.get(r['IconFileDataID'])
        if f: icon[int(r['ID'])] = f
        if r['ClassID'] == '7': goods.add(int(r['ID']))
    by_name, any_name = {}, {}
    for r in csv.DictReader(open(os.path.join(SRC, 'farm-finder/src/ItemSparse.csv'), encoding='utf-8')):
        i = int(r['ID'])
        any_name.setdefault(r['Display_lang'], i)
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
    out_n, Z, D = [], {}, {}
    order = sorted(nodes.items(), key=lambda kv: (kv[1]['kind'] != 'herb', kv[1]['skill'] if kv[1]['skill'] is not None else 999, kv[0]))
    for n, e in order:
        tot = sum(len(set(l)) for l in e['sp'].values())
        if not tot: continue
        it = item_of(n, e['kind'], e['skill'] is None)
        idx = len(out_n)
        out_n.append([re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-'), n, e['kind'], e['skill'], it or 0, icon.get(it, ''), 1 if e['skill'] is None else 0, e['ids'][:6]])
        for um, l in e['sp'].items():
            l = sorted(set(l))
            Z.setdefault(um, [UNAME.get(um, ''), mini[str(um)][0], {}])[2][idx] = len(l)
            D.setdefault(um, {})[idx] = [v for p in l for v in p]
    os.makedirs(OUT, exist_ok=True)
    json.dump({'n': out_n, 'z': Z, 'd': D}, open(os.path.join(OUT, 'nodes.json'), 'w'), separators=(',', ':'))
    n_sp = sum(sum(c.values()) for _, _, c in Z.values())
    print('Gathering map: %d node types (%d new in Forever), %d spots in %d zones' % (len(out_n), sum(x[6] for x in out_n), n_sp, len(Z)))
    for x in out_n:
        if not x[4]: print('  no item for', x[1])


if __name__ == '__main__':
    main()
