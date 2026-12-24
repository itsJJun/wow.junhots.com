#!/usr/bin/env python3
"""The profession skill a recipe needs: one rule, for every page that shows it.

  python3 scripts/recipe_skill.py          # puts the right numbers in the project's data and in every page's data file
  python3 scripts/recipe_skill.py --check  # changes nothing, lists what is wrong and exits 1 (site-checks)

The rule (22 Dec: 42 patterns said another skill than the item asks for, and nearly all smelting said 1):
  1. learned from an item (pattern, plans, blueprint...): the number that item asks for. The game checks it when you use the
     item. scripts/data/pattern_skill.csv = the game's item tables (ItemSparse RequiredSkillRank, ItemEffect,
     ItemXItemEffect; build 1.60.1.71542). The hotfixes in the game's own cache on Jun's PC (DBCache.bin, 22 Dec) change
     none of these numbers, so table and game agree.
  2. taught by a trainer: the number we already have for Forever's trainers (Profession leveling's data). No game file
     lists what a trainer asks for.
  3. only where our number is the game file's 1 that means "not said here" (MinSkillLineRank: smelting, and the crafts
     db_pages.py adds from the game files): the Classic trainer's number (how.rq) when Classic teaches it, else the skill
     at which the game turns it yellow, which is never below the skill you learn it at.

  A number from the skill colours is an estimate, so every page says "about" with it: estimated() below is the one test, and
  the data files carry its answer (le on a recipe, a last 1 on list rows).

Made here so the makers agree too: db_pages.py (recipe and item pages) calls page_skill(), craft_extra.py (Profession leveling and
the Craft finder) calls fix_leveling()."""
import collections, csv, glob, gzip, hashlib, json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
PUB = os.path.join(REPO, 'public')

ITEM = {}                              # recipe item -> (spell, skill)
OF = collections.defaultdict(list)     # spell -> its recipe items
with open(os.path.join(REPO, 'scripts/data/pattern_skill.csv'), newline='', encoding='utf-8') as fh:
    for r in csv.DictReader(fh):
        ITEM[int(r['item'])] = (int(r['spell']), int(r['skill']))
        if not re.search(r'^Deprecated| OLD$', r['name']): OF[int(r['spell'])].append(int(r['item']))


def item_skill(spell, item=None):
    """What the recipe's item asks for (None: no item teaches it)."""
    if item in ITEM and ITEM[item][0] == spell: return ITEM[item][1]
    got = [ITEM[i][1] for i in OF.get(spell, [])]
    return min(got) if got else None


def page_skill(spell, x, unsaid):
    """x: a recipe page record (l, sk, how). unsaid: its number is the game file's MinSkillLineRank."""
    h = x.get('how') or {}
    if h.get('it'):
        n = item_skill(spell, h['it'][0])
        if n: return n
    if x['l'] <= 1 and unsaid and h.get('t') != 'start':
        return max(h.get('rq') or 0, 1) if (h.get('rq') or 0) > 1 else max((x.get('sk') or [1])[0], 1)
    return x['l']


def estimated(spell, x, trainer_known=False):
    """No source says this skill: no item, no trainer list, no NPC that names it. It is the skill the game's colours turn yellow
    at, so "by then you can learn it" is true, not "from then". trainer_known: Profession leveling's data has it from a trainer."""
    h, sk = x.get('how') or {}, x.get('sk') or x.get('s') or []
    return bool(x['l'] > 1 and sk and sk[0] == x['l'] and not trainer_known and h.get('t') != 'start' and not h.get('rq')
                and item_skill(spell) is None and not any(k[0] == 's' for k in h.get('need') or []))


def flag(x, est):
    """le on a recipe record. True: it changed."""
    if bool(x.get('le')) == est: return False
    if est: x['le'] = 1
    else: x.pop('le')
    return True


def flag_row(row, at, est):
    """The same on a list row: a 1 at place `at`, or nothing."""
    if (len(row) > at and row[at] == 1) == est: return False
    del row[at:]
    if est: row.extend([0] * (at - len(row)) + [1])
    return True


def second_number(spell, x):
    """The page names the trainer's skill beside its own (how.rq, Classic's trainer). Forever moved most of those about 25
    down, so 203 pages said two numbers for one thing. It stays only where the page's own number is the recipe item's and
    the trainer asks for another (Goblin Rocket Boots: schematic 130, trainer 225). True: drop it."""
    h = x.get('how') or {}
    return bool(h.get('rq')) and h['rq'] != x['l'] and item_skill(spell) != x['l']


def leveling_unsaid(r):
    return bool(r.get('new')) and r.get('src') == 'recipe' and r['l'] <= 1   # craft_extra.py's rows come from the game files


def fix_leveling(data):
    """Profession leveling's recipes, in place. Returns [(profession, name, spell, was, now)]."""
    out = []
    for p, q in data['profs'].items():
        for r in q['recipes']:
            n = r['l']
            if r.get('src') == 'recipe':
                k = item_skill(r['id'], (r.get('how') or {}).get('pid'))
                if k: n = k
                elif leveling_unsaid(r): n = max((r.get('s') or [1])[0], 1)
            was = r['l']; r['l'] = n
            # (a trainer's: its recipe page decides, scripts/recipe_source.py)
            if (r.get('src') == 'recipe' and flag(r, bool(r.get('new')) and estimated(r['id'], r))) or n != was: out.append((p, r['n'], r['id'], was, n))
    return out


