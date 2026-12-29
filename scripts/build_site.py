#!/usr/bin/env python3
"""Build wow.junhots.com (public/) from the finished WoW Forever tool pages.

  python3 scripts/build_site.py                 # tool pages from /mnt/project-files (the WoW Forever project folder)
  WF_SRC=/path/to/project python3 scripts/build_site.py

The tools are built in the WoW Forever project (each tool's index.html, plus hub/build_hub.py for names, categories
and blurbs, hub/theme.py for the shared look). This script turns them into website pages:
  - one page per tool at its own address (SLUG below), with the site header, footer and nav;
  - @view-transition at the very top of every page, speculation rules (prerender on hover), canonical + og tags;
  - Inter / JetBrains Mono served from /assets/fonts instead of Google Fonts;
  - claude.ai artifact links swapped for site paths;
  - home page (Patch notes from public/data/notes.json), /updates/ (from public/data/updates.json), 404, sitemap.xml, robots.txt.
Re-run it after any tool changes, then commit public/ in a branch and open a PR.
"""
import datetime, html, importlib.util, io, json, os, re, shutil, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
with open(os.path.join(REPO, 'site.json'), encoding='utf-8') as _f:   # the site's address, set in one place
    SITE = json.load(_f)['url'].rstrip('/')
SITE_NAME = 'jjWoW'
SOCIAL = [('Twitch', 'https://www.twitch.tv/junhots_'), ('YouTube', 'https://www.youtube.com/@junhots'), ('Twitter', 'https://x.com/junhots_')]
# Cloudflare Web Analytics site token (public, not a secret). Empty = no analytics script.
CF_BEACON = os.environ.get('CF_BEACON', '')

# tool id (hub/build_hub.py TOOLS) -> page address on the site
SLUG = {'crafted': 'gear-upgrades', 'leveling': 'profession-leveling', 'enchants': 'enchants', 'macros': 'enchant-macros',
        'tailoring': 'tailoring-finder', 'timing': 'mat-timing', 'sell': 'sell-spare-mats', 'flips': 'vendor-flips',
        'warlock': 'warlock-guide', 'demons': 'demon-trainer', 'route': 'level-route', 'dungeons': 'dungeons', 'talents': 'talent-planner',
        'farm': 'farm-finder'}
# tools that fetch their own data files (<tool folder>/data/ -> /<slug>/data/)
DATA_DIRS = {'route': 'level-route/data', 'dungeons': 'dungeon-guide/data', 'farm': 'farm-finder/data'}
HUB_ARTIFACT = 'CHaDEsKnVJdVHSheWPz7XF'
# shorter tab names in the site header (category id -> label); others use the Hub's category label
NAV_LABEL = {'character': 'Gear', 'guides': 'Classes'}


def load(name, path):
    sys.path.insert(0, os.path.dirname(path))
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


hub = load('build_hub', os.path.join(SRC, 'hub/build_hub.py'))
theme = load('theme', os.path.join(SRC, 'hub/theme.py'))
TOOLS = [t for t in hub.TOOLS if t['id'] in SLUG and os.path.exists(os.path.join(SRC, t['src']))]
TOOL = {t['id']: t for t in TOOLS}
CATS = [dict(c, tools=[i for i in c['tools'] if i in TOOL]) for c in hub.CATS]
CATS = [c for c in CATS if c['tools']]
CAT_OF = {i: c for c in CATS for i in c['tools']}
ICONS = json.load(open(os.path.join(SRC, 'hub/icons.json')))
path_of = lambda tid: '/%s/' % SLUG[tid]
esc = html.escape
TODAY = datetime.date.today()

# jjWoW logo (Jun picked it 22 Dec 00:27 UTC; designer files in design-lead/jj-mark/final): "jjWoW" where the o is a small
# quest-"!" disc. jj and the disc take the accent from the one CSS token --jj (site.css), so a colour switch is one line;
# the W's are currentColor (the theme's ink). The "!" is cut out of the disc (evenodd), so the page shows through, no ids.
# Letters are Inter ExtraBold outlines from the designer's build.py.
_J = 'M115 1118V-42C115 -117 82 -153 -17 -153H-59V-418H12C287 -418 464 -323 464 -48V1118ZM290 1249C389 1249 471 1324 471 1417C471 1510 389 1585 290 1585C191 1585 109 1510 109 1417C109 1324 191 1249 290 1249Z'
_W = ('M445 0H846L1020 688C1048 801 1065 923 1083 1047C1102 921 1121 798 1149 688L1323 0H1723L2121 1490H1730L1583 831C1553 693 1529 525 1506 367'
      'C1480 525 1454 693 1421 831L1264 1490H905L747 831C714 691 688 522 662 363C638 522 614 691 585 831L438 1490H47Z')
DISC = 'M.6 12a11.4 11.4 0 1 0 22.8 0a11.4 11.4 0 1 0-22.8 0zM10.5 4.6h3l-.65 9.8h-1.7zM10.25 18.4a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0-3.5 0z'
WORDMARK = ('<svg class="ws-wm" viewBox="-90 -10 6671 2191" aria-hidden="true"><g transform="translate(0 1638.4) scale(1 -1)">'
            '<g fill="var(--jj)"><path d="%s"/><path transform="translate(508.3 0)" d="%s"/></g>'
            '<g fill="currentColor"><path transform="translate(1016.6 0)" d="%s"/><path transform="translate(4393 0)" d="%s"/></g>'
            '<path fill="var(--jj)" fill-rule="evenodd" transform="translate(3788.8 614.4) scale(53.8947 -53.8947) translate(-12 -12)" d="%s"/>'
            '</g></svg>') % (_J, _J, _W, _W, DISC)
# the disc alone: tab icon, and the menu's mark when it is folded small (keep ACCENT in step with --jj in site.css)
ACCENT = '#4fa8e2'
ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="%s" fill-rule="evenodd" d="%s"/></svg>\n' % (ACCENT, DISC)
MARK = '<img class="ws-mark" src="/favicon.svg" alt="" width="28" height="28">'
FILES_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
              '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 17v-6M9 14l3 3 3-3"/></svg>')
SPECULATION = ('<script type="speculationrules">{"prerender":[{"where":{"and":[{"href_matches":"/*"},'
               '{"not":{"selector_matches":"[target=_blank], [data-no-prerender]"}}]},"eagerness":"moderate"}]}</script>')


# ---------------------------------------------------------------- icons (.webp files instead of inline data URIs)
def write_icons():
    from PIL import Image
    import base64
    os.makedirs(os.path.join(PUB, 'assets/icons'), exist_ok=True)
    for key, uri in ICONS.items():
        raw = base64.b64decode(uri.split(',', 1)[1])
        im = Image.open(io.BytesIO(raw)).convert('RGB')
        im.save(os.path.join(PUB, 'assets/icons/%s.webp' % key), 'WEBP', quality=86, method=6)


icon_url = lambda key: '/assets/icons/%s.webp' % key
TOOL_ICON = {'enchants': 'inv_enchant_duststrange'}   # Profession leveling and Enchants had the same icon (5 Dec)
tool_icon = lambda i: icon_url(TOOL_ICON.get(i) or TOOL[i]['icon'])


# ---------------------------------------------------------------- shared chrome
def builtin_scan():
    # newest auction scan built into the pages: the site's uploaded scan is only used when it is newer
    best = 0
    for f, k in (('tailoring-finder/data.json', 'scan'), ('profession-leveling/data.json', 'scan')):
        try:
            best = max(best, int(json.load(open(os.path.join(SRC, f)))[k]))
        except Exception:
            pass
    try:
        best = max(best, int(json.load(open(os.path.join(SRC, 'crafted-upgrades/gear_db.json')))['meta']['scan']))
    except Exception:
        pass
    return best


BUILTIN_SCAN = None


# what a search result or a shared link says, where the Hub's own line is out of date
DESC = {
    'tailoring-finder': "Every recipe of every crafting profession ranked by profit at today's auction prices: what it costs, how fast it sells, how many are worth making and how to learn it.",
    'enchants': 'Which enchant formulas to get first, ranked by how many players on your side would ask for each, plus every enchanting formula with where to get it.',
    'mat-timing': "Buy now or wait for every cloth, leather, enchanting mat and ore: today's price against its usual price, and how many players are at the levels where it drops.",
    'vendor-flips': 'Items on the auction house for less than a vendor pays, recipes that sell to a vendor for more than their materials cost, and deals far under their usual price.',
    'gear-upgrades': 'Every upgrade over your gear in one list (quests, dungeons, auction house, crafting), for any class and spec, scored with our own leveling sims, plus the cheapest plan to get them.',
}


# the thin line that links Jun's sites, the same on every one of them (27 Dec): the look is the itsjjun.com project's, not ours.
# scripts/top_bar.py puts these pieces into every page that stands in public/
from top_bar import BAR_HEAD, JJBAR, SISTERS
import camping   # its words, icon and address (scripts/camping.py)


def head_tags(title, desc, path, og=None):
    global BUILTIN_SCAN
    if BUILTIN_SCAN is None:
        BUILTIN_SCAN = builtin_scan()
    url = SITE + path
    # the page's own card (scripts/og.cjs); ?v=2: Discord and others keep a picture for as long as its address stays the same
    card = '/assets/og/%s.jpg' % path.strip('/').split('/')[0]
    og = card + '?v=2' if os.path.exists(PUB + card) else '/assets/og/default.jpg'
    desc = DESC.get(path.strip('/'), desc)
    tags = [
        '<meta name="ws-prices" content="%d">' % BUILTIN_SCAN,
        '<link rel="canonical" href="%s">' % url,
        '<meta name="description" content="%s">' % esc(desc),
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="%s">' % SITE_NAME,
        '<meta property="og:title" content="%s">' % esc(title),
        '<meta property="og:description" content="%s">' % esc(desc),
        '<meta property="og:url" content="%s">' % url,
        '<meta property="og:image" content="%s%s">' % (SITE, og),
        '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta name="theme-color" content="#141413">',
        '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
        '<link rel="preload" href="/assets/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>',
        BAR_HEAD,
        '<link rel="stylesheet" href="/assets/site.css">',
        '<script src="/assets/site.js" defer></script>',
        '<script src="/assets/npc.js" defer></script>',
        SPECULATION,
    ]
    if CF_BEACON:
        tags.append('<script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
                    'data-cf-beacon=\'{"token": "%s"}\'></script>' % CF_BEACON)
    return '\n'.join(tags) + '\n'


HOME_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
             '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>')
SETUP_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
              '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/></svg>')
UPD_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            '<path d="M12 8v4l3 2"/><circle cx="12" cy="12" r="9"/></svg>')
SEARCH_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
               '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>')
# site search (4 Dec): the box itself is drawn by /assets/search.js, which site.js loads on the first click or "/"
SEARCH_SIDE = ('<button type="button" class="ws-find" data-ws-search aria-haspopup="dialog" title="Search the site (press /)">%s'
               '<span>Search</span><kbd>/</kbd></button>' % SEARCH_ICON)
SEARCH_TOP = '<button type="button" class="ws-btn ws-findm" data-ws-search aria-haspopup="dialog" aria-label="Search" title="Search">%s</button>' % SEARCH_ICON
MIN_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            '<path d="M11 17l-5-5 5-5M18 17l-5-5 5-5"/></svg>')
# runs first in <head>: the side panel's size (full or icons) is known before the page is drawn, so it never jumps
SIDE_JS = "<script>try { if (localStorage.getItem('ws.side') === 'mini') document.documentElement.classList.add('ws-mini'); if (localStorage.getItem('ws.owner')) document.documentElement.classList.add('ws-owner'); } catch (e) {}</script>"


