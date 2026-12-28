#!/usr/bin/env python3
"""Item and recipe pages: rows of "Dropped by", "Skinned from" and "Found in" that said nothing or something odd (23 Dec: Blue Voodoo Feather
"Hukku, Elite 9999, no place" three times; "Alliance Strongbox" without a place on 550 pages).

  python3 scripts/source_tidy.py [--check]                    # on the committed files; db_pages.py calls main(True) on a rebuild
  python3 scripts/source_tidy.py --table <cdb.sql.gz> <folder with UiMapAssignment.csv, UiMap.csv, Map.csv> <qdb.json>   # scripts/data/places.json

- level 9999 is the quest data's word for "not known" (the game shows a skull): no level. Quests too (what to kill or collect).
- a place for monsters and chests the quest data has none for, from where Classic (CMaNGOS) puts them: the dungeon, or outdoors the zone of the
  nearest place that is known. places.json = {"n": {monster: zone}, "o": {chest: zone}, "x": [chests that stand nowhere]}
- the nine new Forever dungeons: a monster stands in the one whose own drops it has (two or more that no other dungeon has, or it is one of its
  bosses): "f" in places.json, made by --dungeons from public/dungeons/data/dungeons.json and the item pages. Checked on 23 Dec: every such monster
  whose place was known already stood there or in the zone around it. The older dungeons are left alone (their drops are shared too much)
- a chance of 0 is none: Classic's list of that boss adds up to 100% without it, so "<0.1%" was wrong (Band of Unnatural Forces, Mind Quickening Gem)
- LEVELS: a level range the quest data has wrong (Rabid Longtooth "8-48": Classic has it at 47-48), on every list that shows it
- a monster with no place goes when one with the same name has a place; a Classic chest that stands nowhere goes when anything else is left
- a recipe page names the same sources as the page of its recipe item (recipe_source.py `from_item`)"""
import collections, glob, gzip, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(REPO, 'scripts')); import recipe_source
PUB = os.path.join(REPO, 'public'); DATA = os.path.join(REPO, 'scripts/data/places.json')
# summoned or put there by a script (a quest, a lure, a boss that dies), so Classic's table has no spot for them: they are real
ONE_OF = {1837: 33}   # Classic's table says 100% for each of these 33 (Scarlet Judge); it is one of them
DEV = re.compile(r'\bDNT\b|^TEST\b|\bTEST NPC\b')   # the makers' own test monsters ("[DNT] TEST NPC", "TEST WOLF (ALPHA FIRST)"): nobody meets them
LEVELS = {5288: (47, 48)}   # checked by hand against wowclassicdb.com
SCRIPTED = {181083, 177681, 181068, 181069, 180346, 179832, 180671, 103574, 35591}


def shards(kind): return sorted(glob.glob(os.path.join(PUB, kind + '/data/' + kind[0] + '[0-9][0-9].json')))


