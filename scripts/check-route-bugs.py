#!/usr/bin/env python3
"""Every Level route bug Jun reported keeps a check (scripts/data/route-bugs.json).

Fails when a bug has no check, when a check's rule text is no longer in its script (a check removed or renamed),
when a saved case file is gone, or when a data assertion fails. Gaps (a bug whose check is still to be written) carry a
"todo": listed every run, and a failure with STRICT=1.
  python3 scripts/check-route-bugs.py
"""
import json, glob, math, os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
D = os.path.join(ROOT, 'public/level-route/data')
REG = json.load(open(os.path.join(ROOT, 'scripts/data/route-bugs.json')))


def routes(base_only=True):
    for f in sorted(glob.glob(os.path.join(D, 'routes', '*.json'))):
        if base_only and f.endswith('-opt.json'):
            continue
        yield os.path.basename(f)[:-5], json.load(open(f))


def a_no_zero_time():
    """Treant Muisek (3 Dec): an objective line never counts 0 seconds."""
    bad = []
    for rid, r in routes(False):
        for i, s in enumerate(r['steps']):
            if s.get('t') == 'do' and s.get('q') and s.get('ds') == 0:
                bad.append('%s line %d quest %s: 0 s' % (rid, i + 1, s['q']))
    return bad


def a_warlock_hot_and_itchy():
    """An Imp's Request (4 Dec): no warlock route takes An Imp's Request (8419, Zevrost doesn't give it on WoW Forever);
    every warlock route takes, does and hands in Hot and Itchy (8420) from Impsy."""
    bad = []
    for rid, r in routes(False):
        if not rid.endswith('-Warlock') and not rid.endswith('-Warlock-opt'):
            continue
        k = {s.get('t') for s in r['steps'] if s.get('q') == 8420}
        if any(s.get('q') == 8419 and s.get('t') in ('accept', 'do', 'turnin') for s in r['steps']):
            bad.append(rid + ": An Imp's Request (8419) is on the route")
        if not {'accept', 'do', 'turnin'} <= k:
            bad.append(rid + ': Hot and Itchy (8420) missing a line: has ' + ','.join(sorted(k)))
    return bad


def a_live_matches_main():
    """A merged fix that never reached players (4 Dec): the live route page is the one on main. Only with LIVE=1 (after
    a deploy), as a pull request is not live yet."""
    if not os.environ.get('LIVE'):
        return None
    import urllib.request, hashlib
    from live_html import as_merged
    from site_url import SITE   # site.json
    want = as_merged(open(os.path.join(ROOT, 'public/level-route/index.html'), 'rb').read())
    import time
    for _ in range(int(os.environ.get('LIVE_TRIES', '20'))):   # (a deploy takes a minute or two after the merge)
        got = urllib.request.urlopen(urllib.request.Request('%s/level-route/?v=%d' % (SITE, time.time()), headers={'User-Agent': 'Mozilla/5.0 (route-live-check)'}), timeout=30).read()
        got = as_merged(got)   # (without what Cloudflare adds)
        if hashlib.sha1(want).digest() == hashlib.sha1(got).digest():
            return []
        time.sleep(30)
    return ['live /level-route/ still differs from main after the deploy']


def a_teleport_before_npc():
    """Sanath Lim-yo (2 Dec): an NPC only a teleport reaches (Archmage Xylem, Haleh) has the teleport line before it."""
    M = json.load(open(os.path.join(D, 'route-meta.json')))['quests']; names = {'Archmage Xylem', 'Haleh'}; bad = []
    for rid, r in routes(False):
        S = r['steps']
        for i, s in enumerate(S):
            m = M.get(str(s.get('q')))
            if not m or s.get('t') not in ('accept', 'turnin') or (m[3] if s['t'] == 'accept' else m[4]) not in names:
                continue
            ok = False
            for t in reversed(S[:i]):
                if t.get('acc') and t.get('up'): ok = True; break
                if t.get('t') in ('fly', 'hearth') or t.get('acc'): break
            if not ok: bad.append('%s line %d: %s at %s with no teleport line before it' % (rid, i + 1, m[0], m[3] if s['t'] == 'accept' else m[4]))
    return bad


