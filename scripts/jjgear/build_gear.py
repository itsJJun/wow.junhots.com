"""Builds Junhots Gear's Data.lua from the website's gear data (the same file the Gear upgrades page reads),
so the game and the site score every item the same way.

  python3 build_gear.py [GEAR_BIN] [OUT_LUA]
  GEAR_BIN ('-' or none) is the gear file the Gear upgrades page loads in this checkout (data-src in
  public/gear-upgrades/index.html). scripts/check_best_parity.py checks the jj Gear download against it.

Data.lua:
  JunhotsGearData = { meta = "...", W = { CLASS = { spec = { {maxLevel, {stat = weight}}, ... } } },
    I = { [id] = "q:inv:class:sub:ilvl:req:classMask:raceMask:suffixTree:dps:speed:casterDps:unique:skillLine:skillRank|stat=v,stat=v" },
    suf = { [id] = { "of the Eagle", { int = 6666 }, caster } }, trees = { [id] = { ids } }, bud = { [ilvl] = { [q] = { 5 } } },
    fx = { [id] = 1 } (a Use line, a chance on hit, a proc: only counted where W has a worth for it, fx and fo), fxg = { [id] = 1 } (that worth is a guess), wprof, aprof, startw, wtrain }
"""
import glob, gzip, json, os, re, subprocess, sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # (this checkout)
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(REPO, 'build', 'JunhotsGear', 'Data.lua')
if len(sys.argv) > 1 and sys.argv[1] != '-':
    src = sys.argv[1]; raw = open(src, 'rb').read()
else:   # the gear file the Gear upgrades page loads, in this working tree
    html = open(os.path.join(REPO, 'public/gear-upgrades/index.html'), encoding='utf-8').read()
    src = re.search(r'data-src="/data/(gear-[0-9a-f]+\.bin)"', html).group(1)
    raw = open(os.path.join(REPO, 'public/data', src), 'rb').read()
d = json.loads(gzip.decompress(raw))

def num(v):
    if v is None: return ''
    if isinstance(v, float) and v.is_integer(): v = int(v)
    return repr(v) if isinstance(v, float) else str(v)

def lua(v, ind=''):
    if isinstance(v, dict):
        parts = []
        for k, x in v.items():
            key = ('[%s]' % k) if (isinstance(k, int) or (isinstance(k, str) and k.lstrip('-').isdigit())) else (k if k.isidentifier() else '["%s"]' % k)
            parts.append('%s=%s' % (key, lua(x)))
        return '{' + ','.join(parts) + '}'
    if isinstance(v, list): return '{' + ','.join(lua(x) for x in v) + '}'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return num(v)
    if v is None: return 'nil'
    return '"%s"' % str(v).replace('\\', '\\\\').replace('"', '\\"')

L = ['-- Junhots Gear: item stats and stat weights from wow.junhots.com (the Gear upgrades page data). Do not edit.',
     'JunhotsGearData = {']
L.append('meta = %s,' % lua(json.dumps(d.get('meta', {}))[:300]))
W = {c: {s: [[b[0], b[1]] for b in v['b']] for s, v in specs.items()} for c, specs in d['W'].items()}
L.append('W = %s,' % lua(W))
rows = []
for x in d['items']:
    w = x.get('w') or []
    head = ':'.join(num(v) for v in [x.get('q'), x.get('v'), x.get('c'), x.get('s'), x.get('l'), x.get('r'), x.get('cm'), x.get('rm'), x.get('x'),
                                       w[0] if len(w) > 0 else None, w[1] if len(w) > 1 else None, w[2] if len(w) > 2 else None, 1 if x.get('u') else None,
                                       (x.get('rs') or [None, None])[0], (x.get('rs') or [None, None])[1]])
    st = ','.join('%s=%s' % (k, num(v)) for k, v in sorted((x.get('st') or {}).items()))
    rows.append('[%d]="%s|%s"' % (x['i'], head, st))
L.append('I = {' + ',\n'.join(rows) + '},')
# (the items with an effect no score counts: scripts/effect_items.py)
L.append('fx = {%s},' % ','.join('[%d]=1' % i for i in json.load(open(os.path.join(REPO, 'scripts/data/effect_items.json')))))
# (whose worth, W's fx and fo, rests on a guess of how often it goes off: scripts/own-weights/effects.py --assumed)
ef = os.path.join(REPO, 'scripts/own-weights/effects.json')
L.append('fxg = {%s},' % ','.join('[%d]=1' % i for i in (json.load(open(ef)).get('guess') or [])) if os.path.exists(ef) else 'fxg = {},')
# (only one of its kind at a time, "Unique-Equipped: Artisan's Tier (1)": the same groups as the site's gx.json)
sys.path.insert(0, os.path.join(REPO, 'scripts'))
import best_gear
one = best_gear.limits(d)
L.append('one = {%s},' % ','.join('[%d]=%s' % (i, g) for g, (n, l) in one.items() for i in l))
L.append('onen = %s,' % lua({int(g): n for g, (n, l) in one.items()}))
L.append('suf = %s,' % lua({int(k): [v[0], v[1]] + ([True] if len(v) > 2 and v[2] else []) for k, v in d['suf'].items()}))
L.append('trees = %s,' % lua({int(k): v for k, v in d['trees'].items()}))
L.append('bud = %s,' % lua({int(k): {int(q): b for q, b in v.items()} for k, v in d['bud'].items()}))
for k in ('wprof', 'aprof', 'startw', 'wtrain'):
    v = d[k]
    if k == 'startw': v = {int(r): {int(c): w for c, w in cs.items()} for r, cs in v.items()}
    elif isinstance(v, dict): v = {int(a): b for a, b in v.items()}
    L.append('%s = %s,' % (k, lua(v)))
L.append('}')
open(out, 'w').write('\n'.join(L) + '\n')
print('%s <- %s: %d items, %d bytes' % (out, os.path.basename(src), len(rows), os.path.getsize(out)), file=sys.stderr)
