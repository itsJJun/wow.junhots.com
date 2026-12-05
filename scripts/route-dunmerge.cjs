// A dungeon's quests in one visit (Jun 5 Dec at Kargath: "all the inside dungeon quests should be done together with
// other dungeon quests when it's ready"; the Orc Warlock route went into Blackrock Depths for Commander Gor'shak, came
// out, went back in for KILL ON SIGHT: Dark Iron Dwarves alone, then again for its second part). The lines of a
// later visit to a dungeon (s.dun) move into an earlier visit to it when each one is ready there:
//   - its pickup is before that visit (or in it), its pre-quests are handed in by then, and for a hand-in inside the
//     dungeon its objectives are done by then;
//   - or its pickup is in the zone you come from just before that visit (Kargath before Blackrock Depths), the
//     pickup's pre-quests are done by then and your level is high enough for it: the pickup moves there too;
//   - the two visits are at most 1.5 levels apart (the route keeps a dungeon for later levels on purpose: Scarlet
//     Monastery's wings, Stratholme's second run);
//   - class quest lines never move (their parts stay whole).
// Only a whole visit moves (a visit less); a visit with a line that can't come along stays as it is (the next part
// of a chain whose hand-in is outside, a pickup elsewhere): moving part of it saves no trip.
//   node scripts/route-dunmerge.cjs <route.json ...>     moves them, prints what (then route-remap.cjs for saved ticks)
//   require('./route-dunmerge.cjs').find(R)              the lines that could still go in an earlier visit (for checks)
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..', 'public', 'level-route', 'data');
const MQ = JSON.parse(fs.readFileSync(path.join(D, 'route-meta.json'))).quests;
const GAMEREQ = require('./route-gamereq.cjs');
const WIN = 1.5;
const pre = q => (MQ[q] || [])[9] || [[], []];
const minLv = q => (MQ[q] || [])[2] || 0;
const stop = s => !!s.q || ['fp', 'hearth', 'bind', 'section'].includes(s.t);
// each dungeon's visits: runs of its lines (lines with no quest in between join the run; a line of another dungeon
// next door, Blackrock Depths inside a Lower Blackrock Spire visit, keeps both runs open and marks them mixed)
function visits(st) {
  const V = {}; let open = {};
  st.forEach((s, i) => {
    if (s.dun) { let r = open[s.dun]; if (!r) { r = open[s.dun] = { d: s.dun, start: i, end: i, last: i, ix: [], mixed: false }; (V[s.dun] = V[s.dun] || []).push(r); }
      r.ix.push(i); r.last = i; r.end = i;
      for (const d in open) if (d !== s.dun) { open[d].mixed = true; r.mixed = true; } }
    else if (stop(s)) open = {}; else for (const d in open) open[d].end = i;
  });
  return V;
}
// which lines of visit v could go at the end of visit u: [[line, pickup to move with it or -1], ...]
function fits(st, u, v, cq) {
  const tin = new Set(), acc = new Set(), out = [];
  for (let k = 0; k <= u.last; k++) { const s = st[k]; if (!s.q) continue; if (s.t === 'turnin') tin.add(s.q); if (s.t === 'accept') acc.add(s.q); }
  const tinS = new Set([...tin].filter(q => st.findIndex(x => x.q === q && x.t === 'turnin') < u.start));   // (handed in before the visit starts: for a pickup you pull)
  const pOk = (q, T) => { const p = pre(q); return p[0].every(y => T.has(y)) && (!p[1].length || p[1].some(y => T.has(y))); };
  let k0 = u.start - 1; while (k0 >= 0 && !st[k0].q) k0--;
  const zFrom = k0 >= 0 ? st[k0].z : null, lvU = st[u.last].lv;
  const doneDo = q => st.every((x, k) => !(x.q === q && x.t === 'do' && k > u.last && !out.some(o => o[0] === k)));
  for (const i of v.ix) {
    const s = st[i], q = s.q; if (!q || cq.has(q)) continue;
    if (s.t === 'accept') { if (pOk(q, tin) && minLv(q) <= lvU) { acc.add(q); out.push([i, -1]); } continue; }
    let p = -1;
    if (!acc.has(q)) {   // the pickup comes after the visit: it moves to just before it if it is in the zone you come from
      p = st.findIndex(x => x.q === q && x.t === 'accept');
      if (p < 0 || p < u.start || st[p].dun || st[p].z !== zFrom || !pOk(q, tinS) || minLv(q) > st[u.start].lv || out.some(o => o[1] === p)) continue;
    }
    if (s.t === 'turnin' && !doneDo(q)) continue;
    acc.add(q); if (s.t === 'turnin') tin.add(q);
    out.push([i, p]);
  }
  return out;
}
function plan(R) {
  const st = R.steps, cq = new Set(GAMEREQ.classQuests ? GAMEREQ.classQuests(R) : []), V = visits(st);
  for (const d of Object.keys(V)) {
    const vs = V[d];
    for (let b = 1; b < vs.length; b++) {
      for (let a = 0; a < b; a++) {
        if (st[vs[b].start].lv - st[vs[a].last].lv > WIN || vs[a].mixed || vs[b].mixed) continue;   // (a mixed visit stays as it is)
        // only a trip saved: in between, a line out in the world (not just another dungeon next door, Blackrock
        // Mountain: Lower Blackrock Spire with The Love Potion's hand-in in Blackrock Depths in between)
        if (!st.slice(vs[a].last + 1, vs[b].start).some(x => x.q && !x.dun)) continue;
        const f = fits(st, vs[a], vs[b], cq);
        if (f.length && f.length === vs[b].ix.filter(i => st[i].q).length) return { u: vs[a], f };   // (all of it: a visit less)
      }
    }
  }
  return null;
}
function find(R) {
  const S = JSON.parse(JSON.stringify(R.steps)), out = [];
  for (let n = 0; n < 500; n++) { const p = plan({ steps: S, race: R.race, cls: R.cls }); if (!p) break;
    p.f.forEach(([i]) => out.push({ i, q: S[i].q, d: S[i].dun })); apply(S, p); }
  return out;
}
// move the lines in, and a pulled pickup next to the line before the visit that is nearest to it (the same NPC: Eye of
// Mugg's giver stands with A Small Favor's); s.bg line numbers follow
function apply(st, p) {
  const old = st.slice(), u = p.u, mv = new Set(), anchor = new Map();
  let k0 = u.start - 1; while (k0 >= 0 && !st[k0].q) k0--;
  const zF = k0 >= 0 ? st[k0].z : null; let k1 = k0; while (k1 > 0 && (st[k1 - 1].z === zF || !st[k1 - 1].q && !stop(st[k1 - 1]))) k1--;
  const d = (x, y) => x.a && y.a && x.a[1] != null && y.a[1] != null ? Math.hypot(x.a[1] - y.a[1], x.a[2] - y.a[2]) : 1e9;
  p.f.forEach(([i, a]) => { mv.add(i); if (a < 0) return; mv.add(a);
    let best = k0, bd = Infinity; for (let k = k0; k >= k1; k--) if (st[k].q && st[k].z === zF) { const e = d(st[k], st[a]); if (e < bd - 1e-9) { bd = e; best = k; } }
    st[a].lv = st[best].lv; (anchor.get(best) || anchor.set(best, []).get(best)).push(st[a]); });
  const lvU = st[u.last].lv, ins = p.f.map(([i]) => Object.assign(st[i], { lv: lvU })), out = [];
  old.forEach((s, k) => { if (!mv.has(k)) out.push(s); (anchor.get(k) || []).forEach(x => out.push(x)); if (k === u.last) ins.forEach(x => out.push(x)); });
  st.length = 0; out.forEach(s => st.push(s));
  st.forEach(s => { if (s.bg != null) { const j = st.indexOf(old[s.bg]); if (j < 0) delete s.bg; else s.bg = j; } });
}
function fix(R) {
  let moved = 0, pulled = 0; const what = [];
  for (let n = 0; n < 500; n++) { const p = plan(R); if (!p) break;
    p.f.forEach(([i, a]) => { moved++; if (a >= 0) pulled++; what.push(R.steps[i].dun + ': ' + R.steps[i].t + ' ' + R.steps[i].q + (a >= 0 ? ' (pickup too)' : '')); });
    apply(R.steps, p); }
  return { moved, pulled, what };
}
module.exports = { find, fix, visits };
if (require.main === module) {
  let m = 0, pl = 0;
  for (const f of process.argv.slice(2)) {
    const R = JSON.parse(fs.readFileSync(f)), o = fix(R);
    if (o.moved) { fs.writeFileSync(f, JSON.stringify(R)); console.log(f.split('/').pop(), 'moved', o.moved, 'pickups', o.pulled, process.env.V ? '\n  ' + o.what.join('\n  ') : ''); m += o.moved; pl += o.pulled; }
  }
  console.log('dungeon lines moved into an earlier visit', m, 'pickups moved with them', pl);
}
