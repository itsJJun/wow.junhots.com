#!/usr/bin/env python3
"""Quests that only a holiday has: q.wh = the holiday, and the page says when ("When: Feast of Winter Veil, until January 2").

  python3 scripts/quest_when.py [--check]                  # puts q.wh on the quests; --check also holds site.js `WHEN` against the game's calendar
  python3 scripts/quest_when.py --table <cdb.sql.gz> <folder with Holidays.csv, HolidayNames.csv>   # scripts/data/quest-when.json anew

24 Dec: 200 quests (Treats for Great-father Winter, the elders of the Lunar Festival, the Darkmoon Faire) looked like any other, all year.
Which quest: Classic's own sorting of quests (Seasonal, Lunar Festival, Midsummer, Darkmoon Faire, Children's Week) and its event tables (CMaNGOS).
When: the game's Holidays table, build 1.60.1.71619. A date in the year 2031 there means "every year". Only holidays of that table: not the war of Ahn'Qiraj,
the Scourge Invasion or New Year's Eve, because nothing says when Forever has them."""
import collections, csv, glob, gzip, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, dump, read
DATA = os.path.join(HERE, 'data', 'quest-when.json')
# our key: [Holidays rows, Classic's event numbers, Classic's quest sort]
HOL = {'wv': [[141], [2], None], 'lv': [[335], [8], None], 'he': [[324], [12], None], 'hf': [[321], [33], None], 'mf': [[341], [1], -369], 'lf': [[327], [], -366],
       'cw': [[201], [10], None], 'df': [[264, 263], [], -364], 'fe': [[301], [14, 15], None]}
# sorted under "Seasonal" with no event in the tables, or in Season of Discovery's numbers: by what the quest says
HAND = {'he': [1657, 1658, 8311, 8312, 8322, 8353, 8354, 8355, 8356, 8357, 8358, 8359, 8360, 8373, 8409],
        'lv': [8897, 8898, 8899, 8900, 8901, 8902, 8903, 8904, 8979, 8980, 8981, 8982, 8983, 8984, 8993, 9024, 9025, 9026, 9027, 9028, 9029],
        'cw': [171, 172, 558, 910, 911, 915, 925, 1468, 1479, 1558, 1687, 1800, 4822, 5502],
        'wv': [79482, 79483, 79492, 79495], 'fe': [8193, 8221, 8224, 8225],
        'wg': [8744, 8767, 8768, 8769, 8788, 8803, 8827, 8828],   # the presents under the tree: from December 25 (Classic's event "Winter Veil: Gifts")
        'dfE': [7905], 'dfM': [7926]}   # the town criers' own quest, for the fair on their side: Elwynn Forest, Mulgore


def at(v):
    v = int(v); y = 2000 + (v >> 24 & 31)
    return (None if y == 2031 else y, (v >> 20 & 15) + 1, (v >> 14 & 63) + 1)


def table(src, tab):
    import db_cdb
    sql = gzip.open(src, 'rt', encoding='utf-8', errors='replace').read(); Q = {}
    for f in files(): Q.update(read(f))
    rows = {int(r['ID']): r for r in csv.DictReader(open(os.path.join(tab, 'Holidays.csv'), encoding='utf-8-sig'))}
    names = {r['ID']: r['Name_lang'] for r in csv.DictReader(open(os.path.join(tab, 'HolidayNames.csv'), encoding='utf-8-sig'))}
    sort = dict(db_cdb._tables(sql, 'quest_template', ['entry', 'ZoneOrSort'])); of = {}
    ev = collections.defaultdict(set)
    for q, e in db_cdb._tables(sql, 'game_event_quest', ['quest', 'event']): ev[q].add(e)
    for k, (_, events, z) in HOL.items():
        for q in Q:
            if ev[int(q)] & set(events) or (z and sort.get(int(q)) == z): of[q] = k
    for k, l in HAND.items():
        for q in l:
            if str(q) in Q: of[str(q)] = k
    cal = {}
    for k, (ids, _, _) in HOL.items():
        r = rows[ids[0]]; cal[k] = {'n': names[r['HolidayNameID']], 'h': int(r['Duration_0']), 'at': sorted([[*at(rows[i]['Date_%d' % n]), i] for i in ids for n in range(26) if rows[i]['Date_%d' % n] != '0'], key=str)}
        cal[k]['at'] = [a for a in cal[k]['at'] if a[0] is None or a[0] >= 2026]
    json.dump({'when': cal, 'quests': dict(sorted(of.items(), key=lambda x: int(x[0])))}, open(DATA, 'w', encoding='utf-8'), separators=(',', ':'))
    print(len(of), 'quests', collections.Counter(of.values()).most_common())


