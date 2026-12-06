// A hand-in with nothing to do before it, when the quest needs you to fetch something first (the guide thread, 4 Dec:
// Jun in game at Winter Frontier Fishery saw Accept then Turn in, with no Do line, as its fish come from no monster or
// spawn the route data knows). Adds the Do line right before the hand-in, at the hand-in's place:
//   fish / catch quests: buy at the AH (the ah tag), or fish them on that coast
//   battleground mark quests: win battlegrounds for the marks, marked "can skip" (op), no time counted for it
//   any other quest whose quest data has objectives (route-meta [8], e.g. talk to Squire Rowe, explore Northridge
//   Lumber Mill) and whose objective spot is at the hand-in (same map, within 5 map units): the objective, 60 s.
//   One whose objective is elsewhere is not guessed: it is printed and the script exits 1 (scripts/check-route-objectives.cjs
//   fails on it too), so the route data update places it by hand.
// Re-running is safe (a quest that already has a Do line before its hand-in is left as it is).
//   node scripts/route-nodo.cjs <route.json ...>
const fs = require('fs'), path = require('path');
const MQ = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'level-route', 'data', 'route-meta.json'))).quests;
const SKIP = { 1382: 1, 1385: 1, 5862: 1 };   // check-route-objectives.cjs EXEMPT (reputation hand-ins; 5862 goes in with PR 241)
const far = [];
const NEED = {
  91610: { ah: ['10 Winter Squid'] }, 89228: { ah: ['10 Winter Squid'] }, 1141: { ah: ['6 Darkshore Grouper'] },
};
const BG = { 8368: 'Warsong Gulch', 8426: 'Warsong Gulch', 8399: 'Warsong Gulch', 8400: 'Warsong Gulch',
  8370: 'Arathi Basin', 8374: 'Arathi Basin', 8393: 'Arathi Basin' };
let n = 0;
for (const f of process.argv.slice(2)) {
  const R = JSON.parse(fs.readFileSync(f)), st = R.steps, out = []; let k = 0;
  const did = new Set();
  const loot = new Set(st.filter(s => s.t === 'accept' && s.added === 'loot').map(s => s.q));
  st.forEach(s => {
    if (s.q && s.t === 'accept') did.delete(s.q);
    if (s.q && s.t === 'do') did.add(s.q);
    if (s.q && s.t === 'turnin' && !did.has(s.q) && (NEED[s.q] || BG[s.q])) {
      const d = { t: 'do', q: s.q, lv: s.lv, added: 'objective' };
      ['a', 'z', 'w'].forEach(x => { if (s[x] != null) d[x] = s[x]; });
      if (NEED[s.q]) { d.ah = NEED[s.q].ah; d.ds = 60; }
      else { d.tx = 'Win ' + BG[s.q] + ' for 3 Marks of Honor'; d.op = 1; s.op = 1; st.forEach(y => { if (y.q === s.q && y.t === 'accept') y.op = 1; }); }
      out.push(d); k++;
    } else if (s.q && s.t === 'turnin' && !did.has(s.q) && !s.op && !loot.has(s.q) && !SKIP[s.q] && ((MQ[s.q] || [])[8] || []).length && s.a) {
      const near = MQ[s.q][8].some(o => (o[1] || []).some(c => c[0] === s.a[0] && Math.hypot(c[1] - s.a[1], c[2] - s.a[2]) <= 5));
      if (!near) far.push(f.split('/').pop() + ' ' + s.q + ' ' + MQ[s.q][0]);
      else {
        const d = { t: 'do', q: s.q, lv: s.lv, added: 'objective', ds: 60 };
        ['a', 'z', 'w'].forEach(x => { if (s[x] != null) d[x] = s[x]; });
        out.push(d); k++;
      }
    }
    out.push(s);
  });
  if (k) { R.steps = out; fs.writeFileSync(f, JSON.stringify(R)); n += k; }
}
console.log('do lines added: ' + n);
if (far.length) { console.log('OBJECTIVE NOT AT THE HAND-IN, place by hand ' + far.length); far.forEach(x => console.log('  ' + x)); process.exit(1); }
