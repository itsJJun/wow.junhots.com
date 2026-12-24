#!/usr/bin/env python3
"""Item pages after a Blizzard update: item level, level needed, binding, quality, classes, unique and stats as the newest game build has them.

  python3 scripts/item_changes.py            # puts them on the item pages and in the Items list
  python3 scripts/item_changes.py --check    # changes nothing, lists what is behind and exits 1 (site-checks)
  WF_OWN=<folder with own-items' tables> python3 scripts/item_changes.py --table <old ItemSparse.csv> <new ItemSparse.csv> <old DBCache.bin> <new DBCache.bin>
                                             # works out the changed ones and writes the list again
                                             # (DBCache.bin = the game's hotfix cache: about 5,800 Forever items are only in it)
  python3 scripts/item_changes.py --rebuilt <public folder of a worktree where db_pages.py ran on the new tables>
                                             # takes from there what the items DO now (Use, Equip, Chance on hit), and the items that had no page yet

23 Dec: the pages were made from build 1.60.1.71139 (November). Until 71619 Blizzard changed 300 PvP pieces (item level 65 to 68 and 70, other
stats), the level of 105 Craftsman's Writs and what binds, and all healing got 25% stronger: 66 potions, bandages and such gave the old numbers.
scripts/data/item-changes.json: {"build", "i": {item id: {il, rl, bd, q, cm, cmn, tt}}}, tt = the whole tooltip. A recipe page shows the text of the thing it makes. A line changes only where the same math gives the page's own line for the old numbers (else it is printed and left).
db_pages.py calls apply() on a rebuild. Prices: vendor_changes.py and vendor_buy.py."""
import csv, glob, json, math, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import item_needs
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, dump, put, read
LIST = os.path.join(HERE, 'data/item-changes.json')
BIND = {1: 'Binds when picked up', 2: 'Binds when equipped', 3: 'Binds when used', 4: 'Quest Item'}
CLASSES = [(1, 'Warrior'), (2, 'Paladin'), (4, 'Hunter'), (8, 'Rogue'), (16, 'Priest'), (64, 'Shaman'), (128, 'Mage'), (256, 'Warlock'), (1024, 'Druid')]
ALLC = sum(m for m, _ in CLASSES)
def pages(): return sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json')))
def near(a, b): return a == b or not isinstance(a, str) and not isinstance(b, str) and abs(a - b) < 1e-4
def number(r): return {k: (v if k.endswith('_lang') else float(v) if '.' in v else int(v)) if v != '' else 0 for k, v in r.items()}


