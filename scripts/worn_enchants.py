"""Which enchants people really wear on WoW: Forever, counted from Blizzard's own character pages (24 Dec).

Blizzard's API (the price job's key, namespace profile-forever-<region>): /data/wow/guild/<slug>/roster lists a guild's members with class
and level, /profile/wow/character/<slug> says when somebody last logged out, .../equipment what is worn, with the enchant on it.
Guild names to start from: WoWCensus.io's list of the largest guilds (guilds.md), read once per run.

Rules (board, 24 Dec):
- The price job comes first: at most CALLS calls a run, PER_S a second (Blizzard allows 36,000 an hour for all of our jobs together), never at
  its minutes, and the first "too many" (429) ends the run.
- No character name is ever written: not to a file, not to the log. Only counts leave this script. (Blizzard's terms: nothing about a character
  is kept longer than 30 days. Here it is gone when the run ends, and a weekly run counts afresh.)
- Only who logged out within DAYS days counts.

  python3 scripts/worn_enchants.py --probe 500     what the answers hold: field names and counts, no values that could name somebody
"""
import argparse, collections, json, os, random, re, sys, time, urllib.error, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blizzard_prices as B

GUILDS = 'https://wowcensus.io/forever/guilds.md'
PER_S, CALLS, DAYS = 8, 9000, 14
BANDS = [(10, 19), (20, 29), (30, 39), (40, 49), (50, 59), (60, 60)]
CLASS = {1: 'WARRIOR', 2: 'PALADIN', 3: 'HUNTER', 4: 'ROGUE', 5: 'PRIEST', 7: 'SHAMAN', 8: 'MAGE', 9: 'WARLOCK', 11: 'DRUID'}
n_calls, t_last, why = 0, 0.0, collections.Counter()


class Stop(Exception): pass


def call(tok, region, path):
    """one answer, or None (no such page). The first "too many" ends the run: the price job uses the same key"""
    global n_calls, t_last
    if n_calls >= CALLS: raise Stop('all %d calls used' % CALLS)
    time.sleep(max(0, t_last + 1 / PER_S - time.time())); t_last = time.time(); n_calls += 1
    url = 'https://%s.api.blizzard.com%s?namespace=profile-forever-%s&locale=en_US' % (region, urllib.parse.quote(path), region)
    try:
        return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization': 'Bearer ' + tok}), timeout=30))
    except urllib.error.HTTPError as e:
        why[e.code] += 1
        if e.code == 429: raise Stop('Blizzard says too many calls')
        return None
    except Exception as e:
        why[type(e).__name__] += 1
        if why[type(e).__name__] > 50: raise Stop('too many failed calls')
        return None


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


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--probe', type=int); a = ap.parse_args(); sys.stdout.reconfigure(encoding='utf-8')
    try:
        probe(B.token(), a.probe or 500)
    except Stop as e: print('stopped:', e)
