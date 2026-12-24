#!/usr/bin/env python3
"""Quest pages and Dungeons: the things a quest gives or asks for, and what drops, carry the name, icon, quality and numbers of their own item page.

  python3 scripts/quest_items.py            # puts them right (quest_official.py calls it)
  python3 scripts/quest_items.py --check    # changes nothing, lists what is wrong and exits 1 (site-checks)

23 Dec: 31 rewards had no page yet when the quest pages were made and stood there as "Item 219927" (Emerald Chip, on 50 quests); a few had
Classic's name (Elixir of Lion's Strength is Elixir of Minor Strength on Forever); 298 pieces of armor and weapons showed no slot and no
numbers, because only gear the best-in-slot tables know had them. A reward the game has no name for (213121) is not shown.
24 Dec: 21 items said nothing about a quest that needs them (Cursed Eye of Paleth, Fool's Stout): the item page names it now ("Needed for quests").
On Dungeons 105 drops and rewards had the wrong color (blue for green and the other way round) and 180 no level."""
import glob, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from recipe_skill import PUB, dump, put, read
SLOT = {'Head', 'Neck', 'Shoulder', 'Back', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet', 'Finger', 'Trinket', 'Main Hand', 'Off Hand', 'One-Hand', 'Two-Hand', 'Ranged', 'Thrown', 'Relic', 'Held In Off-hand', 'Shirt', 'Tabard'}
ONE = {'Staves': 'Staff', 'Miscellaneous': '', 'Cosmetic': '', 'Fishing Pole': 'Fishing Pole', 'Thrown': 'Thrown'}


def kind(ty): return ONE[ty] if ty in ONE else re.sub(r'^(One|Two)-Handed ', '', ty).rstrip('s') if ty not in ('Cloth', 'Leather', 'Mail', 'Plate') else ty


def gear(x):
    """[slot, type, stats, 'dps|speed'] from the item page's own tooltip"""
    t = [l[0] for l in x['tt']]
    slot = next((l for l in t if l in SLOT), '')
    st = [l for l in t if re.match(r'[\d,]+ Armor$', l)] + [l for l in t if re.match(r'\+\d', l)] + [l[7:] if re.match(r'Equip: [\d.]+% (Hit|Crit|Dodge|Parry|Block)$', l) else '' for l in t]
    d = next((m[1] for l in t if (m := re.match(r'\(([\d.]+) damage per second\)', l))), None)
    v = next((m[1] for l in x['tt'] if len(l) > 2 and (m := re.match(r'Speed ([\d.]+)', l[2]))), None)
    st = [('+' + l if '%' in l else l).replace('Mana Regeneration per 5 sec', 'Mana per 5').replace('Spell Healing', 'Healing') for l in st if l][:7]
    return [slot, kind(x['ty']), st, '%s|%s' % (d, v.rstrip('0').rstrip('.')) if d and v else '']


def main(write):
    I = read(os.path.join(PUB, 'item/data/index.json'))['i']; P, bad, out = {}, [], {}
    for f in glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json')): P.update(read(f))
    need = {}   # item -> the quests that ask for it
    for f in sorted(glob.glob(os.path.join(PUB, 'quest/data/q[0-9][0-9].json'))):
        D = read(f); n = len(bad)
        for x in D.values():
            for o in x.get('o') or []:
                if o.get('k') == 'i' and str(o['id']) in P: need.setdefault(str(o['id']), []).append([x['id'], x['n'], x['sl'], x['lv'], o.get('c') or 1, x.get('f') or ''])
        for x in D.values():
            for k in ('rg', 'rc'):
                keep = [r for r in x.get(k) or [] if str(r[0]) in I or not re.match(r'Item \d+$', r[1])]
                if keep != (x.get(k) or []): bad.append('quest %s gives a thing without a name' % x['id']); x[k] = keep
                if k in x and not keep: del x[k]
            for r in (x.get('rg') or []) + (x.get('rc') or []):
                i = str(r[0]); y = I.get(i); was = json.dumps(r)
                if not y: continue
                r[1], r[2] = y[0], y[1]; r[3] = y[2] or r[3]
                if i in P and P[i]['c'] in (2, 4) and not r[4]: r[4:8] = gear(P[i])
                if json.dumps(r) != was: bad.append('quest %s: %s | was %s' % (x['id'], r, was))
            for o in x.get('o') or []:
                y = I.get(str(o.get('id'))) if o.get('k') == 'i' else None
                if y and (o['n'] != y[0] or y[2] and o.get('ic') != y[2]): bad.append('quest %s asks for %s | was %s' % (x['id'], y[0], o['n'])); o['n'] = y[0]; o['ic'] = y[2] or o.get('ic')
        if len(bad) > n: out[f] = dump(D)
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        D = read(f); n = len(bad)
        for i, x in D.items():
            for r in need.get(i, []):
                u = x.get('use') or {}; q = u.get('q') or []
                if any(a[0] == r[0] or (a[1], a[5]) == (r[1], r[5]) for a in q) or (u.get('sq') or [0])[0] == r[0]: continue   # one line per name and side
                bad.append('item page: %s is needed for %s' % (x['n'], r[1])); u['q'] = q + [r]; x['use'] = u
        if len(bad) > n: out[f] = dump(D)
    f = os.path.join(PUB, 'dungeons/data/dungeons.json'); D = read(f); n = len(bad)
    for i, w in D['it'].items():
        y = I.get(i); was = json.dumps(w)
        if not y: continue
        w[0], w[1], w[2] = y[0], y[1], y[2] or w[2]
        if not isinstance(w[3], str): w[3] = ''
        if y[4] > 1 or w[4] > 1: w[4] = y[4]
        if json.dumps(w) != was: bad.append('Dungeons: %s | was %s' % (w, was))
    if len(bad) > n: out[f] = dump(D)
    if write: put(out)
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; bad = main(not check)
    print('\n'.join(b[:260] for b in (bad if '-v' in sys.argv else bad[:12]))); print(len(bad), 'quest items', 'are not what their item page says' if check else 'put right')
    if check: sys.exit(1 if bad else 0)
