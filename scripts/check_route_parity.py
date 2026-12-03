"""Level route page <-> Junhots Guide addon: a route-page rule can't change without the addon (Jun, 3 Dec: "so all the
updates we been doing, did you not apply to add on?").

scripts/data/route-parity.json lists every top-level function of the route page's main script (and of
public/assets/guide.js, which writes the plan the addon reads), and every key a route line can carry. Each has a status:
  live   the addon does it too, as you play (with where, and the test that checks it)
  todo   the addon doesn't yet (planned)
  paste  the page works it out; the addon gets the result in the pasted plan (frozen until pasted again)
  page   page-only on purpose (drawing, the map, file loading, search), with why
Every live / todo function has a fingerprint of its code (comments and spacing left out). The check fails when:
  - a function or route-line key is new and not in the list,
  - a live or todo function's code changed since its fingerprint (port the change to the addon, then accept it),
  - a function in the list is gone.
  python3 scripts/check_route_parity.py            # check (CI: guide-addon-checks.yml)
  python3 scripts/check_route_parity.py --accept   # after porting: take the new fingerprints (and add new names as todo)
"""
import glob, hashlib, json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = os.path.join(REPO, 'scripts/data/route-parity.json')
PAGE = os.path.join(REPO, 'public/level-route/index.html')
GUIDE = os.path.join(REPO, 'public/assets/guide.js')
ROUTES = os.path.join(REPO, 'public/level-route/data/routes')
DEF = re.compile(r'^  (?:function ([A-Za-z0-9_$]+)\s*\(|var ([A-Za-z0-9_$]+) = function\b)')
PRINTED = ('live', 'todo')


def main_script(text):
    """the page's main script: the <script> block with the route logic in it"""
    for m in re.finditer(r'<script>(.*?)</script>', text, re.S):
        if 'function addLogSteps' in m.group(1): return m.group(1)
    raise SystemExit('route page: no script with addLogSteps in it')


def functions(src):
    """{name: code} for the top-level functions (2-space indent): from its line to the closing "  }" (or that line alone)"""
    lines, out, i = src.split('\n'), {}, 0
    while i < len(lines):
        m = DEF.match(lines[i])
        if not m: i += 1; continue
        name, body, j = m.group(1) or m.group(2), [lines[i]], i
        if lines[i].count('{') > lines[i].count('}'):
            j = i + 1
            while j < len(lines) and not re.match(r'^  \}', lines[j]): body.append(lines[j]); j += 1
            if j < len(lines): body.append(lines[j])
        k, n = name, 2
        while k in out: k = '%s#%d' % (name, n); n += 1
        out[k] = '\n'.join(body); i = j + 1
    return out


def fingerprint(code):
    """the code without comments and spacing: a comment or a re-indent doesn't count as a change"""
    keep = []
    for l in code.split('\n'):
        l = l.strip()
        if not l or l.startswith('//'): continue
        l = re.sub(r'\s+//[^\'"]*$', '', l)   # (a trailing comment with no quote in it)
        keep.append(re.sub(r'\s+', ' ', l))
    return hashlib.sha1('\n'.join(keep).encode()).hexdigest()[:12]


def current():
    fs = {}
    for k, v in functions(main_script(open(PAGE, encoding='utf-8').read())).items(): fs['page:' + k] = v
    for k, v in functions(open(GUIDE, encoding='utf-8').read()).items(): fs['guide.js:' + k] = v
    keys = set()
    for f in glob.glob(os.path.join(ROUTES, '*.json')):
        for s in json.load(open(f))['steps']: keys.update(s)
    return fs, keys


def main():
    accept = '--accept' in sys.argv
    reg = json.load(open(REG))
    fs, keys = current()
    F, K = reg['functions'], reg['line_keys']
    fails, todo = [], []
    for name, code in fs.items():
        e = F.get(name)
        if e is None:
            if accept: F[name] = {'status': 'todo', 'why': 'new: say what the addon does for it', 'fp': fingerprint(code)}
            else: fails.append('%s is new on the route page: add it to scripts/data/route-parity.json (live / todo / paste / page)' % name)
            continue
        if e['status'] in PRINTED:
            fp = fingerprint(code)
            if fp != e.get('fp'):
                if accept: e['fp'] = fp
                else: fails.append('%s changed (%s): port the change to the addon (%s), then run python3 scripts/check_route_parity.py --accept' % (name, e['status'], e.get('addon') or e.get('why') or '?'))
        elif accept: e.pop('fp', None)
        if e['status'] == 'todo': todo.append(name)
    for name in list(F):
        if name not in fs:
            if accept: del F[name]
            else: fails.append('%s is no longer on the route page: take it out of scripts/data/route-parity.json' % name)
    for k in sorted(keys):
        if k not in K:
            if accept: K[k] = {'status': 'todo', 'why': 'new route-line key: say what the addon does with it'}
            else: fails.append('route lines carry a new key "%s": add it to line_keys in scripts/data/route-parity.json (does the addon export it?)' % k)
    todo += ['line key ' + k for k, e in K.items() if e['status'] == 'todo']
    if accept:
        json.dump(reg, open(REG, 'w'), indent=1, sort_keys=True); open(REG, 'a').write('\n')
        print('fingerprints taken: %d functions, %d line keys' % (len(F), len(K)))
        return
    if todo: print('not in the addon yet (todo): ' + ', '.join(todo))
    for f in fails: print('FAIL ' + f)
    n = sum(1 for e in F.values() if e['status'] in PRINTED)
    print('%d route-page functions (%d with the addon), %d line keys, %d problems' % (len(F), n, len(K), len(fails)))
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
