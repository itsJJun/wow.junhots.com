#!/usr/bin/env python3
"""What is wrong in the busy moments: judge.faults(play.py's json) -> [(moment, kind, names, text)]
  over      a jj window or box lies over another window or box, or over a piece of the game's screen
  off       more than 2 px off the screen
  cut       words that do not fit their place
  twice     two addons say the same words at once, or the same count of the same thing ("Vile Familiar Head 0/6"); the Guide's own
            title under Travel's arrow is meant (board 23 Dec: it ties the two together), and as the name of the window you opened there; so is the
            quest that jj Travel's hunt box is called after, there and under the arrow, and the Guide's first line under the arrow
  lost      the Guide says how far to go (over 40 yd) and Travel's arrow is not on the screen
What the player opens may cover what is always on the screen (the game's own windows do that too): not a fault, unless the
covered one shines through on top."""
import json, re, sys
M = 6
COVER = {('JunhotsMarketWindow', 'AuctionHouseFrame'), ('JunhotsPetsTrainer', 'MerchantFrame')}   # takes that window's place, with a button back to it
NAMED = {'JunhotsTravelArrow', 'JunhotsMarketWindow'}   # may say what the Guide's title says: the arrow points there, the window is that place ("Auction House")
HUNT = 'JunhotsTravelHuntCard'   # the hunt box is called after its quest, as are the arrow then and the Guide's step (24 Dec): the name only, not its lines
HUDOK = {'MinimapCluster', 'Minimap'}
def clean(t): return re.sub(r'\|c[0-9a-fA-F]{8}|\|r|\|T[^|]*\|t|\|A[^|]*\|a', '', t).strip()
def short(n): return re.sub(r'^Junhots', '', n)
def box(b): return (b.get('sl', b['l']), b.get('sb', b['b']), b.get('sr', b['r']), b.get('st', b['t']))
def lap(a, b):
    a, b = box(a), box(b); return min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
def inside(a, b, m=4): a, b = box(a), box(b); return a[0] >= b[0] - m and a[1] >= b[1] - m and a[2] <= b[2] + m and a[3] <= b[3] + m
def button(b): return 'inimapButton' in b['name'] or b.get('host') in HUDOK
def key(k, n):   # a fault's name in known.txt: no line numbers, all bags one name
    return k + ' ' + ' '.join(sorted({re.sub(r'^ContainerFrame\w*', 'Bags', re.sub(r'\.lua:\d+', '.lua', x)) for x in n}))
def words(m, n): return next((clean(b['words']) for b in m['boxes'] if b['name'] == n), '')
def title(m):   # the Guide's title: what stands after its stop's number
    i = [x.strip() for x in words(m, 'JunhotsGuideFrame').split(' | ')]
    return next((b for a, b in zip(i, i[1:]) if a.isdigit()), None)
def line(m):   # the Guide's first line under its title, no way, count or reward: the thing you are at
    i = [x.strip() for x in words(m, 'JunhotsGuideFrame').split(' | ')]; t = title(m)
    return next((x for x in i[i.index(t) + 1:] if not re.match(r'[\d.,]+( yd| xp|/\d+)?$', x)), None) if t in i else None
def counts(t):   # {"Vile Familiar Head 0/6"}: the name may stand in a place of its own, a verb before it
    return {re.sub(r'^(Get|Kill|Use|Loot|Collect) ', '', ' '.join(x)) for x in re.findall(r"([A-Za-z][A-Za-z' -]{3,}?)(?: \| |[ :]+)(\d+/\d+)", t)}
