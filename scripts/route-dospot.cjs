// A Do line with no place of its own is done where the line before it is. When an update puts a line from another map
// in front of it (a hand-in in Undercity before "gather Felwood slime samples", 6 Dec every-quest data), the page sends
// you to the wrong map and the order check fails ('objective line away from its monsters', scripts/route-gamedata.cjs).
// This moves such a line back up to right after the last line on a map where its monsters or objective are, never
// above its own pickup. One that can't be placed so is printed and the script exits 1.
//   node scripts/route-dospot.cjs <route.json ...>
const fs = require('fs'), path = require('path'), g = require('./route-gamedata.cjs');
const D = path.join(__dirname, '..', 'public', 'level-route', 'data');
let n = 0; const left = [];
for (const f of process.argv.slice(2)) {
  const R = JSON.parse(fs.readFileSync(f)); let moved = 0;
  for (let guard = 0; guard < 50; guard++) {
    const x = g.find(R, D).find(x => !x.own); if (!x) break;
    const st = R.steps, want = new Set(x.want);
    let a = -1; for (let j = x.i - 1; j >= 0; j--) if (st[j].q === x.q && st[j].t === 'accept') { a = j; break; }
    let to = -1;
    for (let j = x.i - 1; j >= Math.max(a, 0); j--) {
      const s = st[j]; if (!s.a || s.a[1] == null || s.t === 'hearth') continue;
      if (want.has(mapOf(s.a[0]))) { to = j + 1; break; }
    }
    if (to < 0 || to >= x.i) { left.push(path.basename(f) + ' line ' + (x.i + 1) + ' quest ' + x.q); break; }
    const [d] = st.splice(x.i, 1); d.lv = st[to - 1].lv != null ? st[to - 1].lv : d.lv; st.splice(to, 0, d); moved++;
  }
  if (moved) { fs.writeFileSync(f, JSON.stringify(R)); n += moved; }
}
function mapOf(z) { return g.maps(D)[z]; }
console.log('do lines moved back to their map: ' + n);
if (left.length) { console.log('NOT PLACED ' + left.length); left.forEach(x => console.log('  ' + x)); process.exit(1); }
