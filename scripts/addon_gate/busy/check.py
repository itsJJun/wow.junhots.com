#!/usr/bin/env python3
"""All jj addons together in the busy moments (board 23 Dec; built by the jj Pets thread): check.py SET_DIR [walk ...]

play.py plays five walks, each on six screens (16:9 and 4:3 at UI scale 100%, 65% and 115%), the busy one also with every
jj window at 130% (the kit's own slider, BIG):
  busy             level 20: auction house, trainers, vendor, mailbox, bags, character, spellbook, talents, professions,
                   world map, a dungeon fight, low health in it (28 moments)
  orc, human       the first ten minutes of a new character: quest, loot, death, level, reward, trainer, vendor
  warrior, priest  the second evening of a level 60 with every quest done
Each walk is played once more with the mouse put on everything that shows a tip (play.py's HOVER), for Lua errors only.
Every window that a chat command or a button opens is opened once more on small screens in German and Russian (OPENED; the
board, 24 Dec): "big" = higher or wider than the screen, so its title, its X or its lowest buttons can't be reached;
"wanders" = opened again before it stands still, it comes to rest somewhere else (kit 21).
Fails when a jj window lies over another window or a piece of the game's screen, stands off the screen, cuts its words, two
addons say the same words at once, or (new character, level 60) the addons send the player two ways; judge.py says what counts.

Faults their owner knows of stand in a file kept by hand, not in the repo (KNOWN; JUNHOTS_BUSY_KNOWN names another), as in
first_login/check.py:   kind A B | addon folder | version it must be gone in
(? = no version set yet, stays = agreed as it is, stays on 4:3, 1080p at 115% = agreed on these screens, a fault on the others)

gate.py runs it with --set (the build under test in place of the set's own) and reports what involves that addon: the busy
walk always, the other four when it is jj Guide, jj Travel or jj Gear (GUIDES), the ones that lead the player."""
import contextlib, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE)); sys.dont_write_bytecode = True
from busy import judge
from first_login.check import known_faults, no_quests

KNOWN = os.environ.get('JUNHOTS_BUSY_KNOWN') or '/mnt/project-files/addon-gate/tools/busy/known.txt'
SCREENS = {'1365x768': '1080p/1440p', '2100x1181': '1080p at 65%', '1187x668': '1080p at 115%',
           '1024x768': '4:3', '1575x1181': '4:3 at 65%', '890x668': '4:3 at 115%'}
BIG = {'1365x768@1.3': '1080p/1440p with windows at 130%', '1024x768@1.3': '4:3 with windows at 130%'}   # (kit 21's slider at its end; the busy walk)
LABELS = dict(SCREENS, **BIG, **{'1187x668@1.3': '1080p at 115% with windows at 130%'})
# every window opened once (play.py's OPEN), on the lowest screen and in the two languages with the longest words
OPENED = [(size, loc) for size in ('1187x668', '1187x668@1.3', '1024x768@1.3') for loc in ('deDE', 'ruRU')]
WALKS = ('busy', 'orc', 'human', 'warrior', 'priest')
GUIDES = ('JunhotsGuide', 'JunhotsTravel', 'JunhotsGear')
WORDS = {'over': 'one lies over the other', 'off': 'stands off the screen', 'cut': 'words do not fit', 'twice': 'both say the same words at once',
         'big': 'is bigger than the screen', 'wanders': 'does not come back to its place (JunhotsKit under 22 does that)', 'lost': 'is gone while the Guide sends you somewhere'}


# What was played once with the very same addons, gate and quest file is not played again: rel.sh starts the gate of three or four
# addons of one set at once, and each played all of it. (JUNHOTS_BUSY_CACHE names the folder, empty = none; kept a day)
CACHE = os.environ.get('JUNHOTS_BUSY_CACHE', os.path.join(tempfile.gettempdir(), 'jj-busy-cache'))
try:
    import fcntl
except ImportError:   # (Windows)
    CACHE = ''


def fingerprint(set_dir):
    h = hashlib.sha256(repr((sys.version, os.environ.get('SET2'))).encode())
    gate_dir = os.path.dirname(HERE)
    for top, skip in ((set_dir, ()), (gate_dir, ('tests', '__pycache__', 'saves'))):
        for d, subs, files in os.walk(top, followlinks=True):
            subs[:] = sorted(x for x in subs if x not in skip)
            for f in sorted(files):
                path = os.path.join(d, f)
                h.update(f'{os.path.relpath(path, top)} {os.path.getsize(path)}\n'.encode())
                if f.lower().endswith(('.lua', '.toc', '.xml', '.py', '.json')):   # (of pictures and sounds the size will do: the stand-in never reads them)
                    with open(path, 'rb') as x:
                        h.update(x.read())
    with open(os.path.join(os.path.dirname(os.path.dirname(gate_dir)), 'public/level-route/data/quests-all.json'), 'rb') as f:
        h.update(f.read())
    return h.hexdigest()[:24]


