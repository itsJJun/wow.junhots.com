#!/usr/bin/env python3
"""Where you learn a recipe: the recipe pages know it, and Profession leveling, the Craft finder, Flips and Enchants read it from them.

  python3 scripts/recipe_source.py          # puts the recipe pages' answer in the other two (page data and project data)
  python3 scripts/recipe_source.py --check  # changes nothing, lists what differs and exits 1

(22 Dec: 6 recipes said "where to learn it isn't known yet" while their recipe page named the trainer, and 640 only said "drop or quest".)
A recipe page's how (scripts/db_pages.py) becomes Profession leveling's:
  trainer            src "trainer", tp price (tc 1 = Classic's), no how: the planner may use it
  trainer, only for  src "recipe", how {tr, sp "Goblin Engineer"}: only if you say you know it
    engineers of one kind
  talk to an NPC     how {np [[name, place]], nd what they ask first}
  quest              how {qr [names]}
  recipe item        how {pat, pid, rep} + sold {v, vb price, or cu [how many, 0, "Merchant's Favor", standing]: the trade hubs take no gold} / quest {qr} / drop {dr where, empty = a world drop} / found {fo where} / nothing known {u}
A price the planner already uses (buy: a vendor you can always buy from, or the auction house) stays as it is."""
import glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import recipe_skill as RS

PUB, SRC = RS.PUB, RS.SRC
# the one kind of engineer a Classic trainer with this title teaches
ONLY = {'Master Goblin Engineer': 'Goblin Engineer', 'Master Gnome Engineer': 'Gnomish Engineer'}
WHERE = ('v', 'vb', 'cu', 'qr', 'dr', 'fo', 'u', 'np', 'nd', 'tr', 'sp', 'drop', 'bop')


def only_for(titles):
    """titles of everyone who teaches it -> the kind of engineer it is for, or None."""
    k = {ONLY.get(t) for t in titles}
    return k.pop() if len(k) == 1 else None


def trainer_how(how, listed, titles, npc_info):
    """A recipe page's trainer answer made exact (db_pages.py). titles: {npc: title} of its Classic teachers. The one kind of
    engineer it is for; or, when the only teachers have no trainer's title (Henry Stern in Razorfen Downs) and Forever's trainer
    list lacks the recipe, those people."""
    if titles and not listed and not any(titles.values()): return {'t': 'npc', 'n': [npc_info(n) for n in titles][:4]}
    k = only_for(titles.values()) if titles else None
    if k: how['sp'] = k
    return how


def first(rows, name, place):
    r = rows[0]; at = r[place] if len(r) > place else ''
    return str(r[name]) + (' (%s)' % at if at else '')


CITY = ('Orgrimmar', 'Thunder Bluff', 'Undercity', 'Stormwind City', 'Ironforge', 'Darnassus')


def both(names, v):
    """the sellers to name, somebody of each side the recipe page has (23 Dec: six patterns named Alliance vendors only, so the planner
    told the Horde to buy them on the auction house)"""
    side = {r[1]: r[5] for r in v}; names = [n for n in names if n in side] or list(side)[:3]
    for a, b in ('AH', 'HA'):
        if a in side.values() and all(side[n] == b for n in names):
            names = names[:2] + [r[1] for r in sorted(v, key=lambda r: CITY.index(r[4]) if r[4] in CITY else 9) if r[5] == a][:2]
    return names


