#!/usr/bin/env python3
"""Font glyphs: every letter and sign our addons show must be in the font that shows it, in every game language.

Board order 21 Dec. A character the font lacks is drawn as nothing or a box: Market found the ruRU Friz Quadrata
(FRIZQT___CYR.TTF) has no "·" (U+00B7), so "12 · 3" read "12  3" on a Russian client.

What the game uses, from its own files (Blizzard_Fonts_Shared, branch wowf on wago.tools):
  - each font object (GameFontNormal, GameTooltipText, ChatFontNormal...) is a FontFamily with one member per
    alphabet: roman (enUS, deDE, frFR, esES, esMX, itIT, ptBR), russian (ruRU), korean (koKR), simplifiedchinese
    (zhCN), traditionalchinese (zhTW);
  - STANDARD_TEXT_FONT, UNIT_NAME_FONT and DAMAGE_TEXT_FONT per language (gamefonts.xml's own script).
glyphs.json (in the repo) keeps that map and each game font's characters (from its cmap), never the fonts.

The check, per language (enUS, ruRU, koKR, zhCN, zhTW, and each other language the addon has lines for):
  1. live: the addon runs in the stand-in with that language (GetLocale, the game's font objects and constants);
     every text it sets (SetText, SetFormattedText, a button's text, tooltip lines, chat lines) is kept with the
     font file it is drawn in. A character not in that file fails (file:line of the call).
  2. code: every string in its Lua with a character past ASCII (lines for one language only for that language) must
     be in at least one font the addon draws with there; in none of them fails. Lines that pick by language
     (GetLocale, LOC, CJK...) are left to the live run.
Bundled fonts (Inter, Mono) are read from the addon's own folder.

  python3 glyphs.py ADDON_DIR [--player FILE]            the check alone
  python3 glyphs.py --build FONT_XML_DIR GAME_FONT_DIR     rewrite glyphs.json (fonts: --fetch DIR first)
  python3 glyphs.py --fetch DIR                            download the game's fonts and font XML from wago.tools
"""
import json, os, re, struct, sys, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
DATA = os.path.join(HERE, 'glyphs.json')

ALPHABET = {'enUS': 'roman', 'enGB': 'roman', 'deDE': 'roman', 'frFR': 'roman', 'esES': 'roman', 'esMX': 'roman',
            'itIT': 'roman', 'ptBR': 'roman', 'ruRU': 'russian', 'koKR': 'korean', 'zhCN': 'simplifiedchinese',
            'zhTW': 'traditionalchinese'}
ALWAYS = ('enUS', 'ruRU', 'koKR', 'zhCN', 'zhTW')
# wago.tools file ids (branch wowf): the font XML, then every font in Fonts\
XML_IDS = {6840476: 'shared/fonts.xml', 6706325: 'mainline/fonts.xml', 7443191: 'shared/gamefonts.xml',
           7443187: 'mainline/gamefonts.xml', 7443192: 'shared/gamefontstyles.xml', 7443188: 'mainline/gamefontstyles.xml',
           6840475: 'shared/fontstyles.xml', 6706329: 'mainline/fontstyles.xml'}
FONT_IDS = {615958: 'arialn.ttf', 615960: 'frizqt__.ttf', 615961: 'skurri.ttf', 615962: 'morpheus.ttf',
            615963: 'blei00d.ttf', 615964: 'arhei.ttf', 615965: 'bkai00m.ttf', 615966: '2002.ttf', 615967: 'nim_____.ttf',
            615968: '2002b.ttf', 615969: 'bhei00m.ttf', 615970: 'arkai_c.ttf', 615971: 'frizqt___cyr.ttf',
            615972: 'k_pagetext.ttf', 615973: 'skurri_cyr.ttf', 615974: 'arkai_t.ttf', 615975: 'k_damage.ttf',
            615976: 'morpheus_cyr.ttf', 615977: 'bhei01b.ttf', 2888293: 'arheiuhk_bd.ttf'}


