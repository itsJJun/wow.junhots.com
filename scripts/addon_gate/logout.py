"""Saved character data must outlive a moment when the game does not answer (board 22 Dec).

jj Gear 0.2.55: a real logout (Jun's save, 22 Dec 06:22 UTC) emptied the 17 saved gear links, because
GetInventoryItemLink answers nothing at PLAYER_LOGOUT; GetMoney answered 0 there too (jj Market's gold line got a 0
point). A /reload hides it: the game still answers. Gear Snapshot wrote a blank save the same way on 28 Nov.

The test, by outcome: a stand-in character who has everything (gear, bags, bank, professions, spells, quests, talents,
standings, money) plays, so the addon's save is filled. Then the same moment is run many times over from one exact
copy (fork): once with the game answering (the control), and once per kind of answer (gear, bags, professions ...) with
that kind silent, and with all of them silent:
  logout   the game goes silent, then PLAYER_LEAVING_WORLD, PLAYER_LOGOUT, ADDONS_UNLOADING
  login    silent from the first file's end to 3 s after login, then it answers (also a /reload, and a loading screen)
A saved value may be the one from before or the one the control saved; a value that is gone, emptied (0, "", {}, false)
or made up from a silent game fails, and the line names what was lost and which answer was missing.

And the other way round, a real "now empty" must be saved: the player takes gear off, drops professions, empties bags,
abandons quests. All but one of each: the old values must go also when the game is silent at the logout after it. Then
the last one too: what left the save before must leave it now ("keep the old when it reads empty" is not a fix).

A state the usual stand-in is never in (jj Guide keeps the step you are on only below level 60, and its made-up log holds
no quest of a route): saves/<Addon>.player.lua is a second character, and everything runs once more as them.

Meant: "-- gate-allow-silent: <saved path or its end> <why, two words or more>" anywhere in the addon's Lua.
A path that ends in .* means everything under it. "-- gate-allow-wrong: <the same>": the value may be off for a moment (written new at every save), but never lost.
CLI: logout.py ADDON_DIR [--sv FILE]... [--player FILE] [--verbose]
"""

import argparse, faulthandler, json, os, pickle, re, sys, tempfile, time
faulthandler.enable()

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

