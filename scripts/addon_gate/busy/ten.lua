-- the first ten minutes: what a new character has, and the windows of that time (sizes and places from Forever's files; approx as in blizzard.lua)
local U, own, IT, BAG, AT, P = G.UIParent, GAME.own, GAME.IT, GAME.BAG, GAME.AT, nil
local ALLY = select(2, G.UnitClass("player")) == "WARRIOR"
GAME.BUFFS(2)
G.UnitFactionGroup = function() if ALLY then return "Alliance", "Alliance" end return "Horde", "Horde" end
G.GetProfessions = function() end; G.GetProfessionInfo = function() end
for k in pairs(BAG) do BAG[k] = nil end
IT[769] = { "Chunk of Boar Meat", 1, 5, 7, 8, 10, 3 }; IT[4915] = { "Soft Wool Boots", 1, 1, 4, 1, 1, 6 }; IT[4914] = { "Battleworn Leather Gloves", 1, 1, 4, 2, 1, 7 }
IT[117] = { "Tough Jerky", 1, 1, 0, 5, 20, 1 }
BAG[1] = { 6948, 1 }; BAG[2] = { 159, 5 }; BAG[3] = { 117, 5 }
G.C_Container.GetContainerNumSlots = function(b) return b == 0 and 16 or 0 end
G.C_Container.GetContainerNumFreeSlots = function(b) if b ~= 0 then return 0, 0 end local n = 16; for i = 1, 16 do if BAG[i] then n = n - 1 end end return n, 0 end
GAME.TR.class = ALLY and { { "Battle Shout", "Rank 1", 6673, 1, 10 }, { "Charge", "Rank 1", 100, 4, 100 }, { "Rend", "Rank 1", 772, 4, 100 } }
  or { { "Immolate", "Rank 1", 348, 1, 10 }, { "Corruption", "Rank 1", 172, 4, 100 }, { "Curse of Weakness", "Rank 1", 702, 4, 100 } }
G.GetTrainerServiceInfo = function(i) local t = AT.trainer and GAME.TR.class[i]; if t then return t[1], t[4] <= GAME.level and "available" or "unavailable", 134400, t[4] end end
-- loot: 220 wide, at the top left; the money and one thing (or under the mouse when the player chose that)
local LOOT = { { 4865, 1 }, { 769, 1 } }; GAME.LOOT = LOOT
local function piece(name, kind, strata, approx, w, h, ...) local f = own(name, kind, strata, approx); f:SetSize(w, h); f:ClearAllPoints(); f:SetPoint(...); f.__shown = false; f.__toplevel = true; return f end
piece("LootFrame", "panel", "HIGH", true, 220, 180, "TOPLEFT", U, "TOPLEFT", 16, -116)
G.GetLootSourceInfo = function() return AT.loot and GAME.corpse or nil, 1 end
G.GetNumLootItems = function() return AT.loot and #LOOT or 0 end; G.LootSlotHasItem = function(i) return LOOT[i] ~= nil end
G.GetLootSlotLink = function(i) return LOOT[i] and G.C_Container and ("|cffffffff|Hitem:%d::::::::1:::::|h[%s]|h|r"):format(LOOT[i][1], IT[LOOT[i][1]][1]) end
G.GetLootSlotInfo = function(i) local d = LOOT[i] and IT[LOOT[i][1]]; if d then return 134400, d[1], LOOT[i][2], nil, d[2], false, false, nil, true end end
-- "You reached level 2" (418 wide, 190 from the top), the release and back-to-body questions (320 wide, 135 from the top), a new place's name
piece("EventToastManagerFrame", "hud", "HIGH", true, 418, 110, "TOP", U, "TOP", 0, -190)
piece("StaticPopup1", "panel", "DIALOG", true, 320, 110, "TOP", U, "TOP", 0, -135)
-- a new place's name: 32 high letters, middle 192 from the top, the smaller name under it (its width: about 15 a letter)
local zt = piece("ZoneTextFrame", "hud", "LOW", true, 260, 58, "TOP", U, "TOP", 0, -176)
-- a quest's reward to pick from
GAME.CHOICE = {}
G.GetNumQuestChoices = function() return AT.reward and #GAME.CHOICE or 0 end; G.GetNumQuestRewards = function() return 0 end
G.GetQuestItemLink = function(k, i) local id = AT.reward and k == "choice" and GAME.CHOICE[i]; return id and ("|cffffffff|Hitem:%d::::::::1:::::|h[%s]|h|r"):format(id, IT[id][1]) or nil end
G.GetQuestItemInfo = function(k, i) local d = AT.reward and IT[GAME.CHOICE[i] or 0]; if d then return d[1], 134400, 1, d[2], true, GAME.CHOICE[i] end end
-- dead, a ghost, alive
G.UnitIsGhost = function(u) return u == "player" and AT.ghost == true end; G.UnitIsDeadOrGhost = function(u) return u == "player" and (AT.ghost or AT.dead) and true or false end
G.UnitIsDead = function(u) return u == "player" and AT.dead == true end
G.C_DeathInfo = G.C_DeathInfo or {}; G.C_DeathInfo.GetCorpseMapPosition = function() local b = AT.body; if b then return { x = b[1], y = b[2], GetXY = function() return b[1], b[2] end } end end
-- map and world places of the two starting zones (straight lines through the known places of 113 and 160 quest givers, a few yards off at most)
local LINE = ALLY and { -2313.99, -7940.10, -3468.94, 1534.47 } or { -3524.70, 1807.65, -5293.05, -1959.05 }
local function vec(x, y) return { x = x, y = y, GetXY = function() return x, y end } end
G.C_Map.GetWorldPosFromMapPos = function(id, p) local x, y; if p.GetXY then x, y = p:GetXY() else x, y = p.x, p.y end return GAME.spot.inst, vec(LINE[1] * y + LINE[2], LINE[3] * x + LINE[4]) end
G.C_Map.GetMapPosFromWorldPos = function(c, v, id) local a, b; if v.GetXY then a, b = v:GetXY() else a, b = v.x, v.y end return id or GAME.spot.map, vec((b - LINE[4]) / LINE[3], (a - LINE[2]) / LINE[1]) end
function GAME.Go(x, y) local s = GAME.spot; s.x, s.y, s.wx, s.wy = x, y, LINE[1] * y + LINE[2], LINE[3] * x + LINE[4] end
-- one bag only
G.OpenAllBags = function() local f = G.ContainerFrame1; f:SetScale(1); f:ClearAllPoints(); f:SetPoint("BOTTOMRIGHT", U, "BOTTOMRIGHT", -10, 85); f.__raise = 90000; f:Show() end
G.CloseAllBags = function() G.ContainerFrame1:Hide() end
