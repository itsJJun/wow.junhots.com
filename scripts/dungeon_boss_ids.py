#!/usr/bin/env python3
"""Give every boss on the Dungeons page its creature ids: public/dungeons/data/dungeons.json, boss "id": [npc ids].

  python3 scripts/dungeon_boss_ids.py        (run again after the dungeon data is rebuilt)

Your own loot log (Gear Snapshot, GearSnapshotBags.loot.m) is keyed by creature id, so the page matches your kills by id,
never by name (names differ by client language and repeat across dungeons). A boss name can belong to several creatures
(Forever copies, a trash mob with the same name): we keep the ones that stand in that dungeon, by QuestieDB (Forever)
spawn zone or the Classic database's map, and print every boss we could only match by name.
"""
import csv, json, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import db_cdb

P = os.path.join(REPO, 'public/dungeons/data/dungeons.json')
D = json.load(open(P))
Q = json.load(open(os.path.join(SRC, 'level-route/qdb-28nov-questie.json')))['Npc']
AREA = {int(r['ID']): r['AreaName_lang'] for r in csv.DictReader(open(os.path.join(SRC, 'own-items/AreaTable.csv'), encoding='utf-8'))}
MAPN = {int(r['ID']): r['MapName_lang'] for r in csv.DictReader(open(os.path.join(SRC, 'own-items/Map.csv'), encoding='utf-8'))}
CMAP = db_cdb.load()['M']

byname = {}
for k, r in Q.items():
    if r.get('1'): byname.setdefault(r['1'], []).append(int(k))

def places(i):
    """names of the places this creature stands: Questie spawn zones, and the Classic map it is on"""
    out = set()
    sp = Q.get(str(i), {}).get('7') or {}
    if isinstance(sp, list): sp = {str(j + 1): v for j, v in enumerate(sp) if v}
    for z in sp: out.add(AREA.get(int(z), ''))
    m = CMAP.get(str(i))
    if m is not None: out.add(MAPN.get(int(m), ''))
    return {x for x in out if x}

base = lambda n: n.split(':')[0].strip()   # "Scarlet Monastery: Library" -> "Scarlet Monastery"
ALIAS = {'Sunken Temple': "The Temple of Atal'Hakkar"}   # the page's name -> the game's zone name
SEVEN = ['Anger\'rel', 'Seeth\'rel', 'Dope\'rel', 'Gloom\'rel', 'Vile\'rel', 'Hate\'rel', 'Doom\'rel']   # Blackrock Depths' "The Seven"
n_id = n_fb = n_none = 0
for d in D['d']:
    names = {d['n'], base(d['n']), ALIAS.get(d['n'], '')} - {''}
    for b in d['b']:
        # one row for two or more bosses ("Morphaz & Hazzas", "Jarien and Sothos", "The Seven"): every one of them
        parts = SEVEN if b['n'] == 'The Seven' else [x.strip() for x in b['n'].replace(' & ', ' and ').split(' and ')] if ' and ' in b['n'].replace(' & ', ' and ') and b['n'] not in byname else [b['n']]
        cand = [i for x in parts for i in byname.get(x, [])]
        here = [i for i in cand if places(i) & names]
        if here: b['id'] = sorted(here); n_id += 1
        elif len(cand) == 1 or (cand and not any(places(i) for i in cand)):
            b['id'] = sorted(cand); n_fb += 1   # only a name match: no spawn data says where it stands
            print('  name only: %s / %s -> %s' % (d['n'], b['n'], b['id']))
        else:
            b.pop('id', None); n_none += 1
            print('  no id: %s / %s (%d creatures by that name, none placed here)' % (d['n'], b['n'], len(cand)))
json.dump(D, open(P, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('%d bosses matched by place, %d by name only, %d without an id' % (n_id, n_fb, n_none))
