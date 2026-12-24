"""Which part of Stratholme, Blackrock Spire, Scarlet Monastery and Dire Maul a monster, a person or a thing stands in (24 Dec): Ysida Harmon stood in plain
"Stratholme", so Proof of Life sent people to the main gate, and she is behind the other one.

  python3 scripts/dungeon_parts.py <cdb.sql.gz>    # Classic's own spots -> scripts/data/dungeon-parts.json; needed again only with a newer database

  python3 scripts/dungeon_parts.py [--check]       # db.js MOBS: the same for the ordinary monsters on item pages ("Crypt Crawler, Stratholme" is Stratholme: Undead)

{"n": {monster or person: {part: how many}}, "o": {thing: {part: how many}}}, the most first. quest_inside.py reads it."""
import collections, glob, gzip, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, 'scripts/data/dungeon-parts.json')
# placed by hand, because no spot of Classic's says it: look at them again when the game tells more. They stand under "hand" in the file as well, with the reason
HAND = {16031: ('Stratholme: Undead', 'Ysida Harmon: stands there once Baron Rivendare is dead'), 11120: ('Stratholme: Living', 'Crimson Hammersmith: comes when you take the plans he guards (176325)'),
        11121: ('Stratholme: Undead', 'Black Guard Swordsmith: comes when you take the plans he guards (176327)'), 16073: ('Upper Blackrock Spire', "Spirit of Lord Valthalak: you call him in the Beast's room")}


def part(m, x, y, z):
    """The part a spot of the instance's map is in. Every boss of db.js WING comes out in its own part (checked below)."""
    if m == 329: return 'Stratholme: Undead' if x > 3760 or y < -3560 else 'Stratholme: Living'
    if m == 229: return 'Upper Blackrock Spire' if x > 0 and z > 85 else 'Lower Blackrock Spire'
    if m == 189: return 'Scarlet Monastery: ' + ('Cathedral' if y > 0 and x < 1450 else 'Graveyard' if y > 0 else 'Library' if x < 900 else 'Armory')
    if m == 429: return 'Dire Maul: ' + ('East' if y < -100 else 'North' if x >= 220 else 'West')


def mobs(check):
    """db.js MOBS: {part: [monsters]}, those an item page names and at least 85 of 100 stand in one part; the bosses are in WING."""
    P = json.load(open(OUT, encoding='utf-8'))['n']; js = os.path.join(REPO, 'public/assets/db.js'); t = open(js, encoding='utf-8').read(); used = set()
    boss = {i for l in json.loads(re.search(r'var WING = (\{.*?\})', t).group(1)).values() for i in l}
    def walk(o):
        if isinstance(o, dict): [walk(x) for x in o.values()]
        elif isinstance(o, list):
            if len(o) > 4 and isinstance(o[0], int) and o[4] in ('Stratholme', 'Blackrock Spire', 'Dire Maul', 'Scarlet Monastery'): used.add(o[0])
            else: [walk(x) for x in o]
    for f in glob.glob(os.path.join(REPO, 'public/item/data/i[0-9][0-9].json')) + glob.glob(os.path.join(REPO, 'public/recipe/data/r*.json')): walk(json.load(open(f, encoding='utf-8')))
    out = collections.defaultdict(list)
    for i in sorted(used - boss):
        n = P.get(str(i)) or {}; a = max(n, key=n.get) if n else None
        if a and n[a] >= .85 * sum(n.values()): out[a].append(i)
    new = re.sub(r'var MOBS = \{.*?\};', lambda m: 'var MOBS = ' + json.dumps(dict(sorted(out.items())), separators=(',', ':')) + ';', t); n = sum(map(len, out.values()))
    if new != t and not check: open(js, 'w', encoding='utf-8').write(new)
    print(n, 'ordinary monsters name their part of the dungeon' + (', out of date' if new != t and check else ''))
    if check and new != t: sys.exit(1)


def main(src):
    sql = gzip.open(src, 'rt', encoding='utf-8', errors='replace').read()
    tok = re.compile(r"\(|\)|'((?:[^'\\]|\\.)*)'|(-?[0-9][0-9.eE+-]*)|NULL")
    def table(name, want):
        cols = re.findall(r"^\s+`(\w+)`", re.search(r"CREATE TABLE `%s` \((.*?)\n\)" % name, sql, re.S).group(1), re.M); idx = [cols.index(w) for w in want]
        for mm in re.finditer(r"INSERT INTO `%s` VALUES (.*?);\n" % name, sql, re.S):
            r = None
            for t in tok.finditer(mm.group(1)):
                s = t.group(0)
                if s == '(': r = []
                elif s == ')': yield [r[i] for i in idx]; r = None
                elif r is not None: r.append(t.group(1) if s[0] == "'" else 0 if s == 'NULL' else float(s))
    out = {}
    for k, tab in (('n', 'creature'), ('o', 'gameobject')):
        more, n = collections.defaultdict(list), collections.defaultdict(collections.Counter)
        for g, e in table(tab + '_spawn_entry', ['guid', 'entry']): more[g].append(e)   # (a spot that holds one of several)
        for g, i, m, x, y, z in table(tab, ['guid', 'id', 'map', 'position_x', 'position_y', 'position_z']):
            p = part(m, x, y, z)
            for e in ([i] if i else more[g]) if p else []: n[int(e)][p] += 1
        out[k] = {str(i): dict(n[i].most_common()) for i in sorted(n)}
    for i, (p, why) in HAND.items(): out['n'][str(i)] = {p: 1}
    out['hand'] = {str(i): why for i, (p, why) in HAND.items()}
    wing = json.loads(re.search(r'var WING = (\{.*?\})', open(os.path.join(REPO, 'public/assets/db.js'), encoding='utf-8').read()).group(1))
    off = [(i, p) for p, l in wing.items() for i in l if p.split(':')[0] in ('Stratholme', 'Dire Maul', 'Scarlet Monastery') + ('Lower Blackrock Spire', 'Upper Blackrock Spire') and set(out['n'].get(str(i), {p: 1})) != {p}]
    if off: sys.exit('bosses in another part than on the Dungeons page: %s' % off)
    open(OUT, 'w', encoding='utf-8').write('{\n' + ',\n'.join('"%s": {\n%s\n}' % (k, ',\n'.join('"%s": %s' % (i, json.dumps(v)) for i, v in out[k].items())) for k in ('hand', 'n', 'o')) + '\n}\n')
    print(len(out['n']), 'monsters and people,', len(out['o']), 'things')


if __name__ == '__main__':
    if sys.argv[1:] and sys.argv[1] != '--check': main(sys.argv[1])
    mobs('--check' in sys.argv)
