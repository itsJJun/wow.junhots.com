"""The fastest whole set of gear the fight simulator can find, level by level (5 Dec).

A measuring tool: own-weights/tune.py and learn.py ask it what the item scores should pick. The site and jj Gear showed its
lists until 22 Dec; now the item score picks every list, so no list is older than its items (scripts/best_gear.py).

Linear weights can't see a stat stop paying (rogue 28 at 65 Spirit: +10 Spirit = +0.000% kills/hour, +10 Agility = +2.0%),
so the list starts from the weight picks and lets the full-set sim (gen.kph, the same model the weights come from) swap
armor pieces where that levels faster. To keep it affordable it walks the levels in order:
  - start from the better of last level's set and this level's weight picks (judged in the sim),
  - try alternatives in every slot (up to MAXALT within NEAR of the slot's top weight score) at a full check level
    (each weight bracket's first level and every FULL_EVERY levels), otherwise only items that just became available.
  python3 best_table.py CLASS:spec[,CLASS:spec...] [side=1|2|both] [from=10] [to=60]
Writes table/<CLASS>_<spec>_<side>.json: {L: {ids:[...], k: kills/hour, kw: weights' kills/hour, sims: n}}."""
import json, os, sys, time
argv = sys.argv[1:]; sys.argv = sys.argv[:1]
import pool as T
NEAR = 0.80; MAXALT = 5; FULL_EVERY = 5; GAIN = 1.0005
VERSION = 2   # 2: weapon setups judged in the sim too, full levels search twice (5 Dec: Fury 12 lost 0.34% to FLB's dual wield)
WEIGHTS_ONLY = False
OUT = os.environ.get('BT_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')

def armor_slot(x): return T.ARMOR_SLOTS.get(x['v'])

# ---- warlocks: their own sim (lvl.kph with the pet), the same one their weights come from ----
LOCK_KEY = {'splpwr': 'sp', 'spldmg': 'sp', 'shasplpwr': 'shadow', 'firsplpwr': 'fire', 'int': 'int', 'spi': 'spi', 'sta': 'sta',
            'manargn': 'mp5', 'hitPct': 'hitP', 'critPct': 'critP', 'armor': 'armor', 'healthrgn': 'hp5', 'haste': 'haste'}
LOCK = None
def lock_judge(C, L, a):
    global LOCK
    if LOCK is None:
        import importlib.util, lvl, run_class
        LOCK = dict(lvl=lvl, rc=run_class, base=json.load(open(T.OW + '/apl_lock3.json')), destro=json.load(open(T.OW + '/apl_destro.json')))
        orig = lvl.request
        def spread(*x, **kw):   # fight lengths spread like the other classes' judge (JUDGE_DUR_VAR), so cast counts don't step
            r = orig(*x, **kw); r['encounter']['durationVariation'] = round(T.JUDGE_DUR_VAR * r['encounter']['duration'], 2); return r
        lvl.request = spread
    lvl, rc = LOCK['lvl'], LOCK['rc']
    g = {}; wand = 0.0; by_id = {}
    for slot, x, kind in a:
        x = T.OURS_BY_ID.get(x['i'], x)
        if slot == 'wand': wand = x['w'][0]; continue
        st = {}
        for k, v in (x.get('st') or {}).items():
            kk = LOCK_KEY.get(k)
            if kk and (kk in lvl.STAT or kk in lvl.PSEUDO or kk in ('hp5', 'haste')): st[kk] = st.get(kk, 0) + v
        for k, v in st.items(): g[k] = g.get(k, 0) + v
        if slot is not None and x['i'] % 9000000 in EFFECTS: by_id[slot] = (x['i'], {k: v for k, v in st.items() if k != 'hp5'})
    g = {k: (round(v * 2) / 2 if k in lvl.PSEUDO else round(v)) for k, v in g.items() if v and (k in lvl.STAT or k in lvl.PSEUDO or k in ('hp5', 'haste'))}
    sp = C['lock']
    tal = rc.talents_at(sp['talents'], sp['main'], L); pet = 'Imp' if L < 10 else 'Voidwalker' if L < 20 else 'Succubus'
    rot = LOCK['destro'] if sp.get('destro') else LOCK['base']
    if L not in C.setdefault('typical', {}):   # how often a second mob joins: as on typical gear (pool.typical)
        t, _ = rc.kit('WARLOCK', C['spec'], L)
        for k, v in rc.weapon_caster('WARLOCK', C['spec'], L)[0].items(): t[k] = t.get(k, 0) + v
        C['typical'][L] = lvl.kph(L, {k: v for k, v in t.items() if k != 'heal' and (k in lvl.STAT or k in lvl.PSEUDO)}, tal, pet, rot, wand=rc.wand_dps(L))[1]
    lvl.WORN = by_id
    try: return lvl.kph(L, g, tal, pet, rot, typical=C['typical'][L], wand=wand)[0]
    finally: lvl.WORN = {}; lvl.GAP = 0