WORLD = r'''
local GAME = ...
local G = GAME.G
GAME.silent = {}      -- kind -> "nil" | "zero"
local W = {}
GAME.W = W
rawset(G, "INBOXITEMS_TO_DISPLAY", 7); rawset(G, "ATTACHMENTS_MAX_RECEIVE", 16)
-- answer(kind, zero, fn): fn's answer, or nothing while that kind is silent. zero: what "empty" is for this call
-- (a count is 0 in both ways: the game never answers a count with nil)
local function answer(kind, zero, fn, count)
  return function(...)
    local m = GAME.silent[kind]
    if m then
      if m == "nil" and not count then return nil end
      if type(zero) == "table" then return {} end
      return zero
    end
    return fn(...)
  end
end
local function put(t, k, kind, zero, fn, count) rawset(t, k, answer(kind, zero, fn, count)) end
local function tbl(name) local t = rawget(G, name); if type(t) ~= "table" or GAME.IsStub(t) then t = setmetatable({}, { __index = function(s, k) local v = GAME.Stub(name .. "." .. tostring(k)); rawset(s, k, v); return v end }); rawset(G, name, t) end; return t end

-- ---- items
local LOC = { [1] = "INVTYPE_HEAD", [2] = "INVTYPE_NECK", [3] = "INVTYPE_SHOULDER", [5] = "INVTYPE_CHEST", [6] = "INVTYPE_WAIST", [7] = "INVTYPE_LEGS",
  [8] = "INVTYPE_FEET", [9] = "INVTYPE_WRIST", [10] = "INVTYPE_HAND", [11] = "INVTYPE_FINGER", [12] = "INVTYPE_FINGER", [13] = "INVTYPE_TRINKET",
  [14] = "INVTYPE_TRINKET", [15] = "INVTYPE_CLOAK", [16] = "INVTYPE_WEAPON", [17] = "INVTYPE_HOLDABLE", [18] = "INVTYPE_RANGEDRIGHT" }
local slotOf = {}
local function link(id) return "|cff1eff00|Hitem:" .. id .. "::::::::40:::::::|h[Item " .. id .. "]|h|r" end
W.link = link
W.gear = {}
for i, s in ipairs({ 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18 }) do W.gear[s] = 7700 + i; slotOf[7700 + i] = s end
W.bags = { [0] = {}, {}, {}, {}, {} }
for i, id in ipairs({ 2589, 2592, 4306, 4338, 14047, 2770, 2835, 858, 3928, 6265, 5178, 4096 }) do W.bags[(i - 1) % 5][math.floor((i - 1) / 5) + 1] = { id = id, n = i } end
W.bank = { [-1] = { { id = 2771, n = 20 }, { id = 3575, n = 7 } }, [6] = { { id = 14048, n = 11 } } }
W.bankOpen, W.taxiOpen, W.mailOpen, W.ahOpen, W.tradeOpen = false, false, false, false, nil
W.money, W.xp, W.xpMax, W.rest = 3271598, 21000, 50000, 9000
put(G, "GetInventoryItemLink", "gear", nil, function(u, s) local id = u == "player" and W.gear[s]; return id and link(id) or nil end)
put(G, "GetInventoryItemID", "gear", nil, function(u, s) return u == "player" and W.gear[s] or nil end)
put(G, "GetInventoryItemTexture", "gear", nil, function(u, s) return u == "player" and W.gear[s] and 134400 or nil end)
put(G, "GetInventoryItemQuality", "gear", nil, function(u, s) return u == "player" and W.gear[s] and 2 or nil end)
put(G, "GetInventoryItemDurability", "gear", nil, function(s) if W.gear[s] then return 40, 60 end end)
local CI = tbl("C_Item")
local function idOf(x) return tonumber(x) or (type(x) == "string" and tonumber(x:match("item:(%d+)"))) or nil end
put(CI, "GetItemInfo", "items", nil, function(x) local id = idOf(x); if not id then return nil end
  local s = slotOf[id]
  return "Item " .. id, link(id), 2, 40, 35, s and "Armor" or "Trade Goods", "Cloth", s and 1 or 20, s and LOC[s] or "", 134400, 250, s and 4 or 7, s and 1 or 5, s and 2 or 0, 0 end)
put(CI, "GetItemNameByID", "items", nil, function(x) local id = idOf(x); return id and "Item " .. id end)
put(CI, "GetItemQualityByID", "items", nil, function(x) return idOf(x) and 2 end)
rawset(CI, "GetItemInfoInstant", function(x) local id = idOf(x); if not id then return nil end; local s = slotOf[id]
  return id, s and "Armor" or "Trade Goods", "Cloth", s and LOC[s] or "", 134400, s and 4 or 7, s and 1 or 5 end)
put(CI, "IsEquippedItem", "gear", false, function(x) local id = idOf(x); for _, g in pairs(W.gear) do if g == id then return true end end return false end)
local function eachBag(f) for b, t in pairs(W.bags) do for s, it in pairs(t) do f(b, s, it) end end end
put(CI, "GetItemCount", "bags", 0, function(x, bank) local id, n = idOf(x), 0; eachBag(function(_, _, it) if it.id == id then n = n + it.n end end)
  for _, g in pairs(W.gear) do if g == id then n = n + 1 end end
  return n end, true)
-- ---- bags; the bank answers only while its window is open
local CC = tbl("C_Container")
local function bag(b) if W.bags[b] then return W.bags[b], 16 end if W.bankOpen and W.bank[b] then return W.bank[b], b == -1 and 28 or 16 end end
put(CC, "GetContainerNumSlots", "bags", 0, function(b) local t, n = bag(b); return t and n or 0 end, true)
put(CC, "GetContainerNumFreeSlots", "bags", 0, function(b) local t, n = bag(b); if not t then return 0, 0 end; local c = 0; for _ in pairs(t) do c = c + 1 end; return n - c, 0 end, true)
put(CC, "GetContainerItemInfo", "bags", nil, function(b, s) local t = bag(b); local it = t and t[s]; if not it then return nil end
  return { itemID = it.id, stackCount = it.n, hyperlink = link(it.id), itemName = "Item " .. it.id, quality = 2, iconFileID = 134400, isLocked = false, isBound = false, hasNoValue = false, isReadable = false, hasLoot = false, isFiltered = false } end)
put(CC, "GetContainerItemLink", "bags", nil, function(b, s) local t = bag(b); return t and t[s] and link(t[s].id) or nil end)
put(CC, "GetContainerItemID", "bags", nil, function(b, s) local t = bag(b); return t and t[s] and t[s].id or nil end)
-- ---- money, level, experience
put(G, "GetMoney", "money", 0, function() return W.money end)
put(G, "UnitXP", "xp", 0, function() return W.xp end)
put(G, "UnitXPMax", "xp", 0, function() return W.xpMax end)
put(G, "GetXPExhaustion", "xp", nil, function() return W.rest end)
put(G, "UnitLevel", "level", 0, function(u) if u == "player" then return GAME.level end return 0 end, true)
-- ---- professions (their window's list only while it is open)
W.profs = { { "Tailoring", 197, 225, 300 }, { "Enchanting", 333, 210, 300 }, { "First Aid", 129, 150, 225 }, { "Fishing", 356, 90, 150 }, { "Cooking", 185, 120, 150 } }
put(G, "GetProfessions", "prof", nil, function()
  local at = {}; for i, p in ipairs(W.profs) do at[p[2]] = i end
  local main = {}; for i, p in ipairs(W.profs) do if p[2] == 197 or p[2] == 333 then main[#main + 1] = i end end
  return main[1], main[2], nil, at[356], at[185], at[129] end)
put(G, "GetProfessionInfo", "prof", nil, function(i) local p = W.profs[i]; if p then return p[1], 136249, p[3], p[4], 2, 0, p[2], 0, 0, 0, p[1] end end)
put(G, "GetNumSkillLines", "prof", 0, function() return #W.profs + 1 end, true)
put(G, "GetSkillLineInfo", "prof", nil, function(i) if i == 1 then return "Professions", true, true, 0, 0, 0, 0 end
  local p = W.profs[i - 1]; if p then return p[1], false, true, p[3], 0, 0, p[4], true end end)
local SK = tbl("C_SkillInfo")
put(SK, "GetSkillLineInfoByID", "prof", nil, function(id) for _, p in ipairs(W.profs) do if p[2] == id then
  return { skillLineID = id, name = p[1], displayName = p[1], rank = p[3], skillRank = p[3], currentRank = p[3], maxRank = p[4], skillMaxRank = p[4], currentLevel = p[3], maxLevel = p[4], modifier = 0 } end end end)
W.recipes = { [197] = { 2963, 3839, 8758, 12045, 12049 }, [333] = { 7418, 7421, 13262 } }
local TS = tbl("C_TradeSkillUI")
local function open() return W.tradeOpen and GAME.silent.prof == nil end
rawset(TS, "IsTradeSkillReady", function() return open() and true or false end)
rawset(TS, "IsTradeSkillLinked", function() return false end); rawset(TS, "IsTradeSkillGuild", function() return false end); rawset(TS, "IsNPCCrafting", function() return false end)
local function base() for _, p in ipairs(W.profs) do if p[2] == W.tradeOpen then return { professionID = p[2], professionName = p[1], parentProfessionID = p[2], skillLevel = p[3], maxSkillLevel = p[4], isPrimaryProfession = true, profession = 5 } end end end
rawset(TS, "GetBaseProfessionInfo", function() return open() and base() or { professionID = 0, skillLevel = 0, maxSkillLevel = 0 } end)
rawset(TS, "GetChildProfessionInfo", function() return open() and base() or { professionID = 0, skillLevel = 0, maxSkillLevel = 0 } end)
rawset(TS, "GetTradeSkillLine", function() local b = open() and base(); if b then return b.professionID, b.professionName, b.skillLevel, b.maxSkillLevel, 0 end end)
rawset(TS, "GetAllRecipeIDs", function() local o = {}; if open() then for i, r in ipairs(W.recipes[W.tradeOpen] or {}) do o[i] = r end end; return o end)
rawset(TS, "GetFilteredRecipeIDs", rawget(TS, "GetAllRecipeIDs"))
rawset(TS, "GetRecipeInfo", function(id) if open() then return { recipeID = id, name = "Recipe " .. id, learned = true, craftable = true, categoryID = 1, icon = 134400, type = "recipe", difficulty = "optimal", relativeDifficulty = 1, numAvailable = 1, numSkillUps = 1, hyperlink = "|cffffd000|Henchant:" .. id .. "|h[Recipe " .. id .. "]|h|r" } end end)
rawset(TS, "GetRecipeItemLink", function(id) return open() and link(id + 1) or nil end)
rawset(TS, "GetRecipeLink", function(id) return open() and "|cffffd000|Henchant:" .. id .. "|h[Recipe " .. id .. "]|h|r" or nil end)
rawset(TS, "GetRecipeCooldown", function() return nil end)
rawset(TS, "GetRecipeSchematic", function(id) return { recipeID = id, name = "Recipe " .. id, outputItemID = id + 1, quantityMin = 1, quantityMax = 1, recipeType = 1,
  reagentSlotSchematics = { { reagentType = 1, required = true, quantityRequired = 3, slotIndex = 1, dataSlotIndex = 1, reagents = { { itemID = 2592 } } } } } end)
-- ---- spells: every id the addon asks for is known, except odd ones (so a list has both)
W.spells = function(id) return type(id) == "number" and id % 2 == 0 end
local SB = tbl("C_SpellBook")
put(SB, "IsSpellKnown", "spells", false, function(id) return W.spells(id) end)
put(SB, "IsSpellInSpellBook", "spells", false, function(id) return W.spells(id) end)
put(SB, "IsSpellKnownOrOverridesKnown", "spells", false, function(id) return W.spells(id) end)
put(SB, "HasPetSpells", "spells", nil, function() return 4, "PET" end)
put(SB, "GetNumSpellBookSkillLines", "spells", 0, function() return 2 end, true)
put(SB, "GetSpellBookSkillLineInfo", "spells", nil, function(i) if i <= 2 then return { name = i == 1 and "General" or "Demonology", iconID = 136243, itemIndexOffset = (i - 1) * 6, numSpellBookItems = 6, isGuild = false, shouldHide = false } end end)
put(SB, "GetSpellBookItemInfo", "spells", nil, function(i, bank) if i and i >= 1 and i <= 12 then return { actionID = 700 + i * 2, spellID = 700 + i * 2, itemType = 1, name = "Spell " .. i, subName = "Rank 2", iconID = 136243, isPassive = false, isOffSpec = false } end end)
local SP = tbl("C_Spell")
rawset(SP, "GetSpellName", function(id) return id and "Spell " .. tostring(id) end)
rawset(SP, "GetSpellInfo", function(id) return id and { name = "Spell " .. tostring(id), spellID = id, iconID = 136243, castTime = 1500, minRange = 0, maxRange = 30 } end)
rawset(SP, "GetSpellDescription", function(id) return "Does " .. tostring(id) .. " damage." end)
rawset(SP, "GetSpellPowerCost", function() return { { type = 0, cost = 100, name = "MANA" } } end)
rawset(SP, "IsSpellDataCached", function() return true end)
-- ---- talents
W.talents = { { "Affliction", { 5, 2 } }, { "Demonology", { 5, 5, 3 } }, { "Destruction", { 0, 1 } } }
put(G, "GetNumTalentTabs", "talents", 0, function() return 3 end, true)
put(G, "GetNumTalents", "talents", 0, function(t) return W.talents[t] and #W.talents[t][2] or 0 end, true)
put(G, "GetTalentInfo", "talents", nil, function(t, i) local r = W.talents[t] and W.talents[t][2][i]; if r then return "Talent " .. t .. i, 136243, 1, i, r, 5 end end)
put(G, "GetTalentTabInfo", "talents", nil, function(t) local r = W.talents[t]; if r then local n = 0; for _, x in ipairs(r[2]) do n = n + x end; return r[1], 136243, n, "" end end)
-- ---- standings
W.reps = { { 76, "Orgrimmar", 6, 4200 }, { 530, "Darkspear Trolls", 5, 900 }, { 576, "Timbermaw Hold", 3, -2500 }, { 21, "Booty Bay", 4, 100 } }
local RP = tbl("C_Reputation")
local function rep(r) return r and { factionID = r[1], name = r[2], reaction = r[3], currentStanding = r[4], currentReactionThreshold = 0, nextReactionThreshold = 6000, isHeader = false, isHeaderWithRep = false, isCollapsed = false, atWarWith = false, isWatched = false } end
put(RP, "GetNumFactions", "standings", 0, function() return #W.reps end, true)
put(RP, "GetFactionDataByIndex", "standings", nil, function(i) return rep(W.reps[i]) end)
put(RP, "GetFactionDataByID", "standings", nil, function(id) for _, r in ipairs(W.reps) do if r[1] == id then return rep(r) end end end)
put(G, "GetNumFactions", "standings", 0, function() return #W.reps end, true)
-- ---- quests: the stand-in's log and done list, behind the switch
local Q = G.C_QuestLog
for k, z in pairs({ GetNumQuestLogEntries = 0, IsOnQuest = false, IsComplete = false, ReadyForTurnIn = false }) do local f = rawget(Q, k)
  if k == "GetNumQuestLogEntries" then rawset(Q, k, function() if GAME.silent.quests then return 0, 0 end return f() end) else put(Q, k, "quests", z, f) end end
for _, k in ipairs({ "GetInfo", "GetLogIndexForQuestID", "GetQuestObjectives", "GetQuestIDForLogIndex" }) do put(Q, k, "quests", nil, rawget(Q, k)) end
put(Q, "IsQuestFlaggedCompleted", "done", false, rawget(Q, "IsQuestFlaggedCompleted"))
rawset(Q, "GetAllCompletedQuestIDs", (function(f) return function() if GAME.silent.done then return {} end return f() end end)(rawget(Q, "GetAllCompletedQuestIDs")))
rawset(G, "GetQuestsCompleted", (function(f) return function() if GAME.silent.done then return {} end return f() end end)(rawget(G, "GetQuestsCompleted")))
-- ---- where you are, your inn
W.bind = "Orgrimmar"
local MP = G.C_Map
put(MP, "GetBestMapForUnit", "place", nil, rawget(MP, "GetBestMapForUnit"))
put(MP, "GetPlayerMapPosition", "place", nil, rawget(MP, "GetPlayerMapPosition"))
put(G, "UnitPosition", "place", nil, rawget(G, "UnitPosition"))
for _, k in ipairs({ "GetZoneText", "GetRealZoneText", "GetSubZoneText", "GetMinimapZoneText" }) do put(G, k, "place", "", rawget(G, k), true) end
put(G, "GetBindLocation", "place", "", function() return W.bind end)
-- ---- windows that answer only while open: flight map, mailbox, your auctions
rawset(G, "GetTaxiMapID", function() return W.taxiOpen and 1414 or nil end)
rawset(G, "NumTaxiNodes", function() return W.taxiOpen and 4 or 0 end)
rawset(G, "TaxiNodeName", function(i) return ({ "Orgrimmar, Durotar", "Crossroads, The Barrens", "Thunder Bluff, Mulgore", "Freewind Post, Thousand Needles" })[i] end)
rawset(G, "TaxiNodeGetType", function(i) return i == 1 and "CURRENT" or "REACHABLE" end)
local NODES = { { 23, "Orgrimmar, Durotar" }, { 25, "Crossroads, The Barrens" }, { 22, "Thunder Bluff, Mulgore" }, { 30, "Freewind Post, Thousand Needles" } }
local TX = tbl("C_TaxiMap")
rawset(TX, "GetAllTaxiNodes", function() local o = {}; if W.taxiOpen then for i, n in ipairs(NODES) do o[i] = { nodeID = n[1], name = n[2], slotIndex = i, state = i == 1 and 0 or 1, position = G.CreateVector2D(0.4 + i / 50, 0.4), textureKit = "" } end end; return o end)
W.mail = { { 2592, 5 }, { 4306, 9 } }
rawset(G, "GetInboxNumItems", function() if W.mailOpen then return #W.mail, #W.mail end return 0, 0 end)
rawset(G, "GetInboxHeaderInfo", function(i) local m = W.mailOpen and W.mail[i]; if m then return nil, nil, "Alt", "Cloth", 0, 0, 29.5, 1, false, false, false, true, false end end)
rawset(G, "GetInboxItem", function(i, j) local m = W.mailOpen and j == 1 and W.mail[i]; if m then return "Item " .. m[1], m[1], 134400, m[2], 1, true end end)
rawset(G, "GetInboxItemLink", function(i, j) local m = W.mailOpen and j == 1 and W.mail[i]; return m and link(m[1]) or nil end)
local AH = tbl("C_AuctionHouse")
W.own = { { 4306, 20, 90000 }, { 14047, 10, 45000 } }
rawset(AH, "GetNumOwnedAuctions", function() return W.ahOpen and #W.own or 0 end)
rawset(AH, "GetOwnedAuctionInfo", function(i) local o = W.ahOpen and W.own[i]; if o then return { auctionID = 900 + i, itemKey = { itemID = o[1], itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 0 }, itemLink = link(o[1]), quantity = o[2], buyoutAmount = o[3], status = 0, timeLeftSeconds = 40000, timeLeft = 3 } end end)
rawset(AH, "GetOwnedAuctions", function() local o = {}; for i = 1, G.C_AuctionHouse.GetNumOwnedAuctions() do o[i] = G.C_AuctionHouse.GetOwnedAuctionInfo(i) end; return o end)
-- ---- friends and guild
local FR = tbl("C_FriendList")
put(FR, "GetNumFriends", "friends", 0, function() return 1 end, true)
put(FR, "GetFriendInfoByIndex", "friends", nil, function(i) if i == 1 then return { name = "Pal", connected = true, level = 41, className = "Mage", area = "Durotar", guid = "Player-1-00000002" } end end)

-- ---- playing
local function fire(list) for _, e in ipairs(list) do if type(e) == "table" then GAME.Fire(unpack(e)) else GAME.Fire(e) end end end
W.CHANGED = { { "PLAYER_EQUIPMENT_CHANGED", 16, false }, "SKILL_LINES_CHANGED", "SPELLS_CHANGED", "BAG_UPDATE_DELAYED", "QUEST_LOG_UPDATE", "PLAYER_MONEY",
  { "PLAYER_XP_UPDATE", "player" }, "UPDATE_FACTION", "ZONE_CHANGED_NEW_AREA", "ZONE_CHANGED", { "LEARNED_SPELL_IN_SKILL_LINE", 702, 1, false }, "CHARACTER_POINTS_CHANGED", "PLAYER_TALENT_UPDATE" }
function GAME.Login(names, reload)
  for _, n in ipairs(names) do GAME.Fire("ADDON_LOADED", n) end
  GAME.loggedIn = true
  GAME.Fire("PLAYER_LOGIN"); GAME.Fire("PLAYER_ENTERING_WORLD", not reload, reload and true or false)
  fire({ "SPELLS_CHANGED", "SKILL_LINES_CHANGED", "QUEST_LOG_UPDATE", "BAG_UPDATE_DELAYED", "ZONE_CHANGED_NEW_AREA", "UPDATE_FACTION" })
end
function GAME.Play()   -- a session: every window opened and closed once, then a while in the world
  fire(W.CHANGED); GAME.Timers(3)
  W.bankOpen = true; fire({ "BANKFRAME_OPENED", { "PLAYERBANKSLOTS_CHANGED", 1 }, "BAG_UPDATE_DELAYED" }); GAME.Timers(2); W.bankOpen = false; GAME.Fire("BANKFRAME_CLOSED")
  for _, line in ipairs({ 197, 333 }) do
    W.tradeOpen = line; fire({ "TRADE_SKILL_SHOW", "TRADE_SKILL_DATA_SOURCE_CHANGED", "TRADE_SKILL_LIST_UPDATE" }); GAME.Timers(2)
    GAME.Fire("TRADE_SKILL_CLOSE"); W.tradeOpen = nil
  end
  W.taxiOpen = true; GAME.Fire("TAXIMAP_OPENED", 1); GAME.Timers(1); GAME.Fire("TAXIMAP_CLOSED"); W.taxiOpen = false
  W.mailOpen = true; fire({ "MAIL_SHOW", "MAIL_INBOX_UPDATE" }); GAME.Timers(2); fire({ "MAIL_CLOSED" }); W.mailOpen = false
  W.ahOpen = true; fire({ "AUCTION_HOUSE_SHOW", "OWNED_AUCTIONS_UPDATED" }); GAME.Timers(2); fire({ "AUCTION_HOUSE_CLOSED" }); W.ahOpen = false
  fire({ "HEARTHSTONE_BOUND" }); GAME.Timers(3)
end
function GAME.Logout() fire({ "PLAYER_LEAVING_WORLD", "PLAYER_LOGOUT", "ADDONS_UNLOADING" }) end
-- the player really gets rid of things: kinds = set of kinds, keep = how many of each stay (0 or 1)
function GAME.Remove(kinds, keep)
  local function cut(list) for i = #list, keep + 1, -1 do table.remove(list, i) end end
  if kinds.gear then local n = 0; for s = 1, 18 do if W.gear[s] then n = n + 1; if n > keep then W.gear[s] = nil; GAME.Fire("PLAYER_EQUIPMENT_CHANGED", s, true) end end end end
  if kinds.prof then cut(W.profs); if keep == 0 then W.recipes = {} else W.recipes[333] = nil end; GAME.Fire("SKILL_LINES_CHANGED") end
  if kinds.bags then local n = 0; for b = 0, 4 do for s = 1, 16 do if W.bags[b][s] then n = n + 1; if n > keep then W.bags[b][s] = nil; GAME.Fire("BAG_UPDATE", b) end end end end; GAME.Fire("BAG_UPDATE_DELAYED") end
  if kinds.quests then
    local L = {}; for i = 1, (G.C_QuestLog.GetNumQuestLogEntries()) do L[i] = G.C_QuestLog.GetQuestIDForLogIndex(i) end
    GAME.CutLog(keep)
    for i = keep + 1, #L do GAME.Fire("QUEST_REMOVED", L[i], false) end
    GAME.Fire("QUEST_LOG_UPDATE")
  end
  if kinds.money then W.money = keep == 0 and 0 or 77; GAME.Fire("PLAYER_MONEY") end
  GAME.Timers(6)
end
function GAME.CutLog(keep)
  local i = 1
  while true do local n, up = debug.getupvalue(GAME.SetPlayer, i); if not n then break end
    if n == "LOG" then for k = #up, keep + 1, -1 do up[k] = nil end return end
    i = i + 1 end
end

-- ---- the saved tables, flat: path \t kind \t value, one line each (an empty table is a value too)
local function esc(s) return (tostring(s):gsub("[\\\n\t]", { ["\\"] = "\\\\", ["\n"] = "\\n", ["\t"] = "\\t" })) end
function GAME.Flat(names)
  local out, seen = {}, {}
  local function walk(v, path)
    local t = type(v)
    if t == "table" then
      if GAME.IsStub(v) or seen[v] then return end
      seen[v] = true
      if next(v) == nil then out[#out + 1] = path .. "\tt\t{}" end
      for k, x in pairs(v) do if type(k) == "string" or type(k) == "number" then walk(x, path .. (type(k) == "number" and "[" .. k .. "]" or "." .. esc(k))) end end
      seen[v] = nil
    elseif t == "number" or t == "string" or t == "boolean" then out[#out + 1] = path .. "\t" .. t:sub(1, 1) .. "\t" .. (t == "number" and string.format("%.10g", v) or esc(v)) end
  end
  for _, n in ipairs(names) do walk(rawget(G, n), n) end
  return table.concat(out, "\n")
end
function GAME.SaveText(names)   -- what the game writes to the SavedVariables file
  local out = {}
  local function w(v)
    local t = type(v)
    if t == "number" then if v ~= v or v == math.huge or v == -math.huge then out[#out + 1] = "0" else out[#out + 1] = string.format("%.17g", v) end
    elseif t == "boolean" then out[#out + 1] = tostring(v)
    elseif t == "string" then out[#out + 1] = (string.format("%q", v):gsub("\\\n", "\\n"):gsub("\r", "\\r"))
    elseif t == "table" and not GAME.IsStub(v) then
      out[#out + 1] = "{"
      for k, x in pairs(v) do
        local tk, tx = type(k), type(x)
        if (tk == "string" or tk == "number" or tk == "boolean") and (tx == "string" or tx == "number" or tx == "boolean" or (tx == "table" and not GAME.IsStub(x))) then
          out[#out + 1] = "["; w(k); out[#out + 1] = "]="; w(x); out[#out + 1] = ","
        end
      end
      out[#out + 1] = "}"
    else out[#out + 1] = "nil" end
  end
  for _, n in ipairs(names) do local v = rawget(G, n); if v ~= nil then out[#out + 1] = "\n" .. n .. " = "; w(v) end end
  return table.concat(out)
end
'''

