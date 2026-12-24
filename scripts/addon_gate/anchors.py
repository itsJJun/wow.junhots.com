"""Anchor-mix check for the addon gate (Gear thread 5 Dec, Gear 0.2.5 divider bug: lines drawn mid-panel, a box
stretched over half a window and caught clicks, rows that overlapped).

In the game, a frame or texture's size comes from its anchors whenever the anchors pin both of its edges on an axis,
whatever SetHeight / SetWidth said. Two mixes give a size nobody meant:
  - pinned by its top (or bottom) AND by a middle point (LEFT, CENTER, RIGHT): the height becomes twice the distance
    from that edge to the middle point, so a 1 px divider anchored TOPLEFT + RIGHT grows to the other frame's middle;
  - two anchors on the same height (TOPLEFT and TOPRIGHT) that point at different heights: the region slants to one.
The same holds across (LEFT/RIGHT edge + TOP/CENTER/BOTTOM middle, two left anchors at different x).

The check looks at every frame and region of the addon at each step of the stand-in run (after login, in each game
window, after pressing our buttons), from the rectangles the stand-in lays out. Gear's tests/anchor_lint.lua is the
original (vertical only); this adds the horizontal axis.
"""

# point -> (x fraction, y fraction from the top)
LUA = r'''
local GAME = ...
local G = GAME.G
local PT = { TOPLEFT = { 0, 0 }, TOP = { 0.5, 0 }, TOPRIGHT = { 1, 0 }, LEFT = { 0, 0.5 }, CENTER = { 0.5, 0.5 }, RIGHT = { 1, 0.5 },
  BOTTOMLEFT = { 0, 1 }, BOTTOM = { 0.5, 1 }, BOTTOMRIGHT = { 1, 1 } }
local AXIS = { { "height", "top", "bottom" }, { "width", "left", "right" } }
GAME.anchorHits = {}
local function relOf(w, rel)
  if type(rel) == "string" then rel = G[rel] end
  if rel == nil then rel = w.__parent end
  if type(rel) ~= "table" or not rawget(rel, "__kind") then rel = G.UIParent end
  return rel
end
local function owner(w) local at = w.__at; return at and at:match("^([^/]+)/") or w.__addon end
-- one frame: the problems with its anchors right now, or nil
function GAME.AnchorProblems(w)
  local pts = w.__pts
  if not pts or not next(pts) then return nil end
  local s = 1
  local x = w
  while type(x) == "table" and rawget(x, "__kind") do s = s * (x.__scale or 1); x = x.__parent end
  local at = { {}, {} }   -- [axis][fraction] = position, axis 1 = y (from the top), 2 = x
  local out
  local names = {}
  for p, a in pairs(pts) do
    names[#names + 1] = p
    local me, there = PT[p], PT[a[2]]
    local rel = relOf(w, a[1])
    if me and there and rel ~= w then
      local l, b, r, t = GAME.Rect(rel)
      if l then
        local y = t - there[2] * (t - b) + a[4] * s
        local xx = l + there[1] * (r - l) + a[3] * s
        local vals = { { y, me[2] }, { xx, me[1] } }
        for axis = 1, 2 do
          local v, f = vals[axis][1], vals[axis][2]
          local had = at[axis][f]
          if had and math.abs(had - v) > 0.5 then
            out = out or {}
            out[#out + 1] = "two anchors on the same " .. (axis == 1 and "height" or "side") .. " point to different places ("
              .. string.format("%.0f vs %.0f", had, v) .. ")"
          end
          at[axis][f] = had or v
        end
      end
    end
  end
  table.sort(names)
  for axis = 1, 2 do
    local a = at[axis]
    if a[0.5] and (a[0] or a[1]) then
      out = out or {}
      local A = AXIS[axis]
      out[#out + 1] = "pinned by its " .. (a[0] and A[2] or A[3]) .. " and a middle point, so its " .. A[1]
        .. " comes from the anchors, not Set" .. (axis == 1 and "Height" or "Width")
    end
  end
  if out then return table.concat(names, "+"), out end
end
-- every frame and region of the addon: add what is wrong now (first time each place is seen)
function GAME.AnchorLint(name)
  local hits = GAME.anchorHits[name]
  if not hits then hits = { n = 0, list = {} }; GAME.anchorHits[name] = hits end
  for _, w in ipairs(GAME.Frames()) do
    if w.__at and owner(w) == name and w.__pts and next(w.__pts) then
      local pts, probs = GAME.AnchorProblems(w)
      if pts then
        for _, msg in ipairs(probs) do
          local key = (w.__ptAt or w.__at) .. " " .. pts .. " " .. msg:gsub("%(.*%)", "")
          if not hits[key] then
            hits[key] = true; hits.n = hits.n + 1
            hits.list[#hits.list + 1] = { w.__ptAt or w.__at, pts, msg, w.__kind or "?", w.__at }
          end
        end
      end
    end
  end  GAME.SizeLint(name)
end
-- window size (board 19 Dec, Gear 0.2.44 settings 802 tall): with no UI scale set the game's screen is 768 units tall
-- whatever the monitor, and a 4:3 one is 1024 wide. Each shown window of the addon (its top frame and every frame under
-- it that is not inside a scroll frame or a frame that clips) must fit that, or scroll inside itself. A side whose size
-- comes from anchors on both edges (a frame stretched over the screen or another window) follows the screen: not checked.
GAME.sizeHits = {}
GAME.SCREEN = { 1024, 768 }
local function stretched(w, axis)
  local a, b
  for p in pairs(w.__pts or {}) do
    if axis == 1 then if p:find("TOP", 1, true) then a = true elseif p:find("BOTTOM", 1, true) then b = true end
    else if p:find("LEFT", 1, true) then a = true elseif p:find("RIGHT", 1, true) then b = true end end
  end
  return a and b
end
local REGION = { Texture = true, FontString = true, Line = true, MaskTexture = true, AnimationGroup = true }
function GAME.SizeLint(name)
  local hits = GAME.sizeHits[name]
  if not hits then hits = {}; GAME.sizeHits[name] = hits end
  local box = {}
  for _, w in ipairs(GAME.Frames()) do
    if not REGION[w.__kind] and owner(w) == name and GAME.Visible(w) and GAME.Alpha(w) > 0 then
      local win, x, cut = w, w, false
      while true do   -- the addon's own top frame of this one; nil when a scroll frame or a clipping frame holds it
        local p = x.__parent
        if type(p) ~= "table" or not rawget(p, "__kind") or p == G.UIParent or owner(p) ~= name then break end
        if p.__kind == "ScrollFrame" or p.__clips then cut = true; break end
        x = p
      end
      win = x
      if not cut then
        local l, b, r, t = GAME.Rect(w)
        if l then
          local bx = box[win]
          if not bx then bx = { l, b, r, t, by = { w, w, w, w } }; box[win] = bx
          else
            local v = { l, b, r, t }
            for i = 1, 4 do
              local better = (i <= 2) and v[i] < bx[i] or (i > 2 and v[i] > bx[i])
              if better then bx[i] = v[i]; bx.by[i] = w end
            end
          end
        end
      end
    end
  end
  for win, bx in pairs(box) do
    local W = not stretched(win, 2) and bx[3] - bx[1] or 0
    local H = not stretched(win, 1) and bx[4] - bx[2] or 0
    if W > GAME.SCREEN[1] + 0.5 or H > GAME.SCREEN[2] + 0.5 then
      local at = win.__by or win.__at or "?"
      local key = at .. " " .. tostring(win.__name)
      local h = hits[key]
      if not h then h = { at = at, name = win.__name, w = 0, h = 0 }; hits[key] = h end
      if W > h.w or H > h.h then   -- the frames at its far edges, for the report
        local out, seen = {}, {}
        for i = 1, 4 do
          local f = bx.by[i]
          local lab = f ~= win and (f.__by or f.__at)
          if lab and not seen[lab] then seen[lab] = true; out[#out + 1] = lab end
        end
        h.edges = table.concat(out, ", ")
      end
      h.w, h.h = math.max(h.w, W), math.max(h.h, H)
    end
  end
end
-- open the addon's own windows the way a player does: its slash commands, then each of its buttons (two rounds, so a
-- button inside a window that a first click opened gets pressed too). The layout is checked after each.
function GAME.Explore(name)
  local function mine(f)
    local i = type(f) == "function" and debug.getinfo(f, "S")
    return i and i.source and i.source:find("/AddOns/" .. name .. "/", 1, true)
  end
  local saved = GAME.current
  GAME.current = name
  -- the mouse on each thing once, as soon as it shows (a tip's error comes only then: jj Guide 0.3.166, Jun's log 24 Dec)
  local seen = {}
  local function hover()
    local todo = {}
    for _, f in ipairs(GAME.Frames()) do
      if not seen[f] and f.__scripts and f.__scripts.OnEnter and owner(f) == name and GAME.Visible(f) then todo[#todo + 1] = f end
    end
    for _, f in ipairs(todo) do
      seen[f] = true
      if GAME.Visible(f) then
        (GAME.SVAround or function(_, _, fn) fn() end)("mouse on", f, function()
          GAME.Run("OnEnter", f.__scripts.OnEnter, f, true)
          if f.__scripts.OnLeave then GAME.Run("OnLeave", f.__scripts.OnLeave, f, true) end
        end)
      end
    end
  end
  hover()
  local list = rawget(G, "SlashCmdList")
  if type(list) == "table" then
    local cmds = {}
    for k, f in pairs(list) do if mine(f) then cmds[#cmds + 1] = { k, f } end end
    table.sort(cmds, function(a, b) return tostring(a[1]) < tostring(b[1]) end)
    for _, c in ipairs(cmds) do
      (GAME.SVAround or function(_, _, fn) fn() end)("slash", "/" .. tostring(c[1]):lower(), function() GAME.Run("/" .. tostring(c[1]):lower(), c[2], "") end)
      GAME.Timers(0.3); GAME.AnchorLint(name); hover()
    end
  end
  local pressed, n = {}, 0
  for round = 1, 2 do
    local todo = {}
    for _, f in ipairs(GAME.Frames()) do
      if not pressed[f] and owner(f) == name and f.__scripts and f.__scripts.OnClick and GAME.Visible(f) then todo[#todo + 1] = f end
    end
    for _, f in ipairs(todo) do
      if n >= 80 then break end
      if GAME.Visible(f) then
        pressed[f] = true; n = n + 1
        (GAME.SVAround or function(_, _, fn) fn() end)("button", f, function()
          GAME.Run("OnClick", f.__scripts.OnClick, f, "LeftButton", false); GAME.Timers(0.2)
        end)
        GAME.AnchorLint(name); hover()
      end
    end
  end
  GAME.current = saved
  return n
end
'''


