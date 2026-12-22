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
Fix a difference where it comes from (the data or the scoring on one side), never here.
  python3 scripts/check_best_parity.py [--fix] [--data-only] [--quick] [--addon DIR]   (node + playwright, python lupa)
  --data-only: steps 1 and 2 (take.sh: --fix --data-only; the site checks run all three)
  --addon DIR: an addon folder (JunhotsGear) in place of the download: jj Gear's own test suite runs it on its source."""
import collections, io, json, os, subprocess, sys, tempfile, zipfile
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

def compare(site, addon, places):
    stats, ex = collections.Counter(), collections.defaultdict(list)
    for k, srows in site.items():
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
    none = [k for k, rows in got.items() if k.split(':')[0] in ('ROGUE', 'WARRIOR') and int(k.split(':')[3]) >= 20 and k.split(':')[4] == str(DEFAULT_SRC)
            and not any(NAME[r['name']] == 'ranged' and r['id'] for r in rows)]
    if none: fails.append('picks: no ranged weapon for %d rogue and warrior lists, e.g. %s' % (len(none), none[:3]))
    stats, ex = compare(got, json.load(open(ao)), places)
    bad = stats['different item'] + stats['different score'] + stats['different source'] + stats['no list in jj Gear']
    print('picks: %d cases, %d slots: %d differ (%s)' % (len(cases), stats['slots'], bad,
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
