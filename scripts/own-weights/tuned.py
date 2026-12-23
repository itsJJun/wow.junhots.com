#!/usr/bin/env python3
"""Last step after tune.py, learn.py, hands.py and mend.py (22 Dec): the tuned weights into tuned.json and own_weights.json.

own_weights.py starts every spec from the probes (what one more point of a stat is worth on typical gear) and then puts
the brackets of tuned.json in their place, so a new run of the probes never throws the tuning away. held.json's rules come
last. Each tuned bracket keeps what it was measured to do: `behind` = how much slower the set its weights pick levels than
the fastest set the sim itself finds, in % (before, after), on the levels it was tuned at, and `other` = the same on levels
it was not tuned at: [level, faction side, before, after].
`hands` = what the wrong choice of two weapons or a two-hander cost, in %: before, after, on other levels before, after, worst.
  OW_OUT=... python3 tuned.py"""
import datetime, glob, json, os
import own_weights as OW
WM = os.path.dirname(os.path.abspath(__file__)); FILE = os.path.join(WM, 'tuned.json')


def main():
    own = json.load(open(os.path.join(WM, 'own_weights.json')))
    T = json.load(open(FILE)) if os.path.exists(FILE) else {'W': {}}
    n = 0
    for f in sorted(glob.glob(os.path.join(os.environ['OW_OUT'], 'learn_*_*.json'))):
        cls, spec = os.path.basename(f)[6:-5].split('_')
        hf = f.replace('learn_', 'hands_'); hands = json.load(open(hf)) if os.path.exists(hf) else {}   # (hands.py: two weapons or one)
        mf = f.replace('learn_', 'mend_'); mend = json.load(open(mf)) if os.path.exists(mf) else {}   # (mend.py: levels still behind, done once more)
        base = {str(u): w for u, w in own['W'][cls][spec]['b']}
        for up, r in json.load(open(f)).items():
            w, h, rep = r['w'], hands.get(up), r['report']
            # (not where the new off hand picks a set that levels slower than what learn.py had: Beast Mastery 27, 23 Dec)
            if h and h['ohDps'][1] != h['ohDps'][0] and any(n < m - 0.3 for (_, _, _, n), (_, _, _, m) in zip(h['report'], rep)):
                h = None
            if h and h['ohDps'][1] != h['ohDps'][0]: w = dict(w or base[up], ohDps=h['ohDps'][1])
            if h: rep = h['report']
            m = mend.get(up)
            if m: w, rep = m['w'], m['report']; r = dict(r, short=[r['short'][0], m['short'][1]])
            if not w: continue
            T['W'].setdefault(cls, {}).setdefault(spec, {})[up] = dict(w=w, behind=r['short'], other=rep); n += 1
            if h: T['W'][cls][spec][up]['hands'] = h['loss'] + h['other']
    for f in sorted(glob.glob(os.path.join(os.environ['OW_OUT'], 'tune_*_*.json'))):   # (tune.py's, where learn.py didn't go)
        cls, spec = os.path.basename(f)[5:-5].split('_'); lf = f.replace('/tune_', '/learn_'); done = json.load(open(lf)) if os.path.exists(lf) else {}
        for up, r in json.load(open(f)).items():
            if up not in done and r.get('w'): T['W'].setdefault(cls, {}).setdefault(spec, {})[up] = {'w': r['w']}; n += 1
    for f in sorted(glob.glob(os.path.join(os.environ['OW_OUT'], 'rival_*_*.json'))):   # (rival.py: another list was faster there)
        cls, spec = os.path.basename(f)[6:-5].split('_')
        for up, r in json.load(open(f)).items():
            if r['which'] == 'as it was': continue
            x = T['W'].setdefault(cls, {}).setdefault(spec, {}).setdefault(up, {}); x['w'] = r['w']; x['rival'] = r['at']; n += 1
    T = {'why': 'Weights tuned on whole sets of gear in the leveling sim (tune.py, learn.py; tuned.py wrote this). README "Tuned weights".',
         'date': datetime.date.today().isoformat(), 'commit': own['meta'].get('commit', ''), 'W': T['W']}
    json.dump(T, open(FILE, 'w'), indent=1)
    own['W'] = OW.effects(OW.hold(OW.tuned(own['W'])))
    own['meta']['tuned'] = T['date']
    json.dump(own, open(os.path.join(WM, 'own_weights.json'), 'w'), indent=1)
    print('%d brackets from this run; tuned.json holds %d' % (n, sum(len(b) for s in T['W'].values() for b in s.values())))


if __name__ == '__main__': main()
