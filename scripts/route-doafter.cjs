// Objective lines after their quest's hand-in (1 Dec, CI order checks: "hand-in before objectives" for Stormwind
// Rendezvous on 12 routes, Biting the Hand, Rock 'em and Sock 'em). Two kinds, both from older route builds:
//  1. the only objective line sits after the hand-in (an objective added later, put one line too far): it moves to
//     right before the hand-in
//  2. a second copy of an objective after the hand-in, when the same quest's objective is already done before it (a
//     pre-quest copy was added for a later quest and the old line stayed): the copy is removed
//   node scripts/route-doafter.cjs <route.json ...>     fixes the files, prints what changed
//   require('./route-doafter.cjs').find(steps)          the lines still after their hand-in (for checks)
const fs = require('fs');
function find(st) {
  const tin = {}, out = [];
  st.forEach((s, i) => { if (!s.q) return; if (s.t === 'turnin' && tin[s.q] == null) tin[s.q] = i; else if (s.t === 'do' && tin[s.q] != null) out.push(i); });
  return out;
}
function fix(st) {
  let moved = 0, removed = 0;
  for (;;) {
    const bad = find(st); if (!bad.length) break;
    const i = bad[0], s = st[i], ti = st.findIndex(x => x.q === s.q && x.t === 'turnin');
    const before = st.some((x, k) => k < ti && x.q === s.q && x.t === 'do');
    st.splice(i, 1);
    if (before) removed++;
    else { s.lv = st[ti].lv; st.splice(ti, 0, s); moved++; }
  }
  return { moved, removed };
}
module.exports = { find, fix };
if (require.main === module) {
  let m = 0, r = 0;
  for (const f of process.argv.slice(2)) {
    const R = JSON.parse(fs.readFileSync(f)), o = fix(R.steps);
    if (o.moved || o.removed) { fs.writeFileSync(f, JSON.stringify(R)); console.log(f.split('/').pop(), 'moved', o.moved, 'removed', o.removed); m += o.moved; r += o.removed; }
  }
  console.log('objective lines moved before their hand-in', m, 'copies removed', r);
}
