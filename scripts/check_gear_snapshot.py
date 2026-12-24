"""Release test for the Gear Snapshot addon zip the site hands out (public/downloads/GearSnapshot.zip).

30 Nov: Gear Snapshot 1.12 skipped EVERY save on Forever (its blank-save guard tested GetRealmName() == "", and
Forever always answers ""), so visitors' gear froze while the file kept being rewritten. This runs the addon's Lua
with the answers Forever really gives and fails when a normal save doesn't land or a blank one wipes good data.

Run: python3 scripts/check_gear_snapshot.py [path/to/GearSnapshot.zip]   (build_site.py runs it on every build)
Needs the lupa package (pip install lupa); it installs it once if missing.
"""
import io, os, subprocess, sys, zipfile

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EVENTS = os.path.join(REPO, 'scripts', 'addon_gate', 'forever_events.txt')   # the events WoW Forever's client has

try:
    import lupa
except ImportError:
    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'lupa'], capture_output=True)
    import lupa

# Forever's answers. Anything the test doesn't set answers like a missing API (a callable, indexable nothing).
WOW = r'''
local stub; stub = setmetatable({}, {__index = function() return stub end, __call = function() return nil end})
-- the saved files and other addons' globals really answer nil (22 Dec: a stub "done" list never ended)
local mine = { GearSnapshotDB = true, GearSnapshotBags = true, INFO = true, JunhotsGearAPI = true, ForeverLevelingBiSDB = true }
setmetatable(_G, {__index = function(_, k) if not mine[k] then return stub end end})
timers, frames = {}, {}   -- (frames: what waits for the next frame, After(0): 1.26's reads in small steps; all of them run with the timers)
C_Timer = { After = function(s, fn) local q = s == 0 and frames or timers; q[#q + 1] = fn end,
            NewTimer = function(_, fn) timers[#timers + 1] = fn; return { Cancel = function() end } end,
            NewTicker = function() return { Cancel = function() end } end }
function runFrame() local t = frames; frames = {}; for _, fn in ipairs(t) do pcall(fn) end end
function runTimers() local t = timers; timers = {}; for _, fn in ipairs(t) do pcall(fn) end; for i = 1, 100000 do if #frames == 0 then break end runFrame() end end
PROF = 0
function debugprofilestop() PROF = PROF + 0.05; return PROF end   -- (every look at the clock takes a little: long reads must stop in between)
REG = {}
function CreateFrame() local fr = {}; fr.RegisterEvent = function(_, e) REG[#REG + 1] = e end
  fr.SetScript = function(_, w, fn) if w == "OnEvent" then handler = fn end end; return fr end
SlashCmdList = {}
UNKNOWNOBJECT = "Unknown"
NOW = 1000
function time() return NOW end
function date() return "2026-11-30 06:44" end
function GetRealmName() return "" end              -- Forever: always blank
function UnitName() return NAME end
function UnitLevel() return LEVEL end
function UnitClass() return "Warlock", "WARLOCK", 9 end
function UnitRace() return "Orc", "Orc", 2 end
function UnitFactionGroup() return "Horde" end
function GetMoney() return 1222389 end
function UnitXP() return 1 end function UnitXPMax() return 2 end function GetXPExhaustion() return 0 end
function GetNumSkillLines() return 0 end
function GetInventoryItemID(_, s) return GEAR[s] end
function GetInventoryItemLink(_, s) return GEAR[s] and ("|cff1eff00|Hitem:" .. GEAR[s] .. "|h[Item " .. GEAR[s] .. "]|h|r") end
ADDON_VERSION = nil
C_AddOns = { GetAddOnMetadata = function(name, field) if name == "GearSnapshot" and field == "Version" then return ADDON_VERSION end end }
function ev(name) NOW = NOW + 60; handler(nil, name); runTimers() end
function db(k) local d = rawget(_G, "GearSnapshotDB"); local v = type(d) == "table" and rawget(d, k) or nil; return v end
function waist() local g = db("gear"); local e = type(g) == "table" and rawget(g, 6) or nil; return type(e) == "table" and rawget(e, "id") or nil end
'''