def group_pages(c):
    """Every page of one menu group, in menu order: [key, address, name, icon]. The side panel and the phone's second tab
    row are both made from it, so a page is in both or in neither (22 Dec: only the older tools had the second row)."""
    out = [(i, path_of(i), TOOL[i]['label'], tool_icon(i)) for i in c['tools']]
    if 'tailoring' in c['tools']:   # the auction house comes first of the gold tools
        out.insert(0, ('ah', '/auction-house/', 'Auction house', icon_url('inv_misc_coin_02')))
    if 'route' in c['tools']:
        out += [('quest', '/quest/', 'Quests', '/assets/ui/hl-quest.png'), ('item', '/item/', 'Items', '/assets/icons/inv_misc_bag_10.webp'),
                ('camping', camping.URL, camping.NAME, camping.ICON), ('rares', '/rares/', 'Rares', icon_url('ability_hunter_snipershot')), ('world', '/world-map/', 'World map', icon_url('inv_misc_map08'))]
    if 'leveling' in c['tools']:
        out += [('recipe', '/recipe/', 'Recipes', '/assets/icons/inv_misc_book_06.webp'), ('gather', '/gathering-map/', 'Gathering map', icon_url('trade_herbalism')),
                ('crates', '/waylaid-crates/', 'Waylaid Crates', icon_url('inv_crate_05'))]
    if 'demons' in c['tools']:   # the class guides (scripts/class_guides.py) after the Warlock's own
        out += [(cg + '-guide', '/%s-guide/' % cg, cn + ' leveling', icon_url(ci)) for cg, cn, ci in CLASS_GUIDES]
        out += [('spells', '/class-spells/', 'Class spells', icon_url('inv_misc_book_11')), ('pets', '/hunter-pets/', 'Hunter pets', icon_url('ability_hunter_pet_bear')),
                ('who', '/census/', 'Who plays', icon_url('inv_misc_groupneedmore'))]
    return out


SITE_PAGES = [('setup', '/setup/', 'Set up once', icon_url('inv_misc_wrench_01')), ('updates', '/updates/', 'Updates', icon_url('inv_misc_pocketwatch_01')),
              ('about', '/about/', 'Data sources', icon_url('inv_misc_book_09'))]


def header(active_cat=None, active_tool=None, active_top=None):
    """Computers: the Hub's left side panel (every tool one click away, game files always shown).
    Phones (under 900px): a top bar with section tabs and the section's tools, since a hidden menu costs a tap."""
    cur = active_top or (active_cat and active_cat['id'])
    ind = lambda on, n: '<i class="%s" aria-hidden="true"></i>' % n if on else ''
    cur_attr = lambda on: ' aria-current="page"' if on else ''
    # ---- side panel
    items = ['<a href="/"%s title="Home">%s<span>Home</span>%s</a>' % (cur_attr(cur == 'home'), HOME_ICON, ind(cur == 'home', 'ws-ind'))]
    here = lambda k: k == active_tool if k in TOOL else k == cur
    for c in CATS:
        items.append('<div class="ws-glabel">%s</div>' % esc(c['label']))
        for k, href, label, icon in group_pages(c):
            items.append('<a href="%s"%s title="%s"><img src="%s" alt="" width="20" height="20"><span>%s</span>%s</a>' % (
                href, cur_attr(here(k)), esc(label), icon, esc(label), ind(here(k), 'ws-ind')))
    items.append('<div class="ws-glabel">Site</div>')
    items.append('<a href="/setup/"%s title="Set up once">%s<span>Set up once</span>%s</a>' % (cur_attr(cur == 'setup'), SETUP_ICON, ind(cur == 'setup', 'ws-ind')))
    items.append('<a href="/updates/"%s title="Updates">%s<span>Updates</span>%s</a>' % (cur_attr(cur == 'updates'), UPD_ICON, ind(cur == 'updates', 'ws-ind')))
    side = ('<aside class="ws-side" aria-label="Site menu"><div class="ws-sbrand">'
            '<a class="ws-brand" href="/" aria-label="%s home">%s<span class="t">%s<small>WoW Forever tools</small></span></a>' % (SITE_NAME, MARK, WORDMARK) +
            '<button type="button" class="ws-ico ws-min" title="Make the menu smaller" aria-label="Make the menu smaller">%s</button></div>' % MIN_ICON +
            SEARCH_SIDE +
            '<div class="ws-snav" role="navigation" aria-label="Tools">%s</div>' % ''.join(items) +
            '<div class="ws-sfoot"><div class="ws-fstat" aria-label="Your loaded game files"></div>'
            '<button type="button" class="ws-pbtn" data-ws-files aria-expanded="false" aria-controls="wsPop" title="Load your WoW files: '
            'auction prices, gear and recipes, bags and bank, quests done, flights">%s<span>Load game files</span></button>' % FILES_ICON +
            '<div class="ws-srow"><button type="button" class="ws-rep" data-ws-feedback title="Wrong price, wrong item, something broken?">Report a problem</button>'
            '<button type="button" class="wf-toggle inline" data-wf-toggle></button></div></div></aside>\n')
    # ---- phone top bar: the groups, then every page of the group you are in
    group = next(((c['id'], c['label'], group_pages(c)) for c in CATS if any(here(p[0]) for p in group_pages(c))), None)
    if not group and any(cur == p[0] for p in SITE_PAGES): group = ('updates', 'Site', SITE_PAGES)
    on_tab = group[0] if group else cur
    tabs = [('home', '/', 'Home')] + [(c['id'], group_pages(c)[0][1], NAV_LABEL.get(c['id'], c['label'])) for c in CATS] + [('updates', '/updates/', 'Updates')]
    links = ''.join('<a href="%s"%s>%s%s</a>' % (h, cur_attr(k == on_tab), esc(lbl), ind(k == on_tab, 'ws-tab')) for k, h, lbl in tabs)
    sub = ''
    if group:
        sub = ('<div class="ws-sub" role="navigation" aria-label="%s"><div>' % esc(group[1]) +
               ''.join('<a href="%s"%s><img src="%s" alt="" width="18" height="18">%s</a>' % (href, cur_attr(here(k)), icon, esc(label))
                       for k, href, label, icon in group[2]) + '</div></div>')
    head = ('<div class="ws-head" role="banner"><div class="ws-bar">'
            '<a class="ws-brand" href="/" aria-label="%s home">%s%s</a>' % (SITE_NAME, MARK, WORDMARK) +
            '<div class="ws-tabs" role="navigation" aria-label="Sections">%s</div>' % links +
            '<div class="ws-acts">' + SEARCH_TOP +
            '<button type="button" class="ws-btn" data-ws-files aria-expanded="false" aria-controls="wsPop" title="Game files">%s'
            '<span class="ws-dots"></span></button>' % FILES_ICON +
            '<button type="button" class="ws-btn wf-toggle inline" data-wf-toggle></button>'
            '</div></div>%s</div>\n' % sub)
    return JJBAR + side + head + '<div class="ws-pop" id="wsPop" role="dialog" aria-label="Game files" hidden></div>\n'


def footer():
    social = ''.join('<a href="%s" rel="me noopener" target="_blank">%s</a>' % (u, n) for n, u in SOCIAL)
    return ('\n<div class="ws-foot" role="contentinfo"><div>'
            '<span>jjWoW is made by junhots for the WoW Forever realm.</span>'
            '<a href="/updates/">Updates</a><a href="/about/">Data sources</a><button type="button" data-ws-feedback>Report a problem</button>' + SISTERS +
            '<span class="ws-social">%s</span>' % social +
            '<span class="ws-legal">Fan-made and free. Not affiliated with or endorsed by Blizzard Entertainment. '
            'World of Warcraft and its game icons are trademarks and property of Blizzard Entertainment, Inc. '
            'Files you load stay in your browser and are never uploaded.</span>'
            '<a class="ws-login" href="/admin/" rel="nofollow">Log in</a>'
            '</div></div>\n')


# ---------------------------------------------------------------- tool pages
def rewrite_links(s):
    # claude.ai artifact links -> site paths (internal links open in the same tab)
    amap = {HUB_ARTIFACT: '/'}
    for t in TOOLS:
        if t.get('url'):
            amap[t['url'].rsplit('/', 1)[1]] = path_of(t['id'])

    def sub(m):
        return '"%s"' % amap[m.group(1)] if m.group(1) in amap else m.group(0)
    s = re.sub(r'"https://claude\.ai/artifact/([A-Za-z0-9]+)"(?: target="_blank")?(?: rel="noopener")?', sub, s)
    # Sell spare mats' links to other tools: in the Hub they switch tabs; here they go to the tool's page
    s = s.replace("""'<a href="/">'""", """'<a href="' + ({%s}[id] || '/') + '">'""" %
                  ','.join('%s:"%s"' % (i, path_of(i)) for i in TOOL))
    s = s.replace('href="/" id="sellGo"', 'href="%s" id="sellGo"' % path_of('sell'))
    left = re.findall(r'https://claude\.ai/artifact/[A-Za-z0-9]+', s)
    if left:
        print('  ! artifact link left as is:', ', '.join(sorted(set(left))))
    return s


IMG_DIR = 'assets/i'
B64_IMG = re.compile(r'data:image/(webp|png|jpeg|gif);base64,([A-Za-z0-9+/=]{400,})')


GDB = re.compile(r'<script id="gdb" type="application/octet-stream">([A-Za-z0-9+/=\s]{1000,})</script>')


def externalize_data(s):
    """Gear upgrades' item data (gzip, base64 inline in the Hub) becomes /data/gear-<hash>.bin, cached for good."""
    import base64, hashlib
    m = GDB.search(s)
    if not m:
        return s
    raw = base64.b64decode(''.join(m.group(1).split()))
    # our own leveling stat weights (scripts/own-weights/own_weights.json, re-run daily) replace the item data's weights
    spec = importlib.util.spec_from_file_location('own_weights_apply', os.path.join(REPO, 'scripts/own-weights/apply.py'))
    ow = importlib.util.module_from_spec(spec); spec.loader.exec_module(ow)   # stdlib only, no sys.path change
    raw = ow.pack(ow.weights_into(json.loads(__import__('gzip').decompress(raw))))
    name = 'gear-%s.bin' % hashlib.sha1(raw).hexdigest()[:14]
    open(os.path.join(PUB, 'data', name), 'wb').write(raw)
    return s[:m.start()] + '<script id="gdb" type="application/octet-stream" data-src="/data/%s"></script>' % name + s[m.end():]


BIG_CONST = re.compile(r'^(<script>)?const ([A-Z][A-Z0-9_]*) = ([\[{].*?);?(</script>)?$', re.M)


def externalize_consts(s, slug):
    """Faster pages (4 Dec): a page's big built-in data (a top-level `const NAME = {...}` line over 40 KB) becomes
    /data/<page>-<name>-<hash>.js, cached for good. The page then re-downloads only its own code when the site changes,
    not the data. Same order as before: a plain <script src> runs where the line was."""
    import hashlib
    os.makedirs(os.path.join(PUB, 'data'), exist_ok=True)

    def sub(m):
        if len(m.group(0)) < 40000:
            return m.group(0)
        try:
            json.loads(m.group(3))                     # one plain data value, nothing else on the line
        except ValueError:
            return m.group(0)
        body = 'const %s = %s;\n' % (m.group(2), m.group(3))
        pre = '%s-%s-' % (slug, m.group(2))
        name = pre + hashlib.sha1(body.encode()).hexdigest()[:14] + '.js'
        for old in os.listdir(os.path.join(PUB, 'data')):
            if old.startswith(pre) and old.endswith('.js') and old != name:
                os.remove(os.path.join(PUB, 'data', old))
        open(os.path.join(PUB, 'data', name), 'w', encoding='utf-8').write(body)
        tag = '<script src="/data/%s"></script>' % name
        # close the script before it and open one after it, unless the line started or ended its own <script>
        return ('' if m.group(1) else '</script>') + tag + ('' if m.group(4) else '<script>')
    return BIG_CONST.sub(sub, s)


