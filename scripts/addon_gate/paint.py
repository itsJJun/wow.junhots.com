"""What the gate's stand-in does not know: how wide words are, and pictures.
patch(LT) before together.boot, hooks(lua) as its pre_fn: words get the width of the game's letters (letter_widths.json: the
advance of every letter of Friz Quadrata and of the kit's Inter, thousandths of the size; no font file is needed or kept here),
lines wrap, and fonts, atlases, colours and layers are remembered. busy/ needs that much on every machine.
shot(game, out) paints the screen with the game's own art. That needs the project's picture files (RENDER) and Pillow, so it
works only where they are. Not drawn: 3D models, cooldown swipes, anything Blizzard's own code draws."""
import json, os, re, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
RENDER = os.environ.get('JUNHOTS_RENDER') or '/mnt/project-files/pet-spells/tests/render'
TOK = re.compile(r'(\|c[0-9a-fA-F]{8}|\|r|\|A:[^|]*\|a|\|T[^|]*\|t)')
_w = {}


def widths(font):
    if not _w:
        with open(os.path.join(HERE, 'letter_widths.json'), encoding='utf-8') as f:
            _w.update({k: {c: int(n) / 1000 for n, cs in t.items() for c in cs} for k, t in json.load(f).items()})
    return _w[font]


def measure(path, size, text):
    p = str(path or '')
    W = widths('semibold' if 'SemiBold' in p else 'medium' if 'Inter' in p else 'friz')
    w = 0
    for t in TOK.split(str(text or '')):
        if t.startswith('|A:') or t.startswith('|T'):
            q = t[3 if t[1] == 'A' else 2:-2].split(':')
            w += float(q[2] if len(q) > 2 and q[2] not in ('', '0') else q[1] if len(q) > 1 and q[1] not in ('', '0') else size)
        elif t and not t.startswith('|c') and t != '|r':   # (a letter that is not in the table: Korean and Chinese are as wide as high)
            w += max(sum(W.get(c, 1 if ord(c) > 0x2e7f else 0.6) for c in x) for x in t.split('\n')) * size
    return w


_ns = None
def painter():
    """render.py's painter without its own small mock, or None where the picture files are not."""
    global _ns
    if _ns is None:
        try:
            src = open(RENDER + '/render.py').read().replace("HERE = os.path.dirname(os.path.abspath(__file__))", "HERE = %r" % RENDER)
            sys.path.insert(0, RENDER)
            i, j = src.index('    L = LuaRuntime('), src.index('    # ---- paint')
            fonts = src[src.index('    _fc = {}'):src.index('    g.MEASURE = measure')]
            src = src[:i] + '    ops = scene\n' + fonts + src[j:]
            src = src.replace("im = src.resize((w, h), Image.LANCZOS)", "im = src.resize((w, h), Image.LANCZOS)\n                if op.rot: im = im.rotate(math.degrees(op.rot), Image.BICUBIC)")
            src = src.replace("elif f.isdigit(): im", "elif os.path.exists(f): im = blp.load(f) if f.lower().endswith('.blp') else Image.open(f).convert('RGBA')\n        elif f.isdigit(): im")
            # (lines that wrap: each letter in its own colour, not the colour's code in the picture. 24 Dec, jj Guide's note)
            src = src.replace("                d.text((b[0], b[1] + k * lh), ln, font=f, fill=fill)\n", '''                x = b[0]
                for t in TOK.split(ln):
                    if t.startswith('|c'): fill = tuple(int(t[n:n + 2], 16) for n in (4, 6, 8)) + fill[3:]
                    elif t == '|r': fill = tuple(int(c * 255) for c in col) + fill[3:]
                    elif t[:2] in ('|A', '|T'): x += measure(op.path, op.size or 12, t) * S
                    elif t: d.text((x, b[1] + k * lh), t, font=f, fill=fill); x += measure(op.path, op.size or 12, t) * S
''')
            _ns = {'__name__': 'paint_render', '__file__': RENDER + '/render.py'}
            exec(compile(src, 'render(painter)', 'exec'), _ns)
            _ns['atlas'].info('')   # (its table of atlases)
        except (OSError, ImportError):
            _ns = {}
    return _ns or None


