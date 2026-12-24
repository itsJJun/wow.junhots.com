#!/usr/bin/env python3
"""Waylaid Crates data (5 Dec, wowf.io idea #10) -> public/waylaid-crates/data/crates.json

Everything comes from the game's own files (wago.tools db2, product wowf 1.60.1.71139, in <SRC>/own-items/):
  each "Waylaid Crate: <tier> <type>" item has a "Stock Crate" spell; its text lists the bundles
  ("$M3 Peacebloom" = effect 3's amount of Peacebloom) and the amounts are that spell's effect base points.
Hand-in NPCs and the few known Supply Officer wares: QuestieDB (Forever), <SRC>/own-items/qdb.json.
The Shipping Label reward (50 Merchant's Favor, 2000 reputation): Blizzard's Forever quest data.
Run by hand when the game data changes (CI has no project files):  python3 scripts/crates_data.py
  --sold: only the sellers, from the item pages (after any change to them); --check: the same, changes nothing
"""
import collections, csv, json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
OWN = os.path.join(SRC, 'own-items')
PUB = os.path.join(REPO, 'public')
OUT = os.path.join(PUB, 'waylaid-crates/data/crates.json')

TIERS = ['Apprentice', 'Journeyman', 'Expert', 'Artisan']
TYPES = ['Herbs', 'Ore', 'Textiles', 'Curiosities', 'Fabrics', 'Ingots', 'Parts']
HUBS = {   # trade organisation per faction: hand-in NPC, Supply Officer (vendor), where (QuestieDB coordinates)
    'A': {'org': 'Azeroth Commerce Authority', 'rep': 2586, 'intake': 256390, 'officer': 256389, 'more': []},
    'H': {'org': 'Durotar Supply and Logistics', 'rep': 2587, 'intake': 256386, 'officer': 256384, 'more': [256400]},
}
LOOP = {'crate': 248549, 'label': [280179, 280180], 'sealed': {1: [248765, 248766, 248767, 248768], 2: [248770, 248771, 248772, 248773]}}


def sold_as_pages(sold):
    """Who sells it is what the item page says (24 Dec: Copper Tube 2 sellers here, 23 on its page). -> names of what differs"""
    out = []
    for i, s in sold.items():
        x = json.load(open(os.path.join(PUB, 'item/data/i%02d.json' % (int(i) % 100)), encoding='utf-8')).get(i) or {}; src = x.get('src') or {}
        if not src.get('v') or src['vn'] == s['n']: continue
        out.append('%s: %d sellers, its page says %d' % (x['n'], s['n'], src['vn'])); s['n'] = src['vn']
        if s['lim']: s['w'] = [[v[1], v[4]] for v in src['v'] if v[7]][:3]   # (the ones we know sell only a few)
    return out


def rows(p):
    with open(p, encoding='utf-8', newline='') as f:
        yield from csv.DictReader(f)