def faults(d):
    W, H = d['screen']; out = []; seen = [b['name'] for m in d['moments'] for b in m['boxes'] if b['kind'] == 'jj' and not b.get('host')]
    always = {n for n in seen if seen.count(n) > len(d['moments']) / 2} | {b['name'] for b in d['moments'][0]['boxes'] if b['kind'] == 'jj' and not b.get('host')}   # what stays on the screen by itself
    for m in d['moments']:
        B = m['boxes']; at = {b['name']: b for b in B}; jj = [b for b in B if b['owner'] != 'Blizzard' and b['kind'] != 'tooltip']
        def add(k, *n, text=''): out.append((m['name'], k, tuple(n), text))
        free = []
        for b in jj:
            h = at.get(b.get('host') or '')
            b['part'] = bool(h and inside(b, h))
            if button(b) and b['r'] - b['l'] > 60: continue   # a layer over the whole map: its pins
            if not b['part'] and b['name'] not in ('?',): free.append(b)
            l, bb, r, t = box(b)
            if not button(b) and not (b.get('host') == 'WorldMapFrame' and b['r'] - b['l'] > 600) and (l < -2 or bb < -2 or r > W + 2 or t > H + 2) and not (h and h['name'] == 'WorldMapFrame' and b['part']): add('off', b['name'], text='%d left, %d down, %d right, %d up' % (max(0, -l), max(0, -bb), max(0, r - W), max(0, t - H)))
            for c in b.get('cut', '').split(' | '):
                if c and not c.endswith(')') or c and '(outside' not in c: add('cut', b['name'], text=clean(c))
        for i, a in enumerate(free):
            for b in free[i + 1:] + [x for x in B if x['owner'] == 'Blizzard']:
                if a['name'] == b['name'] or b['name'] in (a.get('host'),) or a['name'] == b.get('host'): continue
                if (a['name'], b['name']) in COVER: continue
                if 'WorldMapFrame' == a.get('host') and (b.get('host') == 'WorldMapFrame' and max(a['r'] - a['l'], b['r'] - b['l']) > 400 or b['name'] == 'WorldMapFrame'): continue   # layers of the map
                w, h = lap(a, b)
                if w <= (14 if b['owner'] != 'Blizzard' else M) or h <= M: continue   # (14: the empty margin round our windows, as in check.py)
                if button(a) and b['name'] in HUDOK: continue
                if button(a) and button(b) and not ('inimapButton' in a['name'] and 'inimapButton' in b['name']): continue   # a quest pin passes under the buttons on the rim
                if a.get('host') and a.get('host') == b.get('host') and a['owner'] == b['owner']: continue
                own = next((at[y] for x, y in COVER if x == a['name'] and y in at), None)
                if own and 'ContainerFrame' in b['name'] and w <= max(0, lap(own, b)[0]) + M: continue   # the game's own window reaches as far over the bags
                sa, sb = a['strata'], b['strata']
                ah, bh = a['name'] in always or button(a), b['name'] in always or button(b) or b['kind'] == 'hud'
                if ah != bh:   # an opened window and something that is always there
                    hud, win = (a, b) if ah else (b, a)
                    if hud['strata'] <= win['strata']: continue
                add('over', a['name'], b['name'], text='%dx%d%s' % (w, h, '' if sa == sb else ' (%s on top)' % short((a if sa > sb else b)['name'])) + (' approx' if b.get('approx') else ''))
        # the same words from two addons
        said, hunt = {}, clean(words(m, HUNT).split(' | ')[0])
        for b in jj:
            if b.get('host') == 'WorldMapFrame': continue   # (the map's own key names the quests it draws)
            for t in {clean(x) for x in b['words'].split(' | ')}:
                if b['name'] in NAMED and t == title(m): continue
                if b['name'] in (HUNT, 'JunhotsTravelArrow') and t == hunt: continue
                if b['name'] == 'JunhotsTravelArrow' and t == line(m): continue   # (at a stop with more than one thing to do the arrow names the one you are at, 26 Dec)
                if len(t) > 11 and re.search('[A-Za-z]{4}', t): said.setdefault(t, set()).add(b['owner'])
            for t in counts(clean(b['words'])): said.setdefault(t, set()).add(b['owner'])
        for t, o in sorted(said.items()):
            if len(o) > 1: add('twice', *sorted(o), text=t)
        far = re.search(r'\| (\d+) yd', words(m, 'JunhotsGuideFrame'))
        if far and int(far[1]) > 40 and 'JunhotsTravel' in d.get('addons', ()) and 'JunhotsTravelArrow' not in at: add('lost', 'JunhotsTravelArrow', text='the Guide says %s yd, no arrow' % far[1])
    if any(m['name'].startswith('4d') for m in d['moments']): out += ten(d)
    if any(m['name'].startswith('8c') for m in d['moments']): out += evening(d)
    return out
