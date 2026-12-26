"""What people really wear on WoW: Forever, counted from Blizzard's own character pages: enchants, items per slot, talents (24 Dec).

Blizzard's API (the price job's key, namespace profile-forever-<region>): /data/wow/guild/<slug>/roster lists a guild's members with class
and level, /profile/wow/character/<slug> says when somebody last logged out, .../equipment what is worn, with the enchant on it,
.../specializations the talents, .../statistics the final stats.

Who is looked at (board, 24 Dec): players of the largest guilds are further along than most, so half of the sample comes from guilds of under
SMALL members. The largest are WoWCensus.io's list (guilds.md, read once per run). There is no list of the small ones: guild names are tried
from words of the game (zones, spells, items: people name guilds after them). Every class and level band gets the same number of players
(PER_CELL, half and half), and "n of 100 players" weighs them by how many of each the rosters hold and how many of those still play.

Rules (board, 24 Dec):
- The price job comes first: at most CALLS calls a run, PER_S a second (Blizzard allows 36,000 an hour for all of our jobs together), never at
  its minutes (QUIET: the run waits them out), and the first "too many" (429) ends the run.
- A failed connection is tried again (AGAIN), so a few minutes without Blizzard cost nothing. The run ends only when more than FAIL_SHARE of its
  calls failed or the line stays dead. The runs of 24 and 25 Dec stopped at a fixed 50 of about 8,000 calls; a full count is about 20,000 calls and 66 minutes.
- No character or guild name is ever written: not to a file, not to the log. Only counts leave this script. (Blizzard's terms: nothing about
  a character is kept longer than 30 days. Here it is gone when the run ends, and a weekly run counts afresh.)
- Only who logged out within DAYS days counts. A share is shown from 50 players on (the pages do that, "seen" says how many).

  python3 scripts/worn_enchants.py --out out       (--send: and to the site, /api/admin/worn) count: out/worn.json (enchants per class and band), out/worn-gear.json (per class,
                                                   talent tree and band: items, stats, sets), out/worn-talents.json (per class and level),
                                                   out/worn-most.json (the Talent planner's part of it)
  python3 scripts/worn_enchants.py --check         the rules for failed calls, tried on made-up answers (no key, no network; in check-site.cjs)
  python3 scripts/worn_enchants.py --probe 500     what the answers hold: field names and counts, no values that could name somebody
"""
import argparse, collections, concurrent.futures, datetime, json, os, random, re, statistics, sys, threading, time, urllib.error, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blizzard_prices as B

GUILDS = 'https://wowcensus.io/forever/guilds.md'
PER_S, CALLS, DAYS, PER_CELL, SMALL, TRIES = 6, 21500, 14, 84, 300, 700
BANDS = [(10, 19), (20, 29), (30, 39), (40, 49), (50, 59), (60, 60)]
CLASS = {1: 'WARRIOR', 2: 'PALADIN', 3: 'HUNTER', 4: 'ROGUE', 5: 'PRIEST', 7: 'SHAMAN', 8: 'MAGE', 9: 'WARLOCK', 11: 'DRUID'}
QUIET = (38, 48)
AGAIN, LOST = (5, 30, 120, 300), 10   # seconds before each new try; calls that may fail every try (8 threads: a dead line ends the run after about 15 minutes)
FAIL_MIN, FAIL_SHARE = 100, .02   # failed calls that never end a run, and the share of all calls that does
# the talent trees in the order of the game's window. An answer lists only the trees somebody has points in, so a tree goes by its name's first word
# ("Shadow Magic", "Feral Combat", "Elemental Combat"), never by its place in the answer
TREES = {'WARRIOR': 'Arms Fury Protection', 'PALADIN': 'Holy Protection Retribution', 'HUNTER': 'Beast Marksmanship Survival', 'ROGUE': 'Assassination Combat Subtlety',
         'PRIEST': 'Discipline Holy Shadow', 'SHAMAN': 'Elemental Enhancement Restoration', 'MAGE': 'Arcane Fire Frost', 'WARLOCK': 'Affliction Demonology Destruction', 'DRUID': 'Balance Feral Restoration'}
TREES = {c: ['Beast Mastery' if t == 'Beast' else t for t in v.split()] for c, v in TREES.items()}
n_calls, n_fail, n_lost, t_last, why, LOCK, ENDED = 0, 0, 0, 0.0, collections.Counter(), threading.Lock(), []


class Stop(Exception): pass


