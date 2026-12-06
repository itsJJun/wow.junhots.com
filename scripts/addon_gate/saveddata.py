"""Options and resets must never wipe saved data (6 Dec: Junhots Map 0.2.10 had a setting whose key was also the name of
its saved pins table, so turning the setting off deleted every pin; Guide 0.3.98's "Reset to defaults" list held the
tracker's saved spot). Outcome test, not a name match: in the stand-in the player first moves the addon's windows (so
their spots are saved), then every check box and choice of the addon is turned and turned back, and every reset button
is pressed (its "Are you sure?" popup accepted). The addon's saved tables are counted before and after each press;
a table that is gone, or holds fewer entries, fails the gate and names the control.

Settings tables themselves (a path part named like opt/setting/config/pref/default) may change: that is what a reset is
for. Their contents are not data. Run with --sv (Jun's real saved files) to guard real data, not just what the stand-in made.
"""

import re

LUA = r'''
local GAME = ...
local G = GAME.G
local function owner(w) local at = w.__at; return at and at:match("^([^/]+)/") or w.__addon end
local SKIP = { "opt", "setting", "config", "pref", "default", "cache", "temp", "tmp" }
local function skipped(k)
  k = tostring(k):lower()
  for _, s in ipairs(SKIP) do if k:find(s, 1, true) then return true end end
  return false
end
-- {path = entries} for the saved tables: named sub-tables down to 3 levels (not the entries of a list); at the top
-- level only table entries count (plain settings live there and a reset clears them)
function GAME.SVSnap(names)
  local out, budget = {}, 6000
  local function walk(t, path, depth, seen)
    if seen[t] or budget <= 0 then return end
    seen[t] = true; budget = budget - 1
    local n = 0
    for k, v in pairs(t) do
      -- at the top, settings sit beside the data tables: count only the tables there
      if depth > 0 or type(v) == "table" then n = n + 1 end
      if type(v) == "table" and type(k) == "string" and depth < 3 and not skipped(k) and not GAME.IsStub(v) then
        walk(v, path .. "." .. k, depth + 1, seen)
      end
    end
    out[path] = n
  end
  for _, g in ipairs(names) do
    local t = rawget(G, g)
    if type(t) == "table" then walk(t, g, 0, {}) end
  end
  return out
end
-- the top-most saved tables that are gone or smaller
function GAME.SVLost(a, b)
  local lost = {}
  for p, n in pairs(a) do
    local m = b[p]
    if m == nil or m < n then lost[#lost + 1] = { p, n, m } end
  end
  table.sort(lost, function(x, y) return x[1] < y[1] end)
  -- name the table that went, not the ones above it that are smaller for it (or below it that went with it)
  local out = {}
  for i, l in ipairs(lost) do
    local child, parent = false, false
    for j, o in ipairs(lost) do
      if j ~= i and o[1]:sub(1, #l[1] + 1) == l[1] .. "." then child = true end
      if j ~= i and l[1]:sub(1, #o[1] + 1) == o[1] .. "." and o[3] == nil then parent = true end
    end
    if not child and not parent then out[#out + 1] = l end
  end
  return out
end
local function label(f)
  local function txt(x) local t = type(x) == "table" and rawget(x, "__text"); return type(t) == "string" and t ~= "" and t or nil end
  local t = txt(f)
  if t then return t end
  for _, k in ipairs({ "Text", "text", "label", "Label", "title" }) do
    local c = rawget(f, k); t = txt(c); if t then return t end
  end
  for _, c in ipairs(rawget(f, "__children") or {}) do t = txt(c); if t then return t end end
  local p = f.__parent
  if type(p) == "table" and rawget(p, "__children") then   -- a label made next to the box, just after it
    local kids, mine = p.__children, nil
    for i, c in ipairs(kids) do if c == f then mine = i end end
    if mine then for i = mine + 1, math.min(mine + 3, #kids) do t = txt(kids[i]); if t and kids[i].__kind == "FontString" then return t end end end
  end
  return nil
end
GAME.svPopup = nil
local show = rawget(G, "StaticPopup_Show")
G.StaticPopup_Show = function(which, a, b, data)
  GAME.svPopup = { which = which, data = data }
  if show then return show(which, a, b, data) end
  local f = GAME.NewWidget("Frame", nil, nil); f.data = data
  return f
end
-- settings pages the addon handed to the game's Settings window
GAME.settingsPanels = {}
local S = G.Settings
local reg = S.RegisterCanvasLayoutCategory
S.RegisterCanvasLayoutCategory = function(f, n, ...)
  if type(f) == "table" then GAME.settingsPanels[#GAME.settingsPanels + 1] = f end
  return reg(f, n, ...)
end
G.InterfaceOptions_AddCategory = function(f) if type(f) == "table" then GAME.settingsPanels[#GAME.settingsPanels + 1] = f end end

GAME.svEarly = {}
-- right-click menus (MenuUtil): what the addon puts in them, so their check boxes and resets are pressed too
GAME.menus = {}
local function MenuRoot(items)
  local d = {}
  local mt = { __index = function(t, k)
    if type(k) == "string" and k:match("^Create") then
      return function(_, text, a, b, c)
        local e = MenuRoot(items)
        e.kind, e.text, e.a, e.b, e.c = k, text, a, b, c
        items[#items + 1] = e
        return e
      end
    end
    return function() end
  end }
  return setmetatable(d, mt)
end
local MU = G.MenuUtil
MU.CreateContextMenu = function(owner, gen, ...)
  if type(gen) == "function" then GAME.menus[#GAME.menus + 1] = { owner = owner, gen = gen } end
end
function GAME.SVBase(names) GAME.svBase = GAME.SVSnap(names); GAME.svNames = names end
-- the explorer (anchors.py) presses the addon's buttons and slash commands through this: name the one that lost data
function GAME.SVAround(what, f, fn)
  if not GAME.svNames then return fn() end
  local a = GAME.SVSnap(GAME.svNames)
  fn()
  for _, l in ipairs(GAME.SVLost(a, GAME.SVSnap(GAME.svNames))) do
    GAME.svEarly[#GAME.svEarly + 1] = { what, type(f) == "table" and label(f) or tostring(f), type(f) == "table" and f.__at or "?", l[1], l[2], l[3] or -1 }
  end
end
function GAME.SVGuard(name, names)
  local saved = GAME.current
  GAME.current = name
  local hits, done, pressed = {}, {}, 0
  -- 0. since login: the addon's slash commands and buttons (the run before this one)
  for _, h in ipairs(GAME.svEarly) do hits[#hits + 1] = h; done[h[1] .. "|" .. h[4]] = true end
  if GAME.svBase then   -- anything else since login (the blocked-clicks pass presses our buttons too)
    for _, l in ipairs(GAME.SVLost(GAME.svBase, GAME.SVSnap(names))) do
      local seen = false
      for _, h in ipairs(hits) do if h[4] == l[1] then seen = true end end
      if not seen then hits[#hits + 1] = { "explore", "?", "?", l[1], l[2], l[3] or -1 } end
    end
  end
  local function step(what, f, fn)
    local a = GAME.SVSnap(names)
    GAME.svPopup = nil
    fn()
    GAME.Timers(0.2)
    local pop = GAME.svPopup
    if pop then   -- "Are you sure?": the player says yes
      local d = rawget(G.StaticPopupDialogs, pop.which)
      if type(d) == "table" and type(d.OnAccept) == "function" then
        local fr = GAME.NewWidget("Frame", nil, nil); fr.data = pop.data
        GAME.Run("OnAccept", d.OnAccept, fr, pop.data); GAME.Timers(0.2)
      end
    end
    local lost = GAME.SVLost(a, GAME.SVSnap(names))
    for _, l in ipairs(lost) do
      local key = what .. "|" .. l[1]
      if not done[key] then
        done[key] = true
        hits[#hits + 1] = { what, label(f) or "?", f.__at or "?", l[1], l[2], l[3] or -1 }
      end
    end
  end
  -- 1. the player has used the addon: its windows moved (their saved spots)
  for _, f in ipairs(GAME.Frames()) do
    local s = f.__scripts
    if owner(f) == name and s and s.OnDragStop then
      -- a window that is not open now was moved some other time: its errors here are the stand-in's, not the addon's
      local open, nerr = GAME.Visible(f), #GAME.errors
      step("drag", f, function()
        if s.OnDragStart then GAME.Run("OnDragStart", s.OnDragStart, f, "LeftButton") end
        GAME.Run("OnDragStop", s.OnDragStop, f)
      end)
      if not open then for i = #GAME.errors, nerr + 1, -1 do GAME.errors[i] = nil end end
    end
  end
  -- 2. every settings page shown, every check box / choice turned and turned back (pages made on show: 3 rounds)
  for _, p in ipairs(GAME.settingsPanels) do
    if owner(p) == name and p.Show then GAME.Run("OnShow", function() p:Show() end) end
  end
  local seen = {}
  for round = 1, 3 do
    local todo = {}
    for _, f in ipairs(GAME.Frames()) do
      if not seen[f] and f.__kind == "CheckButton" and owner(f) == name and f.__scripts and f.__scripts.OnClick then todo[#todo + 1] = f end
    end
    if #todo == 0 then break end
    for _, f in ipairs(todo) do
      seen[f] = true
      if pressed < 400 then
        pressed = pressed + 1
        step("option", f, function()
          for _ = 1, 2 do
            f.__checked = not f.__checked
            GAME.Run("OnClick", f.__scripts.OnClick, f, "LeftButton", false)
          end
        end)
      end
    end
  end
  -- 2b. every right-click menu the addon opened: check boxes turned and back, choices picked, resets pressed
  local menuResets = {}
  local mseen = {}
  for _, m in ipairs(GAME.menus) do
    local i = debug.getinfo(m.gen, "S")
    if not mseen[m.gen] and i and i.source and i.source:find("/AddOns/" .. name .. "/", 1, true) then
      mseen[m.gen] = true
      local items = {}
      GAME.Run("menu", m.gen, m.owner, MenuRoot(items))
      for _, e in ipairs(items) do
        local t = type(e.text) == "string" and e.text or "?"
        local fake = { __text = t, __at = i.source:gsub("^@?.-/AddOns/", "") .. ":" .. (i.linedefined or 0) }
        if (e.kind == "CreateCheckbox" or e.kind == "CreateRadio") and type(e.b) == "function" and pressed < 400 then
          pressed = pressed + 1
          step("option", fake, function()
            GAME.Run("menu " .. t, e.b, e.c)
            if e.kind == "CreateCheckbox" then GAME.Run("menu " .. t, e.b, e.c) end
          end)
        elseif e.kind == "CreateButton" and type(e.a) == "function" and (t:lower():find("reset", 1, true) or t:lower():find("default", 1, true)) then
          menuResets[#menuResets + 1] = { fake, e }
        end
      end
    end
  end
  -- 3. every reset button
  local resets = 0
  for _, f in ipairs(GAME.Frames()) do
    local t = label(f)
    if f.__kind ~= "CheckButton" and owner(f) == name and f.__scripts and f.__scripts.OnClick and t
      and (t:lower():find("reset", 1, true) or t:lower():find("default", 1, true)) then
      resets = resets + 1
      step("reset", f, function() GAME.Run("OnClick", f.__scripts.OnClick, f, "LeftButton", false) end)
    end
  end
  for _, r in ipairs(menuResets) do
    resets = resets + 1
    step("reset", r[1], function() GAME.Run("menu reset", r[2].a, r[2].c) end)
  end
  GAME.current = saved
  GAME.svHits, GAME.svPressed, GAME.svResets = hits, pressed, resets
  return #hits
end
'''