def leveling_how(r, x):
    """Profession leveling's record r, in place, from the recipe page x. True: something changed."""
    before = json.dumps(r, sort_keys=True)
    h, old = x.get('how') or {}, r.get('how') or {}
    t = h.get('t')
    if t in ('trainer', 'start') and not h.get('sp') and not (old.get('ah') and h.get('rq', x['l']) != x['l']):
        r['src'] = 'trainer'; r['l'] = x['l']; r.pop('how', None); r.pop('buy', None); RS.flag(r, bool(x.get('le')))
        r.pop('tp', None); r.pop('tc', None)
        if h.get('cost'):
            r['tp'] = h['cost']   # what the trainer asks for it: the planner counts it
            if not h.get('cf'): r['tc'] = 1   # a Classic price: Forever's is not known, and the page says so
        return json.dumps(r, sort_keys=True) != before
    if r.get('buy') and not h.get('sp') and t == 'item' and not h.get('cu'):   # bought: the planner has its price and seller
        if old.get('v') and h.get('v') and not old.get('ah'): old['v'] = both(old['v'], h['v'])
        return json.dumps(r, sort_keys=True) != before
    if old.get('ah'): return False
    n = {k: v for k, v in old.items() if k not in WHERE}
    if t == 'trainer': n.update(tr=1, sp=h['sp'])
    elif t == 'npc':
        n['np'] = [[p[1], p[4]] for p in h['n']][:3]
        q = [k for k in h.get('need') or [] if k[0] in 'qk']
        if q: n['nd'] = 'after the quest ' + q[0][1] if q[0][0] == 'q' else 'only for a ' + q[0][1]
    elif t == 'quest': n['qr'] = list(dict.fromkeys(q[1] for q in h['q']))[:3]
    else:
        if h.get('it'): n.update(pat=h['it'][1], pid=h['it'][0])
        if h.get('rep'): n['rep'] = h['rep']
        if h.get('bop'): n['bop'] = 1
        if h.get('v'):
            n['v'] = both(list(dict.fromkeys(v[1] for v in h['v']))[:3], h['v'])
            if h.get('buy'): n['vb'] = h['buy']
            if h.get('cu'): n['cu'] = h['cu']
        elif h.get('q'): n['qr'] = list(dict.fromkeys(q[1] for q in h['q']))[:3]
        elif h.get('b'): n['dr'] = '%s (%s)' % (h['b'][0][1], h['b'][0][0]) + (' and others' if max(h.get('dn') or 0, len(h['b'])) > 1 else '')
        elif h.get('d') and (h.get('dn') or len(h['d'])) <= 3: n['dr'] = first(h['d'], 1, 4) + (' and others' if (h.get('dn') or len(h['d'])) > 1 else '')
        elif h.get('d') or h.get('dn'): n['dr'] = ''          # many monsters: a world drop
        elif h.get('o'): n['fo'] = first(h['o'], 1, 2)
        elif h.get('ct'): n['fo'] = h['ct'][0][1]
        else: n['u'] = 1
    r['src'] = 'recipe'; r.pop('buy', None); r.pop('tp', None); r.pop('tc', None)
    r['how'] = {k: v for k, v in n.items() if v is not None}
    return json.dumps(r, sort_keys=True) != before


def finder_source(r, x):
    """The Craft finder's PATSRC line. Words: k t trainer (sp: only for that kind of engineer), v vendor (v names, z places, f sides, b price),
    n an NPC teaches it, q quest (qs), a monster drop or auction house (b price, q listed), u not known; i recipe item, bop."""
    h, o = x.get('how') or {}, r.get('how') or {}
    e = {'p': (h.get('it') or [0, o.get('pat') or ''])[1], 'l': r['l']}
    if r.get('le'): e['le'] = 1
    if r['src'] == 'trainer': e.pop('p'); e['k'] = 't'; return e
    if h.get('sp'):
        e.update(k='t', sp=h['sp'], l=h.get('rq') or r['l'])
        if o.get('ah'): e.update(i=o['pid'], b=r.get('buy'), q=o.get('q', 0))   # its schematic is sold too
        else: e.pop('p')
        return e
    if h.get('rep') or o.get('rep'): e['rep'] = h.get('rep') or o['rep']
    if h.get('t') == 'npc': e.update(k='n', v=[n[1] for n in h['n']][:3], z=[n[4] for n in h['n']][:3]); return e
    if h.get('it'): e['i'] = h['it'][0]
    elif o.get('pid'): e['i'] = o['pid']
    if h.get('bop'): e['bop'] = 1
    if o.get('ah'): e.update(k='a', b=r.get('buy'), q=o.get('q', 0))
    if h.get('v') and not o.get('ah'):
        z = {v[1]: v[4] for v in h['v']}   # (a page lists 20 vendors at most: one Profession leveling names may not be among them)
        e.update(k='v', v=both(o.get('v') or list(z)[:3], h['v'])[:3], b=r.get('buy') or h.get('buy') or None); e['z'] = [z[n] for n in e['v']]
        if h.get('cu'): e.pop('b'); e['cu'] = h['cu']
        f = {v[1]: v[5] for v in h['v']}; f = [f[n] if f[n] in 'AH' else '' for n in e['v']]
        if 'A' in f and 'H' in f: e['f'] = f   # the page names your own side's when it knows it
    elif h.get('q'): e.update(k='q', qs=list(dict.fromkeys(q[1] for q in h['q']))[:3])
    elif 'k' not in e: e['k'] = 'a' if h.get('dn') or h.get('d') or h.get('b') else 'u'
    if e['k'] == 'u' and r['l'] <= 1: e.pop('l')
    return e


def bits(h):
    """The Recipes list's "Learn from": 1 trainer, 2 vendor, 4 drop, 8 quest, 16 for a reputation (seller not known), 0 not known
    (23 Dec: 224 recipes had none although their page knew: learned with the profession, world drops, chests)"""
    t = h.get('t')
    if t in ('trainer', 'start', 'npc'): return 1
    if t == 'quest': return 8
    b = (2 if h.get('v') else 0) | (4 if any(h.get(a) for a in ('d', 'b', 'dn', 'ct', 'o')) else 0) | (8 if h.get('q') else 0)
    return b or (16 if h.get('rep') else 0)