# ---------------------------------------------------------------- fonts
def cmap(path):
    """The characters a TrueType/OpenType font has (its cmap: format 4, 6, 12 or 0)."""
    b = open(path, 'rb').read()
    off0 = struct.unpack('>I', b[12:16])[0] if b[:4] == b'ttcf' else 0   # (a collection: its first font)
    n = struct.unpack('>H', b[off0 + 4: off0 + 6])[0]
    tab = None
    for i in range(n):
        tag, _, off, ln = struct.unpack('>4sIII', b[off0 + 12 + 16 * i: off0 + 28 + 16 * i])
        if tag == b'cmap':
            tab = off
    if tab is None:
        return set()
    nsub = struct.unpack('>H', b[tab + 2: tab + 4])[0]
    subs = []
    for i in range(nsub):
        pid, eid, off = struct.unpack('>HHI', b[tab + 4 + 8 * i: tab + 12 + 8 * i])
        subs.append((pid, eid, tab + off))
    out = set()
    for pid, eid, o in subs:
        fmt = struct.unpack('>H', b[o: o + 2])[0]
        if pid == 1 or (pid, eid) == (3, 0):
            continue   # (Mac Roman bytes and a symbol font's private area: not Unicode)
        if fmt == 4:
            segx2 = struct.unpack('>H', b[o + 6: o + 8])[0]
            seg = segx2 // 2
            ends = struct.unpack('>%dH' % seg, b[o + 14: o + 14 + segx2])
            starts = struct.unpack('>%dH' % seg, b[o + 16 + segx2: o + 16 + 2 * segx2])
            deltas = struct.unpack('>%dh' % seg, b[o + 16 + 2 * segx2: o + 16 + 3 * segx2])
            roff_at = o + 16 + 3 * segx2
            roffs = struct.unpack('>%dH' % seg, b[roff_at: roff_at + segx2])
            for i in range(seg):
                for c in range(starts[i], ends[i] + 1):
                    if c == 0xFFFF:
                        continue
                    if roffs[i] == 0:
                        g = (c + deltas[i]) & 0xFFFF
                    else:
                        at = roff_at + 2 * i + roffs[i] + 2 * (c - starts[i])
                        g = struct.unpack('>H', b[at: at + 2])[0]
                        if g:
                            g = (g + deltas[i]) & 0xFFFF
                    if g:
                        out.add(c)
        elif fmt == 12:
            ng = struct.unpack('>I', b[o + 12: o + 16])[0]
            for i in range(ng):
                s, e, g = struct.unpack('>III', b[o + 16 + 12 * i: o + 28 + 12 * i])
                out.update(range(s if g else s + 1, e + 1))
        elif fmt == 6:
            first, cnt = struct.unpack('>HH', b[o + 6: o + 10])
            gl = struct.unpack('>%dH' % cnt, b[o + 10: o + 10 + 2 * cnt])
            out.update(first + i for i, g in enumerate(gl) if g)
    return out


def ranges(cps):
    out, s = [], sorted(cps)
    for c in s:
        if out and out[-1][1] == c - 1:
            out[-1][1] = c
        else:
            out.append([c, c])
    return out


def key(path):
    """A font path as the game sees it: case and slashes do not matter."""
    k = (path or '').replace('/', '\\').lower()
    while '\\\\' in k:
        k = k.replace('\\\\', '\\')
    return k.lstrip('\\')


def parse_xml(xml_dir):
    """{object name: {alphabet: font file key}} and {locale: {STANDARD_TEXT_FONT...}} from the game's font XML."""
    import xml.etree.ElementTree as ET
    fams, fonts, consts = {}, {}, {}
    for _, rel in XML_IDS.items():
        p = os.path.join(xml_dir, os.path.basename(os.path.dirname(rel)) + '_' + os.path.basename(rel))
        if not os.path.exists(p):
            continue
        src = open(p, encoding='utf-8', errors='replace').read()
        m = re.search(r'<Script>(.*?)</Script>', src, re.S)
        if m and 'STANDARD_TEXT_FONT' in m.group(1):
            for blk in re.finditer(r'(?:if|elseif)\s*\(LOCALE_(\w+)\)\s*then(.*?)(?=elseif|else\b|end\b)', m.group(1), re.S):
                consts[blk.group(1)] = dict(re.findall(r'(\w+_FONT)\s*=\s*"([^"]+)"', blk.group(2)))
            d = re.search(r'else\s*\n(.*?)end', m.group(1), re.S)
            if d:
                consts['default'] = dict(re.findall(r'(\w+_FONT)\s*=\s*"([^"]+)"', d.group(1)))
        root = ET.fromstring(re.sub(r'\sxmlns(:\w+)?="[^"]*"', '', src, count=2).replace('xsi:', ''))
        for el in root:
            if el.tag == 'FontFamily':
                fams[el.get('name')] = {mem.get('alphabet'): key(mem.find('Font').get('font'))
                                        for mem in el.findall('Member') if mem.find('Font') is not None}
            elif el.tag == 'Font' and el.get('name'):
                fonts[el.get('name')] = (el.get('inherits'), el.get('font'))
    objects = dict(fams)

    def resolve(n, depth=0):
        if n in objects:
            return objects[n]
        if n not in fonts or depth > 20:
            return None
        inh, f = fonts[n]
        if f:
            r = {a: key(f) for a in set(ALPHABET.values())}
        else:
            r = resolve(inh, depth + 1) if inh else None
        if r:
            objects[n] = r
        return r
    for n in fonts:
        resolve(n)
    return objects, consts


