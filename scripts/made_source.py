#!/usr/bin/env python3
"""Item pages of things people make without a recipe page, or take out of something (23 Dec: Craftsman's Writs, Waylaid Crates and camping
things, among the most listed on the auction house, said "We don't know a source for this item yet").

  python3 scripts/made_source.py [--check]                              # db_pages.py calls main() at the end of a rebuild
  python3 scripts/made_source.py --table <wowf tables>  # makes scripts/data/made.json anew

All from the game's own files (scripts/data/made.json: SpellEffect, SpellReagents, SpellLevels, SkillLineAbility of the build in it):
src.mk = [profession, skill, [[id, name, quality, icon, how many]...], [quest that sends you to a trainer [id, name, slug, level, 0, faction]...]]   camping things
src.cj = [spell, mage level]          food and water a mage conjures
src.ct = [[sealed writ, name, quality, icon, null]]   a Craftsman's Writ comes out of the sealed one of its rank; the sealed one lists them: x.in (chance null: not known)
src.pt = [[id, name, quality, icon, how many]...]   you put it together: right-click the first one with the others in your bags (Sulfuras, a Darkmoon deck); use.pt = what these become
src.st = [[class, [race...] or 0 = every race that can be one]...], or 1 = every new character   what a new character starts with (CharacterLoadout)
src.bg = [battleground, f | w | l]    from fighting there, winning a battle, or losing one: the item's own text ("Medal awarded for fighting in Arathi Basin")
src.wc = 1                            a material crate: reading the label on a Waylaid Crate turns it into one of these
use.cr = [[id, name, quality, icon, how many]...]      what to fill it with, one of these (public/waylaid-crates/data/crates.json)"""
import csv, glob, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public'); DATA = os.path.join(REPO, 'scripts/data/made.json')
SKILL = {'182': 'Herbalism', '356': 'Fishing', '393': 'Skinning', '237': 'mage'}   # SkillLine: the gathering professions have no recipe pages; 237 = Arcane
# the sealed writs' own text: "The resulting order will be for an Artisan craftsman". The writs name no rank: theirs is the level they need (10, 20, 35), as for the crates of a rank
SEALED = {262888: 10, 262889: 20, 262890: 35}


def together(read, out):
    """what you right-click with others in your bags, and they become another: out['+id'] = every way, main() takes the first this site has everything of"""
    eff = {r['ID']: r['SpellID'] for r in read('ItemEffect') if r['TriggerType'] == '0'}; by = {}
    for r in read('ItemXItemEffect'):
        if r['ItemEffectID'] in eff: by.setdefault(eff[r['ItemEffectID']], []).append(int(r['ItemID']))
    rg = {r['SpellID']: [[int(r['Reagent_%d' % k]), int(r['ReagentCount_%d' % k])] for k in range(8) if r['Reagent_%d' % k] != '0'] for r in read('SpellReagents') if r['SpellID'] in by}
    for r in read('SpellEffect'):
        if r['Effect'] == '24' and r['SpellID'] in by and r['EffectItemType'] not in out:
            need = dict(rg.get(r['SpellID'], [])); start = sorted(by[r['SpellID']]); start = [i for i in start if i in need][:1] or start   # (two things can carry the spell: Jang'thraze and an old copy of it)
            for i in start: out.setdefault('+' + r['EffectItemType'], []).append([[i, need.get(i, 1)], *([k, n] for k, n in need.items() if k != i)])


def table(src):
    read = lambda n: csv.DictReader(open(os.path.join(src, n + '.csv'), encoding='utf-8'))
    skill = {r['Spell']: r['SkillLine'] for r in read('SkillLineAbility') if r['SkillLine'] in SKILL}
    name = {r['ID']: r['Name_lang'] for r in read('SpellName') if r['ID'] in skill}; lv = {r['SpellID']: int(r['SpellLevel']) for r in read('SpellLevels') if r['SpellID'] in skill}
    rg = {r['SpellID']: [[int(r['Reagent_%d' % k]), int(r['ReagentCount_%d' % k])] for k in range(8) if r['Reagent_%d' % k] != '0'] for r in read('SpellReagents') if r['SpellID'] in skill}
    out = {}
    for r in read('SpellEffect'):
        s = r['SpellID']
        if r['Effect'] != '24' or s not in skill: continue
        if skill[s] == '237' and name[s] in ('Conjure Food', 'Conjure Water'): out[r['EffectItemType']] = ['mage', name[s], lv[s]]
        elif skill[s] != '237' and rg.get(s): out[r['EffectItemType']] = [SKILL[skill[s]], name[s], rg[s]]
    together(read, out)
    # what a new character starts with
    race = {int(r['PlayableRaceBit']): r['Name_lang'] for r in read('ChrRaces') if r['PlayableRaceBit'] != '-1'}; cls = {r['ID']: r['Name_lang'] for r in read('ChrClasses')}
    lo = {r['ID']: (cls[r['ChrClassID']], *(race[b] for b in range(64) if (int(r['Racemask_0']) & 0xffffffff | int(r['Racemask_1']) << 32) >> b & 1)) for r in read('CharacterLoadout') if r['Purpose'] == '9'}
    can, own = {}, {}
    for c, *rs in lo.values(): can.setdefault(c, set()).update(rs)
    for r in read('CharacterLoadoutItem'):
        if r['CharacterLoadoutID'] in lo: c, *rs = lo[r['CharacterLoadoutID']]; own.setdefault(r['ItemID'], {}).setdefault(c, set()).update(rs)
    sky = lambda l: sorted({'Skyborne' if 'Skyborne' in x else x for x in l})
    for i, w in own.items(): out['*' + i] = 1 if w == can else [[c, 0 if rs == can[c] else sky(rs)] for c, rs in sorted(w.items())]
    return out