FROM = ('v', 'vn', 'd', 'dn', 'wd', 'ow', 'q', 'b', 'o', 'on', 'ct', 'c')


def from_item(h, s):
    """a recipe page says where its recipe item comes from just as that item's own page does (23 Dec: 243 recipes never said their pattern
    is a world drop, 34 of them named no source at all; the vendors of three were one side's only). True when something changed"""
    was = json.dumps(h)
    for k in FROM:
        if s.get(k): h[k] = json.loads(json.dumps(s[k]))
        elif k in h: del h[k]
    return json.dumps(h) != was


def fix_index(I, pg):
    out = []
    for k, v in I['r'].items():
        b = bits(pg[k].get('how') or {}) if k in pg else v[5]
        if b != v[5]: out.append('Recipes list: %s: learn from %d, not %d' % (v[0], b, v[5])); v[5] = b
    return out


def flips_how(r, x):
    """Flips and deals' row [profession, name, skill, reagents, item, count, how, pattern, cooldown]: how = Trainer | Vendor | Quest | Drop | Unknown
    (23 Dec: 175 patterns that drop said "recipe: quest", 88 a vendor sells said "recipe: drop")"""
    h = x.get('how') or {}; t = h.get('t')
    k = 'Trainer' if t in ('trainer', 'start', 'npc') else 'Vendor' if h.get('v') else 'Quest' if h.get('q') else 'Drop' if any(h.get(a) for a in ('d', 'b', 'dn', 'ct', 'o')) else 'Unknown'
    want = [x['l'], k if not h.get('rep') else k + ', ' + (h['rep'] if isinstance(h['rep'], str) else ' - '.join(map(str, h['rep']))), '' if k == 'Trainer' else (h.get('it') or [0, r[7]])[1]]
    if [r[2], r[6], r[7]] == want: return False
    r[2], r[6], r[7] = want; return True


def fix_flips(V, pg):
    by = {(x['p'], x['n']): x for x in pg.values()}
    return ['Flips and deals: %s: %s' % (r[1], r[6]) for r in V['recipes'] if (r[0], r[1]) in by and flips_how(r, by[(r[0], r[1])])]


def enchant_sellers(e, x):
    """Enchants to learn: who sells a formula, both sides: f.v = [[npc id, name, zone, 'H' | 'A' | 'AH']], cities first
    (23 Dec: the page only knew the Horde's sellers, for 57 formulas). Beneris' and Alynsia's Merchant's Favor formulas too."""
    f, v = e['f'], ((x or {}).get('how') or {}).get('v')
    # (another formula item than the page's: two Thorium Brotherhood cloaks have one of Classic's and one of Forever's: left alone)
    if f['kind'] not in ('vendor', 'favor', 'rep') or not v or x['how']['it'][0] != f['pid']: return False
    n = sorted(([r[0], r[1], r[4], r[5] or 'AH'] for r in v), key=lambda r: (r[2] not in CITY, len(r[3]), r[2], r[1]))
    c = x['how'].get('cu'); c = c[0] if c and f['kind'] == 'favor' and c[0] else f.get('favor')
    if f.get('v') == n and 'where' not in f and f.get('favor') == c: return False
    f['v'] = n; f.pop('where', None)
    if c: f['favor'] = c
    return True


def fix_enchants(D, pg):
    return ['Enchants: %s: sold by %s' % (e['n'], ', '.join(v[1] for v in e['f']['v'])) for e in D['ench'] if enchant_sellers(e, pg.get(str(e['id'])))]


def pages():
    out = {}
    for f in glob.glob(os.path.join(os.environ.get('RECIPE_DATA', os.path.join(PUB, 'recipe/data')), 'r[0-9][0-9].json')): out.update(RS.read(f))
    return out


def fix_leveling(data, pg=None):
    pg = pg or pages(); out = []
    for p, q in data['profs'].items():
        for r in q['recipes']:
            x = pg.get(str(r['id']))
            if x and leveling_how(r, x): out.append('Profession leveling: %s (%s): %s' % (r['n'], p, r.get('how') or r['src']))
    return out


