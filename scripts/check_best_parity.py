#!/usr/bin/env python3
"""The website and jj Gear give the same best gear (board, 22 Dec): for the same character, level, spec and filters,
the site's Best gear by level (/item/?v=best) and jj Gear's Best gear window name the same item in every slot, with the
same score and the same source. Fails on any difference, and names it.

  1. Data: the jj Gear download (public/downloads/JunhotsGear.zip) carries the data this checkout makes: Data.lua from
     the Gear upgrades page's gear file (scripts/jjgear/build_gear.py), BestData.lua from public/item/data/g.json and
     best.json (scripts/jjgear/build_best.py; both written by scripts/best_gear.py). --fix writes them into the zip, as
     scripts/own-weights/take.sh does when a release takes new weights (so the download never scores with yesterday's weights).
     And the picks are never older than the item list (board, 22 Dec: the lists were of 5 December, and 98 of 174 outfits had
     something better): g.json, roll.json, gx.json and best.json are what scripts/best_gear.py makes of today's gear file.
  2. Lists: every class, spec and side has a list on both sides, and every list the sim hasn't picked says it's an
     estimate (best.json "est": the site's list header, jj Gear's line under the class name).
  3. Picks: every class, spec and side at levels 5-60 step 5 with the default From chips, and three other filter sets
     and two sets of professions at 20, 40 and 60: the site page in Chromium (scripts/best_parity/site_best.cjs) against jj Gear's own Lua
     (scripts/best_parity/addon_best.py).
  4. Your own gear: every class, spec and side at three levels in random gear: both show the same item in every slot, yours
     where it beats the pick (db.js WSBEST.keep, jj Gear's ns.Keeps; board, 22 Dec).
Fix a difference where it comes from (the data or the scoring on one side), never here.
  python3 scripts/check_best_parity.py [--fix] [--data-only] [--quick] [--addon DIR]   (node + playwright, python lupa)
  --data-only: steps 1 and 2 (take.sh: --fix --data-only; the site checks run all four)
  OUTFITS=n (environment): n outfits a list in step 4, for a longer look after a change to the kept rows.
  --addon DIR: an addon folder (JunhotsGear) in place of the download: jj Gear's own test suite runs it on its source."""
import collections, contextlib, io, json, os, random, subprocess, sys, tempfile, zipfile
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
PUB = os.path.join(REPO, 'public')
ZIP = os.path.join(PUB, 'downloads', 'JunhotsGear.zip')
LEVELS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]   # (the board's 10-60 step 5, and 5: weapons not trained yet)
DEFAULT_SRC = 55          # quests, dungeons, crafted, vendors, rares (db.js BSRC; jj Gear's DEFAULT_SRC: the same)
OTHER_SRC = [1, 63, 53]   # quests only; everything with the auction house; no dungeons
# professions (worn only with one, made only by you): the list keeps a pick a profession you have can still reach
PROFS = ['Engineering=120,Tailoring=300', 'Leatherworking=225,Blacksmithing=300,Enchanting=50']
fails = []
ADDON = os.path.abspath(sys.argv[sys.argv.index('--addon') + 1]) if '--addon' in sys.argv else None

def zip_files():
    if ADDON:
        return {'JunhotsGear/' + n: open(os.path.join(ADDON, n), 'rb').read() for n in ('Data.lua', 'BestData.lua') if os.path.exists(os.path.join(ADDON, n))}
    with zipfile.ZipFile(ZIP) as z:
        return {n: z.read(n) for n in z.namelist()}

def build(tmp):
    py = sys.executable
    for tool, out, args in [('build_gear.py', 'Data.lua', ['-']), ('build_best.py', 'BestData.lua', ['-'])]:
        subprocess.run([py, os.path.join(HERE, 'jjgear', tool)] + args + [os.path.join(tmp, out)], check=True, stdout=subprocess.DEVNULL)
    return {n: open(os.path.join(tmp, n), 'rb').read() for n in ('Data.lua', 'BestData.lua')}

