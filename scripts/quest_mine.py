#!/usr/bin/env python3
"""Your quests (12 Dec, board pick after the Wowhead Forever study: our answer to their Quest Unstuck).

Writes public/quest/data/mine.json for the Quests page's "Your quests" view, which sets every quest chain against your
Gear Snapshot file (done quests, quest log, level, faction, class) in the browser:
  {"c": [chain, ...], "z": [zone names], "g": {id: [starts at, zone, 0 NPC/1 object/2 item, hand in to, zone, what to do, zone]}}
  chain = [[id, step, [ids it needs, all], [ids it needs any one of]], ...] in step order (1, 2, 3 ...; quests with one step go side by side)
  g = for each chain quest: who starts it and where, who takes it in and where, and its first objective in a few words
      and where (zones are numbers into z, -1 = none): the card's "what to do now" line
A chain is one whole story: quests joined by the game's "leads to" links and "needs" links (the same links and hub rule
as quest_chain.py, but not cut at 40 quests, so a long Forever story is one chain, not three overlapping ones). A quest
that unlocks more than 2 others is a hub (a town's first quest), not part of one story.
Run after quest_pages.py (it calls write_mine() itself): python3 scripts/quest_mine.py
"""
import collections, glob, json, os

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, 'public', 'quest', 'data')
HUB = 2


def write_mine(recs):
    prev, nxt = collections.defaultdict(set), collections.defaultdict(set)
    need, needed = collections.defaultdict(set), collections.defaultdict(set)
    for q, r in recs.items():
        for p in r.get('nx') or []:
            if p[0] in recs and p[0] != q: nxt[q].add(p[0]); prev[p[0]].add(q)
        for p in r.get('pv') or []:
            if p[0] in recs and p[0] != q: prev[q].add(p[0]); nxt[p[0]].add(q)
        for k in ('pa', 'po'):
            for p in r.get(k) or []:
                if p[0] in recs and p[0] != q: need[q].add(p[0]); needed[p[0]].add(q)
    def before(x): return prev[x] | need[x]
    def after(x): return nxt[x] | (needed[x] if len(needed[x]) <= HUB else set())
    link = collections.defaultdict(set)
    for x in recs:
        for y in after(x): link[x].add(y); link[y].add(x)
        for y in prev[x]: link[x].add(y); link[y].add(x)
        if len(needed[x]) <= HUB:
            for y in needed[x]: link[x].add(y); link[y].add(x)
    # where each quest happens, for the card's "what to do now" line: zone names by map id from the quests' own places
    zn = {}
    for r in recs.values():
        for e in (r.get('s'), r.get('t')):
            if e and e.get('um') and e.get('z'): zn.setdefault(e['um'], e['z'])
    zones = []
    def zi(z):
        if not z: return -1
        if z not in zones: zones.append(z)
        return zones.index(z)
    def goal(r):   # the first objective in a few words, and its zone: "Kill 8 Wailing Ancestor", Silverpine Forest
        os_ = r.get('o') or []
        if not os_: return '', ''
        o = os_[0]; k, n, c = o.get('k'), o.get('n') or '', o.get('c')
        t = ('Kill %s%s' % ('%d ' % c if c and c > 1 else '', n) if k == 'k' else 'Get %s%s' % ('%d ' % c if c and c > 1 else '', n) if k == 'i'
             else 'Use %s' % n if k == 'o' else (r.get('ot') or n).split('. ')[0].rstrip('.'))
        who = sorted({x.get('n') for x in (o.get('src') or []) if x.get('n')}) if k == 'i' else []
        if len(who) == 1 and who[0] not in n: t += ' from ' + who[0]   # (the one monster that drops it)
        if len(os_) > 1: t += ' and %d more' % (len(os_) - 1)
        ctr = o.get('ctr') or ((o.get('sp') or [[None]])[0][:1])
        return t[:90], zn.get(ctr[0] if ctr else None, '')
    def card(r):   # [starts at, its zone, 0 NPC / 1 object / 2 item, hand in to, its zone, what to do, its zone]
        s, t = r.get('s') or {}, r.get('t') or {}
        d, dz = goal(r)
        return [s.get('n') or '', zi(s.get('z')), {'o': 1, 'i': 2}.get(s.get('k'), 0), t.get('n') or '', zi(t.get('z')), d, zi(dz)]
    seen, out, giv = set(), [], {}
    for q in sorted(recs):
        if q in seen or not link[q]: continue
        comp, todo = {q}, [q]
        while todo:
            x = todo.pop()
            for y in link[x]:
                if y not in comp: comp.add(y); todo.append(y)
        seen |= comp
        if len(comp) < 2: continue
        depth = {}
        def dep(x, path=()):
            if x in depth: return depth[x]
            ps = [p for p in before(x) if p in comp and p not in path]
            depth[x] = 1 + max((dep(p, path + (x,)) for p in ps), default=0)
            return depth[x]
        for x in comp: dep(x)
        steps = {d: i + 1 for i, d in enumerate(sorted(set(depth.values())))}
        rows = []
        for x in sorted(comp, key=lambda x: (depth[x], recs[x]['lv'] or 0, x)):
            r = recs[x]
            alln = sorted(p[0] for p in r.get('pa') or [] if p[0] in recs)
            anyn = sorted(p[0] for p in r.get('po') or [] if p[0] in recs)   # (the game's own needs: all of / any one of; "leads here" is not a need)
            rows.append([x, steps[depth[x]], alln, anyn])
            giv[x] = card(r)
        out.append(rows)
    out.sort(key=lambda c: (min((recs[x[0]]['lv'] or 99) if (recs[x[0]]['lv'] or 0) > 0 else 99 for x in c), c[0][0]))
    p = os.path.join(OUT, 'mine.json')
    json.dump({'c': out, 'z': zones, 'g': {str(k): v for k, v in sorted(giv.items())}}, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
    return len(out), os.path.getsize(p)


if __name__ == '__main__':
    recs = {}
    for f in glob.glob(os.path.join(OUT, 'q[0-9][0-9].json')):
        recs.update({int(k): v for k, v in json.load(open(f, encoding='utf-8')).items()})
    n, sz = write_mine(recs)
    print('mine.json: %d chains, %d KB' % (n, sz // 1024))
