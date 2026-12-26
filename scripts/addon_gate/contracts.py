#!/usr/bin/env python3
"""Cross-addon contracts: every place one of our addons reads another one's global (its API table, its saved
variables, one of its frames), and which member it uses.

Board 21 Dec ("together and alone"): an addon must work with every partner, without any partner, and with an
older partner. This file finds the contracts by reading the code; together.py loads the addons in the stand-in and
checks each one live.

  python3 scripts/addon_gate/contracts.py DIR [--md OUT.md] [--json OUT.json]   # DIR holds one folder per addon

A provider global belongs to the addon whose name starts it (JunhotsTravel, JunhotsTravelDB, JunhotsGearAPI,
JunhotsMarketVendorButton) or whose .toc lists it as saved variables. A caller reaches it by name, by _G.X, by
_G["X"] or rawget(_G, "X"), often through a local alias (local T = _G.JunhotsTravel ... T.SetGoal(...)).
"""
import argparse, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fingerprint as FP  # noqa: E402
import lod as LOD  # noqa: E402

LIBS = re.compile(r'(^|/)libs?/', re.I)
# a comment or a string, so a name in a chat line or a note is not a use
_STRIP = re.compile(r'--\[(=*)\[.*?\]\1\]|--[^\n]*|\[(=*)\[.*?\]\2\]|"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'', re.S)
_NAME_STR = re.compile(r'(?:_G\s*\[\s*|rawget\s*\(\s*_G\s*,\s*)(["\'])([A-Za-z_]\w*)\1')


def addons_in(d):
    """{name: folder} for every addon folder (one with name/name.toc) right under d. Folders read on demand belong to theirs (lod.py): left out."""
    out = {}
    for n in sorted(os.listdir(d)):
        p = os.path.join(d, n)
        if os.path.isdir(p) and any(f.lower() == n.lower() + '.toc' for f in os.listdir(p)) and not LOD.on_demand(p):
            out[n] = p
    return out


def toc_of(folder):
    n = os.path.basename(os.path.normpath(folder))
    toc = next(os.path.join(folder, f) for f in os.listdir(folder) if f.lower() == n.lower() + '.toc')
    return FP.toc_files(folder, toc)


def lua_files(folder):
    files, _ = toc_of(folder)
    return [p for p in files if p.lower().endswith('.lua') and not LIBS.search(os.path.relpath(p, folder).replace('\\', '/'))]


def blank(src):
    """The code with comments and strings blanked (same lines), but _G["X"] / rawget(_G, "X") kept as _G.X."""
    src = _NAME_STR.sub(lambda m: '_G.' + m.group(2) + ' ' * (len(m.group(0)) - len(m.group(2)) - 3), src)
    return _STRIP.sub(lambda m: re.sub(r'[^\n]', ' ', m.group(0)), src)


def owner_of(name, adds, svs):
    """The addon a global belongs to: its saved variables, else the longest addon name it starts with."""
    for a, names in svs.items():
        if name in names:
            return a
    best = None
    for a in adds:
        if name.startswith(a) and (best is None or len(a) > len(best)):
            best = a
    return best


def scan(d):
    """{'addons': {name: version}, 'uses': [ {caller, provider, glob, member, file, line, code} ]}"""
    adds = addons_in(d)
    meta, svs = {}, {}
    for a, p in adds.items():
        _, m = toc_of(p)
        meta[a] = m.get('Version', '')
        svs[a] = set(m.get('SavedVariables', []) + m.get('SavedVariablesPerCharacter', []))
    uses = []
    for caller, folder in adds.items():
        uses += uses_in(caller, folder, sorted(adds), svs)
    return {'addons': meta, 'uses': uses, 'saved': sorted(set().union(*svs.values())) if svs else []}


def scan_one(folder, known, set_dir=None):
    """The uses of one addon folder, against the addon names in `known` (a dict or list) plus its own."""
    name = os.path.basename(os.path.normpath(folder))
    names = sorted(set(known) | {name})
    _, m = toc_of(folder)
    return uses_in(name, folder, names, {name: set(m.get('SavedVariables', []) + m.get('SavedVariablesPerCharacter', []))})


def uses_in(caller, folder, adds, svs):
    glob = re.compile(r'(?<![\w.:])(?:_G\s*\.\s*)?(' + '|'.join(re.escape(a) for a in adds) + r')(\w*)')
    uses = []
    if True:
        for path in lua_files(folder):
            src = FP.read(path)
            code = blank(src)
            lines = code.split('\n')
            raw = src.split('\n')
            rel = caller + '/' + os.path.relpath(path, folder).replace('\\', '/')
            aliases = {}   # alias -> (global, last line it may be used on)
            for i, ln in enumerate(lines, 1):
                # an alias ends where its function ends: at the next line that starts a top-level function or end
                # (an alias made inside a function (an indented line) ends with it: at the next line that starts
                # with end, function or local function at the left edge; a file-level one lasts to the end of the file)
                if re.match(r'(function|local\s+function|end\b)', ln):
                    aliases = {k: v for k, v in aliases.items() if not v[2] and v[1] > i}
                for m in glob.finditer(ln):
                    g = m.group(1) + m.group(2)
                    prov = owner_of(g, adds, svs)
                    if not prov or prov == caller or prov == 'JunhotsKit':
                        continue
                    rest = ln[m.end():]
                    mem = re.match(r'\s*[.:]\s*([A-Za-z_]\w*)', rest)
                    al = re.search(r'local\s+([A-Za-z_]\w*)\s*=\s*$', ln[:m.start()]) or \
                        re.search(r'local\s+([A-Za-z_]\w*)\s*,\s*[A-Za-z_]\w*\s*=\s*$', ln[:m.start()])
                    if al and not mem and re.match(r'\s*\)?\s*($|;|or\b)', rest):
                        inner = ln[:1].isspace()
                        aliases[al.group(1)] = (g, i + 150 if inner else 10 ** 9, inner)
                    uses.append(dict(caller=caller, provider=prov, glob=g, member=mem.group(1) if mem else None,
                                     file=rel, line=i, code=raw[i - 1].strip()[:200]))
                # an alias given anything else is no longer the partner (local t = _G.JunhotsTravel ... t = tex)
                for a in list(aliases):
                    redecl = re.search(r'\blocal\s+(?:[\w\s,]*,\s*)?' + re.escape(a) + r'\s*[,=]', ln) and not re.search(
                        r'\blocal\s+' + re.escape(a) + r'\s*=\s*(?:rawget\(\s*)?(_G\s*\.\s*)?' + re.escape(aliases[a][0]) + r'\b', ln)
                    if redecl:
                        del aliases[a]
                        continue
                    if re.search(r'(?<![\w.:])' + re.escape(a) + r'\s*=[^=]', ln) and not re.search(
                            r'(?<![\w.:])' + re.escape(a) + r'\s*=\s*(_G\s*\.\s*)?' + re.escape(aliases[a][0]) + r'\b', ln):
                        del aliases[a]
                for a, (g, _, _) in list(aliases.items()):
                    for m in re.finditer(r'(?<![\w.:])' + re.escape(a) + r'\s*[.:]\s*([A-Za-z_]\w*)', ln):
                        uses.append(dict(caller=caller, provider=owner_of(g, adds, svs), glob=g, member=m.group(1),
                                         file=rel, line=i, code=raw[i - 1].strip()[:200], alias=a))
    for u in uses:   # a version it needs: (tonumber(M.version) or 0) >= 5, M.v < 1 -> min 5, 1
        if u['member'] in VERSION_KEYS:
            n = needs_version(u['code'], u.get('alias') or u['glob'], u['member'])
            if n is not None:
                u['min'] = n
    return uses


VERSION_KEYS = ('version', 'v', 'ver', 'apiVersion', 'API')


def needs_version(code, name, member):
    """The lowest partner version this line accepts, from a comparison of name.member with a number; else None."""
    ref = r'(?:_G\.)?' + re.escape(name) + r'\.' + re.escape(member)
    m = re.search(r'(?:tonumber\(\s*)?' + ref + r'\s*\)?\s*(?:or\s+0\s*\)?)?\s*(>=|>|<=|<|==)\s*(\d+)', code)
    if not m:
        return None
    op, n = m.group(1), int(m.group(2))
    return {'>=': n, '>': n + 1, '<': n, '<=': n + 1, '==': n}[op]


def table(res):
    """{(caller, provider): {(glob, member): [file:line, ...]}}"""
    t = {}
    for u in res['uses']:
        k = (u['caller'], u['provider'])
        t.setdefault(k, {}).setdefault((u['glob'], u['member']), []).append(f"{u['file']}:{u['line']}")
    return t


def members(res):
    """{glob: {member: [callers]}}: what the callers expect each provider global to have."""
    out = {}
    for u in res['uses']:
        if u['member']:
            out.setdefault(u['glob'], {}).setdefault(u['member'], set()).add(u['caller'])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dir')
    ap.add_argument('--json')
    a = ap.parse_args()
    res = scan(a.dir)
    for (c, p), d in sorted(table(res).items()):
        print(f'{c} -> {p}')
        for (g, m), locs in sorted(d.items(), key=lambda kv: (kv[0][0], kv[0][1] or '')):
            print(f'   {g}{"." + m if m else ""}  x{len(locs)}  {" ".join(locs[:3])}')
    if a.json:
        json.dump(res, open(a.json, 'w'), indent=1)


if __name__ == '__main__':
    main()
