#!/usr/bin/env python3
"""Collect the sims' brackets (out_<class>.json) into own_weights.json and, with --into gear_db.json, put them in the Gear
upgrades data (W: class -> spec -> {'b': [[up to level, {stat: weight}], ...]}) so the page scores items with our weights."""
import datetime, glob, json, os, subprocess, sys
WM = os.path.dirname(os.path.abspath(__file__))
ENG = os.environ.get('MSE_ENGINE', '')
WAND = {'MAGE', 'PRIEST', 'WARLOCK'}
TUNED = os.path.join(WM, 'tuned.json')
EFFECTS = os.path.join(WM, 'effects.json')
SPEED = {'speed', 'ohSpeed', 'rangedSpeed'}   # weapon speed weights can be below 0 (faster is better)

def aliases(st):
    """Item stats the sims test as one stat: spell-only crit (splcritPct) is a caster's or healer's crit; ranged-only hit
    (rgdhitPct) is a ranged hunter's hit (the sims put hit on melee and ranged at once)."""
    if 'critPct' in st and 'splpwr' in st and 'atkpwr' not in st: st.setdefault('splcritPct', st['critPct'])
    if 'hitPct' in st and 'rgdatkpwr' in st: st.setdefault('rgdhitPct', st['hitPct'])
    return st


