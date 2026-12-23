// Two kinds of wasted trips (Jun 30 Nov: Portents of Uldum, a flight back to Thunder Bluff for 470 xp when it opened on
// the visit before, and Seeing What Happens left for a later visit to the same NPC):
//  1. a city visit whose lines all fit the visit before to that city (pickups open by then, hand-ins with nothing left to
//     do): its lines move to the end of that visit and the trip is gone
//  2. a follow-up the hand-in NPC gives right after the hand-in, picked up only on a later visit: picked up right then
// Both only while the quest log stays at most LOG (35, the most any route held before; the game allows 40). s.bg line numbers follow the moves.
//   node scripts/route-citymerge.cjs <route.json ...>        moves the lines, prints what moved
//   require('./route-citymerge.cjs').find(R, META)           what still fits (for scripts/check-level-route.cjs)
const fs = require('fs'), path = require('path');
const CITY = { 1637: 1, 1638: 1, 1497: 1, 1519: 1, 1537: 1, 1657: 1 }, LOG = +(process.env.LOG || 35);
// (a quest that hangs on a drop you get less than half the time is not in most logs: not counted, as in route-audit.cjs)
function maxLog(st) { const has = new Set(); let mx = 0; st.forEach(s => { if (!s.q || s.rd && s.rd[1] > 0 && s.rd[1] < 50) return; if (s.t === 'accept') has.add(s.q); else if (s.t === 'turnin') has.delete(s.q); mx = Math.max(mx, has.size); }); return mx; }
function visits(st) {
  // (a pickup with no spot on a dungeon's visit starts from an item found inside, like The Unsent Letter: no city trip; CI 22 Dec)
  const city = s => s.a && CITY[s.a[0]] && !(s.t === 'accept' && s.dq && s.a[1] == null) ? s.a[0] : null, vis = []; let cur = null;
  st.forEach((s, i) => { const c = city(s); if (c) { if (cur && cur.c === c && i - cur.e <= 2) cur.e = i; else vis.push(cur = { c, b: i, e: i }); }
    else if (s.a && s.a[1] != null || s.t === 'hearth' || s.t === 'fp') cur = null; });
  return vis;
}
const noSpot = s => !!(s && s.t !== 'section' && !(s.a && s.a[1] != null) && s.q);
// the lines of visit v can all be done at the end of visit p
function fits(st, M, p, v) {
  if (noSpot(st[v.e + 1])) return false;   // the next line has no spot of its own: it is done where this visit is
  const lines = st.slice(v.b, v.e + 1); if (!lines.length || lines.some(s => !s.q || !['accept', 'turnin'].includes(s.t))) return false;
  const tinAt = q => st.findIndex(s => s.t === 'turnin' && s.q === q), lv = st[p.e].lv || 0;
  return lines.every((s, k) => { const m = M[s.q]; if (!m) return false;
    if (s.t === 'accept') { const pre = q => { const j = tinAt(q); return j >= 0 && j <= p.e || lines.slice(0, k).some(x => x.t === 'turnin' && x.q === q); };
      return lv >= (m[2] || 0) && m[9][0].every(pre) && (!m[9][1].length || m[9][1].some(pre)); }
    const acc = st.findIndex(x => x.t === 'accept' && x.q === s.q), inV = lines.slice(0, k).some(x => x.t === 'accept' && x.q === s.q);
    if (!inV && !(acc >= 0 && acc <= p.e)) return false;
    const dos = st.map((x, j) => x.t === 'do' && x.q === s.q ? j : -1).filter(j => j >= 0);
    if (dos.length) return dos.every(j => j <= p.e);
    return !(m[8] || []).length || m[6] === 'talk';   // objectives with no line of their own: they may be done on the way, keep it
  });
}
// a later pickup the hand-in NPC gives right after a hand-in
function follow(st, M) {
  const out = [];
  st.forEach((s, i) => {
    if (s.t !== 'turnin' || !s.q || !M[s.q] || !s.a) return;
    const npc = M[s.q][4];
    st.forEach((a, j) => {
      if (j <= i + 1 || a.t !== 'accept' || !a.q || !M[a.q] || M[a.q][3] !== npc) return;
      const m = M[a.q], p = m[9], done = q => st.findIndex(x => x.t === 'turnin' && x.q === q) <= i && st.some(x => x.t === 'turnin' && x.q === q);
      if (!(p[0].includes(s.q) || p[1].includes(s.q))) return;   // opened by this hand-in
      if ((st[i].lv || 0) < (m[2] || 0) || !p[0].every(done) || p[1].length && !p[1].some(done)) return;
      if (!a.a || a.a[0] !== s.a[0] || Math.hypot(a.a[1] - s.a[1], a.a[2] - s.a[2]) > 1) return;   // the same NPC spot
      if (noSpot(st[j + 1])) return;   // a line with no spot of its own right after it is done here
      // only a pickup on a later visit: you leave the place in between (a line elsewhere in the zone or another zone)
      if (!st.slice(i + 1, j).some(x => x.a && x.a[1] != null && (x.a[0] !== s.a[0] || Math.hypot(x.a[1] - s.a[1], x.a[2] - s.a[2]) > 5))) return;
      out.push({ i, j, q: a.q, from: s.q });
    });
  });
  return out;
}
// the route with st[from..from+n) moved right after st[to], or null when the quest log would grow past LOG
function moved(st, from, to, n) {
  const blk = st.slice(from, from + n), nx = st.slice(0, from).concat(st.slice(from + n)), at = nx.indexOf(st[to]) + 1;
  nx.splice(at, 0, ...blk); return maxLog(nx) > Math.max(LOG, maxLog(st)) ? null : nx;
}
const endAt = (st, i) => { const t = st[i]; let e = i; while (e + 1 < st.length && st[e + 1].a && st[e + 1].a[0] === t.a[0] && Math.hypot(st[e + 1].a[1] - t.a[1], st[e + 1].a[2] - t.a[2]) <= 1) e++; return e; };
// what still fits (and the quest log allows)
function find(R, M) {
  const st = R.steps, out = [], vis = visits(st);
  vis.forEach((v, k) => { const p = vis.slice(0, k).reverse().find(x => x.c === v.c); if (p && fits(st, M, p, v) && moved(st, v.b, p.e, v.e - v.b + 1)) out.push({ kind: 'trip', i: v.b, q: st[v.b].q, lines: st.slice(v.b, v.e + 1).map(s => s.t + ' ' + s.q).join(', ') }); });
  follow(st, M).forEach(x => { if (moved(st, x.j, endAt(st, x.i), 1)) out.push({ kind: 'follow', i: x.j, q: x.q, lines: 'accept ' + x.q + ' (after hand-in ' + x.from + ')' }); });
  return out;
}
function fix(R, M) {
  const old = R.steps.slice(); let done = [], st = R.steps;
  const tryMove = (from, to, n, why) => {   // move st[from..from+n) right after st[to]
    const nx = moved(st, from, to, n); if (!nx) return false;
    st.slice(from, from + n).forEach(s => { s.lv = st[to].lv; }); R.steps = st = nx; done.push(why); return true;
  };
  for (let guard = 0; guard < 400; guard++) {
    const vis = visits(st); let did = false;
    for (let k = vis.length - 1; k >= 0 && !did; k--) { const v = vis[k], p = vis.slice(0, k).reverse().find(x => x.c === v.c);
      if (p && fits(st, M, p, v)) did = tryMove(v.b, p.e, v.e - v.b + 1, 'trip ' + st.slice(v.b, v.e + 1).map(s => s.t[0] + s.q).join(','));
      if (did) break; }
    if (!did) for (const x of follow(st, M)) {
      // after the hand-in and the lines at the same NPC right after it
      if (tryMove(x.j, endAt(st, x.i), 1, 'follow a' + x.q + ' after t' + x.from)) { did = true; break; } }
    if (!did) break;
  }
  // s.bg: the same line, now at its new number
  st.forEach(s => { if (s.bg != null) { const j = st.indexOf(old[s.bg]); if (j < 0) delete s.bg; else s.bg = j; } });
  return done;
}
module.exports = { find, fix, maxLog };
if (require.main === module) {
  const M = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/level-route/data/route-meta.json'))).quests;
  let n = 0, t = 0, f = 0;
  for (const file of process.argv.slice(2)) { const R = JSON.parse(fs.readFileSync(file)), mv = fix(R, M); n += mv.length; mv.forEach(x => x.startsWith('trip') ? t++ : f++);
    if (process.env.V) mv.forEach(x => console.log(path.basename(file), x));
    if (mv.length) fs.writeFileSync(file, JSON.stringify(R)); }
  console.log('moved: trips folded ' + t + ', follow-ups picked up at the hand-in ' + f);
}
