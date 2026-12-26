#!/usr/bin/env python3
"""Blizzard's own words about items the site has no page for yet, and what quests give (24 to 26 Dec).

People wear some 268 things no game file describes. Blizzard's item pages answer from an old build (1.60.1_70399) and know 3 of them, but the
equipment page of whoever wears one has the whole tooltip. So this looks at people of level 60 until each item of scripts/data/items-ask.json that has no page
was seen once. Only the item is kept, never who wears it. scripts/data/quests-ask.json (an empty list skips it): what quests give, from that same old build.

  python3 scripts/item_answers.py --out out      out/items-worn.json {id: answer}, out/items-quests.json {id: answer}
Same key as the price job: that one comes first (never at its minutes, the first "too many" ends the run). Not beside the weekly count (worn_enchants.py)."""
import argparse, collections, concurrent.futures, json, os, random, re, sys, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blizzard_prices as B
import worn_enchants as W
import urllib.error, urllib.parse, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); QUESTS = json.load(open(os.path.join(HERE, 'data/quests-ask.json')))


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


def worn(tok, out, want):
    """{id: what Blizzard says about the item}, read off people of level 60 who wear it (worn_enchants.facts: the item only, never who). Eight of each
    guild first, then everybody of the guilds where something was found: a raid's things sit together."""
    got, lock, new = {}, threading.Lock(), lambda x: (x.get('durability') or {}).get('value') or 0
    def person(a):
        g, region, s = a
        if len(got) == len(want): return
        try: r = W.call(tok, region, '/profile/wow/character/%s/equipment' % s) or {}
        except W.Stop: return
        for it in r.get('equipped_items') or []:
            i = (it.get('item') or {}).get('id')
            if i not in want: continue
            with lock:
                hits[g] += i not in got
                if i not in got or new(it) > new(got[i]): got[i] = W.facts(it)
    guilds, people, hits = W.guilds(), {}, collections.Counter()
    def roster(g):
        try: r = W.call(tok, g[0], '/data/wow/guild/%s/roster' % g[1]) or {}
        except W.Stop: return
        L = [m.get('character') or {} for m in r.get('members') or []]; people[g] = [(g, g[0], c['slug']) for c in L if c.get('slug') and (c.get('level') or 0) == 60]
    with concurrent.futures.ThreadPoolExecutor(8) as p:
        list(p.map(roster, guilds))
        for L in people.values(): random.shuffle(L)
        list(p.map(person, [x for L in people.values() for x in L[:8]])); print('after eight of each of %d guilds:' % len(people), len(got), 'of', len(want), flush=True)
        for n in range(8, 400, 40):   # the guilds with most finds go on; 40 more of each at a time
            top = [g for g, _ in hits.most_common(25)]; list(p.map(person, [x for g in top for x in people[g][n:n + 40]])); print('and on', n, len(got), 'calls', W.n_calls, flush=True)
            if len(got) == len(want) or W.ENDED: break
    json.dump(got, open(out + '/items-worn.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('worn', len(got), 'of', len(want), 'calls', W.n_calls, dict(W.why), W.ENDED, 'not found', sorted(want - set(got)))


def main(out):
    tok = B.token(); os.makedirs(out, exist_ok=True); W.PER_S, W.CALLS = 8, 9000
    known = set(json.load(open(os.path.join(HERE, '../public/item/data/index.json')))['i']); want = {i for i in json.load(open(W.ASK)) if str(i) not in known}
    worn(tok, out, want)
    if not QUESTS: return
    NS, quests = builds(tok), {}; print('asking', NS)
    def quest(i):
        for ns in NS:
            x = ask(tok, '/data/wow/quest/%d' % i, ns)
            if x: quests[i] = x; return
    with concurrent.futures.ThreadPoolExecutor(8) as p: list(p.map(quest, QUESTS))
    json.dump(quests, open(out + '/items-quests.json', 'w')); print('quests', len(quests), 'of', len(QUESTS), 'calls', W.n_calls, dict(W.why), W.ENDED)


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('--out', default='out'); main(a.parse_args().out)