def build(xml_dir, font_dir, out=DATA):
    objects, consts = parse_xml(xml_dir)
    files = sorted({f for m in objects.values() for f in m.values()} |
                   {key(v) for c in consts.values() for v in c.values()} | {key('Fonts\\' + n) for n in FONT_IDS.values()})
    have = {}
    for f in files:
        p = os.path.join(font_dir, os.path.basename(f.replace('\\', '/')))
        if os.path.exists(p):
            have[f] = ranges(cmap(p))
    locs = {}
    for L, a in ALPHABET.items():
        c = consts.get(L) or consts.get('default') or {}
        locs[L] = dict(alphabet=a, **{k: key(v) for k, v in c.items()})
    data = {'source': 'Blizzard_Fonts_Shared font XML + Fonts\\*.ttf cmaps, wago.tools branch wowf',
            'locales': locs, 'objects': {n: m for n, m in sorted(objects.items())}, 'fonts': have}
    json.dump(data, open(out, 'w'), separators=(',', ':'), sort_keys=True)
    print(f'wrote {out}: {len(objects)} font objects, {len(have)} fonts with their characters, {len(locs)} languages')


def fetch(d):
    import subprocess
    os.makedirs(os.path.join(d, 'game'), exist_ok=True)
    for fid, rel in XML_IDS.items():
        subprocess.run(['curl', '-sf', '-o', os.path.join(d, os.path.basename(os.path.dirname(rel)) + '_' + os.path.basename(rel)),
                        f'https://wago.tools/api/casc/{fid}?download&branch=wowf'], check=True)
    for fid, n in FONT_IDS.items():
        subprocess.run(['curl', '-sf', '-o', os.path.join(d, 'game', n), f'https://wago.tools/api/casc/{fid}?download&branch=wowf'], check=True)
    print(f'fetched {len(XML_IDS)} XML and {len(FONT_IDS)} fonts into {d}')


class Fonts:
    """Which characters a font file has: game fonts from glyphs.json, an addon's own from its folder."""
    def __init__(self, dirs=()):
        self.data = json.load(open(DATA))
        self.dirs = {os.path.basename(os.path.normpath(d)).lower(): d for d in dirs}
        self.cache = {}

    def chars(self, f):
        k = key(f)
        if k in self.cache:
            return self.cache[k]
        r = None
        if k in self.data['fonts']:
            r = set()
            for a, b in self.data['fonts'][k]:
                r.update(range(a, b + 1))
        else:
            m = re.match(r'interface\\addons\\([^\\]+)\\(.+)$', k)
            d = m and self.dirs.get(m.group(1))
            if d:
                p = _find_ci(d, m.group(2).split('\\'))
                if p:
                    try:
                        r = cmap(p)
                    except Exception:
                        r = None
        self.cache[k] = r
        return r

    def obj(self, name, L):
        m = self.data['objects'].get(name)
        return m and m.get(ALPHABET[L])

    def const(self, name, L):
        return self.data['locales'][L].get(name)


def _find_ci(d, parts):
    """A file inside d by a path the game reads case-blind."""
    cur = d
    for p in parts:
        try:
            names = {n.lower(): n for n in os.listdir(cur)}
        except OSError:
            return None
        n = names.get(p.lower())
        if not n:
            return None
        cur = os.path.join(cur, n)
    return cur if os.path.isfile(cur) else None


def name_of(c):
    try:
        return unicodedata.name(c)
    except ValueError:
        return 'U+%04X' % ord(c)


def shown(c):
    """A character that needs a glyph (not a space, a line break or an invisible mark)."""
    cat = unicodedata.category(c)
    return ord(c) > 0x7F and cat not in ('Zs', 'Zl', 'Zp', 'Cc', 'Cf', 'Mn')


