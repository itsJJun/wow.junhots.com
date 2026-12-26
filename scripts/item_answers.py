#!/usr/bin/env python3
"""Blizzard's own answers about items, for the pages the site has not got yet (24 Dec).

268 things people wear had no item page: they are in no game file and not in the hotfix cache we have, but Blizzard's item API knows them.
This lists every item the API knows (search/item) and asks for the ones without a page, and for scripts/data/items-ask.json.

24 Dec, second run: the search and the plain name static-forever-us answer from an older build (1.60.1_70399), which has none of the 268. A worn
item's own link names the build it comes from, so that build is asked first, then the plain name. Also scripts/data/quests-ask.json (what quests
give today) -> out/items-quests.json.

  python3 scripts/item_answers.py --out out      out/items-raw.json {"items": {id: answer}, "icons": {id: name}}, out/items-known.json {id: [name, quality, level]}
Same key as the price job: that one comes first (never at its minutes, the first "too many" ends the run)."""
import argparse, concurrent.futures, json, os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blizzard_prices as B
import worn_enchants as W
W.PER_S, W.CALLS = 12, 12000
import urllib.error, urllib.parse, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); JUNK = re.compile(r'(?<!High )\btest\b|\b(unused|deprecated|nyi|zzold|placeholder|reuseme|debug)\b|^monster -|^\[|^zz|\(old\)|\bPH\b|^OLD\b|\bQA\b|\bDEV\b|^NPC |\bDNT\b|\bTMP\b', re.I)


def ask(tok, path, ns='static-forever-us', **q):
    while W.QUIET[0] <= time.gmtime().tm_min < W.QUIET[1]: time.sleep(5)
    with W.LOCK:
        if W.ENDED: return None
        if W.n_calls >= W.CALLS: W.ENDED.append('all calls used'); return None
        w = max(0, W.t_last + 1 / W.PER_S - time.time()); W.t_last = time.time() + w; W.n_calls += 1
    time.sleep(w)
    u = 'https://us.api.blizzard.com%s?%s' % (path, urllib.parse.urlencode({'namespace': ns, 'locale': 'en_US', **q}))
    for _ in range(3):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'Authorization': 'Bearer ' + tok}), timeout=60))
        except urllib.error.HTTPError as e:
            W.why[e.code] += 1
            if e.code == 429: W.ENDED.insert(0, 'too many calls'); return None
            if e.code < 500: return None
        except Exception as e: W.why[type(e).__name__] += 1
        time.sleep(2)


def builds(tok):
    """the builds the links of worn items name, newest first (nothing about the players is kept)"""
    seen = {}
    for region, g in W.guilds()[:20]:
        r = W.call(tok, region, '/data/wow/guild/%s/roster' % g) or {}
        L = [(m.get('character') or {}) for m in r.get('members') or []]; L = [c['slug'] for c in L if c.get('slug') and (c.get('level') or 0) >= 58]
        for s in L[:6]:
            for it in (W.call(tok, region, '/profile/wow/character/%s/equipment' % s) or {}).get('equipped_items') or []:
                for u in re.findall(r'namespace=(static-[\w.-]+)', json.dumps(it)): seen[u] = seen.get(u, 0) + 1
        if sum(seen.values()) > 200: break
    print('builds in the links', seen)
    names = sorted({re.sub(r'-(us|eu|kr|tw)$', '-us', u) for u in seen}, key=lambda u: [int(x) for x in re.findall(r'\d+', u)], reverse=True)
    return names + ['static-forever-us']


def main(out):
    tok = B.token(); NS = builds(tok); print('asking', NS); os.makedirs(out, exist_ok=True)
    def first(path):
        for ns in NS:
            x = ask(tok, path, ns)
            if x: return x, ns
        return None, None
    want = json.load(open(os.path.join(HERE, 'data/items-ask.json'))); items, icons, by, quests = {}, {}, {}, {}
    def one(i):
        x, ns = first('/data/wow/item/%d' % i)
        if not x: return
        items[i] = x; by[ns] = by.get(ns, 0) + 1; m, _ = first('/data/wow/media/item/%d' % i)
        for a in (m or {}).get('assets') or []:
            if a.get('key') == 'icon': icons[i] = a.get('value')
    def quest(i):
        x, _ = first('/data/wow/quest/%d' % i)
        if x: quests[i] = x
    with concurrent.futures.ThreadPoolExecutor(8) as p: list(p.map(one, want)); list(p.map(quest, json.load(open(os.path.join(HERE, 'data/quests-ask.json')))))
    json.dump({'items': items, 'icons': icons}, open(out + '/items-raw.json', 'w')); json.dump(quests, open(out + '/items-quests.json', 'w'))
    print('items', len(items), 'of', len(want), by, 'icons', len(icons), 'quests', len(quests), 'calls', W.n_calls, dict(W.why), W.ENDED)


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('--out', default='out'); main(a.parse_args().out)
