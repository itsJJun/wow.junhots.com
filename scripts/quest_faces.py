#!/usr/bin/env python3
"""Quest pages: the small round picture of a person or monster is its own (24 Dec: 300 of them showed another creature, because the number of the person was
taken for the number of the picture; Garion Wendell, who has none, had somebody else's).

  python3 scripts/quest_faces.py [--check]     # after every other quest script: `d` on q.s, q.t, their `os`, the steps and who drops it

d = the picture (Blizzard's display id) public/data/npcs.json has for that person, row[4]; 0 = none, the page draws a "!" then. A picture of ours stays where the card has none."""
import glob, json, os, sys

PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')
rd = lambda p: json.load(open(p, encoding='utf-8'))
_N = None


def face(i, d=0):
    """the picture of npc i; d = what the page has now"""
    global _N
    _N = _N or rd(os.path.join(PUB, 'data/npcs.json'))['n']; r = _N.get(str(i)) or []
    return (r[4] if len(r) > 4 else 0) or (0 if d == i else d)


def walk(o, bad):
    if isinstance(o, dict):
        if o.get('id') and 'd' in o and o.get('n') and o.get('k', 'n') in ('n', 'k') and not o.get('o') and isinstance(o['d'], int):
            d = face(o['id'], o['d'])
            if d != o['d']: bad.append('%s: picture %s, not %s' % (o['n'], o['d'], d)); o['d'] = d
        for v in o.values(): walk(v, bad)
    elif isinstance(o, list):
        for v in o: walk(v, bad)


def main(write):
    bad = []
    for f in sorted(glob.glob(os.path.join(PUB, 'quest/data/q[0-9][0-9].json'))):
        d = rd(f); n = len(bad)
        for q in d.values(): walk([q.get('s'), q.get('t'), q.get('o')], bad)
        if write and len(bad) > n: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; b = main(not check); print('\n'.join(b[:8] + ['%d pictures of somebody else on the quest pages%s' % (len(b), '' if check else ', put right')])); sys.exit(1 if check and b else 0)
