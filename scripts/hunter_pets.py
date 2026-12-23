#!/usr/bin/env python3
"""Hunter pets (12 Dec board sweep, the last Wowhead Forever gap that needs no player posts): every tameable beast on
WoW Forever with its level and spots, what each family can learn, which beast teaches each rank, and what Forever changed.

  public/hunter-pets/data/pets.json
    f: [[family id, name, icon, Classic name if renamed or '', [ability keys Forever], [ability keys Classic] or 0 if new], ...]
    a: {key: [name, icon, Classic name if renamed or '', new in Forever 0/1,
              [[spell id, pet level, Forever text (changed words marked), Classic text (marked) or '', 'c' changed / 'n' new / ''], ...]]}
    b: [[npc id, name, min level, max level, family id, rank (0 normal, 1 elite, 2 rare elite, 4 rare), uiMap or zone key,
         [x, y, x, y, ...], [[ability key, rank index], ...]], ...]   (rank index into a[key][4])
    z: {zone key: [zone name, continent, min level, max level, has a map 0/1]}
    d: beasts inside our Dungeons page's dungeons that teach something: rows like b, with the dungeon's key there for a zone and no spots
  Changed words come wrapped in \\u0001 ... \\u0002, as on the Class spells page.

Sources (WF_SRC, default /mnt/project-files):
  website/spells/CreatureFamily-<build>.csv  families on Forever (1.60.1) and Classic Era (1.15.9), wago.tools
  website/spells/wowf, website/spells/era     SkillLineAbility (what each family's skill line holds), spells, texts
  website/spells/CreatureSpellData-1.15.9...  which spells a tamed beast brings (Classic: the game files hold it; Forever's
                                              client has no such table, so who teaches what is Classic's, and the page says so)
  farm-finder/src/cdb.sql.gz                  CMaNGOS classic-db: which beasts are tameable, their family and spell set
  level-route/qdb-28nov-questie.json          Questie Forever: each beast's level and spawns on Forever
Run: python3 scripts/hunter_pets.py
"""
import collections, csv, gzip, json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(REPO, 'public')
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
sys.path.insert(0, os.path.join(REPO, 'scripts'))
import class_spells as CS

SP = os.path.join(SRC, 'website/spells')
OPEN_NOMAP = {616, 16593}
# a dungeon's area -> its page (23 Dec: Bite's best rank said "No beast in our data": Bloodaxe Worgs have it). The tracking hounds stand in the Library,
# both worgs in the lower spire. Zul'Gurub (1977) stays out: the site has no raid
DUNGEON = {718: 'wailing-caverns', 491: 'razorfen-kraul', 719: 'blackfathom-deeps', 796: 'scarlet-monastery-library', 1337: 'uldaman', 1477: 'sunken-temple',
           1583: 'lower-blackrock-spire', 1584: 'blackrock-depths', 2100: 'maraudon'}
# Forever's tooltips reword many Classic lines; only numbers or meaning count as a change (the same rules as talent changes)
SOFT = set('the your you a an by of to its it is are this that spell spells ability abilities form effect effects value contribution '
           'additional an additional'.split())


def classic_numbers():
    sql = gzip.open(os.path.join(CS.SRC, 'farm-finder/src/cdb.sql.gz'), 'rt', encoding='utf-8', errors='replace').read()
    want = ['Id', 'CastingTimeIndex', 'RecoveryTime', 'CategoryRecoveryTime', 'ProcChance', 'ProcCharges', 'StackAmount', 'DurationIndex', 'PowerType', 'ManaCost',
            'ManaCostPercentage', 'RangeIndex', 'MaxAffectedTargets'] + ['%s%d' % (k, i) for i in (1, 2, 3) for k in (
            'Effect', 'EffectBasePoints', 'EffectDieSides', 'EffectAmplitude', 'EffectRadiusIndex', 'EffectChainTarget', 'EffectMiscValue', 'EffectPointsPerComboPoint', 'EffectMultipleValue')]
    return {r['Id']: r for r in CS.table(sql, 'spell_template', want)}


