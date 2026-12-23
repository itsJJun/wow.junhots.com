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

Run: python3 scripts/rares.py
"""
import json, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
sys.path.insert(0, os.path.join(REPO, 'scripts'))


OPEN_NOMAP = {616, 16593}   # Mount Hyjal, Zephras Isle: open world, no map yet


def main():
    q = json.load(open(os.path.join(SRC, 'level-route/qdb-28nov-questie.json')))
    NPC, ITEM = q['Npc'], q['Item']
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
    idx = json.load(open(os.path.join(PUB, 'item/data/index.json')))['i']
    drops, drops_by = {}, {}
    for iid, it in ITEM.items():
        for n in it.get('2') or []:
            drops.setdefault(int(n), []).append(int(iid)); drops_by.setdefault(int(iid), set()).add(int(n))
    out, zones, skipped, items = [], {}, [], {}
    shards = {}
    def gear(i):   # an item's scoring fields from its item page data (public/item/data/iNN.json)
        n = i % 100
        if n not in shards: shards[n] = json.load(open(os.path.join(PUB, 'item/data/i%02d.json' % n)))
        x = shards[n].get(str(i))
        if not x or x.get('c') not in (2, 4) or not x.get('inv'): return 0
        w = x.get('w') or [0, 0]
        return [x.get('st') or {}, w[0] or 0, w[1] or 0, x['inv'], x['c'], x.get('s') or 0, x.get('cm') or 0, x.get('rl') or 0]
    for k, v in NPC.items():
        if not isinstance(v, dict) or v.get('6') not in (2, 4) or not v.get('1'): continue
        # not a hunt: friendly to both sides (Wandering Swordsman), unnamed placeholders, or no level (not spawned yet)
        if v.get('13') == 'AH' or v['1'] == 'Unknown' or not v.get('4') or int(v['4']) > 63: continue   # 9999 = the data's "not set"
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
        # its own loot: green or better items that only a few monsters drop (not the world drops every mob has: Tigerseye, lockboxes,
        # recipes). No drop chances: the old Classic tables are not Forever's, so we don't guess.
        dr = [i for i in drops.get(int(k), []) if str(i) in idx and idx[str(i)][1] >= 2 and len(drops_by[i]) <= 3]
        dr.sort(key=lambda i: (-idx[str(i)][1], -idx[str(i)][3], i))
        for i in dr[:6]: items[i] = [idx[str(i)][0], idx[str(i)][1], idx[str(i)][2], idx[str(i)][9], idx[str(i)][3], gear(i)]
        out.append([int(k), v['1'], v.get('4') or 0, v.get('5') or v.get('4') or 0, v['6'], 0 if int(k) in classic else 1, um, flat, dr[:6]])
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
    res = {'r': out, 'z': zones, 'i': items, 'd': near}
    import season_items; season_items.rares(res)   # no runes of Season of Discovery
    json.dump(res, open(os.path.join(PUB, 'rares/data/rares.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('rares:', len(out), 'in', len(zones), 'zones;', sum(r[5] for r in out), 'new; not on a map:', len(skipped))


if __name__ == '__main__':
    main()