def externalize_images(s):
    """Page weight (review 16 Nov): inline icons (data: URIs) become files under /assets/i/<hash>.<ext>. The browser
    caches them for good, pages share them, and only the icons a page actually shows are downloaded."""
    import base64, hashlib
    os.makedirs(os.path.join(PUB, IMG_DIR), exist_ok=True)

    def sub(m):
        ext = 'jpg' if m.group(1) == 'jpeg' else m.group(1)
        raw = base64.b64decode(m.group(2))
        name = hashlib.sha1(raw).hexdigest()[:14] + '.' + ext
        path = os.path.join(PUB, IMG_DIR, name)
        if not os.path.exists(path):
            open(path, 'wb').write(raw)
        return '/%s/%s' % (IMG_DIR, name)
    return B64_IMG.sub(sub, s)


def site_assets(s):
    """Inline downloads in the Hub pages become real files on the site (smaller pages, cacheable)."""
    return re.sub(r'window\.WF_SNAPZIP = "data:application/zip;base64,[^"]*";', 'window.WF_SNAPZIP = "/downloads/GearSnapshot.zip";', s)


def strip_google_fonts(s):
    s = re.sub(r'<link[^>]+href="https://fonts\.(googleapis|gstatic)\.com[^"]*"[^>]*>\s*', '', s)
    return s


def addon_info(name):
    """/downloads/<name>.json = {"addon": version from the zip's .toc}: the side panel says "Update" when a visitor's save
    file was written by an older version (site.js ADDONS; jj Guide's own json comes from guide_addon.py)."""
    import zipfile
    z = zipfile.ZipFile(os.path.join(PUB, 'downloads', name + '.zip'))
    toc = z.read('%s/%s.toc' % (name, name)).decode('utf-8', 'replace')
    ver = re.search(r'^## Version:\s*(\S+)', toc, re.M).group(1)
    json.dump({'addon': ver}, open(os.path.join(PUB, 'downloads', name + '.json'), 'w'))


# What build_tool puts in <head>. A tool source that was copied from a built page already has it, and adding it a second
# time loaded site.js twice: two "Load game files" handlers, so the menu opened once and then never again until a
# refresh (Level route, 2-4 Dec). Take an earlier build's lines out first, so the build gives each line once.
BUILT_HEAD = re.compile(r'^(?:<style>@view-transition \{ navigation: auto; \}</style>|<script>window\.wsHash0 = location\.hash;</script>'
                        r"|<script>try \{ if \(localStorage\.getItem\('ws\.side'\).*</script>"
                        r'|<meta name="ws-prices" content="\d+">|<link rel="canonical" href="[^"]*">|<meta name="description" content="[^"]*">'
                        r'|<meta property="og:[a-z:_]+" content="[^"]*">(?:<meta property="og:image:height" content="\d+">)?'
                        r'|<meta name="twitter:card" content="[^"]*">|<meta name="theme-color" content="[^"]*">'
                        r'|<link rel="icon" href="/favicon\.svg" type="image/svg\+xml">|<link rel="preload" href="/assets/fonts/inter\.woff2"[^>]*>'
                        r'|<link rel="stylesheet" href="/assets/(?:site|jj-bar)\.css">|<script src="/assets/(?:site|npc|jj-bar)\.js" defer></script>'
                        r'|<script type="speculationrules">.*</script>|<script defer src="https://static\.cloudflareinsights\.com/beacon\.min\.js".*</script>)\n',
                        re.M)


def strip_built_head(s):
    i = s.find('</head>')
    return s if i < 0 else BUILT_HEAD.sub('', s[:i]) + s[i:]


def page_crest(s, tid):
    """The group's faded zone map
    behind the top of the page (the same art as its home card group). Safe to run twice."""
    cat = CAT_OF.get(tid)
    if 'class="ws-crest"' in s: return add_art(s, cat)
    i = s.find('<h1', s.find('id="wsPop"'))
    if i < 0: return s
    # (22 Dec, one page frame) a tool page brings the head itself, as page_head() writes it: medallion, title, line, then the
    # first row. A source from before that would put its title somewhere else, so it stops here instead of going out.
    raise SystemExit('%s: its source still has the old head. Start it with page_head(icon, title, line): see public/%s/index.html' % (tid, tid))


def add_art(s, cat):
    if not cat or 'class="ws-headart"' in s: return s
    k = s.index('</div>', s.find('id="wsPop"')) + 6
    art = '/assets/home/art-%s.webp' % cat['id']
    # The header art is a CSS background, so the browser only finds it after the stylesheet; on most pages it is the
    # biggest thing on the first screen (LCP). A high-priority preload starts it with the HTML.
    return (s[:k] + '\n<link rel="preload" as="image" href="%s" fetchpriority="high">' % art
            + '\n<div class="ws-headart" style="--art:url(%s)" aria-hidden="true"></div>' % art + s[k:])


