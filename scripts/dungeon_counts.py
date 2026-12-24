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
    if write and bad: open(P, 'w', encoding='utf-8').write(json.dumps(D, ensure_ascii=False, separators=(',', ':')) + ('\n' if raw.endswith('\n') else ''))
    return bad, sorted(set(left))


if __name__ == '__main__':
    check = '--check' in sys.argv; bad, left = main(not check)
    print(len(bad), 'counts on the Dungeons page' + (' are not the quest page\'s' if check else ' changed'), '; '.join(bad[:4]), '| other numbers:' if left else '', '; '.join(left[:40]))
    if check and (bad or left): sys.exit(1)