def build(lua, game):
    lua.execute(LUA, game)


def base(lua, game, names):
    """Count the saved tables right after login (before any button is pressed)."""
    if names:
        game.SVBase(lua.table_from(list(names)))


ALLOW = re.compile(r'--\s*gate-allow-wipe:\s*([\w\.]+)\s+(\S+\s+\S+.*)')


def run(lua, game, name, rep, names, srcs=()):
    """names: the addon's SavedVariables + SavedVariablesPerCharacter. srcs: its Lua sources, for
    "-- gate-allow-wipe: <table, e.g. JunhotsTravelDB.panelPos or panelPos> <why, two words or more>"."""
    if not names:
        return
    game.SVGuard(name, lua.table_from(list(names)))
    allowed = {m.group(1) for src in srcs for m in ALLOW.finditer(src)}
    hits = [game.svHits[i] for i in range(1, len(game.svHits) + 1)]
    hits = [h for h in hits if not any(str(h[4]) == a or str(h[4]).endswith('.' + a) for a in allowed)]
    for h in hits[:8]:
        what, lab, at, path, n, m = (h[i] for i in range(1, 7))
        how = {'explore': "the gate's presses after login", 'slash': f'the slash command {lab}',
               'button': f'pressing "{lab}"', 'drag': 'moving the window', 'option': f'turning the option "{lab}" off and on',
               'reset': f'pressing "{lab}"'}[str(what)]
        at = '' if at == '?' else f' ({at})'
        lost = f'removed {path} (a table of {int(n)})' if m < 0 else f'emptied {path} ({int(n)} entries, now {int(m)})'
        rep.err(f'saved data lost: {how}{at} {lost}. A setting key or a reset list must never name a data table, '
                f'and saved window spots are data (Map 0.2.10 pins, Guide 0.3.98 tracker spot). Meant: '
                f'"-- gate-allow-wipe: {path} <why>"')
    if len(hits) > 8:
        rep.err(f'saved data lost: {len(hits) - 8} more')
    rep.note(f'saved data test: {int(game.svPressed)} options turned and back, {int(game.svResets)} reset buttons, '
             f'saved tables kept' if not hits else
             f'saved data test: {int(game.svPressed)} options, {int(game.svResets)} resets')
