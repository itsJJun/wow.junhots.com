#!/usr/bin/env python3
"""Whole quest chains for the quest pages (4 Dec, Jun: "put all the quest chain in order ... 1. 2. 3.").

add_chains(recs) gives each quest that is part of a chain r['ch']: every quest of its chain in order,
one row per quest: [id, name, slug, level, step, where, dungeon name or '', needs, faction, classes]
  step   1, 2, 3 ... (two quests with the same step can be done side by side)
  needs  [[id, name, slug], ...] other quests this one needs that are not part of the chain (at most 2); a last 1 = any one of these.
         Never the other side's or another class's, nor a second way in when the chain already has one (24 Dec: Gettin' Buzzed, a Horde
         quest, "Also needs Home on the Range", the Alliance's; 1,500 rows asked for quests you don't need or can't take)
  faction 'A', 'H' or ''; classes 'Warlock,...' or '' (the page hides rows for another faction or class when it knows yours)
and r['cj'] = 1 when this quest's way in is "any one of" several quests.

What counts as the chain of quest q: everything before it (the quest that leads here, and the quests it needs),
and everything after it (the quest it leads to, and quests that need it, as long as a quest unlocks at most
2 others: a quest that opens a whole zone of quests is a hub, not a chain). At most 40 quests.

Run on its own to add chains to the data files already built: python3 scripts/quest_chain.py
(quest_pages.py calls add_chains() before it writes them.)
"""
import collections, glob, json, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, 'public', 'quest', 'data')
CAP = 40
HUB = 2


def zone(r):
    """where a quest starts; "Stormwind or Orgrimmar" when somebody gives it in each land (quest_lands.py)"""
    s = r.get('s') or {}; z = s.get('z') or ''; h = (s.get('os') or {}).get('z')
    return z if not h or h == z else z.replace(' City', '') + ' or ' + h.replace(' City', '')


def add_chains(recs):
    prev, nxt = collections.defaultdict(set), collections.defaultdict(set)    # led here / leads to (the game's chain links)
    need, needed = collections.defaultdict(set), collections.defaultdict(set)  # needs first / is needed by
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

    def walk(q, step):
        seen, todo = set(), [q]
        while todo and len(seen) < CAP:
            x = todo.pop()
            for y in sorted(step(x)):
                if y not in seen and y != q: seen.add(y); todo.append(y)
        return seen

    def asks(x, nodes, f0, c0):
        f, c = recs[x].get('f') or f0, set(recs[x].get('c') or []) or c0
        def mine(p): g, k = recs[p].get('f'), set(recs[p].get('c') or []); return not (f and g and g != f) and not (c and k and not c & k)
        al, one = ([p[0] for p in recs[x].get(k) or [] if p[0] in recs and p[0] != x] for k in ('pa', 'po'))
        out = [p for p in sorted(set(al)) if p not in nodes and mine(p)][:2]
        one = [] if set(one) & nodes else [p for p in sorted(set(one) - set(al)) if mine(p)]
        nm = {}
        for p in one: nm.setdefault(recs[p]['n'], p)
        row = lambda p, *a: [p, recs[p]['n'], recs[p]['sl'], *a]
        return [row(p) for p in out] + ([row(p, 1) for p in nm.values()] if len(nm) > 1 else [row(p) for p in nm.values()])

    n_ch = 0
    for q, r in recs.items():
        r.pop('ch', None); r.pop('cj', None)
        nodes = ({q} | walk(q, before) | walk(q, after))
        f0, c0 = r.get('f'), set(r.get('c') or [])   # a Horde or class quest: leave out the other side's and other classes' quests
        nodes = {x for x in nodes if x == q or not ((f0 and recs[x].get('f') and recs[x]['f'] != f0) or (c0 and recs[x].get('c') and not c0 & set(recs[x]['c'])))}
        if len(nodes) < 2: continue
        nodes = sorted(nodes, key=lambda x: (recs[x]['lv'] or 0, x))[:CAP] if len(nodes) > CAP else nodes
        nodes = set(nodes) | {q}
        depth = {}

        def dep(x, path=()):
            if x in depth: return depth[x]
            ps = [p for p in before(x) if p in nodes and p not in path]
            depth[x] = 1 + max((dep(p, path + (x,)) for p in ps), default=0)
            return depth[x]
        for x in nodes: dep(x)
        # renumber steps 1, 2, 3 ... without gaps
        steps = {d: i + 1 for i, d in enumerate(sorted(set(depth.values())))}
        rows = []
        for x in sorted(nodes, key=lambda x: (depth[x], recs[x]['lv'] or 0, x)):
            rx = recs[x]
            where = zone(rx)
            dn = (rx.get('dn') or {}).get('n') or ''
            out = asks(x, nodes, f0, c0)
            rows.append([x, rx['n'], rx['sl'], rx['lv'], steps[depth[x]], where, dn, out, rx.get('f') or '', ','.join(rx.get('c') or [])])
        r['ch'] = rows
        if len(r.get('po') or []) > 1: r['cj'] = 1
        n_ch += 1
    return n_ch


def main(check=False):
    files = sorted(glob.glob(os.path.join(OUT, 'q[0-9][0-9].json')))
    data = {f: json.load(open(f, encoding='utf-8')) for f in files}
    recs = {}
    for d in data.values():
        for k, v in d.items(): recs[int(k)] = v
    was = {q: json.dumps(r.get('ch')) for q, r in recs.items()}
    n = add_chains(recs)
    if check:
        bad = [r['n'] for q, r in recs.items() if json.dumps(r.get('ch')) != was[q]]
        print(', '.join(bad[:8])); print(len(bad), 'quests have another chain than their data says (run quest_chain.py)'); sys.exit(1 if bad else 0)
    for f, d in data.items():
        json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('Quest chains: %d of %d quests are part of a chain' % (n, len(recs)))


if __name__ == '__main__':
    main('--check' in sys.argv)
