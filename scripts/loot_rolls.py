#!/usr/bin/env python3
"""The drop chance of loot that is rolled more than once: a boss's item pages count every roll.

  python3 scripts/loot_rolls.py                     # puts the chances on the item pages and in Farm finder
  python3 scripts/loot_rolls.py --check             # changes nothing, lists what differs and exits 1 (site-checks)
  python3 scripts/loot_rolls.py --table <cdb.sql.gz>   # scripts/data/loot-rolls.json anew (Classic's loot tables, CMaNGOS)

24 Dec: 35 bosses roll one loot table two or three times (Emeriss: 100%, twice), others have one item in two tables. db_cdb.py kept one roll, so Hammer of
Bestial Fury said 7% from Emeriss; Farm finder added the rolls up (14.3%). The chance to see it in one kill is 1 - (1 - 7.1%)^2 = 13.8%, now on both. Farm finder
still counts gold by how many drop on average. A boss counted on Forever (boss_chance.py, r[8] = 2) keeps that number. Runs before boss_chance.py's sort."""
import collections, glob, gzip, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, dump, read
DATA = os.path.join(HERE, 'data', 'loot-rolls.json'); MOBS = os.path.join(PUB, 'farm-finder/data/mobs.json')


def table(src):
    """{npc: {item: % in one kill}}, only where more than one roll can give it"""
    import db_cdb
    sql = gzip.open(src, 'rt', encoding='utf-8', errors='replace').read()
    cols = ['entry', 'item', 'ChanceOrQuestChance', 'groupid', 'mincountOrRef', 'maxcount']
    ref = db_cdb._group_chances(db_cdb._tables(sql, 'reference_loot_template', cols)); own = collections.defaultdict(list)
    for e, l in db_cdb._tables(sql, 'creature_template', ['Entry', 'LootId']):
        if l: own[l].append(e)
    out = {}
    for e, rows in db_cdb._group_chances(db_cdb._tables(sql, 'creature_loot_template', cols)).items():
        got = collections.defaultdict(list); own_list = {r[0] for r in rows if r[2] >= 0}
        for it, ch, mn, mx, q in rows:
            if mn >= 0: got[it].append(ch / 100); continue
            sub = ref.get(-mn) or []; big = len(sub) > 40   # (a world drop table, left out by db_cdb.py, counts only for what the boss has on its own list too)
            for it2, ch2, mn2, _, _ in sub:
                if mn2 >= 0 and (not big or it2 in own_list): got[it2] += [ch * ch2 / 1e4] * max(1, mx)
        for it, ps in got.items():
            none = 1.0
            for p in ps: none *= 1 - p
            # (100% in a table means "one of these", so it says nothing about two rolls)
            if len(ps) > 1 and max(ps) < 0.95:
                for w in own.get(e, ()): out.setdefault(str(w), {})[str(it)] = round((1 - none) * 100, 1)
    json.dump({w: dict(sorted(v.items(), key=lambda x: int(x[0]))) for w, v in sorted(out.items(), key=lambda x: int(x[0]))}, open(DATA, 'w', encoding='utf-8'), separators=(',', ':'))
    print(len(out), 'monsters,', sum(map(len, out.values())), 'chances')


def main(write):
    T, bad = read(DATA), []
    from boss_chance import RANK
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        d, n = read(f), len(bad)
        for i, x in d.items():
            l = (x.get('src') or {}).get('d') or []; m = len(bad)
            for r in l:
                p = T.get(str(r[0]), {}).get(i)
                if p and r[7] is not None and r[8] != 2 and r[7] != p: bad.append('%s from %s: %s%%, %s%% with every roll' % (x['n'], r[1], r[7], p)); r[7] = p
            if len(bad) > m: l.sort(key=RANK)
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(dump(d))
    M, n = read(MOBS), len(bad)
    for m in M['m']:
        for r in m[7]:
            p = T.get(str(m[0]), {}).get(str(r[0]))
            if p and r[1] != p:
                bad.append('Farm finder, %s: %s%% for item %s, %s%% with every roll' % (m[1], r[1], r[0], p))
                if len(r) < 6: r += [''] * (5 - len(r)) + [round(r[1] / 100 * (r[2] + r[3]) / 2, 5)]
                r[1] = p
    if write and len(bad) > n: open(MOBS, 'w', encoding='utf-8').write(dump(M))
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv: table(sys.argv[sys.argv.index('--table') + 1]); sys.exit()
    check = '--check' in sys.argv; b = main(not check)
    if b and check: print('\n'.join(b[:8]))
    print(len(b), 'drops count one roll of several' if check else 'drops put right'); sys.exit(1 if b and check else 0)
