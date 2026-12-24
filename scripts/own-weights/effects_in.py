#!/usr/bin/env python3
"""What effects.py measured, into effects.json and own_weights.json: each bracket gets fx = {item: points} and, for the off hand,
fo. gear-score.js G.score and jj Gear's ns.Score add them to the item's own score; an item with an effect and no number here is
"effect not counted". own_weights.py puts effects.json back in after every new run of the probes.
  OW_OUT=<where effects.py wrote> python3 effects_in.py
extra.py's Expertise and Health per 5 sec. and haste.py's haste go in with them (x: the bracket's extra stat weights).
"none" (adds exactly nothing): 0 where some other spec does get something out of it, so the engine knows it and this spec never
sets it off; else the engine doesn't know the effect: left out."""
import datetime, glob, json, os
import own_weights as OW
WM = os.path.dirname(os.path.abspath(__file__)); FILE = os.path.join(WM, 'effects.json')
# (the tooltip says "chance", the game's files state 100%, and the engine takes them at their word: as unsure as a guess)
STATED = [18321, 274651, 278229, 274647]
# Left out, "effect not counted": Force of Will ("when struck, a chance to reduce all damage taken by 51 for 10 sec.", no chance stated). The
# engine lets it go off on every first hit, once in 30 sec., for +7 to 8% leveling speed from one trinket, and gives a rogue, who is struck as
# well, nothing at all: no number to pick a trinket by (reviewer 0.2.66)
OUT = {'11810'}


def num(v): return int(v) if v == int(v) else v


def haste_in(W, cls, spec, x, even):
    t = W.setdefault(cls, {}).setdefault(spec, {}); ups = list(x)
    for n, up in enumerate(ups):
        near = [x[u] for u in ups[max(0, n - 1):n + 2] if u != '60'] if even and up != '60' else [x[up]]
        q = t.setdefault(up, {}).setdefault('x', {}); q.pop('haste', None); v = round(sum(near) / len(near), 2)
        if v > 0.05: q['haste'] = v   # (less reads "+0.0")
        if not q: del t[up]['x']


def main():
    out = os.environ['OW_OUT']; R = {}
    for f in sorted(glob.glob(os.path.join(out, 'fx_*.json'))):
        cls, spec = os.path.basename(f)[3:-5].split('_'); R[(cls, spec)] = {up: {h: {i: [min(v[0], v[3])] + v[1:] if len(v) > 3 else v for i, v in x.items()} if h != 'none' else x for h, x in r.items()} for up, r in json.load(open(f)).items()}   # (v[3]: effects.py --cap)
    for v in R.values():
        for r in v.values():
            for h in ('fx', 'fo'): r[h] = {i: x for i, x in r[h].items() if i not in OUT}
            r['none'] = [i for i in r['none'] if str(i) not in OUT]
    # (worth nothing to anybody: our rotations never press its Use, Cannonball Runner's cannon, so it was never measured: left out)
    some = {i for v in R.values() for r in v.values() for h in ('fx', 'fo') for i, x in r[h].items() if x[0] > 0}
    for v in R.values():
        for r in v.values():
            for h in ('fx', 'fo'): r[h] = {i: x for i, x in r[h].items() if i in some}
    known = {i for v in R.values() for r in v.values() for h in ('fx', 'fo') for i in r[h]}
    E = json.load(open(FILE)) if os.path.exists(FILE) else {'W': {}}
    for (cls, spec), v in R.items():
        off = {str(i) for r in v.values() for i in r['none']} & known; t = {}
        ups = sorted(v, key=int)
        for n, up in enumerate(ups):
            # (a bracket counts twice, its neighbours once each: the dice even out; level 60, a boss, by itself)
            r = v[up]; near = [(r, 2)] + ([(v[u], 1) for u in ups[max(0, n - 1):n + 2] if u not in (up, '60')] if up != '60' else [])
            b = {h: {i: num(round(sum(q[h][i][0] * k for q, k in near if i in q[h]) / sum(k for q, k in near if i in q[h]), 1)) for i in sorted(r[h], key=int)} for h in ('fx', 'fo')}
            for h in b:   # (a weapon's own cap in this bracket holds, whatever the neighbours say)
                for i in b[h]:
                    if len(r[h][i]) > 3: b[h][i] = min(b[h][i], num(r[h][i][3]))
            b['fx'].update({i: 0 for i in sorted(off, key=int) if i not in b['fx']})
            t[up] = {h: x for h, x in b.items() if x}
        E['W'].setdefault(cls, {})[spec] = t
    for f in glob.glob(os.path.join(out, 'extra_*.json')):
        cls, spec = os.path.basename(f)[6:-5].split('_'); x = json.load(open(f)); t = E['W'].setdefault(cls, {}).setdefault(spec, {})
        ups = list(x)
        for n, up in enumerate(ups):   # (one bracket alone is noisy: with its neighbours, level 60, a boss, by itself)
            near = [x[u] for u in ups[max(0, n - 1):n + 2] if u != '60'] if up != '60' else [x[up]]
            v = {k: round(sum(q.get(k, 0) for q in near) / len(near), 2) for k in x[up]}
            t.setdefault(up, {})['x'] = {k: a for k, a in v.items() if a > 0}
    for f in glob.glob(os.path.join(out, 'haste_*_*.json')):   # (haste.py: what 1% attack and casting speed is worth)
        cls, spec = os.path.basename(f)[6:-5].split('_'); x = {up: v[0] for up, v in json.load(open(f)).items()}; haste_in(E['W'], cls, spec, x, True)
    p = os.path.join(out, 'haste_tanks.json')
    if os.path.exists(p):   # (tank_heal.py's way has the neighbours in it already)
        for cls, v in json.load(open(p)).items():
            for spec, x in v.items(): haste_in(E['W'], cls, spec, x, False)
    p = os.path.join(out, 'assumed.json')
    if os.path.exists(p): E['guess'] = sorted(i for i in set(json.load(open(p))) | set(STATED) if str(i) in known)
    E = {'why': 'What item effects are worth in points of the score, measured in the leveling sim (effects.py). guess = worth that rests on '
                "the engine's one number for how often an uncounted chance on hit goes off.",
         'date': datetime.date.today().isoformat(), 'guess': E.get('guess', []), 'W': E['W']}
    json.dump(E, open(FILE, 'w'), separators=(',', ':'))
    q = os.path.join(WM, 'own_weights.json'); own = json.load(open(q)); own['W'] = OW.effects(own['W']); own['meta']['effects'] = E['date']
    json.dump(own, open(q, 'w'), indent=1)
    print('%d specs, %d items with a worth, %d of them rest on a guess' % (len(R), len(known), len(E['guess'])))


if __name__ == '__main__': main()
