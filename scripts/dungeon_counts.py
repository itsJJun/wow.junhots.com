"""The Dungeons page and a quest's own page say the same "how many" (24 Dec: Twisted Evils 25 carvings on one, 15 on the other; The Flesh Does Not Lie 20 and 10).

  python3 scripts/dungeon_counts.py [--check]    # public/dungeons/data/dungeons.json, after quest_words.py

One place knows it: the quest page's steps (Questie, and scripts/data/quest-counts.json where Questie has none or another source is better). This writes them into
the Dungeons page's sentence. Where the two differed (board, 24 Dec): a source from Forever wins, else Classic's own table. The Dungeon Journal addon has counted Panic at
the Digsite in the game (its text says 9 Ironhide Ravasaurs, the counter stops at 8), and it alone knows the numbers of three quests of the new dungeons;
its 25 and 20 for two old quests are older than Classic's last table (15 and 10), and Questie agrees with that table."""
import glob, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(REPO, 'public/dungeons/data/dungeons.json')
rd = lambda p: json.load(open(p, encoding='utf-8'))
WORD = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve'.split())}
stem = lambda n: re.sub(r"(ies|es|s|y)$", '', n.lower())


def main(write):
    Q = {}; bad = []; left = []
    for f in glob.glob(os.path.join(REPO, 'public/quest/data/q[0-9][0-9].json')): Q.update(rd(f))
    raw = open(P, encoding='utf-8').read(); D = json.loads(raw)
    def walk(o):
        if isinstance(o, dict):
            r = Q.get(str(o.get('id')))
            if r and isinstance(o.get('o'), str):
                t = o['o']
                for s in r.get('o') or []:
                    c = s.get('c') or 0; words = s['n'].split()
                    # "25 Theradric Crystal Carvings", "20 Plagued Flesh Samples", "eight Ironhide Ravasaurs"
                    for m in re.finditer(r'(?<![\w-])(\d+|' + '|'.join(list(WORD)[2:]) + r') ' + r'(?:\w+ )?'.join(re.escape(w) if i < len(words) - 1 else re.escape(stem(w)) for i, w in enumerate(words)).replace(r'(?:\w+ )?', ' '), t, re.I):
                        n = int(m[1]) if m[1].isdigit() else WORD[m[1].lower()]
                        if n > 1 and n != c: bad.append('%s: %s, the quest page %s' % (o['n'], m[0], c or 'no number')); t = t[:m.start(1)] + str(c) + t[m.end(1):] if c else t; break
                num = {int(x) for x in re.findall(r'(?<![\d.,(])\d+(?![\d.,]*\))', t)} - {1}; own = {s['c'] for s in r.get('o') or [] if (s.get('c') or 0) > 1}
                if own and num and num != own and num != {sum(s.get('c') or 0 for s in r['o'])}: left.append('%s %s: %s, the quest page %s' % (o['id'], o['n'], sorted(num), sorted(own)))
                if t != o['o']: o['o'] = t
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(D)
    # loot the game no longer has (Incendic Bracers, Rockfist: Classic's, no such item on Forever; jj Gear 0.2.73's check found them)
    I = set()
    for f in glob.glob(os.path.join(REPO, 'public/item/data/i[0-9][0-9].json')): I.update(rd(f))
    for d in D['d']:
        for b in d['b']:
            for l in [l for l in b['l'] if str(l[0]) not in I]: bad.append('%s: %s drops %s %s, no such item in the game' % (d['n'], b['n'], l[0], (D['it'].get(str(l[0])) or ['?'])[0])); b['l'].remove(l)
    use = {str(l[0]) for d in D['d'] for b in d['b'] for l in b['l']}
    for i in [i for i in D['it'] if i not in I and i not in use]: D['it'].pop(i); D['f'].pop(i, None)
    if write and bad: open(P, 'w', encoding='utf-8').write(json.dumps(D, ensure_ascii=False, separators=(',', ':')) + ('\n' if raw.endswith('\n') else ''))
    return bad, sorted(set(left))


# who gives and takes a dungeon quest: the same person at the same spot on both pages. These say it another way on purpose (a trainer of any city, the thing instead of who stands by it)
OTHER = {(98423, 's'), (92753, 's'), (79970, 't'), (2201, 't'), (95263, 's'), (96337, 't'), (3447, 't'), (4083, 's'), (4083, 't'), (4082, 's'), (4743, 's'), (4743, 't'), (5047, 's')}


def people():
    Q = {}; bad = []; at = lambda t: [(float(a), float(b)) for a, b in re.findall(r'\((\d+(?:\.\d+)?), (\d+(?:\.\d+)?)\)', t)]
    for f in glob.glob(os.path.join(REPO, 'public/quest/data/q[0-9][0-9].json')): Q.update(rd(f))
    def walk(o):
        if isinstance(o, dict):
            r = Q.get(str(o.get('id')))
            for side, k in (('s', 'p'), ('t', 't')) if r and 'p' in o and 't' in o else ():
                w = r.get(side) or {}; n = w.get('n') or 'nobody'; l = at(o[k])
                if (r['id'], side) in OTHER or o[k].endswith(('trainers', '(mages only)', 'Not known yet')): continue
                if n.lower() not in o[k].lower(): bad.append('%s: %s here, %s on its page' % (r['n'], o[k], n))
                elif l and w.get('x') is not None and min(abs(w['x'] - x) + abs(w['y'] - y) for x, y in l) > 3: bad.append('%s: %s, on its page at %s, %s' % (r['n'], o[k], w['x'], w['y']))
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    D = rd(P); walk(D)
    lv = {}   # a boss has the level the item pages say (Archmage Arugal was 24 here and 26 there; the Avatar of Hakkar 55 and 50)
    for f in glob.glob(os.path.join(REPO, 'public/item/data/i[0-9][0-9].json')):
        for x in rd(f).values():
            for m in (x.get('src') or {}).get('d') or []: lv[m[0]] = [int(n) for n in re.findall(r'\d+', str(m[2]))]
    for d in D['d']:
        for b in d['b']:
            l = [n for i in b.get('id') or [] for n in lv.get(i) or []]
            if l and not min(l) <= (b.get('lv') or 0) <= max(l): bad.append('%s: level %s here, %s on the item pages' % (b['n'], b.get('lv'), max(l)))
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; bad, left = main(not check)
    print(len(bad), 'counts on the Dungeons page' + (' are not the quest page\'s' if check else ' changed'), '; '.join(bad[:4]), '| other numbers:' if left else '', '; '.join(left[:40]))
    who = people()
    if who: print(len(who), 'people of the Dungeons page are not the quest page\'s:', '; '.join(who[:6]))
    if check and (bad or left or who): sys.exit(1)