def a_gather_has_do():
    """Winter Frontier Fishery (4 Dec): a quest you must fetch something for (fish, battleground marks: the list in
    scripts/route-nodo.cjs) has a Do line between its pickup and its hand-in."""
    src = open(os.path.join(ROOT, 'scripts/route-nodo.cjs')).read()
    import re
    ids = {int(x) for x in re.findall(r'(\d{3,6}):', src[src.index('const NEED'):src.index('let n = 0')])}
    bad = []
    for rid, r in routes(False):
        did = set()
        for i, s in enumerate(r['steps']):
            q = s.get('q')
            if not q: continue
            if s.get('t') == 'accept': did.discard(q)
            elif s.get('t') == 'do': did.add(q)
            elif s.get('t') == 'turnin' and q in ids and q not in did:
                bad.append('%s line %d: hand-in of %s with no Do line before it' % (rid, i + 1, q))
    return bad


def a_breadcrumbs_known():
    """Yuka Screwspigot (6 Dec): the route page knows every lead-in quest (BREAD) the Questie Forever data has, so one
    whose quest it leads to is in your log or done is never offered."""
    import re
    want = {int(k): v['b'] for k, v in json.load(open(os.path.join(ROOT, 'scripts/data/quest-extra.json')))['q'].items() if 'b' in v}
    m = re.search(r'var BREAD = \{([0-9:,]*)\};', open(os.path.join(ROOT, 'public/level-route/index.html')).read())
    if not m:
        return ['public/level-route/index.html: no BREAD table']
    got = {int(a): int(b) for a, b in (x.split(':') for x in m.group(1).split(',') if x)}
    return ['lead-in %d -> %s on the page, %s in quest-extra.json' % (q, got.get(q), want.get(q)) for q in sorted(set(want) | set(got)) if got.get(q) != want.get(q)]


def a_swim_in_timed():
    """Half-Buried Mech (Jun 6 Dec, "omg siwiming takes forever"): a place only the sea reaches (travel.json swimIn) is
    timed as a swim from its shore spot at swim speed, on the route page's own travel code, from every route line before it."""
    import re, subprocess, tempfile
    page = open(os.path.join(ROOT, 'public/level-route/index.html')).read()
    a = page.index('(function (root) {\n'); b = page.index('})(this);', a) + len('})(this);')
    tr = json.load(open(os.path.join(ROOT, 'public/level-route/data/travel.json')))
    if not any('Half-Buried' in c.get('name', '') for c in tr.get('swimIn', [])):
        return ['travel.json: no swimIn entry for the Half-Buried Mech cove']
    spots = []
    for f in sorted(glob.glob(os.path.join(ROOT, 'public/level-route/data/routes/*.json'))):
        st = json.load(open(f))['steps']; prev = None
        for s in st:
            w = s.get('w')
            if not w: continue
            for c in tr['swimIn']:
                bx = c['box']
                inb = lambda v: c['map'] == v[0] and bx[0] <= v[1] <= bx[1] and bx[2] <= v[2] <= bx[3]
                if inb(w) and prev and not inb(prev):   # (coming in from outside)
                    spots.append([os.path.basename(f), s.get('q'), prev, w, c['entry']])
            prev = w
        if len(spots) > 400: break
    for c in tr['swimIn']:
        bx = c['box']; e = c['entry']
        if bx[0] <= e[0] <= bx[1] and bx[2] <= e[1] <= bx[3]: return ['travel.json swimIn %s: its shore spot is inside its box' % c['name']]
    probe = [[0, None, [c['map'], c['entry'][0], c['entry'][1]], [c['map'], (c['box'][0] + c['box'][1]) / 2, (c['box'][2] + c['box'][3]) / 2], c['entry']] for c in tr['swimIn']]
    js = page[a:b].replace('})(this);', '})(global);') + """
const T = new global.RouteTravel(require(process.argv[2])), bad = [];
for (const [f, q, p, w, e] of require(process.argv[3])) { const P = v => ({ map: v[0], x: v[1], y: v[2] });
  const r = T.route(P(p), P(w), { known: new Set(), fac: 'H', lvl: 60 }), need = Math.hypot(w[1] - e[0], w[2] - e[1]) / 4.722222;
  const sw = r ? r.legs.filter(l => l.swim).reduce((t, l) => t + l.secs, 0) : 0;
  if (sw < need * 0.99) bad.push(f + ' quest ' + q + ': ' + Math.round(sw) + ' s swimming, needs ' + Math.round(need) + ' s from the shore spot'); }
console.log(JSON.stringify(bad));"""
    with tempfile.TemporaryDirectory() as d:
        open(os.path.join(d, 't.js'), 'w').write(js.replace("if (typeof module !== 'undefined') module.exports = Travel; else root.RouteTravel = Travel;", 'root.RouteTravel = Travel;'))
        json.dump(spots + probe, open(os.path.join(d, 's.json'), 'w'))
        out = subprocess.run(['node', os.path.join(d, 't.js'), os.path.join(ROOT, 'public/level-route/data/travel.json'), os.path.join(d, 's.json')], capture_output=True, text=True)
    if out.returncode: return ['travel code failed: ' + out.stderr[-300:]]
    return json.loads(out.stdout)