def build_tool(t):
    cat = CAT_OF.get(t['id'])
    path = path_of(t['id'])
    s = open(os.path.join(SRC, t['src']), encoding='utf-8').read()
    s = externalize_consts(externalize_data(externalize_images(site_assets(strip_google_fonts(rewrite_links(s))))), SLUG[t['id']])
    title = '%s · WoW Forever · jjWoW' % t['label']
    desc = t.get('blurb') or t.get('short') or ''
    if len(desc) > 200:
        desc = desc[:197].rsplit(' ', 1)[0] + '…'
    s = strip_built_head(s)
    s = re.sub(r'<title>.*?</title>', '<title>%s</title>' % esc(title), s, count=1, flags=re.S)
    attrs = ' lang="en" class="ws-site"'
    if t.get('needs'):
        attrs += ' data-ws-needs="%s"' % path_of(t['needs'][0])
    s = re.sub(r'<html([^>]*)>', lambda m: '<html%s%s>' % (re.sub(r'\s*(lang|class)="[^"]*"', '', m.group(1)), attrs), s, count=1)
    s = s.replace('<head>', '<head>\n<style>@view-transition { navigation: auto; }</style>\n<script>window.wsHash0 = location.hash;</script>\n' + SIDE_JS, 1)
    og = '/assets/og/%s.jpg' % SLUG[t['id']]
    i = s.index('</head>')
    s = s[:i] + head_tags(title, desc, path, og if os.path.exists(PUB + og) else None) + s[i:]
    s = re.sub(r'(<body[^>]*>)', lambda m: m.group(1) + '\n' + header(cat, t['id']), s, count=1)
    s = page_crest(s, t['id'])
    i = s.rindex('</body>')
    # Tools that put their current tab in the address (#now) while loading would make the browser jump down to it
    # once the page is read. Opening a page without a #tab should start at the top, under the site header.
    s = s[:i] + footer() + ('<script>if (!window.wsHash0 && location.hash) history.replaceState(history.state, "", '
                            'location.pathname + location.search);</script>\n') + s[i:]
    out = os.path.join(PUB, SLUG[t['id']], 'index.html')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w', encoding='utf-8').write(s)
    print('  %-22s %5d KB' % (path, len(s.encode()) // 1024))
    if t['id'] in DATA_DIRS:
        dst = os.path.join(PUB, SLUG[t['id']], 'data')
        shutil.rmtree(dst, ignore_errors=True)
        shutil.copytree(os.path.join(SRC, DATA_DIRS[t['id']]), dst)


def page_head(icon, title, line):
    """The one page head (22 Dec, designer's ruling line-up-1222/SPEC.md): medallion, title, one quiet line. Placed by
    .ws-ph in site.css; no page sets its own title size, padding or width."""
    return ('<header class="ws-ph"><span class="ws-crest" aria-hidden="true"><img src="%s" alt="" width="30" height="30"></span>'
            '<div><h1>%s</h1><p class="ws-pl">%s</p></div></header>' % (icon, title, line))


def refresh_chrome():
    """Put today's side panel, phone bar and second tab row in every built page, without building the tools again
    (their sources outside the repo are older than public/): python3 scripts/build_site.py chrome"""
    key_of = {p[1]: p[0] for c in CATS for p in group_pages(c)}
    key_of.update({p[1]: p[0] for p in SITE_PAGES}); key_of['/'] = 'home'
    for d in [''] + sorted(os.listdir(PUB)):
        fp = os.path.join(PUB, d, 'index.html')
        if not os.path.exists(fp): continue
        s = open(fp, encoding='utf-8', newline='').read()
        i = s.index('<aside class="ws-side"'); e = 'id="wsPop" role="dialog" aria-label="Game files" hidden></div>\n'; j = s.index(e, i) + len(e)
        k = key_of.get('/%s/' % d if d else '/')
        new = s[:i] + (header(CAT_OF[k], k) if k in TOOL else header(active_top=k)) + s[j:]
        if new != s: open(fp, 'w', encoding='utf-8', newline='').write(new); print('  header:', '/' + d)


# ---------------------------------------------------------------- own pages
def own_page(path, title, desc, body, active_top=None, og=None, noindex=False):
    block = site_assets(strip_google_fonts(theme.theme_block('site')))
    # the tools' fold buttons and "Jump to" bar are for long tool pages, not for these short ones
    block = re.sub(r'<style id="wf-qol">.*?</style>\n<script>.*?</script>\n', '', block, flags=re.S)
    return ('<!DOCTYPE html>\n<html lang="en" class="ws-site">\n<head>\n<style>@view-transition { navigation: auto; }</style>\n' + SIDE_JS + '\n'
            '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '<title>%s</title>\n' % esc(title) + ('<meta name="robots" content="noindex">\n' if noindex else '') +
            head_tags(title, desc, path, og) + block + '</head>\n<body>\n' + header(active_top=active_top) +
            '<main class="ws-main">\n' + body + '\n</main>' + footer() + '</body>\n</html>\n')


# Home tool list: a few plain words under each tool's name (the longer blurb is the hover title)
HINT = {'crafted': 'Better gear for your level', 'talents': 'Plan your talents', 'route': 'Every quest in order', 'dungeons': 'Bosses, drops, quests',
        'leveling': 'Cheapest way to 300', 'enchants': 'Which enchants to learn', 'macros': 'For enchanting others',
        'tailoring': 'Crafts that make gold', 'timing': 'Buy now or wait', 'sell': 'Sell, vendor or keep', 'flips': 'Buy cheap, sell for more',
        'farm': 'Best gold per kill', 'warlock': 'Demonology', 'demons': 'Demon books to buy'}


def build_home(updates):
    first = CATS[0]['tools'][0] if CATS else None
    steps = [
        (path_of('crafted') if 'crafted' in TOOL else '/', 'Find gear upgrades', 'Better gear, and where to get it'),
        ('/setup/', 'Set up once', 'Three addons and your game files'),
        (path_of('route') if 'route' in TOOL else '/', 'Level 1 to 60', 'Every quest in order, with flights'),
    ]
    step_ic = {'gear': icon_url(TOOL['crafted']['icon']) if 'crafted' in TOOL else '', 'setup': icon_url('inv_misc_bag_10'),
               'route': icon_url(TOOL['route']['icon']) if 'route' in TOOL else ''}
    step_html = ''.join('<a class="ws-card" data-step="%s" href="%s"><img src="%s" alt="" width="36" height="36"><span><b>%s</b><span>%s</span></span></a>' % (
        k, h, step_ic[k], esc(a), esc(b)) for k, (h, a, b) in zip(('gear', 'setup', 'route'), steps))
    # every tool once, as cards by category (idea #2 "rich look", 5 Dec): ring medallion icon, faded zone art per group, one true fact each.
    # Facts are counted from the site's own data, so they never go stale.
    def _count(path, key, fn=len):
        try: return fn(json.load(open(os.path.join(PUB, path)))[key])
        except Exception: return 0
    nq, nd = _count('quest/data/index.json', 'q'), _count('dungeons/data/dungeons.json', 'd')
    def _spots(d):   # the dots on the Gathering map, as gather.js counts them (spotKey: one spot can hold several kinds)
        n, half = json.load(open(os.path.join(PUB, 'gathering-map/data/nodes.json')))['n'], lambda v: int(v * 2 + .5)
        return sum(len({(half(x), half(y)) for i, l in z.items() if n[int(i)][2] == k for x, y in zip(l[::2], l[1::2])}) for z in d.values() for k in ('herb', 'ore'))
    ngs = _count('gathering-map/data/nodes.json', 'd', _spots)
    try: nsp = sum(v[0] for v in json.load(open(os.path.join(PUB, 'class-spells/data/index.json'))).values())
    except Exception: nsp = 0
    num = lambda n, w: '{:,} {}'.format(n, w) if n else ''
    FACT = {'crafted': 'Uses your own gear', 'talents': "Forever's own trees", 'route': 'Flights and dungeons too', 'dungeons': num(nd, 'dungeons'),
            'leveling': 'Uses AH prices', 'enchants': 'What players wear', 'macros': 'Ready to paste', 'tailoring': 'Every profession',
            'timing': 'Prices every 3 hours', 'sell': 'Uses your bags', 'flips': 'Vendors always pay', 'farm': 'At your level',
            'warlock': 'Level 1 to 60', 'demons': 'Which and when'}
    # own pages that sit with the tools (same place as in the side menu): Quests with leveling, Gathering map with professions
    EXTRA = {'route': [('/quest/', '/assets/ui/hl-quest.png', 'Quests', 'Every quest, on a map', num(nq, 'quests'), 'Every quest on WoW Forever: where to go, each step on a map.', False),
                       ('/item/', '/assets/icons/inv_misc_bag_10.webp', 'Items', 'Where it drops, its price', 'About ' + num(round(_count('item/data/index.json', 'i', lambda d: sum(1 for v in d.values() if v[8] & 383 and not (len(v) > 12 and v[12]))), -3), 'items'), 'Every item: where it drops, who sells it, its price today.', True),
                       (camping.URL, camping.ICON, camping.NAME, camping.CARD[0], num(_count('camping/data/camp.json', 'items', lambda l: len({x['n'] for x in l})) + _count('camping/data/camp.json', 'big'), camping.CARD[1]), camping.CARD[2], False),
                       ('/rares/', icon_url('ability_hunter_snipershot'), 'Rares', 'Spots and own loot', num(_count('rares/data/rares.json', 'r'), 'rares'), 'Every rare monster on WoW Forever: every spot it can be at, and its own loot.', True),
                       ('/world-map/', icon_url('inv_misc_map08'), 'World map', 'Flights, boats, trainers', num(_count('world-map/data/world.json', 'F', lambda f: len(f['e'])), 'flight routes'), 'One map of both continents: flight routes, boats and zeppelins, dungeons, trainers, innkeepers and more, your faction only.', True)],
             'leveling': [('/recipe/', '/assets/icons/inv_misc_book_06.webp', 'Recipes', 'Cost to craft, profit', num(_count('recipe/data/index.json', 'r'), 'recipes'), 'Every recipe: cost to craft and profit at today\'s prices.', True),
                          ('/gathering-map/', icon_url('trade_herbalism'), 'Gathering map', 'Herbs and ore, your skill', num(ngs, 'spots'), 'Every herb and ore spot, colored by your skill.', True),
                          ('/waylaid-crates/', icon_url('inv_crate_05'), 'Waylaid Crates', 'Cheapest bundle to fill', num(_count('waylaid-crates/data/crates.json', 'crates'), 'crates'), 'Every Waylaid Crate: what each bundle costs today, the cheapest, what you already have.', True)],
             'demons': [('/hunter-guide/', icon_url('classicon_hunter'), 'Hunter leveling', 'Beast Mastery', 'Level 1 to 60', 'Hunter leveling guide: your talent point, trainer, best ranged weapon, pet skills and how to fight at every level.', True),
                        ('/paladin-guide/', icon_url('classicon_paladin'), 'Paladin leveling', 'Retribution', 'Level 1 to 60', 'Paladin leveling guide: your talent point, trainer, best two-handed weapon, seals and how to fight at every level.', True),
                        ('/druid-guide/', icon_url('classicon_druid'), 'Druid leveling', 'Feral', 'Level 1 to 60', 'Druid leveling guide: your talent point, trainer, best two-handed weapon, forms and how to fight at every level.', True),
                        ('/warrior-guide/', icon_url('classicon_warrior'), 'Warrior leveling', 'Protection', 'Level 1 to 60', 'Warrior leveling guide: your talent point, trainer, best one-handed weapon, shouts and how to fight at every level.', True),
                        ('/mage-guide/', icon_url('classicon_mage'), 'Mage leveling', 'Frost', 'Level 1 to 60', 'Mage leveling guide: your talent point, trainer, best staff, armor spells and how to fight at every level.', True),
                        ('/rogue-guide/', icon_url('classicon_rogue'), 'Rogue leveling', 'Combat', 'Level 1 to 60', 'Rogue leveling guide: your talent point, trainer, best main-hand weapon and how to fight at every level.', True),
                        ('/shaman-guide/', icon_url('classicon_shaman'), 'Shaman leveling', 'Enhancement', 'Level 1 to 60', 'Shaman leveling guide: your talent point, trainer, best two-handed weapon, weapon spells and how to fight at every level.', True),
                        ('/priest-guide/', icon_url('classicon_priest'), 'Priest leveling', 'Shadow', 'Level 1 to 60', 'Priest leveling guide: your talent point, trainer, best wand, buffs and how to fight at every level.', True),
                        ('/class-spells/', icon_url('inv_misc_book_11'), 'Class spells', 'Forever vs Classic', num(nsp, 'spells'), 'Every class spell on WoW Forever: what each rank does, the trainer cost, what changed from Classic.', True),
                        ('/hunter-pets/', icon_url('ability_hunter_pet_bear'), 'Hunter pets', 'Next rank, who teaches it', num(_count('hunter-pets/data/pets.json', 'b'), 'beasts'), 'Every tameable beast on WoW Forever: what your pet can learn at your level, and which beast teaches it.', True),
                        ('/census/', icon_url('inv_misc_groupneedmore'), 'Who plays', 'Classes, races and levels', 'Counted every day', 'Who plays WoW Forever: every class, race and level, both factions, from the daily census.', True)]}
    # own pages that go before a tool: Auction house first of the gold tools
    PRE = {'tailoring': [('/auction-house/', icon_url('inv_misc_coin_02'), 'Auction house', 'Every price, every house', 'New prices every hour',
                          'Everything on the auction house right now: its usual price, a 14 day line, the cheapest listings.', True)]}
    NEW_UNTIL = '2026-12-19'   # the NEW tag goes away by itself two weeks after launch
    is_new = lambda f: f and datetime.date.today().isoformat() < NEW_UNTIL
    card = lambda href, ic, label, hint, fact, short, ax, lazy, new: (
        '<a class="ws-tc%s" href="%s" title="%s" style="--ax:%d%%"><span class="cr"><img src="%s" alt="" width="27" height="27"%s></span>'
        '<span class="tx"><b>%s</b><small>%s</small>%s</span>%s</a>' % (
            ' is-new' if new else '', href, esc(short), ax, ic, ' loading="lazy"' if lazy else '', esc(label), esc(hint),
            '<em>%s</em>' % esc(fact) if fact else '', '<span class="new">New</span>' if new else ''))
    cols, n, order = [], 0, header(active_top='home')
    for c in CATS:
        items = []
        for i in c['tools']:
            t = TOOL[i]
            for (href, ic, label, hint, fact, short, new) in PRE.get(i, []):
                items.append((href, ic, label, hint, fact, short, is_new(new)))
            items.append((path_of(i), tool_icon(i), t['label'], HINT.get(i, ''), FACT.get(i, ''), t.get('short') or '', False))
            for (href, ic, label, hint, fact, short, new) in EXTRA.get(i, []):
                items.append((href, ic, label, hint, fact, short, is_new(new)))
        items.sort(key=lambda it: order.index('<a href="%s"' % it[0]) if '<a href="%s"' % it[0] in order else 1e9)   # the side panel's order
        rows = []
        for k, (href, ic, label, hint, fact, short, new) in enumerate(items):
            n += 1
            rows.append(card(href, ic, label, hint, fact, short, (k * 37 + 11) % 100, n > 8, new))   # each card shows a different part of the art
        # never one card left alone in a row, every card on the page's grid (designer 22 Dec): six are three a row; the class guides
        # are ten cards, five a row, then the three other class pages under their own heading, three a row
        cut = 10 if len(rows) == 13 else len(rows)
        for r, h in ((rows[:cut], c['label']), (rows[cut:], 'Class facts')):
            if r:
                cols.append('<div class="ws-tgrp" style="--art:url(/assets/home/art-%s.webp)"><h3>%s</h3><div class="ws-tcs%s">%s</div></div>' % (
                    c['id'], esc(h), ' c5' if len(r) == 10 else ' c7' if len(r) == 7 else ' c6' if len(r) == 6 else ' c3' if len(r) == 3 else '', ''.join(r)))
    secs = ['<section class="ws-sec ws-tools"><h2>All tools</h2>%s</section>' % ''.join(cols)]
    latest = notes_section()
    # what the auction house does right now: filled by site.js homeNow from /api/blizm; taken away without it
    now = '<section class="ws-sec ws-now"><div class="ws-pnh"><h2>Prices on the move</h2></div><div class="ws-nrows"></div></section>'
    # top: the nine classes' scenes take turns for new visitors; your own character in 3D once your game files are loaded (site.js homeTop)
    body = ('<section class="ws-top has-scene"><div class="ws-scene in" aria-hidden="true"></div>'   # (site.js scene() paints it)
            '<div class="ws-top-char" hidden><canvas role="img" aria-label="Your character wearing your gear. Drag to turn."></canvas><span class="ws-tag">Drag to turn, <span class="hv">click</span><span class="tp">tap</span> for an emote</span></div>'
            '<div class="ws-top-main">'
            '<h1 class="ws-h">Know what to do next, from level 1 to 60</h1>'
            '<p class="ws-lead">Quest route, gear upgrades, professions and gold, for your class.</p>'
            '<div class="ws-pick" hidden></div></div></section>\n'
            '<section class="ws-sec ws-start"><h2>Start here</h2><div class="ws-steps">%s</div></section>\n' % step_html +
            HOME_FIRST +
            '<div class="ws-bandw"><div class="ws-band">' + latest + now + '</div></div>\n' + HOLIDAYS + '\n'.join(secs))
    desc = 'Free WoW Forever tools: gear upgrades for every class, a 1-60 quest route, cheapest profession leveling, gold making and class guides.'
    open(os.path.join(PUB, 'index.html'), 'w', encoding='utf-8').write(
        own_page('/', 'WoW Forever tools · jjWoW', desc, body, active_top='home'))


# the next three holidays, by the game's own calendar: filled by site.js holidays()
HOLIDAYS = '<section class="ws-sec ws-hols"><div class="ws-pnh"><h2>Holidays</h2><a href="/quest/?k=64">Holiday quests</a></div><div class="ws-hl"></div></section>\n'


# Home, before its first paint: the title and place of last time (site.js homeTop and startHere do the rest), so nothing on the page jumps
HOME_FIRST = """<script>try { (function (L, q) { var t = q('.ws-top'), h = q('.ws-h'), d = q('.ws-lead'), J = function (k) { return JSON.parse(L.getItem(k) || '{}') || {}; }, o = J('ws.top'), c = J('wf-char');
t.t0 = [h.textContent, d.textContent];
if (J('ws.files').snap) { t.classList.add('has-char'); q('.ws-top-char').hidden = false; q('.ws-top-main').appendChild(q('.ws-start')); if (o.k) { h.textContent = o.h; d.textContent = o.lead; } }
else if (c.cls && +c.level) { t.classList.add('set'); h.textContent = 'Level ' + +c.level + ' ' + c.cls.charAt(0) + c.cls.slice(1).toLowerCase(); d.textContent = 'Your quests, gear and gold.'; }
})(localStorage, function (s) { return document.querySelector(s); }); } catch (e) {}</script>
"""


def notes_section():
    """Home's Patch notes (Jun, 22 Dec: Blizzard's official notes instead of our own updates; those stay on /updates/).
    The page carries the copy in public/data/notes.json (scripts/notes_snapshot.mjs); site.js patchNotes swaps in newer days from /api/notes."""
    n = json.load(open(os.path.join(PUB, 'data/notes.json'), encoding='utf-8'))
    return '<section class="ws-sec ws-pn" data-sig="%s">%s</section>' % (esc(n['sig']), n['html'])


def update_html(u, lazy):
    d = datetime.date.fromisoformat(u['date'])
    if u.get('image'):
        img = '<img src="%s" alt="" width="168" height="94"%s>' % (esc(u['image']), ' loading="lazy"' if lazy else '')
    else:   # no picture: the tool's own icon in the site's ring, never an empty box (home showed blank cards, 4 Dec)
        tid = next((t for t, sl in SLUG.items() if (u.get('link') or '').startswith('/%s/' % sl) and t in TOOL), None)
        ic = tool_icon(tid) if tid else '/assets/ui/hl-quest.png' if (u.get('link') or '').startswith('/quest/') else '/favicon.svg'
        img = '<span class="ws-upic"><img src="%s" alt="" width="34" height="34"%s></span>' % (ic, ' loading="lazy"' if lazy else '')
    link = ' <a href="%s">%s</a>' % (esc(u['link']), esc(u.get('linkText') or 'Open')) if u.get('link') else ''
    return ('<article class="ws-up">%s<div><time datetime="%s">%s</time><h3>%s</h3><p>%s%s</p></div></article>'
            % (img, d.isoformat(), d.strftime('%b %-d, %Y'), esc(u['title']), esc(u['text']), link))


def fix_html(day, us):
    d = datetime.date.fromisoformat(day)
    rows = ''.join('<li><b>%s</b> %s%s</li>' % (esc(u['title']), esc(u['text']),
                   ' <a href="%s">%s</a>' % (esc(u['link']), esc(u.get('linkText') or 'Open')) if u.get('link') else '') for u in us)
    return '<section><time datetime="%s">%s</time><ul>%s</ul></section>' % (d.isoformat(), d.strftime('%b %-d, %Y'), rows)


def build_updates(updates):
    # "kind": "fix" = a small fix or tweak: listed under Fixes and tweaks, one line each, no picture (Jun, 1 Dec)
    feats = [u for u in updates if u.get('kind') != 'fix']
    fixes, days = [u for u in updates if u.get('kind') == 'fix'], []
    for u in fixes:
        if not days or days[-1][0] != u['date']: days.append((u['date'], []))
        days[-1][1].append(u)
    # the newest 10 stand open, everything older folded by month: all of it was 32,000 px on a phone (designer, 26 Dec)
    def months(rows):   # [(date, how many, html)] -> one fold a month
        out, by = '', []
        for d, n, h in rows:
            if not by or by[-1][0] != d[:7]: by.append([d[:7], 0, ''])
            by[-1][1] += n; by[-1][2] += h
        for m, n, h in by:
            out += '<details class="ws-umon"><summary>%s <span>%d</span></summary>%s</details>' % (datetime.date.fromisoformat(m + '-01').strftime('%B %Y'), n, h)
        return out
    cut, n = 0, 0   # whole days of fixes, until 10 are shown
    while cut < len(days) and n < 10: n += len(days[cut][1]); cut += 1
    new = ''.join(update_html(u, i > 2) for i, u in enumerate(feats[:10])) + months([(u['date'], 1, update_html(u, True)) for u in feats[10:]])
    fix = ''.join(fix_html(d, us) for d, us in days[:cut]) + months([(d, len(us), fix_html(d, us)) for d, us in days[cut:]])
    body = (page_head(icon_url('inv_misc_pocketwatch_01'), 'Updates', 'What changed on the site, newest first.') +
            '<div class="ws-utabs"><input type="radio" name="ws-ut" id="ws-ut-new" checked><label for="ws-ut-new">New features <span>%d</span></label>'
            '<input type="radio" name="ws-ut" id="ws-ut-fix"><label for="ws-ut-fix">Fixes and tweaks <span>%d</span></label>'
            '<div class="ws-ups ws-ut-new">%s</div><div class="ws-fixes ws-ut-fix">%s</div></div>'
            % (len(feats), len(fixes), new, fix))
    os.makedirs(os.path.join(PUB, 'updates'), exist_ok=True)
    open(os.path.join(PUB, 'updates/index.html'), 'w', encoding='utf-8').write(
        own_page('/updates/', 'Updates · WoW Forever · jjWoW', 'What changed on jjWoW, newest first.', body, active_top='updates', og='/assets/og/updates.jpg'))


CREDITS = [
    ('Marcellus font', 'https://fonts.google.com/specimen/Marcellus', 'The heading font, by Astigmatic (SIL Open Font License).'),
    # (name, url or None, what it gives the tools)
    ('MythicSim Forever engine', 'https://github.com/sage3648/mythicsim-forever-engine', 'Combat sims (MIT license) behind our own leveling stat weights on Gear upgrades and Enchants.'),
    ('Forever Leveling BiS addon', None, 'Gear rules (ported from its scoring) behind Gear upgrades.'),
    ('wago.tools', 'https://wago.tools/', 'Forever\'s own game data tables: item stats, icons, random suffixes and gear rules for Gear upgrades, and the profession art behind recipe titles.'),
    ('wowtbc.gg WoW Forever database', 'https://wowtbc.gg/warcraftforever/', 'Recipes, reagents, skill levels and trainer data for Profession leveling and the Craft finder.'),
    ('classicplus.io', 'https://classicplus.io/', 'The daily level census, Horde and Alliance, that Mat timing, Who plays and the "level crowd" tags read.'),
    ('TradeSkillMaster public data', 'https://www.tradeskillmaster.com/', 'How much of each item sells in a day, and its price history, on every page with auction prices.'),
    ('Blizzard Battle.net API', 'https://develop.battle.net/', 'Hourly auction prices, listed counts and random suffix prices for every auction house in the US and Europe. Item stats and quest rewards for Gear upgrades. Which enchants players wear, for Enchants: numbers only, never a name.'),
    ('Forever AH', 'https://forever-ah.com/', 'Backup for the hourly prices of one Horde auction house (also read from Blizzard\'s Battle.net API).'),
    ('Auctionator', 'https://www.curseforge.com/wow/addons/auctionator', 'In-game auction scans (with jj Snapshot\'s own scan): the file you load yourself, and the prices for each random suffix.'),
    ('Wowhead (WoW Forever)', 'https://www.wowhead.com/forever/', 'Vendor prices, the Warlock guide links and item pages for items this site has no card for yet.'),
    ('Dungeon Journal addon (by Exehn)', None, 'Bosses, drops and how often they drop, dungeon quests and where each boss stands, on Dungeons, item pages, Gear upgrades and in the Level 1-60 route.'),
    ('Questie / QuestieDB addon (Forever)', 'https://github.com/Questie/Questie', 'Where each NPC and monster stands and its level, for the NPC cards (hover a name), the Level 1-60 route and the Farm finder, the steps of the quest pages (also "What to do") and who gives a quest, and quest rewards for Gear upgrades (GPL-3.0).'),
    ('CMaNGOS Classic-DB', 'https://github.com/cmangos/classic-db', 'Classic drop chances for the Farm finder (GPL-3.0). Forever may have changed some; the page says so. Which items drop in the world, for Gear upgrades. How many herbs and veins stand at one time, for the Gathering map.'),
    ('AzerothCore', 'https://www.azerothcore.org/', 'Which game model each NPC uses, so the NPC cards can show Blizzard\'s picture of it (AGPL-3.0 data).'),
    ('OpenMap addon', 'https://github.com/openmap-world/openmap', 'The list of the game\'s dungeon map files and the boss spots in Lower Blackrock Spire, on Dungeons (MIT licence, /dungeons/data/OpenMap-LICENSE.txt). The maps are Blizzard\'s own.'),
    ('What\'s Training addon', None, 'Forever trainer prices for recipes and profession ranks, on the recipe pages and Profession leveling (MIT licence, /recipe/data/WhatsTraining-LICENSE.txt).'),
]


def build_about():
    rows = ''.join('<li><b>%s</b>%s<br><span>%s</span></li>' % (
        ('<a href="%s" rel="noopener" target="_blank">%s</a>' % (u, esc(n))) if u else esc(n), '', esc(w)) for n, u, w in CREDITS)
    body = (page_head(icon_url('inv_misc_book_09'), 'Data sources', 'Where the numbers on this site come from. Thank you to everyone who makes this data.') +
            '<div class="ws-prose"><ul class="ws-credits">%s</ul>'
            '<h2>How fresh is it?</h2><p>Each tool shows the date of its own data at the top. Auction prices are new every hour, for the auction house you pick. '
            'Load your own scan (jj Snapshot or Auctionator, button in the side panel) and Gear upgrades, Enchants, Mat timing, Profession leveling, the Craft finder and Sell spare mats all use it.</p>'
            '<h2>Your files</h2><p>Game files you load stay in your browser (saved on this device so you do not have to load them again). They are never uploaded.</p></div>' % rows)
    os.makedirs(os.path.join(PUB, 'about'), exist_ok=True)
    open(os.path.join(PUB, 'about/index.html'), 'w', encoding='utf-8').write(
        own_page('/about/', 'Data sources · WoW Forever · jjWoW', 'Where the data behind jjWoW comes from.', body, active_top='about'))


ADMIN_JS = r"""
(function () {
  var $ = function (id) { return document.getElementById(id); }, KEY = 'ws.admin';
  var pw = function () { try { return sessionStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var when = function (ms) { return new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
  function api(path, opt) {
    opt = opt || {}; opt.headers = Object.assign({ authorization: 'Bearer ' + pw() }, opt.headers || {});
    return fetch(path, opt).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; }); });
  }
  function scanInfo() {
    fetch('/api/ah/meta', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (m) {
      $('ownScan').textContent = m.at ? 'Visitors now get the scan ' + (m.scan ? 'from ' + when(m.scan * 1000) + ', uploaded ' : 'uploaded ') + when(m.at) + ' (' + Math.round(m.size / 1024) + ' KB).' : 'No scan uploaded yet: visitors get the prices built into each page.';
    });
  }
  function reports() {
    api('/api/admin/feedback').then(function (j) {
      $('ownFbN').textContent = j.items.length ? '(' + j.items.length + ')' : '';
      try { localStorage.setItem('ws.fbseen', String(Date.now())); } catch (x) {}   // the reminder bar counts reports after this
      $('ownFb').innerHTML = j.items.length ? j.items.map(function (it) {
        return '<li><div class="own-meta">' + esc(when(it.at)) + ' · <a href="' + esc(it.page) + '">' + esc(it.page || '?') + '</a>' + (it.contact ? ' · ' + esc(it.contact) : '') + (it.country ? ' · ' + esc(it.country) : '') +
          '<button type="button" data-del="' + esc(it.key) + '">Delete</button></div><p>' + esc(it.text) + '</p></li>';
      }).join('') : '<li class="own-none">No reports. Nice.</li>';
    }).catch(function (e) { $('ownFb').innerHTML = '<li class="own-none">' + esc(e.message) + '</li>'; });
  }
  function unlock() {
    api('/api/admin/check').then(function () { $('ownLock').hidden = true; $('ownBody').hidden = false; try { localStorage.setItem('ws.owner', '1'); } catch (x) {} scanInfo(); reports(); },
      function (e) { $('ownPwMsg').textContent = e.message; try { sessionStorage.removeItem(KEY); } catch (x) {} });
  }
  $('ownLock').addEventListener('submit', function (e) {
    e.preventDefault(); try { sessionStorage.setItem(KEY, $('ownPw').value); } catch (x) {} $('ownPw').value = ''; unlock();
  });
  $('ownFile').addEventListener('change', function () { var f = this.files[0]; this.value = ''; if (f) (/gearsnapshot/i.test(f.name) ? f.text().then(function (t) { var lua = window.wsGsToAuctionator && window.wsGsToAuctionator(t); return lua ? upload(new File([lua], 'jj Snapshot scan.lua', { lastModified: f.lastModified })) : uploadSfx(t, $('ownMsg'), ''); }) : upload(f)); });
  // jj Snapshot saves a price per random suffix (Auctionator keeps one per item): every item you click in the AH,
  // or all of them after a full scan. Pull those entries out of the Lua file: ["Name of Suffix"] = { ["p"] = …, ["t"] = …, ["n"] = … }
  function sfxFromSnap(text) {
    var items = {}, n = 0, re = /\["([^"\]]+ of [^"\]]+)"\] = \{([^{}]*)\}/g, m, num = function (b, k) { var x = b.match(new RegExp('\\["' + k + '"\\] = (\\d+)')); return x ? +x[1] : 0; };
    while ((m = re.exec(text))) { var e = { p: num(m[2], 'p'), n: num(m[2], 'n'), t: num(m[2], 't') }; if (e.p && e.t) { items[m[1]] = e; n++; } }
    var ah = text.indexOf('["ah"]'), full = ah < 0 ? null : text.slice(ah).match(/\["full"\] = (\d+)/);
    return { items: items, count: n, full: full ? +full[1] : null };
  }
  function uploadSfx(text, msg, before) {
    var x = sfxFromSnap(text);
    if (!x.count) { msg.textContent = before + 'No suffix prices in jj Snapshot yet (click items in the auction house, then /reload).'; return Promise.resolve(); }
    return api('/api/admin/sfx', { method: 'POST', body: JSON.stringify({ items: x.items, full: x.full }), headers: { 'content-type': 'application/json' } }).then(function (j) {
      msg.textContent = before + x.count.toLocaleString() + ' suffix prices sent (' + j.count.toLocaleString() + ' on the site now).';
    }, function (e) { msg.textContent = before + 'Suffix prices not sent: ' + e.message; });
  }
  // one click: the newest Auctionator.lua from the WoW folder linked in Load game files (or the last one loaded there)
  $('ownLatest').addEventListener('click', function () {
    var msg = $('ownMsg'), W = window.wsFiles;
    if (!W) { msg.textContent = 'Not ready yet, try again.'; return; }
    msg.textContent = 'Reading your WoW folder…';
    W.sync().then(function () { return W.get('ah'); }).then(function (rec) {
      if (!rec) { msg.textContent = 'No Auctionator.lua yet. Load your game files (bottom left) first.'; return; }
      upload(new File([rec.data], rec.name, { lastModified: rec.mod || rec.at }));
    }, function (e) { msg.textContent = 'Could not read it: ' + e.message; });
  });
  function upload(f) {
    var msg = $('ownMsg');
    msg.textContent = 'Reading ' + f.name + '…';
    f.arrayBuffer().then(function (buf) {
      var rec = window.WFAH.parse(new Uint8Array(buf));   // same parser the pages use: refuse a file they cannot read
      msg.textContent = 'Uploading: ' + rec.items.toLocaleString() + ' prices, scanned ' + when(rec.scan * 1000) + '…';
      return api('/api/admin/ah', { method: 'POST', body: buf, headers: { 'x-file-name': f.name, 'x-scan': String(rec.scan) } }).then(function () {
        var done = 'Done. ' + rec.items.toLocaleString() + ' prices from ' + when(rec.scan * 1000) + ' are live (visitors see them within 5 minutes). ';
        msg.textContent = done; scanInfo();
        // then the suffix prices from jj Snapshot, if the WoW folder has it
        var W = window.wsFiles; if (!W) return;
        return W.get('snap').then(function (s) { if (s && s.data) return uploadSfx(new TextDecoder().decode(s.data), msg, done); });
      });
    }).catch(function (e) { msg.textContent = 'Not uploaded: ' + e.message; });
  }
  $('ownFb').addEventListener('click', function (e) {
    var b = e.target.closest('[data-del]'); if (!b) return;
    b.disabled = true; api('/api/admin/feedback/' + encodeURIComponent(b.dataset.del), { method: 'DELETE' }).then(reports);
  });
  $('ownOut').onclick = function () { try { sessionStorage.removeItem(KEY); } catch (x) {} location.reload(); };
  if (pw()) unlock();
})();
"""


SETUP_ADDONS = [
    # (name, link, what for, needed by). One short line each (Jun 3 Dec: no text walls)
    ('jj Snapshot', '/downloads/GearSnapshot.zip', 'Your gear, recipes, quests, bags and auction prices. Made for this site.',
     'Every tool.'),
    # (24 Dec: instead of Forever Leveling BiS. jj Gear does its job, and Gear upgrades reads the spec you pick in it)
    ('jj Gear', '/downloads/JunhotsGear.zip', 'Optional. Says in game if an item is an upgrade, with the scores of this site.',
     'Gear upgrades.'),
    ('jj Guide', '/downloads/JunhotsGuide.zip', 'Optional. The Level 1-60 route in game, one stop at a time.', 'Level 1-60 route.'),
]


def build_setup():
    def act(u):
        # ours download right here (Jun 4 Dec: never send people to CurseForge for our own addons); others open CurseForge
        if not u:
            return '<span class="ws-get ws-get-off">In the CurseForge app</span>'
        if u.startswith('/'):
            kb = os.path.getsize(os.path.join(PUB, u.lstrip('/'))) / 1024
            size = '%.1f MB' % (kb / 1024) if kb >= 1000 else '%d KB' % round(kb)
            return '<a class="ws-get ws-get-dl" href="%s" download><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 11.5v2h11v-2"/></svg>Download <small>%s</small></a>' % (u, size)
        return '<a class="ws-get" href="%s" rel="noopener" target="_blank">CurseForge</a>' % u
    rows = ''.join('<li><div><b>%s</b> <span class="ws-need">%s</span><br>%s</div>%s</li>' % (
        esc(n), esc('For: ' + need), esc(what), act(u)) for n, u, what, need in SETUP_ADDONS)
    body = (page_head(icon_url('inv_misc_wrench_01'), 'Set up once', 'Optional, about 10 minutes: the tools then use your own character, bags and prices.') +
            '<div class="ws-prose ws-setup">'
            '<p class="ws-phone-note">This part is done on your gaming PC, not on a phone.</p>'
            '<h2>1. Install the addons</h2>'
            '<p><b>Download</b>, then unzip into <code>World of Warcraft\\_forever_\\Interface\\AddOns\\</code>.</p>'
            '<ul class="ws-credits">%s</ul>'
            '<p class="ws-also">You use Auctionator or TradeSkillMaster? The site reads their prices and bags too.</p>'
            '<h2>2. Make the game save your files</h2>'
            '<p>WoW writes the files on <code>/reload</code>.</p>'
            '<ul class="ws-steps"><li><b>Prices:</b> open the auction house, click <b>jj Snapshot scan</b> (above the window) or Auctionator\'s Full Scan, wait for 100%%, then <code>/reload</code>.</li>'
            '<li><b>Gear and recipes:</b> open each profession window once, then <code>/reload</code>.</li>'
            '<li><b>Bags and bank:</b> open your bank and mailbox, then <code>/reload</code>.</li></ul>'
            '<h2>3. Load them on this site</h2>'
            '<p><b>Load game files</b>, then <b>Pick WTF folder</b>: <code>World of Warcraft\\_forever_\\WTF</code>. Files stay in your browser.</p>'
            '<p><a class="ws-cta" href="#" data-ws-open-files>Load game files</a></p>%s</div>' % (rows, BRING_SETUP))
    os.makedirs(os.path.join(PUB, 'setup'), exist_ok=True)
    open(os.path.join(PUB, 'setup/index.html'), 'w', encoding='utf-8').write(
        own_page('/setup/', 'Set up once · WoW Forever · jjWoW', 'Which addons to install and how to load your WoW Forever files into the tools.', body, active_top='setup'))


def build_admin():
    body = (page_head(icon_url('inv_misc_wrench_01'), 'Admin', 'Read reports. Only for the site owner.') +
            '<form class="own-lock" id="ownLock"><label>Password <input id="ownPw" type="password" autocomplete="current-password" required></label>'
            '<button type="submit">Unlock</button><span id="ownPwMsg" role="status"></span></form>'
            '<div id="ownBody" class="ws-prose" hidden>'
            '<h2>Auction prices</h2><p><b>No upload needed:</b> prices update hourly from Blizzard for every auction house. An upload is only a backup if that stops.</p><p id="ownScan"></p>'
            '<p>In game: click jj Snapshot scan (or Auctionator\'s Full Scan), wait for 100%%, then /reload. Then press Upload latest scan. The newest of the two is sent, with every suffix price.</p>'
            '<p><button type="button" class="own-btn" id="ownLatest">Upload latest scan</button> '
            '<label class="own-btn own-alt">Pick a file<input id="ownFile" type="file" accept=".lua,.bak,text/plain" hidden></label> <span id="ownMsg" role="status"></span></p>'
            '<h2>Reports <span id="ownFbN"></span></h2><ul class="own-fb" id="ownFb"></ul>'
            '<p><button type="button" class="own-out" id="ownOut">Lock</button></p></div>'
            '<script>%s</script>' % ADMIN_JS)
    os.makedirs(os.path.join(PUB, 'admin'), exist_ok=True)
    open(os.path.join(PUB, 'admin/index.html'), 'w', encoding='utf-8').write(
        own_page('/admin/', 'Admin · jjWoW', 'Site admin.', body, noindex=True))


def build_quest():
    """Quest pages (3 Dec): /quest/ (Find) and, through the Worker (src/quest.js), /quest/<id>/<slug> for every quest.
    One page drawn by /assets/quest.js from /quest/data/ (scripts/quest_pages.py)."""
    import quest_pages; quest_pages.main()
    body = ('<div id="qp" class="hq-root"><div class="hq"><p class="hq-q">Loading the quest…</p></div></div>\n'
            '<link rel="stylesheet" href="/assets/quest.css">\n<script src="/assets/quest.js" defer></script>')
    os.makedirs(os.path.join(PUB, 'quest'), exist_ok=True)
    open(os.path.join(PUB, 'quest/index.html'), 'w').write(
        own_page('/quest/', 'Quests · WoW Forever · jjWoW', 'Every quest on WoW Forever: where to go, each step on a map, drops, rewards and the chain.',
                 body, active_top='quest', og='/assets/og/quests.jpg'))


def build_db():
    """Item and recipe pages (5 Dec, wowf.io ideas 4 and 5): /item/ and /recipe/ (lists) and, through the Worker
    (src/dbpage.js), /item/<id>/<slug> and /recipe/<id>/<slug>. Drawn by /assets/db.js from /item/data/ and /recipe/data/
    (scripts/db_pages.py, run by hand when the game data changes: it reads project files the CI doesn't have)."""
    for kind, title, desc, og in (
            ('item', 'Items · WoW Forever · jjWoW', 'Every item on WoW Forever: where it drops, who sells it, what it is for, and its auction price today.', '/assets/og/items.jpg'),
            ('recipe', 'Recipes · WoW Forever · jjWoW', 'Every recipe on WoW Forever: cost to craft and profit at today\'s auction prices, and how to learn it.', '/assets/og/recipes.jpg')):
        body = ('<div id="dbp" class="hq-root"><div class="hq"><p class="hq-q">Loading…</p></div></div>\n'
                '<link rel="stylesheet" href="/assets/quest.css">\n<link rel="stylesheet" href="/assets/db.css">\n'
                '<script src="/assets/trend.js" defer></script>\n<script src="/assets/gear-score.js" defer></script>\n' + ('<script src="/assets/best-pick.js" defer></script>\n' if kind == 'item' else '') + '<script src="/assets/db.js" defer></script>')
        os.makedirs(os.path.join(PUB, kind), exist_ok=True)
        open(os.path.join(PUB, kind, 'index.html'), 'w').write(own_page('/%s/' % kind, title, desc, body, active_top=kind,
                                                                        og=og if os.path.exists(os.path.join(PUB, og[1:])) else None))
def build_gather():
    """Gathering map (5 Dec, wowf.io idea #1): every herb and ore spot per zone, coloured by your skill, the game's
    minimap pictures (real ground) when zoomed in. Drawn by /assets/gather.js on the shared map /assets/mapbase.js from /gathering-map/data/ (scripts/gather_map.py)."""
    import gather_map; gather_map.main()
    body = ('<div id="gm" class="gm"><p class="gm-meta">Loading the map…</p></div>\n'
            '<link rel="stylesheet" href="/assets/gather.css">\n<script src="/assets/mapbase.js" defer></script>\n<script src="/assets/gather.js" defer></script>')
    os.makedirs(os.path.join(PUB, 'gathering-map'), exist_ok=True)
    open(os.path.join(PUB, 'gathering-map/index.html'), 'w').write(
        own_page('/gathering-map/', 'Gathering map · WoW Forever · jjWoW', 'Every herb and ore spot on WoW Forever, zone by zone: colored by your skill, '
                 'today\'s auction price, the best zones for you, and the real ground when you zoom in.', body, active_top='gather'))


def build_crates():
    """Waylaid Crates (5 Dec, wowf.io idea #10): every material crate's bundles, what each costs you today, the cheapest one, what
    you already have, and your faction's trade hub. Drawn by /assets/crates.js (with db.js's price and game-file helpers) from
    /waylaid-crates/data/crates.json (scripts/crates_data.py, run by hand: it reads the game's own files from the project files)."""
    body = ('<div id="dbp" class="hq-root"><div class="hq"><p class="hq-q">Loading…</p></div></div>\n'
            # the crates and the hub map (NPC spots + map list): fetch them with the page, not after the scripts (site speed, 6 Dec: LCP)
            '<link rel="preload" href="/waylaid-crates/data/crates.json" as="fetch" crossorigin>\n<link rel="preload" href="/data/npcs.json" as="fetch" crossorigin>\n<link rel="preload" href="/level-route/data/maps/mini.json" as="fetch" crossorigin>\n'
            '<link rel="stylesheet" href="/assets/quest.css">\n<link rel="stylesheet" href="/assets/db.css">\n<link rel="stylesheet" href="/assets/crates.css">\n'
            '<script src="/assets/trend.js" defer></script>\n<script src="/assets/crates.js" defer></script>\n<script src="/assets/db.js" defer></script>')
    os.makedirs(os.path.join(PUB, 'waylaid-crates'), exist_ok=True)
    open(os.path.join(PUB, 'waylaid-crates/index.html'), 'w').write(own_page(
        '/waylaid-crates/', 'Waylaid Crates · WoW Forever · jjWoW', 'Every Waylaid Crate on WoW Forever: the bundles each one takes, what they cost you at '
        'today\'s auction prices, the cheapest one to fill, and where to hand it in for Merchant\'s Favor.', body, active_top='crates'))


def build_spells():
    """Class spells (5 Dec, wowf.io idea #13): every class's trainer spells, Forever tooltip text, usual trainer cost and
    what changed from Classic. Drawn by /assets/spells.js from /class-spells/data/ (scripts/class_spells.py, run by hand)."""
    body = ('<div id="cs" class="cs"><p class="cs-meta">Loading the spells…</p></div>\n'
            '<link rel="stylesheet" href="/assets/spells.css">\n<script src="/assets/spells.js" defer></script>')
    os.makedirs(os.path.join(PUB, 'class-spells'), exist_ok=True)
    page = own_page('/class-spells/', 'Class spells · WoW Forever · jjWoW', 'Every class spell on WoW Forever: what each rank does, what the trainer charges, '
                    'and what changed from Classic.', body, active_top='spells')
    # the class icon in its ring is drawn by the title (spells.js); the faded zone art of its home card group goes behind
    open(os.path.join(PUB, 'class-spells/index.html'), 'w').write(add_art(page, CAT_OF.get('demons')))


def build_who():
    """Who plays (5 Dec, wowf.io idea #18): the daily census, both factions, by class, race and level. Drawn by /assets/who.js
    from /api/census/full (src/census.js), with /census/data.json as its built-in copy (scripts/census_snapshot.mjs)."""
    body = ('<div id="who" class="wh"><p class="wh-meta">Loading the census…</p></div>\n'
            '<link rel="stylesheet" href="/assets/who.css">\n<script src="/assets/who.js" defer></script>')
    os.makedirs(os.path.join(PUB, 'census'), exist_ok=True)
    page = own_page('/census/', 'Who plays WoW Forever · census · jjWoW', 'Who plays WoW Forever: how many characters of each class and race, '
                    'Horde against Alliance, and how they spread over the levels. Refreshed daily.', body, active_top='who')
    open(os.path.join(PUB, 'census/index.html'), 'w').write(add_art(page, CAT_OF.get('demons')))


def build_camping():
    """Camping (28 Dec): what each camp item gives at your level, the best three for your class, what it costs today. Words, menu row and data:
    scripts/camping.py (run after db_pages.py); drawn by /assets/camping.js with db.js's helpers."""
    os.makedirs(os.path.join(PUB, 'camping'), exist_ok=True)
    open(os.path.join(PUB, 'camping/index.html'), 'w').write(add_art(own_page(camping.URL, camping.TITLE, camping.DESC, camping.BODY, active_top='camping'), CAT_OF.get('route')))


def build_rares():
    """Rares (5 Dec, wowf.io idea #14): every rare and rare elite on WoW Forever, zone by zone: numbered pins on the zone map,
    every spot each can be at, its own loot. Drawn by /assets/rares.js from /rares/data/rares.json (scripts/rares.py, run by hand)."""
    body = ('<div id="rr" class="rr"><p class="rr-meta">Loading the rares…</p></div>\n'
            '<link rel="stylesheet" href="/assets/rares.css">\n<script src="/assets/gear-score.js" defer></script>\n<script src="/assets/rares.js" defer></script>')
    os.makedirs(os.path.join(PUB, 'rares'), exist_ok=True)
    page = own_page('/rares/', 'Rares · WoW Forever · jjWoW', 'Every rare and rare elite on WoW Forever, zone by zone: every spot each one can be at, '
                    'its level, and the loot only it drops. The new Forever rares too.', body, active_top='rares')
    open(os.path.join(PUB, 'rares/index.html'), 'w').write(add_art(page, CAT_OF.get('route')))


# class leveling guides drawn by /assets/class-guide.js from /<class>-guide/data/guide.json (scripts/class_guides.py, run by hand):
# [address name, menu name, menu icon]. The icon file must be in /assets/icons/.
CLASS_GUIDES = [('hunter', 'Hunter', 'classicon_hunter'), ('paladin', 'Paladin', 'classicon_paladin'), ('druid', 'Druid', 'classicon_druid'), ('warrior', 'Warrior', 'classicon_warrior'), ('mage', 'Mage', 'classicon_mage'), ('rogue', 'Rogue', 'classicon_rogue'), ('shaman', 'Shaman', 'classicon_shaman'), ('priest', 'Priest', 'classicon_priest')]


def build_class_guides():
    """Class leveling guides (16 Dec board item): the Warlock guide's layout for every class, from the game's own files
    (talents, trainer, racials, weapons, pet skills) plus a checked talent order and fight steps (scripts/class_guide_text.py)."""
    for cg, cn, ci in CLASS_GUIDES:
        if not os.path.exists(os.path.join(PUB, cg + '-guide/data/guide.json')): continue
        body = ('<div id="cg" class="cg" data-src="/%s-guide/data/guide.json"><p class="cg-meta">Loading the %s guide…</p></div>\n' % (cg, cn) +
                '<link rel="preload" href="/%s-guide/data/guide.json" as="fetch" crossorigin>\n' % cg +
                '<link rel="stylesheet" href="/assets/class-guide.css">\n<script src="/assets/class-guide.js" defer></script>')
        page = own_page('/%s-guide/' % cg, '%s leveling guide · WoW Forever · jjWoW' % cn, 'WoW Forever %s leveling guide: your talent point at every level, '
                        'what to train, your best weapon, %s, racials and how to fight, from the game\'s own files.' % (cn, 'your pet' if cg == 'hunter' else 'what to keep up'), body, active_top=cg + '-guide')
        open(os.path.join(PUB, cg + '-guide/index.html'), 'w').write(add_art(page, CAT_OF.get('demons')))


def build_hunter_pets():
    """Hunter pets (12 Dec, Wowhead gap list): every tameable beast on WoW Forever, what each family learns, the best rank
    for your level and the beasts that teach it, and what Forever changed. Drawn by /assets/hunter-pets.js (on rares.css)
    from /hunter-pets/data/pets.json (scripts/hunter_pets.py, run by hand)."""
    body = ('<div id="hp" class="rr hp"><p class="rr-meta">Loading the hunter pets…</p></div>\n'
            '<link rel="stylesheet" href="/assets/rares.css">\n<link rel="stylesheet" href="/assets/hunter-pets.css">\n<script src="/assets/hunter-pets.js" defer></script>')
    os.makedirs(os.path.join(PUB, 'hunter-pets'), exist_ok=True)
    page = own_page('/hunter-pets/', 'Hunter pets · WoW Forever · jjWoW', 'Every tameable beast on WoW Forever: what your pet can learn at your level, '
                    'which beast teaches each rank and where to tame it, and what Forever changed from Classic.', body, active_top='pets')
    open(os.path.join(PUB, 'hunter-pets/index.html'), 'w').write(add_art(page, CAT_OF.get('demons')))


def build_world():
    """World map (5 Dec, Wowhead idea #5): both continents with layers you tick (flight routes, boats, zeppelins, tram,
    dungeons, quest givers, rares, services, every trainer), your faction only, kept in the address. Drawn by
    /assets/world.js on the shared map /assets/mapbase.js (and gather.css) from /world-map/data/world.json (scripts/world_map.py)."""
    import world_map; world_map.main()
    body = ('<div id="wm" class="gm wm"><p class="gm-meta">Loading the map…</p></div>\n'
            '<link rel="stylesheet" href="/assets/gather.css">\n<link rel="stylesheet" href="/assets/world.css">\n<script src="/assets/mapbase.js" defer></script>\n<script src="/assets/world.js" defer></script>')
    os.makedirs(os.path.join(PUB, 'world-map'), exist_ok=True)
    page = own_page('/world-map/', 'World map · WoW Forever · jjWoW', 'One map of WoW Forever: every flight route, boat, zeppelin and the tram, dungeons, '
                    'quest givers, rares, innkeepers, bankers and every trainer. Your faction only, and a link that keeps what you picked.', body, active_top='world')
    open(os.path.join(PUB, 'world-map/index.html'), 'w').write(add_art(page, CAT_OF.get('route')))


def build_ah():
    """Auction house (5 Dec, wowf.io idea #7): everything listed on one auction house in the game's categories, with its
    usual price, a 14 day line and the cheapest listings. Drawn by /assets/ah.js from Blizzard's hourly data (site.js
    wsRaw / wsHist) and the item index (/item/data/index.json)."""
    body = ('<div id="ah" class="ah"><p class="ah-lead">Loading the auction house…</p></div>\n'
            '<link rel="stylesheet" href="/assets/ah.css">\n<script src="/assets/trend.js" defer></script>\n<script src="/assets/ah.js" defer></script>')
    os.makedirs(os.path.join(PUB, 'auction-house'), exist_ok=True)
    page = own_page('/auction-house/', 'Auction house prices · WoW Forever · jjWoW', 'Everything on the WoW Forever auction house right now, every realm type and '
                    'faction: the cheapest price, its usual price, a 14 day line and the cheapest listings. New prices every hour.', body, active_top='ah')
    open(os.path.join(PUB, 'auction-house/index.html'), 'w').write(add_art(page, CAT_OF.get('tailoring')))


# The hand-over between the site's two addresses (the move to wow.itsjjun.com, 29 Dec): saved settings stay with the address they were
# saved on, so /bring/ passes them on (public/bring/bring.js tells how). A light page of its own: no menu, no site.js, no analytics.
BRING_SETUP = ('<section id="wsBring" class="ws-bring" hidden><h2>Used the site before at wow.junhots.com?</h2>'
               '<p>Your character, gear and choices from there can come here. They replace what you set here.</p>'
               '<p><button type="button" class="own-btn own-alt" data-ws-bring>Bring my settings over</button></p></section>')


def build_bring():
    os.makedirs(os.path.join(PUB, 'bring'), exist_ok=True)
    open(os.path.join(PUB, 'bring/index.html'), 'w', encoding='utf-8').write(
        '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '<title>Bringing your settings over · jjWoW</title>\n<meta name="robots" content="noindex">\n<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n'
        '<style>html { color-scheme: dark; background: #110e0b; color: #ece2cc; font: 16px/1.5 "Segoe UI", system-ui, sans-serif; } '
        'body { min-height: 90vh; margin: 0; display: grid; place-content: center; text-align: center; padding: 0 20px; } p { margin: 0 0 6px; } '
        'a { color: %s; } .w { opacity: 0; animation: w 0s 5s forwards; } @keyframes w { to { opacity: 1; } }</style>\n</head>\n<body>\n'
        '<p>Bringing your settings over…</p>\n<p class="w"><a id="go" href="/">Go on without them</a></p>\n'
        '<noscript><p>This needs JavaScript. <a href="/">Open jjWoW</a></p></noscript>\n'
        '<script src="/bring/bring.js"></script>\n</body>\n</html>\n' % ACCENT)


def build_404():
    body = page_head('/assets/icons/inv_misc_map08.webp', 'Page not found', 'That page does not exist (any more). <button type="button" class="ws-lk" data-ws-search>Search the site</button> or <a href="/">go to all tools</a>.')
    old = os.path.join(PUB, '404.html')   # "Did you mean" and its script (23 Dec) are kept as they stand in the page
    if os.path.exists(old):
        m = re.search(r'<section class="nf".*?</section>.*?</script>.*?</script>', open(old, encoding='utf-8').read(), re.S)
        body += '\n' + m.group(0) if m else ''
    open(os.path.join(PUB, '404.html'), 'w', encoding='utf-8').write(
        own_page('/404', 'Page not found · jjWoW', 'Page not found.', body, noindex=True))


def build_seo(updates):
    paths = ['/'] + [path_of(t['id']) for t in TOOLS] + ['/setup/', '/updates/', '/about/', '/quest/', '/gathering-map/', '/class-spells/', '/census/', '/waylaid-crates/', '/auction-house/', '/camping/', '/rares/', '/world-map/', '/hunter-pets/'] + ['/%s-guide/' % g[0] for g in CLASS_GUIDES]
    paths += ['/item/', '/recipe/']
    for kind, key, slug in (('item', 'i', 9), ('recipe', 'r', 7)):   # every item and recipe page (src/dbpage.js)
        try:
            ix = json.load(open(os.path.join(PUB, kind, 'data/index.json')))[key]
            paths += ['/%s/%s/%s' % (kind, k, v[slug]) for k, v in sorted(ix.items(), key=lambda kv: int(kv[0]))]
        except Exception:
            pass
    try:   # every quest page (src/quest.js serves them)
        qi = json.load(open(os.path.join(PUB, 'quest/data/index.json')))['q']
        paths += ['/quest/%s/%s' % (k, v[4]) for k, v in sorted(qi.items(), key=lambda kv: int(kv[0]))]
    except Exception:
        pass
    last = updates[0]['date'] if updates else TODAY.isoformat()
    urls = ''.join('<url><loc>%s%s</loc><lastmod>%s</lastmod></url>\n' % (SITE, p, last) for p in paths)
    open(os.path.join(PUB, 'sitemap.xml'), 'w').write(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % urls)
    open(os.path.join(PUB, 'robots.txt'), 'w').write(robots_txt())
    open(os.path.join(PUB, 'favicon.svg'), 'w').write(ICON)


def robots_txt():
    """AI crawlers may not read the site (16 Dec); everyone else may. The names come from src/aibots.js, the same list
    the Worker blocks by User-Agent. scripts/check-site.cjs ("aibots") checks the two stay the same."""
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'aibots.js')).read()
    names = re.findall(r"^  '([^']+)',$", src.split('export const AI_BOTS = [', 1)[1].split('];', 1)[0], re.M)
    assert len(names) > 20, 'src/aibots.js: AI_BOTS list not found'
    return ('# AI crawlers and scrapers: please stay out (the site also answers them 403).\n'
            + ''.join('User-agent: %s\n' % n for n in names) + 'Disallow: /\n\n'
            + '# Everyone else, search engines included: welcome.\nUser-agent: *\nAllow: /\n\nSitemap: %s/sitemap.xml\n' % SITE)


