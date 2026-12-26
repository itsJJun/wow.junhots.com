#!/usr/bin/env python3
"""Junhots Guide (in-game level route addon): build /downloads/JunhotsGuide.zip from the site's route files.

  python3 scripts/guide_addon.py            # run by build_site.py after the level route data is copied
  WF_SRC=/path/to/project python3 scripts/guide_addon.py

The addon's code and art come from <WF_SRC>/guide-addon/src/JunhotsGuide (Core.lua, UI.lua, Map.lua, media/).
Its route data (Data_*.lua) is made here from public/level-route/data, so every route update on the site also gives
a fresh addon with the same route, line for line.
Also writes /downloads/JunhotsGuide.json: the addon version, the data version and each route's version. The level
route page compares it with what the addon saved (JunhotsGuide.lua) and says when your addon's route is older.
The zip has fixed file dates, so it only changes when the addon or the route does.
"""
import collections, glob, hashlib, io, json, math, os, re, subprocess, sys, tempfile, zipfile

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
ADDON = os.path.join(SRC, 'guide-addon/src/JunhotsGuide')
DATA = os.path.join(PUB, 'level-route/data')
NAME = 'JunhotsGuide'
JJ_ACCENT = '4fa8e2'   # the jjWoW accent (Jun's logo, 22 Dec; earlier e0a54c): the toc's "jj" colour
GEAR_PAGE = os.path.join(PUB, 'gear-upgrades/index.html')   # its data file: the items + our own stat weights the page uses
SKIP_MEDIA = {'Inter-Regular.ttf'}   # not used by the addon (Medium reads better at game sizes). (Plan.lua ships empty: the website writes it, and sends it again when an update emptied it)
T = {'accept': 'a', 'turnin': 't', 'do': 'd', 'section': 's', 'hearth': 'h', 'bind': 'b', 'fp': 'f', 'train': 'r', 'note': 'n'}
LINES_RNG = 64   # route lines per bucket of the packed Data_Lines.lua (0.3.138)


def page_stops(ids):
    """The level route page's stops for each route (scripts/guide_page_stops.cjs, the page itself in chromium, a few
    minutes for every route): {route id: [[stop number, [route step index, ...]], ...]}. Kept by a hash of everything the
    page groups from (GUIDE_STOPS_CACHE, default ~/.cache/junhots-guide), so a rebuild on the same data is quick."""
    h = hashlib.sha1()
    # (the page, the scripts it loads, its data, the harness, the route ids and the browser that ran it: review 0.3.153)
    for f in [os.path.join(REPO, x) for x in ('public/level-route/index.html', 'scripts/check-level-route.cjs', 'scripts/guide_page_stops.cjs')] + \
            sorted(glob.glob(os.path.join(REPO, 'public/assets/*.js'))) + \
            sorted(glob.glob(os.path.join(REPO, 'public/level-route/data/**/*.json'), recursive=True)):
        h.update(f.replace(REPO, '').encode()); h.update(open(f, 'rb').read())
    h.update(','.join(ids).encode())
    try:
        pw = subprocess.run(['node', '-e', 'process.stdout.write(require("playwright/package.json").version)'], capture_output=True, text=True, timeout=60).stdout
    except (OSError, subprocess.TimeoutExpired):
        pw = ''
    h.update(('playwright ' + pw).encode())
    cd = os.environ.get('GUIDE_STOPS_CACHE') or os.path.expanduser('~/.cache/junhots-guide')
    cf = os.path.join(cd, 'page-stops-%s.json' % h.hexdigest()[:16])
    if os.path.exists(cf):
        return json.load(open(cf))['routes']
    try:
        r = subprocess.run(['node', os.path.join(REPO, 'scripts', 'guide_page_stops.cjs')], env=dict(os.environ, REPO=REPO, ROUTES=','.join(ids)),
                           capture_output=True, text=True, timeout=3600)
    except OSError as e:
        sys.exit('guide_page_stops.cjs could not start (node and playwright are needed to bake the page\'s stop numbers): %s' % e)
    except subprocess.TimeoutExpired:
        sys.exit('guide_page_stops.cjs ran over an hour (a hung browser?): the page\'s stop numbers were not baked')
    if r.returncode:
        sys.exit('guide_page_stops.cjs failed (the page\'s stop numbers are baked into every build): ' + r.stderr[-2000:])
    out = json.loads(r.stdout)
    missing = [i for i in ids if not out['routes'].get(i)]
    if missing:
        sys.exit('the page gave no stops for ' + ', '.join(missing[:5]))
    os.makedirs(cd, exist_ok=True)
    json.dump(out, open(cf, 'w'))
    return out['routes']