def call(tok, region, path):
    """one answer, or None (no such page, or no connection after every try). The first "too many" ends the run: the price job uses the same key"""
    global n_calls, n_fail, n_lost, t_last
    url = 'https://%s.api.blizzard.com%s?namespace=profile-forever-%s&locale=en_US' % (region, urllib.parse.quote(path), region)
    for again in (*AGAIN, None):
        while QUIET[0] <= time.gmtime().tm_min < QUIET[1]: time.sleep(5)   # the price job's minutes
        with LOCK:   # one queue for all threads: PER_S a second in all
            if ENDED: raise Stop(ENDED[0])
            if n_calls >= CALLS: ENDED.append('all %d calls used' % CALLS); raise Stop(ENDED[0])
            wait = max(0, t_last + 1 / PER_S - time.time()); t_last = time.time() + wait; n_calls += 1
        time.sleep(wait)
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization': 'Bearer ' + tok}), timeout=30))
        except urllib.error.HTTPError as e:
            why[e.code] += 1
            if e.code == 429: ENDED.insert(0, 'Blizzard says too many calls'); raise Stop(ENDED[0])
            if e.code not in (502, 503, 504): return None
            kind = e.code
        except Exception as e:
            r = getattr(e, 'reason', e); kind = type(r).__name__ + (' %s' % r.errno if getattr(r, 'errno', None) else ''); why[kind] += 1   # the kind only: a message could hold the address
        with LOCK:
            n_fail += 1
            if n_fail % 25 == 1: print('no connection (%s), failed call %d of %d, %s UTC' % (kind, n_fail, n_calls, time.strftime('%H:%M:%S', time.gmtime())), flush=True)
            if n_fail > max(FAIL_MIN, FAIL_SHARE * n_calls) and not ENDED: ENDED.insert(0, 'too many failed calls: %d of %d' % (n_fail, n_calls))
            if again is None: n_lost += 1
            if n_lost > LOST and not ENDED: ENDED.insert(0, 'no connection to Blizzard: %d calls lost after %d tries each' % (n_lost, len(AGAIN) + 1))
        if again is None: return None
        end = time.time() + again
        while time.time() < end and not ENDED: time.sleep(min(1, max(0, end - time.time())))


def check():
    """the rules for failed calls, on made-up answers: a gap is waited out, a dead line and a "too many" end the run"""
    global AGAIN, PER_S, QUIET, CALLS
    import io
    AGAIN, PER_S, QUIET, CALLS, real, bad = (.01, .01, .01, .01), 1e6, (99, 99), 10 ** 6, urllib.request.urlopen, []
    def run(answer, calls):
        global n_calls, n_fail, n_lost
        n_calls = n_fail = n_lost = 0; why.clear(); ENDED.clear(); at, got, lock = [0], collections.Counter(), threading.Lock()
        def fake(req, timeout=0):
            with lock: at[0] += 1; x = answer(at[0])
            if x is None: return io.BytesIO(b'{"ok": 1}')
            raise urllib.error.URLError(ConnectionResetError(104, 'x')) if x == 'line' else urllib.error.HTTPError('u', x, 'x', {}, None)
        def one(_):
            try: got['answer' if call('t', 'us', '/x') else 'none'] += 1
            except Stop: got['stop'] += 1
        urllib.request.urlopen = fake
        try:
            with concurrent.futures.ThreadPoolExecutor(8) as pool: list(pool.map(one, range(calls)))
        finally: urllib.request.urlopen = real
        return got, at[0], (ENDED or [''])[0]
    def want(name, ok, r): print('ok  ' if ok else 'BAD ', name, dict(r[0]), 'calls', r[1], r[2]); ok or bad.append(name)
    bop = lambda **src: {'n': 'x', 'tt': [['Binds when picked up', 'w']], 'src': src}; q = lambda k: [1, 'q', 'q', 60, 'c', k, 0]
    for name, x, k in (('a quest of the Horde', bop(q=[q('H')]), 'H'), ('a quest of each side', bop(q=[q('H'), q('A')]), ''), ('a quest and a monster', bop(q=[q('H')], d=[[1]]), ''), ('may be sold on', dict(bop(q=[q('A')]), tt=[]), ''),
                       ('a PvP rank', {'n': 'x', 'pr': [7, 'Knight-Lieutenant']}, 'A'), ('a rank both sides have', {'n': 'x', 'pr': [3, 'Sergeant']}, '')): want('one side: ' + name, one_side(x) == k, ({}, 0, one_side(x)))
    r = [{'class': 'MAGE', 'band': '60', 'treeName': 'Fire', 'players': 100, 'horde': 40, 'alliance': 60, 'items': {'NECK': [[1, 20, 25], [2, 24, 0], [3, 0, 30], [4, 10, 1], [5, 2, 0]]}}]
    w = wear(r, {2: 'H', 3: 'A', 4: 'H'})['MAGE']; want('the biggest share first, one side of its own players', w == [[t, [40, 60], {'NECK': [[2, 24, 0, 'H'], [3, 0, 30, 'A'], [1, 20, 25], [4, 10, 1]]}] for t in ('', 'Fire')], ({}, 0, w))
    r = run(lambda n: 'line' if n % 150 == 0 else None, 9000); want('one in 150 fails: nobody is lost', r[0] == {'answer': 9000} and not r[2], r)
    r = run(lambda n: 'line' if 800 < n <= 830 else None, 3000); want('a short gap: waited out', r[0] == {'answer': 3000} and not r[2], r)
    r = run(lambda n: 503 if n == 5 else 404 if n % 2 else None, 100); want('a missing page is not asked twice', r[0]['none'] == 50 and r[1] == 101 and not r[2], r)
    r = run(lambda n: 'line' if n > 2000 else None, 5000); want('a dead line ends the run', r[2].startswith('no connection') and r[1] < 2200, r)
    r = run(lambda n: 'line' if n % 20 == 0 else None, 9000); want('one in 20 fails: too many', r[2].startswith('too many failed') and r[1] < 2100, r)
    r = run(lambda n: 429 if n == 300 else None, 3000); want('the first "too many" ends the run', r[2].startswith('Blizzard says') and r[1] < 320, r)
    G, it = Gear(), {'item': {'id': 7}, 'name': 'Ring', 'enchantments': [{'enchantment_id': 1}], 'set': {'item_set': {'name': 'Set'}, 'items': [{'is_equipped': True}]}}; G.ask = {7}
    for v in (3, 9, 5): G.add(Count(), ('MAGE', 5), 60, 'HORDE', {'equipped_items': [{**it, 'durability': {'value': v}}, {'item': {'id': 8}}]}, None, None)
    ok = G.fact == {7: {'item': {'id': 7}, 'name': 'Ring', 'durability': {'value': 9}, 'set': {'item_set': {'name': 'Set'}}}}
    print('ok  ' if ok else 'BAD ', 'an item is kept without its enchant and without what else is worn', '' if ok else G.fact); ok or bad.append('item facts')
    sys.exit('worn_enchants: ' + ', '.join(bad) if bad else 0)


