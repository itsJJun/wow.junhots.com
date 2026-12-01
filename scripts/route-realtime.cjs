#!/usr/bin/env node
// Quest objective times from real play (Jun 30 Nov: Gordunni Cobalt 38 s in the model, 15+ min in game; The Scrimshank
// Redemption 8 s). Gear Snapshot's track saves a line each time a quest's objective counts up ("o") and when it is
// ready ("r"), plus your position every 2 s while you move. Real objective time = first count-up to ready, without
// breaks (8+ minutes with no line at all: logged out or away). Only quests worked on alone count (at most 2 count-ups
// of other quests and no hand-in in that time), and only ones with 2+ count-ups (one count-up and ready at once says nothing).
//   node scripts/route-realtime.cjs read <GearSnapshot.lua ...>     writes scripts/data/real-times.json
//   node scripts/route-realtime.cjs apply <route.json ...>           uses it on the routes' objective lines
// apply: a quest whose model time is under half or over twice the real one gets the real time on its objective lines
// (split as the model split it); those lines get dr = 1.
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'data', 'real-times.json'), GAP = 480;
const [cmd, ...files] = process.argv.slice(2);
if (cmd === 'read') {
  const all = {};
  for (const f of files) {
    const L = fs.readFileSync(f, 'utf8'), i = L.indexOf('["track"]'), seg = L.slice(i, i + 4e6);
    const ev = [...seg.matchAll(/"(\d+),(\w),(\d+),-?\d+,-?[\d.]+,-?[\d.]+[^"]*"/g)].map(m => [+m[1], m[2], +m[3]]).sort((a, b) => a[0] - b[0]);
    const act = [...new Set(ev.map(e => e[0]).concat([...seg.matchAll(/"(\d+),-?\d+,-?[\d.]+,-?[\d.]+,\d+,[\d.]+"/g)].map(m => +m[1])))].sort((a, b) => a - b);
    const active = (a, b) => { let s = 0, last = a; for (const t of act) { if (t < a) continue; if (t > b) break; const d = t - last; if (d <= GAP) s += d; last = t; } const d = b - last; return s + (d <= GAP ? d : 0); };
    const by = {}; ev.forEach(([t, k, q]) => (by[q] = by[q] || []).push([t, k]));
    for (const q in by) {
      const o = by[q].filter(e => e[1] === 'o').map(e => e[0]), r = by[q].filter(e => e[1] === 'r').map(e => e[0]);
      if (o.length < 2 || !r.length) continue;
      const a = Math.min(...o), b = Math.min(...r); if (b <= a) continue;
      const other = ev.filter(e => e[2] !== +q && e[1] === 'o' && e[0] >= a && e[0] <= b).length;
      if (other > 2 || ev.some(e => e[2] !== +q && e[1] === 't' && e[0] > a && e[0] < b)) continue;   // (a hand-in elsewhere: you left)
      const s = active(a, b); if (s < 60) continue;
      (all[q] = all[q] || []).push(s);
    }
  }
  const q = {}; Object.keys(all).sort((a, b) => a - b).forEach(k => { const v = all[k].sort((a, b) => a - b); q[k] = v[v.length >> 1]; });
  fs.writeFileSync(OUT, JSON.stringify({ src: 'Gear Snapshot tracks (real play): first objective count-up to ready, breaks of 8+ min left out', q }) + '\n');
  console.log('quests timed', Object.keys(q).length);
} else if (cmd === 'apply') {
  const RT = JSON.parse(fs.readFileSync(OUT, 'utf8')).q;
  let nf = 0, nq = 0;
  for (const f of files) {
    const R = JSON.parse(fs.readFileSync(f, 'utf8')), byQ = {};
    R.steps.forEach(s => { if (s.t === 'do' && s.q && RT[s.q] != null && !s.in) (byQ[s.q] = byQ[s.q] || []).push(s); });
    let ch = 0;
    for (const q in byQ) {
      const L = byQ[q], real = RT[q], m = L.reduce((x, s) => x + (s.ds || 0), 0);
      if (L.every(s => s.dr) || m >= real / 2 && m <= real * 2) continue;
      if (m > 0) { let left = real; L.forEach((s, k) => { const v = k === L.length - 1 ? left : Math.round(real * (s.ds || 0) / m); s.ds = v; s.dr = 1; left -= v; }); }
      else { L[0].ds = real; L[0].dr = 1; }
      ch++; if (process.env.SHOW) console.log(path.basename(f), q, m, '->', real);
    }
    if (ch) { fs.writeFileSync(f, JSON.stringify(R)); nf++; nq += ch; }
  }
  console.log('route files changed', nf, 'quest times set', nq);
} else { console.log('usage: read <GearSnapshot.lua ...> | apply <route.json ...>'); process.exit(1); }
