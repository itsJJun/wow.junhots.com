"""Profession leveling + Craft finder: the crafts their data leaves out, and honest vendor prices (board review 5 Dec).

  python3 scripts/craft_extra.py      # patches the two tools' data.json in the project folder (WF_SRC), re-runnable

1. Crafts: every recipe on our own recipe pages (public/recipe/data, scripts/db_pages.py) that the Profession leveling
   data doesn't have (Mooncloth, Centaur Hoofwarmers, First Aid Kit, the Discolored Healing Potions) goes in, in that
   data's shape. Where to learn it comes from the recipe page: a vendor pattern has a price, a quest reward or an unknown
   source has none, so the leveling route only uses those once your game file says you know them (engine.js).
   cd = cooldown in seconds (Mooncloth: once every 4 days): never a way to make stacks, the route skips it.
   Then the Craft finder's add_recipes.py copies them into the finder (it reads the leveling data).
2. Vendor prices: Auctionator remembers every price a vendor showed you, limited stock too (Strange Dust, Kingsblood,
   Healing Potion). vlim = the items whose every seller has limited stock (CMaNGOS npc_vendor maxcount > 0); both pages
   ignore a vendor price for those. Forever-only items (not in that data) keep theirs.
After this: profession-leveling/assemble.py and tailoring-finder/assemble.py (the project folder's own pages), then
scripts/craft_pages.py (the site's pages)."""
import glob, json, os, subprocess, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
sys.path.insert(0, os.path.join(REPO, 'scripts'))
import db_cdb, recipe_skill, recipe_source

PL = os.path.join(SRC, 'profession-leveling')
TF = os.path.join(SRC, 'tailoring-finder')
QUAL = ['poor', 'common', 'uncommon', 'rare', 'epic', 'legendary']


def recipe_pages():
    out = {}
    for f in glob.glob(os.path.join(os.environ.get('RECIPE_DATA', os.path.join(REPO, 'public/recipe/data')), 'r[0-9][0-9].json')):
        out.update(json.load(open(f)))
    return out


