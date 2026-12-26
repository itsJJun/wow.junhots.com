"""Blocked-clicks check for the addon gate (Jun 5 Dec: "it wouldn't let me click on this", the spellbook's own
category tabs under Junhots Pets' "Spells to learn" page; "is there no quality control to make sure things don't break?").

The stand-in game (loadtest.py) lays frames out like the game: anchors, sizes, scale, strata and frame levels, on a
1920 x 1080 UIParent. Here the game's windows that our addons dock to are built with their real-size buttons (sizes
from Forever's UI files and Jun's screenshots, in UI units at scale 1). For each window the check:

  1. opens it (Show + its event, e.g. MERCHANT_SHOW) and lets our addon react (its OnShow hooks, events, 1 s of timers);
  2. presses each of our own buttons that sit on the window once (side tabs, toggles), so pages that open on a click
     are checked too;
  3. after every step looks for
     A. covered buttons: a game button (tab, close, search, accept, page arrows, the window's content) under a
        mouse-taking frame of ours that sits above it (higher strata, or higher frame level in the same strata);
     C. invisible click-catchers: a shown frame of ours at alpha 0 that still takes the mouse, and a game window we made
        invisible (alpha 0) whose buttons are not covered by a frame of ours, so they still take clicks unseen
        (Pets at the demon trainer, Market at the auction house: both cover the game's window on purpose);
     D. controls of ours under the window's own frame art: the game's windows (PortraitFrameTemplate) draw their
        frame art at frame level 500 (NineSlice) and their title at 510, in the window's strata, over everything at
        the window's own level. A button of ours on the title bar or in a bottom corner at the window's level + n
        takes clicks but nobody sees it (Map 0.2.61, Jun 21 Dec "do we have a way to toggle the options?": its search
        box, pin and options gear on the map's title bar and its size grip were never seen). The stand-in windows
        have a NineSlice (500) and TitleContainer (510) as the game's do, so code can read their levels;
  4. clicks each of the game window's own tabs and checks
     B. our frame still lies over the window's content afterwards: the tab "does nothing" for the player
        (the spellbook tabs, 5 Dec).

An addon that covers a game button on purpose (rule A only; B, C and D can never be allowed) says so, with the reason,
anywhere in its files:
    -- gate-allow-cover: PlayerSpellsFrame.Pages our "Spells to learn" page replaces the book's pages
The id is a prefix: "PlayerSpellsFrame" allows every button of the window.
"""
import re

