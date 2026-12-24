#!/usr/bin/env python3
"""A quest step to collect something names the monsters that fit the quest (23 Dec: A New Plague, level 9, sent you to level 17-19 murlocs in Silverpine
Forest, though its own words say Tirisfal Glades; Ice Cold Milk "from Foreman Silixiz, 9 kills", though every innkeeper sells it).

  python3 scripts/quest_drops.py [--check]                       # after quest_pages.py and db_pages.py; quest_item_source.py after it
  python3 scripts/quest_drops.py --table <qdb.json> <db_cdb cache>   # scripts/data/quest-drops.json anew, from quest files this script hasn't changed yet: {quest: {item: {src, sp, ctr, pin, fly}}}

quest_pages.py lists the highest chance first, whatever the monster's level. Here, in this order:
  1. sold by two vendors or more (and no herb or ore): the vendors of its side, those in the quest's own zones first (a quest of both sides: the link)
  2. skinned, fished, a potion or food, dropped by 40 kinds of monsters (a quest item: rarely) or by none in 100 kills, and none of them near: no list, the step links to "Where to get it"
  3. monsters of the quest's level (up to 3 above it, no town's people; elites on a quest for one last) that drop it at least a sixth as often as the
     best one; those in the zones the quest names, starts or ends in come first, then many before few. None: the step stays as it is.
A step then names the best thing first (first_things): what lies on the ground before a monster that stands elsewhere, and of monsters with the
same chance those of the quest's level before higher ones.
A step whose spots are the Level route's own keeps them. Dungeon, raid and battleground quests stay as they are."""
import glob, json, math, os, sys
from quest_faces import face, walk
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public'); DATA = os.path.join(REPO, 'scripts/data/quest-drops.json')
read = lambda f: json.load(open(f, encoding='utf-8'))
shards = lambda k: sorted(glob.glob(os.path.join(PUB, k + '/data/' + k[0] + '[0-9][0-9].json')))