def run(lua_src, ver='?'):
    fails = []
    L = lupa.LuaRuntime(unpack_returned_tuples=True)
    L.execute(WOW)
    L.execute(lua_src)
    ex, get = L.execute, L.eval

    def check(what, ok):
        if not ok: fails.append(what)

    # first time: no saved data yet
    ex('GearSnapshotDB = nil; NAME = "Jun"; LEVEL = 52; GEAR = { [6] = 10001, [18] = 10002 }')
    ex('ev("PLAYER_ENTERING_WORLD")')
    check('first login saves your gear', get('waist()') == 10001)
    # gear you wore before (old file), then a new belt
    ex('GEAR[6] = 10003; ev("PLAYER_EQUIPMENT_CHANGED")')
    check('changing gear saves the new item', get('waist()') == 10003)
    t1 = get('db("time")') or 0
    ex('ev("PLAYER_LOGOUT")')
    check('/reload or logout saves again (save time moves on)', (get('db("time")') or 0) > t1)
    check('class and level are saved', get('db("class")') == 'WARLOCK' and get('db("level")') == 52)
    # a login with gear already loaded but a different belt than the old file
    ex('GearSnapshotDB = GearSnapshotDB or { gear = {} }; GearSnapshotDB.gear = GearSnapshotDB.gear or {}; GearSnapshotDB.gear[6] = { id = 999, link = "x", stats = {} }; GEAR[6] = 10004; ev("PLAYER_ENTERING_WORLD")')
    check('login replaces the gear from the old file', get('waist()') == 10004)
    # the game answering a blank character (loading screen / logout) must not wipe good data
    ex('GEAR = {}; ev("PLAYER_LOGOUT")')
    check('a blank character (no gear) keeps the last good gear', get('waist()') == 10004)
    ex('GEAR = { [6] = 10005 }; LEVEL = 0; ev("PLAYER_LOGOUT")')
    check('level 0 (not loaded) keeps the last good gear', get('waist()') == 10004)
    ex('LEVEL = 52; NAME = ""; ev("PLAYER_LOGOUT")')
    check('a blank name keeps the last good gear', get('waist()') == 10004)
    ex('NAME = "Jun"; ev("PLAYER_EQUIPMENT_CHANGED")')
    check('saving works again once the character answers', get('waist()') == 10005)
    # (1.13) a hand-in logs your level and the XP and copper it gave (the Level route checks its quest XP with it)
    ex('function evq(name, ...) NOW = NOW + 60; handler(nil, name, ...); runTimers() end')
    ex('evq("QUEST_TURNED_IN", 2981, 4350, 1200)')
    last = get('(function() local t = db("track"); local e = type(t) == "table" and rawget(t, "e"); return type(e) == "table" and e[#e] or "" end)()') or ''
    check('a hand-in logs the quest, your level, its XP and copper (got "%s")' % last, str(last).split(',')[2:3] == ['2981'] and str(last).endswith(',52,4350,1200'))
    # (1.14) the addon saves its own version, so the website can tell you when a newer Gear Snapshot is out
    if tuple(int(x) for x in ver.split('.') if x.isdigit()) >= (1, 14):
        ex('ADDON_VERSION = "%s"; ev("PLAYER_LOGOUT")' % ver)
        check('the addon saves its own version (%s) for the website\'s update notice' % ver, get('db("addon")') == ver)
    # (1.15) talent ranks and your spells as their tooltips show them (Class spells: Jun's Shadow Bolt Rank 8 says 567 to 596 in game)
    vt = tuple(int(x) for x in ver.split('.') if x.isdigit())
    # (1.25) whether rune engraving is on here (Season of Discovery items on the site); nothing when the game has no such question
    if vt >= (1, 25):
        for lua, want in (('nil', None), ('{}', None), ('{ IsEngravingEnabled = function() return false end }', False), ('{ IsEngravingEnabled = function() return true end }', True),
                          ('{ IsEngravingEnabled = function() error("no") end }', None), ('{ IsEngravingEnabled = function() return nil end }', None)):
            ex('C_Engraving = %s; ev("PLAYER_ENTERING_WORLD")' % lua)
            check('C_Engraving = %s saves %s' % (lua, want), get('GearSnapshotDB.engraving') is want)
        ex('C_Engraving = nil')
    if vt >= (1, 15):
        ex('NEW = %s' % ('true' if vt >= (1, 15, 1) else 'false'))   # 1.15.1+: the spellbook is read after login, not in Snapshot()
        ex('''C_Spell = {}
function GetNumSpellTabs() return 1 end
function GetSpellTabInfo() return "Demonology", nil, 0, 2 end
function GetSpellBookItemInfo(i) return "SPELL", ({ 11660, 172 })[i] end
function GetSpellDescription(id) if id == 11660 then return "Sends a shadowy bolt at the enemy, causing 567 to 596 Shadow damage." end return "" end
function GetSpellInfo(id) return "Shadow Bolt", nil, nil, 2900 end
function GetSpellPowerCost() return { { cost = 315, type = 0 } } end
function GetNumTalentTabs() return 3 end
function GetNumTalents() return 2 end
function GetTalentInfo(tab, i) if tab == 2 and i == 1 then return "Demonic Sacrifice", nil, 1, 1, 1, 1 end return "Other", nil, 1, 2, 0, 5 end
ev(NEW and "PLAYER_ENTERING_WORLD" or "PLAYER_LOGOUT")''')
        tip = get('(function() local t = db("tips"); local e = type(t) == "table" and rawget(t, 11660); return type(e) == "table" and (e.d .. "|" .. tostring(e.c) .. "|" .. tostring(e.m)) or "" end)()') or ''
        empty = get('(function() local t = db("tips"); return type(t) == "table" and rawget(t, 172) ~= nil end)()')
        tal = get('(function() local t = db("talents"); local x = type(t) == "table" and rawget(t, 2); local r = type(x) == "table" and type(rawget(x, "t")) == "table" and rawget(rawget(x, "t"), "Demonic Sacrifice"); return tostring(r) .. "/" .. tostring(type(x) == "table" and rawget(x, "points")) end)()')
        check('your spells are saved as their tooltips show them (got "%s")' % tip, tip == 'Sends a shadowy bolt at the enemy, causing 567 to 596 Shadow damage.|2900|315')
        check('a spell with no tooltip text is left out', not empty)
        check('talent ranks are saved by name (got %s)' % tal, tal == '1/1')
        if vt >= (1, 15, 1):
            # release review 5 Dec: a few thousand calls, so never in combat, never on skill-ups or logout, once per gear set
            ex('''READS = 0; local d0 = GetSpellDescription
function GetSpellDescription(id) READS = READS + 1; if id == 11660 then return "Sends a shadowy bolt at the enemy, causing 600 to 630 Shadow damage." end return "" end
COMBAT = true; function InCombatLockdown() return COMBAT end''')
            ex('ev("SKILL_LINES_CHANGED"); ev("PLAYER_LOGOUT")')
            check('a skill-up or logout reads no spells (read %s times)' % get('READS'), get('READS') == 0)
            ex('ev("PLAYER_EQUIPMENT_CHANGED")')
            check('a gear change in combat waits (read %s times)' % get('READS'), get('READS') == 0)
            ex('COMBAT = false; ev("PLAYER_REGEN_ENABLED")')
            t3 = get('(function() local t = db("tips"); local e = type(t) == "table" and rawget(t, 11660); return type(e) == "table" and e.d or "" end)()') or ''
            check('out of combat the new numbers are read once (%s reads, "%s")' % (get('READS'), t3), '600 to 630' in t3 and get('READS') == 2)
            ex('READS = 0; handler(nil, "PLAYER_EQUIPMENT_CHANGED"); handler(nil, "PLAYER_EQUIPMENT_CHANGED"); handler(nil, "PLAYER_EQUIPMENT_CHANGED"); runTimers()')
            check('a whole gear set at once reads the spellbook once (%s reads, the test clock runs every timer)' % get('READS'), get('READS') <= 6)
        ex('function GetSpellDescription() return "" end; ev(NEW and "PLAYER_ENTERING_WORLD" or "PLAYER_LOGOUT")')
        tip2 = get('(function() local t = db("tips"); local e = type(t) == "table" and rawget(t, 11660); return type(e) == "table" and e.d or "" end)()') or ''
        check('a save while the spellbook answers nothing keeps the last tooltips', ('600 to 630' if vt >= (1, 15, 1) else '567 to 596') in tip2)
    # (1.16) the spec comes from our own Junhots Gear first (drop plan step 6); Forever Leveling BiS only as the fallback
    if vt >= (1, 16):
        spec = lambda: '%s/%s' % (get('db("spec")'), get('db("specFrom")'))
        ex('ForeverLevelingBiSDB = { chars = { ["Jun-"] = { spec = "affliction" } } }; GetUnitName = nil')
        ex('JunhotsGearAPI = { Spec = function() return "WARLOCK", "demonology", "talents" end }; ev("PLAYER_LOGOUT")')
        check('Junhots Gear\'s spec from your talents wins over Forever Leveling BiS (got %s)' % spec(), spec() == 'demonology/gear-talents')
        ex('JunhotsGearAPI = { Spec = function() return "DRUID", "bear", "you" end }; ev("PLAYER_LOGOUT")')
        check('your /jgear pick is saved with the site\'s own key (got %s)' % spec(), spec() == 'bear/gear-you')
        ex('JunhotsGearAPI = { Spec = function() return "WARLOCK", "destruction", "guess" end }; ev("PLAYER_LOGOUT")')
        check('a Junhots Gear guess loses to a real Forever Leveling BiS pick (got %s)' % spec(), spec() == 'affliction/flb')
        ex('ForeverLevelingBiSDB = nil; ev("PLAYER_LOGOUT")')
        check('a Junhots Gear guess never beats the talent points in the same file (got %s)' % spec(), spec() == 'None/None')
        ex('function GetTalentInfo(tab, i) return "Other", nil, 1, 2, 0, 5 end; GearSnapshotDB.talents = nil; ev("PLAYER_LOGOUT")')   # a new character: no points yet
        check('with no talent points and no Forever Leveling BiS the guess is used (got %s)' % spec(), spec() == 'destruction/gear-guess')
        ex('JunhotsGearAPI = { Spec = function() error("broken") end }; ev("PLAYER_LOGOUT")')
        check('a broken Junhots Gear keeps the last spec (got %s)' % spec(), spec() == 'destruction/gear-guess')
        ex('JunhotsGearAPI = nil; function GetTalentInfo(tab, i) if tab == 3 and i == 1 then return "Bane", nil, 1, 1, 5, 5 end return "Other", nil, 1, 2, 0, 5 end; ev("PLAYER_LOGOUT")')
        check('an old guess is dropped once the file has talent points, even with Junhots Gear gone (got %s)' % spec(), spec() == 'None/None')
        ex('JunhotsGearAPI = { Spec = function() return "DRUID", "feral", "talents" end }; ForeverLevelingBiSDB = { chars = { ["Jun-"] = { spec = "bear" } } }; ev("PLAYER_LOGOUT")')
        check('talents can\'t tell Bear from Feral: a Bear pick in Forever Leveling BiS stays (got %s)' % spec(), spec() == 'bear/flb')
        ex('JunhotsGearAPI = nil; ForeverLevelingBiSDB = { chars = { ["Jun-"] = { spec = "demonology" } } }; ev("PLAYER_LOGOUT")')
        check('without Junhots Gear, Forever Leveling BiS still works (got %s)' % spec(), spec() == 'demonology/flb')
    # (1.17) 16 Dec: it listened for LEARNED_SPELL_IN_TAB, which WoW Forever's client (12.x) doesn't have, so a newly
    # learned spell never refreshed the saved tooltips. Every event it asks for must be one Forever's client has.
    if vt >= (1, 17):
        have = {ln.strip() for ln in open(EVENTS) if ln.strip() and not ln.startswith('#')}
        asked = [get('REG[%d]' % i) for i in range(1, int(get('#REG')) + 1)]
        gone = sorted(set(e for e in asked if e not in have))
        check('every event it asks for is one WoW Forever\'s client has (not: %s)' % ', '.join(gone), asked and not gone)
        ex('''READS = 0; COMBAT = false
function GetSpellDescription(id) READS = READS + 1; if id == 11660 then return "Sends a shadowy bolt at the enemy, causing 640 to 670 Shadow damage." end return "" end
ev("LEARNED_SPELL_IN_SKILL_LINE")''')
        t4 = get('(function() local t = db("tips"); local e = type(t) == "table" and rawget(t, 11660); return type(e) == "table" and e.d or "" end)()') or ''
        check('a newly learned spell refreshes the saved tooltips (%s reads, "%s")' % (get('READS'), t4), '640 to 670' in t4)
    # (1.19) 21 Dec, Jun: "follow the transmog" on Home's 3D character. Each slot's look is saved when it differs from the
    # worn item (C_Transmog.GetSlotVisualInfo), a hidden slot says so, and a game without transmog keeps the last look.
    if vt >= (1, 19):
        ex('''Enum = { TransmogType = { Appearance = 0 }, TransmogModification = { Main = 0 } }
LOOKS = { [3] = { baseSourceID = 9850, baseVisualID = 1, appliedSourceID = 77001, appliedVisualID = 4501, isHideVisual = false },
          [5] = { baseSourceID = 2053, baseVisualID = 2, appliedSourceID = 2053, appliedVisualID = 2, isHideVisual = false },
          [1] = { baseSourceID = 1428, baseVisualID = 3, appliedSourceID = 77344, appliedVisualID = 29124, isHideVisual = true } }
C_Transmog = { GetSlotVisualInfo = function(loc) assert(loc.type == 0 and loc.modification == 0); return LOOKS[loc.slotID] end }
C_TransmogCollection = { IsAppearanceHiddenVisual = function(id) return id == 77344 end,
  GetSourceInfo = function(id) if id == 77001 then return { itemID = 16669, itemModID = 0 } end end }
ev("PLAYER_LOGOUT")''')
        look = lambda k: get('(function() local t = db("look"); local e = type(t) == "table" and rawget(t, %d); return type(e) == "table" and (tostring(rawget(e, "s")) .. "/" .. tostring(rawget(e, "v")) .. "/" .. tostring(rawget(e, "i")) .. "/" .. tostring(rawget(e, "h"))) or "none" end)()' % k)
        check('a transmogged slot saves its look (got %s)' % look(3), look(3) == '77001/4501/16669/nil')
        check('a slot showing its own item saves no look (got %s)' % look(5), look(5) == 'none')
        check('a hidden slot is saved as hidden (got %s)' % look(1), look(1) == '77344/29124/nil/1')
        ex('C_Transmog = nil; ev("PLAYER_LOGOUT")')
        check('a save while the game answers no transmog keeps the last look (got %s)' % look(3), look(3) == '77001/4501/16669/nil')
        ex('C_Transmog = { GetSlotVisualInfo = function() error("blocked") end }; ev("PLAYER_LOGOUT")')
        check('a broken transmog answer keeps the last look, never an error (got %s)' % look(3), look(3) == '77001/4501/16669/nil')
        ex('C_Transmog = { GetSlotVisualInfo = function(loc) return LOOKS[loc.slotID] end }; SAVED = db("time"); ev("TRANSMOGRIFY_SUCCESS")')
        check('a new transmog saves again without a gear change (got %s)' % look(3), look(3) == '77001/4501/16669/nil' and get('db("time")') > get('SAVED'))
    # (1.20) 22 Dec, Jun: his character shows bare in game (his outfit hides every armour slot) but 1.19 saved no look,
    # because Forever's outfit system doesn't tell the slot API. 1.20 reads the game's own model of you (a hidden
    # DressUpModel set to "player"): 0 = the slot shows nothing. It also saves the body type (UnitSex).
    if vt >= (1, 20):
        ex('''GEAR = { [1] = 20001, [3] = 20003, [5] = 20005, [6] = 20006, [7] = 20007, [8] = 20008, [9] = 20009, [10] = 20010, [16] = 20016, [18] = 20018 }
BASE = {}; for s, id in pairs(GEAR) do BASE[s] = id + 500000 end
C_Transmog = { GetSlotVisualInfo = function(loc) local b = BASE[loc.slotID] or 0
  return { baseSourceID = b, baseVisualID = 1, appliedSourceID = 0, appliedVisualID = 0, isHideVisual = false } end }
C_TransmogCollection = { IsAppearanceHiddenVisual = function(id) return id == 77344 end,
  GetSourceInfo = function(id) if id == 77001 then return { visualID = 4501, itemID = 16669, itemModID = 0 } end end }
function UnitSex() return 3 end
MODEL_LIST = {}; MODEL_LOADS = true; MODEL_MADE = 0
local base = CreateFrame
function CreateFrame(kind, ...)
  if kind ~= "DressUpModel" then return base(kind, ...) end
  MODEL_MADE = MODEL_MADE + 1
  local m = { shown = false }
  function m:SetSize() end function m:SetPoint() end function m:EnableMouse(on) MODEL_MOUSE = on end
  function m:Show() self.shown = true end function m:Hide() self.shown = false end function m:ClearModel() end
  function m:SetScript(w, fn) self[w] = fn end
  function m:SetUnit(u, blend, native) assert(u == "player"); MODEL_NATIVE = native; if MODEL_LOADS and self.OnModelLoaded then self:OnModelLoaded() end end
  function m:GetItemTransmogInfoList() local t = {}; for s = 1, 19 do t[s] = { appearanceID = MODEL_LIST[s] or 0, secondaryAppearanceID = 0, illusionID = 0 } end; return t end
  return m
end
-- Jun 22 Dec: every armour slot shows nothing, the staff shows itself
MODEL_LIST = { [16] = BASE[16] }
ev("PLAYER_EQUIPMENT_CHANGED"); for i = 1, 6 do runTimers() end''')
        check('the game\'s model of you is read (lookFrom = %s)' % get('db("lookFrom")'), get('db("lookFrom")') == 'model')
        check('a worn chest the game shows bare is saved hidden (got %s)' % look(5), look(5) == 'nil/nil/nil/1')
        check('a worn helm the game shows bare is saved hidden (got %s)' % look(1), look(1) == 'nil/nil/nil/1')
        check('a weapon showing itself saves no look (got %s)' % look(16), look(16) == 'none')
        check('an empty slot saves no look (got %s)' % look(17), look(17) == 'none')
        check('a worn wand the model doesn\'t show is not saved hidden (got %s)' % look(18), look(18) == 'none')
        check('the model shows your own shape, never a form (native = %s)' % get('MODEL_NATIVE'), get('MODEL_NATIVE') is True)
        check('the body type is saved (sex = %s)' % get('db("sex")'), get('db("sex")') == 3)
        check('the hidden model never takes the mouse', get('MODEL_MOUSE') is False)
        # a transmogged slot through the model
        ex('MODEL_LIST = { [16] = BASE[16], [3] = 77001, [1] = 77344, [5] = BASE[5] }; ev("TRANSMOGRIFY_SUCCESS"); for i = 1, 6 do runTimers() end')
        check('a model transmog saves its look (got %s)' % look(3), look(3) == '77001/4501/16669/nil')
        check('a model hidden-helm look is saved hidden (got %s)' % look(1), look(1) == '77344/nil/nil/1')
        check('a model slot showing its own item saves no look (got %s)' % look(5), look(5) == 'none')
        check('the model is made once (made %s)' % get('MODEL_MADE'), get('MODEL_MADE') == 1)
        # a plain save in between (the slot API still says nothing) keeps the model's look, and doesn't read the model again
        ex('MODEL_LIST = {}; ev("PLAYER_LEVEL_UP"); for i = 1, 6 do runTimers() end')
        check('a save keeps the model\'s look until it is read again (got %s)' % look(3), look(3) == '77001/4501/16669/nil')
        # the model never loads and lists nothing: keep the last look
        ex('MODEL_LOADS = false; MODEL_LIST = {}; ev("PLAYER_EQUIPMENT_CHANGED"); for i = 1, 12 do runTimers() end')
        check('a model that never loads keeps the last look (got %s)' % look(3), look(3) == '77001/4501/16669/nil')
        check('the outfit answers are kept for later (lookInfo saved)', get('type(db("lookInfo")) == "table"'))
    return fails


