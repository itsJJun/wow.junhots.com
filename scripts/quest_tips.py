#!/usr/bin/env python3
"""Forever tips on quest pages (5 Dec, Jun: "guide tip is good but im new to the game, are you able to find and generate those?").

Short "good to know" lines a quest page does not already say, made from data we hold (no guessing):

  tm  timed quest: "You have N minutes"                      CMaNGOS quest_template.LimitTime   (Classic: said so)
  es  escort / protect: who you guard can die, retry          objective text (Forever / Questie)
  us  quest item with a Use: line                             Forever game files (ItemXItemEffect, ItemEffect, Spell)
  sp  only one of the target in the world, comes back in N    Questie spots + CMaNGOS creature respawn (Classic)
  bd  one monster drops the item far more often than another  CMaNGOS drop chances (Classic)
  hi  the monsters that drop the item are above quest level   Questie levels
  tg  other quests on the same monsters, close in level       quest data (take them together)
  h   hand-written tips that we checked                       scripts/data/quest-tips.json

Each record gets r['tp'] = [{k: kind, ...}] (quest.js draws them).  Run by quest_pages.py;
`python3 scripts/quest_tips.py` alone re-adds tips to the built public/quest/data files.
"""
import collections, csv, glob, gzip, json, os, re

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
OUT = os.path.join(PUB, 'quest/data')
OWN = os.path.join(SRC, 'own-items')
CACHE = os.environ.get('QT_CACHE', '/tmp/quest-tips-cdb.json')
HAND = os.path.join(REPO, 'scripts/data/quest-tips.json')

ESCORT = re.compile(r"^(Escort|Protect|Lead|Help \S+(?: \S+)? (?:escape|to|get|reach|find)\b|Take \S+(?: \S+)? to\b)")
ESCORT_NOT = re.compile(r'\bwhile he performs\b|\bfrom the naga attack\b')   # stand-and-defend events, not a walk


def cdb():
    """Classic data the tips need: quest time limits, spawn counts + respawn of creatures and objects."""
    src = os.path.join(SRC, 'farm-finder/src/cdb.sql.gz')
    st = os.stat(src)
    key = 'qt1-%d-%d' % (st.st_size, int(st.st_mtime))
    if os.path.exists(CACHE):
        try:
            c = json.load(open(CACHE))
            if c.get('key') == key: return c
        except Exception: pass
    sql = gzip.open(src, 'rt', encoding='utf-8', errors='replace').read()
    tok = re.compile(r"\(|\)|'((?:[^'\\]|\\.)*)'|(-?[0-9][0-9.eE+-]*)|NULL")
    def table(name, want):
        cols = re.findall(r"^\s+`(\w+)`", re.search(r"CREATE TABLE `%s` \((.*?)\n\)" % name, sql, re.S).group(1), re.M)
        idx = [cols.index(w) for w in want]
        for mm in re.finditer(r"INSERT INTO `%s` VALUES (.*?);\n" % name, sql, re.S):
            r = None
            for t in tok.finditer(mm.group(1)):
                s = t.group(0)
                if s == '(': r = []
                elif s == ')': yield [r[i] for i in idx]; r = None
                elif r is not None:
                    if s.startswith("'"): r.append(t.group(1))
                    elif s == 'NULL': r.append(None)
                    else: r.append(float(s) if re.search(r'[.eE]', s) else int(s))
    T = {str(e): lt for e, lt in table('quest_template', ['entry', 'LimitTime']) if lt}
    def spawns(tab):
        n, rs = collections.Counter(), {}
        for e, mn in table(tab, ['id', 'spawntimesecsmin']):
            n[e] += 1; rs[e] = min(rs.get(e, mn), mn)
        return {str(e): [n[e], rs[e]] for e in n}
    c = {'key': key, 'T': T, 'CS': spawns('creature'), 'GS': spawns('gameobject')}
    try: json.dump(c, open(CACHE, 'w'))
    except Exception: pass
    return c