LOCK_SPECS = {'affliction': {'talents': '05520320135201351--0550005003', 'main': 0},
              'demonology': {'talents': '02-0025003231020301351-0550005003', 'main': 1},
              'destruction': {'talents': '2522-0050203001-155030510310005', 'main': 2, 'destro': True}}
def lock_cfg(spec):
    return dict(cls='WARLOCK', spec=spec, race='RaceOrc', wsets=['2h', 'held'], wand=True, lock=LOCK_SPECS[spec])

# armor and trinkets with an effect go into the fight by their id, so that the effect counts (weapons always do); inventory type -> slot
SLOT = {1: 0, 2: 1, 3: 2, 16: 3, 5: 4, 20: 4, 9: 5, 10: 6, 6: 7, 7: 8, 8: 9, 11: 10, 12: 12}
EFFECTS = set(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../data/effect_items.json'))))
def worn(a):
    out, two = [], {}
    for s, x, k in a:
        if s is None and x.get('c') == 4 and x['i'] % 9000000 in EFFECTS and x['v'] in SLOT:
            n = two[x['v']] = two.get(x['v'], -1) + 1; s = SLOT[x['v']] + n
        out.append((s, x, k))
    return out

def judge(C, L, a, n):
    n[0] += 1; f = lock_judge if C.get('lock') else T.judge; b = worn(a)
    try: return f(C, L, b)
    except RuntimeError:   # (an armor piece the engine won't take: its stats alone)
        if b == a: raise
        return f(C, L, a)

def weapon_sets(pool, w, C):
    """Each weapon setup the class can use (two-hander, two weapons, shield, held item), as the weights pick it."""
    out = []
    for ws in C.get('wsets') or []:
        ws_entries = [p for p in T.picks(pool, w, dict(C, wsets=[ws])) if p[0] is not None]
        if ws_entries and ws_entries not in out: out.append(ws_entries)
    return out

def improve(C, L, a, by, w, fresh, n, pool=None, passes=1):
    """Weapon setup, then armor pieces, swapped while the sim says it's faster. fresh = item ids worth trying (None = any)."""
    best = judge(C, L, a, n)
    if pool is not None:
        for ws in weapon_sets(pool, w, T.classes.at(C, L)):
            cur = [p for p in a if p[0] is not None]
            if [p[1]['i'] for p in ws] == [p[1]['i'] for p in cur]: continue
            c = [p for p in a if p[0] is None] + ws; k = judge(C, L, c, n)
            if k > best * GAIN: best, a = k, c
    for _ in range(passes):
        a0 = [p[1]['i'] for p in a]
        a, best = armor_pass(C, L, a, by, w, fresh, n, best)
        if [p[1]['i'] for p in a] == a0: break
    return a, best

def armor_pass(C, L, a, by, w, fresh, n, best):
    for j in range(len(a)):
        s, x, kind = a[j]
        if s is not None: continue   # weapons: their setup is judged in improve()
        taken = {y['i'] for _, y, _ in a}; top = T.score(x, w)
        alts = [y for y in by.get(armor_slot(x), []) if y['i'] not in taken and T.score(y, w) >= NEAR * top and (fresh is None or y['i'] in fresh)]
        for y in sorted(alts, key=lambda y: -T.score(y, w))[:MAXALT]:
            c = list(a); c[j] = (s, y, kind); k = judge(C, L, c, n)
            if k > best * GAIN: best, a = k, c
    return a, best

def run(cls, spec, side, lo, hi):
    C = lock_cfg(spec) if cls == 'WARLOCK' else T.classes.ALL[cls][spec]; cid = T.CLASS_ID[cls]
    T.CID_NOW[0] = cid; T.RACE_NOW[0] = T.RACE_BIT.get(C['race'], 1)
    path = os.path.join(OUT, '%s_%s_%d.json' % (cls, spec, side))
    res = json.load(open(path)) if os.path.exists(path) else {}
    allp = []
    for x in T.D['items']:
        o = T.ours_obtain(x, side)
        if o is not None: allp.append(dict(x, r=o, st=x.get('st') or {}))
    brk = {u + 1 for u, _ in T.W[cls][spec]['b']}
    prev = None; seen = set()
    for L in range(lo, hi + 1):
        pool = [x for x in allp if T.usable(x, cid, L, C['race'])]
        ids = {x['i'] for x in pool}; fresh = ids - seen; seen = ids
        if str(L) in res and res[str(L)].get('v') == VERSION: prev = [(s, T.OURS_BY_ID.get(i) and dict(T.OURS_BY_ID[i], st=T.OURS_BY_ID[i].get('st') or {}), k) for s, i, k in res[str(L)]['set']]; continue
        t = time.time(); n = [0]
        w = T.bracket(T.W[cls][spec], L)
        by = {}
        for x in pool:
            if x['c'] == 4 and armor_slot(x): by.setdefault(armor_slot(x), []).append(x)
        aw = T.picks(pool, w, T.classes.at(C, L)); kw = 0.0 if WEIGHTS_ONLY else judge(C, L, aw, n)
        a = aw
        if prev and not WEIGHTS_ONLY:   # last level's armor with this level's weapons (weapons follow the weights)
            c = [p for p in prev if p[0] is None and p[1]['i'] in ids] + [p for p in aw if p[0] is not None]
            if len([p for p in c if p[0] is None]) == len([p for p in aw if p[0] is None]):
                kc = judge(C, L, c, n)
                if kc > kw * GAIN: a = c
        full = L == lo or L in brk or (L - lo) % FULL_EVERY == 0
        if WEIGHTS_ONLY: k = kw   # tanks and healers: their sims score pulls survived / healing, not kills; weights pick
        else: a, k = improve(C, L, a, by, w, None if full else fresh | {p[1]['i'] for p in aw}, n, pool, 2 if full else 1)
        res[str(L)] = dict(set=[(s, x['i'], kind) for s, x, kind in a], k=round(k, 3), kw=round(kw, 3), sims=n[0], full=full, v=VERSION, how='weights' if WEIGHTS_ONLY else 'sim')
        json.dump(res, open(path, 'w'), separators=(',', ':'))
        print('%s %s side %d L%d: weights %.2f -> %.2f (%+.2f%%) %d sims %.0fs%s' % (cls, spec, side, L, kw, k, 100 * (k / kw - 1) if kw else 0, n[0], time.time() - t, ' full' if full else ''), flush=True)
        prev = a

if __name__ == '__main__':
    opt = dict(a.split('=', 1) for a in argv[1:] if '=' in a)
    sides = [1, 2] if opt.get('side', 'both') == 'both' else [int(opt['side'])]
    WEIGHTS_ONLY = opt.get('weights') == '1'
    os.makedirs(OUT, exist_ok=True)
    for cs in argv[0].split(','):
        cls, spec = cs.split(':')
        for side in sides: run(cls, spec, side, int(opt.get('from', 10)), int(opt.get('to', 60)))