# (1.21) 22 Dec, board: "a real 'now empty' never saves" (last gear piece taken off, last profession dropped), and its other
# side: the game answering nothing (a login, a loading screen, a logout) must never empty the file. One fresh game per case.
ALIVE = r"""
CLOCK = 100; function GetTime() return CLOCK end
SILENT = false; MONEY = 5000; PROFS = { [197] = { 300, 300 }, [333] = { 120, 150 } }; QUESTS = { 501, 502 }; XP = { 10, 900 }
INFO = { "Belt", 3, 40, "INVTYPE_WAIST" }
function GetInventoryItemID(_, s) return not SILENT and GEAR[s] or nil end
function GetInventoryItemLink(_, s) return not SILENT and GEAR[s] and ("|cff1eff00|Hitem:" .. GEAR[s] .. "|h[Item " .. GEAR[s] .. "]|h|r") or nil end
function GetMoney() if SILENT then return 0 end return MONEY end
function UnitXP() return SILENT and 0 or XP[1] end function UnitXPMax() return SILENT and 0 or XP[2] end
C_SkillInfo = { GetSkillLineInfoByID = function(l) local p = not SILENT and PROFS[l]; if p then return { rank = p[1], maxRank = p[2] } end
  return { rank = 0, maxRank = 0 } end }
C_QuestLog = { GetNumQuestLogEntries = function() local n = SILENT and 0 or #QUESTS; return n, n end,
  GetInfo = function(i) return { title = "Quest " .. QUESTS[i], level = 10, isHeader = false, questID = QUESTS[i] } end,
  GetAllCompletedQuestIDs = function() return SILENT and {} or { 11, 12 } end, IsComplete = function() return false end, GetQuestObjectives = function() return {} end }
C_Item = { GetItemInfo = function(l) if SILENT or not INFO then return nil end return INFO[1], l, INFO[2], 50, INFO[3], "Armor", "Cloth", 1, INFO[4] end }
function fire(name, ...) NOW = NOW + 60; handler(nil, name, ...) end              -- the event alone
function wait(s) CLOCK = CLOCK + (s or 5); for i = 1, 8 do runTimers() end end   -- the timers it started
function login() fire("PLAYER_ENTERING_WORLD"); wait(20) end
function n(k) local t = db(k); if type(t) ~= "table" then return -1 end local c = 0; for _ in pairs(t) do c = c + 1 end return c end
function sub(k, f) local t = db(k); local v = type(t) == "table" and rawget(t, f) or nil; return v end
function bagmoney() local b = GearSnapshotBags; local c = b and b.chars and b.chars["Jun-"]; return c and c.money end
function isdone(id) local q = db("quests"); for _, d in ipairs(q and q.done or {}) do if d == id then return true end end return false end
function logn() local q = db("quests"); local l = type(q) == "table" and rawget(q, "log") or nil; return type(l) == "table" and #l or -1 end
NAME = "Jun"; LEVEL = 52; GEAR = { [6] = 10001, [18] = 10002 }
BOOKS = { Tailoring = { rank = 300, max = 300, t = 1, n = 1, known = { [2385] = "Brown Linen Vest" } },
          Enchanting = { rank = 120, max = 150, t = 1, n = 1, known = { [7418] = "Enchant Bracer - Minor Health" } } }
GearSnapshotDB = nil
"""