def visible_text(t):
    """The text the game draws: colour codes, textures, atlases and links' hidden parts taken out."""
    t = re.sub(r'\|c[0-9a-fA-F]{8}|\|r|\|n', '', t)
    t = re.sub(r'\|T.*?\|t|\|A.*?\|a|\|K.*?\|k', '', t)
    t = re.sub(r'\|H.*?\|h', '', t)
    t = re.sub(r'\|4([^:;]*):([^;]*);', r'\1\2', t)
    return t


# ---------------------------------------------------------------- the live run
GLYPH_LUA = r'''
local GAME, L, objects, consts = ...
local G = GAME.G
G.GetLocale = function() return L end
rawset(G, "LOCALE_" .. L, true)
for k, v in pairs(consts) do rawset(G, k, v) end
-- the game's font objects, each with its file in this language
for name, file in pairs(objects) do
  if rawget(G, name) == nil then
    local f = GAME.NewWidget("Font", name)
    f.__file = file
    rawset(G, name, f)
  end
end
GAME.glyphs, GAME.glyphSeen = {}, {}
local M = (function()
  local mt = getmetatable(G.UIParent)
  local i = 1
  while true do local n, v = debug.getupvalue(mt.__index, i); if not n then return nil end; if n == "M" then return v end; i = i + 1 end
end)()
local function caller()
  local lib
  for lv = 3, 12 do
    local i = debug.getinfo(lv, "Sl")
    if not i then break end
    local src = i.source or ""
    if src:find("/AddOns/", 1, true) then
      local at = src:gsub("^@?.-/AddOns/", "") .. ":" .. (i.currentline or 0)
      if not src:find("/Libs/", 1, true) then return at end
      lib = lib or at
    end
  end
  return lib or "?"
end
local function fileOf(o)
  if type(o) == "string" then o = rawget(G, o) end
  if type(o) ~= "table" then return nil end
  if o.__fontFile then return o.__fontFile end
  if o.__fontObj and o.__fontObj ~= o then return fileOf(o.__fontObj) end
  return o.__file
end
GAME.FontFileOf = fileOf
local function keep(t, file, how, at)
  if type(t) ~= "string" or not t:find("[\128-\255]") then return end
  local k = t .. "\0" .. tostring(file)
  if GAME.glyphSeen[k] then return end
  GAME.glyphSeen[k] = true
  if #GAME.glyphs < 20000 then GAME.glyphs[#GAME.glyphs + 1] = { t = t, f = file or "", how = how, at = at or caller(), addon = GAME.current } end
end
GAME.KeepGlyphs = keep
local oldSetText, oldSetFormatted = M.SetText, M.SetFormattedText
function M:SetFont(path, size, flags)
  if self.__kind == "Font" then self.__file = path else self.__fontFile = path; self.__fontObj = nil end
  self.__fsize, self.__fflags = size, flags
  return true
end
function M:GetFont() return fileOf(self) or consts.STANDARD_TEXT_FONT, self.__fsize or 12, self.__fflags or "" end
function M:SetFontObject(o)
  if type(o) == "string" then o = rawget(G, o) end
  if type(o) == "table" then self.__fontObj = o; self.__fontFile = nil end
end
function M:GetFontObject() return self.__fontObj end
function M:CopyFontObject(o) if type(o) == "string" then o = rawget(G, o) end; if type(o) == "table" then self.__file = fileOf(o) end end
function M:SetNormalFontObject(o) if type(o) == "string" then o = rawget(G, o) end; self.__btnFont = o end
function M:SetHighlightFontObject() end
function M:SetDisabledFontObject() end
local oldCFS = M.CreateFontString
function M:CreateFontString(name, layer, tmpl, ...)
  local fs = oldCFS(self, name, layer, tmpl, ...)
  if type(tmpl) == "string" and rawget(G, tmpl) then fs.__fontObj = rawget(G, tmpl) end
  return fs
end
local function textFile(self)
  if self.__kind == "FontString" or self.__kind == "EditBox" then return fileOf(self) or consts.STANDARD_TEXT_FONT end
  if self.__kind == "Button" or self.__kind == "CheckButton" then
    return fileOf(self.__btnFont) or fileOf(rawget(G, "GameFontNormal")) or consts.STANDARD_TEXT_FONT end
  if self.__kind == "GameTooltip" then return fileOf(rawget(G, "GameTooltipHeaderText")) end
  return fileOf(self) or consts.STANDARD_TEXT_FONT
end
function M:SetText(t, ...)
  keep(t, textFile(self), self.__kind == "GameTooltip" and "tooltip" or "text")
  return oldSetText(self, t, ...)
end
function M:SetFormattedText(fmt, ...)
  local ok, t = pcall(string.format, fmt, ...)
  if ok then keep(t, textFile(self), "text") end
  if oldSetFormatted then return oldSetFormatted(self, fmt, ...) end
  self.__text = ok and t or ""
end
local tipFile = function() return fileOf(rawget(G, "GameTooltipText")) end
local oldLine, oldDouble = M.AddLine, M.AddDoubleLine   -- (they refuse a wrong kind of value, as the game)
function M:AddLine(t, ...) keep(t, tipFile(), "tooltip"); return oldLine(self, t, ...) end
function M:AddDoubleLine(a, b, ...) keep(a, tipFile(), "tooltip"); keep(b, tipFile(), "tooltip"); return oldDouble(self, a, b, ...) end
-- chat: the chat window's font
local chatFile = function() return fileOf(rawget(G, "ChatFontNormal")) end
local add = G.DEFAULT_CHAT_FRAME.AddMessage
G.DEFAULT_CHAT_FRAME.AddMessage = function(s, t, ...) keep(t, chatFile(), "chat"); return add(s, t, ...) end
local pr = G.print
G.print = function(...)
  local t = {}
  for i = 1, select("#", ...) do t[i] = tostring(select(i, ...)) end
  keep(table.concat(t, " "), chatFile(), "chat")
  return pr(...)
end
'''


