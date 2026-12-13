// Route lines against the game's own spawn data (Jun 30 Nov: "Do Testing the Vessel" at Camp Mojache, its owlbeasts
// are in the Hinterlands; "fix the whole kind of bug, everywhere"). An objective line is done where it sends you: its own
// spot, or for a line with no spot the place of the line before it. That zone must hold some of its monsters or
// objects (data/spawns.json, the same spawn dots the map shows). Lines inside a dungeon and quests with no spawn data
// are not checked.
//   node scripts/route-gamedata.cjs <route.json ...>             prints the lines that fail
//   require('./route-gamedata.cjs').find(R, D)                   (D = the level-route data folder) for the checks
const fs = require('fs'), path = require('path');
let cache = null;
function load(D) {
  if (cache && cache.D === D) return cache;
  const tr = JSON.parse(fs.readFileSync(path.join(D, 'travel.json'))), sp = JSON.parse(fs.readFileSync(path.join(D, 'spawns.json')));
  const um = {}; tr.zones.forEach(z => { if (um[z[7]] == null) um[z[7]] = z[0]; });
  const zs = {}; Object.keys(sp).forEach(q => { const s = new Set(); sp[q].forEach(e => (e[1] || []).forEach(a => { if (um[a[0]] != null) s.add(um[a[0]]); })); if (s.size) zs[q] = s; });
  // the quest's own objective spots (route-meta, same spawn source) count too: an item with two sources (Mithril Casing
  // in Searing Gorge and the Badlands) may be done at either
  const M = JSON.parse(fs.readFileSync(path.join(D, 'route-meta.json')));
  Object.keys(zs).forEach(q => ((M.quests[q] || [])[8] || []).forEach(o => (o[1] || []).forEach(l => { if (um[l[0]] != null) zs[q].add(um[l[0]]); })));
  return (cache = { D, um, zs });
}
function find(R, D) {
  const { um, zs } = load(D), out = [], st = R.steps;
  st.forEach((s, i) => {
    if (s.t !== 'do' || !s.q || s.in || s.dun || !zs[s.q]) return;
    let a = s.a && s.a[1] != null ? s.a : null;
    for (let j = i - 1; !a && j >= 0; j--) if (st[j].a && st[j].a[1] != null && st[j].t !== 'hearth') a = st[j].a;
    const m = a && um[a[0]]; if (m == null) return;
    if (!zs[s.q].has(m)) out.push({ i, q: s.q, own: !!(s.a && s.a[1] != null), um: m, want: [...zs[s.q]] });
  });
  return out;
}
function maps(D) { return load(D).um; }
module.exports = { find, maps };
if (require.main === module) {
  const D = path.join(__dirname, '..', 'public', 'level-route', 'data'), QA = JSON.parse(fs.readFileSync(path.join(D, 'quests-all.json'))).q;
  let n = 0; const by = {};
  for (const f of process.argv.slice(2)) find(JSON.parse(fs.readFileSync(f)), D).forEach(x => { n++; const k = x.q + ' ' + (QA[x.q] || [])[0] + (x.own ? ' (own spot)' : ' (no spot)'); by[k] = (by[k] || 0) + 1; });
  Object.entries(by).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(' ', v, k));
  console.log('objective lines away from their monsters:', n);
}