def run_empty(lua_src):
    fails = []

    def game():
        L = lupa.LuaRuntime(unpack_returned_tuples=True)
        L.execute(WOW); L.execute(ALIVE); L.execute(lua_src)
        L.execute('login(); GearSnapshotDB.recipes = BOOKS; GearSnapshotBags = { chars = { ["Jun-"] = { name = "Jun", money = 5000, bags = {} } } }')
        return L.execute, L.eval

    def check(what, got, want):
        if got != want: fails.append('%s (got %s, want %s)' % (what, got, want))

    ex, get = game()
    check('Forever\'s professions are saved by their English names', (get('sub("skills","Tailoring")'), get('sub("skills","Enchanting")'), get('n("skills")')), (300, 120, 2))
    check('the first login saves gear, copper and quests', (get('n("gear")'), get('db("money")'), get('logn()'), get('db("bare")')), (2, 5000, 2, None))

    # ---- a silent game keeps everything
    ALL = '(n("gear") .. "/" .. n("skills") .. "/" .. n("recipes") .. "/" .. tostring(db("money")) .. "/" .. logn() .. "/" .. tostring(db("xpMax")) .. "/" .. tostring(db("bare")) .. "/" .. n("recipesOld"))'
    FULL = '2/2/2/5000/2/900/nil/-1'
    for what, lua in (
        ('a logout', 'SILENT = true; fire("PLAYER_LOGOUT"); wait()'),
        ('a logout right after a gear, money, skill and quest change', 'fire("PLAYER_EQUIPMENT_CHANGED"); wait(); CLOCK = CLOCK + 60; SILENT = true; '
            'fire("PLAYER_EQUIPMENT_CHANGED"); fire("PLAYER_MONEY"); fire("SKILL_LINES_CHANGED"); fire("QUEST_REMOVED"); fire("PLAYER_LOGOUT"); wait()'),
        ('a loading screen', 'SILENT = true; login()'),
        ('a loading screen that sends the skill events', 'SILENT = true; fire("PLAYER_ENTERING_WORLD"); CLOCK = CLOCK + 2; fire("SKILL_LINES_CHANGED"); wait(1); fire("SKILL_LINES_CHANGED"); wait()'),
        ('a loading screen right after a gear, money and quest change', 'fire("PLAYER_EQUIPMENT_CHANGED"); fire("PLAYER_MONEY"); fire("QUEST_REMOVED"); SILENT = true; fire("PLAYER_ENTERING_WORLD"); fire("SKILL_LINES_CHANGED"); wait(5); fire("PLAYER_LEVEL_UP"); wait()'),
        ('an XP event while silent', 'SILENT = true; LEVEL = 0; fire("PLAYER_XP_UPDATE"); wait()'),
        ('a save while only your gear answers', 'MONEY = 0; XP = { 0, 0 }; PROFS = {}; fire("PLAYER_EQUIPMENT_CHANGED"); wait()'),
        ('one silent moment after a gear change', 'SILENT = true; fire("PLAYER_EQUIPMENT_CHANGED"); SILENT = false; wait()'),
        ('one silent moment after a skill change', 'CLOCK = CLOCK + 60; PROFSWAS = PROFS; PROFS = {}; fire("SKILL_LINES_CHANGED"); PROFS = PROFSWAS; wait()'),
    ):
        ex, get = game(); ex(lua)
        check(what + ' keeps gear/skills/recipes/copper/quests/XP', get(ALL), FULL)
        check(what + ' keeps the level', get('db("level")'), 52)
    # a login on a silent game with a file from last time (nothing told yet this session), even with change events
    ex, get = game()
    ex('OLD = GearSnapshotDB'); ex(lua_src)
    ex('GearSnapshotDB = OLD; SILENT = true; fire("PLAYER_ENTERING_WORLD"); wait(30); fire("PLAYER_EQUIPMENT_CHANGED"); fire("PLAYER_MONEY"); fire("SKILL_LINES_CHANGED"); fire("QUEST_REMOVED"); wait()')
    check('a silent login keeps the file from last time', get(ALL), FULL)
    # a first session that ends before the first read: a silent logout writes no half character
    ex, get = game(); ex(lua_src); ex('GearSnapshotDB = nil; SILENT = true; fire("PLAYER_ENTERING_WORLD"); fire("PLAYER_LOGOUT")')
    check('a first login that ends at once saves no gearless character', get('n("gear")'), -1)
    # the item's details not loaded yet: the same item keeps them, another item doesn't inherit them
    ex, get = game(); ex('INFO = nil; fire("PLAYER_EQUIPMENT_CHANGED"); wait()')
    check('the same item keeps its name, quality and slot while its details load', get('(function() local e = sub("gear", 6); return e.name .. "/" .. tostring(e.q) .. "/" .. tostring(e.rl) .. "/" .. tostring(e.loc) end)()'), 'Item 10001/3/40/INVTYPE_WAIST')
    ex('GEAR[6] = 10009; fire("PLAYER_EQUIPMENT_CHANGED"); wait()')
    check('a new item never gets the old one\'s quality', get('tostring(sub("gear", 6).id) .. "/" .. tostring(sub("gear", 6).q)'), '10009/nil')

    # ---- a real "now empty" is saved
    ex, get = game(); ex('GEAR = { [18] = 10002 }; fire("PLAYER_EQUIPMENT_CHANGED"); wait()')
    check('one piece off: the other stays, not marked bare', (get('n("gear")'), get('db("bare")')), (1, None))
    ex('GEAR = {}; fire("PLAYER_EQUIPMENT_CHANGED"); wait()')
    check('the last piece off saves no gear, marked bare', (get('n("gear")'), get('db("bare")'), get('db("name")')), (0, True, 'Jun'))
    ex('SILENT = true; fire("PLAYER_LOGOUT"); wait()')
    check('still bare after the logout', (get('n("gear")'), get('db("bare")')), (0, True))
    ex('OLD = GearSnapshotDB'); ex(lua_src); ex('GearSnapshotDB = OLD; SILENT = false; login()')
    check('still bare after the next login', (get('n("gear")'), get('db("bare")')), (0, True))
    ex('GEAR = { [6] = 10001 }; fire("PLAYER_EQUIPMENT_CHANGED"); wait()')
    check('gear back on: saved, no longer bare', (get('n("gear")'), get('db("bare")')), (1, None))

    ex, get = game(); ex('PROFS = { [333] = { 121, 150 } }; CLOCK = CLOCK + 60; fire("SKILL_LINES_CHANGED"); wait()')
    check('one of two professions dropped: its skill and recipes leave, the other stays', (get('sub("skills","Tailoring")'), get('sub("skills","Enchanting")'), get('sub("recipes","Tailoring")'), get('sub("recipes","Enchanting") ~= nil')), (None, 121, None, True))
    check('the dropped recipe book is set aside', get('sub("recipesOld","Tailoring") and sub("recipesOld","Tailoring").rank'), 300)
    ex('PROFS = {}; fire("SKILL_LINES_CHANGED"); wait()')
    check('the last profession dropped saves no skills and no recipes', (get('n("skills")'), get('n("recipes")'), get('n("recipesOld")')), (0, 0, 2))
    ex('SILENT = true; fire("PLAYER_LOGOUT"); wait()')
    check('and stays so after the logout', (get('n("skills")'), get('n("recipes")'), get('n("recipesOld")')), (0, 0, 2))
    # learned again from 1: starts empty; the same rank again (it was only a missing answer): the book comes back
    ex, get = game(); ex('PROFS = { [333] = { 120, 150 } }; CLOCK = CLOCK + 60; fire("SKILL_LINES_CHANGED"); wait(); PROFS[197] = { 1, 75 }; fire("SKILL_LINES_CHANGED"); wait()')
    check('a profession learned again from 1 starts with no recipes', (get('sub("skills","Tailoring")'), get('sub("recipes","Tailoring")')), (1, None))
    ex('PROFS[197] = { 300, 300 }; fire("SKILL_LINES_CHANGED"); wait()')
    check('at its old skill again the recipe book comes back', (get('sub("recipes","Tailoring") ~= nil'), get('sub("recipesOld","Tailoring")')), (True, None))
    # Smelting is Mining's window; a book that isn't a profession's (Poisons) is never set aside
    ex, get = game()
    ex('PROFS = { [186] = { 200, 225 }, [197] = { 300, 300 } }; GearSnapshotDB.recipes = { Smelting = { rank = 200, known = {} }, Poisons = { rank = 100, known = {} }, Tailoring = BOOKS.Tailoring }; CLOCK = CLOCK + 60; fire("SKILL_LINES_CHANGED"); wait()')
    check('Smelting stays while you have Mining', get('sub("recipes","Smelting") ~= nil'), True)
    ex('PROFS[186] = nil; fire("SKILL_LINES_CHANGED"); wait()')
    check('Smelting leaves with Mining, Poisons stays', (get('sub("recipes","Smelting")'), get('sub("recipes","Poisons") ~= nil'), get('sub("recipes","Tailoring") ~= nil')), (None, True, True))
    # a skill event inside the first 10 s is the login's own, not a change: a missing profession then keeps its recipes
    ex, get = game(); ex('fire("PLAYER_ENTERING_WORLD"); CLOCK = CLOCK + 5; PROFS = { [333] = { 120, 150 } }; fire("SKILL_LINES_CHANGED"); wait()')
    check('a half answer 5 s after a loading screen keeps the recipes', get('n("recipes")'), 2)

    ex, get = game(); ex('MONEY = 0; fire("PLAYER_MONEY"); wait()')
    check('spent to the last copper saves 0 with nothing else happening (character, bag list)', (get('db("money")'), get('bagmoney()')), (0, 0))
    ex('fire("PLAYER_LOGOUT"); wait()')
    check('and 0 stays after a /reload', (get('db("money")'), get('bagmoney()')), (0, 0))
    ex, get = game(); ex('MONEY = 70; fire("PLAYER_MONEY"); wait(); SILENT = true; fire("PLAYER_LOGOUT"); wait()')
    check('new coins are saved before a silent logout', (get('db("money")'), get('bagmoney()')), (70, 70))
    ex, get = game(); ex('fire("PLAYER_MONEY"); SILENT = true; fire("PLAYER_LOGOUT"); wait()')
    check('copper changing right at a silent logout keeps the last amount', (get('db("money")'), get('bagmoney()')), (5000, 5000))
    ex, get = game(); ex('MONEY = 0; fire("PLAYER_MONEY"); fire("PLAYER_EQUIPMENT_CHANGED"); wait()')
    check('0 copper is saved with a gear change too', get('db("money")'), 0)
    ex, get = game(); ex('QUESTS = {}; fire("QUEST_REMOVED", 501); wait()')
    check('the last quest dropped saves an empty log', get('logn()'), 0)
    ex, get = game(); ex('QUESTS = {}; fire("QUEST_TURNED_IN", 501, 100, 100); wait()')
    check('the last quest handed in saves an empty log', get('logn()'), 0)
    # review 22 Dec: a loading screen within a second of the hand-in
    ex, get = game(); ex('QUESTS = { 501 }; fire("QUEST_LOG_UPDATE"); wait(); QUESTS = {}; fire("QUEST_TURNED_IN", 501, 100, 100); fire("PLAYER_ENTERING_WORLD"); wait(20)')
    check('the last quest handed in just before a loading screen leaves the log', get('logn()'), 0)
    ex, get = game(); ex('fire("QUEST_TURNED_IN", 501, 100, 100); fire("QUEST_REMOVED", 501); SILENT = true; fire("PLAYER_LOGOUT"); wait()')
    check('a hand-in right before a logout: out of the log and in the done list', (get('logn()'), get('isdone(501)'), get('isdone(11)')), (1, True, True))
    ex, get = game(); ex('fire("QUEST_REMOVED", 501); SILENT = true; fire("PLAYER_LOGOUT"); wait()')
    check('a dropped quest is not marked done', get('isdone(501)'), False)
    ex, get = game(); ex('SILENT = true; fire("QUEST_REMOVED", 501); fire("PLAYER_LOGOUT"); wait()')
    check('one of two quests dropped right before a logout: the other stays', (get('logn()'), get('db("quests").log[1].id'), get('db("quests").inLog')), (1, 502, 1))
    # review 22 Dec: a half answer must not erase the new recipe book of a profession learned again
    ex, get = game()
    ex('PROFS = { [333] = { 120, 150 } }; CLOCK = CLOCK + 60; fire("SKILL_LINES_CHANGED"); wait(); PROFS[197] = { 5, 75 }; fire("SKILL_LINES_CHANGED"); wait(); GearSnapshotDB.recipes.Tailoring = { rank = 5, known = { [2963] = "Bolt" } }; PROFS[197] = nil; login()')
    check('a half answer after a loading screen keeps the new recipe book', get('sub("recipes","Tailoring") and sub("recipes","Tailoring").rank'), 5)
    # review 22 Dec: a level with no XP bar (60) must not keep the last level's XP
    ex, get = game(); ex('LEVEL = 60; XP = { 0, 0 }; fire("PLAYER_XP_UPDATE"); wait()')
    check('reaching a level with no XP bar drops the old XP (XP event)', (get('db("level")'), get('db("xpMax")')), (60, 0))
    ex, get = game(); ex('LEVEL = 60; XP = { 0, 0 }; fire("PLAYER_LEVEL_UP"); wait()')
    check('reaching a level with no XP bar drops the old XP (level up)', (get('db("level")'), get('db("xpMax")')), (60, 0))
    # /gearsnap by hand right after your last piece came off
    ex, get = game(); ex('GEAR = {}; fire("PLAYER_EQUIPMENT_CHANGED"); print = function() end; SlashCmdList.GEARSNAPSHOT("")')
    check('/gearsnap while wearing nothing saves it at once', (get('n("gear")'), get('db("bare")')), (0, True))
    return fails


