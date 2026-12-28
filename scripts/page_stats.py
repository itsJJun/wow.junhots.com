#!/usr/bin/env python3
"""Forever's own gear that Gear upgrades does not have yet: its numbers, read from the page's own lines (28 Dec). 530 Premier PvP pieces and The Watchers'
rings said "Not rated: no stats for this one in our gear data" under a list of their stats.

  python3 scripts/page_stats.py [--check]    # after new_items.py, rep_sellers.py and pvp_gear.py; db_pages.py calls main() on a rebuild
  python3 scripts/page_stats.py --same       # how the numbers read here stand to our gear data's, on every item both know

First the spell power of 32 caster weapons whose page lacked it (scripts/data/caster-weapons.json: [spell power] or [spell damage, healing]). The game
doesn't print it as a stat: it follows from the item's flags (ItemSparse Flags_4 0x100 with 0x200 or 0x400) and RandPropPoints at its item level and
quality, b: spell power 2b, or healing 3.762b and a third of it as spell damage. The rule gives the number shown on all 63 pages that had one.

Only things with a known source and an id of Forever's (over 200,000): older pieces the gear data leaves out are left out here too."""
import glob, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from db_pages import STATBITS, STN
from effect_items import effect
from recipe_skill import PUB, dump, read
KEY = {n: k for k, n in STN.items() if n[0] != '%'}
KEY.update({'Spell Healing': 'splheal', 'Mana Regeneration per 5 sec': 'manargn', 'Health Per 5 Sec.': 'healthrgn', 'Spell Piercing': 'splpen'})
PC = {n: k for k, n in STN.items() if n[0] == '%'}
PCT = {'Critical Strike': ('critPct', 14), 'Hit': ('hitPct', 10), 'Dodge': ('dodgePct', 12), 'Parry': ('parryPct', 15), 'Block': ('blockPct', 5)}   # so much rating is 1% (new_items.py)


def numbers(x):
    """-> (st, w, False when a line is not a number the scores know)"""
    st, w, sure, dmg = {}, None, True, None
    for l in x['tt']:
        m = re.match(r'\+(\d+) (.+)$', l[0]); a = re.match(r'([\d,]+) Armor$', l[0]); d = re.match(r'\((\d+(?:\.\d+)?) damage per second\)', l[0]); g = re.match(r'(\d+) - (\d+) Damage$', l[0]); s = re.search(r'Speed (\d\.\d+)', ' '.join(l[2:]))
        if s: w = [0, float(s.group(1))]
        if g: dmg = (int(g.group(1)) + int(g.group(2))) / 2
        if d and w: w[0] = float(d.group(1))
        if a: st['armor'] = int(a.group(1).replace(',', ''))
        e = re.match(r'(?:Equip: |\+)?(\d+\.?\d*)(%.+)$', l[0])
        if e and e.group(2) in PC: st[PC[e.group(2)]] = float(e.group(1))
        if not m: continue
        v, n = int(m.group(1)), m.group(2)
        if n in KEY: st[KEY[n]] = st.get(KEY[n], 0) + v
        elif n in PCT: st[PCT[n][0]] = round(v / PCT[n][1], 2)
        elif ' Vs ' not in n and not n.endswith(' Skill'): sure = False
    if w and dmg: w[0] = round(dmg / w[1], 2)
    return st, w, sure


CW = {i: [(v[0], 'Spell Power')] if len(v) == 1 else [(v[0], 'Spell Damage'), (v[1], 'Healing')] for i, v in read(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'caster-weapons.json')).items()}


def caster_lines(x):
    """the lines a caster weapon still lacks, after its last stat -> True when there were any"""
    new = [['+%d %s' % l, 'g', '', 'Worked out from the item level, the way the game does it'] for l in CW.get(str(x['id']), [])]
    if not new or any(re.match(r'\+\d+ (Spell Power|Spell Damage|Healing)$', l[0]) for l in x['tt']): return False
    at = max(k for k, l in enumerate(x['tt']) if re.match(r'\+\d+ |\([\d.]+ damage per second', l[0])) + 1
    x['tt'][at:at] = new; return True


def pages():
    return {f: read(f) for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json')))}


def main(write):
    ip = os.path.join(PUB, 'item/data/index.json'); ix, F, bad = read(ip), pages(), []
    for d in F.values():
        for i, x in d.items():
            if caster_lines(x): bad.append(x['n'])
            if int(i) < 200000 or x.get('c') not in (2, 4) or not x.get('inv') or x.get('fv') or x.get('sod') or not x.get('src') or x.get('st') and not x.get('rd'): continue
            st, w, sure = numbers(x)
            if not set(st) - {'armor'}: continue
            new = {'st': st, 'rd': 1, **({'w': w} if w else {}), **({'fx': 1} if not sure or x['inv'] == 28 or any(effect(l[0]) for l in x['tt']) else {})}   # (rd: read here; fx: db.js says "effect not counted")
            n = ix['i'][i]; bits = sum(1 << k for k, keys in enumerate(STATBITS) if any(st.get(y) for y in keys))
            if any(x.get(k) != v for k, v in new.items()) or n[10] != bits: x.update(new); n[10] = bits; bad.append(x['n'])
    if write and bad:
        for f, d in F.items(): open(f, 'w', encoding='utf-8').write(dump(d))
        open(ip, 'w', encoding='utf-8').write(dump(ix))
    return bad


if __name__ == '__main__':
    if '--same' in sys.argv:
        same = other = 0
        for d in pages().values():
            for x in d.values():
                if x.get('c') not in (2, 4) or not x.get('st') or x.get('rd'): continue
                st, w, _ = numbers(x); far = {k: (st.get(k), v) for k, v in x['st'].items() if abs(st.get(k, 0) - v) > (.03 if k.endswith('Pct') else 0)}
                far.update({k: (v, None) for k, v in st.items() if k not in x['st'] and k != 'armor'})
                if w and x.get('w') and abs(w[0] - x['w'][0]) > .3: far['dps'] = (w[0], x['w'][0])
                if far: other += 1; print(x['id'], x['n'], far) if other < 25 else 0
                else: same += 1
        print(same, 'the same,', other, 'not'); sys.exit()
    check = '--check' in sys.argv; bad = main(not check); print('page stats:', len(bad), 'pages without their numbers' if check else 'changed', bad[:5])
    if check and bad: sys.exit(1)