def files(): return sorted(glob.glob(os.path.join(PUB, 'quest/data/q[0-9][0-9].json')))


def calendar():
    """what site.js says about each holiday against the game's table"""
    src, W, bad = open(os.path.join(PUB, 'assets/site.js'), encoding='utf-8').read(), read(DATA)['when'], []
    m = re.search(r'var WHEN = (\{.*?\n  \});', src, re.S)
    if not m: return ['site.js has no WHEN']
    js = json.loads(re.sub(r'//[^\n]*', '', m.group(1)))
    for k, w in W.items():
        name, days, dates = js.get(k, ['', 0, []])[:3]
        if name != w['n']: bad.append('%s: "%s", the game says "%s"' % (k, name, w['n']))
        if k == 'fe': continue   # (every Sunday)
        if days != w['h'] / 24 and w['at']: bad.append('%s lasts %s days, the game says %s' % (name, days, w['h'] / 24))
        want = ['%s%02d-%02d%s' % ('%d-' % a[0] if a[0] else '', a[1], a[2], {263: 'E', 264: 'M'}.get(a[3], '')) for a in w['at']]
        for d in dates:
            if d not in want: bad.append('%s from %s: not in the game\'s calendar' % (name, d))
        for d in want:
            if d not in dates and d >= '2026-12' or (d not in dates and d[2] == '-'): bad.append('%s from %s is missing' % (name, d))
    return bad


def main(write):
    T, bad = read(DATA)['quests'], []
    for f in files():
        d, n = read(f), len(bad)
        for i, q in d.items():
            if q.get('wh') != T.get(i):
                bad.append('quest %s %s: %s' % (i, q['n'], T.get(i)))
                if T.get(i): q['wh'] = T[i]
                else: q.pop('wh')
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(dump(d))
    # the list's row, kinds + 64: a holiday quest does not tell what level a zone is for (Zones by level leaves it out; board, 24 Dec)
    p = os.path.join(os.path.dirname(files()[0]), 'index.json'); I = read(p); n = len(bad)
    for i, v in I['q'].items():
        if bool((v[6] or 0) & 64) != (i in T): bad.append('quest %s %s in the list: %s' % (i, v[0], T.get(i))); v[6] = (v[6] or 0) & ~64 | (64 if i in T else 0)
    hol = {}   # and which holiday: the Quests list's button, its mark on a row, and search
    for i in sorted((i for i in I['q'] if i in T), key=int): hol.setdefault(T[i], []).append(int(i))
    if I.get('hol') != hol: bad.append('the list does not know the holidays'); I['hol'] = hol
    if write and len(bad) > n: open(p, 'w', encoding='utf-8').write(dump(I))
    # Home counts the ones for you without the whole list: holidays.json {holiday: [[side, classes, level it asks for], ...]}
    p = os.path.join(os.path.dirname(p), 'holidays.json'); few = {k: [[v[3], v[7] or 0, max(1, v[5] or 1)] for v in (I['q'][str(i)] for i in l)] for k, l in sorted(hol.items())}
    if not os.path.exists(p) or read(p) != few:
        bad.append('holidays.json is not the list')
        if write: open(p, 'w', encoding='utf-8').write(dump(few))
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv: table(*sys.argv[sys.argv.index('--table') + 1:][:2]); sys.exit()
    check = '--check' in sys.argv; b = main(not check) + (calendar() if check else [])
    if b and check: print('\n'.join(b[:8]))
    print(len(b), 'quests without their holiday, or a wrong date' if check else 'quests put right'); sys.exit(1 if b and check else 0)