def check_items(tmp):
    """The items the picks are chosen from = the gear file the Gear upgrades page loads, today's."""
    import best_gear
    GDB, d = best_gear.gear_db(), os.path.join(tmp, 'pub')
    with contextlib.redirect_stdout(io.StringIO()): best_gear.write(GDB, d)
    old = [n for n in ('g', 'roll', 'gx', 'best') if open(os.path.join(d, 'item/data/%s.json' % n)).read() != open(os.path.join(PUB, 'item/data/%s.json' % n)).read()]
    if old: fails.append('data: the picks\' items are older than the item list (public/item/data/%s.json): run python3 scripts/best_gear.py' % '.json, '.join(old))
    # (ranks you hand in for the next: only the last is a pick, two of them stood in the two trinket slots, 23 Dec)
    ids, name = json.load(open(os.path.join(PUB, 'item/data/g.json')))['i'], {str(g['i']): g['n'] for g in GDB['items']}
    ranks = sorted(name[i] for i in ids if 'Insignia Rank' in name.get(i, ''))
    if ranks != ['Frostwolf Insignia Rank 6', 'Stormpike Insignia Rank 6']: fails.append('data: ranks of the Insignia in the picks: %s' % ranks)
    if not old: print("data: the picks are made from today's item list (%d items)" % len(GDB['items']))

def check_data(tmp):
    files, want = zip_files(), build(tmp)
    stale = [n for n in want if files.get('JunhotsGear/' + n) != want[n]]
    if stale and '--fix' in sys.argv and not ADDON:
        for n in stale: files['JunhotsGear/' + n] = want[n]
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for fn in sorted(files):
                zi = zipfile.ZipInfo(fn, date_time=(2026, 1, 1, 0, 0, 0)); zi.compress_type = zipfile.ZIP_DEFLATED
                z.writestr(zi, files[fn])
        open(ZIP, 'wb').write(buf.getvalue())
        print('data: wrote %s into the jj Gear download' % ', '.join(stale))
    elif stale:
        fails.append('data: %s %s not what this checkout makes (scripts/jjgear%s)' % (ADDON or 'the jj Gear download\'s', ', '.join(stale), '' if ADDON else '; --fix writes it'))
    else:
        print('data: %s Data.lua and BestData.lua are this checkout\'s' % ('the addon\'s' if ADDON else 'the download\'s'))

def check_lists():
    W = json.load(open(os.path.join(PUB, 'item/data/w.json')))['W']
    est = json.load(open(os.path.join(PUB, 'item/data/best.json')))['est']
    all_ = ['%s:%s' % (cls, sp) for cls in W for sp in W[cls]]
    # (no fight of a tank's or a healer's is measured yet: their picks say so)
    for k in all_:
        if k.split(':')[1] in ('protection', 'bear', 'restoration', 'holy', 'discipline', 'survivalmelee') and k not in est: fails.append('lists: %s is not marked as an estimate (best_gear.py EST)' % k)
    for k in est:
        if k not in all_: fails.append('lists: %s is marked as an estimate and has no scores' % k)
    print('lists: %d class and spec lists, %d of them estimates' % (len(all_), len(est)))
    return W

NAME = {'Head': 'head', 'Neck': 'neck', 'Shoulder': 'shoulder', 'Back': 'back', 'Chest': 'chest', 'Wrist': 'wrist', 'Hands': 'hands',
        'Waist': 'waist', 'Legs': 'legs', 'Feet': 'feet', 'Finger': 'finger', 'Trinket': 'trinket', 'Two-hand': 'hands2', 'Main hand': 'hands2',
        'Off hand': 'hands2', 'Ranged': 'ranged', 'Relic': 'ranged'}