def table(old, new, hot0, hot1):
    own = os.environ.get('WF_OWN', '/mnt/project-files/own-items'); cwd = os.getcwd()
    old, new, hot0, hot1 = map(os.path.abspath, (old, new, hot0, hot1)); os.chdir(own); sys.path.insert(0, own)
    import hitem, isparse; from wdps import dps; H0, H1 = isparse.load(hot0), isparse.load(hot1); os.chdir(cwd)
    rows = lambda f: {r['ID']: r for r in csv.DictReader(open(f, newline='', encoding='utf-8'))}
    A, B = rows(old), rows(new); P = {i: x for p in pages() for i, x in read(p).items()}
    NAME = {'sta': 'Stamina', 'int': 'Intellect', 'spi': 'Spirit', 'str': 'Strength', 'agi': 'Agility', 'splpwr': 'Spell Power', 'splheal': 'Spell Healing', 'spldmg': 'Spell Damage',
            'atkpwr': 'Attack Power', 'splpen': 'Spell Piercing', 'armorbonus': 'Bonus Armor', 'manargn': 'Mana Regeneration per 5 sec', 'block': 'Block Value', 'defrtng': 'Defense',
            'critPct': 'Critical Strike', 'hitPct': 'Hit', 'dodgePct': 'Dodge', 'parryPct': 'Parry', 'blockPct': 'Block'}
    def lines(h, i, x):
        """{what: the tooltip's line}"""
        out, b = {}, hitem.budget(h)
        for n in range(10):
            t, a = h['StatModifier_bonusStat_%d' % n], h['StatPercentEditor_%d' % n]
            if t in hitem.MOD and a:
                v = math.floor(abs(a) * b / 10000 + 0.5) * (1 if a >= 0 else -1); k = hitem.MOD[t]
                if v and k in NAME: out[k] = '%+d %s' % (v, NAME[k])
        ar = hitem.armor(h, int(i))
        if ar: out['armor'] = '%s Armor' % format(ar, ',')
        d = dps(x['s'], x['inv'], h['ItemLevel'], h['OverallQualityID']) if x['c'] == 2 else None
        if d and h['ItemDelay']:
            if (h['Flags_4'] >> 8) & 7: d *= {True: 0.7436, False: 0.667}[x['inv'] == 17]
            s, v = h['ItemDelay'] / 1000, h['DmgVariance']; mn, mx = max(1, math.floor(d * s * (1 - v / 2))), math.floor(d * s * (1 + v / 2) + 0.5)
            out['dmg'] = '%d - %d Damage' % (mn, mx); out['dps'] = '(%.1f damage per second)' % (math.floor((mn + mx) / 2 / s * 10 + 0.5) / 10)
        return out
    L, left = {}, []
    for i, x in P.items():
        a, b = H0.get(int(i)) or (number(A[i]) if i in A else None), H1.get(int(i)) or (number(B[i]) if i in B else None)
        if not a or not b: continue
        same = all(near(a[f], b[f]) for f in a if f in b)
        if same: continue
        tt = [list(t) for t in x['tt']]; ch = {}
        for k, f in (('il', 'ItemLevel'), ('rl', 'RequiredLevel'), ('bd', 'Bonding'), ('q', 'OverallQualityID')):
            if a[f] != b[f]: ch[k] = b[f]
        if a['Bonding'] != b['Bonding']:
            tt = [t for t in tt if t[0] not in BIND.values()]
            if b['Bonding'] in BIND: tt.insert(0, [BIND[b['Bonding']], 'w'])
        if a['RequiredLevel'] != b['RequiredLevel']:
            tt = [['Requires Level %d' % b['RequiredLevel'], *t[1:]] if t[0].startswith('Requires Level') else t for t in tt if not t[0].startswith('Requires Level') or b['RequiredLevel'] > 1]
        cm = b['AllowableClass'] or -1
        if a['AllowableClass'] != b['AllowableClass']:
            tt = [t for t in tt if not t[0].startswith('Classes:')]; ch['cm'] = 0
            if cm != -1 and (cm & ALLC) != ALLC and cm & ALLC: ch['cm'] = cm & ALLC; left.append('%s: classes' % x['n'])
        if a['ItemLevel'] != b['ItemLevel'] or any(not near(a[f % n], b[f % n]) for n in range(10) for f in ('StatPercentEditor_%d', 'StatModifier_bonusStat_%d')):
            la, lb = lines(a, i, x), lines(b, i, x); have = {t[0]: t for t in tt}
            if not any('Damage' in t[0] for t in tt):   # (its page never had the damage line)
                for l in (la, lb): l.pop('dmg', 0); l.pop('dps', 0)
            miss = [v for v in la.values() if v not in have]
            if miss: left.append('%s: %s | page %s' % (x['n'], miss, [t[0] for t in tt])); continue
            for k in ('armor', 'dmg', 'dps'):
                if k in la: have[la.pop(k)][0] = lb.pop(k)
            at = min([k for k, t in enumerate(tt) if t[0] in la.values()] or [len(tt)]); order = list(NAME)
            keep = [t for t in tt if t[0] not in la.values()]
            tt = keep[:at] + [[lb[k], 'w' if order.index(k) < 5 else 'g'] for k in sorted(lb, key=order.index)] + keep[at:] if set(la) != set(lb) else [[lb[k], *t[1:]] if (k := next((k for k, v in la.items() if v == t[0]), None)) else t for t in tt]
        if tt != x['tt']: ch['tt'] = tt
        if ch: L[i] = ch
    build = (re.search(r'(\d{5})', new) or [0, ''])[1]
    save({'build': build, 'i': L})
    print(len(L), 'items changed;', len(left), 'left as they are:'); print('\n'.join(left[:12]))


DOES = re.compile(r'(Use|Equip|Chance on hit|Passive)\b')
def save(d): open(LIST, 'w', encoding='utf-8').write('{"build":%s,"i":{\n%s\n}}\n' % (json.dumps(d['build']), ',\n'.join('%s:%s' % (json.dumps(i), dump(d['i'][i])) for i in sorted(d['i'], key=int))))


