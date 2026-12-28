#!/usr/bin/env python3
"""Where Forever's PvP gear comes from: the Premier sets (28 Dec: 530 pages said "We don't know a source for this item yet", 154 of Classic's PvP pieces
"We don't know who sells it yet", 286 more named Classic's vendors).

  python3 scripts/pvp_gear.py [--check]     # after new_items.py; db_pages.py calls main() on a rebuild

What is so, each from two or more: 1mw.io (the vendors' windows seen in game, 24 Dec), Warcraft Tavern, Skill Capped, gamertagmythras.com (from ConquestCapped's live prices):
- A blue Premier piece costs Honor and one battleground's marks by its slot, and needs level 55, no rank. (Boots: three of four say Darkspear Islands.)
- Its epic is not sold: the blue piece and the slot's Premier Emboldened Seal make it. The seals ask a PvP rank.
- Rank 14 opens the weapons; the cloaks ask rank 3, the necks rank 4, the Greater Insignia rank 2.
Classic's own rank gear is in the game's files, but of 4,537 characters read on 26 Dec none wears a piece of it, while 211 Premier pieces are worn,
and the vendors' windows do not have it: its pages lead to Forever's own (as Classic's Dungeon Set 2 does, scripts/set2.py).

src.v = the vendor, hp = [Honor, marks, whose marks, the mark's item, PvP rank or 0]
src.se = [the blue piece, slot, Honor for the seal, PvP rank, the vendor's id, 1 = has a card, name, where, the blue piece's Honor, its marks]    use.se = [the epic, slot, Honor, PvP rank]    fv = Forever's own"""
import glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recipe_skill import PUB, dump, read
AV, WSG, AB, DSI = ('Alterac Valley', 20560), ('Warsong Gulch', 20558), ('Arathi Basin', 20559), ('Darkspear Islands', 274895)
ARMOR = {1: (9000, 15, AV), 3: (6350, 10, AB), 5: (9350, 15, AB), 6: (6000, 10, AB), 7: (9000, 15, WSG), 8: (7500, 10, DSI), 9: (4500, 10, WSG), 10: (7500, 10, WSG), 16: (4500, 10, AB), 2: (7500, 10, DSI)}
SEAL = {1: ('Head', 2650, 13), 3: ('Shoulder', 2250, 12), 5: ('Chest', 2650, 13), 6: ('Belt', 1500, 8), 7: ('Legs', 2650, 12), 8: ('Feet', 1500, 9), 9: ('Wrist', 1200, 8), 10: ('Hands', 2250, 10)}
HALL = {'A': "Champions' Hall, Stormwind", 'H': 'Hall of Legends, Orgrimmar'}
SELL = {('armor', 'A'): (12777, 'Captain Dirgehammer', 0), ('armor', 'H'): (12792, 'Lady Palanseer', 1), ('weapon', 'A'): (12782, "Captain O'Neal", 0), ('weapon', 'H'): (14581, 'Sergeant Thunderhorn', 1),
        ('rest', 'A'): (12781, 'Master Sergeant Biggins', 1), ('rest', 'H'): (12793, 'Brave Stonehide', 1)}   # (last: 1 = npcs.json has a card)
RANKS = {'A': ['Grand Marshal', 'Field Marshal', 'Marshal', 'Knight-Champion', 'Knight-Lieutenant', 'Knight-Captain', 'Lieutenant Commander', 'Sergeant Major', 'Master Sergeant'],
         'H': ['High Warlord', 'Warlord', 'General', 'Centurion', 'Legionnaire', 'Champion', 'Blood Guard', 'First Sergeant', 'Senior Sergeant']}
SIDE = {r: s for s, l in RANKS.items() for r in l}
slot = lambda x: {20: 5}.get(x['inv'], x['inv'])
card = lambda x: [x['id'], x['n'], x['q'], x['ic']]
link = lambda x: [x['id'], x['sl'], x['n']]


