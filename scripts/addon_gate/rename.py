"""jjWoW rename (Jun approved 21 Dec): our addons drop "Junhots X" for "jj X" in every player-visible text.

Fails (or warns until the addon has shipped its rename):
  - a Lua string (quoted or [[long]]) that says "Junhots " plus a capital word: chat prefixes, Options names,
    tooltips, help, locale files, mentions of our other addons. Not checked: comments, and names with no space
    (frame globals "JunhotsGearSettings", paths "Interface\\AddOns\\JunhotsMap", SavedVariables, API tables,
    IsAddOnLoaded("JunhotsTravel")): those stay, so saved data and the links between addons keep working.
  - a .toc whose ## Title or ## Notes still says Junhots, or that has no "## Category: jjWoW".
  - a jjWoW .toc whose ## Title does not colour "jj" with the one logo accent (ACCENT below; Jun picked the final logo
    22 Dec: 4fa8e2). A warning while the addons catch up (ACCENT_STRICT = False). The colour is the kit's K.JJ
    (design-language/core/JunhotsKit); change it there, and ACCENT_FALLBACK here for CI.
Strict (errors) once the addon's .toc has "## Category: jjWoW" or it is in rename_done.json; a warning before that.
Dev-only addons (JunhotsProbe, JunhotsSpots, !JunhotsLagCheck) are skipped. "-- gate: ok <why>" on the line or the
one above keeps a string on purpose (an LDB key other addons look up by that name).
Rules: /mnt/project-files/rename-jjwow/BRIEF.md
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
DEV_ONLY = {'JunhotsProbe', 'JunhotsSpots', '!JunhotsLagCheck'}
CATEGORY = 'jjWoW'
# the jj colour in every toc Title: the jjWoW logo accent (Jun 22 Dec 00:27 UTC; was e0a54c), the kit's K.JJ.
ACCENT_FALLBACK = '4fa8e2'   # (CI has no project files; the regression suite fails if this is not the kit's K.JJ)


def kit_accent():
    """The jj logo colour from the canonical JunhotsKit (K.JJ, MINOR 18+), so it is set in one place for every addon."""
    try:
        bar = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit_minor.json')))
        canon = os.environ.get('JUNHOTS_KIT_CANONICAL') or bar.get('canonical')
        m = re.search(r'K\.JJ\s*=\s*"([0-9a-fA-F]{6})"', open(canon, encoding='utf-8', errors='replace').read())
        return m.group(1).lower() if m else None
    except (OSError, ValueError, TypeError):
        return None


ACCENT = kit_accent() or ACCENT_FALLBACK
ACCENT_STRICT = False   # True once every addon ships it: then a Title in another colour fails
_STR = re.compile(r'--\[(=*)\[.*?\]\1\]|--[^\n]*|"((?:\\.|[^"\\\n])*)"|\'((?:\\.|[^\'\\\n])*)\'|\[(=*)\[(.*?)\]\4\]', re.S)
_OLD = re.compile(r'Junhots\s+[A-Z]\w*')


def ours(addon):
    return (addon.startswith('Junhots') or addon == 'GearSnapshot') and addon not in DEV_ONLY


def done_list():
    try:
        with open(os.path.join(HERE, 'rename_done.json')) as f:
            return set(json.load(f).get('done', []))
    except (OSError, ValueError):
        return set()


def lua_hits(src):
    """[(line, text)] of strings that still show "Junhots X"."""
    out = []
    lines = src.split('\n')
    for m in _STR.finditer(src):
        body = m.group(2) if m.group(2) is not None else m.group(3) if m.group(3) is not None else m.group(5)
        if body is None:
            continue   # a comment
        for h in _OLD.finditer(body):
            n = src.count('\n', 0, m.start() + (h.start() if m.group(5) is not None else 0)) + 1
            if any('gate: ok' in lines[i] for i in (n - 1, n - 2) if 0 <= i < len(lines)):
                continue
            out.append((n, h.group(0)))
    return out


def toc_meta(d, addon):
    toc = next((os.path.join(d, f) for f in os.listdir(d) if f.lower() == addon.lower() + '.toc'), None)
    meta = {}
    if toc:
        with open(toc, encoding='utf-8', errors='replace') as f:
            for ln in f:
                m = re.match(r'\s*##\s*([\w-]+)\s*:\s*(.*?)\s*$', ln)
                if m:
                    meta[m.group(1)] = m.group(2)
    return meta


def check(d, fp, srcs, rep):
    """d: addon folder; srcs: {relative path: Lua text} of the addon's own files."""
    addon = fp['addon']
    if not ours(addon):
        return
    meta = toc_meta(d, addon)
    strict = meta.get('Category', '').strip() == CATEGORY or addon in done_list()
    say = rep.err if strict else rep.warn
    why = '' if strict else ' (a warning until this addon ships its jjWoW rename: then it fails)'
    toc_bad = []
    title = re.sub(r'\|c\w{8}|\|r', '', meta.get('Title', ''))
    if 'junhots' in title.lower():
        bare = re.sub(r'^\s*Junhots\s*', '', title, flags=re.I)
        toc_bad.append(f'## Title "{meta.get("Title")}" (want "|cff{ACCENT}jj|r {bare}")')
    if _OLD.search(meta.get('Notes', '')):
        toc_bad.append('## Notes says "' + _OLD.search(meta['Notes']).group(0) + '"')
    if meta.get('Category', '').strip() != CATEGORY:
        toc_bad.append(f'no "## Category: {CATEGORY}"')
    if toc_bad:
        say(f'rename: {addon}.toc: ' + '; '.join(toc_bad) + why)
    # the one accent on "jj" (once the Title says jj)
    raw = meta.get('Title', '')
    if meta.get('Category', '').strip() == CATEGORY and re.search(r'\bjj\b', title):
        m = re.search(r'\|c[0-9a-fA-F]{2}([0-9a-fA-F]{6})\s*jj\b', raw)
        if not m or m.group(1).lower() != ACCENT:
            have = f'|cff{m.group(1)}jj|r' if m else 'jj with no colour'
            (rep.err if ACCENT_STRICT else rep.warn)(
                f'rename: {addon}.toc: ## Title "{raw}" has {have}; the jjWoW accent is |cff{ACCENT}jj|r (the logo colour, '
                f'one constant in the addon)' + ('' if ACCENT_STRICT else ' (a warning while the addons catch up)'))
    hits = []
    for rel, s in sorted(srcs.items()):
        if '/Libs/' in '/' + rel and 'JunhotsKit' not in rel:
            continue
        if len(s) > 400 * 1024 and s.count('function') < len(s) / 20000:
            continue   # data tables
        hits += [(rel, n, t) for n, t in lua_hits(s)]
    for rel, n, t in hits[:10]:
        say(f'rename: {rel}:{n}: shows "{t}": the addons are "jj {t.split(None, 1)[1]}" now (keep names with no space: '
            f'frame names, paths, saved data, API tables), or mark "-- gate: ok <why>"{why}')
    if len(hits) > 10:
        say(f'rename: {len(hits) - 10} more strings say "Junhots X" ({len(hits)} in all){why}')
