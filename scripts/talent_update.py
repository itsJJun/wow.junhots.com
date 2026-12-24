#!/usr/bin/env python3
"""Talent planner after a Blizzard update: names, ranks, texts and icons of the talents that changed, and talents that are gone.

  python3 scripts/talent_update.py <folder with the old build's tables> <folder with the new build's>
     (wago.tools CSVs, product wowf: TraitNodeEntry, TraitDefinition, TraitNodeXTraitNodeEntry, TraitDefinitionEffectPoints, CurvePoint, the
      Spell tables scripts/class_spells.py reads; new also ManifestInterfaceData for a new icon's name)
  then: talent_spells.py, talent_changes.py, class_guides.py (they read the planner's data)

23 Dec: the planner still had Blizzard's data of 24 November. Since then 47 talents changed: Improved Serpent Sting is gone, Iron Will has 3
ranks and Improved Starfire 2, Moonfury became Dreamstate. A text is the game's own ($-numbers worked out by class_spells.Book, each rank by its
curve); on the old build that gives the page's own text for 404 of 468 talents, the rest differ by a minus sign or by spell power.
A talent that goes keeps its place in shared links (tab "gone": [place], "was": [[place, name, id]]), so old links still open the right build."""
import collections, copy, csv, difflib, glob, hashlib, json, os, re, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import class_spells as CS
PUB = os.path.join(os.path.dirname(HERE), 'public'); PLAN = '/mnt/project-files/talent-planner/data.json'   # (class_guides.py reads that copy)


class Build:
    def __init__(self, d):
        R = lambda t: list(csv.DictReader(open(os.path.join(d, t + '.csv'), encoding='utf-8-sig')))
        self.B = CS.Book(d); self.entry = {r['ID']: r for r in R('TraitNodeEntry')}; self.df = {r['ID']: r for r in R('TraitDefinition')}
        self.of = {}
        for r in R('TraitNodeXTraitNodeEntry'): self.of.setdefault(r['TraitNodeID'], r['TraitNodeEntryID'])
        cv = collections.defaultdict(dict); self.pts = collections.defaultdict(list)
        for r in R('CurvePoint'): cv[r['CurveID']][float(r['Pos_0'])] = float(r['Pos_1'])
        for r in R('TraitDefinitionEffectPoints'): self.pts[r['TraitDefinitionID']].append((int(r['EffectIndex']), r['OperationType'], cv[r['CurveID']]))

    def talent(self, node):
        """(spell, name, ranks, [text of each rank]), or None when the game no longer has it"""
        e = self.entry.get(self.of.get(str(node)))
        if not e: return None
        d = self.df[e['TraitDefinitionID']]; sp = d['SpellID']; was = self.B.eff.get(sp, {}); now = self.B.eff[sp] = copy.deepcopy(was); out = []
        for k in range(1, int(e['MaxRanks']) + 1):
            for i, op, c in self.pts[e['TraitDefinitionID']]:
                if i in was and c:
                    v = c.get(float(k), c[max(c)])
                    now[i] = dict(was[i], EffectBasePointsF=str(v if op == '0' else float(was[i]['EffectBasePointsF']) * v), Variance='0')
            out.append(d['OverrideDescription_lang'] or self.B.text(sp, 60)[0])
        self.B.eff[sp] = was
        return sp, d['OverrideName_lang'] or self.B.name.get(sp, ''), int(e['MaxRanks']), out


def tidy(s): return re.sub(r'\bby -(?=\d)', 'by ', re.sub(r'\s+', ' ', s)).strip()


def merge(page, old, new):
    """the new text; numbers we can't work out ("up to 0", which depend on spell power or weapon) stay the page's own"""
    old, new = tidy(old), tidy(new); P, O, W = tidy(page).split(' '), old.split(' '), new.split(' ')
    if re.sub(r'\W', '', old).lower() != re.sub(r'\W', '', page).lower():
        fix, dig = {}, lambda t: re.search(r'\d', t)
        for op, a, b, c, d in difflib.SequenceMatcher(None, O, P, autojunk=False).get_opcodes():
            if op == 'replace' and b - a == d - c: fix.update({a + i: P[c + i] for i in range(b - a)})
        same = {}
        for a, b, n in difflib.SequenceMatcher(None, O, W, autojunk=False).get_matching_blocks(): same.update({a + i: b + i for i in range(n)})
        whole = all(a in same for a in fix)   # none of the numbers that differ was changed by Blizzard: they all stay
        for a, t in fix.items():
            if a in same and (whole or not re.search(r'[1-9]', O[a])): W[same[a]] = t
        new = ' '.join(W)
    new = re.sub(r' (\d points? ?:)', r'\n   \1', new)
    return new.replace(' The act of shapeshifting', '\n\nThe act of shapeshifting') if '\n\nThe act' in page else new


