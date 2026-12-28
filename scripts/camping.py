#!/usr/bin/env python3
"""Camping (28 Dec, Jun's yes to the picture): what each camp item gives at your level, the best three for your class, what it costs to make today.

  python3 scripts/camping.py            # writes public/camping/data/camp.json, public/camping/index.html, the menu row on every page, Home's card, the sitemap
  python3 scripts/camping.py --check    # changes nothing, says what differs and exits 1 (check-site's `camping`)

Everything comes from the site's own item and recipe pages (the numbers at each level are their `by`, from the game's spell texts): run this after
db_pages.py. Which three are best: scripts/camping.cjs. The words for the bigger items are written here, after each item's own tooltip.
The page's frame (menu, head, foot) is taken from the Rares page; build_site.py writes the same row and page (it takes TITLE, DESC, BODY from here).
Never loads build_site.py: GitHub's checks run this where the project's shared folder isn't."""
import glob, html, json, os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(os.path.dirname(HERE), 'public')
URL, NAME, ICON = '/camping/', 'Camping', '/assets/icons/spell_fire_fire.webp'
TITLE = 'Camping · WoW Forever · jjWoW'
DESC = 'Every camp item on WoW Forever: the buff it gives at your level, the best three for your class, who can place it and what it costs to make today.'
CARD = ('Best buffs for your level', 'camp items', 'What each camp item gives you at your level, the best three for your class, and what it costs to make today.')
BODY = ('<div id="dbp" class="hq-root"><div class="hq"><p class="hq-q">Loading…</p></div></div>\n'
        '<link rel="preload" href="/camping/data/camp.json" as="fetch" crossorigin>\n'
        '<link rel="stylesheet" href="/assets/quest.css">\n<link rel="stylesheet" href="/assets/db.css">\n<link rel="stylesheet" href="/assets/camping.css">\n'
        '<script src="/assets/trend.js" defer></script>\n<script src="/assets/camping.js" defer></script>\n<script src="/assets/db.js" defer></script>')
# [item, or Horde's and Alliance's, what it gives where the item has no `by`, the spell it doesn't stack with]
SMALL = [[279956, '', 'Blessing of Wisdom'], [279968, '', 'Power Word: Fortitude'], [279976, '', 'Mark of the Wild'], [279967, '+8% all stats', 'Blessing of Kings'], [279979, '+2% critical strike', 'Moonkin Aura'],
         [[279972, 279973], '', 'Divine Spirit'], [279962, '', 'Arcane Intellect'], [279944, '', 'Strength of Earth Totem'], [279960, '', 'Blessing of Might'],
         [279978, 'Rested up to 5% of a level', ''], [279950, 'A vendor with reagents', '']]
FIXED = {279967: [[1, {'pct': 8}]], 279979: [[1, {'critPct': 2, 'splcritPct': 2}]]}   # 8% of all stats, 2% critical strike with spells and attacks
# what a class casts on itself anyway: [item, spell, its page in class-spells, only these specs]. The level it comes at is read from Class spells
OWN = {'PRIEST': [(279968, 'Power Word: Fortitude', 0), (279972, 'Divine Spirit', 0)], 'MAGE': [(279962, 'Arcane Intellect', 0)],
       'DRUID': [(279976, 'Mark of the Wild', 0), (279979, 'Moonkin Aura', ['balance'])], 'SHAMAN': [(279944, 'Strength of Earth Totem', 0)],
       'PALADIN': [(279960, 'Blessing of Might', ['retribution', 'protection']), (279956, 'Blessing of Wisdom', ['holy'])]}   # (one blessing on you from each Paladin)
AT = {'Moonkin Aura': 40}   # comes with Moonkin Form, a talent at 40
FIRE = [279981, 279961, 279974]
BIG = [(279941, 'Makes special reagents'), (279970, 'Makes special reagents'), (279943, 'Makes special reagents'), (279988, 'An anvil'), (279949, 'Repairs gear, sells reagents'), (279985, 'Better disenchanting'),
       (279940, 'Healing potions and anti-venom'), (279948, 'Ore to mine, over time'), (279964, 'Grows herbs from seeds'), (279969, 'Track Beasts'), (279965, 'Uncommon fish and lures'), (279957, 'Stamina food'),
       (279990, 'For recipes that need it'), (279955, 'For recipes that need it'), (279987, 'For recipes that need it'), (279989, 'For recipes that need it'), (279945, 'For recipes that need it'), (279959, 'For recipes that need it'),
       (279952, 'For recipes that need it'), (279982, 'The hardest cooking recipes'), (279951, 'Healing potions and poultices'), (279947, 'Combines seeds into rarer ones'), (279938, 'One trap'), (279966, 'Rare fish and lures')]
