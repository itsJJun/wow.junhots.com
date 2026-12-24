#!/usr/bin/env python3
"""Quests nobody is known to give, though the game's own item table names the item that starts them (ItemSparse, StartQuestID; 23 Dec: 19 quests,
most of them new on Forever, said "Not in our data": Partially Digested Collar, which Prowlers in Shen'dralas drop).

  python3 scripts/quest_starter.py [--check]        # writes the start of those quests, and the zone in the Quests list; run after quest_pages.py and db_pages.py
  python3 scripts/quest_starter.py --table <ItemSparse.csv> <qdb.json>   # scripts/data/starters.json anew: {quest: [item, zone, map, x, y, [map pin], [flights]]}, "+": {quest: [spots]}, "-": ends

Who drops it comes from the item's own page; the spot is the middle one of the first of them that has any. Every quest an item starts also gets its
monsters as cards ("mob"), where they stand ("sp", x,y,x,y... on the map of its own step) and, when nothing here says where the item comes from but
its page does, a link there ("it": 149 Craftsman's Writs named no source).

"-": {quest: who takes it}, for quests whose end nobody lists though their own words name one person: "return it to Sergeant Maclear at Refuge Pointe"
(66 quests, most of them battleground ones; qt = from the quest's text).

data/quest-who.json, by hand, for quests whose page said "We don't know who gives it yet" though we do (24 Dec: Commander Folkar stands on our own Dungeons
page): "s" = gives, "t" = takes, each a person ("in" = the dungeon he stands in) or the quest that has the same words, and "why"."""
import csv, glob, json, math, os, re, sys
from quest_faces import face, walk
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public'); DATA = os.path.join(REPO, 'scripts/data/starters.json')
read = lambda f: json.load(open(f, encoding='utf-8'))
shards = lambda k: sorted(glob.glob(os.path.join(PUB, k + '/data/' + k[0] + '[0-9][0-9].json')))


def items(): return {i: x for f in shards('item') for i, x in read(f).items()}
def known(q): return (q.get('s') or {}).get('n') and not q['s'].get('gf')


NAME = r"((?:[A-Z][\w'’-]*)(?: (?:the |of |von )?[A-Z][\w'’-]*)*)"
ENDS = re.compile(r"(?:\b[Rr]eturn(?: it)? to|\b[Bb]ring (?:it|[^.]*?) to|\b[Ss]peak (?:to|with)|\b[Dd]eliver [^.]*? to|\b[Mm]eet|\b[Tt]ake [^.]*? (?:back )?to) " + NAME)


def ends(Q, npc, spot, zones):
    """{quest: who takes it}: the one person its words send you to at the end. A record another quest already has wins over a new one."""
    has, names, out = {}, {}, {}
    for r in Q.values():
        for w in (r.get('s') or {}, r.get('t') or {}):
            if w.get('k') == 'n' and w.get('id') and not w.get('qt'): has.setdefault(w['n'], []).append({k: v for k, v in w.items() if k not in ('in', 'cs', 'cg')})
    for i, n in npc.items(): names.setdefault(n.get('1'), []).append(i)
    for q, r in Q.items():
        t = r.get('t') or {}
        if t.get('n') and not t.get('qt') or not r.get('ot'): continue
        got = []
        for m in ENDS.finditer(r['ot']):
            w = m[1].split(); nm = next((' '.join(w[:k]) for k in range(len(w), 0, -1) if ' '.join(w[:k]) in has or len(names.get(' '.join(w[:k]), [])) == 1), '')
            if nm: got.append(nm)
        if len(set(got)) != 1: continue
        l = has.get(got[0]) or [spot(got[0], int(names[got[0]][0]))]; z = next((z for z in zones if z in r['ot']), '')   # (the zone the words name, if any)
        w = next((w for w in l if not z or not w.get('z') or w['z'] in r['ot'] or z in w['z']), None)
        if w: out[q] = {**w, 'qt': 1}
    return out


