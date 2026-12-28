#!/usr/bin/env python3
"""Load test for the addon gate: runs an addon's files in a stand-in game (LuaJIT through lupa, like the game's Lua 5.1).

What it does, in the order the game does it:
  1. loads every file the .toc lists (each with the addon's name and its own namespace table, as the game passes them)
  2. puts the SavedVariables back (--sv files, e.g. Jun's own from WTF), then fires ADDON_LOADED, PLAYER_LOGIN,
     PLAYER_ENTERING_WORLD (initial login), then runs C_Timer callbacks and OnUpdate for 5 seconds of game time
  3. reports any Lua error from the addon's files, and how long each script run took (CPU), against a budget

Why the budget: the game stops one script that runs too long ("script ran too long") and, after a few, stops EVERY
addon's scripts ("exceeded its execution time limit": Jun 5 Dec, no NPC would talk). The stand-in game is slower and
emptier than the real one, so the budget is a warning line, not the game's exact limit.

  python3 scripts/addon_gate/loadtest.py <addon folder> [--sv file.lua ...] [--budget-ms 250]

Functions the stand-in does not know return a "stub" (callable, indexable, returns nil). An error that comes from a stub
(arithmetic/compare on one) is a gap in the stand-in, reported as a note, never as the addon's fault.
"""
import json, os, re, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import apinames as APN  # noqa: E402
import fingerprint as FP  # noqa: E402

DEFAULT_BUDGET_MS = 250   # per single script run (one event handler, one timer, one OnUpdate)
# In the world (after login) one run must stay far shorter: the game draws a frame only when every handler is done.
# Jun 5 Dec: Junhots Guide froze single frames for 27.7 s and 33.4 s at Camp Mojache and ~60 times 0.3-3.5 s at
# Kargath (lag thread's recorder); that set off the execution-limit cascade and NPC clicks stopped again.
LAND_BUDGET_MS, READ_BUDGET_MS = 250, 200   # one read of a folder read on demand (lod.py): behind a loading screen, while you play
WORLD_BUDGET_MS = 50
# real places (Guide route data: world yards = UnitPosition; map = uiMapID 0-1 position), quest hubs + flight masters
SPOTS = [
    dict(name='Camp Mojache', zone='Feralas', map=1444, x=0.757, y=0.443, wx=-4419.9, wy=180.9, inst=1, fm=True),
    dict(name='Kargath', zone='Badlands', map=1418, x=0.024, y=0.461, wx=-6653.7, wy=-2139.2, inst=0, fm=True),
    dict(name='Orgrimmar', zone='Orgrimmar', map=1454, x=0.451, y=0.639, wx=1676.0, wy=-4313.6, inst=1, fm=True),
    dict(name='The Crossroads', zone='The Barrens', map=1413, x=0.515, y=0.303, wx=-437.8, wy=-2595.5, inst=1, fm=True),
    dict(name='Thunder Bluff', zone='Thunder Bluff', map=1456, x=0.467, y=0.499, wx=-1197.2, wy=29.7, inst=1, fm=True),
    dict(name='Tarren Mill', zone='Hillsbrad Foothills', map=1424, x=0.614, y=0.191, wx=-6.5, wy=-899.1, inst=0, fm=True),
]
# what a player does at a hub: arrive, look around, talk to NPCs, hand in, pick up, loot, fly
WORLD_EVENTS = [('ZONE_CHANGED_NEW_AREA',), ('ZONE_CHANGED',), ('PLAYER_ENTERING_WORLD', False, False), ('QUEST_LOG_UPDATE',),
                ('PLAYER_TARGET_CHANGED',), ('UPDATE_MOUSEOVER_UNIT',), ('GOSSIP_SHOW',), ('QUEST_GREETING',),
                ('QUEST_DETAIL',), ('QUEST_ACCEPTED', 4007), ('QUEST_LOG_UPDATE',), ('QUEST_PROGRESS',), ('QUEST_COMPLETE',),
                ('QUEST_TURNED_IN', 4014, 1000, 0), ('QUEST_REMOVED', 4014), ('QUEST_FINISHED',), ('QUEST_LOG_UPDATE',),
                ('PLAYER_XP_UPDATE', 'player'), ('BAG_UPDATE', 0), ('BAG_UPDATE_DELAYED',), ('LOOT_READY',), ('LOOT_CLOSED',),
                ('MERCHANT_SHOW',), ('MERCHANT_CLOSED',), ('GOSSIP_CLOSED',), ('UNIT_SPELLCAST_SUCCEEDED', 'player', 'Cast-1', 8690),
                ('PLAYER_REGEN_DISABLED',), ('PLAYER_REGEN_ENABLED',), ('UPDATE_FACTION',), ('MODIFIER_STATE_CHANGED', 'LSHIFT', 1)]
FM_EVENTS = [('TAXIMAP_OPENED', 1), ('TAXIMAP_CLOSED',)]