def battle(x):
    t = ' '.join(str(r[0]) for r in x.get('tt') or []); m = re.search(r'"(Medal awarded for fighting|Proof of (?:winning a battle|victory)) in ([^"]+)"', t)
    if m: return [m[2], 'f' if m[1][0] == 'M' else 'w']
    m = re.match(r'(.+) Ribbon of Sacrifice$', x['n'])   # ("Second Place"; the quest that takes it: "even when victory is not achieved")
    return [m[1], 'l'] if m and '"Second Place"' in t else None


def main(write):
    ip = os.path.join(PUB, 'item/data/index.json'); idx = json.load(open(ip, encoding='utf-8')); I = idx['i']; made = json.load(open(DATA, encoding='utf-8'))
    card = lambda i, *more: [int(i), *I[str(i)][:3], *more]
    files = {f: json.load(open(f, encoding='utf-8')) for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json')))}
    item = {i: x for d in files.values() for i, x in d.items()}; teach = {}
    for f in glob.glob(os.path.join(PUB, 'quest/data/q[0-9][0-9].json')):
        for i, q in json.load(open(f, encoding='utf-8')).items():
            if q['n'].startswith('Camping 101: '): teach.setdefault(q['n'][13:], []).append((q.get('d') or '', [int(i), q['n'], q['sl'], q['lv'], 0, q.get('f') or '']))
    writs = {s: sorted((card(i, None) for i, x in item.items() if x['n'].startswith("Craftsman's Writ: ") and x['il'] == 1 and x['rl'] == rl), key=lambda c: c[1]) for s, rl in SEALED.items()}
    crates = {str(c['id']): [card(i, n) for i, n in c['b']] for c in json.load(open(os.path.join(PUB, 'waylaid-crates/data/crates.json'), encoding='utf-8'))['crates']}
    want, into = {}, {}
    for i, m in made.items():
        if i[0] == '*': continue
        if i[0] == '+':   # only where nothing else is known, and only with things this world has
            m = next((l for l in m if all(str(a) in item for a, n in l)), None); x = item.get(i[1:])
            if m and x and not x.get('sod') and '(DND)' not in x['n'] and 'Azzinoth' not in x['n'] and not set(x.get('src') or {}) - {'pt', 'gq'}:
                want[i[1:]] = ({'pt': [card(*r) for r in m]}, {}, None, 4)
                for a, n in m: into.setdefault(str(a), []).append(card(i[1:]))
            continue
        if i not in item: continue
        if m[0] == 'mage': want[i] = ({'cj': m[1:]}, {}, None, 64); continue
        need = [re.match(r'Requires %s \((\d+)\)' % m[0], t[0]) for t in item[i].get('tt') or []]; need = [int(n[1]) for n in need if n]
        want[i] = ({'mk': [m[0], need[0] if need else 0, [card(*r) for r in m[2]], sorted((q for d, q in teach.get(m[0], []) if item[i]['n'] in d), key=lambda q: q[0])]}, {}, None, 4)
    for s, l in writs.items():
        want[str(s)] = ({}, {}, l, 0)
        for c in l: want[str(c[0])] = ({'ct': [card(s, None)]}, {}, None, 16)
    for i, l in crates.items():
        if i in item: want[i] = ({'wc': 1}, {'cr': l}, None, 16)
    for i, m in made.items():
        if i[0] == '*' and i[1:] in item and not set(item[i[1:]].get('src') or {}) - {'st', 'pt', 'gq'}: w = want.get(i[1:], ({}, {}, None, 0)); want[i[1:]] = (w[0] | {'st': m}, w[1], w[2], w[3] | 64)
    for i, x in item.items():
        b = battle(x)
        if b and not set(x.get('src') or {}) - {'bg', 'gq'}: want[i] = ({'bg': b}, {}, None, 64)
    for i, l in into.items(): w = want.get(i, ({}, {}, None, 0)); want[i] = (w[0], w[1] | {'pt': sorted(l, key=lambda c: c[1])}, w[2], w[3])
    bad = []
    for f, d in files.items():
        n = len(bad)
        for i, x in d.items():
            s0, u0 = x.get('src') or {}, x.get('use') or {}; s, u, inside, bit = want.get(i, ({}, {}, None, 0))
            s1 = {k: v for k, v in s0.items() if k not in ('mk', 'cj', 'wc', 'pt', 'st', 'bg') and not (k == 'ct' and v[0][0] in SEALED)} | s; u1 = {k: v for k, v in u0.items() if k not in ('cr', 'pt')} | u
            if s0 == s1 and u0 == u1 and (inside is None or x.get('in') == inside) and I[i][8] & bit == bit: continue
            bad.append(x['n'])
            for k, v in (('src', s1), ('use', u1)):
                if v: x[k] = v
                else: x.pop(k, None)
            if inside: x['in'] = inside
            I[i][8] |= bit
        if write and len(bad) > n: open(f, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':'), ensure_ascii=False))
    if write and bad: json.dump(idx, open(ip, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv:
        t = table(sys.argv[sys.argv.index('--table') + 1]); open(DATA, 'w', encoding='utf-8').write('{\n' + ',\n'.join('%s:%s' % (json.dumps(k), json.dumps(t[k], separators=(',', ':'))) for k in sorted(t, key=lambda k: ('' if k[0].isdigit() else k[0], int(k.strip('*+'))))) + '\n}\n'); print(len(t), 'things'); sys.exit()
    check = '--check' in sys.argv; bad = main(not check); print(', '.join(bad[:40])); print(len(bad), 'items', 'say something else than the game\'s files' if check else 'changed')
    if check and bad: sys.exit(1)