def a_dungeon_door_right():
    """Jun 6 Dec (re-visits question, Orc Warlock 59): Egg Freezing/Egg Collection said Scholomance and the Krastinov
    quests said Stratholme, so the door shown was in the wrong zone. Every line inside a dungeon names the dungeon whose
    door is where the line sends you, and that is the quest's own dungeon when it has one."""
    import math
    cnt = {}
    for name, r in routes(False):
        for s in r['steps']:
            if s.get('in') and s.get('dun') and s.get('dq') == s['dun'] and s.get('w') and s.get('dr'):
                k = json.dumps([s['w'], s['dr']]); cnt.setdefault(s['dun'], {}); cnt[s['dun']][k] = cnt[s['dun']].get(k, 0) + 1
    door = {d: json.loads(max(v.items(), key=lambda kv: kv[1])[0]) for d, v in cnt.items()}
    near = lambda w, d: d in door and w and w[0] == door[d][0][0] and math.hypot(w[1] - door[d][0][1], w[2] - door[d][0][2]) < 300
    qdq = {s['q']: s['dq'] for _, r in routes(False) for s in r['steps'] if s.get('q') and s.get('dq')}
    nxt = {int(k): v[12] for k, v in json.load(open(os.path.join(D, 'quests-all.json')))['q'].items() if v[12]}
    bad = []
    for name, r in routes(False):
        for i, s in enumerate(r['steps']):
            if not (s.get('in') and s.get('dun') and s.get('w')):
                continue
            want = s.get('dq') or qdq.get(nxt.get(s.get('q')))
            if want and want != s['dun'] and near(s['w'], want) and not near(s['w'], s['dun']):
                bad.append('%s line %d q%s: says %s, the quest is in %s' % (name, i, s.get('q'), s['dun'], want))
            elif s['dun'] in door and s.get('dr') != door[s['dun']][1]:
                bad.append('%s line %d q%s: %s door spot %s, not %s' % (name, i, s.get('q'), s['dun'], s.get('dr'), door[s['dun']][1]))
    return bad[:20] + (['... %d more' % (len(bad) - 20)] if len(bad) > 20 else [])


