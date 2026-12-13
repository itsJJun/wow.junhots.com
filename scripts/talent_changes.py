"""Talent changes from Classic, for the Talent planner (Wowhead Forever's "talent changes" tool, 12 Dec board sweep).

For each Forever talent: is it the same as Classic, changed, renamed (Classic name), or new in Forever, with Classic's
text at the matching rank and the changed words marked in both texts. For each tree: the Classic talents Forever dropped.

Sources: Forever talents = the planner's own data on the site (public/data/talent-planner-DATA-*.js) and
public/data/talent-spells.json (first-rank spell id per talent). Classic = Classic Era game files (build 1.15.9.70576,
wago.tools) in /mnt/project-files/website/spells/era/ (Talent.csv, TalentTab.csv, spell tables), with Classic's numbers
from the CMaNGOS spell table (farm-finder/src/cdb.sql.gz), rendered by class_spells.Book like the Class spells page.

A talent counts as changed only when its numbers, ranks or meaning differ: Forever's tooltips reword many Classic lines
("Gives the" -> "Gives your", "1 sec" -> "1.0 sec", Oxford commas), and those alone are not a change.
Run by hand after the planner data changes: python3 scripts/talent_changes.py  ->  public/data/talent-changes.json
"""
import collections, csv, glob, gzip, json, os, re
import class_spells as CS

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ERA = CS.E
CLS = {1: 'WARRIOR', 2: 'PALADIN', 3: 'HUNTER', 4: 'ROGUE', 5: 'PRIEST', 7: 'SHAMAN', 8: 'MAGE', 9: 'WARLOCK', 11: 'DRUID'}
# words Forever's tooltips add or drop without changing what the talent does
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


def main():
    s = open(sorted(glob.glob(os.path.join(REPO, 'public', 'data', 'talent-planner-DATA-*.js')))[-1], encoding='utf-8').read()
    D = json.loads(s[s.find('{'):s.rfind('}') + 1])
    spell_of = {v: int(k) for k, v in json.load(open(os.path.join(REPO, 'public', 'data', 'talent-spells.json'))).items()}
    cb = CS.Book(ERA, classic_numbers=classic_numbers()); cb.talents = set()
    tabs = {r['ID']: r['Name_lang'] for r in CS.rd(ERA, 'TalentTab.csv')}
    icons = {r['ID']: r['FileName'].rsplit('.', 1)[0].lower() for r in CS.rd(os.path.join(CS.SRC, 'own-items'), 'ManifestInterfaceData.csv')}
    classic, by_spell = collections.defaultdict(dict), {}
    for r in CS.rd(ERA, 'Talent.csv'):
        ranks = [int(r['SpellRank_%d' % k]) for k in range(9) if int(r['SpellRank_%d' % k] or 0)]
        c = CLS.get(int(r['ClassID']))
        if not ranks or not c: continue
        nm = cb.name.get(str(ranks[0]))
        for x in ranks:   # "$D" (the spell's duration, upper case) reads like "$d"
            d = cb.desc.get(str(x))
            if d and '$D' in d[1]: cb.desc[str(x)] = (d[0], d[1].replace('$D', '$d'), d[2])
        m = cb.misc.get(str(ranks[0])) or {}
        classic[c][nm] = {'tab': tabs[r['TabID']], 'r': int(r['TierID']) + 1, 'c': int(r['ColumnIndex']) + 1, 'ic': icons.get(m.get('SpellIconFileDataID'), ''),
                          'd': [tidy(cb.text(x, 60)[0]) for x in ranks]}
        for x in ranks: by_spell[x] = (c, nm)
    out = {'c': {}, 'g': {}, 'n': {}}
    report = []
    for cl in D['classes']:
        cid, C = cl['id'], classic[cl['id']]
        used, rows, cnt = set(), {}, collections.Counter()
        names = {n['n'] for t in cl['tabs'] for n in t['nodes']}
        for t in cl['tabs']:
            for n in t['nodes']:
                was = n['n'] if n['n'] in C else None
                if not was:   # renamed: Forever kept Classic's spell for it (Improved Curse of Agony -> Improved Bane of Agony)
                    hit = by_spell.get(spell_of.get(n['n'], 0))
                    if hit and hit[0] == cid and hit[1] not in names: was = hit[1]
                if not was:
                    rows[n['n']] = ['n']; cnt['new'] += 1; continue
                used.add(was)
                k, fd = C[was], [tidy(x) for x in n['d']]
                m = len(k['d'])
                same = m == n['max'] and all(same_text(k['d'][i], fd[i]) for i in range(m))
                if same and was == n['n'] and k['tab'] == t['name']:
                    cnt['same'] += 1; continue
                ranks = []   # rank by rank when the rank count is the same; else full rank against full rank
                for i in (range(m) if m == n['max'] else [None]):
                    ct, ft = (k['d'][i], fd[i]) if i is not None else (k['d'][-1], fd[-1])
                    ranks.append(list((ct, ft) if same_text(ct, ft) else CS.marks(ct, ft)))
                # [status, Classic name if renamed, Classic ranks, Classic tree if moved, [[Classic text, Forever text] per rank, or one pair at full rank]]
                rows[n['n']] = ['r' if same else 'c', was if was != n['n'] else '', m, k['tab'] if k['tab'] != t['name'] else '', ranks]
                cnt['same' if same else 'changed'] += 1
        gone = [[k['tab'], nm, len(k['d']), k['d'][-1], k['ic']] for nm, k in sorted(C.items(), key=lambda x: (x[1]['tab'], x[1]['r'], x[1]['c'])) if nm not in used]
        out['c'][cid], out['g'][cid] = rows, gone
        out['n'][cid] = [cnt['same'], cnt['changed'], cnt['new'], len(gone)]
        report.append('%-8s %2d same, %2d changed, %2d new, %2d gone' % (cid, cnt['same'], cnt['changed'], cnt['new'], len(gone)))
    path = os.path.join(REPO, 'public', 'data', 'talent-changes.json')
    json.dump(out, open(path, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    print('\n'.join(report)); print(path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
