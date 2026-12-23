#!/usr/bin/env python3
"""A quest in a chain can't be taken before the one it follows (23 Dec: "Onu is Meditating" stood first in the Quests list as
level 1, though the three quests before it need level 12). Raises the required level in public/quest/data/index.json to what the
quests before it need, and says on the quest's page which one that is: "fr" in q*.json = [level, id, address, name]. All of "pa"
come first, one of "po" is enough. Run after quest_pages.py: python3 scripts/quest_from.py [--check] [-v]"""
import glob, json, os, sys

PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')


def main():
    check, files, all_ = '--check' in sys.argv, {}, {}
    for f in sorted(glob.glob(PUB + '/quest/data/q[0-9]*.json')):
        files[f] = json.load(open(f, encoding='utf-8')); all_.update(files[f])
    ix = PUB + '/quest/data/index.json'; I = json.load(open(ix, encoding='utf-8')); index = I['q']
    memo = {}

    def need(k, seen=()):   # (level, the quest that asks for it)
        k = str(k); q = all_.get(k)
        if not q or k in seen: return (0, None)
        if k in memo: return memo[k]
        s = seen + (k,); own = (int(q.get('rl') or q.get('lv') or 0), k)
        before = [need(p[0], s) for p in q.get('pa') or []]
        one = [need(p[0], s) for p in q.get('po') or []]
        if one: before.append(min(one, key=lambda x: x[0]))
        best = max([own] + before, key=lambda x: x[0]) if before else own
        if not seen: memo[k] = best
        return best

    old, n = 0, 0
    for f, d in files.items():
        ch = False
        for k, q in d.items():
            lv, by = need(k); fr = [lv, int(by), index[by][4], index[by][0]] if by and by != k and by in index else None
            n += bool(fr)
            if q.get('fr') != fr:
                ch = True; old += 1
                if fr: q['fr'] = fr
                else: del q['fr']
            if k in index and index[k][5] != lv and (fr or index[k][5] > lv): index[k][5] = lv; old += 1
        if ch and not check: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    if old and not check: json.dump(I, open(ix, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('%d quests need a higher level because of a quest before them, %d %s' % (n, old, 'out of date' if check else 'changed'))
    if '-v' in sys.argv:
        for k, q in all_.items():
            if q.get('fr'): print(k, q['n'], q.get('rl'), '->', q['fr'])
    if check and old: sys.exit('run python3 scripts/quest_from.py')


if __name__ == '__main__':
    main()