LUA = r'''
-- ---- paint.py: what a picture needs to know
PYMEASURE = PYMEASURE or function(_, z, t) return #t * z / 2 end; PYATLAS = PYATLAS or function() end
local FO = { GameFontNormal = {12,1,.82,0}, GameFontHighlight = {12,1,1,1}, GameFontNormalSmall = {10,1,.82,0}, GameFontHighlightSmall = {10,1,1,1}, GameFontDisable = {12,.5,.5,.5},
  GameFontDisableSmall = {10,.5,.5,.5}, GameFontNormalLarge = {16,1,.82,0}, GameFontHighlightLarge = {16,1,1,1}, NumberFontNormal = {14,1,1,1}, NumberFontNormalSmall = {12,1,1,1}, SystemFont_Shadow_Small = {10,1,1,1} }
local function fobj(f) if type(f) == "string" then local g = GAME.G[f]; if type(g) == "table" and rawget(g, "__fp") then return g end
    local d = FO[f] or FO.GameFontNormal; return { __fp = "FRIZ", __fs = d[1], __fc = { d[2], d[3], d[4], 1 } } end
  if type(f) == "table" and rawget(f, "__fp") then return f end
  return fobj(type(f) == "table" and rawget(f, "__name") or "GameFontNormal") end
function M:SetFont(p, s, fl) self.__fp, self.__fs, self.__ff = p, tonumber(s) or 12, fl; touch(); return true end
function M:SetFontObject(f) self.__fo = f; self.__fp, self.__fs, self.__ff = nil, nil, nil; touch() end
function M:GetFont() local o = self.__fp and self or fobj(self.__fo or "GameFontNormal"); return o.__fp, o.__fs, o.__ff or "" end
function M:SetTextColor(r, g, b, a) if type(r) == "table" then r, g, b, a = r.r, r.g, r.b, r.a end; self.__fc = { r, g, b, a or 1 } end
function M:GetTextColor() local c = self.__fc or fobj(self.__fo or "GameFontNormal").__fc or { 1, 1, 1, 1 }; return c[1], c[2], c[3], c[4] end
function M:SetJustifyH(j) self.__just = j end
function M:SetWordWrap(v) self.__wrap = v end
function M:SetShadowColor(r, g, b, a) self.__sh = a or 1 end
function M:SetText(t) self.__text = t; touch() end
function M:SetFormattedText(f, ...) self.__text = string.format(f, ...); touch() end
local function sw(w) local p, s = M.GetFont(w); return PYMEASURE(p or "", s or 12, tostring(w.__text or "")) end
function M:GetStringWidth() return sw(self) end
function M:GetUnboundedStringWidth() return sw(self) end
local function wrapped(w, W)
  local t = tostring(w.__text or ""); local p, s = M.GetFont(w)
  if t == "" then return nil, 1 end
  local lines = {}
  for para in (t .. "\n"):gmatch("(.-)\n") do
    if not W or W <= 0 or w.__wrap == false or PYMEASURE(p, s, para) <= W + 1 then lines[#lines + 1] = para else
      local cur = ""
      for word in para:gmatch("%S+") do local n = cur == "" and word or cur .. " " .. word
        if cur ~= "" and PYMEASURE(p, s, n) > W then lines[#lines + 1] = cur; cur = word else cur = n end end
      lines[#lines + 1] = cur end
  end
  return table.concat(lines, "\n"), #lines
end
function M:GetStringHeight() local _, s = M.GetFont(self); local W = self.__setw and self.__w or (GAME.Rect(self) and self.__two and (select(3, GAME.Rect(self)) - GAME.Rect(self)) / M.GetEffectiveScale(self)) or nil
  local _, n = wrapped(self, W); return n * s * 1.2 end
local oW, oH, oS = M.SetWidth, M.SetHeight, M.SetSize
function M:SetWidth(w) self.__setw = (tonumber(w) or 0) > 0; return oW(self, w) end
function M:SetHeight(h) self.__seth = (tonumber(h) or 0) > 0; return oH(self, h) end
function M:SetSize(w, h) self.__setw = (tonumber(w) or 0) > 0; self.__seth = (tonumber(h or w) or 0) > 0; return oS(self, w, h) end
function GAME.SizeOf(w, s, L, R)
  if w.__kind ~= "FontString" then return (w.__w or 0) * s, (w.__h or 0) * s end
  local W = w.__setw and w.__w or nil
  w.__two = L and R and true or false
  if w.__two then W = (R - L) / s end
  local _, fs = M.GetFont(w)
  local H = w.__seth and w.__h or nil
  if not H then local _, n = wrapped(w, W); H = n * (fs or 12) * 1.2 end
  return (W or sw(w)) * s, H * s
end
local function oldTex(self) self.__atlas, self.__file, self.__color, self.__grad = nil, nil, nil, nil end
function M:SetTexture(t) oldTex(self); self.__tex = t; self.__file = t; return true end
function M:SetAtlas(a, use) oldTex(self); self.__tex = a; self.__atlas = a
  if use and a then local w, h = PYATLAS(a); if w then self:SetSize(w, h) end end return true end
function M:SetColorTexture(r, g, b, a) oldTex(self); self.__color = { r, g, b, a or 1 } end
function M:SetGradient(d, a, b) self.__grad = { d, { a.r, a.g, a.b, a.a or 1 }, { b.r, b.g, b.b, b.a or 1 } } end
local oTC = M.SetTexCoord
function M:SetTexCoord(...) oTC(self, ...); self.__tc = { ... } end
function M:SetVertexColor(r, g, b, a) self.__vc = { r, g, b, a or 1 } end
function M:SetBlendMode(b) self.__blend = b end
function M:SetDesaturated(v) self.__desat = v and true or false end
function M:SetRotation(r) self.__rot = r end
function M:AddMaskTexture(m) self.__mask = m end
function M:RemoveMaskTexture() self.__mask = nil end
function M:SetDrawLayer(l, s) if type(l) == "string" then self.__layer = l; self.__sub = s or 0 end end
local function slot(self, k, t) if type(t) == "table" and rawget(t, "__kind") then self[k] = t else local x = self[k] or M.CreateTexture(self, nil, "ARTWORK"); x:SetAllPoints(self); x:SetTexture(t); self[k] = x end return self[k] end
function M:SetNormalTexture(t) slot(self, "__nt", t) end
function M:SetNormalAtlas(a) slot(self, "__nt", ""):SetAtlas(a) end
function M:SetPushedTexture(t) slot(self, "__ptx", t).__never = true end
function M:SetHighlightTexture(t) slot(self, "__ht", t).__layer = "HIGHLIGHT" end
function M:SetDisabledTexture(t) slot(self, "__dt", t).__never = true end
function M:SetCheckedTexture(t) slot(self, "__ct", t).__ifChecked = self end
local mk = function(kind) return function(self, name, layer, tpl, sub) local w = NewWidget(kind, name, self); if name and not GAME.G[name] then GAME.G[name] = w end
  w.__layer = type(layer) == "string" and layer or (kind == "FontString" and "ARTWORK" or "ARTWORK"); w.__sub = tonumber(sub) or 0
  if kind == "FontString" and type(tpl) == "string" then w.__fo = tpl end return w end end
M.CreateTexture = mk("Texture"); M.CreateFontString = mk("FontString")
local LAY = { BACKGROUND = 0, BORDER = 1, ARTWORK = 2, OVERLAY = 3, HIGHLIGHT = 4 }
function GAME.Draw()
  local fs, H = {}, GAME.G.UIParent.__h or 768
  for _, w in ipairs(frames) do
    local k = w.__kind
    if k ~= "Texture" and k ~= "FontString" and k ~= "MaskTexture" and k ~= "Font" and k ~= "Line" and k ~= "AnimationGroup" and k ~= "Animation" and GAME.Visible(w) then
      fs[#fs + 1] = { w, (GAME.Strata(w)), GAME.Level(w), w.__n } end
  end
  table.sort(fs, function(a, b) if a[2] ~= b[2] then return a[2] < b[2] end if a[3] ~= b[3] then return a[3] < b[3] end return a[4] < b[4] end)
  local ops = {}
  for _, e in ipairs(fs) do
    local f, rg = e[1], {}
    for _, c in ipairs(f.__children) do if (c.__kind == "Texture" or c.__kind == "FontString") and c.__shown and not c.__never and c.__layer ~= "HIGHLIGHT" and not (c.__ifChecked and not f.__checked) then rg[#rg + 1] = c end end
    table.sort(rg, function(a, b) local x, y = LAY[a.__layer] or 2, LAY[b.__layer] or 2; if x ~= y then return x < y end
      if (a.__sub or 0) ~= (b.__sub or 0) then return (a.__sub or 0) < (b.__sub or 0) end return a.__n < b.__n end)
    local clip, p = nil, f
    while type(p) == "table" and p.__kind do if p.__clips or p.__kind == "ScrollFrame" then local l, b, r, t = GAME.Rect(p)
      if l then local c = { l, H - t, r, H - b }; clip = clip and { math.max(clip[1], c[1]), math.max(clip[2], c[2]), math.min(clip[3], c[3]), math.min(clip[4], c[4]) } or c end end p = p.__parent end
    for _, c in ipairs(rg) do
      local l, b, r, t = GAME.Rect(c)
      if not next(c.__pts or {}) then l, b, r, t = nil end
      if l then
        local s = M.GetEffectiveScale(c)
        local op = { x0 = l, y0 = H - t, x1 = r, y1 = H - b, alpha = GAME.Alpha(c), clip = clip, who = c.__addon }
        if c.__kind == "FontString" then
          local fp, sz, ff = M.GetFont(c); local W = (c.__setw or c.__two) and (r - l) / s or nil
          op.t = "text"; op.text = W and c.__wrap ~= false and wrapped(c, W) or tostring(c.__text or ""); op.path = fp; op.size = (sz or 12) * s; op.flags = ff
          op.color = { M.GetTextColor(c) }; op.shadow = 0.8; op.justify = c.__just or "CENTER"
          if op.text and op.text ~= "" then ops[#ops + 1] = op end
        elseif c.__atlas or c.__file and c.__file ~= "" or c.__color then
          op.t = "tex"; op.atlas = c.__atlas; op.file = c.__file and tostring(c.__file); op.color = c.__color; op.grad = c.__grad; op.tc = c.__tc; op.vc = c.__vc; op.blend = c.__blend; op.desat = c.__desat; op.rot = c.__rot
          local m = c.__mask; if type(m) == "table" and rawget(m, "__kind") then local a, bb, cc, d = GAME.Rect(m); if a then op.mask = { atlas = m.__atlas, file = m.__file and tostring(m.__file), x0 = a, y0 = H - d, x1 = cc, y1 = H - bb } end end
          ops[#ops + 1] = op
        end
      end
    end
  end
  return ops
end
'''
def patch(LT):
    a = '  local W, H = (w.__w or 0) * s, (w.__h or 0) * s\n'
    assert a in LT.GAME; LT.GAME = LT.GAME.replace(a, '  local W, H = GAME.SizeOf(w, s, L, R)\n')
    a = 'M.CreateLine = child("Line")'
    assert a in LT.GAME; LT.GAME = LT.GAME.replace(a, LUA + a)
    LT.GAME = LT.GAME.replace('G.CreateFont = function(n)', 'G.CreateFont = function(n)', 1)