def table(sqlgz, ui, qdb):
    import csv
    sys.path.insert(0, os.path.join(REPO, 'scripts')); import db_cdb
    rd = lambda n: list(csv.DictReader(open(os.path.join(ui, n + '.csv'), encoding='utf-8')))
    names = {r['ID']: r for r in rd('UiMap')}; maps = {int(r['ID']): r['MapName_lang'] for r in rd('Map')}
    box = {int(r['AreaID']): (int(r['MapID']), *(float(r['Region_%d' % k]) for k in (0, 1, 3, 4)), names[r['UiMapID']]['Name_lang'])
           for r in rd('UiMapAssignment') if names.get(r['UiMapID'], {}).get('Type') == '3' and r['AreaID'] != '0'}
    Q = json.load(open(qdb, encoding='utf-8')); known = collections.defaultdict(list)   # every known spot, in the world's own yards
    for k, f in (('Npc', '7'), ('Object', '4')):
        for q in Q[k].values():
            z = q.get(f) or {}
            for a, pts in (z.items() if isinstance(z, dict) else ((str(j + 1), v) for j, v in enumerate(z) if v)):
                b = box.get(int(a))
                if b:
                    for p in pts or []:
                        if p and p[0] >= 0: known[b[0]].append((b[3] - p[1] / 100 * (b[3] - b[1]), b[4] - p[0] / 100 * (b[4] - b[2]), b[5]))
    def zone(mp, x, y):
        if mp not in (0, 1): return maps.get(mp, '')
        if mp == 0 and -7900 < x < -7150 and -1350 < y < -850: return 'Blackrock Mountain'   # inside it, between two zones
        near = sorted(((a - x) ** 2 + (b - y) ** 2, z) for a, b, z in known[mp] if abs(a - x) < 250 and abs(b - y) < 250)[:5]
        c = collections.Counter(z for d, z in near).most_common(1)
        return c[0][0] if c and c[0][1] >= 4 else ''
    sql = gzip.open(sqlgz, 'rt', encoding='utf-8', errors='replace').read(); out, many = {}, collections.defaultdict(set)
    name = {'n': {}, 'o': dict(db_cdb._tables(sql, 'gameobject_template', ['entry', 'name']))}
    grp, spot = collections.defaultdict(set), collections.defaultdict(set)
    ty = dict(db_cdb._tables(sql, 'spawn_group', ['Id', 'Type']))
    for g, e in db_cdb._tables(sql, 'spawn_group_entry', ['Id', 'Entry']): grp[ty[g], e].add(g)
    for g, s in db_cdb._tables(sql, 'spawn_group_spawn', ['Id', 'Guid']): spot[g].add(s)
    for key, tab, t in (('n', 'creature', 0), ('o', 'gameobject', 1)):
        at = {r[0]: r[1:] for r in db_cdb._tables(sql, tab, ['guid', 'id', 'map', 'position_x', 'position_y'])}; who = collections.defaultdict(set)
        for g, r in at.items():
            if r[0]: who[r[0]].add(g)
        for g, e in db_cdb._tables(sql, tab + '_spawn_entry', ['guid', 'entry']): who[e].add(g)
        for (t2, e), gs in grp.items():
            if t2 == t: who[e] |= {s for g in gs for s in spot[g] if s in at and not at[s][0]}
        rows = {r[0] for f in shards('item') for x in json.load(open(f, encoding='utf-8')).values()
                for k in (('d', 'sk') if key == 'n' else ('o',)) for r in (x.get('src') or {}).get(k) or [] if not r[4 if key == 'n' else 2]}
        out[key] = {}
        for e in sorted(rows):
            c = collections.Counter(zone(*at[g][1:]) for g in who.get(e, ()) if g in at); c.pop('', None)
            if c: out[key][e] = c.most_common(1)[0][0]; many[key, name[key].get(e)] |= set(c)
        if key == 'o':
            for e in out['o']:   # (a school of fish swims off many coasts, under a number for each)
                if len(many['o', name['o'].get(e)]) > 1: out['o'][e] = 'Several zones'
            cl = {r[0] for r in db_cdb._tables(sql, 'gameobject_template', ['entry'])}
            out['x'] = [e for e in sorted(rows) if e in cl and not who.get(e) and e not in SCRIPTED]
    return out


def new_dungeons():
    D = json.load(open(os.path.join(PUB, 'dungeons/data/dungeons.json'), encoding='utf-8'))['d']; own, boss = collections.defaultdict(set), {}
    for d in D:
        for b in d['b']:
            for l in b['l']: own[l[0]].add(d['n'])
            for i in b.get('id') or []: boss[i] = d['n']
    new = {d['n'] for d in D if d.get('ov')}; mon = collections.defaultdict(collections.Counter); out = {}
    for f in shards('item'):
        for k, x in json.load(open(f, encoding='utf-8')).items():
            for r in (x.get('src') or {}).get('d') or []:
                o = own.get(int(k), ()); mon[r[0]][next(iter(o)) if len(o) == 1 else ''] += 1
    for e, c in mon.items():
        c = [(n, v) for v, n in c.items() if v]; d = boss.get(e) or (c[0][1] if len(c) == 1 and c[0][0] > 1 else '')
        if d in new: out[e] = d
    return dict(sorted(out.items()))


