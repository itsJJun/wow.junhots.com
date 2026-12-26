"""Items with an effect no score counts: a Use line, a chance on hit, or an Equip line that works now and then. Their number
is too low, so the site and jj Gear say "effect not counted" instead of calling them weak (Hand of Justice: 23 Dec).

  python3 scripts/effect_items.py            writes scripts/data/effect_items.json, the ids, from the item pages' tooltips
Same test as jj Gear's Compare page (ns.ItemEffects). best_gear.py puts the ids in gx.json ("e"), apply.py in the gear file ("fx")."""
import glob, json, os, re
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# an Equip line that is no stat: it works now and then, or does damage of its own (jj Gear's ComparePage.lua has the same
# words: ns.EFFECT_WORDS). "Equip: Improves your chance to hit by 1%" is a stat; its words are not in the test
PCT = re.compile(r'\d+% chance')
WORDS = (' when ', 'chance on ', 'have a chance', 'has a chance', ' sometimes ', 'chance to strike', 'every time ', 'each time ', 'melee hit ',
         ' deal ', 'deals ', 'inflicting', 'to your melee attacks', 'to your weapon attack', 'extra time', 'your pet', 'damage done by your',
         'damage of your', 'damage dealt by your', 'critical strike chance of your', 'dying ')


def effect(line):
    lo = line.lower()
    return lo.startswith('use:') or lo.startswith('chance on hit:') or (lo.startswith('equip:') and bool(PCT.search(lo) or any(w in lo for w in WORDS)))


def season():
    """Season of Discovery's rune items: still in the game's files, not in WoW Forever (the website's list)."""
    f = os.path.join(REPO, 'scripts/data/season-items.json')
    return set(json.load(open(f))) if os.path.exists(f) else set()


def ids():
    new = os.path.join(REPO, 'scripts/data/new-items.json')   # (a page of its own, but not in the gear file, so nobody scores it: scripts/new_items.py)
    out = []; gone = season() | ({int(i) for i in json.load(open(new, encoding='utf-8'))['items']} if os.path.exists(new) else set())
    for f in sorted(glob.glob(os.path.join(REPO, 'public/item/data/i[0-9]*.json'))):
        for x in json.load(open(f, encoding='utf-8')).values():
            if x['id'] in gone or x.get('c') not in (2, 4) or not x.get('inv') or x['inv'] in (4, 18, 19, 24, 27): continue
            # (nofx: the page leaves the effect's line out, a number in it can't be filled in: Hand of Justice; a relic is
            #  its effect and nothing else)
            lines = [t[0] for t in x.get('tt') or []]
            if x.get('nofx') or any(effect(t) for t in lines) or (x['inv'] == 28 and any(t.startswith('Equip:') for t in lines)): out.append(x['id'])
    return sorted(out)


if __name__ == '__main__':
    l = ids(); open(os.path.join(REPO, 'scripts/data/effect_items.json'), 'w').write(json.dumps(l, separators=(',', ':')) + '\n'); print(len(l), 'items with an effect no score counts')