# (1.22) 22 Dec: a one-hander or off-hand item with rolled stats ("of the Eagle") in your bags is weighed beside your other
# hand on the website, on its own numbers: bags.chars[me].hands = { { id, link, name, stats, dps }, ... }. On Forever the
# suffix is a bonus number in the link (real links from a save of 22 Dec), not the old suffix field.
HANDS = r"""
BAGS = {}
NUM_BAG_SLOTS = 4; READS = 0; DATA = true
local LOC = { [900] = "INVTYPE_WEAPON", [901] = "INVTYPE_HOLDABLE", [902] = "INVTYPE_CHEST", [903] = "INVTYPE_2HWEAPON", [904] = "INVTYPE_WEAPON" }
C_Container = { GetContainerNumSlots = function(b) if SILENT then return 0 end return b == 0 and 16 or 0 end,
  GetContainerItemInfo = function(b, s) local l = not SILENT and b == 0 and BAGS[s]; if l then return { itemID = tonumber(l:match("item:(%d+)")), stackCount = 1, hyperlink = l } end end }
C_Item.GetItemInfoInstant = function(id) return id, "", "", LOC[id], 1, 2, 7 end
C_Item.GetItemStats = function(l) READS = READS + 1; if SILENT or not DATA then return {} end
  return { ITEM_MOD_INTELLECT_SHORT = tonumber((l:match(":1:(%d+)"))) or 1, ITEM_MOD_CRIT_RATING_SHORT = 14, ITEM_MOD_DAMAGE_PER_SECOND_SHORT = l:find("item:900") and 20.5 or nil } end
function L(id, tail, name) return "|cff1eff00|Hitem:" .. id .. tail .. "|h[" .. name .. "]|h|r" end
ROLL = "::::::::60:1490:::1:"   -- (then the bonus number)
function hands() local c = GearSnapshotBags.chars["Jun-"]; local o = {}
  for _, h in ipairs(c.hands or {}) do o[#o + 1] = h.id .. "=" .. tostring(h.name) .. "/" .. tostring(h.stats.int) .. "/" .. ("%g"):format(h.stats.critPct or -1) .. "/" .. tostring(h.dps) end
  return c.hands and table.concat(o, ", ") or "none" end
"""


