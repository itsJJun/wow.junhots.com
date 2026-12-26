#!/usr/bin/env python3
"""Rares (5 Dec, wowf.io idea #14): every rare and rare elite on WoW Forever, zone by zone, where it walks and what it drops.

  public/rares/data/rares.json
    r: [[npc id, name, min level, max level, rank (4 rare, 2 rare elite), new in Forever 0/1, uiMap, [x, y, x, y, ...],
         [item id, ...] (its own loot, best first), dungeon slug when every spot is by that dungeon's entrance, else 0], ...]
    d: {dungeon slug: [name, icon]}   (the dungeons those rares stand by; the page links to /dungeons/#slug)
    i: {item id: [name, quality, icon, slug, item level, gear]}   (so the page needs no 1.8 MB item index)
       gear = [stats, dps, speed, inventory type, class, subclass, class mask, required level] for armor and weapons, else 0:
       what "upgrade for you" needs, the same fields the item pages score (/assets/gear-score.js)
    z: {zone key: [zone name, continent (0 Kalimdor, 1 Eastern Kingdoms, 2 elsewhere), min level, max level, has a map 0/1]}
  The zone key is the uiMap when the zone has a map (/level-route/data/maps/<uiMap>.webp), else 'a' + the area id
  (Forever's new zones the game files give no map for yet: Mount Hyjal, Zephras Isle). The list still shows /way spots there.
  Dungeon rares (Blackrock Spire, Stratholme...) are left out: this page is for the open world.

Sources (WF_SRC, default /mnt/project-files):
  level-route/qdb-28nov-questie.json   Questie Forever: every NPC's rank, level, spawns; every item's NPC drops
  farm-finder/src/cdb.sql.gz            CMaNGOS classic-db (via scripts/db_cdb.py): which NPCs Classic had (the rest are new)
  public/item/data/index.json           item quality, so the best drops come first
  public/level-route/data/travel.json, public/data/npcs.json   zone (area) -> uiMap, as the Gathering map does

Run: python3 scripts/rares.py                  # everything anew
     python3 scripts/rares.py --loot [--check]  # the loot alone, from the item pages (after db_pages.py)
24 Dec: 70 rares said "No loot of its own" while the item pages named them (Mazzranache: Sleek Feathered Tunic). The list now is what the item
pages say: green or better, at most 3 monsters have it, 5 in 100 or more where the chance is known, no gear every monster of that level drops.
"""
import json, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
sys.path.insert(0, os.path.join(REPO, 'scripts'))


OPEN_NOMAP = {616, 16593}   # Mount Hyjal, Zephras Isle: open world, no map yet


def loot(res):
    """Puts every rare's own loot and the items' names in; -> the rares that had something else."""
    import season_items, world_drops
    all_, off = world_drops.rows(), season_items.ids(); X, by, bad, I = {}, {}, [], {}
    for n in range(100): X.update(json.load(open(os.path.join(PUB, 'item/data/i%02d.json' % n), encoding='utf-8')))
    for i, x in X.items():
        s = x.get('src') or {}
        if x['q'] < 2 or s.get('wd') or int(i) in all_ or int(i) in off or not s.get('d') or (s.get('dn') or 0) > 3: continue
        for m in s['d']:
            if m[7] is None or m[7] >= 5: by.setdefault(m[0], []).append(x)
    def gear(x):   # what scores it
        if x['c'] not in (2, 4) or not x.get('inv'): return 0
        w = x.get('w') or [0, 0]
        if not (x.get('st') or w[0] or w[1]): return 0   # Tidal Charm: its use alone, nothing to score
        return [x.get('st') or {}, w[0] or 0, w[1] or 0, x['inv'], x['c'], x.get('s') or 0, x.get('cm') or 0, x.get('rl') or 0]
    for r in res['r']:
        l = sorted(by.get(r[0], []), key=lambda x: (-x['q'], x['id'] < 200000, -x['il'], x['id']))[:6]   # (from 200000 on: made for Forever, so its own)
        if r[8] != [x['id'] for x in l]: bad.append(r[1]); r[8] = [x['id'] for x in l]
        for x in l: I[str(x['id'])] = [x['n'], x['q'], x['ic'], x['sl'], x['il'], gear(x)]
    if json.dumps(res['i'], sort_keys=True) != json.dumps(I, sort_keys=True): bad.append('the items'); res['i'] = I
    return bad


