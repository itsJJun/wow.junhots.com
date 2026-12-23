#!/usr/bin/env python3
"""Does a new own_weights.json look safe to take? (the daily job says so in its issue; take.sh stops when it does not)

  python3 scripts/own-weights/sane.py OLD.json NEW.json

Fails (exit 1) when a spec or level bracket went missing, a weight is not a finite number >= 0, or more than a fifth
of all weights moved by over half (an engine break, not a balance patch). Weapon speed weights may be below 0. The 4 Dec run moved 31 of 4216 values that
far (Warrior Stamina from health downtime), well under the limit.
"""
import json, math, sys

SPEED = {'speed', 'ohSpeed', 'rangedSpeed'}


def flat(o, p=''):
    if isinstance(o, dict):
        for k, v in o.items():
            if k in ('fx', 'fo'): continue   # (what item effects are worth: effects.json, only effects.py changes it)
            yield from flat(v, p + '/' + str(k))
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from flat(v, p + '/' + str(i))
    else:
        yield p, o


def check(old, new):
    bad = []
    for c, v in old['W'].items():
        for s in v:
            if s not in new['W'].get(c, {}):
                bad.append('missing %s %s' % (c, s))
    fo = dict(flat(old['W']))
    fn = dict(flat(new['W']))
    for k, x in fn.items():
        neg_ok = k.rsplit('/', 1)[-1] in SPEED     # weapon speed: below 0 means a faster weapon is better
        if isinstance(x, (int, float)) and (not math.isfinite(x) or (x < 0 and not neg_ok)):
            bad.append('bad value %s = %s' % (k, x))
    gone = [k for k in fo if k not in fn]
    if len(gone) > len(fo) // 20:
        bad.append('%d of %d weights gone' % (len(gone), len(fo)))
    num = [k for k in fo if k in fn and isinstance(fo[k], (int, float)) and isinstance(fn[k], (int, float))]
    moved = [k for k in num if abs(fn[k] - fo[k]) > max(0.3, 0.5 * abs(fo[k]))]
    print('%d weights, %d moved by over half' % (len(num), len(moved)))
    if len(moved) > len(num) // 5:
        bad.append('%d of %d weights moved by over half' % (len(moved), len(num)))
    return bad


if __name__ == '__main__':
    bad = check(json.load(open(sys.argv[1])), json.load(open(sys.argv[2])))
    for b in bad[:30]:
        print(b)
    sys.exit(1 if bad else 0)
