#!/usr/bin/env python3
"""The website and jj Gear give the same best gear (board, 22 Dec): for the same character, level, spec and filters,
the site's Best gear by level (/item/?v=best) and jj Gear's Best gear window name the same item in every slot, with the
same score and the same source. Fails on any difference, and names it.

  1. Data: the jj Gear download (public/downloads/JunhotsGear.zip) carries the data this checkout makes: Data.lua from
     the Gear upgrades page's gear file (scripts/jjgear/build_gear.py), BestData.lua from public/item/data/g.json and
     best.json (scripts/jjgear/build_best.py; both written by scripts/best_gear.py). --fix writes them into the zip, as
     scripts/own-weights/take.sh does when a release takes new weights (so the download never scores with yesterday's weights).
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
import collections, io, json, os, random, subprocess, sys, tempfile, zipfile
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
    BJ = json.load(open(os.path.join(PUB, 'item/data/best.json')))
    n = 0
    for cls in W:
        for sp in W[cls]:
            for side in (1, 2):
                n += 1
                if '%s:%s:%d' % (cls, sp, side) not in BJ['T'] and '%s:%s' % (cls, sp) not in BJ['est']:
                    fails.append('lists: %s %s side %d has no sim list and is not marked as an estimate (best_gear.py EST)' % (cls, sp, side))
    for k in BJ['est']:
        c, sp = k.split(':')
        if any('%s:%d' % (k, s) in BJ['T'] for s in (1, 2)):
            fails.append('lists: %s has a sim list now, so take it out of best_gear.py EST (its picks are no estimate)' % k)
    print('lists: %d class, spec and side lists, %d of them estimates' % (n, 2 * len(BJ['est'])))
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
def worn_cases(W, quick):
    # one random outfit a case (always the same ones): what the class can wear at that level, about one slot in five empty; good
    # pieces often enough that yours win a slot now and then; one in three with the pieces of an item set on (its bonus counts),
    # one in three with a weapon of the list in the other hand, one in four with few sources on (slots with no pick)
    sets = json.load(open(os.path.join(PUB, 'item/data/sets.json')))
    sets = [v[1] for k, v in sorted(sets.items()) if any(b[1] for b in v[2])]
    best = json.load(open(os.path.join(PUB, 'item/data/best.json')))['T']
    def hands(c, s, side, L):
        t = best.get('%s:%s:%d' % (c, s, side))
        if not t: return []
        row = list(t['r'][str(t['f'])])
        for lv in range(t['f'] + 1, max(t['f'], min(t['t'], L)) + 1):
            for k, v in (t['r'].get(str(lv)) or {}).items(): row[int(k) - 1] = v
        return [i for i in row[14:16] if i in items]
    wj = json.load(open(os.path.join(PUB, 'item/data/w.json')))
    pool = json.load(open(os.path.join(PUB, 'item/data/g.json')))['i']
    items = {}
    for n in range(100):
        for i, x in json.load(open(os.path.join(PUB, 'item/data/i%02d.json' % n))).items():
            if i in pool and x.get('st') and x.get('inv') in INV and not any(k.startswith('Unique') for t in x.get('tt', []) for k in t[:1]): items[int(i)] = x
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
                    h = [i for i in hands(c, s, side, L) if items[i]['inv'] == 13 and i in can]
                    if h and rnd.random() < 0.33:
                        i = rnd.choice(h); g = rnd.choice([16, 17] if 17 in worn and items[worn[17]]['c'] == 2 else [16])
                        if items.get(worn.get(16), {}).get('inv') == 17: worn.pop(17, None)
                        if i not in worn.values(): worn[g] = i
                        if worn.get(17) == i and rnd.random() < 0.3: worn.pop(16, None)   # (the list's weapon in the off hand, the main hand empty)
                        if 16 in worn and items[worn[16]]['inv'] == 17: worn.pop(17, None)
                    out.append([c, s, side, L, rnd.choice([4, 16, 32, 1]) if rnd.random() < 0.25 else DEFAULT_SRC, '', worn] + ([turn] if turn else []))
    return out

def compare_worn(site, addon):
    bad, n, up, kept = [], 0, 0, collections.Counter()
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
        # the number beside a pick: the same two scores (rings and trinkets, and a pair against a two-hander, have their own rule)
        num = {r['id']: r['up'] for r in addon[k] if r.get('up') and GROUP[r['slot']] not in ('finger', 'trinket')}
        for r in rows:
            u, v = r.get('up'), num.get(r['id'])
            if not u or not v or r['id'] in [x['id'] for x in rows if x.get('mate')]: continue
            up += 1
            if any(abs(p - q) > 0.002 + 1e-4 * abs(q) for p, q in zip(u, v)): bad.append((k, r['name'], r['id'], 'the gain: site', u, 'jj Gear', v))
    if up < n / 10: bad.append(('only %d gains compared' % up,))
    return bad, n, kept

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
    own = worn_cases(W, quick); cases += own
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
    # a slot the sim never tried is filled by score, never left empty: rogues and warriors have a bow, gun or thrown weapon (22 Dec)
    none = [k for k, rows in got.items() if not ':worn' in k and k.split(':')[0] in ('ROGUE', 'WARRIOR') and int(k.split(':')[3]) >= 20 and k.split(':')[4] == str(DEFAULT_SRC)
            and not any(NAME[r['name']] == 'ranged' and r['id'] for r in rows)]
    if none: fails.append('picks: no ranged weapon for %d rogue and warrior lists, e.g. %s' % (len(none), none[:3]))
    # nobody gets a weapon for the off hand before Dual Wield (rogues 10, warriors and hunters 20: gear-score.js DUAL_WIELD_LEVEL)
    dw, inv = {'ROGUE': 10, 'WARRIOR': 20, 'HUNTER': 20}, {int(i): x[7] for i, x in json.load(open(os.path.join(PUB, 'item/data/index.json')))['i'].items()}
    early = [(k, r['id']) for k, rows in got.items() if not ':worn' in k and int(k.split(':')[3]) < dw.get(k.split(':')[0], 99)
             for r in rows if r['name'] == 'Off hand' and inv.get(r['id']) in (13, 22)]
    if early: fails.append('picks: a weapon in the off hand before Dual Wield in %d lists, e.g. %s' % (len(early), early[:3]))
    ag = json.load(open(ao))
    diff, n, kept = compare_worn(got, ag)
    print('your own gear: %d outfits, %d slots, %d of them yours (%s): %d differ' % (len(own), n, sum(kept.values()), ', '.join('%s %d' % x for x in sorted(kept.items()) if x[1]), len(diff)))
    for d in diff[:12]: print('  ', *d)
    if diff: fails.append('your own gear: %d slots differ between the site and jj Gear' % len(diff))
    if not all(kept[g] for g in ('finger', 'hands2', 'chest')): fails.append('your own gear: no ring, weapon or chest of yours wins a slot: this step no longer tests them (%s)' % dict(kept))
    stats, ex = compare(got, ag, places)
    bad = stats['different item'] + stats['different score'] + stats['different source'] + stats['no list in jj Gear']
    print('picks: %d cases, %d slots: %d differ (%s)' % (len(cases) - len(own), stats['slots'], bad,
          ', '.join('%s %d' % (k, v) for k, v in sorted(stats.items()) if k != 'slots') or 'none'))
    for g, l in sorted(ex.items(), key=lambda kv: -len(kv[1])):
        print('  %-16s %4d  e.g. %s' % (g, len(l), l[:3]))
    if bad: fails.append('picks: %d differences between the site and jj Gear' % bad)

with tempfile.TemporaryDirectory() as tmp:
    check_data(tmp)
    W = check_lists()
    if '--data-only' not in sys.argv and (not fails or '--fix' in sys.argv): check_picks(W, tmp)
for f in fails: print('FAIL ' + f)
print('best gear parity: ' + ('FAIL' if fails else 'ok'))
sys.exit(1 if fails else 0)