GROUP = {'head': 'head', 'neck': 'neck', 'shoulder': 'shoulder', 'back': 'back', 'chest': 'chest', 'wrist': 'wrist', 'hands': 'hands',
         'waist': 'waist', 'legs': 'legs', 'feet': 'feet', 'finger1': 'finger', 'finger2': 'finger', 'trinket1': 'trinket', 'trinket2': 'trinket',
         'mainhand': 'hands2', 'offhand': 'hands2', 'ranged': 'ranged'}

CID = {'WARRIOR': 1, 'PALADIN': 2, 'HUNTER': 3, 'ROGUE': 4, 'PRIEST': 5, 'SHAMAN': 7, 'MAGE': 8, 'WARLOCK': 9, 'DRUID': 11}
INV = {1: [1], 2: [2], 3: [3], 16: [15], 5: [5], 20: [5], 6: [6], 7: [7], 8: [8], 9: [9], 10: [10], 11: [11, 12], 12: [13, 14], 13: [16], 21: [16], 17: [16],
       22: [17], 14: [17], 23: [17], 15: [18], 25: [18], 26: [18]}
LIMITS = json.load(open(os.path.join(HERE, 'data', 'limits.json')))
DW = {'ROGUE': 10, 'WARRIOR': 20, 'HUNTER': 20}   # (nobody holds two weapons before Dual Wield: gear-score.js DUAL_WIELD_LEVEL)
def worn_cases(W, quick):
    # one random outfit a case (always the same ones): what the class can wear at that level, about one slot in five empty; good
    # pieces often enough that yours win a slot now and then; one in three with the pieces of an item set on (its bonus counts),
    # one in three with a weapon of the list in the other hand, one in four with few sources on (slots with no pick)
    sets = json.load(open(os.path.join(PUB, 'item/data/sets.json')))
    sets = [v[1] for k, v in sorted(sets.items()) if any(b[1] for b in v[2])]
    wj = json.load(open(os.path.join(PUB, 'item/data/w.json')))
    pool = json.load(open(os.path.join(PUB, 'item/data/g.json')))['i']
    items = {}
    for n in range(100):
        for i, x in json.load(open(os.path.join(PUB, 'item/data/i%02d.json' % n))).items():
            if i in pool and x.get('st') and x.get('inv') in INV and not any(k.startswith('Unique') for t in x.get('tt', []) for k in t[:1]): items[int(i)] = x
    def hands(c, s, side, L):   # the two best one-handers you could have there, near enough (the list's own, most often)
        w = next((w for up, w in W[c][s]['b'] if L <= up), W[c][s]['b'][-1][1])
        def open_(i):
            return any(k[2] in (0, side) and not (k[3] and not k[3] & (1 << (CID[c] - 1))) and k[1] <= L and k[0] != 'b' for k in pool[str(i)][4])
        sc = lambda i: sum(v * w.get(k, 0) for k, v in items[i]['st'].items()) + (pool[str(i)][1] or 0) * w.get('dps', 0)
        return sorted((i for i in items if items[i]['inv'] == 13 and items[i]['s'] in wj['wprof'][str(CID[c])] and (items[i].get('rl') or 0) <= L and open_(i)), key=lambda i: (-sc(i), i))[:2]
    out = []
    for c in W:
        cid = str(CID[c])
        can = [i for i, x in sorted(items.items()) if not (x.get('cm') and not x['cm'] & (1 << (CID[c] - 1)))
               and not (x['c'] == 4 and 1 <= x['s'] <= 4 and x['inv'] != 16 and x['s'] > int(wj['aprof'][cid])) and not (x['c'] == 4 and x['s'] >= 6)
               and not (x['c'] == 2 and x['s'] not in wj['wprof'][cid])]
        for s in W[c]:
            for side in (1, 2):
                for L, turn in [(L, n) for L in ((30,) if quick else (18, 34, 58)) for n in range(int(os.environ.get('OUTFITS', 1)))]:
                    rnd, slots, two = random.Random('%s %s %d %d' % (c, s, side, L) + (' %d' % turn if turn else '')), collections.defaultdict(list), False
                    for i in can:
                        if items[i]['inv'] == 22 and L < DW.get(c, 99): continue   # (the game puts no weapon in the off hand of a class that can't hold two: a warlock with one, 26 Dec)
                        if L - 15 <= (items[i].get('rl') or 0) <= L or (items[i].get('il') or 0) in range(L, L + 12) and (items[i].get('rl') or 0) <= L:
                            for g in INV[items[i]['inv']]: slots[g].append(i)
                    worn = {}
                    for g in sorted(slots):
                        if rnd.random() < 0.2 or (g == 17 and two): continue
                        # (the best of a few by item level: good gear)
                        i = max(rnd.sample(slots[g], min(len(slots[g]), rnd.choice([1, 8, 40]))), key=lambda i: (items[i].get('il') or 0, i))
                        if i in worn.values(): continue
                        worn[g] = i
                        if g == 16: two = items[i]['inv'] == 17
                    if rnd.random() < 0.33:
                        own = [x for x in ([i for i in ids if i in items and i in can and (items[i].get('rl') or 0) <= L] for ids in sets) if len(x) > 1]
                        for i in (rnd.choice(own) if own else []):
                            if INV[items[i]['inv']][0] < 11: worn[INV[items[i]['inv']][0]] = i
                    # (nobody wears two of a limit group, two battle seals: the game refuses the second)
                    group = {i: k for k, (n, l) in LIMITS.items() for i in l}
                    for g in sorted(worn):
                        if any(h < g and worn[h] in group and group[worn[h]] == group.get(worn[g]) for h in worn): worn.pop(g); break
                    h = [i for i in hands(c, s, side, L) if items[i]['inv'] == 13 and i in can]
                    if h and rnd.random() < 0.33:
                        i = rnd.choice(h); g = rnd.choice([16, 17] if 17 in worn and items[worn[17]]['c'] == 2 else [16])
                        if items.get(worn.get(16), {}).get('inv') == 17: worn.pop(17, None)
                        if i not in worn.values(): worn[g] = i
                        if worn.get(17) == i and rnd.random() < 0.3: worn.pop(16, None)   # (the list's weapon in the off hand, the main hand empty)
                        if 16 in worn and items[worn[16]]['inv'] == 17: worn.pop(17, None)
                    out.append([c, s, side, L, rnd.choice([4, 16, 32, 1]) if rnd.random() < 0.25 else DEFAULT_SRC, '', worn] + ([turn] if turn else []))
    # (an off hand open to you and no weapon to go with it: it stands alone, a row never keeps a worse one unsaid: 23 Dec)
    out.append(['MAGE', 'frost', 2, 18, 16, '', {16: 2020, 17: 281318}, 'one hand'])
    # (two of a set and its third piece in four slots: no row counts the bonus twice; three of it, one of them with a better pick:
    # a row names a piece: 23 Dec)
    c = {2: 12059, 3: 22241, 6: 16713, 7: 15065, 8: 12553, 9: 22204, 10: 16712, 11: 18302, 12: 22255, 13: 280060, 14: 19120, 15: 11626, 16: 11684, 17: 18310, 18: 12653}
    out.append(['ROGUE', 'combat', 2, 60, DEFAULT_SRC, '', c, 'two of a set'])
    out.append(['ROGUE', 'combat', 2, 60, DEFAULT_SRC, '', dict(c, **{'1': 16707, '5': 287020}), 'three of a set'])
    # (a set the list takes whole, Rotmender's Raiment for a healer of 20: none of it worn, one, two and all three of its pieces, nothing on: 24 Dec)
    one = {5: 252493, 8: 252444, 10: 252499}   # (the best single pieces there)
    for t, w in (('none of it on', one), ('one on', dict(one, **{'5': 286978})), ('two on', {5: 286978, 10: 286979, 8: 252444}),
                 ('all on', {5: 286978, 10: 286979, 6: 286980}), ('nothing on', {16: 2020})):
        out.append(['SHAMAN', 'restoration', 2, 20, DEFAULT_SRC, '', {int(k): v for k, v in w.items()}, t])
    # (Ironfeather Armor for a Balance druid of 55, both pieces on: the set stays, though another chest does more by itself)
    out.append(['DRUID', 'balance', 2, 55, DEFAULT_SRC, '', {3: 15067, 5: 15066}, 'both on'])
    # (only one crafted Artisan's Tier piece at a time: each of a class's four on, good gear beside it: 24 Dec)
    tier = json.load(open(os.path.join(HERE, 'data', 'limits.json')))['708'][1]
    for c, s in (('WARLOCK', 'demonology'), ('HUNTER', 'survival'), ('ROGUE', 'combat'), ('PRIEST', 'holy'), ('PALADIN', 'holy'), ('WARRIOR', 'protection'), ('SHAMAN', 'restoration')):
        side = 1 if c == 'PALADIN' else 2
        base = next(x[6] for x in out if x[:3] == [c, s, side] and x[3] == (30 if quick else 58))
        by = {}
        for i in tier:
            if i in items and items[i]['cm'] & (1 << (CID[c] - 1)): by.setdefault(items[i]['inv'], i)
        for v, i in sorted(by.items()): out.append([c, s, side, 60, DEFAULT_SRC, '', {**base, INV[v][0]: i}, 'tier %d' % i])
    return out