def use_texts():
    """item id -> the game's own "Use:" text (Forever files), only texts with no unfilled $ numbers"""
    try:
        eff = {r['ID']: r for r in csv.DictReader(open(os.path.join(OWN, 'ItemEffect.csv'), encoding='utf-8'))}
        sp = {r['ID']: (r['Description_lang'] or '').strip() for r in csv.DictReader(open(os.path.join(OWN, 'Spell.csv'), encoding='utf-8'))}
        out = {}
        for r in csv.DictReader(open(os.path.join(OWN, 'ItemXItemEffect.csv'), encoding='utf-8')):
            e = eff.get(r['ItemEffectID'])
            if not e or e['TriggerType'] != '0': continue
            t = sp.get(e['SpellID']) or ''
            if t and '$' not in t and len(t) <= 220: out[int(r['ItemID'])] = re.sub(r'\s+', ' ', t)
        return out
    except FileNotFoundError:
        return {}


def mins(s):
    m = int(round(s / 60.0))
    return '%d min' % m if m < 90 else ('%d h' % round(m / 60.0))


def step_tips(r):
    """What the monsters of a step tell: "bd" the best of them to hunt, "hi" all of them are above the quest. quest_drops.py asks again after it changed a step
    (23 Dec: A New Plague still said "the monsters that drop Vile Fin Scale are level 12-20" with level 8 murlocs named below it)."""
    tp, lv = [], r.get('lv') or 60
    for o in r['o']:
        if o['k'] != 'i' or o.get('bu') and not o.get('src'): continue
        ms = [x for x in o.get('src') or [] if not x.get('o') and not x.get('v') and x.get('p')]
        if len(ms) >= 2:
            named = [x['id'] for x in ms[:3]]; ms.sort(key=lambda x: -x['p'])
            fits = [x for x in ms if x['id'] in named and (r.get('dn') or r.get('ty') or not x.get('e')) and int(str(x.get('lv') or '0').split('-')[-1] or 0) <= lv + 3]   # (never one too strong for the quest, or one the step doesn't name)
            hi_, lo_ = (fits or ms)[0], ms[-1]
            if fits and hi_['p'] >= 1.5 * lo_['p'] and hi_['p'] - lo_['p'] >= 10:
                tp.append({'k': 'bd', 'i': o['n'], 'n': hi_['n'], 'p': round(hi_['p']), 'w': lo_['n'], 'wp': round(lo_['p']), 'c': 1})
        lvs = []
        for x in o.get('src') or []:
            if x.get('o') or x.get('v') or x.get('g') or not x.get('lv'): continue
            m = re.match(r'(\d+)(?:-(\d+))?$', str(x['lv']))
            if m: lvs.append((int(m.group(1)), int(m.group(2) or m.group(1))))
        if lvs and (r.get('lv') or 0) > 0 and r['lv'] < 58 and not (r['lv'] < (r.get('rl') or 0)) and min(a for a, b in lvs) >= r['lv'] + 3 and not r.get('dn'):
            lo, hi = min(a for a, b in lvs), max(b for a, b in lvs)
            tp.append({'k': 'hi', 'i': o['n'], 'lv': '%d' % lo if lo == hi else '%d-%d' % (lo, hi), 'd': lo - r['lv']})
    return tp


