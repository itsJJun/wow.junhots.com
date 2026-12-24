#!/usr/bin/env python3
"""Item pages of green and gray gear that any monster of its level can drop say so (23 Dec: most of the green armor on the auction house
said "We don't know a source for this item yet").

  python3 scripts/world_drops.py [--check]                 # db_pages.py uses rows() on a rebuild
  python3 scripts/world_drops.py --table <cdb.sql.gz>      # makes scripts/data/world-drops.json anew

Classic's own table (CMaNGOS): one list of green gear for every monster level, more than 40 things long, which db_cdb.py leaves out of the
drop lists (a chance of 0.02% each). scripts/data/world-drops.json = {item: [monsters, lowest level, highest: near()]}
src.wd = [monsters, lowest level, highest, 1 = Classic's data], only where nothing else is known"""
import collections, glob, gzip, json, os, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public'); DATA = os.path.join(REPO, 'scripts/data/world-drops.json')


def near(l):
    """The levels of nearly all the monsters that drop it: [[lowest, highest], ...] -> the middle 90%. (23 Dec, board: one odd level 10 row made
    Plans: Radiant Leggings "level 10-63"; 454 of its 455 monsters are 55 or higher. Level 9999 is Classic's word for "as high as you")"""
    v = sorted(n for r in l for n in r if 0 < n < 100); k = len(v) // 20
    return [v[k], v[-1 - k]] if v else [0, 0]


def table(sqlgz):
    sys.path.insert(0, os.path.join(REPO, 'scripts')); import db_cdb
    sql = gzip.open(sqlgz, 'rt', encoding='utf-8', errors='replace').read(); own = collections.defaultdict(list)
    for e, lo, hi, l in db_cdb._tables(sql, 'creature_template', ['Entry', 'MinLevel', 'MaxLevel', 'LootId']):
        if l: own[l].append((e, lo, hi))
    stand = {r[0] for r in db_cdb._tables(sql, 'creature', ['id'])}
    cols = ['entry', 'item', 'ChanceOrQuestChance', 'mincountOrRef']; ref = collections.defaultdict(set)
    for e, i, c, m in db_cdb._tables(sql, 'reference_loot_template', cols):
        if m > 0 and c >= 0: ref[e].add(i)
    who = collections.defaultdict(set)
    for e, i, c, m in db_cdb._tables(sql, 'creature_loot_template', cols):
        if m < 0 and 0 < c <= 10 and len(ref[-m]) > 40:   # (above that it is one monster's own drop)
            for w in own.get(e, []):
                if w[0] in stand:
                    for it in ref[-m]: who[it].add(w)
    return {i: [len(l), *near([w[1:3] for w in l])] for i, l in sorted(who.items()) if len(l) >= 30}


def rows(): return {int(i): [*r, 1] for i, r in json.load(open(DATA, encoding='utf-8')).items()}


def main(write):
    ip = os.path.join(PUB, 'item/data/index.json'); idx = json.load(open(ip, encoding='utf-8')); want = rows(); bad = []
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        d = json.load(open(f, encoding='utf-8')); n = len(bad)
        for i, x in d.items():
            s = x.get('src') or {}; mine = 'wd' in s and len(s['wd']) > 3
            w = want.get(int(i)) if mine or not s else None
            if (s.get('wd') if mine else None) == w: continue
            bad.append(x['n'])
            if w: x['src'] = {'wd': w}; idx['i'][i][8] |= 1
            else: x.pop('src'); idx['i'][i][8] &= ~1
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':'), ensure_ascii=False))
    if write and bad: json.dump(idx, open(ip, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv:
        t = table(sys.argv[sys.argv.index('--table') + 1]); open(DATA, 'w', encoding='utf-8').write(json.dumps(t, separators=(',', ':')) + '\n'); print(len(t), 'things'); sys.exit()
    check = '--check' in sys.argv; bad = main(not check); print(', '.join(bad[:30])); print(len(bad), 'items', 'say something else than Classic\'s table' if check else 'changed')
    if check and bad: sys.exit(1)