def hooks(lua, pictures=False):
    lua.globals().PYMEASURE = measure
    ns = painter() if pictures else None   # (an atlas's own size: only pictures need it, our addons size theirs)
    def size(n):
        a = ns and ns['atlas'].info(str(n))
        return (a['w'], a['h']) if a else (None, None)
    lua.globals().PYATLAS = size
ICD = os.path.join(tempfile.gettempdir(), 'first-login-icons')
def icon(name):   # the game's own icon file by name, from wago.tools, kept for the next picture
    import subprocess
    p = ICD + '/' + name + '.blp'
    if not os.path.exists(p):
        os.makedirs(ICD, exist_ok=True)
        r = subprocess.run(['curl', '-s', '-m', '20', '-A', 'Mozilla/5.0', 'https://wago.tools/api/files?branch=wowf&search=' + name + '.blp'], capture_output=True, text=True).stdout
        try: d = json.loads(r)
        except ValueError: return None
        ids = [k for k, v in d.items() if str(v).lower().endswith('icons/' + name + '.blp')] if isinstance(d, dict) else [x.get('fdid') or x.get('id') for x in d if str(x).lower().find('icons/' + name + '.blp') >= 0]
        if not ids: return None
        subprocess.run(['curl', '-s', '-m', '20', '-A', 'Mozilla/5.0', '-o', p, 'https://wago.tools/api/casc/%s?download&branch=wowf' % ids[0]])
    return p
def shot(game, out, W=1365, H=768, S=1.40625, bg=None, sets=None):
    NS = painter()
    if not NS: sys.exit('no pictures here: %s and the atlas tables it reads are missing' % RENDER)
    ops = game.Draw(); miss = set()
    for i in range(1, len(ops) + 1):
        o = ops[i]
        if o.t == 'tex' and o.file and sets and 'AddOns' in o.file:
            p = os.path.join(sets, o.file.replace('\\', '/').split('AddOns/', 1)[1])
            for e in ('', '.tga', '.blp', '.png'):
                if os.path.exists(p + e): o.file = p + e; break
        if o.t == 'tex' and o.file and o.file.lower().startswith('interface\\icons\\'):
            n = o.file.lower()[16:]
            if not os.path.exists(NS['ICONS'] + n + '.jpg'):
                p = icon(n)
                if p and os.path.exists(p): o.file = p
                else: miss.add(o.file)
        if o.atlas and not NS['atlas'].info(o.atlas): miss.add(o.atlas)
    if miss: print('no such atlas:', sorted(miss))
    return NS['run'](ops, out, W, H, S, bg)
