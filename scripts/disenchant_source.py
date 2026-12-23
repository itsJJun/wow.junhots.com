#!/usr/bin/env python3
"""Item pages of dusts, essences, shards and crystals say what you disenchant for them (23 Dec: 21 of them, in 330 recipes, said "We
don't know a source for this item yet").

  python3 scripts/disenchant_source.py [--check]     # db_pages.py calls source() on a rebuild

One table for the site: Profession leveling's (DE_U, DE_R, DE_E in public/profession-leveling/index.html: Forever's brackets, chances
checked against 330,000 recorded disenchants). Purple gear above item level 50 is not in it (too few seen): Classic's rows, marked so.
src.de = [[quality, 'a' armor | 'w' weapon | '', item level from, to (0 = and up), chance %, min, max, 1 = Classic's data]...], best chance first
src.tf = [what it is made from [id, name, quality, icon], how many you need, how many you get, the thing that does it]
src.dt = where the things come from, when the item's own text says it ("Acquired from disenchanting items from Hyjal Summit or Barrow Deeps")"""
import glob, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
ESSENCE = [(10938, 10939), (10998, 11082), (11134, 11135), (11174, 11175), (16202, 16203)]   # lesser, greater: 3 make 1, 1 makes 3 (their tooltips say so)
CLASSIC = [(14343, 4, '', 51, 55, 100, 2, 4), (20725, 4, '', 56, 60, 100, 1, 1), (20725, 4, '', 61, 0, 100, 1, 2)]   # CMaNGOS disenchant_loot_template 63-65


def table():
    page = open(os.path.join(PUB, 'profession-leveling/index.html'), encoding='utf-8').read()
    get = lambda n: json.loads(re.sub(r'(?<![\d])\.(\d)', r'0.\1', re.search(r'const %s = (\[.*?\]);\n' % n, page, re.S).group(1)))
    out = {}
    def add(mat, *row):
        rows = out.setdefault(mat, [])
        if rows:   # the next bracket with the same chance and amount: one row
            last = [r for r in rows if r[0] == row[0] and r[1] == row[1]][-1:]
            if last and last[0][3] == row[2] - 1 and last[0][4:7] == list(row[4:7]): last[0][3] = row[3]; return
        rows.append(list(row))
    for name, q in (('DE_U', 2), ('DE_R', 3), ('DE_E', 4)):
        lo = 1
        for r in get(name):
            hi = 0 if r[0] == 999 else r[0]
            for kind, rows in ((('a', r[1]), ('w', r[2])) if q == 2 else (('', r[1]),)):
                for mat, c, a, b in rows or []: add(mat, q, kind, lo, hi, round(c * 100, 2), a, b)
            lo = r[0] + 1
    for r in CLASSIC: out.setdefault(r[0], []).append([*r[1:], 1])
    for rows in out.values(): rows.sort(key=lambda r: (-r[4], -r[2]))
    return out


def source(card):
    """{item: {de, tf}}; card(id) = [id, name, quality, icon]"""
    out = {i: {'de': rows} for i, rows in table().items()}
    out[15409] = {'tf': [card(8150), 1, 1, card(15846)]}   # Refined Deeprock Salt: the Salt Shaker turns one Deeprock Salt into one (spell 19566)
    for a, b in ESSENCE:
        out[a]['tf'] = [card(b), 1, 3]; out[b]['tf'] = [card(a), 3, 1]
    return out


def said(x):
    """what the item's own text says: {dt} or {}"""
    m = re.search(r'Acquired from disenchanting items from ([^."]+)', ' '.join(t[0] for t in x.get('tt') or []))
    return {'dt': m.group(1)} if m else {}


def main(write):
    ip = os.path.join(PUB, 'item/data/index.json'); idx = json.load(open(ip, encoding='utf-8')); bad = []
    want = source(lambda i: [i, *idx['i'][str(i)][:3]])
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        d = json.load(open(f, encoding='utf-8')); n = len(bad)
        for i, x in d.items():
            w = want.get(int(i), {}) | said(x); s = x.get('src') or {}
            if {k: s[k] for k in ('de', 'tf', 'dt') if k in s} == w: continue
            bad.append(x['n']); s = {k: v for k, v in s.items() if k not in ('de', 'tf', 'dt')} | w
            if s: x['src'] = s
            else: x.pop('src', None)
            idx['i'][i][8] = idx['i'][i][8] & ~256 | (256 if w else 0)
        if write and len(bad) > n: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    if write and bad: json.dump(idx, open(ip, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; bad = main(not check); print(', '.join(bad[:30])); print(len(bad), 'materials', 'have another disenchant source than Profession leveling' if check else 'changed')
    if check and bad: sys.exit(1)
