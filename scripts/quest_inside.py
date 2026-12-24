"""Steps inside a dungeon or raid, on quests that are no dungeon quest themselves (23 Dec): "Just Compensation" said "All in Orgrimmar", but
the Belt of Valor drops in Stratholme and Blackrock Spire. 446 quests never named the place.

  python3 scripts/quest_inside.py [--check]    # after quest_pages.py, quest_drops.py: public/quest/data/q*.json, the step's "dg"

A step's spots carry the area of an instance ([0, [], area]). dg = {n: name, m: [other instances], and the door: ent, ez, pin, fly as on a dungeon quest}.
More than one instance: the one most other steps of the quest need comes first, then the one with the best chance (item pages know a monster's place); a
boss of a dungeon in parts gives the part (db.js WING).
Stratholme, Blackrock Spire, Scarlet Monastery and Dire Maul (24 Dec): never the plain name, always the part, and so its own door. data/dungeon-parts.json knows
which part a monster, a person or a thing stands in. In more than one part: the one with the most to find (chance x how many stand there), or the one another step
of the quest needs; a part with at least a third as much is named as well ("or")."""
import glob, json, os, re, sys
from quest_chain import zone
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
AREA = {2017: 'Stratholme', 1583: 'Blackrock Spire', 1584: 'Blackrock Depths', 1585: 'Blackrock Depths', 2057: 'Scholomance', 2100: 'Maraudon', 721: 'Gnomeregan', 796: 'Scarlet Monastery', 1337: 'Uldaman',
        1477: 'Sunken Temple', 491: 'Razorfen Kraul', 722: 'Razorfen Downs', 1176: "Zul'Farrak", 209: 'Shadowfang Keep', 719: 'Blackfathom Deeps', 1581: 'The Deadmines', 718: 'Wailing Caverns', 717: 'The Stockade',
        2437: 'Ragefire Chasm', 16611: 'Ruins of Lordaeron', 16732: 'Excavation Site: Wetlands', 16919: 'Hall of Thanes', 16544: 'City of Dalaran', 2557: 'Dire Maul',
        10026: 'Dire Maul: East', 10027: 'Dire Maul: East', 10022: 'Dire Maul: North', 10023: 'Dire Maul: West', 10024: 'Dire Maul: West', 10025: 'Dire Maul: West',   # (Questie's own numbers for the three parts)
        1977: "Zul'Gurub", 3428: "Ahn'Qiraj", 3429: "Ruins of Ahn'Qiraj", 3456: 'Naxxramas', 2677: 'Blackwing Lair', 2717: 'Molten Core', 2159: "Onyxia's Lair", 3358: 'Arathi Basin', 3277: 'Warsong Gulch', 2597: 'Alterac Valley'}
DOOR = {'Stratholme': 'Stratholme: Living', 'Blackrock Spire': 'Lower Blackrock Spire', 'Scarlet Monastery': 'Scarlet Monastery: Cathedral', 'Dire Maul': 'Dire Maul: East'}
ALIAS = {"The Temple of Atal'Hakkar": 'Sunken Temple', 'The Hall of Thanes': 'Hall of Thanes'}
rd = lambda p: json.load(open(p, encoding='utf-8'))
group = lambda n: 'Blackrock Spire' if n.endswith('Blackrock Spire') else n.split(':')[0] if n.split(':')[0] in DOOR else n


