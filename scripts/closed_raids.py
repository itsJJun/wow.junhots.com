#!/usr/bin/env python3
"""Pieces nobody can have yet: crafted with materials that drop only in raids Forever has not opened.

26 Dec: the level 60 lists named Flarecore Leggings, Bloodvine Boots, the Ebon Hand and the Core Marksman Rifle as the best "pre-raid"
pieces. Fiery and Lava Cores drop only in Molten Core, Bloodvine only in Zul'Gurub, and Forever opened with Hyjal Summit, the Barrow Deeps
and Onyxia's Lair: of 4,537 counted players nobody wears a single one of these. scripts/data/closed-raids.json names the raids, their
materials and the patterns only their bosses drop; the pieces' gear rows wait there until the raid opens.

  python3 scripts/closed_raids.py                  # takes the pieces out of the gear file (keeps their rows)
  python3 scripts/closed_raids.py --open "Molten Core"   # the raid is open: its pieces go back in
  python3 scripts/closed_raids.py --check          # site-checks: none is in the gear file, and nobody wears one (then the raid is open)
After a change: best_gear.py, item_data.py, check_guide_gear.py --fix and the jj Gear builds (README "Item rows")."""
import glob, json, os, subprocess, sys, tempfile
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); F = os.path.join(REPO, 'scripts/data/closed-raids.json')


def needs(d):
    """-> {item id: [name, raid]}: every crafted piece that takes a closed raid's material or whose pattern only that raid has."""
    mats = {int(i): r for r, x in d['raids'].items() for i in x['mats']}; out = {}
    for f in glob.glob(os.path.join(REPO, 'public/recipe/data/r[0-9][0-9].json')):
        for v in json.load(open(f, encoding='utf-8')).values():
            it = v.get('it')
            for r in v.get('r') or []:
                if it and r[0] in mats: out[it[0]] = [it[1], mats[r[0]]]
    for r, x in d['raids'].items():
        for i, n in x.get('patterns', {}).items(): out[int(i)] = [n, r]
    return out


def rows(todo):
    with tempfile.NamedTemporaryFile('w', suffix='.json') as t:
        json.dump(todo, t); t.flush(); subprocess.run([sys.executable, os.path.join(REPO, 'scripts/gear_rows.py'), t.name], check=True)


def main(a):
    import best_gear
    d = json.load(open(F, encoding='utf-8')); G = {x['i']: x for x in best_gear.gear_db()['items']}
    if '--open' in a:
        name = a[a.index('--open') + 1]; want = needs(d); d['raids'].pop(name); still = needs(d)
        back = [r for r in d['rows'] if want[r['i']][1] == name and r['i'] not in still]; ids = {r['i'] for r in back}
        d['rows'] = [r for r in d['rows'] if r['i'] not in ids]; rows({'rows': back})
        print('%s is open: %d pieces back in the gear file' % (name, len(back)))
    else:
        want = needs(d); inn = sorted(i for i in want if i in G)
        if '--check' in a:
            worn = json.load(open(os.path.join(REPO, 'scripts/data/worn-items.json'), encoding='utf-8'))['items']
            seen = [i for i in want if str(i) in worn]
            for i in inn: print('in the gear file, but nobody can make it yet: %d %s (%s)' % (i, *want[i]))
            for i in seen: print('%d people wear %s: is %s open? then run --open' % (worn[str(i)], *want[i]))
            print('%d pieces wait for %s' % (len(want), ', '.join(d['raids'])))
            return 1 if inn or seen or len(want) < 40 else 0
        d['rows'] = sorted([r for r in d['rows'] if r['i'] not in inn] + [G[i] for i in inn], key=lambda r: r['i']); rows({'drop': inn})
        print('%d pieces taken out, %d wait' % (len(inn), len(d['rows'])))
    json.dump(d, open(F, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); open(F, 'a').write('\n')
    return 0


if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
