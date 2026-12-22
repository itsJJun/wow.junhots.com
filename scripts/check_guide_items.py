"""Junhots Guide: the quest item buttons (and every line's arrow spot), checked for every quest item on every route (Jun, 2 Dec: no Pellet Gun
button; then other zones' items instead).

Runs the addon's own Use.lua (from the website's download, public/downloads/JunhotsGuide.zip) in Lua 5.1 with the
game's functions faked, and for every quest item the addon knows (ns.QI, from the game's files) and every route
quest it belongs to:
  - in that quest's zone, with the quest in your log, the item shows (and comes first on the quest's own line);
  - the item of a quest done in another zone, and a quest item tied to no quest here, don't show;
  - even when the game names no item and gives no quest text (Forever's log often doesn't).
Also checks that the download's ns.QI holds every link of scripts/data/guide-quest-items.json for the route's quests,
and (where the game's files are, /mnt/project-files/own-items or GUIDE_ITEMS_SRC) that the file is up to date: made
again from the game's files it must come out the same, so no quest item to use or open is ever left out (Jun, 6 Dec:
no button for A Small Pack on It's a Secret to Everybody; it opens, it has no "Use:").
  pip install lupa; python3 scripts/check_guide_items.py
"""
import io, json, os, sys, zipfile
import lupa.lua51 as lupa

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZIP = os.environ.get('GUIDE_ZIP') or os.path.join(REPO, 'public/downloads/JunhotsGuide.zip')
QI_JSON = os.path.join(REPO, 'scripts/data/guide-quest-items.json')

MOCK = r'''
local function stub() return setmetatable({}, { __index = function() return function() end end }) end
CreateFrame = function() return stub() end
UIParent = stub()
C_Timer = { After = function() end }
GetTime = function() return 1000 end
InCombatLockdown = function() return false end
JunhotsGuideDB, JunhotsGuideCharDB = {}, {}
BAGS, LOG, ZONE, NAMES = {}, {}, "", {}
C_Container = {
	GetContainerNumSlots = function(bag) return bag == 0 and #BAGS or 0 end,
	GetContainerItemID = function(bag, slot) return bag == 0 and BAGS[slot] or nil end,
}
GetItemInfoInstant = function(id) return id, "", "", "", 134400, 12, 0 end   -- every bag item: a quest item (class 12)
OPEN = {}
GetItemSpell = function(id) if OPEN[id] then return nil end return "Use" end   -- with a Use: (an item that opens has none)
C_Item = { GetItemNameByID = function(id) return NAMES[id] end }
GetNumQuestLogEntries = function() return #LOG end
GetQuestLogTitle = function(i) local q = LOG[i]; if type(q) == "string" then return q, 1, nil, true end   -- (a zone header)
	return "Quest " .. q, 1, nil, false, false, nil, nil, q end
GetQuestLogSpecialItemInfo = function() return nil end   -- (Forever's log often names no item)
GetQuestLogQuestText = function() return "", "" end      -- (nor any text)
SelectQuestLogEntry = function() end
GetQuestLogSelection = function() return 0 end
GetRealZoneText = function() return ZONE end
'''


