#!/usr/bin/env python3
"""Whose best gear picks change with this checkout's stat weights, against the jj Gear people have (the download)?

  python3 scripts/own-weights/picks_changed.py          (python lupa; about 20 s)

Every class, spec and side at levels 5-60 step 5 with the default From chips, through jj Gear's own Lua
(scripts/best_parity/addon_best.py): the download as it is, and with this checkout's Data.lua and BestData.lua.
Prints one line per class whose picks move, in plain words: the daily weights job puts them in its issue, and the
jj Gear release that takes the weights says them."""
import collections, json, os, subprocess, sys, tempfile, zipfile
HERE = os.path.dirname(os.path.abspath(__file__))
SCR = os.path.dirname(HERE)
PUB = os.path.join(os.path.dirname(SCR), 'public')


def count(old, new):
    """{case: rows} twice -> {(CLASS, spec): [picks that move, picks, lists that change]}"""
    t = collections.defaultdict(lambda: [0, 0, 0])
    for k, rows in old.items():
        c, s = k.split(':')[:2]
        a = collections.Counter(r['id'] for r in rows or [] if r['id'])
        b = collections.Counter(r['id'] for r in new.get(k) or [] if r['id'])
        n = sum((b - a).values()) or sum((a - b).values())
        t[c, s][0] += n; t[c, s][1] += sum(a.values()); t[c, s][2] += n > 0
    return t


def main():
    W = json.load(open(os.path.join(PUB, 'item/data/w.json')))['W']
    cases = [[c, s, side, L, 55] for c in W for s in W[c] for side in (1, 2) for L in range(5, 61, 5)]
    with tempfile.TemporaryDirectory() as tmp:
        cf = os.path.join(tmp, 'cases.json'); json.dump(cases, open(cf, 'w'))
        res = []
        for v in ('old', 'new'):
            d = os.path.join(tmp, v)
            with zipfile.ZipFile(os.path.join(PUB, 'downloads/JunhotsGear.zip')) as z: z.extractall(d)
            d = os.path.join(d, 'JunhotsGear')
            if v == 'new':
                for tool, out in (('build_gear.py', 'Data.lua'), ('build_best.py', 'BestData.lua')):
                    subprocess.run([sys.executable, os.path.join(SCR, 'jjgear', tool), '-', os.path.join(d, out)], check=True, stdout=subprocess.DEVNULL)
            o = os.path.join(tmp, v + '.json')
            subprocess.run([sys.executable, os.path.join(SCR, 'best_parity/addon_best.py'), d, cf, o], check=True, stdout=subprocess.DEVNULL)
            res.append(json.load(open(o)))
    t = count(*res)
    moved = sorted(((k, v) for k, v in t.items() if v[0]), key=lambda kv: -kv[1][0])
    for (c, s), (n, al, li) in moved:
        print('- %s %s: %d of %d picks change (%d of 24 lists)' % (s.capitalize(), c.capitalize(), n, al, li))
    print('%s %d specs: no pick changes.' % ('The other' if moved else 'All', len(t) - len(moved)))


if __name__ == '__main__': main()