# A route's level on each line and the XP of its hand-ins, short: on the honest levels nearly every line has a level of its
# own, and "line:level" texts put the Guide 0.4 MB over its memory line (0.3.161). One number: a base-36 digit, "~" + 2
# digits or "^" + 4 for bigger ones. Levels: the change from the line before in hundredths, two places as 0, 2, 4 (up) and
# 1, 3, 5 (down). XP: the lines gone on since the last hand-in, then its XP in base 36, a comma after each.
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
def b36n(v, w): return ''.join(B36[(v // 36 ** k) % 36] for k in range(w - 1, -1, -1))
def num_code(v):
    assert 0 <= v < 36 ** 4, v
    return b36n(v, 1) if v < 36 else '~' + b36n(v, 2) if v < 1296 else '^' + b36n(v, 4)
def level_code(lvs):
    out, last = [], 0
    for v in lvs: d = v - last; last = v; out.append(num_code(2 * d if d >= 0 else -2 * d - 1))
    return ''.join(out)
def xp_code(xps):
    out, last = [], 0
    for k, v in enumerate(xps):
        assert not v or v < 36 ** 4, 'an XP too big for four digits'
        if v: out.append(num_code(k + 1 - last) + b36n(v, 4).lstrip('0') + ','); last = k + 1
    return ''.join(out)
def stops_code(sts, steps):
    """A route's page stops as the Guide reads them (Core.lua PageNums): for each stop with route lines, in step order,
    the gap from the last stop's first line to its own (one base-36 digit; "~" + 2 digits, "^" + 4 for longer), after "!"
    + a digit when stop numbers are skipped (a stop of flight master rows only, which the Guide has no line for). Then
    "|" and, the same way, the lines in no page stop that the Guide shows as lines: a flight path the page's travel plan
    takes where the route first passes it (a row of its own), a teleport the page shows as a note."""
    starts = sorted((min(ii), num) for num, ii in sts if ii)
    b36 = lambda v, w: ''.join('0123456789abcdefghijklmnopqrstuvwxyz'[(v // 36 ** k) % 36] for k in range(w - 1, -1, -1))
    out, k, num = [], 0, 0
    for i, n in starts:
        assert n > num, 'page stops out of order'
        skip, gap = n - num - 1, i - k
        # (Core PageNums reads one "!" digit per stop: more than 35 skipped numbers in a row would make it drop the page's
        # stops for the whole route, so the build stops instead. Never seen: at most 1 today. Review 0.3.153 P3)
        assert skip <= 35, 'more than 35 page stop numbers skipped in a row before stop %d' % n
        if skip: out.append('!' + b36(skip, 1))
        out.append(b36(gap, 1) if gap < 36 else ('~' + b36(gap, 2) if gap < 1296 else '^' + b36(gap, 4)))
        k, num = i, n
    inp = {i for _, ii in sts for i in ii}
    gaps, k = [], 0
    for i, x in enumerate(steps):
        if x['t'] in ('fp', 'note') and i not in inp and i > starts[0][0]:
            g = i - k
            gaps.append(b36(g, 1) if g < 36 else ('~' + b36(g, 2) if g < 1296 else '^' + b36(g, 4))); k = i
    return ''.join(out) + ('|' + ''.join(gaps) if gaps else '')


def lua(v):
    if v is None: return 'nil'
    if v is True: return 'true'
    if v is False: return 'false'
    if isinstance(v, int): return str(v)
    if isinstance(v, float): return ('%.2f' % v).rstrip('0').rstrip('.')
    if isinstance(v, str): return '"' + v.replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n') + '"'
    if isinstance(v, list): return '{' + ','.join(lua(x) for x in v) + '}'
    if isinstance(v, dict): return '{' + ','.join(('%s=%s' % (k, lua(x)) if re.match(r'^[A-Za-z_]\w*$', k) else '[%s]=%s' % (lua(k), lua(x))) for k, x in v.items()) + '}'
    raise TypeError(v)


# ---------- packed tables (0.3.138: memory) ----------
# A big data table goes in as text: "\n<key>\t<value as Lua>" entries in a few dozen long strings (buckets), read
# one entry at a time in game the first time it's asked for (Pack.lua). Same Lua text as the table had, so the same values.
def pack_hash(k):
    """A text key's bucket sum: the same as Pack.lua's Hash."""
    b = k.encode('utf-8')
    h = len(b)
    for c in b: h = (h * 31 + c) % 1000003
    return h


QSIDE = {}   # (quest id -> 'A' or 'H': an Alliance-only or Horde-only quest, from the QA build; 0.3.147 side buckets)
# (only when the addon's Pack.lua reads side buckets: an older Pack.lua would never find those entries)
def pack_sides_ok():
    try: return 'function ns.PackDropSide' in open(os.path.join(ADDON, 'Pack.lua'), encoding='utf-8').read()
    except OSError: return False


def pack_lua(name, entries, nb=64, rng=0, side=None):
    """[(key, value's Lua text)] -> the ns.Pack(...) call that makes ns[name]. rng > 0: a key's bucket is key // rng (runs
    of numbers stay together: a route's lines); else key % nb, or pack_hash(key) % nb for text keys.
    side (0.3.147, number keys): {key: 'A' or 'H'}: those entries go in side buckets, which the Guide lets go at login
    for the other side (Pack.lua ns.PackDropSide)."""
    tk = {isinstance(k, str) for k, _ in entries}
    if len(tk) != 1: sys.exit('pack %s: keys must be all numbers or all text' % name)
    tk = tk.pop()
    if rng: nb = max(k for k, _ in entries) // rng + 1
    if side and tk: sys.exit('pack %s: side buckets need number keys' % name)
    bks = {g: [[] for _ in range(nb)] for g in ('', 'A', 'H')} if side else {'': [[] for _ in range(nb)]}
    for k, v in entries:
        ks = k if tk else str(k)
        if not tk and (not isinstance(k, int) or k < 0): sys.exit('pack %s: key %r is not a whole number' % (name, k))
        if any(c in ks for c in '\t\n\r') or any(c in v for c in '\n\r'): sys.exit('pack %s: key %r has a tab or line break' % (name, k))
        bks[(side or {}).get(k, '')][pack_hash(k) % nb if tk else (k // rng if rng else k % nb)].append('\n%s\t%s' % (ks, v))
    def arr(bk):
        out = []
        for b in bk:
            t = ''.join(b)
            if not t: out.append('""'); continue
            lv = 1   # (never level 0: Lua 5.1 refuses "[[" inside [[...]], reviewer 0.3.138)
            while (t + ']' + '=' * lv + ']').find(']' + '=' * lv + ']') != len(t): lv += 1
            out.append('[%s[\n%s]%s]' % ('=' * lv, t, '=' * lv))
        return '{\n%s,\n}' % ',\n'.join(out)
    if side:
        return 'ns.Pack(%s, %d, %d, %s, nil, { A = %s, H = %s })\n' % (lua(name), nb, rng, arr(bks['']), arr(bks['A']), arr(bks['H']))
    return 'ns.Pack(%s, %d, %d, %s%s)\n' % (lua(name), nb, rng, arr(bks['']), ', true' if tk else '')


def lua_unquote(s):
    """A key lua() wrote ("..." with \\ \" \n escapes) -> the text."""
    return re.sub(r'\\(.)', lambda m: '\n' if m.group(1) == 'n' else m.group(1), s[1:-1])


def pack_block(text, name, nb=64):
    """Turn the 'ns.<name> = {' ... '}' block that lua() wrote in a data file into its ns.Pack call (same keys, same
    values). Stops the build if the block isn't plain [key]=value entries."""
    head = 'ns.%s = {\n' % name
    i = text.find(head)
    if i < 0 or text.find(head, i + 1) >= 0: sys.exit('pack %s: no single "%s" block' % (name, head.strip()))
    j, depth, q, ents, st = i + len(head), 1, False, [], i + len(head)
    while True:
        c = text[j]
        if q:
            if c == '\\': j += 1
            elif c == '"': q = False
        elif c == '"': q = True
        elif c == '-' and text[j + 1] == '-': sys.exit('pack %s: a comment inside the table' % name)
        elif c == '{': depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0: ents.append(text[st:j]); break
        elif c == ',' and depth == 1: ents.append(text[st:j]); st = j + 1
        j += 1
    entries = []
    for e in ents:
        e = e.strip()
        if not e: continue
        m = re.match(r'^\[(\d+)\]=(.*)$', e, re.S) or re.match(r'^\[("(?:[^"\\]|\\.)*")\]=(.*)$', e, re.S) or re.match(r'^([A-Za-z_]\w*)=(.*)$', e, re.S)
        if not m: sys.exit('pack %s: an entry that is not [key]=value: %s' % (name, e[:80]))
        k = m.group(1)
        k = int(k) if k.isdigit() else lua_unquote(k) if k.startswith('"') else k
        entries.append((k, ' '.join(x.strip() for x in m.group(2).split('\n')).strip()))
    return text[:i] + pack_lua(name, entries, nb, side=QSIDE if name in SIDED and pack_sides_ok() else None) + text[j + 1:].lstrip('\n')


LOOT_AR = 668 / 1002
def loot_here(steps, Q):
    """The route page's lootHere: a quest that starts from an item the monsters of a nearby stop drop goes in that
    stop (its accept takes the do line's spot) and says "Loot <item> here". Returns {step index: do line's step}."""
    def at(s): return s and s.get('a') and len(s['a']) > 1 and s['a'][1] is not None and not s.get('in') and s['t'] not in ('section', 'note')
    def stop_end(s): return not s or s['t'] in ('section', 'hearth', 'grind')
    def d2(a, b): return math.hypot(a['a'][1] - b['a'][1], (a['a'][2] - b['a'][2]) * LOOT_AR)
    def mobs_near(s, d):
        for o in ((Q.get(str(d.get('q'))) or [None] * 9)[8] or []):
            for l in (o[1] if len(o) > 1 and o[1] else []):
                if l[0] != s['a'][0]: continue
                for k in range(1, len(l) - 1, 2):
                    if math.hypot(l[k] - s['a'][1], (l[k + 1] - s['a'][2]) * LOOT_AR) < 1.5: return True
        return False
    out = {}
    for k, s in enumerate(steps):
        qd = Q.get(str(s.get('q')))
        if s['t'] != 'accept' or not qd or len(qd) < 8 or not qd[7] or not at(s): continue
        for dr in (-1, 1):
            mid, j, n, hit = [], k + dr, 0, False
            while 0 <= j < len(steps) and n < 8:
                d = steps[j]
                if stop_end(d): break
                if not at(d): j += dr; continue
                n += 1
                if d.get('z') != s.get('z'): break
                if d['t'] == 'do' and d.get('q') != s.get('q') and d2(s, d) < 5 and mobs_near(s, d) and all(d2(x, d) < 2.2 for x in mid):
                    if d2(s, d) >= 0.3:
                        s['a'] = list(d['a'])
                        if d.get('w'): s['w'] = list(d['w'])
                    s['lk'] = d.get('q'); out[k] = d; hit = True; break
                mid.append(d); j += dr
            if hit: break
    return out


def left_short(why):
    """The route's reason for leaving a quest out, in a few words (Jun: no text walls)."""
    m = re.match(r'objective about (\d+) min plus travel; the route reaches (\d+) about (\d+) min faster without it$', why)
    if m: return '%s min faster without it' % m.group(3)
    m = re.match(r'not for this character: needs (.+?) (\d+) \(a profession\)$', why)
    if m: return 'needs %s %s' % (m.group(1), m.group(2))
    m = re.match(r'needs (.+), which was dropped$', why)
    if m: return 'needs ' + m.group(1) + ' (off route)'
    if 'holiday' in why: return 'holiday quest'
    # the weigh pass's reasons (6 Dec: every quest on the route or a reason), in a few words
    m = re.match(r'slower: .*; the route reaches 60 (?:about (\d+) min (later with it|sooner without it)|no sooner with it)$', why)
    if m: return '%s min faster without it' % m.group(1) if m.group(1) else 'no faster with it'
    # (24 Dec: a quest that would bring 60 before the route's last dungeon, class or gear quests, which then come after it)
    if re.match(r'slower: .*; with it you are 60 before the last dungeon, class or gear quests of the route$', why): return 'you would be 60 before the last dungeon quests'
    # (6 Dec, route PR 288: "not worth the time: about 108 min for 34582 xp at level 37 (the route earns that in 71 min)":
    # the time it costs over the route's own pace, as before)
    m = re.match(r'not worth the time: about (\d+) min for \d+ xp at level \d+ \(the route earns that in (\d+) min\)$', why)
    if m and int(m.group(1)) > int(m.group(2)): return '%d min faster without it' % (int(m.group(1)) - int(m.group(2)))
    if why.startswith('not worth the time'): return 'not worth the time'
    if why.startswith('quest log full there'): return 'quest log full there'
    if why.startswith(('giver or hand-in place unknown', 'objective place unknown')): return 'no known place'
    if why.startswith('the route is never near'): return 'never near the route at its level'
    m = re.match(r'needs (.+?) first, which the route leaves out$', why) or re.match(r'needs (.+), which the route leaves out \(slower\)$', why)
    if m: return 'needs ' + m.group(1) + ' (off route)'
    return re.sub(r'^not (for this character|on the route): ', '', why)


def export(data_dir):
    """Route files -> {file name: Lua text}, data version, {route id: route version}."""
    meta = json.load(open(os.path.join(data_dir, 'route-meta.json')))
    Q, NPC, ZN = meta['quests'], meta['npcs'], meta['zones']
    # (0.3.160: the window's header said "10074" at Overmaster Pyron, on every route: a zone the page data had no name for)
    if any(not v or str(v).isdigit() for v in ZN.values()): sys.exit('guide_addon: route-meta.json has a zone without a name: %s' % sorted(k for k, v in ZN.items() if not v or str(v).isdigit()))
    ZNAMES = set(ZN.values()) | set('The ' + z for z in ZN.values())
    lines, lindex, routes, usedQ, usedN = [], {}, {}, set(), set()
    ZOF, ZSEEN = {}, set()   # a dungeon line's map (its pin) -> the zone the route file gives it (the page's zone checks use that)
    WHY, HS = {}, {}
    # a line's town: the flight master's town within 300 yards (the page's placeName, for a stop with several people)
    TX = list(json.load(open(os.path.join(data_dir, 'travel.json')))['taxi'].values())
    def town(w):
        if not w or w[0] is None: return None
        b = min(((math.hypot(t[1] - w[1], t[2] - w[2]), t[3]) for t in TX if t[0] == w[0]), default=None)
        return b[1].split(',')[0] if b and b[0] < 300 else None
    INNS = {1: 'Kharanos', 12: 'Goldshire', 14: 'Razor Hill', 85: 'Brill', 141: 'Dolanaar'}   # (map: town)
    for f in sorted(glob.glob(os.path.join(data_dir, 'routes', '*.json'))):
        if re.search(r'-(up|u\d)', os.path.basename(f)): continue
        r = json.load(open(f))
        alt = f.endswith('-opt.json')   # (far-off dungeon quests on: only for a plan pasted from the page, never picked on its own)
        ids, lvs, xps = [], [], []
        h0 = hashlib.sha1(json.dumps(r['steps'], sort_keys=True).encode()).hexdigest()[:10]   # (the route file as it is)
        loot_here(r['steps'], Q)   # (as the page does on load: it moves accept spots, so the plan's lines match)
        HS[r['id']] = dict(steps=r['steps'], race=r['race'], cls=r['cls'], fac=r['fac'])
        for s in r['steps']:
            a = s.get('a') or [s.get('z'), None, None]
            if s.get('z'): ZSEEN.add(s['z'])
            if s.get('a') and s['a'][0] and s.get('z') and s['a'][0] != s['z']:
                ZOF.setdefault(s['a'][0], set()).add(s['z'])
            w = s.get('w') or [None, None, None]
            ex = {}
            for k in ('o', 'dk', 'dm', 'dun', 'dq', 'nd', 'npc', 'rd', 'ds', 'sk', 'sq', 'bg', 'by', 'ah', 'el', 'nl', 'acc', 'up', 'secs', 'lk'):
                if s.get(k) is not None: ex[k] = s[k]
            qm = Q.get(str(s.get('q'))) if s['t'] == 'accept' else None
            if qm and len(qm) > 7 and qm[7]: ex['it'] = 1   # (starts from an item you loot: the giver's name is the item)
            if s.get('sp'): ex['sp'] = [x[0] for x in s['sp']]   # (a trainer line's spells: the game names them)
            if s.get('name'): ex['tx'] = s['name']
            elif s.get('tx'): ex['tx'] = s['tx']
            if s.get('ad') and not s.get('dq'): ex['ad'] = s['ad']
            if s.get('lvls'): ex['lvls'] = s['lvls']
            if s.get('cost'): ex['cost'] = s['cost']
            if s.get('in'): ex['i'] = 1
            tn = town(s.get('w'))
            # (an inn with no flight master near it: a hearth set there before the route's line stayed "to do", 0.3.161)
            if s['t'] == 'bind' and not tn: tn = INNS[a[0]]   # (KeyError: a new inn without a flight master, name it here)
            if tn: ex['tn'] = tn
            rec = [T.get(s['t'], 'n'), s.get('q') or 0, a[0] or 0, a[1], a[2], w[0], w[1], w[2], ex or None]
            key = json.dumps(rec, sort_keys=True)
            if key not in lindex:
                lindex[key] = len(lines) + 1; lines.append(rec)
            if s.get('q'): usedQ.add(s['q'])
            for k in ('dm', 'npc'):
                if s.get(k): usedN.add(s[k])
            ids.append(lindex[key]); lvs.append(int(round(s.get('lv', 0) * 100))); xps.append(s.get('xp') or 0)
        h = h0
        runs, k = [], 0   # ids as runs "a-b"; lv/xp: level_code, xp_code
        while k < len(ids):
            j = k
            while j + 1 < len(ids) and ids[j + 1] == ids[j] + 1: j += 1
            runs.append(str(ids[k]) if j == k else '%d-%d' % (ids[k], ids[j])); k = j + 1
        routes[r['id']] = dict(race=r['race'], cls=r['cls'], fac=r['fac'], start=r['start'], v=h, n=len(ids), ids=','.join(runs),
                               lv=level_code(lvs), xp=xp_code(xps))
        if alt: routes[r['id']]['alt'] = True
        # why the route leaves a quest out (the route's own reasons, short: the addon says it when you carry one)
        lw = []
        for q, why in sorted((r.get('left') or {}).items(), key=lambda x: x[0]):
            if not q.isdigit(): continue   # ("dun:<name>": a dungeon left out, not a quest)
            w = left_short(why)
            if w not in WHY: WHY[w] = len(WHY) + 1
            lw.append('%s:%d' % (q, WHY[w]))
        if lw: routes[r['id']]['left'] = ','.join(lw)
    # hearth lines the page's travel plan skips (hearthstone not ready yet, or slower than going on): the page hides
    # them, so the guide does too (Swamp of Sorrows: "Hearthstone" after the Sunken Temple, its hand-ins right outside)
    with tempfile.TemporaryDirectory() as td:
        PACE = {}
        fi, fo, fp = os.path.join(td, 'in.json'), os.path.join(td, 'out.json'), os.path.join(td, 'pace.json')
        json.dump(HS, open(fi, 'w'))
        subprocess.run(['node', os.path.join(REPO, 'scripts', 'guide_hearth_skip.cjs'), fi, fo, fp], check=True)
        for rid, sk in json.load(open(fo)).items():
            if sk: routes[rid]['hs'] = ','.join(str(i + 1) for i in sk)
        # the page's pace at each level (lvPace, from its travel plan), XP per second x 10000: side trips are weighed
        # against it, so the guide's yardstick is the page's (route-parity logSide: crow-fly travel made it differ)
        for rid, pc in json.load(open(fp)).items():
            PACE[rid] = ','.join('%d:%d' % (L + 1, round(v * 10000)) for L, v in enumerate(pc) if v > 0)
    # the page's own stops and their numbers (one numbering through the whole route, route page PR 392): which page stop
    # each line is in, so the Guide groups and numbers its stops as the page (Guide 0.3.153, board 21 Dec: "Stop 728"
    # must be the same stop on both)
    STOPS = {rid: (stops_code(sts, HS[rid]['steps']), len(sts)) for rid, sts in page_stops(sorted(routes)).items()}
    # a line in a zone the map gives no world spot for (Blackrock Mountain, 10074: Overmaster Pyron, Jun 2 Dec: no arrow):
    # the arrow goes to the zone's way in, the world spot the route gives that zone's other lines (its entrance). Done
    # after the lines are numbered, so a plan's line numbers stay the same.
    zw = {}
    for rec in lines:
        if rec[2] and rec[5] is not None: zw.setdefault(rec[2], collections.Counter())[(rec[5], rec[6], rec[7])] += 1
    for rec in lines:
        if rec[2] and rec[3] is not None and rec[5] is None and rec[2] in zw:
            rec[5], rec[6], rec[7] = zw[rec[2]].most_common(1)[0][0]
            rec[8] = dict(rec[8] or {}, wi=1)   # (wi: the spot is the way in, not the place itself)
    hdr = '-- Made by scripts/guide_addon.py (wow.junhots.com) from the website\'s route files. Do not edit by hand.\nlocal _, ns = ...\n'
    out = {}
    # (0.3.138: packed, 64 lines a bucket, so a route's runs of lines sit together; Core's Decode reads only its route's)
    out['Data_Lines.lua'] = hdr + '-- the route lines, all routes: [n] = {type, quest, zone, x, y, map, world x, world y, extra}\n' + pack_lua('LINES', [(k + 1, lua(rec)) for k, rec in enumerate(lines)], rng=LINES_RNG)

    LINKWORDS = {'in', 'at', 'and', 'or', 'of', 'the', 'to', 'on', 'near', 'by', 'for', 'from', 'with', 'into', 'inside', 'outside', 'a', 'an'}
    def placeOf(m, who):
        if not who: return None
        pm = re.search(re.escape(who) + r"(?:,[^,]*,)? (?:in|at) ((?:[A-Z][\w'-]*|of|the)(?: (?:[A-Z][\w'-]*|of|the))*)", m[5] or '')
        if not pm: return None
        pl = re.sub(r'(?: of| the)+$', '', pm.group(1)); pl = pl[0].upper() + pl[1:]
        # ("Nazgrel in Thrall's chamber in Orgrimmar": the place is "Thrall's chamber", never a bare "Thrall's")
        if pl.endswith("'s") and pl == pm.group(1):
            nx = re.match(r" ([a-z][\w-]*)", (m[5] or '')[pm.end(1):])
            if nx and nx.group(1) not in LINKWORDS: pl += ' ' + nx.group(1)   # ("Thrall's in the Valley": never "Thrall's in". Reviewer 0.3.151)
            else: return None   # (a cut possessive names no place: the stop takes its person instead)
        return None if pl in ('The', 'Of') or pl in ZNAMES else pl
    b = [hdr, '-- quest: name, level, giver, hand-in, giver\'s place, objective names, hand-in\'s place\nns.Q = {\n']
    for q in sorted(usedQ):
        m = Q.get(str(q))
        if not m: continue
        objs = [o[0] for o in (m[8] or [])]
        b.append('[%d]={%s,%s,%s,%s,%s,%s,%s},\n' % (q, lua(m[0]), lua(m[1]), lua(m[3]), lua(m[4]), lua(placeOf(m, m[3])),
                                                     lua(objs) if objs else 'nil', lua(placeOf(m, m[4]))))
    # a quest's chain (the route page's chainOf): its first quest, walking the first pre-quest up to 30 times
    def chain(q):
        for _ in range(30):
            p = (Q.get(str(q)) or [None] * 10)[9] or [[], []]
            b0 = (p[0][0] if p and len(p) > 0 and p[0] else None) or (p[1][0] if len(p) > 1 and p[1] else None)
            if not b0: break
            q = b0
        return q
    ch = {q: chain(q) for q in sorted(usedQ)}
    b.append('}\nns.CHAIN = {\n')
    b += ['[%d]=%d,\n' % (q, c) for q, c in ch.items() if c != q]
    # the quest's own words when they name a thing to use ("... using Kurll's Pellet Gun."): the guide finds that
    # item in your bags with them, whatever the quest log shows (Jun, 2 Dec: no Pellet Gun button)
    b.append('}\nns.QT = {\n')
    for q in sorted(usedQ):
        t = (Q.get(str(q)) or [None] * 6)[5] or ''
        if re.search(r'\b(use|using|with)\b', t, re.I): b.append('[%d]=%s,\n' % (q, lua(t)))
    # the quest's own words for quests a route hands in with no line to do them (Jun 29 Nov: a Do step between every
    # Accept and Turn in; 4 Dec: Winter Frontier Fishery, nowhere known to fish its squid): the guide's live Do line
    # says how, in the game's words ("Fish up 10 Winter Squid for Kurll at Valormok.")
    nodo = set()
    for rf in glob.glob(os.path.join(data_dir, 'routes', '*.json')):
        rs = json.load(open(rf))['steps']
        nodo |= {s['q'] for s in rs if s.get('q') and s['t'] == 'turnin'} - {s['q'] for s in rs if s.get('q') and s['t'] == 'do'}
    b.append('}\nns.HOW = {\n')
    for q in sorted(nodo & usedQ):
        t = (Q.get(str(q)) or [None] * 6)[5] or ''
        if t: b.append('[%d]=%s,\n' % (q, lua(t)))
    # quest givers and hand-ins that are objects, not people (Jun, 4 Dec: "where is npc?" at the Legashi Cauldron): the
    # guide says to click it, and a reputation lock spreads through an object a locked person sends you to
    objs = set()
    for qf in glob.glob(os.path.join(REPO, 'public', 'quest', 'data', 'q*.json')):
        if qf.endswith('index.json'): continue
        for k, v in json.load(open(qf)).items():
            if int(k) in usedQ:
                for e in (v.get('s'), v.get('t')):
                    if e and e.get('k') == 'o' and e.get('n'): objs.add(e['n'])
    b.append('}\nns.OBJ = {\n')
    b += ['[%s]=true,\n' % lua(n) for n in sorted(objs)]
    # quest items you use or open, from the game's files (scripts/guide_quest_items.py): item -> its quests, every
    # quest (not only the route's: a quest off the route that hands you a pack to open gets its button too, reviewer 0.3.95)
    qip = os.path.join(REPO, 'scripts/data/guide-quest-items.json')
    b.append('}\nns.QI = {\n')
    if os.path.exists(qip):
        for i, v in json.load(open(qip)).items():
            qs = [int(q) for q in v['q']]
            if qs: b.append('[%s]={%s},\n' % (i, ','.join(map(str, qs))))
    # quests that hand you an item to use and have nothing for the quest log to count (Jun 6 Dec, Mechanical Romance:
    # "ready" the moment you take it, so the guide sent him straight to the hand-in, out at sea; the way is to drink the
    # Guided Buoyancy Accelerant at the Half-Buried Mech, then swim south to the oil rig): while the item is in your bags
    # the guide puts a "Use <item>" Do line before the hand-in, with the item's button. Only for a quest the route has
    # no Do line for. [quest] = {item, item name, how[, at]}: only quests in scripts/data/guide-use-how.json (checked by
    # hand: how and where to use it). (An item with no Use gets no line in game: the game says if it has a Use.)
    hp = os.path.join(REPO, 'scripts/data/guide-use-how.json')
    how = json.load(open(hp)) if os.path.exists(hp) else {}
    b.append('}\nns.QUSE = {\n')
    if os.path.exists(qip):
        given = {}
        for i, v in json.load(open(qip)).items():
            for q, k in v['q'].items():
                # (only quests checked by hand: most given items are delivered or used on one thing, never "anywhere";
                # their Use fails elsewhere and the item stays. Reviewer 0.3.106: Filled Etched Phial, Drawing Kit)
                # (off every route too: route PR 288 left Mechanical Romance out everywhere, and a quest in your log the
                # route doesn't have still gets the Guide's own lines to its hand-in, out at sea)
                if k == 'given' and (int(q) not in usedQ or int(q) in nodo) and str(q) in how: given.setdefault(int(q), (int(i), v['n']))
        for q in sorted(given):
            i, nm = given[q]
            t = how[str(q)]['how']
            at = how[str(q)].get('at')
            b.append('[%d]={%d,%s,%s%s},\n' % (q, i, lua(nm), lua(t), (',' + lua(at)) if at else ''))
    # quests with nothing to count whose own words are the step ("Find Spirit Rock and drink the Earth Sapta."), read one
    # by one (scripts/quest_words.py): the window says those words under the line you are on
    tp = os.path.join(REPO, 'scripts/data/quest-tasks.json')
    b.append('}\nns.WORDS = {\n')
    if os.path.exists(tp):
        b.append(''.join('[%d]=1,' % q for q in sorted(json.load(open(tp))['words'])) + '\n')
    # where a person stands when the map can't show it (Jun 6 Dec, Sebastian Jurgens: on an oil rig out at sea, off
    # the Tanaris map): said under their stop. scripts/data/guide-npc-where.json, checked by hand
    wp = os.path.join(REPO, 'scripts/data/guide-npc-where.json')
    b.append('}\nns.WHERE = {\n')
    if os.path.exists(wp):
        b += ['[%s]=%s,\n' % (lua(n), lua(v['where'])) for n, v in sorted(json.load(open(wp)).items())]
    b.append('}\nns.ZONE = {\n')
    b += ['[%s]=%s,\n' % (k, lua(v)) for k, v in sorted(ZN.items(), key=lambda kv: int(kv[0]))]
    # a plan line's zone is its pin's map: a few dungeon lines have the dungeon's own (Zul'Farrak), where the route file
    # and the website's trip back say the zone outside (Tanaris). Core TripGPS weighs "the zone you are in" by this
    b.append('}\nns.ZONEOF = {\n')
    # (only a pin map no route line has as its zone: a dungeon's or a sub-area's, never a whole zone's. Reviewer, 0.3.122)
    for k, v in sorted(ZOF.items()):
        if k in ZSEEN: continue
        if len(v) > 1: sys.exit('guide_addon: pin map %s is in two zones (%s)' % (k, sorted(v)))
        b.append('[%d]=%d,\n' % (k, min(v)))
    b.append('}\nns.NPC = {\n')
    b += ['[%d]=%s,\n' % (n, lua(NPC[str(n)])) for n in sorted(usedN) if str(n) in NPC]
    # people who walk off with whoever does their escort (the quest data's type "escort"): their stop says they may be
    # gone and come back when it ends (Jun 6 Dec, Tooga: "i dont see toga?")
    b.append('}\nns.ESC = {\n')
    b += ['[%s]=true,\n' % lua(n) for n in sorted({v[3] for v in Q.values() if len(v) > 6 and v[6] == 'escort' and isinstance(v[3], str) and v[3]})]
    # people who walk around: their paths, drawn dotted on the map (Jun 6 Dec: Questie's walking lines)
    b.append('}\n-- [name] = { {continent, x, y, x, y, ...}, ... } world yards, each path in walking order\nns.WALK = {\n')
    for name, paths in sorted(walk_paths(data_dir).items()):
        b.append('[%s]={%s},\n' % (lua(name), ','.join('{%s}' % ','.join(map(str, p)) for p in paths)))
    # quests a reputation gates and what the route's hand-ins give (route-meta.json rep, planner/reptable.py: the game's
    # requiredMinRep and reward reputation): the page's repHide, worked out again in game from your standing (Core RepRun)
    b.append('}\n-- [faction id] = { name, need = {[quest] = least standing}, gain = {[quest] = standing it gives} }\nns.REPQ = {\n')
    for fid, f in sorted((meta.get('rep') or {}).items(), key=lambda kv: int(kv[0])):
        b.append('[%d]={n=%s,need={%s},gain={%s}},\n' % (int(fid), lua(f['n']),
            ','.join('[%d]=%d' % (int(q), int(v)) for q, v in sorted(f.get('need', {}).items(), key=lambda kv: int(kv[0]))),
            ','.join('[%d]=%d' % (int(q), int(v)) for q, v in sorted(f.get('gain', {}).items(), key=lambda kv: int(kv[0])))))
    b.append('}\n')
    # who repairs and who sells arrows or bullets, for the one quiet vendor line (0.3.161, Buy.lua): scripts/guide_vendors.py
    vp = os.path.join(REPO, 'scripts/data/guide-vendors.json')
    b.append('-- "continent,x,y,side,repairs,least arrow level,least bullet level;"\nns.VENDORS = %s\n' % lua(''.join(','.join(map(str, v)) + ';' for v in json.load(open(vp)))))
    # the class guides' leveling builds, for the one line about a free talent point (0.3.164, Notes.lua): scripts/guide_talents.py,
    # read from the guides on every build
    subprocess.run([sys.executable, os.path.join(REPO, 'scripts/guide_talents.py')], check=True, stdout=subprocess.DEVNULL)
    tal = json.load(open(os.path.join(REPO, 'scripts/data/guide-talents.json'), encoding='utf-8'))
    # (one string a class, read when it is needed: as tables they cost 60 KB)
    b.append('-- [class] = spec, its trees (their nodes, 0 = a talent that is gone), then a line a step: talent node, its rank after it, first level, why\nns.TALENTS = {\n')
    for c in sorted(tal): b.append('["%s"]=%s,\n' % (c, lua('\n'.join([tal[c]['spec'], '|'.join(' '.join(map(str, t)) for t in tal[c]['trees'])] + ['%d,%d,%d,%s' % tuple(s) for s in tal[c]['steps']]))))
    b.append('}\n')
    out['Data_Names.lua'] = ''.join(b)
    # quests that start from a random monster drop: where their monsters stand (data/rdmobs.json, game spawn data) and
    # the quest's minimum level, for the guide's "Monsters here can drop ..." note: {min level, {map, x, y, ...}}
    rp = os.path.join(data_dir, 'rdmobs.json')
    if os.path.exists(rp):
        rdm = json.load(open(rp))
        b = [hdr, 'ns.RDMOBS = {\n']
        for q in sorted(rdm, key=int):
            m = Q.get(str(q)) or [None, None, 0]
            pts = [int(round(v)) for p in rdm[q] for v in p]
            b.append('[%d]={%d,{%s}},\n' % (int(q), m[2] or 0, ','.join(map(str, pts))))
        b.append('}\n')
        out['Data_Drops.lua'] = ''.join(b)
    # every quest players were seen doing on Forever (data/quests-all.json, the route page's QA): for quests in your log
    # the route doesn't hand in (ready hand-ins at your stop, in a capital, on the way). Positional, nil where unknown:
    # {name, level, min level, faction, hand-in NPC, hand-in zone, its map, x, y, xp, flags, next quest,
    #  giver, giver zone, its map, x, y, objective zone, its map, x, y, seconds it takes, all-of pre, one-of pre, class mask, race mask}
    qp = os.path.join(data_dir, 'quests-all.json')
    if os.path.exists(qp):
        qa = json.load(open(qp))['q']
        qq = os.path.join(SRC, 'level-route', 'qdb-28nov-questie.json')
        if os.path.exists(qq):
            qdb0 = json.load(open(qq, encoding='utf-8'))
            fill_spots(qa, qdb0)
            real_spots(qa, qdb0)
        def spot(v): return [None] * 3 if not (v and len(v) > 2 and v[2]) else [v[2][0], int(round(v[2][1])), int(round(v[2][2]))]
        game_reqs(qa)
        b, qrec = [hdr], {}
        for q in sorted(qa, key=int):
            x = qa[q]
            if not x[0]: continue
            rec = [x[0], x[1] or 0, x[2] or 0, x[3] or None, x[8] or None, x[9] or None] + spot(x[18]) + [x[17] or 0, x[21] or 0, x[12] or None,
                   x[4] or None, x[5] or None] + spot(x[19]) + [x[15] or None] + spot(x[16]) + [x[20], x[10] or None, x[11] or None, x[13] or None, x[14] or None]
            while rec and rec[-1] is None: rec.pop()
            qrec[int(q)] = rec
        # (0.3.138: packed, read a quest the first time it's asked for; the few places that went through every quest
        # use the lists qa_lists makes here instead)
        # (0.3.147: a quest for one side only goes in that side's buckets: the other side's are let go at login. Its
        # side letter alone has been wrong before (3 Dec: the first giver's faction, for a quest both sides get), so a
        # quest moves only when its race mask is there too and lists only that side's races, Skyborne included
        # (Forever's one-side masks carry it: 2^32 Alliance, 2^33 Horde); a letter its races contradict stops the build)
        A_RACES, H_RACES = 1 | 4 | 8 | 64 | 2 ** 32, 2 | 16 | 32 | 128 | 2 ** 33
        bad = []
        for q, r in qrec.items():
            f = r[3] if len(r) > 3 else None
            rm = r[25] if len(r) > 25 and isinstance(r[25], int) and r[25] > 0 else 0
            if f not in ('A', 'H') or not rm: continue
            own, other = (A_RACES, H_RACES) if f == 'A' else (H_RACES, A_RACES)
            if rm & other and not rm & own: bad.append((q, f, rm))
            elif rm & own and not rm & other: QSIDE[q] = f
        if bad: sys.exit('side letter vs race mask: %d quests disagree, e.g. %s' % (len(bad), bad[:5]))
        b.append(pack_lua('QA', [(q, lua(r)) for q, r in sorted(qrec.items())], side=QSIDE if pack_sides_ok() else None))
        b.append(qa_lists(qrec))
        # breadcrumbs (Questie's Forever database: breadcrumbForQuestId and the target's breadcrumbs list): a quest
        # that only sends you to another one. The game takes it away once you have that one in your log or done, but
        # never marks it done, so without this the guide kept sending you to it (Jun 6 Dec: Yuka Screwspigot with
        # Ribbly Screwspigot in the log). [breadcrumb] = {the quests it leads to}
        bc = collections.defaultdict(set)
        qp = os.path.join(SRC, 'level-route', 'qdb-28nov-questie.json')
        if os.path.exists(qp):
            QQ = json.load(open(qp, encoding='utf-8'))['Quest']
            for k, z in QQ.items():
                t = z.get('27')
                if isinstance(t, int) and t and k in qa and str(t) in qa: bc[int(k)].add(t)
                for c in z.get('28') or []:
                    if isinstance(c, int) and str(c) in qa and k in qa: bc[c].add(int(k))
        b.append('ns.BREAD = {\n' + ''.join('[%d]={%s},\n' % (q, ','.join(map(str, sorted(bc[q])))) for q in sorted(bc)) + '}\n')
        # each quest's kind, for Junhots Map's quest pins (Map 0.2.37, 14 Dec): e event (the game's quest sorts Seasonal,
        # Darkmoon Faire, Lunar Festival, Midsummer in Questie's Forever database), r raid / p PvP (the quest's type in
        # Blizzard's data, the Quests page's kinds), d dungeon / R repeatable (quests-all flags 4 / 16). One letter each.
        EVENT_SORTS = {-22, -364, -366, -369}
        qk = {}
        ip = os.path.join(PUB, 'quest', 'data', 'index.json')
        if os.path.exists(ip):
            for k, r in json.load(open(ip))['q'].items(): qk[int(k)] = r[6]
        sorts = {}
        if os.path.exists(qq):
            for k, z in qdb0['Quest'].items():
                if isinstance(z.get('17'), int): sorts[int(k)] = z['17']
        tag = {}
        for q in sorted(qa, key=int):
            x, iq = qa[q], int(q)
            if not x[0]: continue
            fl, kd = x[21] or 0, qk.get(iq, 0)
            t = 'e' if sorts.get(iq) in EVENT_SORTS else 'r' if kd & 2 else 'p' if kd & 16 else 'd' if fl & 4 else 'R' if fl & 16 else None
            if t: tag[iq] = t
        b.append('ns.QTAG = {\n' + ''.join('[%d]="%s",\n' % (q, tag[q]) for q in sorted(tag)) + '}\n')
        # for Junhots Map's quest card while Shift is held (Map 0.2.43, 14 Dec: Questie's card shows them): text = the
        # quest's objective line (Questie's Forever database objectivesText), plain, cut at a word to 200 letters; rep =
        # the reputation it gives (the Forever server's own quest data, Blizzard's static API: it differs from Questie on
        # about 1 in 9, e.g. Ratchet's amounts), base amounts, a loss negative.
        def short(t):
            t = re.sub(r'\s+', ' ', re.sub(r'[|\x00-\x1f]', ' ', t)).strip()
            if len(t) <= 200: return t
            cut = t[:197].rsplit(' ', 1)[0].rstrip(' ,;:.')
            return cut + '...'
        qtext = {}
        if os.path.exists(qq):
            for k, z in qdb0['Quest'].items():
                if k in qa and qa[k][0] and isinstance(z.get('8'), list):
                    t = short(' '.join(str(x) for x in z['8'] if isinstance(x, str) and x.strip()))
                    if t: qtext[int(k)] = t
        b.append('ns.QTEXT = {\n' + ''.join('[%d]=%s,\n' % (q, lua(qtext[q])) for q in sorted(qtext)) + '}\n')
        qrep = {}
        sf = sorted(glob.glob(os.path.join(SRC, 'blizzard-static', 'static-*.json.gz')))
        if sf:
            import gzip
            for k, z in json.load(gzip.open(sf[-1]))['quests'].items():
                r = (z.get('rewards') or {}).get('reputations') or []
                r = [(e['reward']['name'], e['value']) for e in r if e.get('reward', {}).get('name') and isinstance(e.get('value'), (int, float)) and e['value']]
                if r and k in qa and qa[k][0]: qrep[int(k)] = r
        # (one string a quest, "Name:amount;Name:amount", made a list only for a pin: ~7,000 small tables were ~1 MB at login. Reviewer, 0.3.137)
        b.append('ns.QREP = {\n' + ''.join('[%d]=%s,\n' % (q, lua(';'.join('%s:%s' % (n.replace(':', ' ').replace(';', ' '), lua(v)) for n, v in qrep[q]))) for q in sorted(qrep)) + '}\n')
        out['Data_Quests.lua'] = ''.join(b)
    out['Data_L60.lua'], _ = export_l60(lines, ZN)
    # (the export's own lines too: a change in how lines are made, like loot_here, is new data for the page's paste)
    built = hashlib.sha1((''.join(sorted(v['v'] for v in routes.values())) + hashlib.sha1(json.dumps(lines).encode()).hexdigest()).encode()).hexdigest()[:10]
    # what a quest below you still gives, by the page's own rule (its xpf): 0, 1, 2 ... levels below you; more than the list = its last
    # number (0.3.164: a change on the page reaches the addon with the next build)
    pg = open(os.path.join(REPO, 'public/level-route/index.html'), encoding='utf-8').read()
    fn = re.search(r'\bvar xpf = (function \(d\) \{ return [^;{}]+; \});', pg).group(1)
    xs = json.loads(subprocess.run(['node', '-e', 'const f = %s; const o = []; for (let d = 0; d <= 60; d++) o.push(f(d)); process.stdout.write(JSON.stringify(o))' % fn], capture_output=True, text=True, check=True).stdout)
    assert xs[0] == 1 and all(a >= b > 0 for a, b in zip(xs, xs[1:])), 'the page\'s xpf reads oddly: %s' % xs
    while len(xs) > 1 and xs[-1] == xs[-2]: xs.pop()
    out['Data_Routes.lua'] = hdr + 'ns.DATA_VERSION = %s\nns.XPSHARE = %s\nns.ROUTES = {\n' % (lua(built), lua(xs)) + \
        ''.join('[%s]=%s,\n' % (lua(rid), lua(v)) for rid, v in sorted(routes.items())) + '}\n' + \
        'ns.LEFTWHY = %s\n' % lua([w for w, _ in sorted(WHY.items(), key=lambda x: x[1])]) + \
        'ns.PACE = {\n' + ''.join('[%s]=%s,\n' % (lua(rid), lua(v)) for rid, v in sorted(PACE.items())) + '}\n' + \
        stops_lua(STOPS)   # (their own tables too: in each route +430 KB zipped; a route and its -opt twin share one)
    return out, built, {rid: v['v'] for rid, v in sorted(routes.items())}, len(lines)


def stops_lua(STOPS):
    """ns.STOPS = the page's stops of each route, each different one once; ns.STOPOF[route] = {its index, its count}."""
    codes, of = [], {}
    for rid, (c, n) in sorted(STOPS.items()):
        if c not in codes: codes.append(c)
        of[rid] = [codes.index(c) + 1, n]
    return 'ns.STOPS = {\n' + ''.join('%s,\n' % lua(c) for c in codes) + '}\nns.STOPOF = {\n' + \
        ''.join('[%s]={%d,%d},\n' % (lua(rid), a, b) for rid, (a, b) in sorted(of.items())) + '}\n'


def zone_fit(qa):
    """Zone % -> world yards, a straight-line fit per zone from the quest data's spots, which have both (x% gives the
    world y, y% the world x; within 7 yd everywhere): {zone: (continent, (k, m) for world x from y%, (k, m) for world y
    from x%)}."""
    pairs = collections.defaultdict(set)
    for x in qa.values():
        for zi, pi in ((5, 19), (9, 18), (15, 16)):
            p = x[pi] if len(x) > pi else None
            if x[zi] and isinstance(p, list) and len(p) == 3 and p[2]: pairs[str(x[zi])].add((p[0], p[1], p[2][0], p[2][1], p[2][2]))
    def line(a, b):   # least squares b = k * a + m
        n = len(a); ma, mb = sum(a) / n, sum(b) / n
        va = sum((u - ma) ** 2 for u in a)
        k = sum((u - ma) * (v - mb) for u, v in zip(a, b)) / va if va else 0
        return k, mb - k * ma
    fit = {}
    for z, ps in pairs.items():
        if len(ps) < 3: continue
        c = collections.Counter(p[2] for p in ps).most_common(1)[0][0]
        ps = [p for p in ps if p[2] == c]
        for _ in range(3):   # (drop a stray spot, a quest data typo, and fit again)
            kx = line([p[1] for p in ps], [p[3] for p in ps]); ky = line([p[0] for p in ps], [p[4] for p in ps])
            r = [math.hypot(kx[0] * p[1] + kx[1] - p[3], ky[0] * p[0] + ky[1] - p[4]) for p in ps]
            lim = max(5, sorted(r)[len(r) // 2] * 3)
            if max(r) <= lim: break
            ps = [p for p, e in zip(ps, r) if e <= lim]
        if len(ps) >= 3 and max(r) < 15: fit[z] = (c, kx, ky)
    return fit


def zone_world(fit, z, mx, my):
    """A zone % spot -> [continent, world x, world y], or None (no fit for the zone)."""
    f = fit.get(str(z))
    if not f: return None
    c, kx, ky = f
    return [c, kx[0] * my + kx[1], ky[0] * mx + ky[1]]


def real_spots(qa, qdb):
    """Quest people whose real spot isn't the quest data's (shown at the zone map's edge, so the data has them on the
    beach: Sebastian Jurgens stands on an oil rig out at sea, Jun 6 Dec). scripts/data/guide-npc-spots.json, from Jun's
    own game: their giver/hand-in spot moves there (world yards; the map spot stays on the zone map's edge, where the
    game draws them). By the person's id in Questie's quest data (other people share the name). Changes qa in place;
    returns how many spots it moved."""
    sp = os.path.join(REPO, 'scripts/data/guide-npc-spots.json')
    if not (qdb and os.path.exists(sp)): return 0
    real = {v['id']: v for k, v in json.load(open(sp)).items() if not k.startswith('_')}
    Q, n = qdb['Quest'], 0
    for k, x in qa.items():
        z = Q.get(k) or {}
        for pi, key, who in ((18, '3', 8), (19, '2', 4)):
            for a in (z.get(key) or []):
                for nid in (a if isinstance(a, list) else [a]):
                    r = real.get(nid)
                    p = x[pi] if len(x) > pi else None
                    if r and x[who] == (qdb['Npc'].get(str(nid)) or {}).get('1') and isinstance(p, list) and len(p) == 3:
                        x[pi] = [p[0], p[1], [r['c'], r['wx'], r['wy']]]
                        n += 1
    return n


# who may take a quest: Blizzard's own list (scripts/data/quest-reqs.json, the one the routes go by, route-gamereq.cjs)
# wins over Questie's. Questie's masks still have the old game's pairs of race and class, so the Guide left the way to
# Aquatic Form out for a Skyborne Druid and Creature of the Void for a Troll Warlock, both on their routes (0.3.161).
# No race named there: every race of the side Questie's mask is on.
def game_reqs(qa):
    reqs = json.load(open(os.path.join(REPO, 'scripts/data/quest-reqs.json')))['q']
    R = {'Human': 1, 'Orc': 2, 'Dwarf': 4, 'Night Elf': 8, 'Undead': 16, 'Tauren': 32, 'Gnome': 64, 'Troll': 128,
         'High Order Skyborne': 2 ** 32, 'Windshaper Skyborne': 2 ** 33}
    C = {'Warrior': 1, 'Paladin': 2, 'Hunter': 4, 'Rogue': 8, 'Priest': 16, 'Shaman': 64, 'Mage': 128, 'Warlock': 256, 'Druid': 1024}
    A, H = 1 | 4 | 8 | 64 | 2 ** 32, 2 | 16 | 32 | 128 | 2 ** 33
    # (the page's quest data keeps no races where Blizzard names none, #499: a paladin's, a dwarf shaman's and a night elf
    # druid's quests lost their side, 74 in all, and stood in the other side's table too. The older data's races tell it, 0.3.166)
    qp = os.path.join(SRC, 'level-route', 'qdb-28nov-questie.json')
    Q = json.load(open(qp, encoding='utf-8'))['Quest'] if os.path.exists(qp) else {}
    for q, (races, classes) in reqs.items():
        x = qa.get(q)
        if not x: continue
        m = x[14] or (Q.get(q) or {}).get('6') or 0
        if races: x[14] = sum(R[r] for r in races)
        elif m: x[14] = A if not m & H else H if not m & A else 0
        if classes: x[13] = sum(C[c] for c in classes)

def fill_spots(qa, qdb):
    """A quest whose giver or hand-in has no spot in the quest data (the person's zone has no map there: Nami, Frosty
    Favors, is in Hyjal and in Everlook; Jun 6 Dec, the Guide never put the ready hand-in on his way through Everlook):
    the person's spawn from Questie's Forever database, in a zone the map knows, the quest's own zone first. Changes qa
    in place; returns how many spots it filled."""
    fit = zone_fit(qa)
    N, Q = qdb['Npc'], qdb['Quest']
    def ids(v):
        out = []
        for a in (v or []):
            for n in (a if isinstance(a, list) else [a]):
                if isinstance(n, int): out.append(n)
        return out
    n = 0
    for k, x in qa.items():
        z = Q.get(k) or {}
        for zi, pi, key, who in ((9, 18, '3', 8), (5, 19, '2', 4)):
            p = x[pi] if len(x) > pi else None
            if isinstance(p, list) and len(p) == 3 and p[2]: continue
            best = None
            for nid in ids(z.get(key)):
                v = N.get(str(nid)) or {}
                if x[who] and v.get('1') != x[who]: continue   # (the quest data's own person only)
                for zone, sp in (v.get('7') or {}).items():
                    if not sp or str(zone) not in fit: continue
                    w = zone_world(fit, zone, sp[0][0], sp[0][1])
                    rank = 0 if str(zone) == str(x[zi]) else 1
                    if not best or rank < best[0]: best = (rank, int(zone), [sp[0][0], sp[0][1], [w[0], round(w[1], 1), round(w[2], 1)]])
            if best:
                while len(x) <= pi: x.append(None)
                x[zi], x[pi] = best[1], best[2]
                n += 1
    return n


def walk_paths(data_dir):
    """Questie's Forever database has the walking paths (waypoints, zone %) of the people who walk around. For the quest
    people (who give or take a quest players were seen doing on Forever) -> world yards on the map, {name: [[c, x, y, ...]]}.
    Zone % -> world: a straight-line fit per zone from the quest data's spots, which have both (x% gives the world y,
    y% the world x; within 7 yd everywhere). A path under 15 yd across (an NPC turning on the spot) is left out; points
    closer than 8 yd are merged, and a long path keeps 80 points at most."""
    qp = os.path.join(SRC, 'level-route', 'qdb-28nov-questie.json')
    ap = os.path.join(data_dir, 'quests-all.json')
    if not (os.path.exists(qp) and os.path.exists(ap)): return {}
    qdb = json.load(open(qp, encoding='utf-8'))
    N, Q = qdb['Npc'], qdb['Quest']
    qa = json.load(open(ap, encoding='utf-8'))['q']
    fit = zone_fit(qa)
    def npcs(v):
        if isinstance(v, dict): v = v.get('1')
        elif isinstance(v, list): v = v[0] if v else None
        return [n for n in (v or []) if isinstance(n, int)]
    used = set()
    for k, x in qa.items():
        if x[0]: z = Q.get(k) or {}; used |= set(npcs(z.get('2'))) | set(npcs(z.get('3')))
    out = {}
    for n in sorted(used):
        v = N.get(str(n)) or {}
        w, name = v.get('8'), v.get('1')
        if not (w and name): continue
        zs = w.items() if isinstance(w, dict) else ((str(i + 1), p) for i, p in enumerate(w) if p)
        paths = []
        for z, pl in zs:
            if z not in fit: continue
            c, kx, ky = fit[z]
            for p in pl:
                pts = [(kx[0] * y + kx[1], ky[0] * x + ky[1]) for x, y in p]
                if len(pts) < 2 or max(math.hypot(a - pts[0][0], b - pts[0][1]) for a, b in pts) < 15: continue
                length = sum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1))
                gap = max(8, length / 79)
                keep = [pts[0]]
                for q in pts[1:-1]:
                    if math.hypot(q[0] - keep[-1][0], q[1] - keep[-1][1]) >= gap: keep.append(q)
                keep.append(pts[-1])
                path = [int(c)] + [int(round(u)) for q in keep for u in q]
                if path not in paths: paths.append(path)
        if paths and name not in out: out[name] = paths
    return out


# talent tab order -> weight key (as the Gear upgrades page reads talents: Druid tab 3 = restoration)
TAB_SPECS = {'WARRIOR': ['arms', 'fury', 'protection'], 'PALADIN': ['holy', 'protection', 'retribution'],
             'HUNTER': ['beastmastery', 'marksmanship', 'survival'], 'ROGUE': ['assassination', 'combat', 'subtlety'],
             'PRIEST': ['discipline', 'holy', 'shadow'], 'SHAMAN': ['elemental', 'enhancement', 'restoration'],
             'MAGE': ['arcane', 'fire', 'frost'], 'WARLOCK': ['affliction', 'demonology', 'destruction'],
             'DRUID': ['balance', 'feral', 'restoration']}


def gear_db():
    """The Gear upgrades page's own data (public/data/gear-<hash>.bin), so the scores match the page exactly."""
    import gzip
    if not os.path.exists(GEAR_PAGE): return None
    m = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', open(GEAR_PAGE, encoding='utf-8').read())
    p = m and os.path.join(PUB, 'data', m.group(1))
    return json.loads(gzip.decompress(open(p, 'rb').read())) if p and os.path.exists(p) else None


def gear_weights(w):
    # (fx / fo: {item id: what its own effect is worth}, main and off hand)
    return '{%s}' % ','.join('%s={%s}' % (k, ','.join('[%d]=%s' % (int(i), lua(round(y, 4))) for i, y in sorted(x.items(), key=lambda t: int(t[0]))))
                             if isinstance(x, dict) else '%s=%s' % (k, lua(round(x, 4))) for k, x in sorted(w.items()) if k != 'haste')   # (only a glove enchant has haste, no quest reward: 24 Dec)


def export_gear(db):
    """Gear upgrades' data -> Data_Gear.lua: stat weights for every class and spec, and each wearable item's stats,
    so the guide can point at the best quest reward with the same scores as the Gear upgrades page."""
    hdr = '-- Made by scripts/guide_addon.py (wow.junhots.com) from the Gear upgrades data. Do not edit by hand.\nlocal _, ns = ...\n'
    b = [hdr, '-- weights: [class][spec] = { {up to level, {stat = weight}}, ... } (our own leveling sims, %s)\nns.GW = {\n' % db['meta']['weights'].get('date', '')]
    for cls, specs in sorted(db['W'].items()):
        b.append('%s={' % cls)
        for sp, v in sorted(specs.items()):
            b.append('%s={%s},' % (sp, ','.join('{%d,%s}' % (u, gear_weights(w)) for u, w in v['b'])))
        b.append('},\n')
    b.append('}\nns.GSPEC = %s\n' % lua(TAB_SPECS))
    b.append('ns.GARMOR = {%s}\n' % ','.join('[%s]=%d' % (k, v) for k, v in sorted(db['aprof'].items(), key=lambda kv: int(kv[0]))))
    b.append('ns.GWPN = {%s}\n' % ','.join('[%s]={%s}' % (k, ','.join('[%d]=true' % x for x in v)) for k, v in sorted(db['wprof'].items(), key=lambda kv: int(kv[0]))))
    b.append('-- items: [id] = {inventory type, class, subclass, {stat = value}, dps, speed, class mask}\nns.GI = {\n')
    n = 0
    for x in sorted(db['items'], key=lambda x: x['i']):
        if not x.get('v'): continue
        w = x.get('w') or [None, None]
        b.append('[%d]={%d,%d,%d,%s,%s,%s,%s},\n' % (x['i'], x['v'], x.get('c', 0), x.get('s', 0), lua({k: v for k, v in sorted((x.get('st') or {}).items())}),
                                                   lua(w[0]), lua(w[1]), lua(x.get('cm'))))
        n += 1
    b.append('}\n')
    return pack_block(''.join(b), 'GI'), n   # (0.3.138: the items packed: read one the first time a reward asks)


def export_mobs():
    """The quest pages' objectives (public/quest/data, the same data as the Level route) -> Data_Mobs.lua: for each quest,
    the mobs to kill and the mobs that drop its items, so the guide marks them in game (nameplate icon, tooltip line;
    Jun 5 Dec, Questie's marks). Creatures only (an object you click is not a mob). Questie's Forever database adds the
    mobs the quest pages miss (a kill it credits, an item's droppers when it names 60 or fewer; drop chance unknown = 0;
    a quest the pages don't have gets its item icon from the item pages),
    so every mob Questie marks is marked here too (Jun: a swap has to be at least as good)."""
    import glob
    hdr = '-- Made by scripts/guide_addon.py (wow.junhots.com) from the quest pages data. Do not edit by hand.\nlocal _, ns = ...\n'
    b = [hdr, '-- [quest] = { {objective name, item icon ("" = kill), npc id, drop %% (0 = kill or not known), npc id, drop %%, ...}, ... }\nns.QMOB = {\n']
    qdb = None
    qp = os.path.join(SRC, 'level-route', 'qdb-28nov-questie.json')
    if os.path.exists(qp): qdb = json.load(open(qp, encoding='utf-8'))
    mobs = {}   # quest -> [[name, icon, {npc: pct}], ...]
    for f in sorted(glob.glob(os.path.join(PUB, 'quest', 'data', 'q[0-9]*.json'))):
        for k, v in json.load(open(f, encoding='utf-8')).items():
            if not isinstance(v, dict): continue
            objs = []
            for o in v.get('o', []):
                if o.get('k') not in ('k', 'i') or not o.get('n'): continue
                ids = {}
                for x in o.get('src', []):
                    if not x.get('o') and x.get('id'): ids[x['id']] = (x.get('p') or 0) if o['k'] == 'i' else 0
                objs.append([o['n'], o.get('ic', '') if o['k'] == 'i' else '', ids, o['k'], o.get('id')])
            if objs: mobs[int(k)] = objs
    added = 0
    icons = None
    if qdb:
        Q, I, N = qdb['Quest'], qdb['Item'], qdb['Npc']
        for k, x in Q.items():
            ob = x.get('10')
            if not ob: continue
            if isinstance(ob, list): ob = {str(i + 1): v for i, v in enumerate(ob)}
            objs = mobs.setdefault(int(k), [])
            def find(name, kind): return next((o for o in objs if o[0] == name and o[3] == kind), None)
            for c in ob.get('1') or []:
                if not (c and c[0]) or any(c[0] in o[2] for o in objs): continue
                nm = (c[1] if len(c) > 1 and c[1] else None) or (N.get(str(c[0])) or {}).get('1')
                if not nm: continue
                o = find(nm, 'k')
                if not o: o = [nm, '', {}, 'k', None]; objs.append(o)
                o[2][c[0]] = 0; added += 1
            for it in ob.get('3') or []:
                if not (it and it[0]): continue
                dr = (I.get(str(it[0])) or {}).get('2') or []
                nm = (I.get(str(it[0])) or {}).get('1')
                if not nm or not (0 < len(dr) <= 60): continue   # (more: a potion, cloth, a gem anything drops)
                # (the page's item by its number first: its name is the newest game's, Questie's can be an older one, and the
                # same item came twice, "Corma's Heart" and "Comar's Heart"; 0.3.162)
                o = next((o for o in objs if o[3] == 'i' and o[4] == it[0]), None) or find(nm, 'i')
                if not o:   # (an item objective the quest pages don't have: its icon from the item pages, else a bag)
                    if icons is None:
                        icons = {}
                        for g in glob.glob(os.path.join(PUB, 'item', 'data', 'i[0-9]*.json')):
                            for ik, iv in json.load(open(g, encoding='utf-8')).items():
                                if isinstance(iv, dict) and iv.get('ic'): icons[int(ik)] = iv['ic']
                    o = [nm, icons.get(it[0], 'inv_misc_bag_08'), {}, 'i', it[0]]; objs.append(o)
                for n in dr:
                    if n not in o[2]: o[2][n] = 0; added += 1
    # which monster first (the Target button names the first three): one that stands where a route sends you for the quest,
    # then one near the quest's level, then the likeliest drop. By the drop alone A New Plague, level 9 in Tirisfal Glades,
    # named Silverpine's level 17 to 19 murlocs (website thread, 23 Dec; 0.3.167)
    NPCS = (qdb or {}).get('Npc') or {}
    qa = json.load(open(os.path.join(PUB, 'level-route', 'data', 'quests-all.json'), encoding='utf-8'))['q']
    fit, doat = zone_fit(qa), {}
    for f in sorted(glob.glob(os.path.join(PUB, 'level-route', 'data', 'routes', '*.json'))):
        if re.search(r'-opt\.json$|-u[0-9a-f]{8}\.json$', f): continue
        for s in json.load(open(f, encoding='utf-8'))['steps']:
            if s.get('t') == 'do' and s.get('q') and s.get('w') and not s.get('in'): doat.setdefault(s['q'], set()).add(tuple(s['w'][:3]))
    def spots(n):
        w = (NPCS.get(str(n)) or {}).get('7') or {}
        for z, pl in (w.items() if isinstance(w, dict) else ((str(i + 1), p) for i, p in enumerate(w) if p)):
            if z not in fit: continue
            c, kx, ky = fit[z]
            for p in pl: yield int(c), kx[0] * p[1] + kx[1], ky[0] * p[0] + ky[1]
    def order(q, ids, item):
        side = str((qa.get(str(q)) or [0, 0, 0, ''])[3] or '').replace('B', 'AH')
        row = qa.get(str(q)) or [0, 0]
        own = row[16][2] if len(row) > 16 and isinstance(row[16], list) and len(row[16]) > 2 else None   # (on no route: the quest's own spot, 0.3.172)
        lv, at = row[1] or 0, doat.get(q) or ({tuple(own[:3])} if own else ())
        most = max(ids.values(), default=0) or 0
        def key(kv):   # (a drop chance nobody knows, or a tenth of the best one: not the one to send you to)
            near = (kv[1] or 0) * 10 >= most and any(c == d[0] and math.hypot(x - d[1], y - d[2]) <= 250 for c, x, y in spots(kv[0]) for d in at) if at else False
            low = int((NPCS.get(str(kv[0])) or {}).get('4') or 0)
            fr = str((NPCS.get(str(kv[0])) or {}).get('13') or '')   # (your own side's guards carry cloth too: last)
            return (item and len(fr) == 1 and fr in (side or 'AH'), not near, bool(lv > 0 and low >= lv + 4), -(kv[1] or 0), kv[0])
        return sorted(ids.items(), key=key)[:60]
    for q, objs in mobs.items():   # (one row an item, whatever it is called)
        its = [o[4] for o in objs if o[3] == 'i' and o[4]]
        assert len(its) == len(set(its)), ('an item twice', q, objs)
    nq = nm = 0
    for q in sorted(mobs):
        rows = []
        for name, ic, ids, kind, _ in mobs[q]:
            if not ids: continue
            top = order(q, ids, kind == 'i')
            nm += len(top)
            rows.append('{%s,"%s",%s}' % (lua(name), ic, ','.join('%d,%s' % (i, ('%g' % round(p, 1)) if p else '0') for i, p in top)))
        if rows: b.append('[%d]={%s},\n' % (q, ','.join(rows))); nq += 1
    b.append('}\n')
    # (0.3.141, the Target button: a mob's name, for /targetexact. Every mob QMOB names, from Questie's Forever data)
    used = set()
    for q in mobs:
        for name, ic, ids, kind, _ in mobs[q]:
            used.update(i for i, p in order(q, ids, kind == 'i'))
    b.append('-- [npc id] = its name (the Target button)\nns.MOBN = {\n')
    NN = qdb['Npc'] if qdb else {}
    for i in sorted(used):
        n = (NN.get(str(i)) or {}).get('1')
        if isinstance(n, str) and n: b.append('[%d]=%s,\n' % (i, lua(n)))
    b.append('}\n')
    # (0.3.141, the rare alert: the same list Junhots Map marks, the website's rares page data (Questie's Forever ranks:
    # 4 rare, 2 rare elite). [npc id] = { name, lowest level, highest level, rank, { item ids it drops } }
    rp = os.path.join(PUB, 'rares', 'data', 'rares.json')
    b.append('-- [npc id] = { name, level from, level to, rank (4 rare, 2 rare elite), { items it drops } }\nns.RARE = {\n')
    if os.path.exists(rp):
        seen = set()
        for r in json.load(open(rp, encoding='utf-8'))['r']:
            if r[0] in seen: continue
            seen.add(r[0])
            b.append('[%d]={%s,%d,%d,%d,{%s}},\n' % (r[0], lua(r[1]), r[2], r[3], r[4], ','.join(str(int(x)) for x in (r[8] or []))))
    b.append('}\n')
    return ''.join(b), nq, nm


def export_givers():
    """Who gives and who takes each quest (Questie's Forever database, startedBy/finishedBy npc ids), for the quests the
    guide knows (Data_Quests.lua, every quest players were seen doing on Forever) -> Data_Givers.lua, so an NPC's
    tooltip lists the quests it has for you and the ones you can hand in there (Jun 5 Dec: Questie's NPC tooltips;
    Questie is off). People only: an object or an item that starts a quest has no unit tooltip."""
    qp = os.path.join(SRC, 'level-route', 'qdb-28nov-questie.json')
    ap = os.path.join(DATA, 'quests-all.json')
    if not (os.path.exists(qp) and os.path.exists(ap)): return None, 0
    QDB = json.load(open(qp, encoding='utf-8'))
    Q = QDB['Quest']
    qa = json.load(open(ap, encoding='utf-8'))['q']
    def npcs(v):   # ({npcs}, {objects}, {items}) as a list or a {"1": ...} table
        if isinstance(v, dict): v = v.get('1')
        elif isinstance(v, list): v = v[0] if v else None
        return [n for n in (v or []) if isinstance(n, int)]
    gives, takes = {}, {}
    for k, x in qa.items():
        if not x[0]: continue
        z = Q.get(k) or {}
        for n in npcs(z.get('2')): gives.setdefault(n, []).append(int(k))
        for n in npcs(z.get('3')): takes.setdefault(n, []).append(int(k))
    b = ['-- Made by scripts/guide_addon.py (wow.junhots.com) from Questie\'s Forever database. Do not edit by hand.\nlocal _, ns = ...\n',
         '-- [npc id] = { {quests it gives}, {quests it takes} }\nns.QGIVE = {\n']
    for n in sorted(set(gives) | set(takes)):
        b.append('[%d]={{%s},{%s}},\n' % (n, ','.join(map(str, sorted(gives.get(n, [])))), ','.join(map(str, sorted(takes.get(n, []))))))
    b.append('}\n')
    # objects (0.3.139, Questie's object tooltips, VS-QUESTIE.md): what a poster, a chest or a crate has for you, by the
    # name the game shows on its tooltip (the tooltip has no id). [object name] = { {zone, kind, quest, objective, item},
    # ... }: kind "g" it gives the quest, "t" takes it, "i" drops the quest's item (objective = the item's name, item = its
    # id), "o" is the quest's objective itself (objective = Questie's words for it, or nil). zone = the object's zone (the
    # game's area id, ns.ZONE): one name in several zones ("Wanted Poster") counts only in the zone you are in.
    O, I = QDB['Object'], QDB['Item']
    known = {int(k) for k, x in qa.items() if x[0]}
    objs = collections.defaultdict(set)
    for oid, o in O.items():
        n, z = o.get('1'), o.get('5') or 0
        if not n or not isinstance(z, int): continue
        for q in o.get('2') or []:
            if q in known: objs[n].add((z, 'g', q, None, None))
        for q in o.get('3') or []:
            if q in known: objs[n].add((z, 't', q, None, None))
    for k, x in Q.items():
        if int(k) not in known: continue
        ob = x.get('10') or {}
        if isinstance(ob, list): ob = {str(i + 1): v for i, v in enumerate(ob)}
        for c in ob.get('2') or []:
            o = c and O.get(str(c[0]))
            if o and o.get('1') and isinstance(o.get('5') or 0, int):
                objs[o['1']].add((o.get('5') or 0, 'o', int(k), c[1] if len(c) > 1 and isinstance(c[1], str) and c[1] else None, None))
        for it in ob.get('3') or []:
            iv = it and I.get(str(it[0])) or {}
            if not iv.get('1'): continue
            for od in iv.get('3') or []:
                o = O.get(str(od))
                if o and o.get('1') and isinstance(o.get('5') or 0, int): objs[o['1']].add((o.get('5') or 0, 'i', int(k), iv['1'], it[0]))
    b.append('-- [object name] = { {zone, "g" gives | "t" takes | "i" drops its item | "o" is its objective, quest, objective, item id}, ... }\nns.QOBJ = {\n')
    for n in sorted(objs):
        rows = sorted(objs[n], key=lambda e: (e[1], e[2], e[0], e[3] or '', e[4] or 0))
        b.append('[%s]={%s},\n' % (lua(n), ','.join(lua([e[0], e[1], e[2]] + ([e[3], e[4]] if e[4] else [e[3]] if e[3] else [])) for e in rows)))
    b.append('}\n')
    # items that start a quest (the game says "This Item Begins a Quest", not which): [item id] = quest
    b.append('-- [item id] = the quest it starts\nns.QSTARTI = {\n')
    for i in sorted(I, key=int):
        q = I[i].get('5')
        if isinstance(q, int) and q in known: b.append('[%s]=%d,\n' % (i, q))
    b.append('}\n')
    return ''.join(b), len(set(gives) | set(takes))


# (file, tables) packed after they're written (Pack.lua): only tables nothing goes through whole (no pairs/next/#).
# (Data_Gear.lua's GI: in export_gear, so check_guide_gear.py's --fix writes it packed too; Items.lua: in main)
SIDED = ('QTEXT', 'QREP')   # (keyed by quest: the other side's are let go at login, as QA's; 0.3.147)
PACKED = [('Data_Mobs.lua', ['QMOB', 'MOBN', 'RARE']), ('Data_Givers.lua', ['QGIVE', 'QOBJ', 'QSTARTI']),
          ('Data_Quests.lua', ['QTEXT', 'QREP']), ('Data_L60.lua', ['L60']), ('Data_Names.lua', ['Q', 'HOW', 'WALK'])]


def qa_lists(qrec):
    """The lists the Guide used to make by going through every quest in ns.QA (it's packed now, 0.3.138: going
    through it would read all 6,000). Each is what that loop made, from the same values ({q: the quest's QA record}):
      ns.QEITHER  Core's EitherDone: [quest] = the quests that have it in a one-of pre-quest list of 2 or more
      ns.QUNLOCK  Live's Unlocks: [quest] = the quests (not flag 8) that need it, all-of or one-of
      ns.QBYCONT  Live's side trips: [continent] = {[level] = quests}: flags 0, seconds known, objectives' continent
                  known (or 0 s), given and handed in on that continent
      ns.QIGIVER  Use's GiverQuest: [giver name, lower case] = the quest an item (a giver with no zone) starts, -1 if more
      ns.QPINS    Givers' QuestPins: [side ("A", "H", "-" both)] = {[min level] = quests} (not flag 8)"""
    def f(r, i): return r[i - 1] if len(r) >= i else None
    def num(v): return float(lua(v)) if isinstance(v, float) else v   # (the value as the data file has it)
    def has(m, b): return (int(m or 0) // b) % 2 == 1
    def low(t): return ''.join(chr(ord(c) + 32) if 'A' <= c <= 'Z' else c for c in t).replace('\u2019', "'")   # (Lua's lower: A-Z only)
    eit, unl, byc, igv, pins = collections.defaultdict(list), collections.defaultdict(list), {}, {}, {}
    for q, r in sorted(qrec.items()):
        g = f(r, 24)
        if g and len(g) > 1:
            for p in g: eit[p].append(q)
        if not has(f(r, 11), 8):
            for l in (f(r, 23) or [], f(r, 24) or []):
                for p in l: unl[p].append(q)
            pins.setdefault(f(r, 4) or '-', {}).setdefault(f(r, 3) or 0, []).append(q)
        secs, oc, gc, ec = f(r, 22), f(r, 19), f(r, 15), f(r, 7)
        if (f(r, 11) or 0) == 0 and secs is not None and (oc is not None or secs == 0) and gc is not None and gc == ec:
            byc.setdefault(gc, {}).setdefault(math.floor(num(f(r, 2) or 0)), []).append(q)
        gv = f(r, 13)
        if isinstance(gv, str) and f(r, 14) is None:
            k = low(gv)
            igv[k] = -1 if k in igv else q
    def lists(d): return '{' + ','.join('[%s]=%s' % (lua(k), lua(v)) for k, v in sorted(d.items())) + '}'
    def nest(d): return '{' + ','.join('[%s]=%s' % (lua(k), lists(v)) for k, v in sorted(d.items())) + '}'
    return ('ns.QEITHER = %s\nns.QUNLOCK = %s\nns.QBYCONT = %s\nns.QPINS = %s\nns.QIGIVER = {\n%s}\n'
            % (lists(eit), lists(unl), nest(byc), nest(pins), ''.join('[%s]=%d,\n' % (lua(k), v) for k, v in sorted(igv.items()))))


def toc_with(toc, data_files):
    """The .toc's file list: the data files of this build first, then the code files it already lists."""
    head, code = [], []
    for ln in toc.splitlines():
        if ln.startswith('#') or not ln.strip(): head.append(ln) if not code else None
        elif not ln.startswith('Data_'): code.append(ln.strip())
    while head and not head[-1].strip(): head.pop()
    first = [c for c in code if c == 'Pack.lua']   # (the packed tables' reader: before the data files that use it)
    return '\n'.join(head) + '\n\n' + '\n'.join(first + data_files + [c for c in code if c not in first]) + '\n'


L60_CLASSES = ['Warrior', 'Paladin', 'Hunter', 'Rogue', 'Priest', 'Shaman', 'Mage', 'Warlock', 'Druid']
# a part's name by its hand-in: the words jj Gear's Dungeon Set 2 page uses (SetPage.lua partName), so both addons name a part alike.
# (Not from the quest's rewards: most classes choose a box there, one for each role, since the pages have Forever's own: 26 Dec)
L60_PIECES = {'An Earnest Proposition': 'Wrists', 'Just Compensation': 'Waist and hands',
              "Anthion's Parting Words": 'Feet, legs and shoulders', 'Saving the Best for Last': 'Head and chest'}


def export_l60(lines, ZN):
    """Level 60 (Jun 8 Dec: at 60 XP no longer matters, only gold and gear): your class's Dungeon Set 2 chain as a plan
    the Guide shows once you reach 60, in the route's line format. The chain is the game's own (quests-all pre-quests
    and next quests, walked from your class's An Earnest Proposition; class pairs from the Blizzard static quest data),
    each quest's giver, objectives and hand-in placed from the quest pages (public/quest/data, the Level route's data):
    a spot in a zone, a dungeon (the route's own dungeon spots), or the Auction House in your capital for things you buy
    or someone makes. Quests at the same person are taken together, then done, then handed in together.
    -> (Data_L60.lua text, number of plans)."""
    P = {}
    for f in glob.glob(os.path.join(PUB, 'quest', 'data', 'q*.json')):
        if not f.endswith('index.json'): P.update(json.load(open(f)))
    qa = json.load(open(os.path.join(DATA, 'quests-all.json')))['q']
    qq = os.path.join(SRC, 'level-route', 'qdb-28nov-questie.json')
    qdb = json.load(open(qq, encoding='utf-8')) if os.path.exists(qq) else None
    if qdb: fill_spots(qa, qdb); real_spots(qa, qdb)
    fit = zone_fit(qa)
    stat = {}
    sf = sorted(glob.glob(os.path.join(SRC, 'blizzard-static', 'static-*.json.gz')))
    if not sf:   # (without Blizzard's class limits every plan took all four class copies of a quest: main after PR 311)
        sys.exit('guide_addon.py: no %s/blizzard-static/static-*.json.gz: the level 60 plans need its class limits '
                 '(set WF_SRC to the project folder)' % SRC)
    import gzip
    stat = json.load(gzip.open(sf[-1]))['quests']
    zid = {v: int(k) for k, v in ZN.items()}
    # a uiMap id (the quest pages' objective centres) -> the zone id the route's lines use, by the zone's name
    um = {}
    for v in P.values():
        for e in (v.get('s'), v.get('t')):
            if e and e.get('um') and e.get('z') in zid: um[e['um']] = zid[e['z']]
    # dungeons: the site's dungeon guide (public/dungeons/data/dungeons.json): each wing's entrance (its map spot, made a
    # world spot the way the quest pages do) and its bosses; the zone id the route's lines use for it
    wc, zw = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    for rec in lines:
        ex = rec[8] or {}
        if rec[5] is not None and rec[2]: zw[rec[2]][(rec[5], rec[6], rec[7])] += 1
        if ex.get('dun') and rec[2]: wc[ex['dun']][rec[2]] += 1
    mini = json.load(open(os.path.join(DATA, 'maps', 'mini.json')))['um']
    wing, wings, boss = {}, collections.defaultdict(list), {}
    for d in json.load(open(os.path.join(PUB, 'dungeons', 'data', 'dungeons.json')))['d']:
        e, nm = d.get('ent') or {}, d['n']
        b = mini.get(str(e.get('um')))
        z = (wc[nm].most_common(1)[0][0] if wc.get(nm) else None) or zid.get(nm) or zid.get(nm.split(':')[0])
        if not (b and z and e.get('x') is not None): continue
        c, x0, y0, x1, y1 = b
        wing[nm] = (z, c, round(x1 - e['y'] * (x1 - x0), 1), round(y1 - e['x'] * (y1 - y0), 1))
        wings[z].append(nm)
        for bb in d.get('b') or []:
            if bb.get('n'): boss.setdefault(bb['n'], nm)
    def dun_of(z, name=None):
        """a dungeon zone (or a wing's name) -> (name shown, zone, map, x, y), or None. A zone with several wings and
        no wing named: the dungeon's own name, at its first wing's door"""
        if name and name in wing: return (name,) + wing[name]
        if name and name.split(':')[0] in zid: z = zid[name.split(':')[0]]
        ws = wings.get(z) or []
        if not ws: return None
        return ((ws[0] if len(ws) == 1 else ZN.get(str(z), ws[0].split(':')[0])),) + wing[ws[0]]
    def classes(q):
        c = [x['name'] for x in ((stat.get(q) or {}).get('requirements') or {}).get('classes', [])]
        return c or (P.get(q) or {}).get('c') or []
    # Forever's own classes: Alliance shamans and Horde paladins have only Forever's four hand-ins (97411 and up), and the
    # data has no quest after them. The way between them is every class's: their side's warrior chain, with their own four;
    # what they ask for from the same class's quest on the other side where their own page has no objectives yet
    # (0.3.172; the same steps as jj Gear 0.2.76's SetData.lua)
    warrior = {'A': ['8912', '8937', '8959', '9006'], 'H': ['8920', '8944', '9022', '9013']}
    for F, C, own, other in (('H', 'Paladin', 97411, ['8908', '8933', '8954', '9002']), ('A', 'Shaman', 97447, ['8918', '8942', '8957', '9011'])):
        for i, (w, o) in enumerate(zip(warrior[F], other)):
            q = str(own + i)
            if w not in qa or o not in qa: continue
            x = list(qa[w]); mine = qa.get(q)
            if mine: x[0:4] = mine[0:4]
            qa[q] = x
            pw, po, pg = P.get(w) or {}, P.get(o) or {}, dict(P.get(q) or {})
            objs = [ob for ob in pg.get('o') or [] if ob.get('n')]
            # (the first asks for the side's own blood or venom, as every class's there: its page has it)
            pg.update(n=pw.get('n'), s=pw.get('s'), t=pw.get('t'), c=[C], o=objs or po.get('o') or [], rg=pg.get('rg') or po.get('rg'))
            P[q] = pg
            stat[q] = {'requirements': {'classes': [{'name': C}]}}
            for y in qa.values():
                for l in (y[10], y[11]):
                    if l and any(str(p) == w for p in l) and own + i not in l: l.append(own + i)
    def forme(q, F, C):
        x = qa.get(q)
        if not x: return False
        if x[3] and x[3] != F: return False
        c = classes(q)
        return not c or C in c
    succ = collections.defaultdict(set)
    for k, x in qa.items():
        for pq in (x[10] or []) + (x[11] or []): succ[str(pq)].add(k)
        if x[12]: succ[k].add(str(x[12]))
    # the Auction House: the auctioneer nearest your chain's first giver, in that capital (Questie's Forever spawns)
    def ah_near(z, mx, my):
        best = None
        for nid, v in ((qdb or {}).get('Npc') or {}).items():
            if not (v.get('1') or '').startswith('Auctioneer '): continue
            for sp in ((v.get('7') or {}).get(str(z)) or []):
                d = math.hypot(sp[0] - mx, sp[1] - my)
                if not best or d < best[0]: best = (d, sp[0], sp[1])
        return best and (best[1], best[2])
    def spot(z, mx, my):
        w = zone_world(fit, z, mx, my)
        return [z, round(mx, 1), round(my, 1), w[0], round(w[1], 1), round(w[2], 1)] if w else None
    seen_at = {}   # a person who stands inside somewhere: the place the chain met them first (Bodley in Blackrock
                   # Mountain gives the Dire Maul piece's quest too; the quest pages put him where its objective is)
    def person(q, which):
        """giver ('s') or hand-in ('t'): (place key, [zone, x, y, map, wx, wy], extra)"""
        x, pg = qa[q], (P.get(q) or {}).get(which) or {}
        z, sp = (x[5], x[19]) if which == 's' else (x[9], x[18])
        who = x[4] if which == 's' else x[8]
        if pg.get('in') or not (isinstance(sp, list) and len(sp) == 3 and sp[2]):
            if who in seen_at: return seen_at[who]
            dn = (P.get(q) or {}).get('dn') or {}
            d = dun_of(zid.get(dn.get('n', '').split(':')[0]), dn.get('n')) if which == 't' and dn else None
            d = d or dun_of(zid.get(pg.get('z')), pg.get('z')) or dun_of(z)
            if d: r = ('dun', d[0]), [d[1], None, None, d[2], d[3], d[4]], {'dun': d[0], 'i': 1}
            else:
                zz = z or zid.get(pg.get('z'))
                if zz not in zw: return None, None, None
                c, wx, wy = zw[zz].most_common(1)[0][0]   # (a zone the map has no spot in, like Blackrock Mountain: its way in)
                r = ('npc', who, zz), [zz, None, None, c, wx, wy], {'i': 1, 'wi': 1}
            seen_at[who] = r
            return r
        return ('npc', who, z), [z, round(sp[0], 1), round(sp[1], 1), sp[2][0], round(sp[2][1], 1), round(sp[2][2], 1)], {}
    hand_fix = {}
    def objectives(q, ah, F):
        """a quest's objective places: [(place key, spot, extra, [objective names])]"""
        v, x = P.get(q) or {}, qa[q]
        dn = (v.get('dn') or {}).get('n')
        out = collections.OrderedDict()
        def add(key, sp, ex, name):
            if key not in out: out[key] = [sp, dict(ex), []]
            if name not in out[key][2]: out[key][2].append(name)
            if key == ('ah',): out[key][1].setdefault('ah', []).append(name)
        tk, tsp, tex = person(q, 't')
        carry = []
        kills = {o.get('n') for o in v.get('o') or [] if o.get('k') == 'k'}
        for o in v.get('o') or []:
            nm = o.get('n')
            if not nm or o.get('gv'): continue   # (an item the quest gives you)
            ctr = o.get('ctr')
            # a boss of a dungeon drops it, or is it (the dungeon guide's boss lists): that wing. Several, for other
            # classes too (the Left Piece of Lord Valthalak's Amulet): the one this quest has you kill
            srcs = [x['n'] for x in o.get('src') or [] if x.get('n') in boss]
            if o.get('k') == 'k' and nm in boss: srcs = [nm]
            ws = {boss[n] for n in srcs if n in kills} or {boss[n] for n in srcs}
            if len(ws) == 1:
                d = dun_of(None, ws.pop()); add(('dun', d[0]), [d[1], None, None, d[2], d[3], d[4]], {'dun': d[0], 'dq': d[0], 'i': 1}, nm)
                continue
            # sold by a vendor (the Hallowed Brazier at the Argent Dawn's quartermasters): one of your side who stays in one
            # zone. One who moves around (Lhara at the Darkmoon Faire) isn't a place: then the Auction House
            vs = [x for x in o.get('src') or [] if x.get('v')]
            if vs and len(vs) == len(o.get('src') or []):
                best = None
                for x in vs:
                    nv = ((qdb or {}).get('Npc') or {}).get(str(x.get('id'))) or {}
                    if nv.get('13') not in (None, 'AH', F): continue
                    zz = [zn for zn, l in (nv.get('7') or {}).items() if l and str(zn) in fit]
                    if len(zz) == 1 and (not best or x['n'] < best[0]): best = (x['n'], int(zz[0]), nv['7'][zz[0]][0])
                if best:
                    add(('npc', best[0], best[1]), spot(best[1], best[2][0], best[2][1]), {'by': [nm]}, nm); continue
                if ah:
                    add(('ah',), ah, {}, nm); continue
            # ([?, [], zone]: somewhere in a zone with no map spots, a dungeon; [x, y, map, x, y]: a spot)
            zs = [p[2] for p in (o.get('sp') or []) if isinstance(p, list) and len(p) == 3 and isinstance(p[1], list) and isinstance(p[2], int)]
            if ctr and um.get(ctr[0]) and spot(um[ctr[0]], ctr[1], ctr[2]):
                z = um[ctr[0]]; add(('z', z), spot(z, ctr[1], ctr[2]), {}, nm)
            elif zs and dun_of(zs[0], dn):
                d = dun_of(zs[0], dn); add(('dun', d[0]), [d[1], None, None, d[2], d[3], d[4]], {'dun': d[0], 'dq': d[0], 'i': 1}, nm)
            elif o.get('k') == 'i' and not o.get('src') and (o.get('bu') or o.get('mk')) and ah:   # (bought, or someone makes it)
                add(('ah',), ah, {}, nm)
            elif tk and tk[0] == 'dun':   # (somewhere inside the dungeon you hand it in, Falrin in Dire Maul)
                add(tk, tsp, dict(tex, dq=tex.get('dun')), nm)
            elif x[15] and isinstance(x[16], list) and len(x[16]) == 3 and x[16][2]:
                z, sp = x[15], x[16]; add(('z', z), [z, round(sp[0], 1), round(sp[1], 1), sp[2][0], round(sp[2][1], 1), round(sp[2][2], 1)], {}, nm)
            elif tk:   # (a thing an earlier quest gave you, or nowhere known: said at the hand-in, so it's never "do it first" with no step)
                carry.append(nm)
        # handed in inside a dungeon you do it in: the same wing (Lord Valthalak's spirit, in Upper Blackrock Spire)
        if tk and tk[0] == 'dun':
            for k, (sp, ex, names) in out.items():
                if k[0] == 'dun' and k != tk and sp[0] == tsp[0]:
                    r = (k, sp, {'dun': ex['dun'], 'i': 1})
                    hand_fix[q] = r; seen_at[qa[q][8]] = r
                    if tk in out: o0 = out.pop(tk); [add(k, sp, ex, n) for n in o0[2]]
                    tk, tsp, tex = r
                    break
        for nm in carry: add(tk, tsp, dict(tex, dq=tex.get('dun')) if tex.get('dun') else tex, nm)   # (last: they come with the rest)
        return [(k, sp, ex, names) for k, (sp, ex, names) in out.items()]
    plans, qs = {}, set()
    for F in 'HA':
        for C in L60_CLASSES:
            st = [q for q, v in P.items() if v.get('n') == 'An Earnest Proposition' and q in qa and forme(q, F, C) and classes(q) == [C]]
            if not st: continue
            start = min(st, key=int)
            seen, todo = {start}, [start]
            while todo:
                q = todo.pop()
                for n in succ[q]:
                    if n not in seen and forme(n, F, C): seen.add(n); todo.append(n)
            if len(seen) < 10: continue   # (a copy of the chain with no quests after it: we don't know its way yet)
            g = qa[start]
            ahz = g[5]
            a = ah_near(ahz, g[19][0], g[19][1]) if isinstance(g[19], list) else None
            ah = spot(ahz, a[0], a[1]) if a else None
            done, rows, last, chap = set(), [], None, 1
            def ready(q):
                x = qa[q]
                if any(str(p) in seen and str(p) not in done for p in (x[10] or [])): return False
                one = [str(p) for p in (x[11] or []) if str(p) in seen]
                return not one or any(p in done for p in one)
            while len(done) < len(seen):
                av = sorted((q for q in seen if q not in done and ready(q)), key=int)
                if not av: break
                by = collections.OrderedDict()
                for q in av: by.setdefault(qa[q][4], []).append(q)
                wave = by.get(last) or next(iter(by.values()))
                for q in wave: rows.append(('a', q) + person(q, 's') + ([],))
                # the wave's objectives, nearest first from its giver (a place in a dungeon you hand it in at: last)
                ds, tail = [], []
                for q in wave:
                    for k, sp, ex, names in objectives(q, ah, F):
                        hk = (hand_fix.get(q) or person(q, 't'))[0]
                        (tail if k == hk else ds).append(('d', q, k, sp, ex, names))
                at = person(wave[0], 's')[1]
                while ds:
                    def far(r): return math.hypot(r[3][4] - at[4], r[3][5] - at[5]) if at and r[3] and r[3][3] == at[3] else 1e7
                    r = min(ds, key=far); ds.remove(r); rows.append(r); at = r[3] or at
                rows += tail
                for q in sorted(wave, key=lambda q: (qa[q][8] or '', int(q))):
                    rows.append(('t', q) + (hand_fix.get(q) or person(q, 't')) + ([],))
                    if (P.get(q) or {}).get('n') in L60_PIECES: rows.append(('piece', q))
                last = qa[wave[-1]][8]
                done |= set(wave)
            # lines: {t, q, zone, x, y, map, wx, wy, extra}; extra.g = the stop, extra.ch = a new part's name
            out, g_, lastkey, part = [], 0, None, None
            for r in rows:
                if r[0] == 'piece':
                    part = None; lastkey = None; continue
                t, q, key, sp, ex, names = r
                if sp is None: continue
                ex = dict(ex or {})
                if part is None:
                    nxt = next((rr for rr in rows[rows.index(r):] if rr[0] == 'piece'), None)
                    nm = nxt and L60_PIECES.get((P.get(nxt[1]) or {}).get('n'))
                    part = 'Set 2: ' + nm if nm else 'Set 2'
                    ex['ch'] = part
                if key != lastkey or 'ch' in ex: g_ += 1
                lastkey = key
                ex['g'] = g_
                if t == 'd' and names and len([o for o in (P.get(q) or {}).get('o') or [] if not o.get('gv')]) > 1: ex['ow'] = names
                if t == 'd' and 'ah' in ex: ex['ah'] = names
                out.append([t, int(q)] + sp[:3] + sp[3:6] + [ex])
                qs.add(int(q))
            plans[F + '-' + C] = out
    hdr = '-- Made by scripts/guide_addon.py (wow.junhots.com) from the website\'s quest data. Do not edit by hand.\nlocal _, ns = ...\n'
    b = [hdr, '-- level 60: your class\'s Dungeon Set 2 chain. [faction-class] = { {t, quest, zone, x, y, map, wx, wy, extra}, ... }\n',
         '-- (extra.g: its stop; extra.ch: a new part starts; extra.ow: the objectives this line is for; extra.ah: buy them)\nns.L60 = {\n']
    for k in sorted(plans):
        b.append('[%s]={\n%s},\n' % (lua(k), ''.join(lua(r) + ',\n' for r in plans[k])))
    b.append('}\n')
    # the plan's quests for the window and the arrow (not on any route: the route's quest list doesn't have them)
    b.append('ns.Q = ns.Q or {}\nlocal Q = ns.Q\n')
    for q in sorted(qs):
        v, x = P.get(str(q)) or {}, qa[str(q)]
        objs = [o['n'] for o in v.get('o') or [] if o.get('n') and not o.get('gv')]
        b.append('if not Q[%d] then Q[%d]=%s end\n' % (q, q, lua([v.get('n') or x[0], x[1], x[4], x[8], None, objs or None, None])))
    # the quest's own words when they name a thing to use (the Ghost Revealer: Bodley is only seen with it)
    b.append('ns.QT = ns.QT or {}\n')
    for q in sorted(qs):
        t = (P.get(str(q)) or {}).get('ot') or ''
        if re.search(r'\b(use|using)\b', t, re.I): b.append('ns.QT[%d] = ns.QT[%d] or %s\n' % (q, q, lua(t)))
    return ''.join(b), len(plans)


def main():
    if not os.path.isdir(ADDON):
        print('Junhots Guide: no addon source at %s, download not rebuilt' % ADDON)
        return
    data, built, rv, nlines = export(DATA)
    ngear, gdb = 0, gear_db()
    if gdb:
        data['Data_Gear.lua'], ngear = export_gear(gdb)
    data['Data_Mobs.lua'], nmq, nmm = export_mobs()
    giv, ngiv = export_givers()
    if giv: data['Data_Givers.lua'] = giv
    # (0.3.138, board 15 Dec: memory) the big keyed tables go in packed: read an entry the first time it's asked for
    for fn, names in PACKED:
        for nm in names:
            if fn in data: data[fn] = pack_block(data[fn], nm)
    toc = open(os.path.join(ADDON, NAME + '.toc'), encoding='utf-8').read()
    ver = re.search(r'^## Version:\s*(\S+)', toc, re.M).group(1)
    # (rename thread 22 Dec: the AddOns list's "jj" is in the jjWoW logo's accent, kept in this one place: JJ_ACCENT)
    kit = open(os.path.join(ADDON, 'Libs', 'JunhotsKit', 'JunhotsKit.lua'), encoding='utf-8').read()
    jj = re.search(r'^K\.JJ = "(\w{6})"', kit, re.M)   # (the kit's K.JJ when it has one: the one place for every addon)
    toc, nt = re.subn(r'^## Title:.*$', '## Title: |cff' + (jj.group(1) if jj else JJ_ACCENT) + 'jj|r Guide', toc, count=1, flags=re.M)
    if nt != 1: sys.exit('the toc has no ## Title line to stamp')
    files = {}
    for root, _, fs in os.walk(ADDON):
        for fn in fs:
            rel = os.path.relpath(os.path.join(root, fn), ADDON).replace(os.sep, '/')
            if rel.startswith('Data_') or fn in SKIP_MEDIA or fn.startswith('.'): continue
            files[rel] = open(os.path.join(root, fn), 'rb').read()
    # (the version the Guide saves for the website and shows when the game can't say: always the toc's. It said 0.3.90
    # from 0.3.90 to 0.3.123, board 13 Dec)
    core, nv = re.subn(rb'^ns\.VERSION = "[^"]*"', b'ns.VERSION = "' + ver.encode() + b'"', files['Core.lua'], count=1, flags=re.M)
    if nv != 1: sys.exit('Core.lua has no ns.VERSION line to stamp')
    files['Core.lua'] = core
    for nm in ('ITEMICON', 'ITEMID'):   # (0.3.138: quest item icons and ids by name, packed: tools/make_item_icons.py writes them plain)
        files['Items.lua'] = pack_block(files['Items.lua'].decode('utf-8'), nm).encode()
    files[NAME + '.toc'] = toc_with(toc, ['Data_Lines.lua', 'Data_Names.lua', 'Data_Routes.lua'] + (['Data_Drops.lua'] if 'Data_Drops.lua' in data else []) + (['Data_Quests.lua'] if 'Data_Quests.lua' in data else []) + (['Data_L60.lua'] if 'Data_L60.lua' in data else []) + ['Data_Mobs.lua'] + (['Data_Givers.lua'] if 'Data_Givers.lua' in data else []) + (['Data_Gear.lua'] if ngear else [])).encode()
    for k, v in data.items(): files[k] = v.encode()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in sorted(files):
            zi = zipfile.ZipInfo(NAME + '/' + rel, date_time=(2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED; zi.external_attr = 0o644 << 16
            z.writestr(zi, files[rel])
    os.makedirs(os.path.join(PUB, 'downloads'), exist_ok=True)
    zp = os.path.join(PUB, 'downloads', NAME + '.zip')
    old = open(zp, 'rb').read() if os.path.exists(zp) else None
    if old != buf.getvalue():
        open(zp, 'wb').write(buf.getvalue())
    info = {'addon': ver, 'data': built, 'routes': rv}
    with open(os.path.join(PUB, 'downloads', NAME + '.json'), 'w') as o:
        json.dump(info, o, separators=(',', ':'), sort_keys=True); o.write('\n')
    print('Junhots Guide %s: %d routes, %d lines, %d items, data %s, zip %d KB%s' % (ver, len(rv), nlines, ngear, built, len(buf.getvalue()) // 1024,
                                                                         '' if old != buf.getvalue() else ' (unchanged)'))


if __name__ == '__main__':
    main()