def a_inside_part():
    """A quest with a part that is only found inside a dungeon has a line on that dungeon's visit, after its pickup and
    before its hand-in. Until 22 Dec every route handed Blueleaf Tubers in with only its three parts from Ratchet, and
    Warlocks handed The Orb of Soran'ruk in without Shadowfang Keep. scripts/data/quest-inside.json: what is inside."""
    IN, bad = json.load(open(os.path.join(ROOT, 'scripts/data/quest-inside.json')))['q'], []
    for rid, r in routes(False):
        acc, tin, ins = {}, {}, {}
        for i, s in enumerate(r['steps']):
            q = str(s.get('q'))
            if q not in IN:
                continue
            if s['t'] == 'accept':
                acc.setdefault(q, i)
            elif s['t'] == 'turnin':
                tin[q] = i
            elif s['t'] == 'do' and s.get('in'):
                ins.setdefault(q, []).append((i, s.get('dun')))
        for q, t in tin.items():
            for d in IN[q]:
                if not any(acc.get(q, -1) < i < t and n in d.split('|') for i, n in ins.get(q, [])):
                    bad.append('%s: quest %s is handed in with no line inside %s' % (rid, q, d.replace('|', ' or ')))
    return bad


def a_dungeon_visit_first():
    """The class behind The Horn of Xelthos (23 Dec): a quest whose own goal says its work is inside a dungeon is handed in
    only after a visit there. The goal is the game's text on the route page and in the dungeon journal; plain errands
    (a goal that only sends you to someone) are not work inside. LATER: known gaps with the reason, also a gap on the live
    routes; the check fails when one of them is put right and still stands here."""
    LATER = {}
    # goals that name a dungeon but whose work is in front of it, at its door, or already done
    OUTSIDE = {721: 'Hammertoe Grez stands in the dig in front of Uldaman', 722: "Hammertoe's Amulet lies in the same dig", 2283: 'the necklace drops in the dig in front of Uldaman',
               389: 'the warden stands at the door of the Stockade', 2238: 'Onin MacHammar stands outside Gnomeregan', 92432: 'the image stands outside the City of Dalaran', 92459: 'Archmage Celindra stands in the open town (Alterac Mountains 14.2, 60)', 97287: 'Archmage Celindra, the same', 5281: 'Egan stands outside Stratholme',
               294: 'the Whelgar dig in the open', 295: 'the Whelgar dig in the open', 296: 'the Whelgar dig in the open', 305: 'the Whelgar dig in the open',
               6601: 'an errand to Rexxar', 78270: 'the locks are on Venture Co. mobs; the goal text is the next quest\'s'}
    META = json.load(open(os.path.join(D, 'route-meta.json')))['quests']
    IN = json.load(open(os.path.join(ROOT, 'scripts/data/quest-inside.json')))['q']
    goal = {}
    def walk(o):
        if isinstance(o, dict):
            if isinstance(o.get('id'), int) and isinstance(o.get('o'), str):
                goal[o['id']] = o['o']
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(json.load(open(os.path.join(ROOT, 'public/dungeons/data/dungeons.json'))))
    names = {}
    allr = list(routes(False))
    for rid, r in allr:
        for s in r['steps']:
            if s.get('in') and s.get('dun'):
                n = s['dun'].split(':')[0]
                names.setdefault('Blackrock Spire' if n.endswith('Blackrock Spire') else n[4:] if n.startswith('The ') else n, set()).add(s['dun'])
    bad, seen = [], set()
    for rid, r in allr:
        st, acc = r['steps'], {}
        for i, s in enumerate(st):
            q = s.get('q')
            if s.get('t') == 'accept':
                acc.setdefault(q, i)
            if s.get('t') != 'turnin' or not q or q in OUTSIDE:
                continue
            m = META.get(str(q)) or []
            tx = (m[5] if len(m) > 5 else '') + ' ' + goal.get(q, '')
            hit = [n for n in names if n in tx]
            if not hit and str(q) not in IN:
                continue
            a = acc.get(q, -1)
            if s.get('in') or a >= 0 and st[a].get('in') or any(x.get('in') and (not hit or any(x.get('dun') in names[n] for n in hit)) for x in st[a + 1:i]):
                continue
            seen.add(q)
            if q not in LATER:
                bad.append('%s: quest %s (%s) is handed in without a visit to %s' % (rid, q, m[0] if m else '', ' / '.join(hit) or ' / '.join(IN[str(q)])))
    return bad + ['quest %s is right on every route now: take it off LATER' % q for q in LATER if q not in seen]