def main():
    z = zipfile.ZipFile(ZIP)
    files = {n.split('/', 1)[1]: z.read(n).decode('utf-8') for n in z.namelist() if n.endswith('.lua')}
    L = lupa.LuaRuntime(unpack_returned_tuples=True)
    L.execute(MOCK)
    ns = L.eval('{ state = { log = {}, steps = {} }, MEDIA = {}, IsDone = function() return false end, MyZone = function() return GetRealZoneText() end }')   # (MyZone: Core.lua, 0.3.160; on an English game the zone's own name)
    load = L.eval('function(src, name, ns) local f = assert(loadstring(src, name)); f("JunhotsGuide", ns) end')
    # (0.3.138: the data tables are packed, Pack.lua reads them; older downloads had Data_Lines_N.lua, plain)
    for n in ['Pack.lua'] + sorted(f for f in files if f != 'Pack.lua'):
        if n in files and (n.startswith('Data_Lines') or n in ('Pack.lua', 'Data_Names.lua')): load(files[n], n, ns)
    if 'Pack.lua' in files: L.eval('function(ns) ns.PackAll(ns.LINES) end')(ns)
    load(files['Use.lua'], 'Use.lua', ns)
    G = L.globals()
    S = ns.state
    # the route's quest lines -> S.steps (as Core.lua decodes them) and each quest's zones (its "do" lines; else any line)
    steps, dz, anyz = [], {}, {}
    LN = ns.LINES
    for i in range(1, L.eval('function(t) local n = 0; for k in pairs(t) do if k > n then n = k end end; return n end')(LN) + 1):
        l = LN[i]
        t, q, zid = l[1], l[2], l[3]
        if q and zid and ns.ZONE[zid]:
            steps.append((t, q, zid))
            (dz if t == 'd' else anyz).setdefault(q, set()).add(ns.ZONE[zid])
    for q, zs in anyz.items(): dz.setdefault(q, zs)
    S.steps = L.table_from([L.table_from({'t': t, 'q': q, 'z': zid}) for t, q, zid in steps])
    QI = {}
    for k, v in ns.QI.items(): QI[int(k)] = [int(v[i]) for i in range(1, len(v) + 1)]
    fails = []

    # 0. the file is what the game's files give today (every quest item to use or open)
    src = os.environ.get('GUIDE_ITEMS_SRC') or '/mnt/project-files/own-items'
    if os.path.exists(os.path.join(src, 'qdb.json')):
        import subprocess, tempfile
        with tempfile.TemporaryDirectory() as td:
            out = os.path.join(td, 'gqi.json')
            subprocess.run([sys.executable, os.path.join(REPO, 'scripts/guide_quest_items.py'), src], check=True,
                           env=dict(os.environ, GQI_OUT=out), stdout=subprocess.DEVNULL)
            if json.load(open(out)) != json.load(open(QI_JSON)):
                fails.append('scripts/data/guide-quest-items.json is out of date: run scripts/guide_quest_items.py, then rebuild')
    else: print('note: game files not here, freshness of guide-quest-items.json not checked')
    # 1. the download has every link the game's files give for the route's quests
    want = json.load(open(QI_JSON))
    G.OPEN = L.table_from({int(i): True for i, v in want.items() if v.get('o')})
    onroute = set(dz)
    for i, v in want.items():
        for q in v['q']:
            if int(q) not in QI.get(int(i), []):   # (every quest: off the route too)
                fails.append('download misses item %s (%s) for quest %s: rebuild with scripts/guide_addon.py' % (i, v['n'], q))

    def shown(bags, log, zone, here=None):
        G.BAGS = L.table_from(bags); G.LOG = L.table_from(log); G.ZONE = zone
        S.log = L.table_from({q: L.table_from({'id': q, 'ready': False}) for q in log if not isinstance(q, str)})
        S.here = L.table_from({'q': here}) if here else None
        S.hereStop = None
        lst = ns.UseList()
        return [int(lst[i].id) for i in range(1, len(lst) + 1)]

    JUNK = 99999901   # a quest item with a Use: that no quest here names
    G.NAMES = L.table_from({JUNK: 'Odd Junk Thing'})
    n = 0
    for item, qs in sorted(QI.items()):
        for q in qs:
            zones = dz.get(q)
            if not zones: continue
            zone = sorted(zones)[0]
            # a decoy: an item whose quests are all done in other zones (not this one)
            decoy = next((i for i, dq in sorted(QI.items()) if i != item and all(dz.get(x) and zone not in dz[x] for x in dq)), None)
            dq = QI[decoy][0] if decoy else None
            log = [q] + ([dq] if dq and dq != q else [])
            bags = [item, JUNK] + ([decoy] if decoy else [])
            got = shown(bags, log, zone)
            n += 1
            if item not in got: fails.append('item %d not shown for quest %d in %s (shown %s)' % (item, q, zone, got))
            if decoy and decoy in got: fails.append('item %d of quest %d (another zone) shown in %s for quest %d' % (decoy, dq, zone, q))
            if JUNK in got: fails.append('an item tied to no quest shown in %s (quest %d)' % (zone, q))
            got = shown(bags, log, zone, here=q)
            if not got or got[0] != item: fails.append('item %d not first on its own line (quest %d, %s): %s' % (item, q, zone, got))
            # out of its zone (somewhere no quest of the log is done): nothing shows
            got = shown(bags, log, 'Nowhere Zone')
            if got: fails.append('items %s shown in a zone none of their quests is in (quest %d)' % (got, q))
    # Jun's case (6 Dec): It's a Secret to Everybody (3845) in Un'Goro Crater, A Small Pack (11107) opens, no Use:
    if 3845 in dz and shown([11107, JUNK], [3845], "Un'Goro Crater") != [11107]:
        fails.append("A Small Pack not shown for It's a Secret to Everybody in Un'Goro Crater")
    # a quest off the route that hands you a pack to open (reviewer 0.3.95): Tazan's Satchel (7209) for quest 1858,
    # found by the quest log's zone header
    if 1858 in dz: fails.append('quest 1858 is on a route now: pick another off-route case')
    elif shown([7209, JUNK], ['Durotar', 1858], 'Durotar') != [7209]:
        fails.append("Tazan's Satchel (opens) not shown for off-route quest 1858 under its zone header")
    # Jun's case, by name: Gettin' Buzzed (91608) in Azshara, its Pellet Gun (238501)
    if 91608 in dz and shown([238501, JUNK], [91608], 'Azshara') != [238501]:
        fails.append("Pellet Gun not shown for Gettin' Buzzed in Azshara")
    # every line with a spot on its zone's map has a world spot for the arrow (Jun, 2 Dec: no arrow to Overmaster Pyron
    # in Blackrock Mountain). Zones the route has no world spot for at all wait for the route data (listed, not failed).
    OFF_MAP = {16593: 'Zephras Isle', 616: 'Mount Hyjal'}
    nos = {}
    for i in range(1, len(LN) + 1):
        l = LN[i]
        if l[1] != 's' and l[4] is not None and l[7] is None: nos.setdefault(int(l[3]), []).append(i)
    for zid, ids in sorted(nos.items()):
        if zid in OFF_MAP: print('note: %d lines in %s have no world spot yet (route data)' % (len(ids), OFF_MAP[zid]))
        else: fails.append('%d lines in zone %d (%s) have no world spot: no arrow (lines %s)' % (len(ids), zid, ns.ZONE[zid] or '?', ids[:5]))
    for f in fails[:40]: print('FAIL ' + f)
    print('%d item/quest cases, %d problems' % (n, len(fails)))
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
