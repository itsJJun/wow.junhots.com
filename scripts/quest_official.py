#!/usr/bin/env python3
"""Quest pages: name, XP, rewards and classes as Blizzard's own Forever data has them (23 Dec).
- XP: 861 quests showed a stand-in by level (5,227 XP on 671 quests of level 60) because Blizzard's data has none for them. It has
  none because they give none: Classic's data (CMaNGOS) says the same for 623 of the 648 it knows. Then we show none. The few where
  Classic's data has an XP have that one. Level 60 quests pay nine times what the file says: at60().
- Rewards: what Blizzard lists comes first, as given or as a choice; what only QuestieDB or CMaNGOS has stays, because Blizzard's
  list is not always whole (Hurley Blackbreath's two weapons are missing in it).
- Reputation ("rp": [[faction, points]]): Blizzard's list, what you lose included; ("rn") the standing it needs.
- Classes: Blizzard's where we had none. Name: Blizzard's (the address keeps its words).
quest_pages.py calls fix(); on its own it corrects the files that are there, then the item pages' "Quest reward" lists and what
the Items page knows of them: python3 scripts/quest_official.py (needs PROJECT_FILES). Run quest_sides.py after it."""
import collections, csv, glob, gzip, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
OUT = os.path.join(PUB, 'quest/data')
dump = lambda o, p: json.dump(o, open(p, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)


def classic(src):
    """{quest id: (XP in Classic's data, from the money a level 60 gets instead, 6 copper for 10 XP; the items it always gives)}"""
    sql = gzip.open(os.path.join(src, 'farm-finder/src/cdb.sql.gz'), 'rt', encoding='utf-8', errors='replace').read()
    cols = re.findall(r'^\s+`(\w+)`', re.search(r'CREATE TABLE `quest_template` \((.*?)\n\)', sql, re.S).group(1), re.M)
    a, b, out = cols.index('entry'), cols.index('RewMoneyMaxLevel'), {}
    gv = [cols.index('RewItemId%d' % n) for n in range(1, 5)]
    tok = re.compile(r"\(|\)|'(?:[^'\\]|\\.)*'|-?[0-9][0-9.eE+-]*|NULL")
    for m in re.finditer(r'INSERT INTO `quest_template` VALUES (.*?);\n', sql, re.S):
        r = None
        for t in tok.finditer(m.group(1)):
            s = t.group(0)
            if s == '(': r = []
            elif s == ')': out[int(r[a])] = (round(int(r[b]) / .6), {int(r[g]) for g in gv}); r = None
            elif r is not None: r.append(s)
    return out


LADDER = list(csv.reader(open(os.path.join(REPO, 'scripts/data/quest-xp.csv'), encoding='utf-8')))[1:]   # the game's QuestXP table (wago.tools), level 50 to 75
def as_game(v): return round(v / 5) * 5 if v <= 100 else round(v / 10) * 10 if v <= 500 else round(v / 25) * 25 if v <= 1000 else round(v / 50) * 50


def at60(xp):
    """A quest of level 60 pays nine times what Blizzard's file says (23 Dec): 725 there is the game table's 6,600 for level 60, as Classic
    has it and as Jun got it (A Reliquary of Purity). Below 60 file and game agree. The table's own number where one fits, else xp x 9."""
    for lv in sorted(LADDER, key=lambda r: abs(int(r[0]) - 60)):
        for times in (1, 2):   # Forever's dungeon quests pay double
            for v in lv[1:]:
                if int(v) and as_game(int(v) * times / 9) == xp: return as_game(int(v) * times)
    return as_game(xp * 9)


def fix(recs, BS, card, cl0):
    """recs {id: page record}; BS Blizzard's quests; card(item id) -> our item card without the count; cl0 classic().
    Returns {id: [what changed]}."""
    ch = {}
    def say(q, t): ch.setdefault(q, []).append(t)
    for q, r in recs.items():
        bs = BS.get(str(q))
        if not bs: continue
        rq, rw = bs.get('requirements') or {}, bs.get('rewards') or {}
        t = re.sub(r'\s+', ' ', bs.get('title') or '').strip()
        if t and t != r['n']: say(q, 'name'); r['n'] = t
        cl = [c['name'] for c in rq.get('classes') or []]
        if cl and not r.get('c'): say(q, 'classes'); r['c'] = cl
        xp, c0 = rw.get('experience') or 0, cl0.get(q, (0,))[0]
        if xp and (r['lv'] or 0) >= 60 and abs(c0 - xp) > 5: xp = at60(xp)
        elif not xp and c0: xp = c0
        if xp != (r.get('xp') or 0): say(q, 'xp %s -> %s' % (r.get('xp'), xp)); r['xp'] = xp
        rp = [[x['reward']['name'], x['value']] for x in rw.get('reputations') or [] if x.get('value') and (x.get('reward') or {}).get('name')]
        rn = [[x['faction']['name'], x['min_reputation']] for x in rq.get('reputations') or [] if x.get('min_reputation') is not None and (x.get('faction') or {}).get('name')]
        for k, l in (('rp', rp), ('rn', rn)):
            if l != (r.get(k) or []):
                say(q, 'reputation')
                if l: r[k] = l
                else: r.pop(k, None)
        ids = lambda k: list(dict.fromkeys(i['item']['id'] for i in (rw.get('items') or {}).get(k) or [] if i.get('item')))
        bg, bc = ids('items'), ids('choice_of')
        if not bg and not bc: continue
        have = {c[0]: c for c in (r.get('rg') or []) + (r.get('rc') or [])}
        og, oc = ([c[0] for c in r.get(k) or [] if c[0] not in bg and c[0] not in bc] for k in ('rg', 'rc'))   # only ours
        if bc:   # Blizzard has a choice: what we called a gift belongs to it, unless Classic always gives it
            always = cl0.get(q, (0, set()))[1]
            oc += [i for i in og if i not in always]; og = [i for i in og if i in always]
        if len(bc) == 1 and not oc: bg, bc = bg + bc, []   # one to choose from is a gift
        g, c = bg + og, bc + oc
        for k, l in (('rg', g), ('rc', c)):
            new = [have.get(i) or card(i) + [1] for i in l]
            if {x[0] for x in new} != {x[0] for x in r.get(k) or []}:
                say(q, '%s %s -> %s' % (k, [x[1] for x in r.get(k) or []], [x[1] for x in new]))
                if new: r[k] = new
                else: r.pop(k, None)
    return ch


def names(recs):
    """the links between quests carry names too"""
    for r in recs.values():
        for k in ('pa', 'po', 'nx', 'pv'):
            for p in r.get(k) or []:
                if p[0] in recs: p[1] = recs[p[0]]['n']
        for o in r.get('o') or []:
            for p in o.get('fq') or []:
                if p[0] in recs: p[1] = recs[p[0]]['n']


def item_pages(recs):
    """Quest reward and quest names on the item pages, and the Items page's "from a quest" bit (as db_pages.py makes them)"""
    rew = collections.defaultdict(list)
    for q in sorted(recs, key=lambda q: (q % 100, q)):
        r = recs[q]
        for kind, key in (('g', 'rg'), ('c', 'rc')):
            for x in r.get(key) or []: rew[x[0]].append([q, r['n'], r['sl'], r['lv'], kind, r.get('f') or '', round(r['rt'][0]) if r.get('rt') else 0])
    ip = os.path.join(PUB, 'item/data/index.json'); idx = json.load(open(ip, encoding='utf-8')); n = new = 0
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9]*.json'))):
        d = json.load(open(f, encoding='utf-8')); was = json.dumps(d)
        for i, x in d.items():
            want = rew.get(int(i), []); src = x.get('src') or {}
            if {tuple(e) for e in src.get('q') or []} != {tuple(e) for e in want}:
                if want:
                    if not src: new += 1
                    x.setdefault('src', {})['q'] = want
                else:
                    src.pop('q', None)
                    if not src: x.pop('src', None)
                rt = sorted((e for e in want if e[6]), key=lambda e: e[6])
                if rt: x['rt'] = rt[0][:3] + [rt[0][6]]
                else: x.pop('rt', None)
                n += 1
            for e in (x.get('use') or {}).get('q') or []:
                if e[0] in recs: e[1] = recs[e[0]]['n']
            row = idx['i'].get(i)
            if row: row[8] = row[8] & ~2 | (2 if {'q', 'gq'} & set(x.get('src') or {}) else 0)
        if json.dumps(d) != was: dump(d, f)
    dump(idx, ip)
    print('%d item pages with other quest rewards, %d of them had no source' % (n, new))