def a_far_under_level():
    """The Horn of Xelthos (level 23) was the first step of two Rogue routes, and three level 22 to 24 beasts of the Barrens
    were to be killed at level 11 (23 Dec). No quest is handed in more than 11 levels under its own level. TALK: quests with
    nothing to kill or fetch, whose level says nothing about who can do them."""
    TALK = {7905: 'The Darkmoon Faire: hand a ticket in', 7810: 'Arena Master: speak with Short John Mithril', 79090: 'Repelling Invaders: hand a mark in'}
    QA, bad = json.load(open(os.path.join(D, 'quests-all.json')))['q'], []
    LATER = set()
    for rid, r in routes(False):
        for i, s in enumerate(r['steps']):
            q = s.get('q')
            if s.get('t') == 'turnin' and str(q) in QA and q not in TALK and q not in LATER and (QA[str(q)][1] or 0) - (s.get('lv') or 0) > 11:
                bad.append('%s line %d: %s (level %s) is handed in at level %s' % (rid, i + 1, QA[str(q)][0], QA[str(q)][1], s.get('lv')))
    return bad


def a_dungeon_item_pickup():
    """A quest that starts from an item found in a dungeon can only be picked up on that dungeon's visit: next to the
    visit's own lines, and after them when a boss drops it (The Unsent Letter, 373: Edwin VanCleef). On 22 Dec most Alliance
    routes picked The Unsent Letter up, and some handed it in, before The Deadmines."""
    boss, bad = {373}, []
    for rid, r in routes(False):
        st = r['steps']
        for i, s in enumerate(st):
            if s.get('t') != 'accept' or s.get('w') or s.get('in') or not s.get('dq'):
                continue
            run = [k for k, x in enumerate(st) if x.get('in') and s['dq'] in (x.get('dun'), x.get('dq'))]
            if not run:
                continue
            same = lambda x: x.get('t') not in ('accept', 'do', 'turnin') or x.get('t') == 'accept' and not x.get('w') and x.get('dq') == s['dq']   # (its own kind, and lines that are not a quest's)
            a = i
            while a + 1 < len(st) and not st[a + 1].get('in') and same(st[a + 1]):
                a += 1
            before = a + 1 == run[0] and s['q'] not in boss
            b = i
            while b > 0 and not st[b - 1].get('in') and same(st[b - 1]):
                b -= 1
            if not (before or b - 1 == run[-1] or run[0] < i < run[-1]):
                bad.append('%s line %d: quest %d picked up away from the visit to %s (lines %d-%d)' % (rid, i, s['q'], s['dq'], run[0], run[-1]))
    return bad


def a_start_area_first():
    """Free first line (19 Dec, Guide new-player pass): the clock gave a route's first line for free, so Dwarf and Gnome
    routes began with a trainer in Goldshire at level 4 and Human routes ran to Dun Morogh at 4.5. Every route with a
    known start spot (scripts/data/route-starts.json: its start area quest giver) begins within 600 yd of it, and no line
    below level 6 is more than 2500 yd from it, except a class gear quest's lines (cf, kept by Jun's keep-gear rule: Vile
    Familiars for Tauren Hunter and Shaman: the planner finds no quest with the same reward slots for them in Mulgore)
    and lines within 800 yd of them."""
    st = json.load(open(os.path.join(ROOT, 'scripts/data/route-starts.json')))['spots']
    bad = []
    for rid, r in routes(False):
        sp = st.get(rid[:-4] if rid.endswith('-opt') else rid)
        if not sp:
            continue
        far = lambda w: math.hypot(w[1] - sp[1], w[2] - sp[2]) if w[0] == sp[0] else 1e9   # (another continent: 1e9)
        ws = [(i, s) for i, s in enumerate(r['steps']) if s.get('w')]
        if ws and far(ws[0][1]['w']) > 600:
            bad.append('%s: first line %d (%s %s) is %s yd from the start spot' % (rid, ws[0][0] + 1, ws[0][1].get('t'), ws[0][1].get('q') or '', round(far(ws[0][1]['w']))))
        gear = [s['w'] for i, s in ws if s.get('cf') and (s.get('lv') or 0) < 6 and far(s['w']) > 2500]
        by_gear = lambda w: any(g[0] == w[0] and math.hypot(g[1] - w[1], g[2] - w[2]) <= 800 for g in gear)
        for i, s in ws:
            if (s.get('lv') or 0) < 6 and far(s['w']) > 2500 and not by_gear(s['w']):
                bad.append('%s line %d (%s %s, level %s) is %s yd from the start spot' % (rid, i + 1, s.get('t'), s.get('q') or '', s.get('lv'), round(far(s['w']))))
                break
    return bad


