"""Talent spell ids -> talent names, for reading Gear Snapshot's saved talents (idea 38, 5 Dec).

Gear Snapshot 1.15+ saves each learned talent's rank. On WoW Forever (C_Traits) it saves them by the talent's spell id
(Jun's Warlock: 18218 = Grim Reach, 18788 = Demonic Sacrifice); older clients save the name. The Talent planner and
the Class macros talent chips turn ids into the planner's talent names with this file.

Source: the Talent planner's own game-file tables (/mnt/project-files/talent-planner/src: TraitDefinition,
TraitNodeEntry, TraitNodeXTraitNodeEntry; wago build 1.60.1) and the planner's data on the site.
Run by hand after the planner data changes: python3 scripts/talent_spells.py  ->  public/data/talent-spells.json
"""
import csv, glob, json, os

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('TP_SRC', '/mnt/project-files/talent-planner/src')


def rows(name):
    with open(os.path.join(SRC, name + '.csv'), newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def main():
    data_js = sorted(glob.glob(os.path.join(REPO, 'public', 'data', 'talent-planner-DATA-*.js')))[-1]
    s = open(data_js, encoding='utf-8').read()
    D = json.loads(s[s.find('{'):s.rfind('}') + 1])
    node = {n['id']: n['n'] for c in D['classes'] for t in c['tabs'] for n in t['nodes']}
    spell_of_def = {r['ID']: int(r['SpellID']) for r in rows('TraitDefinition') if r['SpellID'] not in ('', '0')}
    def_of_entry = {r['ID']: r['TraitDefinitionID'] for r in rows('TraitNodeEntry')}
    out, seen = {}, set()
    for r in rows('TraitNodeXTraitNodeEntry'):
        nid = int(r['TraitNodeID'])
        sp = spell_of_def.get(def_of_entry.get(r['TraitNodeEntryID'], ''))
        if nid in node and sp:
            out[str(sp)] = node[nid]; seen.add(nid)
    missing = len(node) - len(seen)
    path = os.path.join(REPO, 'public', 'data', 'talent-spells.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(dict(sorted(out.items(), key=lambda kv: int(kv[0]))), f, separators=(',', ':'))
    print(f'{len(out)} talent spells -> {path} ({missing} planner talents without a spell id)')


if __name__ == '__main__':
    main()