# ---- static: the same mix in code paths the stand-in run never reaches (Pets/Recipes tests/anchor_lint.py, made
# if/else aware there; this adds the horizontal axis). Each SetPoint is compared with the same object's later ones until
# its ClearAllPoints/SetAllPoints, the end of its function (closures made inside count), or 25 lines; points in different arms of one if never both apply.
import re as _re
_TOK = _re.compile(r'--\[(=*)\[.*?\]\1\]|--[^\n]*|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|\[\[.*?\]\]|'
                   r'\b(if|elseif|else|end|function|do|then|repeat|until|return)\b|'
                   r'([\w\.\[\]]+):(SetPoint\(\s*"(\w+)"|ClearAllPoints\(|SetAllPoints\()|'
                   r'([\w\.\[\]]+)\s*=(?!=)', _re.S)   # a new value in the name (local t = ... in a loop): a new object
_FY = {'TOPLEFT': 0, 'TOP': 0, 'TOPRIGHT': 0, 'LEFT': .5, 'CENTER': .5, 'RIGHT': .5,
       'BOTTOMLEFT': 1, 'BOTTOM': 1, 'BOTTOMRIGHT': 1}
_FX = {'TOPLEFT': 0, 'LEFT': 0, 'BOTTOMLEFT': 0, 'TOP': .5, 'CENTER': .5, 'BOTTOM': .5,
       'TOPRIGHT': 1, 'RIGHT': 1, 'BOTTOMRIGHT': 1}


