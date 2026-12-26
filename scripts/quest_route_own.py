#!/usr/bin/env python3
"""The level YOUR route takes a quest at, or why it doesn't (24 Dec, board: "On the route at level N" was the middle of all 56 routes, 3 levels or more off on 78 of the Orc
Warlock's 839 quests; quest 2766 said 45, that route takes it at 60).

  python3 scripts/quest_route_own.py [--check]     # after every route data change, with quest_route_levels.py

public/quest/data/route/<Race>-<Class>.json, read by site.js wsRoute() when the site knows your race and class, for quest pages, the Quests list and item pages:
  q  {quest: level you pick it up, or [that, level you hand it in] when they differ}
  m  {quest: minutes later the route would reach 60 with it; 0 = no sooner, -1 = later}, the route builder's own weighing (`left` in the route files);
     [minutes, name, number, 1 = and more] when it was weighed together with the quests before it
  x  {quest: number in t}, t = every other reason, in plain words; [before, name, number, after] around a quest. A quest with none of the three: the page says only "Not on your route"."""
import glob, json, math, os, re, sys

PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public'); OUT = os.path.join(PUB, 'quest/data/route')
# a reason of the route files -> the page's words. Q = a quest's name (a link on the page), # = the rest as it stands. A kind that is not here shows only "Not on your route"
SAY = [(r'needs (?P<q>.+) first, which the route leaves out$', 'Needs Q first, which the route leaves out too'),
       (r"needs (?P<q>.+) first, the other faction's quest$", "Needs Q first, the other side's quest"),
       (r"needs (?P<q>.+) first, which this faction can't take$", "Needs Q first, which your side can't take"),
       (r'no-faction quest in a zone with no flight master', 'It is in a zone with no flight point of your side'),
       (r'a battleground or raid quest$', 'Battleground and raid quests are not on it'),
       (r'not for this character: needs (?P<x>[A-Z][A-Za-z ]+ \d+) \(a profession\)$', "Needs #, the route doesn't count on professions"),
       (r'only one of these can be taken: the route takes (?P<q>.+)$', 'You can take only one of these, the route takes Q'),
       (r'same kind of reward as (?P<q>.+) on the route', 'The route takes Q, with the same kind of reward'),
       (r'not on the route: a holiday quest', 'Holiday quests are not on it'),
       (r'the route reaches 60 before it could be handed in$', 'You are 60 before you could hand it in'),
       (r'slower: .*; with it you are 60 before the last dungeon, class or gear quests of the route$', 'With it you are 60 before the last dungeon, class or gear quests'),
       (r'needs an item the route can not get \((?P<x>.+)\)$', 'Needs #, which the route does not come by'),
       (r'not for this character by then: a lead-in to (?P<q>.+), which the route takes first', 'It only leads to Q, which the route takes without it')]
SLOW = r'slower: .*?(?: \(with (?P<w>.+)\))?; the route reaches 60 (?:about (?P<m>\d+) (?P<u>min|s|seconds) later|no sooner) with it$'
MOST = 60   # longer than an hour: no number, some of those were weighed wrong (board, 24 Dec: 20 seconds of work, "1647 min later")


def quests():
    out = {}
    for f in glob.glob(os.path.join(PUB, 'quest/data/q[0-9][0-9].json')): out.update(json.load(open(f, encoding='utf-8')))
    return out


def number(name, i, Q, by):
    """the quest a reason names, seen from quest i: "Facing the Truth (93041)", the only one of that name, or the one in its chain; 0 = can't tell"""
    m = re.match(r'(.+?) \((\d+)\)$', name)
    if m and m[2] in Q: return m[1], int(m[2])
    l = by.get(name) or []; r = Q.get(i) or {}
    near = [x[0] for k in ('pa', 'po', 'pv', 'nx', 'ch') for x in r.get(k) or [] if x[1] == name and str(x[0]) != i]
    return name, l[0] if len(l) == 1 else near[0] if len(set(near)) == 1 else 0


def several(s, by):
    """"A Fishy Peril, Storm, Earth, and Fire" -> the names, each once"""
    l = []
    while s:
        n = next((s[:j] for j in range(len(s), 0, -1) if (j == len(s) or s[j:j + 2] == ', ') and s[:j] in by), None)
        if not n: break
        l += [n] * (n not in l); s = s[len(n) + 2:]
    return l


def reason(t, i, Q, by):
    """minutes, or [minutes, quest name, its number, 1 = more quests], or [words before, quest name, its number, words after], or words, or None. Minutes: 0 = no sooner, -1 = longer, no number"""
    m = re.match(SLOW, t)
    if m:
        n = 0 if not m['m'] else 1 if m['u'] != 'min' else int(m['m']); n = -1 if n > MOST else n; l = several(m['w'], by) if m['w'] else []
        return [n, *number(l[0], i, Q, by), int(len(l) > 1)] if l else n
    for a, b in SAY:
        m = re.match(a, t)
        if m and 'q' in m.groupdict(): return [b.split('Q', 1)[0], *number(m['q'], i, Q, by), b.split('Q', 1)[1]]
        if m: return b.replace('#', m['x']) if 'x' in m.groupdict() else b
    return None


def routes():
    Q = quests(); by = {}
    for i, q in Q.items(): by.setdefault(q['n'], []).append(int(i))
    for p in sorted(glob.glob(os.path.join(PUB, 'level-route/data/routes/*.json'))):
        if p.endswith('-opt.json'): continue
        d = json.load(open(p, encoding='utf-8')); at, end = {}, {}
        for s in d['steps']:
            if s.get('q') and s.get('t') in ('accept', 'turnin'): (at if s['t'] == 'accept' else end).setdefault(s['q'], math.floor(s.get('lv') or 0))
        q = {str(i): at[i] if end.get(i, at[i]) == at[i] else [at[i], end[i]] for i in sorted(at)}; m, x, t = {}, {}, []
        for i, w in sorted((v for v in (d.get('left') or {}).items() if v[0].isdigit()), key=lambda v: int(v[0])):
            r = reason(w, i, Q, by)
            if i in q or r is None: continue
            if isinstance(r, int) or isinstance(r, list) and isinstance(r[0], int): m[i] = r
            else:
                if r not in t: t.append(r)
                x[i] = t.index(r)
        yield '%s-%s' % (d['race'], d['cls']), {'q': q, 'm': m, 'x': x, 't': t}


def main(check):
    bad, names = [], set()
    if not check: os.makedirs(OUT, exist_ok=True)
    for n, d in routes():
        p = os.path.join(OUT, n + '.json'); names.add(n + '.json'); s = json.dumps(d, ensure_ascii=False, separators=(',', ':'))
        if os.path.exists(p) and open(p, encoding='utf-8').read() == s: continue
        bad.append(n)
        if not check: open(p, 'w', encoding='utf-8').write(s)
    for f in sorted(set(os.listdir(OUT) if os.path.isdir(OUT) else []) - names):
        bad.append(f + ' has no route')
        if not check: os.remove(os.path.join(OUT, f))
    js = open(os.path.join(PUB, 'assets/site.js'), encoding='utf-8').read(); m = re.search(r"var ROUTES = '([^']*)'", js); have = ' '.join(sorted(n[:-5] for n in names))
    if not m or m[1] != have: bad.append("site.js ROUTES is not the list of routes: '%s'" % have)
    return bad, len(names)


if __name__ == '__main__':
    check = '--check' in sys.argv; b, n = main(check); print('\n'.join(b[:6] + ['%d of %d routes %s' % (len(b), n, 'out of step with the quest pages: python3 scripts/quest_route_own.py' if check else 'written')])); sys.exit(1 if check and b else 0)
