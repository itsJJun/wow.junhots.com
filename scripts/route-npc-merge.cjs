// One block per NPC at a stop (Jun 29 Nov: Hadoken Swiftstrider twice at Camp Mojache, "Turn in Alpha Strike" and,
// three NPCs later, "Accept Woodpaw Investigation", which Alpha Strike unlocks right there).
// In a run of pickups and hand-ins, a line at an NPC you already talked to moves up to that NPC's block, unless a line
// in between unlocks it (its pre-quest is handed in there, or it is picked up there, or your level isn't there yet).
//   node scripts/route-npc-merge.cjs <route.json ...>     moves the lines, prints how many
//   require('./route-npc-merge.cjs').find(R, META)         the lines still apart (for scripts/check-level-route.cjs)
const fs = require('fs'), path = require('path');
const TALK = { accept: 1, turnin: 1 };
// who you talk to for a line: [name, map, x, y] (pickups from an item have no NPC)
function npc(s, Q) {
  const m = Q[s.q]; if (!m || !TALK[s.t] || !s.w) return null;
  const name = s.t === 'accept' ? (m[7] ? null : m[3]) : m[4];
  return name ? [name, s.w[0], s.w[1], s.w[2]] : null;
}
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1] && Math.hypot(a[2] - b[2], a[3] - b[3]) < 15;
// does line s need line k done before it
function needs(s, k, Q) {
  if (!k.q) return false;
  if (k.q === s.q) return true;
  const m = Q[s.q] || [], pre = m[9] || [[], []];
  if (s.t === 'accept' && k.t === 'turnin' && (pre[0].includes(k.q) || pre[1].includes(k.q))) return true;
  return false;
}
// the runs of talk lines (a pickup or hand-in after another, no walking line between)
function runs(st) {
  const out = []; let cur = null;
  // (a Do line with no spot of its own is done right there: it doesn't end the run, Jun 30 Nov: Hadoken Swiftstrider
  // twice at Camp Mojache around "Do Testing the Vessel"; it is in the run so a hand-in never moves above its own Do)
  const here = s => s.t === 'do' && s.q && !s.in && !(s.a && s.a[1] != null) && !s.w;
  st.forEach((s, i) => { if (TALK[s.t] && s.q || cur && here(s)) { if (!cur) out.push(cur = []); cur.push(i); } else if (s.t !== 'note' || !cur) cur = null; });
  return out.filter(r => r.length > 2);
}
// a line that could join an earlier block of its NPC: [run, from (index in steps), to (insert after this index)]
function apart(st, Q) {
  for (const run of runs(st)) {
    for (let b = 1; b < run.length; b++) {
      const j = run[b], s = st[j], n = npc(s, Q); if (!n) continue;
      let last = -1; for (let a = b - 1; a >= 0; a--) if (same(npc(st[run[a]], Q), n)) { last = a; break; }
      if (last < 0 || last === b - 1) continue;   // first time at this NPC, or right after its block already
      let ok = true;
      for (let a = last + 1; a < b && ok; a++) if (needs(s, st[run[a]], Q)) ok = false;
      const m = Q[s.q] || [];
      if (ok && s.t === 'accept' && m[2] && Math.floor(st[run[last]].lv || 0) < m[2]) ok = false;   // (your level there)
      if (ok) return [run, j, run[last]];
    }
  }
  return null;
}
function merge(R, META) {
  const Q = META.quests; let n = 0;
  for (let guard = 0; guard < 5000; guard++) {
    const x = apart(R.steps, Q); if (!x) break;
    const [, j, to] = x, s = R.steps.splice(j, 1)[0];
    // notes right before it go with it? no: notes stay where they are (they belong to the place, not the line)
    R.steps.splice(to + 1, 0, s); n++;
  }
  return n;
}
function find(R, META) {
  const Q = META.quests, out = [];
  for (const run of runs(R.steps)) {
    const seen = [];
    run.forEach((j, b) => { const s = R.steps[j], n = npc(s, Q); if (!n) return;
      const k = seen.findIndex(x => same(x.n, n));
      if (k >= 0 && seen[k].b !== b - 1 && !seen.slice(k + 1).some(() => false)) {
        let ok = true; for (let a = seen[k].b + 1; a < b && ok; a++) if (needs(s, R.steps[run[a]], Q)) ok = false;
        const m = Q[s.q] || []; if (ok && s.t === 'accept' && m[2] && Math.floor(R.steps[run[seen[k].b]].lv || 0) < m[2]) ok = false;
        if (ok) out.push({ i: j, npc: n[0], t: s.t, q: s.q, name: m[0] });
      }
      if (k >= 0) seen[k].b = b; else seen.push({ n, b });
    });
  }
  return out;
}
module.exports = { merge, find };
if (require.main === module) {
  const META = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'level-route', 'data', 'route-meta.json')));
  let tot = 0;
  for (const f of process.argv.slice(2)) {
    const R = JSON.parse(fs.readFileSync(f)), n = merge(R, META);
    if (n) { fs.writeFileSync(f, JSON.stringify(R)); tot += n; }
    const left = find(R, META); if (left.length) console.log(path.basename(f), 'still apart', left.length);
  }
  console.log('lines moved', tot);
}
