-- the game's own windows and screen pieces with the sizes and places Forever's files give them (Modern layout). GAME, G: as in PRE
-- approx = true: the size or place is not in the files word for word (judge.py writes "approx" beside what touches it)
G.UIParent.__scale = 1
local U = G.UIParent
local BZ = {}   -- name -> { frame, kind = "hud" or "panel", approx }
GAME.BZ = BZ
local function own(name, kind, strata, approx, parent)
  local f = G[name]
  if type(f) ~= "table" or not rawget(f, "__kind") then f = GAME.NewWidget("Frame", name, parent or U); rawset(G, name, f) end
  if f.__parent == nil and name ~= "UIParent" then f.__parent = parent or U; f.__parent.__children[#f.__parent.__children + 1] = f end
  f.__addon = "Blizzard"; if strata then f.__strata = strata; f.__strataSet = true end
  BZ[name] = { f = f, kind = kind, approx = approx, name = name }
  return f
end
GAME.own = own
local function hud(name, w, h, strata, approx, ...) local f = own(name, "hud", strata, approx); f:SetSize(w, h); f:ClearAllPoints(); f:SetPoint(...); f.__shown = true; return f end
G.Minimap.__pts = {}
hud("MinimapCluster", 256, 256, "LOW", false, "TOPRIGHT", U, "TOPRIGHT", 0, 0)
G.Minimap:SetSize(198, 198); G.Minimap:SetPoint("TOP", G.MinimapCluster, "TOP", 10, -44); G.Minimap.__strata = "LOW"; G.Minimap.__strataSet = true
G.Minimap.__addon = "Blizzard"; G.Minimap.__parent = G.MinimapCluster; table.insert(G.MinimapCluster.__children, G.Minimap)
hud("PlayerFrame", 232, 100, "LOW", false, "BOTTOMRIGHT", U, "BOTTOM", -300, 250)
hud("TargetFrame", 232, 100, "LOW", false, "BOTTOMLEFT", U, "BOTTOM", 300, 250); G.TargetFrame.__shown = false
hud("PartyFrame", 120, 242, "LOW", false, "TOPLEFT", U, "TOPLEFT", 22, -147); G.PartyFrame.__shown = false
hud("ChatFrame1", 430, 170, "LOW", false, "BOTTOMLEFT", U, "BOTTOMLEFT", 35, 145)
-- the bottom row hangs on the menu buttons (32 x 40, 5 over each other; how many there are is up to the game's rules: 12 here),
-- twelve action buttons at its left, backpack, five bag places and the key ring at its right (45 high; the ring is 33 wide)
hud("MicroMenu", 329, 40, "MEDIUM", true, "BOTTOM", U, "BOTTOM", 116.5, 6)
hud("MainActionBar", 562, 45, "MEDIUM", true, "BOTTOMRIGHT", G.MicroMenu, "BOTTOMLEFT", -4.5, -4)
hud("BagsBar", 315, 45, "MEDIUM", true, "BOTTOMLEFT", G.MicroMenu, "BOTTOMRIGHT", 7, -4)
-- the buff frame always has room for 32 buffs, 11 a row (each 30 x 40 with 5 between, and the arrow that folds them), and says
-- that size to addons; what you see is only the buffs you have, from the right. How many is ours: 2 at level 1, 6 at 20, 14 at 60
hud("BuffFrame", 400, 135, "LOW", true, "TOPRIGHT", U, "TOPRIGHT", -255, -10)
do local seen = G.CreateFrame("Frame", nil, G.BuffFrame); seen.__addon = "Blizzard"; seen:SetPoint("TOPRIGHT", G.BuffFrame, "TOPRIGHT", 0, 0); BZ.BuffFrame.f = seen
  function GAME.BUFFS(n) local rows = math.ceil(n / 11); seen:SetSize(10 + 35 * math.min(n, 11), 45 * rows - 5) end
  GAME.BUFFS(6) end
hud("UIErrorsFrame", 512, 60, "HIGH", false, "TOP", U, "TOP", 0, -122); G.UIErrorsFrame.__shown = false
-- the cast bar has no place of its own: it stands 23 over the highest action bar (one bar and the experience bar here)
hud("PlayerCastingBarFrame", 208, 11, "HIGH", true, "BOTTOM", U, "BOTTOM", 0, 90); G.PlayerCastingBarFrame.__shown = false
local T = hud("ObjectiveTrackerFrame", 260, 330, "LOW", false, "TOPRIGHT", U, "TOPRIGHT", -5, -260)
-- windows: size, area and pushable as in uipanelwindows.lua and each window's own file. x = further from the left, extra = the
-- room it asks for beside its size, fit = made smaller until it fits with that much room around it (checkFit)
local P = {
  AuctionHouseFrame = { 800, 538, "doublewide", 0, x = 20 }, MerchantFrame = { 336, 444, "left", 0 }, ClassTrainerFrame = { 338, 424, "left", 0 },
  MailFrame = { 338, 424, "left", 0 }, CharacterFrame = { 631, 484, "left", 3, extra = 82 }, PlayerSpellsFrame = { 577, 720, "left", 3, fit = { 200, 140 } },
  ProfessionsFrame = { 673, 594, "left", 1, x = 35, extra = 77, fit = { 20, 20 } }, ProfessionsBookFrame = { 575, 545, "left", 1 }, WorldMapFrame = { 1035, 534, "left", 0, high = true },
  QuestFrame = { 338, 496, "left", 0 }, GossipFrame = { 338, 496, "left", 0 },
}
-- a window that opens comes in front of everything on its layer, with all it holds (Raise, toplevel)
local raised = 0
local function raise(f) raised = raised + 400; f.__raise = raised end
local function lv0(w) if w.__levelSet then return w.__level end; local p = w.__parent; if type(p) == "table" and p.__kind then return lv0(p) + 1 end return 1 end
function GAME.Level(w) local up, x = 0, w; while type(x) == "table" and x.__kind do if x.__raise then up = x.__raise; break end; x = x.__parent end return lv0(w) + up end
for n, d in pairs(P) do local f = own(n, "panel", d.high and "HIGH" or "MEDIUM", d.approx); f:SetSize(d[1], d[2]); f.__shown = false; f.__toplevel = true end
G.ProfessionsFrame.__strata, G.PlayerSpellsFrame.__strata = "MEDIUM", "MEDIUM"
-- parts of those windows the addons hang things on
local function part(p, key, name, w, h, ...) local f = G.CreateFrame("Button", name, p); f.__addon = "Blizzard"; f:SetSize(w, h); f:SetPoint(...); if key then rawset(p, key, f) end; return f end
part(G.ClassTrainerFrame, "TrainButton", "ClassTrainerTrainButton", 80, 22, "BOTTOMRIGHT", G.ClassTrainerFrame, "BOTTOMRIGHT", 0, 0)
part(G.MailFrame, nil, "MailFrameTab1", 70, 32, "BOTTOMLEFT", G.MailFrame, "BOTTOMLEFT", 14, -30); part(G.MailFrame, nil, "MailFrameTab2", 90, 32, "LEFT", G.MailFrameTab1, "RIGHT", -8, 0)
local inbox = part(G.MailFrame, nil, "InboxFrame", 338, 424, "TOPLEFT", G.MailFrame, "TOPLEFT", 0, 0)
part(inbox, "OpenAllMail", "OpenAllMail", 120, 24, "CENTER", inbox, "BOTTOM", 0, 26)
part(G.MerchantFrame, nil, "MerchantFrameTab1", 70, 32, "TOPLEFT", G.MerchantFrame, "BOTTOMLEFT", 11, 2); part(G.MerchantFrame, nil, "MerchantFrameTab2", 70, 32, "LEFT", G.MerchantFrameTab1, "RIGHT", -8, 0)
G.MerchantFrame.selectedTab, G.MerchantFrame.numTabs = 1, 2
part(G.CharacterFrame, nil, "PaperDollFrame", 398, 484, "TOPLEFT", G.CharacterFrame, "TOPLEFT", 0, 0)
part(G.ProfessionsFrame, "CraftingPage", nil, 673, 594, "TOPLEFT", G.ProfessionsFrame, "TOPLEFT", 0, 0)
do local f, last = G.ProfessionsFrame, nil; f.rightProfessionTabs = {}   -- its tabs hang outside, down the right side: all professions, then each of yours
  for i = 1, 4 do
    local t = last and part(f, "Professions" .. (i - 1) .. "Tab", nil, 44, 48, "TOPLEFT", last, "BOTTOMLEFT", 0, -2) or part(f, "ProfessionsOverviewTab", nil, 44, 48, "TOPLEFT", f, "TOPRIGHT", 0, -60)
    if last then f.rightProfessionTabs[i - 1] = t end; last = t end
  local all = part(f, nil, "ProfessionTabs", 44, 4 * 50 - 2, "TOPLEFT", f, "TOPRIGHT", 0, -60); all.__mouse = false; BZ.ProfessionTabs = { f = all, kind = "panel", name = "ProfessionTabs" } end
local sb = part(G.PlayerSpellsFrame, "SpellBookFrame", nil, 574, 702, "BOTTOMLEFT", G.PlayerSpellsFrame, "BOTTOMLEFT", 0, 4); sb.__shown = false
-- the panel manager, short: left first, the next to its right when it fits, doublewide takes the left two places
local open = {}
local LEFT, TOP, BUFFER = 16, -116, 80
local function wid(n) return (G[n]:GetWidth() + (P[n].extra or 0)) * G[n]:GetScale() end
local function fit(n) local r, f = P[n].fit, G[n]; if r then f:SetScale(math.min(1, U.__w / (f:GetWidth() + (P[n].extra or 0) + r[1]), U.__h / (f:GetHeight() + r[2]))) end end
local function place()
  local x = LEFT
  for i, n in ipairs(open) do
    local d, f = P[n], G[n]; local sc = f:GetScale()
    local y = TOP; local bottom = U.__h + y - f:GetHeight() * sc
    if bottom < 140 then y = math.min(y + (140 - bottom), -10) end
    f:ClearAllPoints()
    if d[3] == "center" then f:SetPoint("TOP", U, "TOP", 0, y / sc) else f:SetPoint("TOPLEFT", U, "TOPLEFT", (x + (d.x or 0) + (i > 1 and 32 or 0)) / sc, y / sc) end
    x = x + wid(n) + (d.x or 0) + (i > 1 and 32 or 0)
  end
end
GAME.openPanels = open
function GAME.OPEN(n)
  local d, f = P[n], G[n]
  for _, o in ipairs(open) do if o == n then return end end
  fit(n)
  if #open > 0 then
    local fits = true
    local total = LEFT + wid(n) + 32; for _, o in ipairs(open) do total = total + wid(o) + (P[o].x or 0) end
    local push = false; for _, o in ipairs(open) do if P[o][4] > 0 then push = true end end
    if not (push or d[4] > 0) or total > U.__w - BUFFER then fits = false end
    if not fits then for i = #open, 1, -1 do local o = open[i]; table.remove(open, i); G[o]:Hide() end end
  end
  local at = #open + 1
  for i, o in ipairs(open) do if P[o][4] > d[4] then at = i; break end end
  table.insert(open, at, n); place(); raise(f); f:Show(); place()
end
function GAME.CLOSE(n) for i, o in ipairs(open) do if o == n then table.remove(open, i); break end end; G[n]:Hide(); place() end
function GAME.TALENTS(on) local d, f = P.PlayerSpellsFrame, G.PlayerSpellsFrame; if on then for i = #open, 1, -1 do G[open[i]]:Hide(); open[i] = nil end; d[3] = "center"; f:SetSize(1218, 708); GAME.OPEN("PlayerSpellsFrame") else GAME.CLOSE("PlayerSpellsFrame"); d[3] = "left"; f:SetSize(577, 720) end end
G.ShowUIPanel = function(f) for n in pairs(P) do if G[n] == f then return GAME.OPEN(n) end end; f:Show() end
G.HideUIPanel = function(f) for n in pairs(P) do if G[n] == f then return GAME.CLOSE(n) end end; f:Hide() end
G.GetUIPanel = function(w) local f = open[1] and P[open[1]][3] == "doublewide"
  if w == "doublewide" then return f and G[open[1]] or nil end
  local i = ({ left = 1, center = 2, right = 3 })[w]; if not i then return nil end; if f then i = i == 3 and 2 or 99 end
  return open[i] and G[open[i]] or nil end
-- bags (containerframe.lua): bottom right corner, x 10, y 85, upward, the next column 11 left; smaller down to 0.75 when they don't fit.
-- one window per bag (4 columns) is the game's first setting, "one" = all in one window (10 columns)
local cb = own("ContainerFrameCombinedBags", "panel", "MEDIUM", false); cb:SetSize(430, 7 * 42 - 5 + 75 + 17); cb.__shown = false
local cbm = part(cb, "MoneyFrame", nil, 160, 17, "BOTTOMLEFT", cb, "BOTTOMLEFT", 8, 8); cbm:SetPoint("BOTTOMRIGHT", cb, "BOTTOMRIGHT", -8, 8)
local BH = { 4 * 42 - 5 + 57 + 17 + 26 }; for i = 2, 5 do BH[i] = 4 * 42 - 5 + 57 end   -- (16 slots each; the backpack has the search box and the money)
local bagf = {}
for i = 1, 5 do local c = own("ContainerFrame" .. i, "panel", "MEDIUM", false); c:SetSize(178, BH[i]); c.__shown = false; bagf[i] = c end
part(bagf[1], "MoneyFrame", nil, 160, 17, "BOTTOMLEFT", bagf[1], "BOTTOMLEFT", 8, 8):SetPoint("BOTTOMRIGHT", bagf[1], "BOTTOMRIGHT", -8, 8)
GAME.oneBag = false
local function bagPlace()
  local sc = 1
  while sc > 0.75 do   -- (as GetContainerScale)
    local free, col, force = U.__h / sc - 85 / sc, 1, false
    local left = U.__w - 10 / sc
    for i, h in ipairs(BH) do if free < h then if h > U.__h / sc - 85 / sc then force = true; break end; col = col + 1; left = U.__w - col * 178 * sc - 10 / sc; free = U.__h / sc - 85 / sc end; free = free - h end
    if force or left < 0 then sc = sc - 0.01 else break end
  end
  local free, prev, first = (U.__h - 85) / sc, nil, nil
  for i, f in ipairs(bagf) do f:SetScale(sc); f:ClearAllPoints()
    if i == 1 then f:SetPoint("BOTTOMRIGHT", U, "BOTTOMRIGHT", -10 / sc, 85 / sc); first = f
    elseif free < BH[i] then free = (U.__h - 85) / sc; f:SetPoint("BOTTOMRIGHT", first, "BOTTOMLEFT", -11, 0); first = f
    else f:SetPoint("BOTTOMRIGHT", prev, "TOPRIGHT", 0, 8) end
    prev = f; free = free - BH[i] end
  cb:ClearAllPoints(); cb:SetPoint("BOTTOMRIGHT", U, "BOTTOMRIGHT", -10, 85)
end
bagPlace()
local bagsOn = false
G.OpenAllBags = function() bagsOn = true; if GAME.oneBag then raise(cb); cb:Show() else for _, f in ipairs(bagf) do raise(f); f:Show() end end end
G.CloseAllBags = function() bagsOn = false; for _, f in ipairs(bagf) do f:Hide() end; cb:Hide() end
G.ToggleAllBags = function() if bagsOn then G.CloseAllBags() else G.OpenAllBags() end end; G.IsBagOpen = function() return bagsOn end
-- what is in them, and what things are
local IT = { [2589] = { "Linen Cloth", 1, 5, 7, 5, 20, 13 }, [2592] = { "Wool Cloth", 1, 15, 7, 5, 20, 33 }, [818] = { "Tigerseye", 2, 15, 7, 4, 20, 100 }, [2447] = { "Peacebloom", 1, 5, 7, 9, 20, 10 }, [4865] = { "Ruined Pelt", 0, 5, 15, 0, 5, 5 },
  [3300] = { "Rabbit's Foot", 0, 5, 15, 0, 5, 12 }, [5503] = { "Clam Meat", 1, 15, 7, 8, 10, 16 }, [3192] = { "Short Bastard Sword", 1, 19, 2, 8, 1, 850 }, [6551] = { "Soldier's Boots of the Monkey", 2, 18, 4, 3, 1, 640 }, [6948] = { "Hearthstone", 1, 1, 15, 0, 1, 0 },
  [159] = { "Refreshing Spring Water", 1, 1, 0, 5, 20, 1 }, [1179] = { "Ice Cold Milk", 1, 15, 0, 5, 20, 6 }, [2320] = { "Coarse Thread", 1, 1, 7, 0, 20, 2 }, [7361] = { "Pattern: Herbalist's Gloves", 2, 27, 9, 2, 1, 450 }, [16321] = { "Grimoire of Firebolt (Rank 3)", 1, 18, 9, 0, 1, 1250 } }
local BAG = { { 6948, 1 }, { 2592, 14 }, { 2589, 20 }, { 818, 2 }, { 2447, 7 }, { 4865, 3 }, { 3300, 5 }, { 5503, 4 }, { 3192, 1 }, { 6551, 1 }, { 159, 11 } }
local function link(id) local d = IT[id]; return d and ("|cffffffff|Hitem:%d::::::::20:::::|h[%s]|h|r"):format(id, d[1]) end
local function info(x) local id = tonumber(x) or tonumber(tostring(x):match("item:(%d+)")); local d = IT[id]
  if not d then return nil end
  return d[1], link(id), d[2], d[3], math.min(d[3], 60), "Item", "Item", d[6], d[4] == 4 and "INVTYPE_FEET" or d[4] == 2 and "INVTYPE_2HWEAPON" or "", 134400, d[7], d[4], d[5], 0, 0 end
G.C_Item.GetItemInfo = info; if G.C_Item.IsItemDataCachedByID == nil then G.C_Item.IsItemDataCachedByID = function() return true end end
G.C_Item.GetItemNameByID = function(id) local d = IT[id]; return d and d[1] or nil end
G.C_Item.GetItemInfoInstant = function(x) local id = tonumber(x) or tonumber(tostring(x):match("item:(%d+)")); local d = IT[id]; if d then return id, "Item", "Item", "", 134400, d[4], d[5] end return id end
G.C_Item.GetItemCount = function(id) local n = 0; for i = 1, 16 do local b = BAG[i]; if b and b[1] == id then n = n + b[2] end end return n end
G.C_Container.GetContainerNumSlots = function(b) return b >= 0 and b <= 4 and 16 or 0 end
G.C_Container.GetContainerNumFreeSlots = function(b) return b == 0 and 5 or b >= 1 and b <= 4 and 16 or 0, 0 end
G.C_Container.GetContainerItemID = function(b, s) return b == 0 and BAG[s] and BAG[s][1] or nil end
G.C_Container.GetContainerItemLink = function(b, s) return b == 0 and BAG[s] and link(BAG[s][1]) or nil end
G.C_Container.GetContainerItemInfo = function(b, s) local x = b == 0 and BAG[s]; if not x then return nil end; local d = IT[x[1]]
  return { iconFileID = 134400, stackCount = x[2], isLocked = false, quality = d[2], isReadable = false, hasLoot = false, hyperlink = link(x[1]), isFiltered = false, hasNoValue = d[7] == 0, itemID = x[1], isBound = x[1] == 6948 } end
G.NUM_BAG_SLOTS, G.NUM_TOTAL_EQUIPPED_BAG_SLOTS = 4, 4
-- a vendor
local SELL = { 159, 1179, 2320, 7361 }; GAME.SELL = SELL
local AT = {}; GAME.AT = AT
G.GetMerchantNumItems = function() return AT.vendor and #SELL or 0 end
G.GetMerchantItemLink = function(i) return AT.vendor and SELL[i] and link(SELL[i]) or nil end
G.GetMerchantItemID = function(i) return AT.vendor and SELL[i] or nil end
G.C_MerchantFrame = { GetItemInfo = function(i) local d = AT.vendor and IT[SELL[i]]; if not d then return nil end; return { name = d[1], texture = 134400, price = d[7] * 4, stackCount = 1, numAvailable = -1, isPurchasable = true, isUsable = true, hasExtendedCost = false } end, GetNumJunkItems = function() return 2 end }
G.CanMerchantRepair = function() return true end; G.GetRepairAllCost = function() return 1840, true end
GAME.BAG, GAME.IT = BAG, IT
-- a trainer: Shadow Bolt 4, Corruption 3 ... (class) or recipes (profession)
local TR = { class = { { "Immolate", "Rank 3", 348, 20, 1100 }, { "Drain Life", "Rank 2", 689, 22, 1500 }, { "Rain of Fire", "Rank 1", 5740, 20, 2000 }, { "Demon Skin", "Rank 2", 696, 20, 2000 } },
  prof = { { "Heavy Woolen Cloak", "", 3844, 0, 400 }, { "Gray Woolen Shirt", "", 2406, 0, 250 }, { "Double-stitched Woolen Shoulders", "", 3848, 0, 450 } } }
GAME.TR = TR
G.GetNumTrainerServices = function() return AT.trainer and #TR[AT.trainer] or 0 end
G.GetTrainerServiceInfo = function(i) local t = AT.trainer and TR[AT.trainer][i]; if t then return t[1], t[4] <= 20 and "available" or "unavailable", 134400, t[4] end end
G.GetTrainerServiceCost = function(i) local t = AT.trainer and TR[AT.trainer][i]; return t and t[5] or 0, 0, 0 end
G.GetTrainerServiceLevelReq = function(i) local t = AT.trainer and TR[AT.trainer][i]; return t and t[4] or 0 end
G.IsTradeskillTrainer = function() return AT.trainer == "prof" end
-- tailoring and enchanting
G.GetProfessions = function() return 1, 2, nil, nil, nil end
G.GetProfessionInfo = function(i) if i == 1 then return "Tailoring", 136249, 105, 150, 0, 0, 197 elseif i == 2 then return "Enchanting", 136244, 88, 150, 0, 0, 333 end end
G.GetInboxNumItems = function() return AT.mail and 3 or 0, AT.mail and 3 or 0 end
G.GetInboxHeaderInfo = function(i) if AT.mail then return nil, nil, "Horde Auction House", "Auction successful: Wool Cloth (" .. i .. ")", 1200 * i, 0, 28, false, false, false, false, true, false end end
-- a group in a dungeon
G.IsInGroup = function() return AT.group and true or false end; G.GetNumGroupMembers = function() return AT.group and 5 or 0 end; G.GetNumSubgroupMembers = function() return AT.group and 4 or 0 end
G.IsInInstance = function() if AT.inst then return true, "party" end return false, "none" end
G.UnitAffectingCombat = function() return AT.fight and true or false end
-- your health, of 1 (AT.low = little left). In a fight the game hides it: an addon may only hand it a curve and give what comes back to SetAlpha
-- (jj Guide 0.3.168's healing item at 35%)
G.C_CurveUtil = G.C_CurveUtil or {}
G.C_CurveUtil.CreateCurve = function()
  local p = {}
  return { SetType = function() end, ClearPoints = function() p = {} end, AddPoint = function(_, x, y) p[#p + 1] = { x, y }; table.sort(p, function(a, b) return a[1] < b[1] end) end,
    Evaluate = function(_, x) local a = p[1]; for _, b in ipairs(p) do if x <= b[1] then if b[1] == a[1] then return b[2] end; return a[2] + (b[2] - a[2]) * (x - a[1]) / (b[1] - a[1]) end; a = b end; return a and a[2] or 0 end }
end
G.UnitHealthPercent = function(u, _, curve) local h = u == "player" and AT.low or 1; return curve and curve:Evaluate(h) or h end
G.UnitHealthMax = function() return AT.most or 520 end; G.UnitHealth = function(u) return math.floor((u == "player" and AT.low or 1) * G.UnitHealthMax(u)) end
IT[858] = { "Lesser Healing Potion", 1, 13, 0, 1, 5, 25 }
GAME.Low = function(on) AT.low = on and 0.3 or nil; BAG[16] = on and { 858, 3 } or nil end   -- (a potion that helps, too)
local MATE = { party1 = { "Grumlok", "WARRIOR", "Orc" }, party2 = { "Tahuna", "SHAMAN", "Tauren" }, party3 = { "Velsha", "PRIEST", "Troll" }, party4 = { "Mordrin", "ROGUE", "Undead" } }
do local ue, un, uc, ur, ug, up, uf = G.UnitExists, G.UnitName, G.UnitClass, G.UnitRace, G.UnitGUID, G.UnitIsPlayer, G.UnitFactionGroup
  G.UnitExists = function(u) if MATE[u] then return AT.group and true or false end return ue(u) end
  G.UnitName = function(u) if MATE[u] then return AT.group and MATE[u][1] or nil end return un(u) end
  G.UnitClass = function(u) if MATE[u] then if AT.group then return MATE[u][2]:sub(1, 1) .. MATE[u][2]:sub(2):lower(), MATE[u][2], 1 end return nil end return uc(u) end
  G.UnitRace = function(u) if MATE[u] then if AT.group then return MATE[u][3], MATE[u][3], 1 end return nil end return ur(u) end
  G.UnitGUID = function(u) if MATE[u] then return AT.group and "Player-1-0000000" .. u:sub(-1) or nil end return ug(u) end
  G.UnitIsPlayer = function(u) return u == "player" or (MATE[u] ~= nil and AT.group == true) end
  G.UnitFactionGroup = function(u) return "Horde", "Horde" end
  G.UnitInParty = function(u) return MATE[u] ~= nil and AT.group == true end end
do local a, b, c = G.C_Map.GetBestMapForUnit, G.C_Map.GetPlayerMapPosition, G.UnitPosition   -- in a dungeon the game gives no place
  G.C_Map.GetBestMapForUnit = function(...) if AT.inst then return nil end return a(...) end
  G.C_Map.GetPlayerMapPosition = function(...) if AT.inst then return nil end return b(...) end
  G.UnitPosition = function(...) if AT.inst then return nil end return c(...) end end
-- every jj window on the screen: { name, owner, l, b, r, t, strata, level, parent, words, cut, moves }
function GAME.LIST()
  local out = {}
  local ST = { "BACKGROUND", "LOW", "MEDIUM", "HIGH", "DIALOG", "FULLSCREEN", "FULLSCREEN_DIALOG", "TOOLTIP" }
  local function put(w, name, owner, kind, extra)
    local l, b, r, t = GAME.Rect(w); if not l then return end
    local p = w.__parent
    local x = { name = name, owner = owner, kind = kind, l = l, b = b, r = r, t = t, strata = (GAME.Strata(w)), level = GAME.Level(w), n = w.__n, parent = type(p) == "table" and tostring(rawget(p, "__name") or rawget(p, "__at") or "?") .. "/" .. tostring(rawget(p, "__addon")) .. "/" .. tostring(rawget(p, "__kind")) or "none", mouse = GAME.TakesMouse(w) and true or false, alpha = GAME.Alpha(w) }
    local h = p; while type(h) == "table" and rawget(h, "__kind") and h ~= U do if BZ[h.__name or ""] or h == G.Minimap then x.host = h.__name; break end; h = h.__parent end
    for k, v in pairs(extra or {}) do x[k] = v end
    out[#out + 1] = x
  end
  for n, z in pairs(BZ) do if GAME.Visible(z.f) and GAME.Alpha(z.f) > 0.05 then put(z.f, n, "Blizzard", z.kind, { approx = z.approx and true or false }) end end
  local KIND = { Frame = 1, Button = 1, ScrollFrame = 1, CheckButton = 1, GameTooltip = 1, StatusBar = 1, EditBox = 1, Slider = 1, ItemButton = 1, MessageFrame = 1 }
  for _, w in ipairs(GAME.Frames()) do
    local p = w.__parent
    if KIND[w.__kind] and w.__addon and w.__addon ~= "?" and w.__addon ~= "Blizzard" and GAME.Visible(w) and GAME.Alpha(w) > 0.05 then
      local root = not p or p == U or (type(p) == "table" and rawget(p, "__addon") ~= w.__addon)
      if root and w.__pts and next(w.__pts) then
        local wl, wb, wr, wt = GAME.Rect(w)
        if wl then
          local words, cut, pics, seen = {}, {}, 0, 0
          local sl, sb, sr, st; local xl, xb, xr, xt   -- what it draws (a frame without a size can hold something)
          local function go(f, d, clip)
            if d > 14 or seen > 6000 or not f.__shown or (f.__alpha or 1) < 0.05 then return end
            seen = seen + 1
            local k = f.__kind
            if k == "Texture" and f.__layer ~= "HIGHLIGHT" and not f.__never and (f.__atlas or f.__file or f.__color) or k == "FontString" and tostring(f.__text or "") ~= "" then
              local l, b, r, t = GAME.Rect(f)
              if l and next(f.__pts or {}) and r - l > 0.5 and t - b > 0.5 then
                pics = pics + 1
                if not clip then xl = math.min(xl or l, l); xb = math.min(xb or b, b); xr = math.max(xr or r, r); xt = math.max(xt or t, t) end
              end
              if k == "FontString" and l then
                if not clip then sl = math.min(sl or l, l); sb = math.min(sb or b, b); sr = math.max(sr or r, r); st = math.max(st or t, t) end
                local tx = tostring(f.__text); words[#words + 1] = tx
                local s = f:GetEffectiveScale(); local need, have = f:GetStringWidth(), (r - l) / s
                local fixed = f.__setw or f.__two
                if fixed and f.__wrap == false and need > have + 1.5 then cut[#cut + 1] = ("%s (%d in %d)"):format(tx, need, have)
                elseif fixed and f.__seth and f.__wrap ~= false and need > have + 1.5 then local _, fs = f:GetFont(); if f:GetStringHeight() > (t - b) / s + fs * 0.6 then cut[#cut + 1] = ("%s (lines)"):format(tx) end end
                if not clip and wr - wl > 20 and (l < wl - 3 or r > wr + 3) and (wt - wb) > 12 then cut[#cut + 1] = ("%s (outside %d %d)"):format(tx, math.floor(wl - l), math.floor(r - wr)) end
              end
            end
            local c2 = clip or f.__clips or k == "ScrollFrame"
            for _, c in ipairs(f.__children) do if c.__addon == w.__addon or c.__kind == "Texture" or c.__kind == "FontString" then go(c, d + 1, c2) end end
          end
          go(w, 0, false)
          if pics > 0 then
            local name = tostring(w.__name or w.__by or w.__at)
            put(w, name, w.__addon, w.__kind == "GameTooltip" and "tooltip" or "jj", { words = table.concat(words, " | "), cut = table.concat(cut, " | "), xl = xl or wl, xb = xb or wb, xr = xr or wr, xt = xt or wt, sl = math.min(sl or wl, wl), sb = math.min(sb or wb, wb), sr = math.max(sr or wr, wr), st = math.max(st or wt, wt) })
          end
        end
      end
    end
  end
  return out
end
-- for a picture: the game's windows as plain outlines with their name
local NAME = { AuctionHouseFrame = "Auction house (the game's)", MerchantFrame = "Vendor", ClassTrainerFrame = "Trainer", MailFrame = "Mailbox", CharacterFrame = "Character", PlayerSpellsFrame = "Spellbook or talents", ProfessionsFrame = "Profession", ProfessionTabs = "Tabs", WorldMapFrame = "World map",
  ContainerFrameCombinedBags = "Bags", MinimapCluster = "Minimap", PlayerFrame = "You", TargetFrame = "Your target", PartyFrame = "Group", ChatFrame1 = "Chat", MainActionBar = "Action bar", MicroMenu = "Menu buttons", BagsBar = "Bag buttons", BuffFrame = "Buffs", PlayerCastingBarFrame = "Cast bar", ObjectiveTrackerFrame = "Quest list",
  ZoneTextFrame = "Name of the place", EventToastManagerFrame = "You've reached level 2", StaticPopup1 = "You died: Release Spirit", LootFrame = "Loot", QuestFrame = "Quest" }
for i = 1, 5 do NAME["ContainerFrame" .. i] = "Bag " .. i end
function GAME.OUTLINES(on)
  for n, z in pairs(BZ) do
    local f = z.f
    if on and not z.t then
      z.t = f:CreateTexture(nil, "BACKGROUND"); z.t:SetAllPoints(f); z.t:SetColorTexture(z.kind == "hud" and 0.16 or 0.24, 0.20, z.kind == "hud" and 0.26 or 0.18, 0.92)
      z.e = {}; for i, p in ipairs({ { "TOPLEFT", "TOPRIGHT" }, { "BOTTOMLEFT", "BOTTOMRIGHT" }, { "TOPLEFT", "BOTTOMLEFT" }, { "TOPRIGHT", "BOTTOMRIGHT" } }) do
        local e = f:CreateTexture(nil, "BORDER"); e:SetPoint(p[1], f, p[1]); e:SetPoint(p[2], f, p[2]); if i <= 2 then e:SetHeight(1) else e:SetWidth(1) end; e:SetColorTexture(0.75, 0.68, 0.5, 0.8); z.e[i] = e end
      z.s = f:CreateFontString(nil, "ARTWORK", "GameFontHighlight"); z.s:SetText(NAME[n] or n); z.s:SetPoint(z.kind == "hud" and "CENTER" or "TOP", f, z.kind == "hud" and "CENTER" or "TOP", 0, z.kind == "hud" and 0 or -5)
    end
    if z.t then z.t:SetShown(on); z.s:SetShown(on); for _, e in ipairs(z.e) do e:SetShown(on) end end
  end
end

do local c, k = G.WorldMapFrame.ScrollContainer, G.WorldMapFrame.ScrollContainer.Child
  c.__pts = {}; c:SetPoint("TOPLEFT", G.WorldMapFrame, "TOPLEFT", 3, -64); c:SetSize(698, 465); k.__pts = {}; k:SetPoint("TOPLEFT", c, "TOPLEFT", 0, 0); k:SetSize(1002, 668); k:SetScale(0.6966) end
do local w = G.WorldMapFrame   -- its frame, the bar with the zone names, the quest log at the right
  local bf = part(w, "BorderFrame", nil, 1, 1, "TOPLEFT", w, "TOPLEFT", 0, 0); bf:SetPoint("BOTTOMRIGHT", w, "BOTTOMRIGHT", 0, 0); bf.__mouse = false
  part(bf, "CloseButton", nil, 24, 24, "TOPRIGHT", bf, "TOPRIGHT", 0, 0); part(bf, "MaximizeMinimizeFrame", nil, 24, 24, "TOPRIGHT", bf, "TOPRIGHT", -24, 0)
  part(w, "NavBar", nil, 560, 34, "TOPLEFT", w, "TOPLEFT", 64, -23)
  local q = part(w, "QuestLog", "QuestMapFrame", 328, 500, "TOPRIGHT", w, "TOPRIGHT", -3, -25); q.__mouse = false end
for _, f in ipairs({ G.WorldMapFrame.ScrollContainer, G.WorldMapFrame.ScrollContainer.Child }) do f.__addon = "Blizzard" end
G.INBOXITEMS_TO_DISPLAY = 7; G.C_Container.UseContainerItem = function(b, s) if b == 0 and BAG[s] and AT.vendor then BAG[s] = false;  end end
G.ProfessionsFrame.CraftingPage.SchematicForm = part(G.ProfessionsFrame.CraftingPage, nil, nil, 360, 518, "TOPLEFT", G.ProfessionsFrame.CraftingPage, "TOPLEFT", 311, -72)
for i = 1, 7 do part(inbox, nil, "MailItem" .. i, 305, 45, "TOPLEFT", inbox, "TOPLEFT", 13, -70 - (i - 1) * 45); part(G["MailItem" .. i], nil, "MailItem" .. i .. "Button", 37, 37, "TOPLEFT", G["MailItem" .. i], "TOPLEFT", 0, 0) end
for i = 1, 10 do part(G.MerchantFrame, nil, "MerchantItem" .. i, 153, 44, "TOPLEFT", G.MerchantFrame, "TOPLEFT", 11 + ((i - 1) % 2) * 165, -69 - math.floor((i - 1) / 2) * 52); part(G["MerchantItem" .. i], nil, "MerchantItem" .. i .. "ItemButton", 37, 37, "TOPLEFT", G["MerchantItem" .. i], "TOPLEFT", 0, 0) end
