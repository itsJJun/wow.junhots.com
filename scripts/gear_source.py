#!/usr/bin/env python3
"""Gear the Dungeons page and Gear upgrades know the way to, while its own page said "We don't know where it comes from" (24 Dec):
13 quests left out rewards (Claws That Rend, Tusks that Gore: three weapons to choose from) and the 46 pieces that the
Theramore Expeditionary Force's quartermaster sells named nobody.

  python3 scripts/gear_source.py            # quest pages' rewards, item pages' "Quest reward" and "Sold by vendors"
  python3 scripts/gear_source.py --check    # changes nothing, lists what is missing and exits 1 (site-checks)

A reward that a LATER quest of the chain gives is not added: the Dungeons page puts the last reward of a whole chain on an earlier quest
now and then (Thrall's Resolve on The Royal Rescue; it is The Princess Saved?'s). Blizzard's own list of a quest is not always whole.
There the Dungeons page names the quest that gives it ("rl").
quest_pages.py calls rewards(), db_pages.py calls sellers(). After it: quest_items.py, vendor_sold.py."""
import collections, glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import best_gear
PUB = best_gear.PUB
PEOPLE = {'Bryanna Embreeze': [263569, 'Bryanna Embreeze', '55']}   # quartermasters of Forever our vendor list lacks: id, level (QuestieDB)
GIVEN = {93269: [260308]}   # both of Top of the Post's rewards: Blizzard's list has the Satchel only (buyboost, conquestcapped; 28 Dec)
REP = {4: 'Friendly', 5: 'Honored', 6: 'Revered', 7: 'Exalted'}
rd = lambda p: json.load(open(os.path.join(PUB, p), encoding='utf-8'))
shards = lambda p: sorted(glob.glob(os.path.join(PUB, p)))


def rewards(recs, card):
    """recs {quest id: page record}, card(item id) as quest_official's: puts in what is missing, returns {quest id: [item names]}"""
    dun = {}
    def walk(o):
        if isinstance(o, dict):
            if 'rw' in o and 'id' in o: dun[int(o['id'])] = o
            o = list(o.values())
        if isinstance(o, list):
            for v in o: walk(v)
    walk(rd('dungeons/data/dungeons.json'))
    for q, i in GIVEN.items(): dun.setdefault(q, {'rw': i})
    given, out = collections.defaultdict(set), {}
    for q, r in recs.items():
        for c in (r.get('rg') or []) + (r.get('rc') or []): given[c[0]].add(q)
    def after(q):   # the quests that come after it, and its own name's other steps
        seen, todo = {k for k, r in recs.items() if r['n'] == recs[q]['n']}, [q]
        while todo:
            for n in recs[todo.pop()].get('nx') or []:
                if n[0] in recs and n[0] not in seen: seen.add(n[0]); todo.append(n[0])
        return seen
    for q, o in sorted(dun.items()):
        r = recs.get(q); have = {c[0]: c for k in ('rg', 'rc') for c in (r or {}).get(k) or []}
        if not r or all(i in have for i in o['rw']): continue
        late = after(q); new = [i for i in o['rw'] if i not in have and not given[i] & late]
        if not new: continue
        if o.get('pick') and len(o['rw']) > 1:   # one of these: what stood as the gift is one of them too
            r['rc'] = [have.get(i) or card(i) + [1] for i in o['rw']]; r['rg'] = [c for c in r.get('rg') or [] if c[0] not in o['rw']]
            if not r['rg']: r.pop('rg')
        else: r['rg'] = (r.get('rg') or []) + [card(i) + [1] for i in new]
        out[q] = [card(i)[1] for i in new]
    return out


def later(recs, D):
    """D the Dungeons page's data: "rl" [quest id, name, address words] on a quest whose reward comes with a later one of its chain; returns the names changed"""
    out = []
    for d in D['d']:
        for o in d['q']:
            r = recs.get(int(o['id'])); was = o.pop('rl', None); q, seen, new = int(o['id']), set(), None
            got = lambda q: {c[0] for k in ('rg', 'rc') for c in recs[q].get(k) or []}
            while r and o.get('rw') and not set(o['rw']) & got(q):
                n = next((n[0] for n in recs[q].get('nx') or [] if n[0] in recs and n[0] not in seen), None)
                if not n: new = None; break
                seen.add(n); q = n; new = [q, recs[q]['n'], recs[q]['sl']]
            if new: o['rl'] = new
            if new != was: out.append(o['n'])
    return out


def sellers(items):
    """items {item id: page record}: who sells what no vendor was named for, with the standing he asks for; returns the names"""
    G, out = best_gear.gear_db(), []
    for g in G['items']:
        x = items.get(str(g['i'])); ways = [s for s in g['src'] if s['t'] == 'v' and s['npc'] in PEOPLE]
        if not x or not ways: continue
        s, rp = ways[0], ways[0].get('rp'); was = json.dumps(x)
        if any(v[1] == s['npc'] for v in (x.get('src') or {}).get('v') or []) and (x.get('nr') or not rp): continue
        x.setdefault('src', {}).update(v=[[*PEOPLE[s['npc']], 0, G['zones'][str(s['z'])], {1: 'A', 2: 'H'}.get(s.get('sd'), 'AH'), 0, 0]], vn=1); x['buy'] = s['p']
        if rp: x['nr'] = [G['fac'][str(rp[0])], REP[rp[1]]]
        if json.dumps(x) != was: out.append(x['n'])
    return out


def main(write):
    import quest_official, quest_pages
    gear, ix = rd('data/items.json')['i'], rd('item/data/index.json')
    def card(i):   # as quest_pages.item_card
        x = gear.get(str(i)); y = ix['i'].get(str(i)) or ['Item %d' % i, 1, '']
        return [i, x[0], x[1], x[2], x[3], x[4], x[6], x[7]] if x else [i, y[0], y[1], y[2], '', '', [], '']
    save = lambda o, f: json.dump(o, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    Q = {f: json.load(open(f, encoding='utf-8')) for f in shards('quest/data/q[0-9]*.json')}; recs = {int(k): r for d in Q.values() for k, r in d.items()}
    new = rewards(recs, card)
    if write and new:
        qi = rd('quest/data/index.json')
        for q in new: qi['q'][str(q)] = quest_pages.index_row(recs[q], qi['q'][str(q)][2])
        for f, d in Q.items():
            if any(str(q) in d for q in new): save(d, f)
        save(qi, os.path.join(PUB, 'quest/data/index.json')); quest_official.item_pages(recs)
    D = rd('dungeons/data/dungeons.json'); late = later(recs, D)
    if write and late: save(D, os.path.join(PUB, 'dungeons/data/dungeons.json'))
    I = {f: json.load(open(f, encoding='utf-8')) for f in shards('item/data/i[0-9][0-9].json')}; items = {i: x for d in I.values() for i, x in d.items()}
    sold = sellers(items)
    if write and sold:
        ix = rd('item/data/index.json')
        for f, d in I.items(): save(d, f)
        for i, x in items.items():
            if i in ix['i'] and 'v' in (x.get('src') or {}): ix['i'][i][8] |= 8
        save(ix, os.path.join(PUB, 'item/data/index.json'))
    return ['quest %d: %s' % (q, ', '.join(n)) for q, n in new.items()] + ['later in the chain: ' + n for n in late] + ['sold: ' + n for n in sold]


if __name__ == '__main__':
    check = '--check' in sys.argv; bad = main(not check)
    print(len(bad), 'quests and items leave out what the Dungeons page and Gear upgrades say' if check else 'quests and items changed'); print('\n'.join(bad[:4 if check else 99]))
    if check and bad: sys.exit(1)