def ten(d):   # the first ten minutes: is there one thing to do, the same everywhere?
    out = []; M_ = {m['name'].split()[0]: m for m in d['moments']}
    def win(m, n): return next((clean(b['words']) for b in m['boxes'] if b['name'] == n), '')
    def names(m): return {b['name'] for b in m['boxes'] if b['kind'] == 'jj' and not b.get('host')}
    for n in sorted(names(M_['4e']) - names(M_['3b'])): out.append((M_['4e']['name'], 'stays', (n,), 'came up while you were dead, still there when you live again'))
    for m in d['moments']:
        g, a = win(m, 'JunhotsGuideFrame'), win(m, 'JunhotsTravelArrow'); k = m['name'].split()[0]
        for _, w, t in m['said']:
            x = re.search(r'Take (.+?) first', clean(t))
            if x and x[1] not in g: out.append((m['name'], 'other', (w, 'chat'), 'the chat says "%s", the Guide\'s window does not' % clean(t)[:60]))
        if k == '7d' and any('no upgrade' in clean(t) for _, w, t in m['said']): out.append((m['name'], 'advice', ('JunhotsGear', 'chat'), 'nothing on your feet, boots you can wear offered, and it says "no upgrade for you now"'))
        if re.search(r'levels? behind', g) and k[0] in '0123': out.append((m['name'], 'behind', ('JunhotsGuideFrame',), re.search(r'Level \d+[^|]*behind', g)[0] + ' the route, on your first quest'))
        i = [x.strip() for x in g.split(' | ')]
        if 'Train your spells' in i and not any(' to ' in x or x.startswith(('to ', 'from ')) or ' from ' in x for x in i[:i.index('Train your spells')]) and a and k in ('6g', '7'): out.append((m['name'], 'aim', ('JunhotsTravelArrow',), 'the Guide\'s first line is "Train your spells", the arrow says "%s"' % a.split(' | ')[-1]))
    return out
def evening(d):   # the first login of the evening at 60: is there one clear thing to do?
    out = []
    def win(m, n): return next((clean(b['words']) for b in m['boxes'] if b['name'].startswith(n) and b['words']), '')
    M_ = {m['name'].split()[0]: m for m in d['moments']}; gear = win(M_['1'], 'JunhotsGear/Mine.lua')
    m0 = M_['0']; behind = re.search(r'(\d+) behind', gear), re.search(r'(\d+) weak', gear)
    if 'Route done' in win(m0, 'JunhotsGuideFrame') and any(behind): out.append((m0['name'], 'idle', ('JunhotsGuideFrame',), '"Route done. Well played!" and nothing to do next, while your gear has %s' % ' and '.join(x[0] for x in behind if x)))
    for m in d['moments']:
        if m['name'][0] == '0' and any(w == 'JunhotsTravel' and 'to go anywhere' in clean(t) for _, w, t in m['said']): out.append((m['name'], 'again', ('JunhotsTravel', 'chat'), 'the first-login tip, said yesterday too'))
        a = win(m, 'JunhotsTravelArrow')
        if m['name'][0] == '8' and a and 'nside' not in a: out.append((m['name'], 'inside', ('JunhotsTravelArrow',), 'in a dungeon: "%s"' % a.split(' | ')[-1]))
    x = re.search(r'Hand of Justice \| (\d+)%', gear)
    if x and int(x[1]) < 50 and 'effect' not in gear and not d.get('effects_counted'): out.append((M_['1']['name'], 'effect', ('JunhotsGear', 'Your gear'), 'Hand of Justice %s%% in red: its extra attacks are not counted, and no word says so' % x[1]))
    return out
def table(files):
    rows = {}
    for f in files:
        d = json.load(open(f)); s = '%dx%d' % tuple(d['screen'])
        for mo, k, n, t in faults(d): rows.setdefault((k, n, t if k in ('cut', 'twice') else ''), {}).setdefault(s, []).append((mo, t))
    return rows
if __name__ == '__main__':
    for (k, n, t), s in sorted(table(sys.argv[1:]).items()):
        print('%-5s %s %s' % (k, ' + '.join(map(short, n)), t[:90]))
        for x, l in s.items(): print('        %-9s %s' % (x, '; '.join(dict.fromkeys(a.split()[0] + (' ' + b if k not in ('cut', 'twice') else '') for a, b in l))[:230]))