slug = lambda name: re.sub(r'\s+', '-', name.strip().lower())


def guilds():
    """[(region, slug)] of the largest guilds, US and EU"""
    t = urllib.request.urlopen(urllib.request.Request(GUILDS, headers={'User-Agent': 'wow-site-enchant-count (weekly)'}), timeout=60).read().decode()
    out = [(m[2], slug(m[1])) for m in re.finditer(r'^\| \d+ \| <(.+?)> \| (us|eu):', t, re.M)]
    random.shuffle(out); return out


def paths(o, seen, at=''):
    """the field names of an answer, never its values"""
    if isinstance(o, dict):
        for k, v in o.items(): paths(v, seen, at + '.' + ('#' if re.fullmatch(r'\d+', k) else k))
    elif isinstance(o, list):
        for v in o: paths(v, seen, at + '[]')
    else: seen[at + ' ' + type(o).__name__] += 1


def probe(tok, want):
    gs, people, got = guilds(), [], collections.Counter()
    print('guilds in the list', len(gs)); seen = collections.Counter()
    for region, g in gs[:12]:
        r = call(tok, region, '/data/wow/guild/%s/roster' % g); got['guild found' if r else 'guild not found'] += 1
        if not r: continue
        if not seen: paths(r, seen)
        for m in r.get('members') or []:
            c = m.get('character') or {}
            people.append((region, c.get('slug') or '', c.get('level') or 0, (c.get('playable_class') or {}).get('id')))
    print(dict(got), 'members', len(people)); print('roster fields:', ', '.join(sorted(seen)))
    print('levels', sorted(collections.Counter(p[2] // 10 * 10 for p in people).items()), 'classes', collections.Counter(p[3] for p in people).most_common())
    people = [p for p in people if p[1] and p[2] >= 10]; random.shuffle(people)
    age, F, ench, slots, kinds, n = collections.Counter(), collections.defaultdict(collections.Counter), collections.Counter(), collections.Counter(), collections.Counter(), 0
    for i, (region, s, lv, cl) in enumerate(people[:want]):
        p = call(tok, region, '/profile/wow/character/' + s)
        if not p: got['no profile'] += 1; continue
        paths(p, F['profile']); d = (time.time() - (p.get('last_login_timestamp') or 0) / 1000) / 86400
        age['1 day' if d < 1 else '7 days' if d < 7 else '14 days' if d < 14 else '30 days' if d < 30 else 'older'] += 1
        got['level as in the roster' if p.get('level') == lv else 'another level'] += 1
        e = call(tok, region, '/profile/wow/character/%s/equipment' % s)
        if not e: got['no equipment'] += 1; continue
        n += 1; paths(e, F['equipment'])
        for it in e.get('equipped_items') or []:
            sl = (it.get('slot') or {}).get('type'); slots[sl] += 1
            for x in it.get('enchantments') or []:
                ench[(sl, x.get('enchantment_id'), x.get('display_string'), (x.get('source_item') or {}).get('name'))] += 1; kinds[(x.get('enchantment_slot') or {}).get('type')] += 1
        if i < 15:
            for k in ('specializations', 'professions', 'statistics'):
                r = call(tok, region, '/profile/wow/character/%s/%s' % (s, k)); got[k + (' ok' if r else ' missing')] += 1
                if r: paths(r, F[k])
    print('looked at', n, dict(got), 'last logout', dict(age), 'errors', dict(why), 'calls', n_calls)
    for k in F: print('\n' + k + ' fields:', ', '.join(sorted(x for x in F[k] if '_links' not in x and '.key.href' not in x)))
    print('\nslots worn', slots.most_common()); print('enchant slots', kinds.most_common())
    for (sl, i, t, src), c in ench.most_common(80): print(c, sl, i, t, '|', src)


def words():
    """one-word names from the game's own zones, spells and items, to try as guild names"""
    root, out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public'), set()
    def walk(o, d=0):
        if isinstance(o, str):
            for w in re.findall(r"\b[A-Z][a-z]{4,11}\b", o): out.add(w.lower())
        elif isinstance(o, dict):
            for v in o.values(): walk(v, d + 1)
        elif isinstance(o, list):
            for v in o: walk(v, d + 1)
    for f in ('item/data/index.json', 'quest/data/index.json'): walk(json.load(open(os.path.join(root, f), encoding='utf-8')))
    out = sorted(out); random.shuffle(out); return out


def band(lv): return next((i for i, (a, b) in enumerate(BANDS) if a <= lv <= b), None)


def rosters(tok, pool):
    """{half: {(class, band): [(region, slug)]}}: half 0 = guilds of SMALL members and more, 1 = smaller ones"""
    todo = guilds() + [(random.choice(('us', 'eu')), w) for w in words()[:TRIES]]
    who, size, seen, side = ({}, {}), collections.Counter(), set(), collections.Counter()
    for (region, g), r in zip(todo, pool.map(lambda x: call(tok, x[0], '/data/wow/guild/%s/roster' % x[1]), todo)):
        if not r: size['no such guild'] += 1; continue
        f = ((r.get('guild') or {}).get('faction') or {}).get('type')
        M = r.get('members') or []; h = len(M) < SMALL; size['small' if len(M) < 50 else 'middle' if h else 'large'] += 1
        for m in M:
            c = m.get('character') or {}; k, b, s = CLASS.get((c.get('playable_class') or {}).get('id')), band(c.get('level') or 0), c.get('slug')
            if k and b is not None and s and (region, s) not in seen: seen.add((region, s)); who[h].setdefault((k, b), []).append((region, s)); side[(h, k, b, f)] += 1
    print('guilds', dict(size), 'members of level 10 and up', [sum(map(len, w.values())) for w in who], 'sides', dict(collections.Counter(x[3] for x in side.elements()))); return who, side


STATS = {'ap': 'attack_power', 'rap': 'ranged_attack_power', 'sp': 'spell_power', 'heal': 'spell_healing', 'hit': 'melee_hit.value', 'rhit': 'ranged_hit.value', 'shit': 'spell_hit.value',
         'crit': 'melee_crit.value', 'rcrit': 'ranged_crit.value', 'scrit': 'spell_crit.value', 'haste': 'melee_haste.value', 'rhaste': 'ranged_haste.value', 'shaste': 'spell_haste.value',
         'mhspeed': 'main_hand_speed', 'ohspeed': 'off_hand_speed', 'mhdps': 'main_hand_dps', 'health': 'health', 'armor': 'armor.effective', 'str': 'strength.effective', 'agi': 'agility.effective',
         'sta': 'stamina.effective', 'int': 'intellect.effective', 'spi': 'spirit.effective'}


class Count:
    """one half's counts of enchants; a cell is (class, level band)"""
    def __init__(self): self.n, self.old, self.ench = [collections.Counter() for _ in range(3)]


# Blizzard's own words about the things in scripts/data/items-ask.json, as they stand on somebody who wears them: its item pages answer from an old
# build and miss the newest. Only the item: never the enchant on it, nor who wears it (26 Dec)
ASK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'items-ask.json')
FACTS = ('item', 'name', 'quality', 'media', 'level', 'item_class', 'item_subclass', 'inventory_type', 'binding', 'unique_equipped', 'limit_category', 'weapon', 'armor', 'stats', 'spells', 'requirements', 'durability', 'sell_price', 'description')


def facts(it):
    out = {k: it[k] for k in FACTS if k in it}
    if it.get('set'): out['set'] = {k: it['set'][k] for k in ('item_set', 'effects') if k in it['set']}
    return out


class Gear:
    """what both halves wear and pick: g = (class, talent tree, band), l = (class, level)"""
    def __init__(self):
        self.ask, self.fact = set(json.load(open(ASK))) if os.path.exists(ASK) else set(), {}
        self.lock, D, C = threading.Lock(), collections.defaultdict, collections.Counter
        self.n, self.item, self.set, self.stat, self.odd, self.lv = C(), D(C), D(C), D(lambda: D(list)), C(), D(lambda: {'n': 0, 'tree': C(), 'split': C(), 'build': C(), 'pt': [D(C) for _ in range(4)]})

    def add(self, half, cell, level, side, eq, sp, st):
        E, I, T, pts, odd = set(), set(), {}, [], collections.Counter()
        for it in eq.get('equipped_items') or []:
            slot = re.sub(r'_\d$', '', (it.get('slot') or {}).get('type') or '')
            if (it.get('item') or {}).get('id') and slot not in ('SHIRT', 'TABARD'): I.add((slot, it['item']['id']))
            for x in it.get('enchantments') or []:
                if (x.get('enchantment_slot') or {}).get('type') == 'TEMPORARY' or not x.get('enchantment_id'): continue
                nm = (x.get('source_item') or {}).get('name') or ''
                E.add((nm, 'WEAPON' if slot in ('MAIN_HAND', 'OFF_HAND') and 'Weapon - ' in nm else slot, x['enchantment_id']))   # on both weapons is still one player
        for g in (sp or {}).get('specialization_groups') or []:
            if g.get('is_active'):
                pts = [0, 0, 0]
                for s in g.get('specializations') or []:
                    nm = s.get('specialization_name') or (s.get('specialization') or {}).get('name') or ''
                    at = next((i for i, t in enumerate(TREES[cell[0]]) if t.split()[0] == nm.split(' ')[0]), None)
                    if at is None: odd[(cell[0], nm)] += 1; continue
                    pts[at] = s.get('spent_points') or 0
                    for x in s.get('talents') or []:
                        nm = (x.get('talent') or {}).get('name') or ((x.get('spell_tooltip') or {}).get('spell') or {}).get('name')
                        if nm: T[nm] = x.get('talent_rank') or 1
        tree = pts.index(max(pts)) if sum(pts) else -1   # -1: no talents, or none in the answer
        with self.lock:
            half.n[cell] += 1
            for e in E: half.ench[e + cell] += 1
            self.odd.update(odd)
            g = (cell[0], tree, cell[1]); self.n[g + (side,)] += 1
            for i in I: self.item[g][i + (side,)] += 1
            for it in eq.get('equipped_items') or []:
                i, new = (it.get('item') or {}).get('id'), lambda x: (x.get('durability') or {}).get('value') or 0   # the least worn-down one
                if i in self.ask and (i not in self.fact or new(it) > new(self.fact[i])): self.fact[i] = facts(it)
            if cell[1] == 5:
                for s in eq.get('equipped_item_sets') or []:
                    k = sum(1 for x in s.get('items') or [] if x.get('is_equipped'))
                    if k > 1: self.set[g][((s.get('item_set') or {}).get('id'), (s.get('item_set') or {}).get('name'), k)] += 1
            for k, path in STATS.items():
                v = st
                for f in path.split('.'): v = (v or {}).get(f)
                if isinstance(v, (int, float)): self.stat[g][k].append(v)
            for L in ((cell[0], level), (cell[0], '%d-%d' % BANDS[cell[1]])) if level < 60 else ((cell[0], 60),):
                o = self.lv[L]; o['n'] += 1
                if tree < 0: continue
                o['tree'][tree] += 1; o['split']['/'.join(map(str, pts))] += 1; o['build'][' '.join('%s:%d' % x for x in sorted(T.items()))] += 1
                for i, k in T.items(): o['pt'][0][i][k] += 1; o['pt'][tree + 1][i][k] += 1

    def gear(self):
        out = []
        for g in sorted({x[:3] for x in self.n}):
            if sum(self.n[g + (s,)] for s in ('HORDE', 'ALLIANCE')) < 5: continue   # four people are nobody's business
            top = {}
            by = collections.Counter()
            for (slot, i, side), c in self.item[g].items(): by[(slot, i)] += c
            for (slot, i), c in by.most_common():
                if len(top.setdefault(slot, [])) < (60 if g[2] == 5 else 15):   # (level 60: long enough to add the trees up to the whole class)
                    top[slot].append([i, self.item[g][(slot, i, 'HORDE')], self.item[g][(slot, i, 'ALLIANCE')]])
            sets = {}
            for (i, nm, k), c in sorted(self.set[g].items(), key=str): sets.setdefault('%s|%s' % (i, nm), {})[k] = c
            q = lambda v: [round(statistics.median(v), 2), round(statistics.quantiles(v, n=4)[2] if len(v) > 1 else v[0], 2)]
            n = [self.n[g + ('HORDE',)], self.n[g + ('ALLIANCE',)]]
            out.append({'class': g[0], 'tree': g[1], 'treeName': TREES[g[0]][g[1]] if g[1] >= 0 else None, 'band': '%d-%d' % BANDS[g[2]] if g[2] < 5 else '60', 'players': sum(n), 'few': sum(n) < 20,
                        'horde': n[0], 'alliance': n[1], 'items': top, 'stats': {k: q(v) for k, v in self.stat[g].items() if v}, **({'sets': sets} if sets else {})})
        return out

    def talents(self):
        pt = lambda d: {i: {'players': sum(r.values()), 'ranks': {str(k): v for k, v in sorted(r.items())}} for i, r in sorted(d.items(), key=lambda x: -sum(x[1].values()))}
        return [{'class': c.lower(), 'level': L, 'players': o['n'], 'treeNames': TREES[c], 'points': pt(o['pt'][0]), 'trees': [o['tree'][i] for i in range(3)], 'splits': dict(o['split'].most_common()),
                 'byTree': [pt(d) for d in o['pt'][1:]], 'builds': {b: k for b, k in o['build'].most_common() if k > 2}} for (c, L), o in sorted(self.lv.items(), key=str)]   # a build of one or two people is nobody's business


def look(tok, C, G, cell, people, want):
    """goes through the people of one cell until `want` of them, still playing, are counted"""
    left = want * 3
    for region, s in people:
        if C.n[cell] >= want or not left: return
        left -= 1
        try:
            p = call(tok, region, '/profile/wow/character/' + s)
            if not p: continue
            if time.time() - (p.get('last_login_timestamp') or 0) / 1000 > DAYS * 86400: C.old[cell] += 1; continue
            k = CLASS.get((p.get('character_class') or {}).get('id')), band(p.get('level') or 0)
            if None in k: continue
            e, sp, st = [call(tok, region, '/profile/wow/character/%s/%s' % (s, x)) for x in ('equipment', 'specializations', 'statistics')]
            if e: G.add(C, k, p['level'], (p.get('faction') or {}).get('type'), e, sp, st)
        except Stop: return
        except Exception as x: why['an answer in another shape: ' + type(x).__name__] += 1   # one odd answer never costs the hour


def cells(cnt, keep=1):
    """{thing: [cell, count, cell, count ...]}, a cell is class * 6 + band"""
    K, out = list(CLASS.values()), {}
    for k, c in sorted(cnt.items(), key=str):
        if c >= keep: out.setdefault(k[:-2], []).extend([K.index(k[-2]) * 6 + k[-1], c])
    return out


def send(kind, text):
    """one count to the site (src/worn.js keeps the last good one when this one is much smaller)"""
    from site_url import SITE
    req = urllib.request.Request('%s/api/admin/worn?k=%s' % (SITE, kind), data=text.encode(), method='POST',
                                 headers={'Authorization': 'Bearer ' + os.environ['ADMIN_PASSWORD'], 'Content-Type': 'application/json', 'User-Agent': 'wow site weekly count'})
    for n in range(3):
        try: print('site', kind, urllib.request.urlopen(req, timeout=120).read().decode()[:200]); return
        except urllib.error.HTTPError as e:
            print('site', kind, 'says', e.code, e.read().decode()[:200])
            if e.code < 500: break
        except Exception as e: print('site', kind, 'failed:', type(e).__name__)
        time.sleep(10)
    BAD.append(kind)


def most(rows):
    """what the Talent planner shows (public/assets/talent-most.js), small enough for a page: per class the talent names once, then per level or band
    of 50 players and more how many took what. {class: {t: [names], r: {"60": {n, k: per tree, s: splits, p: points, b: points by tree, x: whole builds}}}}"""
    out = {}
    for r in rows:
        if r['players'] < 50: continue
        c = out.setdefault(r['class'], {'t': [], 'r': {}}); T = c['t']
        def no(n):
            if n not in T: T.append(n)
            return T.index(n)
        pt = lambda d: [x for n, v in d.items() for x in (no(n), [v['ranks'].get(str(k), 0) for k in range(1, max(map(int, v['ranks'])) + 1)])]
        c['r'][str(r['level'])] = {'n': r['players'], 'k': r['trees'], 's': {k: v for k, v in r['splits'].items() if v > 2}, 'p': pt(r['points']), 'b': [pt(d) if k > 9 else [] for d, k in zip(r['byTree'], r['trees'])],
                                   'x': [[v, [y for m in re.finditer(r'(.+?):(\d+)(?: |$)', b) for y in (no(m[1]), int(m[2]))]] for b, v in r['builds'].items()]}
    return out


RANKS = {'H': 'Scout|Grunt|Senior Sergeant|First Sergeant|Stone Guard|Blood Guard|Legionnaire|Centurion|Champion|Lieutenant General|General|Warlord|High Warlord',
         'A': 'Private|Corporal|Master Sergeant|Sergeant Major|Knight|Knight-Lieutenant|Knight-Captain|Knight-Champion|Lieutenant Commander|Commander|Marshal|Field Marshal|Grand Marshal'}


def one_side(x):
    """'H' or 'A' for an item only that side can get, from the item page itself: the PvP rank it asks for, "Insignia of the Horde", or bound to you and to be had
    nowhere but from quests and sellers of that side"""
    s = x.get('src') or {}
    if x.get('pr'): return next((k for k, l in RANKS.items() if x['pr'][1] in l.split('|')), '')
    if not s and x['n'].endswith((' of the Horde', ' of the Alliance')): return x['n'].split()[-1][0]
    if set(s) - {'q', 'v', 'vn', 'gq'} or not any(t[0] == 'Binds when picked up' for t in x.get('tt', [])): return ''
    who = {r[5] for r in s.get('q', []) + s.get('v', [])}
    return who.pop() if who in ({'H'}, {'A'}) else ''


def sides():
    """{item: 'H' or 'A'} of every item page"""
    import glob
    return {int(i): k for f in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public/item/data/i[0-9][0-9].json')) for i, x in json.load(open(f, encoding='utf-8')).items() for k in [one_side(x)] if k}


def wear(rows, side=None):
    """the "Most worn" column of Best gear by level (public/assets/db.js), level 60 only: {class: [[tree or "", [Horde players, Alliance players], {slot: [[item, Horde,
    Alliance, "H" or "A" if only they can have it]]}]]}, "" = the whole class; items with 3 wearers and more, the 12 a slot with the biggest share of those who can wear it"""
    out, by, side = {}, collections.defaultdict(list), sides() if side is None else side
    for r in rows:
        for l in r['items'].values():
            for i, h, a in l:
                if (a if side.get(i) == 'H' else h if side.get(i) == 'A' else 0): side = {k: v for k, v in side.items() if k != i}   # (the other side wears it: the page's sources are not all of them)
        if r['band'] == '60': by[r['class']].append(r)
    for c, rs in by.items():
        for tree, some in [('', rs)] + [(r['treeName'], [r]) for r in rs if r['treeName'] and r['players'] >= 10]:
            S, n = {}, [sum(r[k] for r in some) for k in ('horde', 'alliance')]
            for r in some:
                for slot, l in r['items'].items():
                    for i, h, a in l: x = S.setdefault(slot, {}).setdefault(i, [i, 0, 0]); x[1] += h; x[2] += a
            share = lambda x: (x[1] + x[2]) / (n['HA'.index(x[3])] if x[3:] else sum(n))
            T = {k: sorted((x + [side[x[0]]] if x[0] in side else x for x in d.values() if x[1] + x[2] > 2), key=lambda x: (-share(x), x[0]))[:12] for k, d in sorted(S.items())}
            out.setdefault(c, []).append([tree, n, {k: v for k, v in T.items() if v}])
    return out


BAD = []


def count(tok, out, post=False):
    t0 = time.time()
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        (who, side), C, G = rosters(tok, pool), (Count(), Count()), Gear()
        ALL = [(k, b) for k in CLASS.values() for b in range(6)]
        for w in who:
            for v in w.values(): random.shuffle(v)
        list(pool.map(lambda c: look(tok, C[1], G, c, who[1].get(c, []), PER_CELL // 2), ALL))
        list(pool.map(lambda c: look(tok, C[0], G, c, who[0].get(c, []), max(PER_CELL // 2, PER_CELL - C[1].n[c])), ALL))
    print('counted', [sum(c.n.values()) for c in C], 'not seen for %d days' % DAYS, [sum(c.old.values()) for c in C], 'calls', n_calls, 'minutes', round((time.time() - t0) / 60, 1), 'errors', dict(why), ENDED, 'trees we do not know', dict(G.odd))
    if ENDED and not ENDED[0].startswith('all'): sys.exit('ended early, nothing kept: ' + ENDED[0])
    # how many of each class and band there are and still play: both halves count the same
    live = lambda h, c: C[h].n[c] / ((C[h].n[c] + C[h].old[c]) or 1)
    raw = [{c: len(who[h].get(c, [])) * live(h, c) for c in ALL} for h in (0, 1)]
    W = [sum(r[c] / (sum(r.values()) or 1) for r in raw) / 2 for c in ALL]
    # how much of that is Horde, class by class and band by band (0 to 100)
    horde = [round(100 * sum(side[(h, *c, 'HORDE')] * live(h, c) / (sum(raw[h].values()) or 1) for h in (0, 1)) / (sum((side[(h, *c, 'HORDE')] + side[(h, *c, 'ALLIANCE')]) * live(h, c) / (sum(raw[h].values()) or 1) for h in (0, 1)) or 1)) for c in ALL]
    T = lambda f: sum((getattr(c, f) for c in C), collections.Counter())
    n = T('n'); seen = [n[c] for c in ALL]
    head = {'at': datetime.date.today().isoformat(), 'days': DAYS, 'n': sum(seen), 'classes': list(CLASS.values()), 'bands': BANDS, 'seen': seen, 'weight': [round(w * 1e4) for w in W], 'horde': horde}
    share = lambda cnt, N: {k: 100 * sum(W[v[i]] * v[i + 1] / N[ALL[v[i]]] for i in range(0, len(v), 2) if N[ALL[v[i]]]) for k, v in cells(cnt).items()}
    S, A, B2 = share(T('ench'), n), share(C[0].ench, C[0].n), share(C[1].ench, C[1].n)
    print('\nworn by n of 100 players: all | large guilds | small guilds')
    for k, v in sorted(S.items(), key=lambda x: -x[1])[:70]: print('%5.1f %5.1f %5.1f' % (v, A.get(k, 0), B2.get(k, 0)), k[1], k[2], k[0])
    print('without a formula name:', sorted({k[1:] for k in S if not k[0]}, key=str)[:60])
    os.makedirs(out, exist_ok=True)
    DONE = []
    def write(name, **kw):
        s = json.dumps({**head, **kw}, ensure_ascii=False, separators=(',', ':')); DONE.append((name, s)); open(os.path.join(out, name), 'w', encoding='utf-8').write(s); print(name, len(s) // 1024, 'KB')
    nest = lambda d: {'|'.join(map(str, k)): v for k, v in d.items()}
    write('worn.json', e=nest(cells(T('ench'))))
    gr = G.gear(); write('worn-gear.json', rows=gr); write('worn-wear.json', c=wear(gr))
    tal = G.talents(); write('worn-talents.json', **{'from': head['at']}, region='us, eu', rows=tal); write('worn-most.json', c=most(tal))
    s = json.dumps(G.fact, ensure_ascii=False, separators=(',', ':')); open(os.path.join(out, 'worn-items.json'), 'w', encoding='utf-8').write(s); print('worn-items.json', len(G.fact), 'of', len(G.ask), 'things asked for')
    if post:
        for k, (_, s) in zip(('e', 'gear', 'wear', 'talents', 'most'), DONE): send(k, s)
        if BAD: sys.exit('not sent: ' + ', '.join(BAD))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--probe', type=int); ap.add_argument('--out', default='out'); ap.add_argument('--send', action='store_true'); ap.add_argument('--check', action='store_true'); a = ap.parse_args(); sys.stdout.reconfigure(encoding='utf-8')
    if a.check: check()
    try:
        probe(B.token(), a.probe) if a.probe else count(B.token(), a.out, a.send)
    except Stop as e: print('stopped:', e)
