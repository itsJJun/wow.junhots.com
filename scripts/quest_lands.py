#!/usr/bin/env python3
"""Quest pages: people and things that stand in both sides' lands (24 Dec: the presents of Winter Veil lie in Ironforge AND Orgrimmar, the page sent the Horde to
Ironforge; the Darkmoon Faire's people "in Elwynn Forest" while the fair is in Mulgore).

  PROJECT_FILES=... python3 scripts/quest_lands.py     # writes `os` on q.s and q.t: the place in the Horde's land; the page's own place is the Alliance's
  python3 scripts/quest_lands.py --check               # quests for both sides whose giver or taker is one of ours in both lands but has only one place

`al` = the other capitals the same person stands in ("Also in Thunder Bluff and Undercity"): the battleground officers were shown at one battleground's gate,
in Alterac or the Barrens, on 64 quests, and nobody was told that one stands in every capital. They are shown in Stormwind and Orgrimmar now.

The same for quests that somebody else gives in each land (24 Dec: "The Islander", for warriors of both sides, sent everybody to Torm Ragetotem in Thunder Bluff; the books
of the Dire Maul library sent the Alliance to Owen Thadd in Undercity): `os` then also has the Horde's person, and `al` = [[id, name, zone, 1 = the site has a card of them]...], the other people
of that side who give it ("Also Bink in Ironforge"). QuestieDB's givers (field 2) and takers (field 3) of a quest, whose side its people list says (field 13).

The page (quest.js `land`) shows your side's place, both without a character, and for the fair the one where it is now or next. Needs QuestieDB's spots
(level-route/qdb-*.json), as quest_sides.py does. Run after it; quest_flight.py puts the way on foot in, then quest_inside.py (the zone
in the Quests list) and quest_chain.py, because the Alliance's place is the page's own now."""
import glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from quest_sides import HOME, OUT, REPO
from quest_faces import face
FIRST = {'A': ['Stormwind City', 'Elwynn Forest', 'Ironforge'], 'H': ['Orgrimmar', 'Durotar', 'Mulgore']}
CAP = {'A': ['Stormwind City', 'Ironforge', 'Darnassus'], 'H': ['Orgrimmar', 'Thunder Bluff', 'Undercity']}
TOWN = {15350, 15351, 16817}   # shown in the first capital: the battleground officers, the Festival Loremaster (he stood in "Teldrassil", which is Darnassus)
ONE = {8870, 8871, 8872, 8873, 8874, 8875}   # "The Lunar Festival": one quest for each city
# seen in the game: who should give it doesn't, and what to take instead (`ig` on the quest). {quest: [who and where, the same quest: id, name, slug, who and where, day]}
SEEN = {'8419': ['Zevrost in Orgrimmar', 8420, 'Hot and Itchy', 'hot-and-itchy', 'Impsy in Felwood', 'December 3']}   # (check-route-bugs.py keeps it off the routes)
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

    WHO = rd(HERE, 'data', 'quest-who.json')   # (known by hand)

    def spots(w):
        sp = (QD['Npc' if w['k'] == 'n' else 'Object'].get(str(w['id'])) or {}).get('7' if w['k'] == 'n' else '4') or {}; at = {}
        if isinstance(sp, list): sp = {str(j + 1): v for j, v in enumerate(sp) if v}
        for a, l in sp.items():
            xy = next((p for p in l if p and p[0] is not None and p[0] >= 0), None); z = name.get(um.get(str(a)))
            if xy and z: at[z] = [um[str(a)], round(xy[0], 1), round(xy[1], 1), z]
        return at

    def people(i, e, w, f):
        """who gives or takes quest i on each side: {'A': [[id, name, place]...], 'H': ...}, the first city's first"""
        l = QD['Quest'].get(i, {}).get('2' if e == 's' else '3') or []; l = (l.get('1') if isinstance(l, dict) else l and l[0]) or []; out = {'A': [], 'H': []}
        if e in WHO.get(i, {}) or w['k'] != 'n' or w['id'] not in l or len(l) < 2: return out
        for j in l:
            x = QD['Npc'].get(str(j)) or {}; at = spots({'k': 'n', 'id': j}); s = x.get('13')
            if s != f and (f or s not in ('A', 'H')): continue   # ("both sides" there is often wrong: Rau Cliffrunner of the Horde, for an Alliance quest)
            z = next((z for z in CAP[s] if z in at), next((z for z in at if z not in HOME['H' if s == 'A' else 'A']), None))
            if z and not any(o[1] == x['1'] for o in out[s]): out[s].append([j, x['1'], at[z]])
        for s in out: out[s].sort(key=lambda o: (FIRST[s][:1] + CAP[s] + [o[2][3]]).index(o[2][3]))
        return out
    human = lambda o: {'n': o[1], 'id': o[0], 'd': face(o[0]), **({'h': 1} if str(o[0]) in NP['n'] else {})}
    others = lambda l, w: [v for v in {o[2]: o for o in reversed(rest(l, w))}.values()][::-1]   # (one for each city)
    rest = lambda l, w: [[o[0], o[1], o[2][3]] + [1] * (str(o[0]) in NP['n']) for o in l if o[1] != w['n'] and o[2][3] != w['z']]

    data, n = {}, 0
    for f in files():
        d, c = rd(f), 0
        for i, q in d.items():
            if SEEN.get(i) != q.get('ig'): c += 1; q.pop('ig', None); q.update({'ig': SEEN[i]} if i in SEEN else {})
            for e in 'st':
                w = q.get(e) or {}
                if w.get('k') not in ('n', 'o') or not w.get('um') or not w.get('id'): continue
                at = spots(w)
                own = {s: sorted((z for z in at if z in HOME[s]), key=lambda z: (FIRST[s] + [z]).index(z)) for s in 'AH'}
                caps = {s: [z for z in CAP[s] if z in at] for s in 'AH'}; mine = q.get('f') or ('' if caps['A'] and caps['H'] else 'A' if caps['A'] else 'H')
                for o in (w, w.get('os') or {}): c += 1 if o.pop('al', None) else 0
                P = people(i, e, w, q.get('f'))
                if not q.get('f') and P['A'] and P['H']:   # (one person for each side)
                    A, H = P['A'][0], P['H'][0]; data['q%s%s' % (i, e)] = {'A': A[2], 'H': H[2]}
                    w.pop('h', None); w.update(place(A[2]), **human(A)); w['os'] = {**place(H[2]), **human(H)}; c += 1
                    for s, o in (('A', w), ('H', w['os'])):
                        l = others(P[s], o) or [z for z in CAP[s] if z in spots({'k': 'n', 'id': o['id']}) and z != o['z'] and o['z'] in CAP[s]]
                        if l: o['al'] = l
                    continue
                back = next((o for o in P.get(q.get('f'), []) if e == 's' and o[0] == (q.get('t') or {}).get('id') != w['id']), None)
                if back: w.pop('h', None); w.update(place(back[2]), **human(back)); c += 1   # (who takes it gives it too: the Commendation Signets sent you from Orgrimmar to Undercity)
                if q.get('f') and w['id'] not in TOWN and others(P[q['f']], w): w['al'] = others(P[q['f']], w); c += 1; continue
                if mine and w['id'] in TOWN and caps[mine] and w['z'] not in caps[mine]: w.update(place(at[caps[mine][0]])); c += 1
                if mine and int(i) not in ONE and w['z'] in CAP[mine] and len(caps[mine]) > 1: w['al'] = [z for z in caps[mine] if z != w['z']]; c += 1
                if q.get('f') or not own['A'] or not own['H']: continue
                two = {s: at[own[s][0]] for s in 'AH'}; data[w['k'] + str(w['id'])] = two; A, H = place(two['A']), place(two['H'])
                w.update(A); w['os'] = H; c += 1
                for o, s in ((w, 'A'), (H, 'H')):
                    if o['z'] in caps[s] and len(caps[s]) > 1: o['al'] = [z for z in caps[s] if z != o['z']]
        if c: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False); n += c
    json.dump(dict(sorted(data.items())), open(DATA, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    import quest_flight, quest_inside; quest_flight.main(); quest_inside.main(True)   # (then quest_chain.py)
    print(n, 'places,', len(data), 'people and things in both lands')


def check():
    T, bad = rd(DATA), []
    for f in files():
        for i, q in rd(f).items():
            if SEEN.get(i) != q.get('ig'): bad.append('quest %s: not given in the game, the page does not say so' % i)
            for e in 'st':
                w = q.get(e) or {}; t = T.get('q%s%s' % (i, e)) or T.get(str(w.get('k')) + str(w.get('id')))
                two = (w.get('os') or {}).get('n') or ''; a = str(w.get('n')).split(' ')[0] + ' '   # (both names in the title without a character, as quest.js names(): two lines hold 36 letters)
                if two and len(w['n'] + ' or ' + (two[len(a):] if two.startswith(a) else two)) > 36: bad.append('quest %s: "%s or %s" is too long for a title' % (i, w['n'], two))
                if t and not q.get('f') and ([w.get('um'), w.get('x'), w.get('y'), w.get('z')] != t['A'] or [(w.get('os') or {}).get(k) for k in ('um', 'x', 'y', 'z')] != t['H']):
                    bad.append('quest %s %s, %s: %s' % (i, q['n'], w['n'], w.get('z')))
    return bad


if __name__ == '__main__':
    if '--check' not in sys.argv: main(); sys.exit()
    b = check(); print('\n'.join(b[:8] + ['%d givers or takers without their place in the other side\'s land' % len(b)])); sys.exit(1 if b else 0)
