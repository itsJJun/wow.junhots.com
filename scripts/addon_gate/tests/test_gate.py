#!/usr/bin/env python3
"""Regression tests for the addon release gate: every bug class Jun hit in game gets a tiny addon here that the gate
must stop, plus one clean addon it must pass. Run: python3 scripts/addon_gate/tests/test_gate.py

  forbidden_event  29 Nov: Junhots Travel 1.10.30 asked for COMBAT_LOG_EVENT_UNFILTERED -> "blocked from an action" popup
  gone_event       16 Dec: Junhots Gear 0.2.26 Crafting page asked for LEARNED_SPELL_IN_TAB, which Forever's client lacks (12.0):
                   the error stopped the window's build, four of five pages opened blank; _pcall: inside pcall it never fires
                   (Recipes, GearSnapshot); _on: ns.On("X") (Market); _split: a list split over lines (GearSnapshot);
                   _far/_single: single quotes, a list made far above (Market thread's cases); _any: the renamed event named anywhere;
                   _table/_key: a one-line list made elsewhere, an { X = fn } table; _callback: RegisterFrameEventAndCallback;
                   _noparen: RegisterEvent "X"; _ok/_layout_ok: current events, and caps strings that are not events
                   (INVTYPE, TOPLEFT, GlobalStrings, chat types, ANCHOR_RIGHT, a setting key, an IsEventValid guard)
  missing_api      5 Dec: Junhots Gear 0.1.4 Gear.lua:225 called GetItemInfo, missing on WoW Forever -> quest reward error
  nil_saved_vars   5 Dec: !JunhotsLagCheck LagCheck.lua:171 indexed its saved table before making it -> error at load
  slow_login       5 Dec: Junhots Guide 0.3.77 login ran "too long" -> every addon stopped, NPC turn-ins did nothing
  world_freeze     5 Dec: Junhots Guide froze single frames 27.7 s / 33.4 s at Camp Mojache and 0.3-3.5 s at Kargath
                   (flight masters) -> every addon stopped again; the in-world pass must fail it and name the code
  sync_route       the cause: the Guide called JunhotsTravel.Route (15 ms-1.5 s each, up to 24 per handler); other
                   addons may only use RouteAsync
  world_hang       the same, but a handler that never ends (the gate stops it after 3 s and fails it)
  reloadui         1 Dec: ReloadUI() from addon code does nothing on Forever
  hide_uiparent    hiding UIParent from addon code (DialogueUI's HideUI does it on purpose; ours must not fight it)
  global_clash     a global / slash command another installed addon (OpenMap) already owns
  missing_file     a .toc that lists a file the zip does not have
  too_many_frames  WoW Forever's per-addon caps (10000 frames)
  spellbook_tabs   5 Dec: Junhots Pets 0.2.7 "Spells to learn" page stayed over the spellbook when its category tabs
                   were clicked ("it wouldn't let me click on this"); _covered: a page over the tabs themselves;
                   _ok: the fixed page (steps aside on a tab click, says why it covers the pages)
  merchant_alpha0  Pets: MerchantFrame:SetAlpha(0) under its own window; ah_alpha0: Market's AuctionHouseFrame:SetAlpha(0):
                   game buttons left uncovered take clicks nobody can see; _covered: fully covered passes
  invisible_button a shown button at alpha 0 that still takes the mouse
  old_kit          an addon bundling a JunhotsKit older than kit_minor.json (fixes like K.Glint would be missing)
  title_art        21 Dec: Junhots Map 0.2.61 search box, pin and gear on the map's title bar (and its size grip) at the
                   window's level + 20, under the game's frame art (level 500): never seen; _corner: the grip; _ok: raised
                   over the window's NineSlice and TitleContainer; _middle_ok: off the art; _strip_ok: a drag strip
                   with nothing to see
  anchor_mix       5 Dec: Junhots Gear 0.2.5 slot view divider pinned TOPLEFT + RIGHT drew through the panel, rows
                   overlapped and caught clicks; _slant: two top anchors at different heights; _ok: two corners;
                   _code: the same in code the test game never runs (JunhotsKit K.Glint: TOP + BOTTOM + a tweened LEFT)
  stack_price      5 Dec: Junhots Market 0.9.47 Bags full "Shed Lizard Skin ×2  vendor 4s 4c": each or the whole stack?
                   ("if it's x2 it should say how much total"); _ok: the price says "each" under it
  rival_defer      6 Dec: Market's tooltip stepped aside when Disenchantry was loaded, but Disenchantry's value needs
                   Auctionator (off): "Expected disenchant value: No data" and no value from us; _not: "if not loaded
                   then return" (stay out of the way only when the other one is missing) passes
  opt_wipes_data   6 Dec: Junhots Map 0.2.10: a setting's key was also its saved pins table, so turning the setting
                   deleted every pin; reset_wipes_data: Guide 0.3.98 "Reset to defaults" list held the tracker's saved
                   spot (after the player moved it); _allowed: said on purpose with a reason;
                   menu_wipes_data: the same in a right-click menu (MenuUtil); _ok: settings in their own
                   table, reset clears only that
  deprecated_global 6 Dec: Junhots Travel 1.12.52 banners called RaidNotice_AddMessage, which Forever defines only with
                   the cvar loadDeprecationFallbacks (off by default): no banner ever showed; _ok: current API first,
                   the old name only as a guarded fallback; _run: the stand-in has none of them either (Market:
                   it stubbed IsPlayerSpell, so the C_SpellBook path never ran)
  deprecated_extract 6 Dec: the deprecated list missed 74 names (IsSpellKnown, getglobal...) defined as indented
                   "function X(" inside the cvar-guarded do blocks: the extractor reads both forms
  rounded_roll     6 Dec: Junhots Market 0.9.75 price ticker rounded its own place every frame: at 90+ fps it stood
                   still, then lurched ("this part freezes and lags a lot"); _ok: exact place kept, only the drawn one rounded
  JunhotsRename*   21 Dec jjWoW rename: a shown "Junhots X" string or a .toc Title/Category left over fails once the
                   addon carries "## Category: jjWoW" (_Later: a warning before that; _Ok: frame names, paths, keys stay)
  stale_src        6 Dec: junhots-map/src stayed 0.2.4 (old kit) while work/JunhotsMap-0.2.8.zip had shipped: gating a
                   source folder warns when a build next to it is newer; _ok: an older build next to it says nothing
  plus_count       19 Dec (board, Gear 0.2.28): counts written "+3 more" / "+" .. n .. " later" read like stat
                   bonuses: "and 3 more", "3 later"; plus_count_fmt: "+%d quests"; plus_count_ok: gains stay
                   ("+" .. pct .. "%", "+" .. money(c) .. "|r", "+250 xp", "and " .. n .. " more")
  window_tall      19 Dec (board, Gear 0.2.44 settings 802 tall): with no UI scale set the game's screen is 768 units
                   tall on every monitor (1024 wide at 4:3), so the window's bottom is cut; _wide_tab: side tabs hanging
                   past a 986 wide window (Gear Best gear, 1027); _child_tall: a part below the window counts; _scaled:
                   SetScale counts; _faded_ok: a part at alpha 0 (a glow faded out) is not seen; _scroll_ok: a
                   tall list inside a scroll frame; _full_ok: stretched over the screen; _fits_ok: "-- gate: fits
                   <why>" where it is made
  mutrun_*         19 Dec (board, Gear 0.2.46-0.2.48): the mutation runner counted python's "can't open file" (a test
                   name that did not exist) as a catch: every mutation of three releases read CAUGHT with no test run.
                   mutrun.py refuses a missing or failing test, a test that can't run after the change, a change not
                   in the file once or changing nothing; it counts a real catch, names a miss, always puts the line back
  picture_odd      22 Dec: jj Map's stairs marks (way_up.tga, way_down.tga) are 32 x 20: a side that is no power of two,
                   which old clients draw as solid green (a warning: not seen on Forever); _blp: the same; _ok: 32 x 64
  dash_text        5 Dec: Junhots Map's zone level "1–5" showed as "1·5" (the game's font has no en/em dash);
                   a dash in a comment is fine; dash_escaped: the same dash written as "\\226\\128\\147"
"""
import json, os, re, shutil, struct, subprocess, sys, tempfile, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
GATE = os.path.join(os.path.dirname(HERE), 'gate.py')

# a "Spells to learn" page like Junhots Pets': a side tab on the spellbook opens a page over the book's pages
SPELLPAGE = '''
-- gate-allow-cover: PlayerSpellsFrame.Pages our page shows the spells to learn in place of the book's pages
local book = PlayerSpellsFrame
local page = CreateFrame("Frame", "GatePage", UIParent)
page:SetFrameStrata("HIGH"); page:EnableMouse(true); page:Hide()
page:SetPoint("TOPLEFT", book, "TOPLEFT", {anchor}); page:SetPoint("BOTTOMRIGHT", book, "BOTTOMRIGHT", -9, 9)
local tab = CreateFrame("Button", nil, book)
tab:SetSize(44, 48); tab:SetPoint("TOPLEFT", book, "TOPRIGHT", -2, -60)
tab:SetScript("OnClick", function() page:SetShown(not page:IsShown()) end)
book:HookScript("OnHide", function() page:Hide() end)
{hook}'''
HIDE_ON_TAB = ('hooksecurefunc(book.SpellBookFrame, "SetTab", function() page:Hide() end)\n'
               'hooksecurefunc(book, "SetTab", function() page:Hide() end)')
# our own window on top of a game window we turned invisible (h = our window's height; the game's tabs hang below)
ALPHA0 = '''
local f = CreateFrame("Frame", nil, UIParent)
f:SetFrameStrata("HIGH"); f:EnableMouse(true); f:Hide()
f:SetPoint("TOPLEFT", {win}, "TOPLEFT", 0, 0); f:SetSize(820, {h})
f:RegisterEvent("{ev}"); f:RegisterEvent("{close}")
f:SetScript("OnEvent", function(_, e) local open = e == "{ev}"; {win}:SetAlpha(open and 0 or 1); f:SetShown(open) end)
'''
# a window that opens on its slash command, with one divider line (line = how the divider is anchored)
PANEL = '''
local w = CreateFrame("Frame", "GatePanelWindow", UIParent)
w:SetSize(400, 300); w:SetPoint("CENTER"); w:Hide()
local d = w:CreateTexture(nil, "ARTWORK"); d:SetHeight(1)
{line}
SLASH_GATEPANEL1 = "/gatepanel"
SlashCmdList.GATEPANEL = function() w:SetShown(not w:IsShown()) end
'''
# a window opened by its slash command (body = what is in it; size = the window's own size)
SIZEWIN = '''
{note}local w = CreateFrame("Frame", "GateSizeWindow", UIParent)
w:SetSize({size}); w:SetPoint("CENTER"); w:Hide()
{body}
SLASH_GATESIZE1 = "/gatesize"
SlashCmdList.GATESIZE = function() w:SetShown(not w:IsShown()) end
'''
SCROLLBODY = ('local sf = CreateFrame("ScrollFrame", nil, w, "UIPanelScrollFrameTemplate"); sf:SetPoint("TOPLEFT", 8, -30); sf:SetPoint("BOTTOMRIGHT", -28, 8)\n'
              'local c = CreateFrame("Frame", nil, w); c:SetSize(380, 3000); c:SetPoint("TOPLEFT"); sf:SetScrollChild(c)\n'
              'for i = 1, 60 do local r = CreateFrame("Button", nil, c); r:SetSize(360, 40); r:SetPoint("TOPLEFT", 0, -(i - 1) * 50) end')
INVISIBLE = '''
local b = CreateFrame("Button", "GateInvisibleButton", UIParent)
b:SetPoint("CENTER"); b:SetSize(200, 200); b:SetAlpha(0)
b:SetScript("OnClick", function() end)'''

TOC = '## Interface: 11508\n## Title: {name}\n## Version: 1\n## SavedVariables: {name}DB\n{files}\n'
# an addon with saved pins (data) and a settings page (Map 0.2.10 / Guide 0.3.98 shapes)
OPTS = '''
local f = CreateFrame("Frame")
f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function()
  {name}DB = {name}DB or {{}}
  local db = {name}DB
  db.settings = db.settings or {{ scale = 1 }}
  db.pins = db.pins or {{ {{ x = 0.1, y = 0.2 }}, {{ x = 0.3, y = 0.4 }} }}
  local win = CreateFrame("Frame", nil, UIParent)
  win:SetMovable(true); win:RegisterForDrag("LeftButton")
  win:SetScript("OnDragStart", win.StartMoving)
  win:SetScript("OnDragStop", function(w) w:StopMovingOrSizing(); db.trackerPos = {{ 900, 700 }} end)
  local panel = CreateFrame("Frame"); panel:Hide()   -- shown only in the game's Settings window
  local cb = CreateFrame("CheckButton", nil, panel, "UICheckButtonTemplate")
  cb.Text = cb:CreateFontString(nil, "OVERLAY"); cb.Text:SetText("Show pins")
  cb:SetScript("OnClick", function(self) {store} = self:GetChecked() and true or false end)
  local reset = CreateFrame("Button", nil, panel, "UIPanelButtonTemplate")
  reset:SetText("Reset to defaults")
  StaticPopupDialogs["{name}_RESET"] = {{ text = "Sure?", button1 = YES, button2 = NO,
    OnAccept = function() for _, k in ipairs({{ {wipe} }}) do {wtarget}[k] = nil end end }}
  reset:SetScript("OnClick", function() StaticPopup_Show("{name}_RESET") end)
  Settings.RegisterAddOnCategory(Settings.RegisterCanvasLayoutCategory(panel, "{name}"))
end)
'''
LEFTOPEN = """local w = CreateFrame("Frame", "GateLeftOpen", UIParent)
w:SetSize(700, 500); w:SetFrameStrata("DIALOG"); w:SetPoint({point}); w:EnableMouse(true)
local t = w:CreateTexture(); t:SetAllPoints(); t:SetColorTexture(0, 0, 0); w:Hide()
local b = CreateFrame("Button", nil, PlayerSpellsFrame)
b:SetSize(30, 30); b:SetPoint("LEFT", PlayerSpellsFrame, "RIGHT", 4, 0)
b:SetScript("OnClick", function() w:Show() end)
"""

TITLEBTN = '''
local b = CreateFrame("Button", nil, WorldMapFrame)
b:SetSize(20, 20)
b:SetPoint("{point}", WorldMapFrame, "{point}", {x}, {y})
b:SetFrameLevel({level})
b:SetScript("OnClick", function() end)
local t = b:CreateTexture(nil, "ARTWORK"); t:SetAllPoints(); t:SetAtlas("questlog-icon-setting")
'''

JJ_TOC = '## Title: |cff4fa8e2jj|r Rename\n## Category: jjWoW'
LG_SV = '## SavedVariables: LgDB'
LG_READ = '''local f = CreateFrame("Frame")
for _, e in ipairs({ "PLAYER_LOGIN", "PLAYER_LOGOUT", "PLAYER_EQUIPMENT_CHANGED" }) do f:RegisterEvent(e) end
local function Mine() LgDB = LgDB or {}; LgDB.chars = LgDB.chars or {}; local k = UnitName("player") .. "-" .. GetRealmName()
  LgDB.chars[k] = LgDB.chars[k] or {}; return LgDB.chars[k] end
local function Save() local t = {}; for s = 1, 18 do t[s] = GetInventoryItemLink("player", s) end; Mine().links = t end
'''
LG_KEEP = '''local f = CreateFrame("Frame"); local playing, played = false, false
for _, e in ipairs({ "PLAYER_LOGIN", "PLAYER_LOGOUT", "SKILL_LINES_CHANGED" }) do f:RegisterEvent(e) end
local function Save()
  LgDB = LgDB or {}; local c, p = LgDB, {}
  for _, i in ipairs({ GetProfessions() }) do local n, _, r = GetProfessionInfo(i); if n then p[n] = r; played = true end end
  if next(p) then c.prof = p return end
  --EMPTY
end
f:SetScript("OnEvent", function(_, e) if e == "PLAYER_LOGIN" then LgDB = LgDB or {}; C_Timer.After(1, Save) elseif e == "PLAYER_LOGOUT" then playing = false else playing = true Save() end end)
'''