def a_goal_has_line():
    """Quests whose goal the game data has only as text went from pickup to hand-in without a line (23 Dec: Powering the
    Pylons, Blood of My Blood, No Soldier Left Behind and 14 more; the Guide and the page said "hand it in" with nothing done).
    A quest with an objective in the game data, or one handed in where it was picked up whose text is more than talk, has a
    "do" line (or a line inside its dungeon), or stands in scripts/data/quest-no-line.json with the reason."""
    TALK = re.compile(r'^\W*(speak|talk|wait|read|report|meet|let|listen|see|watch|return to)\b|\bspeak with|\bspeak to|\btalk to', re.I)
    QA, M = json.load(open(os.path.join(D, 'quests-all.json')))['q'], json.load(open(os.path.join(D, 'route-meta.json')))['quests']
    OKAY, bad, seen = json.load(open(os.path.join(ROOT, 'scripts/data/quest-no-line.json')))['q'], [], set()
    for rid, r in routes(False):
        do = {s['q'] for s in r['steps'] if s.get('t') == 'do' and s.get('q')} | {s['dq'] for s in r['steps'] if s.get('in') and s.get('dq')}
        for s in r['steps']:
            q = s.get('q')
            if s.get('t') != 'turnin' or q in do or q in seen or str(q) in OKAY:
                continue
            m, x = M.get(str(q)) or [], QA.get(str(q)) or []
            text = str(m[5] or '') if len(m) > 5 else ''
            g, e = ((x[19] or [0, 0, 0])[2], (x[18] or [0, 0, 0])[2]) if x else (0, 0)
            same = g and e and g[0] == e[0] and math.hypot(g[1] - e[1], g[2] - e[2]) < 15
            if len(m) > 8 and m[8] or same and text and not TALK.search(text):
                seen.add(q); bad.append('%s: %s (%s) has a goal but no line: %s' % (rid, x[0] if x else q, q, text[:120]))
    return bad


def a_run_level():
    """A dungeon run without quests (for Novice Spelunker and the like) stood before the dungeon's lowest level: The Deadmines
    (17-26) at level 8.9 on the Orc Mage (Guide thread, 23 Dec). Such a run waits for the dungeon's lowest level; a visit with
    quests in it is at most 5 levels under it (the Horde's Vorrel's Revenge starts in the Graveyard at 26)."""
    LO = {d['n']: d['lv'][0] for d in json.load(open(os.path.join(ROOT, 'public/dungeons/data/dungeons.json')))['d']}
    bad = []
    for rid, r in routes(False):
        for i, s in enumerate(r['steps']):
            lo = LO.get(s.get('dun')) if s.get('in') else None
            if lo and int((s.get('lv') or 0) + .015) < lo - (0 if s.get('t') == 'note' else 5):
                bad.append('%s line %d: %s (from level %d) at level %s' % (rid, i + 1, s['dun'], lo, s.get('lv')))
    return bad