def main():
    print('Tools from', SRC)
    os.makedirs(PUB, exist_ok=True)
    shutil.rmtree(os.path.join(PUB, IMG_DIR), ignore_errors=True)   # icons of this build only
    # Old gear-<hash>.bin files stay: a tab or prerendered page from before a deploy still asks for its own file.
    # The name only changes when the item data does, so they don't pile up.
    write_icons()
    os.makedirs(os.path.join(PUB, 'downloads'), exist_ok=True)
    shutil.copyfile(os.path.join(SRC, 'crafted-upgrades/GearSnapshot.zip'), os.path.join(PUB, 'downloads/GearSnapshot.zip'))
    addon_info('GearSnapshot')
    updates = json.load(open(os.path.join(PUB, 'data/updates.json')))
    updates.sort(key=lambda u: u['date'], reverse=True)
    for t in TOOLS:
        build_tool(t)
    import guide_addon; guide_addon.main()   # jj Guide download, made from the level route just copied
    build_home(updates)
    build_updates(updates)
    build_about()
    build_setup()
    build_admin()
    build_404()
    build_bring()
    build_quest()
    build_db()
    build_gather()
    build_spells()
    build_who()
    build_crates()
    build_ah()
    build_rares()
    build_camping()
    build_hunter_pets()
    build_class_guides()
    build_world()
    build_seo(updates)
    import item_data; item_data.main()   # item hover cards: /data/items.json from the gear page's item data
    print('Done: %s' % PUB)
    check_updates()
    check_gear_snapshot()
    check_vendor_prices()
    check_routes()


