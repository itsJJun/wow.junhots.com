#!/usr/bin/env python3
"""The website and jj Gear give the same upgrade verdict (board, 22 Dec): "is this better than what I wear, and by how
much". For every class and spec at levels 10 to 60 step 5, each wearing a gear set made up for the case (a weapon setup
the class uses, some empty slots, some set pieces), every item of a sample is judged on both sides:
  site:    WSGEAR.compare + WSGEAR.verdict (public/assets/gear-score.js), what the item pages' "Upgrade for you?",
           Dungeons and Gear upgrades use (scripts/verdict_parity/site_verdict.cjs, node)
  jj Gear: ns.Compare and ns.Verdict (Gear.lua), what its tooltips, bag arrows and pages use (Lua 5.1, lupa)
Same verdict (upgrade, about the same, worse, none), same scores (the item's, what you wear, the set bonus it moves),
same "from level N", same Spirit note, the same partner from the bags for a one-hander
or an off-hand item against a two-hander. Fails on any difference and names it. Fix it where it comes from, never here.
Then (--pages) the real pages in Chromium for made-up characters loaded through the site menu: Gear upgrades' "% of best
now" against jj Gear's own (Mine.lua ns.MyGear: what you wear against Best gear's list), every single item Gear upgrades
lists (judged from the level you can get it, as jj Gear's pages do), and an item page's verdict for a sample of items.
  python3 scripts/check_verdict_parity.py [--quick] [--addon DIR] [--before] [--pages]
  --before: also re-run the rules the site used before 22 Dec, one root cause fixed at a time (the board's counts)
  --pages:  also the page check (node + playwright)"""
