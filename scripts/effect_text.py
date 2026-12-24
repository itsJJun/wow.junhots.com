#!/usr/bin/env python3
"""What an item does when you eat, drink, use or wear it, where a number in the game's text could not be filled in (24 Dec): 500 item pages
left the whole line out, 245 foods and drinks among them ("Use: Restores 1218 health over 30 sec").

  python3 scripts/effect_text.py [--check]            # public/item/data/i*.json from scripts/data/item-effects.json; after db_pages.py
  python3 scripts/effect_text.py --table <csv folder> <the older build's folder>  # the table anew (before the script ran on the pages): Spell, SpellName, SpellEffect, SpellMisc, SpellDuration, SpellAuraOptions,
                                                       # SpellRadius, SpellTargetRestrictions, SpellItemEnchantment, ItemEffect, ItemXItemEffect (wago.tools)

db_pages.SpellText fills in the plain numbers. This one knows the rest of the game's marks: another spell's text ($@spelldesc1127), food and drink
that count per 5 seconds, stacks ($u), a radius ($a), most targets ($i), a kit's enchant ($ec1) and "only with this talent" parts (left out).
A text that changes with your level, or a mark nobody knows, stays out: no guess."""
import collections, glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import db_pages
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(REPO, 'scripts/data/item-effects.json')
KIND = ((1, 'Equip: '), (0, 'Use: '), (2, 'Chance on hit: '))


class Text(db_pages.SpellText):
    def __init__(self, folder):
        db_pages.OWN = db_pages.EXTRA = folder
        super().__init__()
        rows = lambda n: db_pages.rows(os.path.join(folder, n + '.csv'))
        self.rad = {r['ID']: float(r['Radius']) for r in rows('SpellRadius')}
        base = lambda r: r['DifficultyID'] in ('0', '')
        self.stack = {int(r['SpellID']): int(r['CumulativeAura'] or 0) for r in rows('SpellAuraOptions') if base(r)}
        self.charge = {int(r['SpellID']): int(r['ProcCharges'] or 0) for r in rows('SpellAuraOptions') if base(r)}
        self.most = {int(r['SpellID']): int(r['MaxTargets'] or 0) for r in rows('SpellTargetRestrictions') if base(r)}
        self.ench = {r['ID']: r for r in rows('SpellItemEnchantment')}

    def val(self, sp, key, i):
        e = self.eff.get(sp, {}).get(i - 1)
        if key == 'o' and e and e['EffectAura'] in ('84', '85') and not int(e['EffectAuraPeriod'] or 0):   # food and drink: so much per 5 seconds
            d = self.dur.get(sp, 0); v = abs(float(e['EffectBasePointsF'] or 0)) * d / 5000.0
            return format(int(v + .5), ',') if d else None   # (the game shows whole numbers from 1000 on; one form everywhere)
        if key == 'u': return str(self.stack[sp]) if self.stack.get(sp) else None
        if key == 'i': return str(self.most[sp]) if self.most.get(sp) else None
        if key == 'n': return str(self.charge[sp]) if self.charge.get(sp) else None
        if key in ('a', 'r'): r = e and (self.rad.get(e['EffectRadiusIndex_0']) or self.rad.get(e['EffectRadiusIndex_1'])); return '%g' % r if r else None
        return super().val(sp, key, i)

    def part(self, sp, key, i, by):
        v = self.val(sp, key, i); return re.sub(r'[\d,.]+', lambda m: '%g' % (float(m.group().replace(',', '')) / by), v) if v else '$?'

    def plain(self, sp, key, i):
        v = '%g' % (self.dur.get(sp, 0) / 1000.0) if key == 'd' else super().val(sp, key, i)
        return v if v and v != '0' else 'X'

    def raw(self, sp, deep=0):
        """the text with other spells' texts put in, every mark with the spell it belongs to"""
        d = self.desc.get(sp) or ''
        d = re.sub(r'\$@spelldesc(\d+)(?:\|[^$]*$)?', lambda m: '\0' + m.group(1) + '\0', d)
        for _ in range(4): d = re.sub(r'\$\?!?(?:pc|a|s|c|q)\d+(?:[|&]!?(?:pc|a|s|c|q)\d+)*\[[^\[\]]*\]\[([^\[\]]*)\]', r'\1', d)   # only with a talent or a buff: without
        d = re.sub(r'\$(\d*)([uUiaArn])(\d?)(?![a-z])', lambda m: self.val(int(m.group(1) or sp), m.group(2).lower(), int(m.group(3) or 1)) or '$?', d)
        d = re.sub(r'\$ec(\d|im)', lambda m: self.kit(sp, m.group(1)) or '$?', d)
        d = re.sub(r'\$\{[^}]*\}', lambda m: re.sub(r'\$(\d*)([dhx])(\d?)', lambda k: self.plain(int(k.group(1) or sp), k.group(2), int(k.group(3) or 1)), m.group(0)), d)   # inside a sum: seconds, a bare number
        d = re.sub(r'\$/(\d+);(\d*)([sm])(\d?)', lambda m: self.part(int(m.group(2) or sp), m.group(3), int(m.group(4) or 1), int(m.group(1))), d)   # "$/10;s1": Rage is counted in tenths
        d = d.replace('$ghim:her;', 'them').replace('$ghis:her;', 'their').replace('$z', 'your home')   # (Hearthstone)
        d = re.sub(r'\$(?=[smMotdhx]\d?(?![a-z]))', '$%d' % sp, d)
        return re.sub('\0(\\d+)\0', lambda m: self.raw(int(m.group(1)), deep + 1) if deep < 3 else '$?', d)

    def kit(self, sp, what):
        for e in self.eff.get(sp, {}).values():
            r = self.ench.get(e['EffectMiscValue_0']) if e['Effect'] in ('53', '54', '92') else None
            if r: v = r['ItemLevelMin'] if what == 'im' else r['EffectPointsMin_%d' % (int(what) - 1)]; return v if v not in ('', '0') else None

    def text(self, sp):
        was, d = self.desc.get(sp), self.raw(sp)
        self.desc[sp] = d
        try: out = super().text(sp)
        finally: self.desc[sp] = was
        return None if not out or re.search(r'[\[\]$|{}]', out) else re.sub(r'\s+([.,])', r'\1', out)