CASES = {
    # 23 Dec: the stand-in had no regions and gave pictures as children, so jj Guide could not see another window's words
    'frame_parts': ({'Core.lua': '''
local f = CreateFrame("Frame", nil, UIParent); f:SetSize(50, 20); f:SetPoint("CENTER")
local t, s, k, a = f:CreateTexture(), f:CreateFontString(nil, "OVERLAY", "GameFontNormal"), CreateFrame("Button", nil, f), f:CreateAnimationGroup()
s:SetText("Words")
local r1, r2, r3 = f:GetRegions()
assert(r1 == t and r2 == s and r3 == nil and f:GetNumRegions() == 2, "regions")
assert(f:GetChildren() == k and select("#", f:GetChildren()) == 1 and f:GetNumChildren() == 1, "children")
'''}, None),
    # Guide 0.3.152 (Jun's FrameXML.log 21 Dec): the header named on both bindings
    'bind_header_twice': ({'Core.lua': 'BINDING_HEADER_BIND_HEADER_TWICE = "Two"\n',
                           '_bindings': '<Bindings>\n<Binding name="CLICK BindA:LeftButton" header="BIND_HEADER_TWICE"></Binding>\n'
                                        '<Binding name="CLICK BindB:LeftButton" header="BIND_HEADER_TWICE"></Binding>\n</Bindings>\n'},
                          'names the binding header BIND_HEADER_TWICE 2 times'),
    'bind_header_once': ({'Core.lua': 'BINDING_HEADER_BIND_HEADER_ONCE = "One"\n',
                          '_bindings': '<Bindings>\n<Binding name="CLICK BindC:LeftButton" header="BIND_HEADER_ONCE"></Binding>\n'
                                       '<Binding name="CLICK BindD:LeftButton"></Binding>\n</Bindings>\n'}, None),
    'bind_default_key': ({'Core.lua': 'BINDING_HEADER_BIND_DEFAULT_KEY = "Key"\n',
                          '_bindings': '<Bindings>\n<Binding name="CLICK BindE:LeftButton" header="BIND_DEFAULT_KEY" default="F7"></Binding>\n</Bindings>\n'},
                         'sets a default key (F7)'),
    'JunhotsRenameShown': ({'_toc_head': JJ_TOC, 'Core.lua': '''
local f = CreateFrame("Frame", "JunhotsRenameShownFrame")   -- Junhots Rename in a comment is fine
local function Say(msg) print("|cffe0a54cJunhots Rename:|r " .. msg) end
JunhotsRenameShownSay = Say
'''}, 'shows "Junhots Rename"'),
    'JunhotsRenameToc': ({'_toc_head': '## Title: Junhots Rename\n## Category: jjWoW', 'Core.lua': 'local x = 1\n'},
                         '## Title "Junhots Rename"'),
    'JunhotsRenameOk': ({'_toc_head': JJ_TOC, 'Core.lua': '''
local f = CreateFrame("Frame", "JunhotsRenameOkFrame")
local icon = "Interface\\\\AddOns\\\\JunhotsRenameOk\\\\media\\\\icon"
local travel = C_AddOns and C_AddOns.IsAddOnLoaded and C_AddOns.IsAddOnLoaded("JunhotsTravel")
local function Say(msg) print("|cffe0a54cjj Rename:|r " .. msg .. (travel and " (jj Travel shows the way)" or "")) end
JunhotsRenameOkSay = Say
'''}, None),
    'JunhotsRenameLater': ({'Core.lua': 'local function Say(m) print("Junhots Rename: " .. m) end\nJunhotsRenameLaterSay = Say\n'},
                           None),   # not renamed yet: warnings only until the addon ships its rename
    'opt_wipes_data': ({'Core.lua': OPTS.format(name='opt_wipes_data', store='db["pins"]', wipe='"scale"',
                                                 wtarget='db.settings')}, 'turning the option "Show pins" off and on (opt_wipes_data/Core.lua:14) removed opt_wipes_dataDB.pins'),
    'reset_wipes_data': ({'Core.lua': OPTS.format(name='reset_wipes_data', store='db.settings.pins', wipe='"scale", "trackerPos"',
                                                   wtarget='db')}, 'pressing "Reset to defaults" (reset_wipes_data/Core.lua:17) removed reset_wipes_dataDB.trackerPos'),
    'reset_wipes_allowed': ({'Core.lua': '-- gate-allow-wipe: trackerPos this reset also puts the tracker back on purpose\n'
                             + OPTS.format(name='reset_wipes_allowed', store='db.settings.pins', wipe='"scale", "trackerPos"',
                                           wtarget='db')}, None),
    'menu_wipes_data': ({'Core.lua': '''
local f = CreateFrame("Frame")
f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function()
  menu_wipes_dataDB = menu_wipes_dataDB or { pins = { { x = 1 } } }
  local db = menu_wipes_dataDB
  local b = CreateFrame("Button", nil, UIParent)
  b:SetText("Filter")
  b:SetScript("OnClick", function(self)
    MenuUtil.CreateContextMenu(self, function(owner, root)
      root:CreateCheckbox("Pins", function() return db.pins ~= false end, function() db.pins = not db.pins end)
    end)
  end)
end)
'''}, 'turning the option "Pins" off and on (menu_wipes_data/Core.lua:10) removed menu_wipes_dataDB.pins'),
    'deprecated_global': ({'Core.lua': '''
local function Banner(text)
  RaidNotice_AddMessage(RaidWarningFrame, text, ChatTypeInfo["RAID_WARNING"])
end
GateDepBanner = Banner
'''}, 'uses RaidNotice_AddMessage, which WoW Forever only has when the cvar loadDeprecationFallbacks is on'),
    'deprecated_global_ok': ({'Core.lua': '''
local function Banner(text, c)
  if RaidWarningUtil and RaidWarningUtil.AddMessage then RaidWarningUtil.AddMessage(text, c)
  elseif RaidNotice_AddMessage then RaidNotice_AddMessage(RaidWarningFrame, text, c) end
  local say = (C_ChatInfo and C_ChatInfo.SendChatMessage) or SendChatMessage
end
GateDepBanner = Banner
local f = CreateFrame("Frame"); f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function()
  local Known = IsPlayerSpell or (C_SpellBook and C_SpellBook.IsSpellKnown) or IsSpellKnown
  GateDepKnown = Known(686)
end)
'''}, None),
    'deprecated_global_run': ({'Core.lua': '''
local f = CreateFrame("Frame"); f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function()
  GateDepKnown = IsPlayerSpell(686) -- gate: ok the stand-in itself must have no IsPlayerSpell (Forever default)
end)
'''}, "attempt to call global 'IsPlayerSpell'"),
    'opt_data_ok': ({'Core.lua': OPTS.format(name='opt_data_ok', store='db.settings.pins', wipe='"scale"',
                                              wtarget='db.settings')}, None),
    'stack_price': ({'Core.lua': '''
local function money(c) return c .. "c" end
local function drawRow(r, p)
  r.name:SetText(p.name .. (p.n > 1 and ("  |cff8a8478\u00d7" .. p.n .. "|r") or ""))
  r.val:SetText(money(p.worth))
end
GateStackDraw = drawRow
'''}, 'stack count'),
    'stack_price_ok': ({'Core.lua': '''
local function money(c) return c .. "c" end
local function drawRow(r, p)
  r.name:SetText(p.name .. (p.n > 1 and ("  |cff8a8478\u00d7" .. p.n .. "|r") or ""))
  r.val:SetText(money(p.worth))
  r.sub:SetText(p.n > 1 and (money(p.worth / p.n) .. " each") or "")
end
GateStackOkDraw = drawRow
'''}, None),
    'rival_defer': ({'Core.lua': '''
local function lines(id)
  local IsLoaded = (C_AddOns and C_AddOns.IsAddOnLoaded) or IsAddOnLoaded
  local other = IsLoaded and IsLoaded("Disenchantry")
  if other then return nil end
  return { "Disenchant", 100 }
end
GateRivalDeferLines = lines
'''}, 'hides its own feature when Disenchantry is loaded'),
    'rival_defer_not': ({'Core.lua': '''
local function autoSell()
  local IsLoaded = (C_AddOns and C_AddOns.IsAddOnLoaded) or IsAddOnLoaded
  if not (IsLoaded and IsLoaded("Leatrix_Plus")) then return false end
  return true
end
GateRivalDeferNotSell = autoSell
'''}, None),
    'rounded_roll': ({'Core.lua': '''
local f = CreateFrame("Frame")
f.off = 0
f:SetScript("OnUpdate", function(self, dt)
  self.off = math.floor(((self.off + dt * 22) % 500) * 2 + 0.5) / 2
end)
'''}, 'rounds a moving place'),
    'rounded_roll_ok': ({'Core.lua': '''
local f = CreateFrame("Frame")
f.pos, f.off = 0, 0
f:SetScript("OnUpdate", function(self, dt)
  self.pos = (self.pos + math.min(dt, 0.1) * 22) % 500
  self.off = math.floor(self.pos * 2 + 0.5) / 2
end)
'''}, None),
    'clean': ({'Core.lua': '''
local f = CreateFrame("Frame")
f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function()
  GateCleanDB = GateCleanDB or {}
  local name = C_Item.GetItemInfo(6948)
  SLASH_GATECLEAN1 = "/gateclean"
  SlashCmdList.GATECLEAN = function() print(name) end
end)'''}, None),
    'forbidden_event': ({'Core.lua': 'local f = CreateFrame("Frame")\nf:RegisterEvent("COMBAT_LOG_EVENT_UNFILTERED")'},
                        'COMBAT_LOG_EVENT_UNFILTERED'),
    # 25 Dec (Jun's play): jj Market 0.9.202 BankAway.lua:18 gave GetItemMaxStackSize an item number: "Put away" stopped with an error at the bank;
    # the names in Sell.lua and SoldLine.lua do not exist, and their guards hid it
    'api_number': ({'Core.lua': 'local function maxStack(id)\n  if C_Item and C_Item.GetItemMaxStackSize then local n = C_Item.GetItemMaxStackSize(id); if n then return n end end\nend\nApi_numberMax = maxStack'},
                   'Core.lua:2: gives C_Item.GetItemMaxStackSize an item number, link or name'),
    'api_number_use': ({'Core.lua': 'function Api_number_useMax(m) return select(2, pcall(C_Item.GetItemMaxStackSize, m.itemID)) end'}, 'use C_Item.GetItemMaxStackSizeByID'),
    'api_number_run': ({'Core.lua': 'local ask, what = C_Item.GetItemMaxStackSize, 2589\nask(what)'}, "bad argument #1 to 'GetItemMaxStackSize'"),
    'api_gone': ({'Core.lua': 'function Api_goneMax(id) return C_Item and C_Item.GetItemMaxStackByID and C_Item.GetItemMaxStackByID(id) end'},
                 'asks for C_Item.GetItemMaxStackByID, which WoW Forever\'s client does not have'),
    'api_gone_alias': ({'Core.lua': 'local Q, T = C_QuestLog, C_TradeSkillUI\nfunction Api_gone_aliasName(q) return Q and Q.GetQuestInfo and Q.GetQuestInfo(q) end'}, 'asks for C_QuestLog.GetQuestInfo'),
    'api_gone_third_file': ({'Core.lua': 'local a = 1', 'Mid.lua': 'local b = 2', 'Zed.lua': 'function Api_gone_third_fileMax(id) return C_Item.GetItemMaxStackCount(id) end'},
                            'Zed.lua:1: asks for C_Item.GetItemMaxStackCount'),
    'bank_error': ({'_toc_head': '## SavedVariables: BankErrorDB', 'Core.lua': 'BankErrorDB = BankErrorDB or {}\nlocal f, open = CreateFrame("Frame"), false\nf:RegisterEvent("BANKFRAME_OPENED"); f:RegisterEvent("BANKFRAME_CLOSED")\n'
                    'f:SetScript("OnEvent", function(_, e) open = e == "BANKFRAME_OPENED"; if open then C_Timer.After(0.7, function()\n'
                    '  local it = open and C_Container.GetContainerItemInfo(-1, 1); if it then local n = it.stackCount + it.noSuchThing end end) end end)\n'},
                   'played with things in the bags, bank, mailbox and auction house: bank_error/Core.lua:5:'),
    'api_ok': ({'Core.lua': '-- C_Item.GetItemMaxStackByID in a comment\n-- gate-allow-api: C_Item.OnlyInAnotherClient asked for on purpose\n'
                            'local CI, at = C_Item, ItemLocation and ItemLocation.CreateEmpty and ItemLocation:CreateEmpty()\n'
                            'function Api_okMax(id) return CI.GetItemMaxStackSizeByID and CI.GetItemMaxStackSizeByID(id), at and CI.GetItemMaxStackSize(at) end\n'
                            'function Api_okRunes() return C_Engraving and C_Engraving.IsEngravingEnabled(), C_Item.OnlyInAnotherClient end\n'
                            'local function mine() local CI = { Mine = function() end }; return CI.Mine() end\nfunction Api_okOther(CI) mine(); return CI.Whatever end'}, None),
    'gone_event': ({'Core.lua': 'local f = CreateFrame("Frame")\nf:RegisterEvent("LEARNED_SPELL_IN_TAB")\nf:RegisterEvent("SPELLS_CHANGED")'},
                   'LEARNED_SPELL_IN_TAB, which WoW Forever\'s client does not have'),
    'gone_event_pcall': ({'Core.lua': 'local f = CreateFrame("Frame")\nfor _, e in ipairs({ "SKILL_LINES_CHANGED",\n  "LEARNED_SPELL_IN_TAB" }) do pcall(f.RegisterEvent, f, e) end'},
                         'it is LEARNED_SPELL_IN_SKILL_LINE now'),
    'gone_event_ok': ({'Core.lua': 'local f = CreateFrame("Frame")\nfor _, e in ipairs({ "LEARNED_SPELL_IN_SKILL_LINE", "SPELLS_CHANGED" }) do f:RegisterEvent(e) end\nlocal SLOTS = { "INVTYPE_HEAD", "INVTYPE_NECK" }'},
                      None),
    'gone_event_on': ({'Core.lua': 'local ns = {}\nfunction ns.On(e, fn) pcall(CreateFrame("Frame").RegisterEvent, CreateFrame("Frame"), e) end\nns.On("LOOT_HISTORY_FULL_UPDATE", function() end)'},
                      'LOOT_HISTORY_FULL_UPDATE, which WoW Forever\'s client does not have'),
    'gone_event_split': ({'Core.lua': 'local f = CreateFrame("Frame")\nfor _, e in ipairs({\n  "SPELLS_CHANGED", "BAG_UPDATE",\n  "CRAFT_CLOSE",\n}) do pcall(f.RegisterEvent, f, e) end'},
                         'CRAFT_CLOSE, which WoW Forever\'s client does not have'),
    'gone_event_any': ({'Core.lua': 'local f = CreateFrame("Frame")\nf:SetScript("OnEvent", function(_, e) if e == "LEARNED_SPELL_IN_TAB" then print(e) end end)'},
                       'LEARNED_SPELL_IN_TAB, which WoW Forever\'s client does not have'),
    'gone_event_far': ({'Core.lua': "local EV = { 'SPELLS_CHANGED',\n  'LEARNED_SPELL_IN_TAB' }\nlocal f = CreateFrame('Frame')\n"
                                    "local x = 1\nlocal y = 2\nlocal z = 3\nfor _, ev in ipairs(EV) do f:RegisterEvent(ev) end"},
                       'LEARNED_SPELL_IN_TAB'),
    'gone_event_single': ({'Core.lua': "local f = CreateFrame('Frame')\nf:RegisterEvent('SPELLS_CHANGED'); f:RegisterEvent('CRAFT_CLOSE')"},
                          'CRAFT_CLOSE, which WoW Forever\'s client does not have'),
    'gone_event_layout_ok': ({'Core.lua': 'local f = CreateFrame("Frame")\nf:RegisterEvent("CHAT_MSG_LOOT")\nfor _, k in ipairs({ "LOOT_ROLL_YOU_WON", "LOOT_ITEM_SELF" }) do print(_G[k]) end\nlocal t = f:CreateTexture()\nfor _, p in ipairs({ { "TOPLEFT", "TOPRIGHT" }, { "BOTTOMLEFT", "BOTTOMRIGHT" } }) do t:SetPoint(p[1]) end\nf:RegisterEvent("TRADE_SHOW"); print(UnitName("NPC"))\n'
                                         'for _, c in ipairs({ "CHAT_MSG_SAY", "MONSTER_PARTY" }) do print(c) end\n'
                                         'for _, g in ipairs({ "ERR_QUEST_ACCEPTED_S", "QUEST_ACCEPTED", "LOOT_ITEM_SELF" }) do print(_G[g]) end\n'
                                         'f:RegisterEvent("BAG_UPDATE"); GameTooltip:SetOwner(f, "ANCHOR_RIGHT")\n'
                                         'if C_EventUtils and C_EventUtils.IsEventValid("LEARNED_SPELL_IN_TAB") then f:RegisterEvent("LEARNED_SPELL_IN_TAB") end\n'
                                         'local ns = { On = function(k) return k end }; print(ns.On("XP_BAR"))'},
                             None),
    'gone_event_table': ({'Core.lua': 'local EV = { "AUCTION_ITEM_LIST_UPDATE", "PLAYER_LOGIN" }\nlocal f = CreateFrame("Frame")\nfor _, e in ipairs(EV) do pcall(f.RegisterEvent, f, e) end'},
                         'names the event AUCTION_ITEM_LIST_UPDATE'),
    'gone_event_key': ({'Core.lua': 'local H = { PLAYER_LOGIN = function() end, CRAFT_SHOW = function() end }\nlocal f = CreateFrame("Frame")\nfor e in pairs(H) do pcall(f.RegisterEvent, f, e) end'},
                       'names the event CRAFT_SHOW'),
    'gone_event_callback': ({'Core.lua': 'EventRegistry:RegisterFrameEventAndCallback("MADE_UP_CALLBACK_EVENT", function() end)'},
                            'MADE_UP_CALLBACK_EVENT'),
    'gone_event_noparen': ({'Core.lua': 'local f = CreateFrame("Frame")\npcall(function() f:RegisterEvent "MADE_UP_EVENT_NAME" end)'},
                           'asks for the event MADE_UP_EVENT_NAME'),
    'missing_api': ({'Core.lua': '''
local f = CreateFrame("Frame")
f:RegisterEvent("QUEST_COMPLETE")
f:SetScript("OnEvent", function(_, _, link)
  local _, _, _, _, _, _, _, _, _, _, sell = GetItemInfo(link)
end)'''}, 'GetItemInfo'),
    'nil_saved_vars': ({'Core.lua': '''
local f = CreateFrame("Frame")
f:RegisterEvent("ADDON_LOADED")
f:SetScript("OnEvent", function(_, _, name)
  if name ~= "nil_saved_vars" then return end
  local db = nil_saved_varsDB
  db.runs = db.runs or {}
end)'''}, "attempt to index local 'db'"),
    'slow_login': ({'Core.lua': '''
local f = CreateFrame("Frame")
f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function()
  local t = {}
  for i = 1, 4000000 do t[#t + 1] = tostring(i) .. "x" end
end)'''}, 'budget'),
    'world_freeze': ({'Core.lua': '''
local f = CreateFrame("Frame")
f:RegisterEvent("TAXIMAP_OPENED")
local function PlanFlights()
  local t = {}
  for i = 1, 400000 do t[#t + 1] = tostring(i) .. "x" end
end
f:SetScript("OnEvent", function()
  if GetSubZoneText() == "Camp Mojache" then PlanFlights() end
end)'''}, 'Camp Mojache: one TAXIMAP_OPENED run'),
    'world_hang': ({'Core.lua': '''
C_Timer.NewTicker(0.5, function()
  if GetSubZoneText() ~= "Kargath" then return end
  local n = 0
  while true do n = n + 1 end
end)'''}, 'Kargath: one timer run ran over'),
    'sync_route': ({'Core.lua': '''
local R = JunhotsTravel and JunhotsTravel.Route
local function Trip(a, b) if R then return R(a.c, a.wx, a.wy, b.c, b.wx, b.wy) end end'''}, 'JunhotsTravel.Route'),
    'plus_count': ({'Core.lua': 'local function M(n) return "  +" .. n .. " more (Shift)" end\nlocal function L(m) return "+" .. #m.later .. " later" end'}, '"+N"'),
    'plus_count_fmt': ({'Core.lua': 'local function Q(n) return ("+%d quests"):format(n) end'}, '"+N"'),
    # (board 19 Dec: Market 0.9.106's "+ 13 more" got past: a space after the plus)
    'plus_count_space_lit': ({'Core.lua': 'local function M() return "+ 13 more" end'}, '"+N"'),
    'plus_count_space_fmt': ({'Core.lua': 'local tr = function(s) return s end\nlocal function M(n) return (tr"+ %d more"):format(n) end'}, '"+N"'),
    'plus_count_space_cat': ({'Core.lua': 'local function L(n) return "+ " .. n .. " later" end'}, '"+N"'),
    'plus_count_space_tostring': ({'Core.lua': 'local function L(n) return "+  " .. tostring(n) .. " more" end'}, '"+N"'),
    'plus_count_space_ok': ({'Core.lua': 'local function X(x) return "+ " .. x .. " xp" end\nlocal function G(p) return ("+ %d%%"):format(p) end\n'
                             'local function S(a, b) return a .. " + " .. b end\nlocal function R() return "+ 250 xp" end'}, None),
    'plus_count_ok': ({'Core.lua': 'local function money(c) return c .. "c" end\n'
                       'local function G(p) return "+" .. p .. "%" end\nlocal function C(c) return "+" .. money(c) .. "|r" end\n'
                       'local function X(x) return "+" .. x .. " xp" end\nlocal function A(n) return "and " .. n .. " more" end\n'
                       '-- "+3 more" in a comment is fine\nlocal function P(p) return ("+%d%%"):format(p) end'}, None),
    'dash_text': ({'Core.lua': '-- levels 1–5 (a comment is fine)\nlocal function L(a, b) return a .. "–" .. b end'}, 'dash'),
    'dash_escaped': ({'Core.lua': 'local function L(a, b) return a .. "\\226\\128\\147" .. b end'}, 'dash'),
    'reloadui': ({'Core.lua': 'SLASH_RLX1 = "/rlx"\nSlashCmdList.RLX = function() ReloadUI() end'}, 'ReloadUI'),
    'hide_uiparent': ({'Core.lua': 'local function f() UIParent:SetAlpha(0) end'}, 'UIParent'),
    'global_clash': ({'Core.lua': 'SLASH_OPENMAP1 = "/openmap"\nSlashCmdList.OPENMAP = function() end'}, '/openmap'),
    'missing_file': ({'Core.lua': 'local x = 1', '_toc_extra': 'Gone.lua'}, 'Gone.lua'),
    'too_many_frames': ({'Core.lua': 'for i = 1, 9000 do CreateFrame("Frame") end'}, 'Frame objects'),
    # 5 Dec: Junhots Pets 0.2.7 "Spells to learn" page sat over the spellbook; clicking the book's own category tabs
    # changed nothing you could see (the page stayed on top) -> "it wouldn't let me click on this"
    'spellbook_tabs': ({'Core.lua': SPELLPAGE.format(anchor='6, -77', hook='')}, 'the tab seems to do nothing'),
    # the same page placed over the tabs themselves
    'spellbook_tabs_covered': ({'Core.lua': SPELLPAGE.format(anchor='6, -30', hook=HIDE_ON_TAB)},
                               "spellbook's Tab1 (tab) is under a mouse frame of ours"),
    # the fixed page: hides when a game tab is clicked; covering the pages is on purpose and says why
    'spellbook_ok': ({'Core.lua': SPELLPAGE.format(anchor='6, -77', hook=HIDE_ON_TAB)}, None),
    # Pets 0.2.x MerchantFrame:SetAlpha(0) under its own Demon Trainer window, Market Sell.lua AuctionHouseFrame:SetAlpha(0)
    # under its own AH window: any game button left uncovered still takes clicks nobody can see
    'merchant_alpha0': ({'Core.lua': ALPHA0.format(win='MerchantFrame', ev='MERCHANT_SHOW', close='MERCHANT_CLOSED', h=300)},
                        'we made the merchant invisible'),
    'ah_alpha0': ({'Core.lua': ALPHA0.format(win='AuctionHouseFrame', ev='AUCTION_HOUSE_SHOW', close='AUCTION_HOUSE_CLOSED', h=500)},
                  'auction house invisible (alpha 0) but its BuyTab'),
    # the fix Pets 0.2.9 uses: the uncovered game tabs stop taking the mouse while the window is invisible
    'merchant_alpha0_tabs_off': ({'Core.lua': ALPHA0.format(win='MerchantFrame', ev='MERCHANT_SHOW', close='MERCHANT_CLOSED', h=440)
                                  + 'hooksecurefunc(MerchantFrame, "SetAlpha", function(_, a) MerchantFrameTab1:EnableMouse(a > 0); '
                                    'MerchantFrameTab2:EnableMouse(a > 0) end)\n'}, None),
    'ah_alpha0_covered': ({'Core.lua': ALPHA0.format(win='AuctionHouseFrame', ev='AUCTION_HOUSE_SHOW', close='AUCTION_HOUSE_CLOSED', h=600)}, None),
    'invisible_button': ({'Core.lua': INVISIBLE}, 'shown at alpha 0 but still takes the mouse'),
    # Gear 0.2.5 slot view (5 Dec): a 1 px divider pinned TOPLEFT + RIGHT grew to the window's middle (a line through the
    # panel), rows pinned the same way overlapped and caught each other's clicks; found when the window opens (/command)
    'anchor_mix': ({'Core.lua': PANEL.format(line='d:SetPoint("TOPLEFT", w, "TOPLEFT", 10, -40); d:SetPoint("RIGHT", w, "RIGHT", -10, 0)')},
                   'is pinned by its top and a middle point'),
    'anchor_slant': ({'Core.lua': PANEL.format(line='d:SetPoint("TOPLEFT", w, "TOPLEFT", 10, -40); d:SetPoint("TOPRIGHT", w, "TOPRIGHT", -10, -60)')},
                     'two anchors on the same height point to different places'),
    # code the stand-in never runs: JunhotsKit K.Glint pinned TOP + BOTTOM, then a tween moved its LEFT (width ignored)
    'anchor_mix_code': ({'Core.lua': '''
local function glint(region)
  local g = region:CreateTexture(nil, "OVERLAY")
  g:SetPoint("TOP"); g:SetPoint("BOTTOM"); g:SetWidth(36)
  C_Timer.NewTicker(10, function() g:SetPoint("LEFT", region, "LEFT", 5, 0) end)
end
if false then glint(UIParent) end
'''}, 'is anchored TOP and then LEFT'),
    # an old JunhotsKit copy must not ship (board 5 Dec: kit fixes reach every addon)
    'old_kit': ({'Core.lua': 'local x = 1', 'Libs/JunhotsKit/JunhotsKit.lua': 'local MINOR = 3\nlocal K = {}\n'}, 'bundles JunhotsKit MINOR 3'),
    # not a mix: a new local with the same name (Travel Settings.lua loops), an if arm that returns (Map Bar.lua)
    'anchor_code_ok': ({'Core.lua': '''
local f = CreateFrame("Frame", nil, UIParent)
for i = 1, 3 do local t = f:CreateTexture(); t:SetPoint("TOPLEFT", i, 0) end
for i = 1, 3 do local t = f:CreateTexture(); t:SetPoint("BOTTOM", i, 0) end
local function place(bar)
  local title = f:CreateFontString()
  if bar then
    title:SetPoint("RIGHT", bar, "RIGHT", -14, 0)
    return
  end
  title:SetPoint("TOP", 0, -10)
end
place(nil)
'''}, None),
    # Map 0.2.61 (Jun 21 Dec "do we have a way to toggle the options?"): its search box, pin and gear sat on the map's
    # title bar at the window's level + 20, under the game's own frame art (NineSlice, level 500): never seen
    'title_art_hidden': ({'Core.lua': TITLEBTN.format(level='WorldMapFrame:GetFrameLevel() + 20', y='-2', x='-80', point='TOPRIGHT')},
                         "hidden under the game's window art"),
    # (26 Dec, jj Travel with real saves: its arrow stands at the top of the screen all the time, the map opens over it: no fault. The minimap's zoom is a number)
    'title_art_stood': ({'Core.lua': """local f = CreateFrame("Button", "GateArrow", UIParent)
f:SetSize(20, 20); f:SetFrameStrata(WorldMapFrame:GetFrameStrata()); f:SetPoint("TOPRIGHT", WorldMapFrame, "TOPRIGHT", -80, -2); f:EnableMouse(true)
local t = f:CreateTexture(); t:SetAllPoints(); t:SetColorTexture(1, 1, 1); f:Show()
GateZoom = Minimap:GetZoom() < 2
"""}, None),
    # (26 Dec, jj Pets with real saves) a button of ours on the spellbook opens a window of its own in the middle of the screen: left open, the
    # auction house opens beside it, and that is the player's choice. The same window hung on the spellbook must go with it.
    'left_open_own': ({'Core.lua': LEFTOPEN.format(point='"CENTER", UIParent, "CENTER", 0, 0')}, None),
    'left_open_hung': ({'Core.lua': LEFTOPEN.format(point='"TOPLEFT", PlayerSpellsFrame, "TOPLEFT", 160, -40')}, "the auction house's Browse"),
    # the same in the window's bottom-right corner (the map's size grip)
    'title_art_corner': ({'Core.lua': TITLEBTN.format(level='WorldMapFrame:GetFrameLevel() + 30', y='4', x='-4', point='BOTTOMRIGHT')},
                         "bottom-right corner"),
    # the fix Map 0.2.62 uses: over the window's NineSlice and TitleContainer
    'title_art_ok': ({'Core.lua': TITLEBTN.format(level='math.max(WorldMapFrame.BorderFrame.NineSlice:GetFrameLevel(), WorldMapFrame.BorderFrame.TitleContainer:GetFrameLevel()) + 2',
                                                  y='-2', x='-80', point='TOPRIGHT')}, None),
    # (a drag strip over the title bar with nothing to see (Map's window mover) hides nothing)
    'title_art_strip_ok': ({'Core.lua': 'local m = CreateFrame("Frame", nil, WorldMapFrame); m:SetSize(400, 20)\n'
                            'm:SetPoint("TOPLEFT", WorldMapFrame, "TOPLEFT", 60, -2); m:EnableMouse(true)\n'
                            'm:SetScript("OnMouseDown", function() end)'}, None),
    # (review 0.2.62: a frame of ours elsewhere on screen, in a lower layer, that the map's title bar covers: it is under
    # the window as a whole, which is fine)
    'title_art_hud_ok': ({'Core.lua': 'local b = CreateFrame("Button", nil, UIParent); b:SetSize(20, 20); b:SetFrameStrata("LOW")\n'
                          'b:SetPoint("TOPRIGHT", WorldMapFrame, "TOPRIGHT", -80, -2); b:SetScript("OnClick", function() end)\n'
                          'local t = b:CreateTexture(nil, "ARTWORK"); t:SetAllPoints(); t:SetAtlas("questlog-icon-setting")'}, None),
    # (review 0.2.62: a control whose only picture shows on hover (the HIGHLIGHT layer) has nothing to see)
    'title_art_hover_ok': ({'Core.lua': TITLEBTN.format(level='WorldMapFrame:GetFrameLevel() + 20', y='-2', x='-80', point='TOPRIGHT')
                            .replace('b:CreateTexture(nil, "ARTWORK")', 'b:CreateTexture(nil, "HIGHLIGHT")')}, None),
    # (off the art: in the window's middle, at its own level, nothing hides it)
    'title_art_middle_ok': ({'Core.lua': TITLEBTN.format(level='WorldMapFrame:GetFrameLevel() + 20', y='-300', x='-400', point='TOPRIGHT')}, None),
    'window_tall': ({'Core.lua': SIZEWIN.format(note='', size='420, 802', body='')}, '802 tall'),
    'window_wide_tab': ({'Core.lua': SIZEWIN.format(note='', size='986, 478', body='local t = CreateFrame("Button", nil, w); t:SetSize(44, 48); t:SetPoint("TOPLEFT", w, "TOPRIGHT", -3, -60)')},
                        '1027 wide (reaching out: window_wide_tab/Core.lua:4)'),
    'window_child_tall': ({'Core.lua': SIZEWIN.format(note='', size='420, 600', body='local l = CreateFrame("Frame", nil, w); l:SetSize(400, 300); l:SetPoint("TOP", w, "BOTTOM", 0, 0)')}, '900 tall'),
    'window_scaled': ({'Core.lua': SIZEWIN.format(note='', size='420, 700', body='w:SetScale(1.2)')}, '840 tall'),
    'window_scroll_ok': ({'Core.lua': SIZEWIN.format(note='', size='420, 600', body=SCROLLBODY)}, None),
    'window_full_ok': ({'Core.lua': SIZEWIN.format(note='', size='420, 600', body='w:ClearAllPoints(); w:SetAllPoints(UIParent)')}, None),
    'window_faded_ok': ({'Core.lua': SIZEWIN.format(note='', size='420, 600', body='local g = CreateFrame("Frame", nil, w); g:SetSize(420, 1400); g:SetPoint("CENTER"); g:SetAlpha(0)')}, None),
    'window_fits_ok': ({'Core.lua': SIZEWIN.format(note='-- gate: fits it sets its height from UIParent:GetHeight() when shown\n', size='420, 802', body='')}, None),
    'anchor_ok': ({'Core.lua': PANEL.format(line='d:SetPoint("TOPLEFT", w, "TOPLEFT", 10, -40); d:SetPoint("TOPRIGHT", w, "TOPRIGHT", -10, -40)')}, None),
    # Jun's exact case can never be allowed away: the page still fails with an allow line for the whole window
    'spellbook_tabs_allowed': ({'Core.lua': '-- gate-allow-cover: PlayerSpellsFrame our page covers the whole book\n'
                                + SPELLPAGE.format(anchor='6, -77', hook='')}, 'the tab seems to do nothing'),
    # an allow line needs a reason
    'cover_no_reason': ({'Core.lua': SPELLPAGE.replace('our page shows the spells to learn in place of the book\'s pages', 'x')
                         .format(anchor='6, -77', hook=HIDE_ON_TAB)}, "spellbook's Pages (its contents) is under"),
    # font glyphs (board 21 Dec; Market 0.9.12x: the ruRU Friz has no "·", so "12 · 3" read "12  3" there)
    'glyph_dot_ruRU': ({'Core.lua': 'local f = CreateFrame("Frame", "GlyphDotWin", UIParent)\n'
                        'local t = f:CreateFontString(nil, "OVERLAY", "GameFontNormal")\nt:SetText("Left  \\194\\183  Right")\n'},
                       'glyphs (ruRU): "\u00b7" (MIDDLE DOT, U+00B7) is not in FRIZQT___CYR.TTF'),
    'glyph_dot_by_language': ({'Core.lua': 'local DOT = GetLocale() == "ruRU" and "\\226\\128\\162" or "\\194\\183"\n'
                               'local f = CreateFrame("Frame", "GlyphLangWin", UIParent)\n'
                               'local t = f:CreateFontString(nil, "OVERLAY", "GameFontNormal")\nt:SetText("Left " .. DOT .. " Right")\n'}, None),
    # Pets 0.2.24: a check mark in a tooltip line; no game tooltip font has it, English included
    'glyph_tooltip_check': ({'Core.lua': 'local b = CreateFrame("Button", "GlyphTipBtn", UIParent)\nb:SetSize(20, 20)\n'
                             'b:SetScript("OnEnter", function(s) GameTooltip:SetOwner(s, "ANCHOR_RIGHT")\n'
                             '  GameTooltip:AddLine("Learned  \\226\\156\\147")\n  GameTooltip:Show() end)\n'},
                            'glyphs (enUS): "\u2713" (CHECK MARK, U+2713) is not in'),
    # Jun's log 24 Dec (jj Guide 0.3.166's header): true where a tooltip's alpha belongs is an error, seen only with the mouse there
    'tip_alpha': ({'Core.lua': 'local function Tip(s) GameTooltip:SetText(s.full or f(1, 2), 1, 1, 1, true) end\n'},
                  "Core.lua:1: gives a tooltip's SetText true or false where its alpha belongs"),
    'tip_alpha_hover': ({'Core.lua': 'local WRAP = true\nlocal b = CreateFrame("Button", "TipAlphaBtn", UIParent)\nb:SetSize(20, 20)\nb:SetPoint("CENTER")\n'
                         'b:SetScript("OnEnter", function(s) GameTooltip:SetText("Hello", 1, 1, 1, WRAP) end)\n'},
                        "load test (OnEnter): tip_alpha_hover/Core.lua:5: bad argument #5 to 'SetText'"),
    # (the same in a window that only its slash command opens)
    'tip_line_window': ({'Core.lua': 'SLASH_TIPLINE1 = "/tipline"\nSlashCmdList.TIPLINE = function()\nlocal b = CreateFrame("Button", "TipLineBtn", UIParent)\nb:SetSize(20, 20)\n'
                         'b:SetPoint("CENTER")\nb:SetScript("OnEnter", function(s) GameTooltip:AddLine("Hello", true) end)\nend\n'}, "Core.lua:6: bad argument #2 to 'AddLine'"),
    'tip_ok': ({'Core.lua': 'local b = CreateFrame("Button", "TipOkBtn", UIParent)\nb:SetSize(20, 20)\nb:SetPoint("CENTER")\nb:SetScript("OnEnter", function(s)\n'
                'GameTooltip:SetText("Hello, (you)", 1, 1, 1, 1, true); GameTooltip:SetText("Hello", nil, nil, nil, nil, true)\n'
                'GameTooltip:AddLine("Line", 1, 1, 1, true); GameTooltip:AddDoubleLine("a", "b", 1, 1, 1, 1, 1, 1); s:SetAlpha(C_Nothing.Here or 1) end)\n'}, None),
    'glyph_no_font_file': ({'Core.lua': 'local f = CreateFrame("Frame", "GlyphNoFont", UIParent)\nlocal t = f:CreateFontString(nil, "OVERLAY")\n'
                            't:SetFont("Interface\\\\AddOns\\\\GlyphNoFontFile\\\\media\\\\Nope.ttf", 12, "")\nt:SetText("Caf\\195\\169")\n'},
                           'a font file the game does not have'),
    # a sign in code the stand-in never shows: in none of the fonts the addon draws with
    'glyph_code_only': ({'Core.lua': 'local MARK = "\\226\\134\\146"\nlocal function Later(fs) fs:SetText("Next " .. MARK) end\n'},
                        'glyphs (enUS): "\u2192"'),
    # words of other languages for reading the game's own text (gsub patterns, Korean coin words): never shown
    'glyph_other_words': ({'Core.lua': 'local function Coins(t) return (t:gsub("\\234\\179\\168\\235\\147\\156", "g")) end\n'
                           'local W = { "\\234\\179\\168\\235\\147\\156" }\nlocal x = Coins("1g")\n'}, None),
    # Market 0.9.123+: its translate call swaps "·" for "•" on ruRU, so the English line given to it is not what shows
    'glyph_translated_line': ({'Core.lua': 'local LOC = GetLocale()\n'
                               'local function tr(s) if LOC == "ruRU" then return (s:gsub("\\194\\183", "\\226\\128\\162")) end return s end\n'
                               'local b = CreateFrame("Button", "GlyphTrBtn", UIParent)\nb:SetSize(20, 20)\n'
                               'b:SetScript("OnEnter", function(s) GameTooltip:SetOwner(s, "ANCHOR_RIGHT")\n'
                               '  GameTooltip:AddLine(tr"Left  \\194\\183  Right")\n  GameTooltip:Show() end)\n'}, None),
    # a translation file: only its own language, in that language's font
    'glyph_locale_file': ({'Core.lua': 'GlyphLocaleT = {}\n',
                           'Locales/ruRU.lua': 'if GetLocale() ~= "ruRU" then return end\n'
                           'GlyphLocaleT.done = "\\208\\147\\208\\190\\209\\130\\208\\190\\208\\178\\208\\190 \\226\\134\\146"\n'},
                          'glyphs (ruRU): "\u2192"'),
    # 22 Dec (Market 0.9.127 zh Locales): the English key of T["..."] = "..." is looked up, never drawn; its value is
    'glyph_locale_key': ({'Core.lua': 'GlyphKeyT = {}\n',
                          'Locales/zhCN.lua': 'if GetLocale() ~= "zhCN" then return end\nlocal T = GlyphKeyT\n'
                          'T["Next \\226\\128\\186"] = "\\228\\184\\139\\228\\184\\128\\230\\173\\165 >"\n'
                          'T [ "Back \\226\\128\\185" ]="< \\232\\191\\148\\229\\155\\158"\n'}, None),
    # saved data (board 22 Dec, jj Gear 0.2.55): at a real logout the game does not answer what you wear, your gold ...
    'logout_gear_lost': (dict(_toc_head=LG_SV, **{'Core.lua': LG_READ + '''
f:SetScript("OnEvent", function(_, e) if e == "PLAYER_LOGIN" then Mine() C_Timer.After(1, Save) else Save() end end)'''}), 'lost at logout: LgDB.chars.<you>.links.*'),
    # jj Market 0.9.129 Money.lua: "GetMoney() or 0" noted at logout (Jun's gold log: 3271598, then 0)
    'logout_gold_zero': (dict(_toc_head=LG_SV, **{'Core.lua': '''LgDB = LgDB or {}
local f = CreateFrame("Frame"); f:RegisterEvent("PLAYER_LOGIN"); f:RegisterEvent("PLAYER_LOGOUT")
f:SetScript("OnEvent", function() LgDB.gold = GetMoney() or 0 end)'''}), 'lost at logout: LgDB.gold (1 value, e.g. gold: 3271598 -> 0)'),
    # kept at logout, but believed at login: the save is empty for the whole session
    'login_gear_lost': (dict(_toc_head=LG_SV, **{'Core.lua': LG_READ + '''
f:SetScript("OnEvent", function(_, e) if e == "PLAYER_LOGIN" then Mine() C_Timer.After(1, Save) elseif e == "PLAYER_EQUIPMENT_CHANGED" then Save() end end)'''}),
                        'silent 3 s after a login or a /reload: LgDB.chars.<you>.links.*'),
    # the fix that goes too far: what reads empty is never saved, so a profession you dropped stays for ever
    'logout_never_empty': (dict(_toc_head=LG_SV, **{'Core.lua': LG_KEEP.replace('--EMPTY', '')}), 'a dropped profession never leaves the save'),
    # right: a silent game never empties the save, a change made while playing does
    'logout_right': (dict(_toc_head=LG_SV, **{'Core.lua': LG_KEEP.replace('--EMPTY', 'if played and playing then c.prof = p return end')}), None),
    # right as well (jj Market 0.9.130): "none" is believed only half a minute after login, when the lists are loaded
    'logout_right_later': (dict(_toc_head=LG_SV, **{'Core.lua': LG_KEEP.replace('--EMPTY', 'if playing and GetTime() - at > 30 then c.prof = p return end')
                                                   .replace('then LgDB = LgDB or {};', 'then LgDB = LgDB or {}; at = GetTime();').replace('local playing, played = false, false', 'local playing, played, at = false, false, 0')}), None),
    'logout_meant': (dict(_toc_head=LG_SV, **{'Core.lua': '''LgDB = LgDB or {}   -- gate-allow-silent: LgDB.gold only this session's own number
local f = CreateFrame("Frame"); f:RegisterEvent("PLAYER_LOGIN"); f:RegisterEvent("PLAYER_LOGOUT")
f:SetScript("OnEvent", function() LgDB.gold = GetMoney() or 0 end)'''}), None),
}


