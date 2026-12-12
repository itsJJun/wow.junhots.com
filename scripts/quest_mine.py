#!/usr/bin/env python3
"""Your quests (12 Dec, board pick after the Wowhead Forever study: our answer to their Quest Unstuck).

Writes public/quest/data/mine.json for the Quests page's "Your quests" view, which sets every quest chain against your
Gear Snapshot file (done quests, quest log, level, faction, class) in the browser:
  {"c": [chain, ...], "g": {id: [giver, where]}}
  chain = [[id, step, [ids it needs, all], [ids it needs any one of]], ...] in step order (1, 2, 3 ...; quests with one step go side by side)
  g = who starts each chain quest and where (the "Get it from" line): [name, zone] (+ 'o' an object, 'i' an item)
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
            s = r.get('s') or {}
            if s.get('n'): giv[x] = [s['n'], s.get('z') or ''] + (['o'] if s.get('k') == 'o' else ['i'] if s.get('k') == 'i' else [])
        out.append(rows)
    out.sort(key=lambda c: (min((recs[x[0]]['lv'] or 99) if (recs[x[0]]['lv'] or 0) > 0 else 99 for x in c), c[0][0]))
    p = os.path.join(OUT, 'mine.json')
    json.dump({'c': out, 'g': {str(k): v for k, v in sorted(giv.items())}}, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
    return len(out), os.path.getsize(p)


if __name__ == '__main__':
    recs = {}
    for f in glob.glob(os.path.join(OUT, 'q[0-9][0-9].json')):
        recs.update({int(k): v for k, v in json.load(open(f, encoding='utf-8')).items()})
    n, sz = write_mine(recs)
    print('mine.json: %d chains, %d KB' % (n, sz // 1024))