PL = re.compile(r'\$\?\$PL([<>])(\d+)\[([^\]]*)\]((?:\?\$PL[<>]\d+\[[^\]]*\])*)\[([^\]]*)\]')


def at_level(d, lv):
    """the text a character of this level reads: "$?$PL<24[6]?$PL<38[11][20]" """
    def pick(m):
        for sign, n, t in [(m.group(1), m.group(2), m.group(3))] + re.findall(r'\?\$PL([<>])(\d+)\[([^\]]*)\]', m.group(4)):
            if (lv < int(n)) if sign == '<' else (lv > int(n)): return t
        return m.group(5)
    return PL.sub(pick, d)


def by_level(T, sp):
    """what a camping thing gives, level by level: the lines at 60 and [[from level, its words, short], ...]"""
    was, rows, tt = T.desc[sp], [], None
    try:
        for lv in range(1, 61):
            T.desc[sp] = at_level(was, lv).replace(' ] Armor', '] Armor')
            tt = [T.text(sp)]; m = tt[0] and re.search(r'nearby (?:to (?:gain|regenerate) )?(.+?), mutually exclusive', tt[0])
            if not m: return None
            if not rows or rows[-1][1] != m.group(1):
                short = re.sub(r'(\d+) increase to', r'\1 to', m.group(1).replace('increased ', '')); short = re.sub(r'(?<![\w+])(\d+)(?= (?!sec))', r'+\1', short)
                short = re.sub(r',? and (?=\+)', ', ', short).replace(' to all ', ' all ')   # (one line on a phone: "+211 Armor, +9 all stats, +12 all resistances", designer 24 Dec)
                rows.append([lv, m.group(1), short])
    finally: T.desc[sp] = was
    a, b = tt[0].split(' Requires a Campfire', 1) if ' Requires a Campfire' in tt[0] else (tt[0], None)
    return [a] + (['Requires a Campfire' + b] if b else []), rows