def make(root, name, files):
    d = os.path.join(root, name)
    os.makedirs(d)
    names = [k for k in files if not k.startswith('_')] + ([files['_toc_extra']] if '_toc_extra' in files else [])
    with open(os.path.join(d, name + '.toc'), 'w') as f:
        toc = TOC.format(name=name, files='\n'.join(names))
        if '_toc_head' in files:   # "## Title: ...\n## Category: ..." lines replace the template's own
            for ln in files['_toc_head'].split('\n'):
                key = ln.split(':', 1)[0]
                toc = '\n'.join(x for x in toc.split('\n') if not x.startswith(key + ':')) if key.startswith('##') else toc
            toc = files['_toc_head'] + '\n' + toc
        f.write(toc)
    if '_bindings' in files:   # (Bindings.xml: the game loads it without a .toc line)
        with open(os.path.join(d, 'Bindings.xml'), 'w') as f:
            f.write(files['_bindings'])
    for k, v in files.items():
        if not k.startswith('_'):
            os.makedirs(os.path.dirname(os.path.join(d, k)), exist_ok=True)
            with open(os.path.join(d, k), 'w') as f:
                f.write(v)
    return d


def stale_cases(root):
    """Warnings, not errors: a source folder with a newer build of the same addon next to it."""
    bad = 0
    for name, built, want in (('stale_src', '2', True), ('stale_src_ok', '0', False)):
        area = os.path.join(root, name)
        d = make(os.path.join(area, 'src'), 'GateStale', {'Core.lua': 'local x = 1\n'})
        os.makedirs(os.path.join(area, 'work'))
        with zipfile.ZipFile(os.path.join(area, 'work', 'GateStale-next.zip'), 'w') as z:
            z.writestr('GateStale/GateStale.toc', TOC.replace('Version: 1', 'Version: ' + built)
                       .format(name='GateStale', files='Core.lua'))
            z.writestr('GateStale/Core.lua', 'local x = 1\n')
        out = os.path.join(root, name + '.json')
        subprocess.run([sys.executable, GATE, d, '--no-load', '--json', out], capture_output=True, text=True)
        r = json.load(open(out))
        got = any('GateStale-next.zip holds 2' in w for w in r['warnings'])
        ok = got == want and r['pass']
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' warnings: {r["warnings"]}'))
        bad += not ok
    return bad