def recipe_pages():
    """a pattern a quest gives: the recipe's page says so too (then run recipe_source.py for the other pages)"""
    q, n = {}, 0
    for f in glob.glob(os.path.join(PUB, 'item/data/i[0-9]*.json')):
        for i, x in json.load(open(f, encoding='utf-8')).items():
            if (x.get('src') or {}).get('q'): q[int(i)] = x['src']['q']
    for f in sorted(glob.glob(os.path.join(PUB, 'recipe/data/r[0-9]*.json'))):
        d = json.load(open(f, encoding='utf-8')); c = 0
        for r in d.values():
            h = r.get('how') or {}
            if h.get('it') and h.get('t') == 'item' and (h.get('q') or []) != q.get(h['it'][0], []):
                c += 1
                if q.get(h['it'][0]): h['q'] = q[h['it'][0]]
                else: h.pop('q', None)
        if c: dump(d, f); n += c
    print('%d recipe pages with another quest' % n)


def main():
    src = os.environ.get('PROJECT_FILES', '/mnt/project-files')
    rd = lambda *p: json.load(open(os.path.join(*p), encoding='utf-8'))
    BS = json.load(gzip.open(sorted(glob.glob(os.path.join(src, 'blizzard-static/static-*.json.gz')))[-1]))['quests']
    gear, idx = rd(PUB, 'data/items.json')['i'], rd(PUB, 'item/data/index.json')['i']
    def card(i):   # as quest_pages.item_card
        x = gear.get(str(i))
        if x: return [i, x[0], x[1], x[2], x[3], x[4], x[6], x[7]]
        y = idx.get(str(i)) or ['Item %d' % i, 1, '']
        return [i, y[0], y[1], y[2], '', '', [], '']
    files = {f: rd(f) for f in sorted(glob.glob(OUT + '/q[0-9]*.json'))}
    was = {f: json.dumps(d) for f, d in files.items()}
    recs = {int(k): v for d in files.values() for k, v in d.items()}
    ch = fix(recs, BS, card, classic(src))
    k = collections.Counter(t.split(' ')[0] for l in ch.values() for t in l)
    print('%d quests changed: %s' % (len(ch), dict(k)))
    if '-v' in sys.argv:
        for q, l in sorted(ch.items()): print(q, recs[q]['n'], '|', '; '.join(l))
    if ch:
        import quest_chain, quest_mine, quest_pages
        names(recs); quest_chain.add_chains(recs)
        qi = rd(OUT, 'index.json')
        for q in ch: qi['q'][str(q)] = quest_pages.index_row(recs[q], qi['q'][str(q)][2])
        for f, d in files.items():
            if d != json.loads(was[f]): dump(d, f)
        dump(qi, os.path.join(OUT, 'index.json'))
        quest_mine.write_mine(recs)
    item_pages(recs)
    recipe_pages()
    import quest_items; print(len(quest_items.main(True)), 'quest items put right')


if __name__ == '__main__':
    main()