def limits_broken(got):
    # the game's own limits of one ("Unique-Equipped: Artisan's Tier (1)"): no list names two of a kind (29 of 58 lists at 60 did until 24 Dec)
    g = {i: k for k, (n, l) in json.load(open(os.path.join(HERE, 'data', 'limits.json'))).items() for i in l}
    return [(k, l) for k, rows in got.items() for l in [[r['id'] for r in rows or [] if r['id'] in g]] if len({g[i] for i in l}) < len(l)]

def compare_worn(site, addon):
    bad, n, up, kept, steps = [], 0, 0, collections.Counter(), [0, 0]
    def show(rows, group):
        got = collections.defaultdict(list)
        for r in rows:
            if r['id']: got[group[r.get('name') or r['slot']]].append((r['id'], bool(r.get('keep'))))
        return {g: sorted(v) for g, v in got.items()}
    for k, rows in site.items():
        if not ':worn' in k: continue
        a, b = show(rows, NAME), show(addon[k], GROUP)
        for g in sorted(set(GROUP.values())):
            n += 1; kept[g] += sum(1 for r in a.get(g, []) if r[1])
            if [r[0] for r in a.get(g, [])] != [r[0] for r in b.get(g, [])]: bad.append((k, g, 'site', a.get(g, []), 'jj Gear', b.get(g, [])))
        # a set the list takes whole: which pieces are missing, the soonest first, and what all of it does against what you wear
        P, Q = {r['id']: r['step'] for r in rows if r.get('step')}, {r['id']: r['step'] for r in addon[k] if r.get('step')}
        for i in sorted(set(P) | set(Q)):
            u, v = P.get(i), Q.get(i); steps[1 if u and u[1] else 0] += 1
            if not u or not v or u[:2] != v[:2] or u[3] != v[3] or not u[1] and abs(u[2] - v[2]) > 0.01: bad.append((k, 'whole set', i, 'site', u, 'jj Gear', v))
        # the number beside a pick: the same two scores (rings and trinkets, and a pair against a two-hander, have their own rule)
        num = {r['id']: r['up'] for r in addon[k] if r.get('up') and GROUP[r['slot']] not in ('finger', 'trinket')}
        for r in rows:
            u, v = r.get('up'), num.get(r['id'])
            if not u or not v or r['id'] in [x['id'] for x in rows if x.get('mate')]: continue
            up += 1
            if any(abs(p - q) > 0.002 + 1e-4 * abs(q) for p, q in zip(u, v)): bad.append((k, r['name'], r['id'], 'the gain: site', u, 'jj Gear', v))
    if up < n / 10: bad.append(('only %d gains compared' % up,))
    print('whole sets: %d pieces to get and %d worn, their gains and order compared' % tuple(steps))
    if not all(steps): bad.append(('no set to get or none worn whole in any case: this step no longer tests them', steps))
    return bad, n, kept

