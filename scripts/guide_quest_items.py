"""Quest items you use, from the game's own files -> scripts/data/guide-quest-items.json (Junhots Guide's item buttons).

An item belongs to a quest when the quest hands it to you (QuestieDB Forever: sourceItemId), needs it
(requiredSourceItems), or names it in its objective text ("... using Kurll's Pellet Gun."), and the item has a "Use:"
(ItemXItemEffect -> ItemEffect with TriggerType 0). Only quests on the Level route.
  python3 scripts/guide_quest_items.py /mnt/project-files/own-items
The addon build (scripts/guide_addon.py) puts the result in the addon as ns.QI; scripts/check_guide_items.py checks it.
"""
import csv, json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, 'scripts/data/guide-quest-items.json')


def main(src):
    csv.field_size_limit(10 ** 8)
    meta = json.load(open(os.path.join(REPO, 'public/level-route/data/route-meta.json')))['quests']
    qdb = json.load(open(os.path.join(src, 'qdb.json')))['Quest']
    use_eff = {r['ID'] for r in csv.DictReader(open(os.path.join(src, 'ItemEffect.csv'))) if r['TriggerType'] == '0'}
    usable = {int(r['ItemID']) for r in csv.DictReader(open(os.path.join(src, 'ItemXItemEffect.csv'))) if r['ItemEffectID'] in use_eff}
    cls = {int(r['ID']): int(r['ClassID']) for r in csv.DictReader(open(os.path.join(src, 'Item.csv')))}
    name, bond = {}, {}
    for r in csv.DictReader(open(os.path.join(src, 'ItemSparse.csv'), encoding='utf-8')):
        i = int(r['ID']); name[i] = r['Display_lang']; bond[i] = int(r['Bonding'] or 0)
    # quest items with a Use:, by name (for the objective text)
    qitems = [i for i in usable if i in name and (cls.get(i) == 12 or bond.get(i) == 4) and len(name[i]) > 4]
    out = {}
    def link(i, q, how):
        if i in usable and i in name:
            e = out.setdefault(str(i), {'n': name[i], 'q': {}})
            e['q'].setdefault(str(q), how)
    for q in meta:
        d = qdb.get(q) or {}
        if d.get('11'): link(int(d['11']), q, 'given')
        for i in d.get('21') or []: link(int(i), q, 'needed')
        text = ' '.join(d.get('8') or []) + ' ' + (meta[q][5] or '')
        low = text.lower().replace('’', "'")
        for i in qitems:
            n = name[i].lower()
            if n in low and re.search(r'(?<![\w])' + re.escape(n) + r'(?![\w])', low): link(i, q, 'named')
    # the game's own links win over a name in the text: an item given or needed keeps only those; a quest that gives or
    # needs an item of that name keeps only that item (twenty "Taming Rod"s, one per quest)
    hard = {}
    for k, v in out.items():
        for q, how in v['q'].items():
            if how != 'named': hard.setdefault(q, set()).add(v['n'])
    for k, v in out.items():
        if any(h != 'named' for h in v['q'].values()): v['q'] = {q: h for q, h in v['q'].items() if h != 'named'}
        else: v['q'] = {q: h for q, h in v['q'].items() if v['n'] not in hard.get(q, ())}
    out = {k: v for k, v in out.items() if v['q']}
    out = {k: {'n': v['n'], 'q': dict(sorted(v['q'].items(), key=lambda kv: int(kv[0])))} for k, v in sorted(out.items(), key=lambda kv: int(kv[0]))}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as o:
        json.dump(out, o, indent=0, sort_keys=False, ensure_ascii=False); o.write('\n')
    print('%d quest items with a Use:, %d links' % (len(out), sum(len(v['q']) for v in out.values())))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/own-items')
