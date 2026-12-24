"""Hourly auction data from Blizzard's Battle.net API for WoW Forever (run by .github/workflows/blizzard-prices.yml).

For every auction house with listings in each region (US, EU) it builds:
  - prices: cheapest buyout per unit, units listed, auctions, price per random suffix, and the cheapest listings in
    order (to price buying many), one gzip section per house,
  - history: 14 days per item (lowest price, usual price, most units listed, units sold), one gzip section per house,
    and the same history split into 100 small files per house by item id % 100 (shards, 6 Dec: a page about one
    item reads ~9 KB instead of ~900 KB), sent as a third bundle (k=s) next to the full one, which stays as it is,
  - fp: the cheapest price of a few hundred common items in every house, so a page can tell which house a
    visitor's own scan came from.
It sends them to the site (POST /api/admin/bliz?r=<region>&k=p|h|s, Bearer ADMIN_PASSWORD); pages read one house at a
time from /api/bliz?h=us-113 and /api/blizh?h=us-113, one shard from /api/blizhs/us-113/42 (src/index.js). Prints a short summary, never the keys.

Env: BLIZZARD_CLIENT_ID, BLIZZARD_CLIENT_SECRET (Battle.net developer client), ADMIN_PASSWORD (the site's admin page).
Args: --region us|eu (default both), --state DIR (kept between runs by the workflow's cache; default .bliz-state),
      --out DIR (also write the bundles there), --no-post.

Blizzard's data (checked 25 Nov 2026):
  /data/wow/ruleset/1/auctions/?namespace=dynamic-forever-us       the houses (110-125: Alliance, Horde, Blackwater =
     neutral). The ruleset (1 PvP, 2 Normal, 3 Roleplay, 15 Roleplay PvP) does not change the data: every ruleset
     returns the same listings. Houses 112, 115, 118 are empty. US 113 = the big Horde house (checked against an
     in-game scan); which group the others belong to is not known yet.
  /data/wow/ruleset/1/auctions/<house>     {auctions: [{id, item: {id, bonus_lists, modifiers, context}, buyout (whole
     auction), quantity, time_left, bid?}]}       ~125k auctions in a big house
  /data/wow/ruleset/1/auctions/<house>/commodities   {auctions: [{id, item: {id}, unit_price, quantity, time_left}]}
  Last-Modified = when Blizzard took the snapshot (hourly, about :22 EU and :26 US). A house whose snapshot stops
  changing is down (servers offline or in maintenance): the site shows that from the per-house snapshot times.
  /data/wow/item/2589?namespace=static-forever-us   its self link names the static namespace: patch and build. When
  they change, the job opens a GitHub issue to rebuild the item data.
  A random suffix ("of the Channeler") is a bonus list: ItemBonus Type 5 -> ItemNameDescription (scripts/data/
  bonus_suffix.json, from wago.tools db2 build 1.60.1.71091). Bid-only auctions have no buyout and are skipped.

Sold: a listing that is gone an hour later while it still had 2+ hours left (LONG or VERY_LONG) was bought or taken
down by its seller; a commodity listing that shrank sold the difference. Buyers take the cheapest first (a bulk buy
clears the cheapest price, then the next), so a gone listing counts as sold only when no listing of that item that
was cheaper an hour ago is still up. One that went while cheaper ones stayed was taken down (sellers cancel to
undercut and list again); it is not counted. Nor is one whose same stack size shows up again, new, at or under
its price in the same hour (a seller undercut within the hour who listed again). Before 27 Nov 2026 every taken-down listing counted as sold, many times
too high on busy items, so those counts were cleared (SOLD_RULE). Checked on 4 hours of US 113 the same day: this
cut the count a lot on undercut items (Small Radiant Shard 8x, Soul Dust 5x) but it still ran a median 4-6x TSM's
region sold per day, so pages keep using TSM (site.js OWN_SALES) until the average over all houses matches TSM.
An hour is only compared with the hour just before it.

Prices section (text, one line each):
  #<snapshot unix time>,<house>,<items>
  i,<item id>,<cheapest buyout per unit>,<units listed>,<auctions>[,<usual>]
                                                  usual = the middle of its last 7 full days' usual prices (3+ days; 23 Dec)
  s,<item id>,<suffix without "of ">,<cheapest buyout>,<units listed>
  l,<item id>,<price>x<units>,<price>x<units>...   the cheapest listings in order (up to 500 units or 15 prices),
                                                  only for items with more than one price
History section:
  #<snapshot unix time>,<house>,<items>
  h,<item id>,<day>:<lowest>:<usual>:<most listed>:<sold>:<ran out>:<tsm sold>[:<tsm market>:<tsm historical>[:<tsm sale rate>:<tsm average sale>]];...
          day = days since 1 Jan 2020 (UTC), like
          Auctionator; the last day is today so far. usual = median of the day's hourly lowest prices; sold = units
          sold that day; ran out = units whose listing ended with under 2 hours left (most expired; a few were bought
          in their last hour). Sold and ran out are empty when not known.
          tsm sold = TradeSkillMaster's region sold per day as published that day (real sales, from TSM users' scans;
          empty before 28 Nov 2026 or when TSM had no row); tsm market / historical (its ~2-week and ~2-month value,
          copper) only on today's entry, and from 22 Dec its sale rate (thousandths of the listings that sell) and
          average sale price (Craft finder: the ones in the page were a month old). TSM's public file updates once a day (about 08:30 UTC), read once per UTC day.
  d,home|bb,<made gold>,<of>      last lines: how the deals of /vendor-flips/ did in 14 days (scripts/deals.py; not in the shards)
  o,<item id>,<day>:<usual>      (22 Dec) an item with no price in those 14 days: the last one seen here and its day, up to
          30 days back. Only in the full file, not in the shards. jj Market's price file reads it ("Last seen 22 days ago").
Fingerprint section ("fp"):
  #<snapshot unix time>,fp,<items>
  ids,<item id>,<item id>...
  f,<house>,<price>,<price>...      0 = not listed there
Bundle (what is posted): one JSON line {"v":1,"region":"us","k":"p","asOf":...,"patch":["1.60.1",70399],
  "h":{"113":[start,end,items,"H",house snapshot time],...}}
  then the gzip sections back to back; start/end are byte offsets in the whole body.
"""
import base64, bisect, csv, email.utils, gzip, io, json, os, pickle, re, statistics, sys, time, urllib.parse, urllib.request
from array import array
from concurrent.futures import ThreadPoolExecutor