def table(sparse, qdb):
    from quest_pages import CONT, W947
    T = read(os.path.join(PUB, 'level-route/data/travel.json')); Z = read(os.path.join(PUB, 'data/npcs.json'))['z']; M = read(os.path.join(PUB, 'level-route/data/maps/mini.json'))['um']
    um = {str(z[7]): (z[0], z[6]) for z in T['zones']}
    for a, z in Z.items():
        if z[1]: um.setdefault(a, (z[1], z[0]))
    def place(m, px, py):
        c, x0, y0, x1, y1 = M[str(m)]; wx, wy = x1 - py / 100 * (x1 - x0), y1 - px / 100 * (y1 - y0); b, k = W947[c], CONT[c]
        pin = [round(100 * (b[0] + (b[7] - wy) / (b[7] - b[6]) * (b[2] - b[0])), 2), round(100 * (b[1] + (b[5] - wx) / (b[5] - b[4]) * (b[3] - b[1])), 2), c, round((k[3] - wy) / (k[3] - k[2]) * 100, 2), round((k[1] - wx) / (k[1] - k[0]) * 100, 2)]
        fly = []
        for f in 'HA':
            t = min(((math.hypot(t[1] - wx, t[2] - wy), t[3].split(',')[0]) for t in T['taxi'].values() if t[0] == c and t[4] in (f, 'N')), default=None)
            fly.append([t[1], int(round(t[0] / 50) * 50)] if t else None)
        return pin, fly
    Q, D, I, out = {i: q for f in shards('quest') for i, q in read(f).items()}, read(qdb), items(), {}
    for r in csv.DictReader(open(sparse, encoding='utf-8')):
        q = r['StartQuestID']; x = I.get(r['ID'])
        if q not in Q or known(Q[q]) or not x or x.get('sod'): continue
        s = x.get('src') or {}; at = ['', 0, 0, 0, None, None]
        for tab, key, i in [('Npc', '7', d[0]) for d in s.get('d') or []] + [('Object', '4', o[0]) for o in s.get('o') or []]:
            sp = (D[tab].get(str(i)) or {}).get(key); a, l = max(((a, [p for p in l if p[0] >= 0]) for a, l in (sp or {}).items()), key=lambda t: len(t[1]), default=('', [])) if isinstance(sp, dict) else ('', [])
            if a not in um or not l or str(um[a][0]) not in M: continue
            cx, cy = sum(p[0] for p in l) / len(l), sum(p[1] for p in l) / len(l); px, py = min(l, key=lambda p: math.hypot(p[0] - cx, p[1] - cy))[:2]
            pin, fly = place(um[a][0], px, py)
            at = [um[a][1], um[a][0], px, py, pin, fly]; break
        out[q] = [int(r['ID']), *at]
    dots = {}
    for q, r in Q.items():
        s = r.get('s') or {}; i, m = (out[q][0], out[q][2]) if q in out else (s.get('id'), s.get('um')) if s.get('k') == 'i' else (0, 0)
        if not i or not m: continue
        a = next((a for a, z in um.items() if z[0] == m), ''); l = []
        for d in ((I.get(str(i)) or {}).get('src') or {}).get('d') or []:
            sp = (D['Npc'].get(str(d[0])) or {}).get('7'); l += [tuple(p[:2]) for p in (sp.get(a) or [] if isinstance(sp, dict) else []) if p[0] >= 0]
        l = list(dict.fromkeys((round(x, 1), round(y, 1)) for x, y in l)); l = l[::max(1, -(-len(l) // 60))]
        if len(l) > 2: dots[q] = [v for p in l for v in p]
    K = read(os.path.join(PUB, 'data/npcs.json')); H = K['n']
    def spot(nm, i):
        w = {'n': nm, 'k': 'n', 'id': i, 'd': face(i), **({'h': 1} if str(i) in H else {})}; sp = D['Npc'][str(i)].get('7')
        for a, l in (sp.items() if isinstance(sp, dict) else []):
            if a in um and l and l[0][0] >= 0 and str(um[a][0]) in M:
                pt = place(um[a][0], *l[0][:2]); return {**w, 'um': um[a][0], 'x': l[0][0], 'y': l[0][1], 'z': um[a][1], 'pin': pt[0], 'fly': pt[1]}
            if a == '2597': w['z'] = 'Alterac Valley'
        return w
    return {**dict(sorted(out.items(), key=lambda t: int(t[0]))), '+': dict(sorted(dots.items(), key=lambda t: int(t[0]))), '-': dict(sorted(ends(Q, D['Npc'], spot, {z[1].replace(' City', '') for z in um.values()}).items(), key=lambda t: int(t[0])))}


def more(s, x, sp, K):
    """What the item's page adds to a quest's own item: its monsters' levels and faces, their spots, the chest it lies in, or a link to the page."""
    src, w = x.get('src') or {}, {k: v for k, v in s.items() if k not in ('mob', 'mn', 'sp', 'it')}; d = {r[1]: r for r in src.get('d') or []}
    if not any(w.get(k) for k in ('src', 'fq', 'inn')) and src.get('o'): w['inn'] = list(dict.fromkeys(r[1] for r in src['o']))[:3]
    m = [d[n] for n in w.get('src') or [] if n in d]
    if m and len(m) == len(w['src']): w['mob'] = [{'n': r[1], 'id': r[0], 'lv': r[2], 'e': r[3], 'd': face(r[0])} for r in m]
    if w.get('mob') and len(d) > len(m): w['mn'] = max(len(d), src.get('dn') or 0) - len(m)
    if sp: w['sp'] = sp
    if src and not any(w.get(k) for k in ('src', 'fq', 'inn')): w['it'] = 1
    return w


def main(write):
    P, I, bad = read(DATA), items(), []; dots, E, K = P.pop('+'), P.pop('-'), read(os.path.join(PUB, 'data/npcs.json'))['k']; ip = os.path.join(PUB, 'quest/data/index.json'); X = read(ip); from quest_flight import on_foot, put; put(E); walk(E, [])
    P = {q: [*v[:6], on_foot(v[2:5], v[6]) if v[6] else v[6]] for q, v in P.items()}   # (the flight point: on foot, not through a mountain)
    WHO, near = read(os.path.join(REPO, 'scripts/data/quest-who.json')), {}
    for f in shards('quest'):
        for q, r in read(f).items(): near[q] = r
    H = read(os.path.join(PUB, 'data/npcs.json'))['n']
    def person(w, side):
        if isinstance(w, str): return {k: v for k, v in near[w][side].items() if k != 'dg'}
        return {'n': w['n'], 'k': w.get('k', 'n'), **({'id': w['id']} if w.get('id') else {}), 'd': face(w.get('id')), **({'h': 1} if str(w.get('id')) in H else {}), 'z': w.get('in') or w.get('z') or '', **({'in': 1} if w.get('in') else {})}
    for f in shards('quest'):
        d = read(f); n = len(bad)
        for q, (i, z, um, x, y, pin, fly) in P.items():
            if q not in d or known(d[q]): continue
            t = I[str(i)]; s = t.get('src') or {}
            w = {'n': t['n'], 'k': 'i', 'id': i, 'ic': t['ic'], 'gf': 1, 'z': z, 'src': list(dict.fromkeys(r[1] for r in s.get('d') or []))[:3]}   # (gf: who from the game's files)
            if s.get('o') and not w['src']: w['inn'] = list(dict.fromkeys(r[1] for r in s['o']))[:3]
            if s.get('q'): w['fq'] = [[r[0], r[1], r[2]] for r in s['q'][:2]]
            if um: w.update(um=um, x=x, y=y, pin=pin, fly=fly)
            w = more(w, t, dots.get(q), K)
            o = [e for e in d[q].get('o') or [] if e.get('id') != i or e.get('k') != 'i']; zn = {**(d[q].get('zn') or {}), **({str(um): z} if um else {})}
            if d[q].get('s') == w and X['q'][q][2] == z and d[q].get('zn') == zn and d[q].get('o') == o: continue
            bad.append(d[q]['n']); d[q].update(s=w, o=o, zn=zn); X['q'][q][2] = z
        for q, r in d.items():
            s = r.get('s') or {}
            if s.get('k') != 'i' or q in P or str(s.get('id')) not in I: continue
            w = more(s, I[str(s['id'])], dots.get(q), K)
            if w != s: bad.append(r['n']); r['s'] = w
        for q, r in d.items():
            w = E.get(q); t = r.get('t') or {}
            if not w or q in WHO and WHO[q].get('t') or t.get('n') and not t.get('qt') or t == w: continue
            bad.append(r['n']); r['t'] = w
            if w.get('um'): r['zn'] = {**(r.get('zn') or {}), str(w['um']): w['z']}
        for q, w in WHO.items():
            for side in 'st':
                if q not in d or not w.get(side): continue
                p, r = person(w[side], side), d[q]
                if {k: v for k, v in (r.get(side) or {}).items() if k != 'dg'} == p: continue   # (dg = its door, quest_inside.py)
                bad.append(r['n']); r[side] = p
                if p.get('um'): r['zn'] = {**(r.get('zn') or {}), str(p['um']): p['z']}
                if side == 's' and p.get('z') and not X['q'][q][2]: X['q'][q][2] = p['z']
        if write and len(bad) > n: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    if write and bad: json.dump(X, open(ip, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv:
        a = sys.argv[sys.argv.index('--table') + 1:]; t = table(a[0], a[1]); open(DATA, 'w', encoding='utf-8').write('{\n' + ',\n'.join('"%s": %s' % (k, json.dumps(v, ensure_ascii=False)) for k, v in t.items()) + '\n}\n'); print(len(t) - 2, 'quests,', len(t['-']), 'ends')
    else:
        check = '--check' in sys.argv; bad = main(not check); print(', '.join(bad[:20])); print(len(bad), 'quests', 'do not say all we know of who starts or takes them' if check else 'changed')
        if check and bad: sys.exit(1)