def rebuilt(pub):
    """what the items do and the new items, from a rebuild with the newest tables"""
    at = lambda p, k, l: os.path.join(p, '%s/data/%s%s.json' % (k, l, '%02d'))
    L, out, new = read(LIST), {}, []
    for n in range(100):
        f = at(PUB, 'item', 'i') % n; a, b = read(f), read(at(pub, 'item', 'i') % n); add = [i for i in b if i not in a]
        for i, x in a.items():
            y = b.get(i); now = L['i'].get(i, {}).get('tt') or x['tt']
            if not y: continue
            was, does = [t for t in now if DOES.match(t[0])], [t for t in y['tt'] if DOES.match(t[0])]
            if was == does or len(was) != len(does): continue   # (another number of lines: its stats changed, table() has those)
            it = iter(does); L['i'].setdefault(i, {})['tt'] = [next(it) if DOES.match(t[0]) else t for t in now]
        for i in add: a[i] = b[i]; new.append(i)
        if add: out[f] = dump(a)
    f = os.path.join(PUB, 'item/data/index.json'); d, e = read(f), read(os.path.join(pub, 'item/data/index.json'))
    for i in new: d['i'][i] = e['i'][i]
    d['i'] = {k: d['i'][k] for k in sorted(d['i'], key=int)}; out[f] = dump(d); put(out); save(L)
    print(len(new), 'new items:', ', '.join(d['i'][i][0] for i in new))


NEEDS = item_needs.rd(item_needs.DATA)


def apply(x, w):
    """the page's record with the newest numbers. True: it changed"""
    was = json.dumps(x)
    for k, v in w.items():
        if v or k in ('q',): x[k] = v
        elif k in ('il', 'rl'): x[k] = 0
        else:
            x.pop(k, None)
            if k == 'cm': x.pop('cmn', None)
    if 'tt' in w and str(x.get('id')) in NEEDS: item_needs.put(x, NEEDS[str(x['id'])])   # (its "Requires ... - Honored" line)
    if 'tt' in w: import tip_stats, effect_text; tip_stats.put(x); effect_text.one(x)   # (every stat it has, what it does)
    return json.dumps(x) != was


def main(write):
    L = read(LIST)['i']; bad, out, TIP, BY = [], {}, {}, {}
    for f in pages():
        d = read(f); n = len(bad)
        for i in d:
            if i in L and apply(d[i], L[i]): bad.append('item page: %s' % d[i]['n'])
            TIP[int(i)] = d[i]['tt']; BY[int(i)] = d[i].get('by')
        if len(bad) > n: out[f] = dump(d)
    f = os.path.join(PUB, 'item/data/index.json'); d = read(f); n = len(bad)
    for i, w in L.items():
        r = d['i'].get(i)
        if not r: continue
        was = list(r)
        for k, at in (('q', 1), ('il', 3), ('rl', 4)):
            if k in w: r[at] = w[k]
        if 'bd' in w: r[8] = r[8] & ~128 | (0 if w['bd'] in (1, 4) else 128)
        if r != was: bad.append('Items list: %s' % r[0])
    if len(bad) > n: out[f] = dump(d)
    for f in sorted(glob.glob(os.path.join(PUB, 'recipe/data/r[0-9][0-9].json'))):
        d = read(f); n = len(bad)
        for r in d.values():
            t = TIP.get((r.get('it') or [0])[0])
            if t and t != r.get('tt'): r['tt'] = t; bad.append('recipe page: %s' % r['n'])
            by = BY.get((r.get('it') or [0])[0])
            if by and by != r.get('by'): r['by'] = by; bad.append('recipe page: %s, by level' % r['n'])
        if len(bad) > n: out[f] = dump(d)
    if write: put(out)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv: k = sys.argv.index('--table'); table(*sys.argv[k + 1:k + 5])
    if '--rebuilt' in sys.argv: rebuilt(sys.argv[sys.argv.index('--rebuilt') + 1])
    check = '--check' in sys.argv; bad = main(not check); print('\n'.join(b[:200] for b in bad[:20])); print(len(bad), 'items', 'are behind the newest build' if check else 'put right')
    if check: sys.exit(1 if bad else 0)