# (id, kind, (x, y, w, h)) with x, y from the window's TOPLEFT (y down is negative). kind: tab | button | content
WINDOWS = [
    dict(name='PlayerSpellsFrame', label='spellbook', at=(16, -112), size=(577, 724), level=10,
         keys={'SpellBookFrame': (0, 0, 577, 724), 'TalentsFrame': (0, 0, 577, 724, 'hidden')},
         # the category tabs belong to the book page (PlayerSpellsFrame.SpellBookFrame:SetTab), the bottom ones to the window
         # buttons live in a tab system (its .tabs list), as in Blizzard_PlayerSpells
         controls=[(f'Tab{i}', 'tab', (x, -40, 36, 36), '', 'SpellBookFrame', 'SpellBookFrame.CategoryTabSystem')
                   for i, x in enumerate((75, 122, 167, 211, 255), 1)] + [
                   ('SearchBox', 'button', (360, -40, 175, 20), 'SpellBookFrame.SearchBox'),
                   ('SettingsDropdown', 'button', (537, -38, 22, 22)),
                   ('MaximizeButton', 'button', (526, -2, 24, 24)), ('CloseButton', 'button', (553, -2, 24, 24)),
                   ('Pages', 'content', (6, -80, 562, 560)),
                   ('Pages.Prev', 'button', (460, -650, 28, 28)), ('Pages.Next', 'button', (520, -650, 28, 28)),
                   # the bottom tabs switch the window between its pages (the other page is hidden, as in the game)
                   ('SpellbookTab', 'tab', (10, -724, 110, 32), '', '', 'TabSystem', 'SpellBookFrame'),
                   ('TalentsTab', 'tab', (125, -724, 110, 32), '', '', 'TabSystem', 'TalentsFrame')],
         content=(6, -80, 562, 632), events=(), close=()),
    dict(name='ClassTrainerFrame', label='class trainer', at=(16, -116), size=(338, 424), level=10,
         controls=[('CloseButton', 'button', (310, -6, 24, 24)), ('List', 'content', (20, -90, 300, 180)),
                   ('TrainButton', 'button', (220, -398, 100, 22)), ('CancelButton', 'button', (110, -398, 100, 22))],
         content=(20, -70, 300, 320), events=('TRAINER_SHOW', 'TRAINER_UPDATE'), close=('TRAINER_CLOSED',), closer='CloseTrainer'),
    dict(name='MerchantFrame', label='merchant', at=(16, -116), size=(338, 424), level=10,
         controls=[('CloseButton', 'button', (310, -6, 24, 24)), ('Items', 'content', (20, -70, 300, 280)),
                   ('PrevPageButton', 'button', (24, -360, 32, 32)), ('NextPageButton', 'button', (282, -360, 32, 32)),
                   ('RepairAllButton', 'button', (150, -385, 36, 36)), ('SellAllJunkButton', 'button', (195, -385, 36, 36)),
                   ('Tab1', 'tab', (10, -424, 90, 32)), ('Tab2', 'tab', (100, -424, 90, 32))],
         content=(20, -70, 300, 300), events=('MERCHANT_SHOW', 'MERCHANT_UPDATE'), close=('MERCHANT_CLOSED',), closer='CloseMerchant',
         # a demon trainer (grimoires): the merchant Junhots Pets replaces with its own window
         stock=(16302, 16316, 16351, 16381, 16382, 16383)),
    dict(name='AuctionHouseFrame', label='auction house', at=(16, -116), size=(800, 538), level=10,
         controls=[('CloseButton', 'button', (772, -6, 24, 24)), ('SearchBar', 'button', (170, -30, 600, 24)),
                   ('Browse', 'content', (170, -60, 620, 440)),
                   ('BuyTab', 'tab', (10, -538, 90, 32)), ('SellTab', 'tab', (100, -538, 90, 32)),
                   ('AuctionsTab', 'tab', (190, -538, 90, 32))],
         content=(170, -60, 620, 440), events=('AUCTION_HOUSE_SHOW',), close=('AUCTION_HOUSE_CLOSED',), closer='C_AuctionHouse.CloseAuctionHouse'),
    dict(name='QuestFrame', label='quest window', at=(16, -116), size=(338, 424), level=10,
         controls=[('CloseButton', 'button', (310, -6, 24, 24)), ('Text', 'content', (20, -80, 300, 290)),
                   ('AcceptButton', 'button', (20, -392, 100, 22)), ('DeclineButton', 'button', (218, -392, 100, 22))],
         content=(20, -80, 300, 290), events=('QUEST_DETAIL',), close=('QUEST_FINISHED',), closer='CloseQuest'),
    dict(name='GossipFrame', label='gossip window', at=(16, -116), size=(338, 424), level=10,
         controls=[('CloseButton', 'button', (310, -6, 24, 24)), ('Options', 'content', (20, -80, 300, 290)),
                   ('GoodbyeButton', 'button', (238, -392, 80, 22))],
         content=(20, -80, 300, 290), events=('GOSSIP_SHOW',), close=('GOSSIP_CLOSED',), closer='C_GossipInfo.CloseGossip'),
    dict(name='TradeSkillFrame', label='professions', at=(16, -116), size=(338, 424), level=10,
         controls=[('CloseButton', 'button', (310, -6, 24, 24)), ('Recipes', 'content', (20, -90, 300, 200)),
                   ('CreateButton', 'button', (220, -398, 80, 22)), ('CreateAllButton', 'button', (130, -398, 80, 22))],
         content=(20, -90, 300, 300), events=('TRADE_SKILL_SHOW',), close=('TRADE_SKILL_CLOSE',), closer='CloseTradeSkill'),
    # WoW Forever's professions window (Blizzard_Professions): the overview (BookPage) with a card per profession;
    # Junhots Recipes puts a line on each card and docks its page beside the window. Sizes estimated (594 tall).
    dict(name='ProfessionsFrame', label='professions window', at=(16, -116), size=(640, 594), level=10,
         keys={'BookPage': (0, 0, 640, 594), 'CraftingPage': (0, 0, 640, 594, 'hidden'),
               'CraftingPage.SchematicForm': (300, -60, 330, 520),
               **{f'BookPage.{c}.StatusBar': (x + 20, y - 40, w - 40, 14) for c, (x, y, w) in
                  {'PrimaryProfession1': (20, -70, 290), 'PrimaryProfession2': (330, -70, 290),
                   'SecondaryProfession1': (20, -330, 190), 'SecondaryProfession2': (225, -330, 190),
                   'SecondaryProfession3': (430, -330, 190)}.items()}},
         controls=[('CloseButton', 'button', (612, -4, 24, 24)),
                   ('PrimaryProfession1', 'content', (20, -70, 290, 220), 'BookPage.PrimaryProfession1'),
                   ('PrimaryProfession2', 'content', (330, -70, 290, 220), 'BookPage.PrimaryProfession2'),
                   ('SecondaryProfession1', 'content', (20, -330, 190, 220), 'BookPage.SecondaryProfession1'),
                   ('SecondaryProfession2', 'content', (225, -330, 190, 220), 'BookPage.SecondaryProfession2'),
                   ('SecondaryProfession3', 'content', (430, -330, 190, 220), 'BookPage.SecondaryProfession3')],
         content=(10, -60, 620, 520), events=(), close=()),
    dict(name='WorldMapFrame', label='world map', at=(460, -140), size=(1002, 668), level=10,
         # (its map area: addons that dress the map (Junhots Map's title bar and coordinates) build on it)
         # (and its border frame, which holds the window's frame art and title bar, as the game's map has it)
         keys={'ScrollContainer': (2, -25, 998, 640), 'BorderFrame': (0, 0, 1002, 668)}, art_on='BorderFrame',
         controls=[('CloseButton', 'button', (974, -2, 24, 24), 'BorderFrame.CloseButton'),
                   ('MaximizeButton', 'button', (948, -2, 24, 24), 'BorderFrame.MaximizeMinimizeFrame'),
                   ('Canvas', 'content', (2, -25, 998, 640))],
         content=(2, -25, 998, 640), events=(), close=()),
]