def check_updates():
    """Every change visitors will notice gets an entry on /updates/ (Jun, 21 Nov): warn when pages changed but updates.json didn't."""
    import subprocess
    try:
        out = subprocess.run(['git', 'status', '--porcelain', '--', 'public'], cwd=REPO, capture_output=True, text=True).stdout
    except Exception:
        return
    files = [l[3:].strip() for l in out.splitlines()]
    pages = [f for f in files if f.endswith('index.html') and f not in ('public/index.html', 'public/updates/index.html')]
    if pages and 'public/data/updates.json' not in files:
        print('\nNOTE: %d page(s) changed but public/data/updates.json did not. If visitors will notice, add an Updates entry '
              '(date, title, one or two plain sentences, image in public/assets/updates/, link; small fixes: "kind": "fix", no image).' % len(pages))


def check_gear_snapshot():
    """The jj Snapshot zip we hand out must save new gear with Forever's answers (scripts/check_gear_snapshot.py,
    30 Nov: 1.12 skipped every save because Forever's realm name is blank)."""
    import subprocess
    r = subprocess.run([sys.executable, os.path.join(REPO, 'scripts', 'check_gear_snapshot.py')], cwd=REPO, capture_output=True, text=True)
    print('\n' + (r.stdout + r.stderr).strip())
    if r.returncode:
        sys.exit('jj Snapshot check FAILED: this addon zip would stop saving visitors\' gear. Fix it before opening a pull request.')