GAME = r'''
local GAME = {}
local clock = os.clock
local now = 1000.0
GAME.calls, GAME.errors, GAME.runs, GAME.stubs, GAME.missing, GAME.count = {}, {}, {}, {}, {}, {}
GAME.current = "?"
-- ---------- stubs: anything the stand-in does not know ----------
local STUB = {}
local stubMT
local function Stub(path)
  local s = setmetatable({ [STUB] = path }, stubMT)
  return s
end
stubMT = {
  __index = function(t, k)
    if k == STUB then return nil end
    local p = rawget(t, STUB) .. "." .. tostring(k)
    local c = Stub(p); rawset(t, k, c); return c
  end,
  __call = function(t, ...) GAME.stubs[rawget(t, STUB)] = (GAME.stubs[rawget(t, STUB)] or 0) + 1; return nil end,
  __tostring = function(t) return "stub:" .. rawget(t, STUB) end,
  __concat = function(a, b) return tostring(a) .. tostring(b) end,
}
GAME.Stub = Stub
GAME.IsStub = function(v) return type(v) == "table" and rawget(v, STUB) ~= nil end
-- ---------- frames ----------
local frames, byEvent, onUpdate = {}, {}, {}
local evN = 0   -- who asked for an event first hears it first (never pairs() order: that changes from run to run)
local widgetMT
local function NewWidget(kind, name, parent)
  local w = setmetatable({ __kind = kind, __name = name, __parent = parent, __shown = true, __scripts = {}, __events = {},
    __w = 100, __h = 20, __level = 1, __strata = "MEDIUM", __alpha = 1, __text = "", __children = {}, __attr = {}, __addon = GAME.current,
    __pts = {}, __scale = 1 }, widgetMT)
  for lv = 2, 7 do   -- where the addon made it (for the blocked-clicks report; CreateTexture tail-calls here)
    local i = debug.getinfo(lv, "Sl")
    if not i then break end
    local src = i.source or ""
    if src:find("/AddOns/", 1, true) then w.__at = src:gsub("^@?.-/AddOns/", "") .. ":" .. (i.currentline or 0); break end
  end
  if w.__at and w.__at:find("/Libs/", 1, true) then   -- made by a shared library (JunhotsKit K.Window): the addon's own line that asked
    for lv = 3, 12 do
      local i = debug.getinfo(lv, "Sl")
      if not i then break end
      local src = i.source or ""
      if src:find("/AddOns/", 1, true) and not src:find("/Libs/", 1, true) then w.__by = src:gsub("^@?.-/AddOns/", "") .. ":" .. (i.currentline or 0); break end
    end
  end
  -- whose it is: the addon whose line made it, not the one that happened to be running (the map's OnShow runs every
  -- addon's hook: the Guide's map pins read as the Map's, 22 Dec). A shared library alone in the trace: the one running
  local by = w.__by or (w.__at and not w.__at:find("/Libs/", 1, true) and w.__at) or nil
  if by then w.__addon = by:match("^([^/]+)/") or w.__addon end
  if parent and type(parent) == "table" and rawget(parent, "__children") then table.insert(parent.__children, w) end
  frames[#frames + 1] = w; w.__n = #frames
  local c = GAME.count[GAME.current]; if not c then c = {}; GAME.count[GAME.current] = c end
  local k = (kind == "Texture" or kind == "MaskTexture" or kind == "Line") and "Texture" or (kind == "FontString" and "FontString")
    or (kind == "Font" and "Font") or (kind == "AnimationGroup" and "AnimGroup") or (kind == "Animation" and "Animation") or "Frame"
  c[k] = (c[k] or 0) + 1
  return w
end
GAME.NewWidget = NewWidget
local M = {}
function M:GetName() return self.__name end
function M:GetObjectType() return self.__kind end
function M:IsObjectType(t) return self.__kind == t or t == "Frame" or t == "Region" end
function M:GetParent() return self.__parent end
function M:SetParent(p) self.__parent = p end
function M:Show() self.__shown = true; if self.__lock then self.__seen = true end; local f = self.__scripts.OnShow; if f then GAME.Run("OnShow", f, self) end end
function M:Hide() self.__shown = false; local f = self.__scripts.OnHide; if f then GAME.Run("OnHide", f, self) end end
function M:SetShown(v) if v then self:Show() else self:Hide() end end
-- the game makes the scroll child a child of the scroll frame (what it clips: the window-size check skips what is inside)
function M:SetScrollChild(c)
  if type(c) == "table" and rawget(c, "__kind") and c.__parent ~= self then
    local old = c.__parent
    if type(old) == "table" and rawget(old, "__children") then
      for i, x in ipairs(old.__children) do if x == c then table.remove(old.__children, i); break end end
    end
    c.__parent = self; table.insert(self.__children, c)
  end
  self.__scrollChild = c
end
function M:GetScrollChild() return self.__scrollChild end
function M:SetClipsChildren(v) self.__clips = v and true or false end
function M:DoesClipChildren() return self.__clips == true end
function M:IsShown() return self.__shown end
function M:IsVisible() return self.__shown and (not self.__parent or type(self.__parent) ~= "table" or not self.__parent.IsVisible or self.__parent:IsVisible()) end
function M:SetScript(k, f) self.__scripts[k] = f; if k == "OnUpdate" then onUpdate[self] = f end end
function M:GetScript(k) return self.__scripts[k] end
function M:HookScript(k, f) local o = self.__scripts[k]; self.__scripts[k] = o and function(...) o(...); return f(...) end or f end
function M:HasScript(k) return true end
function M:RegisterEvent(e) self.__events[e] = true; byEvent[e] = byEvent[e] or {}; evN = evN + 1; byEvent[e][self] = byEvent[e][self] or evN; GAME.calls["event:" .. e] = true end
function M:RegisterUnitEvent(e) return M.RegisterEvent(self, e) end
function M:UnregisterEvent(e) self.__events[e] = nil; if byEvent[e] then byEvent[e][self] = nil end end
function M:UnregisterAllEvents() for e in pairs(self.__events) do M.UnregisterEvent(self, e) end end
function M:IsEventRegistered(e) return self.__events[e] == true end
-- ---------- layout: anchors, sizes and scale resolve to screen rectangles (UIParent = 1920 x 1080) ----------
GAME.lgen = 1
local function touch() GAME.lgen = GAME.lgen + 1 end
function M:SetWidth(w) self.__w = tonumber(w) or self.__w; touch() end
function M:SetHeight(h) self.__h = tonumber(h) or self.__h; touch() end
function M:SetSize(w, h) self.__w = tonumber(w) or self.__w; self.__h = tonumber(h or w) or self.__h; touch() end
function M:SetScale(x) self.__scale = tonumber(x) or 1; touch() end
function M:GetScale() return self.__scale or 1 end
function M:GetEffectiveScale()
  local s, x = 1, self
  while type(x) == "table" and x.__kind do s = s * (x.__scale or 1); x = x.__parent end
  return s
end
function M:SetPoint(point, a, b, c, d)
  if type(point) ~= "string" then return end
  local rel, relPoint, x, y
  if type(a) == "number" then x, y = a, b
  else rel = a; if type(b) == "number" then x, y = b, c elseif type(b) == "string" then relPoint, x, y = b, c, d end end
  self.__pts = self.__pts or {}
  self.__pts[point:upper()] = { rel, (relPoint or point):upper(), tonumber(x) or 0, tonumber(y) or 0 }
  for lv = 2, 5 do   -- where the addon anchored it (for the anchor-mix report)
    local i = debug.getinfo(lv, "Sl")
    if not i then break end
    if (i.source or ""):find("/AddOns/", 1, true) then self.__ptAt = i.source:gsub("^@?.-/AddOns/", "") .. ":" .. (i.currentline or 0); break end
  end
  touch()
end
function M:ClearAllPoints() self.__pts = {}; touch() end
function M:ClearPoint(p) if self.__pts then self.__pts[tostring(p):upper()] = nil end; touch() end
function M:SetAllPoints(rel) self.__pts = { TOPLEFT = { rel, "TOPLEFT", 0, 0 }, BOTTOMRIGHT = { rel, "BOTTOMRIGHT", 0, 0 } }; touch() end
function M:GetNumPoints() local n = 0; for _ in pairs(self.__pts or {}) do n = n + 1 end; return n end
function M:GetPoint(i)
  local n = 0
  for p, a in pairs(self.__pts or {}) do n = n + 1; if n == (i or 1) then return p, a[1] or self.__parent, a[2], a[3], a[4] end end
  return nil
end
local function relOf(w, rel)
  if type(rel) == "string" then rel = GAME.G[rel] end
  if rel == nil then rel = w.__parent end
  if type(rel) ~= "table" or not rel.__kind then rel = GAME.G.UIParent end
  return rel
end
local function at(l, b, r, t, p)
  local x = p:find("LEFT", 1, true) and l or (p:find("RIGHT", 1, true) and r or (l + r) / 2)
  local y = p:find("TOP", 1, true) and t or (p:find("BOTTOM", 1, true) and b or (b + t) / 2)
  return x, y
end
-- screen rectangle (left, bottom, right, top) or nil when the frame has no usable anchors
function GAME.Rect(w, depth)
  if w == GAME.G.UIParent then return 0, 0, 1920, 1080 end
  if w.__lgen == GAME.lgen then if w.__l then return w.__l, w.__b, w.__r, w.__t end return nil end
  depth = (depth or 0) + 1
  if depth > 400 then return nil end   -- too deep to tell now: not cached, so a later look from nearer the top works
  w.__lgen, w.__l = GAME.lgen, nil     -- marks it in progress (an anchor loop comes back nil)
  local s = M.GetEffectiveScale(w)
  local L, R, CX, T, B, CY
  for p, a in pairs(w.__pts or {}) do
    local rel = relOf(w, a[1])
    if rel ~= w then
      local rl, rb, rr, rt = GAME.Rect(rel, depth)
      if rl then
        local x, y = at(rl, rb, rr, rt, a[2])
        x, y = x + a[3] * s, y + a[4] * s
        if p:find("LEFT", 1, true) then L = x elseif p:find("RIGHT", 1, true) then R = x else CX = x end
        if p:find("TOP", 1, true) then T = y elseif p:find("BOTTOM", 1, true) then B = y else CY = y end
      end
    end
  end
  local W, H = (w.__w or 0) * s, (w.__h or 0) * s
  if not L then if R then L = R - W elseif CX then L = CX - W / 2 end end
  if not R and L then R = L + W end
  if not T then if B then T = B + H elseif CY then T = CY + H / 2 end end
  if not B and T then B = T - H end
  w.__lgen = GAME.lgen
  if not (L and B and R and T) then w.__l = nil; return nil end
  w.__l, w.__b, w.__r, w.__t = L, B, R, T
  return L, B, R, T
end
function M:GetWidth() local l, _, r = GAME.Rect(self); if l and self.__pts and next(self.__pts) then return (r - l) / M.GetEffectiveScale(self) end return self.__w end
function M:GetHeight() local l, b, _, t = GAME.Rect(self); if l and self.__pts and next(self.__pts) then return (t - b) / M.GetEffectiveScale(self) end return self.__h end
function M:GetSize() return M.GetWidth(self), M.GetHeight(self) end
function M:GetLeft() local l = GAME.Rect(self); return l and l / M.GetEffectiveScale(self) or 450 end
function M:GetRight() local _, _, r = GAME.Rect(self); return r and r / M.GetEffectiveScale(self) or 550 end
function M:GetTop() local _, _, _, t = GAME.Rect(self); return t and t / M.GetEffectiveScale(self) or 410 end
function M:GetBottom() local _, b = GAME.Rect(self); return b and b / M.GetEffectiveScale(self) or 390 end
function M:GetCenter() local l, b, r, t = GAME.Rect(self); if not l then return 500, 400 end; local s = M.GetEffectiveScale(self); return (l + r) / 2 / s, (b + t) / 2 / s end
function M:GetRect() local l, b, r, t = GAME.Rect(self); if not l then return 450, 390, 100, 20 end; local s = M.GetEffectiveScale(self); return l / s, b / s, (r - l) / s, (t - b) / s end
-- mouse: Buttons/EditBoxes take clicks unless told not to; a Frame does once it has EnableMouse(true) or a mouse script
function M:EnableMouse(v) self.__mouse = v and true or false end
function M:IsMouseEnabled() return GAME.TakesMouse(self) end
function M:SetMouseClickEnabled(v) self.__click = v and true or false end
function M:SetMouseMotionEnabled(v) self.__motion = v and true or false end
function M:IsMouseClickEnabled() return self.__click ~= false and GAME.TakesMouse(self) end
local MOUSEKIND = { Button = true, CheckButton = true, EditBox = true, Slider = true, ItemButton = true, DropdownButton = true }
local MOUSESCRIPT = { "OnClick", "OnMouseDown", "OnMouseUp", "OnEnter", "OnDoubleClick", "OnDragStart", "OnReceiveDrag" }
function GAME.TakesMouse(w)
  if w.__mouse ~= nil then return w.__mouse end
  if MOUSEKIND[w.__kind] then return true end
  for _, k in ipairs(MOUSESCRIPT) do if w.__scripts and w.__scripts[k] then return true end end
  return false
end
function GAME.BlocksClicks(w) return GAME.TakesMouse(w) and w.__click ~= false end
local STRATA = { BACKGROUND = 1, LOW = 2, MEDIUM = 3, HIGH = 4, DIALOG = 5, FULLSCREEN = 6, FULLSCREEN_DIALOG = 7, TOOLTIP = 8 }
function GAME.Strata(w)
  local x = w
  while type(x) == "table" and x.__kind do if x.__strataSet then return STRATA[x.__strata] or 3, x.__strata end; x = x.__parent end
  return 3, "MEDIUM"
end
function GAME.Level(w)
  if w.__levelSet then return w.__level end
  local p = w.__parent
  if type(p) == "table" and p.__kind then return GAME.Level(p) + 1 end
  return 1
end
function GAME.Alpha(w)
  local a, x = 1, w
  while type(x) == "table" and x.__kind do a = a * (x.__alpha or 1); x = x.__parent end
  return a
end
function GAME.Visible(w)
  local x = w
  while type(x) == "table" and x.__kind do if not x.__shown then return false end; x = x.__parent end
  return true
end
function GAME.Frames() return frames end
function M:GetFrameLevel() return GAME.Level(self) end
function M:SetFrameLevel(l) self.__level = tonumber(l) or 1; self.__levelSet = true end
function M:GetFrameStrata() return self.__strata end
function M:SetFrameStrata(s) self.__strata = s; self.__strataSet = true end
function M:GetAlpha() return self.__alpha end
function M:SetAlpha(a) self.__alpha = tonumber(a) or 1; self.__alphaBy = GAME.current end
function M:GetEffectiveAlpha() return GAME.Alpha(self) end
function M:SetText(t) self.__text = t end
function M:GetText() return self.__text end
function M:GetStringWidth() return #(tostring(self.__text or "")) * 6 end
function M:GetUnboundedStringWidth() return M.GetStringWidth(self) end
function M:GetStringHeight() return 12 end
-- what a frame draws (regions) and the frames in it (children) are two lists in the game; an animation is in neither
local REGION = { FontString = 1, Texture = 1, MaskTexture = 1, Line = 1 }
local NOFRAME = { AnimationGroup = 1, Animation = 1, Font = 1 }
local function inside(self, regions)
  local o = {}
  for _, c in ipairs(self.__children) do local k = c.__kind; if not NOFRAME[k] and (REGION[k] ~= nil) == regions then o[#o + 1] = c end end
  return o
end
function M:GetChildren() return unpack(inside(self, false)) end
function M:GetNumChildren() return #inside(self, false) end
function M:GetRegions() return unpack(inside(self, true)) end
function M:GetID() return self.__id or 0 end
function M:SetID(i) self.__id = i end
function M:SetAttribute(k, v) self.__attr[k] = v end
function M:GetAttribute(k) return self.__attr[k] end
function M:IsMouseOver() return false end
function M:IsForbidden() return false end
function M:GetFont() return "Fonts\\FRIZQT__.TTF", 12, "" end
function M:GetTextColor() return 1, 1, 1, 1 end
function M:GetVertexColor() return 1, 1, 1, 1 end
function M:GetTexture() return self.__tex end
function M:SetTexture(t) self.__tex = t; return true end
function M:SetAtlas(a) self.__tex = a; return true end
function M:GetAtlas() return self.__tex end
function M:GetValue() return self.__value or 0 end
function M:SetValue(v) self.__value = v end
function M:GetMinMaxValues() return 0, 1 end
function M:GetChecked() return self.__checked end
function M:SetChecked(v) self.__checked = v end
function M:GetNumLines() return 0 end
function M:GetItem() return nil end
function M:GetUnit() return nil end
function M:GetSpell() return nil end
function M:IsOwned() return false end
function M:GetOwner() return nil end
function M:GetCursorPosition() return 0 end
function M:HasFocus() return false end
function M:GetNumLetters() return #(tostring(self.__text or "")) end
function M:IsTruncated() return false end
function M:GetVerticalScroll() return 0 end
function M:GetHorizontalScroll() return 0 end
function M:GetVerticalScrollRange() return 0 end
function M:GetMapID() return 1411 end
function M:GetCanvas() if not self.__canvas then self.__canvas = NewWidget("Frame", nil, self) end return self.__canvas end
function M:GetNormalizedCursorPosition() return 0.5, 0.5 end
function M:GetCanvasScale() return 1 end
function M:IsDragging() return false end
function M:GetDrawLayer() return self.__layer or "ARTWORK", 0 end
function M:GetBlendMode() return "BLEND" end
function M:GetFontObject() return nil end
function M:GetSpacing() return 0 end
function M:GetJustifyH() return "CENTER" end
function M:GetNumRegions() return #inside(self, true) end
function M:GetDebugName() return self.__name or "?" end
local function child(kind) return function(self, name, layer)
  local w = NewWidget(kind, name, self)
  if type(layer) == "string" then w.__layer = layer end   -- (its draw layer: a HIGHLIGHT picture shows only on hover)
  return w
end end
M.CreateTexture = child("Texture"); M.CreateFontString = child("FontString"); M.CreateMaskTexture = child("MaskTexture")
function M.SetDrawLayer(self, l) if type(l) == "string" then self.__layer = l end end
M.CreateLine = child("Line"); M.CreateAnimationGroup = child("AnimationGroup"); M.CreateAnimation = child("Animation")
-- ---------- a fight: what the game keeps addons from doing to a locked frame ----------
-- A secure button is locked while you fight, and so is every frame it sits in or is anchored to, all the way up. An addon's
-- call of one of these then does nothing and the game shows "... has been blocked from an action". The list is Forever's own
-- (its API papers, build 1.60.1: the calls marked protected), and SetAttribute.
GAME.blocked, GAME.nblocked = {}, 0
local LOCKS = "Show Hide SetPoint ClearAllPoints ClearPoint SetAllPoints AdjustPointsOffset SetParent SetWidth SetHeight SetSize SetScale "
  .. "SetIgnoreParentScale SetFrameLevel SetFrameStrata SetFixedFrameLevel SetFixedFrameStrata Raise Lower SetToplevel SetID SetAttribute "
  .. "EnableMouse EnableMouseMotion EnableMouseWheel EnableKeyboard SetMouseClickEnabled SetMouseMotionEnabled SetPropagateKeyboardInput "
  .. "SetPropagateMouseClicks SetPropagateMouseMotion SetPassThroughButtons SetHitRectInsets SetClampedToScreen SetClampRectInsets "
  .. "SetHyperlinksEnabled StartMoving StartSizing StopMovingOrSizing RegisterForClicks RegisterForMouse Enable Disable SetEnabled "
  .. "SetHorizontalScroll SetVerticalScroll SetScrollChild"
local SECURE = { "SecureActionButton", "SecureUnitButton", "SecureHandler", "SecureFrameTemplate", "SecureGroupHeader", "SecureAuraHeader", "ActionBarButtonTemplate" }
local own = {}   -- the frames locked by themselves
GAME.secure = own
function GAME.Lock(w, template)
  for t in tostring(template or ""):gmatch("[^,%s]+") do
    for _, s in ipairs(SECURE) do if t:sub(1, #s) == s and not w.__lock then w.__lock = true; own[#own + 1] = w end end
  end
end
-- why a frame is locked now: nil, or the secure frame that locks it
function GAME.LockedBy(w)
  local seen
  local function up(x, by)
    if type(x) ~= "table" or not rawget(x, "__kind") or x == GAME.G.UIParent or x == GAME.G.WorldFrame or seen[x] then return end
    seen[x] = by
    up(x.__parent, by)
    for _, a in pairs(x.__pts or {}) do
      local rel = a[1]; if type(rel) == "string" then rel = GAME.G[rel] end
      if type(rel) == "table" then up(rel, by) end
    end
  end
  seen = {}
  for _, f in ipairs(own) do up(f, f) end
  return seen[w]
end
local function whose()   -- the addon's line that made the call (a shared library's own line only when there is no other), or nil
  local lib
  for lv = 4, 24 do
    local i = debug.getinfo(lv, "Sl"); if not i then break end
    local s = i.source or ""
    if s:find("/AddOns/", 1, true) then
      s = s:gsub("^@?.-/AddOns/", "") .. ":" .. (i.currentline or 0)
      if not s:find("/Libs/", 1, true) then return s end
      lib = lib or s
    end
  end
  return lib
end
local function name_of(w) return w.__name or w.__by or w.__at or "?" end
local function stop(w, call)
  local at = whose(); if not at then return false end   -- the game's own code may
  local by = GAME.LockedBy(w); if not by then return false end
  GAME.nblocked = GAME.nblocked + 1
  local k = at .. " " .. call
  if not GAME.blocked[k] then
    GAME.blocked[k] = { at = at, call = call, frame = name_of(w), by = by ~= w and name_of(by) or nil, event = GAME.firing, n = 0 }
  end
  GAME.blocked[k].n = GAME.blocked[k].n + 1
  return true
end
for n in LOCKS:gmatch("%S+") do
  local f = M[n]
  M[n] = function(self, ...)
    if own[1] and GAME.G.InCombatLockdown() == true and stop(self, n) then return end
    if f then return f(self, ...) end
  end
end
-- ---------- a wrong kind of value in a call of the game's own ----------
-- The game stops the call with "bad argument #5 to 'SetText'": a Lua error instead of the tip. jj Guide 0.3.166 gave a tooltip
-- true where its alpha belongs: SetText is text, r, g, b, alpha, wrap; AddLine is text, r, g, b, wrap (Jun's log, 24 Dec).
-- First and last place that takes a number. Nothing there is fine, and so is what the stand-in itself doesn't know.
local NUMBERS = { AddLine = { 2, 4 }, AddDoubleLine = { 3, 8 }, SetTextColor = { 1, 4 }, SetVertexColor = { 1, 4 }, SetColorTexture = { 1, 4 },
  SetShadowColor = { 1, 4 }, SetShadowOffset = { 1, 2 }, SetAlpha = { 1, 1 }, SetWidth = { 1, 1 }, SetHeight = { 1, 1 }, SetSize = { 1, 2 },
  SetScale = { 1, 1 }, SetFrameLevel = { 1, 1 }, SetMinMaxValues = { 1, 2 }, SetValue = { 1, 1 } }
local ORDER = { SetText = "text, r, g, b, alpha, wrap", AddLine = "text, r, g, b, wrap", AddDoubleLine = "left, right, r, g, b, r, g, b" }
local function numbers(call, from, to, ...)
  for i = from, math.min(to, select("#", ...)) do
    local v = select(i, ...)
    local k = type(v)
    if v ~= nil and k ~= "number" and not (k == "string" and tonumber(v)) and v ~= GAME.Part and not GAME.IsStub(v) then
      error(("bad argument #%d to '%s' (a number belongs there, this is %s%s)"):format(i, call, k == "boolean" and tostring(v) or "a " .. k,
        ORDER[call] and "; the order is " .. ORDER[call] or ""), 3)
    end
  end
end
for n, a in pairs(NUMBERS) do
  local f = M[n]
  M[n] = function(self, ...)
    numbers(n, a[1], a[2], ...)
    if f then return f(self, ...) end
  end
end
-- how often a picture may repeat: the game refuses a number too large ("TexCoord out of range": jj Map 0.2.88 zoomed in far laid its
-- 8 px strokes over the whole continent, Jun's save 24 Dec). Its limit stands nowhere; ours is a 4K screen full of such strokes (480) and some.
local REPEATS = 600
function M:SetTexCoord(...)
  numbers("SetTexCoord", 1, 8, ...)
  for i = 1, math.min(8, select("#", ...)) do
    local v = tonumber((select(i, ...)))
    if v and not (v >= -REPEATS and v <= REPEATS) then error("Texture:SetTexCoord(): TexCoord out of range (" .. tostring(v) .. ")", 2) end
  end
end
do
  local f = M.SetText
  function M:SetText(...)
    if self.__kind == "GameTooltip" then numbers("SetText", 2, 5, ...) end
    return f(self, ...)
  end
end
function M:IsProtected() return GAME.LockedBy(self) ~= nil, self.__lock == true end
-- one level only: its own keys are no-op methods, so a walk like "while f.Parent do f = f.Parent end" still ends
local partMT = { __index = function(_, k) if type(k) == "string" and k:sub(1, 2) == "__" then return nil end; return function() return nil end end,
  __call = function() return nil end }
local part = setmetatable({}, partMT)
GAME.Part = part
widgetMT = { __index = function(t, k)
  local m = M[k]; if m then return m end
  -- an unknown capitalised key is a method the stand-in lacks or a template part (t.Icon, page.SchematicForm): a stub
  -- that is both (callable, returns nil; its methods do nothing)
  if type(k) == "string" and k:match("^[A-Z]") then return part end
  return nil
end }
GAME.frames = frames
-- ---------- running a script, timed ----------
-- (where the time goes: the three innermost lines of Lua, taken each 10000 steps. Not jit.profile: started and stopped around every
-- run, the LuaJIT in lupa 2.9 crashes now and then, because a timer signal that comes while it stops finds its state gone, 23 Dec)
local function here()
  local k, n, lv = "", 0, 3
  while n < 3 do
    local i = debug.getinfo(lv, "Sl"); if not i then break end
    if i.currentline > 0 and i.source:find("/AddOns/", 1, true) then k = k .. i.source:gsub("^@", "") .. ":" .. i.currentline .. ";"; n = n + 1 end
    lv = lv + 1
  end
  return k
end
GAME.abortS, GAME.worldBudget = 3, 50
function GAME.Run(what, f, ...)
  local samples, world = nil, GAME.phase ~= nil
  if world then
    samples = {}   -- in the world pass: where the time goes
  end
  -- a run that never ends must not hang the gate: stop it (3 s in the world, 10 s at login; the game would be frozen)
  local tA, lim = clock(), world and GAME.abortS or 10
  debug.sethook(function()
    if samples then local k = here(); samples[k] = (samples[k] or 0) + 1 end
    if clock() - tA > lim then debug.sethook(); error("gate-abort: still running after " .. lim .. " s") end
  end, "", 10000)
  local t0, r0 = clock(), GAME.readMs or 0
  local ok, err = xpcall(f, debug.traceback, ...)
  local ms = (clock() - t0) * 1000
  debug.sethook()
  local r = { what = what, ms = ms, read = (GAME.readMs or 0) - r0, phase = GAME.phase, addon = GAME.current }   -- (read: folders read on demand in it, lod.py)
  if samples and ms > GAME.worldBudget then
    local top = {}
    for k, n in pairs(samples) do top[#top + 1] = { k, n } end
    table.sort(top, function(a, b) return a[2] > b[2] end)
    local w = {}
    for i = 1, math.min(3, #top) do w[i] = top[i][1]:gsub("^[^;]*/AddOns/", ""):gsub(";[^;]*/AddOns/", " < "):gsub(";$", "") end
    r.where = table.concat(w, " | ")
  end
  if not ok and tostring(err):find("gate-abort:", 1, true) then r.aborted = true; GAME.lastAbort = true; ok = true end
  GAME.runs[#GAME.runs + 1] = r
  if not ok then GAME.errors[#GAME.errors + 1] = { what = what, err = tostring(err) } end
  return ok
end
local fire
function GAME.Fire(e, ...)
  -- (the lock begins after the last PLAYER_REGEN_DISABLED handler, so they may still tidy up, and ends before PLAYER_REGEN_ENABLED)
  if e == "PLAYER_LOGIN" then GAME.loggedIn = true end
  if e == "PLAYER_REGEN_ENABLED" then GAME.fight, GAME.fighting = nil, nil elseif e == "PLAYER_REGEN_DISABLED" then GAME.fighting = true end
  local was = GAME.firing; GAME.firing = e
  if byEvent[e] then fire(e, ...) end
  GAME.firing = was
  if e == "PLAYER_REGEN_DISABLED" then GAME.fight = true end
end
function fire(e, ...)
  local set = byEvent[e]
  local list, first = {}, {}
  for fr in pairs(set) do list[#list + 1] = fr end
  table.sort(list, function(a, b) return set[a] < set[b] end)
  if GAME.lastFirst then   -- the addons the other way round, each one's own frames still in their order (together.py)
    local n = {}
    for i, fr in ipairs(list) do local a = fr.__addon or "?"; first[a] = first[a] or i; n[fr] = i end
    table.sort(list, function(a, b)
      local x, y = first[a.__addon or "?"], first[b.__addon or "?"]
      if x ~= y then return x > y end
      return n[a] < n[b]
    end)
  end
  for _, fr in ipairs(list) do
    local h = fr.__scripts.OnEvent
    if h then GAME.current = fr.__addon; GAME.Run(e, h, fr, e, ...) end
  end
end
local timers = {}
function GAME.Timers(seconds)
  local stop = now + seconds
  while now < stop do
    now = now + (GAME.tick or 0.1)   -- (tick: how long a frame is; ten a second is enough for most checks)
    local due = {}
    for i = #timers, 1, -1 do local t = timers[i]; if t.at <= now then table.remove(timers, i); due[#due + 1] = t end end
    for _, t in ipairs(due) do
      if not t.cancelled then
        GAME.current = t.addon or GAME.current
        GAME.Run("timer", t.f, t.h)
        if t.rep and (t.left == nil or t.left > 1) and not t.cancelled then
          t.at = now + t.rep; if t.left then t.left = t.left - 1 end; timers[#timers + 1] = t
        end
      end
    end
    local ups = {}
    for fr, f in pairs(onUpdate) do if fr.__shown and fr.__scripts.OnUpdate == f then ups[#ups + 1] = { fr, f } end end
    table.sort(ups, function(a, b) return a[1].__n < b[1].__n end)
    for _, u in ipairs(ups) do GAME.current = u[1].__addon; GAME.Run("OnUpdate", u[2], u[1], GAME.tick or 0.1) end
    local pend = {}
    for _, t in ipairs(timers) do if not t.cancelled then pend[t.addon or "?"] = (pend[t.addon or "?"] or 0) + 1 end end
    for a, n in pairs(pend) do local c = GAME.count[a]; if not c then c = {}; GAME.count[a] = c end; if n > (c.Timer or 0) then c.Timer = n end end
  end
end
-- ---------- the game's API: what addons call at load and login ----------
local G = {}
GAME.G = G
G.GetTime = function() return now end
GAME.day = 0   -- (logout.py: a later session's clock starts later)
G.GetServerTime = function() return 1796480000 + GAME.day + math.floor(now) end
G.time = function(t) if t then return os.time(t) end return 1796480000 + GAME.day + math.floor(now) end
G.date = function(f, t) return os.date(f, t or G.time()) end
G.debugprofilestop = function() return clock() * 1000 end
G.debugprofilestart = function() end
G.GetTimePreciseSec = function() return clock() end
G.GetFramerate = function() return 60 end
-- (a timer is of the addon whose file its function is in, not of whoever's work it was set in: jj Guide sets one while jj Travel answers it,
-- and its 14 ms were put down to Travel, 26 Dec)
local function whose(f) return type(f) == "function" and debug.getinfo(f, "S").source:match("/AddOns/([^/]+)/") or GAME.current end
G.C_Timer = {
  After = function(s, f) timers[#timers + 1] = { at = now + (tonumber(s) or 0), f = f, addon = whose(f) } end,
  NewTimer = function(s, f) local h = { Cancel = function(self) self.t.cancelled = true end, IsCancelled = function(self) return self.t.cancelled end }
    h.t = { at = now + (tonumber(s) or 0), f = f, h = h, addon = whose(f) }; timers[#timers + 1] = h.t; return h end,
  NewTicker = function(s, f, n) local h = { Cancel = function(self) self.t.cancelled = true end, IsCancelled = function(self) return self.t.cancelled end }
    h.t = { at = now + (tonumber(s) or 0), f = f, h = h, rep = tonumber(s) or 0.1, left = n, addon = whose(f) }; timers[#timers + 1] = h.t; return h end,
}
G.CreateFrame = function(kind, name, parent, template)
  local w = NewWidget(kind or "Frame", name, parent)
  if name then G[name] = w end
  if template then GAME.Lock(w, template) end
  return w
end
G.UIParent = NewWidget("Frame", "UIParent"); G.UIParent.__w, G.UIParent.__h = 1920, 1080
G.WorldFrame = NewWidget("Frame", "WorldFrame")
G.Minimap = NewWidget("Minimap", "Minimap")
GAME.mmZoom = 0   -- (its zoom: a number in the game; jj Travel compares it)
G.Minimap.GetZoom = function() return GAME.mmZoom end
G.Minimap.SetZoom = function(_, z) GAME.mmZoom = tonumber(z) or 0 end
G.Minimap.GetZoomLevels = function() return 6 end
G.WorldMapFrame = NewWidget("Frame", "WorldMapFrame"); G.WorldMapFrame.__shown = false
G.WorldMapFrame.ScrollContainer = NewWidget("ScrollFrame", nil, G.WorldMapFrame)
G.WorldMapFrame.ScrollContainer.Child = NewWidget("Frame", nil, G.WorldMapFrame.ScrollContainer)
G.WorldMapFrame.AddCanvasClickHandler = function() end
G.WorldMapFrame.AddDataProvider = function() end
G.WorldMapFrame.pinPools = {}
G.GameTooltip = NewWidget("GameTooltip", "GameTooltip"); G.GameTooltip.__shown = false
G.GameTooltip_Hide = function() G.GameTooltip:Hide() end
G.GameTooltip_SetDefaultAnchor = function(t, o) end
G.ItemRefTooltip = NewWidget("GameTooltip", "ItemRefTooltip")
G.DEFAULT_CHAT_FRAME = NewWidget("MessageFrame", "ChatFrame1"); G.ChatFrame1 = G.DEFAULT_CHAT_FRAME
G.DEFAULT_CHAT_FRAME.AddMessage = function() end
for _, n in ipairs({ "QuestFrame", "GossipFrame", "MerchantFrame", "TaxiFrame", "MailFrame", "SettingsPanel", "ObjectiveTrackerFrame",
  "CharacterFrame", "ClassTrainerFrame", "SpellBookFrame", "QuestInfoFrame", "QuestInfoRewardsFrame", "MinimapCluster", "PlayerFrame",
  "TargetFrame", "QuestMapFrame", "FlightMapFrame", "AuctionHouseFrame", "StaticPopup1", "MainMenuBar", "ContainerFrameCombinedBags" }) do
  G[n] = NewWidget("Frame", n); G[n].__shown = false
end
G.print = function(...) end
G.geterrorhandler = function() return function(e) GAME.errors[#GAME.errors + 1] = { what = "errorhandler", err = tostring(e) } end end
G.seterrorhandler = function() end
G.hooksecurefunc = function(a, b, c)
  local t, k, f = a, b, c
  if type(a) == "string" then t, k, f = G, a, b end
  local o = t[k]
  if type(o) == "function" then t[k] = function(...) local r = { o(...) }; f(...); return unpack(r) end end
end
G.issecurevariable = function() return true end
G.InCombatLockdown = function() return GAME.fight == true end
G.IsLoggedIn = function() return GAME.loggedIn == true end
G.GetLocale = function() return "enUS" end
G.GetRealmName = function() return "Stand-in" end
G.GetNormalizedRealmName = G.GetRealmName
G.GetCurrentRegion = function() return 1 end
G.GetCurrentRegionName = function() return "US" end
G.GetBuildInfo = function() return "1.60.1", "70425", "Dec 1 2026", 16001 end
G.GetCVar = function() return "0" end
G.GetCVarBool = function() return false end
G.SetCVar = function() end
G.UnitName = function(u) if u == "player" then return GAME.charName or "Tester", nil end return nil end
G.UnitClass = function(u) return "Warlock", "WARLOCK", 9 end
G.UnitRace = function(u) return "Orc", "Orc", 2 end
G.UnitFactionGroup = function(u) return "Horde", "Horde" end
G.UnitLevel = function(u) return GAME.level end
G.UnitSex = function() return 2 end
G.UnitGUID = function(u) if u == "player" then return "Player-1-00000001" end return nil end
G.UnitExists = function(u) return u == "player" end
G.UnitIsDead = function() return false end
G.UnitIsDeadOrGhost = function() return false end
G.UnitIsGhost = function() return false end
G.UnitOnTaxi = function() return false end
G.UnitAffectingCombat = function() return GAME.fighting == true end
G.UnitXP = function() return 1000 end
G.UnitXPMax = function() return 50000 end
G.UnitHealth = function() return 1000 end
G.UnitHealthMax = function() return 1000 end
G.UnitPower = function() return 1000 end
G.UnitPowerMax = function() return 1000 end
-- where the player stands: GAME.Spot() moves them (the in-world pass walks real places, Jun 5 Dec freezes)
-- login happens at Razor Hill (Durotar), not one of the in-world places
GAME.spot = { name = "Razor Hill", zone = "Durotar", map = 1411, x = 0.521, y = 0.434, wx = -4.2, wy = -4752.1, inst = 1 }
function GAME.Spot(sp) GAME.spot = sp end
function GAME.Walk(yd)   -- a few yards each tick, the way a player runs around a camp
  local sp = GAME.spot
  sp.wx = sp.wx + yd; sp.wy = sp.wy + yd * 0.5; sp.x = sp.x + yd / 3000; sp.y = sp.y + yd / 6000
end
local function vec(x, y) return { x = x, y = y, GetXY = function(s) return s.x, s.y end } end
G.UnitPosition = function(u) if u == "player" then local sp = GAME.spot; return sp.wx, sp.wy, 0, sp.inst end return nil end
G.UnitInParty = function() return false end
G.UnitInRaid = function() return nil end
G.IsInGroup = function() return false end
G.IsInRaid = function() return false end
G.IsInInstance = function() return false, "none" end
G.GetInstanceInfo = function() local i = GAME.spot.inst; return i == 1 and "Kalimdor" or "Eastern Kingdoms", "none", 0, "", 0, 0, false, i end
G.GetZoneText = function() return GAME.spot.zone end
G.GetRealZoneText = G.GetZoneText
G.GetSubZoneText = function() return GAME.spot.name end
G.GetMinimapZoneText = function() return GAME.spot.name end
G.GetMoney = function() return 123456 end
G.GetPlayerFacing = function() return 1.0 end
G.IsShiftKeyDown = function() return false end
G.IsControlKeyDown = function() return false end
G.IsAltKeyDown = function() return false end
G.IsModifierKeyDown = function() return false end
G.GetCursorPosition = function() return 960, 540 end
G.GetScreenWidth = function() return 1920 end
G.GetScreenHeight = function() return 1080 end
-- names WoW Forever does not have (moved into C_ tables): stay nil, never a stand-in
local ABSENT = { GetNumQuestLogEntries = true, GetNumAddOns = true, IsAddOnLoaded = true, GetSpellBookItemInfo = true, GetItemInfo = true }
G.GetNumQuestLogEntries = nil
G.GetNumAddOns = nil
G.C_AddOns = {
  IsAddOnLoaded = function(n) return GAME.loaded[n] == true, GAME.loaded[n] == true end,
  GetAddOnMetadata = function(n, k) return GAME.meta[n] and GAME.meta[n][k] or nil end,
  GetNumAddOns = function() return 0 end, LoadAddOn = function() return false end,
  GetAddOnEnableState = function() return 0 end, DoesAddOnExist = function(n) return GAME.loaded[n] ~= nil end,
}
G.IsAddOnLoaded = nil
G.C_Map = {
  GetBestMapForUnit = function() return GAME.spot.map end,
  GetPlayerMapPosition = function() return vec(GAME.spot.x, GAME.spot.y) end,
  GetMapInfo = function(id) return { mapID = id, name = "Map " .. tostring(id), mapType = 3, parentMapID = 1415 } end,
  GetWorldPosFromMapPos = function(id, p) return GAME.spot.inst, vec(GAME.spot.wx, GAME.spot.wy) end,
  GetMapPosFromWorldPos = function(c, v, id) return id or GAME.spot.map, vec(GAME.spot.x, GAME.spot.y) end,
  -- (the game's own map pin: it shows on the map and the minimap, so a press that sets it changed what you see)
  GetUserWaypoint = function() return GAME.waypoint end, HasUserWaypoint = function() return GAME.waypoint ~= nil end,
  SetUserWaypoint = function(p) GAME.waypoint = p end, ClearUserWaypoint = function() GAME.waypoint = nil end,
  GetMapChildrenInfo = function() return {} end, GetMapGroupID = function() return nil end,
  GetMapRectOnMap = function() return 0, 1, 0, 1 end, GetAreaInfo = function() return "Area" end,
  CanSetUserWaypointOnMap = function() return true end,
}
G.CreateVector2D = function(x, y) return { x = x, y = y, GetXY = function(s) return s.x, s.y end } end
G.UiMapPoint = { CreateFromCoordinates = function(m, x, y) return { uiMapID = m, position = G.CreateVector2D(x, y) } end }
-- a level-40 character: about 1,500 quests done (every 3rd id up to 4,500 and every 5th up to 9,000), 20 in the log
local DONE, LOG = {}, {}
for q = 3, 4500, 3 do DONE[#DONE + 1] = q end
for q = 4505, 9000, 15 do DONE[#DONE + 1] = q end
local isDone = {}; for _, q in ipairs(DONE) do isDone[q] = true end
for i = 1, 20 do local q = 4000 + i * 7; LOG[i] = { id = q, title = "Quest " .. q, level = 40, ready = (i % 3 == 0) or nil } end
GAME.level = 40
-- --player: a real character (Gear Snapshot's saved quests: done list, quest log, level, where they stood)
function GAME.SetPlayer(done, log, level)
  for k in pairs(isDone) do isDone[k] = nil end
  for i = #DONE, 1, -1 do DONE[i] = nil end
  for i, q in ipairs(done or {}) do DONE[i] = q; isDone[q] = true end
  for i = #LOG, 1, -1 do LOG[i] = nil end
  for i, r in ipairs(log or {}) do LOG[i] = r end
  if level then GAME.level = level end
end
-- (one look, not a walk through the log: the game answers IsOnQuest at once, and an addon may ask for every quest it knows. The list
-- is made again when the log is another one)
local IDX, idxN, idxA, idxZ = {}, -1, nil, nil
local function logIndex(q)
  local n, i = #LOG, IDX[q]
  if n ~= idxN or LOG[1] ~= idxA or LOG[n] ~= idxZ or i and LOG[i].id ~= q then
    IDX, idxN, idxA, idxZ = {}, n, LOG[1], LOG[n]
    for k = n, 1, -1 do IDX[LOG[k].id] = k end
    i = IDX[q]
  end
  return i
end
G.C_QuestLog = {
  GetNumQuestLogEntries = function() return #LOG, #LOG end,
  GetInfo = function(i) local r = LOG[i]; if not r then return nil end
    return { title = r.title or ("Quest " .. r.id), questID = r.id, level = r.level or GAME.level, isHeader = false,
             isComplete = r.ready and 1 or nil, frequency = 0 } end,
  IsQuestFlaggedCompleted = function(q) return isDone[q] == true end,
  GetAllCompletedQuestIDs = function() local t = {}; for i, q in ipairs(DONE) do t[i] = q end; return t end,
  IsOnQuest = function(q) return logIndex(q) ~= nil end,
  GetLogIndexForQuestID = logIndex,
  GetQuestObjectives = function(q) local i = logIndex(q); local r = i and LOG[i]
    if r and r.obj and #r.obj > 0 then local t = {}
      for j, o in ipairs(r.obj) do t[j] = { text = o.text or "", type = o.type or "monster", finished = o.done and true or false,
        numFulfilled = o.have or (o.done and 1 or 0), numRequired = o.need or 1 } end
      return t end
    return { { text = "Thing slain: 3/10", type = "monster", finished = false, numFulfilled = 3, numRequired = 10 } } end,
  IsComplete = function(q) local i = logIndex(q); return i and LOG[i].ready and true or false end,
  GetTitleForQuestID = function(q) local i = logIndex(q); return i and LOG[i].title or ("Quest " .. tostring(q)) end,
  GetQuestIDForLogIndex = function(i) return LOG[i] and LOG[i].id end,
  ReadyForTurnIn = function(q) local i = logIndex(q); return i and LOG[i].ready and true or false end,
  GetNumQuestWatches = function() return 0 end,
}
G.GetQuestsCompleted = function() local t = {}; for _, q in ipairs(DONE) do t[q] = true end; return t end
G.C_Item = {
  GetItemInfo = function() return nil end, GetItemInfoInstant = function(i) return tonumber(i) end, GetItemCount = function() return 0 end,
  GetItemNameByID = function() return nil end, GetItemIconByID = function() return 134400 end, GetItemQualityByID = function() return 1 end,
  RequestLoadItemDataByID = function() end, DoesItemExistByID = function() return true end, IsItemDataCachedByID = function() return true end,
  GetItemSpell = function() return nil end, GetItemCooldown = function() return 0, 0, 0 end, GetDetailedItemLevelInfo = function() return 1 end,
}
-- calls that want an ItemLocation: a number, link or name there is an error, as in the game (jj Market 0.9.202, Jun's play 25 Dec: BankAway.lua:18)
for n in ("@LOCATION_CALLS@"):gmatch("%w+") do
  G.C_Item[n] = function(at) if type(at) == "number" or type(at) == "string" then error("bad argument #1 to '" .. n .. "' (Usage: C_Item." .. n .. "(itemLocation))", 2) end end
end
G.C_Container = {
  GetContainerNumSlots = function(b) return b == 0 and 16 or 0 end, GetContainerItemInfo = function() return nil end,
  GetContainerItemLink = function() return nil end, GetContainerItemID = function() return nil end,
  GetContainerNumFreeSlots = function() return 0, 0 end,
}
G.C_Spell = { GetSpellInfo = function() return nil end, GetSpellName = function() return nil end, GetSpellTexture = function() return 136243 end,
  GetSpellCooldown = function() return { startTime = 0, duration = 0, isEnabled = true } end, IsSpellUsable = function() return false end }
-- IsSpellKnown / IsPlayerSpell are deprecated-only on Forever (nil with the fallback cvar off): the current call
G.C_SpellBook = setmetatable({ IsSpellKnown = function() return false end, IsSpellInSpellBook = function() return false end },
  { __index = function(t, k) local s = Stub("C_SpellBook." .. k); rawset(t, k, s); return s end })
G.GetSpellBookItemInfo = nil
G.C_TaxiMap = { GetAllTaxiNodes = function() return {} end, GetTaxiNodesForMap = function() return {} end }
G.NumTaxiNodes = function() return 0 end
G.GetNumSkillLines = function() return 0 end
G.GetSkillLineInfo = function() return nil end
G.GetProfessions = function() return nil end
G.GetInventoryItemLink = function() return nil end
G.GetInventoryItemID = function() return nil end
G.GetInventorySlotInfo = function(n) return 1, "" end
G.GetBindLocation = function() return "Orgrimmar" end
G.GetNumQuestChoices = function() return 0 end
G.GetNumQuestRewards = function() return 0 end
G.GetBindingKey = function() return nil end
G.GetCurrentBindingSet = function() return 1 end
G.GetBindingText = function(k) return k end
G.SaveBindings = function() end
G.C_Reputation = { GetNumFactions = function() return 0 end, GetFactionDataByIndex = function() return nil end, GetFactionDataByID = function() return nil end }
G.GetNumFactions = function() return 0 end
-- what a press can change that a player sees with no frame of the addon's (Map 0.2.68 22 Dec: the game's own map pin
-- above): a red line at the top of the screen, the quest tracker, the tracked-quest arrow, the world map's zone.
-- together.py's GAME.Look() counts GAME.seen, so a press that only changes one of these is not a dead button.
GAME.seen = { notices = 0, watch = {}, superQ = 0, superWp = false, mapID = nil }
local SN = GAME.seen
G.C_SuperTrack = {
  SetSuperTrackedUserWaypoint = function(on) SN.superWp = on and true or false end,
  IsSuperTrackingUserWaypoint = function() return SN.superWp end,
  SetSuperTrackedQuestID = function(q) SN.superQ = tonumber(q) or 0 end,
  GetSuperTrackedQuestID = function() return SN.superQ end,
}
G.UIErrorsFrame = NewWidget("MessageFrame", "UIErrorsFrame")
G.UIErrorsFrame.AddMessage = function() SN.notices = SN.notices + 1 end
G.UIErrorsFrame.AddExternalErrorMessage = function() SN.notices = SN.notices + 1 end
G.UIErrorsFrame.Clear = function() end
G.C_QuestLog.AddQuestWatch = function(q) SN.watch[tonumber(q) or q] = true; return true end
G.C_QuestLog.RemoveQuestWatch = function(q) SN.watch[tonumber(q) or q] = nil; return true end
G.C_QuestLog.GetQuestWatchType = function(q) return SN.watch[tonumber(q) or q] and 0 or nil end
G.C_QuestLog.GetNumQuestWatches = function() local n = 0; for _ in pairs(SN.watch) do n = n + 1 end; return n end
G.WorldMapFrame.SetMapID = function(_, id) SN.mapID = id end
G.WorldMapFrame.GetMapID = function() return SN.mapID or 1411 end
G.C_TooltipInfo = {}
G.TooltipDataProcessor = { AddTooltipPostCall = function() end, AddLinePostCall = function() end }
G.Enum = setmetatable({ TooltipDataType = { Item = 0, Spell = 1, Unit = 2 }, ItemQuality = { Poor = 0, Common = 1, Uncommon = 2, Rare = 3, Epic = 4 } },
  { __index = function(t, k) local s = setmetatable({}, { __index = function() return 0 end }); rawset(t, k, s); return s end })
G.CreateFont = function(n) local f = NewWidget("Font", n); if n then G[n] = f end; return f end
G.CreateColor = function(r, g, b, a) return { r = r, g = g, b = b, a = a, GetRGB = function(s) return s.r, s.g, s.b end, GetRGBA = function(s) return s.r, s.g, s.b, s.a end,
  WrapTextInColorCode = function(s, t) return t end, GenerateHexColor = function() return "ffffffff" end } end
G.Mixin = function(o, ...) for i = 1, select("#", ...) do for k, v in pairs((select(i, ...))) do o[k] = v end end return o end
G.CreateFromMixins = function(...) return G.Mixin({}, ...) end
G.CopyTable = function(t) local c = {}; for k, v in pairs(t) do c[k] = type(v) == "table" and G.CopyTable(v) or v end; return c end
G.wipe = function(t) for k in pairs(t) do t[k] = nil end return t end
G.table = setmetatable({ wipe = G.wipe }, { __index = table })
G.tinsert, G.tremove, G.tContains = table.insert, table.remove, function(t, v) for _, x in pairs(t) do if x == v then return true end end return false end
G.strsplit = function(d, s, n)
  local out, pat = {}, "([^" .. d:gsub("%p", "%%%0") .. "]*)"
  for piece in (s .. d):gmatch(pat .. d:gsub("%p", "%%%0")) do out[#out + 1] = piece end
  return unpack(out)
end
G.strtrim = function(s) return (s:gsub("^%s+", ""):gsub("%s+$", "")) end
G.strjoin = function(d, ...) return table.concat({ ... }, d) end
G.strlower, G.strupper, G.strlen, G.strsub, G.strfind, G.strmatch, G.gsub, G.format, G.strrep, G.strbyte, G.strchar =
  string.lower, string.upper, string.len, string.sub, string.find, string.match, string.gsub, string.format, string.rep, string.byte, string.char
G.gmatch = string.gmatch
G.floor, G.ceil, G.abs, G.min, G.max, G.sqrt, G.random, G.mod = math.floor, math.ceil, math.abs, math.min, math.max, math.sqrt, math.random, math.fmod
G.bit = bit
G.SlashCmdList = {}
G.UISpecialFrames = {}
G.StaticPopupDialogs = {}
G.NUM_BAG_SLOTS = 4
G.NUM_TOTAL_EQUIPPED_BAG_SLOTS = 5
G.NUM_REAGENTBAG_SLOTS = 1
G.NUM_BANKBAGSLOTS = 7
G.MAX_PLAYER_LEVEL = 60
G.MERCHANT_ITEMS_PER_PAGE = 10
G.RAID_CLASS_COLORS = setmetatable({}, { __index = function() return { r = 1, g = 1, b = 1, colorStr = "ffffffff" } end })
G.ITEM_QUALITY_COLORS = setmetatable({}, { __index = function() return { r = 1, g = 1, b = 1, hex = "|cffffffff" } end })
G.canaccessvalue = function() return true end
G.issecretvalue = function() return false end
G.securecallfunction = function(f, ...) return f(...) end
G.GetAddOnMemoryUsage = function() return 0 end
G.UpdateAddOnMemoryUsage = function() end
G.collectgarbage = collectgarbage
G.PlaySound = function() end
G.PlaySoundFile = function() end
G.SOUNDKIT = setmetatable({}, { __index = function() return 0 end })
G.GetCoinTextureString = function(c) return tostring(c) end
G.BreakUpLargeNumbers = function(n) return tostring(n) end
G.ReloadUI = function() end
G.GetQuestID = function() return 0 end
G.GetTitleText = function() return "" end
G.C_GossipInfo = { GetOptions = function() return {} end, GetActiveQuests = function() return {} end, GetAvailableQuests = function() return {} end }
G.C_PlayerInfo = {}
G.C_Seasons = { HasActiveSeason = function() return false end }
G.C_GameRules = { IsGameRuleActive = function() return false end }
G.Settings = { RegisterCanvasLayoutCategory = function(f, n) return { ID = n, GetID = function() return n end } end,
  RegisterAddOnCategory = function() end, OpenToCategory = function() end, RegisterVerticalLayoutCategory = function(n) return { ID = n, GetID = function() return n end } end }
G.MenuUtil = { CreateContextMenu = function() end }
G.BackdropTemplateMixin = {}
G.LE_EXPANSION_LEVEL_CURRENT = 0
G.WOW_PROJECT_ID = 2
G.WOW_PROJECT_CLASSIC = 2
G.WOW_PROJECT_MAINLINE = 1
G.WOW_PROJECT_ID_FOREVER = nil
GAME.loaded, GAME.meta = {}, {}
-- the global table every addon shares: unknown names are stubs
setmetatable(G, { __index = function(t, k)
  if type(k) ~= "string" then return nil end
  local v = _G[k]
  if v ~= nil and (k == "string" or k == "math" or k == "table" or k == "coroutine" or k == "pairs" or k == "ipairs"
    or k == "type" or k == "tostring" or k == "tonumber" or k == "select" or k == "next" or k == "unpack" or k == "rawget"
    or k == "rawset" or k == "rawequal" or k == "setmetatable" or k == "getmetatable" or k == "pcall" or k == "xpcall"
    or k == "error" or k == "assert" or k == "loadstring" or k == "debug" or k == "bit" or k == "os" and false) then return v end
  if k == "_G" then return t end
  -- a game API the stand-in lacks: a stub (callable, returns nil). Any other name (an addon's global, its saved
  -- variables, another addon's API table) is nil, as in the game when that addon isn't there.
  -- ALL_CAPS names are the game's GlobalStrings ("ERR_AUCTION_SOLD_S"): a string, as in the game
  -- except counts and limits (NUM_TOTAL_EQUIPPED_BAG_SLOTS, MAX_PLAYER_LEVEL): numbers
  -- only there with cvar loadDeprecationFallbacks (off by default on Forever): nil, as for most players
  if GAME.DEPRECATED and GAME.DEPRECATED[k] then GAME.missing[k] = (GAME.missing[k] or 0) + 1; return nil end
  if k:match("^NUM_") or k:match("^MAX_") or k:match("_PER_PAGE$") then rawset(t, k, 0); return 0 end
  if k:match("^%u[%u%d]*_[%u%d_]+$") then rawset(t, k, k); return k end
  -- counts ("GetNumX", "GetMerchantNumItems"): 0, as with nothing open
  if ABSENT[k] then GAME.missing[k] = (GAME.missing[k] or 0) + 1; return nil end
  if k:match("^GetNum%u") or k:match("^Get%w+Num%u") then local f = function() return 0, 0 end; rawset(t, k, f); return f end
  if k:match("^C_%u") or k:match("^Enum") or k:match("^Get%u") or k:match("^Is%u")
    or k:match("^Unit%u") or k:match("^Has%u") or k:match("^Can%u") or k:match("^Num%u") then
    local s = Stub(k)
    rawset(t, k, s)
    return s
  end
  GAME.missing[k] = (GAME.missing[k] or 0) + 1
  return nil
end })
-- per-addon environment: reads the shared table, records who writes which global
GAME.writers = {}
function GAME.Env(addon)
  return setmetatable({}, {
    __index = G,
    __newindex = function(_, k, v)
      local w = GAME.writers[k]
      if not w then w = {}; GAME.writers[k] = w end
      w[addon] = true
      rawset(G, k, v)
    end,
  })
end
return GAME
'''.replace('@LOCATION_CALLS@', ' '.join(n for n, at in APN.load().get('C_Item', {}).items() if at))