LUA = r'''
local GAME = ...
local G = GAME.G
-- the merchant's stock while the merchant window is open (a demon trainer's grimoires: Junhots Pets covers that window)
GAME.merchant = {}
G.GetMerchantNumItems = function() return #GAME.merchant end
G.GetMerchantItemID = function(i) return GAME.merchant[i] end
G.GetMerchantItemLink = function(i) local id = GAME.merchant[i]; return id and ("|cffffffff|Hitem:" .. id .. "::::::::60:::::|h[Item " .. id .. "]|h|r") or nil end
local function owner(w) local at = w.__at; return at and at:match("^([^/]+)/") or w.__addon end
GAME.Owner = owner
-- build one game window with its buttons (replaces the plain stand-in of that name)
function GAME.BlizzWindow(spec)
  local saved = GAME.current; GAME.current = "Blizzard"
  local old = G[spec.name]
  local w = GAME.NewWidget("Frame", spec.name, G.UIParent)
  if type(old) == "table" then
    for k, v in pairs(old) do
      if type(k) == "string" and not k:find("^__") then
        w[k] = v
        if type(v) == "table" and rawget(v, "__kind") then v.__parent = w end
      end
    end
  end
  w.__at = nil; w.__shown = false; w.__level, w.__levelSet = spec.level, true
  w:SetSize(spec.w, spec.h); w:SetPoint("TOPLEFT", G.UIParent, "TOPLEFT", spec.x, spec.y)
  G[spec.name] = w
  local function path(p)   -- "SpellBookFrame.SearchBox" -> w.SpellBookFrame.SearchBox, made on the way
    local t = w
    for part in p:gmatch("[^%.]+") do
      if type(rawget(t, part)) ~= "table" or not rawget(rawget(t, part), "__kind") then
        local c = GAME.NewWidget("Frame", nil, t); c.__at = nil
        c:SetPoint("TOPLEFT", w, "TOPLEFT", 0, 0); c:SetSize(spec.w, spec.h); t[part] = c
      end
      t = rawget(t, part)
    end
    return t
  end
  for i = 1, #spec.keys do local k = spec.keys[i]; local f = path(k[1]); f:ClearAllPoints(); f:SetPoint("TOPLEFT", w, "TOPLEFT", k[2], k[3]); f:SetSize(k[4], k[5]); if k[6] then f.__shown = false end end
  -- (its frame art and title, as PortraitFrameTemplate sets them: NineSlice frameLevel 500, TitleContainer 510, both
  -- over anything at the window's own level; no mouse; on the window, or its border frame (the world map). The
  -- art's solid parts: the title bar band and the bottom corners, x and y down from the window's TOPLEFT)
  local on = (spec.art_on and spec.art_on ~= "") and path(spec.art_on) or w
  local art = GAME.NewWidget("Frame", nil, on); art.__at = nil; art.__addon = "Blizzard"; art.__mouse = false
  art:SetPoint("TOPLEFT", w, "TOPLEFT", 0, 0); art:SetSize(spec.w, spec.h); art.__levelSet, art.__level = true, 500
  on.NineSlice = art
  local tc = GAME.NewWidget("Frame", nil, on); tc.__at = nil; tc.__addon = "Blizzard"; tc.__mouse = false
  tc:SetPoint("TOPLEFT", w, "TOPLEFT", 60, -2); tc:SetSize(math.max(spec.w - 120, 20), 20); tc.__levelSet, tc.__level = true, 510
  on.TitleContainer = tc
  w.__artFrame = art
  w.__art = { { 0, 0, spec.w, 24, "title bar" }, { 0, spec.h - 20, 20, 20, "bottom-left corner" }, { spec.w - 20, spec.h - 20, 20, 20, "bottom-right corner" } }
  -- (the world map's canvas, the frame its map is drawn on and add-ons draw their marks on)
  if spec.name == "WorldMapFrame" and rawget(w, "ScrollContainer") then
    local cv = GAME.NewWidget("Frame", nil, w.ScrollContainer); cv.__at = nil; cv.__addon = "Blizzard"
    cv:SetPoint("TOPLEFT", w.ScrollContainer, "TOPLEFT", 0, 0); cv:SetSize(998, 640)
    w.GetCanvas = function() return cv end
  end
  w.__controls = {}
  for i = 1, #spec.controls do
    local c = spec.controls[i]
    local b
    if c.key and c.key ~= "" then
      b = path(c.key); b.__kind = (c.kind == "content") and "Frame" or "Button"
    else
      local key = c.id:gsub("%.", "")
      local sys = (c.system and c.system ~= "") and path(c.system) or nil
      b = GAME.NewWidget(c.kind == "content" and "Frame" or "Button", spec.name .. key, sys or w)
      w[key] = b
      G[spec.name .. key] = b   -- the game's global name (MerchantFrameTab1, PlayerSpellsFrameCloseButton)
      if sys then local l = rawget(sys, "tabs"); if type(l) ~= "table" then l = {}; sys.tabs = l end; l[#l + 1] = b end
    end
    b.__at = nil; b.__addon = "Blizzard"
    b.__levelSet, b.__level = true, spec.level + 2
    b:ClearAllPoints(); b:SetPoint("TOPLEFT", w, "TOPLEFT", c.x, c.y); b:SetSize(c.w, c.h)
    b.__cid, b.__ckind = spec.name .. "." .. c.id, c.kind
    if c.kind == "content" then b.__mouse = true end
    if c.kind == "tab" then
      local by = (c.via and c.via ~= "") and path(c.via) or w
      by.__ntab = (by.__ntab or 0) + 1
      local idx = by.__ntab
      local list = rawget(by, "Tabs"); if type(list) ~= "table" then list = {}; by.Tabs = list end
      list[idx] = b; b:SetID(idx)
      if c.page and c.page ~= "" then b.__page = path(c.page); if b.__page.__shown then by.__tab = idx end end
      b.__by, b.__idx = by, idx
      if rawget(by, "SetTab") == nil then
        by.SetTab = function(self, n)   -- show the chosen tab's page, hide the others' (their OnShow/OnHide run)
          self.__tab = n
          for j, t in ipairs(rawget(self, "Tabs") or {}) do
            local pg = t.__page
            if pg and j ~= n and pg.__shown then pg:Hide() end
          end
          local t = (rawget(self, "Tabs") or {})[n]
          if t and t.__page and not t.__page.__shown then t.__page:Show() end
        end
      end
      b:SetScript("OnClick", function() by:SetTab(idx) end)
    end
    w.__controls[#w.__controls + 1] = b
  end
  local content = GAME.NewWidget("Frame", nil, w); content.__at = nil; content.__addon = "Blizzard"; content.__shown = true
  content:SetPoint("TOPLEFT", w, "TOPLEFT", spec.cx, spec.cy); content:SetSize(spec.cw, spec.ch)
  w.__content = content
  -- closing it the way addons do (CloseMerchant(), HideUIPanel, its close button) fires its close events, as in the game
  local function close()
    if not w.__shown then return end
    w:Hide()
    for j = 1, #spec.close do GAME.Fire(spec.close[j]) end
  end
  w.__close = close
  if spec.closer and spec.closer ~= "" then
    local a, b = spec.closer:match("^([^.]+)%.(.+)$")
    if a then
      local t = G[a]   -- the game's API table, or the stand-in's stub for it (other calls on it keep working)
      if type(t) == "table" then rawset(t, b, close) end
    else G[spec.closer] = close end
  end
  if rawget(w, "CloseButton") then w.CloseButton:SetScript("OnClick", close) end
  GAME.current = saved
  return w
end
G.HideUIPanel = function(f) if type(f) == "table" and f.__close then f.__close() elseif type(f) == "table" and f.Hide then f:Hide() end end

-- where a frame can take clicks: its rectangle cut by every scroll frame / clipping parent above it (the game drops
-- clicks outside those, so a list row scrolled out of view blocks nothing)
local function hitRect(f)
  local l, b, r, t = GAME.Rect(f)
  if not l then return nil end
  local x = f.__parent
  while type(x) == "table" and x.__kind and x ~= G.UIParent do
    if x.__kind == "ScrollFrame" or x.__clips then
      local cl, cb, cr, ct = GAME.Rect(x)
      if cl then l, b, r, t = math.max(l, cl), math.max(b, cb), math.min(r, cr), math.min(t, ct) end
      if r <= l or t <= b then return nil end
    end
    x = x.__parent
  end
  return l, b, r, t
end
GAME.HitRect = hitRect
local function overlap(a, b)
  local al, ab, ar, at = hitRect(a); local bl, bb, br, bt = GAME.Rect(b)
  if not (al and bl) then return 0 end
  local w = math.min(ar, br) - math.max(al, bl); local h = math.min(at, bt) - math.max(ab, bb)
  if w <= 0 or h <= 0 then return 0 end
  local area = (br - bl) * (bt - bb)
  return area > 0 and (w * h) / area or 0
end
local function above(f, c)
  local fs, cs = GAME.Strata(f), GAME.Strata(c)
  if fs ~= cs then return fs > cs end
  return GAME.Level(f) > GAME.Level(c)
end
local REGION = { Texture = true, FontString = true, MaskTexture = true, Line = true, AnimationGroup = true, Animation = true, Font = true }
-- our shown frames that take clicks (alpha > 0)
local function ours(name, visibleOnly)
  local out = {}
  for _, f in ipairs(GAME.Frames()) do
    if not REGION[f.__kind] and owner(f) == name and GAME.Visible(f) and GAME.BlocksClicks(f) and GAME.Rect(f) then out[#out + 1] = f end
  end
  return out
end
local function where(f) return f.__at or (f.__name or "a frame") end
local function onScreen(f) local l, b, r, t = hitRect(f); return l and r > 0 and l < 1920 and t > 0 and b < 1080 and (r - l) > 1 and (t - b) > 1 end

-- a control that only shows when you point at our window (a resize grip, a hover button) sits inside a part of ours
-- that is drawn: not a hidden trap
local function insideShown(f)
  local l, b, r, t = GAME.Rect(f)
  local x = f.__parent
  while type(x) == "table" and x.__kind and x ~= G.UIParent do
    if GAME.Alpha(x) > 0.05 and (x.__alpha or 1) > 0.05 then
      local pl, pb, pr, pt = GAME.Rect(x)
      if pl and l >= pl - 1 and r <= pr + 1 and b >= pb - 1 and t <= pt + 1 then return true end
    end
    x = x.__parent
  end
  return false
end
-- the window of ours that a frame is part of
local function rootOf(f)
  local n = 0
  while type(f.__parent) == "table" and f.__parent.__kind and f.__parent ~= G.UIParent and n < 30 do f, n = f.__parent, n + 1 end
  return f
end
-- hangs on the window: a child of it, or anchored to it or one of its parts
local function tied(f, win, depth)
  if depth > 12 or type(f) ~= "table" or not f.__kind then return false end
  if f == win then return true end
  for _, a in pairs(f.__pts or {}) do
    local r = a[1]; if type(r) == "string" then r = G[r] end
    if type(r) == "table" and r ~= f and tied(r, win, depth + 1) then return true end
  end
  return tied(f.__parent, win, depth + 1)
end
function GAME.SeenNow()
  local out = {}
  for _, f in ipairs(GAME.Frames()) do if GAME.Visible(f) then out[f] = true end end
  return out
end
-- A window of its own that our presses opened and that still stands when the game's window is closed (jj Pets' settings, opened from its page
-- on the spellbook, 26 Dec): the player opened it, can move it and shut it, so it is not in the way of the next window. One
-- that hangs on the closed window (a page that forgot to go with it) is.
function GAME.LeftOpen(win, name, seen)
  GAME.left = GAME.left or {}
  for f in pairs(GAME.left) do if not GAME.Visible(f) then GAME.left[f] = nil end end
  for _, f in ipairs(ours(name)) do
    local r = rootOf(f)
    if not seen[r] and not tied(r, win, 0) then GAME.left[r] = true end
  end
end
-- one look at a window: hits go into the list as {kind, control id, frame site, detail}
function GAME.ClickCheck(win, name, hits, step)
  if GAME.AnchorLint then GAME.AnchorLint(name) end   -- anchors.py: sizes nobody set, at this step too
  if not GAME.Visible(win) then return end
  local mine = ours(name)
  local hidden = GAME.Alpha(win) <= 0.05
  for _, c in ipairs(win.__controls) do
    if GAME.Visible(c) and onScreen(c) and GAME.BlocksClicks(c) then   -- a game button set to EnableMouse(false) is fine
      local coveredBy
      for _, f in ipairs(mine) do
        if f ~= c and not (GAME.left or {})[rootOf(f)] and GAME.Alpha(f) > 0.05 and above(f, c) and overlap(f, c) >= 0.25 then coveredBy = f; break end
      end
      if coveredBy and not hidden then
        hits[#hits + 1] = { "A", c.__cid, where(coveredBy), step, c.__ckind }
      elseif hidden and not coveredBy and win.__alphaBy == name then
        hits[#hits + 1] = { "C2", c.__cid, win.__name, step, c.__ckind }
      end
    end
  end
  for _, f in ipairs(mine) do
    if GAME.Alpha(f) <= 0.05 and onScreen(f) and not insideShown(f) then hits[#hits + 1] = { "C", "", where(f), step, "" } end
  end
  -- D. a control of ours whose middle is on the window's solid frame art, drawn under it. One with nothing to see
  -- (no picture or words of its own: a drag strip over the title bar) hides nothing
  local wl, _, _, wt = GAME.Rect(win)
  local art = win.__artFrame
  if wl and art and win.__art and not hidden then
    local pic = {}
    for _, r in ipairs(GAME.Frames()) do
      -- (a picture that shows only on hover (the HIGHLIGHT layer) is not one to see)
      if (r.__kind == "Texture" or r.__kind == "FontString") and r.__shown ~= false and (r.__alpha or 1) > 0.05 and r.__layer ~= "HIGHLIGHT" and type(r.__parent) == "table" then pic[r.__parent] = true end
    end
    -- (only ours on this window (in it, or in the art's own layer): a frame elsewhere on screen that a window covers is
    -- under the window as a whole, which is fine; so is one that stood there before the window opened: jj Travel's arrow at the top of the
    -- screen, under the world map while that is open, 26 Dec)
    local function onWin(f)
      if GAME.Strata(f) == GAME.Strata(art) and not (GAME.stood or {})[f] then return true end
      local x, n = f.__parent, 0
      while type(x) == "table" and n < 30 do
        if x == win then return true end
        x, n = x.__parent, n + 1
      end
      return false
    end
    for _, f in ipairs(mine) do
      if pic[f] and GAME.Alpha(f) > 0.05 and onScreen(f) and onWin(f) and not above(f, art) then
        local l, b, r, t = hitRect(f)
        local x, y = (l + r) / 2, (b + t) / 2
        for _, a in ipairs(win.__art) do
          local al, at = wl + a[1], wt - a[2]
          if x >= al and x <= al + a[3] and y <= at and y >= at - a[4] then hits[#hits + 1] = { "D", a[5], where(f), step, "" }; break end
        end
      end
    end
  end
end
-- a frame of ours over the window's content (half of it or more), or nil
function GAME.Covering(win, name)
  if not (GAME.Visible(win) and GAME.Alpha(win) > 0.05) then return nil end
  for _, f in ipairs(ours(name)) do
    if GAME.Alpha(f) > 0.05 and above(f, win.__content) and overlap(f, win.__content) >= 0.5 then return f end
  end
end
-- a window tab whose page already shows (the game draws it selected; clicking it changes nothing anyway)
function GAME.TabSelected(tab) return tab.__page ~= nil and tab.__by and tab.__by.__tab == tab.__idx end
-- after a game tab click: is a frame of ours still over the window's content?
function GAME.TabCheck(win, tab, name, hits)
  local f = GAME.Covering(win, name)
  if f then hits[#hits + 1] = { "B", tab.__cid, where(f), "", "" } end
end
-- our buttons that sit on the window (child of it, or anchored to it or one of its parts)
function GAME.OurButtonsOn(win, name)
  local out = {}
  for _, f in ipairs(GAME.Frames()) do
    if owner(f) == name and f.__scripts and f.__scripts.OnClick and GAME.Visible(f) and tied(f, win, 0) then out[#out + 1] = f end
  end
  return out
end
'''


