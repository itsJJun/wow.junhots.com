#!/usr/bin/env python3
"""The Dungeons page's quest chains: public/dungeons/data/dungeons.json "cs" (the chains) and "cq" {quest id: chain}.

  python3 scripts/dungeon_quest_chains.py     (run again after the dungeon data or the quest pages' data is rebuilt)

Each dungeon quest that is part of a chain gets the same whole chain its own quest page shows (scripts/quest_chain.py,
public/quest/data/qNN.json "ch"), so the two pages can never disagree. One row per quest, in order:
  [id, name, slug, level, step, zone, dungeon, needs, faction, classes, any]
  step    1, 2, 3 ... (two quests with the same step can be done side by side)
  dungeon the dungeon its objectives are in, or ''
  needs   [[id, name, slug], ...] other quests it needs first that are not in the chain. slug '' = a quest we have no page
          for (it is not in Blizzard's Forever data), so the page names it without a link
  any     1 when any one of the quests before it is enough
Chains several quests share are stored once.
"""
import json, os

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(REPO, 'public/dungeons/data/dungeons.json')
QD = os.path.join(REPO, 'public/quest/data')


def main():
    D = json.load(open(P))
    shards = {}

    def rec(i):
        n = i % 100
        if n not in shards: shards[n] = json.load(open(os.path.join(QD, 'q%02d.json' % n)))
        return shards[n].get(str(i))

    chains, index, cq, nq = [], {}, {}, 0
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
                for p in (x.get('pa') or []) + (x.get('po') or []):   # needs we have no page for: named, not linked
                    if p[0] not in ids and p[0] not in have and not rec(p[0]):
                        needs.append([p[0], p[1], '']); have.add(p[0])
                rows.append(c[:7] + [needs[:2]] + c[8:10] + [1 if x.get('cj') else 0])
            key = json.dumps(rows, separators=(',', ':'))
            if key not in index: index[key] = len(chains); chains.append(rows)
            cq[str(q['id'])] = index[key]
    D['cs'], D['cq'] = chains, cq
    json.dump(D, open(P, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f'{len(cq)} of {nq} dungeon quests are part of a chain ({len(chains)} chains, '
          f'{sum(len(c) for c in chains)} rows, {len(json.dumps(chains, separators=(",", ":")))} bytes)')


if __name__ == '__main__':
    main()
