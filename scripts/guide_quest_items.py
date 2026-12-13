"""Quest items you use, from the game's own files -> scripts/data/guide-quest-items.json (Junhots Guide's item buttons).

An item belongs to a quest when the quest hands it to you (QuestieDB Forever: sourceItemId), needs it
(requiredSourceItems), or names it in its objective text ("... using Kurll's Pellet Gun."), and the item has a "Use:"
(ItemXItemEffect -> ItemEffect with TriggerType 0) or opens (ItemSparse Flags_0 & 4, "<Right Click to Open>"). A quest
item you open to get the quest's objective items counts too (QuestieDB Item field 4: the items that hold it; Jun, 6 Dec:
It's a Secret to Everybody, open A Small Pack for the Compass, Parchment and Key). Every quest (the addon build keeps the route's).
  python3 scripts/guide_quest_items.py /mnt/project-files/own-items
The addon build (scripts/guide_addon.py) puts the result in the addon as ns.QI; scripts/check_guide_items.py checks it.
"""
import csv, json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('GQI_OUT') or os.path.join(REPO, 'scripts/data/guide-quest-items.json')


def main(src):
    csv.field_size_limit(10 ** 8)
    meta = json.load(open(os.path.join(REPO, 'public/level-route/data/route-meta.json')))['quests']
    qdb = json.load(open(os.path.join(src, 'qdb.json')))['Quest']
    use_eff = {r['ID'] for r in csv.DictReader(open(os.path.join(src, 'ItemEffect.csv'))) if r['TriggerType'] == '0'}
    usable = {int(r['ItemID']) for r in csv.DictReader(open(os.path.join(src, 'ItemXItemEffect.csv'))) if r['ItemEffectID'] in use_eff}
    cls = {int(r['ID']): int(r['ClassID']) for r in csv.DictReader(open(os.path.join(src, 'Item.csv')))}
    name, bond = {}, {}
    opens = set()   # (opens, "<Right Click to Open>", with no Use:)
    for r in csv.DictReader(open(os.path.join(src, 'ItemSparse.csv'), encoding='utf-8')):
        i = int(r['ID']); name[i] = r['Display_lang']; bond[i] = int(r['Bonding'] or 0)
        if int(r['Flags_0'] or 0) & 4 and i not in usable: opens.add(i)
    usable |= opens
    qitem = lambda i: cls.get(i) == 12 or bond.get(i) == 4   # (a quest item: class Quest, or "Quest Item" binding)
    idb = json.load(open(os.path.join(src, 'qdb.json'))).get('Item') or {}
    # quest items with a Use:, by name (for the objective text)
    qitems = [i for i in usable if i in name and qitem(i) and len(name[i]) > 4]
    out = {}
    def link(i, q, how):
        if i in usable and i in name:
            e = out.setdefault(str(i), {'n': name[i], 'q': {}})
            e['q'].setdefault(str(q), how)
    # every quest the game files know, not only today's route: a route change then never leaves an item out (Jun, 6 Dec:
    # Clarice's Pendant, Burning Charm... were missing because this file was made before their quests joined the route)
    for q in sorted(set(meta) | set(qdb), key=int):
        d = qdb.get(q) or {}
        if d.get('11'): link(int(d['11']), q, 'given')
        for i in d.get('21') or []: link(int(i), q, 'needed')
        # the quest's objective items that come out of a quest item you open (not lockboxes or fish: quest items only)
        ob = d.get('10')
        if isinstance(ob, list): ob = {str(k + 1): v for k, v in enumerate(ob) if v}
        for o in (ob or {}).get('3') or []:
            for c in (idb.get(str(o[0])) or {}).get('4') or []:
                if qitem(int(c)) and qitem(int(o[0])): link(int(c), q, 'open')   # (both quest items: herbs from a sample don't count)
        text = ' '.join(d.get('8') or []) + ' ' + ((meta.get(q) or [None] * 6)[5] or '')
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
        # (a name in the text of a quest that gives or needs items of its own: those win. A quest whose text is the only
        # link keeps it: Sign of the Earth is needed by one quest and named by two others on the route)
        if any(h != 'named' for h in v['q'].values()): v['q'] = {q: h for q, h in v['q'].items() if h != 'named' or q not in hard}
        else: v['q'] = {q: h for q, h in v['q'].items() if v['n'] not in hard.get(q, ())}
    out = {k: v for k, v in out.items() if v['q']}
    def rec(k, v):
        r = {'n': v['n']}
        if int(k) in opens: r['o'] = 1   # (no Use:, it opens)
        r['q'] = dict(sorted(v['q'].items(), key=lambda kv: int(kv[0])))
        return r
    out = {k: rec(k, v) for k, v in sorted(out.items(), key=lambda kv: int(kv[0]))}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as o:
        json.dump(out, o, indent=0, sort_keys=False, ensure_ascii=False); o.write('\n')
    print('%d quest items to use or open, %d links' % (len(out), sum(len(v['q']) for v in out.values())))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/own-items')
