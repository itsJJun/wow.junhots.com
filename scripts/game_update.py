#!/usr/bin/env python3
"""Is there a newer build of WoW Forever than the one the site shows, and what on the site is behind because of it?

  python3 scripts/game_update.py                 # nothing new: one line, exit 0. Something new: what changed, page by page, exit 2
  python3 scripts/game_update.py --from <build>  # compare the newest build with another one (to try it out)
  python3 scripts/game_update.py --done          # the site has the newest build now: writes scripts/data/game-build.json

Run every day (board, 23 Dec). Blizzard changes the game about once a week without saying all of it: in December 217 recipes, 47 talents, 38
class spells, 418 items and what every potion heals had changed, and the site still showed November. Only the live game counts (wago.tools
product "wowf"), never the beta. Only what the site shows is compared. It can't see the game's hotfix cache (DBCache.bin, on a player's PC):
about 5,800 Forever items are only in there, scripts/item_changes.py takes them from it."""
import collections, csv, glob, io, json, os, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(os.path.dirname(HERE), 'public'); AT = os.path.join(HERE, 'data/game-build.json')
TMP = os.environ.get('WAGO_DIR', '/tmp/wago')
SPELL = ['Spell', 'SpellName', 'SpellEffect', 'SpellMisc', 'SpellPower', 'SpellCooldowns', 'SpellAuraOptions', 'SpellLevels']
csv.field_size_limit(10 ** 9)


def get(url):
    r = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (site data check)'})
    return urllib.request.urlopen(r, timeout=300).read()


def newest(): return json.loads(get('https://wago.tools/api/builds'))['wowf'][0]


def table(t, build):
    """{row id: row}, without the row number wago adds"""
    f = os.path.join(TMP, build, t + '.csv')
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f), exist_ok=True); d = get('https://wago.tools/db2/%s/csv?build=%s' % (t, build))
        assert d[:200].count(b',') and b'<html' not in d[:200].lower(), 'no table %s for %s' % (t, build)
        open(f, 'wb').write(d)
    return {r['ID']: {k: v for k, v in r.items() if k != '_Index'} for r in csv.DictReader(open(f, encoding='utf-8-sig'))}


def changed(t, a, b, key='ID', only=None, cols=None):
    """ids (by `key`) whose rows are not the same in both builds"""
    A, B = table(t, a), table(t, b); out = set()
    for i in set(A) | set(B):
        x, y = A.get(i), B.get(i)
        if x == y or (x and y and cols and all(x.get(c) == y.get(c) for c in cols)): continue
        out |= {r[key] for r in (x, y) if r}
    return out if only is None else out & only


def rd(p): return json.load(open(os.path.join(PUB, p), encoding='utf-8'))


def site():
    """what the site shows: {area: {id: name}}"""
    o = {'recipes': {}, 'spells': {}, 'talents': rd('data/talent-spells.json'), 'items': {i: r[0] for i, r in rd('item/data/index.json')['i'].items()}}
    for f in glob.glob(os.path.join(PUB, 'recipe/data/r[0-9][0-9].json')): o['recipes'].update({i: r['n'] for i, r in json.load(open(f, encoding='utf-8')).items()})
    for f in glob.glob(os.path.join(PUB, 'class-spells/data/*.json')):
        d = json.load(open(f, encoding='utf-8'))
        for s in d.get('s') or [] if isinstance(d, dict) else []: o['spells'].update({str(r[0]): '%s (%s)' % (s[0], d['c'].title()) for r in s[4]})
    return o