def main(write):
    files = sorted(glob.glob(os.path.join(PUB, 'quest/data/q[0-9][0-9].json'))); D = {f: rd(f) for f in files}
    door, home = {}, {}
    who = rd(os.path.join(REPO, 'scripts/data/quest-people.json'))   # where a person without a spot on a map stands; the quest's zone stood there instead (Bodley "in Ironforge", Lokhtos "in Molten Core")
    for d in D.values():
        for r in d.values():
            if (r.get('dn') or {}).get('ent'): door.setdefault(r['dn']['n'], {k: r['dn'][k] for k in ('ent', 'ez', 'pin', 'fly') if r['dn'].get(k)})
    for f in glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json')):
        for x in rd(f).values():
            for s in (x.get('src') or {}).get('d') or []:
                if s[4]: home[s[0]] = ALIAS.get(s[4], s[4])
    wing = json.loads(re.search(r'var WING = (\{.*?\})', open(os.path.join(PUB, 'assets/db.js'), encoding='utf-8').read()).group(1))
    part = {i: n for n, l in wing.items() for i in l}
    def inside(o):   # the instances of a step, the one with the best chance first; [] when it is done outside
        sp = o.get('sp') or []; mob = [s for s in o.get('src') or [] if not s.get('o') and s.get('id')]
        where = [part.get(s['id']) or home.get(s['id']) for s in mob]
        if o.get('nk') and not sp or sum(len(s[1]) for s in sp if s[0]) > 4 or not sp and not mob: return []
        if any(s[0] for s in sp) or not sp:   # (one or two spots outside, but the best monsters stand inside: Shadowcraft Bracers)
            if not where or where[0] not in HERE: return []
        l = [a for a in where if a in HERE] + [AREA[s[2]] for s in sp if len(s) > 2 and not s[0] and s[2] in AREA]
        out = []
        for a in l:
            if group(a) not in map(group, out): out.append(a)
        return out
    PARTS = rd(os.path.join(REPO, 'scripts/data/dungeon-parts.json')); NAME = {'Captain Kromcrush': 14325, 'Flame of Blackrock Spire': 181347, 'Flame of Stratholme': 181348, 'Flame of Dire Maul': 181346}   # (no number in the quest's data)
    def parts(k, i): return PARTS['o' if k else 'n'].get(str(i)) or {}
    def in_parts(o):   # {part: how much of it is there}
        n = {}
        for s in o.get('src') or []:
            for a, c in parts(s.get('o'), s.get('id')).items(): n[a] = n.get(a, 0) + c * (s.get('p') or 100)
        return n or parts(1, NAME.get(o['n']))
    # dungeon quests whose step has no spot in our data: Blizzard's own list files each under its dungeon (type Dungeon, 80411 by its text), and they said "Outside the dungeon" (The Twin Bears: "inside Blackmaw Hold")
    INNER = {92066, 92343, 92344, 93404, 95775, 95787, 96776, 95789, 95790, 95925, 95928, 97049, 4735, 96332, 96337, 96381, 2278, 2200, 3447, 3373, 3528, 5722, 96800, 80411, 79963}
    TASK = {95262: 'Alcaz Prison', 95454: 'Alcaz Prison', 94969: "Krol'dok Stronghold", 95056: "Krol'dok Stronghold"}   # (their own words or name say it; the Dungeons page doesn't list them)
    HERE = set(AREA.values()) | set(part.values()) | set(door)
    bad, dirty = [], set()
    for f, d in D.items():
        n = len(bad)
        for r in d.values():
            P = [in_parts(o) for o in r.get('o') or []]; sure = {group(a): a for n in P if len(n) == 1 for a in n}   # (a step that can only be done in one part)
            I = [inside(o) for o in r.get('o') or []]; own = r['dn']['n'] if r.get('dn') else None
            for k, o in enumerate(r.get('o') or []):
                names, dg = I[k], None
                if r['id'] in INNER and own and not names and not o.get('sp') and not any(o.get(x) for x in ('it', 'gv', 'bu', 'mk')): names = [own]
                if o.get('k') == 't' and r['id'] in TASK: names = [TASK[r['id']]]
                best = {}   # the part of each dungeon in parts: [first, others]
                for a in {group(x) for x in P[k]}:
                    l = sorted((x for x in P[k] if group(x) == a), key=lambda x: -P[k][x]); l = [x for x in l if P[k][x] * 3 >= P[k][l[0]]]
                    want = next((x for x in (own, sure.get(a)) if x in l), None)
                    best[a] = [want] + [x for x in l if x != want] if want else l
                away = own and group(own) in best and own not in best[group(own)]   # (Herod is in the Armory, the quest's other bosses in the Cathedral)
                if names and (away or not (own and any(group(own) == group(a) for a in names) and o.get('sp'))):   # (the quest's own dungeon is known by the spots; Lady Anacondra has none)
                    # more than one place: the one the most other steps go to as well, then the one with the best chance (Just Compensation: the gauntlets need Stratholme anyway)
                    other = [group(a) for j, l in enumerate(I) if j != k for a in {group(x): x for x in l}.values()]
                    names = sorted(names, key=lambda a: -other.count(group(a)))
                    if own and group(names[0]) == group(own) and not away: names = [own]
                    elif any(group(a) in best for a in names):   # the best chance of all may be in another dungeon than the most kinds of monsters
                        names = best.get(group(names[0]), names[:1]) + [x for a in names[1:] for x in best.get(group(a), [a])]
                    dg = {'n': names[0]}
                    if names[1:]: dg['m'] = names[1:]
                    exact = next((a for l in I for a in l if a in part.values() and group(a) == names[0]), None)   # ("Stratholme", and another step knows it is the Undead side: the same door)
                    dg.update(door.get(names[0]) or door.get(exact) or door.get(DOOR.get(group(names[0]))) or {})
                if o.get('dg') != dg:
                    bad.append(r['n'] + ': ' + o['n']); o.pop('dg', None)
                    if dg: o['dg'] = dg
            # who gives or takes it stands in there too (The Gordok Ogre Suit: Knot Thimblejack in Dire Maul had no place on the map)
            for k in 'st':
                w = r.get(k) or {}
                if not w: continue
                if str(w.get('z')).isdigit() and int(w['z']) in AREA: bad.append(r['n'] + ': ' + w['z']); w['z'] = AREA[int(w['z'])]; w['in'] = 1   # ("10022" is Dire Maul: North)
                here = max(parts(w.get('k') == 'o', w.get('id') or NAME.get(w.get('n'))) or [None], key=lambda a: a or '')
                if not w.get('z') and not w.get('um') and str(w.get('id')) in who and not w.get('in'): bad.append(r['n'] + ': ' + w['n']); w['in'] = 1; w['z'] = ''   # (Aeonas: no place at all)
                if w.get('in') and here and w.get('z') != here: bad.append(r['n'] + ': ' + w['n'] + ' in ' + str(w.get('z'))); w['z'] = here
                if w.get('in') and not here and str(w.get('id')) in who and w.get('z') != who[str(w['id'])]: bad.append(r['n'] + ': ' + w['n'] + ' in ' + str(w.get('z'))); w['z'] = who[str(w['id'])]
                if w.get('z') in ALIAS: bad.append(r['n'] + ': ' + w['z']); w['z'] = ALIAS[w['z']]   # (one name for a dungeon on the whole site)
                z, dg = w.get('z'), None
                if w.get('in') and here and here != own: dg = {'n': here, **(door.get(here) or door[DOOR[group(here)]])}   # (Aurius waits behind the other gate than the medallion)
                elif w.get('in') and not own and z:
                    dg = next((o['dg'] for o in r.get('o') or [] if o.get('dg') and o['dg'].get('ent') and group(o['dg']['n']) == group(z)), None) or door.get(z) or door.get(DOOR.get(group(z)))
                    dg = dg and {'n': z, **{i: dg[i] for i in ('ent', 'ez', 'pin', 'fly') if dg.get(i)}}
                if w.get('dg') != dg:
                    bad.append(r['n'] + ': ' + str(w.get('n'))); w.pop('dg', None)
                    if dg: w['dg'] = dg
        if len(bad) > n: dirty.add(f)
    # the Quests list and the chain rows name the giver's zone as well
    ip = os.path.join(PUB, 'quest/data/index.json'); I = rd(ip); m = 0; Z = {}
    for d in D.values():
        for q, r in d.items():
            z = r['dn']['n'] if r.get('dn') else (r.get('s') or {}).get('z')
            if z and q in I['q'] and I['q'][q][2] != z: bad.append(r['n'] + ' in the list: ' + z); I['q'][q][2] = z; m = 1
            Z[int(q)] = zone(r); h = ((r.get('s') or {}).get('os') or {}).get('z') if r.get('wh') != 'df' and not r.get('dn') else None   # (the Horde's own zone in the list; the fair moves)
            if q in I['q'] and (I['q'][q][9:] or [None])[0] != h: bad.append(r['n'] + ' in the list, for the Horde: ' + str(h)); I['q'][q][9:] = [h] if h else []; m = 1
    for f, d in D.items():
        for r in d.values():
            for c in r.get('ch') or []:
                if Z.get(c[0]) and c[5] != Z[c[0]]: bad.append(c[1] + ' in a chain: ' + Z[c[0]]); c[5] = Z[c[0]]; dirty.add(f)
    # one person, one door; and never the plain name of a dungeon with more than one (Ysida Harmon: one quest said 44, 19 and the next one 30, 15)
    seen = {}
    for d in D.values():
        for r in d.values():
            for w in [r.get('s') or {}, r.get('t') or {}] + (r.get('o') or []):
                dg = w.get('dg') or (r.get('dn') if w.get('in') else None)
                if any(a in DOOR for a in [w.get('z'), (w.get('dg') or {}).get('n')] + ((w.get('dg') or {}).get('m') or [])): bad.append(r['n'] + ': which part? ' + w['n'])
                if w.get('in') and dg and w.get('id'):
                    e = seen.setdefault((w.get('k'), w['id']), dg.get('ent'))
                    if e != dg.get('ent'): bad.append(r['n'] + ': ' + w['n'] + ' has two doors')
    if write:
        if m: json.dump(I, open(ip, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
        for f in dirty: json.dump(D[f], open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; bad = main(not check); print(len(bad), 'steps inside a dungeon or raid' + (' do not say so' if check else ' changed'), '; '.join(bad[:4]))
    if check and bad: sys.exit(1)