FIGHTS = {
    # a fight locks a secure button and the window it hangs on (23 Dec, jj Market's item card: the window could not be closed)
    'JunhotsFight_window_locked': ({'Core.lua': '''
local w = CreateFrame("Frame", "GateFightWindow", UIParent); w:SetSize(200, 100); w:SetPoint("CENTER")
local card = CreateFrame("Frame", nil, w); card:SetAllPoints()
local b = CreateFrame("Button", "GateFightButton", UIParent, "SecureActionButtonTemplate"); b:SetSize(80, 20); b:SetPoint("BOTTOM", card, "BOTTOM")
local f = CreateFrame("Frame"); f:RegisterEvent("PLAYER_TARGET_CHANGED")
f:SetScript("OnEvent", function() w:SetShown(not w:IsShown()) end)'''}, 'on GateFightWindow in a fight (which the secure button GateFightButton sits in'),
    'JunhotsFight_made_in_it': ({'Core.lua': '''
local b
SLASH_GATEFIGHT1 = "/gatefight"
local f = CreateFrame("Frame"); f:RegisterEvent("QUEST_ACCEPTED")
f:SetScript("OnEvent", function()
  if b or not UnitAffectingCombat("player") then return end
  b = CreateFrame("Button", "GateFightLate", UIParent, "SecureActionButtonTemplate"); b:SetAttribute("type", "macro")
end)'''}, 'SetAttribute() on GateFightLate in a fight (a secure button'),
    'JunhotsFight_done_right': ({'Core.lua': '''
local w = CreateFrame("Frame", "GateFightFine", UIParent); w:SetSize(200, 100); w:SetPoint("CENTER")
local b = CreateFrame("Button", "GateFightFineButton", UIParent, "SecureActionButtonTemplate"); b:SetSize(80, 20)
local function Place()
  if InCombatLockdown() then return end
  b:ClearAllPoints(); b:SetPoint("BOTTOM", w, "BOTTOM"); b:SetShown(w:IsShown())
end
local f = CreateFrame("Frame"); f:RegisterEvent("PLAYER_TARGET_CHANGED"); f:RegisterEvent("PLAYER_REGEN_DISABLED"); f:RegisterEvent("PLAYER_REGEN_ENABLED")
f:SetScript("OnEvent", function(_, e)
  if e == "PLAYER_REGEN_DISABLED" then b:Hide(); b:ClearAllPoints(); return end   -- the last moment it may be moved
  if e == "PLAYER_TARGET_CHANGED" then w:SetShown(not w:IsShown()) end
  Place()
end)'''}, None),
}


def fight_cases(root):
    """fight.py: no addon touches a secure button, or the window it hangs on, while the game has them locked"""
    bad = 0
    for name, (files, want) in FIGHTS.items():
        p = subprocess.run([sys.executable, GATE, make(root, name, files)], capture_output=True, text=True)
        lines = [x for x in p.stdout.split('\n') if 'fight: ' in x or 'fight (' in x]
        ok = not lines if want is None else p.returncode == 1 and any(want in x for x in lines)
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' {p.stdout[-1500:]} {p.stderr[-500:]}'))
        bad += not ok
    return bad


def second_player_cases(root):
    """saves/<Addon>.player.lua (jj Guide 0.3.160, 22 Dec: the kept step moved back while the quest log read empty; the
    usual stand-in's log holds no quest of a route, so nothing showed). A small addon in jj Guide's folder name keeps
    a step that hangs on quest 1486 being in the log, and only at level 12, the second character's."""
    code = '''LgDB = LgDB or {}%s
local f = CreateFrame("Frame"); f:RegisterEvent("PLAYER_LOGIN"); f:RegisterEvent("QUEST_LOG_UPDATE"); f:RegisterEvent("PLAYER_LOGOUT")
f:SetScript("OnEvent", function()
  if UnitLevel("player") ~= 12 then return end
  local n = C_QuestLog.GetNumQuestLogEntries()
  %s
end)'''
    step = 'LgDB.step = C_QuestLog.IsOnQuest(1486) and "a865" or "a1486"'
    lost = 'LgDB.step = C_QuestLog.IsOnQuest(1486) and "a865" or nil'
    deep = 'LgDB.zones = { ["Tester-Stand-in"] = { { Winterspring = { s = C_QuestLog.IsOnQuest(1486) and "a865" or "a1486", n = 1 } } } }'
    bad = 0
    for name, why, body, err, warn in (
            ('player2_step_back', '', step, None, 'turn wrong (not empty) when the game is silent: LgDB.step (step: a865 -> a1486)'),
            ('player2_step_lost', '', lost, 'saved data is lost', None),
            ('player2_step_kept', '', 'if n > 0 then ' + step + ' end', None, ''),
            ('player2_wrong_meant', '   -- gate-allow-wrong: LgDB.step written new at every save', step, None, ''),
            ('player2_lost_not_meant', '   -- gate-allow-wrong: LgDB.step written new at every save', lost, 'saved data is lost', None),
            # X.* = everything under X, however deep (jj Market 0.9.160: zones.<you>[n].Winterspring.s), but only under it, and never a loss
            ('player2_deep_meant', '   -- gate-allow-wrong: LgDB.zones.* it runs on while you play', deep, None, ''),
            ('player2_deep_other', '   -- gate-allow-wrong: LgDB.zone.* it runs on while you play', deep, None, 'turn wrong (not empty) when the game is silent: LgDB.zones'),
            ('player2_deep_lost', '   -- gate-allow-wrong: LgDB.zones.* it runs on while you play', deep.replace('"a1486"', 'nil'), 'saved data is lost', None)):
        os.makedirs(os.path.join(root, name))
        d = make(os.path.join(root, name), 'JunhotsGuide', {'_toc_head': LG_SV, 'Core.lua': code % (why, body)})
        out = os.path.join(root, name + '.json')
        p = subprocess.run([sys.executable, GATE, d, '--json', out], capture_output=True, text=True)
        r = json.load(open(out)) if os.path.exists(out) else {'errors': ['gate crashed ' + p.stderr[-500:]], 'warnings': []}
        e, w = '\n'.join(r['errors']), '\n'.join(x for x in r['warnings'] if 'saved' in x)
        ok = (err.lower() in e.lower() if err else not e) and (warn is None or (warn.lower() in w.lower() if warn else not w))
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f'\n  errors: {e}\n  warnings: {w}'))
        bad += not ok
    # no timer signals while an addon runs (23 Dec: LuaJIT's profiler, started and stopped around every run, crashed about 1 run
    # in 50 with lupa 2.9): a storm of them does nothing, and the gate still says where the time goes
    d = make(root, 'GateStorm', {'Core.lua': '''local f = CreateFrame("Frame"); f:RegisterEvent("TAXIMAP_OPENED")
local function Plan() local t = {}; for i = 1, 400000 do t[#t + 1] = tostring(i) .. "x" end end
f:SetScript("OnEvent", function() local a = Plan() end)
for i = 1, 60 do CreateFrame("Frame"):SetScript("OnUpdate", function() end) end'''})   # (many short runs)
    p = subprocess.run([sys.executable, '-c', '''import os, runpy, signal, sys, time
signal.signal(signal.SIGPROF, signal.SIG_IGN)
me, kid = os.getpid(), os.fork()
if not kid:
    while os.getppid() == me: os.kill(me, signal.SIGPROF); time.sleep(0.00004)
    os._exit(0)
sys.argv = sys.argv[1:]; runpy.run_path(sys.argv[0], run_name="__main__")''', GATE, d], capture_output=True, text=True)
    ok = p.returncode == 1 and 'Time spent in: GateStorm/Core.lua:2 < GateStorm/Core.lua:3' in p.stdout
    print(('ok  ' if ok else 'FAIL') + ' signal_storm' + ('' if ok else f' {p.returncode} {p.stdout[-900:]} {p.stderr[-500:]}'))
    bad += not ok
    # a gate that dies says where it was, and is no pass
    p = subprocess.run([sys.executable, '-c', 'import os, signal, sys; sys.path.insert(0, sys.argv[1]); import gate; os.kill(os.getpid(), signal.SIGSEGV)',
                        os.path.dirname(GATE)], capture_output=True, text=True)
    ok = p.returncode != 0 and 'Segmentation fault' in p.stderr and 'most recent call first' in p.stderr
    print(('ok  ' if ok else 'FAIL') + ' crash_says_where' + ('' if ok else f' {p.returncode} {p.stderr[-500:]}'))
    return bad + (not ok)


def picture_cases(root):
    """22 Dec: jj Map's stairs marks on the dungeon maps are 32 x 20; old clients draw such a picture as solid green."""
    bad = 0
    for name, file, w, h, want in (('picture_odd', 'way_up.tga', 32, 20, True), ('picture_odd_blp', 'mark.blp', 48, 64, True),
                                   ('picture_ok', 'way_up.tga', 32, 64, False)):
        d = make(root, name, {'Core.lua': 'local x = 1\n'})
        os.makedirs(os.path.join(d, 'media'))
        with open(os.path.join(d, 'media', file), 'wb') as f:
            if file.endswith('.tga'):
                f.write(bytes([0, 0, 2]) + bytes(9) + struct.pack('<HHBB', w, h, 32, 8) + bytes(w * h * 4))
            else:
                f.write(b'BLP2' + struct.pack('<IBBBBII', 1, 2, 8, 7, 0, w, h) + bytes(1024))
        out = os.path.join(root, name + '.json')
        subprocess.run([sys.executable, GATE, d, '--no-load', '--json', out], capture_output=True, text=True)
        r = json.load(open(out))
        got = any(f'media/{file} ({w} x {h})' in x for x in r['warnings'])
        ok = got == want and r['pass']
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' warnings: {r["warnings"]} errors: {r["errors"]}'))
        bad += not ok
    return bad