def _mix(a, b):
    """'height' / 'width' when points a and b together pin an edge and a middle on that axis."""
    axes = [axis for f, axis in ((_FY, 'height'), (_FX, 'width'))
            if a in f and b in f and {f[a], f[b]} & {.5} and {f[a], f[b]} & {0, 1}]
    return ' and '.join(axes) or None


def scan(rel, src):
    """[(line, object, point, point, axis, text)] for one file."""
    if len(src) > 400 * 1024 and src.count('function') < len(src) / 20000:
        return []   # data tables
    if 'SetPoint' not in src:
        return []
    import bisect
    nl = [i for i, c in enumerate(src) if c == '\n']
    line_of = lambda pos: bisect.bisect_left(nl, pos)
    stack, nid, calls, fid, ended = [], 0, [], 0, set()
    for m in _TOK.finditer(src):
        kw, obj = m.group(2), m.group(3) or m.group(6)
        if kw:
            if kw == 'if':
                nid += 1
                stack.append(['if', nid, 0])
            elif kw in ('elseif', 'else'):
                for it in reversed(stack):
                    if it[0] == 'if':
                        it[2] += 1
                        break
            elif kw in ('function', 'do', 'repeat'):
                if kw == 'function':
                    fid += 1
                    stack.append(['fn', fid])
                else:
                    stack.append(['blk'])
            elif kw in ('end', 'until') and stack:
                stack.pop()
            elif kw == 'return':   # an if arm that returns: what comes after that if never runs with it (Map Bar.lua)
                for it in reversed(stack):
                    if it[0] == 'fn':
                        break
                    if it[0] == 'if':
                        ended.add((it[1], it[2]))
                        break
        elif obj:
            arms = {it[1]: it[2] for it in stack if it[0] == 'if'}
            fns = tuple(it[1] for it in stack if it[0] == 'fn')
            calls.append((line_of(m.start()), obj, m.group(5) if m.group(3) else None, arms, fns))
    out, lines = [], src.split('\n')
    for a, (i, obj, pt, arms, f) in enumerate(calls):
        if pt is None:
            continue
        for (j, obj2, pt2, arms2, f2) in calls[a + 1:]:
            # the same function, or a function made inside it (a tween or timer that moves the same object: K.Glint)
            if j > i + 25 or f2[:len(f)] != f:
                break
            if obj2 != obj:
                continue
            if pt2 is None:
                break
            if any(k in arms2 and arms2[k] != v for k, v in arms.items()):
                continue
            if any(k not in arms2 and (k, v) in ended for k, v in arms.items()):
                continue
            axis = _mix(pt.upper(), pt2.upper())
            if axis:
                out.append((i + 1, obj, pt, pt2, axis, lines[i].strip()[:100]))
                break
    return out