def compare(a, b):
    """[(what, names, what to run)] for what the site shows"""
    S = site(); out = []
    def say(what, ids, names, run):
        l = sorted({names.get(i) or 'number ' + i for i in ids})
        if l: out.append((what, l, run))
    R = set(S['recipes'])
    say('Recipes: materials or how many they make', changed('SpellReagents', a, b, 'SpellID', R) | changed('SpellEffect', a, b, 'SpellID', R, ['EffectItemType', 'EffectBasePointsF', 'Variance']), S['recipes'],
        'recipe_mats.py --table SpellReagents.csv SpellEffect.csv ItemSparse.csv')
    say('Recipes: cooldowns', changed('SpellCooldowns', a, b, 'SpellID', R), S['recipes'], 'recipe_cd.py --table SpellCooldowns.csv')
    say('Recipes: skill colors', changed('SkillLineAbility', a, b, 'Spell', R, ['MinSkillLineRank', 'TrivialSkillLineRankHigh', 'TrivialSkillLineRankLow']), S['recipes'], 'recipe_skill.py')
    I = set(S['items'])
    say('Items: what vendors pay or ask', changed('ItemSparse', a, b, 'ID', I, ['SellPrice', 'BuyPrice', 'VendorStackCount']), S['items'], 'vendor_changes.py (--table and --diff) and vendor_buy.py')
    x = table('ItemSparse', b); cols = [c for c in next(iter(x.values())) if c not in ('SellPrice', 'BuyPrice', 'VendorStackCount')]
    say('Items: numbers, level, binding', changed('ItemSparse', a, b, 'ID', I, cols), S['items'], 'item_changes.py --table (and own-items/)')
    new = set(x) - set(table('ItemSparse', a)) - I
    say('Items: new in the game, no page', new, {i: x[i]['Display_lang'] for i in new}, 'db_pages.py in a throwaway worktree, then item_changes.py --rebuilt')
    sp = {t: changed(t, a, b, 'ID' if t in ('Spell', 'SpellName') else 'SpellID') for t in SPELL}; any_ = set().union(*sp.values())
    use = {r['SpellID']: r['ID'] for r in table('ItemEffect', b).values()}; of = {}
    for r in table('ItemXItemEffect', b).values(): of.setdefault(r['ItemEffectID'], set()).add(r['ItemID'])
    say('Items: what they do (Use, Equip)', {i for s in any_ & set(use) for i in of.get(use[s], ())} & I, S['items'], 'the same rebuild, item_changes.py --rebuilt')
    say('Class spells', any_ & set(S['spells']), S['spells'], 'class_spells.py, spell_source.py, class_guides.py')
    pts = changed('TraitDefinitionEffectPoints', a, b, 'TraitDefinitionID') | changed('TraitDefinition', a, b) | changed('TraitNodeEntry', a, b, 'TraitDefinitionID')
    d = {**table('TraitDefinition', a), **table('TraitDefinition', b)}
    say('Talents', (any_ | {d[i]['SpellID'] for i in pts if i in d}) & set(S['talents']) | changed('TraitNode', a, b), {**S['talents'], **{i: 'a place in a tree (%s)' % i for i in changed('TraitNode', a, b)}},
        'talent_update.py <old tables> <new tables>, talent_spells.py, talent_changes.py, class_guides.py')
    say('Quests: XP by level', changed('QuestXP', a, b), {}, 'quest_official.py (scripts/data/quest-xp.csv)')
    return out


def main():
    n = newest(); have = json.load(open(AT))['build']; a = sys.argv[sys.argv.index('--from') + 1] if '--from' in sys.argv else have
    if '--done' in sys.argv:
        open(AT, 'w').write(json.dumps({'build': n['version'], 'of': n['created_at'][:10]}) + '\n'); print('the site has', n['version']); return 0
    if n['version'] == a: print('Nothing new: the site has the newest build, %s of %s.' % (a, n['created_at'][:10])); return 0
    out = compare(a, n['version'])
    print('Blizzard updated the game on %s: build %s, the site has %s.' % (n['created_at'][:16], n['version'], a))
    if not out: print('Nothing the site shows changed. Run game_update.py --done.')
    for what, l, run in out: print('\n%s: %d\n  %s%s\n  -> %s' % (what, len(l), ', '.join(l[:12]), ' and %d more' % (len(l) - 12) if len(l) > 12 else '', run))
    return 2


if __name__ == '__main__': sys.exit(main())