def locales_of(addon_dir):
    """enUS, ruRU, koKR, zhCN, zhTW, and each other language the addon has lines for."""
    import contracts as CT
    out = list(ALWAYS)
    for p in CT.lua_files(addon_dir):
        base = os.path.splitext(os.path.basename(p))[0]
        if base in ALPHABET and base not in out:
            out.append(base)
        for m in re.finditer(r'["\'](%s)["\']' % '|'.join(ALPHABET), _read(p)):
            if m.group(1) not in out and m.group(1) != 'enGB':
                out.append(m.group(1))
    return out


def _read(p):
    import fingerprint as FP
    return FP.read(p)


def live(addon_dir, L, F, svs=(), player=None, rep=None, with_dirs=()):
    """[(text, font file, how, at)] every text with a character past ASCII the addon showed in language L."""
    import together as T
    objects = {n: m.get(ALPHABET[L]) for n, m in F.data['objects'].items() if m.get(ALPHABET[L])}
    consts = {k: v for k, v in F.data['locales'][L].items() if k.endswith('_FONT')}
    # (the font objects are made before any addon file loads: boot's pre hook)
    lua, game, names = T.boot(list(with_dirs) + [addon_dir], svs=svs, player=player, rep=rep,
                              pre_fn=lambda lua, game: lua.execute(GLYPH_LUA, game, L, lua.table_from(objects), lua.table_from(consts)))
    # (no world walk: it is the gate's own test and takes minutes per language with Travel; the windows, slash
    # commands and buttons show the text)
    import clicks
    me = os.path.basename(os.path.normpath(addon_dir))
    game.Explore(me)
    for w in clicks.WINDOWS:
        win = game.G[w['name']]
        game.merchant = lua.table_from(list(w.get('stock', ())))
        win.Show(win)
        for ev in w['events']:
            game.Fire(ev)
        game.Timers(1)
        bs = game.OurButtonsOn(win, me)
        for i in range(1, min(len(bs), 12) + 1):
            b = bs[i]
            if b.__scripts.OnClick and game.Visible(b):
                game.Run('OnClick', b.__scripts.OnClick, b, 'LeftButton', False)
                game.Timers(0.3)
        if win.__shown:
            win.__close()
        game.Timers(0.3)
        game.merchant = lua.table()
    # hover every visible frame of ours that has a tooltip (what the hover says)
    lua.eval(r'''function(GAME, name)
      local n = 0
      for _, f in ipairs(GAME.Frames()) do
        if n >= 400 then break end
        if f.__addon == name and f.__scripts and f.__scripts.OnEnter and GAME.Visible(f) then
          n = n + 1
          GAME.Run("OnEnter", f.__scripts.OnEnter, f)
          if f.__scripts.OnLeave then GAME.Run("OnLeave", f.__scripts.OnLeave, f) end
        end
      end
    end''')(game, os.path.basename(os.path.normpath(addon_dir)))
    out = []
    for i in range(1, len(game.glyphs) + 1):
        g = game.glyphs[i]
        out.append((str(g.t), str(g.f), str(g.how), str(g.at)))
    used = lua.eval(r'''function(GAME, name)
      local s, out = {}, {}
      for _, f in ipairs(GAME.Frames()) do
        if f.__addon == name and (f.__kind == "FontString" or f.__kind == "Font" or f.__kind == "EditBox") then
          local file = GAME.FontFileOf(f)
          if file and not s[file] then s[file] = true; out[#out + 1] = file end
        end
      end
      return out
    end''')(game, os.path.basename(os.path.normpath(addon_dir)))
    fonts_used = {str(used[i]) for i in range(1, len(used) + 1)}
    return out, fonts_used, game


