#!/usr/bin/env python3
"""What a drop asks of you: "Drops only while you wear the Argent Dawn Commission", on item pages and in a quest's step.

  python3 scripts/drop_needs.py [--check]              # puts `src.nd` on the item pages and `nd` on quest steps, from scripts/data/drop-needs.json
  python3 scripts/drop_needs.py --table <cdb.sql.gz> <static-*.json.gz>   # that file anew: Classic's loot tables (CMaNGOS) name the condition of each
                                                                  # row, Blizzard's quest data of Forever proves side and quest

24 Dec: Minion's Scourgestone said "47 monsters drop it, 50%" and nothing of the trinket without which none ever drops; the Winter Hats "100%" from three
bosses, all year. Only where EVERY row of an item in every loot table has the same condition; what follows from the quest anyway (the quest taken, not taken yet)
is left out, and so is gear only one side's paladins or shamans got in Classic: whether Forever still splits it is not known. One side only: where Blizzard's own data gives the quest
the item starts to that side, by name or by the cities that thank you for it (Small Scroll has no such proof: left out). After a quest: one that Blizzard still has.

nd = [text before ("the" at its end stands before every name), [[kind "i" item | "q" quest, id, name, slug or ""], ...], text after(, the holiday's key)]"""
import collections, glob, gzip, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, dump, read
DATA = os.path.join(HERE, 'data', 'drop-needs.json')
SKILL = {164: 'Blacksmithing', 165: 'Leatherworking', 171: 'Alchemy', 197: 'Tailoring', 333: 'Enchanting'}
# (Seal and Rune of the Dawn: "Allows the acquisition of Scourgestones" in the game's own tooltip, and Classic's condition names their auras)
WEAR, BAG = {237: (12846, 13209, 19812)}, {207: 12384, 208: 13370, 987: 11511}   # condition -> the item: worn (any of them), or in your bags (987 only in Felwood, where all of its monsters live)
NAMES = {13370: 'Vitreous Focuser', 11511: 'Cenarion Beacon'}   # (quest items without a page: ItemSparse 1.60.1.71619)
EVENT = {32: ('the Feast of Winter Veil', 'wv'), 500: ('Love is in the Air', 'lv'), 162: ("Hallow's End", 'he')}   # (its key in site.js WHEN: the page adds the dates)
LOOT = ('creature', 'reference', 'gameobject', 'pickpocketing', 'skinning', 'item', 'fishing', 'mail')


def files(what): return sorted(glob.glob(os.path.join(PUB, what + '/data/' + what[0] + '[0-9][0-9].json')))


CITY = {'H': {'Orgrimmar', 'Thunder Bluff', 'Undercity', 'Darkspear Trolls'}, 'A': {'Stormwind', 'Ironforge', 'Darnassus', 'Gnomeregan Exiles'}}


def side(b):
    """the side of a quest in Blizzard's data, or None"""
    f = ((b.get('requirements') or {}).get('faction') or {}).get('type')
    if f: return f[0]
    r = {x['reward']['name'] for x in (b.get('rewards') or {}).get('reputations') or [] if x.get('value', 0) > 0}
    return next((s for s, c in CITY.items() if r and r <= c), None)


def table(src, static):
    import db_cdb
    B = json.load(gzip.open(static, 'rt', encoding='utf-8'))['quests']; gone = {str(q[0]) for q in read(os.path.join(HERE, 'data', 'dropped-quests.json'))['quests']}
    sql = gzip.open(src, 'rt', encoding='utf-8', errors='replace').read()
    cond = {r[0]: r[1:] for r in db_cdb._tables(sql, 'conditions', ['condition_entry', 'type', 'value1', 'value2', 'comments'])}
    I, Q = {}, {}
    for f in files('item'): I.update(read(f))
    for f in files('quest'): Q.update(read(f))
    has = collections.defaultdict(set)
    for t in LOOT:
        for it, mn, c in db_cdb._tables(sql, t + '_loot_template', ['item', 'mincountOrRef', 'condition_id']):
            if mn >= 0: has[it].add(c)
    item = lambda i: ['i', i, I[str(i)]['n'], I[str(i)]['sl']] if str(i) in I else ['i', i, NAMES[i], '']
    quest = lambda q: ['q', q, Q[str(q)]['n'], Q[str(q)]['sl']]
    out = {}
    for i, cs in has.items():
        x = I.get(str(i))
        if not x or len(cs) != 1 or cs == {0}: continue
        c = next(iter(cs)); t, a, b, _ = cond[c]; starts = (x.get('use') or {}).get('sq')
        if c in WEAR: v = ['Drops only while you wear the', [item(k) for k in WEAR[c]], '']
        elif c in BAG: v = ['Drops only with the' if not item(BAG[c])[2].startswith('Cache') else 'Drops only with a', [item(BAG[c])], 'in your bags']
        elif c in EVENT: v = ['Drops only during ' + EVENT[c][0], [], '', EVENT[c][1]]
        elif t == 7 and a in SKILL and b <= 1: v = ['Drops only for players with ' + SKILL[a], [], '']
        elif t == 8 and str(a) in Q and str(a) in B and str(a) not in gone: v = ['Drops only after the quest', [quest(a)], '']
        elif c == 950: v = ['Drops only after the quest', [quest(4004), quest(4363)], '']   # (the Horde's and the Alliance's)
        elif t == 6 and starts and Q.get(str(starts[0]), {}).get('f') == {67: 'H', 469: 'A'}[a] == side(B.get(str(starts[0])) or {}): v = ['Only the %s can get it' % {67: 'Horde', 469: 'Alliance'}[a], [], '']
        else: continue
        out[str(i)] = v
    with open(DATA, 'w', encoding='utf-8') as f: f.write('{\n' + ',\n'.join('%s:%s' % (json.dumps(k), dump(v)) for k, v in sorted(out.items(), key=lambda x: int(x[0]))) + '\n}\n')
    print(len(out), 'items')


def main(write):
    T, bad = read(DATA), []
    for f in files('item'):
        d, n = read(f), len(bad)
        for i, x in d.items():
            s = x.get('src'); want = T.get(i) if s and any(s.get(k) for k in ('d', 'o', 'wd', 'ct')) else None
            if s and s.get('nd') != want:
                bad.append('item %s %s: %s' % (i, x['n'], want))
                if want: s['nd'] = want
                else: s.pop('nd')
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(dump(d))
    for f in files('quest'):
        d, n = read(f), len(bad)
        for i, q in d.items():
            for o in q.get('o') or []:
                want = T.get(str(o.get('id'))) if o.get('k') == 'i' and o.get('src') else None
                if want and want[0].startswith('Only the'): want = None   # (the quest is that side's own)
                if o.get('nd') != want:
                    bad.append('quest %s %s, %s: %s' % (i, q['n'], o.get('n'), want))
                    if want: o['nd'] = want
                    else: o.pop('nd')
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(dump(d))
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv: table(*sys.argv[sys.argv.index('--table') + 1:][:2]); sys.exit()
    check = '--check' in sys.argv; b = main(not check)
    if b and (check or '-v' in sys.argv): print('\n'.join(b if '-v' in sys.argv else b[:8]))
    print(len(b), 'drops do not say what they ask of you' if check else 'drops put right'); sys.exit(1 if b and check else 0)
