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
setmetatable(_G, {__index = function() return stub end})
timers = {}
C_Timer = { After = function(_, fn) timers[#timers + 1] = fn end,
            NewTimer = function(_, fn) timers[#timers + 1] = fn; return { Cancel = function() end } end,
            NewTicker = function() return { Cancel = function() end } end }
function runTimers() local t = timers; timers = {}; for _, fn in ipairs(t) do pcall(fn) end end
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


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, 'public', 'downloads', 'GearSnapshot.zip')
    z = zipfile.ZipFile(path)
    lua = next(n for n in z.namelist() if n.endswith('GearSnapshot.lua'))
    toc = next((n for n in z.namelist() if n.endswith('GearSnapshot.toc')), None)
    ver = '?'
    if toc:
        for line in io.TextIOWrapper(z.open(toc), encoding='utf-8', errors='replace'):
            if line.startswith('## Version:'): ver = line.split(':', 1)[1].strip()
    fails = run(z.read(lua).decode('utf-8', errors='replace'), ver)
    if fails:
        print('Gear Snapshot %s release test FAILED (with Forever\'s answers: blank realm name):' % ver)
        for f in fails: print('  - ' + f)
        sys.exit(1)
    print('Gear Snapshot %s: saves new gear with Forever\'s answers and keeps good data on blank saves.' % ver)


if __name__ == '__main__':
    main()