def sources(res, write):
    """Every piece of gear on the list names its rare in the gear file too (Gear upgrades' and Best gear's "Rare" chip, jj Gear): 121 did
    not when the list took the item pages' loot. -> 'item: rare' of the ones that were missing."""
    import best_gear, gzip, hashlib, re
    G = best_gear.gear_db(); by = {x['i']: x for x in G['items']}; Z = {v: k for k, v in G['zones'].items()}; bad = []
    at = {s['zk']: s['z'] for x in G['items'] for s in x['src'] if s['t'] == 'r'}
    for r in res['r']:
        for i in r[8]:
            g = by.get(i); zk = str(r[6])
            if not g or not res['i'][str(i)][5] or any(s['t'] == 'r' and s['id'] == r[0] for s in g['src']): continue
            bad.append('%s: %s' % (g['n'], r[1]))
            g['src'].append({'t': 'r', 'npc': r[1], 'id': r[0], 'z': at.get(zk) or int(Z[res['z'][zk][0]]), 'zk': zk, 'lv': [r[2], r[3]], **({'el': 1} if r[4] == 2 else {})})
    if write and bad:   # (as vendor_ask.py and own-weights/apply.py pack it)
        page = os.path.join(PUB, 'gear-upgrades/index.html'); s = open(page, encoding='utf-8').read(); old = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', s).group(1)
        raw = gzip.compress(json.dumps(G, separators=(',', ':')).encode(), 9, mtime=0); new = 'gear-%s.bin' % hashlib.sha1(raw).hexdigest()[:14]
        open(os.path.join(PUB, 'data', new), 'wb').write(raw); open(page, 'w', encoding='utf-8').write(s.replace(old, new)); os.remove(os.path.join(PUB, 'data', old))
        best_gear.write(G); print(old, '->', new)
    return bad


