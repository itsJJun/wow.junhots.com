// Which camp items do the most for each class, spec and level (the Camping page, 28 Dec).
//   node scripts/camping.cjs     prints {CLASS: {spec: [[from level, [item ids, best first]], ...]}}; scripts/camping.py puts it in the page's data
// Scored with our own stat weights (assets/gear-score.js, the ones of Best gear by level). "8% increased stats" counts on what somebody of that
// class and level has: the base stats (data/base-stats.json) and seven tenths of what Best gear by level would wear, since nobody has all of it.
// Left out: what your class casts on itself anyway and doesn't stack (OWN), items without stats (tent, reagent bot), and what does nothing for you.
const fs = require('fs'), path = require('path'), vm = require('vm'), PUB = path.join(__dirname, '..', 'public'), J = p => JSON.parse(fs.readFileSync(path.join(PUB, 'item/data', p), 'utf8'));
const w = {}; w.window = w; vm.createContext(w); for (const f of ['gear-score.js', 'best-pick.js']) vm.runInContext(fs.readFileSync(path.join(PUB, 'assets', f), 'utf8'), w);
const W = J('w.json'), G = J('g.json'), IX = J('index.json').i, IBY = {}; for (const k in IX) { const v = IX[k]; IBY[k] = { id: +k, n: v[0], q: v[1], ic: v[2], rl: v[4], c: v[5], s: v[6], inv: v[7], sl: v[9] }; }
const BASE = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/base-stats.json'), 'utf8')), WORN = 0.7, ALL = ['str', 'agi', 'sta', 'int', 'spi'];
const D = JSON.parse(fs.readFileSync(0, 'utf8'));   // from camping.py: {items: [[id, [[level, {stat: value}], ...]], ...], own: {CLASS: [[id, from level, spell, specs or 0]]}}
const at = (by, lv) => by.reduce((a, b) => lv >= b[0] ? b[1] : a, {}), out = {};
for (const cl of Object.keys(W.W)) { out[cl] = {}; for (const sp of Object.keys(W.W[cl])) {
  const L = out[cl][sp] = [];
  for (let lv = 1; lv <= 60; lv++) {
    const wt = w.WSGEAR.weights(W.W, cl, sp, lv), r = w.WSBEST.pick({ B: { cl, sp, lv, fa: 'H', src: 55 }, W, G, R: null, IBY, GAME: null, has: null, SETS: null }), sum = {};
    r.slots.forEach(c => c && Object.entries(c.e[0] || {}).forEach(([k, v]) => { sum[k] = (sum[k] || 0) + v; }));
    const mine = (id) => (D.own[cl] || []).some(o => o[0] === id && lv >= o[1] && (!o[3] || o[3].includes(sp)));
    const sc = D.items.map(([id, by]) => { let st = Object.assign({}, at(by, lv));
      if (st.pct) { const p = st.pct / 100; st = {}; ALL.forEach((k, i) => { st[k] = p * (BASE[cl][lv - 1][i] + WORN * (sum[k] || 0)); }); }
      if (cl === 'HUNTER' && sp !== 'survivalmelee') delete st.atkpwr;   // (melee attack power, and they shoot)
      return [id, mine(id) ? 0 : w.WSGEAR.score(wt, { st }, 'main', 0)]; }).filter(x => x[1] > 0.05).sort((a, b) => b[1] - a[1]);
    const ids = sc.map(x => x[0]), was = L[L.length - 1];
    if (!was || was[1].join() !== ids.join()) L.push(process.argv.includes('--show') ? [lv, ids, sc.map(x => +x[1].toFixed(1))] : [lv, ids]);
  }
} }
process.stdout.write(JSON.stringify(out));