def compare_beside(site, addon):
    # what no row can count on: the roll beside it, and what a source you switched off has better (WSBEST.beside, ns.Beside)
    bad, n, seen = [], 0, collections.Counter()
    for k, rows in site.items():
        A, B = collections.defaultdict(list), collections.defaultdict(list)
        for r in rows:
            for w, f in (('roll', 'sure'), ('more', 'more'), ('alone', 'alone'), ('all', 'all')):
                if r[f]: A[NAME[r['name']]].append((w, r[f][0], r[f][1], -1e9 if r[f][2] is None else r[f][2], r[f][3], r[f][4]))
        for r in addon.get(k) or []:
            for w in ('roll', 'more', 'alone', 'all'):
                if r.get(w): B[GROUP[r['slot']]].append((w,) + tuple(r[w]))
        for g in sorted(set(A) | set(B)):
            a, b = sorted(A[g]), sorted(B[g]); n += 1
            for x in b: seen[x[0]] += 1; seen['pair'] += x[4] != 0
            if g in ('finger', 'trinket'):   # one ring is no tip for two fingers (board, 26 Dec: Emperor's Seal on both rows)
                for who, l in (('site', a), ('jj Gear', b)):
                    ids = [x[1] for x in l if x[0] in ('roll', 'more')]; seen['two'] += len(ids) > 1
                    if len(ids) != len(set(ids)): bad.append((k, g, 'one item in both rows', who, l))
            if [x[:3] + x[4:] for x in a] != [x[:3] + x[4:] for x in b] or any(abs(x[3] - y[3]) > 0.01 for x, y in zip(a, b)): bad.append((k, g, 'site', a, 'jj Gear', b))
    return bad, n, seen