def main():
    data = json.load(open(os.path.join(PL, 'data.json')))
    ah = json.load(open(os.path.join(PL, 'ah.json')))
    have = {r['id'] for p in data['profs'].values() for r in p['recipes']}
    made = {(k, r.get('it')) for k, p in data['profs'].items() for r in p['recipes']}
    added = []
    for sid, x in sorted(recipe_pages().items(), key=lambda kv: int(kv[0])):
        p = x.get('p')
        if p not in data['profs'] or int(sid) in have or not x.get('r') or not x.get('it') or (p, x['it'][0]) in made: continue
        h = x.get('how') or {}
        how = {'pat': h['it'][1], 'pid': h['it'][0]} if h.get('it') else {}
        e = {'id': int(sid), 'n': x['n'], 'ic': x['ic'], 'cat': x.get('cat') or '', 'l': x['l'], 's': x['sk'],
             'r': [[a[0], a[4]] for a in x['r']], 'src': 'recipe', 'new': 1, 'it': x['it'][0], 'q': QUAL[x['it'][2]],
             'ilvl': None, 'cnt': x['it'][4] or 1, 'sell': x.get('isell') or 0}
        if h.get('v') and h.get('buy'):
            how.update(v=[v[1] for v in h['v']][:3], rep=None); e['buy'] = h['buy']
        elif h.get('v') and h.get('cu'): how.update(v=[v[1] for v in h['v']][:3], cu=h['cu'])   # a trade hub: Merchant's Favor
        elif h.get('q'): how['qr'] = [q[1] for q in h['q']][:3]
        else: how['u'] = 1
        e['how'] = how
        if x.get('cd'): e['cd'] = x['cd'][0]
        data['profs'][p]['recipes'].append(e); added.append('%s (%s)' % (x['n'], p))
        for a in [x['it']] + [[r[0], r[1], r[2], r[3]] for r in x['r']]:
            i = str(a[0])
            if i in data['items']: continue
            it = {'n': a[1], 'i': a[3]}
            if a is x['it'] and x.get('isell'): it['vs'] = x['isell']
            m = ah['ah'].get(i)
            if m and m.get('m'):   # same rules as build_data.py
                it['a'] = m['m']; it['q'] = m['a'].get(str(m['last']), 0) if m.get('a') else 0
                days = sorted(set(list(m['h']) + list(m['l'])), key=int)[-2:]
                it['lo'] = min([m['m']] + [m['h'][d] for d in days if d in m['h']] + [m['l'][d] for d in days if d in m['l']])
            data['items'][i] = it
    # vendor prices only from sellers with unlimited stock
    V = db_cdb.load()['V']
    vlim = sorted((i for i in data['items'] if V.get(i) and not any(mc == 0 for _, mc in V[i])), key=int)
    for i in vlim: data['items'][i].pop('v', None)
    data['vlim'] = vlim
    # where you learn each one: the recipe page's answer (scripts/recipe_source.py)
    print('leveling: %d sources from the recipe pages' % len(recipe_source.fix_leveling(data, recipe_pages())))
    # the skill each recipe needs: the item's own number (scripts/recipe_skill.py), before the Craft finder copies it
    fixed = recipe_skill.fix_leveling(data)
    print('leveling: %d skill numbers from the recipe items' % len(fixed))
    json.dump(data, open(os.path.join(PL, 'data.json'), 'w'), separators=(',', ':'))
    print('leveling: %d crafts added%s; %d items sold only in limited stock' % (len(added), (': ' + ', '.join(added)) if added else '', len(vlim)))

    # icons the new crafts need (the page shows the game's icon; the site build turns these into files)
    icf = os.path.join(PL, 'icons.json'); icons = json.load(open(icf)); got = []
    for r in (r for p in data['profs'].values() for r in p['recipes'] if r.get('new') and r.get('ic')):
        if r['ic'] in icons: continue
        raw = subprocess.run(['curl', '-sSf', '-m', '30', 'https://wow.zamimg.com/images/wow/icons/medium/%s.jpg' % r['ic']], capture_output=True).stdout
        if raw[:3] == b'\xff\xd8\xff':
            import base64
            icons[r['ic']] = 'data:image/jpeg;base64,' + base64.b64encode(raw).decode(); got.append(r['ic'])
    if got:
        json.dump(icons, open(icf, 'w'), separators=(',', ':')); print('icons added:', ', '.join(got))

    # Craft finder: its own recipe list from the leveling data, then the same cooldown and stock rules
    before = {(r.get('p'), r['id'], r.get('sp')): r for r in json.load(open(os.path.join(TF, 'data.json')))['recipes']}
    subprocess.run([sys.executable, os.path.join(TF, 'add_recipes.py')], check=True)
    fd = json.load(open(os.path.join(TF, 'data.json')))
    # add_recipes.py also refills recipes already there, and two recipes that make the same item (transmutes) swap
    # spell ids each run: keep the ones already there as they were
    old = {(k[0], k[1]): r for k, r in before.items()}
    fd['recipes'] = [old.get((r.get('p'), r['id']), r) if (r.get('p'), r['id']) in old else r for r in fd['recipes']]
    # a recipe whose source we don't know says skill 1 in the game files: no skill shown, grouped by when it gives points
    unk = {(k, str(r['it'])): r for k, p in data['profs'].items() for r in p['recipes'] if (r.get('how') or {}).get('u') and r['l'] <= 1}
    band = lambda s: '1-74' if s < 75 else '75-149' if s < 150 else '150-224' if s < 225 else '225+'
    for r in fd['recipes']:
        u = unk.get((r.get('p'), r['id']))
        if u and (r.get('p'), r['id']) not in old:
            r.pop('l', None)
            if r['t'] in ('1-74', '75-149', '150-224', '225+'): r['t'] = band(u['s'][0])
    cd = {str(r['it']): r['cd'] for p in data['profs'].values() for r in p['recipes'] if r.get('cd') and r.get('it')}
    for r in fd['recipes']:
        if r['id'] in cd: r['cd'] = cd[r['id']]
        else: r.pop('cd', None)
    recipe_skill.fix_finder(fd, {r['id']: r for p in data['profs'].values() for r in p['recipes']})
    ids = set(fd['names']) | set(fd['vendor'])
    fl = sorted((i for i in ids if V.get(i) and not any(mc == 0 for _, mc in V[i])), key=int)
    for i in fl: fd['vendor'].pop(i, None)
    fd['vlim'] = fl
    json.dump(fd, open(os.path.join(TF, 'data.json'), 'w'), separators=(',', ':'))
    print('craft finder: %d recipes, %d with a cooldown, %d items sold only in limited stock' % (len(fd['recipes']), len(cd), len(fl)))


if __name__ == '__main__':
    main()