def nsname_cases(root):
    """Warnings: a name the addon asks its own table for and nothing sets (jj Travel 1.12.90 Cast.lua:79: ns.P for ns.Planner, "Ready in 0 min")."""
    top = 'local _, ns = ...\n'
    wrong = top + 'local function Time(s) return ns.P and ns.P.Time and ns.P.Time(s) or (math.floor(s / 60 + 0.5) .. " min") end\nns.Say = function() return Time(30) end\n'
    bad = 0
    for name, files, want in (
            ('ns_wrong', {'Core.lua': top + 'ns.Planner = { Time = function(s) return s .. " sec" end }', 'Cast.lua': wrong}, ['Cast.lua:2: asks its own table for "P"', '(3 places)']),
            ('ns_wrong_quoted', {'Core.lua': top + 'ns.Planner = {}\nlocal KEY = "P"\nns.Key = KEY == "P" and ns.Key', 'Cast.lua': wrong}, ['asks its own table for "P"']),   # (the letter in quotes elsewhere sets nothing)
            ('ns_wrong_compared', {'Core.lua': top + 'function ns.Go() if ns.state == 1 then return true end end'}, ['Core.lua:2: asks its own table for "state"', '(1 place)']),
            ('ns_ok', {'Core.lua': top + 'ns.a, ns.b = 1, 2\nns.c = ns.c or ns.a == ns.b\nfunction ns.Pack(k, v) ns[k] = v end\nfunction ns.Go() if ns.late then ns.late = nil end; if ns.log then ns.log(1) end end   -- (tests)\n'
                                       'function ns.All() return ns.QUESTS, ns.ONE, ns.TWO, ns.old end   -- gate: ok ns.old is another addon\'s\n-- ns.gone in a comment, "ns.words" in quotes: neither\nlocal s = "ns.words"',
                       'Data.lua': 'local _, d = ...\nd.Pack("QUESTS", {})\nfor i, k in ipairs({ "ONE", "TWO" }) do d[k] = i end'}, None)):
        d, out = make(root, name, files), os.path.join(root, name + '.json')
        subprocess.run([sys.executable, GATE, d, '--no-load', '--json', out], capture_output=True, text=True)
        r = json.load(open(out))
        said = [w for w in r['warnings'] if 'asks its own table' in w]
        ok = r['pass'] and (len(said) == 1 and all(x in said[0] for x in want) if want else not said)
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' warnings: {r["warnings"]} errors: {r["errors"]}'))
        bad += not ok
    return bad


def accent_cases(root):
    """22 Dec (Jun picked the final jjWoW logo): every jjWoW toc Title colours "jj" with the one logo accent
    (rename.ACCENT). A warning while the addons catch up; the old gold accent or no colour warns, the accent is quiet."""
    sys.path.insert(0, os.path.dirname(HERE))
    import rename
    bad = 0
    for name, title, want in (('JunhotsAccentNew', f'|cff{rename.ACCENT}jj|r Accent', False),
                              ('JunhotsAccentOld', '|cffe0a54cjj|r Accent', True),
                              ('JunhotsAccentBare', 'jj Accent', True)):
        d = make(root, name, {'_toc_head': f'## Title: {title}\n## Category: jjWoW', 'Core.lua': 'local x = 1\n'})
        out = os.path.join(root, name + '.json')
        subprocess.run([sys.executable, GATE, d, '--no-load', '--json', out], capture_output=True, text=True)
        r = json.load(open(out))
        got = any('the jjWoW accent is |cff' + rename.ACCENT in w for w in r['warnings'])
        ok = got == want and r['pass']
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' warnings: {r["warnings"]} errors: {r["errors"]}'))
        bad += not ok
    return bad


def kit_cases(root):
    """22 Dec (board: kit 18 was canonical while kit_minor.json still said 16): the bar must equal the canonical kit's
    MINOR, and a bundled copy with the canonical number must be the canonical text (in game copies with one number are
    one kit: an edited copy changes every addon's look by load order). JUNHOTS_KIT_CANONICAL stands in for the project files."""
    sys.path.insert(0, os.path.dirname(HERE))
    bad = 0
    bar = json.load(open(os.path.join(os.path.dirname(HERE), 'kit_minor.json')))
    canon = bar.get('canonical')
    if canon and os.path.exists(canon):
        m = re.search(r'local MINOR\s*=\s*(\d+)', open(canon, encoding='utf-8', errors='replace').read())
        ok = bool(m) and int(m.group(1)) == bar['minor']
        print(('ok  ' if ok else 'FAIL') + ' kit_bar_matches' + ('' if ok else
              f' kit_minor.json says {bar["minor"]}, the canonical kit is {m and m.group(1)}: set kit_minor.json to it'))
        bad += not ok
        # the jj logo colour lives in the kit (K.JJ, MINOR 18); rename.py's fallback for CI must be the same colour
        import rename
        m = re.search(r'K\.JJ\s*=\s*"([0-9a-fA-F]{6})"', open(canon, encoding='utf-8', errors='replace').read())
        ok = bool(m) and m.group(1).lower() == rename.ACCENT_FALLBACK == rename.ACCENT
        print(('ok  ' if ok else 'FAIL') + ' kit_accent_matches' + ('' if ok else
              f' the kit\'s K.JJ is {m and m.group(1)}, rename.py ACCENT_FALLBACK is {rename.ACCENT_FALLBACK}: set it to K.JJ'))
        bad += not ok
    else:
        print('ok   kit_bar_matches (skipped: no project files here)')
        print('ok   kit_accent_matches (skipped: no project files here)')
    kit = 'local MINOR = {n}\nlocal K = {{}}\nK.minor = MINOR\n'
    fake = os.path.join(root, 'canon_kit.lua')
    env = dict(os.environ)
    env['JUNHOTS_KIT_CANONICAL'] = fake
    for name, cn, have, extra, warn, err in (
            ('kit_same_copy', bar['minor'], bar['minor'], '', None, None),
            ('kit_edited_copy', bar['minor'], bar['minor'], 'K.Mine = 1\n', None, 'differs from the canonical kit'),   # (23 Dec: two threads each made a kit 20)
            ('kit_ahead', bar['minor'], bar['minor'] + 1, '', f'so nobody else makes another {bar["minor"] + 1}', None),
            ('kit_bar_behind', bar['minor'] + 1, bar['minor'], '', f'raise kit_minor.json to {bar["minor"] + 1}',
             f'bundles JunhotsKit MINOR {bar["minor"]}, the current kit is MINOR {bar["minor"] + 1}')):
        open(fake, 'w').write(kit.format(n=cn))
        d = make(root, name, {'Core.lua': 'local x = 1\n', 'Libs/JunhotsKit/JunhotsKit.lua': kit.format(n=have) + extra})
        out = os.path.join(root, name + '.json')
        subprocess.run([sys.executable, GATE, d, '--no-load', '--json', out], capture_output=True, text=True, env=env)
        r = json.load(open(out))
        ws, es = '\n'.join(r['warnings']), '\n'.join(r['errors'])
        ok = (((warn or 'JunhotsKit') in ws) == bool(warn) and ((err or 'JunhotsKit') in es) == bool(err)
              and r['pass'] == (err is None))
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' warnings: {r["warnings"]} errors: {r["errors"]}'))
        bad += not ok
    return bad


def extract_cases():
    """6 Dec: the first deprecated list missed 74 names (IsSpellKnown, getglobal, ...) defined as indented
    `function X(` lines inside the cvar-guarded do blocks. The extractor takes both forms, and the shipped list has them."""
    sys.path.insert(0, os.path.dirname(HERE))
    import deprecated_extract as E
    src = """if not GetCVarBool("loadDeprecationFallbacks") then return end
TopName = C_Thing.Top
function TopFunc() end
do
	function IndentedFunc(id) return C_Spell.IsSpellKnown(id) end
	IndentedAssign = C_Thing.Old
	local helper = 1
end
local function LocalOne() end
Mixin.Method = 1
Table = {
	field = 1,
}
"""
    got = E.names_in(src)
    want = {'TopName', 'TopFunc', 'IndentedFunc', 'IndentedAssign', 'Table'}
    listed = {ln.strip() for ln in open(os.path.join(os.path.dirname(HERE), 'deprecated_globals.txt')) if not ln.startswith('#')}
    bad = 0
    for name, ok, why in (('deprecated_extract', got == want, f'got {sorted(got)}'),
                          ('deprecated_list_indented', {'IsSpellKnown', 'IsPlayerSpell', 'getglobal', 'GetActionTexture'} <= listed,
                           'the list lacks indented definitions')):
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' {why}'))
        bad += not ok
    return bad


def bindheader_cases(root):
    """21 Dec (Guide 0.3.152, Jun's FrameXML.log): a binding header another addon of ours already names clashes in game
    as one named twice does. The addon under test names GATEHEAD; our other addon (--ours) names it too, or another."""
    bad = 0
    for name, theirs, want in (('bind_header_clash', 'GATEHEAD', True), ('bind_header_other', 'GATEOTHER', False)):
        area = os.path.join(root, name)
        d = make(os.path.join(area, 'mine'), 'GateHead', {'Core.lua': 'BINDING_HEADER_GATEHEAD = "Gate"\n',
             '_bindings': '<Bindings>\n<Binding name="CLICK GateHeadA:LeftButton" header="GATEHEAD"></Binding>\n</Bindings>\n'})
        make(os.path.join(area, 'ours'), 'GateTheirs', {'Core.lua': 'local y = 2\n',
             '_bindings': '<Bindings>\n<Binding name="CLICK GateTheirsA:LeftButton" header="' + theirs + '"></Binding>\n</Bindings>\n'})
        out = os.path.join(root, name + '.json')
        subprocess.run([sys.executable, GATE, d, '--no-load', '--ours', os.path.join(area, 'ours'), '--json', out],
                       capture_output=True, text=True)
        r = json.load(open(out))
        got = any('binding header GATEHEAD is also named by GateTheirs' in e for e in r['errors'])
        ok = got == want and (r['pass'] != want)
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' errors: {r["errors"]}'))
        bad += not ok
    return bad


def on_demand_cases(root):
    """26 Dec (jj Travel 1.12.81): folders the game reads only when an addon asks, and whose a timer is."""
    main = ('local f = CreateFrame("Frame"); f:RegisterEvent("PLAYER_LOGIN"); f:SetScript("OnEvent", function()\n'
            'GateLodPart = {}; local ok, why = C_AddOns.LoadAddOn("GateLod_Part"); GateLodSaid = tostring(ok) .. ":" .. tostring(why) end)\n')
    head = '## LoadOnDemand: 1\n## Dependencies: GateLod\n## Version: %s'
    bad = 0
    sys.path.insert(0, os.path.dirname(HERE))
    import together as TG
    import loadtest as LT
    from gate import Report
    for name, part, ver, want in (('demand_ok', 'GateLodPart.x = 1\n', '1', None), ('demand_error', 'GateLodPart.x.y = 1\n', '1', 'GateLod_Part/Part.lua:1'),
                                  ('demand_version', 'GateLodPart.x = 1\n', '2', 'they ship together'),
                                  ('demand_slow', 'local t = debugprofilestop() while debugprofilestop() - t < 320 do end\n', '1', 'behind a loading screen): make the folder smaller'), ('demand_static', 'ReloadUI()\n', '1', 'ReloadUI')):
        at = os.path.join(root, name)
        d = make(at, 'GateLod', {'Core.lua': main})
        make(at, 'GateLod_Part', {'Part.lua': part, '_toc_head': head % ver})
        z = os.path.join(root, name + '.zip')
        with zipfile.ZipFile(z, 'w') as f:
            for r, _, fs in os.walk(at):
                for x in fs:
                    f.write(os.path.join(r, x), os.path.relpath(os.path.join(r, x), at))
        p = subprocess.run([sys.executable, GATE, z], capture_output=True, text=True)
        ok = (p.returncode == 0 and 'read GateLod_Part on demand' in p.stdout) if want is None else (p.returncode == 1 and want in p.stdout)
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else '\n' + p.stdout + p.stderr)); bad += not ok
        if want is None:
            lua, game, names = TG.boot([d])
            ok = names == ['GateLod'] and game.G['GateLodSaid'] == 'true:nil' and game.G['GateLodPart']['x'] == 1
            shutil.rmtree(os.path.join(at, 'GateLod_Part'))
            lua, game, names = TG.boot([d])
            ok = ok and game.G['GateLodSaid'] == 'false:MISSING'
            print(('ok  ' if ok else 'FAIL') + ' demand_missing'); bad += not ok
    # when it is read: in a fight, while you play (a budget of its own; the rest of that step keeps the world's), from ADDON_LOADED while you play
    spin = 'local t = debugprofilestop() while debugprofilestop() - t < %d do end\n'
    play = ('local f, done = CreateFrame("Frame"), nil; %s; f:SetScript("OnEvent", function() if done then return end done = true; C_AddOns.LoadAddOn("GateLod_Part") %s end)\n')
    for name, on, part, more, want in (
            ('demand_fight', 'PLAYER_REGEN_DISABLED', 1, 'C_Timer', 'was read in a fight'), ('demand_play_slow', 'ZONE_CHANGED', 220, '', 'while you play): make the folder smaller'),
            ('demand_login_same', 'PLAYER_LOGIN', 220, '', None), ('demand_play_ok', 'ZONE_CHANGED', 120, '', None),
            ('demand_rest', 'ZONE_CHANGED', 60, spin % 70, 'budget 50 ms')):
        at = os.path.join(root, name)
        src = play % (f'f:RegisterEvent("{on}")', more)
        if name == 'demand_fight':   # (from a timer inside the fight, where jj Travel's plan would)
            src = 'local f = CreateFrame("Frame"); f:RegisterEvent("PLAYER_REGEN_DISABLED"); f:SetScript("OnEvent", function() C_Timer.After(0.2, function() C_AddOns.LoadAddOn("GateLod_Part") end) end)\n'
        d = make(at, 'GateLod', {'Core.lua': src})
        make(at, 'GateLod_Part', {'Part.lua': spin % part, '_toc_head': head % '1'})
        rep = Report(name)
        lua, game, _ = TG.boot([d])
        LT.world(lua, game, fight=name == 'demand_fight')
        played = [str(e.err) for e in game.errors.values()]
        LT.run(d, rep)
        text = '\n'.join(played + rep.errors)
        ok = want in text if want else not text
        if name == 'demand_fight':
            ok = any(want in x for x in played) and lua.eval('function(g) g.Fire("PLAYER_REGEN_DISABLED") return g.G.InCombatLockdown() end')(game) is True
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else '\n' + text)); bad += not ok
    at = os.path.join(root, 'timer_owner')
    a = make(at, 'GateTimerA', {'A.lua': 'GateTimerAsk = function(f) C_Timer.After(1, function() f() end) end\n'})
    b = make(at, 'GateTimerB', {'B.lua': 'local e = CreateFrame("Frame"); e:RegisterEvent("PLAYER_LOGIN"); e:SetScript("OnEvent", function()\n'
                                         'GateTimerAsk(function() C_Timer.After(1, function() GateTimerDone = true end) end) end)\n'})
    lua, game, _ = TG.boot([a, b])
    who = [str(r.addon) for r in game.runs.values() if r.what == 'timer']
    ok = bool(game.G['GateTimerDone']) and who == ['GateTimerA', 'GateTimerB']
    print(('ok  ' if ok else 'FAIL') + f' timer_owner {who if not ok else ""}'); bad += not ok
    return bad


def ways_cases(root):
    """26 Dec (jj Travel 1.12.81): a land two jobs built at once kept no ship: no way out of it until the next /reload."""
    src = """local built, jobs = {}, {}
JunhotsTravel = {
  SetGoal = function(c) jobs[#jobs + 1] = { c = c } end,
  RouteAsync = function(c1, _, _, c2, _, _, cb) jobs[#jobs + 1] = { c = c2, c1 = c1, cb = cb }; return true end,
}
local f = CreateFrame("Frame")
f:SetScript("OnUpdate", function()
  for i = #jobs, 1, -1 do
    local j = jobs[i]; local again = %s
    j.n = (j.n or 0) + 1
    if built[j.c] and not again then j.n = 5 end
    if j.n >= 5 then
      if not built[j.c] then built[j.c] = { ship = true } elseif again then built[j.c] = {} end
      table.remove(jobs, i)
      local from = built[j.c1 or j.c]
      if j.cb and not (%s) then j.cb((not from or from.ship) and { secs = 1, hops = { { kind = "walk" }, { kind = "boat" } } } or nil) end
    end
  end
end)
"""
    sys.path.insert(0, os.path.dirname(HERE))
    import ways
    from gate import Report
    bad = 0
    for name, again, mute, want in (('ways_ok', 'false', 'false', None), ('ways_twice', 'j.n and j.n > 0', 'false', 'no ship or zeppelin'), ('ways_mute', 'false', 'true', 'no answer in 30 s')):
        d = make(os.path.join(root, name), 'JunhotsTravel', {'Core.lua': src % (again, mute)})
        rep = Report(name)
        ways.check(d, rep)
        ok = any(want in x for x in rep.errors) if want else not rep.errors
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else '\n' + '\n'.join(rep.errors))); bad += not ok
    return bad


def memory_cases(root):
    """26 Dec: work cut into slices of a few ms after login (jj Travel's land) was weighed half done on a busy machine: 50 MB one time, 42 the next."""
    src = """local f, held, n = CreateFrame("Frame"), {}, 0
f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function() f:SetScript("OnUpdate", function()
  local t = debugprofilestop()
  while debugprofilestop() - t < 3 and n < 4000 do n = n + 1; local x = {}; for i = 1, 50 do x[i] = { n, i } end held[n] = x end
  if n >= 4000 then held = nil; f:SetScript("OnUpdate", nil) end
end) end)
"""
    sys.path.insert(0, os.path.dirname(HERE))
    import loadtest as LT
    from gate import Report
    d, was, got = make(os.path.join(root, 'memory_slices'), 'GateMem', {'Core.lua': src}), LT.GAME, []
    real = 'G.debugprofilestop = function() return clock() * 1000 end'
    for k in (1000, 30000):   # (the second: a machine thirty times as slow)
        LT.GAME = was.replace(real, real.replace('1000', str(k)))
        got.append(LT.memory_check(d, Report('memory_slices'))['login_kb'])
    LT.GAME = was
    ok = real in was and abs(got[0] - got[1]) < 100 and max(got) < 1000
    print(('ok  ' if ok else 'FAIL') + ' memory_slices' + ('' if ok else f' {got}'))
    return int(not ok)