def read(p): return json.load(open(p, encoding='utf-8'))
def dump(v, ascii_=False): return json.dumps(v, ensure_ascii=ascii_, separators=(',', ':'))


def js_const(text):
    i = text.index('{'); v, n = json.JSONDecoder().raw_decode(text[i:]); return text[:i], v, text[i + n:]


def site(write):
    """Every data file in public/ that carries the number. Returns the lines of what was wrong."""
    bad = []
    def note(where, name, was, now): bad.append('%s: %s says %s, the right skill is %s' % (where, name, was, now))
    out = {}
    # recipe pages
    R = {}
    for f in sorted(glob.glob(os.path.join(PUB, 'recipe/data/r[0-9][0-9].json'))): R[f] = read(f)
    lev = glob.glob(os.path.join(PUB, 'data/profession-leveling-DATA-*.js'))
    assert len(lev) == 1, lev
    head, L, tail = js_const(open(lev[0], encoding='utf-8').read())
    known = {r['id']: r for q in L['profs'].values() for r in q['recipes']}
    skill, est = {}, {}
    for f, sh in R.items():
        ch = False
        for k, x in sh.items():
            r = known.get(int(k))
            n = page_skill(int(k), x, r is None or (bool(r.get('new')) and r.get('src') == 'recipe'))
            if n != x['l']: note('recipe page', x['n'], x['l'], n); x['l'] = n; ch = True
            skill[int(k)] = n; est[int(k)] = estimated(int(k), x, bool(r and r.get('src') == 'trainer' and not r.get('le')))
            if flag(x, est[int(k)]): bad.append('recipe page: %s, skill %s: "about" %s' % (x['n'], n, 'missing' if est[int(k)] else 'is not needed')); ch = True
            if second_number(int(k), x): bad.append('recipe page: %s also says the trainer asks for %s, not %s' % (x['n'], x['how'].pop('rq'), n)); ch = True
        if ch: out[f] = dump(sh)
    ip = os.path.join(PUB, 'recipe/data/index.json'); I = read(ip); ch = False
    for k, v in I['r'].items():
        if v[2] != skill[int(k)]: note('recipe list', v[0], v[2], skill[int(k)]); v[2] = skill[int(k)]; ch = True
        if flag_row(v, 13, est[int(k)]): bad.append('recipe list: %s: "about"' % v[0]); ch = True
    if ch: out[ip] = dump(I)
    # item pages: "Made with", "Used in" (in skill order) and "Teaches"
    for f in sorted(glob.glob(os.path.join(PUB, 'item/data/i[0-9][0-9].json'))):
        sh = read(f); ch = False
        for x in sh.values():
            use = x.get('use') or {}; hit = False
            for c in ((x.get('src') or {}).get('c') or []) + (use.get('r') or []) + ([use['t']] if use.get('t') else []):
                if c[0] in skill and c[3] != skill[c[0]]: note('item page', x['n'], c[3], skill[c[0]]); c[3] = skill[c[0]]; ch = hit = True
                if c[0] in est and flag_row(c, 7 if any(c is u for u in use.get('r') or []) else 5, est[c[0]]): bad.append('item page: %s, %s: "about"' % (x['n'], c[1])); ch = True
            if hit and use.get('r'): use['r'].sort(key=lambda r: (r[2], r[3]))
        if ch: out[f] = dump(sh)
    # Profession leveling and the Craft finder
    ch = fix_leveling(L)
    for p, n, i, a, b in ch: note('Profession leveling', n, a, b)
    if ch: out[lev[0]] = head + dump(L) + tail
    made = {(p, str(r['it'])): r for p, q in L['profs'].items() for r in q['recipes'] if r.get('it')}
    byid = {r['id']: r for r in known.values()}
    fin = glob.glob(os.path.join(PUB, 'data/tailoring-finder-BUILTIN-*.js')); assert len(fin) == 1, fin
    h2, F, t2 = js_const(open(fin[0], encoding='utf-8').read()); ch = fix_finder(F, byid)
    for n, a, b in ch: note('Craft finder', n, a, b)
    if ch: out[fin[0]] = h2 + dump(F) + t2
    fp = os.path.join(PUB, 'tailoring-finder/index.html'); page = open(fp, encoding='utf-8').read()
    a = page.index('const PATSRC=') + 13; P, n = json.JSONDecoder().raw_decode(page[a:]); ch = False
    fids = {(r['id']): r for r in F['recipes']}
    for i, e in P.items():
        r = fids.get(i); r = r and byid.get(r.get('sp')) or next((made[k] for k in made if k[1] == i), None)
        if r and e.get('l') and e['l'] != r['l'] and r['src'] == 'recipe' and not e.get('sp'): note('Craft finder source', r['n'], e['l'], r['l']); e['l'] = r['l']; ch = True
    if ch: out[fp] = page[:a] + dump(P) + page[a + n:]
    # Gear upgrades' items, and what is made from them (Best gear by level, item tooltips)
    gp = os.path.join(PUB, 'gear-upgrades/index.html'); gpage = open(gp, encoding='utf-8').read()
    name = re.search(r'gear-[0-9a-f]+\.bin', gpage).group(0)
    G = json.loads(gzip.decompress(open(os.path.join(PUB, 'data', name), 'rb').read())); ch = False
    for x in G['items']:
        for s in x['src']:
            k = s.get('t') == 'c' and ((byid.get(s.get('sp')) or {}).get('l') or skill.get(s.get('sp')))   # (a recipe Profession leveling doesn't list: its own page's)
            if k and s['sk'] != k: note('Gear upgrades', x['n'], s['sk'], k); s['sk'] = k; ch = True
    if ch: out['gear'] = (gp, gpage, name, G)
    tp = os.path.join(PUB, 'data/items.json'); T = open(tp, encoding='utf-8').read(); tips = json.loads(T); ch = False
    now = {str(x['i']): {(s['p'], s['sk']) for s in x['src'] if s.get('t') == 'c'} for x in G['items']}
    for i, v in tips['i'].items():
        for part in v if isinstance(v, list) else []:
            for c in part if isinstance(part, list) else []:
                if isinstance(c, list) and len(c) == 3 and c[0] == 'c' and i in now and (c[1], c[2]) not in now[i]:
                    n = [k for p, k in now[i] if p == c[1]]
                    if n: note('item tooltip', v[0], c[2], n[0]); c[2] = n[0]; ch = True
    if ch: out[tp] = dump(tips)
    if write: put(out)
    for slug, f in (('profession-leveling', lev[0]), ('tailoring-finder', fin[0])):
        if not write and os.path.basename(f) not in open(os.path.join(PUB, slug, 'index.html'), encoding='utf-8').read():
            bad.append('%s does not load its data file %s' % (slug, os.path.basename(f)))
    return bad


