#!/usr/bin/env python3
"""All jj addons together at a first login (board 23 Dec; built by the jj Pets thread): check.py SET_DIR [scene ...]

play.py plays the first minutes of a character with nothing saved in the stand-in: orc (Valley of Trials), human
(Northshire), busy (level 20, quests in the log), twenty (the same with Questie and TomTom on) and rival (with Guidelime);
others/ holds small drawn stand-ins for those three, no code of theirs. Fails when a jj window lies over another window,
two minimap buttons share a spot, more than two chat lines come in all, or anything makes a sound, tips, asks or errors
by itself. The places of the game's own quest list and minimap are made up: this finds overlaps between addons, not
exact spots in the game.

Faults their owner knows of stand in a file that is kept by hand, so not in the repo (KNOWN; JUNHOTS_FIRST_LOGIN_KNOWN
names another), one a line:   what it says | addon folder | version it must be gone in
? instead of a version waits for one, stays means agreed as it is. From its version on the fault fails, and check.py also
fails a line whose fault is gone.

gate.py runs it with --set (the build under test in place of the set's own) and reports what involves that addon."""
import json, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SCENES = ('orc', 'human', 'busy', 'twenty', 'rival')
QUESTS = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(HERE))), 'public/level-route/data/quests-all.json')   # (what the characters have done)


def no_quests():
    """A clone with only some folders: say what is missing, not what goes wrong without it."""
    return '' if os.path.exists(QUESTS) else ('not played: ' + QUESTS + ' is missing, and the characters\' quests come from it. In a clone with only '
                                              'some folders: git sparse-checkout add public/level-route/data')
KNOWN = os.environ.get('JUNHOTS_FIRST_LOGIN_KNOWN') or '/mnt/project-files/addon-gate/tools/first-login/known.txt'
SCREEN = 1365 * 768
WORDS = {'over': 'lie over each other', 'one spot': 'share one spot on the minimap', 'chat': 'chat'}


def ours(name):
    return name.startswith(('Junhots', 'GearSnapshot'))


def judge(log):
    """[(kind, who and what)] of one scene's log. What changes at one moment is put in place first and compared then: a
    window and the button beside it move together, and the log names them in any order."""
    out, box, btn, chat, moved = [], {}, {}, [], set()

    def compare():
        for name in moved & set(box):
            r = box[name]
            for o, b in box.items():
                w = min(r[0] + r[2], b[0] + b[2]) - max(r[0], b[0])
                h = min(r[1] + r[3], b[1] + b[3]) - max(r[1], b[1])
                if o != name and w > 14 and h > 6 and (ours(o) or ours(name)):   # (14: the empty margin round our windows)
                    out.append(('over', ' '.join(sorted((o, name)))))
        moved.clear()

    now = None
    for e in log:
        k, t = e['kind'], e['text']
        if e['t'] != now:
            compare()
            now = e['t']
        m = re.match(r'(\S+) \[(UIParent|minimap)\] (-?\d+),(-?\d+) (\d+)x(\d+)', t)
        if k == 'chat':
            chat.append((e['who'], t))
        elif k in ('question window', 'help tip', 'sound', 'red line', 'big notice'):
            out.append((k, f"{e['who']} {t[:80]}"))
        elif k == 'goes':
            box.pop(t, None)
        elif m:
            name, r = m[1], tuple(map(int, m.groups()[2:]))
            if m[2] == 'minimap' or 'inimap' in name or 'LibDBIcon' in name:
                if '.lua' not in name:   # (a stop's number or the way drawn on the minimap is no button)
                    btn[name] = r
                continue
            # (the game's own big windows cover what they cover; a layer over the whole screen is no window)
            if name in ('WorldMapFrame', 'MerchantFrame') or r[2] * r[3] > 0.6 * SCREEN:
                continue
            box[name] = r
            moved.add(name)
    compare()
    names = sorted(btn)
    for i, a in enumerate(names):
        for b in names[i + 1:]:   # (where they end up: some move two seconds after login)
            if ((btn[a][0] - btn[b][0]) ** 2 + (btn[a][1] - btn[b][1]) ** 2) ** 0.5 < 28:
                out.append(('one spot', a + ' ' + b))
    if len(chat) > 2:
        out.append(('chat', f'{len(chat)} lines: ' + ' / '.join(f'{w}: {c[:60]}' for w, c in chat)))
    return sorted(set(out))


