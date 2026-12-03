-- Minimal WoW API mock to run Junhots Travel outside the game.
local function obj(name)
  local o = { _name = name, _shown = true, _text = "" }
  return setmetatable(o, { __index = function(t, k)
    if not k:match("^%u") then return nil end
    if k == "SetText" then return function(self, s) self._text = s end end
    if k == "GetText" then return function(self) return self._text end end
    if k == "SetShown" then return function(self, v) self._shown = not not v end end
    if k == "Show" then return function(self) self._shown = true end end
    if k == "Hide" then return function(self) self._shown = false end end
    if k == "IsShown" then return function(self) return self._shown end end
    if k == "SetRotation" then return function(self, r) self._rot = r end end
    if k == "SetAlpha" then return function(self, a) self._alpha = a; ALPHASETS = (ALPHASETS or 0) + 1; if self._watch and a == 0 then self._zeroed = true end end end
    if k == "GetAlpha" then return function(self) return self._alpha or 1 end end
    if k == "SetScript" then return function(self, ev, fn) self["_" .. ev] = fn end end
    if k == "HookScript" then return function(self, ev, fn) self["_hook_" .. ev] = fn end end
    if k == "RegisterEvent" then return function(self, ev) EVENTS[ev] = EVENTS[ev] or {}; table.insert(EVENTS[ev], self) end end
    if k:match("^Create") then return function(self, ...) return obj(k) end end
    if k:match("^Get") then return function() return 0 end end
    return function() end
  end })
end
EVENTS = {}
UIParent = obj("UIParent")
CreateFrame = function(kind, name) local f = obj(name or kind); if name then _G[name] = f end; return f end
GameTooltip = obj("GameTooltip")
C_Timer = { After = function(s, f) f() end, NewTicker = function(s, f) TICK = f end }
POS = { -10457, -3279, 0, 0 } -- Stonard
FACING = 0
UnitPosition = function() return POS[1], POS[2], POS[3], POS[4] end
GetPlayerFacing = function() return FACING end
GetUnitSpeed = function() return 0, 7 end
IsMounted = function() return false end
UnitOnTaxi = function() return ONTAXI end
UnitFactionGroup = function() return "Horde" end
UnitClass = function() return "Warlock", "WARLOCK" end
C_Map = {
  HasUserWaypoint = function() return PIN ~= nil end,
  GetUserWaypoint = function() return PIN end,
  GetWorldPosFromMapPos = function(ui, pos) return PINWORLD[1], { GetXY = function() return PINWORLD[2], PINWORLD[3] end } end,
  GetMapInfo = function() return { name = "Badlands" } end,
  GetBestMapForUnit = function() return 1418 end,
  ClearUserWaypoint = function() PIN = nil end,
}
C_Texture = { GetAtlasInfo = function() return {} end }
CreateVector2D = function(x, y) return { GetXY = function() return x, y end } end
hooksecurefunc = function() end
TakeTaxiNode = function() end
SlashCmdList = {}
print = print
function fire(ev, ...) for _, f in ipairs(EVENTS[ev] or {}) do f._OnEvent(f, ev, ...) end end
GetTime = GetTime or function() return os.clock() end