def mutrun_cases(root):
    """19 Dec (board, Gear 0.2.46-0.2.48): the mutation runner was given a test name that did not exist; python's
    "can't open file" exit counted as a catch, so every mutation of three releases read CAUGHT with no test run.
    mutrun.py must refuse a missing or failing test, count a real catch, name a miss, and always put the line back."""
    d = os.path.join(root, 'mutrun')
    os.makedirs(os.path.join(d, 'tests'))
    lua = 'local function gain(a, b) return a - b end\n-- a note no test reads\nreturn gain\n'
    open(os.path.join(d, 'Core.lua'), 'w').write(lua)
    open(os.path.join(d, 'tests', 'core_test.py'), 'w').write(
        "import sys\ns = open('Core.lua').read()\nok = 'return a - b' in s\nprint('ALL PASS' if ok else 'FAIL gain')\nsys.exit(0 if ok else 1)\n")
    open(os.path.join(d, 'tests', 'broken_test.py'), 'w').write("print('FAIL always')\nraise SystemExit(1)\n")
    open(os.path.join(d, 'tests', 'needs_test.py'), 'w').write(
        "import os, sys\nif 'a + b' in open('Core.lua').read(): os.execvp(sys.executable, [sys.executable, 'tests/gone.py'])\n")
    runner = os.path.join(os.path.dirname(HERE), 'mutrun.py')

    def mut(test, old, new):
        p = subprocess.run([sys.executable, runner, '--root', d, '--test', test, 'Core.lua', old, new],
                           capture_output=True, text=True)
        return p.returncode, p.stdout + p.stderr

    py = sys.executable
    bad = 0
    for name, test, old, new, code, word in (
            ('mutrun_missing_test', py + ' tests/core_test_test.py', 'a - b', 'a + b', 2, 'REFUSED'),   # the bug
            ('mutrun_failing_test', py + ' tests/broken_test.py', 'a - b', 'a + b', 2, 'REFUSED'),
            ('mutrun_not_run_after', py + ' tests/needs_test.py', 'a - b', 'a + b', 2, 'REFUSED'),
            ('mutrun_not_once', py + ' tests/core_test.py', 'a', 'b', 2, 'REFUSED'),
            ('mutrun_no_change', py + ' tests/core_test.py', 'a - b', 'a - b', 2, 'REFUSED'),
            ('mutrun_caught', py + ' tests/core_test.py', 'a - b', 'a + b', 0, 'CAUGHT'),
            ('mutrun_missed', py + ' tests/core_test.py', 'a note no test reads', 'a changed note', 1, 'MISSED')):
        got, out = mut(test, old, new)
        restored = open(os.path.join(d, 'Core.lua')).read() == lua
        ok = got == code and word in out and (word == 'REFUSED' or 'REFUSED' not in out) and \
            (word != 'REFUSED' or 'CAUGHT' not in out) and restored
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' exit {got} (want {code}, {word}), restored {restored}\n{out}'))
        bad += not ok
    return bad

# ---- together and alone (board 21 Dec): two tiny addons, a caller and its partner, gated with --set
TG_WIN = ('local f = CreateFrame("Frame", "{n}Win", UIParent); f:SetSize(40, 20); f:SetPoint("BOTTOMRIGHT", -2, 2)\n'
          'local b = CreateFrame("Button", "{n}Go", f); b:SetSize(36, 16); b:SetPoint("CENTER")\n')
TG_PARTNER = ('JunhotsTgPartner = {{ version = {ver}, Go = function() return true end, Stop = function() return true end }}\n')


TG_SAVED = """local f = CreateFrame("Frame")
f:RegisterEvent("{ev}")
f:SetScript("OnEvent", function() JunhotsTgPartnerDB = JunhotsTgPartnerDB or {{ list = {{}} }} end)
JunhotsTgPartner = {{ version = 3, List = function() return #JunhotsTgPartnerDB.list end }}
"""


# (jj Map 0.2.81, 23 Dec: jj Tweaks' link ran "/jmap settings"; the Map did not know the word, so its settings opened
# with the whole help text in the chat)
TG_LINK = ('local function Open() if SlashCmdList.JUNHOTSTGPARTNER then SlashCmdList.JUNHOTSTGPARTNER("{word}") end end\n'
           'local f = CreateFrame("Frame", nil, UIParent)\nf:SetScript("OnMouseUp", Open)\n')
TG_LIST = ('local LINKS = {{ {{ "Its settings", "JUNHOTSTGPARTNER" }} }}\n'
           'local function Open(o) if SlashCmdList[o[2]] then SlashCmdList[o[2]]("settings") end end\n'
           'local f = CreateFrame("Frame", nil, UIParent)\nf:SetScript("OnMouseUp", function() Open(LINKS[1]) end)\n')
TG_SLASH = 'SLASH_JUNHOTSTGPARTNER1 = "/jtgp"\nSlashCmdList.JUNHOTSTGPARTNER = function(msg) {body} end\n'


def together_cases(root):
    """Each break of a contract between two of our addons, and the clean pair. The caller is gated with --set (its
    partner beside it), except the alone cases (no partner anywhere)."""
    P = TG_PARTNER
    cases = [
        # (name, caller code, partner code, -, want in errors or None)
        ('tg_dead_button', TG_WIN.format(n='JunhotsTgDead') +
         'b:SetText("Walk there")\nb:SetScript("OnClick", function() if JunhotsTgPartner and JunhotsTgPartner.Go then JunhotsTgPartner.Go() end end)\n',
         P.format(ver=3), False, 'dead button'),
        ('tg_names_partner', TG_WIN.format(n='JunhotsTgNames') +
         'b:SetText("Open in jj TgPartner")\nb:SetScript("OnClick", function() if JunhotsTgPartner then JunhotsTgPartner.Go() else print("x") end end)\n',
         P.format(ver=3), False, 'names JunhotsTgPartner'),
        ('tg_older_bare', 'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\n'
         'f:SetScript("OnEvent", function() if JunhotsTgPartner then JunhotsTgPartner.Go() end end)\n',
         P.format(ver=3), True, 'older partner: with an older JunhotsTgPartner whose JunhotsTgPartner has none'),
        ('tg_older_short', 'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\n'
         'f:SetScript("OnEvent", function() local P = JunhotsTgPartner; if P and P.Go then P.Go(); P.Stop() end end)\n',
         P.format(ver=3), True, 'from before JunhotsTgPartner.Stop'),
        ('tg_missing_member', 'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\n'
         'f:SetScript("OnEvent", function() local P = JunhotsTgPartner; if P and P.Walk then P.Walk() end end)\n',
         P.format(ver=3), True, 'has no Walk'),
        ('tg_low_version', 'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\n'
         'f:SetScript("OnEvent", function() local P = JunhotsTgPartner; if P and (tonumber(P.version) or 0) >= 4 and P.Go then P.Go() end end)\n',
         P.format(ver=3), True, 'needs JunhotsTgPartner.version'),
        # (Travel Nearby.lua 21 Dec: "api" was the partner in one function and a plain list in the next; not a break)
        ('tg_alias_scope', 'local function A()\n\tlocal api = JunhotsTgPartner\n\tif api and api.Go then api.Go() end\nend\n'
         'local function Fn() return { ver = 1 }, 2 end\n'
         'local function B()\n\tlocal api, D = Fn()\n\treturn api.ver\nend\n'
         'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\nf:SetScript("OnEvent", function() A(); B() end)\n',
         P.format(ver=3), True, None),
        # (jj Map 0.2.68 22 Dec: with no Travel, a press puts the game's own map pin there; the stand-in's pin was a
        # no-op, so the working button read as dead. The same for every other thing the game shows for a press)
        ('tg_alone_waypoint', TG_WIN.format(n='JunhotsTgPin') + 'b:SetText("Show on map")\n'
         'b:SetScript("OnClick", function() if JunhotsTgPartner and JunhotsTgPartner.Go then JunhotsTgPartner.Go() '
         'else C_Map.SetUserWaypoint(UiMapPoint.CreateFromCoordinates(1411, 0.5, 0.4)) end end)\n',
         P.format(ver=3), False, None),
        ('tg_alone_notice', TG_WIN.format(n='JunhotsTgNote') + 'b:SetText("Walk there")\n'
         'b:SetScript("OnClick", function() if JunhotsTgPartner and JunhotsTgPartner.Go then JunhotsTgPartner.Go() '
         'else UIErrorsFrame:AddMessage("Walking needs another addon", 1, 0.1, 0.1) end end)\n',
         P.format(ver=3), False, None),
        ('tg_alone_track', TG_WIN.format(n='JunhotsTgTrack') + 'b:SetText("Track it")\n'
         'b:SetScript("OnClick", function() if JunhotsTgPartner and JunhotsTgPartner.Go then JunhotsTgPartner.Go() '
         'else C_QuestLog.AddQuestWatch(840); C_SuperTrack.SetSuperTrackedQuestID(840) end end)\n',
         P.format(ver=3), False, None),
        # (Travel 1.12.72 22 Dec: it asks for JunhotsMap.WideView, which comes with Map 0.2.70; a set with the older Map is
        # not a break, one with the new Map that lacks it is. member_since.json)
        ('tg_later_member', 'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\n'
         'f:SetScript("OnEvent", function() local P = JunhotsTgPartner; if P and type(P.Later) == "function" then P.Later() end end)\n',
         P.format(ver=3), True, 'note:waits for it'),
        ('tg_later_member_due', 'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\n'
         'f:SetScript("OnEvent", function() local P = JunhotsTgPartner; if P and type(P.Later) == "function" then P.Later() end end)\n',
         P.format(ver=3), True, 'has no Later'),
        # (the addons' stopwatch is counted, not real time: 0.01 ms each time it is read)
        ('tg_counted_clock', 'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\n'
         'f:SetScript("OnEvent", function() local t = debugprofilestop(); for i = 1, 3e6 do end; '
         'if JunhotsTgPartner and debugprofilestop() - t > 0.0101 then error("real clock") end; local P = JunhotsTgPartner; if P and type(P.Go) == "function" then P.Go() end end)\n',
         P.format(ver=3), True, 'nowarn:real clock'),
        # (jj Gear 0.2.58 22 Dec: the Guide asks it at login; on a character with no save yet Gear's table was only made
        # at its own login. The stand-in called addons in a random order, so the gate said so once in four runs. Now
        # the order is fixed, and the login is played the other way round too. "Rev" so it loads after its partner)
        ('tg_rev_login', 'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\n'
         'f:SetScript("OnEvent", function() local P = JunhotsTgPartner; if P and type(P.List) == "function" then P.List() end end)\n',
         TG_SAVED.format(ev='PLAYER_LOGIN'), True, 'warn:only when the addons log in the other way round'),
        ('tg_rev_login_ok', 'local f = CreateFrame("Frame")\nf:RegisterEvent("PLAYER_LOGIN")\n'
         'f:SetScript("OnEvent", function() local P = JunhotsTgPartner; if P and type(P.List) == "function" then P.List() end end)\n',
         TG_SAVED.format(ev='ADDON_LOADED'), True, 'nowarn:the other way round'),
        ('tg_link_help', TG_LIST.format(), TG_SLASH.format(body='Settings.OpenToCategory(1); print("what you can type: near, far")'),
         True, 'that prints to the chat'),
        ('tg_link_unknown', TG_LINK.format(word='repair'), TG_SLASH.format(body='if msg == "near" then print("here") else print("near") end'),
         True, 'as to a word it does not know'),
        ('tg_link_nothing', TG_LINK.format(word='repair'), TG_SLASH.format(body='if msg == "near" then print("here") end'),
         True, 'nothing happens'),
        ('tg_link_gone', TG_LINK.format(word='repair'), 'SLASH_JUNHOTSTGPARTNER1 = "/jtgp"\nJunhotsTgPartner = { version = 3 }\n',
         True, 'has no such command'),
        ('tg_link_error', TG_LINK.format(word='repair'), TG_SLASH.format(body='local t = nil; if msg == "repair" then return t.x end'),
         True, 'opens JunhotsTgPartner with its chat command "repair": '),
        ('tg_link_ok', TG_LIST.format(), TG_SLASH.format(body='if msg == "settings" then Settings.OpenToCategory(1) else print("near") end'),
         True, None),
        # (jj Travel's nearest repairer is worked out over some seconds, then said)
        ('tg_link_late_ok', TG_LINK.format(word='repair'),
         TG_SLASH.format(body='if msg == "repair" then C_Timer.After(3, function() print("nearest: Wuark") end) else print("near") end'), True, None),
        ('tg_clean_pair', TG_WIN.format(n='JunhotsTgClean') +
         'b:SetText("Go")\nb:SetShown(JunhotsTgPartner ~= nil)\n'
         'b:SetScript("OnClick", function() local P = JunhotsTgPartner; if P and type(P.Go) == "function" then P.Go() end end)\n'
         'local f2 = CreateFrame("Frame")\nf2:RegisterEvent("PLAYER_LOGIN")\n'
         'f2:SetScript("OnEvent", function() local P = JunhotsTgPartner; if P and (tonumber(P.version) or 0) >= 3 and type(P.Go) == "function" then P.Go() end end)\n',
         P.format(ver=3), True, None),
    ]
    bad = 0
    for name, caller, partner, with_set, want in cases:
        sd = os.path.join(root, name)
        os.makedirs(sd)
        cname = 'JunhotsTg' + ''.join(w.title() for w in name.split('_')[1:])
        d = make(sd, cname, {'Core.lua': caller})
        pd = make(sd, 'JunhotsTgPartner', {'Core.lua': partner})   # (alone runs anyway: the set says who the partners are)
        if name.startswith('tg_rev_'):   # (the partner owns that fault: its own gate says so)
            d = pd
        out = os.path.join(root, name + '.json')
        cmd = [sys.executable, GATE, d, '--json', out, '--set', sd]
        env = dict(os.environ)
        if name.startswith('tg_later_'):   # (the partner here is version 1)
            env['JUNHOTS_MEMBER_SINCE'] = os.path.join(root, name + '-since.json')
            with open(env['JUNHOTS_MEMBER_SINCE'], 'w') as f:
                json.dump({'since': {'JunhotsTgPartner.Later': '1' if name.endswith('_due') else '1.2'}}, f)
        p = subprocess.run(cmd, capture_output=True, text=True, env=env)
        try:
            r = json.load(open(out))
        except Exception:
            print(f'FAIL {name}: gate crashed\n{p.stdout}\n{p.stderr}')
            bad += 1
            continue
        errs, warns = '\n'.join(r['errors']), '\n'.join(r['warnings'])
        if want and want.split(':')[0] in ('warn', 'nowarn'):
            kind, text = want.split(':', 1)
            ok = r['pass'] and (text in warns) == (kind == 'warn')
        elif want and want.startswith('note:'):
            ok = r['pass'] and want[5:] in p.stdout
        else:
            ok = (r['pass'] and p.returncode == 0) if want is None else (not r['pass'] and want.lower() in errs.lower())
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' (want {want or "a pass"})\n{p.stdout}'))
        bad += not ok
    # the shared mutation runner on a contract: the partner's Go renamed must fail the contracts check
    sd = os.path.join(root, 'tg_clean_pair')
    test = f'{sys.executable} {os.path.join(os.path.dirname(HERE), "together.py")} --contracts .'
    p = subprocess.run([sys.executable, os.path.join(os.path.dirname(HERE), 'mutrun.py'), '--root', sd, '--test', test,
                        'JunhotsTgPartner/Core.lua', 'Go = function', 'Went = function'], capture_output=True, text=True)
    ok = p.returncode == 0 and 'CAUGHT' in p.stdout
    print(('ok  ' if ok else 'FAIL') + ' tg_mutrun_contract' + ('' if ok else f'\n{p.stdout}{p.stderr}'))
    bad += not ok
    return bad


# the Guide's step on the Map (board 21 Dec, Jun's example: "the map auto shows the next step on guide")
STOP_GUIDE = """local ROUTE = { { q = 4007, wx = -100, wy = -4700 }, { q = 4021, wx = 200, wy = -4900 } }
local ver = 1
local function Step() for _, s in ipairs(ROUTE) do if not C_QuestLog.IsQuestFlaggedCompleted(s.q) then return s end end end
JunhotsGuide = { QuestPins = function()
  local out, h = { ver = ver }, Step()
  for _, s in ipairs(ROUTE) do
    local m, v = C_Map.GetMapPosFromWorldPos(1, CreateVector2D(s.wx, s.wy), 1411)
    local x, y = v:GetXY()
    if x < 0 or x > 1 or y < 0 or y > 1 then m, x, y = nil, nil, nil end   -- (off this map: no spot, as the Guide does)
    out[#out + 1] = { kind = "hand", q = s.q, c = 1, wx = s.wx, wy = s.wy, mapID = m, x = x, y = y, here = (s == h) or nil }
  end
  return out
end }
local function Tell() local s = Step(); if s and JunhotsTravel then JunhotsTravel.SetGoal(1, s.wx, s.wy, "Quest " .. s.q) end end
local f = CreateFrame("Frame")
f:RegisterEvent("PLAYER_LOGIN"); f:RegisterEvent("QUEST_TURNED_IN")
f:SetScript("OnEvent", function() ver = ver + 1; Tell() end)
"""
# (board 22 Dec: "buy from a vendor" is no quest, so no glow; the Guide's own numbered pin must be on the vendor)
STOP_VENDOR = """local STOP = { g = 1, place = { c = 1, wx = -100, wy = -4700 } }
JunhotsGuide = { QuestPins = function() return { ver = 1 } end }
local f = CreateFrame("Frame")
f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function()
  if JunhotsTravel then JunhotsTravel.SetGoal(1, STOP.place.wx, STOP.place.wy, "Buy from Vi'el") end
end)
local pin
C_Timer.NewTicker(0.2, function()
  if not WorldMapFrame:IsShown() then return end
  local c = WorldMapFrame:GetCanvas()
  local _, v = C_Map.GetMapPosFromWorldPos(1, CreateVector2D(STOP.place.wx, STOP.place.wy), WorldMapFrame:GetMapID())
  local x, y = v:GetXY()
  pin = pin or CreateFrame("Button", nil, c)
  pin.st = STOP; pin:SetSize(22, 22); pin:ClearAllPoints()
  pin:SetPoint("CENTER", c, "TOPLEFT", x * c:GetWidth(), -y * c:GetHeight())
  {then}
end)
"""
STOP_TRAVEL = """local goal
JunhotsTravel = {
  SetGoal = function(map, x, y, name) goal = { map = map, x = x, y = y, name = name } end,
  Goal = function() return goal and { map = goal.map, x = goal.x, y = goal.y, name = goal.name } end,
  Plan = function() return goal and { legs = { { k = "walk", path = { { x = 0, y = 0 }, { x = goal.x, y = goal.y } } } } } end,
}
local line
C_Timer.NewTicker(0.2, function()
  if not goal then return end
  line = line or WorldMapFrame:GetCanvas():CreateTexture(nil, "OVERLAY")
  line:SetSize(4, 4); line:Show()
end)
"""
STOP_MAP = """local marks, cache, cver = {}, nil, nil
local function Pins()
  {read}
end
local function Draw()
  for _, f in ipairs(marks) do f:Hide() end
  local c = WorldMapFrame:GetCanvas()
  local W, H = c:GetWidth(), c:GetHeight()
  local n = 0
  for _, p in ipairs(Pins()) do
    if p.here and p.mapID == WorldMapFrame:GetMapID() then
      n = n + 1
      local f = marks[n] or CreateFrame("Frame", nil, c)
      marks[n] = f
      f.jkind, f.jx, f.jy = "qhere", p.x * W, p.y * H
      f:Show()
    end
  end
end
C_Timer.NewTicker(0.2, function() pcall(Draw) end)
"""
STOP_READ = {
    'ok': 'local G = JunhotsGuide; if not (G and G.QuestPins) then return {} end; return G.QuestPins()',
    'none': 'return {}',
    'stuck': 'if not cache then cache = JunhotsGuide and JunhotsGuide.QuestPins() or nil end; return cache or {}',
    'alone_error': 'return JunhotsGuide.QuestPins()',
}


