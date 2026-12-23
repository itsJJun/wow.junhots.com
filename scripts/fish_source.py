#!/usr/bin/env python3
"""Item pages of fish, and of what else hangs on the line, say where to fish for it (23 Dec: 13 fish said "We don't know a source for
this item yet", Raw Nightfin Snapper among them).

  python3 scripts/fish_source.py [--check]                              # db_pages.py calls main() at the end of a rebuild
  python3 scripts/fish_source.py --table <cdb.sql.gz> <AreaTable.csv>    # makes scripts/data/fishing.json anew

Classic's own table (CMaNGOS fishing_loot_template), so shown with the same words as the drop chances: on Forever it may differ.
scripts/data/fishing.json = [[zone, spot in it or '', a fish can get away below this Fishing, {item: [chance %, season]}]...], season 1 = fall and winter, 2 = spring and summer
src.f = [[zone, spots or '', chance %, Fishing, season]...], best chance first. A catch under 1% is named only where nothing else is known."""
import collections, glob, gzip, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public'); DATA = os.path.join(REPO, 'scripts/data/fishing.json')
SEA = {'6303', '6361', '6362', '4603', '13422'}   # fish of the sea: a water with one of them is a coast

INSIDE = {'Blackfathom Deeps', 'Maraudon', 'Scarlet Monastery', 'Scholomance', 'Stratholme', 'The Deadmines', 'Wailing Caverns', "Zul'Gurub"}


def table(sqlgz, areas):
    import csv
    sys.path.insert(0, os.path.join(REPO, 'scripts')); import db_cdb
    sql = gzip.open(sqlgz, 'rt', encoding='utf-8', errors='replace').read()
    cols = ['entry', 'item', 'ChanceOrQuestChance', 'groupid', 'mincountOrRef', 'maxcount', 'condition_id']
    ref = collections.defaultdict(list); rows = collections.defaultdict(list)
    for r in db_cdb._tables(sql, 'reference_loot_template', cols): ref[r[0]].append(r[1:])
    for r in db_cdb._tables(sql, 'fishing_loot_template', cols): rows[r[0]].append(r[1:])
    cond = {r[0]: r[1:] for r in db_cdb._tables(sql, 'conditions', ['condition_entry', 'type', 'value1'])}
    base = dict(db_cdb._tables(sql, 'skill_fishing_base_level', ['entry', 'skill']))
    A = {int(r['ID']): (r['AreaName_lang'], int(r['ParentAreaID'])) for r in csv.DictReader(open(areas, encoding='utf-8'))}

    def shared(l):   # rows of one group whose chance is 0 share what the others leave (the game's own rule)
        left = 100 - sum(abs(r[1]) for r in l if r[2] and r[1]); zero = [r for r in l if r[2] and not r[1]]
        return [[r[0], r[1] or (left / len(zero) if r[2] else 100), r[3], r[5]] for r in l]
    out = []
    for z, l in sorted(rows.items()):
        got = {}
        for it, ch, mn, cd in shared(l):
            for i2, c2, _, cd2 in (shared(ref[-mn]) if mn < 0 else [[it, 100, 1, cd]]):
                if ch < 0 or c2 < 0: continue   # only while on a quest
                k = cond.get(cd2) or cond.get(cd); c = round(ch * c2 / 100, 2)
                if not c or (k and (k[0] != 12 or k[1] not in (35, 36))): continue
                got[str(i2)] = [c, {35: 1, 36: 2}[k[1]] if k else 0]
        if not got or z not in A: continue
        name, up = A[z]
        out.append([A[up][0] if up in A else name, name if up in A else '', max(1, base.get(z, base.get(up, 0)) + 95), got])
    return out


def sources():
    by = collections.defaultdict(lambda: collections.defaultdict(list))
    for zone, spot, skill, got in json.load(open(DATA, encoding='utf-8')):
        for i, (c, s) in got.items(): by[int(i)][zone].append((c, spot, skill, s, bool(SEA & got.keys())))
    out = {}
    for i, zones in by.items():
        l = []
        for zone, rows in zones.items():
            top = max(r[0] for r in rows); whole = [r for r in rows if not r[1] and r[0] >= top * 0.6]
            if whole: c, spot, skill, s, _ = whole[0]
            else:   # only (or far better) at some of its waters: name them
                best = [r for r in rows if r[1] and r[0] >= top * 0.9] or [max(rows)]
                c, _, skill, s, _ = best[0]; spot = best[0][1] if len({r[1] for r in best}) == 1 else 'the coast' if all(r[4] for r in best) else 'some waters'
            l.append([zone, spot, c, skill, s])
        out[i] = sorted(l, key=lambda r: (-r[2], r[0] in INSIDE, r[3], r[0]))   # the same chance: the open world before a dungeon
    return out


def main(write):
    ip = os.path.join(PUB, 'item/data/index.json'); idx = json.load(open(ip, encoding='utf-8')); bad = []; want = sources()
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        raw = open(f, encoding='utf-8').read(); d = json.loads(raw); n = len(bad)
        for i, x in d.items():
            s = x.get('src') or {}; other = [k for k in s if k != 'f']; w = want.get(int(i)) or []
            if other: w = [r for r in w if r[2] >= 1]
            if (s.get('f') or []) == w: continue
            bad.append(x['n'])
            if w: s['f'] = w; x['src'] = s
            else: s.pop('f', None)
            if not s: x.pop('src', None)
            if w: idx['i'][i][8] |= 64   # (the index: 64 = from the ground or the water, a source we know)
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':'), ensure_ascii=False) + ('\n' if raw.endswith('\n') else ''))
    if write and bad: json.dump(idx, open(ip, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv:
        k = sys.argv.index('--table'); t = table(*sys.argv[k + 1:k + 3])
        open(DATA, 'w', encoding='utf-8').write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in t) + '\n]\n'); print(len(t), 'waters'); sys.exit()
    check = '--check' in sys.argv; bad = main(not check); print(', '.join(bad[:60])); print(len(bad), 'items', 'say something else than the fishing table' if check else 'changed')
    if check and bad: sys.exit(1)
