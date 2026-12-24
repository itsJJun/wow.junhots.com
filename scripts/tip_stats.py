#!/usr/bin/env python3
"""Item tooltips that left out a stat the page itself counts (24 Dec): 167 caster weapons had no Spell Power or Healing line (Staff of
Wild Beasts: +52 Spell Power), and 56 pieces from the new dungeons had no slot, no armor and no "Binds when picked up".

  python3 scripts/tip_stats.py [--check]     # public/item/data/i*.json, after db_pages.py; then item_changes.py (the recipe pages' copies)

The numbers are the item's own "st" and "w", which Gear upgrades scores with: a caster weapon's spell power is not in Blizzard's item list,
the game works it out from the item level (checked against the game, 26 Nov)."""
import glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from db_pages import BIND, SLOT, STN
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOW = 'Worked out from the item level, the way the game does it'
CAST = ('splpwr', 'spldmg', 'splheal')


def put(x):
    """the lines that are missing, in the game's order; returns True when something changed"""
    tt, st = x.get('tt'), x.get('st') or {}
    if tt is None or x['c'] not in (2, 4): return False
    was, has = json.dumps(tt), lambda *w: any(any(k in str(l[0]) for k in w) for l in tt)
    slot = SLOT.get(x.get('inv'))
    if slot and not any(l[0] == slot for l in tt):   # a tooltip that starts in the middle: bind, slot and kind, armor or damage first
        top = [l for l in tt if str(l[0]).startswith(('Binds ', 'Unique'))]; rest = [l for l in tt if l not in top]
        if not top and x.get('bd') in BIND: top = [[BIND[x['bd']], 'w']]
        kind = x.get('ty') or '' if x['c'] == 2 or (x['s'] in (1, 2, 3, 4, 6) and x['inv'] not in (2, 11, 12, 16)) else ''
        tt = top + [[slot, 'w', kind]] + rest
        if x.get('w'):
            for l in tt:
                if 'damage per second' in str(l[0]) and len(l) < 3 and not any('Speed' in str(m[2]) for m in tt if len(m) > 2): l.append('Speed %.2f' % x['w'][1])
    if st.get('armor') and not has(' Armor'):
        at = next(i for i, l in enumerate(tt) if l[0] == slot) if slot else -1; tt.insert(at + 1, ['{:,} Armor'.format(round(st['armor'])), 'w'])
    at = [i for i, l in enumerate(tt) if l[0] == slot or str(l[0]).endswith((' Armor', 'damage per second)', ' Block'))]
    add = [['%+g %s' % (st[k], STN[k]), 'w'] for k in ('sta', 'int', 'spi', 'str', 'agi') if st.get(k) and not has(STN[k])]
    tt[at[-1] + 1 if at else 0:0] = add
    if st.get('exprtng') and not has('Expertise', 'Dodged or Parried'):
        at = [i for i, l in enumerate(tt) if str(l[0]).startswith('+')]; tt[at[-1] + 1 if at else 0:0] = [['+%g Expertise' % st['exprtng'], 'g']]
    if x['c'] == 2:
        new = [['+%g %s' % (st[k], STN[k]), 'g', '', HOW] for k in CAST if st.get(k) and not has('+%g Spell' % st[k], '+%g Heal' % st[k], 'up to %g' % st[k])]
        at = [i for i, l in enumerate(tt) if str(l[0]).startswith('+') and l[1] == 'w' or 'damage per second' in str(l[0]) or l[0] == slot]
        tt[at[-1] + 1 if at else 0:0] = new
    x['tt'] = tt
    return json.dumps(tt) != was


def cards(items):
    """a hover card (public/data/items.json), a tooltip and Gear upgrades say the same number for the same stat (board, 24 Dec)"""
    out = []
    for i, y in json.load(open(os.path.join(REPO, 'public/data/items.json'), encoding='utf-8'))['i'].items():
        t = ' ~ '.join(str(l[0]) for l in (items.get(i) or {}).get('tt') or []).replace(',', '')
        for s in y[6] if t else []:
            m = re.match(r'[+-]?([\d.]+)(%?) ?(.*)$', s.replace(',', ''))
            if m[2] or m[3] == 'Expertise' and 'Dodged or Parried' in t: continue   # (hit and crit: the game's tooltip gives the rating, the card the percent)
            if not re.search(r'(?<![\d.])' + re.escape(m[1]) + r'(?![\d])', t): out.append('%s: card %s' % (y[0], s))
    return out


def main(write):
    out, items = [], {}
    for f in sorted(glob.glob(os.path.join(REPO, 'public/item/data/i[0-9][0-9].json'))):
        d = json.load(open(f, encoding='utf-8')); n = len(out)
        out += [x['n'] for x in d.values() if put(x)]
        items.update(d)
        if write and len(out) > n: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return out + cards(items)


if __name__ == '__main__':
    check = '--check' in sys.argv; bad = main(not check)
    print(len(bad), 'item tooltips leave out a stat, or say another number than the hover card' if check else 'item tooltips changed', '; '.join(bad[:4]))
    if check and bad: sys.exit(1)
