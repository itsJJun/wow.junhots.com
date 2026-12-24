#!/usr/bin/env python3
"""jj Gear's Sets.lua from the website's item sets (public/item/data/sets.json), so the site and jj Gear count the same
set bonuses in an upgrade verdict (board 22 Dec: one source, like Data.lua from build_gear.py).
sets.json: { "setId": [ "Name", [itemId, ...], [ [pieces, "stat=v,stat=v", "text"(, spellId)], ... ](, [line, rank]) ], ... } in set
order; [line, rank]: the profession the game asks for before the set gives its bonus (ItemSet RequiredSkill: Tailoring 300 for Bloodvine)
(the game's ItemSet / ItemSetSpell / SpellEffect for Forever; how it was made: the gear addon's tools/build_sets.py).
  python3 scripts/jjgear/build_sets.py [OUT_LUA | -]      (- or nothing: print to stdout)"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'public', 'item', 'data', 'sets.json')

def lua():
    data = json.load(open(SRC, encoding='utf-8'))
    esc = lambda t: t.replace('\\', '\\\\').replace('"', '\\"').replace('\n', ' ')
    L = ["-- Junhots Gear: item sets and their bonuses, from the game's ItemSet / ItemSetSpell / SpellEffect (Forever). Do not edit.",
         'JunhotsGearSets = {']
    for sid, (name, items, bonus, *need) in data.items():
        bs = []
        for b in bonus:
            if len(b) > 3: bs.append('{%d,"%s","%s",%d}' % (b[0], b[1], esc(b[2]), b[3]))
            else: bs.append('{%d,"%s","%s"}' % (b[0], b[1], esc(b[2])))
        L.append('[%d]={"%s",{%s},{%s}%s},' % (int(sid), esc(name), ','.join(map(str, items)), ','.join(bs), ',{%d,%d}' % tuple(need[0]) if need else ''))
    L.append('}')
    return '\n'.join(L) + '\n'

if __name__ == '__main__':
    out = lua()
    if len(sys.argv) < 2 or sys.argv[1] == '-': sys.stdout.write(out)
    else: open(sys.argv[1], 'w', encoding='utf-8').write(out)