def build(lua, game):
    """Make the game windows (call before the addon's files load, so they find them like in the game)."""
    lua.execute(LUA, game)
    for w in WINDOWS:
        keys = [lua.table_from([k, *v[:4], len(v) > 4 and v[4] == 'hidden']) for k, v in w.get('keys', {}).items()]
        ctrls = []
        for c in w['controls']:
            cid, kind, (x, y, cw, ch) = c[0], c[1], c[2]
            ctrls.append(lua.table_from({'id': cid, 'kind': kind, 'x': x, 'y': y, 'w': cw, 'h': ch,
                                         'key': c[3] if len(c) > 3 else '', 'via': c[4] if len(c) > 4 else '', 'system': c[5] if len(c) > 5 else '', 'page': c[6] if len(c) > 6 else ''}))
        cx, cy, cw, ch = w['content']
        game.BlizzWindow(lua.table_from({'name': w['name'], 'x': w['at'][0], 'y': w['at'][1], 'w': w['size'][0],
                                         'h': w['size'][1], 'level': w['level'], 'keys': lua.table_from(keys),
                                         'controls': lua.table_from(ctrls), 'cx': cx, 'cy': cy, 'cw': cw, 'ch': ch,
                                         'close': lua.table_from(list(w['close'])), 'closer': w.get('closer', ''),
                                         'art_on': w.get('art_on', '')}))


