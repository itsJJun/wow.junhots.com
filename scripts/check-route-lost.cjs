// Nothing leaves a route without a reason (Jun 3 Dec, after Dire Maul East went missing on 7 routes in the 28 Nov
// reorder with no note anywhere: "is there a way to prevent it from happening on future updates?").
//   node scripts/check-route-lost.cjs <git ref of the live site> [routes dir]
// 1. Every route file that differs from <ref>: each quest the live version has and the new one does not must be in
//    the new file's "left" map ({quest: reason}). A dungeon quest (journal 'dq' line or quest flag 4), or a quest a
//    dungeon quest of the live route needs (pre-quest chain), may only leave with a reason that starts with
//    "not for this character" (dungeon quests are never dropped for time, Jun's rule).
// 2. Every route: a journal dungeon that at least half of the same-faction routes run must be on it, or be in its
//    "left" map as "dun:<dungeon>" with a reason that starts with "not for this character".
// Exits 1 and lists every problem.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const REF = process.argv[2] || 'origin/main';
const DIR = process.argv[3] || 'public/level-route/data/routes';
const QA = JSON.parse(fs.readFileSync(path.join(DIR, '..', 'quests-all.json'))).q;
const bad = [];
const qs = R => new Set(R.steps.filter(s => s.q && ['accept', 'do', 'turnin'].includes(s.t)).map(s => s.q));
const NOTFOR = /^not for this character/i;
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort();
const routes = {};
for (const f of files) {
  const R = JSON.parse(fs.readFileSync(path.join(DIR, f)));
  if (!R.steps) continue;
  routes[f] = R;
  let old = null;
  try { old = JSON.parse(cp.execFileSync('git', ['show', REF + ':' + path.join(DIR, f)], { maxBuffer: 1 << 28 }).toString()); } catch (e) { continue; }   // new route file
  const a = qs(old), b = qs(R), left = R.left || {};
  // quests the live route's dungeon quests need (all-of / one-of pre-quests, all the way back)
  const dun = new Set(old.steps.filter(s => s.dq && s.q).map(s => s.q)), lead = new Set();
  const todo = [...dun];
  while (todo.length) { const q = todo.pop(), x = QA[q]; if (!x) continue; for (const p of [...(x[10] || []), ...(x[11] || [])]) if (a.has(p) && !lead.has(p) && !dun.has(p)) { lead.add(p); todo.push(p); } }
  for (const q of a) {
    if (b.has(q)) continue;
    const name = (QA[q] || [])[0] || '?', why = left[q];
    const isDun = dun.has(q) || ((QA[q] || [])[21] & 4);
    if (!why) bad.push(`${f}: ${name} (${q}) left the route with no reason`);
    else if ((isDun || lead.has(q)) && !NOTFOR.test(why)) bad.push(`${f}: ${isDun ? 'dungeon quest' : 'pre-quest of a dungeon quest'} ${name} (${q}) left the route ("${why}"): dungeon quests always stay`);
  }
}
// 2. dungeon coverage among same-faction routes (base files and -opt files counted separately)
for (const opt of [false, true]) {
  const set = Object.entries(routes).filter(([f]) => f.endsWith('-opt.json') === opt);
  for (const fac of new Set(set.map(([, R]) => R.fac))) {
    const rs = set.filter(([, R]) => R.fac === fac), cnt = {};
    const has = R => new Set(R.steps.filter(s => s.dq).map(s => s.dq));
    for (const [, R] of rs) for (const d of has(R)) cnt[d] = (cnt[d] || 0) + 1;
    for (const [f, R] of rs) { const h = has(R), left = R.left || {};
      for (const d in cnt) if (cnt[d] * 2 >= rs.length && !h.has(d) && !NOTFOR.test(left['dun:' + d] || ''))
        bad.push(`${f}: no ${d} run (${cnt[d]} of ${rs.length} ${fac} routes have it)`); }
  }
}
if (bad.length) { console.log(bad.length + ' problems:\n' + bad.join('\n')); process.exit(1); }
console.log('route-lost: ' + Object.keys(routes).length + ' route files, nothing lost without a reason, every common dungeon on every route');
