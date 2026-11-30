// Quests that start from a random monster drop (Jun 30 Nov: "Find OOX-22/FE is a monster drop quest, there should be
// an indicator on every monster drop quest: only do it if it drops"). Every step of such a quest, and of the quests
// that need it, gets s.rd = [the drop quest, its chance % or 0 when unknown]. The page and the guide addon show
// "only if it drops" and never make the route wait for it or send you back for it.
// Data: data/startdrops.json {quest: [item, best chance % or null]} (the drop's monsters, from the game's loot tables
// as Questie/Wowhead have them; under 90% = random). Usage: node scripts/route-dropflag.cjs [routes dir] [--dry]
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../public/level-route/data');
const SD = JSON.parse(fs.readFileSync(path.join(D, 'startdrops.json'), 'utf8'));
const M = JSON.parse(fs.readFileSync(path.join(D, 'route-meta.json'), 'utf8'));
// the drop quest a quest hangs on (itself, or a pre-quest it can't do without), else 0
function rootOf(q, seen = {}) {
  if (SD[q]) return q;
  if (seen[q]) return 0; seen[q] = 1;
  const p = (M.quests[q] || [])[9]; if (!p) return 0;
  for (const x of p[0]) { const r = rootOf(x, seen); if (r) return r; }
  if (p[1].length) { const rs = p[1].map(x => rootOf(x, seen)); if (rs.every(Boolean)) return rs[0]; }
  return 0;
}
function flag(R) {
  let n = 0; const roots = {};
  R.steps.forEach(s => {
    delete s.rd;
    if (!s.q || !['accept', 'turnin', 'do'].includes(s.t)) return;
    const r = rootOf(s.q); if (!r) return;
    s.rd = [r, SD[r][1] == null ? 0 : SD[r][1]]; n++; roots[r] = 1;
  });
  return { n, roots: Object.keys(roots).map(Number) };
}
module.exports = { flag, rootOf, SD };
if (require.main === module) {
  const dir = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(D, 'routes'), dry = process.argv.includes('--dry');
  let tot = 0, files = 0; const all = {};
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const p = path.join(dir, f), R = JSON.parse(fs.readFileSync(p, 'utf8'));
    const r = flag(R); tot += r.n; files++; r.roots.forEach(q => all[q] = (all[q] || 0) + 1);
    if (!dry) fs.writeFileSync(p, JSON.stringify(R));
  }
  console.log(files + ' routes, ' + tot + ' steps flagged, ' + Object.keys(all).length + ' drop quests:');
  Object.entries(all).sort((a, b) => b[1] - a[1]).forEach(([q, c]) => console.log('  ' + q + ' ' + (M.quests[q] || [''])[0] + ' (' + (SD[q][1] == null ? '?' : SD[q][1] + '%') + ') on ' + c + ' routes'));
}
