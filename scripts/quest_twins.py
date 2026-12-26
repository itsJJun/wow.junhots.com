#!/usr/bin/env python3
"""Quests that share a name, a zone and a side (23 Dec: "Onu is Meditating" stood twice in the list, the same in every column).
The Quests list shows those that look the same as one line; each quest's page says how many there are and what tells the
others apart. Sets "w" in public/quest/data/q*.json: [zone, [id, address, what differs], ...]. Left out when the page's own chain
already lists them all. givers(): the item pages show quests of one name as one line and say how many people give it ("gv":
{name: people}): a person counts once in a town, whatever number of quests and NPC ids they have (board 26 Dec: Dungeon Set 2's
"4 givers" were Deliana and Mokvar). Run after quest_pages.py: python3 scripts/quest_twins.py [--check]"""
import collections, glob, json, os, sys

PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')


def names(v): return [x[1] for x in v or []]


# what a label can say, best first
def level(q): return 'level %s' % q['lv'] if q.get('lv') and str(q['lv']) not in ('0', '-1') else ''
def giver(q): return 'from ' + q['s']['n'] if (q.get('s') or {}).get('n') else ''
def after(q): p = names(q.get('pa')) or names(q.get('po')) or names(q.get('pv')); return 'after ' + p[0] if p else ''
def ends(q): return 'to ' + q['t']['n'] if (q.get('t') or {}).get('n') else ''
def spot(q): s = q.get('s') or {}; return 'at %d, %d' % (round(s['x']), round(s['y'])) if s.get('x') else ''
def needs(q): o = [x['n'] for x in q.get('o', []) if x.get('n')]; return 'for ' + o[0] if o else ''
def pays(q): r = names(q.get('rg')) or names(q.get('rc')); return 'gives ' + r[0] if r else ''


def klass(q): return ', '.join(q.get('c') or [])


SAY = [klass, giver, after, ends, level, needs, pays, spot]


def labels(qs):
    """One fact when one is enough to tell them all apart, else the two that tell the most of them apart."""
    def n(fs): return len({tuple(f(q) for f in fs) for q in qs})
    best = max([[f] for f in SAY], key=n)
    if n(best) < len(qs): best = max([best] + [[f, g] for i, f in enumerate(SAY) for g in SAY[i + 1:]], key=n)
    if n(best) < 2: return ['' for _ in qs]
    return [', '.join(x for x in (f(q) for f in best) if x) for q in qs]


def main():
    check, files, all_ = '--check' in sys.argv, {}, {}
    for f in sorted(glob.glob(PUB + '/quest/data/q[0-9]*.json')):
        files[f] = json.load(open(f, encoding='utf-8')); all_.update(files[f])
    index = json.load(open(PUB + '/quest/data/index.json', encoding='utf-8'))['q']
    by = collections.defaultdict(list)
    for k, v in index.items(): by[v[0], v[2], v[3]].append(k)
    want = {}
    for g in by.values():
        if len(g) < 2: continue
        g.sort(key=lambda k: (int(all_[k].get('lv') or 0), int(k)))
        lab = labels([all_[k] for k in g])
        for k in g:
            chain = {str(c[0]) for c in all_[k].get('ch', [])}
            if set(g) - {k} <= chain: continue
            want[k] = [index[k][2]] + [[int(o), index[o][4], l] for o, l in zip(g, lab) if o != k]
    old = 0
    for f, d in files.items():
        ch = False
        for k, q in d.items():
            if q.get('w') != want.get(k):
                ch = True; old += 1
                if k in want: q['w'] = want[k]
                else: del q['w']
        if ch and not check: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('%d quests share a name, a zone and a side with another, %d %s' % (len(want), old, 'out of date' if check else 'changed'))
    if check and old and "-v" not in sys.argv: sys.exit('run python3 scripts/quest_twins.py')
    return want


def givers():
    check, recs, old = '--check' in sys.argv, {}, 0
    for f in glob.glob(PUB + '/quest/data/q[0-9]*.json'): recs.update(json.load(open(f, encoding='utf-8')))
    def who(q): s = (recs.get(str(q)) or {}).get('s') or {}; return (s.get('n'), s.get('z')) if s.get('n') else q
    for f in sorted(glob.glob(PUB + '/item/data/i[0-9]*.json')):
        d, ch = json.load(open(f, encoding='utf-8')), False
        for x in d.values():
            src, by, gv = x.get('src') or {}, collections.defaultdict(set), {}
            for l in (src.get('q'), src.get('gq'), (x.get('use') or {}).get('q'), (src.get('mk') or [0] * 4)[3]):
                n = collections.Counter(r[1] for r in l or []); by.clear()
                for r in l or []: by[r[1]].add(who(r[0]))
                for k, c in n.items():
                    if c > 1: gv[k] = max(gv.get(k, 0), len(by[k]))
            if x.get('gv', {}) != gv:
                ch = True; old += 1; x.pop('gv', None)
                if gv: x['gv'] = gv
        if ch and not check: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('givers of the quests on item pages: %d %s' % (old, 'out of date' if check else 'changed'))
    if check and old: sys.exit('run python3 scripts/quest_twins.py')


if __name__ == '__main__':
    w = main(); givers()
    if '-v' in sys.argv:
        for k, v in w.items(): print(k, [x[2] for x in v[1:]])