STAT = [('Mana every 5 sec', ['manargn']), ('all stats', ['str', 'agi', 'sta', 'int', 'spi']), ('all resistances', []), ('Stamina', ['sta']), ('Armor', ['armor']), ('Spirit', ['spi']), ('Intellect', ['int']), ('Strength', ['str']), ('melee Attack Power', ['atkpwr'])]
J = lambda p: json.load(open(os.path.join(PUB, p), encoding='utf-8'))
item = lambda i: J('item/data/i%02d.json' % (i % 100))[str(i)]
recipe = lambda r: J('recipe/data/r%02d.json' % (r % 100))[str(r)]


def stats(t):
    o = {}
    for p in t.split(', '):
        n = int(re.match(r'\+(\d+) ', p)[1]); ks = next(v for k, v in STAT if p.endswith(k))
        o.update({k: n for k in ks})
    return o


def row(i):
    """-> {id, n, ic, sl, p: profession, l: skill, m: [[item, how many], ...], rc: its recipe, t: tooltip}"""
    x = item(i); s = x['src']; t = ' '.join(a[0] for a in x['tt'])
    p, l = re.search(r'Requires ([A-Z][A-Za-z ]+) \((\d+)\)', t).groups()
    if 'mk' in s: m, rc, n = [[a[0], a[4]] for a in s['mk'][2]], 0, 1
    else:
        rc = s['c'][0][0]; r = recipe(rc); m, n = [[a[0], a[4]] for a in r['r']], (r['it'][4] or 1)
    assert n == 1, x['n']
    return {'id': i, 'n': x['n'], 'ic': x['ic'], 'sl': x['sl'], 'p': p, 'l': int(l), 'm': m, 'rc': rc, 't': t, 'by': x.get('by')}


def data():
    small, need = [], []
    for ids, give, same in SMALL:
        for k, i in enumerate(ids if isinstance(ids, list) else [ids]):
            r = row(i); t = r.pop('t'); by = r.pop('by'); assert (same in t) if same else 'mutually' not in t, r['n']; assert bool(by) != bool(give), r['n']
            assert r['l'] == 20 and 'Camp' in t
            r['b'] = [[l, s] for l, _, s in by] if by else [[1, give]]; r['no'] = same
            if isinstance(ids, list): r['f'] = 'HA'[k]
            small.append(r)
            if by and r.get('f') != 'A': need.append([i, [[l, stats(s)] for l, _, s in by]])
            elif i in FIXED: need.append([i, FIXED[i]])
    own = {}
    for c, l in OWN.items():
        sp = {s[0]: s[4][0][1] for s in J('class-spells/data/%s.json' % c.lower())['s']}
        own[c] = [[i, AT.get(n) or sp[n], n, w] for i, n, w in l]
    out = subprocess.run(['node', os.path.join(HERE, 'camping.cjs')], input=json.dumps({'items': need, 'own': own}), capture_output=True, text=True, check=True).stdout
    fire = []
    for i in FIRE:
        r = row(i); t = r.pop('t'); r.pop('by'); r['h'] = int(re.search(r'up to (\d+) additional', t)[1]); how = recipe(r['rc']).get('how') or {}
        r['w'] = 'blueprint from %s, %s' % (how['b'][0][1], how['b'][0][0]) if how.get('b') else 'any trainer'
        r['n'] = r['n'].replace(' Kit', ''); fire.append(r)
    names, big = {r['n']: r['id'] for r in small}, []
    for i, does in BIG:
        r = row(i); t = r.pop('t'); r.pop('by'); m = re.search(r'May be placed over an? ([A-Z][A-Za-z ]+?) to replace it', t)
        r['g'] = does; r['on'] = m[1] if m else ''; assert not m or m[1] in names, t; big.append(r)
    big.sort(key=lambda r: (r['l'], r['n']))
    # every camp item is on the page: nothing new in the game files goes missing
    have = {r['id'] for r in small + big + fire}; every = set()
    for f in glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json')):
        for x in json.load(open(f, encoding='utf-8')).values():
            t = ' '.join(a[0] for a in x.get('tt') or [])
            if 'All camping features' in t or 'additional camp features' in t: every.add(x['id'])
    assert have == every, ('not the same camp items', sorted(have ^ every))
    return {'items': small, 'fire': fire, 'big': big, 'best': json.loads(out), 'own': own}