import gzip, json, math, os, random, re, subprocess, sys, tempfile, zipfile, collections
import lupa.lua51 as lupa
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
PUB = os.path.join(REPO, 'public')
QUICK = '--quick' in sys.argv
BEFORE = '--before' in sys.argv
PAGES = '--pages' in sys.argv
ADDON = os.path.abspath(sys.argv[sys.argv.index('--addon') + 1]) if '--addon' in sys.argv else None
html = open(os.path.join(PUB, 'gear-upgrades', 'index.html'), encoding='utf-8').read()
GEAR = os.path.join(PUB, 'data', re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', html).group(1))
DB = json.loads(gzip.decompress(open(GEAR, 'rb').read()))
CID = {'WARRIOR': 1, 'PALADIN': 2, 'HUNTER': 3, 'ROGUE': 4, 'PRIEST': 5, 'SHAMAN': 7, 'MAGE': 8, 'WARLOCK': 9, 'DRUID': 11}
ALLI = (1, 3, 4, 7)
RACES = {c: [int(r) for r in sorted(DB['startw'], key=int) if str(cid) in DB['startw'][r] and int(r) <= 8] for c, cid in CID.items()}
LEVELS = list(range(10, 61, 5)) if not QUICK else [10, 20, 35, 40, 60]
PER = 200 if QUICK else 700
SLOT_OF = {1: [1], 2: [2], 3: [3], 5: [5], 20: [5], 6: [6], 7: [7], 8: [8], 9: [9], 10: [10], 16: [15], 11: [11, 12], 12: [13, 14], 15: [18], 25: [18], 26: [18], 28: [18]}
WEAR_INV = set(SLOT_OF) | {13, 14, 17, 21, 22, 23}
SHIELD = {1, 2, 7}
DW = {1: 20, 3: 20, 4: 10}
items = [x for x in DB['items'] if x['v'] in WEAR_INV]
by_inv = collections.defaultdict(list)
for x in items: by_inv[x['v']].append(x)
SETS = json.load(open(os.path.join(PUB, 'item', 'data', 'sets.json')))
BYID = {x['i']: x for x in items}

def fits(x, cid, L):   # roughly something this class could have on (worn gear needs no exact rule: it is worn)
    if x.get('cm') and not (x['cm'] >> (cid - 1)) & 1: return False
    if x['c'] == 4 and 1 <= x['s'] <= 4 and x['v'] != 16 and x['s'] > (DB['aprof'].get(str(cid)) or 1): return False
    if x['c'] == 2 and x['s'] not in (DB['wprof'].get(str(cid)) or []): return False
    if x['c'] == 4 and x['s'] == 6 and cid not in SHIELD: return False
    return L - 14 <= x['r'] <= L and x.get('st')

def worn_for(rnd, cls, L):
    cid = CID[cls]; w = {}
    pick = lambda invs: (lambda l: rnd.choice(l)['i'] if l else None)([x for v in invs for x in by_inv[v] if fits(x, cid, L)])
    for v, slots in SLOT_OF.items():
        if v in (20, 25, 26, 28): continue
        for s in slots:
            if rnd.random() < 0.12: continue
            i = pick([v] if v != 15 else [15, 25, 26, 28] if cid in (1, 3, 4) else [28] if cid in (2, 7, 11) else [15, 26])
            if i: w[s] = i
    setups = []
    if any(s in (DB['wprof'].get(str(cid)) or []) for s in (1, 5, 6, 8, 10)): setups.append('two')
    if cid in DW and L >= DW[cid]: setups.append('dual')
    if cid in SHIELD: setups.append('shield')
    if cid not in DW: setups.append('held')
    st = rnd.choice(setups)
    if rnd.random() < 0.1: st = 'none'
    if st == 'two': w[16] = pick([17])
    elif st != 'none':
        w[16] = pick([13, 21])
        w[17] = pick({'dual': [13, 22], 'shield': [14], 'held': [23]}[st])
        if rnd.random() < 0.15: w.pop(17, None)
    if rnd.random() < 0.3:   # some pieces of a set on (a bonus to complete, or to break)
        ok = [s for s in SETS.values() if sum(1 for i in s[1] if i in BYID and BYID[i]['r'] <= L + 5) >= 3 and any(b[1] for b in s[2])]
        if ok:
            s = rnd.choice(ok); n = 0
            for i in s[1]:
                x = BYID.get(i)
                if not x or n >= rnd.choice((2, 3, 4)): continue
                if x.get('cm') and not (x['cm'] >> (cid - 1)) & 1: continue   # (a mage never has a priest's Dungeon Set 2 on: the site says nothing about it, 0.2.76)
                sl = SLOT_OF.get(x['v'], [16] if x['v'] in (13, 17, 21) else [17] if x['v'] in (14, 22, 23) else [])
                if sl: w[sl[0]] = i; n += 1
    return {s: i for s, i in w.items() if i}

def bags_for(rnd, cls, L):   # one-handers and off-hand items in the bags (0.2.59: what a two-hander is held against)
    cid = CID[cls]; pool = [x['i'] for v in (13, 14, 21, 22, 23) for x in by_inv[v] if fits(x, cid, L)]
    n = rnd.choice((0, 1, 2, 3, 5)); out = [rnd.choice(pool) for _ in range(n)] if pool else []
    if out and rnd.random() < 0.3: out.append(out[0])   # two of one item
    return out

def cases():
    out, k = [], 0
    for cls, specs in DB['W'].items():
        for spec in specs:
            for L in LEVELS:
                rnd = random.Random('%s %s %d' % (cls, spec, L))
                r = RACES[cls][k % len(RACES[cls])]; k += 1
                worn = worn_for(rnd, cls, L)
                pool = [x['i'] for x in items if x['r'] <= L + 10]
                pick = sorted(rnd.sample(pool, min(PER, len(pool))))
                bags = bags_for(random.Random('bags %s %s %d' % (cls, spec, L)), cls, L)
                for s in bags + [i for v in (13, 14, 17, 21, 22, 23) for i in rnd.sample([x['i'] for x in by_inv[v] if fits(x, CID[cls], L)][:400], min(25, len([x for x in by_inv[v] if fits(x, CID[cls], L)][:400])))]:
                    if s not in pick: pick.append(s)   # (the hands: what the pair rule is about)
                for s in worn.values():   # what it wears, and what goes with it, are always judged too
                    if s not in pick: pick.append(s)
                for sid, s in SETS.items():
                    if any(i in worn.values() for i in s[1]): pick += [i for i in s[1] if i in BYID and i not in pick]
                out.append({'cls': cls, 'spec': spec, 'level': L, 'race': r, 'faction': 'Alliance' if r in ALLI else 'Horde', 'worn': worn, 'bags': bags, 'items': pick})
    # (two weapons of one set in the bags, Dal'Rend's swords: the pair with its bonus counts, 0.2.71)
    for s in SETS.values():
        hand = [i for i in s[1] if i in BYID and BYID[i]['v'] in (13, 21, 22)]
        if not any(BYID[i]['v'] != 22 for i in hand) or not any(BYID[i]['v'] != 21 for i in hand) or len(hand) < 2 or not any(b[1] and b[0] <= len(hand) for b in s[2]): continue
        for cls, specs in DB['W'].items():
            if CID[cls] not in DW or not all(fits(BYID[i], CID[cls], 60) for i in hand): continue
            for spec in specs:
                for n in range(6):
                    rnd = random.Random('pair %s %s %s %d' % (hand, cls, spec, n))
                    worn = {k: v for k, v in worn_for(rnd, cls, 60).items() if v not in s[1]}
                    if n == 5: worn[16] = hand[0]; worn.pop(17, None)   # (one of them on)
                    bags = bags_for(rnd, cls, 60) + [i for i in hand if i not in worn.values()]
                    r = RACES[cls][n % len(RACES[cls])]
                    out.append({'cls': cls, 'spec': spec, 'level': 60, 'race': r, 'faction': 'Alliance' if r in ALLI else 'Horde', 'worn': worn, 'bags': bags, 'items': sorted(set(bags + list(worn.values())))})
    # (only one of its kind at a time, "Unique-Equipped: Artisan's Tier (1)": the one you wear comes off for another, 0.2.75)
    for g, (name, ids) in json.load(open(os.path.join(HERE, 'data', 'limits.json'))).items():
        for cls, specs in DB['W'].items():
            l = [i for i in ids if i in BYID and fits(BYID[i], CID[cls], 60)]
            if len(l) < 2: continue
            for spec in specs:
                for n in range(4):   # (none on, then one on in two ways, then one on and its neighbour's slot empty)
                    rnd = random.Random('one %s %s %s %d' % (g, cls, spec, n)); w = {k: v for k, v in worn_for(rnd, cls, 60).items() if v not in ids}
                    if n:
                        i = rnd.choice(l); s = SLOT_OF[BYID[i]['v']]; w[rnd.choice(s)] = i
                        if n == 3:
                            for j in l:
                                for k in SLOT_OF[BYID[j]['v']]:
                                    if w.get(k) != i: w.pop(k, None)
                    r = RACES[cls][n % len(RACES[cls])]
                    out.append({'cls': cls, 'spec': spec, 'level': 60, 'race': r, 'faction': 'Alliance' if r in ALLI else 'Horde', 'worn': w, 'bags': [], 'items': sorted(set(l + list(w.values()))), 'one': 1})
    return out

LUA_MOCK = r'''
wipe = function(t) for k in pairs(t) do t[k] = nil end end
print = function() end
EVENTS = {}
CreateFrame = function() return { RegisterEvent = function(self, e) EVENTS[e] = EVENTS[e] or {}; table.insert(EVENTS[e], self) end, SetScript = function(self, k, f) self[k] = f end, UnregisterEvent = function() end, RegisterUnitEvent = function() end } end
function fire(e, ...) for _, f in ipairs(EVENTS[e] or {}) do if f.OnEvent then f.OnEvent(f, e, ...) end end end
C_Timer = { After = function() end }
UnitClass = function() return "X", "WARRIOR", 1 end
UnitRace = function() return "X", "X", 1 end
UnitLevel = function() return 30 end
UnitFactionGroup = function() return "Horde" end
GetNumTalentTabs = function() return 3 end
GetNumTalents = function() return 0 end
GetTalentInfo = function() return nil end
WORN = {}
GetInventoryItemLink = function(u, s) local id = WORN[s]; return id and ("|cffffffff|Hitem:" .. id .. "::::::::|h[x]|h|r") or nil end
GetInventoryItemID = function(u, s) return WORN[s] end
BAG = {}
C_Container = { GetContainerNumSlots = function(b) return b == 0 and #BAG or 0 end, GetContainerItemID = function(b, s) return b == 0 and BAG[s] or nil end,
  GetContainerItemLink = function(b, s) local id = b == 0 and BAG[s]; return id and ("|cffffffff|Hitem:" .. id .. "::::::::|h[x]|h|r") or nil end }
InCombatLockdown = function() return false end
GetFactionInfoByID = function() end
C_QuestLog = { IsQuestFlaggedCompleted = function() return false end }
C_Item = { GetItemInfo = function() return nil end, GetItemCount = function() return 0 end }
JunhotsKit = { C = { gold = { 1, 0.82, 0 } }, TipLine = function() end }
SlashCmdList = {}
Enum = { TooltipDataType = { Item = 0 } }
TooltipDataProcessor = { AddTooltipPostCall = function() end }
'''
RUN = r'''function(ns, cs, NO_MANA)
  local P = ns.P
  P.cls, P.classId, P.spec, P.level, P.race, P.faction = cs.cls, cs.cid, cs.spec, cs.level, cs.race, cs.faction
  ns.ResetWeights()
  wipe(WORN); for s, id in pairs(cs.worn) do WORN[tonumber(s)] = id end
  wipe(BAG); for i = 1, cs.bags and #cs.bags or 0 do BAG[i] = cs.bags[i] end
  fire("BAG_UPDATE_DELAYED")
  local worn = {}; for _, id in pairs(WORN) do worn[id] = true end
  local out = {}
  for i = 1, #cs.items do
    local id = cs.items[i]
    if worn[id] then out[i] = { "wear" } else
      local x = ns.Item(id)
      local c = x and ns.Compare(x)
      local v = ns.Verdict and ns.Verdict(c) or (function()
        if not c then return nil end
        if c.empty or (c.pct and c.pct >= 1) or (not c.pct and c.new > c.old) then return "up" end
        if not c.pct then return nil end
        return c.pct > -1 and "same" or "down" end)()
      local r = { v or "none" }
      if c then
        r[2], r[3], r[4], r[5], r[6] = c.new, c.old, c.pct or "nil", c.empty and true or false, c.level or 0
        r[7] = (NO_MANA[P.cls] and c.spirit) and true or false
        r[8] = c.set and c.set.score or 0
        r[9] = c.slot
        r[13] = (c.fx or '') .. (c.maybe and ' open' or '')
        r[10], r[11], r[12] = c.with and c.with.x.id or 0, c.alone and true or false, c.other and c.other.x.id or 0
      end
      out[i] = r
    end
  end
  return out
end'''

def addon_env(src, best=False):
    L = lupa.LuaRuntime(unpack_returned_tuples=True)
    L.execute(LUA_MOCK)
    ns = L.table()
    load = L.eval('function(src, ns) local f = assert(loadstring(src)); f("JunhotsGear", ns) end')
    L.execute(open(os.path.join(src, 'Data.lua'), encoding='utf-8').read())
    L.execute(open(os.path.join(src, 'Sets.lua'), encoding='utf-8').read())
    for f in ['Score.lua', 'Gear.lua']: load(open(os.path.join(src, f), encoding='utf-8').read(), ns)
    if best:
        L.execute(open(os.path.join(src, 'BestData.lua'), encoding='utf-8').read())
        for f in ['Best.lua', 'WishLists.lua', 'Mine.lua']: load(open(os.path.join(src, f), encoding='utf-8').read(), ns)
    L.execute('fire("PLAYER_LOGIN")')
    if not ns.Verdict:
        print('FAIL jj Gear in %s has no ns.Verdict, the shared upgrade rule (0.2.55 and later)' % src); sys.exit(1)
    return L, ns

def addon_rows(src, CS):
    L, ns = addon_env(src, True)
    run = L.eval(RUN)
    nm = L.table_from({'WARRIOR': True, 'ROGUE': True})
    res = []
    for cs in CS:
        t = dict(cs); t['cid'] = CID[cs['cls']]
        t['worn'] = L.table_from({int(s): i for s, i in cs['worn'].items()})
        t['items'] = L.table_from(cs['items'])
        t['bags'] = L.table_from(cs.get('bags') or [])
        got = run(ns, L.table_from(t), nm)
        rows = []
        for i in range(1, len(cs['items']) + 1):
            r = got[i]; rows.append([r[j] for j in range(1, len(r) + 1)])
        res.append(rows)
    return res

def near(a, b): return abs(a - b) <= 1e-6 * max(1, abs(a), abs(b))

PAGE_RUN = r'''function(ns, cs, rows, items)
  local P = ns.P
  P.cls, P.classId, P.spec, P.level, P.race, P.faction = cs.cls, cs.cid, cs.spec, cs.level, cs.race, cs.faction
  ns.ResetWeights(); if ns.Bump then ns.Bump() end
  wipe(WORN); for s, id in pairs(cs.worn) do WORN[tonumber(s)] = id end
  wipe(BAG); for i = 1, cs.bags and #cs.bags or 0 do BAG[i] = cs.bags[i] end
  fire("BAG_UPDATE_DELAYED")
  local _, all, lv = ns.MyGear()
  local gu = {}
  for i = 1, #rows do
    local x = ns.Item(rows[i][1]); local c = x and ns.Compare(x, rows[i][2])
    gu[i] = { ns.Verdict(c) or "none", c and c.new or 0, c and c.old or 0 }
  end
  local worn = {}; for _, id in pairs(WORN) do worn[id] = true end
  local it = {}
  for i = 1, #items do
    local id = items[i]
    if worn[id] then it[i] = { "wear" } else
      local x = ns.Item(id); local c = x and ns.Compare(x)
      local sc = x and ns.SetCompare(x)   -- (a piece of a set the list takes whole: "With 2 more of Rotmender's Raiment: +18%")
      it[i] = { ns.Verdict(c) or "none", c and c.new or 0, c and c.old or 0, c and c.level or 0, sc and sc.step.more or 0, sc and (sc.pct or -1) or 0, sc and sc.new - sc.old or 0 }
    end
  end
  return all or "nil", lv, gu, it
end'''

# (bags, 0.2.74: more slots than the smallest one you carry; 0 = a free bag slot; 21340 a soul bag, 2101 a quiver, 11742 one you can have only once)
CARRY = [[14046, 4240, 4240, 2101], [14046, 0, 4240, 4240], [21340, 21340, 21340, 21340], [11742, 14046, 14046, 14046], [4238, 4245, 804, 1470], [14156, 14156, 14156, 14156]]
BAGIDS = [4238, 4240, 4245, 804, 1470, 14046, 11742, 14155, 14156, 2101, 21340, 22250]
def bag_words(L, src, cs):
    if 'L' not in bag_words.__dict__:
        for f in ('DungeonData.lua', 'LootData.lua'): L.execute(open(os.path.join(src, f), encoding='utf-8').read())
        code = open(os.path.join(src, 'Loot.lua'), encoding='utf-8').read(); a = code.index('local function bagInv'); b = code.index('\nend\n', code.index('function ns.BagWords')) + 5
        bag_words.L = L.eval('function(src) local ns = {}; assert(loadstring("local ns = ...\\n" .. src))(ns); return ns end')(code[a:b])
    f = L.eval('''function(ns, carry, id) C_Container = C_Container or {}; C_Container.ContainerIDToInventoryID = function(b) return 30 + b end
      local a, b = GetInventoryItemLink, GetInventoryItemID; GetInventoryItemLink = function(_, s) local i = carry[s - 30]; return i ~= 0 and "item:" .. i or nil end; GetInventoryItemID = nil
      local g = ns.BagState(id); GetInventoryItemLink, GetInventoryItemID = a, b; return g and ns.BagWords(g) or "" end''')
    return [f(bag_words.L, L.table_from(cs['carry']), i) for i in cs['bagItems']]

def page_cases():
    pick = [('WARLOCK', 'demonology', 40), ('WARRIOR', 'fury', 35), ('PALADIN', 'holy', 50), ('HUNTER', 'marksmanship', 25), ('ROGUE', 'combat', 60),
            ('DRUID', 'restoration', 30), ('MAGE', 'frost', 18), ('SHAMAN', 'enhancement', 45), ('PRIEST', 'shadow', 55), ('WARRIOR', 'protection', 60)]
    if QUICK: pick = pick[:4] + pick[6:7]   # (the mage wears a pick kept only because they have it)
    pick.append(('ROGUE', 'combat', 60, {'16': 2244, '17': 15806}, [12940, 12939]))   # (both Dal'Rend swords in the bags: 0.2.71)
    pick.append(('HUNTER', 'marksmanship', 25, {'5': 2041, '7': 3022, '8': 1121, '10': 1978, '16': 1155, '18': 3021}, []))   # (Gloves of the Fang: worse alone, better with two more of its set)
    out = []
    for n, (cls, spec, L, *pair) in enumerate(pick):
        if spec not in DB['W'][cls]: continue
        rnd = random.Random('pages %s %s %d' % (cls, spec, L))
        r = RACES[cls][n % len(RACES[cls])]
        worn = worn_for(rnd, cls, L)
        pool = [x['i'] for x in items if x['r'] <= L + 5]
        its = sorted(rnd.sample(pool, min(60 if QUICK else 150, len(pool))))
        its += sorted({i for s in SETS.values() if any(b[1] for b in s[2]) for i in s[1] if i in BYID and BYID[i]['r'] <= L and fits(BYID[i], CID[cls], BYID[i]['r'])} - set(its))   # (the sets a list can take whole)
        if pair:
            worn = worn if pair[1] else {}; worn.update({int(k): v for k, v in pair[0].items()}); its = pair[1] + [i for i in its if i not in pair[1]]
        out.append({'n': n, 'cls': cls, 'spec': spec, 'level': L, 'race': r, 'faction': 'Alliance' if r in ALLI else 'Horde', 'worn': {str(k): v for k, v in worn.items()}, 'items': its})
        out[-1].update({'carry': CARRY[n % len(CARRY)], 'bagItems': BAGIDS})
        if pair and pair[1]: out[-1].update({'bags': pair[1], 'pair': pair[1]})
    return out

def check_pages(src):
    CS = page_cases()
    with tempfile.TemporaryDirectory() as tmp:
        open(os.path.join(tmp, 'cases.json'), 'w').write(json.dumps(CS))
        r = subprocess.run(['node', os.path.join(HERE, 'verdict_parity', 'site_pages.cjs'), os.path.join(tmp, 'cases.json'), os.path.join(tmp, 'out.json')])
        if r.returncode: return ['pages: the page check did not run']
        site = json.load(open(os.path.join(tmp, 'out.json')))
    L, ns = addon_env(src, best=True)
    run = L.eval(PAGE_RUN)
    bad, n_gu, n_it, n_kept, n_panel, n_got, n_pair, n_set, n_dun, n_bag = [], 0, 0, 0, {'same': 0, 'down': 0, 'unsure': 0}, 0, 0, 0, 0, 0
    ITEMS = {x['i']: x['n'] for x in items}
    run_score = L.eval('function(ns, cs, id) return ns.Score(ns.Item(id), cs.level) end')
    if len(site) != len(CS): return ['pages: %d characters asked, %d came back' % (len(CS), len(site))]
    n_miss = 0
    for cs, s in zip(CS, site):
        who = '%s %s %d' % (cs['cls'], cs['spec'], cs['level'])
        if s['errs']: bad.append('%s: page errors %s' % (who, s['errs'][:3]))
        if not s['loaded'] or not s['gu'] or not s['item']: bad.append('%s: the file did not load (%s)' % (who, s)); continue
        if s['kept']: n_kept += 1; cs['worn'] = s['worn']   # (the page check wore a pick kept only because you have it)
        t = dict(cs); t['cid'] = CID[cs['cls']]; t['worn'] = L.table_from({int(k): v for k, v in cs['worn'].items()})
        t['bags'] = L.table_from(cs.get('bags') or []); t.pop('pair', None)
        rows = s['gu']['rows']
        allp, lv, gu, it = run(ns, L.table_from(t), L.table_from([L.table_from(r[:2]) for r in rows]), L.table_from(cs['items']))
        allp = None if allp == 'nil' else allp
        sp = s['gu']['pct']
        if (sp is None) != (allp is None) or (sp is not None and not near(sp, allp)): bad.append('%s: %% of best now: site %s (level %s), jj Gear %s (level %s)' % (who, sp, s['gu']['level'], allp, lv))
        elif allp is not None and s['gu']['ring'] != '%d%%' % int(allp + 0.5): bad.append('%s: the ring shows %s, jj Gear %d%%' % (who, s['gu']['ring'], int(allp + 0.5)))
        for i, r in enumerate(rows):
            a = gu[i + 1]; n_gu += 1
            if r[2] != a[1] or not (near(r[3], a[2]) and near(r[4], a[3])):
                bad.append('%s: Gear upgrades item %d from level %d: site %s %.3f/%.3f, jj Gear %s %.3f/%.3f' % (who, r[0], r[1], r[2], r[3], r[4], a[1], a[2], a[3]))
            # what the page lists and ranks by (gainOf): the gain of a jj Gear upgrade, else nothing
            want = a[2] - a[3] if a[1] == 'up' else 0
            if not near(r[5], want):
                bad.append('%s: Gear upgrades item %d from level %d lists a gain of %.3f, jj Gear %s %.3f' % (who, r[0], r[1], r[5], a[1], want))
        # "I got this" on a ring takes the weaker ring's place (jj Gear: a new ring replaces the weaker one)
        g = s.get('got')
        if g:
            n_got += 1
            sc = {r: run_score(ns, cs, r) for r in g['r']}
            keep = g['r'][0] if sc[g['r'][0]] > sc[g['r'][1]] else g['r'][1]
            if sorted(g['after']) != sorted([keep, g['got']]):
                bad.append('%s: "I got this" ring %d with rings %s worn: the page wears %s, should be %s' % (who, g['got'], g['r'], g['after'], sorted([keep, g['got']])))
        if s.get('bagSays') and 'BagGain' in open(os.path.join(src, 'Loot.lua'), encoding='utf-8').read():
            for i, mine, his in zip(cs['bagItems'], s['bagSays'], bag_words(L, src, cs)):
                n_bag += bool(his)
                if his != re.sub(r'^\w+: ▲?', '', mine) or mine.startswith('yes: ▲') != bool(re.search('more slot|Fills', his)): bad.append('%s carrying %s: bag %d says %r, jj Gear %r' % (who, cs['carry'], i, mine, his))
        # the panel's words (designer 22 Dec): "About the same as X" with no bracket, its exact gain in the hover;
        # "Worse than X (−24%)" says how much worse, jj Gear's own number (22 Dec: every gain and loss in percent)
        pr = (s.get('panel') or {}).pop('pair', None)
        wh = (s.get('panel') or {}).pop('whole', None)
        if wh:
            st = s['item']['sets'][str(wh['id'])]
            want = r'▲With %d more of %s: (\+\d+%%|big upgrade) over what you wear' % (st[0], re.escape(st[2]))
            if not re.match(r'It goes with .+ \(', wh['rest']) or wh['rest'].count(' and ') + wh['rest'].count(', ') < st[0] - 1: bad.append('%s: item %d, the rest of its set by name: %r' % (who, wh['id'], wh['rest']))
            if len(wh['lines']) != 2 or not re.fullmatch(want, wh['lines'][0]) or 'On its own: ' not in wh['lines'][1] and 'With your' not in wh['lines'][1] or '▲' in wh['lines'][1]:
                bad.append('%s: item %d, a piece of a whole set: %r' % (who, wh['id'], wh['lines']))
        if cs.get('pair'):
            n_pair += 1; want = [ITEMS[i] for i in cs['pair'][1:] + [cs['worn']['16'], cs['worn']['17']]]
            if not pr or not re.search(r'With your %s: ▲?\s*\+\d+%% better than %s and %s' % tuple(re.escape(x) for x in want), pr['text']): bad.append('%s: the pair\'s panel says %r' % (who, pr and pr['text']))
        for v, p in (s.get('panel') or {}).items():
            if not p: bad.append('%s: the item page panel did not show (%s)' % (who, v)); continue
            n_panel[v] += 1
            if v == 'same' and not (p['text'].startswith('About the same as ') and '(' not in p['text'] and
                                    re.search(r': (the same score|(under 1% better does not count|within 1% is about the same) · [+−]\d+\.\d+( \([+−]?\d+\.\d%\))?)$', p['title'])):
                bad.append('%s: item %d, about the same: %r, hover %r' % (who, p['id'], p['text'], p['title']))
            if v == 'same':
                m = re.match(r'Score (\d+\.(\d+)) against (\d+\.(\d+))', p['title'])
                gm = re.search(r' · [+−]\d+\.(\d+)', p['title'])
                if not m or len(m.group(2)) != len(m.group(4)) or (gm and len(gm.group(1)) == 2 and len(m.group(2)) != 2):
                    bad.append('%s: item %d, about the same: the scores in the hover need the gap\'s decimals: %r' % (who, p['id'], p['title']))
            # (an effect no score counts: said, and never better or worse)
            if v == 'unsure' and (not re.search(r'effect (not|is not) counted|effect counted', p['text'], re.I) or re.search(r'worse|better', p['text'], re.I)):
                bad.append('%s: item %d, effect not counted: %r' % (who, p['id'], p['text']))
            if v == 'down':
                k = [n for n, i_ in enumerate(cs['items']) if i_ == p['id']]; a = [x for _, x in sorted(it[k[0] + 1].items())] if k else None
                pct = min(100, math.floor((a[2] - a[1]) / a[2] * 100 + 0.5)) if a and a[2] else None
                got = re.fullmatch(r'\(−(\d+)%\)', p['bracket'])
                if not p['text'].startswith(('Worse than ', 'On its own: worse than ')) or not got or pct is None or abs(int(got.group(1)) - pct) > (0 if abs((a[2] - a[1]) / a[2] * 100 % 1 - 0.5) > 0.01 else 1):
                    bad.append('%s: item %d, worse: %r, jj Gear -%s%%' % (who, p['id'], p['text'], pct))
        for i, id_ in enumerate(cs['items']):
            sv = s['item']['v'].get(str(id_)); a = [v for k, v in sorted(it[i + 1].items())]; n_it += 1
            if sv[0] == 'missing': n_miss += 1; continue   # (not in the item pages' data: counted below)
            if sv[0] != a[0] or (len(sv) > 1 and not (near(sv[1], a[1]) and near(sv[2], a[2]) and (sv[3] or 0) == (a[3] or 0))):
                bad.append('%s: item page %d: site %s, jj Gear %s' % (who, id_, sv, a))
            st = (s['item'].get('sets') or {}).get(str(id_)); n_set += bool(st)   # (the whole set, beside the piece on its own)
            more, pct = a[4:6] if len(a) > 5 else (0, 0)   # (one you wear: nothing)
            du = (s.get('dun') or {}).get(str(id_))
            if more and a[0] != 'up':
                n_dun += 1; lab = '%s as a set' % ('big upgrade' if pct < 0 or math.floor(pct + 0.5) >= 100 else '+%d%%' % math.floor(pct + 0.5))
                if not du or du['lab'] != lab or not near(du['mine'] - du['vsc'], a[6]) or not du['set'].endswith(')'): bad.append('%s: Dungeons, item %d of a whole set: site %s, jj Gear %s, +%.3f' % (who, id_, du, lab, a[6]))
            if (st[0] if st else 0) != more or st and not near(-1 if st[1] is None else st[1], pct):
                bad.append('%s: item page %d with the rest of its set: site %s, jj Gear %s more, %s%%' % (who, id_, st, more, pct))
    if not n_dun: bad.append('pages: no item was an upgrade only with the rest of its set')
    if not n_set: bad.append('pages: no item was a piece of a set the list takes whole')
    if not n_got: bad.append('pages: no character had two rings to check "I got this" on')
    if not n_gu or not n_it: bad.append('pages: nothing compared (%d Gear upgrades items, %d item page verdicts)' % (n_gu, n_it))
    if n_miss > 0.02 * (n_it or 1): bad.append('pages: %d of %d items had no item page data (more than 2%%: did the item files load?)' % (n_miss, n_it))
    if not all(n_panel.values()): bad.append('pages: no item page showed an "about the same", a "worse" and an "effect not counted" verdict (%s)' % n_panel)
    if not n_kept: bad.append('pages: no character wore a list pick that is kept only because you have it (nothing checked jj Gear\'s ShownRow rule)')
    print('verdict pages: %d characters (%d wearing a pick kept only because they have it), %% of best now each, %d Gear upgrades items, %d item page verdicts, %d panels read, %d bag verdicts, %d differ' % (len(CS), n_kept, n_gu, n_it, sum(n_panel.values()), n_bag, len(bad)))
    for b in bad[:12]: print('  ' + b)
    return bad

def page_cuts():
    """Gear upgrades lists an item when jj Gear calls it an upgrade (gainOf > 0), with no cut of its own on top (the old
    page dropped gains up to 0.3, 22 Dec). Only the stop-gap advice (a cheap item to wear until a craft is ready) asks for
    more than half a point. Returns what is wrong."""
    cuts = re.findall(r'(?:const g = gainOf\(\w+\); if \((?:g <= |!\(g > |g > )|gainOf\(\w+\) > )([0-9.]+)', html)
    bad = ['Gear upgrades cuts a gain at %s (jj Gear lists every upgrade: 0, or 0.5 for the stop-gap advice)' % c
           for c in cuts if float(c) not in (0, 0.5)]
    if cuts.count('0') < 6: bad.append('Gear upgrades: %d gain cuts at 0, expected 6 or more (a list lost its "gainOf > 0" line)' % cuts.count('0'))
    return bad

def main():
    pc = page_cuts()
    if pc:
        for b in pc: print('FAIL ' + b)
        sys.exit(1)
    CS = cases()
    with tempfile.TemporaryDirectory() as tmp:
        open(os.path.join(tmp, 'db.json'), 'w').write(json.dumps(DB))
        open(os.path.join(tmp, 'cases.json'), 'w').write(json.dumps({'cases': CS}))
        r = subprocess.run(['node', os.path.join(HERE, 'verdict_parity', 'site_verdict.cjs'), os.path.join(PUB, 'assets', 'gear-score.js'),
                            os.path.join(tmp, 'db.json'), os.path.join(PUB, 'item', 'data', 'sets.json'), os.path.join(tmp, 'cases.json'),
                            os.path.join(tmp, 'out.json')] + (['--before'] if BEFORE else []))
        if r.returncode: print('FAIL the site\'s code did not run'); sys.exit(1)
        site = json.load(open(os.path.join(tmp, 'out.json')))
        if ADDON: src = ADDON
        else:
            keep = tempfile.mkdtemp()
            with zipfile.ZipFile(os.path.join(PUB, 'downloads', 'JunhotsGear.zip')) as z: z.extractall(keep)
            src = os.path.join(keep, 'JunhotsGear')
        sys.path.insert(0, os.path.join(HERE, 'jjgear'))
        import build_sets
        if open(os.path.join(src, 'Sets.lua'), encoding='utf-8').read() != build_sets.lua():
            print('FAIL data: jj Gear\'s Sets.lua is not public/item/data/sets.json (make it with scripts/jjgear/build_sets.py, '
                  'or sets.json from a new Sets.lua)'); sys.exit(1)
        print('data: jj Gear\'s Sets.lua is this checkout\'s sets.json')
        # the items with an effect no score counts: one list (scripts/effect_items.py) on the item pages, in gx.json and in Data.lua
        import effect_items
        fx = json.load(open(os.path.join(HERE, 'data', 'effect_items.json')))
        dl = re.search(r'\nfx = \{(.*?)\},', open(os.path.join(src, 'Data.lua'), encoding='utf-8').read())
        for what, got in (('scripts/data/effect_items.json is not what the item pages say (run scripts/effect_items.py)', effect_items.ids()),
                          ('gx.json has another list (run scripts/best_gear.py)', json.load(open(os.path.join(PUB, 'item', 'data', 'gx.json'))).get('e')),
                          ('jj Gear\'s Data.lua has another list (make it with scripts/jjgear/build_gear.py)', [int(i) for i in re.findall(r'\[(\d+)\]', dl.group(1))] if dl else None)):
            if got != fx: print('FAIL data: effects no score counts: ' + what); sys.exit(1)
        # only one of its kind at a time: the same groups, and no crafted tier piece without its group (24 Dec)
        import best_gear
        one = best_gear.limits(DB); dl = re.search(r'\none = \{(.*?)\},', open(os.path.join(src, 'Data.lua'), encoding='utf-8').read())
        if json.load(open(os.path.join(PUB, 'item', 'data', 'gx.json'))).get('one') != one: print('FAIL data: gx.json has other limits (run scripts/best_gear.py)'); sys.exit(1)
        if {int(i): g for i, g in re.findall(r'\[(\d+)\]=(\d+)', dl.group(1) if dl else '')} != {i: g for g, (n, l) in one.items() for i in l}:
            print("FAIL data: jj Gear's Data.lua has other limits (make it with scripts/jjgear/build_gear.py)"); sys.exit(1)
        # Season of Discovery's rune items are still in the game's files, not in WoW Forever: none in the gear file (Libram of Justice: 23 Dec)
        page = open(os.path.join(PUB, 'gear-upgrades', 'index.html'), encoding='utf-8').read()
        db = json.loads(gzip.decompress(open(os.path.join(PUB, 'data', re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', page).group(1)), 'rb').read()))
        old = effect_items.season() & {x['i'] for x in db['items']}
        if old: print('FAIL data: season items in the gear file (scripts/gear_rows.py with "drop"): %s' % sorted(old)[:8]); sys.exit(1)
        addon = addon_rows(src, CS)
    n, bad, why, opened = 0, 0, collections.Counter(), 0
    pairs = collections.Counter({'with a partner': 0, 'alone': 0, 'a two-hander against a pair half on': 0})   # (one hand against two)
    shown = 0
    stage = [collections.Counter() for _ in range(14)]
    stage_n = [0, 0]
    if not CS or len(site) != len(CS) or len(addon) != len(CS):
        print('FAIL %d characters asked, the site gave %d, jj Gear %d' % (len(CS), len(site), len(addon))); sys.exit(1)
    for cs, srows, arows in zip(CS, site, addon):
        if not (len(cs['items']) == len(srows) == len(arows)):
            print('FAIL %s %s %d: %d items asked, the site judged %d, jj Gear %d' % (cs['cls'], cs['spec'], cs['level'], len(cs['items']), len(srows), len(arows))); sys.exit(1)
        for id_, s, a in zip(cs['items'], srows, arows):
            n += 1
            sv = s[0]; av = a[0]
            diff = []
            if sv != av: diff.append('verdict')
            elif len(a) > 1 and len(s) > 1:
                pa = None if a[3] == 'nil' else a[3]
                if not (near(s[1], a[1]) and near(s[2], a[2])): diff.append('scores')
                if (s[3] is None) != (pa is None) or (pa is not None and not near(s[3], pa)): diff.append('pct')
                if bool(s[4]) != bool(a[4]): diff.append('empty')
                if (s[5] or 0) != (a[5] or 0): diff.append('level')
                if bool(s[6]) != bool(a[6]): diff.append('spirit')
                if not near(s[7], a[7]): diff.append('set')
                if s[8] != a[8]: diff.append('slot')
                if s[9] != a[9] or bool(s[10]) != bool(a[10]) or s[11] != a[11]: diff.append('pair')
                if s[12] != a[12]: diff.append('effect')
                opened += av == 'unsure'
                pairs['with a partner'] += bool(a[9]); pairs['alone'] += bool(a[10]); pairs['a two-hander against a pair half on'] += bool(a[11])
            if diff:
                bad += 1; why.update(diff)
                if shown < 12: shown += 1; print('  differs (%s): %s %s level %d, wears %s, item %d: site %s, jj Gear %s' % (','.join(diff), cs['cls'], cs['spec'], cs['level'], cs['worn'], id_, s[:9] if not BEFORE else s[:9], a))
            if BEFORE and len(s) > 1 and isinstance(s[-1], list) or (BEFORE and s[0] == 'wear'):
                old = s[-1] if s[0] != 'wear' else None
                want = {'up': 'up', 'same': 'not', 'down': 'not', 'unsure': 'not', 'none': 'not' if len(a) > 1 else 'none', 'wear': 'wear'}[av]
                for p in range(2):
                    vals = old[p * 7:(p + 1) * 7] if old else ['wear'] * 7
                    if vals[0] == 'skip': continue
                    stage_n[p] += 1
                    for k in range(7):
                        if vals[k] != want: stage[p * 7 + k]['x'] += 1
    print('verdict parity: %d items judged for %d characters, %d differ%s' % (n, len(CS), bad, (' (' + ', '.join('%s %d' % kv for kv in why.most_common()) + ')') if bad else ''))
    print('  one hand against two: ' + ', '.join('%d %s' % (v, k) for k, v in pairs.items()))
    print('  "effect not counted", no verdict: %d' % opened)
    if not opened: print('FAIL no item was judged "effect not counted"'); bad += 1
    if not all(pairs.values()): print('FAIL a kind of pair was never judged'); bad += 1
    if BEFORE:
        names = ['the old rules', '1 threshold', '2 scoring level', '3 who can use it', '4 weapons', '5 rings and trinkets', '6 set bonuses']
        for p, page in enumerate(['item pages (Upgrade for you?, Dungeons)', 'Gear upgrades (not counting one-handers, listed in pairs)']):
            print('  before, %s: %d verdicts compared' % (page, stage_n[p]))
            prev = None
            for k in range(7):
                c = stage[p * 7 + k]['x']
                print('    %-24s %7d differ%s' % (('with ' if k else '') + names[k] + (' fixed' if k else ''), c, '' if prev is None else '  (%d from this cause)' % (prev - c)))
                prev = c
    if PAGES:
        pb = check_pages(src)
        print('verdict pages: ' + ('FAIL' if pb else 'ok'))
        bad += len(pb)
    print('verdict parity: ' + ('FAIL' if bad else 'ok'))
    sys.exit(1 if bad else 0)

main()
