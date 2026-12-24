#!/usr/bin/env python3
"""The Dungeons page's quest chains: public/dungeons/data/dungeons.json "cs" (the chains), "cq" {quest id: chain} and
"cg" {chain: gaps}.

  python3 scripts/dungeon_quest_chains.py [--check]     (run again after the dungeon data or the quest pages' data is rebuilt)

Each dungeon quest that is part of a chain gets the same whole chain its own quest page shows (scripts/quest_chain.py,
public/quest/data/qNN.json "ch"), so the two pages can never disagree. One row per quest, in order:
  [id, name, slug, level, step, zone, dungeon, needs, faction, classes, any, start]
  step    1, 2, 3 ... (two quests with the same step can be done side by side)
  dungeon the dungeon its objectives are in, or ''
  needs   [[id, name, slug], ...] other quests it needs first that are not in the chain. slug '' = a quest we have no page
          for, so the page names it without a link
  any     1 when any one of the quests before it is enough
  start   when the quest has no zone: how it starts ("starts from a drop: Anvilrage Overseer and 2 more"), else ''
Gaps (board, 5 Dec: a chain must never stop without saying so): quests the Level route's quest list (QuestieDB) has
before or after the chain that have no quest page. "cg" {chain index: [[where 's' or 'e', count, names, [id, name, slug]
of the quest on the other side of the gap, or None]]}. Chains several quests share are stored once.
"""
import collections, json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(REPO, 'public/dungeons/data/dungeons.json')
QD = os.path.join(REPO, 'public/quest/data')
QA_P = os.path.join(REPO, 'public/level-route/data/quests-all.json')   # [name, lv, rq, faction, ..., 10 needs all, 11 needs one, 12 next]
# only explicit dev tags (<NYI>, REUSEME, zzOLD ...), never plain words or ignore-case letter rules: "^z+[A-Z]" with re.I took
# every quest starting with Z (Zombie Juice), and quest pages' "test" took The Test of Skulls (board 5 Dec, the "names" check)
JUNK = re.compile(r'<[A-Z]{2,}>|^\[|\bNYI\b|REUSE ?ME|DEPRECATED|^Deprecated\b|\bPlaceholder\b|\bUNUSED\b|^Unused\b|\((test|old)\)|^zz|^ZZ|\bPH\b|\bDNT\b|\bTMP\b|^OLD\b')


def names(ids, QA):
    """'The Test of Skulls ×4' for four 'The Test of Skulls, X'; else the names joined."""
    c = collections.Counter(QA[str(i)][0].split(', ')[0] for i in sorted(ids))
    return ', '.join(n + (' ×%d' % k if k > 1 else '') for n, k in c.items())


def main():
    D = json.load(open(P))
    QA = json.load(open(QA_P))['q']
    shards = {}

    def rec(i):
        n = i % 100
        if n not in shards: shards[n] = json.load(open(os.path.join(QD, 'q%02d.json' % n)))
        return shards[n].get(str(i))

    after, before = collections.defaultdict(set), collections.defaultdict(set)
    for k, v in QA.items():
        k = int(k)
        for p in (v[10] or []) + (v[11] or []): after[p].add(k); before[k].add(p)
        if v[12]: after[k].add(v[12]); before[v[12]].add(k)
    miss = lambda i: str(i) in QA and not rec(i) and not JUNK.search(QA[str(i)][0])
    bn = collections.defaultdict(set)
    for d in D['d']:
        for b in d['b']: bn[b['n']].add(d['n'])
    boss = {n: next(iter(ds)) for n, ds in bn.items() if len(ds) == 1}   # a boss name in two dungeons names neither

    def gap(ids, fac, way, nxt):
        """Missing quests next to the chain (way 'e' after, 's' before), and the first quest we have beyond them."""
        side = lambda i: not fac or QA[str(i)][3] in (fac, '', 'B', None)
        todo, got, beyond = [y for x in ids for y in nxt[x] if miss(y) and side(y)], set(), []
        while todo:
            y = todo.pop()
            if y in got: continue
            got.add(y)
            for z in sorted(nxt[y]):
                if str(z) not in QA: continue
                if rec(z):
                    if z not in ids and z not in beyond: beyond.append(z)
                elif miss(z) and side(z): todo.append(z)
        if not got: return None
        b = beyond[0] if beyond else None
        return [way, len(got), names(got, QA), [b, rec(b)['n'], rec(b)['sl']] if b else None]

    def start(x):
        """'starts from a drop: Anvilrage Overseer and 2 more' (the item has the quest's name), 'starts from Head of Onyxia,
        a drop from Onyxia', 'starts from an item: Blood-Stained Parchment' (no drop data)."""
        s = x.get('s') or {}
        if s.get('k') != 'i' or not s.get('n'): return ''
        src, same = s.get('src') or [], s['n'] == x.get('n')
        if not src: return 'starts from an item' + ('' if same else ': ' + s['n'])
        who = src[0] + (' in ' + boss[src[0]] if src[0] in boss else '') + (' and %d more' % (len(src) - 1) if len(src) > 1 else '')
        return 'starts from a drop: ' + who if same else 'starts from ' + s['n'] + ', a drop from ' + who

    chains, index, cq, cg, nq = [], {}, {}, {}, 0
    for d in D['d']:
        for q in d['q']:
            nq += 1
            r = rec(q['id'])
            if not r or not r.get('ch'): continue
            ids = {c[0] for c in r['ch']}
            rows = []
            for c in r['ch']:
                x = rec(c[0]) or {}
                needs = list(c[7])
                have = {p[0] for p in needs}
                one = x.get('po') or []; one = [] if any(p[0] in ids or p[0] in have for p in one) else one   # any one of these: enough when the chain has one
                for p in (x.get('pa') or []) + one:   # needs we have no page for: named, not linked
                    if p[0] not in ids and p[0] not in have and not rec(p[0]):
                        needs.append([p[0], p[1], '']); have.add(p[0])
                rows.append(c[:7] + [needs[:2]] + c[8:10] + [1 if x.get('cj') else 0, '' if c[5] else start(x)])
            key = json.dumps(rows, separators=(',', ':'))
            if key not in index:
                index[key] = len(chains); chains.append(rows)
                gs = [g for g in (gap(ids, r.get('f'), 's', before), gap(ids, r.get('f'), 'e', after)) if g]
                if gs: cg[str(index[key])] = gs
            cq[str(q['id'])] = index[key]
    D['cs'], D['cq'], D['cg'] = chains, cq, cg
    if '--check' in sys.argv:   # (24 Dec: the zones on the quest pages moved on, "Blackrock Spire" stayed here)
        same = json.load(open(P, encoding='utf-8')) == json.loads(json.dumps(D)); print('the chains are the quest pages\'s' if same else 'chains on the Dungeons page are not the quest pages\'s: python3 scripts/dungeon_quest_chains.py')
        if not same: sys.exit(1)
        return
    json.dump(D, open(P, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f'{len(cq)} of {nq} dungeon quests are part of a chain ({len(chains)} chains, '
          f'{sum(len(c) for c in chains)} rows, {len(json.dumps(chains, separators=(",", ":")))} bytes)')
    for k, g in cg.items(): print('  gap in chain', k, '(' + chains[int(k)][0][1] + ' ...):', g)


if __name__ == '__main__':
    main()
