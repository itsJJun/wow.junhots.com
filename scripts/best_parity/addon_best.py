"""jj Gear's Best gear list for every case scripts/check_best_parity.py asks for: ns.ShownRow as the Best gear window
shows it, with each pick's score (ns.Score) and the way the list names (ns.SourceRow), run in Lua 5.1 (lupa) on the
addon's own files with the game mocked. The character is the one site_best.cjs gives the website: the class asked for,
a race of that side the class can be (RACE, the same table), no professions, wearing nothing, nothing hidden.
  python3 addon_best.py <JunhotsGear dir> <cases.json> <out.json>
  cases.json: [[CLASS, spec, side 1|2, level, src[, professions]], ...]   (src: the site's From chips, db.js BSRC bits;
  professions: "Engineering=120,Tailoring=300", none if left out)"""
import lupa.lua51 as lupa, sys, json, collections
SRC = sys.argv[1].rstrip('/') + '/'
CASES = json.load(open(sys.argv[2]))
OUT = sys.argv[3]
RACE = {'WARRIOR': [1, 2], 'PALADIN': [1, 5], 'HUNTER': [3, 2], 'ROGUE': [1, 2], 'PRIEST': [1, 5], 'SHAMAN': [3, 2], 'MAGE': [7, 8], 'WARLOCK': [1, 2], 'DRUID': [4, 6]}
LINE = {'Engineering': 202, 'Blacksmithing': 164, 'Leatherworking': 165, 'Tailoring': 197, 'Alchemy': 171, 'Enchanting': 333}
CID = {'WARRIOR': 1, 'PALADIN': 2, 'HUNTER': 3, 'ROGUE': 4, 'PRIEST': 5, 'SHAMAN': 7, 'MAGE': 8, 'WARLOCK': 9, 'DRUID': 11}
out = {}
BY = collections.defaultdict(list)
for c in CASES: BY[(c[0], c[2])].append(c)
for (cls, side), cases in sorted(BY.items()):
    cid = CID[cls]
    if True:
        L = lupa.LuaRuntime(unpack_returned_tuples=True)
        L.execute(r'''
wipe = function(t) for k in pairs(t) do t[k] = nil end end
print = function() end
EVENTS = {}
CreateFrame = function() return { RegisterEvent = function(self, e) EVENTS[e] = EVENTS[e] or {}; table.insert(EVENTS[e], self) end, SetScript = function(self, k, f) self[k] = f end, UnregisterEvent = function() end } end
function fire(e, ...) for _, f in ipairs(EVENTS[e] or {}) do if f.OnEvent then f.OnEvent(f, e, ...) end end end
C_Timer = { After = function() end }
UnitClass = function() return "X", CLS, CID end
UnitRace = function() return "X", "X", RACEID end
UnitLevel = function() return 30 end
UnitFactionGroup = function() return FACTION end
GetNumTalentTabs = function() return 3 end
GetNumTalents = function() return 0 end
GetTalentInfo = function() return nil end
GetInventoryItemLink = function() return nil end
GetInventoryItemID = function() return nil end
C_Container = { GetContainerNumSlots = function() return 0 end, GetContainerItemID = function() end, GetContainerItemLink = function() end }
InCombatLockdown = function() return false end
GetFactionInfoByID = function() end
C_QuestLog = { IsQuestFlaggedCompleted = function() return false end }
C_Item = { GetItemInfo = function() return nil end, GetItemCount = function() return 0 end }
JunhotsKit = { C = { gold = { 1, 0.82, 0 } }, TipLine = function() end }
SlashCmdList = {}
Enum = { TooltipDataType = { Item = 0 } }
TooltipDataProcessor = { AddTooltipPostCall = function() end }
''')
        L.globals().CLS, L.globals().CID = cls, cid
        L.globals().FACTION = 'Alliance' if side == 1 else 'Horde'
        L.globals().RACEID = RACE[cls][side - 1]
        ns = L.table()
        load = L.eval('function(src, ns) local f = assert(loadstring(src)); f("JunhotsGear", ns) end')
        L.execute(open(SRC + 'Data.lua').read())
        L.execute(open(SRC + 'Sets.lua').read())
        for f in ['Score.lua', 'Gear.lua']: load(open(SRC + f).read(), ns)
        L.execute(open(SRC + 'BestData.lua').read())
        load(open(SRC + 'Best.lua').read(), ns)
        load(open(SRC + 'WishLists.lua').read(), ns)
        L.execute('fire("PLAYER_LOGIN")')
        setf = L.eval('function(ns, m) local B = { q = 1, d = 2, c = 4, b = 8, v = 16, r = 32 }; for k, b in pairs(B) do ns.SetFilter(k, math.floor(m / b) % 2 == 1) end; ns.SetFilter("p", false) end')
        run = L.eval(r'''function(ns, spec, Lv)
  local P = ns.P
  P.race = RACEID; P.spec = spec; P.level = Lv; ns.ResetWeights()
  local key = P.cls .. ":" .. spec .. ":" .. (P.faction == "Alliance" and 1 or 2)
  local row = ns.ShownRow(Lv, key)
  local slots = ns.BestSlots()
  local out = {}
  if not row then return nil end
  for i, id in ipairs(row) do
    local x = id ~= 0 and ns.Item(id)
    local r = id ~= 0 and ns.SourceRow(id, Lv)
    out[i] = { slot = slots[i], id = id, sc = x and ns.Score(x, Lv, slots[i] == "offhand" and "off" or "main") or 0,
      kind = r and r[1] or "", a = r and r[2] or "", b = r and (type(r[3]) == "number" and (JunhotsGearBest.Z and JunhotsGearBest.Z[r[3]]) or r[3]) or "", lo = r and r[7] or 0 }
  end
  return out
end''')
        setp = L.eval('function(t) SKILLS = t; C_SkillInfo = { GetSkillLineInfoByID = function(l) local r = SKILLS[l]; if r then return { rank = r, maxRank = 300 } end return { maxRank = 0 } end } end')
        for c in cases:
            spec, Lv, m = c[1], c[3], c[4]
            prof = dict(p.split('=') for p in (c[5] if len(c) > 5 else '').split(',') if p)
            setp(L.table_from({LINE[n]: int(r) for n, r in prof.items()}))
            setf(ns, m)
            r = run(ns, spec, Lv)
            out[':'.join(map(str, c))] = None if r is None else [dict(r[i]) for i in range(1, len(r) + 1)]
json.dump(out, open(OUT, 'w'))
