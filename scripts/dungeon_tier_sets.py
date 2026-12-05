#!/usr/bin/env python3
"""The Dungeons page's Tier 0 sets: public/dungeons/data/dungeons.json "ts".

  python3 scripts/dungeon_tier_sets.py     (run again after the dungeon data or the item pages' data is rebuilt)

Everything comes from the Forever game client's own tables (wago.tools, build WF_BUILD) and our item and quest pages:
  ItemSet 181-189          the nine Tier 0 sets and their pieces
  ItemSetSpell + Spell     the set bonuses, with the numbers filled in from SpellEffect, SpellAuraOptions, SpellMisc and
                           SpellDuration (Forever changed them: 2 to 6 pieces, new effects such as 1302698)
  our item data            each piece's slot (to sort them like the character sheet)
  our quest data           the class: every piece is handed in on that class's Tier 0.5 quests ("use" -> quest "c")
Where each piece drops is not stored here: the page reads it from the bosses' loot in dungeons.json, so the two can never
disagree.

"ts" = [[class, set id, set name, [piece ids, head to feet], [[pieces, bonus text], ...]], ...]
The game tables are fetched once into WF_DB2 (default ~/.cache/wowf-db2/<build>/).
"""
import csv, glob, json, os, re, sys, urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(REPO, 'public/dungeons/data/dungeons.json')
ITEMS = os.path.join(REPO, 'public/item/data')
QUESTS = os.path.join(REPO, 'public/quest/data')
BUILD = os.environ.get('WF_BUILD', '1.60.1.71309')
SRC = os.environ.get('WF_DB2', os.path.expanduser('~/.cache/wowf-db2/' + BUILD))
SETS = range(181, 190)                 # Dungeon Set 1 (Tier 0), one per class
SLOT = {1: 0, 3: 1, 5: 2, 20: 2, 9: 3, 10: 4, 6: 5, 7: 6, 8: 7}   # inventory type -> head, shoulder, chest, wrist, hands, waist, legs, feet


csv.field_size_limit(1 << 24)


def table(name):
    f = os.path.join(SRC, name + '.csv')
    if not os.path.exists(f):
        os.makedirs(SRC, exist_ok=True)
        url = 'https://wago.tools/db2/%s/csv?build=%s' % (name, BUILD)
        print('fetching', url)
        urllib.request.urlretrieve(url, f + '.part')
        os.replace(f + '.part', f)
    return csv.DictReader(open(f, encoding='utf-8'))


def num(x):
    x = float(x)
    return int(x) if x == int(x) else round(x, 1)


class Spells:
    """Fills in a spell description's $ tokens the way the game's tooltip does ($s1, $27779s1, $h, $d, $o1, ${...})."""

    def __init__(self):
        self.desc = {r['ID']: r['Description_lang'] for r in table('Spell')}
        self.eff = {}
        for r in table('SpellEffect'):
            if r['DifficultyID'] == '0': self.eff.setdefault(r['SpellID'], {})[int(r['EffectIndex'])] = r
        self.aura = {r['SpellID']: r for r in table('SpellAuraOptions') if r['DifficultyID'] == '0'}
        self.dur = {r['ID']: int(r['Duration']) for r in table('SpellDuration')}
        self.misc = {r['SpellID']: r for r in table('SpellMisc') if r['DifficultyID'] == '0'}

    def pts(self, sp, i):
        e = self.eff[sp][i - 1]
        if float(e['EffectRealPointsPerLevel'] or 0): sys.exit('spell %s effect %d scales with level: not supported' % (sp, i))
        return abs(float(e['EffectBasePointsF']))

    def ms(self, sp): return self.dur.get(self.misc[sp]['DurationIndex'], 0)

    def tok(self, sp, k, i):
        if k in 'sm': return num(self.pts(sp, i))
        per = int(self.eff[sp][i - 1]['EffectAuraPeriod'])   # o: the total over the whole duration
        return num(self.pts(sp, i) * self.ms(sp) / per)

    def secs(self, ms):
        s = ms / 1000
        return '%s min' % num(s / 60) if s >= 60 and s % 60 == 0 else '%s sec' % num(s)

    def text(self, sp):
        t = self.desc[sp]
        sub = lambda m: str(self.tok(m.group(1) or sp, m.group(2).lower(), int(m.group(3))))
        t = re.sub(r'\$\{([^}]*)\}', lambda m: str(num(eval(re.sub(r'\$(\d*)([smoSMO])(\d)', sub, m.group(1)), {'__builtins__': {}}))), t)
        if '$proccooldown' in t: t = t.replace('$proccooldown', str(num(int(self.aura[sp]['ProcCategoryRecovery']) / 1000)))
        if '$h' in t: t = t.replace('$h', self.aura[sp]['ProcChance'])
        t = re.sub(r'\$(\d*)d\b', lambda m: self.secs(self.ms(m.group(1) or sp)), t)
        t = re.sub(r'\$(\d*)([smoSMO])(\d)', sub, t)
        if '$' in t: sys.exit('spell %s: token left in %r' % (sp, t))
        t = t.strip()
        return t if t.endswith('.') else t + '.'


def main():
    D = json.load(open(P))
    items, quests = {}, {}
    for f in glob.glob(os.path.join(ITEMS, 'i*.json')): items.update(json.load(open(f)))
    for f in glob.glob(os.path.join(QUESTS, 'q*.json')): quests.update(json.load(open(f)))
    sets = {int(r['ID']): (r['Name_lang'], [int(r['ItemID_%d' % k]) for k in range(17) if int(r['ItemID_%d' % k])])
            for r in table('ItemSet') if int(r['ID']) in SETS}
    bon = {}
    for r in table('ItemSetSpell'):
        if int(r['ItemSetID']) in SETS: bon.setdefault(int(r['ItemSetID']), []).append((int(r['Threshold']), r['SpellID']))
    S = Spells()
    loot = {x[0] for d in D['d'] for b in d['b'] for x in b['l']}
    out = []
    for sid in SETS:
        name, ids = sets[sid]
        cls = set()
        for i in ids:
            it = items[str(i)]
            c = {c for q in (it.get('use') or {}).get('q', []) for c in quests[str(q[0])].get('c') or []}
            if len(c) != 1: sys.exit('%s %d: class from its quests is %r' % (name, i, c))
            cls |= c
            if i not in loot: sys.exit('%s %d: no boss in dungeons.json drops it' % (name, i))
        if len(cls) != 1: sys.exit('%s: pieces disagree on the class %r' % (name, cls))
        ids.sort(key=lambda i: SLOT[items[str(i)]['inv']])
        if [SLOT[items[str(i)]['inv']] for i in ids] != list(range(8)): sys.exit('%s: not one piece per slot' % name)
        out.append([cls.pop(), sid, name, ids, [[n, S.text(sp)] for n, sp in sorted(bon[sid], key=lambda b: (b[0], int(b[1])))]])
    D['ts'] = out
    json.dump(D, open(P, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('ts: %d sets, %d pieces, %d bonuses, %d bytes' % (len(out), sum(len(s[3]) for s in out), sum(len(s[4]) for s in out),
                                                           len(json.dumps(out, separators=(',', ':'), ensure_ascii=False))))


if __name__ == '__main__':
    main()
