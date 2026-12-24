#!/usr/bin/env python3
"""Quest pages: people and things that stand in both sides' lands (24 Dec: the presents of Winter Veil lie in Ironforge AND Orgrimmar, the page sent the Horde to
Ironforge; the Darkmoon Faire's people "in Elwynn Forest" while the fair is in Mulgore).

  PROJECT_FILES=... python3 scripts/quest_lands.py     # writes `os` on q.s and q.t: the place in the Horde's land; the page's own place is the Alliance's
  python3 scripts/quest_lands.py --check               # quests for both sides whose giver or taker is one of ours in both lands but has only one place

The page (quest.js `land`) shows your side's place, both without a character, and for the fair the one where it is now or next. Needs QuestieDB's spots
(level-route/qdb-*.json), as quest_sides.py does. Run after it; quest_flight.py puts the way on foot in, then quest_inside.py (the zone
in the Quests list) and quest_chain.py, because the Alliance's place is the page's own now."""
import glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from quest_sides import HOME, OUT, REPO
FIRST = {'A': ['Stormwind City', 'Elwynn Forest', 'Ironforge'], 'H': ['Orgrimmar', 'Durotar', 'Mulgore']}
rd = lambda *p: json.load(open(os.path.join(*p), encoding='utf-8'))
files = lambda: sorted(glob.glob(os.path.join(OUT, 'q[0-9][0-9].json')))
DATA = os.path.join(HERE, 'data', 'quest-lands.json')   # {"n14828": {"A": [uiMap, x, y, zone], "H": [...]}}: everybody with a place in both


def main():
    import npc_sea_spots as SEA
    src = os.environ.get('PROJECT_FILES', '/mnt/project-files')
    QD = rd(sorted(glob.glob(os.path.join(src, 'level-route/qdb-*questie.json')))[-1]); TR = rd(REPO, 'public/level-route/data/travel.json')
    NP = rd(REPO, 'public/data/npcs.json'); um, name = {}, {}
    for z in TR['zones']: um.setdefault(str(z[7]), z[0]); name[z[0]] = z[6]
    for a, z in NP['z'].items():
        if z[1]: um.setdefault(str(a), z[1]); name.setdefault(z[1], z[0])

    def place(p):
        b = SEA.mini().get(str(p[0])); w = {'um': p[0], 'x': p[1], 'y': p[2], 'z': p[3]}
        if b:
            c, x0, y0, x1, y1 = b; r = {'c': c, 'wx': x1 - p[2] / 100 * (x1 - x0), 'wy': y1 - p[1] / 100 * (y1 - y0)}
            w['pin'], w['fly'] = SEA.pins(r), SEA.fly(r, TR['taxi'])
        return w

    data, n = {}, 0
    for f in files():
        d, c = rd(f), 0
        for q in d.values():
            for e in 'st':
                w = q.get(e) or {}
                if q.get('f') or w.get('k') not in ('n', 'o') or not w.get('um') or not w.get('id'): continue
                sp = (QD['Npc' if w['k'] == 'n' else 'Object'].get(str(w['id'])) or {}).get('7' if w['k'] == 'n' else '4') or {}
                if isinstance(sp, list): sp = {str(j + 1): v for j, v in enumerate(sp) if v}
                at = {}
                for a, l in sp.items():
                    xy = next((p for p in l if p and p[0] is not None and p[0] >= 0), None); z = name.get(um.get(str(a)))
                    if xy and z: at[z] = [um[str(a)], round(xy[0], 1), round(xy[1], 1), z]
                own = {s: sorted((z for z in at if z in HOME[s]), key=lambda z: (FIRST[s] + [z]).index(z)) for s in 'AH'}
                if not own['A'] or not own['H']: continue
                two = {s: at[own[s][0]] for s in 'AH'}; data[w['k'] + str(w['id'])] = two; A, H = place(two['A']), place(two['H'])
                w.update(A); w['os'] = H; c += 1
        if c: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False); n += c
    json.dump(dict(sorted(data.items())), open(DATA, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    import quest_flight, quest_inside; quest_flight.main(); quest_inside.main(True)   # (then quest_chain.py)
    print(n, 'places,', len(data), 'people and things in both lands')


def check():
    T, bad = rd(DATA), []
    for f in files():
        for i, q in rd(f).items():
            for e in 'st':
                w = q.get(e) or {}; t = T.get(str(w.get('k')) + str(w.get('id')))
                if t and not q.get('f') and ([w.get('um'), w.get('x'), w.get('y'), w.get('z')] != t['A'] or [(w.get('os') or {}).get(k) for k in ('um', 'x', 'y', 'z')] != t['H']):
                    bad.append('quest %s %s, %s: %s' % (i, q['n'], w['n'], w.get('z')))
    return bad


if __name__ == '__main__':
    if '--check' not in sys.argv: main(); sys.exit()
    b = check(); print('\n'.join(b[:8] + ['%d givers or takers without their place in the other side\'s land' % len(b)])); sys.exit(1 if b else 0)