def run(addon_dir, rep, svs=(), budget_ms=None, others=(), char=None, player=None, mem_only=False):
    """Load one addon (plus `others` loaded before it) in the stand-in; add findings to `rep`. Returns its memory
    {'files_kb': its files + saved variables, 'login_kb': and after login + 5 s of timers (30 with mem_only)} (KB, after a full collect,
    over what the stand-in and `others`' files held before it). With `others`, login_kb has their login work in it
    too: memory_check runs it alone. mem_only: stop after login (no in-world walk, no checks)."""
    try:
        import lupa.luajit21 as L
    except ImportError:
        try:
            import lupa as L  # noqa
        except ImportError:
            rep.warn('load test skipped: pip install lupa')
            return
    budget = budget_ms or DEFAULT_BUDGET_MS
    lua = L.LuaRuntime(unpack_returned_tuples=True)
    lua.execute('if jit then jit.off() end')   # the game's Lua is an interpreter (and the stop-after-N-s hook needs it)
    game = lua.execute(GAME)
    dep = os.path.join(HERE, 'deprecated_globals.txt')
    if os.path.exists(dep):
        game.DEPRECATED = lua.table_from({ln.strip(): True for ln in open(dep) if ln.strip() and not ln.startswith('#')})
        # nothing the stand-in defines may stand in for one of them (Forever's default: the fallback cvar is off)
        lua.eval('function(G, D) for k in pairs(D) do rawset(G, k, nil) end end')(game.G, game.DEPRECATED)
    import clicks
    clicks.build(lua, game)   # the game's windows our addons dock to, with their real buttons
    import anchors
    anchors.build(lua, game)
    import saveddata
    saveddata.build(lua, game)
    if char:
        game.charName = char
    G = game.G
    if player:
        set_player(lua, game, player, rep)
    import lod
    addons, demand = lod.split(list(others) + [addon_dir])
    lod.serve(lua, game, demand)
    name = os.path.basename(os.path.normpath(addon_dir))
    load_chunk = lua.eval('''function(game, src, chunkname, addon, ns)
      local t00 = os.clock()
      local f, err = loadstring(src, "@" .. chunkname)
      if not f then return false, err end
      local cms = (os.clock() - t00) * 1000
      setfenv(f, game.Env(addon))
      game.current = addon
      local t0 = os.clock()
      local ok, e = xpcall(function() return f(addon, ns) end, debug.traceback)
      local ms = (os.clock() - t0) * 1000 + cms
      game.runs[#game.runs + 1] = { what = "load " .. chunkname, ms = ms }
      if not ok then return false, e end
      return true, ""
    end''')
    if mem_only:
        # (a counted stopwatch: with the real one a busy machine took the reading in the middle of jj Travel's work after login, 50 MB one time, 42 the
        # next, 26 Dec. The same at every run)
        lua.eval('function(G) local ms = 0; local function t() ms = ms + 0.01; return ms end; G.debugprofilestop = t; G.GetTimePreciseSec = function() return t() / 1000 end end')(game.G)
    total_load, svnames = 0.0, []
    memc = lua.eval('function() collectgarbage("collect"); collectgarbage("collect"); return collectgarbage("count") end')
    mem = {}
    for d in addons:
        if d == addon_dir: mem['before'] = memc()
        an = os.path.basename(os.path.normpath(d))
        files, meta = FP.toc_files(d, next(os.path.join(d, f) for f in os.listdir(d) if f.lower() == an.lower() + '.toc'))
        game.meta[an] = lua.table_from({'Version': meta.get('Version', ''), 'Title': meta.get('Title', an)})
        if an == name:
            svnames = meta['SavedVariables'] + meta['SavedVariablesPerCharacter']
        ns = lua.table()
        for p in files:
            if not p.lower().endswith('.lua'):
                continue
            rel = an + '/' + os.path.relpath(p, d).replace('\\', '/')
            t0 = time.time()
            ok, err = load_chunk(game, FP.read(p), 'Interface/AddOns/' + rel, an, ns)
            total_load += time.time() - t0
            if not ok:
                (rep.err if an == name else rep.note)(f'load: {rel}: {first_line(err)}')
        game.loaded[an] = True
    # SavedVariables come back after the files load, before ADDON_LOADED (as in the game)
    for sv in svs:
        src = FP.read(sv)
        ok = lua.eval('function(game, src) local f = loadstring(src); if not f then return false end; '
                      'setfenv(f, game.Env("SavedVariables")); return (pcall(f)) end')(game, src)
        if not ok:
            rep.warn(f'could not read saved variables {sv}')
    mem['files_kb'] = round(memc() - mem['before'])
    nrun0 = len(game.runs)
    for d in addons:
        game.Fire('ADDON_LOADED', os.path.basename(os.path.normpath(d)))
    game.loggedIn = True
    game.Fire('PLAYER_LOGIN')
    game.Fire('PLAYER_ENTERING_WORLD', True, False)
    for e in ('QUEST_LOG_UPDATE', 'BAG_UPDATE_DELAYED', 'ZONE_CHANGED_NEW_AREA', 'UPDATE_FACTION', 'PLAYER_TARGET_CHANGED'):
        game.Fire(e)
    game.Timers(5)
    if mem_only:   # (what an addon does a few ms per frame after login is done by then)
        game.Timers(25)
    mem['login_kb'] = round(memc() - mem['before'])
    out = {'files_kb': mem['files_kb'], 'login_kb': mem['login_kb']}
    if mem_only:
        return out
    nworld = len(game.runs)
    game.AnchorLint(name)   # the layout after login
    saveddata.base(lua, game, svnames)
    world(lua, game)
    srcs = [FP.read(os.path.join(r, f)) for r, _, fs in os.walk(addon_dir) for f in fs if f.lower().endswith('.lua')]
    clicks.run(lua, game, name, rep, srcs)
    anchors.run(lua, game, name, rep, addon_dir)
    saveddata.run(lua, game, name, rep, svnames, srcs)
    # errors
    stub_gap = re.compile(r"attempt to (perform arithmetic|compare|concatenate|index).*(table|stub)|stub:")
    seen = set()
    for i in range(1, len(game.errors) + 1):
        e = game.errors[i]
        err = str(e.err)
        mine = f'AddOns/{name}/' in err.split('\n')[0] or f'AddOns/{name}/' in err
        key = first_line(err)
        if key in seen:
            continue
        seen.add(key)
        if not mine:
            continue
        if stub_gap.search(key):
            rep.note(f'load test ({e.what}): stand-in gap, not checked: {key}')
        else:
            rep.err(f'load test ({e.what}): {key}')
    # folders read on demand (lod.py): one read is one long step, never in a fight
    for r in game.read.values():
        lim = LAND_BUDGET_MS if r['screen'] else READ_BUDGET_MS
        if r['fight']:
            continue   # (one of the errors above)
        if r['ms'] > lim:
            rep.err(f'load test: reading {r["name"]} took {r["ms"]:.0f} ms in one step (budget {lim} ms {"behind a loading screen" if r["screen"] else "while you play"}): make the folder smaller')
        else:
            rep.note(f'load test: read {r["name"]} on demand, {r["ms"]:.0f} ms in one step, {"behind a loading screen" if r["screen"] else "while you play, once a session"}')
    # time
    runs = [game.runs[i] for i in range(1, len(game.runs) + 1)]
    slow = sorted(((r.ms, str(r.what)) for r in runs[nrun0:nworld] if r.ms > budget and r.addon == name), reverse=True)
    for ms, what in slow[:6]:
        rep.err(f'load test: one {what} run took {ms:.0f} ms in the stand-in (budget {budget:.0f} ms): split the work '
                f'(C_Timer.After / coroutine) so the game never stops it as "script ran too long"')
    total = sum(r.ms for r in runs[nrun0:nworld] if r.addon == name)
    if total > budget * 2 and not slow:
        rep.warn(f'load test: the login handlers took {total:.0f} ms together in the stand-in; each is under the budget, '
                 f'but the game may count them as one login frame: spread the work over a few frames')
    loads = sorted(((r.ms, str(r.what)) for r in runs[:nrun0] if f'/{name}/' in str(r.what)), reverse=True)
    file_ms = sum(ms for ms, _ in loads)
    rep.note(f'load test: files {file_ms:.0f} ms (slowest {loads[0][1].split("/")[-1]} {loads[0][0]:.0f} ms), '
             f'login handlers {sum(r.ms for r in runs[nrun0:nworld] if r.addon == name):.0f} ms total, slowest single run '
             f'{max([r.ms for r in runs[nrun0:nworld] if r.addon == name] or [0]):.0f} ms' if loads else 'load test: no Lua files ran')
    # in the world: every handler, timer and OnUpdate at real places
    wslow = {}
    for r in runs[nworld:]:
        # (a folder read on demand can't be split: it has a budget of its own above, the rest of the run keeps this one)
        if r.ms - r.read > WORLD_BUDGET_MS and r.addon == name and r.phase:
            k = (str(r.phase), str(r.what))
            if r.ms > wslow.get(k, (0,))[0]:
                wslow[k] = (r.ms, str(r.where or ''), bool(r.aborted))
    for (ph, what), (ms, where, ab) in sorted(wslow.items(), key=lambda kv: -kv[1][0])[:8]:
        took = f'ran over {ms / 1000:.0f} s (stopped)' if ab else f'took {ms:.0f} ms'
        rep.err(f'in-world test at {ph}: one {what} run {took} (budget {WORLD_BUDGET_MS} ms): the game freezes for that long, '
                f'and long ones stop every addon (Jun 5 Dec, Camp Mojache); spread the work over frames'
                + (f'. Time spent in: {where}' if where else ''))
    wr = [r.ms for r in runs[nworld:] if r.phase and r.addon == name]
    if wr:
        rep.note(f'in-world test: {len(wr)} runs at {len(SPOTS)} places, slowest {max(wr):.0f} ms, total {sum(wr):.0f} ms')
    # WoW Forever's own per-addon caps (Jun's General.log 5 Dec, "LimitedLuaResources: Addon capacity for X changed to N")
    caps = {'Frame': 10000, 'Texture': 40000, 'FontString': 5000, 'Font': 300, 'AnimGroup': 2000, 'Animation': 5000, 'Timer': 500}
    c = game.count[name]
    if c:
        used = {k: int(c[k] or 0) for k in caps}
        for k, cap in caps.items():
            if used[k] > cap * 0.5:
                (rep.err if used[k] > cap * 0.8 else rep.warn)(
                    f'load test: {used[k]} {k} objects after login; WoW Forever allows an addon {cap}')
        rep.note('load test: made ' + ', '.join(f'{v} {k}' for k, v in used.items() if v))
    # globals written by more than one addon at run time
    for k, w in game.writers.items():
        ws = [a for a in w.keys() if a != 'SavedVariables']
        if len(ws) > 1 and name in ws and str(k) not in ('JunhotsKit',):
            rep.err(f'load test: global {k} written by {", ".join(sorted(ws))}')
    return out