def a_kill_five_levels():
    """Monsters far above you (23 Dec): the search gave high quests to low levels, because the clock counted 42 seconds a kill
    at any level (26 routes did The Dark Iron War, 5 and more levels up). No line sends you to kill something more than 5 levels above you.
    A quest's monster level is an average over its monsters, some spoiled by a namesake: never taken above the quest's level.
    A quest that starts from an item a monster drops: its fight is at the pickup (The Runed Scroll, a level 26 monster at level 18)."""
    DL = json.load(open(os.path.join(ROOT, 'scripts/data/quest-drop-level.json')))['q']
    QA, K = json.load(open(os.path.join(D, 'quests-all.json')))['q'], json.load(open(os.path.join(ROOT, 'scripts/data/quest-kills.json')))['k']
    # (24 Dec: the list gives a quest with no monsters a stand-in of 8: a talk, a scene or a walk has nothing to kill. A Tale of Sorrow is a story you listen to)
    T = json.load(open(os.path.join(ROOT, 'scripts/route-clock/tasks.json')))['q']
    fight = lambda q: T[q][1] == 'kills' if q in T else (QA.get(q) or [None] * 21)[20] is not None or [k[2] for k in K[q]] != [8]
    bad = []
    for rid, r in routes(False):
        first = {}
        for i, s in enumerate(r['steps']):
            if s.get('t') in ('do', 'turnin') and s.get('q') and str(s['q']) in K and fight(str(s['q'])) and not (s['t'] == 'turnin' and str(s['q']) in DL):
                first.setdefault(s['q'], (i, s))
            if s.get('t') == 'accept' and not s.get('in') and str(s.get('q')) in DL and DL[str(s['q'])] - 5 > int(s.get('lv') or 1):
                bad.append('%s line %d: %s (%s) starts from a level %d monster at level %s' % (rid, i + 1, (QA.get(str(s['q'])) or ['?'])[0], s['q'], DL[str(s['q'])], s.get('lv')))
        for q, (i, s) in first.items():
            x = QA.get(str(q))
            lv = max([int((min(k[0], x[1]) if x[1] and x[1] > 0 else k[0]) + .5) for k in K[str(q)] if k[2] > 0] or [0]) if x else 0
            if lv - 5 > int((s.get('lv') or 0) + .015):   # (a kill or two short of the level is the level: 31.99 for 32)
                bad.append('%s line %d: %s (%s) kills level %d monsters at level %s' % (rid, i + 1, x[0], q, lv, s.get('lv')))
    return bad


def a_offer_gone():
    """A pickup the game no longer offers there (24 Dec): five routes went for They Call Him Smiling Jim after James Hyal, and Rogues
    for the way-in quests to Redridge Rendezvous (Erion's Behest, Kingly Shakedown, SI:7) with that quest long taken."""
    G, QA = json.load(open(os.path.join(ROOT, 'scripts/data/quest-gone.json')))['q'], json.load(open(os.path.join(D, 'quests-all.json')))['q']
    bad = []
    for rid, r in routes(False):
        got = set()
        for i, s in enumerate(r['steps']):
            q = s.get('q')
            if s.get('t') != 'accept' or not q:
                continue
            o = [x for x in G.get(str(q), []) if x in got] if q not in got else []
            if o:
                bad.append('%s line %d: %s (%s) is not offered any more after %s' % (rid, i + 1, QA[str(q)][0], q, QA[str(o[0])][0]))
            got.add(q)
    return bad


def a_drop_needs():
    """Kills that give nothing (site thread, 24 Dec): the Dwarf and Human Paladins killed about 40 undead for Dispelling Evil, whose stones
    drop only while you wear the Argent Dawn Commission, and no route picked one up. What such an item needs comes earlier on the route."""
    N, bad = json.load(open(os.path.join(ROOT, 'scripts/data/route-drop-needs.json')))['q'], []
    for rid, r in routes(False):
        done, seen = set(), set()
        for i, s in enumerate(r['steps']):
            q = s.get('q')
            if s.get('t') == 'turnin':
                done.add(q)
            n = N.get(str(q))
            if n and q not in seen and (s.get('t') in ('do', 'turnin') or s.get('rd') or s.get('in')):
                seen.add(q)
                if not done & set(n['any']):
                    bad.append('%s line %d: %s (%s): %s, and nothing before it gives that' % (rid, i + 1, n['n'], q, n['why']))
    return bad