def fix_finder(F, byid):
    out = []
    for r in F['recipes']:
        k = byid.get(r.get('sp'))
        if not k or k['src'] != 'recipe' and not k.get('new') or k['l'] <= 1: continue
        was = r.get('l'); r['l'] = k['l']
        if flag(r, bool(k.get('le'))) or was != k['l']: out.append((r['n'], was, k['l']))
    return out


def put(out):
    """Writes the files. The ones a browser keeps for good get their new name, and their page points at it."""
    gear = out.pop('gear', None)
    if gear:
        gp, page, name, G = gear
        raw = gzip.compress(dump(G, True).encode(), 9, mtime=0); new = 'gear-%s.bin' % hashlib.sha1(raw).hexdigest()[:14]
        open(os.path.join(PUB, 'data', new), 'wb').write(raw)
        open(gp, 'w', encoding='utf-8').write(page.replace(name, new))   # the old file stays: a tab from before still asks for it
        print(name, '->', new)
        sys.path.insert(0, os.path.join(REPO, 'scripts')); import best_gear
        best_gear.write(G)
    # (pages first: the renamed files then change their page's link)
    for f, text in sorted(out.items(), key=lambda kv: '/data/' in kv[0] and kv[0].endswith('.js')):
        m = re.fullmatch(r'(.*/)((profession-leveling|tailoring-finder|vendor-flips|enchants)-([A-Z]+)-)[0-9a-f]+\.js', f)
        if not m: open(f, 'w', encoding='utf-8').write(text); continue
        new = m.group(2) + hashlib.sha1(text.encode()).hexdigest()[:14] + '.js'; old = os.path.basename(f)
        pg = os.path.join(PUB, m.group(3), 'index.html')
        s = open(pg, encoding='utf-8').read(); assert s.count(old) == 1, (pg, old)
        open(pg, 'w', encoding='utf-8').write(s.replace(old, new)); open(m.group(1) + new, 'w', encoding='utf-8').write(text); os.remove(f)
        print(old, '->', new)


def project():
    """The data the page makers read, in the project folder, so the next rebuild keeps the numbers."""
    p = os.path.join(SRC, 'profession-leveling/data.json'); d = read(p); ch = fix_leveling(d)
    if ch: open(p, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':')))
    print('project: Profession leveling', len(ch), 'numbers')
    byid = {r['id']: r for q in d['profs'].values() for r in q['recipes']}
    p = os.path.join(SRC, 'tailoring-finder/data.json'); d = read(p); ch = fix_finder(d, byid)
    if ch: open(p, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':')))
    print('project: Craft finder', len(ch), 'numbers')


if __name__ == '__main__':
    check = '--check' in sys.argv
    bad = site(not check)
    print('\n'.join(bad[:400]))
    print('%d numbers %s' % (len(bad), 'are wrong' if check else 'corrected'))
    if check: sys.exit(1 if bad else 0)
    if os.path.isdir(os.path.join(SRC, 'profession-leveling')): project()