def site(write):
    """Profession leveling's and the Craft finder's data files in public/. Returns the lines of what differs."""
    pg = pages(); out = {}
    lev = glob.glob(os.path.join(PUB, 'data/profession-leveling-DATA-*.js')); assert len(lev) == 1, lev
    head, L, tail = RS.js_const(open(lev[0], encoding='utf-8').read())
    bad = fix_leveling(L, pg)
    if bad: out[lev[0]] = head + RS.dump(L) + tail
    # whose side a seller is on, in Profession leveling's page: a name it lacks counted as yours (Archmage Alvareaux, for the Horde)
    lp = os.path.join(PUB, 'profession-leveling/index.html'); lt = open(lp, encoding='utf-8').read()
    a = lt.index('const VFAC = ') + 13; W, n = json.JSONDecoder().raw_decode(lt[a:]); add = {}
    for q in L['profs'].values():
        for r in q['recipes']:
            o = (r.get('how') or {}).get('v') or ()
            for v in ((pg.get(str(r['id'])) or {}).get('how') or {}).get('v') or ():
                if v[1] in o and v[5] in ('A', 'H') and v[1] not in W: add[v[1]] = v[5]
    if add: bad += ['Profession leveling: %s sells to one side only: %s' % k for k in sorted(add.items())]; out[lp] = lt[:a] + json.dumps(dict(sorted({**W, **add}.items())), ensure_ascii=False, separators=(',', ':')) + lt[a + n:]
    by = {}
    for q in L['profs'].values():
        for r in q['recipes']: by.setdefault(str(r.get('it')), r)
    fin = glob.glob(os.path.join(PUB, 'data/tailoring-finder-BUILTIN-*.js')); assert len(fin) == 1, fin
    h2, F, t2 = RS.js_const(open(fin[0], encoding='utf-8').read())
    ch = RS.fix_finder(F, {r['id']: r for q in L['profs'].values() for r in q['recipes']})
    bad += ['Craft finder: %s says skill %s, not %s' % c for c in ch]
    if ch: out[fin[0]] = h2 + RS.dump(F) + t2
    fp = os.path.join(PUB, 'tailoring-finder/index.html'); page = open(fp, encoding='utf-8').read()
    a = page.index('const PATSRC=') + 13; P, n = json.JSONDecoder().raw_decode(page[a:]); ch = False
    for i, e in P.items():
        r = by.get(i); x = r and pg.get(str(r['id']))
        g = x and finder_source(r, x)
        if g and g != e: bad.append('Craft finder: %s: %s, its recipe page: %s' % (r['n'], e, g)); P[i] = g; ch = True
    if ch: out[fp] = page[:a] + RS.dump(P) + page[a + n:]
    fl = glob.glob(os.path.join(PUB, 'data/vendor-flips-DATA-*.js')); assert len(fl) == 1, fl
    h3, V, t3 = RS.js_const(open(fl[0], encoding='utf-8').read()); ch = fix_flips(V, pg); bad += ch
    if ch: out[fl[0]] = h3 + RS.dump(V) + t3
    ix = os.path.join(PUB, 'recipe/data/index.json'); I = RS.read(ix); ch = fix_index(I, pg); bad += ch
    if ch: out[ix] = RS.dump(I)
    en = glob.glob(os.path.join(PUB, 'data/enchants-D-*.js')); assert len(en) == 1, en
    h4, N, t4 = RS.js_const(open(en[0], encoding='utf-8').read()); ch = fix_enchants(N, pg); bad += ch
    if ch: out[en[0]] = h4 + RS.dump(N) + t4
    if write: RS.put(out)
    return bad


def project():
    p = os.path.join(SRC, 'profession-leveling/data.json'); d = RS.read(p); ch = fix_leveling(d)
    if ch: open(p, 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':')))
    f = os.path.join(SRC, 'tailoring-finder/data.json'); fd = RS.read(f)
    c2 = RS.fix_finder(fd, {r['id']: r for q in d['profs'].values() for r in q['recipes']})
    if c2: open(f, 'w', encoding='utf-8').write(json.dumps(fd, separators=(',', ':')))
    v = os.path.join(SRC, 'vendor-flips/data.json'); c3 = []
    if os.path.exists(v):
        vd = RS.read(v); c3 = fix_flips(vd, pages())
        if c3: open(v, 'w', encoding='utf-8').write(json.dumps(vd, separators=(',', ':')))
    n = os.path.join(SRC, 'enchant-priority/data.json'); c4 = []
    if os.path.exists(n):
        nd = RS.read(n); c4 = fix_enchants(nd, pages())
        if c4: open(n, 'w', encoding='utf-8').write(json.dumps(nd, separators=(',', ':')))
    print('project: Profession leveling %d, Craft finder %d, Flips and deals %d, Enchants %d' % (len(ch), len(c2), len(c3), len(c4)))


if __name__ == '__main__':
    check = '--check' in sys.argv
    bad = site(not check)
    print('\n'.join(b[:220] for b in bad[:60]))
    print('%d recipes %s' % (len(bad), 'read another source than their recipe page' if check else 'corrected'))
    if check: sys.exit(1 if bad else 0)
    if os.path.isdir(os.path.join(SRC, 'profession-leveling')): project()