import deals   # keeps score of the deals on /vendor-flips/
from site_url import SITE as SITE_URL   # site.json

RULESET = 1
SITE = SITE_URL + '/api/admin/bliz'
HERE = os.path.dirname(os.path.abspath(__file__))
DAYS = 14
LAST_DAYS = 30      # the last price of an item nobody lists any more is kept this long (jj Market says it with its age)
SHARDS = 100        # history shards per house (item id % 100)
SPAD = 32768        # the shard bundle's header line, padded: 101 offsets per house
SOLD_RULE = 2   # 2 = cancelled listings no longer count (27 Nov 2026); older sold counts are cleared once
TL = {'SHORT': 0, 'MEDIUM': 1, 'LONG': 2, 'VERY_LONG': 3}
FACTION = {'Alliance': 'A', 'Horde': 'H', 'Blackwater': 'N'}


def day_of(t):
    return (t - 1577836800) // 86400


def token():
    cid, sec = os.environ.get('BLIZZARD_CLIENT_ID', ''), os.environ.get('BLIZZARD_CLIENT_SECRET', '')
    if not cid or not sec:
        sys.exit('BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET are not set')
    req = urllib.request.Request('https://oauth.battle.net/token', data=b'grant_type=client_credentials',
                                 headers={'Authorization': 'Basic ' + base64.b64encode((cid + ':' + sec).encode()).decode()})
    return json.load(urllib.request.urlopen(req, timeout=30))['access_token']


def get(tok, region, path, tries=3, ns='dynamic'):
    url = 'https://%s.api.blizzard.com%s?%s' % (region, path, urllib.parse.urlencode({'namespace': ns + '-forever-' + region, 'locale': 'en_US'}))
    for n in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization': 'Bearer ' + tok}), timeout=180)
            lm = r.headers.get('Last-Modified')
            return json.load(r), int(email.utils.parsedate_to_datetime(lm).timestamp()) if lm else 0
        except Exception as e:
            if n == tries - 1:
                raise
            time.sleep(5 * (n + 1))


def patch_of(tok, region):
    """the game's patch and build from the static data's namespace ("static-1.60.1_70399-forever-us"), or None"""
    try:
        d, _ = get(tok, region, '/data/wow/item/2589', ns='static')
        m = re.search(r'static-([\d.]+)_(\d+)-forever', d['_links']['self']['href'])
        return [m.group(1), int(m.group(2))] if m else None
    except Exception as e:
        print(region, 'patch check failed:', str(e)[:120]); return None