# ---------------------------------------------------------------- the code scan
GUARD = re.compile(r'GetLocale|\bLOC(ALE)?\b|\bCJK\b|\bLATIN\b|\bns\.LOCALE\b|"(?:%s)"' % '|'.join(ALPHABET))


def lua_strings(src):
    """[(line, decoded text, offset)] every string literal in Lua source, comments skipped."""
    out, i, n = [], 0, len(src)
    nl = [m.start() for m in re.finditer('\n', src)]
    import bisect
    lineof = lambda at: bisect.bisect_right(nl, at - 1) + 1
    jump = re.compile(r'--|"|\'|\[=*\[')
    while True:
        m = jump.search(src, i)
        if not m:
            break
        i = m.start()
        tok = m.group(0)
        if tok == '--':
            lm = re.match(r'--\[(=*)\[', src[i:i + 40])
            if lm:
                end = src.find(']' + lm.group(1) + ']', i)
                i = n if end < 0 else end + len(lm.group(1)) + 2
            else:
                end = src.find('\n', i)
                i = n if end < 0 else end
            continue
        if tok[0] == '[':
            eq = tok[1:-1]
            end = src.find(']' + eq + ']', i)
            end = n if end < 0 else end
            out.append((lineof(i), src[i + len(tok): end], i))
            i = end + len(eq) + 2
            continue
        q = tok
        j = i + 1
        k = re.compile(r'[\\\n' + q + ']')
        buf = bytearray()
        while True:
            mm = k.search(src, j)
            if not mm:
                buf += src[j:].encode(); j = n; break
            buf += src[j: mm.start()].encode()
            j = mm.start()
            ch = src[j]
            if ch == q or ch == '\n':
                break
            e = src[j + 1: j + 2]
            if e.isdigit():
                d = re.match(r'\d{1,3}', src[j + 1: j + 4]).group(0)
                buf.append(int(d) & 255); j += 1 + len(d)
            elif e == 'x':
                buf.append(int(src[j + 2: j + 4], 16)); j += 4
            elif e == 'u' and src[j + 2: j + 3] == '{':
                z = src.find('}', j); buf += chr(int(src[j + 3: z], 16)).encode(); j = z + 1
            elif e == 'z':
                j += 2
                while j < n and src[j] in ' \t\r\n':
                    j += 1
            else:
                buf += {'n': b'\n', 't': b'\t', 'r': b'\r', 'a': b'\a', 'b': b'\b', 'f': b'\f', 'v': b'\v'}.get(e, e.encode())
                j += 2
        out.append((lineof(i), buf.decode('utf-8', errors='ignore'), i))
        i = j + 1
    return out


PATTERN = re.compile(r'\(\.-\)|\(%[ds]\+?\)|%[sd][*+]|^\^')
TIP_LINE = re.compile(r':AddLine\(|:AddDoubleLine\(|Tooltip\w*:SetText\(|\btt:SetText\(')
CHAT_LINE = re.compile(r'(?<![\w.:])print\(|:AddMessage\(')
TR_CALL = re.compile(r'(?<![\w.:])(?:ns\.)?(?:tr|trn|L|T)\s*\(?\s*$|(?<![\w.:])(?:ns\.)?trn\s*\([^()]*,\s*$')
PATTERN_CALLS = re.compile(r'(?:gsub|g?match|find|gmatch|strfind|strmatch)$')


def in_pattern_call(before):
    """The literal is an argument of gsub/match/find (the line up to it has such a call still open)."""
    stack, name = [], ''
    for ch in before:
        if ch == '(':
            stack.append(name); name = ''
        elif ch == ')':
            if stack:
                stack.pop()
            name = ''
        elif ch.isalnum() or ch == '_':
            name += ch
        elif ch not in ' \t':
            name = ''
    return any(PATTERN_CALLS.search(n) for n in stack)