# the kinds a real save was seen to lose (gear and gold 22 Dec; gear, talents, skills, gold and experience 28 Nov) and the
# ones the board asked for: a loss is an error. The others: no real save lost them yet, a loss is a warning
SURE = ['gear', 'bags', 'money', 'xp', 'prof', 'spells', 'talents', 'quests', 'done']
KINDS = SURE + ['level', 'standings', 'place', 'items', 'friends']
SAY = {'gear': 'what you wear', 'bags': 'your bags', 'money': 'your gold', 'xp': 'your experience', 'level': 'your level',
       'prof': 'your professions', 'spells': 'your spells', 'talents': 'your talents', 'quests': 'your quest log',
       'done': 'your finished quests', 'standings': 'your standings', 'place': 'where you are and your inn',
       'items': 'item names', 'friends': 'your friends list', 'all': 'anything about you'}
REMOVABLE = ['gear', 'prof', 'bags', 'quests', 'money']
ALLOW = re.compile(r'--\s*gate-allow-silent:\s*(\S+)\s+(\S+\s+\S+.*)')
ALLOW_WRONG = re.compile(r'--\s*gate-allow-wrong:\s*(\S+)\s+(\S+\s+\S+.*)')   # (may turn wrong, may never be lost)
EMPTY = {'0', '', '{}', 'false'}
SKIP = re.compile(r'\.(debug|dbg|tmp)(?=[.\[]|$)', re.I)      # a developer's dump, not the player's data
STAMP = re.compile(r'(?<!\d)1[78]\d{8}(?!\d)')              # a time inside a string: when it was noted, not what
T0 = 1796480000                                            # (loadtest.py's clock)


