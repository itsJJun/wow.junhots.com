#!/usr/bin/env python3
"""Where a class spell comes from when no trainer sells it (23 Dec: 133 rows of /class-spells/ had an empty cost).

  public/class-spells/data/<class>.json  "w": {spell id: ["t"]                               a talent
                                              | ["b", item id, item name, item slug]         a book
                                              | ["q", [[quest name, side, quest id, slug]]]} a quest; id 0: more than one of
                                                                                              that name (one per race or city)
Talents: the site's own Talent planner data (Forever's game files). Books and quests: CMaNGOS classic-db (what the item or
the quest's reward teaches), only those that are in Forever's item and quest lists. Spells none of these know are ["?"]:
the page says "We have not found where to learn this yet".
Run after class_spells.py: python3 scripts/spell_source.py   (needs the project files; CI does not run it)
"""
import collections, csv, glob, gzip, json, os, re

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SQL = os.path.join(os.environ.get('WF_SRC', '/mnt/project-files'), 'farm-finder/src/cdb.sql.gz')


def tables(names):
    """{table: rows as dicts} out of the SQL dump, one pass"""
    out, cols, on = {n: [] for n in names}, {}, None
    for l in gzip.open(SQL, 'rt', encoding='utf-8', errors='replace'):
        m = re.match(r'CREATE TABLE `(\w+)`', l)
        if m: on = m[1] if m[1] in out else None; cols.setdefault(on, []); continue
        if on:
            m = re.match(r'\s+`(\w+)`', l)
            if m: cols[on].append(m[1])
            elif l.startswith(')'): on = None
        m = re.match(r'INSERT INTO `(\w+)` VALUES', l)
        if m and m[1] in out: out[m[1]] += [dict(zip(cols[m[1]], r)) for r in rows(l, m.end())]
    return out


def rows(l, k):
    cur, buf, q, d, n = [], '', False, False, len(l)
    while k < n:
        c = l[k]
        if q:
            if c == '\\': buf += l[k + 1]; k += 1
            elif c == "'": q = False
            else: buf += c
        elif c == "'": q = True
        elif c == '(': d, cur, buf = True, [], ''
        elif c in ',)' and d:
            cur.append(buf); buf = ''
            if c == ')': d = False; yield cur
        elif d: buf += c
        k += 1


# Taught by a quest that Classic doesn't have or that hands the spell over at its start (24 Dec), read from Forever's own quest list and spells: 1309050
# teaches Cat Form, Claw, Prowl and Rip together, 366815 Summon Incubus ("summon and subdue an incubus"), and each priest spell has a quest of its
# name whose giver keeps silent and pays nothing: the one that teaches it (the others of that name only send you there).
CAT, MOON = ['98397', '98362'], ['5921', '5922']
QUESTS = {768: CAT, 1082: CAT, 5215: CAT, 1079: CAT, 18960: MOON, 713: ['65603', '65597', '65604'], 1277455: ['94817'], 1277370: ['94773'], 1277331: ['5641'], 1277462: ['94818'], 1277324: ['5679'], 28377: ['5680']}


def main():
    start = {int(r['Spell']) for r in csv.DictReader(open(os.path.join(os.environ.get('WF_SRC', '/mnt/project-files'), 'website/spells/wowf/SkillLineAbility.csv'), encoding='utf-8')) if r['AcquireMethod'] == '2'}   # (what a new character has)
    data = {f: json.load(open(f, encoding='utf-8')) for f in sorted(glob.glob(PUB + '/class-spells/data/*.json')) if not re.search(r'(index|macros)\.json$', f)}
    J = lambda p: json.load(open(os.path.join(PUB, p), encoding='utf-8'))
    quests, items, tal = J('quest/data/index.json')['q'], J('item/data/index.json')['i'], J('data/talent-spells.json')
    names = set(tal.values())
    T = tables(['quest_template', 'spell_template', 'item_template'])
    learn = {}
    for r in T['spell_template']:   # effect 36: learn a spell
        l = [int(r['EffectTriggerSpell%d' % n]) for n in (1, 2, 3) if r['Effect%d' % n] == '36']
        if l: learn[int(r['Id'])] = l
    byq, byb = collections.defaultdict(dict), {}
    for r in T['quest_template']:
        if r['entry'] not in quests: continue
        for c in ('RewSpell', 'RewSpellCast'):
            v = int(r[c] or 0)
            for x in [v] + learn.get(v, []): byq[x][r['entry']] = 1
    for x, l in QUESTS.items():
        for q in l:
            if q in quests: byq[x][q] = 1
    for r in sorted(T['item_template'], key=lambda r: int(r['entry'])):
        i = items.get(r['entry'])
        if not i or not i[8] or i[5] != 9: continue   # (a book the site knows; [8]: it has a source)
        for n in range(1, 6):
            for x in learn.get(int(r['spellid_%d' % n] or 0), []): byb.setdefault(x, ['b', int(r['entry']), i[0], i[9]])
    n = collections.Counter()
    for f, d in data.items():
        w = {}
        for s in d['s']:
            for k, r in enumerate(s[4]):
                if r[2] is not None or r[0] in start: continue
                x, v = r[0], None
                if byq.get(x):
                    g = collections.OrderedDict()
                    for q in sorted(byq[x], key=int): g.setdefault((quests[q][0], quests[q][3]), []).append(q)
                    v = ['q', [[a[0], a[1], int(q[0]) if len(q) == 1 else 0, quests[q[0]][4]] for a, q in g.items()]]
                elif x in byb: v = byb[x]
                elif k == 0 and (str(x) in tal or s[0] in names): v = ['t']
                n[v[0] if v else 'not known'] += 1
                w[str(x)] = v or ['?']
                if not v: print('not known:', os.path.basename(f)[:-5], s[0], 'rank', k + 1, 'level', r[1], x)
        d['w'] = w
        json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print(dict(n))


if __name__ == '__main__':
    main()
