#!/usr/bin/env python3
"""The website and jj Gear give every item the same score (board, 22 Dec): the Gear upgrades page's own code (who can
wear what, the score, random suffixes), run in node straight out of public/gear-upgrades/index.html with the site's
shared scoring (public/assets/gear-score.js), against jj Gear's Score.lua in Lua 5.1 (lupa), on the same gear file.
Every item of the gear file, for every class and spec, at levels 5 to 60 step 5, each with a race of that class (both
sides): the level you can wear it from, its score in the main hand and the off hand, and each random suffix's score.
The Items pages (Best gear by level, "Upgrade for you?") score with gear-score.js too: scripts/check_best_parity.py.
Fix a difference where it comes from, never here.
  python3 scripts/check_gear_score_parity.py [--addon DIR] [--quick]      (node, python lupa)"""
import gzip, json, os, re, subprocess, sys, tempfile, zipfile
import lupa.lua51 as lupa
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
PUB = os.path.join(REPO, 'public')
PAGE = os.path.join(PUB, 'gear-upgrades', 'index.html')
ADDON = os.path.abspath(sys.argv[sys.argv.index('--addon') + 1]) if '--addon' in sys.argv else None
QUICK = '--quick' in sys.argv
html = open(PAGE, encoding='utf-8').read()
DB = json.loads(gzip.decompress(open(os.path.join(PUB, 'data', re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', html).group(1)), 'rb').read()))

def cut(a, b):   # the page's own lines from the one starting a to the one before b
    i = html.index(a); j = html.index(b, i)
    return html[i:j]
try:
    js_rules = cut('  const { DUAL_WIELD_LEVEL, TRAIN_LEVEL', '  function questOpen(s) {')
    js_score = cut('  const RACIAL = WSGEAR.RACIAL;', '  // for the site check:')
    js_sfx = cut('  const itemSuffixes = ', '  // Suffix prices')
except ValueError as e:
    print('FAIL the Gear upgrades page changed where this check reads its code (%s): update the markers here' % e); sys.exit(1)

CLS = {'WARRIOR': 1, 'PALADIN': 2, 'HUNTER': 3, 'ROGUE': 4, 'PRIEST': 5, 'SHAMAN': 7, 'MAGE': 8, 'WARLOCK': 9, 'DRUID': 11}
ALLI, HORDE = (1, 3, 4, 7), (2, 5, 6, 8)
# every race each class can be (the gear file's start weapons: startw[race][class]); cases take turns through them
RACES = {c: [int(r) for r in sorted(DB['startw'], key=int) if str(cid) in DB['startw'][r] and int(r) <= 8] for c, cid in CLS.items()}
LEVELS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60] if not QUICK else [5, 10, 35, 40, 60]
cases, k = [], 0
for cls, specs in DB['W'].items():
    for spec in specs:
        for L in LEVELS:
            r = RACES[cls][k % len(RACES[cls])]; k += 1
            cases.append({'cls': cls, 'classId': CLS[cls], 'spec': spec, 'level': L, 'race': r, 'faction': 'Alliance' if r in ALLI else 'Horde'})
# (stats that cancel out: 6 Stamina less, 8 Intellect more, left 5e-17 on the site and 0 in the addon: 23 Dec)
ZERO = 4462
if QUICK: cases.append({'cls': 'DRUID', 'classId': 11, 'spec': 'balance', 'level': 55, 'race': 4, 'faction': 'Alliance'})
items = DB['items'] if not QUICK else [x for n, x in enumerate(DB['items']) if n % 7 == 0 or x['i'] == ZERO]
ids = [x['i'] for x in items]

# the item pages score with the gear file's own stats (23 Dec: three new quest rewards had none, five epics their old ones)
import gear_rows
BEHIND = gear_rows.pages(DB['items'], True)
if BEHIND: print('FAIL item pages behind the gear file (python3 scripts/gear_rows.py --pages): %s' % BEHIND[:12]); sys.exit(1)

js = '''
global.window = global;
require(process.argv[4]);
const WSGEAR = window.WSGEAR;
const DB = JSON.parse(require("fs").readFileSync(process.argv[2]));
const IN = JSON.parse(require("fs").readFileSync(process.argv[3]));
const DBI = {}; DB.items.forEach(x => DBI[x.i] = x);
const out = [];
for (const cs of IN.cases) {
  const P = Object.assign({ wskills: null }, cs); const S = { skill: {}, prof: {} }; const PROFKEY = {};
  const SKILL_LINE = {}; const profRank = () => 0;
''' + js_rules + js_score + js_sfx + '''
  for (const id of IN.ids) {
    const x = DBI[id];
    const it = { id: x.i, inv: x.v, st: x.st || {}, dps: x.w ? x.w[0] : undefined, speed: x.w ? x.w[1] : undefined };
    const row = [wearLevel(x, cs.level), score(it, cs.level, "main"), x.w ? score(it, cs.level, "off") : 0];
    for (const sf of itemSuffixes(x)) { const st = Object.assign({}, it.st); for (const k in sf.st) st[k] = (st[k] || 0) + sf.st[k];
      const v = Object.assign({}, it, { st }); if (sf.caster && x.w && x.w[2]) v.dps = x.w[2]; row.push(sf.name + "=" + score(v, cs.level).toFixed(6)); }
    out.push(row);
  }
}
require("fs").writeFileSync(process.argv[5], JSON.stringify(out));
'''
with tempfile.TemporaryDirectory() as tmp:
    for n, v in (('p.js', js), ('db.json', json.dumps(DB)), ('in.json', json.dumps({'cases': cases, 'ids': ids}))):
        open(os.path.join(tmp, n), 'w').write(v)
    r = subprocess.run(['node', os.path.join(tmp, 'p.js'), os.path.join(tmp, 'db.json'), os.path.join(tmp, 'in.json'),
                        os.path.join(PUB, 'assets', 'gear-score.js'), os.path.join(tmp, 'out.json')])
    if r.returncode: print('FAIL the page\'s code did not run'); sys.exit(1)
    want = json.load(open(os.path.join(tmp, 'out.json')))
    if ADDON: src = ADDON
    else:
        with zipfile.ZipFile(os.path.join(PUB, 'downloads', 'JunhotsGear.zip')) as z: z.extractall(tmp)
        src = os.path.join(tmp, 'JunhotsGear')
    L = lupa.LuaRuntime(unpack_returned_tuples=True)
    L.execute('wipe = function(t) for k in pairs(t) do t[k] = nil end end; IsPlayerSpell = nil')
    L.execute(open(os.path.join(src, 'Data.lua'), encoding='utf-8').read())
    ns = L.table()
    L.eval('function(src, ns) local f = assert(loadstring(src)); f("JunhotsGear", ns) end')(open(os.path.join(src, 'Score.lua'), encoding='utf-8').read(), ns)
run = L.eval('''function(ns, cs, ids)
  local P = ns.P
  P.cls, P.classId, P.spec, P.level, P.race, P.faction = cs.cls, cs.classId, cs.spec, cs.level, cs.race, cs.faction
  ns.ResetWeights()
  local out = {}
  for i = 1, #ids do
    local x = ns.Item(ids[i])
    local row = { x and tostring(ns.WearLevel(x, cs.level)) or "no item", x and ns.Score(x, cs.level, "main") or 0, x and x.dps and ns.Score(x, cs.level, "off") or 0 }
    for _, sf in ipairs(x and ns.Suffixes(x) or {}) do
      local v = {}; for k, val in pairs(x) do v[k] = val end
      v.st = {}; for k, val in pairs(x.st) do v.st[k] = val end
      for k, val in pairs(sf.st) do v.st[k] = (v.st[k] or 0) + val end
      if sf.caster and x.cdps then v.dps = x.cdps end
      row[#row + 1] = sf.name .. "=" .. string.format("%.6f", ns.Score(v, cs.level))
    end
    out[i] = row
  end
  return out
end''')
bad, n, k = 0, 0, 0
for cs in cases:
    got = run(ns, L.table_from(cs), L.table_from(ids))
    for i, idd in enumerate(ids):
        w = want[k]; k += 1
        g = list(got[i + 1].values())
        n += 1
        wl = 'nil' if w[0] is None else str(w[0])
        if not (g[0] == wl and abs(g[1] - w[1]) < 1e-6 and abs(g[2] - w[2]) < 1e-6 and g[3:] == w[3:]):
            bad += 1
            if bad <= 10: print('  differs: %s %s level %d race %d, item %d: site %s, jj Gear %s' % (cs['cls'], cs['spec'], cs['level'], cs['race'], idd, w[:5], g[:5]))
print('gear score parity: %d items x %d characters = %d checks, %d differ' % (len(ids), len(cases), n, bad))
print('gear score parity: ' + ('FAIL' if bad else 'ok'))
sys.exit(1 if bad else 0)
