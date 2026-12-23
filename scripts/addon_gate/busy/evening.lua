-- the evening player: level 60, every quest done, dungeon gear on, professions full, 214 gold (evening.py plays them)
local U, IT, BAG, AT = G.UIParent, GAME.IT, GAME.BAG, GAME.AT
local W = GAME.WALK == "warrior"
GAME.BUFFS(14)
local CL = W and { "Warrior", "WARRIOR", 1, "Human", "Human", 1, "Alliance", "Ironforge", 1455, 0.21, 0.54 } or { "Priest", "PRIEST", 5, "Undead", "Scourge", 5, "Horde", "Orgrimmar", 1454, 0.54, 0.68 }
local z = GAME.ZONES[CL[9]]
GAME.spot = { name = CL[8], zone = CL[8], map = CL[9], x = CL[10], y = CL[11], wx = z[2] * CL[11] + z[3], wy = z[4] * CL[10] + z[5], inst = z[1] }
local uc, ur = G.UnitClass, G.UnitRace
G.UnitClass = function(u) if u == nil or u == "player" then return CL[1], CL[2], CL[3] end return uc(u) end
G.UnitRace = function(u) if u == nil or u == "player" then return CL[4], CL[5], CL[6] end return ur(u) end
G.UnitFactionGroup = function() return CL[7], CL[7] end
G.UnitXP = function() return 0 end; G.UnitXPMax = function() return 0 end; G.IsResting = function() return true end; G.GetBindLocation = function() return CL[8] end
G.HasNewMail = function() return true end; G.IsInGuild = function() return true end
GAME.xp, GAME.money = 0, 2143517
local function vec(x, y) return { x = x, y = y, GetXY = function() return x, y end } end
G.C_Map.GetWorldPosFromMapPos = function(id, p) local l = GAME.ZONES[id]; if not l then return nil end local x, y; if p.GetXY then x, y = p:GetXY() else x, y = p.x, p.y end return l[1], vec(l[2] * y + l[3], l[4] * x + l[5]) end
G.C_Map.GetMapPosFromWorldPos = function(c, v, id) id = id or GAME.spot.map; local l = GAME.ZONES[id]; if not l then return nil end local a, b; if v.GetXY then a, b = v:GetXY() else a, b = v.x, v.y end return id, vec((b - l[5]) / l[4], (a - l[3]) / l[2]) end
function GAME.Go(x, y, m) local s = GAME.spot; if m then s.map = m; s.inst = GAME.ZONES[m][1] end local l = GAME.ZONES[s.map]; s.x, s.y, s.wx, s.wy = x, y, l[2] * y + l[3], l[4] * x + l[5] end
-- what they wear: Valor and Dal'Rend's, or Devout
local ON = W and { [1] = 16731, [2] = 15411, [3] = 16733, [5] = 16730, [6] = 16736, [7] = 16732, [8] = 16734, [9] = 16735, [10] = 16737, [11] = 13098, [12] = 17713, [13] = 11815, [14] = 13965, [15] = 13340, [16] = 12940, [17] = 12939, [18] = 18323 }
  or { [1] = 16693, [3] = 16695, [5] = 16690, [6] = 16696, [7] = 16694, [8] = 16691, [9] = 16697, [10] = 16692, [11] = 18103, [13] = 12930, [14] = 18469, [15] = 13386, [16] = 18534 }
local function link(id) return ("|cff0070dd|Hitem:%d::::::::60:::::|h[%s]|h|r"):format(id, IT[id] and IT[id][1] or "Item " .. id) end
for _, id in pairs(ON) do IT[id] = IT[id] or { GAME.NAMES and GAME.NAMES[id] or "Item " .. id, 3, 60, 4, 1, 1, 9000 } end
G.GetInventoryItemLink = function(u, s) return (u == nil or u == "player") and ON[s] and link(ON[s]) or nil end
G.GetInventoryItemID = function(u, s) return (u == nil or u == "player") and ON[s] or nil end
G.GetInventoryItemQuality = function(u, s) return ON[s] and 3 or nil end
G.GetInventoryItemDurability = function(s) if ON[s] and s ~= 2 and s < 11 then return 62, 100 end end
-- bags after yesterday's dungeons
for k in pairs(BAG) do BAG[k] = nil end
IT[14047] = { "Runecloth", 1, 50, 7, 5, 20, 400 }; IT[12361] = { "Blue Sapphire", 2, 55, 7, 0, 20, 7000 }; IT[13444] = { "Major Mana Potion", 1, 54, 0, 1, 5, 1500 }; IT[18256] = { "Imbued Vial", 1, 55, 7, 0, 5, 4000 }; IT[12811] = { "Righteous Orb", 3, 60, 7, 0, 20, 20000 }
for i, b in ipairs({ { 6948, 1 }, { 14047, 20 }, { 14047, 13 }, { 12361, 2 }, { 13444, 5 }, { 12811, 1 } }) do BAG[i] = b end
G.GetProfessionInfo = function(i) if i == 1 then if W then return "Blacksmithing", 136241, 300, 300, 0, 0, 164 end return "Tailoring", 136249, 300, 300, 0, 0, 197 elseif i == 2 then if W then return "Mining", 136248, 300, 300, 0, 0, 186 end return "Enchanting", 136244, 300, 300, 0, 0, 333 end end
-- the class spells: all learned (who asks for teleports and other classes' ways home gets no)
local function mine() local c = tostring(GAME.current); return c == "JunhotsPets" or c == "GearSnapshot" end
G.C_SpellBook.IsSpellKnown = function() return mine() end; G.C_SpellBook.IsSpellInSpellBook = function() return mine() end
-- yesterday's points: 31 in Fury, or Holy
if G.GetNumTalentTabs then G.GetNumTalentTabs = function() return 3 end; G.GetNumTalents = function() return 1 end; G.GetTalentInfo = function(t) return "x", 1, 1, 1, ({ W and 17 or 21, W and 34 or 30, 0 })[t], 51 end end
G.ItemLocation = G.ItemLocation or { CreateFromBagAndSlot = function(_, b, s) return { bagID = b, slotIndex = s, IsValid = function() return true end, GetBagAndSlot = function() return b, s end, IsBagAndSlot = function() return true end } end }
G.C_AuctionHouse.IsSellItemValid = function(l) local b = l and l.slotIndex and BAG[l.slotIndex]; return b ~= nil and l.bagID == 0 and b[1] ~= 6948 end
G.C_AuctionHouse.GetItemCommodityStatus = function() return 2 end
G.GOLD_AMOUNT_SYMBOL, G.SILVER_AMOUNT_SYMBOL, G.COPPER_AMOUNT_SYMBOL = "g", "s", "c"