# the reason is required: an allow line without one (or with a one-word placeholder) does not count
ALLOW = re.compile(r'gate-allow-cover:[ \t]*([\w.]+)[ \t]+(\S+[ \t]+\S+)')


def allowed(srcs):
    out = []
    for s in srcs:
        out += [cid for cid, _ in ALLOW.findall(s)]
    return out


def run(lua, game, name, rep, srcs):
    """Open every modelled game window and look for blocked or invisible clicks. Adds errors to rep."""
    allow = allowed(srcs)
    ok = lambda cid: any(cid == a or cid.startswith(a + '.') for a in allow)
    found = {}
    G = game.G
    saved = game.current
    game.current = name
    for w in WINDOWS:
        win = G[w['name']]
        hits = lua.table()
        game.merchant = lua.table_from(list(w.get('stock', ())))
        game.stood = game.SeenNow()
        win.Show(win)
        for ev in w['events']:
            game.Fire(ev)
        game.Timers(1)
        game.ClickCheck(win, name, hits, 'opened')
        seen = game.SeenNow()
        buttons = game.OurButtonsOn(win, name)
        for i in range(1, min(len(buttons), 12) + 1):
            b = buttons[i]
            f = b.__scripts.OnClick
            if f:
                game.Run('OnClick', f, b, 'LeftButton', False)
                game.Timers(0.5)
                game.ClickCheck(win, name, hits, f'after pressing our {b.__at or "button"}')
        for c in list(win.__controls.values()):
            if c.__ckind == 'tab' and c.__scripts.OnClick and not game.TabSelected(c):
                # each tab on its own: first bring our page back over the window (the side tab that opens it)
                if not game.Covering(win, name):
                    for i in range(1, min(len(buttons), 12) + 1):
                        if not game.Visible(win):
                            break
                        b = buttons[i]
                        if b.__scripts.OnClick and game.Visible(b):
                            game.Run('OnClick', b.__scripts.OnClick, b, 'LeftButton', False)
                            game.Timers(0.3)
                            if game.Covering(win, name):
                                break
                if not game.Visible(win):
                    win.Show(win)
                    for ev in w['events']:
                        game.Fire(ev)
                    game.Timers(0.3)
                game.Run('OnClick', c.__scripts.OnClick, c, 'LeftButton', False)
                game.Timers(0.3)
                game.TabCheck(win, c, name, hits)
        if win.__shown:
            win.__close()
        game.Timers(0.5)
        game.LeftOpen(win, name, seen)
        game.merchant = lua.table()
        for h in hits.values():
            kind, cid, site, step, ckind = (h[i] for i in range(1, 6))
            key = (kind, cid, site)
            # B (a game tab that seems dead, Jun's spellbook case) and C can't be allowed: only A covers can
            if key in found or (kind == 'A' and ok(cid)):   # (B, C and D can't be allowed)
                continue
            found[key] = (w, step, ckind)
    game.current = saved
    for (kind, cid, site), (w, step, ckind) in found.items():
        whose = w['label'] + ("'" if w['label'].endswith('s') else "'s")
        what = f"the {whose} {cid.split('.', 1)[1]}" if cid and '.' in cid else ''
        if kind == 'A':
            rep.err(f'blocked clicks: {what} ({"its contents" if ckind == "content" else ckind}) is under a mouse frame of ours '
                    f'({site}, {step}): the player can\'t click it. Move it, EnableMouse(false), or say why in the addon: '
                    f'"-- gate-allow-cover: {cid} <why>"')
        elif kind == 'B':
            rep.err(f'blocked clicks: clicking {what} leaves our frame ({site}) over the {w["label"]}: the tab seems to do '
                    f'nothing (Jun 5 Dec, spellbook tabs under "Spells to learn"). Hide ours when the game\'s tab is clicked '
                    f'(hook the tab or the window\'s SetTab); this one cannot be allowed with gate-allow-cover')
        elif kind == 'C':
            rep.err(f'invisible click-catcher: {site} is shown at alpha 0 but still takes the mouse ({w["label"]} {step}): '
                    f'hide it or EnableMouse(false) while it is invisible')
        elif kind == 'D':
            rep.err(f'hidden under the game\'s window art: {site} sits on the {w["label"]}\'s {cid} ({step}) at a frame '
                    f'level under the window\'s own frame art (level 500 in its strata): it takes clicks but the player '
                    f'never sees it (Map 0.2.61: its search box, pin and gear on the map\'s title bar). Set its level over '
                    f'the window\'s NineSlice and TitleContainer (+2), or move it off the art; this cannot be allowed')
        elif kind == 'C2':
            rep.err(f'invisible click-catcher: we made the {w["label"]} invisible (alpha 0) but its {cid.split(".", 1)[1]} '
                    f'still takes clicks and nothing of ours covers it ({step}): cover it, move the window off screen, or '
                    f'EnableMouse(false) on it while hidden')