def play(set_dir, scenes=SCENES):
    """[(scene, kind, text)] over the scenes, played side by side. kind 'broken': the scene did not play to its end."""
    tmp, run, out = tempfile.mkdtemp(prefix='first-login-'), [], []
    try:
        for s in scenes:
            env = dict(os.environ, SCENE=s, OUT=os.path.join(tmp, s + '.json'))
            env.pop('SHOT', None)
            run.append((s, env['OUT'], subprocess.Popen(
                [sys.executable, os.path.join(HERE, 'play.py'), os.path.abspath(set_dir)], env=env,
                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)))
        for s, path, p in run:
            txt = p.communicate()[0]
            if p.returncode or not os.path.exists(path):
                out.append((s, 'broken', 'did not play to the end: ' + txt[-600:]))
                continue
            out += [(s, k, t) for k, t in judge(json.load(open(path)))]
            out += [(s, 'LUA', ln[:240]) for ln in txt.splitlines() if ln.startswith('LUA ERROR')]
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return out


def num(v):
    return tuple(int(x) for x in re.findall(r'\d+', v or '0'))


def version(set_dir, addon):
    try:
        with open(os.path.join(set_dir, addon, addon + '.toc'), encoding='utf-8') as f:
            return re.search(r'^## Version:\s*(\S+)', f.read(), re.M)[1]
    except (OSError, TypeError):
        return '0'


def known_faults(set_dir, path=None):
    """({what: (addon, version)}, {what} whose version is in the set already, [lines that cannot be read])"""
    path = path or KNOWN
    known, late, bad = {}, set(), []
    for ln in open(path, encoding='utf-8') if os.path.exists(path) else ():
        p = [x.strip() for x in ln.split('#')[0].split('|')]
        if p == ['']:
            continue
        if len(p) != 3 or not (num(p[2]) or p[2] in ('?', 'stays') or p[2].startswith('stays on ')):   # (? = no version set yet, stays = agreed as it is, stays on X, Y = on these screens only: busy/check.py)
            bad.append(ln.strip())
            continue
        known[p[0]] = (p[1], p[2])
        if num(p[2]) and num(version(set_dir, p[1])) >= num(p[2]):
            late.add(p[0])
    return known, late, bad


def gate(rep, set_dir, name):
    """gate.py's view: what involves the addon under test."""
    if no_quests():
        return rep.err('first login: ' + no_quests())
    known, late, bad = known_faults(set_dir)
    for ln in bad:
        rep.warn(f'first login: {KNOWN}: "{ln}" needs its addon and version')
    found = {}
    for s, k, t in play(set_dir):
        if k == 'broken' or re.search(r'(?<![A-Za-z])' + re.escape(name), t) or known.get(t, ('',))[0] == name:   # (or it has to fix it)
            found.setdefault((k, t), []).append(s)
    for (k, t), scenes in sorted(found.items()):
        text = f'first login ({", ".join(scenes)}): {t}' + (f' {WORDS[k]}' if k in ('over', 'one spot') else '' if k in ('chat', 'broken', 'LUA') else f' ({k} by itself)')
        if t in known and t not in late:
            rep.note(text + f'; known, gone by {" ".join(known[t])}')
        else:
            rep.err(text + (f'; it was to be gone by {" ".join(known[t])}' if t in known else ''))
    rep.note(f'first login: {len(SCENES)} starts played with all addons of the set')


def main():
    if no_quests():
        sys.exit('FAIL ' + no_quests())
    set_dir, scenes = sys.argv[1], sys.argv[2:] or SCENES
    known, late, wrong = known_faults(set_dir)
    if wrong:
        print(f'FAIL {KNOWN}: "{wrong[0]}" needs its addon and version')
        return 1
    bad, seen, hit = 0, set(), set()
    for s, k, t in play(set_dir, scenes):
        kn = t in known and t not in late
        bad += not kn
        seen.add(t)
        hit.add(s)
        print('%-5s %-7s %-9s %s%s' % ('known' if kn else 'FAIL', s, k, t, '' if t not in known else '   (gone by %s%s)' % (
            ' '.join(known[t]), '' if kn else ', and that version is in the set')))
    for s in scenes:
        if s not in hit:
            print(f'ok    {s}')
    for t in set() if sys.argv[2:] else late - seen:   # (only when every scene was played)
        print(f'FAIL {KNOWN}: "{t}" is fixed, take the line out')
        bad += 1
    print('first login: %s' % ('PASS' if not bad else f'{bad} to fix'))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