def tidy(s, P):
    """the rows of one item (src) or recipe (how): True when something changed"""
    was = json.dumps(s)
    for k, n in (('d', 'dn'), ('sk', 'skn')):
        if not s.get(k): continue
        for r in s[k]:
            if r[2] == '9999': r[2] = ''
            if r[0] in LEVELS: r[2] = '%d-%d' % LEVELS[r[0]]
            if r[7] == 0: r[7] = None
            if k == 'd' and r[7] == 100 and r[0] in ONE_OF: r[7] = round(100 / ONE_OF[r[0]], 2)
            if not r[4]: r[4] = P['n'].get(str(r[0]), '')
            if str(r[0]) in P['f']: r[4] = P['f'][str(r[0])]
        there = {r[1] for r in s[k] if r[4]}; left = []; seen = set()   # (one monster under two numbers, same level, place and chance: one row)
        for r in s[k]:
            same = json.dumps(r[1:])
            if (r[4] or r[1] not in there) and not DEV.search(r[1]) and same not in seen: left.append(r); seen.add(same)
        if len(left) < len(s[k]): s[n] = max(len(left), s.get(n, len(s[k])) - len(s[k]) + len(left)); s[k] = left
    if s.get('o'):
        for r in s['o']:
            if r[1] == 'Fishing Bobber': r[1] = 'Water, while you fish'
            if r[3] == 0: r[3] = None
            if not r[2]: r[2] = P['o'].get(str(r[0]), '')
        wide = {(r[1], r[3]) for r in s['o'] if r[2] == 'Several zones'}
        left = [r for r in s['o'] if (r[2] or r[0] not in P['x']) and (r[2] == 'Several zones' or (r[1], r[3]) not in wide)]
        if len(left) < len(s['o']) and (left or any(k in s for k in ('v', 'd', 'dn', 'q', 'b', 'c', 'ct', 'sk', 'wd'))):
            on = s.get('on', len(s['o'])) - len(s['o']) + len(left)
            if left: s['o'], s['on'] = left, on
            else: del s['o']; s.pop('on', None)
    return json.dumps(s) != was


def main(write):
    P = json.load(open(DATA, encoding='utf-8')); bad = []; src = {}
    def save(f, d):
        if write: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    for kind, key in (('item', 'src'), ('recipe', 'how')):
        ip = os.path.join(PUB, kind, 'data/index.json'); idx = json.load(open(ip, encoding='utf-8')); m = 0
        for f in shards(kind):
            d = json.load(open(f, encoding='utf-8')); n = [i for i, x in d.items() if x.get(key) and tidy(x[key], P)]
            if kind == 'item': src.update((int(i), x['src']) for i, x in d.items() if x.get('src'))
            else: n += [i for i, x in d.items() if (x.get('how') or {}).get('it') and x['how']['it'][0] in src and recipe_source.from_item(x['how'], src[x['how']['it'][0]]) and i not in n]
            if n: bad += n; save(f, d)
            for i, x in d.items() if kind == 'item' else ():   # the list's "found in a chest" mark
                r = idx['i'].get(i)
                if r and r[8] & 64 and not {'o', 'f', 'cj', 'st', 'bg', 'tk', 'up', 'dc', 'se', 'qh'} & set(x.get('src') or {}): r[8] -= 64; m += 1; bad.append('index ' + i)
        if m: save(ip, idx)
    for f in shards('quest'):
        d = json.load(open(f, encoding='utf-8')); n = 0
        for i, q in d.items():
            for o in q.get('o') or []:
                for r in o.get('src') or []:
                    if r.get('lv') == '9999': r['lv'] = ''; n += 1; bad.append('quest ' + i)
        if n: save(f, d)
    for f, top, lo in (('farm-finder/data/mobs.json', 'm', 2), ('hunter-pets/data/pets.json', 'b', 2), ('data/npcs-mobs.json', 'n', None)):
        f = os.path.join(PUB, f); d = json.load(open(f, encoding='utf-8')); n = 0; L = d[top]
        for r in ([[int(k), v] for k, v in L.items() if int(k) in LEVELS] if lo is None else L):
            if r[0] not in LEVELS: continue
            a, b = LEVELS[r[0]]
            if lo is None:
                if r[1][5] != '%d-%d' % (a, b): r[1][5] = '%d-%d' % (a, b); n += 1
            elif r[lo:lo + 2] != [a, b]: r[lo:lo + 2] = [a, b]; n += 1
        if n: save(f, d); bad.append('level in ' + os.path.basename(f))
    new = {str(k): v for k, v in new_dungeons().items()}
    if new != P['f']: bad += ['a monster of a new dungeon: run --dungeons (%s)' % ', '.join(sorted(k for k in new.keys() | P['f'].keys() if new.get(k) != P['f'].get(k))[:5])]
    print('%d pages with a row to tidy%s' % (len(bad), '' if write else ' ' + ', '.join(bad[:8]) if bad else ''))
    return not bad


if __name__ == '__main__':
    if '--table' in sys.argv:
        a = sys.argv[sys.argv.index('--table') + 1:]; t = table(*a[:3]); json.dump(t, open(DATA, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print({k: len(v) for k, v in t.items()}, 'now run --dungeons')
    elif '--dungeons' in sys.argv:
        t = json.load(open(DATA, encoding='utf-8')); t['f'] = new_dungeons(); json.dump(t, open(DATA, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print(collections.Counter(t['f'].values()))
    elif '--check' in sys.argv: sys.exit(0 if main(False) else 1)
    else: main(True)