def compare(site, addon, places):
    stats, ex = collections.Counter(), collections.defaultdict(list)
    for k, srows in site.items():
        if ':worn' in k: continue
        arows = addon.get(k)
        if arows is None:
            stats['no list in jj Gear'] += 1; ex['no list'].append(k); continue
        S, A = collections.defaultdict(list), collections.defaultdict(list)
        for r in srows:
            if r['id']: S[NAME[r['name']]].append(r)
        for r in arows:
            if r['id']: A[GROUP[r['slot']]].append(r)
        for g in sorted(set(GROUP.values())):
            stats['slots'] += 1
            sr, ar = sorted(S[g], key=lambda r: r['id']), sorted(A[g], key=lambda r: r['id'])
            if [r['id'] for r in sr] != [r['id'] for r in ar]:
                stats['different item'] += 1; ex['item ' + g].append((k, [r['id'] for r in sr], [r['id'] for r in ar])); continue
            for a, b in zip(sr, ar):
                if abs(a['sc'] - b['sc']) > 1e-6:
                    stats['different score'] += 1; ex['score ' + g].append((k, a['id'], a['sc'], b['sc']))
                s = a['s']; kind = s[0]
                # what the source line says: the quest, boss, vendor, rare or profession, and the place (any monster: the place)
                name = s[4] if kind in 'qdvrc' else ''
                place = places[s[5]] if kind in 'qdtvr' and isinstance(s[5], int) and 0 <= s[5] < len(places) else ''
                aname = b['a'] if kind in 'qdvrc' else ''
                aplace = b['b'] if kind in 'qdtvr' else ''
                if kind != b['kind'] or str(name) != str(aname) or str(place) != str(aplace):
                    stats['different source'] += 1; ex['source ' + g].append((k, a['id'], [kind, name, place], [b['kind'], aname, aplace]))
    return stats, ex