def flat(text):
    out = {}
    for ln in text.split('\n'):
        if ln:
            p, k, v = ln.split('\t', 2)
            if not SKIP.search(p):
                out[p] = STAMP.sub('<time>', v) if k == 's' else v
    return out


def is_time(v):
    try:
        return 1.7e9 < float(v) < 2.2e9
    except ValueError:
        return False


def made_of(path):
    """The saved table a path is about, for one line per table: numbers in it become [n]."""
    return re.sub(r'\[-?[\d.e+]+\]', '[n]', path)


def wrong(before, control, got):
    """[(what, path, was, now)] saved values that are neither the last ones nor the true ones."""
    out = []
    for p in before.keys() | control.keys():
        b, c, g = before.get(p), control.get(p), got.get(p)
        if g is not None and (g == b or g == c):
            continue
        if g is None:
            if b is None or c is None:      # new in the control, or meant to go: not saved yet / gone is right
                continue
            out.append(('gone', p, c, None))
        elif g in EMPTY and (b if b is not None else c) not in EMPTY:
            out.append(('emptied', p, b if b is not None else c, g))
        elif is_time(g) and (is_time(b or '') or is_time(c or '')):
            continue
        else:
            out.append(('changed', p, b if b is not None else c, g))
    for p in got.keys() - before.keys() - control.keys():
        out.append(('made up', p, None, got[p]))
    # an emptied table: its values are "gone" and it is a new "{}"; say it once
    gone = {p for w, p, *_ in out if w == 'gone'}
    keep = []
    for w, p, was, now in out:
        if w == 'made up' and now == '{}':
            if any(q.startswith(p) for q in gone):
                continue
            continue_ok = not any(q.startswith(p + '.') or q.startswith(p + '[') for q in before)
            if continue_ok:
                continue
        keep.append((w, p, was, now))
    return keep