MEM_BUDGET = os.path.join(HERE, 'memory_budget.json')
def memory_check(addon_dir, rep, svs=(), player=None, char=None):
    """The addon's memory against its line in memory_budget.json (board 15 Dec, Guide 0.3.138: so it can't creep back
    up unseen). Loaded alone (no `others`), so login_kb is only its own work. An addon with no line: just reported."""
    name = os.path.basename(os.path.normpath(addon_dir))
    try:
        scratch = type(rep)(name)   # (its findings are the load test's, already in rep: only the numbers are wanted here)
        got = run(addon_dir, scratch, svs=svs, player=player, char=char, mem_only=True)
    except Exception as e:   # (a stand-in failure is the load test's to report, not this line's)
        rep.note(f'memory: not measured ({e})'); return None
    if not got: return None
    budget = (json.load(open(MEM_BUDGET)) if os.path.exists(MEM_BUDGET) else {}).get(name)
    msg = f"memory (alone in the stand-in, after a full collect): {got['files_kb'] / 1024:.1f} MB after its files and saved variables, {got['login_kb'] / 1024:.1f} MB after login"
    if not budget:
        rep.note(msg + ' (no budget line in memory_budget.json)'); return got
    over = [f"{k} {got[k] / 1024:.1f} MB > budget {budget[k] / 1024:.1f} MB" for k in ('files_kb', 'login_kb') if k in budget and got[k] > budget[k]]
    if over:
        rep.err(msg + '. Over the budget: ' + '; '.join(over) + '. Find what grew (lt_mem PERFILE/SIZES) or, if it must, raise the line in scripts/addon_gate/memory_budget.json with why')
    else:
        rep.note(msg + f" (budget {budget.get('files_kb', 0) / 1024:.1f} / {budget.get('login_kb', 0) / 1024:.1f} MB)")
    return got


