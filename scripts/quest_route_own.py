#!/usr/bin/env python3
"""The level YOUR route takes a quest at, or why it doesn't (24 Dec, board: "On the route at level N" was the middle of all 56 routes, 3 levels or more off on 78 of the Orc
Warlock's 839 quests; quest 2766 said 45, that route takes it at 60).

  python3 scripts/quest_route_own.py [--check]     # after every route data change, with quest_route_levels.py

public/quest/data/route/<Race>-<Class>.json, read by site.js wsRoute() when the site knows your race and class, for quest pages, the Quests list and item pages:
  q  {quest: level you pick it up, or [that, level you hand it in] when they differ}
  m  {quest: minutes later the route would reach 60 with it; 0 = no sooner}, the route builder's own weighing (`left` in the route files)
  x  {quest: number in t}, t = every other reason, in plain words. A quest with none of the three: the page says only "Not on your route"."""
import glob, json, math, os, re, sys

PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public'); OUT = os.path.join(PUB, 'quest/data/route')
SAY = [(r'needs (.+?)(?: \(\d+\))? first, which the route leaves out$', r'Needs \1 first, which the route leaves out too'),
       (r"needs (.+?)(?: \(\d+\))? first, the other faction's quest$", r"Needs \1 first, the other side's quest"),
       (r"needs (.+?)(?: \(\d+\))? first, which this faction can't take$", r"Needs \1 first, which your side can't take"),
       (r'no-faction quest in a zone with no flight master', 'It is in a zone with no flight point of your side'),
       (r'a battleground or raid quest$', 'Battleground and raid quests are not on it'),
       (r'not for this character: needs ([A-Z][\w ]+? \d+) \(a profession\)$', r'Needs \1, and the route counts on no profession'),
       (r'only one of these can be taken: the route takes (.+?)(?: \(\d+\))?$', r'You can take only one of these, the route takes \1'),
       (r'same kind of reward as (.+?)(?: \(\d+\))? on the route', r'The route takes \1, with the same kind of reward'),
       (r'not on the route: a holiday quest', 'Holiday quests are not on it'),
       (r'the route reaches 60 before it could be handed in$', 'You are 60 before you could hand it in'),
       (r'needs an item the route can not get \((.+)\)$', r'Needs \1, which the route does not come by'),
       (r'not on the route: needs level (\d+) to pick up, and the route is at its giver only at level (\d+)$', r'It needs level \1, and the route is at its giver at level \2'),
       (r'not for this character by then: a lead-in to (.+?)(?: \(\d+\))?, which the route takes first', r'It only leads to \1, which the route takes without it')]


def reason(t):
    m = re.search(r'the route reaches 60 (?:about (\d+) min later|about (\d+) s\w* later|(no sooner)) with it$', t)
    if m: return int(m[1]) if m[1] else 1 if m[2] else 0
    for a, b in SAY:
        m = re.match(a, t)
        if m: return m.expand(b)
    return None


def routes():
    for p in sorted(glob.glob(os.path.join(PUB, 'level-route/data/routes/*.json'))):
        if p.endswith('-opt.json'): continue
        d = json.load(open(p, encoding='utf-8')); at, end = {}, {}
        for s in d['steps']:
            if s.get('q') and s.get('t') in ('accept', 'turnin'): (at if s['t'] == 'accept' else end).setdefault(s['q'], math.floor(s.get('lv') or 0))
        q = {str(i): at[i] if end.get(i, at[i]) == at[i] else [at[i], end[i]] for i in sorted(at)}; m, x, t = {}, {}, []
        for i, w in sorted((v for v in (d.get('left') or {}).items() if v[0].isdigit()), key=lambda v: int(v[0])):
            r = reason(w)
            if i in q or r is None: continue
            if isinstance(r, int): m[i] = r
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
