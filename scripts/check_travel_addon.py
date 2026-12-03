# Junhots Travel light check (Jun 2 Dec, faster merges: lint + load + plan + zip/sha on GitHub's runners; the long
# terrain checks stay on the build machine). Usage: python3 scripts/check_travel_addon.py [ZIP]
#   1. the zip: one JunhotsTravel/ folder, no leftovers (.bak, .pre_*, .py, OS files)
#   2. the toc: Interface + Version lines, every listed file there, every .lua listed
#   3. every .lua compiles as Lua 5.1 (the game's)
#   4. every file loads in toc order with the game faked (scripts/travel_mock.lua), log-in runs, no errors
#   5. a few ways the planner must find (walking, flying, a boat, the other continent), with no error
import sys, os, zipfile, hashlib, tempfile, re
import lupa.lua51 as lupa
ZIP = sys.argv[1] if len(sys.argv) > 1 else 'public/downloads/JunhotsTravel.zip'
HERE = os.path.dirname(os.path.abspath(__file__))
fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

raw = open(ZIP, 'rb').read()
print('sha256', hashlib.sha256(raw).hexdigest(), len(raw), 'bytes')
z = zipfile.ZipFile(ZIP)
names = [n for n in z.namelist() if not n.endswith('/')]
check(all(n.startswith('JunhotsTravel/') for n in names), 'one JunhotsTravel/ folder')
bad = [n for n in names if re.search(r'(\.bak|\.pre_|\.py$|\.orig$|~$|\.DS_Store|Thumbs\.db|__MACOSX)', n)]
check(not bad, 'no leftover files %s' % bad[:5])
tmp = tempfile.mkdtemp()
z.extractall(tmp)
A = os.path.join(tmp, 'JunhotsTravel') + '/'
toc = open(A + 'JunhotsTravel.toc', encoding='utf-8').read().splitlines()
ver = [l for l in toc if l.startswith('## Version:')]
check(any(l.startswith('## Interface:') for l in toc), 'toc Interface line')
check(len(ver) == 1, 'toc %s' % (ver[0] if ver else 'no Version line'))
files = [l.strip() for l in toc if l.strip() and not l.startswith('#')]
missing = [f for f in files if not os.path.exists(A + f.replace('\\', '/'))]
check(not missing, 'every toc file there %s' % missing[:5])
lua = sorted(n[len('JunhotsTravel/'):] for n in names if n.endswith('.lua'))
unlisted = [f for f in lua if f not in files]
check(not unlisted, 'every .lua in the toc %s' % unlisted[:5])

L = lupa.LuaRuntime(unpack_returned_tuples=True)
compile_ = L.eval('function(src, name) local f, err = loadstring(src, name); return err end')
errs = []
for f in files:
    if f.endswith('.lua'):
        e = compile_(open(A + f, 'rb').read(), f)
        if e: errs.append(e)
check(not errs, 'every .lua compiles (Lua 5.1) %s' % errs[:3])
if errs: sys.exit(1)

L.execute(open(os.path.join(HERE, 'travel_mock.lua')).read())
L.execute('SIMT = 0; GetTime = function() return SIMT end; JunhotsTravelCharDB = { known = {} }; UnitLevel = function() return 60 end')
L.execute('ERRS = {}; geterrorhandler = function() return function(e) ERRS[#ERRS + 1] = tostring(e) end end')
load = L.eval('function(p, ns) local f = assert(loadfile(p)); f("JunhotsTravel", ns) end')
ns = L.table()
try:
    for f in files:
        if f.endswith('.lua'): load(A + f, ns)
    L.execute('POS = { 1630, -4420, 0, 1 }; fire("ADDON_LOADED", "JunhotsTravel"); fire("PLAYER_LOGIN")')
    ok = True
except Exception as e:
    ok = False; print(e)
check(ok, 'loads in toc order and logs in')
if not ok: sys.exit(1)
check(L.eval('function(ns) return ns.Planner ~= nil and ns.SetGoal ~= nil end')(ns) and True, 'planner and goals there')
plan = L.eval('''function(ns, a, b)
  local P = ns.Planner
  local ok, p = pcall(P.Route, a, b, ns.PlanOpts and ns.PlanOpts() or {})
  if not ok then return "error " .. tostring(p) end
  if not p or not p.legs or #p.legs == 0 then return "no way" end
  local ks = {}
  for _, l in ipairs(p.legs) do ks[#ks + 1] = tostring(l.k) end
  return string.format("%d s: %s", math.floor(p.secs or -1), table.concat(ks, " "))
end''')
trips = [
    ('Orgrimmar -> the Crossroads', (1, 1630, -4420), (1, -440, -2650)),
    ('Thunder Bluff -> Ratchet', (1, -1280, 130), (1, -956, -3755)),
    ('Undercity -> Tarren Mill', (0, 1580, 240), (0, -30, -900)),
    ('Orgrimmar -> Undercity', (1, 1630, -4420), (0, 1580, 240)),
]
for name, a, b in trips:
    t = L.table_from({'map': a[0], 'x': a[1], 'y': a[2]}); g = L.table_from({'map': b[0], 'x': b[1], 'y': b[2]})
    r = plan(ns, t, g)
    check(not r.startswith('error') and r != 'no way', '%s: %s' % (name, r))
er = list(L.eval('ERRS').values())
check(not er, 'no errors raised %s' % er[:3])
print('ALL PASS' if not fails else '%d FAIL' % len(fails))
sys.exit(1 if fails else 0)
