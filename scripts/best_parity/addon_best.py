"""jj Gear's Best gear list for every case scripts/check_best_parity.py asks for: ns.ShownRow as the Best gear window
shows it, with each pick's score (ns.Score) and the way the list names (ns.SourceRow), run in Lua 5.1 (lupa) on the
addon's own files with the game mocked. The character is the one site_best.cjs gives the website: the class asked for,
a race of that side the class can be (RACE, the same table), no professions, wearing nothing, nothing hidden.
  python3 addon_best.py <JunhotsGear dir> <cases.json> <out.json>
  cases.json: [[CLASS, spec, side 1|2, level, src[, professions]], ...]   (src: the site's From chips, db.js BSRC bits;
  professions: "Engineering=120,Tailoring=300", none if left out; then {inventory slot: item id} worn, at that level: the
  rows as the window shows them, your own item where it beats the pick, ns.Keeps)"""
import lupa.lua51 as lupa, sys, json, collections
SRC = sys.argv[1].rstrip('/') + '/'
CASES = json.load(open(sys.argv[2]))
def flat(t): return {k: list(v.values()) if hasattr(v, 'values') else v for k, v in t.items()}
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
WORN = {}
GetInventoryItemLink = function(_, s) return WORN[s] and "item:" .. WORN[s] or nil end
GetInventoryItemID = function(_, s) return WORN[s] end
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
        run = L.eval(r'''function(ns, spec, Lv, worn)
  local P = ns.P
  WORN = worn or {}
  P.race = RACEID; P.spec = spec; P.level = Lv; ns.ResetWeights()
  if ns.Bump then ns.Bump() end
  local key = P.cls .. ":" .. spec .. ":" .. (P.faction == "Alliance" and 1 or 2)
  local row = ns.ShownRow(Lv, key)
  local slots = ns.BestSlots()
  local out = {}
  if not row then return nil end
  local keeps = worn and ns.Keeps(Lv, row) or {}
  for i, id in ipairs(row) do
    local x = id ~= 0 and ns.Item(id)
    local r = id ~= 0 and ns.SourceRow(id, Lv)
    out[i] = { slot = slots[i], id = id, sc = x and ns.Score(x, Lv, slots[i] == "offhand" and "off" or "main") or 0,
      kind = r and r[1] or "", a = r and r[2] or "", b = r and (type(r[3]) == "number" and (JunhotsGearBest.Z and JunhotsGearBest.Z[r[3]]) or r[3]) or "", lo = r and r[7] or 0 }
    local k = keeps[slots[i]]
    if k then out[i].keep = (k.inv or k.none) and true or nil; out[i].id = k.id or 0; out[i].pick = k.pick end
    if k and not out[i].keep then k, id = nil, k.id; x = ns.Item(id) end   -- (the list's main-hand pick, beside yours in the off hand)
    -- (a pick's number: what it scores against what comes off)
    local c = worn and x and not k and ns.Compare(x)
    for _, w in pairs(worn or {}) do if w == id then c = nil end end
    if c and not c.empty then out[i].up = { c.new, c.old } end
  end
  -- (a set the list takes whole: its pieces stand for what they do together, better than the best single ones by st.over)
  for _, st in ipairs(worn and ns.SetSteps(Lv, row) or {}) do for i, k in ipairs(slots) do
    if st.ids[k] and (st.up or st.done) then out[i].step = { st.sid, st.done and 1 or 0, not st.done and st.pct or -1e9, table.concat(st.left, " ") } end end end
  for _, st in ipairs(ns.SetSteps(Lv, row)) do if (st.over or 0) > 0 then for i, k in ipairs(slots) do if st.ids[k] and out[i].id == st.ids[k] then out[i].whole = true end end end end
  -- (what no row can count on: a random roll from your sources, anything better from one switched off: ns.Beside)
  local bs = ns.Beside(Lv, row, worn and keeps or nil)
  for i, k in ipairs(slots) do
    local b = bs[k]
    if b and b.roll then out[i].roll = { b.roll.id, b.roll.x.sfx or "", b.roll.pct or -1e9, b.roll.mate and b.roll.mate.id or 0, b.roll.second and 1 or 0 } end
    if b and b.more then out[i].more = { b.more.id, b.more.x.sfx or "", b.more.pct or -1e9, b.more.mate and b.more.mate.id or 0, b.more.second and 1 or 0 } end
    if b and b.alone then out[i].alone = { b.alone.id, "", b.alone.pct or -1e9, 0, 0 } end   -- (a set's piece better alone, its bonus counted once: ns.SetAlone)
    if b and b.all then out[i].all = { b.all.ids[1], table.concat(b.all.ids, " "), b.all.pct, 0, 0 } end   -- (the picks for all your set's rows together: ns.SetOut)
  end
  -- (the check behind the words: no slot says best while something you can get beats it. Every item there is, one by one,
  --  its best roll too, against what the row shows: what beats a row with nothing beside it is named)
  if worn then
    local INVK = { [1] = "head", [2] = "neck", [3] = "shoulder", [16] = "back", [5] = "chest", [20] = "chest", [9] = "wrist", [10] = "hands", [6] = "waist",
      [7] = "legs", [8] = "feet", [15] = "ranged", [25] = "ranged", [26] = "ranged", [28] = "ranged", [17] = "mainhand", [13] = "mainhand", [21] = "mainhand", [22] = "offhand", [14] = "offhand", [23] = "offhand" }
    -- (the two hands count together: a weapon beats the rows when the hands it makes beat the hands they make)
    local function hs(k, hand) local id; for i, s in ipairs(slots) do if s == k then id = out[i].id end end; local x = id and id ~= 0 and ns.Item(id); return x and ns.Score(x, Lv, hand) or 0, x end
    local m0, mx = hs("mainhand", "main"); local o0 = hs("offhand", "off")
    if mx and mx.v == 17 then o0 = 0 end
    local dual = ns.TwoWeapons(Lv)
    local function beats(x, k)
      if k ~= "mainhand" and k ~= "offhand" then return nil end
      local s
      if x.v == 17 then s = ns.Score(x, Lv, "main")
      elseif k == "offhand" then s = mx and mx.v ~= 17 and m0 + ns.Score(x, Lv, "off") or 0
      else s = ns.Score(x, Lv, "main") + (mx and mx.v == 17 and 0 or o0); if dual and x.v == 13 and mx and mx.v ~= 17 then s = math.max(s, m0 + ns.Score(x, Lv, "off")) end end
      return s * 0.99 > m0 + o0
    end
    -- (better alone, and its row says so: no better one goes unsaid)
    local function said(e, new) return e.alone and ns.Compare(ns.Item(e.alone[1])).new >= new - 1e-6 end
    -- (a piece the others of its set make better: the rows as they stand, bonus and all, do no less than with this one in its
    -- place. Legguards of Heroism, the sixth of its set, beside Legguards of Glory: 26 Dec)
    local function held(e, id)
      if e.id == 0 or not ns.SetOf(e.id) then return false end
      local function all(other)
        local h, t = {}, 0
        for i, k in ipairs(slots) do
          local v = out[i] == e and other or out[i].id
          if v ~= 0 and k ~= "mainhand" and k ~= "offhand" then h[v] = true; t = t + ns.Score(ns.Item(v), Lv) end
        end
        return t + ns.SetWorth(h, Lv)
      end
      return all() >= all(id)
    end
    local at, bad = {}, {}
    local kinds = not ns.Setup(Lv) and ns.PairKinds(Lv)
    for i, k in ipairs(slots) do at[k] = i end
    for id in pairs(JunhotsGearBest.S) do
      local x = ns.Item(id)
      local k = x and INVK[x.v]
      local e = k and out[at[k]]
      local o = JunhotsGearBest.O and JunhotsGearBest.O[id]
      if k == "offhand" and kinds and not kinds[x.v] then e = nil end   -- (a shield is no choice for a spec that holds two weapons)
      -- (a weapon that stands in the other hand's row already is no better one left out; which hand does more: "hands" below)
      local there = e and (k == "mainhand" and out[at.offhand] and out[at.offhand].id == id or k == "offhand" and out[at.mainhand] and out[at.mainhand].id == id)
      -- (only one of its kind at a time, an Artisan's Tier piece, and another row has it: no better one left out)
      local g = e and ns.OneOf and ns.OneOf(id)
      if g then for i, k2 in ipairs(slots) do if k2 ~= k and out[i].id ~= 0 and ns.OneOf(out[i].id) == g then there = true end end end
      if e and not there and e.id ~= 0 and e.id ~= id and (not o or o == "roll") and (x.r or 0) <= Lv and ns.EquipOK(x, Lv) and ns.SourceRow(id, Lv, "np") then
        local sure = not o and ns.SourceRow(id, Lv) and true or false   -- (one to count on must be the row itself)
        local r = o and ns.Rolls(x, Lv)
        if r then local v = {}; for f, val in pairs(x) do v[f] = val end; v.st = {}; for f, val in pairs(x.st) do v.st[f] = val end
          for f, val in pairs(r[1] and r[1].sfx.st or {}) do v.st[f] = (v.st[f] or 0) + val end
          if r[1] and r[1].sfx.caster and x.cdps then v.dps = x.cdps end
          x = v end
        local c = ns.Compare(x)
        local own = false
        for _, w in pairs(worn) do if w == e.id then own = true end end
        local hb = beats(x, k)
        local y = not own and hb == nil and ns.Compare(ns.Item(e.id))
        local base = own and 0 or y and not y.empty and y.pct or nil
        local better = hb
        if hb == nil then better = base and ns.IsUpPct((c and c.pct or 0) - base) end
        -- (one to count on: better than the row's own item by the page's 1%, as ns.SetAlone asks. Sorcerer's Bindings did 0.8% more than
        -- the wrist beside it, but 1.2 points more of the wrist you wear: 26 Dec)
        if hb == nil and better and sure and y and not y.empty and c then better = c.new * 0.99 > y.new end
        if hb and k == "mainhand" and out[at.offhand] and (out[at.offhand].roll or out[at.offhand].more) then e = { id = e.id, roll = e.roll, more = e.more or out[at.offhand].more } end   -- (said in the other hand's row)
        if c and not c.empty and c.pct and ns.IsUpPct(c.pct) and better and (sure or not (e.roll or e.more)) and not e.whole and not said(e, c.new) and not held(e, id) then bad[#bad + 1] = { k, e.id, base or 0, id, c.pct } end
      end
    end
    -- (the two hands together: every one-hander with every off hand, best rolls too, the bonus of a set they complete)
    local pk, hand = ns.PairKinds(Lv), { m = {}, o = {} }
    if pk and mx then
      local wo = worn[17] and ns.Item(worn[17]); local two = dual or wo and wo.c == 2
      for id in pairs(JunhotsGearBest.S) do
        local x, o = ns.Item(id), JunhotsGearBest.O and JunhotsGearBest.O[id]
        if x and x.c and (x.v == 13 or x.v == 21 or x.v == 22 or x.v == 14 or x.v == 23) and (not o or o == "roll") and (x.r or 0) <= Lv and ns.EquipOK(x, Lv) and ns.SourceRow(id, Lv, "np") then
          if o then x = ns.BestRoll(x, Lv) end
          if x then
            if x.v == 13 or x.v == 21 then table.insert(hand.m, { id, ns.Score(x, Lv, "main") }) end
            if pk[x.v] and (x.c ~= 2 or two) then table.insert(hand.o, { id, ns.Score(x, Lv, "off") }) end
          end
        end
      end
      local by = function(a, b) if a[2] ~= b[2] then return a[2] > b[2] end return a[1] < b[1] end
      table.sort(hand.m, by); table.sort(hand.o, by)
      local b, t = nil, 0
      for i = 1, math.min(6, #hand.m) do for j = 1, math.min(6, #hand.o) do local s = hand.m[i][2] + hand.o[j][2]; if hand.m[i][1] ~= hand.o[j][1] and s > t then b, t = { hand.m[i][1], hand.o[j][1] }, s end end end
      local e, f = out[at.mainhand], out[at.offhand]
      local rest = {}; for s, w in pairs(worn) do if s ~= 16 and s ~= 17 then rest[w] = true end end
      local function set(a, c) local h = {}; for i in pairs(rest) do h[i] = true end; if a and a ~= 0 then h[a] = true end; if c and c ~= 0 then h[c] = true end; return ns.SetWorth(h, Lv) end
      if b and (t + set(b[1], b[2])) * 0.99 > m0 + o0 + set(e.id, f.id) + 1e-6 and not (e.roll or e.more or f.roll or f.more) then bad[#bad + 1] = { "hands", e.id, m0 + o0, b[1], b[2] } end
    end
    -- (a piece of a set you wear one of, its bonus counted)
    for _, id in ipairs(ns.SetMates(Lv)) do
      local x = ns.Item(id); local k = INVK[x.v]; local e, c = k and out[at[k]], ns.Compare(x)
      if e and k ~= "mainhand" and k ~= "offhand" and e.id ~= id and c and (c.empty or ns.IsUp(c)) then
        local own; for _, w in pairs(worn) do if w == e.id then own = true end end
        local y = e.id ~= 0 and (own and { new = c.old } or ns.Compare(ns.Item(e.id))) or { new = 0 }
        if c.new * 0.99 > y.new + 1e-6 and not said(e, c.new) then bad[#bad + 1] = { k, e.id, y.new, id, c.new } end
      end
    end
    for i = 1, math.min(#bad, 3) do out[i].beaten = bad[i] end
  end
  return out
end''')
        setp = L.eval('function(t) SKILLS = t; C_SkillInfo = { GetSkillLineInfoByID = function(l) local r = SKILLS[l]; if r then return { rank = r, maxRank = 300 } end return { maxRank = 0 } end } end')
        for c in cases:
            spec, Lv, m = c[1], c[3], c[4]
            prof = dict(p.split('=') for p in (c[5] if len(c) > 5 else '').split(',') if p)
            setp(L.table_from({LINE[n]: int(r) for n, r in prof.items()}))
            setf(ns, m)
            worn = c[6] if len(c) > 6 else None
            r = run(ns, spec, Lv, L.table_from({int(k): v for k, v in worn.items()}) if worn else None)
            out[':'.join(map(str, c[:6] + (['worn'] if worn else []) + c[7:]))] = None if r is None else [flat(r[i]) for i in range(1, len(r) + 1)]
json.dump(out, open(OUT, 'w'))