def check_vendor_prices():
    """Every vendor price shown must match the game (scripts/check-vendor-prices.cjs, 23 Nov: Anti-Venom showed 84c, one craft's 3)."""
    import subprocess
    try:
        r = subprocess.run(['node', os.path.join(REPO, 'scripts', 'check-vendor-prices.cjs')], cwd=REPO, capture_output=True, text=True, timeout=600)
    except Exception as e:
        print('\nWARNING: vendor price check did not run (%s). Run: node scripts/check-vendor-prices.cjs' % e)
        return
    print('\n' + (r.stdout + r.stderr).strip())
    if r.returncode:
        sys.exit('Vendor price check FAILED: fix the prices above before opening a pull request.')



def check_routes():
    """Profession leveling never picks a pricier recipe or a short detour (scripts/check-routes.cjs, 25 Nov: one point
    of Jungle Stew between Rockscale Cod and Spider Sausage)."""
    import subprocess
    try:
        r = subprocess.run(['node', os.path.join(REPO, 'scripts', 'check-routes.cjs')], cwd=REPO, capture_output=True, text=True, timeout=600)
    except Exception as e:
        print('\nWARNING: route check did not run (%s). Run: node scripts/check-routes.cjs' % e)
        return
    print('\n' + (r.stdout + r.stderr).strip())
    if r.returncode:
        sys.exit('Route check FAILED: fix the planner before opening a pull request.')

if __name__ == '__main__':
    refresh_chrome() if sys.argv[1:] == ['chrome'] else main()