def main(a, b):
    f = glob.glob(os.path.join(PUB, 'data/talent-planner-DATA-*.js')); assert len(f) == 1, f
    s = open(f[0], encoding='utf-8').read(); head, D, tail = s[:s.index('{')], json.loads(s[s.index('{'):s.rindex('}') + 1]), s[s.rindex('}') + 1:]
    A, B, n, icons, names = Build(a), Build(b), 0, set(), {}
    man = os.path.join(b, 'ManifestInterfaceData.csv')
    if os.path.exists(man): names = {r['ID']: r['FileName'].rsplit('.', 1)[0].lower() for r in csv.DictReader(open(man, encoding='utf-8-sig'))}
    for c in D['classes']:
        for t in c['tabs']:
            for at, x in reversed(list(enumerate(t['nodes']))):
                o, w = A.talent(x['id']), B.talent(x['id'])
                if o == w: continue
                n += 1
                if not w:
                    print('%s: %s is gone' % (c['name'], x['n'])); at += sum(1 for g in t.get('gone', []) if g <= at)
                    t['nodes'].remove(x); t['gone'] = sorted(t.get('gone', []) + [at]); t['was'] = sorted(t.get('was', []) + [[at, x['n'], x['id']]]); continue
                print('%s: %s%s%s' % (c['name'], x['n'], ' is now ' + w[1] if w[1] != x['n'] else '', ', %d ranks, not %d' % (w[2], x['max']) if w[2] != x['max'] else ''))
                x['d'] = [merge(x['d'][min(k, len(x['d']) - 1)], o[3][min(k, len(o[3]) - 1)] if o else '', t2) for k, t2 in enumerate(w[3])]
                x['n'], x['max'] = w[1], w[2]
                fd = B.B.misc.get(w[0], {}).get('SpellIconFileDataID')
                if (not o or o[0] != w[0]) and names.get(fd): x['ic'] = names[fd]
            for x in t['nodes']: icons.add(x['ic'])
            t['nodes'] and [x.update(pre=[p for p in x['pre'] if any(y['id'] == p and y['r'] <= x['r'] for y in t['nodes'])]) for x in t['nodes']]   # never one from a row below: the game's table draws some lines both ways (24 Dec)
    v = head + json.dumps(D, ensure_ascii=False, separators=(',', ':')) + tail; new = 'talent-planner-DATA-%s.js' % hashlib.sha1(v.encode()).hexdigest()[:14]
    pg = os.path.join(PUB, 'talent-planner/index.html'); h = open(pg, encoding='utf-8').read(); h = h.replace(os.path.basename(f[0]), new)
    i = h.index('const ICONS = ') + 14; j = h.index(';</script>', i); IC = json.loads(h[i:j])
    for ic in sorted(icons - set(IC)):
        d = urllib.request.urlopen('https://render.worldofwarcraft.com/us/icons/56/%s.jpg' % ic, timeout=20).read(); p = '/assets/i/%s.jpg' % hashlib.sha1(d).hexdigest()[:14]
        open(PUB + p, 'wb').write(d); IC[ic] = p; print('icon', ic, p)
    h = h[:i] + json.dumps(dict(sorted(IC.items()))) + h[j:]
    os.remove(f[0]); open(os.path.join(PUB, 'data', new), 'w', encoding='utf-8').write(v); open(pg, 'w', encoding='utf-8').write(h)
    if '--plan' in sys.argv: json.dump(D, open(PLAN, 'w'), separators=(',', ':'))
    print(n, 'talents changed;', new)


if __name__ == '__main__': main(*sys.argv[1:3])
