"""Junhots Guide: a plan from the website always pastes into the guide from the same download (Jun, 4 Dec: "This plan
needs the newest Junhots Guide" with the newest one installed).

The page's plan code names the route lines it was made from: a count and a check over each line's kind and quest
(public/assets/guide.js codeOf). When the guide's saved file shows it has the site's route data, the page leaves its
own lines out, so the guide must get the very same check from its own lines. A talk-to line was "g" in the guide and
"n" on the page, so every such plan failed. This runs the download's own Core.lua and Paste.lua (Lua 5.1, game
functions faked) and compares the guide's check with the page's formula on EVERY route.
  pip install lupa; python3 scripts/check_guide_plan.py
"""
import glob, io, json, os, sys, zipfile
import lupa.lua51 as lupa

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZIP = os.environ.get('GUIDE_ZIP') or os.path.join(REPO, 'public/downloads/JunhotsGuide.zip')
ROUTES = os.path.join(REPO, 'public/level-route/data/routes/')
GUIDE_JS = os.path.join(REPO, 'public/assets/guide.js')

# (any game function or frame: a stub that takes any call and any field)
MOCK = r'''
local stubmt = {}
local function stub() return setmetatable({}, stubmt) end
stubmt.__index = function() return stub() end
stubmt.__call = function() return stub() end
setmetatable(_G, { __index = function(_, k) return stub() end })
JunhotsGuideDB, JunhotsGuideCharDB = {}, {}
'''

def main():
    z = zipfile.ZipFile(ZIP)
    names = {n.split('/', 1)[1]: n for n in z.namelist() if '/' in n}
    toc = z.read(names['JunhotsGuide.toc']).decode('utf-8', 'replace').splitlines()
    files = [l.strip().replace('\\', '/') for l in toc if l.strip() and not l.startswith('#')]
    L = lupa.LuaRuntime(unpack_returned_tuples=True)
    L.execute(MOCK)
    ns = L.eval('{}')
    for f in files:
        if f not in ('Paste.lua',) and not f.startswith('Data_') and f not in ('Pack.lua', 'Core.lua', 'Plan.lua', 'Items.lua', 'Vendors.lua'): continue
        chunk = L.eval('function(src, name, ns) local f = assert(loadstring(src, name)); return f("JunhotsGuide", ns) end')
        chunk(z.read(names[f]).decode('utf-8', 'replace'), f, ns)
    # the version the download says it is (window title when the game can't say, the save the website reads) is its
    # toc's and the download note's: it said 0.3.90 from 0.3.90 to 0.3.123 (board 13 Dec)
    import re
    tv = next((l.split(':', 1)[1].strip() for l in toc if l.startswith('## Version:')), None)
    nv = L.eval('function(ns) return ns.VERSION end')(ns)
    jv = json.load(open(ZIP[:-4] + '.json')).get('addon') if os.path.exists(ZIP[:-4] + '.json') else tv
    print('version check: toc %s, Core.lua %s, download note %s' % (tv, nv, jv))
    if not tv or nv != tv or jv != tv: print('FAIL the download\'s versions differ (rebuild: scripts/guide_addon.py)'); return 1
    # the page's kinds, read from guide.js itself (T1), so a new kind there can't slip by
    js = open(GUIDE_JS, encoding='utf-8').read()
    m = re.search(r"var T1 = (\{[^}]*\})", js)
    if not m: print('FAIL guide.js: no T1 kind table'); return 1
    T1 = json.loads(re.sub(r"(\w+):", r'"\1":', m.group(1)).replace("'", '"'))
    bad = 0; n = 0
    for f in sorted(glob.glob(ROUTES + '*.json')):
        rid = os.path.basename(f)[:-5]
        if L.eval('function(ns, id) return ns.ROUTES[id] ~= nil end')(ns, rid) is False: continue
        st = json.load(open(f))['steps']; ck = 0
        for s in st: ck = (ck * 31 + ord(T1.get(s['t'], 'n')) * 7 + (s.get('q') or 0)) % 2147483629
        got = L.eval('function(ns, id) local Ls = ns.RouteLines(id); '
                      # (a guide from before ns.PlanCheck: its check, as Paste.lua had it then)
                      'local pc = ns.PlanCheck or function(A, n) local c = 0; for i = 1, n do c = (c * 31 + A[i][1]:byte() * 7 + (A[i][2] or 0)) % 2147483629 end; return c end; '
                      'return #Ls, pc(Ls, #Ls) end')(ns, rid)
        n += 1
        if (int(got[0]), int(got[1])) != (len(st), ck):
            bad += 1
            if bad <= 5: print('FAIL', rid, 'page', (len(st), ck), 'guide', (int(got[0]), int(got[1])))
    print('plan check: %d routes, %d different' % (n, bad))
    if n == 0: print('FAIL no route checked'); return 1
    # the hearths the page's travel plan skips are the ones this download hides (scripts/guide_hearth_skip.cjs): a
    # change to the page's planner or travel data needs a guide rebuild
    sys.path.insert(0, os.path.join(REPO, 'scripts'))
    import subprocess, tempfile, guide_addon
    Q = json.load(open(os.path.join(REPO, 'public/level-route/data/route-meta.json')))['quests']
    HS, hb = {}, 0
    for f in sorted(glob.glob(ROUTES + '*.json')):
        r = json.load(open(f))
        if L.eval('function(ns, id) return ns.ROUTES[id] ~= nil end')(ns, r['id']) is False: continue
        guide_addon.loot_here(r['steps'], Q)
        HS[r['id']] = dict(steps=r['steps'], race=r['race'], cls=r['cls'], fac=r['fac'])
    with tempfile.TemporaryDirectory() as td:
        fi, fo, fp = os.path.join(td, 'in.json'), os.path.join(td, 'out.json'), os.path.join(td, 'pace.json')
        json.dump(HS, open(fi, 'w'))
        subprocess.run(['node', os.path.join(REPO, 'scripts', 'guide_hearth_skip.cjs'), fi, fo, fp], check=True)
        page = json.load(open(fo)); pace = json.load(open(fp))
    for rid, sk in sorted(page.items()):
        want = ','.join(str(i + 1) for i in sk)
        got = L.eval('function(ns, id) return ns.ROUTES[id].hs or "" end')(ns, rid)
        if got != want:
            hb += 1
            if hb <= 5: print('FAIL', rid, 'hearths the page skips', want or '-', 'guide hides', got or '-', '(rebuild: scripts/guide_addon.py)')
    print('hearth check: %d routes, %d different' % (len(page), hb))
    # the pace side trips are weighed against is the page's own (lvPace, from its travel plan): a change to the page's
    # planner, its travel data or a route needs a guide rebuild
    pb = 0
    for rid, pc in sorted(pace.items()):
        want = ','.join('%d:%d' % (L + 1, round(v * 10000)) for L, v in enumerate(pc) if v > 0)
        got = L.eval('function(ns, id) return ns.PACE and ns.PACE[id] or "" end')(ns, rid)
        if got != want:
            pb += 1
            if pb <= 5: print('FAIL', rid, 'pace: page', want[:60], 'guide', (got or '-')[:60], '(rebuild: scripts/guide_addon.py)')
    print('pace check: %d routes, %d different' % (len(pace), pb))
    return 1 if bad or hb or pb else 0

if __name__ == '__main__':
    sys.exit(main())