STOP_WIDE = """
local wide = CreateFrame("Frame", nil, WorldMapFrame)
wide:SetPoint("TOPLEFT", WorldMapFrame.ScrollContainer, "TOPLEFT", -500, 300); wide:SetSize(4008, 2672); wide:Hide()
WorldMapFrame.ScrollContainer:HookScript("OnMouseWheel", function() wide:Show() end)
WorldMapFrame:HookScript("OnHide", function() wide:Hide() end)
JunhotsMap = { WideView = function() if wide:IsVisible() then return { frame = wide, map = 1414, scale = 1, level = 9 } end end }
"""
# (what the two do on it: a mark each on the step, at x, y of the wide view's map; {off} shifts it)
STOP_ON_WIDE = """
do
  local f
  C_Timer.NewTicker(0.2, function()
    local w = JunhotsMap and JunhotsMap.WideView and JunhotsMap.WideView()
    if not w then if f then f:Hide() end return end
    f = f or {make}
    f.st = {{ g = 1, place = {{ wx = -100, wy = -4700 }} }}
    local _, v = C_Map.GetMapPosFromWorldPos(1, CreateVector2D(-100, -4700), w.map)
    local x, y = v:GetXY()
    f:SetSize(22, 22); f:ClearAllPoints(); f:SetPoint("CENTER", w.frame, "TOPLEFT", x * w.frame:GetWidth() + {off}, -y * w.frame:GetHeight()); f:Show()
  end)
end
"""
WIDE_PIN, WIDE_LINE = 'CreateFrame("Button", nil, w.frame)', 'w.frame:CreateTexture(nil, "OVERLAY")'


def stop_cases(root):
    """together.py --stop-on-map on a tiny Guide, Map and Travel: the step's mark is there, on its spot, and moves on."""
    cases = [
        # (name, Map's read of the Guide, want in errors or None)
        ('tg_stop_ok', 'ok', None),
        ('tg_stop_no_mark', 'none', 'no green "you are here" mark'),
        ('tg_stop_stuck', 'stuck', "from the guide's step"),
        ('tg_stop_alone_error', 'alone_error', 'caught by the addon itself'),
        # (Travel 1.12.71's gate run 22 Dec: the step was across the sea, so it had no map spot; another quest of the
        # same giver was blamed for not being marked. A step with no spot is not checked, never a Guide error)
        ('tg_stop_far', 'ok', 'far'),
        # (26 Dec, the new routes: the first step for the usual character is on the other continent. The character stands beside it then,
        # and both set-ups look there)
        ('tg_stop_over_sea', 'ok', 'sea'),
        ('tg_stop_over_sea_no_mark', 'none', 'sea'),
        ('tg_stop_vendor_ok', 'ok', 'vendor:'),
        ('tg_stop_vendor_no_pin', 'ok', 'vendor:pin:Hide()'),
        ('tg_stop_vendor_off_spot', 'ok', 'vendor:pin:SetPoint("CENTER", c, "TOPLEFT", 40, -40)'),
        # (the Guide makes its pin inside the map's OnShow, right after the Map's code ran: still the Guide's)
        ('tg_stop_vendor_onshow', 'ok', 'vendor:'),
        # (jj Map 0.2.70 22 Dec: the first scroll opens a view over the page the Guide and an older Travel draw on: every
        # stop and the route line vanished with Guide 0.3.157)
        ('tg_stop_wide_ok', 'ok', 'wide:0:0:'),
        ('tg_stop_wide_no_pin', 'ok', 'wide:-:0:nor the Guide\'s numbered pin is there'),
        ('tg_stop_wide_no_line', 'ok', 'wide:0:-:Travel draws nothing there'),
        ('tg_stop_wide_off_spot', 'ok', 'wide:60:0:nearest mark of JunhotsGuide is 60 px'),
        # (24 Dec, jj Guide 0.3.167 at Kargath: the next step has no spot here, and the wide view was looked at after the first was done)
        ('tg_stop_wide_last', 'ok', 'wide:0:0:'),
        # (Jun's save 24 Dec, jj Map 0.2.88: zoomed in far, its strokes repeated too often for the game)
        ('tg_stop_wide_deep', 'ok', 'wide:0:0:TexCoord out of range'),
        # (only without Travel: the pin must not need it)
        ('tg_stop_vendor_needs_travel', 'ok', 'vendor:pin:SetShown(JunhotsTravel ~= nil)'),
    ]
    bad = 0
    tool = os.path.join(os.path.dirname(HERE), 'together.py')
    for name, read, want in cases:
        sd = os.path.join(root, name)
        os.makedirs(sd)
        guide = STOP_GUIDE
        if want == 'far':   # the step far off, and a second quest of the same giver right there
            guide = guide.replace('{ q = 4007, wx = -100, wy = -4700 }', '{ q = 4007, wx = -14411, wy = 428 }, { q = 4028, wx = -14411, wy = 428 }')
        if want == 'sea':
            guide = guide.replace('GetMapPosFromWorldPos(1,', 'GetMapPosFromWorldPos(0,').replace('SetGoal(1,', 'SetGoal(0,').replace('CreateVector2D(s.wx, s.wy), 1411)', 'CreateVector2D(s.wx, s.wy), 1435)')
            guide = guide.replace('wx = -100, wy = -4700', 'wx = -2700, wy = -3000').replace('wx = 200, wy = -4900', 'wx = -2500, wy = -3200').replace('    local x, y = v:GetXY()', '    local x, y = -1, -1; if v then x, y = v:GetXY() end')
        brk = want[7:] if want and want.startswith('vendor:') else None
        if brk is not None:
            guide = STOP_VENDOR.replace('{then}', brk)
            if name.endswith('_onshow'):
                guide = guide.replace('C_Timer.NewTicker(0.2, function()', 'WorldMapFrame:HookScript("OnShow", function()')
        travel, tmap = STOP_TRAVEL, STOP_MAP.replace('{read}', STOP_READ[read])
        wide = want.split(':', 3)[1:] if want and want.startswith('wide:') else None
        if wide:
            guide, tmap = STOP_VENDOR.replace('{then}', ''), tmap + STOP_WIDE
            if name.endswith('_deep'):
                tmap += ('local lines, z = wide:CreateTexture(), 100\nWorldMapFrame.ScrollContainer:HookScript("OnMouseWheel", function(_, d)\n'
                         'z = z * (d > 0 and 1.5 or 1 / 1.5); pcall(function() lines:SetTexCoord(0, z, 0, z) end) end)\n')
            if wide[0] != '-':
                guide += STOP_ON_WIDE.format(make=WIDE_PIN, off=wide[0])
            if wide[1] != '-':
                travel += STOP_ON_WIDE.format(make=WIDE_LINE, off=wide[1])
            if name.endswith('_last'):
                guide = STOP_GUIDE.replace('{ q = 4021, wx = 200, wy = -4900 }', '{ q = 4021, wx = -14411, wy = 428 }') + STOP_ON_WIDE.format(
                    make=WIDE_PIN, off=0).replace('CreateVector2D(-100, -4700)', 'CreateVector2D(Step().wx, Step().wy)')
                travel = travel.replace('CreateVector2D(-100, -4700)', 'CreateVector2D(goal.x, goal.y)')
        make(sd, 'JunhotsGuide', {'Core.lua': guide})
        make(sd, 'JunhotsTravel', {'Core.lua': travel})
        make(sd, 'JunhotsMap', {'Core.lua': tmap})
        p = subprocess.run([sys.executable, tool, '--stop-on-map', sd], capture_output=True, text=True)
        out = p.stdout
        if want == 'far':
            ok = p.returncode == 0 and 'too far from where' in out
        elif want == 'sea':
            ok = 'stands beside it' in out and ((p.returncode == 0 and out.count('and moved with it') == 2) if read == 'ok' else (p.returncode == 1 and out.count('no green "you are here" mark') == 2))
        elif wide:
            ok = (p.returncode == 1 and wide[2] in out) if wide[2] else (p.returncode == 0 and out.count('wide view too, scrolled in and out') == 2)
        elif brk == '':
            ok = p.returncode == 0 and out.count('numbered pin is on its spot') == 2
        elif brk:
            text = 'px from its step' if 'TOPLEFT' in brk else 'draws no numbered pin'
            ok = p.returncode == 1 and out.count(text) == (1 if 'Travel' in brk else 2)
        else:
            ok = (p.returncode == 0 and 'moved with it' in out) if want is None else (p.returncode == 1 and want.lower() in out.lower())
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' (want {want or "a pass"})\n{out}{p.stderr[-2000:]}'))
        bad += not ok
    return bad


# All our addons at a first login (board 23 Dec): jj Pets 0.2.32's minimap button came to lie on jj Travel's, and jj
# Travel's card over the Guide's window. Each addon alone is fine; only the set shows it.
FL_WIN = ('local f = CreateFrame("Frame", "{n}Win", UIParent); f:SetSize(200, 100); f:SetPoint("TOPLEFT", UIParent, "TOPLEFT", {x}, -120)\n'
          'local t = f:CreateFontString(nil, "OVERLAY", "GameFontNormal"); t:SetPoint("CENTER"); t:SetText("{n}")\n')
FL_BTN = ('local b = CreateFrame("Button", "{n}MinimapButton", Minimap); b:SetSize(31, 31); b:SetPoint("CENTER", Minimap, "CENTER", {x}, 0)\n'
          'local i = b:CreateTexture(nil, "ARTWORK"); i:SetTexture("Interface\\\\Icons\\\\INV_Misc_Note_01"); i:SetAllPoints(b)\n')
FL_LOGIN = 'local e = CreateFrame("Frame"); e:RegisterEvent("PLAYER_LOGIN"); e:SetScript("OnEvent", function() {body} end)\n'


def first_login_cases(root):
    say = lambda n, t='hello': FL_LOGIN.format(body=' '.join(f'print("{t} {i}");' for i in range(n)))
    # (name, addon A = the one under test, its partner B, known faults, want in errors or None)
    cases = [
        ('fl_over', FL_WIN.format(n='JunhotsFlA', x=160), FL_WIN.format(n='JunhotsFlB', x=310), '', 'JunhotsFlAWin JunhotsFlBWin lie over each other'),
        ('fl_beside', FL_WIN.format(n='JunhotsFlA', x=160), FL_WIN.format(n='JunhotsFlB', x=370), '', None),
        ('fl_buttons', FL_BTN.format(n='JunhotsFlA', x=80), FL_BTN.format(n='JunhotsFlB', x=95), '', 'share one spot on the minimap'),
        ('fl_buttons_ok', FL_BTN.format(n='JunhotsFlA', x=80), FL_BTN.format(n='JunhotsFlB', x=-80), '', None),
        ('fl_chat', say(1), say(2), '', '3 lines'),
        ('fl_chat_ok', say(1), say(1), '', None),
        ('fl_sound', FL_LOGIN.format(body='PlaySound(850)'), '', '', 'sound by itself'),
        ('fl_known', FL_WIN.format(n='JunhotsFlA', x=160), FL_WIN.format(n='JunhotsFlB', x=310), 'JunhotsFlAWin JunhotsFlBWin | JunhotsFlB | 1.1', None),
        ('fl_known_due', FL_WIN.format(n='JunhotsFlA', x=160), FL_WIN.format(n='JunhotsFlB', x=310), 'JunhotsFlAWin JunhotsFlBWin | JunhotsFlB | 1',
         'it was to be gone by JunhotsFlB 1'),
    ]
    # a window and the button beside it move at one moment: no overlap in whatever order the log names them (23 Dec: jj Guide)
    sys.path.insert(0, os.path.dirname(HERE))
    from first_login.check import judge
    at = lambda t, kind, name, x: {'t': t, 'who': 'x', 'kind': kind, 'text': f'Junhots{name} [UIParent] {x},100 40x40: '}
    start, step = [at(0, 'appears', 'Win', 100), at(0, 'appears', 'Btn', 60)], [at(5, 'moves', 'Win', 80), at(5, 'moves', 'Btn', 40)]
    ok = judge(start + step) == judge(start + step[::-1]) == [] and judge(start + step[:1]) == [('over', 'JunhotsBtn JunhotsWin')]
    print(('ok  ' if ok else 'FAIL') + ' fl_move_together')
    bad = int(not ok)
    for name, a, b, known, want in cases:
        sd = os.path.join(root, name)
        os.makedirs(sd)
        d = make(sd, 'JunhotsFlA', {'Core.lua': a})
        make(sd, 'JunhotsFlB', {'Core.lua': b})
        kf = os.path.join(root, name + '-known.txt')
        with open(kf, 'w') as f:
            f.write('# faults their owner knows of\n' + known + '\n')
        with open(kf + '.busy', 'w') as f:   # (the busy moments see the same two windows)
            f.write('over JunhotsFlAWin JunhotsFlBWin | JunhotsFlB | ?\n')
        out = os.path.join(root, name + '.json')
        p = subprocess.run([sys.executable, GATE, d, '--json', out, '--set', sd], capture_output=True, text=True,
                           env=dict(os.environ, JUNHOTS_FIRST_LOGIN_KNOWN=kf, JUNHOTS_BUSY_KNOWN=kf + '.busy'))
        try:
            r = json.load(open(out))
        except Exception:
            print(f'FAIL {name}: gate crashed\n{p.stdout}\n{p.stderr}')
            bad += 1
            continue
        errs = '\n'.join(r['errors'])
        ok = r['pass'] if want is None else (not r['pass'] and want in errs)
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' (want {want or "a pass"})\n{p.stdout}'))
        bad += not ok
    return bad


