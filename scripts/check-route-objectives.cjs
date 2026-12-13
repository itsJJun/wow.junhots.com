// Every hand-in on the route has its objective as a step before it (Jun 5 Dec: "do it first" with no steps, twice,
// "what da fk i say it should never happen"). A quest whose quest data has objectives (kill, loot, talk, use) needs a
// Do line of it before its hand-in, so the page and the guide always have a step (with its stop's place) to send you
// to; else the hand-in can only say "not finished" / "do it first".
//   node scripts/check-route-objectives.cjs [route filter]      exits 1 on any hand-in without its objective line
// Not counted: a quest started by an item you loot (the accept line says added 'loot': the item is the objective), a
// quest marked can skip (op), and the quests in EXEMPT below, each with why.
const fs = require('fs'), path = require('path');
const D = path.join(process.env.PUB || path.join(__dirname, '..', 'public'), 'level-route', 'data');
const MQ = JSON.parse(fs.readFileSync(path.join(D, 'route-meta.json'))).quests;
const FILT = (process.argv[2] || '').split(',');
const EXEMPT = {
  1382: 'Strange Alliance: Friendly with the Gelkis, earned by the Gelkis quests the route does before it; the hand-in is the talk',
  1385: 'Brutal Politics: Friendly with the Magram, earned by the Magram quests the route does before it; the hand-in is the talk',
  5862: 'Scarlet Subterfuge: TODO, its "Speak to Myranda the Hag" line goes into the route data with the next route data update (PR 241)',
};
const bad = [], per = {}; let nT = 0, nR = 0;
for (const f of fs.readdirSync(path.join(D, 'routes')).sort()) {
  if (!f.endsWith('.json') || /-u[0-9a-f]{8}\.json$/.test(f) || !FILT.some(x => f.includes(x))) continue;
  const R = JSON.parse(fs.readFileSync(path.join(D, 'routes', f))), st = R.steps; nR++;
  const loot = new Set(st.filter(s => s.t === 'accept' && s.added === 'loot').map(s => s.q));
  st.forEach((s, i) => {
    if (s.t !== 'turnin' || !s.q || s.op || loot.has(s.q) || EXEMPT[s.q]) return;
    const m = MQ[s.q] || [], obj = m[8] || []; if (!obj.length) return; nT++;
    let a = -1; for (let j = i - 1; j >= 0; j--) if (st[j].q === s.q && st[j].t === 'accept') { a = j; break; }
    if (st.slice(a + 1, i).some(x => x.q === s.q && x.t === 'do')) return;
    const k = s.q + ' ' + (m[0] || ''); (per[k] = per[k] || []).push(f.replace('.json', '') + ' line ' + (i + 1));
  });
}
Object.keys(per).forEach(k => bad.push(k + ': ' + per[k].length + ' routes, e.g. ' + per[k][0] + ' (objectives: ' + (MQ[k.split(' ')[0]][8] || []).map(o => o[0]).join(', ') + ')'));
console.log(nR + ' route files, ' + nT + ' hand-ins with objectives checked');
console.log('HAND-INS WITHOUT THEIR OBJECTIVE LINE ' + bad.length); bad.forEach(x => console.log('  ' + x));
process.exit(bad.length ? 1 : 0);