def set_player(lua, game, path, rep):
    """--player: Gear Snapshot's per-character saved file (GearSnapshotDB.quests: done, log, where; .level)."""
    env = lua.eval('function(src) local f = loadstring(src); if not f then return nil end; local e = {}; setfenv(f, e); '
                   'pcall(f); return e end')(FP.read(path))
    db = env and env['GearSnapshotDB']
    q = db and db['quests']
    if not q:
        rep.warn(f'--player {os.path.basename(path)}: no GearSnapshotDB.quests in it; using the stand-in level-40 player')
        return
    game.SetPlayer(q['done'], q['log'], db['level'])
    w = q['where']
    if w and w['wx']:
        game.Spot(lua.table_from({'name': str(w['zone'] or ''), 'zone': str(w['zone'] or ''), 'map': w['map'],
                                  'x': (w['x'] or 50) / 100, 'y': (w['y'] or 50) / 100, 'wx': w['wx'], 'wy': w['wy'],
                                  'inst': w['cont']}))
    n = len(list(q['done'].values())) if q['done'] else 0
    rep.note(f'load test: player from {os.path.basename(path)}: level {db["level"]}, {n} quests done, '
             f'{len(list(q["log"].values())) if q["log"] else 0} in the log' + (f', logged in at {w["zone"]}' if w else ''))