side = lambda cur: '<a href="%s"%s title="%s"><img src="%s" alt="" width="20" height="20"><span>%s</span>%s</a>' % (URL, ' aria-current="page"' if cur else '', NAME, ICON, NAME, '<i class="ws-ind" aria-hidden="true"></i>' if cur else '')
sub = lambda cur: '<a href="%s"%s><img src="%s" alt="" width="18" height="18">%s</a>' % (URL, ' aria-current="page"' if cur else '', ICON, NAME)
card = lambda n: ('<a class="ws-tc" href="%s" title="%s" style="--ax:59%%"><span class="cr"><img src="%s" alt="" width="27" height="27"></span><span class="tx"><b>%s</b><small>%s</small><em>%d %s</em></span></a>'
                  % (URL, html.escape(CARD[2]), ICON, NAME, CARD[0], n, CARD[1]))


def menu(s, cur, n):
    """The row before Rares in the side menu, in the phone's second row, and Home's card."""
    s = re.sub(r'<a [^>]*?href="/camping/"[^>]*><(?:img|span class="cr").*?</a>', '', s)
    s = re.sub(r'<a href="/rares/"[^>]*? title="Rares">', lambda m: side(cur) + m[0], s, count=1)
    s = re.sub(r'<a href="/rares/"(?: aria-current="page")?><img [^>]*width="18"', lambda m: sub(cur) + m[0], s, count=1)
    s = re.sub(r'<a class="ws-tc[^"]*" href="/rares/"', lambda m: card(n) + m[0], s, count=1)
    return re.sub(r'(<h3>Leveling</h3><div class="ws-tcs )c6"', r'\1c7"', s, count=1)   # seven cards now


def page(n):
    """The Rares page's frame with this page's head and body."""
    s = open(os.path.join(PUB, 'rares/index.html'), encoding='utf-8').read(); old = re.search(r'<title>(.*?)</title>', s)[1]; od = re.search(r'<meta name="description" content="(.*?)">', s)[1]
    s = s.replace(old, TITLE).replace(od, html.escape(DESC)).replace('/assets/og/rares.jpg', '/assets/og/camping.jpg')
    s = re.sub(r'(<main class="ws-main">\n).*?(\n</main>)', lambda m: m[1] + BODY + m[2], s, flags=re.S)
    s = re.sub(r'(<link rel="canonical" href="[^"]*|<meta property="og:url" content="[^"]*)/rares/', r'\1' + URL, s)
    s = re.sub(r'(<a href="/rares/") aria-current="page"', r'\1', s); s = re.sub(r'(<span>Rares</span>)<i class="ws-ind" aria-hidden="true"></i>', r'\1', s)
    return menu(s, True, n)


def main(check=False):
    bad = []
    def put(p, t):
        f = os.path.join(PUB, p); was = open(f, encoding='utf-8', newline='').read() if os.path.exists(f) else None
        if was == t: return
        bad.append(p)
        if not check: os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'w', encoding='utf-8', newline='').write(t)
    d = data(); n = len({r['n'] for r in d['items'] + d['big']})
    put('camping/data/camp.json', json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n')
    for f in sorted(glob.glob(PUB + '/**/*.html', recursive=True)):
        r = os.path.relpath(f, PUB); s = open(f, encoding='utf-8', newline='').read()
        if r != 'camping/index.html' and 'href="/rares/"' in s: put(r, menu(s, False, n))
    put('camping/index.html', page(n))
    s = open(os.path.join(PUB, 'sitemap.xml'), encoding='utf-8').read()
    if URL + '</loc>' not in s: put('sitemap.xml', re.sub(r'(<url><loc>([^<]*)/rares/</loc>(.*?)</url>\n)', lambda m: '<url><loc>%s%s</loc>%s</url>\n' % (m[2], URL, m[3]) + m[1], s, count=1))
    print('camping: %d camp items, %d fires; %s' % (n, len(d['fire']), 'all as it should be' if not bad else ('differs: ' if check else 'written: ') + ', '.join(bad[:5]) + (' and %d more' % (len(bad) - 5) if len(bad) > 5 else '')))
    return bad


if __name__ == '__main__':
    b = main('--check' in sys.argv); sys.exit(1 if b and '--check' in sys.argv else 0)
