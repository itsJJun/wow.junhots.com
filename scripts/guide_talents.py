#!/usr/bin/env python3
"""The leveling build of each class guide as the Guide addon reads it -> scripts/data/guide-talents.json (0.3.164):
{ class: { "spec": name, "steps": [[talent node, its rank after this step, first level, why], ...], "trees": [[every node of a tree], ...] } },
the steps in the order the guide takes them, a tree's nodes in the order the planner's links count them (0: a talent that is gone).
  python3 scripts/guide_talents.py
Sources: the guides' own plans (public/<class>-guide/data/guide.json, the Warlock's in its page) and the talent planner's data (public/data/)
for the game's node numbers. Run again after class_guides.py or talent_update.py."""
import json, os, re
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(os.path.dirname(HERE), 'public')

def planner():
    f = re.search(r'src="/(data/talent-planner-DATA-\w+\.js)"', open(os.path.join(PUB, 'talent-planner', 'index.html'), encoding='utf-8').read()).group(1)
    s = open(os.path.join(PUB, f), encoding='utf-8').read()
    return json.JSONDecoder().raw_decode(s[s.index('{'):])[0]['classes']

def slots(t):   # (as the page's own slots(): a talent that went keeps its place in links)
    r = [n['id'] for n in t['nodes']]
    for i in t.get('gone', []): r.insert(i, 0)
    return r

def warlock():
    s = open(os.path.join(PUB, 'warlock-guide', 'index.html'), encoding='utf-8').read()
    b = s[s.index('const PLAN = [') + 14:]; b = b[:b.index('\n].map(')]
    rows = re.findall(r"\[(\d+), (\d+), '((?:[^'\\]|\\.)*)', '((?:[^'\\]|\\.)*)'\]", b)
    assert len(rows) == b.count('\n  ['), 'a Warlock step not read'
    un = lambda t: t.replace("\\'", "'")
    return 'Demonology', [[int(a), int(z), un(n), un(w)] for a, z, n, w in rows]

out = {}
for c in planner():
    nodes = {n['n']: n for t in c['tabs'] for n in t['nodes'] if n}
    if c['id'] == 'WARLOCK': spec, plan = warlock()
    else:
        d = json.load(open(os.path.join(PUB, c['id'].lower() + '-guide', 'data', 'guide.json'), encoding='utf-8')); spec, plan = d['spec']['name'], d['plan']
    have, steps, lv = {}, [], 10
    for s in plan:
        a, z, name, why = s[:4]
        assert a == lv, (c['id'], name, 'a level left out'); lv = z + 1
        n = nodes[name]   # (KeyError: the guide names a talent the game no longer has)
        have[name] = have.get(name, 0) + z - a + 1
        assert have[name] <= n['max'], (c['id'], name, have[name], n['max'])
        steps.append([n['id'], have[name], a, why])
    assert lv == 61, (c['id'], 'ends at', lv - 1)
    out[c['name']] = {'spec': spec, 'steps': steps, 'trees': [slots(t) for t in c['tabs']]}
p = os.path.join(HERE, 'data', 'guide-talents.json')
json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, separators=(',', ':'))
print(len(out), 'classes', {k: len(v['steps']) for k, v in out.items()}, os.path.getsize(p))