def want(P):
    """{item id: {'src': .., 'use': .., 'hp': .., 'fv': ..}} for everything this script speaks for"""
    new = [x for x in P.values() if x['n'].startswith('Premier ') and x['c'] in (2, 4)]; out, epic, side = {}, {}, {}
    def sold(x, kind, s, price, rank=0):
        v = [[*SELL[kind, f][:2], '55', 0, HALL[f], f, SELL[kind, f][2], 0] for f in s]
        out[x['id']] = {'src': {'v': v, 'vn': len(v)}, 'hp': [price[0], price[1], *price[2], rank]}
    for x in new:   # an epic's name: Premier, the rank's name, the cloth of its class and side, the piece
        m = re.match(r"Premier (.+?)'s (\S+)", x['n'])
        if x['c'] == 4 and x.get('cmn') and x['q'] == 4: epic[x['cmn'], m.group(2), slot(x)] = x; side[x['cmn'], m.group(2)] = SIDE[m.group(1)]
    for x in new:
        rank = (re.match(r"Premier (.+?)'s ", x['n']) or [0, ''])[1]
        if x['c'] == 4 and x.get('cmn') and x['q'] == 3:
            k = x['cmn'], x['n'].split()[1]; s, e, seal = side[k], epic[(*k, slot(x))], SEAL[slot(x)]; sold(x, 'armor', s, ARMOR[slot(x)])
            out[x['id']]['use'] = {'se': [card(e), *seal]}; out[e['id']] = {'src': {'se': [card(x), *seal, *SELL['armor', s][:3:2], SELL['armor', s][1], HALL[s], *ARMOR[slot(x)][:2]]}}
        elif rank in ('Grand Marshal', 'High Warlord'):
            sold(x, 'weapon', SIDE[rank], (22500, 20, AV) if x['inv'] == 17 else (10500, 10, DSI) if x['inv'] in (14, 23) else (12000, 10, DSI), 14)
        elif x['inv'] == 16: sold(x, 'rest', 'AH', ARMOR[16], 3)
        elif x['inv'] == 2: sold(x, 'rest', SIDE[rank], ARMOR[2], 4)
    gi = {'A': 274445, 'H': 274444}
    for s, i in gi.items(): out[i] = {'src': {'v': [[*SELL['rest', s][:2], '55', 0, HALL[s], s, 1, 0]], 'vn': 1}, 'hp': [5250, 0, '', 0, 2]}
    for x in P.values():   # Classic's
        if not x.get('pr') or x['c'] not in (2, 4) or x['n'].startswith('Premier'): continue
        r = re.match(r"(.+?)'s ", x['n']); s, own = SIDE.get(r and r.group(1)), []
        if x['inv'] == 12 and x['n'].startswith('Insignia of the '): own = [P[str(gi['A' if x['n'].endswith('Alliance') else 'H'])]]
        elif x['inv'] == 16: own = [y for y in new if y['inv'] == 16 and (y['n'] == 'Premier ' + x['n'] or r.group(1) != 'Sergeant')]
        elif x['inv'] == 2: own = [y for y in new if y['inv'] == 2 and SIDE[re.match(r"Premier (.+?)'s", y['n']).group(1)] == s]
        elif x['c'] == 4 and x.get('cmn'): own = [y for y in new if y.get('cmn') in [x['cmn'], *x['cmn'].split(', ')] and slot(y) == slot(x) and y['q'] == (4 if x['q'] == 4 else 3) and side[y['cmn'], y['n'].split("'s ")[-1].split()[0 if y['q'] == 4 else 1]] == s]
        elif x['c'] == 4 and x['inv'] == 9: own = [y for y in new if y['q'] == 3 and y['inv'] == 9 and y['s'] == x['s'] and side[y['cmn'], y['n'].split()[1]] == s]   # (for every class that wears it)
        elif s: own = [y for y in new if y['c'] == x['c'] and y['s'] == x['s'] and y['inv'] == x['inv'] and SIDE.get(re.match(r"Premier (.+?)'s|", y['n']).group(1)) == s]
        if own: out[x['id']] = {'fv': [link(y) for y in {y['n']: y for y in own}.values()]}
    return out


def main(write):
    ip = os.path.join(PUB, 'item/data/index.json'); ix = read(ip); F = {f: read(f) for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json')))}
    P = {i: x for d in F.values() for i, x in d.items()}; bad = []
    for i, w in want(P).items():
        x, n = P[str(i)], ix['i'][str(i)]; was = json.dumps([x, n])
        if 'src' in w: x['src'] = w['src']; n[8] = n[8] & 128 | (8 if 'v' in w['src'] else 64)
        if 'use' in w: x.setdefault('use', {}).update(w['use'])
        for k in ('hp', 'fv'):
            if k in w: x[k] = w[k]
        if 'fv' in w and len(n) < 13: n.append(1)   # (a page, but not in the lists beside Forever's)
        if json.dumps([x, n]) != was: bad.append(x['n'])
    if write and bad:
        for f, d in F.items(): open(f, 'w', encoding='utf-8').write(dump(d))
        open(ip, 'w', encoding='utf-8').write(dump(ix))
    old = [x['n'] for x in P.values() if x.get('pr') and x['c'] in (2, 4) and not x.get('fv') and x['inv'] != 19 and not x['n'].startswith('Premier')]
    if old: print("Classic's rank gear without a way to Forever's:", len(old), old[:12])
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; bad = main(not check); print('PvP gear:', len(bad), 'pages say something else' if check else 'pages changed', bad[:5])
    if check and bad: sys.exit(1)
