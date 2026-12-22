#!/usr/bin/env python3
"""Mutation check for addon tests: break one line of the addon on purpose, run the test, put the line back.
The test must fail on the broken code ("CAUGHT"); if it still passes, it does not check that line ("MISSED").

19 Dec (board, Gear 0.2.46-0.2.48): a runner was given a test name that did not exist. The missing file made
python exit with an error, the runner counted any error as "caught", and every mutation of three releases read
CAUGHT while no test had run. So this runner refuses, before it changes anything:
  - a test command that does not pass on the unchanged code (missing file, typo, broken test, a failing check),
  - a test that passes again with the change in place but printed "can't open file" or "No such file",
  - a change that is not in the file exactly once, or that changes nothing.
Every thread's mutation runs go through this file (or keep these rules). tests/test_gate.py checks it.

  python3 scripts/addon_gate/mutrun.py --root DIR --test "python3 tests/x_test.py" FILE OLD NEW
  python3 scripts/addon_gate/mutrun.py --root DIR --list muts.json     # [{"file", "old", "new", "test"}, ...]

FILE is relative to --root (or absolute). The test runs from --root with the shell.
Exit: 0 every change caught, 1 one or more missed, 2 refused (nothing counted).
"""
import argparse, json, os, subprocess, sys

NOT_RUN = ("can't open file", 'No such file or directory', 'command not found', 'not recognized as')


def run(cmd, root, timeout):
    try:
        p = subprocess.run(cmd, shell=True, cwd=root, capture_output=True, text=True, timeout=timeout)
        return p.returncode, (p.stdout or '') + (p.stderr or '')
    except subprocess.TimeoutExpired:
        return 124, 'timed out after %d s' % timeout


def fail_lines(out):
    return [ln[:160] for ln in out.splitlines() if 'FAIL' in ln or 'Error' in ln][:3]


class Refused(Exception):
    pass


def check(root, test, path, old, new, timeout, base):
    full = path if os.path.isabs(path) else os.path.join(root, path)
    if not os.path.isfile(full):
        raise Refused('no such file to change: %s' % path)
    if old == new:
        raise Refused('the change changes nothing: %r' % old[:80])
    src = open(full, encoding='utf-8', newline='').read()
    if src.count(old) != 1:
        raise Refused('%r is in %s %d times, not once' % (old[:80], path, src.count(old)))
    if test not in base:   # the test must pass on the unchanged code first, or a failure proves nothing
        code, out = run(test, root, timeout)
        if code != 0:
            raise Refused('the test does not pass before the change (exit %d), so a failure after it proves nothing: %s\n  %s'
                          % (code, test, '\n  '.join(out.strip().splitlines()[-4:])))
        base.add(test)
    try:
        with open(full, 'w', encoding='utf-8', newline='') as f:
            f.write(src.replace(old, new))
        code, out = run(test, root, timeout)
    finally:
        with open(full, 'w', encoding='utf-8', newline='') as f:
            f.write(src)
    if code != 0 and any(s in out for s in NOT_RUN):
        raise Refused('the test could not run with the change in place (a file it needs is missing), not a catch: %s\n  %s'
                      % (test, '\n  '.join(out.strip().splitlines()[-3:])))
    return code != 0, fail_lines(out)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--root', default='.')
    ap.add_argument('--test')
    ap.add_argument('--list')
    ap.add_argument('--timeout', type=int, default=900)
    ap.add_argument('rest', nargs='*')
    a = ap.parse_args(argv)
    root = os.path.abspath(a.root)
    if a.list:
        muts = json.load(open(a.list))
    elif a.test and len(a.rest) == 3:
        muts = [{'file': a.rest[0], 'old': a.rest[1], 'new': a.rest[2], 'test': a.test}]
    else:
        ap.error('give --test CMD FILE OLD NEW, or --list FILE')
    base, missed = set(), 0
    for m in muts:
        try:
            caught, lines = check(root, m['test'], m['file'], m['old'], m['new'], a.timeout, base)
        except Refused as e:
            print('REFUSED ' + str(e))
            return 2
        missed += not caught
        print(('CAUGHT ' if caught else 'MISSED ') + '%s: %r -> %r %s' % (m['file'], m['old'][:60], m['new'][:60], lines if caught else ''))
    print('%d/%d caught' % (len(muts) - missed, len(muts)))
    return 1 if missed else 0


if __name__ == '__main__':
    sys.exit(main())
