// The wands worth getting from level 5 to 60, for the Warlock, Mage and Priest guides (28 Dec, board: one short list from the same data as Best gear).
//   node scripts/guide_wands.cjs     prints {CLASS: {H: rows, A: rows}}; scripts/class_guides.py --gear [--check] puts them on the pages
// Every row is the wand Best gear by level names at that level: its own code (assets/best-pick.js) runs here, with its default sources (no world
// drops) for someone it doesn't know. Only real steps stay: at least 20% better than the row before it at that level, and no row that the next one
// replaces within two levels. The last row is always what Best gear names at 60 (board); it takes the place of one that needs the same level.
// row: [level, id, name, icon, quality, kind, where, dps, speed, stats, slug, score, 1 = the auction house can have it, 0 = only its maker can wear it
//       (then: [id, name, slug, quality, how good in %] of the next best for everybody else)]
const fs = require('fs'), path = require('path'), vm = require('vm'), PUB = path.join(__dirname, '..', 'public'), J = p => JSON.parse(fs.readFileSync(path.join(PUB, 'item/data', p), 'utf8'));
const STEP = 1.2, FIRST = 5, NEAR = 2, SPEC = { WARLOCK: 'demonology', MAGE: 'frost', PRIEST: 'shadow' }, KIND = { q: 'Quest', d: 'Dungeon', t: 'Dungeon', v: 'Vendor', c: 'Crafted', r: 'Rare' };
const w = {}; w.window = w; vm.createContext(w); for (const f of ['gear-score.js', 'best-pick.js']) vm.runInContext(fs.readFileSync(path.join(PUB, 'assets', f), 'utf8'), w);
const W = J('w.json'), G = J('g.json'), IX = J('index.json').i, IBY = {}; for (const k in IX) { const v = IX[k]; IBY[k] = { id: +k, n: v[0], q: v[1], ic: v[2], rl: v[4], c: v[5], s: v[6], inv: v[7], sl: v[9] }; }
function rows(cl, sp, fa) {
  const pick = lv => w.WSBEST.pick({ B: { cl, sp, lv, fa, src: 55 }, W, G, R: null, IBY, GAME: null, has: null, SETS: null });
  const at = (c, lv) => w.WSGEAR.score(w.WSGEAR.weights(W.W, cl, sp, lv), { id: c.x.id, st: c.e[0], dps: c.e[1], speed: c.e[2], inv: c.x.inv }, 'main', 0), out = [];
  for (let lv = FIRST; lv <= 60; lv++) {
    const r = pick(lv), c = r.slots[16], was = out[out.length - 1]; if (!c || was && (c.x.id === was.c.x.id || c.sc < STEP * at(was.c, lv))) continue;
    if (was && lv - was.lv <= NEAR) { out.pop(); const b = out[out.length - 1]; if (b && (b.c.x.id === c.x.id)) continue; }
    out.push({ lv, c, alt: (r.find(q => q.c === c) || {}).alt });
  }
  const r = pick(60), c = r.slots[16], last = out[out.length - 1];
  if (last.c.x.id !== c.x.id) { if (last.c.x.rl === c.x.rl) out.pop(); out.push({ lv: 60, c, alt: (r.find(q => q.c === c) || {}).alt }); }
  return out.map(({ lv, c, alt }) => {
    const s = c.s, place = G.p[s[5]] || '', ah = s[0] === 'c' && !s[6], own = s[0] === 'c' && s[6], or = own && (alt || []).find(a => a.s && !(a.s[0] === 'c' && a.s[6]));
    const where = s[0] === 't' ? 'Any monster in ' + place : s[0] === 'd' || s[0] === 'v' || s[0] === 'r' ? s[4] + ', ' + place : s[0] === 'c' ? s[4] + (s[5] > 1 ? ' ' + s[5] : '') : s[4];
    return [lv, c.x.id, c.x.n, c.x.ic, c.x.q, KIND[s[0]], where, Math.round((c.e[1] || 0) * 10) / 10, c.e[2] || 0, c.e[0] || {}, c.x.sl, Math.round(c.sc)].concat(ah ? [1] : own ? [0].concat(or ? [[or.x.id, or.x.n, or.x.sl, or.x.q, or.pct != null ? or.pct : Math.round(or.sc / c.sc * 100)]] : []) : []);
  });
}
process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(SPEC).map(([c, s]) => [c, { H: rows(c, s, 'H'), A: rows(c, s, 'A') }]))));