class Pool:
    """Run scenarios as forks of one exact copy of the game, a few at a time."""
    def __init__(self, n=None):
        self.n = n or min(4, os.cpu_count() or 1)

    def map(self, jobs):
        """jobs: [(key, fn)]; {key: what fn returned (or an Exception)}"""
        res, live = {}, {}
        jobs = list(jobs)
        tmp = tempfile.mkdtemp(prefix='gate-logout-')
        sys.stdout.flush(); sys.stderr.flush()
        while jobs or live:
            while jobs and len(live) < self.n:
                key, fn = jobs.pop(0)
                path = os.path.join(tmp, str(len(res) + len(live)) + '-' + str(len(jobs)))
                pid = os.fork()
                if pid == 0:
                    code = 0
                    try:
                        r = fn()
                    except BaseException as e:   # noqa
                        r = RuntimeError(f'{type(e).__name__}: {e}'); code = 1
                    with open(path, 'wb') as f:
                        pickle.dump(r, f)
                    os._exit(code)
                live[pid] = (key, path)
            pid, _ = os.wait()
            if pid in live:
                key, path = live.pop(pid)
                try:
                    res[key] = pickle.load(open(path, 'rb')); os.remove(path)
                except Exception as e:
                    res[key] = RuntimeError(f'no result: {e}')
        os.rmdir(tmp)
        return res