def collect():
    W = {}
    for f in sorted(glob.glob(os.path.join(os.environ.get('OW_OUT', os.path.join(WM, 'out')), 'out_*.json'))):
        for cls, specs in json.load(open(f)).items():
            for spec, v in specs.items():
                b = []
                for up, st in v['b']:
                    st = dict(st)
                    if cls in WAND and 'wandDps' in st and 'rangedDps' not in st: st['rangedDps'] = st.pop('wandDps')  # a wand is the ranged slot
                    st.pop('wandDps', None)
                    if cls == 'DRUID' and 'atkpwr' in st: st.setdefault('feratkpwr', st['atkpwr'])   # "+N Attack Power in Cat, Bear..." forms
                    aliases(st)
                    b.append([up, {k: round(x, 2) for k, x in st.items() if round(x, 2) > 0 or (k in SPEED and round(x, 2) != 0)}])
                W.setdefault(cls, {})[spec] = {'b': b, 'role': v.get('role', 'damage')}
    commit = subprocess.run(['git', '-C', ENG, 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
    man = json.load(open(os.path.join(ENG, 'data/manifest.json')))
    meta = {'date': datetime.date.today().isoformat(), 'engine': 'MythicSim Forever engine (MIT)', 'commit': commit[:12],
            'build': man.get('client_build', ''),
            'model': 'leveling: kills per hour (damage), dungeon pulls per hour (tanks, healers)'}
    if os.path.exists(TUNED): meta['tuned'] = json.load(open(TUNED))['date']
    return {'meta': meta, 'W': effects(hold(tuned(W)))}

def tuned(W):
    """tuned.json: brackets whose weights were tuned on whole sets of gear in the sim (tune.py, learn.py, tuned.py) stand in
    the probes' place."""
    if not os.path.exists(TUNED): return W
    for cls, specs in json.load(open(TUNED))['W'].items():
        for spec, t in specs.items():
            if spec in W.get(cls, {}): W[cls][spec]['b'] = [[up, dict(t[str(up)]['w']) if str(up) in t else st] for up, st in W[cls][spec]['b']]
    return W

def effects(W):
    """effects.json: what an item's effect is worth to a spec (effects.py, effects_in.py), as fx and fo (off hand) in each bracket,
    and the stats only extra.py measures."""
    if not os.path.exists(EFFECTS): return W
    E = json.load(open(EFFECTS))['W']
    for cls, specs in W.items():
        for spec, x in specs.items():
            for up, st in x['b']:
                e = dict(E.get(cls, {}).get(spec, {}).get(str(up), {}))
                for k in ('fx', 'fo', 'exprtng', 'healthrgn', 'haste'): st.pop(k, None)
                st.update(e.pop('x', {})); st.update(e)
    return W

def hold(W):
    """held.json: brackets (up to level from..to) held while a sim reading is open (README): copied from the run's own
    `copy` bracket, or kept at the values stored in `b`."""
    H = json.load(open(os.path.join(WM, 'held.json')))['W']
    for cls, specs in H.items():
        for spec, h in specs.items():
            if spec not in W.get(cls, {}): continue
            b = W[cls][spec]['b']
            keep = dict((up, st) for up, st in (h.get('b') or [])) or {up: dict(st) for up, st in b if up == h.get('copy')}
            src = (lambda up: keep[up]) if h.get('b') else (lambda up: dict(keep[h['copy']]))
            W[cls][spec]['b'] = [[up, src(up) if h['from'] <= up <= h.get('to', 99) else st] for up, st in b]
    # the two rules check_weights.py keeps (5, 6), also for what the probes read: mana never counts as much as Agility for a
    # hunter under 30 (it buys a shot now and then), and Spirit never passes Agility for hunters and rogues
    for cls in ('HUNTER', 'ROGUE'):
        for spec, x in W.get(cls, {}).items():
            # "+18 Attack Power" on gear is melee and ranged attack power: the game's equip spells state both (23 Dec; the probes
            # raise the two apart, and at 60 the melee half is worth nothing to a hunter). Strength is one point of the melee half
            if cls == 'HUNTER':
                for up, st in x['b']:
                    if st.get('rgdatkpwr'): st['atkpwr'] = round(st.get('str', 0) + st['rgdatkpwr'], 3)
                    # a hunter at range swings neither weapon: their damage counts a hair, so of two plain swords the better one is told
                    if spec != 'survivalmelee' and st.get('rangedDps') and st.get('dps', 0) < 0.015 * st['rangedDps']:
                        st['dps'] = round(0.015 * st['rangedDps'], 3)
                        if up >= 20: st['ohDps'] = round(0.5 * st['dps'], 3)
            # up to level 9 a monster falls to three or four shots: the probe reads the step from four to three, not what a slower
            # bow does (30 points per 0.1 s, at 14 it is 3: a grey bow of 2.7 dps beat a green rifle of 5.0). The next bracket's
            if cls == 'HUNTER' and len(x['b']) > 1 and x['b'][0][0] < 10 and 'rangedSpeed' in x['b'][1][1]: x['b'][0][1]['rangedSpeed'] = x['b'][1][1]['rangedSpeed']
            for up, st in x['b']:
                agi = st.get('agi', 0)
                if cls == 'HUNTER' and 20 <= up <= 29 and spec != 'survivalmelee':
                    for k, m in (('spi', 0.8), ('manargn', 0.8)) + (() if spec == 'marksmanship' else (('int', 0.14),)):
                        if st.get(k, 0) > m * agi: st[k] = round(m * agi, 3)
                if up >= 10 and spec != 'survivalmelee' and st.get('spi', 0) > 0.95 * agi: st['spi'] = round(0.95 * agi, 3)
    return W

if __name__ == '__main__':
    out = collect()
    dst = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else os.path.join(WM, 'own_weights.json')
    json.dump(out, open(dst, 'w'), indent=1)
    print('wrote', dst, sum(len(v) for v in out['W'].values()), 'specs', out['meta'])
    if '--into' in sys.argv:
        p = sys.argv[sys.argv.index('--into') + 1]; D = json.load(open(p))
        miss = [(c, s) for c, v in D['W'].items() for s in v if s not in out['W'].get(c, {})]
        assert not miss, 'no own weights for %s' % miss
        D['W'] = {c: {s: {'b': x['b']} for s, x in v.items()} for c, v in out['W'].items()}
        D['meta']['weights'] = out['meta']
        json.dump(D, open(p, 'w'), separators=(',', ':')); print('merged into', p)