def run_hands(lua_src):
    fails = []
    # (the addon looks these up as it loads, so they come first)
    L = lupa.LuaRuntime(unpack_returned_tuples=True)
    L.execute(WOW); L.execute(ALIVE); L.execute(HANDS); L.execute(lua_src)
    ex, get = L.execute, L.eval

    def check(what, got, want):
        if got != want: fails.append('%s (got %s, want %s)' % (what, got, want))
    ex('GearSnapshotBags = nil; BAGS = { L(900, "::::::::60:1490::11:::::::", "Plain Dagger") }; login()')
    check('a fixed item is not saved again with its stats', get('hands()'), 'none')
    ex('BAGS = { L(900, ROLL .. "12761", "Dagger of the Eagle"), L(901, ROLL .. "500", "Orb of the Owl"), L(902, ROLL .. "12761", "Robe of the Eagle"), '
       'L(903, ROLL .. "12761", "Staff of the Eagle"), L(900, ROLL .. "77", "Dagger of the Whale"), L(904, ":0:0:0:0:0:614:9:60", "Sword of the Bear"), L(900, "::::::::60:1490::1::1:28:5243:::::", "Plain Dagger") }; '
       'READS = 0; fire("BAG_UPDATE_DELAYED"); wait()')
    WANT = '900=Dagger of the Eagle/12761/1/20.5, 901=Orb of the Owl/500/1/nil, 900=Dagger of the Whale/77/1/20.5, 904=Sword of the Bear/1/1/nil'
    check('rolled one-handers and off-hand items are saved with their own stats, nothing else is', get('hands()'), WANT)
    check('each is read once', get('READS'), 4)
    ex('READS = 0; fire("BAG_UPDATE_DELAYED"); wait(); fire("BAG_UPDATE_DELAYED"); wait()')
    check('a later bag change reads none of them again', (get('READS'), get('hands()')), (0, WANT))
    ex('DATA = false; fire("BAG_UPDATE_DELAYED"); wait()')
    check('stats the game has not loaded: the saved ones stay', get('hands()'), WANT)
    # reviewer 22 Dec: the link carries your level and spec, so after a level-up the saved one was looked for in vain
    ex('KEEP = {}; for i, l in pairs(BAGS) do KEEP[i] = l; BAGS[i] = l:gsub(":60:1490:", ":61:266:") end; fire("BAG_UPDATE_DELAYED"); wait()')
    check('... after a level-up and with another spec too', get('hands()'), WANT)
    ex('for i, l in pairs(KEEP) do BAGS[i] = l end')
    ex('DATA = true; BAGS[1] = BAGS[1]:gsub("12761", "12999"); fire("BAG_UPDATE_DELAYED"); wait()')
    check('another roll of the same weapon is another item', get('hands()'), WANT.replace('12761', '12999'))
    ex('BAGS[1] = KEEP[1]; fire("BAG_UPDATE_DELAYED"); wait(); DATA = false')
    ex('BAGS[8] = L(901, ROLL .. "321", "Orb of the Eagle"); fire("BAG_UPDATE_DELAYED"); wait()')
    check('a new one the game has not loaded is not saved with no stats', get('hands()'), WANT)
    ex('DATA = true; fire("BAG_UPDATE_DELAYED"); wait()')
    check('... and is saved once the game knows it', get('hands()'), WANT + ', 901=Orb of the Eagle/321/1/nil')
    ex('SILENT = true; fire("PLAYER_LOGOUT"); wait()')
    check('a silent logout keeps them', get('hands()'), WANT + ', 901=Orb of the Eagle/321/1/nil')
    ex('SILENT = false; BAGS = { L(901, ROLL .. "500", "Orb of the Owl") }; fire("BAG_UPDATE_DELAYED"); wait()')
    check('sold ones leave', get('hands()'), '901=Orb of the Owl/500/1/nil')
    ex('BAGS = { L(902, ROLL .. "1", "Robe of the Owl") }; fire("BAG_UPDATE_DELAYED"); wait()')
    check('none left: the list goes', get('hands()'), 'none')
    return fails


# (1.27) 24 Dec: the bags in your four bag slots (0 = a free one), carry = { id, id, 0, id }: the website says if a bag is bigger
# than your smallest one, as jj Gear does. One the game has not named yet is no free slot: what was saved before stays.
CARRY = r"""
WORNBAG = { 14046, 4240, nil, 21340 }; SIZE = { 14, 8, 0, 20 }
C_Container.ContainerIDToInventoryID = function(b) assert(b > 0, "not a bag slot"); return 30 + b end
C_Container.GetContainerNumSlots = function(b) if SILENT then return 0 end return b == 0 and 16 or SIZE[b] or 0 end
local real = GetInventoryItemID
GetInventoryItemID = function(u, s) if s > 30 then return WORNBAG[s - 30] end return real and real(u, s) end
function carry() local c = GearSnapshotBags.chars["Jun-"].carry; return c and table.concat(c, " ") or "none" end
"""


def run_carry(lua_src):
    fails = []
    L = lupa.LuaRuntime(unpack_returned_tuples=True)
    L.execute(WOW); L.execute(ALIVE); L.execute(HANDS); L.execute(CARRY); L.execute(lua_src)
    ex, get = L.execute, L.eval

    def check(what, got, want):
        if got != want: fails.append('%s (got %s, want %s)' % (what, got, want))
    ex('GearSnapshotBags = nil; BAGS = { L(900, "::::::::60:1490::11:::::::", "Plain Dagger") }; login()')
    check('the bags you carry are saved, a free slot as 0', get('carry()'), '14046 4240 0 21340')
    ex('WORNBAG[3] = 4238; SIZE[3] = 6; fire("BAG_UPDATE_DELAYED"); wait()')
    check('a new bag is saved', get('carry()'), '14046 4240 4238 21340')
    ex('WORNBAG[2] = nil; fire("BAG_UPDATE_DELAYED"); wait()')
    check('a bag the game has not named yet is no free slot', get('carry()'), '14046 4240 4238 21340')
    ex('SIZE[2] = 0; fire("BAG_UPDATE_DELAYED"); wait()')
    check('one you took off is', get('carry()'), '14046 0 4238 21340')
    ex('SILENT = true; fire("PLAYER_LOGOUT"); wait()')
    check('a silent logout keeps them', get('carry()'), '14046 0 4238 21340')
    ex('SILENT = false; WORNBAG, SIZE, KEEPID = {}, { [0] = 16 }, GetInventoryItemID; GetInventoryItemID = function() end; fire("BAG_UPDATE_DELAYED"); wait()')
    check('only the backpack answered: no four free slots', get('carry()'), '14046 0 4238 21340')
    ex('GetInventoryItemID = function(u, s) return s == 5 and 159 or nil end; fire("BAG_UPDATE_DELAYED"); wait()')
    check('no bags at all, but something worn', get('carry()'), '0 0 0 0')
    return fails


# (1.23) 23 Dec: what a trainer asks you, trainPrice[spell id] = copper, for Profession leveling's own prices. Kept from one
# save to the next, a later visit writes over a price, and a trainer that answers nothing takes nothing away.
TRAIN = r"""
SHOP = { { 2550, 10 }, { 3273, 100 }, { 818, 0 }, { nil, 40 } }
GetNumTrainerServices = function() return SILENT and 0 or #SHOP end
GetTrainerServiceCost = function(i) return SHOP[i][2] end
Enum = { TooltipDataType = { Item = 0, Spell = 1 } }; ASKED = 0
C_TooltipInfo = { GetTrainerService = function(i) ASKED = ASKED + 1; if SHOP[i][1] == "bad" then error("not loaded") end
  return { id = SHOP[i][1], type = SHOP[i][3] or 1 } end }
function asks() local o = {}; for id, c in pairs(db("trainPrice") or {}) do o[#o + 1] = id .. "=" .. c end table.sort(o); return table.concat(o, " ") end
"""


def run_trainer(lua_src):
    fails = []
    L = lupa.LuaRuntime(unpack_returned_tuples=True)
    L.execute(WOW); L.execute(ALIVE); L.execute(TRAIN); L.execute(lua_src)
    ex, get = L.execute, L.eval

    def check(what, got, want):
        if got != want: fails.append('%s (got %s, want %s)' % (what, got, want))
    ex('login()')
    check('no trainer seen yet: no prices', get('asks()'), '')
    check('it listens for the trainer window', get('(function() local n = 0; for _, e in ipairs(REG) do if e == "TRAINER_SHOW" or e == "TRAINER_UPDATE" then n = n + 1 end end return n end)()'), 2)
    ex('fire("TRAINER_SHOW"); wait()')
    check('a trainer window saves what each spell costs you', get('asks()'), '2550=10 3273=100')
    ex('GEAR = { [6] = 10003, [18] = 10002 }; fire("PLAYER_EQUIPMENT_CHANGED"); wait(); fire("PLAYER_LOGOUT"); wait()')
    check('... kept in the next saves', (get('waist()'), get('asks()')), (10003, '2550=10 3273=100'))
    ex('SHOP = { { 3273, 90 }, { 7411, 9 } }; fire("TRAINER_UPDATE"); wait()')
    check('a new price takes the old one\'s place, the others stay', get('asks()'), '2550=10 3273=90 7411=9')
    ex('SHOP = { { "bad", 5 }, { 10001, 70, 0 }, { 2329, 50 } }; ASKED = 0; for i = 1, 5 do fire("TRAINER_UPDATE") end; wait()')
    check("a row that fails costs nothing else, an item's id is no spell's, five updates in a row are read once", (get('asks()'), get('ASKED')), ('2329=50 2550=10 3273=90 7411=9', 3))
    ex('SILENT = true; fire("TRAINER_SHOW"); wait()')
    check('a trainer that answers nothing takes nothing away', get('asks()'), '2329=50 2550=10 3273=90 7411=9')
    return fails