def run(addon_dir, svs=(), player=None, with_dirs=(), kinds=KINDS):
    """Every scenario; {'before':.., 'base': {...}, 'rows': [(scene, kind, mode, [(what, path, was, now)])], 'stale': ...}"""
    import contracts as CT, fingerprint as FP, loadtest as LT
    meta = CT.toc_of(addon_dir)[1]
    names = meta['SavedVariables'] + meta['SavedVariablesPerCharacter']
    if not names:
        return None
    dirs = [addon_dir] + list(with_dirs)
    pool = Pool()
    tmp = tempfile.mkdtemp(prefix='gate-logout-sv-')
    rep = None
    if player:
        class Quiet:
            def note(self, *_): pass
            err = note

            def warn(self, w):   # (a made-up player that can't be read must not turn into the usual one without a word)
                if os.path.dirname(os.path.abspath(player)) == os.path.join(HERE, 'saves'):
                    raise ValueError(w)
        rep = Quiet()

    day0 = 0      # the clock starts after the newest time in the given saves: an addon never writes back in time
    for p in svs:
        ts = [int(x) for x in STAMP.findall(FP.read(p)) if int(x) < T0 + 400 * 86400]
        day0 = max([day0] + [t + 3600 - T0 for t in ts])

    def boot(sv, hours):
        import together as TG
        lua, game, ns = TG.boot(dirs, svs=sv, player=player, rep=rep, login=False, pre=f'{WORLD}\nGAME.day = {day0 + hours * 3600}')
        return lua, game, lua.table_from(ns), lua.table_from(names)

    # 1. a first session fills the save
    def fill():
        lua, game, ns, sn = boot(list(svs), 0)
        game.Login(ns, False); game.Timers(6); game.Play(); game.Logout()
        return game.SaveText(sn), [LT.first_line(game.errors[i].err) for i in range(1, len(game.errors) + 1)]
    seed = os.path.join(HERE, 'saves', os.path.basename(os.path.normpath(addon_dir)) + '.lua')   # (a player of some weeks)
    svs = ([seed] if os.path.exists(seed) else []) + list(svs)
    text = pool.map([('fill', fill)])['fill']
    if isinstance(text, Exception):
        raise text
    text, played = text
    sv1 = os.path.join(tmp, 'saved.lua')
    open(sv1, 'w', encoding='utf-8', errors='surrogateescape').write(text)

    # 2. the second session, from that save: forked at each moment
    lua, game, ns, sn = boot([sv1], 3)
    F = lambda: flat(game.Flat(sn))
    saved = F()

    def silence(kind, mode):
        lua.eval('function(g, ks, m) for i = 1, #ks do g.silent[ks[i]] = m end end')(
            game, lua.table_from(SURE if kind == 'all' else [kind] if kind else []), mode)

    def speak():
        lua.eval('function(g) for k in pairs(g.silent) do g.silent[k] = nil end end')(game)

    def errs():
        return [LT.first_line(game.errors[i].err) for i in range(1, len(game.errors) + 1)]

    def back(kind):   # the game answers again (with the events it sends at a login), you play on, then a real, silent logout
        speak()
        lua.eval('''function(g) for _, e in ipairs({ "SPELLS_CHANGED", "SKILL_LINES_CHANGED", "QUEST_LOG_UPDATE", "BAG_UPDATE_DELAYED", "ZONE_CHANGED_NEW_AREA",
          "UPDATE_FACTION", "PLAYER_TALENT_UPDATE", "TRAIT_CONFIG_LIST_UPDATED", "CHARACTER_POINTS_CHANGED" }) do g.Fire(e) end; g.Fire("UNIT_INVENTORY_CHANGED", "player") end''')(game)
        game.Timers(8)
        if kind:
            silence('all', 'zero')
        game.Logout()

    def login(kind, mode, reload):
        def f():
            silence(kind, mode)
            game.Login(ns, reload); game.Timers(3)
            mid = F()
            back(kind)
            return mid, F(), errs()
        return f
    jobs = [((scene, k, 'zero'), login(k, 'zero', scene == 'reload'))
            for scene in ('login', 'reload') for k in ([None, 'all'] + (kinds if scene == 'login' else []))]
    early = pool.map(jobs)

    game.Login(ns, False); game.Timers(6); lua.eval('function(g) for _, e in ipairs(g.W.CHANGED) do if type(e) == "table" then g.Fire(unpack(e)) else g.Fire(e) end end end')(game); game.Timers(5)
    before = F()

    def logout(kind, mode):
        def f():
            silence(kind, mode); game.Logout(); return F(), errs()
        return f

    def screen(kind, mode):
        def f():
            silence(kind, mode); game.Fire('PLAYER_LEAVING_WORLD'); game.Fire('PLAYER_ENTERING_WORLD', False, False)
            lua.eval('function(g) for _, e in ipairs({"QUEST_LOG_UPDATE","BAG_UPDATE_DELAYED","ZONE_CHANGED_NEW_AREA","UPDATE_FACTION","SKILL_LINES_CHANGED","SPELLS_CHANGED"}) do g.Fire(e) end end')(game)
            game.Timers(3); mid = F(); back(kind)
            return mid, F(), errs()
        return f

    def removed(ks, keep, quiet):
        def f():
            game.Timers(60)      # (you have played a while: a change now is yours, not the game still filling its lists)
            game.Remove(lua.table_from({k: True for k in ks}), keep)
            if quiet:
                silence('all', quiet)
            game.Logout()
            return F(), game.SaveText(sn), errs()
        return f
    jobs = [(('logout', None, ''), logout(None, 'nil'))]
    jobs += [(('logout', k, m), logout(k, m)) for k in ['all'] + kinds for m in ('nil', 'zero')]
    jobs += [(('screen', k, 'zero'), screen(k, 'zero')) for k in [None, 'all'] + kinds]
    for k in REMOVABLE:
        jobs += [(('less', k, ''), removed([k], 1, None)), (('less', k, 'silent'), removed([k], 1, 'zero')), (('none', k, ''), removed([k], 0, None))]
    late = pool.map(jobs)

    rows, bad = [], []
    ctl = late[('logout', None, '')]
    said = [] if isinstance(ctl, Exception) else [(w, p, was, now) for w, p, was, now in wrong(before, before, ctl[0]) if w in ('gone', 'emptied')]
    rows.append(('any logout', '', '', said))
    get = lambda d, key: d.get(key)
    for key, r in list(early.items()) + list(late.items()):
        if isinstance(r, Exception):
            bad.append((key, str(r)))
    ok = lambda r: not isinstance(r, Exception)
    c = late[('logout', None, '')]
    for (s, k, m), r in late.items():
        if s == 'logout' and k and ok(r) and ok(c):
            rows.append(('logout', k, m, wrong(before, c[0], r[0])))
    known = {x[1] for row in rows for x in row[3]}   # (already said for the logout: the other moments end in one too)
    for scene in ('login', 'reload', 'screen'):
        src = late if scene == 'screen' else early
        c = src[(scene, None, 'zero')]
        b = before if scene == 'screen' else saved
        for (s, k, m), r in src.items():
            if s != scene or k is None or not ok(r) or not ok(c):
                continue
            end = [x for x in wrong(b, c[1], r[1]) if x[1] not in known]
            rows.append((scene, k, m, end))
            mids = [x for x in wrong(b, c[0], r[0]) if x[1] not in {e[1] for e in end}]
            rows.append((scene + '-quit', k, m, mids))
    # 3. a real "now empty"
    stale = []
    for k in REMOVABLE:
        less, quiet, none = (late[(x, k, y)] for x, y in (('less', ''), ('less', 'silent'), ('none', '')))
        if not (ok(less) and ok(quiet) and ok(none)):
            continue
        full = late[('logout', None, '')][0]
        left = {p for p, v in full.items() if p in before and less[0].get(p) != v and (p not in less[0] or less[0][p] in EMPTY)}   # what follows the player
        late_keep = sorted(p for p in left if quiet[0].get(p) == full[p])
        if late_keep:
            stale.append(('silent logout', k, [(p, full[p]) for p in late_keep], quiet[1]))
        still = sorted(p for p in left if none[0].get(p) == full[p])
        if still:
            stale.append(('last one', k, [(p, full[p]) for p in still], none[1]))
    # does the next login put it right? (the game answers then, with what is really there)
    def heal(kind, keep, text, paths):
        def f():
            p = os.path.join(tmp, f'heal-{kind}-{keep}-{os.getpid()}.lua')
            open(p, 'w', encoding='utf-8', errors='surrogateescape').write(text)
            lua2, game2, ns2, sn2 = boot([p], 6)
            lua2.eval('function(g, k, n) local f = g.Fire; g.Fire = function() end; local t = g.Timers; g.Timers = function() end; g.Remove({ [k] = true }, n); g.Fire = f; g.Timers = t end')(game2, kind, keep)
            game2.Login(ns2, False); game2.Timers(60); game2.Logout()
            now = flat(game2.Flat(sn2))
            return [q for q, v in paths if now.get(q) == v]
        return f
    hl = pool.map([((how, k), heal(k, 1 if how == 'silent logout' else 0, text, ps)) for how, k, ps, text in stale])
    stale = [(how, k, ps, hl[(how, k)]) for how, k, ps, _ in stale]
    import shutil
    shutil.rmtree(tmp, ignore_errors=True)
    return {'played': played, 'n': len(saved), 'rows': rows, 'stale': stale, 'bad': bad, 'before': before, 'errs': {str(k): (r[-1] if ok(r) else [str(r)]) for k, r in list(early.items()) + list(late.items())}}