def busy_cases(root):
    """The busy moments (23 Dec): each fault kind once, on small addons beside a partner."""
    at = lambda n, event, body: (f'local e = CreateFrame("Frame"); e:RegisterEvent("{event}"); e:SetScript("OnEvent", function()\n'
                                 f'local f = CreateFrame("Frame", "{n}Win", UIParent); f:SetSize(200, 100)\n{body} end)\n')
    words = lambda t, more='': f'local t = f:CreateFontString(nil, "OVERLAY", "GameFontNormal"); t:SetPoint("CENTER"); t:SetText("{t}"); {more}\n'
    free = 'f:SetPoint("TOPLEFT", UIParent, "TOPLEFT", 160, -120)\n'
    trainer = lambda x: at('JunhotsBmA', 'TRAINER_SHOW', f'f:SetPoint("TOPLEFT", ClassTrainerFrame, "TOPRIGHT", {x}, 0)\n' + words('Costs: 3')
                           + 'f:RegisterEvent("TRAINER_CLOSED"); f:SetScript("OnEvent", f.Hide)')
    side = lambda y: (at('JunhotsBmA', 'TRADE_SKILL_SHOW', f'f:SetPoint("TOPLEFT", ProfessionsFrame, "TOPRIGHT", 0, {y})\n' + words('To')
                         + 'f:RegisterEvent("TRADE_SKILL_CLOSE"); f:SetScript("OnEvent", f.Hide)').replace('SetSize(200, 100)', 'SetSize(44, 48)'))
    big = lambda x: ('JunhotsKit = { size = 1, SetSize = function(v) JunhotsKit.size = v end }\n' + trainer(0).replace(
        '"TOPLEFT", ClassTrainerFrame, "TOPRIGHT", 0', f'"TOPRIGHT", ClassTrainerFrame, "TOPRIGHT", {x} / JunhotsKit.size').replace('f:SetPoint', 'f:SetScale(JunhotsKit.size); f:SetPoint', 1))
    opens = lambda w, h: (f'SLASH_JUNHOTSBMA1 = "/bma"\nSlashCmdList.JUNHOTSBMA = function(m) if m ~= "settings" then return end\n'
                          f'local f = CreateFrame("Frame", "JunhotsBmAWin", UIParent); f:SetSize({w}, {h}); f:SetClampedToScreen(true); f:SetPoint("CENTER")\n' + words('Hello') + 'end\n')
    wander = lambda by: ('local f = CreateFrame("Frame", "JunhotsBmAWin", UIParent); f:SetSize(200, 100); f:SetPoint("CENTER"); f:Hide()\n' + words('Hello')
                         + f'JunhotsKit = {{ sizedFrames = {{ f }} }}; f.Open = function(s) s:Show(); local _, _, _, x, y = s:GetPoint(1); s:SetPoint("CENTER", UIParent, "CENTER", x, y - {by}) end; f.Close = f.Hide\n')
    over = 'over ClassTrainerFrame JunhotsBmAWin'
    sys.path.insert(0, os.path.dirname(HERE))
    from busy import judge as BJ
    from busy.check import LABELS
    # (name, the addon under test, its partner, known faults, want in errors or None)
    cases = [
        ('bm_over', trainer(-60), '', '', '[' + over + ']'),
        ('bm_beside', trainer(6), '', '', None),
        # every jj window at 130% (24 Dec, kit 21's slider): beside the trainer as made, on it when it grows to the left
        ('bm_big', big(206), '', '', '; 1080p/1440p with windows at 130%: '),
        ('bm_big_room', big(270), '', '', None),
        ('bm_known', trainer(-60), '', over + ' | JunhotsBmA | 1.1\n', None),
        ('bm_known_open', trainer(-60), '', over + ' | JunhotsBmA | ?\n', None),
        ('bm_known_due', trainer(-60), '', over + ' | JunhotsBmA | 1\n', 'it was to be gone by JunhotsBmA 1'),
        ('bm_faded', trainer(-60).replace('f:RegisterEvent', 'f:SetAlpha(0.05); f:RegisterEvent'), '', '', None),   # (faded to nothing = not there)
        # agreed on some screens only (23 Dec: a new place's name over jj Guide where the screen has no other free spot)
        ('bm_stays_on', trainer(-60), '', over + ' | JunhotsBmA | stays on ' + ', '.join(LABELS.values()) + '\n', None),
        ('bm_stays_on_other', trainer(-60), '', over + ' | JunhotsBmA | stays on 4:3, 4:3 at 115%\n', 'agreed only on 4:3, 4:3 at 115%'),
        ('bm_off', at('JunhotsBmA', 'PLAYER_LOGIN', 'f:SetPoint("TOPLEFT", UIParent, "TOPLEFT", 160, 90)\n' + words('Hello'))
         .replace('SetSize(200, 100)', 'SetSize(100, 60)'), '', '', '[off JunhotsBmAWin]'),
        ('bm_clamped', at('JunhotsBmA', 'PLAYER_LOGIN', 'f:SetClampedToScreen(true); f:SetPoint("TOPLEFT", UIParent, "TOPLEFT", 160, 90)\n' + words('Hello'))
         .replace('SetSize(200, 100)', 'SetSize(100, 60)'), '', '', None),
        ('bm_cut', at('JunhotsBmA', 'PLAYER_LOGIN', free + words('These words are longer than their place', 't:SetWordWrap(false); t:SetWidth(90)')), '', '', '[cut JunhotsBmAWin]'),
        ('bm_cut_ok', at('JunhotsBmA', 'PLAYER_LOGIN', free + words('Short words', 't:SetWordWrap(false); t:SetWidth(90)')), '', '', None),
        ('bm_twice', at('JunhotsBmA', 'PLAYER_LOGIN', free + words('Kolkar Leaders')),
         at('JunhotsBmB', 'PLAYER_LOGIN', free.replace('160', '370') + words('Kolkar Leaders')), '', '[twice JunhotsBmA JunhotsBmB]'),
        # a window higher than a small screen, opened by its chat command (24 Dec: jj Travel's and jj Guide's settings); or only
        # in German; or only at 130%
        ('bm_tall', opens(400, 690), '', '', '[big JunhotsBmAWin]'),
        ('bm_tall_known', opens(400, 690), '', 'big JunhotsBmAWin | JunhotsBmA | ?\n', None),
        ('bm_tall_words', opens(400, '(GetLocale() == "deDE" and 690 or 300)'), '', '', '[big JunhotsBmAWin]'),
        ('bm_tall_fits', opens(400, 640), '', '', None),
        ('bm_tall_130', 'JunhotsKit = { size = 1, SetSize = function(v) JunhotsKit.size = v end }\n' + opens(400, 560).replace('f:SetPoint', 'f:SetScale(JunhotsKit.size); f:SetPoint'),
         '', '', '1080p at 115% with windows at 130%: opened (520 x 728, 60 off the screen)'),
        # (kit 21: opened again while it still opens, a window came to rest a little lower each time)
        ('bm_wanders', wander(1), '', '', '[wanders JunhotsBmAWin]'),
        ('bm_wanders_not', wander(0), '', '', None),
        # (work cut into slices needs as many frames as the game has: 300 in the first seconds, 26 Dec, jj Travel 1.12.81's arrow)
        ('bm_frames', 'local n, e = 0, CreateFrame("Frame"); e:SetScript("OnUpdate", function() n = n + 1; if n ~= 300 then return end\n'
         'local f = CreateFrame("Frame", "JunhotsBmAWin", UIParent); f:SetSize(100, 60); f:SetPoint("TOPLEFT", UIParent, "TOPLEFT", 160, 90)\n' + words('Hello') + ' end)\n', '', '', '0 standing ('),
        ('bm_error', 'local e = CreateFrame("Frame"); e:RegisterEvent("MAIL_SHOW"); e:SetScript("OnEvent", function() if GetNumGuildMembersNo.x then end end)\n', '', '', 'busy moments: LUA MAIL_SHOW JunhotsBmA'),
        # what the game paints only at 35% health or less (24 Dec, jj Guide 0.3.168: a curve turns the hidden health into its alpha)
        ('bm_low_health', at('JunhotsBmA', 'PLAYER_REGEN_DISABLED', 'f:SetPoint("TOPLEFT", UIParent, "TOPLEFT", 160, 90); f:SetAlpha(0)\n' + words('Drink')
                             + 'local c = C_CurveUtil.CreateCurve(); c:AddPoint(0, 1); c:AddPoint(0.35, 1); c:AddPoint(0.351, 0); c:AddPoint(1, 0)\n'
                             'f:RegisterEvent("UNIT_HEALTH"); f:SetScript("OnEvent", function() f:SetAlpha(UnitHealthPercent("player", true, c)) end)').replace('SetSize(200, 100)', 'SetSize(100, 60)'),
         '', '', '[off JunhotsBmAWin]; 1080p/1440p: 6b2 low health in the fight ('),
        # the mouse on everything at each moment (24 Dec): an error in a tip that only the open mailbox shows
        ('bm_hover', at('JunhotsBmA', 'MAIL_SHOW', 'f:SetPoint("TOPLEFT", MailFrame, "TOPRIGHT", 6, 0)\n' + words('Hello') + 'f:SetScript("OnEnter", function() local a = true; GameTooltip:SetText("Hi", 1, 1, 1, a) end)\n'
                        + 'f:RegisterEvent("MAIL_CLOSED"); f:SetScript("OnEvent", f.Hide)').replace('SetSize(200, 100)', 'SetSize(100, 60)'),
         '', '', 'busy moments: LUA OnEnter JunhotsBmA/'),
        # the first ten minutes: a window that comes up at your death must go when you live again
        ('bm_stays', at('JunhotsBmA', 'PLAYER_DEAD', free.replace('160, -120', '20, -5') + words('Way to body')), '', '', '[stays JunhotsBmAWin]', 'orc'),
        ('bm_goes', at('JunhotsBmA', 'PLAYER_DEAD', free.replace('160, -120', '20, -5') + words('Way to body') + 'f:RegisterEvent("PLAYER_UNGHOST"); f:SetScript("OnEvent", f.Hide)'), '', '', None, 'orc'),
        # a fault that names another addon only, but this one has to fix it
        ('bm_owner', '', trainer(-60).replace('BmA', 'BmB'), over.replace('BmA', 'BmB') + ' | JunhotsBmA | 1\n', 'it was to be gone by JunhotsBmA 1'),
        # the profession window's tabs hang outside it (jj Market 0.9.150's own tab lay on the first one), and of the buff frame only the buffs show
        ('bm_side_tab', side(-60), '', '', '[over JunhotsBmAWin ProfessionTabs]'),
        ('bm_side_tab_under', side(-262), '', '', None),
        ('bm_buffs', at('JunhotsBmA', 'PLAYER_LOGIN', 'f:SetPoint("TOPRIGHT", BuffFrame, "TOPRIGHT", -100, 0)\n' + words('Hello')), '', '', '[over BuffFrame JunhotsBmAWin]'),
        ('bm_buffs_empty', at('JunhotsBmA', 'PLAYER_LOGIN', 'f:SetPoint("TOPRIGHT", BuffFrame, "TOPRIGHT", 0, -45)\n' + words('Hello')), '', '', None),
        # the evening at 60 starts with what the evening before saved
        ('bm_evening', 'local e = CreateFrame("Frame"); e:RegisterEvent("PLAYER_LOGIN"); e:SetScript("OnEvent", function()\n'
         'if not JunhotsBmADB then JunhotsBmADB = { seen = true } return end\n'
         'local f = CreateFrame("Frame", "JunhotsBmAWin", UIParent); f:SetSize(100, 60); f:SetPoint("TOPLEFT", UIParent, "TOPLEFT", 160, 90)\n' + words('Welcome back') + ' end)\n',
         '', '', '[off JunhotsBmAWin]', 'warrior'),
    ]
    bad = 0
    for name, a, b, known, want, *walk in cases:
        sd = os.path.join(root, name)
        os.makedirs(sd)
        make(sd, 'JunhotsBmA', {'Core.lua': a, '_toc_head': '## SavedVariables: JunhotsBmADB'})
        make(sd, 'JunhotsBmB', {'Core.lua': b})
        kf = os.path.join(root, name + '-known.txt')
        with open(kf, 'w') as f:
            f.write(known)
        # (its own view alone: gate.py --set hands it the same folder and a report)
        p = subprocess.run([sys.executable, '-c', 'import json, sys; sys.path.insert(0, sys.argv[1]); from gate import Report; from busy import check\n'
                            'r = Report("JunhotsBmA"); check.gate(r, sys.argv[2], "JunhotsBmA", sys.argv[3:]); print(json.dumps(r.errors))', os.path.dirname(GATE), sd] + walk,
                           capture_output=True, text=True, env=dict(os.environ, JUNHOTS_BUSY_KNOWN=kf))
        try:
            errs = json.loads(p.stdout)
        except ValueError:
            errs = ['crashed: ' + p.stderr]
        ok = not errs if want is None else any(want in e for e in errs) and len(errs) == 1
        print(('ok  ' if ok else 'FAIL') + f' {name}' + ('' if ok else f' (want {want or "a pass"})\n' + '\n'.join(errs)))
        bad += not ok
    # a clone without the quest file (jj Map's thread, 23 Dec: 7 to 19 errors that were not the addon's): one plain line, no pass
    for name in ('first_login', 'busy'):
        p = subprocess.run([sys.executable, '-c', 'import json, sys; sys.path.insert(0, sys.argv[1]); from gate import Report; from first_login import check as F; from busy import check as B\n'
                            'F.QUESTS = "/nowhere/quests-all.json"; r = Report("JunhotsBmA"); (F if sys.argv[3] == "first_login" else B).gate(r, sys.argv[2], "JunhotsBmA"); print(json.dumps(r.errors))',
                            os.path.dirname(GATE), os.path.join(root, 'bm_over'), name], capture_output=True, text=True)
        ok = p.stdout.count('is missing') == 1 and 'git sparse-checkout add public/level-route/data' in p.stdout and len(json.loads(p.stdout)) == 1
        print(('ok  ' if ok else 'FAIL') + f' no_quest_file_{name}' + ('' if ok else p.stdout + p.stderr))
        bad += not ok
    # what jj Guide and jj Travel's arrow say together (board 23 Dec): the Guide's title is meant, a count or a whole line said
    # twice is not; and with a way to go there is an arrow (it stayed away at the trainer)
    def pair(guide, arrow, addons=('JunhotsGuide', 'JunhotsTravel'), other='JunhotsTravelArrow', owner='JunhotsTravel'):
        box = lambda n, o, l, t: {'name': n, 'owner': o, 'kind': 'jj', 'l': l, 'b': 300, 'r': l + 200, 't': 400, 'strata': 1, 'words': t}
        boxes = [box('JunhotsGuideFrame', 'JunhotsGuide', 100, guide)] + ([box(other, owner, 500, arrow)] if arrow else [])
        return [(k, t) for _, k, _, t in BJ.faults({'screen': [1365, 768], 'addons': addons, 'moments': [{'name': '0 standing', 'boxes': boxes, 'said': []}]})]
    g = 'Durotar | 1-10 | 2 | Vile Familiars | %d yd | Vile Familiar Head | 0/6 | Report to Sen\'jin Village'
    for name, got, want in [
            ('bm_title', pair(g % 120, '39 | Vile Familiars'), []),
            ('bm_count', pair(g % 120, '39 | Get Vile Familiar Head 0/6 | Vile Familiars'), [('twice', 'Vile Familiar Head 0/6')]),
            # (more than one thing to do at a stop: the arrow names the first line, the one you are at, 26 Dec)
            ('bm_first_line', pair('Durotar | 1-10 | 1 | The Den | 95 yd | Cutting Teeth | 35 xp | Vile Familiars | Mottled Boar | 0/10', '95 | |cffffd100Cutting Teeth|r'), []),
            ('bm_first_line_other', pair('Durotar | 1-10 | 1 | The Den | 95 yd | Cutting Teeth | 35 xp | Vile Familiars | Mottled Boar | 0/10', '95 | Vile Familiars'), [('twice', 'Vile Familiars')]),
            ('bm_line', pair(g % 120, "39 | Report to Sen'jin Village"), [('twice', "Report to Sen'jin Village")]),
            # (at the auction house: jj Market's window is named like the Guide's stop, 23 Dec)
            ('bm_title_window', pair('Orgrimmar | 7 | Auction House | Sell 3 items', 'Auction House | Buy', ('JunhotsGuide',), 'JunhotsMarketWindow', 'JunhotsMarket'), []),
            ('bm_line_window', pair('Orgrimmar | 7 | Orgrimmar | Auction House', 'Auction House | Buy', ('JunhotsGuide',), 'JunhotsMarketWindow', 'JunhotsMarket'), [('twice', 'Auction House')]),
            # (jj Travel's hunt box is called after the quest the Guide's step names, 24 Dec; its lines are not)
            ('bm_hunt_name', pair("Barrens | 104 | Crossroads | Harpy Raiders | Witchwing Talon | 3/8", '|cffffffffHarpy Raiders|r | Witchwing Harpy | 90 yd', other='JunhotsTravelHuntCard'), []),
            ('bm_hunt_line', pair("Barrens | 104 | Crossroads | Harpy Raiders | Witchwing Talon | 3/8", 'Harpy Raiders | Witchwing Talon | 90 yd', other='JunhotsTravelHuntCard'), [('twice', 'Witchwing Talon')]),
            ('bm_lost', pair(g % 120, ''), [('lost', 'the Guide says 120 yd, no arrow')]),
            ('bm_lost_near', pair(g % 20, ''), []),
            ('bm_lost_alone', pair(g % 120, '', ('JunhotsGuide',)), [])]:
        print(('ok  ' if got == want else 'FAIL') + f' {name}' + ('' if got == want else f' {got}'))
        bad += got != want
    # all five walks for the addons that lead the player, one for the others
    sys.path.insert(0, os.path.dirname(HERE))
    from busy import check as BC
    from gate import Report
    asked, real = [], BC.Played

    class Quiet:
        found, broken, errors, moments = {}, [], [], 0

        def __init__(self, set_dir, walks): asked.append(tuple(walks))
    BC.Played = Quiet
    try:
        for n in ('JunhotsGuide', 'JunhotsTweaks'):
            BC.gate(Report(n), root, n)
    finally:
        BC.Played = real
    ok = asked == [('busy', 'orc', 'human', 'warrior', 'priest'), ('busy',)]
    print(('ok  ' if ok else 'FAIL') + ' bm_walks' + ('' if ok else f' {asked}'))
    bad += not ok
    # and gate.py really runs it
    p = subprocess.run([sys.executable, GATE, os.path.join(root, 'bm_over', 'JunhotsBmA'), '--set', os.path.join(root, 'bm_over')], capture_output=True, text=True,
                       env=dict(os.environ, JUNHOTS_BUSY_KNOWN=os.path.join(root, 'bm_over-known.txt')))
    ok = p.returncode == 1 and '[' + over + ']' in p.stdout
    print(('ok  ' if ok else 'FAIL') + ' bm_in_gate' + ('' if ok else '\n' + p.stdout + p.stderr))
    bad += not ok
    # the same set again comes from the first run's answers; one letter changed (the size stays) and it is played again
    keep, sd = os.path.join(root, 'bm-kept'), os.path.join(root, 'bm_over')
    core = os.path.join(sd, 'JunhotsBmA', 'Core.lua')

    def look():
        p = subprocess.run([sys.executable, '-c', 'import sys; sys.path.insert(0, sys.argv[1]); from busy import check; print(sorted(check.Played(sys.argv[2], ["busy"]).found))',
                            os.path.dirname(GATE), sd], capture_output=True, text=True, env=dict(os.environ, JUNHOTS_BUSY_CACHE=keep))
        return p.stdout, {f: os.stat(os.path.join(keep, f)).st_mtime_ns for f in os.listdir(keep) if f.endswith('.json')}
    first, again = look(), look()
    with open(core) as f:
        src = f.read()
    with open(core, 'w') as f:
        f.write(src.replace('BmAWin', 'BmAWon'))
    other = look()
    ok = over in first[0] and first == again and first[1] and over.replace('Win', 'Won') in other[0] and len(other[1]) == 2 * len(first[1])
    print(('ok  ' if ok else 'FAIL') + ' bm_kept_answers' + ('' if ok else f'\n{first}\n{again}\n{other}'))
    return bad + (not ok)


def main():
    bad = 0
    with tempfile.TemporaryDirectory() as root:
        for name, (files, want) in CASES.items():
            d = make(root, name, files)
            out = os.path.join(root, name + '.json')
            p = subprocess.run([sys.executable, GATE, d, '--json', out], capture_output=True, text=True)
            try:
                r = json.load(open(out))
            except Exception:
                print(f'FAIL {name}: gate crashed\n{p.stdout}\n{p.stderr}')
                bad += 1
                continue
            errs = '\n'.join(r['errors'])
            if want is None:
                ok = r['pass'] and p.returncode == 0
                why = 'should pass' if not ok else ''
            else:
                ok = (not r['pass']) and p.returncode == 1 and want.lower() in errs.lower()
                why = f'should fail with "{want}"' if not ok else ''
            print(('ok  ' if ok else 'FAIL') + f' {name} {why}')
            if not ok:
                print(p.stdout)
                bad += 1
        bad += stale_cases(root)
        bad += fight_cases(root)
        bad += extract_cases()
        bad += mutrun_cases(root)
        bad += on_demand_cases(root)
        bad += ways_cases(root)
        bad += memory_cases(root)
        bad += bindheader_cases(root)
        bad += together_cases(root)
        bad += stop_cases(root)
        bad += accent_cases(root)
        bad += picture_cases(root)
        bad += nsname_cases(root)
        bad += second_player_cases(root)
        bad += kit_cases(root)
        bad += first_login_cases(root)
        bad += busy_cases(root)
    n = len(CASES) + 6 + 4 + 16 + 2 + 8 + 14 + 7 + 3 + 5 + 3 + 7 + 10 + 32 + 3 + 2 + 7 + 5 + 3 + 1 + 4 + len(FIGHTS)
    print(f'{n - bad}/{n} gate regression cases pass')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