norm = lambda t: re.sub(r'[\s,.]+', '', t.lower()).replace('yards', 'yd').replace('yard', 'yd').replace('yds', 'yd')
wait = lambda cd: ' (%s Cooldown)' % ('%d Hr' % (cd // 3600) if cd % 3600 == 0 else ' '.join(p for p in ('%d Min' % (cd // 60) if cd >= 60 else '', '%d Sec' % (cd % 60) if cd % 60 else '') if p)) if cd > 1 else ''


def table(folder, older):
    T, O = Text(folder), Text(older); items = collections.defaultdict(list); eff = {r['ID']: r for r in db_pages.rows(os.path.join(folder, 'ItemEffect.csv'))}
    for r in db_pages.rows(os.path.join(folder, 'ItemXItemEffect.csv')): items[r['ItemID']].append(r['ItemEffectID'])
    out, left, new, by = {}, [], {}, {}
    for f in shards():
        for i, x in json.load(open(f, encoding='utf-8')).items():
            if x.get('sod'): continue
            rows, lines, said = [eff[e] for e in items.get(i, []) if e in eff], [], {norm(str(l[0])): l[0] for l in x['tt']}
            for trig, pre in KIND:
                for r in rows:
                    sp = int(r['SpellID'])
                    if int(r['TriggerType']) != trig or not T.desc.get(sp): continue
                    t = T.text(sp); cd = max(int(r['CoolDownMSec'] or 0), int(r['CategoryCoolDownMSec'] or 0)) // 1000
                    cd = wait(cd) if trig == 0 else ''
                    if not x.get('nofx'):   # the page has a line: is it an older game build's?
                        o = O.text(sp); was = o and t and o != t and next((said[k] for k in said if k.startswith(norm(pre + o)) and 'lace' not in k[len(norm(pre + o)):]), None)
                        if was: new[was] = pre + t + cd
                        continue
                    if not t and '$PL' in T.desc[sp] and by_level(T, sp):
                        (a, *b), by[i] = by_level(T, sp); lines += [pre + a + cd] + b; continue
                    if not t: left.append((i, x['n'], sp, T.desc[sp][:120])); continue
                    lines.append(pre + t + cd)
            if lines: out[i] = lines
    return dict(sorted(out.items(), key=lambda t: int(t[0]))), dict(sorted(new.items())), by, left


shards = lambda: sorted(glob.glob(os.path.join(REPO, 'public/item/data/i[0-9][0-9].json')))


def put(x, lines):
    """the lines after what the item needs, before the set's name and the story in quotes"""
    tt = x['tt']; have = {norm(str(l[0])) for l in tt}; new = [[l, 'g'] for l in lines if norm(l) not in have]
    if not new: return False
    at = next((n for n, l in enumerate(tt) if l[1] == 'y' or str(l[0]).startswith('Duration:')), len(tt)); tt[at:at] = new; return True


def now(x, new):
    """a line of an older build says what the game says now (every elixir lasts an hour, heals and shields are a quarter stronger)"""
    n = 0
    for l in x['tt']:
        if l[0] in new: l[0] = new[l[0]]; n += 1
    return n > 0


KNOWN = json.load(open(DATA, encoding='utf-8')) if os.path.exists(DATA) else {'add': {}, 'new': {}, 'by': {}}


def one(x):
    """True: the page's tooltip changed"""
    i = str(x.get('id')); return any([i in KNOWN['add'] and put(x, KNOWN['add'][i]), now(x, KNOWN['new']), level(x, KNOWN['by'].get(i))])


def level(x, rows):
    """`by`: what it gives at each level (db.js: the row of your own character)"""
    if not rows or x.get('by') == rows: return False
    x['by'] = rows; return True


def main(write):
    out = []
    for f in shards():
        d = json.load(open(f, encoding='utf-8')); n = len(out)
        out += [d[i]['n'] for i in d if one(d[i])]
        if write and len(out) > n: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return out


if __name__ == '__main__':
    if '--table' in sys.argv:
        k = sys.argv.index('--table'); t, new, by, left = table(sys.argv[k + 1], sys.argv[k + 2]); one = lambda d: ',\n'.join('  %s: %s' % (json.dumps(a, ensure_ascii=False), json.dumps(b, ensure_ascii=False)) for a, b in d.items())
        open(DATA, 'w', encoding='utf-8').write('{\n "add": {\n%s\n },\n "new": {\n%s\n },\n "by": {\n%s\n }\n}\n' % (one(t), one(new), one(by)))
        print(len(t), 'items;', len(new), 'lines of an older build;', len(left), 'texts stay out:'); print('\n'.join(map(str, left[:200])))
    else:
        check = '--check' in sys.argv; bad = main(not check); print(len(bad), 'items do not say what they do' if check else 'items changed', '; '.join(bad[:4]))
        if check and bad: sys.exit(1)