def static(srcs, rep):
    """srcs: {relative path: text} of the addon's own files (its JunhotsKit copy included)."""
    hits = []
    for rel, src in sorted(srcs.items()):
        raw = src.split('\n')
        for (n, obj, a, b, axis, text) in scan(rel, src):
            if any('gate: ok' in raw[k] for k in (n - 1, n - 2) if 0 <= k < len(raw)):
                continue
            hits.append(f'{rel}:{n}')
            if len(hits) <= 12:
                rep.err(f'anchor mix (code): {rel}:{n}: {obj} is anchored {a} and then {b}, so its {axis} '
                        f'{"come" if " and " in axis else "comes"} from the '
                        f'anchors, not SetHeight/SetWidth (Gear 0.2.5 dividers). Use two corners or one point plus SetSize; '
                        f'if a branch makes it fine, "-- gate: ok <why>"')
    if len(hits) > 12:
        rep.err(f'anchor mix (code): {len(hits) - 12} more ({len(hits)} in all)')
    return hits


def build(lua, game):
    lua.execute(LUA, game)


def size_report(game, name, rep, addon_dir=None):
    """Windows of the addon that a 1024 x 768 screen (UI scale 1, or no UI scale set) cuts off. A window made on a line
    with "-- gate: fits <why>" (or the line above) is let through: say why it fits."""
    hits = game.sizeHits[name]
    items = []
    for key in (list(hits.keys()) if hits else []):
        h = hits[key]
        at = str(h.at)
        if _fits_note(addon_dir, at):
            continue
        items.append((at, str(h.name) if h.name else '', float(h.w), float(h.h), str(h.edges or '')))
    items.sort()
    sw, sh = game.SCREEN[1], game.SCREEN[2]
    for at, nm, w, h, edges in items[:12]:
        over = ' and '.join(x for x in (f'{w:.0f} wide' if w > sw + .5 else '', f'{h:.0f} tall' if h > sh + .5 else '') if x)
        rep.err(f'window too big: {at}{" (" + nm + ")" if nm else ""} is {over}{" (reaching out: " + edges + ")" if edges else ""} at UI scale 1, so a {sw:.0f} x {sh:.0f} '
                f'screen (or any screen with no UI scale set: the game makes it {sh:.0f} tall) cuts it off (Gear 0.2.44 '
                f'settings, 802 tall). Fold parts, scroll inside the window, or cap it at UIParent:GetHeight(); '
                f'if it truly fits, "-- gate: fits <why>" where it is made')
    if len(items) > 12:
        rep.err(f'window too big: {len(items) - 12} more ({len(items)} in all)')
    if items:
        rep.note(f'window size: {len(items)} too big for {sw:.0f} x {sh:.0f}')
    return items