def run_all(addon_dir, svs=(), player=None, with_dirs=()):
    """run(), and once more as the character in saves/<Addon>.player.lua where there is one: a state of the player that
    the usual stand-in, and a real player's file, may never be in (jj Guide's kept step: only below level 60)."""
    r = run(addon_dir, svs, player, with_dirs)
    two = os.path.join(HERE, 'saves', os.path.basename(os.path.normpath(addon_dir)) + '.player.lua')
    if r and os.path.exists(two):
        x = run(addon_dir, (), two, with_dirs)
        r['n'] = max(r['n'], x['n'])
        r['played'] += x['played']; r['rows'] += x['rows']; r['stale'] += x['stale']; r['bad'] += x['bad']
        for k, e in x['errs'].items():
            r['errs'][k] = r['errs'].get(k, []) + e
    return r


WHEN = {'login': 'a login', 'reload': 'a /reload', 'screen': 'a loading screen'}


def grouped(items):
    """[(what, path, was, now)] -> {saved table, in words: items}: siblings share one line ("profs.*")."""
    out, fam = {}, {}
    for it in items:
        p = made_of(it[1])
        fam.setdefault(re.sub(r'(\.[^.\[\]]+|\[n\])$', '', p), []).append((p, it))
    for parent, its in fam.items():
        for p, it in its:
            out.setdefault(parent + '.*' if len(its) > 1 else p, []).append(it)
    return {re.sub(r'\.Tester-Stand-in(?=[.\[]|$)', '.<you>', k): v for k, v in out.items()}


def example(it):
    w, p, was, now = it
    cut = lambda v: (v[:40] + '...') if v is not None and len(v) > 43 else v
    return f'{re.split(r"[.]", p)[-1][-50:]}: {cut(was)} -> {"nothing" if now is None else cut(now) or "empty"}'