# a loot window: SLOTS = { { item id or "coin", { guid, count, ... }, [shown], [class] } }; coin's count is copper
LOOTS = r"""
U = table.unpack or rawget(_G, "unpack")
Enum = { LootSlotType = { Item = 1, Money = 2, Currency = 3 } }
GOLD_AMOUNT, SILVER_AMOUNT, COPPER_AMOUNT = "%d Gold", "%d Silver", "%d Copper"
strsplit = function(_, s) local o = {}; for x in (s .. "-"):gmatch("(.-)%-") do o[#o + 1] = x end return U(o) end
issecretvalue = function(v) return v == "SECRET" end
SLOTS = {}; GROUP = false; TARGET, DEAD = nil, true; SKINNING, PICK = 8613, 921
IsFishingLoot = function() return false end
IsInGroup = function() return GROUP end
UnitGUID = function() return TARGET end
UnitIsDead = function() return DEAD end
GetNumLootItems = function() return #SLOTS end
local function total(s) local n = 0; for k = 2, #s[2], 2 do n = n + (tonumber(s[2][k]) or 0) end return s[3] or n end
GetLootSourceInfo = function(i) return U(SLOTS[i][2]) end
GetLootSlotType = function(i) return SLOTS[i][1] == nil and 0 or SLOTS[i][1] == "coin" and 2 or 1 end
GetLootSlotLink = function(i) local x = SLOTS[i][1]; return type(x) == "number" and "|Hitem:" .. x .. "::|h[x]|h" or nil end
GetLootSlotInfo = function(i) local n = total(SLOTS[i])
  if SLOTS[i][1] == "coin" then return 1, math.floor(n / 100) .. " Silver\n" .. (n % 100) .. " Copper", 0 end return 1, "x", n end
C_Item.GetItemInfoInstant = function(id) return id, "", "", "", 1, id == 999 and 12 or 7, 0 end
C_Spell = { GetSpellName = function(id) return id == 8613 and "Skinning" or id == 10768 and "Skinning" or id == 921 and "Pick Pocket" or "Fireball" end }
function A(n, npc) return "Creature-0-1-2-3-" .. (npc or 500) .. "-" .. n end
function open(s) SLOTS = s; fire("LOOT_READY"); fire("LOOT_OPENED") end
function loot(s) open(s); fire("LOOT_CLOSED"); CLOCK = CLOCK + 10 end
function cast(id) fire("UNIT_SPELLCAST_SUCCEEDED", "player", "Cast-1", id) end
function rec(npc) local r = GearSnapshotBags.loot.m[npc or 500]; if not r then return "none" end
  local function t(x) local o = {}; for k, v in pairs(x or {}) do if v ~= 0 then o[#o + 1] = k .. "x" .. v end end table.sort(o); return table.concat(o, " ") end
  return ("%d of %d: %s | %d: %s | %dc of %d"):format(r.n, r.n, t(r.i), r.sn or 0, t(r.s), r.c, r.cn or -1) end
"""


def run_loot(lua_src):
    fails = []

    def world(before=''):
        L = lupa.LuaRuntime(unpack_returned_tuples=True)
        L.execute(WOW); L.execute(ALIVE); L.execute(LOOTS); L.execute(before); L.execute(lua_src); L.execute('login()')
        return L

    def check(what, steps, want, npc=500, before=''):
        L = world(before); L.execute(steps); got = L.eval('rec(%d)' % npc)
        if got != want: fails.append('%s (got "%s", want "%s")' % (what, got, want))
    ONE = 'loot({ { "coin", { A(1), 120 } }, { 11, { A(1), 2 } } }) '
    check('one corpse: its coins and its items', ONE, '1 of 1: 11x2 | 0:  | 120c of 1')
    check('three corpses in one window: each its own coins, never the window\'s three times',
          'loot({ { "coin", { A(1), 100, A(2), 150, A(3), 50 } }, { 11, { A(1), 1, A(3), 2 } } })', '3 of 3: 11x3 | 0:  | 300c of 3')
    check('... the game\'s shares do not add up to what the window says: shared evenly, the sum is the window\'s',
          'loot({ { "coin", { A(1), 300, A(2), 300, A(3), 300 }, 300 } })', '3 of 3:  | 0:  | 300c of 3')
    check('... of two kinds of monster and no telling whose: counted for neither', 'loot({ { "coin", { A(1), 300, A(2, 501), 300 }, 300 } })', 'none')
    check('... of two kinds, and the game says whose', 'loot({ { "coin", { A(1), 100, A(2, 501), 200 } }, { 11, { A(2, 501), 1 } } })', '1 of 1: 11x1 | 0:  | 200c of 1', 501)
    check('full bags: a corpse opened three times with something left in it is one corpse, no skinning',
          ONE + 'loot({ { 11, { A(1), 2 } } }) loot({ { 11, { A(1), 1 } } })', '1 of 1: 11x2 | 0:  | 120c of 1')
    check('a skinned one: the leather apart, once', ONE + 'cast(10768) loot({ { 2318, { A(1), 3 } } })', '1 of 1: 11x2 | 1: 2318x3 | 120c of 1')
    check('... with leather left in it and opened again', ONE + 'cast(10768) loot({ { 2318, { A(1), 3 } } }) loot({ { 2318, { A(1), 2 } } })', '1 of 1: 11x2 | 1: 2318x3 | 120c of 1')
    check('... after the same leather was in its loot', 'loot({ { 2318, { A(1), 3 } } }) cast(8613) loot({ { 2318, { A(1), 2 } } })', '1 of 1: 2318x3 | 1: 2318x2 | 0c of 1')
    check('a corpse first seen by its skinning is somebody else\'s: never counted', 'cast(8613) loot({ { 2318, { A(1), 3 } } }) loot({ { 11, { A(1), 1 } } })', 'none')
    check('in a group nothing counts (shared coins, rolls), alone again it does',
          'GROUP = true; ' + ONE + 'GROUP = false; loot({ { 11, { A(1), 2 } } }) loot({ { 12, { A(2), 1 } } })', '1 of 1: 12x1 | 0:  | 0c of 1')
    check('a pocket picked is no loot, the same monster killed later is', 'TARGET, DEAD = A(1), false; cast(921) loot({ { 11, { A(1), 1 } } }) DEAD = true; ' + ONE, '1 of 1: 11x2 | 0:  | 120c of 1')
    check('a living target\'s pocket, the cast not seen', 'TARGET, DEAD = A(1), false; loot({ { 11, { A(1), 1 } } }) DEAD = true; ' + ONE, '1 of 1: 11x2 | 0:  | 120c of 1')
    check('... a pocket picked by mouseover, another monster your target', 'TARGET, DEAD = A(9), false; cast(921) loot({ { 11, { A(1), 1 } } }) DEAD = true; ' + ONE, '1 of 1: 11x2 | 0:  | 120c of 1')
    check('a skinning cast before the last window closes marks the next window, not this one', 'open({ { 2318, { A(1), 3 } } }); cast(8613); fire("LOOT_CLOSED"); loot({ { 2318, { A(1), 2 } } })', '1 of 1: 2318x3 | 1: 2318x2 | 0c of 1')
    check('an empty window takes no skinning mark', ONE + 'SLOTS = {}; fire("LOOT_OPENED"); cast(8613) loot({ { 2318, { A(2), 3 } } })', '1 of 1: 11x2 | 0:  | 120c of 1')
    check('the corpse looted right after a skinning is no skinning', ONE + 'cast(8613) open({ { 2318, { A(1), 3 } } }); fire("LOOT_CLOSED"); loot({ { 11, { A(2), 1 } } })', '2 of 2: 11x3 | 1: 2318x3 | 120c of 2')
    check('the game says whose a moment later: counted once', 'SLOTS = { { 11, { A(1), 2 } }, { 12, {} } }; fire("LOOT_READY"); SLOTS = { { 11, { A(1), 2 } }, { 12, { A(1), 1 } } }; fire("LOOT_OPENED"); fire("LOOT_CLOSED")', '1 of 1: 11x2 12x1 | 0:  | 0c of 1')
    check('a name that comes before auto-loot has emptied the window', 'SLOTS = { { nil, { A(1), 2 } }, { 12, { A(1), 1 } } }; fire("LOOT_READY"); SLOTS = { { 11, { A(1), 2 } }, { 12, { A(1), 1 } } }; runTimers(); SLOTS = {}; fire("LOOT_OPENED"); fire("LOOT_CLOSED")', '1 of 1: 11x2 12x1 | 0:  | 0c of 1')
    L = world(); L.execute(ONE + 'GROUP = true; loot({ { 11, { A(2), 1 } } }) GROUP = false; NOW = NOW - 200; loot({ { 11, { A(3), 1 } } }) loot({ { 11, { A(4), 1 } } })')
    if L.eval('GearSnapshotBags.loot.pace[500].n') != 1: fails.append('your pace: a gap with an uncounted corpse in it is no gap (counted %s, want 1)' % L.eval('GearSnapshotBags.loot.pace[500].n'))
    check('a chest is no monster', 'loot({ { 11, { "GameObject-0-1-2-3-500-9", 1 } } })', 'none')
    check('a monster the game keeps secret is left out, without an error', 'loot({ { 11, { "SECRET", 1 } } })', 'none')
    check('the first look has no names yet: the second one counts, once', 'SLOTS = { { nil, { A(1), 2 } } }; fire("LOOT_READY"); SLOTS = { { 11, { A(1), 2 } } }; fire("LOOT_OPENED"); fire("LOOT_CLOSED")', '1 of 1: 11x2 | 0:  | 0c of 1')
    check('... and never any: not counted, now or later', 'SLOTS = { { nil, { A(1), 2 } } }; fire("LOOT_READY"); fire("LOOT_OPENED"); fire("LOOT_CLOSED"); loot({ { 11, { A(1), 2 } } })', 'none')
    check('a quest\'s item that shows up later is no skinning', ONE + 'loot({ { 999, { A(1), 1 } } })', '1 of 1: 11x2 | 0:  | 120c of 1')
    old = 'GearSnapshotBags = { loot = { v = 1, m = { [500] = { n = 40, c = 99999, i = { [11] = 25 }, s = { [11] = 60, [2318] = 9 }, sn = 30 } }, pace = { [500] = { t = 90, n = 9 } }, seen = { [A(1)] = NOW } } }'
    check('an old record: its coins and skinnings start fresh, its items stay', 'loot({ { "coin", { A(2), 70 } }, { 11, { A(2), 1 } } })', '41 of 41: 11x26 | 0:  | 70c of 1', before=old)
    check('... a corpse counted by the old version is not counted again', ONE, '40 of 40: 11x25 | 0:  | 0c of 0', before=old)
    L = world(old); L.execute('fire("PLAYER_LOGOUT"); wait()')
    got = L.eval('(function() local l = db("loot"); return l and (tostring(l.v) .. " " .. l.m[500].c .. " " .. l.pace[500].n) end)()')
    if got != '2 0 9': fails.append('the save says which record it is (got %s, want 2 0 9)' % got)
    # a /reload between two looks at one corpse: it stays one
    L = world(); L.execute(ONE + 'local keep = GearSnapshotBags; BAGS = keep'); L.execute(lua_src); L.execute('GearSnapshotBags = BAGS; loot({ { 11, { A(1), 1 } } })')
    if L.eval('rec(500)') != '1 of 1: 11x2 | 0:  | 120c of 1': fails.append('a /reload between two looks at a corpse (got %s)' % L.eval('rec(500)'))
    return fails