def guarded_block(lines, i):
    """The line sits inside an `if` that picks by language (the nearest less indented if/elseif above it)."""
    ind = len(lines[i]) - len(lines[i].lstrip())
    for j in range(i - 1, max(-1, i - 40), -1):
        r = lines[j]
        if not r.strip():
            continue
        k = len(r) - len(r.lstrip())
        if k < ind:
            if re.match(r'\s*(if|elseif)\b', r):
                return bool(GUARD.search(r))
            if re.match(r'\s*(function|local function|for|while|do|repeat|else)\b', r) or '= function' in r:
                ind = k
                continue
            return False
    return False


SCRIPTS = (('hangul', ((0x1100, 0x11FF), (0x3130, 0x318F), (0xAC00, 0xD7AF))),
           ('han', ((0x3000, 0x303F), (0x3400, 0x4DBF), (0x4E00, 0x9FFF), (0xF900, 0xFAFF), (0xFF00, 0xFFEF))),
           ('cyrillic', ((0x0400, 0x052F),)))
MINE = {'roman': set(), 'russian': {'cyrillic'}, 'korean': {'hangul', 'han'}, 'simplifiedchinese': {'han'},
        'traditionalchinese': {'han'}}


def scripts_of(t):
    out = set()
    for c in t:
        o = ord(c)
        for n, rs in SCRIPTS:
            if any(a <= o <= b for a, b in rs):
                out.add(n)
    return out



LITERAL = re.compile(r'"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])*\'')


def table_key(src, at):
    """True when the string at offset at is the key being set in T["..."] = ... (Market 0.9.127 zh Locales: the
    English key holds ">", the Chinese value is what shows). A key that is only read (print(L["..."])) is not skipped:
    a locale table that falls back to its key draws it."""
    if not re.search(r'\[\s*$', src[max(0, at - 40): at]):
        return False
    m = LITERAL.match(src, at)
    return bool(m and re.match(r'\s*\]\s*=(?!=)', src[m.end(): m.end() + 40]))


def code_strings(addon_dir):
    """{(file, line): text} strings with a character past ASCII; the language a file is for (or None), and whether
    the line picks by language."""
    import contracts as CT
    out = []
    for p in CT.lua_files(addon_dir):
        src = _read(p)
        if src.isascii() and not re.search(r'\\(1[2-9]\d|2[0-5]\d|x[89a-fA-F]|u\{)', src):
            continue   # (no letter or sign past ASCII anywhere in it)
        rel = os.path.relpath(p, addon_dir)
        only = None
        base = os.path.splitext(os.path.basename(p))[0]
        m = re.search(r'(?:LOCALE|LOC|GetLocale\(\))\s*~=\s*"(\w{4})"\s*then\s*return', src)
        if base in ALPHABET:
            only = base
        elif m and m.group(1) in ALPHABET:
            only = m.group(1)
        lines = src.split('\n')
        for ln, t, at in lua_strings(src):
            if not any(shown(c) for c in t):
                continue
            row = lines[ln - 1] if ln - 1 < len(lines) else ''
            if 'gate: ok' in row or PATTERN.search(t):
                continue
            col = at - (src.rfind('\n', 0, at) + 1)
            if in_pattern_call(row[:col]):
                continue   # (what gsub/match/find look for: read, never shown)
            if table_key(src, at):
                continue   # (the key of T["..."] = ...: a translation's English key is looked up, never drawn)
            guarded = only is None and (bool(GUARD.search(row)) or guarded_block(lines, ln - 1))
            where = 'tooltip' if TIP_LINE.search(row) else 'chat' if CHAT_LINE.search(row) else 'any'
            # (an English line handed to the addon's translate call: in another language the translation is shown,
            # and that is checked from the translation file and the live run; Market's tr also swaps "·" on ruRU)
            if TR_CALL.search(row[:col]):
                where += '+tr'
            out.append((rel, ln, visible_text(t), only, guarded, where))
    return out