def main():
    sparse = {r['ID']: r for r in rows(os.path.join(OWN, 'ItemSparse.csv'))}
    item = {r['ID']: r for r in rows(os.path.join(OWN, 'Item.csv'))}
    mid = {r['ID']: r['FileName'].rsplit('.', 1)[0].lower().replace(' ', '-') for r in rows(os.path.join(OWN, 'ManifestInterfaceData.csv'))}
    ixe = collections.defaultdict(list)
    for r in rows(os.path.join(OWN, 'ItemXItemEffect.csv')): ixe[r['ItemID']].append(r['ItemEffectID'])
    ief = {r['ID']: r for r in rows(os.path.join(OWN, 'ItemEffect.csv'))}
    spell = {r['ID']: r for r in rows(os.path.join(OWN, 'Spell.csv'))}
    eff = collections.defaultdict(dict)
    for r in rows(os.path.join(OWN, 'SpellEffect.csv')): eff[r['SpellID']][int(r['EffectIndex'])] = r
    idx = json.load(open(os.path.join(PUB, 'item/data/index.json')))['i']   # the Items pages' list: name, quality, icon, slug
    byname = collections.defaultdict(list)
    for k, v in idx.items(): byname[v[0]].append(k)

    items = {}
    def keep(i):
        i = str(i)
        if i in items: return
        if i in idx: v = idx[i]; items[i] = [v[0], v[1], v[2], v[9]]
        else:   # not on the Items pages (no known source): name, quality and icon from the game files, no page
            s = sparse[i]; f = item.get(i, {}).get('IconFileDataID', '0')
            items[i] = [s['Display_lang'], int(s['OverallQualityID']), mid.get(f, ''), '']

    crates = []
    for k, r in sparse.items():
        m = re.match(r'Waylaid Crate: (?:(Earthly|Flowering) )?(\w+) (\w+)$', r['Display_lang'])
        if not m: continue
        tier, typ = m.group(2), m.group(3)
        assert tier in TIERS and typ in TYPES, r['Display_lang']
        sp = [ief[e]['SpellID'] for e in ixe[k] if ief[e]['SpellID'] != '0']
        assert len(sp) == 1, (k, sp)
        text = spell[sp[0]]['Description_lang']
        bundles = []
        for n, name in re.findall(r'\$M(\d+) ([^\n|]+)', text):
            cnt = int(float(eff[sp[0]][int(n) - 1]['EffectBasePointsF']))
            ids = [i for i in byname.get(name.strip(), []) if idx[i][5] in (7, 15)] or byname.get(name.strip(), [])   # trade goods first
            assert ids and cnt > 0, (r['Display_lang'], name, cnt)
            bundles.append([int(ids[0]), cnt]); keep(ids[0])
        assert bundles, r['Display_lang']
        q = int(r['OverallQualityID'])
        keep(k)
        crates.append({'id': int(k), 't': TIERS.index(tier), 'ty': TYPES.index(typ), 'v': m.group(1) or '', 'rl': int(r['RequiredLevel']),
                       'q': q, 'b': bundles, 'sealed': LOOP['sealed'][q][TIERS.index(tier)]})
    crates.sort(key=lambda c: (c['t'], c['ty'], c['v']))
    for i in [LOOP['crate']] + LOOP['label'] + LOOP['sealed'][1] + LOOP['sealed'][2]: keep(i)

    q = json.load(open(os.path.join(OWN, 'qdb.json')))
    npcs = {}
    for f, h in HUBS.items():
        for n in [h['intake'], h['officer']] + h['more']:
            v = q['Npc'][str(n)]; zone = list(v['7'].keys())[0]
            npcs[str(n)] = {'n': v['1'], 'title': v.get('14', ''), 'zone': int(zone), 'xy': v['7'][zone][0]}
    sells = collections.defaultdict(list)   # Supply Officer / Kodo Handler wares QuestieDB knows (the vendors may sell more)
    for k, v in q['Item'].items():
        for n in v.get('14') or []:
            if str(n) in npcs: sells[str(n)].append(int(k)); keep(k)
    for n in npcs: npcs[n]['sells'] = sorted(sells.get(n, []))
    label = {}
    for f, qid in (('A', 98247), ('H', 98248)):
        v = q['Quest'][str(qid)]; label[f] = {'quest': qid, 'item': v['10']['3'][0][0], 'rep': v['26'][0][1], 'to': v['3'][0][0], 'text': v['8'][0]}

    # the parts a bundle can be made from (Bolt of Linen Cloth = 2 Linen Cloth): names for "make it yourself" (two steps, as db.js)
    rx = json.load(open(os.path.join(PUB, 'recipe/data/index.json')))['r']
    makes = collections.defaultdict(list)
    for v in rx.values():
        if len(v) > 8 and v[8]: makes[str(v[8])].append(v)
    todo = [str(b[0]) for c in crates for b in c['b']]
    for depth in range(2):
        nxt = []
        for i in todo:
            for v in makes.get(i, []):
                for a in v[10] if len(v) > 10 else []:
                    if str(a[0]) in idx: keep(a[0]); nxt.append(str(a[0]))
        todo = nxt
    # vendors (board review 5 Dec): a vendor price counts only when a seller on Forever (QuestieDB) has unlimited stock in the
    # Classic vendor lists (CMaNGOS max count 0). Herb and part sellers sell 1-5 at a time: named in the hover, not priced.
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import db_cdb
    cdbv = db_cdb.load()['V']
    area = {r['ID']: r['AreaName_lang'] for r in rows(os.path.join(OWN, 'AreaTable.csv'))}
    vend, sold = {}, {}
    for i in list(items):
        fq = [int(n) for n in (q['Item'].get(i, {}).get('14') or [])]
        if not fq: continue
        cap = {int(n): int(mc) for n, mc in cdbv.get(i, [])}
        who = []
        for n in fq:
            v = q['Npc'].get(str(n), {}); z = v.get('9')
            who.append([v.get('1', 'NPC %d' % n), area.get(str(z), '') if z else '', cap.get(n)])
        unl = [w for w in who if w[2] == 0]
        buy = int(sparse[i]['BuyPrice'] or 0) // max(1, int(sparse[i]['VendorStackCount'] or 1))   # for one
        if unl and buy: vend[i] = buy
        sold[i] = {'w': [[w[0], w[1]] for w in (unl or who)[:3]], 'n': len(unl or who), 'lim': not unl}
    # Merchant's Favor: CurrencyTypes 3402 (wago.tools db2, same build): name, text, icon file 135725
    favor = {'n': "Merchant's Favor", 'ic': 'racial_dwarf_findtreasure',
             'd': 'Worth a considerable amount of gold and thus used as an interim currency among high-traffic merchant organizations. '
                  'Members of the Durotar Supply and Logistics or Azeroth Commerce Authority would be willing to trade for this.'}
    sold_as_pages(sold)
    out = {'v': 1, 'vend': vend, 'sold': sold, 'favor': favor, 'zones': {17: 'The Barrens', 44: 'Redridge Mountains'}, 'tiers': TIERS, 'types': TYPES, 'crates': crates, 'items': items, 'hubs': HUBS, 'npcs': npcs, 'label': label,
           'labelFavor': 50, 'loop': LOOP}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('crates: %d material crates, %d items, %d bytes' % (len(crates), len(items), os.path.getsize(OUT)))


if __name__ == '__main__':
    if len(sys.argv) > 1:   # --sold: only who sells it, from the item pages; --check: looks, exits 1 when it differs (site-checks)
        d = json.load(open(OUT, encoding='utf-8')); bad = sold_as_pages(d['sold'])
        if '--sold' in sys.argv and bad: json.dump(d, open(OUT, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
        print('\n'.join(bad[:9])); print(len(bad), 'materials name other sellers than their item page'); sys.exit(1 if bad and '--check' in sys.argv else 0)
    sys.exit(main())