def check_picks(W, tmp):
    quick = '--quick' in sys.argv
    cases = [[c, s, side, L, DEFAULT_SRC] for c in W for s in W[c] for side in (1, 2) for L in (LEVELS if not quick else [5, 10, 15, 30, 60])]
    if not quick:
        cases += [[c, s, side, L, m] for m in OTHER_SRC for c in W for s in W[c] for side in (1, 2) for L in (20, 40, 60)]
        cases += [[c, s, side, L, DEFAULT_SRC, p] for p in PROFS for c in W for s in W[c] for side in (1, 2) for L in (20, 40, 60)]
    else: cases += [[c, s, 2, 40, DEFAULT_SRC, PROFS[0]] for c in W for s in W[c]]
    own = worn_cases(W, quick)
    if os.environ.get('SIXTY'):   # (only the lists at 60: a quick look while working on them)
        cases = [[c, s, side, 60, m] for c in W for s in W[c] for side in (1, 2) for m in (DEFAULT_SRC, 63)]; own = [x for x in own if x[3] == 60]
    cases += own
    cf = os.path.join(tmp, 'cases.json'); json.dump(cases, open(cf, 'w'))
    if ADDON: src = os.path.dirname(ADDON)
    else:
        src = os.path.join(tmp, 'addon')
        with zipfile.ZipFile(ZIP) as z: z.extractall(src)
    so, ao = os.path.join(tmp, 'site.json'), os.path.join(tmp, 'addon.json')
    site = subprocess.run(['node', os.path.join(HERE, 'best_parity', 'site_best.cjs'), PUB, cf, so])
    addon = subprocess.run([sys.executable, os.path.join(HERE, 'best_parity', 'addon_best.py'), ADDON or os.path.join(src, 'JunhotsGear'), cf, ao])
    if site.returncode != 0 or addon.returncode != 0:
        fails.append('picks: the site page or jj Gear could not be run (above)'); return
    places = json.load(open(os.path.join(PUB, 'item/data/g.json')))['p']
    got = json.load(open(so))
    beside = {k[:-7]: v for k, v in got.items() if k.endswith('|beside')}
    got = {k: v for k, v in got.items() if not k.endswith('|beside')}
    # a slot the sim never tried is filled by score, never left empty: rogues and warriors have a bow, gun or thrown weapon (22 Dec)
    none = [k for k, rows in got.items() if not ':worn' in k and k.split(':')[0] in ('ROGUE', 'WARRIOR') and int(k.split(':')[3]) >= 20 and k.split(':')[4] == str(DEFAULT_SRC)
            and not any(NAME[r['name']] == 'ranged' and r['id'] for r in rows)]
    if none: fails.append('picks: no ranged weapon for %d rogue and warrior lists, e.g. %s' % (len(none), none[:3]))
    # nobody gets a weapon for the off hand before Dual Wield
    dw, inv = DW, {int(i): x[7] for i, x in json.load(open(os.path.join(PUB, 'item/data/index.json')))['i'].items()}
    early = [(k, r['id']) for k, rows in got.items() if not ':worn' in k and int(k.split(':')[3]) < dw.get(k.split(':')[0], 99)
             for r in rows if r['name'] == 'Off hand' and inv.get(r['id']) in (13, 22)]
    if early: fails.append('picks: a weapon in the off hand before Dual Wield in %d lists, e.g. %s' % (len(early), early[:3]))
    # a vendor's item the game gives no required level is on no list before the level of the vendor's zone (best_gear.py vendor_lv):
    # a level 1 Priest was sent to Gorn One Eye in Felwood (reviewer, 23 Dec)
    far = {16768: 45, 208424: 10, 276274: 30}   # Furbolg Medicine Pouch (Felwood), Sun Shades (Booty Bay, by boat), Surfer Shoes (the fishing contest's)
    soon = [(k, r['id']) for k, rows in got.items() if not ':worn' in k for r in rows if int(k.split(':')[3]) < far.get(r['id'], 0)]
    if soon: fails.append('picks: a vendor far above your level in %d lists, e.g. %s' % (len(soon), soon[:3]))
    ag = json.load(open(ao))
    for who, x in (('the site', got), ('jj Gear', ag)):
        two = limits_broken(x)
        if two: fails.append("picks: %s names two of a kind the game allows one of in %d lists, e.g. %s" % (who, len(two), two[:3]))
    if not any(r['id'] in json.load(open(os.path.join(HERE, 'data', 'limits.json')))['708'][1] for k, rows in got.items() if k.split(':')[3] == '60' for r in rows): fails.append("picks: no Artisan's Tier piece in any list at 60: this step no longer tests the limit")
    diff, n, kept = compare_worn(got, ag)
    print('your own gear: %d outfits, %d slots, %d of them yours (%s): %d differ' % (len(own), n, sum(kept.values()), ', '.join('%s %d' % x for x in sorted(kept.items()) if x[1]), len(diff)))
    for d in diff[:12]: print('  ', *d)
    if diff: fails.append('your own gear: %d slots differ between the site and jj Gear' % len(diff))
    if not (sum(kept.values()) if quick else all(kept[g] for g in ('finger', 'hands2', 'chest'))): fails.append('your own gear: no ring, weapon or chest of yours wins a slot: this step no longer tests them (%s)' % dict(kept))
    diff, n, seen = compare_beside(beside, ag)
    print('beside the rows: %d slots with a roll (%d) or better from a source switched off (%d), two together in %d, a set\'s piece better alone in %d, a whole set of yours beaten together in %d: %d differ' % (n, seen['roll'], seen['more'], seen['pair'], seen['alone'], seen['all'], len(diff)))
    for d in diff[:12]: print('  ', *d)
    if diff: fails.append('beside the rows: %d slots differ between the site and jj Gear' % len(diff))
    # no slot says best while something you can get beats it: every item there is, one by one (addon_best.py)
    beaten = [(k, r['beaten']) for k, rows in ag.items() if ':worn' in k for r in rows or [] if r.get('beaten')]
    print('nothing better unsaid: %d of %d outfits have a slot with a better item and no word of it' % (len({k for k, _ in beaten}), len(own)))
    for b in beaten[:12]: print('  ', *b)
    if beaten: fails.append('nothing better unsaid: %d rows (slot, shown, its gain, better item, its gain)' % len(beaten))
    if not seen['pair']: fails.append('beside the rows: no one-hander and off hand beats a row together in any case: this step no longer tests them')
    if not seen['alone']: fails.append("beside the rows: no set's piece better alone in any case: this step no longer tests them")
    if not seen['all'] and not quick: fails.append('beside the rows: no worn set beaten by all the picks together in any case: this step no longer tests them')
    if not seen['two']: fails.append('beside the rows: no two ring or trinket tips together in any case: this step no longer tests them')
    if not (seen['roll'] and seen['more']): fails.append('beside the rows: no roll or no switched-off source in any case: this step no longer tests them')
    stats, ex = compare(got, ag, places)
    bad = stats['different item'] + stats['different score'] + stats['different source'] + stats['no list in jj Gear']
    print('picks: %d cases, %d slots: %d differ (%s)' % (len(cases) - len(own), stats['slots'], bad,
          ', '.join('%s %d' % (k, v) for k, v in sorted(stats.items()) if k != 'slots') or 'none'))
    for g, l in sorted(ex.items(), key=lambda kv: -len(kv[1])):
        print('  %-16s %4d  e.g. %s' % (g, len(l), l[:3]))
    if bad: fails.append('picks: %d differences between the site and jj Gear' % bad)

with tempfile.TemporaryDirectory() as tmp:
    check_items(tmp); check_data(tmp)
    W = check_lists()
    if '--data-only' not in sys.argv and (not fails or '--fix' in sys.argv): check_picks(W, tmp)
for f in fails: print('FAIL ' + f)
print('best gear parity: ' + ('FAIL' if fails else 'ok'))
sys.exit(1 if fails else 0)