def table(qdb, cache):
    from quest_pages import CONT, W947
    D, C = read(qdb), read(cache); QN, QI = D['Npc'], D['Item']
    I = {i: x for f in shards('item') for i, x in read(f).items()}; NP = read(os.path.join(PUB, 'data/npcs.json'))
    T = read(os.path.join(PUB, 'level-route/data/travel.json')); M = read(os.path.join(PUB, 'level-route/data/maps/mini.json'))['um']; RM = read(os.path.join(PUB, 'level-route/data/route-meta.json'))['quests']
    um = {str(z[7]): (z[0], z[6]) for z in T['zones']}
    for a, z in NP['z'].items():
        if z[1]: um.setdefault(a, (z[1], z[0]))
    um = {a: z for a, z in um.items() if str(z[0]) in M}; names = {n: m for m, n in um.values()}

    def spots(i):
        sp = (QN.get(str(i)) or {}).get('7'); out = {}
        for a, l in (sp.items() if isinstance(sp, dict) else []):
            l = [(round(p[0], 1), round(p[1], 1)) for p in l if p and p[0] is not None and p[0] >= 0]
            if a in um and l: out.setdefault(um[a], []).extend(l)
        return out

    def level(i):
        q, c = QN.get(str(i)) or {}, C['C'].get(str(i)); return (q.get('4') or (c and c[2]) or 0, q.get('5') or (c and c[3]) or 0, ((c and c[4]) or q.get('6') or 0) in (1, 2, 3))

    def spot(m, x, y):
        c, x0, y0, x1, y1 = M[str(m)]; wx, wy = x1 - y / 100 * (x1 - x0), y1 - x / 100 * (y1 - y0); b, k = W947[c], CONT[c]
        pin = [round(100 * (b[0] + (b[7] - wy) / (b[7] - b[6]) * (b[2] - b[0])), 2), round(100 * (b[1] + (b[5] - wx) / (b[5] - b[4]) * (b[3] - b[1])), 2), c, round((k[3] - wy) / (k[3] - k[2]) * 100, 2), round((k[1] - wx) / (k[1] - k[0]) * 100, 2)]
        fly = []
        for f in 'HA':
            t = min(((math.hypot(t[1] - wx, t[2] - wy), t[3].split(',')[0]) for t in T['taxi'].values() if t[0] == c and t[4] in (f, 'N')), default=None)
            fly.append([t[1], int(round(t[0] / 50) * 50)] if t else None)
        return pin, fly

    def lay(who, home):
        """The spots of these people, the quest's own zones first: what a step's map needs."""
        z = {}
        for i in who:
            for k, l in spots(i).items(): z.setdefault(k, []).extend(l)
        o = {'sp': [], 'zn': {}}
        for (m, n), l in sorted(z.items(), key=lambda t: (t[0][0] not in home, -len(t[1])))[:4]:
            l = l[::max(1, -(-len(l) // 160))]; o['sp'].append([m, [v for p in l for v in p], spot(m, *l[0])[0]]); o['zn'][str(m)] = n
        if o['sp']:
            m, l = o['sp'][0][:2]; cx, cy = sorted(l[0::2])[len(l) // 4], sorted(l[1::2])[len(l) // 4]; pin, fly = spot(m, cx, cy); o.update(ctr=[m, cx, cy], pin=pin, fly=fly)
        return o

    out, why = {}, {'sold': 0, 'a link': 0, 'monsters': 0}
    for f in shards('quest'):
        for q, r in read(f).items():
            if r.get('dn') or (r.get('ty') or '') in ('Raid', 'Dungeon', 'PvP'): continue
            if q == '8762': continue   # (Pouch of Reindeer Dust: no list of drops we have is right)
            lvl = r.get('lv') or 60; tx = r.get('ot') or ''; home = {w.get('um') for w in (r.get('s') or {}, r.get('t') or {}) if w.get('um')}; said = {m for n, m in names.items() if n.replace('The ', '') in tx}
            near = said | home; route = {o[0] for o in ((RM.get(q) or [None] * 9)[8] or [])}
            for o in r.get('o') or []:
                S = o.get('src') or []
                if o.get('k') != 'i' or not S or o.get('g') or not any(not s.get('o') and not s.get('v') for s in S): continue
                x = (I.get(str(o['id'])) or {}).get('src') or {}; new = None; zone = o['sp'][0][0] if o.get('sp') and o['sp'][0][0] else 0; own = o['n'] in route and zone
                S2, N2 = ({zone}, {zone}) if own else (said, near); name = lambda w: (QN.get(str(w)) or {}).get('1') or (C['C'].get(str(w)) or [''])[0]
                c = {}
                for kind, w, p, mn, mx, qo in C['L'].get(str(o['id']), []):
                    if kind == 'n': c[int(w)] = [p, (mn + mx) / 2, qo]
                for w in (QI.get(str(o['id'])) or {}).get('2') or []: c.setdefault(int(w), [None, 1, 0])
                top = max([p[0] or 0 for p in c.values()] or [0]); L, more = [], []
                for w, (p, a, qo) in c.items():
                    lo, hi, el = level(w); z = {m: len(l) for (m, _), l in spots(w).items()}; fr = (QN.get(str(w)) or {}).get('13') or ''
                    if fr == 'AH' and (C['C'].get(str(w)) or [0] * 6)[5] in (7, 15, 32, 189, 1094, 1630): fr = ''   # (a beast that leaves you alone)
                    if not hi or hi > lvl + 6 or (p * 6 < top if p is not None else top) or fr and (not o.get('qi') or (r.get('f') or 'AH') in fr): continue
                    p2 = p if p is not None else 1   # (a chance counts less where only one or two of them stand)
                    (L if z and hi <= lvl + 3 and (r.get('e') or not el) else more).append((not set(z) & S2, not set(z) & N2, -p2 * min(1, max(z.values() or [0]) / 8), abs(lvl - hi), w, p, a, qo))
                L.sort(); more.sort(); near1 = bool(L) and not L[0][1]
                bad = [s for s in S[:3] if not s.get('o') and not s.get('v') and s['id'] not in [t[4] for t in L] and not (own and not s.get('e') and not spots(s['id']) and 0 < level(s['id'])[1] <= lvl + 3)]; lost = said and not own and zone and zone not in said and L and not L[0][0]
                if not bad and not lost: continue
                best1 = max([t[5] if t[5] is not None else 9 for t in L + more] or [0])
                if x.get('vn', 0) >= 2 and not o.get('qi') and not own and not (near1 and -L[0][2] >= 50):
                    side = r.get('f') if r.get('f') in ('H', 'A') else ''; v = sorted((w for w in x['v'] if not side or side in (w[5] or side)), key=lambda w: (not {m for m, _ in spots(w[0])} & near, w[5] != side))[:3]
                    if not side: new = {'src': [], 'sp': []}   # (both sides: the item's page lists yours first)
                    elif v: new = {'src': [{'n': w[1], 'id': w[0], 'v': 1, 'd': face(w[0]), **({'h': 1} if str(w[0]) in NP['n'] else {})} for w in v], 'vn': x['vn'], **lay([w[0] for w in v], near)}; why['sold'] += 1
                elif not o.get('qi') and not own and (not near1 and (x.get('sk') or x.get('f') or (I.get(str(o['id'])) or {}).get('c') == 0 or len(c) >= 40 and ((I.get(str(o['id'])) or {}).get('c') != 12 or best1 < 10)) or L and best1 < 1):
                    new = {'src': [], 'sp': []}; why['a link'] += 1
                elif L:
                    best = ([t for t in L if t[:2] == L[0][:2]] + [t for t in L if t[:2] != L[0][:2]] + more)[:6]; src = []
                    for t in best:
                        lo, hi, el = level(t[4]); s = {'n': name(t[4]), 'id': t[4], 'lv': '%d' % lo if lo == hi else '%d-%d' % (lo, hi), 'e': int(el), 'd': face(t[4])}
                        if t[5] is not None: s.update(p=t[5], a=t[6], qo=t[7])
                        if str(t[4]) in NP['n']: s['h'] = 1
                        src.append(s)
                    new = {'src': src + [s for s in S if s.get('o')], **lay([t[4] for t in best if t in L], N2)}; why['monsters'] += 1
                if not new or [s['id'] for s in new['src'][:3]] == [s.get('id') for s in S[:3]]: continue
                if own: new = {k: v for k, v in new.items() if k in ('src', 'vn')}
                out.setdefault(q, {})[str(o['id'])] = new
    print(why); return dict(sorted(out.items(), key=lambda t: int(t[0])))


# read by hand: these stand on the ground and the drop lists don't know it. {quest: {item: step}}, spots from Questie
BY_HAND = {'410': {'3080': {'src': [{'n': 'Crate of Candles', 'id': 1586, 'o': 1, 'p': 100, 'a': 1.0, 'qo': 1}], 'sp': [[1420, [68.2, 42.0], [73.06, 24.58, 0, 45.59, 20.86]]], 'ctr': [1420, 68.2, 42.0],
                            'pin': [73.06, 24.58, 0, 45.59, 20.86], 'fly': [['Undercity', 1050], ['Chillwind Camp', 2150]], 'zn': {'1420': 'Tirisfal Glades'}}},   # The Dormant Shade, level 10, sent you to level 42 gorillas in Stranglethorn Vale
           '4295': {'11325': {'src': [{'n': 'Dark Iron Ale Mug', 'id': 165738, 'o': 1, 'p': 100, 'a': 1.0, 'qo': 0}], 'sp': [[0, [], 1585]]}}}   # Rocknot's Ale: the mugs stand in the Grim Guzzler; an innkeeper of Darkshire was named

# people who hand it to you: friendly to the quest's side, with something to say (Questie's flags), read by hand (23 Dec: "Jaina's Autograph from Lady Jaina Proudmoore, Elite 63")
GIVES = {6241, 3649, 1496, 251001, 10666, 15609, 15610, 15611, 2670, 3057, 3189, 6929, 11814, 6741, 6746, 12724, 7775, 11317, 4968, 6740, 6826, 5111, 6735}


def faced(t):
    """the table with everybody's own picture (its first copy had the person's number there, 24 Dec)"""
    walk(t, []); return t


def first_things(r, o, src, I):
    """The sources of a step, the best thing first (23 Dec: Un'Goro's yellow power crystals "from Mor'vek", level 60, while they lie all over the crater)."""
    x = (I.get(str(o.get('id'))) or {}).get('src') or {}; ob = [s for s in src if s.get('o') and (s.get('p') or 0) >= 90]; mob = [s for s in src if not s.get('o') and not s.get('v')]
    best = max([s.get('p') or 0 for s in mob] or [0]); y = I.get(str(o.get('id'))) or {}
    if y.get('c') == 7 and src and (x.get('sk') or x.get('dn', 0) >= 200) and not any(s.get('v') or (s.get('p') or 0) >= 20 for s in src) and y.get('s') != 9: return []   # (cloth and leather "from Tattered Chest": the link tells who drops it, or who to skin)
    if y.get('c') == 7 and y.get('s') == 9 and mob and not best and any(s.get('o') and s['n'] == o['n'] for s in src): return sorted(src, key=lambda s: s['n'] != o['n'])
    if mob and best:
        if best < .3 and (x.get('c') or x.get('v')) or best < 3 and x.get('vn', 0) >= 2 and all(s in mob for s in src): return []   # (crafted or sold, and as good as never dropped: "0% drop, about 20,000 kills" for four Bolts of Runecloth)
        box = [a for a in x.get('o') or [] if (a[3] or 0) >= 5 and a[3] >= 3 * best]   # (a chest or a pile that gives it far more often: Scarab Coffers, Jinxed Hoodoo Piles)
        for c in x.get('ct') or []:
            if (c[4] or 0) >= 3 * best: box += [a[:3] + [c[4]] for a in ((I.get(str(c[0])) or {}).get('src') or {}).get('o') or [] if (a[3] or 0) >= 90 and c[4] >= 5]
        have = {s['n'] for s in src if s.get('o')}; new = []
        for a in box:
            if a[1] not in have and a[1] not in ('Alterac Granite',): have.add(a[1]); new.append({'n': a[1], 'id': a[0], 'o': 1, 'p': a[3], 'a': 1.0, 'qo': 0})
        if new: return new + src
    if ob and mob:
        ground = {a[2] for a in x.get('o') or [] if (a[3] or 0) >= 90}; stand = {a[0]: a[4] for a in x.get('d') or []}
        if stand.get(mob[0]['id'], '') not in ground: return [s for s in src if s not in mob or stand.get(s['id']) in ground and not s.get('e')] if stand.get(mob[0]['id']) else [s for s in src if s not in mob]
    if len(mob) > 1 and not r.get('dn') and (r.get('lv') or 0) >= max(2, r.get('rl') or 0):
        top = lambda s: int((str(s.get('lv') or '') or '0').split('-')[-1] or 0); over = lambda s: max(0, top(s) - r['lv']); sell = {a[0] for a in x.get('v') or []}; a = [s for s in mob if s.get('p') == mob[0].get('p')]
        if over(mob[0]) >= 3 and all(map(top, a)) and mob[0]['id'] not in sell:
            best = sorted(a, key=lambda s: (bool(s.get('e')) and not r.get('e'), over(s)))
            if over(best[0]) < over(mob[0]): return best + [s for s in src if s not in a]
    return src


def main(write):
    from quest_tips import step_tips
    from quest_flight import put
    P, bad = put(faced(read(DATA))), []; put(BY_HAND); I = {i: x for f in shards('item') for i, x in read(f).items()}
    R = {f: read(f) for f in shards('quest')}; dirty = set()
    for f, d in R.items():
        n = len(bad)
        for q, r in d.items():
            for o in r.get('o') or []:
                if o.get('k') != 'i' or o.get('gv'): continue   # (gv: the quest gives it, quest_given.py)
                w = dict(BY_HAND.get(q, {}).get(str(o.get('id'))) or (P.get(q) or {}).get(str(o.get('id'))) or {})
                was = w.get('src', o.get('src') or []); w['src'] = first_things(r, o, was, I)
                if not w['src'] and was: w = {'src': [], 'sp': []}
                y = I.get(str(o.get('id'))) or {}; sell = {a[0] for a in (y.get('src') or {}).get('v') or []} | ({t.get('id') for t in w['src'] if not t.get('o')} if o.get('id') == 3372 else set())   # (100 people sell Leaded Vials, the item keeps 20)
                if any(not t.get('v') and not t.get('p') and t.get('id') in sell for t in w['src']): w['src'] = [dict(t, v=1) if not t.get('p') and t.get('id') in sell else t for t in w['src']]
                if any(t.get('id') in GIVES and not t.get('o') and not t.get('p') and not t.get('g') for t in w['src']): w['src'] = [dict(t, g=1) if t.get('id') in GIVES and not t.get('o') else t for t in w['src']]
                if y.get('c') == 7 and y.get('s') in (7, 9) and w['src'] and w['src'][0].get('o') and w['src'][0]['n'] == o['n'] and not o.get('g'): w['g'] = 'herb' if y['s'] == 9 else 'ore'
                if w['src'] == (o.get('src') or []) and len(w) == 1: continue
                if not w or all(o.get(k) == v for k, v in w.items() if k != 'zn'): continue
                bad.append(r['n'] + ': ' + o['n'])
                if 'sp' in w:
                    for k in ('ctr', 'pin', 'fly'): o.pop(k, None)
                    r['zn'] = {**(r.get('zn') or {}), **w.get('zn', {})}
                o.update({k: v for k, v in w.items() if k != 'zn'})
            if r.get('o'):   # what the page says about these monsters ("level 12-20, 3 above this quest")
                old = r.get('tp') or []; new = [t for t in old if t['k'] not in ('hi', 'bd')] + step_tips(r)
                if sorted(map(json.dumps, old)) != sorted(map(json.dumps, new)):
                    bad.append(r['n'] + ': its tips'); r['tp'] = new
                    if not new: del r['tp']
        if len(bad) > n: dirty.add(f)
    # "Same monsters as ...": only while both quests still name one of them (23 Dec: two quests to buy a drink from the same innkeepers)
    Q = {q: r for d in R.values() for q, r in d.items()}
    def hunted(r): return {(bool(x.get('o')), x.get('n')) for o in r.get('o') or [] for x in [o] * (o['k'] == 'k') + [t for t in o.get('src') or [] if not t.get('v') and not t.get('g')]}
    for f, d in R.items():
        for q, r in d.items():
            for t in [t for t in r.get('tp') or [] if t['k'] == 'tg']:
                keep = [p for p in t['q'] if str(p[0]) in Q and hunted(r) & hunted(Q[str(p[0])])]
                if keep == t['q']: continue
                bad.append(r['n'] + ': same monsters'); dirty.add(f); t['q'] = keep
                if not keep: r['tp'].remove(t)
                if not r['tp']: del r['tp']
    if write:
        for f in dirty: json.dump(R[f], open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv:
        a = sys.argv[sys.argv.index('--table') + 1:]; t = table(a[0], a[1]); open(DATA, 'w', encoding='utf-8').write('{\n' + ',\n'.join('"%s": %s' % (k, json.dumps(v, separators=(',', ':'), ensure_ascii=False)) for k, v in t.items()) + '\n}\n'); print(len(t), 'quests')
    else:
        check = '--check' in sys.argv; bad = main(not check); print('; '.join(bad[:12])); print(len(bad), 'steps', 'name monsters or sellers that don\'t fit the quest' if check else 'changed')
        if check and bad: sys.exit(1)