def patch_issue(region, old, new):
    """open a GitHub issue when Forever patches, so the item data gets rebuilt (needs GITHUB_TOKEN, issues: write)"""
    tok, repo = os.environ.get('GITHUB_TOKEN', ''), os.environ.get('GITHUB_REPOSITORY', '')
    if not tok or not repo:
        return
    body = {'title': 'Forever patched: %s (build %d)' % tuple(new),
            'body': 'Blizzard\'s API for %s moved from patch %s (build %d) to %s (build %d). Rebuild the item, vendor price and '
                    'recipe data (wago.tools / Blizzard API) and check the pages, then add an Updates entry.' % (region.upper(), old[0], old[1], new[0], new[1])}
    req = urllib.request.Request('https://api.github.com/repos/%s/issues' % repo, data=json.dumps(body).encode(), method='POST',
                                 headers={'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'User-Agent': 'wow.junhots.com price job'})
    try:
        print(region, 'patch issue', json.load(urllib.request.urlopen(req, timeout=30)).get('html_url'))
    except Exception as e:
        print(region, 'patch issue failed:', str(e)[:120])


def listings(auctions, commodities):
    """-> {auction id: (item, units, unit price, time left code, suffix bonus lists)} for listings with a buyout"""
    out = {}
    for a in auctions:
        it, buy, qty = a.get('item') or {}, a.get('buyout'), a.get('quantity') or 0
        if not it.get('id') or not buy or qty <= 0:
            continue   # bid-only
        out[a['id']] = (it['id'], qty, -(-buy // qty), TL.get(a.get('time_left'), 3), tuple(it.get('bonus_lists') or ()))
    for a in commodities:
        it, unit, qty = a.get('item') or {}, a.get('unit_price'), a.get('quantity') or 0
        if it.get('id') and unit and qty > 0:
            out[a['id']] = (it['id'], qty, unit, TL.get(a.get('time_left'), 3), ())
    return out


def usual_of(hist, today):
    """{item: the middle of its last 7 full days' usual prices} (3+ days needed): the same as the site's wsUsual"""
    out = {}
    for iid, days in hist.items():
        p = [(d, x[1]) for d, x in sorted(days.items()) if d < today and x[1]]; w = [v for d, v in p if d >= today - 7]
        u = w if len(w) >= 3 else [v for _, v in p[-7:]]   # (listed on fewer than 3 of those days: the last 7 days it was listed on)
        if len(u) >= 3: out[iid] = int(statistics.median(u))   # (an even number of days: the average of the two in the middle, as jj Market counts)
    return out


def paid(usual, lows, day):
    """what people really pay, in percent of the usual price; None where that is the usual price (24 Dec, board). lows = the lowest prices of
    the same days (3 at least), day = how many go a day (None = not known). jj Market counts the same (its build_data paid()), and the site's pages do (site.js wsPaid)"""
    if not usual or len(lows) < 3 or day is None or day >= 2000: return None
    k = max(0.5, (statistics.median(lows) / usual) ** (1 / 3))
    return round(k * 100) if k < 0.9 else None


def worth_of(hist, today, usual):
    """{item: what a sale of it brings}, only where that is under its usual price: the same as the site's wsWorth"""
    out, first = {}, min((d for days in hist.values() for d, x in days.items() if x[3] is not None), default=None)
    n = max(0, today - first - 1) if first is not None else 0
    for iid, us in usual.items():
        days = sorted(hist[iid].items()); past = [x for d, x in days if today - 7 <= d < today and x[1]]
        gone = round(sum(x[3] or 0 for d, x in days if first < d < today) / n * 10) / 10 if n else None
        k = paid(us, [x[0] for x in past if x[0]], gone)
        w = int(us * k / 100 + 0.5) if k else us
        if w != us: out[iid] = w
    return out


def prices_text(snap, house, cur, suffix_of, usual={}, worth={}):
    items, sfx, ladder = {}, {}, {}
    for iid, qty, unit, tl, bl in cur.values():
        e = items.get(iid)
        if e is None: items[iid] = [unit, qty, 1]
        else: e[0] = min(e[0], unit); e[1] += qty; e[2] += 1
        lad = ladder.setdefault(iid, {}); lad[unit] = lad.get(unit, 0) + qty
        for b in bl:
            name = suffix_of.get(str(b))
            if name:
                k = (iid, name); s = sfx.get(k)
                if s is None: sfx[k] = [unit, qty]
                else: s[0] = min(s[0], unit); s[1] += qty
                break
    lines = ['#%d,%d,%d' % (snap, house, len(items))]
    # the usual price behind them: what a page counts for the pieces the listings don't cover (site.js wsCurve, 23 Dec);
    # then what a sale really brings, where that is less (24 Dec, site.js wsSellsAt)
    lines += ['i,%d,%d,%d,%d' % (i, e[0], e[1], e[2]) + (',%d' % usual[i] if usual.get(i) else '') + (',%d' % worth[i] if usual.get(i) and worth.get(i) else '') for i, e in sorted(items.items())]
    lines += ['s,%d,%s,%d,%d' % (i, n, e[0], e[1]) for (i, n), e in sorted(sfx.items())]
    for i in sorted(ladder):
        steps = sorted(ladder[i].items())
        if len(steps) < 2:
            continue
        out, got = [], 0
        for p, q in steps:
            out.append('%dx%d' % (p, q)); got += q
            if got >= 500 or len(out) >= 15:
                break
        lines.append('l,%d,%s' % (i, ','.join(out)))
    return '\n'.join(lines) + '\n', items


LIFE_HOUSE = ('us', 113)   # the house whose ended listings are logged one by one (checking the sold rule, 29 Nov 2026)
LIFE_BB = 116              # the Booty Bay house beside it
SCORE = ['']               # how the deals did (scripts/deals.py), the same lines for every house
LIFE_DAYS = 2   # a dump is made every day at 12 UTC, so 2 days overlap
LIFE_V = {'sold': 1, 'cheaper': 2, 'relist': 3, 'out': 4, 'part': 5}


def sold_units(prev, cur, log=None):
    """units sold and units that ran out (expired) per item between two hourly snapshots of one house.
    log: a list that gets (auction id, item, units, unit price, how it ended) for every listing that ended or shrank,
    how it ended = sold / cheaper (gone while a cheaper one stayed) / relist (same stack listed again) / out / part"""
    sold, gone, kept, fresh = {}, {}, {}, {}
    key = lambda x: (x[0], x[4] if len(x) > 4 else ())   # item and bonuses (an item's random "of the X")
    for aid, p in prev.items():   # the cheapest of last hour's listings that are still up, per item and bonuses
        if aid in cur and (key(p) not in kept or p[2] < kept[key(p)]):
            kept[key(p)] = p[2]
    for aid, c in cur.items():    # new listings this hour, by item, stack size and bonuses (an item's random "of the X")
        if aid not in prev:
            fresh.setdefault((c[0], c[1], c[4] if len(c) > 4 else ()), []).append(c[2])
    for aid, p in prev.items():
        c = cur.get(aid)
        if c is None:
            if p[3] >= 2:   # still had 2+ hours left: bought, unless a cheaper one stayed (then it was taken down)
                if key(p) not in kept or p[2] <= kept[key(p)]:
                    again = fresh.get((p[0], p[1], p[4] if len(p) > 4 else ()))
                    if again and min(again) <= p[2]:   # the same stack listed again at or under its price: a repost
                        again.remove(min(again))
                        if log is not None: log.append((aid, p[0], p[1], p[2], 'relist'))
                        continue
                    sold[p[0]] = sold.get(p[0], 0) + p[1]
                    if log is not None: log.append((aid, p[0], p[1], p[2], 'sold'))
                elif log is not None:
                    log.append((aid, p[0], p[1], p[2], 'cheaper'))
            else:           # under 2 hours left: most of these ran out
                gone[p[0]] = gone.get(p[0], 0) + p[1]
                if log is not None: log.append((aid, p[0], p[1], p[2], 'out'))
        elif c[1] < p[1]:   # a commodity listing that shrank
            sold[p[0]] = sold.get(p[0], 0) + p[1] - c[1]
            if log is not None: log.append((aid, p[0], p[1] - c[1], p[2], 'part'))
    return sold, gone


def life_add(state, snap, rows):
    """keep LIFE_DAYS of ended listings (compact arrays in the state): auction id, item, units, unit price, hour, how"""
    L = state.get('life')
    if not L:
        L = state['life'] = {'aid': array('q'), 'item': array('l'), 'n': array('l'), 'unit': array('q'), 't': array('q'), 'v': array('b')}
    for aid, item, n, unit, how in rows:
        L['aid'].append(aid); L['item'].append(item); L['n'].append(n); L['unit'].append(unit); L['t'].append(snap); L['v'].append(LIFE_V[how])
    cut = bisect.bisect_left(L['t'], snap - LIFE_DAYS * 86400)
    if cut:
        for k in L: del L[k][:cut]


def life_dump(state, path):
    """the kept log as gzip CSV: auction id,item,units,unit price,gone by (unix time of the snapshot),how"""
    L, names = state.get('life'), {v: k for k, v in LIFE_V.items()}
    if not L: return
    lines = ['aid,item,units,unit,gone_by,how'] + ['%d,%d,%d,%d,%d,%s' % (L['aid'][i], L['item'][i], L['n'][i], L['unit'][i], L['t'][i], names[L['v'][i]])
                                                     for i in range(len(L['aid']))]
    open(path, 'wb').write(gzip.compress(('\n'.join(lines) + '\n').encode(), 6))
    print('life log', len(L['aid']), 'rows ->', path)


TSM_URL = 'https://public-data.tradeskillmaster.com/forever/%s/region/items.csv'


def tsm_day(region):
    """TSM's public region file: {item: (sold per day, market value, historical, sale rate in thousandths, average sale price)},
    or None when it can't be read."""
    try:
        r = urllib.request.urlopen(urllib.request.Request(TSM_URL % region, headers={'User-Agent': 'wow-site-price-job'}), timeout=60)
        out = {}
        for row in csv.DictReader(io.TextIOWrapper(r, 'utf-8')):
            try:
                out[int(row['itemId'])] = (float(row['soldPerDay'] or 0), int(float(row['marketValue'] or 0)), int(float(row['historical'] or 0)),
                                          round(float(row.get('saleRate') or 0) * 1000), int(float(row.get('avgSalePrice') or 0)))
            except (ValueError, KeyError):
                pass
        return out or None
    except Exception as e:
        print(region, 'TSM file not read:', type(e).__name__)
        return None


def update_history(hist, today, items, sold):
    """hist: {item: {day: [lowest, usual, most listed, sold or None, [hourly lowest...] (today only), ran out or None]}}"""
    for iid, e in items.items():
        d = hist.setdefault(iid, {}).get(today)
        if d is None:
            d = hist[iid][today] = [None, None, 0, None, [], None]
        d[4].append(e[0])
        d[0] = e[0] if d[0] is None else min(d[0], e[0]); d[2] = max(d[2], e[1])
        d[1] = int(statistics.median(d[4]))
    if sold is not None:
        sold, gone = sold
        for iid in set(items) | set(sold) | set(gone):
            d = hist.setdefault(iid, {}).get(today)
            if d is None:   # sold out this hour
                d = hist[iid][today] = [None, None, 0, None, [], None]
            while len(d) < 6: d.append(None)
            d[3] = (d[3] or 0) + sold.get(iid, 0); d[5] = (d[5] or 0) + gone.get(iid, 0)
    for iid in list(hist):
        h = hist[iid]
        for day in list(h):
            if day <= today - DAYS: del h[day]
            elif day < today and h[day][4]: h[day][4] = []   # a finished day keeps only its numbers
        if not h: del hist[iid]


def keep_last(last, hist, today):
    """last: {item: (day, usual)}, the newest day an item had a price here; it outlives hist (DAYS) up to LAST_DAYS"""
    for iid, days in hist.items():
        seen = [d for d, x in days.items() if x[1]]
        if seen and max(seen) >= last.get(iid, (0,))[0]:
            last[iid] = (max(seen), days[max(seen)][1])
    for iid in [i for i, v in last.items() if today - v[0] > LAST_DAYS]:
        del last[iid]


def history_text(snap, house, hist, tsm=None, last=None):
    """tsm: {day: {item: (sold per day, market, historical, sale rate, average sale)}} (region-wide, the same for every house)
    last: keep_last's dict; only items without a price in hist get an "o" row"""
    lines = ['#%d,%d,%d' % (snap, house, len(hist))]
    tsm = tsm or {}
    today = max(tsm) if tsm else None
    e = lambda v: '' if v is None else str(v)
    def tsm_part(iid, d):
        t = tsm.get(d, {}).get(iid)
        if not t:
            return ''
        return ':%s' % (('%.1f' % t[0]).rstrip('0').rstrip('.')) + (':%d:%d' % (t[1], t[2]) + (':%d:%d' % (t[3], t[4]) if len(t) > 4 else '') if d == today else '')
    for iid in sorted(hist):
        days = hist[iid]
        lines.append('h,%d,%s' % (iid, ';'.join('%d:%s:%s:%d:%s:%s' % (d, e(x[0]), e(x[1]), x[2], e(x[3]), e(x[5] if len(x) > 5 else None)) + tsm_part(iid, d)
                                                   for d, x in sorted(days.items()))))
    for iid in sorted(last or {}):
        if not any(x[1] for x in hist.get(iid, {}).values()):
            lines.append('o,%d,%d:%d' % (iid, *last[iid]))
    return '\n'.join(lines) + '\n'


def shard_texts(snap, house, text):
    """one house's history text -> SHARDS texts, by item id % SHARDS; each is a whole history file of its own
    ("#snap,house,items" then its h rows). Together they hold every row of the full text, once."""
    rows = [[] for _ in range(SHARDS)]
    lines = [l for l in text.split('\n')[1:] if l and not l.startswith('o,')]   # old last prices: only in the full file
    for l in lines:
        if not l.startswith('h,'):
            raise ValueError('history row: ' + l[:40])
        rows[int(l.split(',', 2)[1]) % SHARDS].append(l)
    if sum(map(len, rows)) != len(lines):
        raise ValueError('shards lost rows')
    return ['#%d,%d,%d\n' % (snap, house, len(r)) + ''.join(l + '\n' for l in r) for r in rows]


def shard_bundle(region, snap, shards):
    """shards: [(house, [SHARDS texts])] -> bytes: a JSON line padded to SPAD with each house's SHARDS + 1 byte offsets
    ({v, region, k: 's', asOf, n, h: {house: [start of shard 0, ..., end of the last]}}), then the gzip shards in order"""
    head = {'v': 1, 'region': region, 'k': 's', 'asOf': snap, 'n': SHARDS, 'h': {}}
    blobs, pos = [], SPAD
    for h, texts in shards:
        offs = [pos]
        for t in texts:
            b = gzip.compress(t.encode(), 9, mtime=0); blobs.append(b); pos += len(b); offs.append(pos)
        head['h'][str(h)] = offs
    line = json.dumps(head, separators=(',', ':'))
    if len(line) >= SPAD:
        raise ValueError('shard header too long (%d)' % len(line))
    return (line + ' ' * (SPAD - 1 - len(line)) + '\n').encode() + b''.join(blobs)


def fingerprint(snap, per_house):
    """the cheapest price of up to 300 items listed in the most houses, most units first"""
    count, units = {}, {}
    for items in per_house.values():
        for i, e in items.items():
            count[i] = count.get(i, 0) + 1; units[i] = units.get(i, 0) + e[1]
    ids = sorted(count, key=lambda i: (-count[i], -units[i]))[:300]
    lines = ['#%d,fp,%d' % (snap, len(ids)), 'ids,' + ','.join(map(str, ids))]
    for h, items in sorted(per_house.items()):
        lines.append('f,%d,%s' % (h, ','.join(str(items[i][0]) if i in items else '0' for i in ids)))
    return '\n'.join(lines) + '\n'


MATS = 60           # Home's "right now" list: the most traded materials of a house (kind m)


def item_names():
    """{id: (name, quality, icon)} of trade goods (class 7), from the site's own item index"""
    try:
        d = json.load(open(os.path.join(HERE, '..', 'public', 'item', 'data', 'index.json')))['i']
        return {int(k): (v[0], v[1], v[2]) for k, v in d.items() if v[5] == 7}
    except Exception as e:
        print('item names not read:', str(e)[:200]); return {}


def depths(cur):
    """{item: the price at its 100th piece from the bottom, or at the middle one with fewer than 200 listed}: where the market stands (site.js depth)"""
    lad, out = {}, {}
    for iid, qty, unit, _, _ in cur.values(): l = lad.setdefault(iid, {}); l[unit] = l.get(unit, 0) + qty
    for iid, l in lad.items():
        k = min(100, (sum(l.values()) + 1) // 2)
        for p in sorted(l):
            k -= l[p]
            if k <= 0: out[iid] = p; break
    return out


def mats_text(snap, items, hist, sold, names, deep={}):
    """a house's most traded materials now, for Home (src/index.js /api/blizm), as JSON:
    {asOf, i: [[id, name, quality, icon, where the market stands now (depths: 30 pieces of Sungrass at 1s, the next 9s 97c, stood on Home as "1s, -91%", 24 Dec), usual (middle of the last 7 days' usual prices), units listed, sold a day
    in the region (TSM), [the usual price of each of the last 14 days, then the level today (site.js wsLevel): it against usual is the row's %]], ...]}, most coin traded first.
    Only what really trades: 3+ listings now, 50+ sold a day in the region, prices on 5+ earlier days."""
    today, out = day_of(snap), []
    for iid, (name, q, icon) in names.items():
        e, t = items.get(iid), (sold.get(iid) or [0])[0]
        if not e or e[2] < 3 or t < 50:
            continue
        past = [x[1] for d, x in sorted(hist.get(iid, {}).items()) if d < today and x[1]]
        if len(past) < 5:
            continue
        usual = usual_of({iid: hist[iid]}, today)[iid]
        at = deep.get(iid, e[0]); v = [at] + [hist[iid][d][1] for d in (today - 1, today) if d in hist[iid] and hist[iid][d][1]]
        out.append((t * usual, [iid, name, q, icon, at, usual, e[1], round(t), past[-13:] + [sorted(v)[1] if len(v) == 3 else at]]))
    out.sort(key=lambda x: (-x[0], x[1][0]))
    return json.dumps({'asOf': snap, 'i': [r for _, r in out[:MATS]]}, separators=(',', ':'))


def bundle(region, kind, snap, sections, meta, extra=None):
    """sections: [(key, text)] -> bytes: a JSON line with byte offsets, then gzip sections"""
    blobs = [(k, gzip.compress(t.encode(), 9, mtime=0)) for k, t in sections]
    head = dict({'v': 1, 'region': region, 'k': kind, 'asOf': snap, 'h': {}}, **(extra or {}))
    # offsets depend on the header's length: pad it to a fixed size so they can be filled in after
    pad = 900
    pos = pad
    for k, b in blobs:
        head['h'][str(k)] = [pos, pos + len(b)] + meta.get(k, []); pos += len(b)
    line = json.dumps(head, separators=(',', ':'))
    if len(line) >= pad:
        sys.exit('bundle header too long (%d)' % len(line))
    return (line + ' ' * (pad - 1 - len(line)) + '\n').encode() + b''.join(b for _, b in blobs)


def post(region, kind, body, must=True):
    """must=False: a failure is printed, not fatal (the shards are extra: pages fall back to the full history)"""
    pw = os.environ.get('ADMIN_PASSWORD', '')
    if not pw:
        sys.exit('ADMIN_PASSWORD is not set: not sent to the site')
    req = urllib.request.Request('%s?r=%s&k=%s' % (SITE, region, kind), data=body, method='POST',
                                 headers={'Authorization': 'Bearer ' + pw, 'Content-Type': 'application/octet-stream',
                                          'User-Agent': 'wow.junhots.com price job'})
    for n in range(3):
        try:
            print('site', region, kind, urllib.request.urlopen(req, timeout=120).read().decode()[:200]); return
        except Exception as e:
            print('site', region, kind, 'failed:', str(e)[:200])
            time.sleep(10)
    if must:
        sys.exit('could not send %s %s to the site' % (region, kind))


def run_region(tok, region, state_dir, out_dir, send, suffix_of):
    path = os.path.join(state_dir, region + '.pkl.gz')
    try:
        state = pickle.loads(gzip.decompress(open(path, 'rb').read()))
    except Exception:
        state = {'asOf': 0, 'prev': {}, 'hist': {}}
    if state.get('soldRule') != SOLD_RULE:   # counts made the old way are cleared once
        for hist in state['hist'].values():
            for days in hist.values():
                for d in days.values():
                    d[3] = None
                    if len(d) > 5: d[5] = None
        state['soldRule'] = SOLD_RULE
    idx, _ = get(tok, region, '/data/wow/ruleset/%d/auctions/' % RULESET)
    houses = [(h['id'], FACTION.get(h['name'].split(' ')[0], '?')) for h in idx.get('auctions') or []]

    def fetch(h):
        a, t1 = get(tok, region, '/data/wow/ruleset/%d/auctions/%d' % (RULESET, h))
        c, t2 = get(tok, region, '/data/wow/ruleset/%d/auctions/%d/commodities' % (RULESET, h))
        return h, max(t1, t2), listings(a.get('auctions') or [], c.get('auctions') or [])

    with ThreadPoolExecutor(4) as ex:
        got = [x for x in ex.map(fetch, [h for h, _ in houses]) if x[2]]
    if not got:
        sys.exit('%s: no listings' % region)
    snap = max(t for _, t, _ in got)
    if snap <= state['asOf']:
        print(region, 'no new snapshot since', state['asOf']); return
    gap = snap - state['asOf']
    compare = 2700 <= gap <= 5400   # only the hour just before
    today = day_of(snap)
    fac = dict(houses)
    # TSM's daily file, once per UTC day (it updates about 08:30 UTC, so the first run after that day's update wins)
    tsm = state.setdefault('tsm', {})
    after = time.gmtime(snap).tm_hour >= 9
    if today not in tsm or (after and state.get('tsmFresh') != today):   # at most twice a day
        got_t = tsm_day(region)
        if got_t:
            tsm[today] = got_t
            if after: state['tsmFresh'] = today
    for d in list(tsm):
        if d <= today - DAYS: del tsm[d]
    p_secs, h_secs, meta, per_house, deep, lifelog = [], [], {}, {}, {}, []
    for h, t, cur in sorted(got):
        H = state['hist'].get(h, {}); us = usual_of(H, today)
        text, items = prices_text(snap, h, cur, suffix_of, us, {} if fac.get(h) == 'N' else worth_of(H, today, us))   # (the neutral houses: always the usual price)
        prev = state['prev'].get(h)
        log = [] if (region, h) == LIFE_HOUSE else None
        sold = sold_units(prev, cur, log) if compare and prev else None
        if log: life_add(state, snap, log); lifelog = log
        update_history(state['hist'].setdefault(h, {}), today, items, sold)
        last = state.setdefault('last', {}).setdefault(h, {})
        keep_last(last, state['hist'][h], today)
        p_secs.append((h, text)); h_secs.append((h, history_text(snap, h, state['hist'][h], tsm, last)))
        meta[h] = [len(items), fac.get(h, '?'), t]; per_house[h] = items; deep[h] = depths(cur)
        state['prev'][h] = {aid: (x if x[4] else x[:4]) for aid, x in cur.items()}   # bonuses kept only where there are some
        print(region, h, fac.get(h), '| listings', len(cur), '| items', len(items), '| sold, ran out',
              'not compared' if sold is None else (sum(sold[0].values()), sum(sold[1].values())))
    if region == LIFE_HOUSE[0]:
        try:   # an extra: without it the page keeps the words of the test
            P, H = dict(p_secs), dict(h_secs)
            deals.keep(state, snap, lifelog, H[LIFE_HOUSE[1]], P[LIFE_HOUSE[1]], P.get(LIFE_BB)); SCORE[0] = deals.lines(state)
            print('deals', SCORE[0].split(), '| open', len(state['deals']['open']))
        except Exception as e:
            print(region, 'deals skipped:', type(e).__name__, str(e)[:200])
    p_secs.append(('fp', fingerprint(snap, per_house)))
    patch = patch_of(tok, region)
    if patch and state.get('patch') and state['patch'] != patch and send:
        patch_issue(region, state['patch'], patch)
    if patch:
        state['patch'] = patch
    extra = {'patch': patch} if patch else {}
    pb, hb = bundle(region, 'p', snap, p_secs, meta, extra), bundle(region, 'h', snap, [(h, text + SCORE[0]) for h, text in h_secs], meta, extra)
    try:
        sb = shard_bundle(region, snap, [(h, shard_texts(snap, h, text)) for h, text in h_secs])
    except Exception as e:   # never stops the job: the full history is what pages fall back to
        sb = None; print(region, 'shards skipped:', str(e)[:200])
    try:
        names = item_names()
        mb = bundle(region, 'm', snap, [(h, mats_text(snap, per_house[h], state['hist'][h], tsm.get(max(tsm)) if tsm else {}, names, deep[h])) for h in per_house], {}) if names else None
    except Exception as e:   # an extra too: without it Home leaves its price list out
        mb = None; print(region, 'materials skipped:', str(e)[:200])
    print(region, 'TSM days', sorted(tsm), '| items today', len(tsm.get(today) or {}))
    print(region, 'snapshot', snap, '| gap', gap, '| prices', len(pb), 'bytes | history', len(hb), 'bytes | shards', len(sb) if sb else 0, 'bytes')
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
        open(os.path.join(out_dir, region + '-p.bin'), 'wb').write(pb)
        open(os.path.join(out_dir, region + '-h.bin'), 'wb').write(hb)
        if sb: open(os.path.join(out_dir, region + '-s.bin'), 'wb').write(sb)
        if mb: open(os.path.join(out_dir, region + '-m.bin'), 'wb').write(mb)
        if region == LIFE_HOUSE[0] and (time.gmtime(snap).tm_hour == 12 or os.environ.get('LIFE_DUMP') == '1'):
            life_dump(state, os.path.join(out_dir, 'life-%s-%d.csv.gz' % LIFE_HOUSE))
    if send:
        post(region, 'p', pb); post(region, 'h', hb)
        if sb: post(region, 's', sb, must=False)
        if mb: post(region, 'm', mb, must=False)
    state['asOf'] = snap
    os.makedirs(state_dir, exist_ok=True)
    open(path + '.tmp', 'wb').write(gzip.compress(pickle.dumps(state, 4), 3))
    os.replace(path + '.tmp', path)


def main():
    args = sys.argv[1:]
    opt = lambda k, d=None: args[args.index(k) + 1] if k in args else d
    regions = [opt('--region')] if opt('--region') else ['us', 'eu']
    suffix_of = json.load(open(os.path.join(HERE, 'data', 'bonus_suffix.json')))
    tok = token()
    for r in regions:
        run_region(tok, r, opt('--state', '.bliz-state'), opt('--out'), '--no-post' not in args, suffix_of)


if __name__ == '__main__':
    main()
