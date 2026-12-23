#!/usr/bin/env python3
"""All jj addons together in the busy moments (board 23 Dec; built by the jj Pets thread): check.py SET_DIR

play.py opens 26 moments (moments.py: auction house, trainers, vendor, mailbox, bags, character, spellbook, talents,
professions, world map, a dungeon fight) on six screens side by side: 16:9 and 4:3 at UI scale 100%, 65% and 115%.
Fails when a jj window lies over another window or a piece of the game's screen, stands off the screen, cuts its words, or
two addons say the same words at once; judge.py says what counts and what does not.

Faults their owner knows of stand in a file kept by hand, not in the repo (KNOWN; JUNHOTS_BUSY_KNOWN names another), as in
first_login/check.py:   kind A B | addon folder | version it must be gone in   (? = no version set yet, stays = agreed as it is)

gate.py runs it with --set (the build under test in place of the set's own) and reports what involves that addon."""
import json, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE)); sys.dont_write_bytecode = True
from busy import judge
from first_login.check import known_faults

KNOWN = os.environ.get('JUNHOTS_BUSY_KNOWN') or '/mnt/project-files/addon-gate/tools/busy/known.txt'
SCREENS = {'1365x768': '1080p/1440p', '2100x1181': '1080p at 65%', '1187x668': '1080p at 115%',
           '1024x768': '4:3', '1575x1181': '4:3 at 65%', '890x668': '4:3 at 115%'}
WORDS = {'over': 'one lies over the other', 'off': 'stands off the screen', 'cut': 'words do not fit', 'twice': 'both say the same words at once'}


class Played:
    """found: {fault as known.txt names it: {screen: [(moment, details)]}}, broken: [texts], errors: [(addon, error)],
    moments: how many, clean: how many of them add no fault to what is there all the time."""

    def __init__(self, set_dir):
        self.found, self.broken, self.errors, names, dirty = {}, [], [], set(), set()
        tmp, run = tempfile.mkdtemp(prefix='busy-'), []
        env = {k: v for k, v in os.environ.items() if k not in ('SHOT', 'MOMENT')}
        try:
            for size in SCREENS:
                out = os.path.join(tmp, size + '.json')
                run.append((size, out, subprocess.Popen(
                    [sys.executable, os.path.join(HERE, 'play.py'), os.path.abspath(set_dir), size, out], env=env,
                    stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)))
            for size, out, p in run:
                txt = p.communicate()[0]
                if p.returncode or not os.path.exists(out):
                    self.broken.append(f'{SCREENS[size]}: did not play to the end: {txt[-600:]}')
                    continue
                with open(out) as f:
                    d = json.load(f)
                names |= {m['name'] for m in d['moments']}
                self.errors += [tuple(e) for e in d['errors'] if tuple(e) not in self.errors]
                faults = judge.faults(d)
                always = {(k, n) for moment, k, n, _ in faults if moment.startswith('0 ')}
                dirty |= {moment for moment, k, n, _ in faults if (k, n) not in always}
                for moment, k, n, text in faults:
                    self.found.setdefault(judge.key(k, n), {}).setdefault(SCREENS[size], []).append((moment, text))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        self.moments, self.clean = len(names), len(names - dirty)


def where(by_screen):
    """One line a screen: its first moments."""
    return ['%s: %s' % (s, '; '.join(list(dict.fromkeys('%s (%s)' % x for x in at))[:3])[:200]) for s, at in by_screen.items()]


def gate(rep, set_dir, name):
    """gate.py's view: what involves the addon under test."""
    known, late, bad = known_faults(set_dir, KNOWN)
    for ln in bad:
        rep.warn(f'busy moments: {KNOWN}: "{ln}" needs its addon and version')
    mine = re.compile(r'(?<![A-Za-z])' + re.escape(name))
    d = Played(set_dir)
    for t in d.broken:
        rep.err('busy moments: ' + t)
    for who, e in d.errors:
        if mine.search(who + ' ' + e):
            rep.err(f'busy moments: LUA {who} {e[:240]}')
    for key, at in sorted(d.found.items()):
        if not mine.search(key):
            continue
        kind, _, who = key.partition(' ')
        text = f'busy moments: {who}: {WORDS[kind]} [{key}]; ' + ' / '.join(where(at)[:2])
        if key in known and key not in late:
            rep.note(text + '; known, ' + due(known[key]))
        else:
            rep.err(text + (f'; it was to be gone by {" ".join(known[key])}' if key in known else ''))
    rep.note(f'busy moments: {d.moments} played on {len(SCREENS)} screens with all addons of the set')


def due(who):
    return {'stays': 'agreed as it is', '?': f'{who[0]} has no version set for it yet'}.get(who[1], 'gone by ' + ' '.join(who))


def main():
    set_dir = sys.argv[1]
    known, late, wrong = known_faults(set_dir, KNOWN)
    if wrong:
        print(f'FAIL {KNOWN}: "{wrong[0]}" needs its addon and version')
        return 1
    d = Played(set_dir)
    bad = len(d.broken) + len(d.errors)
    for t in d.broken:
        print('FAIL', t)
    for e in d.errors:
        print('FAIL LUA', *e)
    for key, at in sorted(d.found.items()):
        ok = key in known and key not in late
        bad += not ok
        print('%-5s %s%s' % ('known' if ok else 'FAIL', key, '' if key not in known else '   (%s%s)' % (
            due(known[key]), '' if ok else ', and that version is in the set')))
        for ln in where(at):
            print('        ' + ln)
    if not d.broken:
        for key in sorted(set(known) - set(d.found)):   # (one that is not due yet may only be gone in the stand-in)
            if key in late:
                bad += 1
            print('%-5s %s: "%s" is fixed, take the line out' % ('FAIL' if key in late else 'note', KNOWN, key))
    print('busy moments: %s   (%d moments, %d of them add no fault of their own on any screen)' % (
        'PASS' if not bad else f'{bad} to fix', d.moments, d.clean))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