@contextlib.contextmanager
def kept(name):
    """Where a play's answer is kept, held until it is there (two gates at once: the second waits for the first's), or None."""
    if not CACHE:
        yield None
        return
    path = os.path.join(CACHE, name)
    with open(path + '.lock', 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        yield path


def tidy():
    os.makedirs(CACHE, exist_ok=True)
    for f in os.listdir(CACHE):
        with contextlib.suppress(OSError):
            if time.time() - os.path.getmtime(os.path.join(CACHE, f)) > 86400:
                os.remove(os.path.join(CACHE, f))


class Played:
    """found: {fault as known.txt names it: {screen: [(moment, details)]}}, broken: [texts], errors: [(addon, error)],
    moments: how many, clean: how many of them add no fault to what is there all the time."""

    def __init__(self, set_dir, walks=WALKS):
        self.found, self.broken, self.errors, names, dirty = {}, [], [], set(), set()
        tmp = tempfile.mkdtemp(prefix='busy-')   # (TMPDIR of the runs too: what the evening before saved goes with it)
        env = {k: v for k, v in os.environ.items() if k not in ('SHOT', 'MOMENT', 'YESTERDAY', 'HOVER', 'OPEN', 'LOCALE')}

        if CACHE:
            tidy()
        mark = CACHE and fingerprint(set_dir)

        def play(job):
            walk, size, more = job
            name = f'{walk}-{size}{"-".join([""] + sorted(more.values()))}.json'
            with kept(f'{mark}-{name}') as path:
                if path and os.path.exists(path):
                    with open(path) as f:
                        return walk, size, json.load(f), ''
                return run(walk, size, more, os.path.join(tmp, name), path)

        def run(walk, size, more, out, path):
            p = subprocess.run([sys.executable, os.path.join(HERE, 'play.py'), os.path.abspath(set_dir), size, out],
                               env=dict(env, WALK=walk, TMPDIR=tmp, **more), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            if p.returncode or not os.path.exists(out):
                return walk, size, None, p.stdout
            if path:
                shutil.copy(out, path + '.new')
                os.replace(path + '.new', path)
            with open(out) as f:
                return walk, size, json.load(f), ''
        try:
            with ThreadPoolExecutor(6) as pool:
                played = list(pool.map(play, [(w, s, {}) for w in walks for s in ({**SCREENS, **BIG} if w == 'busy' else SCREENS)]
                                       + [(w, next(iter(SCREENS)), {'HOVER': '1'}) for w in walks]
                                       + [('busy', s, {'OPEN': '1', 'LOCALE': loc}) for s, loc in OPENED if 'busy' in walks]))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        for walk, size, d, txt in played:
            if d is None:
                self.broken.append(f'{walk}, {LABELS[size]}: did not play to the end: {txt[-600:]}')
                continue
            tag = '' if walk == 'busy' else walk + ' '
            names |= {tag + m['name'] for m in d['moments']}
            self.errors += [tuple(e) for e in d['errors'] if tuple(e) not in self.errors]
            for win, o in (d.get('opened') or {}).items():
                wide, high = o['w'] - d['screen'][0], o['h'] - d['screen'][1]
                if o['off'] > 4:   # (under that only its thin edge)
                    self.found.setdefault(('big ' if max(wide, high) > 0 else 'off ') + win, {}).setdefault(LABELS[size], []).append(
                        ('opened', '%d x %d, %d off the screen' % (o['w'], o['h'], o['off'])))
            for win, o in (d.get('wander') or {}).items():
                self.found.setdefault('wanders ' + win, {}).setdefault(LABELS[size], []).append(('opened', '%s: %.0f px away' % (o['how'], o['off'])))
            faults = judge.faults(d) if d['moments'] else []
            always = {(k, n) for moment, k, n, _ in faults if moment.startswith('0 ')}
            dirty |= {tag + moment for moment, k, n, _ in faults if (k, n) not in always}
            for moment, k, n, text in faults:
                self.found.setdefault(judge.key(k, n), {}).setdefault(LABELS[size], []).append((tag + moment, text))
        self.moments, self.clean = len(names), len(names - dirty)


def where(by_screen):
    """One line a screen: its first moments."""
    return ['%s: %s' % (s, '; '.join(list(dict.fromkeys('%s (%s)' % x for x in at))[:3])[:200]) for s, at in by_screen.items()]


def screens(v):
    """the screens "stays on ..." names, None = no such limit"""
    return [x.strip() for x in v[len('stays on '):].split(',')] if v.startswith('stays on ') else None


def parts(found, known):
    """[(fault, {screen: moments}, known?)]: one agreed on some screens only is two, if it is on others too"""
    out = []
    for key, at in sorted(found.items()):
        only = screens(known[key][1]) if key in known else None
        if only is None:
            out.append((key, at, key in known))
            continue
        for yes in (True, False):
            some = {s: x for s, x in at.items() if (s in only) == yes}
            if some:
                out.append((key, some, yes))
    return out


def wrong_screens(known):
    return [f'{k} | {" | ".join(v)}' for k, v in known.items() if set(screens(v[1]) or ()) - set(LABELS.values())]


def gate(rep, set_dir, name, walks=None):
    """gate.py's view: what involves the addon under test, by name or as the one who has to fix it."""
    if no_quests():
        return rep.err('busy moments: ' + no_quests())
    walks = walks or (WALKS if name in GUIDES else WALKS[:1])
    known, late, bad = known_faults(set_dir, KNOWN)
    for ln in bad + wrong_screens(known):
        rep.warn(f'busy moments: {KNOWN}: "{ln}" needs its addon and version (or its screens)')
    mine = re.compile(r'(?<![A-Za-z])' + re.escape(name))
    d = Played(set_dir, walks)
    for t in d.broken:
        rep.err('busy moments: ' + t)
    for who, e in d.errors:
        if mine.search(who + ' ' + e):
            rep.err(f'busy moments: LUA {who} {e[:240]}')
    for key, at, ok in parts(d.found, known):
        if not mine.search(key) and known.get(key, ('',))[0] != name:
            continue
        kind, _, who = key.partition(' ')
        text = f'busy moments: {who}: ' + (WORDS[kind] + ' ' if kind in WORDS else '') + f'[{key}]; ' + ' / '.join(where(at)[:2])
        if ok and key not in late:
            rep.note(text + '; known, ' + due(known[key]))
        else:
            rep.err(text + (f'; it was to be gone by {" ".join(known[key])}' if ok else f'; agreed only {known[key][1][6:]}' if key in known else ''))
    rep.note(f'busy moments: {d.moments} played ({", ".join(walks)}) on {len(SCREENS)} screens with all addons of the set')


def due(who):
    return {'?': f'{who[0]} has no version set for it yet'}.get(who[1]) or ('agreed as it is' + who[1][5:] if who[1].startswith('stays') else 'gone by ' + ' '.join(who))


def main():
    if no_quests():
        sys.exit('FAIL ' + no_quests())
    set_dir, walks = sys.argv[1], sys.argv[2:] or WALKS
    known, late, wrong = known_faults(set_dir, KNOWN)
    wrong += wrong_screens(known)
    if wrong:
        print(f'FAIL {KNOWN}: "{wrong[0]}" needs its addon and version (or its screens)')
        return 1
    d = Played(set_dir, walks)
    bad = len(d.broken) + len(d.errors)
    for t in d.broken:
        print('FAIL', t)
    for e in d.errors:
        print('FAIL LUA', *e)
    for key, at, ok in parts(d.found, known):
        ok = ok and key not in late
        bad += not ok
        print('%-5s %s%s' % ('known' if ok else 'FAIL', key, '' if key not in known else '   (%s%s)' % (
            due(known[key]), '' if ok else ', and that version is in the set' if key in late else ', not on these screens')))
        for ln in where(at):
            print('        ' + ln)
    if not d.broken and set(walks) == set(WALKS):
        for key in sorted(set(known) - set(d.found)):   # (one that is not due yet may only be gone in the stand-in)
            if key in late:
                bad += 1
            print('%-5s %s: "%s" is fixed, take the line out' % ('FAIL' if key in late else 'note', KNOWN, key))
    print('busy moments: %s   (%d moments, %d of them add no fault of their own on any screen)' % (
        'PASS' if not bad else f'{bad} to fix', d.moments, d.clean))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