def check(addon_dir, rep, svs=(), player=None, with_dirs=()):
    """The gate's own call. Errors: gone or emptied while everything about you is silent (what a real logout does, and the
    board's rule for the first seconds after a login, a /reload or a loading screen), and a real "now empty" that even
    the next login does not save. Warnings: lost when only one kind of answer is missing, lost only if you leave within
    those seconds, and saved values that turn wrong instead of empty."""
    try:
        r = run_all(addon_dir, svs, player, with_dirs)
    except Exception as e:   # noqa
        rep.err(f'saved data at logout: the check could not run ({type(e).__name__}: {str(e)[:200]})')
        return
    if not r:
        return
    # (jj Market 0.9.202, Jun's play 25 Dec: its window at the bank stopped with an error. This play had a full bank and heard such errors, and nobody was told)
    for e in list(dict.fromkeys(r['played']))[:5]:
        rep.err(f'played with things in the bags, bank, mailbox and auction house: {e[:300]}')
    for key, e in r['bad'][:3]:
        rep.err(f'saved data at logout: the case {key} could not run ({e[:200]})')
    src = '\n'.join(open(os.path.join(b, f), encoding='utf-8', errors='replace').read()
                    for b, _, fs in os.walk(addon_dir) for f in fs if f.endswith('.lua'))
    allowed = [(m.group(1), m.group(2)) for m in ALLOW.finditer(src)]
    allow_wrong = [(m.group(1), m.group(2)) for m in ALLOW_WRONG.finditer(src)]
    plain = lambda p: re.sub(r'\.Tester-Stand-in(?=[.\[]|$)', '.<you>', made_of(p))

    def meant(name, items=(), wrong=False):
        n = name[:-2] if name.endswith('.*') else name
        for a, _ in allowed + (allow_wrong if wrong else []):
            if a.endswith('.*'):   # (X.* = everything under X, however deep)
                a = a[:-2]
                under = re.compile(r'(?:^|\.)' + re.escape(a) + r'(?:[.\[]|$)')
                if under.search(n) or (items and all(under.search(plain(i[1])) for i in items)):
                    return True
            if n == a or n.endswith('.' + a) or (items and all(plain(i[1]).endswith('.' + a) or plain(i[1]) == a for i in items)):
                return True
        return False
    single, hard, soft, quit_, wrongs, brief = {}, {}, {}, {}, {}, {}
    for scene, k, m, ws in r['rows']:
        base = scene.replace('-quit', '')
        for it in ws:
            loss = it[0] in ('gone', 'emptied')
            if k and k != 'all' and loss:
                single.setdefault(it[1], set()).add(k)
            if scene.endswith('-quit'):
                (quit_ if loss else brief).setdefault(it[1], (it, base))
            elif not loss:
                wrongs.setdefault(it[1], (it, base))
            elif k in ('all', ''):
                hard.setdefault(it[1], (it, []))[1].append(base)
            else:
                soft.setdefault(it[1], (it, []))[1].append(base)
    soft = {p: v for p, v in soft.items() if p not in hard}
    quit_ = {p: v for p, v in quit_.items() if p not in hard and p not in soft}

    def kinds_of(items):
        ks = [k for k in KINDS if any(k in single.get(i[1], ()) for i in items)]
        return ', '.join(SAY[k] for k in ks[:3]) or 'anything about you'

    def scenes_of(d, items):
        ss = {s for i in items for s in d[i[1]][1]}
        ss = [s for s in ('any logout', 'logout', 'login', 'reload', 'screen') if s in ss]
        if 'any logout' in ss:
            return 'at every logout'
        return 'at logout' if 'logout' in ss else 'for good when the game is still silent 3 s after ' + ' or '.join(WHEN[s] for s in ss)
    for d, say, tail in ((hard, rep.err, ''), (soft, rep.warn, ' (only when that answer alone is missing)')):
        for name, items in sorted(grouped([v[0] for v in d.values()]).items()):
            if meant(name, items):
                continue
            n = f'{len(items)} values' if len(items) > 1 else '1 value'
            say(f'saved data is lost {scenes_of(d, items)}: {name} ({n}, e.g. {example(items[0])}) when the game does not answer '
                f'{kinds_of(items)}{tail}. Keep the last save when the answer is empty; meant: "-- gate-allow-silent: {name} <why>"')
    q = {n: i for n, i in grouped([v[0] for v in quit_.values()]).items() if not meant(n, i)}
    if q:
        rep.warn('saved data is lost if the player leaves within 3 s of a login or loading screen while the game is silent: '
                 + ', '.join(f'{n} ({len(i)})' for n, i in sorted(q.items())[:6]) + (f' and {len(q) - 6} more' if len(q) > 6 else ''))
    w = {n: i for n, i in grouped([v[0] for v in wrongs.values()]).items() if not meant(n, i, True)}
    if w:
        rep.warn('saved values turn wrong (not empty) when the game is silent: '
                 + '; '.join(f'{n} ({example(i[0])})' for n, i in sorted(w.items())[:4]) + (f' and {len(w) - 4} more' if len(w) > 4 else ''))
    b = {n: i for n, i in grouped([v[0] for p, v in brief.items() if p not in hard and p not in soft and p not in wrongs]).items() if not meant(n, i, True)}
    if b:
        rep.warn('saved values are wrong (not empty) if the player leaves within 3 s of a login or loading screen while the game is silent: '
                 + '; '.join(f'{n} ({example(i[0])})' for n, i in sorted(b.items())[:4]) + (f' and {len(b) - 4} more' if len(b) > 4 else ''))
    # the other way round: what the player really got rid of
    WHAT = {'gear': 'gear taken off', 'prof': 'a dropped profession', 'bags': 'items gone from the bags', 'quests': 'quests that left the log', 'money': 'gold spent'}
    for how, k, ps, healed in r['stale']:
        still = [p for p in healed] if not isinstance(healed, Exception) else [p for p, _ in ps]
        was = dict(ps)
        for name, items in sorted(grouped([('stays', p, was[p], was[p]) for p, _ in ps]).items()):
            if meant(name, items):
                continue
            held = [i for i in items if i[1] in still]
            txt = (f'{WHAT[k]} never leaves the save{" when it was the last one" if how == "last one" else ""}: {name} '
                   f'({len(held or items)}, e.g. {items[0][1].split(".")[-1][-50:]} = {str(items[0][2])[:40]})')
            if held:
                rep.err(txt + ', also after the next login. "Keep the old when it reads empty" needs an exception for a change made while playing')
            else:
                rep.warn(txt.replace('never leaves', 'leaves') + ' only at the next login')
    rep.note(f'saved data at logout, login, /reload and loading screens: {r["n"]} saved values looked at'
             + (' (so few that a pass proves little)' if r["n"] < 10 else '')
             + (f'; meant: {", ".join(a for a, _ in allowed + allow_wrong)}' if allowed + allow_wrong else ''))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('addon'); ap.add_argument('--sv', action='append', default=[]); ap.add_argument('--player')
    ap.add_argument('--verbose', action='store_true')
    a = ap.parse_args()
    t0 = time.time()
    r = run_all(a.addon, a.sv, a.player)
    if not r:
        print('no saved variables'); sys.exit(0)
    print(os.path.basename(a.addon.rstrip('/')), 'saved values', r['n'], 'bad', r['bad'][:4], f'{time.time() - t0:.1f}s')
    agg = {}
    for scene, k, m, ws in r['rows']:
        for w, p, was, now in ws:
            agg.setdefault((scene, w, made_of(p)), {'k': set(), 'ex': (p, was, now), 'n': set()})
            agg[(scene, w, made_of(p))]['k'].add(k + ':' + m); agg[(scene, w, made_of(p))]['n'].add(p)
    for (scene, w, p), d in sorted(agg.items()):
        print(f'  {scene:12} {w:8} {p[:80]} x{len(d["n"])}  {",".join(sorted(d["k"]))[:90]}  e.g. {str(d["ex"][0])[-60:]}: {str(d["ex"][1])[:50]} -> {str(d["ex"][2])[:50]}')
    for how, k, ps, h in r['stale']:
        print(f'  STALE {how} {k}: {len(ps)} e.g. {ps[:3]}  after next login still: {h if isinstance(h, Exception) else len(h)}')
    for e in dict.fromkeys(r['played']): print('  ERROR while playing', e[:300])
    if a.verbose:
        for k, e in r['errs'].items():
            if e: print('   err', k, sorted(set(e))[:4])