# ---------------------------------------------------------------- the check
def check(addon_dir, rep, svs=(), player=None, with_dirs=(), full=False):
    name = os.path.basename(os.path.normpath(addon_dir))
    F = Fonts([addon_dir] + list(with_dirs))
    strings = code_strings(addon_dir)
    if not strings:
        rep.note('glyphs: no letter or sign past ASCII in its code (nothing a font could lack)')
        return
    bad, warned = {}, set()
    for L in locales_of(addon_dir):
        try:
            rows, used, game = live(addon_dir, L, F, svs, player, rep, with_dirs)
        except Exception as e:
            rep.warn(f'glyphs ({L}): the stand-in run failed: {str(e)[:200]}')
            continue
        for t, f, how, at in rows:
            have = F.chars(f)
            if have is None:
                if (L, f) not in warned:
                    warned.add((L, f))
                    rep.err(f'glyphs ({L}): {at} draws text in "{f}", a font file the game does not have and the addon does not '
                            'ship: the text is not drawn at all')
                continue
            for c in sorted({c for c in visible_text(t) if shown(c)}):
                if ord(c) not in have:
                    bad.setdefault((L, c, key(f)), []).append((at, t, how))
        # the code: a string no font of the addon can draw in this language
        fonts = {key(f) for f in used} | {key(F.obj('GameFontNormal', L) or '')} | {key(F.const('STANDARD_TEXT_FONT', L) or '')}
        fonts.discard('')
        sets = [s for s in (F.chars(f) for f in fonts) if s is not None]
        tip = [F.chars(F.obj(n, L)) for n in ('GameTooltipText', 'GameTooltipHeaderText') if F.obj(n, L)]
        chat = [F.chars(F.obj('ChatFontNormal', L))] if F.obj('ChatFontNormal', L) else []
        for rel, ln, t, only, guarded, where in strings:
            if guarded or (only and only != L):
                continue
            if where.endswith('+tr'):
                if L != 'enUS':
                    continue
                where = where[:-3]
            if scripts_of(t) - MINE[ALPHABET[L]]:
                continue   # (a word in another language's letters: shown only there)
            # (a tooltip line is in the tooltip's font, a chat line in the chat font, whatever the addon's own fonts)
            use, what = (tip, 'tooltip font') if where == 'tooltip' else (chat, 'chat font') if where == 'chat' else (sets, 'fonts it uses')
            use = [x for x in use if x is not None]
            for c in sorted({c for c in t if shown(c)}):
                if use and all(ord(c) not in x for x in use):
                    bad.setdefault((L, c, what), []).append((f'{name}/{rel}:{ln}', t, 'code'))
    merged = {}
    for (L, c, f), where in sorted(bad.items(), key=lambda kv: (kv[0][0], kv[0][1], kv[0][2] in ('fonts it uses', 'tooltip font', 'chat font'))):
        m = merged.setdefault((L, c), {'f': f, 'where': []})
        m['where'] += where
    for (L, c), m in sorted(merged.items()):
        f, where = m['f'], m['where']
        at = sorted({w[0] for w in where}, key=lambda x: (x.split(':')[0], int(x.split(':')[-1]) if x.split(':')[-1].isdigit() else 0))
        sample = where[0][1].strip().replace('\n', ' ')[:50]
        if f in ('fonts it uses', 'tooltip font', 'chat font'):
            fname = {'fonts it uses': f'any {L} font the addon uses', 'tooltip font': f'the {L} tooltip font',
                     'chat font': f'the {L} chat font'}[f]
        else:
            fname = f'{f.split(chr(92))[-1].upper()} (the {L} font it is drawn in)'
        cut = len(at) if full else 4
        rep.err(f'glyphs ({L}): "{c}" ({name_of(c)}, U+{ord(c):04X}) is not in {fname}: {", ".join(at[:cut])}'
                + (f' and {len(at) - cut} more' if len(at) > cut else '') + f'; e.g. "{sample}". Use a sign that font has, or pick by language')
    if not bad:
        rep.note(f'glyphs: every character shown fits its font in {", ".join(locales_of(addon_dir))}')


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('addon', nargs='?')
    ap.add_argument('--build', nargs=2, metavar=('XML_DIR', 'FONT_DIR'))
    ap.add_argument('--fetch')
    ap.add_argument('--player')
    ap.add_argument('--sv', action='append', default=[])
    ap.add_argument('--full', action='store_true', help='every place, not the first 4')
    a = ap.parse_args()
    if a.fetch:
        fetch(a.fetch); return 0
    if a.build:
        build(*a.build); return 0
    from gate import Report
    r = Report(os.path.basename(os.path.normpath(a.addon)))
    check(a.addon, r, svs=a.sv, player=a.player, full=a.full)
    print(r.text())
    return 1 if r.errors else 0


if __name__ == '__main__':
    sys.exit(main())
