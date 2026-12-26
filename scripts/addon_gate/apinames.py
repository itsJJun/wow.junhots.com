#!/usr/bin/env python3
"""Calls into the game's own C_ tables that WoW Forever does not have, or that get an item number where the game wants a bag slot.

Jun's play, 25 Dec 2026: at the bank jj Market 0.9.202 stopped with "bad argument #1 to 'GetItemMaxStackSize'". That call takes an ItemLocation;
the one for a number is GetItemMaxStackSizeByID. Two more names it used (GetItemMaxStackByID, GetItemMaxStackCount) do not exist at all: the
guard "C_Item.X and C_Item.X(id)" hid it, so the feature behind it quietly never worked.

A guard is no excuse: a name the game lacks never answers. A whole table the game lacks (C_Engraving: other clients) is left alone.
Meant all the same: "-- gate-allow-api: C_Item.Name <why>" anywhere in the addon's files.
What it cannot see: a function kept in a variable (local f = C_Item.GetItemID; f(id)), a number in a variable with another name.

forever_api.txt is every name Forever's client knows. Rebuild after a new game build:
  python3 apinames.py --extract <GlobalAPI.lua> <Blizzard_APIDocumentationGenerated folder> <build> > forever_api.txt
GlobalAPI.lua: github.com/Ketho/BlizzardInterfaceResources, the folder: github.com/Gethe/wow-ui-source, both branch "forever". Names only are kept.
"""
import collections, glob, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, 'forever_api.txt')
ALLOW = re.compile(r'gate-allow-api:\s*(C_\w+\.\w+)')
# an item's number, link or name, by what it is called: id, itemID, x.id, m.itemID, key.itemID, 6948, "Hearthstone", tonumber(x)
NUMBER = re.compile(r'^(?:(?:[\w\]\[.]*[.])?(?:id|ID|iid|itemID|itemId|itemid|item_id|link|itemLink|hyperlink)|\d+|["\'].*|tonumber\(.*)$')
LOCAL = re.compile(r'\blocal\s+([\w\s,]+?)\s*=\s*([^\n;]*)')


def load(path=FILE):
    """{ table: { name: takes an ItemLocation first } }"""
    out = {}
    with open(path) as f:
        for ln in f:
            if ln.strip() and not ln.startswith('#'):
                t, names = ln.split(':', 1)
                out[t] = {n.rstrip('*'): n.endswith('*') for n in names.split()}
    return out


def first_arg(s):
    """the first argument of what follows "(" """
    depth, out = 0, ''
    for c in s:
        if c in '([{': depth += 1
        elif c in ')]}':
            if not depth: break
            depth -= 1
        elif c == ',' and not depth: break
        out += c
    return out.strip()


def aliases(code):
    """[(place, name, table or None)]: every "local CC = C_Container"; None where the same name means something else from there on"""
    out = []
    for m in LOCAL.finditer(code):
        vals, depth, cur = [], 0, ''
        for c in m[2] + ',':
            if c == ',' and not depth: vals.append(cur.strip()); cur = ''; continue
            depth += (c in '([{') - (c in ')]}'); cur += c
        for i, n in enumerate(x.strip() for x in m[1].split(',')):
            v = re.match(r'(C_[A-Z]\w+)(?:\s+or\s+\{\s*\})?$', vals[i]) if i < len(vals) else None
            out.append((m.start(), n, v and v[1]))
    for m in re.finditer(r'\bfunction\b[^(\n]*\(([^)\n]*)\)|\bfor\s+([\w\s,]+?)\s+in\b', code):
        out += [(m.start(), n.strip(), None) for n in (m[1] or m[2] or '').split(',')]
    return sorted(out, key=lambda x: x[0])


def problems(code, api, allowed=()):
    """[(line, table.name, 'gone' or 'number', what to use instead or None)] for code without comments"""
    al, out = aliases(code), {}
    by = collections.defaultdict(list)
    for at, n, t in al: by[n].append((at, t))
    names = sorted((n for n, l in by.items() if any(t for _, t in l)), key=len, reverse=True)
    pat = re.compile(r'(?<![\w.:"\'])(C_[A-Z]\w+' + ''.join('|' + re.escape(n) for n in names) + r')\.(\w+)(\s*\(|\s*,)?')
    for m in pat.finditer(code):
        t = m[1]
        if t in by:
            before = [x for a, x in by[t] if a < m.start()]
            t = before[-1] if before else None
        if t not in api: continue   # (another client's table, or no game table at all)
        full, line = f'{t}.{m[2]}', code.count('\n', 0, m.start()) + 1
        if full in allowed: continue
        if m[2] not in api[t]:
            out[line, full] = ('gone', near(m[2], api[t]))
        elif api[t][m[2]] and m[3] and (m[3].strip() == '(' or re.search(r'pcall\s*\(\s*$', code[:m.start()])) \
                and NUMBER.match(first_arg(code[m.end():m.end() + 200])):
            out[line, full] = ('number', m[2] + 'ByID' if m[2] + 'ByID' in api[t] else None)
    return [(line, full) + v for (line, full), v in sorted(out.items())]


def near(name, names):
    import difflib
    c = difflib.get_close_matches(name, names, 1, 0.9)   # (only a slip of the pen: a name that is merely alike would send its owner the wrong way)
    return c[0] if c else None


def said(full, kind, use):
    t = full.split('.')[0]
    if kind == 'gone':
        return f'asks for {full}, which WoW Forever\'s client does not have: it never answers, and without a guard it is an error' + (f' (the game has {t}.{use})' if use else '')
    return f'gives {full} an item number, link or name; the game wants an ItemLocation (a bag slot) there and stops with an error' + (f': use {t}.{use}' if use else '')


def extract(globals_file, docs, build):
    api = collections.defaultdict(dict)
    for t, n in re.findall(r'"(C_\w+)\.(\w+)"', open(globals_file, encoding='utf-8').read()): api[t][n] = False
    for p in glob.glob(os.path.join(docs, '*.lua')):
        s = open(p, encoding='utf-8', errors='replace').read()
        sp = re.search(r'^\tNamespace = "(C_\w+)"', s, re.M)
        if not sp: continue
        for b in re.findall(r'\n\t\t\{\n(.*?)\n\t\t\},', s, re.S):
            n = re.search(r'^\t\t\tName = "(\w+)"', b, re.M)
            if not n or 'Type = "Function"' not in b: continue
            a = re.search(r'Arguments =\s*\{\s*\{[^}]*?Type = "(\w+)"', b)
            api[sp[1]][n[1]] = bool(a and a[1] == 'ItemLocation')
    print(f'# Every call in the game\'s own C_ tables, WoW Forever build {build} ({sum(map(len, api.values()))}). * = its first argument is an ItemLocation. Rebuild: apinames.py --extract')
    for t in sorted(api): print(t + ': ' + ' '.join(n + ('*' if api[t][n] else '') for n in sorted(api[t])))


if __name__ == '__main__':
    if len(sys.argv) != 5 or sys.argv[1] != '--extract': sys.exit(__doc__)
    extract(*sys.argv[2:])
