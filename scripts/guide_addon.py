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
GEAR_PAGE = os.path.join(PUB, 'gear-upgrades/index.html')   # its data file: the items + our own stat weights the page uses
SKIP_MEDIA = {'Inter-Regular.ttf'}   # not used by the addon (Medium reads better at game sizes). (Plan.lua ships empty: the website writes it, and sends it again when an update emptied it)
T = {'accept': 'a', 'turnin': 't', 'do': 'd', 'section': 's', 'hearth': 'h', 'bind': 'b', 'fp': 'f', 'train': 'r', 'note': 'n'}
CH = 2500   # route lines per Data_Lines_N.lua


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
    ZNAMES = set(ZN.values()) | set('The ' + z for z in ZN.values())
    lines, lindex, routes, usedQ, usedN = [], {}, {}, set(), set()
    WHY, HS = {}, {}
    # a line's town: the flight master's town within 300 yards (the page's placeName, for a stop with several people)
    TX = list(json.load(open(os.path.join(data_dir, 'travel.json')))['taxi'].values())
    def town(w):
        if not w or w[0] is None: return None
        b = min(((math.hypot(t[1] - w[1], t[2] - w[2]), t[3]) for t in TX if t[0] == w[0]), default=None)
        return b[1].split(',')[0] if b and b[0] < 300 else None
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
        runs, k = [], 0   # ids as runs "a-b"; lv/xp as "step:value" only where it changes / is set
        while k < len(ids):
            j = k
            while j + 1 < len(ids) and ids[j + 1] == ids[j] + 1: j += 1
            runs.append(str(ids[k]) if j == k else '%d-%d' % (ids[k], ids[j])); k = j + 1
        routes[r['id']] = dict(race=r['race'], cls=r['cls'], fac=r['fac'], start=r['start'], v=h, n=len(ids), ids=','.join(runs),
                               lv=','.join('%d:%d' % (k + 1, v) for k, v in enumerate(lvs) if k == 0 or v != lvs[k - 1]),
                               xp=','.join('%d:%d' % (k + 1, v) for k, v in enumerate(xps) if v))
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
        fi, fo = os.path.join(td, 'in.json'), os.path.join(td, 'out.json')
        json.dump(HS, open(fi, 'w'))
        subprocess.run(['node', os.path.join(REPO, 'scripts', 'guide_hearth_skip.cjs'), fi, fo], check=True)
        for rid, sk in json.load(open(fo)).items():
            if sk: routes[rid]['hs'] = ','.join(str(i + 1) for i in sk)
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
    for i in range(0, len(lines), CH):
        b = [hdr, 'local L = ns.LINES or {}; ns.LINES = L\n', 'local function add(t) L[#L + 1] = t end\n']
        b += ['add(' + lua(rec) + ')\n' for rec in lines[i:i + CH]]
        out['Data_Lines_%d.lua' % (i // CH + 1)] = ''.join(b)

    def placeOf(m, who):
        if not who: return None
        pm = re.search(re.escape(who) + r"(?:,[^,]*,)? (?:in|at) ((?:[A-Z][\w'-]*|of|the)(?: (?:[A-Z][\w'-]*|of|the))*)", m[5] or '')
        if not pm: return None
        pl = re.sub(r'(?: of| the)+$', '', pm.group(1)); pl = pl[0].upper() + pl[1:]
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
    # where a person stands when the map can't show it (Jun 6 Dec, Sebastian Jurgens: on an oil rig out at sea, off
    # the Tanaris map): said under their stop. scripts/data/guide-npc-where.json, checked by hand
    wp = os.path.join(REPO, 'scripts/data/guide-npc-where.json')
    b.append('}\nns.WHERE = {\n')
    if os.path.exists(wp):
        b += ['[%s]=%s,\n' % (lua(n), lua(v['where'])) for n, v in sorted(json.load(open(wp)).items())]
    b.append('}\nns.ZONE = {\n')
    b += ['[%s]=%s,\n' % (k, lua(v)) for k, v in sorted(ZN.items(), key=lambda kv: int(kv[0]))]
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
        if os.path.exists(qq): fill_spots(qa, json.load(open(qq, encoding='utf-8')))
        def spot(v): return [None] * 3 if not (v and len(v) > 2 and v[2]) else [v[2][0], int(round(v[2][1])), int(round(v[2][2]))]
        b = [hdr, 'local Q = {}; ns.QA = Q\n']
        for q in sorted(qa, key=int):
            x = qa[q]
            if not x[0]: continue
            rec = [x[0], x[1] or 0, x[2] or 0, x[3] or None, x[8] or None, x[9] or None] + spot(x[18]) + [x[17] or 0, x[21] or 0, x[12] or None,
                   x[4] or None, x[5] or None] + spot(x[19]) + [x[15] or None] + spot(x[16]) + [x[20], x[10] or None, x[11] or None, x[13] or None, x[14] or None]
            while rec and rec[-1] is None: rec.pop()
            b.append('Q[%d]=%s\n' % (int(q), lua(rec)))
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
        out['Data_Quests.lua'] = ''.join(b)
    # (the export's own lines too: a change in how lines are made, like loot_here, is new data for the page's paste)
    built = hashlib.sha1((''.join(sorted(v['v'] for v in routes.values())) + hashlib.sha1(json.dumps(lines).encode()).hexdigest()).encode()).hexdigest()[:10]
    out['Data_Routes.lua'] = hdr + 'ns.DATA_VERSION = %s\nns.ROUTES = {\n' % lua(built) + \
        ''.join('[%s]=%s,\n' % (lua(rid), lua(v)) for rid, v in sorted(routes.items())) + '}\n' + \
        'ns.LEFTWHY = %s\n' % lua([w for w, _ in sorted(WHY.items(), key=lambda x: x[1])])
    return out, built, {rid: v['v'] for rid, v in sorted(routes.items())}, len(lines)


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


def export_gear(db):
    """Gear upgrades' data -> Data_Gear.lua: stat weights for every class and spec, and each wearable item's stats,
    so the guide can point at the best quest reward with the same scores as the Gear upgrades page."""
    hdr = '-- Made by scripts/guide_addon.py (wow.junhots.com) from the Gear upgrades data. Do not edit by hand.\nlocal _, ns = ...\n'
    b = [hdr, '-- weights: [class][spec] = { {up to level, {stat = weight}}, ... } (our own leveling sims, %s)\nns.GW = {\n' % db['meta']['weights'].get('date', '')]
    for cls, specs in sorted(db['W'].items()):
        b.append('%s={' % cls)
        for sp, v in sorted(specs.items()):
            b.append('%s={%s},' % (sp, ','.join('{%d,%s}' % (u, lua({k: round(x, 4) for k, x in sorted(w.items())})) for u, w in v['b'])))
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
    return ''.join(b), n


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
                objs.append([o['n'], o.get('ic', '') if o['k'] == 'i' else '', ids, o['k']])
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
                if not o: o = [nm, '', {}, 'k']; objs.append(o)
                o[2][c[0]] = 0; added += 1
            for it in ob.get('3') or []:
                if not (it and it[0]): continue
                dr = (I.get(str(it[0])) or {}).get('2') or []
                nm = (I.get(str(it[0])) or {}).get('1')
                if not nm or not (0 < len(dr) <= 60): continue   # (more: a potion, cloth, a gem anything drops)
                o = find(nm, 'i')
                if not o:   # (an item objective the quest pages don't have: its icon from the item pages, else a bag)
                    if icons is None:
                        icons = {}
                        for g in glob.glob(os.path.join(PUB, 'item', 'data', 'i[0-9]*.json')):
                            for ik, iv in json.load(open(g, encoding='utf-8')).items():
                                if isinstance(iv, dict) and iv.get('ic'): icons[int(ik)] = iv['ic']
                    o = [nm, icons.get(it[0], 'inv_misc_bag_08'), {}, 'i']; objs.append(o)
                for n in dr:
                    if n not in o[2]: o[2][n] = 0; added += 1
    nq = nm = 0
    for q in sorted(mobs):
        rows = []
        for name, ic, ids, kind in mobs[q]:
            if not ids: continue
            top = sorted(ids.items(), key=lambda kv: (-(kv[1] or 0), kv[0]))[:60]
            nm += len(top)
            rows.append('{%s,"%s",%s}' % (lua(name), ic, ','.join('%d,%s' % (i, ('%g' % round(p, 1)) if p else '0') for i, p in top)))
        if rows: b.append('[%d]={%s},\n' % (q, ','.join(rows))); nq += 1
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
    Q = json.load(open(qp, encoding='utf-8'))['Quest']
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
    return ''.join(b), len(set(gives) | set(takes))


def toc_with(toc, data_files):
    """The .toc's file list: the data files of this build first, then the code files it already lists."""
    head, code = [], []
    for ln in toc.splitlines():
        if ln.startswith('#') or not ln.strip(): head.append(ln) if not code else None
        elif not ln.startswith('Data_'): code.append(ln.strip())
    while head and not head[-1].strip(): head.pop()
    return '\n'.join(head) + '\n\n' + '\n'.join(data_files + code) + '\n'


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
    toc = open(os.path.join(ADDON, NAME + '.toc'), encoding='utf-8').read()
    ver = re.search(r'^## Version:\s*(\S+)', toc, re.M).group(1)
    files = {}
    for root, _, fs in os.walk(ADDON):
        for fn in fs:
            rel = os.path.relpath(os.path.join(root, fn), ADDON).replace(os.sep, '/')
            if rel.startswith('Data_') or fn in SKIP_MEDIA or fn.startswith('.'): continue
            files[rel] = open(os.path.join(root, fn), 'rb').read()
    files[NAME + '.toc'] = toc_with(toc, sorted(k for k in data if k.startswith('Data_Lines_')) + ['Data_Names.lua', 'Data_Routes.lua'] + (['Data_Drops.lua'] if 'Data_Drops.lua' in data else []) + (['Data_Quests.lua'] if 'Data_Quests.lua' in data else []) + ['Data_Mobs.lua'] + (['Data_Givers.lua'] if 'Data_Givers.lua' in data else []) + (['Data_Gear.lua'] if ngear else [])).encode()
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
