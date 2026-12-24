#!/usr/bin/env python3
"""Quest steps that are no kill (23 Dec: Rediscovering the Light, "heal 5 Injured Deathguards", counted "Kills 5"; "Speak with Zarrin" said "Level 13";
steps were called "Credit" and "DNT KILL CREDIT"). The quest data has one kind of step for all of them.

  python3 scripts/quest_words.py [--check]          # after quest_pages.py: sets "nk" (no kill) on the step, quest.js then shows the quest's own words
  python3 scripts/quest_words.py --table <qdb.json> # scripts/data/quest-words.json anew: {quest: {step's id: 1, or its plain name}}

Quests without a step (24 Dec: "Just a talk" stood on "Slay 10 Lost Ones"): scripts/data/quest-tasks.json, read one by one: "words" = the quest's own words are the step
({k: "t"}), "items" = [id, number] to bring, "first" = things you need before the step ("fi": Facing Negolash, 10 Barbecued Buzzard Wings to lure him).

How many: Questie leaves the number out on 107 kills ("8 Youths, 6 Protectors and a Matriarch" added up to 14). scripts/data/quest-counts.json {quest: {step's id: number}}
holds the 55 a person read in the quest's own words; where the words give no number quest.js shows no total.

No kill: the quest's own words have no word for killing, or the name is a mark the game keeps for itself ("Tower One marked").
The 36 Hinterlands and Feralas Missions (81786-81874) read "This quest is no longer available within the game." in Questie's data only. The board settled it twice
(23 Dec): they and their papers STAY LISTED, because Blizzard's own file holds all 36 with text, XP and rewards; quest.js says both in one line."""
import glob, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(REPO, 'scripts/data/quest-words.json')
KILL = re.compile(r"\b(kill(s|ed|ing)?|slay(ing)?|slain|defeat\w*|destroy\w*|eliminat\w*|murder|dispatch|execut(e|ed|ing|ion)|slaughter|assassinat\w*|end (the|to)|cull|hunt|battle|fight|purge|vanquish|"
                  r"exterminate|clear|thin|take down|death|dead|lives of|attack|crush|put down|avenge|rid|cleanse|decimation|assault on|remove \d+|impale|subdue|evil clutches|confront|bounty|no longer available)\b", re.I)
MARK = re.compile(r"\b(DNT|credit)\b|(marked|freed|banished|assaulted|signed|destroyed|planted|placed|escaped|rescued|saved|cleansed)$|^(Accept|Scare|Test|Help) ", re.I)
COUNT = os.path.join(REPO, 'scripts/data/quest-counts.json')
TASK = os.path.join(REPO, 'scripts/data/quest-tasks.json')
NAME = {'92753': 'Extra-Destructive Explosives', '92643': 'The cultist turncoat', '98067': 'Sentinel Owl', '98095': 'Apothecary Vial', '98903': 'Darkspear Islands', '98904': 'Darkspear Islands',
        '98905': 'Darkspear Islands', '98906': 'Darkspear Islands', '98907': 'Darkspear Islands', '98908': 'Darkspear Islands'}
READ = {('4866', 'Ragged John'), ('92947', 'Hyusaa Quickbreeze'), ('99134', 'Deathguard Linnea'), ('92693', 'Aamelia Windfield')}     # read one by one: the word for killing is about somebody else
read = lambda f: json.load(open(f, encoding='utf-8'))
files = lambda: sorted(glob.glob(os.path.join(REPO, 'public/quest/data/q[0-9][0-9].json')))


def table(qdb):
    N, out = read(qdb)['Npc'], {}
    for f in files():
        for q, r in read(f).items():
            for o in r.get('o') or []:
                if o.get('k') != 'k' or not o.get('src'): continue
                ot, fr = r.get('ot') or '', (N.get(str(o['src'][0]['id'])) or {}).get('13') or ''
                mark = MARK.search(o['n']); nk = mark or (q, o['n']) in READ or ot and not KILL.search(ot)
                if nk: out.setdefault(q, {})[str(o['id'])] = NAME[q] if q in NAME and re.search('DNT|credit', o['n'], re.I) else 1
    return dict(sorted(out.items(), key=lambda t: int(t[0])))


def tasks(q, r, K, I):
    """the steps of a quest our source has none for; None = nothing to change"""
    now = [o for o in r.get('o') or [] if o.get('k') != 't' and not o.get('own')]; new = list(now)
    if not now and int(q) in K['words'] and r.get('ot'): new = [{'k': 't', 'n': 'What to do', 'c': None, 'nk': 1}]
    if not now and q in K['items']: new = [{'k': 'i', 'id': i, 'n': I[str(i)][0], 'c': n, 'ic': I[str(i)][2], 'src': [], 'own': 1} for i, n in K['items'][q]]
    old = r.get('o') or []; slim = lambda l: [{k: v for k, v in o.items() if k not in ('it', 'how', 'dg')} for o in l]
    ch = slim(old) != slim(new)
    if ch: r['o'] = new
    fi = [[i, n, I[str(i)][0]] for i, n in K['first'].get(q) or []] or None
    if r['o'] and r['o'][0].get('fi') != fi:
        ch = True; r['o'][0].pop('fi', None)
        if fi: r['o'][0]['fi'] = fi
    return ch


def main(write):
    T, C, bad = read(DATA), read(COUNT), []; K = read(TASK); I = read(os.path.join(REPO, 'public/item/data/index.json'))['i']
    for f in files():
        d = read(f); n = len(bad)
        for q, r in d.items():
            if tasks(q, r, K, I): bad.append(r['n'] + ': a step')
            for o in r.get('o') or []:
                if o.get('k') == 't': continue
                w = (T.get(q) or {}).get(str(o.get('id'))) if o.get('k') == 'k' else None
                if (w and 1) != o.get('nk') or isinstance(w, str) and o['n'] != w:
                    bad.append(r['n'] + ': ' + o['n']); o.pop('nk', None)
                    if w: o['nk'] = 1
                    if isinstance(w, str): o['n'] = w
                c = (C.get(q) or {}).get(str(o.get('id')))
                if c and o.get('c') != c: bad.append(r['n'] + ': %d %s' % (c, o['n'])); o['c'] = c
            if (r.get('d') or '').strip() == 'NYI': bad.append(r['n'] + ': no text yet'); r['d'] = ''   # ("not yet implemented")
            if r.get('tp') and q in T and all(o.get('nk') for o in r['o'] if o.get('k') in ('k', 'i')) and any(t['k'] == 'tg' for t in r['tp']):   # "same monsters as": there is nobody to fight
                bad.append(r['n'] + ': same monsters'); r['tp'] = [t for t in r['tp'] if t['k'] != 'tg']
                if not r['tp']: del r['tp']
        if write and len(bad) > n: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    if '--table' in sys.argv:
        t = table(sys.argv[sys.argv.index('--table') + 1]); open(DATA, 'w', encoding='utf-8').write('{\n' + ',\n'.join('"%s": %s' % (k, json.dumps(v, separators=(',', ':'), ensure_ascii=False)) for k, v in t.items()) + '\n}\n'); print(len(t), 'quests', sum(map(len, t.values())), 'steps')
    else:
        check = '--check' in sys.argv; bad = main(not check); print('; '.join(bad[:8])); print(len(bad), 'steps', 'call something a kill that is none' if check else 'changed')
        if check and bad: sys.exit(1)
