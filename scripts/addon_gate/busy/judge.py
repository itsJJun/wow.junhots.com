#!/usr/bin/env python3
"""What is wrong in the busy moments: judge.faults(play.py's json) -> [(moment, kind, names, text)]
  over      a jj window or box lies over another window or box, or over a piece of the game's screen
  off       more than 2 px off the screen
  cut       words that do not fit their place
  twice     two addons say the same words at once
What the player opens may cover what is always on the screen (the game's own windows do that too): not a fault, unless the
covered one shines through on top."""
import json, re, sys
M = 6
COVER = {('JunhotsMarketWindow', 'AuctionHouseFrame'), ('JunhotsPetsTrainer', 'MerchantFrame')}   # takes that window's place, with a button back to it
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
def faults(d):
    W, H = d['screen']; out = []; always = {b['name'] for b in d['moments'][0]['boxes'] if b['kind'] == 'jj' and not b.get('host')}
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
        said = {}
        for b in jj:
            if b.get('host') == 'WorldMapFrame': continue   # (the map's own key names the quests it draws)
            for t in {clean(x) for x in b['words'].split(' | ')}:
                if len(t) > 11 and re.search('[A-Za-z]{4}', t): said.setdefault(t, set()).add(b['owner'])
        for t, o in sorted(said.items()):
            if len(o) > 1: add('twice', *sorted(o), text=t)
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