def a_left_minutes():
    """A left-out quest with an impossible reason (board thread, 24 Dec): "about 20 seconds for 8,300 xp, the route reaches 60 about 2734 min
    later". The trial had put a level 58 quest at level 56 and counted hours of kills. Later can't be much more than the quest's own time, the
    trips to it (45 min for each quest that comes with it) and nothing else."""
    bad = []
    for rid, r in routes(False):
        for q, why in (r.get('left') or {}).items():
            m = re.match(r'slower: about (\d+) (seconds|min) for ([^;]*); the route reaches 60 about (\d+) min later', why)
            if not m:
                continue
            own, late = int(m[1]) if m[2] == 'min' else 1, int(m[4])
            n = 1 + (m[3].count(',') + 1 if '(with ' in m[3] else 0)
            if late > 60 and late > own + 45 * n:
                bad.append('%s: %s "%s"' % (rid, q, why))
    return bad


ASSERT = {'swim-in-timed': a_swim_in_timed, 'gather-has-do': a_gather_has_do, 'teleport-before-npc': a_teleport_before_npc, 'no-zero-time-objectives': a_no_zero_time, 'warlock-hot-and-itchy': a_warlock_hot_and_itchy,
          'live-matches-main': a_live_matches_main, 'breadcrumbs-known': a_breadcrumbs_known, 'dungeon-door-right': a_dungeon_door_right,
          'start-area-first': a_start_area_first, 'dungeon-item-pickup': a_dungeon_item_pickup, 'inside-part': a_inside_part,
          'dungeon-visit-first': a_dungeon_visit_first, 'far-under-level': a_far_under_level,
          'goal-has-line': a_goal_has_line, 'kill-five-levels': a_kill_five_levels, 'run-level': a_run_level, 'offer-gone': a_offer_gone, 'drop-needs': a_drop_needs, 'left-minutes': a_left_minutes}

fails, todo, n_ok, n_todo, skipped = [], [], 0, 0, 0
for b in REG['bugs']:
    if b.get('todo'):
        n_todo += 1
        (fails if os.environ.get('STRICT') else todo).append('%s (%s): no check yet: %s' % (b['id'], b['date'], b['todo']))
        continue
    if not b.get('checks'):
        fails.append('%s (%s): no check' % (b['id'], b['date']))
        continue
    ok = True
    for c in b['checks']:
        if 'case' in c:
            if not os.path.exists(os.path.join(ROOT, 'scripts/route-cases', c['case'])):
                ok = False; fails.append('%s: saved case %s is gone' % (b['id'], c['case']))
        elif 'script' in c:
            p = os.path.join(ROOT, c['script'])
            if not os.path.exists(p):
                ok = False; fails.append('%s: %s is gone' % (b['id'], c['script']))
            elif c['rule'] not in open(p, encoding='utf-8').read():
                ok = False; fails.append('%s: rule "%s" is no longer in %s' % (b['id'], c['rule'], c['script']))
        elif 'assert' in c:
            fn = ASSERT.get(c['assert'])
            if not fn:
                ok = False; fails.append('%s: unknown assertion %s' % (b['id'], c['assert'])); continue
            r = fn()
            if r is None:
                skipped += 1; continue
            if r:
                ok = False; fails.extend('%s: %s' % (b['id'], x) for x in r[:10])
    n_ok += ok
for f in todo:
    print('TODO ' + f)
for f in fails:
    print('FAIL ' + f)
print('route bugs: %d reported, %d with a passing check, %d still need a check%s' % (
    len(REG['bugs']), n_ok, n_todo, ', %d live-only checks skipped' % skipped if skipped else ''))
sys.exit(1 if fails else 0)
