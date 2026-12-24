"""What the game asks for before you can buy, learn or use an item (24 Dec): the item pages never said "Requires Timbermaw Hold - Revered",
"Requires Knight-Captain", "Requires Armorsmith", "Requires Hallow's End", "Duration: 1 hour" or "14 Slot Quiver", though the game's own tooltip does.

  python3 scripts/item_needs.py [--check]            # public/item/data/i*.json: the tooltip lines, "nr" [faction, standing], "pr" [rank, title]; after db_pages.py
  python3 scripts/item_needs.py --table <csv folder> # scripts/data/item-needs.json anew from ItemSparse, Faction, SpellName, Holidays, HolidayNames (.csv, wago.tools)

The table: {item: {f: [faction, standing], k: PvP rank, a: ability, h: holiday, s: A or H (one side's races only), d: seconds it lasts, b: slots of a quiver or ammo pouch}}
The game counts player vs player ranks from 5 (Private, Scout); its number 12 is rank 8, Knight-Captain or Legionnaire: the items' own names agree on all 440."""
import csv, glob, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(REPO, 'scripts/data/item-needs.json')
REP = {3: 'Neutral', 4: 'Friendly', 5: 'Honored', 6: 'Revered', 7: 'Exalted'}
RANK = [('Private', 'Scout'), ('Corporal', 'Grunt'), ('Sergeant', 'Sergeant'), ('Master Sergeant', 'Senior Sergeant'), ('Sergeant Major', 'First Sergeant'), ('Knight', 'Stone Guard'),
        ('Knight-Lieutenant', 'Blood Guard'), ('Knight-Captain', 'Legionnaire'), ('Knight-Champion', 'Centurion'), ('Lieutenant Commander', 'Champion'), ('Commander', 'Lieutenant General'),
        ('Marshal', 'General'), ('Field Marshal', 'Warlord'), ('Grand Marshal', 'High Warlord')]
rd = lambda p: json.load(open(p, encoding='utf-8'))
shards = lambda: sorted(glob.glob(os.path.join(REPO, 'public/item/data/i[0-9][0-9].json')))


def table(d):
    rows = lambda n: csv.DictReader(open(os.path.join(d, n + '.csv'), encoding='utf-8')); num = lambda r, k: int(r[k] or 0)
    F = {r['ID']: r['Name_lang'] for r in rows('Faction')}; SP = {r['ID']: r['Name_lang'] for r in rows('SpellName')}; HN = {r['ID']: r['Name_lang'] for r in rows('HolidayNames')}
    H = {r['ID']: HN.get(r['HolidayNameID']) for r in rows('Holidays')}; have = {i: x for f in shards() for i, x in rd(f).items()}; out = {}
    for r in rows('ItemSparse'):
        i, m = r['ID'], num(r, 'AllowableRace_0')
        if i not in have: continue
        v = {}
        if num(r, 'RequiredPVPRank') > 4: v['k'] = num(r, 'RequiredPVPRank') - 4
        elif r['MinFactionID'] != '0' and F.get(r['MinFactionID']) not in (None, 'Horde', 'Alliance'): v['f'] = [F[r['MinFactionID']], num(r, 'MinReputation')]
        if SP.get(r['RequiredAbility']): v['a'] = SP[r['RequiredAbility']]
        if H.get(r['RequiredHoliday']): v['h'] = H[r['RequiredHoliday']]
        if m & 0x4d and not m & 0xb2: v['s'] = 'A'   # (Human, Dwarf, Night Elf, Gnome; Orc, Undead, Tauren, Troll: bit = race id - 1)
        if m & 0xb2 == 0xb2 and not m & 0x4d: v['s'] = 'H'
        if num(r, 'DurationInInventory'): v['d'] = num(r, 'DurationInInventory')
        if num(r, 'ContainerSlots') and have[i].get('ty') in ('Quiver', 'Ammo Pouch'): v['b'] = num(r, 'ContainerSlots')
        if v: out[i] = v
    return dict(sorted(out.items(), key=lambda t: int(t[0])))


def title(n, name):
    a, h = RANK[n - 1]
    if a == h: return a
    if 'Alliance' in name or name.startswith(a + "'s"): return a
    if 'Horde' in name or name.startswith(h + "'s"): return h
    return a + ' or ' + h


def lasts(n):
    for w, k in (('day', 86400), ('hour', 3600), ('min', 60)):
        if n >= k: n = n // k; return 'Duration: %d %s' % (n, w + ('s' if n > 1 and w != 'min' else ''))


OURS = re.compile(r'^(Requires .*( - (Neutral|Friendly|Honored|Revered|Exalted)|\(PvP rank \d+\))|(Alliance|Horde) only|Duration: .*|\d+ Slot (Quiver|Ammo Pouch))$')


def put(x, v):
    was = json.dumps(x); top = ['%s only' % ('Alliance' if v['s'] == 'A' else 'Horde')] if v.get('s') else []; low = []
    if v.get('f'): low.append('Requires %s - %s' % (v['f'][0], REP[v['f'][1]])); x['nr'] = [v['f'][0], REP[v['f'][1]]]
    if v.get('k'): t = title(v['k'], x['n']); low.append('Requires %s (PvP rank %d)' % (t, v['k'])); x['pr'] = [v['k'], t]
    for k in ('a', 'h'):
        if v.get(k): low.append('Requires ' + v[k])
    tt = [l for l in x['tt'] if not OURS.match(str(l[0])) and l[0] not in low]
    if v.get('b'):
        tt = [l for l in tt if l[0] != 'Bag']; at = [i for i, l in enumerate(tt) if str(l[0]).startswith(('Binds ', 'Unique'))]; tt.insert(at[-1] + 1 if at else 0, ['%d Slot %s' % (v['b'], x['ty']), 'w', ''])
    at = [i for i, l in enumerate(tt) if str(l[0]).startswith(('Binds ', 'Unique'))]; n = at[-1] + 1 if at else 0; tt[n:n] = [[l, 'w'] for l in top]
    at = [i for i, l in enumerate(tt) if str(l[0]).startswith(('Requires ', 'Classes: ', 'Durability ', 'Binds ', 'Unique')) or l[0] in top or ' Slot ' in str(l[0])]; n = at[-1] + 1 if at else 0; tt[n:n] = [[l, 'w'] for l in low]
    if v.get('d'): tt.append([lasts(v['d']), 'w'])
    x['tt'] = tt
    return json.dumps(x) != was


def main(write):
    T, bad = rd(DATA), []
    for f in shards():
        d = rd(f); n = len(bad)
        for i, x in d.items():
            if i in T and x.get('tt') is not None and put(x, T[i]): bad.append(x['n'])
        if write and len(bad) > n: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv:
        t = table(sys.argv[sys.argv.index('--table') + 1]); open(DATA, 'w', encoding='utf-8').write('{\n' + ',\n'.join('"%s": %s' % (k, json.dumps(v, separators=(',', ':'))) for k, v in t.items()) + '\n}\n'); print(len(t), 'items')
    else:
        check = '--check' in sys.argv; bad = main(not check); print(len(bad), 'items do not say what the game asks for first' if check else 'items changed', '; '.join(bad[:4]))
        if check and bad: sys.exit(1)