def _fits_note(addon_dir, at):
    import os
    m = _re.match(r'(.+):(\d+)$', at)
    if not m or not addon_dir:
        return False
    path = os.path.join(os.path.dirname(os.path.normpath(addon_dir)), m.group(1))
    try:
        lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
    except OSError:
        return False
    n = int(m.group(2))
    return any('gate: fits' in lines[k] for k in (n - 1, n - 2) if 0 <= k < len(lines))


def run(lua, game, name, rep, addon_dir=None):
    """Open the addon's own windows (slash commands, its buttons), then report the anchor mixes found during the run
    (login, every game window step of the click pass, every press here)."""
    game.Explore(name)
    game.AnchorLint(name)
    size_report(game, name, rep, addon_dir)
    hits = game.anchorHits[name]
    if not hits or not hits.n:
        return
    items = sorted({(str(h[1]), str(h[2]), str(h[3]), str(h[4]), str(h[5])) for h in hits.list.values()})
    for at, pts, msg, kind, made in items[:12]:
        rep.err(f'anchor mix: {at}: a {kind} (made at {made}) anchored {pts} is {msg}: the game draws it at a size nobody set '
                f'(Gear 0.2.5: dividers through text, a box over half a window that caught clicks). Use two corner '
                f'anchors (TOPLEFT + TOPRIGHT) or one point plus SetSize')
    if len(items) > 12:
        rep.err(f'anchor mix: {len(items) - 12} more like these ({len(items)} in all)')
    rep.note(f'anchor mix: {len(items)} problems')
