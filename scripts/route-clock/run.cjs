#!/usr/bin/env node
// Hours of our routes on the route clock (clock.js), old and new always in the same run.
//   node scripts/route-clock/run.cjs [origin/main]     table: that version | the files here, to 60 and to 20, per class
//   node scripts/route-clock/run.cjs --check           CI: hours.json must be what the clock says of the route files here
//   node scripts/route-clock/run.cjs --write           counts the changed routes again and writes hours.json
//   node scripts/route-clock/run.cjs --dir DIR --to 20 other routes ({id, race, cls, steps} or RestedXP's {ev}) : one line each
// ONLY=<part of a route name>, W=<how many at once>
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const ROOT = path.join(__dirname, '../..'), DIR = 'public/level-route/data/routes', OUT = __dirname + '/hours.json', V = require('./version.json').version;
const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i < 0 ? null : A.splice(i, 2)[1]; }, flag = k => { const i = A.indexOf(k); if (i >= 0) A.splice(i, 1); return i >= 0; };
const parse = (id, txt) => { const j = JSON.parse(txt), p = id.split('-'); let steps = j.steps; if (j.ev) steps = require('./rxpev.js')(j.ev).map(e => ({ t: e[0], q: e[1] })); return { id, race: p[1], cls: p[2], steps }; };
if (process.send && process.env.CLOCK_CHILD) {   // a worker: one route at a time
  const { clock } = require('./clock.js');
  process.on('message', m => { const R = parse(m.id, m.txt), r = {}; for (const t of m.to) r[t] = clock(R, t); process.send({ k: m.k, r }); });
} else (async () => {
  const check = flag('--check'), write = flag('--write'), dir = opt('--dir'), to = opt('--to'), ref = A[0] || 'origin/main', tos = to ? [+to] : [60, 20], only = process.env.ONLY || '';
  const ids = fs.readdirSync(dir || path.join(ROOT, DIR)).filter(f => /^[a-zA-Z]+-[A-Za-z]+-[A-Za-z]+\.json$/.test(f) && f.includes(only)).map(f => f.slice(0, -5));
  const here = id => fs.readFileSync(path.join(dir || path.join(ROOT, DIR), id + '.json'), 'utf8'), there = id => { try { return cp.execFileSync('git', ['show', ref + ':' + DIR + '/' + id + '.json'], { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { return null; } };
  // (only what the clock reads: a change of words or level numbers is no new route)
  const hash = txt => crypto.createHash('sha1').update(JSON.stringify(JSON.parse(txt).steps.map(s => [s.t, s.q, s.w, s.acc, s.L, s.X, s.secs]))).digest('hex').slice(0, 12);
  const jobs = [], got = {}, add = (k, id, txt) => txt && jobs.push({ k, id, txt, to: tos });
  let old = {}; try { old = JSON.parse(fs.readFileSync(OUT)); } catch (e) { }
  if (check || write) { for (const id of ids) { const t = here(id), o = (old.routes || {})[id]; if (old.version !== V || !o || o[2] !== hash(t) || process.env.ALL) add(id, id, t); } }
  else for (const id of ids) { add('new ' + id, id, here(id)); if (!dir) add('old ' + id, id, there(id)); }
  const run = () => new Promise((done, no) => { let i = 0, n = 0; if (!jobs.length) return done(); const W = Math.min(+process.env.W || os.cpus().length, jobs.length);
    const start = () => { const c = cp.fork(__filename, [], { env: Object.assign({}, process.env, { CLOCK_CHILD: '1' }), execArgv: ['--max-old-space-size=3000'] }); const next = () => { if (i < jobs.length) c.send(jobs[i++]); else c.disconnect(); }; c.on('message', m => { got[m.k] = m.r; if (++n === jobs.length) done(); next(); if (n === 1) for (let k = 1; k < W; k++) start(); }); c.on('exit', x => { if (x) no(new Error('clock worker exit ' + x)); }); next(); };
    start(); });   // (the first worker writes the walking times between fixed places, the others read them)
  await run();
  const av = l => l.length ? (l.reduce((a, b) => a + b, 0) / l.length).toFixed(2) : '-', T20 = l => l.filter(id => !/Skyborne/.test(id));   // (to 20 without Skyborne: RestedXP has no start for them)
  if (check || write) {
    const R = {}; let bad = [];
    for (const id of ids) { const o = (old.routes || {})[id], g = got[id]; if (g) { const n = [g[60].h, g[20].h]; if (check && (!o || Math.abs(o[0] - n[0]) > 0.02 || Math.abs(o[1] - n[1]) > 0.02)) bad.push(id + ': the clock says ' + n.join(' and ') + ' h, hours.json ' + (o ? o.slice(0, 2).join(' and ') : 'nothing')); R[id] = n.concat(hash(here(id))); } else R[id] = o; }
    const a60 = av(ids.map(id => R[id][0])), a20 = av(T20(ids).map(id => R[id][1]));
    console.log('clock version ' + V + ': ' + ids.length + ' routes, ' + jobs.length + ' counted now; to level 60 ' + a60 + ' h on average, to level 20 ' + a20 + ' h');
    // a change to the clock is a new version, in a pull request of its own (board, 23 Dec: four averages for the same routes in one week)
    if (check && process.env.BASE) { const f = cp.execFileSync('git', ['diff', '--name-only', process.env.BASE + '...HEAD'], { cwd: ROOT, maxBuffer: 1 << 26 }).toString().split('\n'), c = f.filter(x => /^scripts\/route-clock\//.test(x) && !/(hours|restedxp|version)\.json$|run\.cjs$|\.md$/.test(x));
      let v0 = 0; try { v0 = JSON.parse(cp.execFileSync('git', ['show', process.env.BASE + ':scripts/route-clock/version.json'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })).version; } catch (e) { }
      if (c.length && v0 && V <= v0) bad.push('the clock changed (' + c.join(', ') + ') and is still version ' + V);
      if ((c.length || V !== v0) && f.some(x => x.startsWith(DIR))) bad.push('the clock and the routes change in one pull request: the clock goes first, on its own'); }
    if (check) { bad.forEach(b => console.log('  ' + b)); if (bad.length) { console.log('PROBLEMS ' + bad.length + ': run node scripts/route-clock/run.cjs --write, and put old and new in the pull request (node scripts/route-clock/run.cjs origin/main)'); process.exit(1); } }
    else if (!only) fs.writeFileSync(OUT, '{\n  "version": ' + V + ',\n  "average": { "to60": ' + a60 + ', "to20": ' + a20 + ' },\n  "routes": {\n' + ids.map(id => '    "' + id + '": ' + JSON.stringify(R[id])).join(',\n') + '\n  }\n}\n');
    return;
  }
  if (dir) { for (const id of ids) console.log(id, tos.map(t => JSON.stringify(got['new ' + id][t])).join(' ')); console.log('average', tos.map(t => av(ids.map(id => got['new ' + id][t].h))).join(' ')); return; }
  const C = {}; ids.forEach(id => (C[id.split('-')[2]] = C[id.split('-')[2]] || []).push(id));
  const g = (k, id, t) => got[k + ' ' + id] && got[k + ' ' + id][t].h, line = (nm, l) => { const l2 = T20(l), c = (k, t, L) => { const v = L.map(id => g(k, id, t)).filter(v => v != null); return av(v).padStart(7); }; console.log('| ' + nm.padEnd(24) + ' | ' + tos.map(t => c('old', t, t === 20 ? l2 : l) + ' | ' + c('new', t, t === 20 ? l2 : l)).join(' | ') + ' |'); };
  console.log('Hours on route clock version ' + V + ' (' + ref + ' | here)'); console.log('| | ' + tos.map(t => 'to ' + t + ' old | to ' + t + ' new').join(' | ') + ' |\n|---|' + '---:|'.repeat(2 * tos.length));
  for (const c of Object.keys(C).sort()) line(c + ' (' + C[c].length + ')', C[c]); line('all (' + ids.length + ')', ids); if (process.env.EACH) ids.forEach(id => line(id.split('-').slice(1).join(' '), [id]));
  const slow = ids.filter(id => tos.some(t => g('old', id, t) != null && g('new', id, t) > g('old', id, t) + 0.02)); console.log('slower than before: ' + (slow.map(id => id.split('-').slice(1).join(' ')).join(', ') || 'none'));
})().catch(e => { console.error(e); process.exit(1); });