# ---- 1.26: long reads in small steps (board, 24 Dec: one step of 271 ms 5 seconds after login on Jun's save) ----
MAPS = r'''
COMBAT, CALLS, ASKED = false, 0, 0
function InCombatLockdown() return COMBAT end
function GetBuildInfo() return "1.60.1", "71619" end
function CreateVector2D(x, y) return { x = x, y = y } end
C_Map = { GetMapInfo = function(um) CALLS = CALLS + 1; ASKED = um; PROF = PROF + 0.01; if um % 100 == 7 then return { name = "Map " .. um, mapType = um % 400 == 7 and 1 or 3, parentMapID = 1 } end end,
  GetWorldPosFromMapPos = function(um, v) local x, y = um + v.x * 10, um - v.y * 20; return um % 300 == 7 and 0 or 1, { GetXY = function() return x, y end } end }
function login() handler(nil, "PLAYER_ENTERING_WORLD"); local t = timers; timers = {}; for _, fn in ipairs(t) do pcall(fn) end end
function count() local n = 0; for k, v in pairs((GearSnapshotDB or {}).maps or {}) do if type(v) == "string" and k ~= "build" then n = n + 1 end end return n end
'''


def run_steps(src):
    fails = []; L = lupa.LuaRuntime(); L.execute(WOW); L.execute('NAME = "Jun"; LEVEL = 52; GEAR = { [6] = 10001 }'); L.execute(MAPS)
    def check(what, got, want):
        if got != want: fails.append('%s (got %s, want %s)' % (what, got, want))
    get = L.eval
    L.execute(src); L.execute('GearSnapshotDB = { maps = { build = "70000", [7] = "old" } }; login()')
    check('nothing long runs in the step that saves you', get('CALLS'), 0)
    L.execute('most, n = 0, 0; while #frames > 0 and n < 20 do local c, p = CALLS, PROF; runFrame(); most = math.max(most, PROF - p); n = n + 1 end')
    check('a step is never over 8 ms, whatever is read', bool(get('most <= 8')), True)
    check('... and there are many', get('n'), 20)
    check('half read: the old maps stay saved', (get('GearSnapshotDB.maps.build'), get('count()')), ('70000', 1))
    L.execute('COMBAT = true; local c = CALLS; runFrame(); runFrame(); FIGHT = CALLS - c')
    check('a fight: nothing is read', get('FIGHT'), 0)
    L.execute('handler(nil, "PLAYER_ENTERING_WORLD"); COMBAT = false; for i = 1, 6 do runTimers() end')
    # (types 3 and up: 1 in 100, less the 75 of a type below; both corners on one continent)
    check('all of it in the end, each map asked once', (get('GearSnapshotDB.maps.build'), get('count()'), get('CALLS'), get('ASKED')), ('71619', 225, 30000, 30000))
    check('a map as it always was', get('GearSnapshotDB.maps[107]'), 'Map 107|3|1|1|107.0|107.0|117.0|87.0')
    L.execute('local c = CALLS; login(); for i = 1, 3 do runTimers() end; AGAIN = CALLS - c')
    check('the same game build is never read again', get('AGAIN'), 0)
    # the spellbook: 200 slow spells (0.4 ms each), and you put other gear on while it is being read
    L = lupa.LuaRuntime(); L.execute(WOW); L.execute('NAME = "Jun"; LEVEL = 52; GEAR = { [6] = 10001 }'); L.execute(MAPS); get = L.eval
    L.execute('''C_Spell, BONUS, READS = {}, "old", 0
function GetNumSpellTabs() return 1 end
function GetSpellTabInfo() return "Demonology", nil, 0, 200 end
function GetSpellBookItemInfo(i) return "SPELL", 1000 + i end
function GetSpellDescription(id) PROF = PROF + 0.4; READS = READS + 1; return "Causes " .. BONUS .. " damage." end
function GetSpellInfo(id) return "Spell", nil, nil, 1500 end
function GetSpellPowerCost() return { { cost = 10, type = 0 } } end
function tips(w) local n = 0; for k, e in pairs(GearSnapshotDB.tips or {}) do if type(e) == "table" and e.d and e.d:find(w, 1, true) then n = n + 1 end end return n end
function onlyTips(k) most = 0; for i = 1, k do local p = PROF; runFrame(); most = math.max(most, PROF - p) end end''')
    L.execute(src); L.execute('GearSnapshotDB = { maps = { build = "71619" } }; login(); for i = 1, 3 do if #frames == 0 then local t = timers; timers = {}; for _, fn in ipairs(t) do pcall(fn) end end end onlyTips(8)')
    check('the spellbook too: never over 8 ms a step', bool(get('most <= 8')), True)
    check('... and it is still at it, nothing half read saved', (bool(get('READS > 5 and READS < 190')), get('tips("Causes")')), (True, 0))
    L.execute('BONUS = "new"; GEAR[6] = 10002; handler(nil, "PLAYER_EQUIPMENT_CHANGED"); local t = timers; timers = {}; for _, fn in ipairs(t) do pcall(fn) end; READS = 0; for i = 1, 6 do runTimers() end')
    check('other gear halfway: all 200 with the new numbers', (get('tips("new")'), get('tips("old")')), (200, 0))
    check('... read once: the old read stopped', get('READS'), 200)
    return fails


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, 'public', 'downloads', 'GearSnapshot.zip')
    z = zipfile.ZipFile(path)
    lua = next(n for n in z.namelist() if n.endswith('GearSnapshot.lua'))
    toc = next((n for n in z.namelist() if n.endswith('GearSnapshot.toc')), None)
    ver = '?'
    if toc:
        for line in io.TextIOWrapper(z.open(toc), encoding='utf-8', errors='replace'):
            if line.startswith('## Version:'): ver = line.split(':', 1)[1].strip()
    src = z.read(lua).decode('utf-8', errors='replace')
    fails = run(src, ver)
    if tuple(int(x) for x in ver.split('.') if x.isdigit()) >= (1, 21): fails += run_empty(src)
    if tuple(int(x) for x in ver.split('.') if x.isdigit()) >= (1, 22): fails += run_hands(src)
    if tuple(int(x) for x in ver.split('.') if x.isdigit()) >= (1, 23): fails += run_trainer(src)
    if tuple(int(x) for x in ver.split('.') if x.isdigit()) >= (1, 24): fails += run_loot(src)
    if tuple(int(x) for x in ver.split('.') if x.isdigit()) >= (1, 26): fails += run_steps(src)
    if tuple(int(x) for x in ver.split('.') if x.isdigit()) >= (1, 27): fails += run_carry(src)
    if fails:
        print('Gear Snapshot %s release test FAILED (with Forever\'s answers: blank realm name):' % ver)
        for f in fails: print('  - ' + f)
        sys.exit(1)
    print('Gear Snapshot %s: saves new gear with Forever\'s answers and keeps good data on blank saves.' % ver)


if __name__ == '__main__':
    main()
