#!/usr/bin/env python3
"""Rebuild deprecated_globals.txt from the game's own interface files.

WoW Forever defines some old globals only in Interface/AddOns/Blizzard_Deprecated*/ and only while the cvar
loadDeprecationFallbacks is on (off by default). Every global those files set is listed: top-level and indented
alike (6 Dec: the first list skipped `function X(` lines indented inside the cvar-guarded `do ... end` blocks and
missed 74 names, IsSpellKnown and getglobal among them).

  python3 deprecated_extract.py <Interface/AddOns folder or Blizzard_Deprecated* folders...> > deprecated_globals.txt
"""
import glob, os, re, sys

KEYWORDS = {'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local',
            'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while', 'self', '_G'}
_FUNC = re.compile(r'^\s*function\s+([A-Za-z_]\w*)\s*\(', re.M)                      # function X( at any indent
_ASSIGN = re.compile(r'^\s*([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*=(?!=)', re.M)    # X = / X, Y = at any indent
_GSTR = re.compile(r'\b_G\s*\[\s*["\']([A-Za-z_]\w*)["\']\s*\]\s*=(?!=)|\b_G\.([A-Za-z_]\w*)\s*=(?!=)')
_LOCAL = re.compile(r'\blocal\s+(?:function\s+)?([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)')


def strip(src):
    src = re.sub(r'--\[(=*)\[.*?\]\1\]', '', src, flags=re.S)
    src = re.sub(r'--[^\n]*', '', src)
    src = re.sub(r'\[(=*)\[.*?\]\1\]', '""', src, flags=re.S)
    return re.sub(r'"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'', '""', src)


def names_in(src):
    """Globals one deprecated-fallback file sets."""
    code = strip(src)
    local = {n.strip() for m in _LOCAL.finditer(code) for n in m.group(1).split(',')}
    depth, d = [], 0   # table-constructor depth at each character: "key = value" inside { } is a field, not a global
    for c in code:
        depth.append(d)
        d += (c == '{') - (c == '}')
    found = set(_FUNC.findall(code))
    for m in _ASSIGN.finditer(code):
        if depth[m.start(1)] == 0:
            found.update(n.strip() for n in m.group(1).split(','))
    for a, b in _GSTR.findall(code):
        found.add(a or b)
    return {n for n in found if n and n not in KEYWORDS and n not in local}


def files(paths):
    out = []
    for p in paths:
        if os.path.isfile(p):
            out.append(p)
            continue
        dirs = [p] if os.path.basename(os.path.normpath(p)).startswith('Blizzard_Deprecated') else \
            glob.glob(os.path.join(p, 'Blizzard_Deprecated*'))
        for d in dirs:
            out += glob.glob(os.path.join(d, '**', '*.lua'), recursive=True)
    return sorted(out)


def main(argv):
    if not argv:
        sys.exit(__doc__)
    names = set()
    for f in files(argv):
        with open(f, encoding='utf-8', errors='replace') as fh:
            names |= names_in(fh.read())
    print('# Globals WoW Forever defines only when the cvar loadDeprecationFallbacks is on (Blizzard_Deprecated*; off by default).')
    print('# Using one without a fallback fails the gate (6 Dec: Junhots Travel banners used RaidNotice_AddMessage and never showed).')
    print('# Rebuild: python3 deprecated_extract.py <Interface/AddOns> > deprecated_globals.txt')
    for n in sorted(names):
        print(n)


if __name__ == '__main__':
    main(sys.argv[1:])
