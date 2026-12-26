#!/usr/bin/env python3
"""Dungeon Set 2 as Forever sells it (26 Dec). Forever has its own 144 pieces: a whole set for each role of a class. Classic's
72 pieces (21994 to 22113) are still in the game's files and on Classic's quests, but nobody on Forever wears one.
scripts/data/set2.json has the pieces, the boxes and the four hand-in quests of every class and side; this puts them

  on the quest pages   what each hand-in gives (one piece of each kind, or a box to choose for a class with more than one role),
                       on Classic's copy of the quest too, and the hand-ins we had no page for (their words are the other copy's)
  on the item pages    the quests, what is in the two boxes nobody had opened, and on Classic's pieces the way to Forever's own ("fv");
                       "vq": the two who sell them ask for the whole chain first (its last quest for the Alliance and the Horde)
  the Level route's quest list   the hand-ins it had no row for (the Guide addon is built from it too)
  into sets.json       the pieces of the nine sets (they named copies nobody wears)

  python3 scripts/set2.py            # all of it (after gear_rows.py, best_gear.py and item_data.py; the last step: quest_twins.py)
  python3 scripts/set2.py --rows     # the gear file's rows for gear_rows.py: the quest that gives each piece
  python3 scripts/set2.py --check    # changes nothing, exits 1 when something is not as set2.json has it (site-checks)
quest_pages.py calls quests(), db_pages.py calls items()."""
import copy, glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PUB = os.path.join(REPO, 'public')
rd = lambda p: json.load(open(os.path.join(PUB, p), encoding='utf-8'))
def dump(o, p): json.dump(o, open(os.path.join(PUB, p), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
shards = lambda p: sorted(glob.glob(os.path.join(PUB, p)))
D = json.load(open(os.path.join(REPO, 'scripts/data/set2.json'), encoding='utf-8'))
NAME = ['An Earnest Proposition', 'Just Compensation', "Anthion's Parting Words", 'Saving the Best for Last']
WHO = {'A': 230319, 'H': 230317}   # Deliana, Mokvar: Forever's own; Classic's stand beside them
MASK = {'Warrior': 1, 'Paladin': 2, 'Hunter': 4, 'Rogue': 8, 'Priest': 16, 'Shaman': 64, 'Mage': 128, 'Warlock': 256, 'Druid': 1024}
PIECES = [i for vs in D['v'].values() for v in vs for p in v['p'] for i in p]
COPIES = [i for a in (226815, 226845, 226873, 226897, 226921, 226937, 226961, 226993, 227033) for i in range(a, a + 8)]   # a third copy of each set ("Deathmist Waist"): in the game's files, on nobody of 4,536 players, from nobody
OLD = range(21994, 22114)   # Classic's 72 and a few numbers between them that are something else


def reward(c, k):
    """what part k (0-3) gives class c: ('rg' all of it | 'rc' one of them, [item ids])"""
    vs = D['v'][c]
    if len(vs) == 1: return 'rg', vs[0]['p'][k]
    return 'rc', [v['p'][0][0] for v in vs] if k == 0 else [v['box'][k - 1] for v in vs]


def quests(recs, card):
    """recs {quest id: page record}; card(item id) as quest_official's. Returns the ids it changed or made."""
    sig = lambda r: json.dumps(r, sort_keys=True); was = {q: sig(r) for q, r in recs.items()}
    here = next(r['s'] for r in recs.values() if r['s'] and r['s'].get('id') == WHO['A'] and r['s'].get('z') == 'Ironforge')
    for r in recs.values():   # (Deliana stands in Ironforge: some of her quests had her at the same spot on Dun Morogh's map)
        for e in 'st':
            if (r.get(e) or {}).get('id') == WHO['A'] and r[e].get('z') == 'Dun Morogh': r[e] = copy.deepcopy(here)
    mine = {q for s in D['q'].values() for l in s.values() for q in l}
    for c, sides in D['q'].items():
        for f, ids in sides.items():
            for k, q in enumerate(ids):
                twin = [r for i, r in recs.items() if i not in mine and r['n'] == NAME[k] and r.get('c') == [c]]   # Classic's copy
                own = [r for r in twin if r['f'] == f]
                if q not in recs:   # the same quest of another class of this side, with the pieces this class brings
                    r = copy.deepcopy(next(recs[l[f][k]] for l in D['q'].values() if f in l and l[f][k] in recs))
                    t = (own or twin)[0]
                    r.update(id=q, c=[c], o=copy.deepcopy(t['o']), ot=t['ot'].strip())
                    if not own: r['ot'] = r['ot'].replace(*(('Deliana', 'Mokvar') if f == 'H' else ('Mokvar', 'Deliana'))).replace(*(('Ironforge', 'Orgrimmar') if f == 'H' else ('Orgrimmar', 'Ironforge')))
                    r.pop('w', None); r.pop('tp', None); recs[q] = r
                if not recs[q]['o']:   # (97413's record says nothing of the three pieces its words ask for: what the other side's asks)
                    o = next((recs[l[k]]['o'] for l in sides.values() if l[k] in recs and recs[l[k]]['o']), None)
                    if o: recs[q]['o'] = copy.deepcopy(o)
                key, give = reward(c, k); spec = {b: v['spec'] for v in D['v'][c] for b in v.get('box') or []}   # (a box says whom it is for)
                for r in [recs[q]] + own:
                    r.pop('rg', None); r.pop('rc', None); r[key] = [[*card(i), 1] if i not in spec else [*card(i)[:4], spec[i], *card(i)[5:], 1] for i in give]
    return sorted(q for q, r in recs.items() if sig(r) != was.get(q))


def items(pages):
    """pages {item id: page record}. Returns the ids it changed."""
    was = {i: json.dumps(x) for i, x in pages.items()}
    for c, vs in D['v'].items():
        for v in vs:
            for k, (b, ids) in enumerate(zip(v.get('box') or [], v['p'][1:]), 1):
                x = pages.get(str(b)); qs = [D['q'][c]['A'][k], D['q'][c]['H'][k], NAME[k]]   # (the box's quest, so its pieces can say it: "vendor" alone read as "buy it at the end")
                if not x: continue
                if not x.get('in'): x['in'] = [[i, pages[str(i)]['n'], pages[str(i)]['q'], pages[str(i)]['ic'], None] for i in ids]
                for i in ids:
                    s = pages[str(i)].setdefault('src', {})
                    if b not in [t[0] for t in s.get('ct') or []]: s.setdefault('ct', []).append([b, x['n'], x['q'], x['ic'], None])
                    for t in s['ct']:
                        if t[0] == b: t[5:] = [qs]
    S = rd('item/data/sets.json'); names = {i: setof(S, c) for c, vs in D['v'].items() for v in vs for p in v['p'] for i in p}
    last = {i: [D['q'][c]['A'][3], D['q'][c]['H'][3]] for c, vs in D['v'].items() for v in vs for p in v['p'] for i in p}
    for i in PIECES:   # who sells them does so only once your class's last hand-in is done (guides; the same two who take the quests)
        x = pages[str(i)]; x['vq'] = last[i]
        if (x.get('src') or {}).get('v'):   # (the vendor data has their two guards too; the guides name only these two)
            x['src']['v'] = [v for v in x['src']['v'] if v[0] in WHO.values()]; x['src']['vn'] = len(x['src']['v'])
        if [names[i], 'y'] not in x.get('tt', []): x.setdefault('tt', []).append([names[i], 'y'])   # (its set, as the game's own tooltip)
        for v in (x.get('src') or {}).get('v') or []:
            if v[0] == WHO['A']: v[4] = 'Ironforge'
    # Classic's piece of a class and slot -> Forever's (a chest is a robe or not: 5 and 20 are one slot)
    slot = lambda x: {20: 5}.get(x['inv'], x['inv'])
    byname = {}
    for c, vs in D['v'].items():
        for v in vs:
            for p in v['p']:
                for i in p: byname.setdefault((setof(S, c), slot(pages[str(i)])), []).append(i)
    for sid, s in S.items():
        for i in s[1]:
            x = pages.get(str(i))
            if i in OLD and x: x['fv'] = [[j, pages[str(j)]['sl'], pages[str(j)]['n']] for j in byname[s[0], slot(x)]]
    cls = {v: k for k, v in MASK.items()}
    for i in COPIES:
        x = pages[str(i)]; x['fv'] = [[j, pages[str(j)]['sl'], pages[str(j)]['n']] for j in byname[setof(S, cls[x['cm']]), slot(x)]]; x['fc'] = 1
    return sorted(int(i) for i, x in pages.items() if json.dumps(x) != was[i])


def kinds(s): return (2 if 'q' in s else 0) | (8 if 'v' in s else 0) | (16 if 'ct' in s else 0)   # as db_pages.py's


SETS = {'Druid': 1667, 'Hunter': 1669, 'Mage': 1671, 'Paladin': 1673, 'Priest': 1675, 'Rogue': 1676, 'Shaman': 1679, 'Warlock': 1681, 'Warrior': 1778}
def setof(S, c): return S[str(SETS[c])][0]


def sets(S):
    """sets.json: each of Forever's nine sets has the pieces players get (every role's: ItemSparse names the same set on them)"""
    out = []
    for c, sid in SETS.items():
        ids = [i for v in D['v'][c] for p in v['p'] for i in p]
        if S[str(sid)][1] != ids: S[str(sid)][1] = ids; out.append(sid)
    return out


def route_list(q):
    """quests-all.json's quests: a row for every hand-in, as another class's of the same part and side, for its own class"""
    out = []
    for c, sides in D['q'].items():
        for f, ids in sides.items():
            for k, i in enumerate(ids):
                if str(i) in q: continue
                like = next(q[str(l[f][k])] for l in D['q'].values() if f in l and (q.get(str(l[f][k])) or [0] * 5)[4])
                x = copy.deepcopy(like); x[13] = MASK[c]; q[str(i)] = x; out.append(i)
    return sorted(out)


def rows(raw):
    """gear file rows (their stats as the game's files have them) with the quests that give the piece; Classic's 72 go"""
    zone = {'A': 1537, 'H': 1637}; at = {}
    for c, vs in D['v'].items():
        for v in vs:
            for k, p in enumerate(v['p']):
                for i in p:
                    at[i] = [{'t': 'q', 'n': NAME[k], 'id': D['q'][c][f][k], 'ql': 60, 'rq': 58, 'sd': 1 if f == 'A' else 2, 'rc': MASK[c], 'z': zone[f]} for f in 'AH']
    assert sorted(r['i'] for r in raw) == sorted(PIECES) == sorted(at)
    S = rd('item/data/sets.json')
    return {'rows': [dict(r, src=at[r['i']]) for r in raw], 'drop': [i for s in S.values() for i in s[1] if i in OLD]}


def cards():
    gear, idx = rd('data/items.json')['i'], rd('item/data/index.json')['i']
    def card(i):   # as quest_pages.item_card
        x = gear.get(str(i))
        if x: return [i, x[0], x[1], x[2], x[3], x[4], x[6], x[7]]
        y = idx[str(i)]
        return [i, y[0], y[1], y[2], '', '', [], '']
    return card


def main(check=False):
    import quest_items, quest_official, quest_pages, quest_twins
    S = rd('item/data/sets.json'); bad = sets(S); say = ['sets.json: %s' % bad] if bad else []
    if bad and not check: dump(S, 'item/data/sets.json')
    qf = {f: json.load(open(f, encoding='utf-8')) for f in shards('quest/data/q[0-9]*.json')}
    recs = {int(k): r for d in qf.values() for k, r in d.items()}
    ch = quests(recs, cards())
    if ch: say.append('quest pages: %d %s' % (len(ch), ch[:8]))
    if ch and not check:
        qi = rd('quest/data/index.json')
        for q in ch:
            r = recs[q]; qi['q'][str(q)] = quest_pages.index_row(r, (r['s'].get('z') if r['s'].get('id') in WHO.values() else (qi['q'].get(str(q)) or qi['q'][str(next(l[f][2] for l in D['q'].values() for f in l if f == r['f'] and str(l[f][2]) in qi['q']))])[2]))
            f = os.path.join(PUB, 'quest/data/q%02d.json' % (q % 100)); d = qf[f]; d[str(q)] = r
            dump(d, f)
        dump(qi, 'quest/data/index.json')
        quest_official.item_pages(recs)
    qa = rd('level-route/data/quests-all.json'); ch = route_list(qa['q'])
    if ch: say.append("the Level route's quest list: %s" % ch)
    if ch and not check:
        qa['q'] = {k: qa['q'][k] for k in sorted(qa['q'], key=int)}
        dump(qa, 'level-route/data/quests-all.json')
    pf = {f: json.load(open(f, encoding='utf-8')) for f in shards('item/data/i[0-9]*.json')}
    pages = {i: x for d in pf.values() for i, x in d.items()}
    ch = items(pages)
    if ch: say.append('item pages: %d %s' % (len(ch), ch[:8]))
    if ch and not check:
        for n in {i % 100 for i in ch}: f = os.path.join(PUB, 'item/data/i%02d.json' % n); dump(pf[f], f)
    if not check: quest_twins.main(); quest_twins.givers(); quest_items.main(True)   # (the pieces you hand in say which quest needs them)
    ix = rd('item/data/index.json'); no = [i for d in pf.values() for i, x in d.items() if x.get('fv') and len(ix['i'][i]) < 13]   # (Classic's pieces: a page, but not in the lists beside Forever's of the same name)
    if no: say.append("Classic's pieces in the Items list: %d" % len(no))
    if no and not check:
        for i in no: ix['i'][i] = ix['i'][i] + [1]
        dump(ix, 'item/data/index.json')
    low = [i for i in PIECES if kinds((pages[str(i)].get('src') or {})) & ~ix['i'][str(i)][8]]   # (the Items list's filter: a piece of a box we opened had only "vendor")
    if low: say.append('Items list, where it comes from: %s' % low)
    if low and not check:
        for i in low: ix['i'][str(i)][8] |= kinds(pages[str(i)]['src'])
        dump(ix, 'item/data/index.json')
    import best_gear   # the gear file: every piece with its class's quest on each side, none of Classic's
    G = {x['i']: x for x in best_gear.gear_db()['items']}
    want = {r['i']: r['src'] for r in rows([{'i': i} for i in PIECES])['rows']}
    bad = [i for i in PIECES if (G.get(i) or {}).get('src') != want[i]] + [i for i in G if i in OLD and any(i in s[1] for s in S.values())]
    if bad: say.append('gear file (gear_rows.py with the rows of --rows): %d %s' % (len(bad), bad[:8]))
    print('Dungeon Set 2: ' + ('; '.join(say) or 'as set2.json has it'))
    return say


if __name__ == '__main__':
    if '--rows' in sys.argv:
        json.dump(rows(json.load(open(sys.argv[sys.argv.index('--rows') + 1]))), sys.stdout, ensure_ascii=False)
    else: sys.exit(1 if main('--check' in sys.argv) and '--check' in sys.argv else 0)