def tidy(t):
    t = re.sub(r'[|]c\w{8}|[|]r', '', t or '')
    for _ in range(3):   # "$?—46374[ranged ][]", "$?A1226557[.][]": newer clients' "if you know X" text; Classic Era is the plain branch
        t = re.sub(r'\$\?[^\[\]]*?\[[^\[\]]*\]\[([^\[\]]*)\]', r'\1', t)
    t = re.sub(r'(\d)%(\d+(?:\.\d+)? (?:sec|min))', r'\1% for \2', t)   # Classic's "$s1%$d" with the word lost: "by 5%10 sec"
    return re.sub(r'\s+', ' ', t).strip()


def nums(t):
    return [re.sub(r'\.0+$', '', x) for x in re.findall(r'\d+(?:\.\d+)?', t)]


def words(t):
    w = re.sub(r"[^a-z0-9.' ]+", ' ', t.lower().replace(',', ' ')).split()
    return [x.rstrip('.') for x in w if x.rstrip('.') not in SOFT]


def same_text(a, b):
    a, b = tidy(a), tidy(b)
    if nums(a) != nums(b): return False
    wa, wb = words(a), words(b)
    if wa == wb: return True
    # one-word wording: "rage" -> "Rage", "Cat" -> "Cat Form" are folded above; plurals are the same word
    st = lambda w: [re.sub(r'(?<=[a-z]{3})s$', '', x) for x in w]
    return st(wa) == st(wb)




def rows(path):
    return list(csv.DictReader(open(path, encoding='utf-8-sig')))


