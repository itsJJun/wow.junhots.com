#!/usr/bin/env node
// Left-out reasons for quests this faction can never take (route-factionblock.cjs): each takeable quest that is off the
// route and blocked gets the faction reason in the route's 'left' map, in place of a reason that hides it ("needs X
// first, which the route leaves out", 19 Dec). Exits 1 if a blocked quest is ON a route.
//   node scripts/route-faction-left.cjs [route files ...]      (all route files when none named)
const fs = require('fs'), path = require('path'), FB = require('./route-factionblock.cjs');
const D = path.join(__dirname, '../public/level-route/data/routes'), T = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/route-takeable.json')));
const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(D).filter(f => f.endsWith('.json')).map(f => path.join(D, f));
let nf = 0, nq = 0, bad = 0;
for (const f of files) {
  const raw = fs.readFileSync(f, 'utf8'), R = JSON.parse(raw), fac = R.fac[0], B = FB.blocked(fac);
  const on = new Set(R.steps.filter(s => s.q).map(s => s.q)), L = R.left || (R.left = {});
  for (const q of on) if (B.has(q)) { console.log(path.basename(f) + ': ON the route but ' + B.get(q) + ' (' + q + ')'); bad++; }
  let n = 0;
  for (const q of (T.fac[fac] || []).concat(T.rc[R.race + '-' + R.cls] || [])) {
    if (on.has(q) || !B.has(q)) continue;
    const why = B.get(q); if (L[q] === why) continue;
    if (L[q] && /^(the other faction|not for this)/.test(L[q])) continue;
    L[q] = why; n++;
  }
  if (n) { fs.writeFileSync(f, JSON.stringify(R) + (raw.endsWith('\n') ? '\n' : '')); nf++; nq += n; }
}
console.log('faction reasons set: ' + nq + ' on ' + nf + ' route files' + (bad ? ', ' + bad + ' blocked quests ON a route' : ''));
process.exit(bad ? 1 : 0);