def add_tips(recs):
    C = cdb(); USE = use_texts()
    hand = {}
    if os.path.exists(HAND):
        hand = {int(k): v for k, v in json.load(open(HAND)).items() if not k.startswith('_')}
    # who each quest's monsters / objects are: ('n', id) creature, ('o', id) object
    tgt = {}
    for q, r in recs.items():
        s = set()
        for o in r['o']:
            if o['k'] == 'k' and o.get('id') and o.get('c') and not o.get('nk'): s.add(('n', o['id']))
            if o['k'] != 'i' or not o.get('qi'): continue        # trade goods (cloth, hides) drop everywhere: not a reason
            for x in o.get('src') or []:
                if x.get('v'): continue                       # vendors: buying is not "the same monsters"
                if x.get('id'): s.add(('o' if x.get('o') else 'n', x['id']))
        tgt[q] = s
    by_tgt = collections.defaultdict(set)
    for q, s in tgt.items():
        for t in s: by_tgt[t].add(q)
    def same_chain(a, b):
        ra, rb = recs[a], recs[b]
        def ids(r): return {x[0] for k in ('pa', 'po', 'nx', 'pv', 'ch') for x in r.get(k) or []}
        return b in ids(ra) or a in ids(rb) or ra['n'] == rb['n']
    try: QD = json.load(open(os.path.join(SRC, 'level-route/qdb-28nov-questie.json')))['Quest']
    except FileNotFoundError: QD = {}
    def fac_ok(a, b):
        fa, fb = recs[a].get('f'), recs[b].get('f')
        if fa and fb and fa != fb: return False
        qa, qb = QD.get(str(a)) or {}, QD.get(str(b)) or {}
        if b in (qa.get('16') or []) or a in (qb.get('16') or []): return False      # you can only do one of them
        if qa.get('6') and qb.get('6') and not int(qa['6']) & int(qb['6']): return False   # no race can take both
        ca, cb = recs[a].get('c'), recs[b].get('c')
        return not (ca and cb and not set(ca) & set(cb))
    n = collections.Counter()
    for q, r in recs.items():
        tp = []
        lt = C['T'].get(str(q))
        if lt: tp.append({'k': 'tm', 't': mins(lt), 'c': 1})
        for o in r['o']:
            if o['k'] == 'e' and ESCORT.match(o['n']) and not ESCORT_NOT.search(o['n']):
                tp.append({'k': 'es', 'n': o['n'].rstrip('.')}); break
        for o in r['o']:
            if o['k'] == 'i' and o.get('id') in USE and (o.get('qi') or o.get('gv')):
                tp.append({'k': 'us', 'n': o['n'], 'ic': o.get('ic') or '', 't': USE[o['id']]})
        one = []
        for o in r['o']:
            if o['k'] != 'k' or not o.get('id') or not o.get('c') or r.get('dn'): continue   # (no count = talk to them)
            pts = sum(len(z[1]) // 2 for z in o.get('sp') or [])
            cs = C['CS'].get(str(o['id']))
            if pts == 1 and (not cs or cs[0] == 1):
                one.append([o['n'], mins(cs[1]) if cs and cs[1] >= 60 else ''])
        if one:   # one line for all of them: "Only one each of A, B and C"
            t = {'k': 'sp', 'n': [x[0] for x in one]}
            rs = {x[1] for x in one}
            if len(rs) == 1 and '' not in rs: t['r'] = rs.pop(); t['c'] = 1
            tp.append(t)
        tp += step_tips(r)
        if not r.get('dn') and tgt[q]:
            cand = collections.Counter()
            for t in tgt[q]:
                for p in by_tgt[t]:
                    if p != q: cand[p] += 1
            out = []
            for p, k in cand.items():
                rp = recs[p]
                if rp.get('dn') or abs((rp.get('lv') or 0) - (r.get('lv') or 0)) > 4: continue
                if not fac_ok(q, p) or same_chain(q, p): continue
                out.append((-k, abs(rp['lv'] - r['lv']), rp['lv'], p))
            out.sort()
            seen, keep = set(), []
            for x in out:
                if recs[x[3]]['n'] not in seen: seen.add(recs[x[3]]['n']); keep.append(x[3])
            if keep: tp.append({'k': 'tg', 'q': [[p, recs[p]['n'], recs[p]['sl'], recs[p]['lv']] for p in keep[:3]], 'more': max(0, len(keep) - 3)})
        for h in hand.get(q, []):
            tp.append({'k': 'h', 't': h['t']} | ({'s': h['s']} if h.get('s') else {}))
        if tp:
            r['tp'] = tp
            for t in tp: n[t['k']] += 1
    print('Quest tips: %d quests, %s' % (sum(1 for r in recs.values() if r.get('tp')), dict(n)))
    return n


def main():
    recs, files = {}, {}
    for f in sorted(glob.glob(os.path.join(OUT, 'q[0-9][0-9].json'))):
        d = json.load(open(f)); files[f] = d
        for k, v in d.items(): v.pop('tp', None); recs[int(k)] = v
    add_tips(recs)
    for f, d in files.items():
        json.dump(d, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)


if __name__ == '__main__':
    main()