def main():
    q = json.load(open(os.path.join(SRC, 'level-route/qdb-28nov-questie.json')))
    NPC = q['Npc']
    import db_cdb
    classic = set(int(k) for k in db_cdb.load()['C'])
    tr = json.load(open(os.path.join(PUB, 'level-route/data/travel.json')))
    npcs = json.load(open(os.path.join(PUB, 'data/npcs.json')))
    mini = json.load(open(os.path.join(PUB, 'level-route/data/maps/mini.json')))['um']
    A2U, UNAME, UCONT, ULV = {}, {}, {}, {}
    for z in tr['zones']:
        A2U.setdefault(z[7], z[0]); UNAME[z[0]] = z[6]; UCONT[z[0]] = z[1]; ULV[z[0]] = (z[8], z[9])
    for a, zz in npcs['z'].items():
        if zz[1]: A2U.setdefault(int(a), zz[1]); UNAME.setdefault(zz[1], zz[0])
    # (neutral ones that drop gear of their own are a hunt: Swiftmane, Brontus and nine more were left out until 26 Dec)
    own = set()
    for n in range(100):
        for x in json.load(open(os.path.join(PUB, 'item/data/i%02d.json' % n), encoding='utf-8')).values():
            if x.get('cn') in ('Armor', 'Weapon') and x.get('q', 0) >= 2: own |= {d[0] for d in (x.get('src') or {}).get('d', []) if x['src'].get('dn') == 1}
    out, zones, skipped = [], {}, []
    for k, v in NPC.items():
        if not isinstance(v, dict) or v.get('6') not in (2, 4) or not v.get('1'): continue
        # not a hunt: friendly to both sides (Wandering Swordsman), unnamed placeholders, or no level (not spawned yet)
        if v.get('13') == 'AH' and int(k) not in own or v['1'] == 'Unknown' or not v.get('4') or int(v['4']) > 63: continue   # 9999 = the data's "not set"
        sp = v.get('7')
        if isinstance(sp, list) and v.get('9'):   # spawns given as a list: they're all in the NPC's own zone ('9')
            sp = {str(v['9']): [p for grp in sp for p in (grp if grp and isinstance(grp[0], list) else [grp])]}
        if not isinstance(sp, dict):   # no spawn at all: not in the world on Forever
            skipped.append(v['1']); continue
        best = None
        for area, pts in sp.items():
            um = A2U.get(int(area))
            key = um if um and str(um) in mini else ('a%s' % area if int(area) in OPEN_NOMAP else None)
            pts = [p for p in pts if isinstance(p, list) and len(p) == 2 and p[0] >= 0]
            if key and pts and (best is None or len(pts) > len(best[1])): best = (key, pts, int(area))
        if not best:
            skipped.append(v['1']); continue
        um, pts, area = best
        flat = []
        for x, y in pts[:60]: flat += [round(x, 1), round(y, 1)]
        out.append([int(k), v['1'], v.get('4') or 0, v.get('5') or v.get('4') or 0, v['6'], 0 if int(k) in classic else 1, um, flat, []])
        if isinstance(um, int):
            lv = ULV.get(um) or (None, None)
            if lv[0] is None:   # a city has no level range in travel.json: the rares' own levels
                lv = (min(r[2] for r in out if r[6] == um), max(r[3] for r in out if r[6] == um))
            zones[um] = [UNAME.get(um, '?'), UCONT.get(um, 0)] + list(lv) + [1]
        else:
            lo = min(r[2] for r in out if r[6] == um); hi = max(r[3] for r in out if r[6] == um)
            zones[um] = [npcs['z'][str(area)][0], 2, lo, hi, 0]
    # a rare whose every spot is by a dungeon's entrance (Boahn by Wailing Caverns, Ambassador Bloodrage by Razorfen Downs):
    # the page says so and links the dungeon. Questie gives monsters inside an instance the instance as their zone, so these
    # are outside it (the open caves and yards by the door); the ones inside have no open-world spot and are not on this page.
    dun, near = json.load(open(os.path.join(PUB, 'dungeons/data/dungeons.json')))['d'], {}
    for r in out:
        pts = list(zip(r[7][0::2], r[7][1::2])); best = None
        for d in dun:
            e = d.get('ent')
            if not e or str(e['um']) != str(r[6]): continue
            far = max(((x - e['x'] * 100) ** 2 + (y - e['y'] * 100) ** 2) ** .5 for x, y in pts)
            if far <= 4.5 and (best is None or far < best[0]): best = (far, d)
        r.append(best[1]['s'] if best else 0)
        if best: near[best[1]['s']] = [best[1]['n'], best[1]['ic']]
    out.sort(key=lambda r: (r[2], r[1]))
    os.makedirs(os.path.join(PUB, 'rares/data'), exist_ok=True)
    res = {'r': out, 'z': zones, 'i': {}, 'd': near}; loot(res)
    json.dump(res, open(os.path.join(PUB, 'rares/data/rares.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('rares:', len(out), 'in', len(zones), 'zones;', sum(r[5] for r in out), 'new; not on a map:', len(skipped))


if __name__ == '__main__':
    if '--loot' in sys.argv:
        f = os.path.join(PUB, 'rares/data/rares.json'); d = json.load(open(f, encoding='utf-8')); bad = loot(d); check = '--check' in sys.argv
        if bad and not check: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
        gear = sources(d, not check)
        if gear: print(len(gear), 'pieces of gear', 'did not name their rare in the gear file:' if not check else 'do not name their rare in the gear file:', ', '.join(gear[:6])); bad += gear if check else []
        print(', '.join(bad[:12])); print(len(bad), 'rares have other loot than the item pages say' if check else 'rares changed'); sys.exit(1 if bad and check else 0)
    main()
