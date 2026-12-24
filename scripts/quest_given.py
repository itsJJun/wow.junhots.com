#!/usr/bin/env python3
"""What a quest hands you when you take it: the quest page says so (no hunt for it), and the thing's own page says where it comes from.

  python3 scripts/quest_given.py [--check]                       # after quest_starter.py (quest_pages.py) and after db_pages.py
  python3 scripts/quest_given.py --table <qdb.json> <cdb.sql.gz> # scripts/data/quest-given.json anew: {quest: item}

24 Dec: 55 quests sent you to kill for something you already have. Report to Thomas: "kill about 3 murlocs for Rolf and Malakai's
Medallions", but the quest gives them. And 51 things (Brilliant Gold Ring, the orphan whistles) had "We don't know a source".
Classic's quest_template.SrcItemId, and only where Questie's list for Forever names the same thing: 1,024 of 1,024 agree. What only
Questie has is not used: some of those lie next to the giver (Snufflenose Command Stick)."""
import glob, gzip, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, dump, put, read
LIST = os.path.join(HERE, 'data/quest-given.json')
FIND = ('src', 'sp', 'ctr', 'fly', 'pin', 'dc', 'dg', 'it', 'how', 'g', 'fq', 'inn', 'tp', 'h')   # where to find it: not asked


def table(qdb, cdb):
    raw = gzip.open(cdb, 'rt', errors='replace').read(); a = raw.find('CREATE TABLE `quest_template`')
    cols = re.findall(r'^\s+`(\w+)`', raw[a:raw.find(') ENGINE', a)], re.M); A, B = cols.index('entry'), cols.index('SrcItemId')
    Q = json.load(open(qdb, encoding='utf-8'))['Quest']; out = {}
    for m in re.finditer(r'INSERT INTO `quest_template`[^\n]*VALUES\s*', raw):
        p, row, s, q = m.end(), None, '', False
        while q or raw[p] != ';':
            c = raw[p]
            if q:
                if c == '\\': p += 1
                elif c == "'": q = False
            elif c == "'": q = True
            elif c == '(': row, s = [], ''
            elif c in ',)' and row is not None:
                row.append(s); s = ''
                if c == ')':
                    if row[B] not in ('0', '') and str((Q.get(row[A]) or {}).get('11')) == row[B]: out[row[A]] = int(row[B])
                    row = None
            elif row is not None: s += c
            p += 1
    return out


def main(write):
    G = json.load(open(LIST, encoding='utf-8')); bad, out, give = [], {}, {}
    for f in sorted(glob.glob(os.path.join(PUB, 'quest/data/q[0-9][0-9].json'))):
        D = read(f); n = len(bad)
        for q, x in D.items():
            i = G.get(q)
            if not i: continue
            give.setdefault(str(i), []).append([x['id'], x['n'], x['sl'], x['lv'], 'g', x.get('f') or ''])
            s = x.get('s') or {}
            if s.get('k') == 'i' and s.get('id') == i: give[str(i)].pop(); continue   # the thing itself starts the quest: its own drop is where it comes from
            for o in x.get('o') or []:
                if o.get('k') != 'i' or o.get('id') != i or o.get('gv') and not o.get('src'): continue
                bad.append('quest page: %s gives %s, it is not to be found' % (x['n'], o['n']))
                for k in FIND: o.pop(k, None)
                o['src'], o['sp'], o['gv'] = [], [], 1
        if len(bad) > n: out[f] = dump(D)
    ix = os.path.join(PUB, 'item/data/index.json'); I = read(ix); m = len(bad)
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        D = read(f); n = len(bad)
        for i, x in D.items():
            s = x.get('src') or {}; want = sorted(give.get(i) or [], key=lambda r: (r[3], r[0]))
            if (s.get('gq') or []) == want: continue
            bad.append('item page: %s comes with %s' % (x['n'], ', '.join(r[1] for r in want) or 'no quest'))
            if want: s['gq'] = want; x['src'] = s; I['i'][i][8] |= 2
            else: s.pop('gq'); I['i'][i][8] &= ~(0 if s.get('q') else 2)
        if len(bad) > n: out[f] = dump(D)
    if len(bad) > m: out[ix] = dump(I)
    if write: put(out)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv:
        k = sys.argv.index('--table'); t = table(*sys.argv[k + 1:k + 3]); open(LIST, 'w', encoding='utf-8').write('{\n' + ',\n'.join('"%s":%d' % (q, t[q]) for q in sorted(t, key=int)) + '\n}\n'); print(len(t), 'quests give something'); sys.exit()
    check = '--check' in sys.argv; bad = main(not check); print('\n'.join(b[:200] for b in bad[:8])); print(len(bad), 'places do not say what a quest gives you' if check else 'places put right')
    if check: sys.exit(1 if bad else 0)