def main():
    fb, cb = CS.Book(CS.F), CS.Book(CS.E, classic_numbers=classic_numbers())
    fb.talents = cb.talents = set()
    icons = {r['ID']: r['FileName'].rsplit('.', 1)[0].lower() for r in rows(os.path.join(SRC, 'own-items/ManifestInterfaceData.csv'))}
    # hunter families share the pet skill line 270; the Imp carries it too, so warlock demons are left out by id
    DEMON = {'15', '16', '17', '19', '23', '29', '30'}
    ffam = {r['ID']: r for r in rows(os.path.join(SP, 'CreatureFamily-1.60.1.71037.csv')) if r['SkillLine_1'] == '270' and r['ID'] not in DEMON}
    cfam = {r['ID']: r for r in rows(os.path.join(SP, 'CreatureFamily-1.15.9.70576.csv')) if r['SkillLine_1'] == '270' and r['ID'] not in DEMON}
    taught = {int(r['Spells_%d' % k]) for r in rows(os.path.join(SP, 'CreatureSpellData-1.15.9.70576.csv')) for k in range(4) if r['Spells_%d' % k] != '0'}

    def lines(d, fams):   # family id -> [spell ids] of its skill line (no hidden helpers)
        by = collections.defaultdict(list)
        for r in rows(os.path.join(d, 'SkillLineAbility.csv')): by[r['SkillLine']].append(int(r['Spell']))
        # the shared line adds what every family learns from beasts (Cower); Growl, Stamina, Armor and resistances
        # come from the Pet Trainer (no beast teaches them), so they stay out
        common = [s for s in by['270'] if s in taught]
        return {f: by[fams[f]['SkillLine_0']] + common for f in fams}
    fl, cl = lines(CS.F, ffam), lines(CS.E, cfam)
    fname = lambda s: fb.name.get(str(s), '')
    cname = lambda s: cb.name.get(str(s), '')
    skip = lambda n: not n or 'DND' in n or 'Scaling' in n or 'Effect' in n or n == 'Summoning'

    # ---- abilities: Forever's ranks per name (by pet level), matched to Classic's by spell id, else by name
    fab, cab = collections.defaultdict(set), collections.defaultdict(set)
    for f, ss in fl.items():
        for s in ss:
            if not skip(fname(s)): fab[fname(s)].add(s)
    for f, ss in cl.items():
        for s in ss:
            if not skip(cname(s)): cab[cname(s)].add(s)
    key = lambda n: n.lower().replace("'", '').replace('!', '').replace(' ', '-')
    A, ckey = {}, {}
    for n, ss in fab.items():
        rk = sorted(ss, key=lambda s: (fb.lvl.get(str(s), 0), s))
        was = next((c for c, cs in cab.items() if cs & ss and c != n), '') or ''
        cn = n if n in cab else was
        cr = sorted(cab.get(cn, ()), key=lambda s: (cb.lvl.get(str(s), 0), s))
        out = []
        for i, s in enumerate(rk):
            lv = fb.lvl.get(str(s), 0)
            ft = tidy(fb.text(s, max(lv, 1))[0])
            c = s if s in cr else (cr[i] if len(cr) == len(rk) else next((x for x in cr if cb.lvl.get(str(x), 0) == lv), None))
            if c is None: out.append([s, lv, ft, '', 'n' if cr else '']); continue
            ct = tidy(cb.text(c, max(cb.lvl.get(str(c), 0), 1))[0])
            if any(o[1] == lv and o[2] == ft for o in out): continue   # the same rank listed twice
            if '\u2014' in ct: out.append([s, lv, ft, '', '']); continue   # Classic's numbers unreadable: no compare
            if same_text(ct, ft) and cb.lvl.get(str(c), 0) == lv: out.append([s, lv, ft, '', '']); continue
            a, b = CS.marks(ct, ft)
            out.append([s, lv, b, a + ('' if cb.lvl.get(str(c), 0) == lv else ' \u0001(pet level %d)\u0002' % cb.lvl.get(str(c), 0)), 'c'])
        # two ranks at the same pet level (Lava Breath): only the stronger, later one is worth learning
        out = [o for j, o in enumerate(out) if not any(x[1] == o[1] for x in out[j + 1:])]
        m = fb.misc.get(str(rk[-1])) or {}
        A[key(n)] = [n, icons.get(m.get('SpellIconFileDataID'), ''), was if was and was not in fab else '', 0 if cn else 1, out]
        for c in cab.get(cn, ()): ckey[c] = (key(n), cn)
    # Classic abilities Forever dropped (Cobra Reflexes, Screech's old name is a rename): the changes list names them
    gone = sorted(c for c in cab if c not in fab and not any(A[k][2] == c for k in A))

    # ---- families
    F = []
    for f, r in sorted(ffam.items(), key=lambda x: x[1]['Name_lang']):
        fa = sorted({key(fname(s)) for s in fl[f] if not skip(fname(s))}, key=lambda k: (A[k][4][0][1], k))
        c = cfam.get(f)
        ca = sorted({ckey[s][0] if s in ckey else key(cname(s)) for s in cl.get(f, []) if not skip(cname(s))}) if c else 0
        F.append([int(f), r['Name_lang'], icons.get(r['IconFileID'], ''), c['Name_lang'] if c and c['Name_lang'] != r['Name_lang'] else '', fa, ca])

    # ---- beasts: tameable in classic-db, spawned on Forever (Questie Forever)
    sql = gzip.open(os.path.join(SRC, 'farm-finder/src/cdb.sql.gz'), 'rt', encoding='utf-8', errors='replace').read()
    ct = [r for r in CS.table(sql, 'creature_template', ['Entry', 'Name', 'MinLevel', 'MaxLevel', 'Family', 'CreatureTypeFlags', 'Rank', 'PetSpellDataId'])
          if int(r['CreatureTypeFlags']) & 1 and str(r['Family']) in ffam]
    del sql
    csd = {int(r['ID']): [int(r['Spells_%d' % k]) for k in range(4) if r['Spells_%d' % k] != '0'] for r in rows(os.path.join(SP, 'CreatureSpellData-1.15.9.70576.csv'))}
    Q = json.load(open(os.path.join(SRC, 'level-route/qdb-28nov-questie.json')))['Npc']
    tr = json.load(open(os.path.join(PUB, 'level-route/data/travel.json')))
    npcs = json.load(open(os.path.join(PUB, 'data/npcs.json')))
    mini = json.load(open(os.path.join(PUB, 'level-route/data/maps/mini.json')))['um']
    A2U, UNAME, UCONT, ULV = {}, {}, {}, {}
    for z in tr['zones']:
        A2U.setdefault(z[7], z[0]); UNAME[z[0]] = z[6]; UCONT[z[0]] = z[1]; ULV[z[0]] = (z[8], z[9])
    for a, zz in npcs['z'].items():
        if zz[1]: A2U.setdefault(int(a), zz[1]); UNAME.setdefault(zz[1], zz[0])
    B, Z, I, nospawn = [], {}, [], 0

    def teaches(r):
        teach = []
        for s in csd.get(int(r['PetSpellDataId']), []):
            if s not in ckey: continue
            k = ckey[s][0]; rk = A[k][4]
            i = next((j for j, x in enumerate(rk) if x[0] == s), None)
            if i is None:   # Forever renumbered the rank: the one at the same pet level
                i = next((j for j, x in enumerate(rk) if x[1] == cb.lvl.get(str(s), -1)), None)
            if i is not None: teach.append([k, i])
        return teach
    for r in ct:
        v = Q.get(str(r['Entry']))
        if not isinstance(v, dict) or not v.get('4') or int(v['4']) > 63: nospawn += 1; continue
        sp = v.get('7')
        if isinstance(sp, list) and v.get('9'): sp = {str(v['9']): [p for g in sp for p in (g if g and isinstance(g[0], list) else [g])]}
        if not isinstance(sp, dict): nospawn += 1; continue
        best = None
        for area, pts in sp.items():
            um = A2U.get(int(area))
            k = um if um and str(um) in mini else ('a%s' % area if int(area) in OPEN_NOMAP else None)
            pts = [p for p in pts if isinstance(p, list) and len(p) == 2 and p[0] >= 0]
            if k and pts and (best is None or len(pts) > len(best[1])): best = (k, pts, int(area))
        dn = next((DUNGEON[int(a)] for a in sp if int(a) in DUNGEON), None)
        if not best and dn and teaches(r): I.append([int(r['Entry']), v['1'], int(v['4']), int(v.get('5') or v['4']), int(r['Family']), int(r['Rank']), dn, [], teaches(r)])
        if not best: nospawn += 1; continue
        um, pts, area = best
        flat = []
        for x, y in pts[:40]: flat += [round(x, 1), round(y, 1)]
        B.append([int(r['Entry']), v['1'], int(v['4']), int(v.get('5') or v['4']), int(r['Family']), int(r['Rank']), um, flat, teaches(r)])
        if isinstance(um, int): Z[um] = [UNAME.get(um, '?'), UCONT.get(um, 0)] + list(ULV.get(um, (0, 0))) + [1]
        else: Z[um] = [npcs['z'][str(area)][0], 2, 0, 0, 0]
    for k in Z:
        if not Z[k][4] or Z[k][2] is None:   # no map, or a city without a level range: the beasts' own levels
            ls = [b for b in B if b[6] == k]; Z[k][2] = min(b[2] for b in ls); Z[k][3] = max(b[3] for b in ls)
    B.sort(key=lambda b: (b[2], b[1]))
    os.makedirs(os.path.join(PUB, 'hunter-pets/data'), exist_ok=True)
    out = {'f': F, 'a': A, 'b': B, 'z': Z, 'g': gone, 'd': sorted(I, key=lambda b: (b[2], b[1]))}
    json.dump(out, open(os.path.join(PUB, 'hunter-pets/data/pets.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('hunter pets: %d beasts in %d zones, %d families, %d abilities (%d new), %d teach something; %d tameable without a Forever spawn; gone: %s' % (
        len(B), len(Z), len(F), len(A), sum(a[3] for a in A.values()), sum(1 for b in B if b[8]), nospawn, ', '.join(gone)))


if __name__ == '__main__':
    main()
