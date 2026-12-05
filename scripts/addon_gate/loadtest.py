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
import os, re, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fingerprint as FP  # noqa: E402

DEFAULT_BUDGET_MS = 250   # per single script run (one event handler, one timer, one OnUpdate)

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
GAME.IsStub = function(v) return type(v) == "table" and rawget(v, STUB) ~= nil end
-- ---------- frames ----------
local frames, byEvent, onUpdate = {}, {}, {}
local widgetMT
local function NewWidget(kind, name, parent)
  local w = setmetatable({ __kind = kind, __name = name, __parent = parent, __shown = true, __scripts = {}, __events = {},
    __w = 100, __h = 20, __level = 1, __strata = "MEDIUM", __alpha = 1, __text = "", __children = {}, __attr = {}, __addon = GAME.current }, widgetMT)
  if parent and type(parent) == "table" and rawget(parent, "__children") then table.insert(parent.__children, w) end
  frames[#frames + 1] = w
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
function M:Show() self.__shown = true; local f = self.__scripts.OnShow; if f then GAME.Run("OnShow", f, self) end end
function M:Hide() self.__shown = false; local f = self.__scripts.OnHide; if f then GAME.Run("OnHide", f, self) end end
function M:SetShown(v) if v then self:Show() else self:Hide() end end
function M:IsShown() return self.__shown end
function M:IsVisible() return self.__shown and (not self.__parent or type(self.__parent) ~= "table" or not self.__parent.IsVisible or self.__parent:IsVisible()) end
function M:SetScript(k, f) self.__scripts[k] = f; if k == "OnUpdate" then onUpdate[self] = f end end
function M:GetScript(k) return self.__scripts[k] end
function M:HookScript(k, f) local o = self.__scripts[k]; self.__scripts[k] = o and function(...) o(...); return f(...) end or f end
function M:HasScript(k) return true end
function M:RegisterEvent(e) self.__events[e] = true; byEvent[e] = byEvent[e] or {}; byEvent[e][self] = true; GAME.calls["event:" .. e] = true end
function M:RegisterUnitEvent(e) return M.RegisterEvent(self, e) end
function M:UnregisterEvent(e) self.__events[e] = nil; if byEvent[e] then byEvent[e][self] = nil end end
function M:UnregisterAllEvents() for e in pairs(self.__events) do M.UnregisterEvent(self, e) end end
function M:IsEventRegistered(e) return self.__events[e] == true end
function M:GetWidth() return self.__w end
function M:GetHeight() return self.__h end
function M:GetSize() return self.__w, self.__h end
function M:SetWidth(w) self.__w = tonumber(w) or self.__w end
function M:SetHeight(h) self.__h = tonumber(h) or self.__h end
function M:SetSize(w, h) self.__w = tonumber(w) or self.__w; self.__h = tonumber(h or w) or self.__h end
function M:GetScale() return 1 end
function M:GetEffectiveScale() return 1 end
function M:GetFrameLevel() return self.__level end
function M:SetFrameLevel(l) self.__level = l end
function M:GetFrameStrata() return self.__strata end
function M:SetFrameStrata(s) self.__strata = s end
function M:GetAlpha() return self.__alpha end
function M:SetAlpha(a) self.__alpha = a end
function M:GetEffectiveAlpha() return self.__alpha end
function M:SetText(t) self.__text = t end
function M:GetText() return self.__text end
function M:GetStringWidth() return #(tostring(self.__text or "")) * 6 end
function M:GetStringHeight() return 12 end
function M:GetNumPoints() return 0 end
function M:GetPoint() return "CENTER", nil, "CENTER", 0, 0 end
function M:GetCenter() return 500, 400 end
function M:GetLeft() return 450 end
function M:GetRight() return 550 end
function M:GetTop() return 410 end
function M:GetBottom() return 390 end
function M:GetRect() return 450, 390, 100, 20 end
function M:GetChildren() return unpack(self.__children) end
function M:GetNumChildren() return #self.__children end
function M:GetRegions() return end
function M:GetID() return self.__id or 0 end
function M:SetID(i) self.__id = i end
function M:SetAttribute(k, v) self.__attr[k] = v end
function M:GetAttribute(k) return self.__attr[k] end
function M:IsMouseOver() return false end
function M:IsForbidden() return false end
function M:IsProtected() return false end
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
function M:GetDrawLayer() return "ARTWORK", 0 end
function M:GetBlendMode() return "BLEND" end
function M:GetFontObject() return nil end
function M:GetSpacing() return 0 end
function M:GetJustifyH() return "CENTER" end
function M:GetNumRegions() return 0 end
function M:GetDebugName() return self.__name or "?" end
local function child(kind) return function(self, name) return NewWidget(kind, name, self) end end
M.CreateTexture = child("Texture"); M.CreateFontString = child("FontString"); M.CreateMaskTexture = child("MaskTexture")
M.CreateLine = child("Line"); M.CreateAnimationGroup = child("AnimationGroup"); M.CreateAnimation = child("Animation")
widgetMT = { __index = function(t, k)
  local m = M[k]; if m then return m end
  if type(k) == "string" and k:match("^[A-Z]") then return function() return nil end end
  return nil
end }
GAME.frames = frames
-- ---------- running a script, timed ----------
function GAME.Run(what, f, ...)
  local t0 = clock()
  local ok, err = xpcall(f, debug.traceback, ...)
  local ms = (clock() - t0) * 1000
  GAME.runs[#GAME.runs + 1] = { what = what, ms = ms }
  if not ok then GAME.errors[#GAME.errors + 1] = { what = what, err = tostring(err) } end
  return ok
end
function GAME.Fire(e, ...)
  local set = byEvent[e]
  if not set then return end
  local list = {}
  for fr in pairs(set) do list[#list + 1] = fr end
  for _, fr in ipairs(list) do
    local h = fr.__scripts.OnEvent
    if h then GAME.current = fr.__addon; GAME.Run(e, h, fr, e, ...) end
  end
end
local timers = {}
function GAME.Timers(seconds)
  local stop = now + seconds
  while now < stop do
    now = now + 0.1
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
    for _, u in ipairs(ups) do GAME.current = u[1].__addon; GAME.Run("OnUpdate", u[2], u[1], 0.1) end
    local pend = {}
    for _, t in ipairs(timers) do if not t.cancelled then pend[t.addon or "?"] = (pend[t.addon or "?"] or 0) + 1 end end
    for a, n in pairs(pend) do local c = GAME.count[a]; if not c then c = {}; GAME.count[a] = c end; if n > (c.Timer or 0) then c.Timer = n end end
  end
end
-- ---------- the game's API: what addons call at load and login ----------
local G = {}
GAME.G = G
G.GetTime = function() return now end
G.GetServerTime = function() return 1796480000 + math.floor(now) end
G.time = function(t) if t then return os.time(t) end return 1796480000 + math.floor(now) end
G.date = os.date
G.debugprofilestop = function() return clock() * 1000 end
G.debugprofilestart = function() end
G.GetTimePreciseSec = function() return clock() end
G.GetFramerate = function() return 60 end
G.C_Timer = {
  After = function(s, f) timers[#timers + 1] = { at = now + (tonumber(s) or 0), f = f, addon = GAME.current } end,
  NewTimer = function(s, f) local h = { Cancel = function(self) self.t.cancelled = true end, IsCancelled = function(self) return self.t.cancelled end }
    h.t = { at = now + (tonumber(s) or 0), f = f, h = h, addon = GAME.current }; timers[#timers + 1] = h.t; return h end,
  NewTicker = function(s, f, n) local h = { Cancel = function(self) self.t.cancelled = true end, IsCancelled = function(self) return self.t.cancelled end }
    h.t = { at = now + (tonumber(s) or 0), f = f, h = h, rep = tonumber(s) or 0.1, left = n, addon = GAME.current }; timers[#timers + 1] = h.t; return h end,
}
G.CreateFrame = function(kind, name, parent, template)
  local w = NewWidget(kind or "Frame", name, parent)
  if name then G[name] = w end
  return w
end
G.UIParent = NewWidget("Frame", "UIParent"); G.UIParent.__w, G.UIParent.__h = 1920, 1080
G.WorldFrame = NewWidget("Frame", "WorldFrame")
G.Minimap = NewWidget("Minimap", "Minimap")
G.WorldMapFrame = NewWidget("Frame", "WorldMapFrame"); G.WorldMapFrame.__shown = false
G.WorldMapFrame.ScrollContainer = NewWidget("ScrollFrame", nil, G.WorldMapFrame)
G.WorldMapFrame.ScrollContainer.Child = NewWidget("Frame", nil, G.WorldMapFrame.ScrollContainer)
G.WorldMapFrame.AddCanvasClickHandler = function() end
G.WorldMapFrame.AddDataProvider = function() end
G.WorldMapFrame.pinPools = {}
G.GameTooltip = NewWidget("GameTooltip", "GameTooltip"); G.GameTooltip.__shown = false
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
G.InCombatLockdown = function() return false end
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
G.UnitLevel = function(u) return 40 end
G.UnitSex = function() return 2 end
G.UnitGUID = function(u) if u == "player" then return "Player-1-00000001" end return nil end
G.UnitExists = function(u) return u == "player" end
G.UnitIsDead = function() return false end
G.UnitIsDeadOrGhost = function() return false end
G.UnitIsGhost = function() return false end
G.UnitOnTaxi = function() return false end
G.UnitAffectingCombat = function() return false end
G.UnitXP = function() return 1000 end
G.UnitXPMax = function() return 50000 end
G.UnitHealth = function() return 1000 end
G.UnitHealthMax = function() return 1000 end
G.UnitPower = function() return 1000 end
G.UnitPowerMax = function() return 1000 end
G.UnitPosition = function() return 1000, -2000, 0, 1 end
G.UnitInParty = function() return false end
G.UnitInRaid = function() return nil end
G.IsInGroup = function() return false end
G.IsInRaid = function() return false end
G.IsInInstance = function() return false, "none" end
G.GetInstanceInfo = function() return "Kalimdor", "none", 0, "", 0, 0, false, 1 end
G.GetZoneText = function() return "Badlands" end
G.GetRealZoneText = G.GetZoneText
G.GetSubZoneText = function() return "Kargath" end
G.GetMinimapZoneText = function() return "Kargath" end
G.GetMoney = function() return 123456 end
G.GetPlayerFacing = function() return 1.0 end
G.IsShiftKeyDown = function() return false end
G.IsControlKeyDown = function() return false end
G.IsAltKeyDown = function() return false end
G.IsModifierKeyDown = function() return false end
G.GetCursorPosition = function() return 960, 540 end
G.GetScreenWidth = function() return 1920 end
G.GetScreenHeight = function() return 1080 end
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
  GetBestMapForUnit = function() return 1418 end,
  GetPlayerMapPosition = function() return { x = 0.5, y = 0.5, GetXY = function(s) return s.x, s.y end } end,
  GetMapInfo = function(id) return { mapID = id, name = "Map " .. tostring(id), mapType = 3, parentMapID = 1415 } end,
  GetWorldPosFromMapPos = function(id, p) return 0, { x = 1000, y = -2000, GetXY = function(s) return s.x, s.y end } end,
  GetMapPosFromWorldPos = function(c, v, id) return id or 1418, { x = 0.5, y = 0.5, GetXY = function(s) return s.x, s.y end } end,
  GetUserWaypoint = function() return nil end, HasUserWaypoint = function() return false end,
  SetUserWaypoint = function() end, ClearUserWaypoint = function() end,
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
for i = 1, 20 do LOG[i] = 4000 + i * 7 end
G.C_QuestLog = {
  GetNumQuestLogEntries = function() return #LOG, #LOG end,
  GetInfo = function(i) local q = LOG[i]; if not q then return nil end
    return { title = "Quest " .. q, questID = q, level = 40, isHeader = false, isComplete = (i % 3 == 0) and 1 or nil, frequency = 0 } end,
  IsQuestFlaggedCompleted = function(q) return isDone[q] == true end,
  GetAllCompletedQuestIDs = function() local t = {}; for i, q in ipairs(DONE) do t[i] = q end; return t end,
  IsOnQuest = function(q) for _, x in ipairs(LOG) do if x == q then return true end end return false end,
  GetLogIndexForQuestID = function(q) for i, x in ipairs(LOG) do if x == q then return i end end return nil end,
  GetQuestObjectives = function() return { { text = "Thing slain: 3/10", type = "monster", finished = false, numFulfilled = 3, numRequired = 10 } } end,
  IsComplete = function(q) return false end, GetTitleForQuestID = function(q) return "Quest " .. tostring(q) end,
  GetQuestIDForLogIndex = function(i) return LOG[i] end,
  ReadyForTurnIn = function() return false end, GetNumQuestWatches = function() return 0 end,
}
G.GetQuestsCompleted = function() local t = {}; for _, q in ipairs(DONE) do t[q] = true end; return t end
G.C_Item = {
  GetItemInfo = function() return nil end, GetItemInfoInstant = function(i) return tonumber(i) end, GetItemCount = function() return 0 end,
  GetItemNameByID = function() return nil end, GetItemIconByID = function() return 134400 end, GetItemQualityByID = function() return 1 end,
  RequestLoadItemDataByID = function() end, DoesItemExistByID = function() return true end, IsItemDataCachedByID = function() return true end,
  GetItemSpell = function() return nil end, GetItemCooldown = function() return 0, 0, 0 end, GetDetailedItemLevelInfo = function() return 1 end,
}
G.C_Container = {
  GetContainerNumSlots = function(b) return b == 0 and 16 or 0 end, GetContainerItemInfo = function() return nil end,
  GetContainerItemLink = function() return nil end, GetContainerItemID = function() return nil end,
  GetContainerNumFreeSlots = function() return 0, 0 end,
}
G.C_Spell = { GetSpellInfo = function() return nil end, GetSpellName = function() return nil end, GetSpellTexture = function() return 136243 end,
  GetSpellCooldown = function() return { startTime = 0, duration = 0, isEnabled = true } end, IsSpellUsable = function() return false end }
G.IsSpellKnown = function() return false end
G.IsPlayerSpell = function() return false end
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
G.C_SuperTrack = { SetSuperTrackedUserWaypoint = function() end, IsSuperTrackingUserWaypoint = function() return false end }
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
G.ChatEdit_GetActiveWindow = function() return nil end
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
  if k:match("^%u[%u%d]*_[%u%d_]+$") then rawset(t, k, k); return k end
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
'''


def run(addon_dir, rep, svs=(), budget_ms=None, others=(), char=None):
    """Load one addon (plus `others` loaded before it) in the stand-in; add findings to `rep`."""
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
    game = lua.execute(GAME)
    if char:
        game.charName = char
    G = game.G
    addons = list(others) + [addon_dir]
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
    total_load = 0.0
    for d in addons:
        an = os.path.basename(os.path.normpath(d))
        files, meta = FP.toc_files(d, next(os.path.join(d, f) for f in os.listdir(d) if f.lower() == an.lower() + '.toc'))
        game.meta[an] = lua.table_from({'Version': meta.get('Version', ''), 'Title': meta.get('Title', an)})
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
    nrun0 = len(game.runs)
    for d in addons:
        game.Fire('ADDON_LOADED', os.path.basename(os.path.normpath(d)))
    game.loggedIn = True
    game.Fire('PLAYER_LOGIN')
    game.Fire('PLAYER_ENTERING_WORLD', True, False)
    for e in ('QUEST_LOG_UPDATE', 'BAG_UPDATE_DELAYED', 'ZONE_CHANGED_NEW_AREA', 'UPDATE_FACTION', 'PLAYER_TARGET_CHANGED'):
        game.Fire(e)
    game.Timers(5)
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
    # time
    runs = [game.runs[i] for i in range(1, len(game.runs) + 1)]
    slow = sorted(((r.ms, str(r.what)) for r in runs[nrun0:] if r.ms > budget), reverse=True)
    for ms, what in slow[:6]:
        rep.err(f'load test: one {what} run took {ms:.0f} ms in the stand-in (budget {budget:.0f} ms): split the work '
                f'(C_Timer.After / coroutine) so the game never stops it as "script ran too long"')
    total = sum(r.ms for r in runs[nrun0:])
    if total > budget * 2 and not slow:
        rep.warn(f'load test: the login handlers took {total:.0f} ms together in the stand-in; each is under the budget, '
                 f'but the game may count them as one login frame: spread the work over a few frames')
    loads = sorted(((r.ms, str(r.what)) for r in runs[:nrun0] if f'/{name}/' in str(r.what)), reverse=True)
    file_ms = sum(ms for ms, _ in loads)
    rep.note(f'load test: files {file_ms:.0f} ms (slowest {loads[0][1].split("/")[-1]} {loads[0][0]:.0f} ms), '
             f'login handlers {sum(r.ms for r in runs[nrun0:]):.0f} ms total, slowest single run '
             f'{max([r.ms for r in runs[nrun0:]] or [0]):.0f} ms' if loads else 'load test: no Lua files ran')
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
    ap.add_argument('--char', help='character name the saved variables belong to')
    a = ap.parse_args()
    r = Report(os.path.basename(os.path.normpath(a.addon)))
    run(a.addon, r, a.sv, a.budget_ms, a.others, a.char)
    print(r.text())
    sys.exit(1 if r.errors else 0)
