#!/usr/bin/env python3
"""Quest people at their real spot on the site (board 13 Dec, from the Guide thread's data fix).

The game draws a person who stands off a zone map at that map's edge, so Questie and our NPC data have them on the
beach: Sebastian Jurgens is really on an oil rig 1,533 yd out to sea south of Tanaris, not at 55.3, 95.5.
scripts/data/guide-npc-spots.json (the Guide's file: where Jun stood talking to them, in world yards) is the one
source for the Guide and the site. This moves their spot, in the zone map the site already shows them on, to that
real place: the NPC cards (public/data/npcs.json), the quest pages (giver / hand-in spot, world map pin, nearest
flight point) and the world map (public/world-map/data/world.json). A spot past the zone map's edge (x or y below 0
or above 100) is drawn at the edge with an arrow and "Out at sea" (assets/npc.js, assets/quest.js).

  python3 scripts/npc_sea_spots.py          # patch the built files in place (running it again changes nothing)

npc_data.py, quest_pages.py and world_map.py call the same functions, so a rebuild keeps the real spots; the site
check "seaspots" fails if any of the three files disagrees with the Guide's file.
"""
import glob, json, math, os

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SPOTS = os.path.join(REPO, 'scripts/data/guide-npc-spots.json')
# continent bounds (UiMapAssignment) and world map 947 placement: the same numbers as quest_pages.py
CONT = {0: [-16000, 7466.6, -19199.9, 16000], 1: [-11733.3, 12799.9, -19733.2, 17066.6]}
W947 = {0: [.5505, .0994, .8966, .8691, -16000, 6933.3, -7466.7, 8000], 1: [.0399, .0855, .4083, .9234, -12800, 12266.7, -9600, 6933.3]}
_mini = None


def mini():
    """zone map bounds from the game (UiMapAssignment): uiMap -> [continent, x0, y0, x1, y1]"""
    global _mini
    if _mini is None: _mini = json.load(open(os.path.join(PUB, 'level-route/data/maps/mini.json')))['um']
    return _mini


def spots():
    """NPC id -> the Guide's entry (name, c, wx, wy)"""
    if not os.path.exists(SPOTS): return {}
    return {v['id']: dict(v, n=k) for k, v in json.load(open(SPOTS)).items() if not k.startswith('_')}


def zone_xy(um, r):
    """the real spot as x, y % of zone map um (may be below 0 or above 100: off the map), or None"""
    b = mini().get(str(um))
    if not b or b[0] != r['c']: return None
    c, x0, y0, x1, y1 = b
    return round((y1 - r['wy']) / (y1 - y0) * 100, 1), round((x1 - r['wx']) / (x1 - x0) * 100, 1)


def pins(r):
    """world spot -> [world map 947 %, continent, continent %] (quest_pages.pins from world yards)"""
    c, wx, wy = r['c'], r['wx'], r['wy']
    b0, b1, b2, b3, b4, b5, b6, b7 = W947[c]
    k4, k5, k6, k7 = CONT[c]
    return [round(100 * (b0 + (b7 - wy) / (b7 - b6) * (b2 - b0)), 2), round(100 * (b1 + (b5 - wx) / (b5 - b4) * (b3 - b1)), 2), c,
            round((k7 - wy) / (k7 - k6) * 100, 2), round((k5 - wx) / (k5 - k4) * 100, 2)]


def fly(r, taxi):
    """nearest flight point for each faction (quest_pages.fly from world yards); taxi = travel.json 'taxi'"""
    out = []
    for f in ('H', 'A'):
        best = None
        for t in taxi.values():
            if t[0] != r['c'] or t[4] not in (f, 'N'): continue
            d = math.hypot(t[1] - r['wx'], t[2] - r['wy'])
            if best is None or d < best[1]: best = [t[3].split(',')[0], d]
        out.append([best[0], int(round(best[1] / 50.0) * 50)] if best else None)
    return out


def fix_npcs(d):
    """npcs.json {'z': {area: [name, uiMap, ...]}, 'n': {id: [name, title, fac, [[area, x, y, town], ...], disp]}}: the
    NPC's first spot moves to the real place (same zone). Returns how many moved."""
    n = 0
    for i, r in spots().items():
        e = d['n'].get(str(i))
        if not e or e[0] != r['n'] or not e[3]: continue
        s = e[3][0]
        xy = zone_xy((d['z'].get(str(s[0])) or [0, 0])[1], r)
        if xy and [s[1], s[2]] != list(xy): s[1], s[2] = xy; n += 1
    return n


def fix_quests(recs, taxi=None):
    """quest page records {id: {'s': giver, 't': hand-in, ...}}: a giver / hand-in that is one of the Guide's people
    (by NPC id and name) gets the real x, y, world map pin and nearest flight point; off the map, 'sea' = the Guide's
    words for where they stand (guide-npc-where.json, e.g. "is on an oil rig out at sea, ..."). Returns how many moved."""
    real, n = spots(), 0
    wp = os.path.join(REPO, 'scripts/data/guide-npc-where.json')
    where = {k: v['where'] for k, v in json.load(open(wp)).items() if not k.startswith('_')} if os.path.exists(wp) else {}
    for q in recs.values():
        for key in ('s', 't'):
            w = q.get(key)
            r = real.get(w.get('id')) if isinstance(w, dict) and w.get('k') == 'n' else None
            if not r or w.get('n') != r['n']: continue
            xy = zone_xy(w.get('um'), r)
            if not xy: continue
            new = {'x': xy[0], 'y': xy[1], 'pin': pins(r)}
            if where.get(r['n']) and not (0 <= xy[0] <= 100 and 0 <= xy[1] <= 100): new['sea'] = where[r['n']]   # the Guide's words
            if taxi: new['fly'] = fly(r, taxi)
            if any(w.get(k) != v for k, v in new.items()): w.update(new); n += 1
    return n


def fix_world(d):
    """world.json pins [uiMap, x, y, name, quests, faction] in d['L'][*][4]: by name (the world map has no NPC ids;
    the Guide's people have one name each). Returns how many moved."""
    by, n = {r['n']: r for r in spots().values()}, 0
    for lay in d['L']:
        for p in (lay[4] if len(lay) > 4 and isinstance(lay[4], list) else []):
            r = by.get(p[3]) if isinstance(p, list) and len(p) > 3 and isinstance(p[3], str) else None
            xy = r and zone_xy(p[0], r)
            if xy and [p[1], p[2]] != list(xy): p[1], p[2] = xy; n += 1
    return n


def main():
    taxi = None
    tp = os.path.join(os.environ.get('LR_DATA', os.path.join(REPO, 'public/level-route/data')), 'travel.json')
    if os.path.exists(tp): taxi = json.load(open(tp))['taxi']
    else: print('no travel.json: nearest flight points left as they are')
    p = os.path.join(PUB, 'data/npcs.json'); d = json.load(open(p)); k = fix_npcs(d)
    if k: json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('NPC cards: %d moved' % k)
    k = 0
    for f in sorted(glob.glob(os.path.join(PUB, 'quest/data/q[0-9][0-9].json'))):
        d = json.load(open(f)); m = fix_quests(d, taxi)
        if m: json.dump(d, open(f, 'w'), separators=(',', ':'), ensure_ascii=False); k += m
    print('quest pages: %d givers / hand-ins moved' % k)
    p = os.path.join(PUB, 'world-map/data/world.json'); d = json.load(open(p)); k = fix_world(d)
    if k: json.dump(d, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('world map: %d pins moved' % k)


if __name__ == '__main__':
    main()