def world(lua, game, fight=False):
    """After login: walk the player through real quest hubs and flight masters, firing what a player triggers there,
    with 3 s of timers/OnUpdate (walking) at each. Runs are tagged with the place for the report.
    fight: attacked on arriving, the fight ends only when all of it is done (fight.py)."""
    game.worldBudget = WORLD_BUDGET_MS
    for sp in SPOTS:
        game.Spot(lua.table_from({k: v for k, v in sp.items() if k != 'fm'}))
        game.phase = sp['name']
        if fight:
            game.Fire('PLAYER_REGEN_DISABLED')
        for ev in WORLD_EVENTS + (FM_EVENTS if sp.get('fm') else []):
            if fight and ev[0].startswith('PLAYER_REGEN'):
                continue
            game.Fire(*ev)
            game.Walk(2)
        for _ in range(6):
            game.Timers(0.5)
            game.Walk(3)
            if game.lastAbort:   # one stopped run at a place is enough: don't wait 3 s per tick
                game.lastAbort = False
                break
        if fight:
            game.Fire('PLAYER_REGEN_ENABLED')
            game.Timers(1)
    game.phase = None


def first_line(err):
    s = str(err).strip().split('\n')[0]
    return re.sub(r'^\S*Interface/AddOns/', '', s)


if __name__ == '__main__':
    import argparse
    sys.path.insert(0, HERE)
    from gate import Report
    ap = argparse.ArgumentParser()
    ap.add_argument('addon')
    ap.add_argument('--sv', action='append', default=[])
    ap.add_argument('--with', dest='others', action='append', default=[], help='addon folders loaded first')
    ap.add_argument('--budget-ms', type=float)
    ap.add_argument('--player', help="Gear Snapshot's per-character saved file: real done quests, log, level")
    ap.add_argument('--char', help='character name the saved variables belong to')
    a = ap.parse_args()
    r = Report(os.path.basename(os.path.normpath(a.addon)))
    run(a.addon, r, a.sv, a.budget_ms, a.others, a.char, a.player)
    print(r.text())
    sys.exit(1 if r.errors else 0)
