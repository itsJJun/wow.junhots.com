#!/usr/bin/env node
// Level route END check (24 Dec): a player who did the route's last quests before others (they followed the route from
// before an update) still gets a next step, and pressing Done from there works off every quest they have. The page used
// to stand at the route's end with nothing next: 13 of 56 routes for a level 59 from the routes before 24 December.
//   node scripts/check-level-route-end.cjs [route filter]      W=3
// Level 59, every quest of the route handed in but every other one of a stretch before the end; a third of those are in
// the log. Exits 1 on a missing next step, on a quest of the log left behind at the end, on a page error, or when the page
// says the route ends early although its last line is at 59 or higher.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const PUB = process.env.PUB || path.join(__dirname, '..', 'public'), D = PUB + '/level-route/data/', W = +(process.env.W || 3), F = (process.argv[2] || '').split(/[ ,]+/).filter(Boolean);
const HOOK = `
  window.__lrE = {
    ok: function () { return !!QA && !!R && rows.length > 0; },
    set: function (done, log) { logQ = new Map(); log.forEach(function (q) { logQ.set(q, { ready: false, obj: [], title: '' }); });
      snap = { name: 'T', level: 59, where: null, hearth: '', cls: R.cls, done: done, n: log.length, folded: false, at: '' }; ticks = {}; saveTicks();
      $('char').innerHTML = '<option>T</option>'; applyQuests(); },
    st: function () { return { next: !!hereStop, at: hereStop ? hereStop.ch.name + ' #' + hereStop.num : 'the end', gaps: $('gaps').textContent,
      left: Array.from(logQ.keys()).filter(function (q) { var m = M.quests[q]; return m && !(LOGST[q] && LOGST[q].st === 'far') && (m[1] || 0) > greyAt(59) && !doneQ.has(q) && !ticks['q' + q + ':turnin'] && !rows.some(function (r) { return r.k === 'step' && isDone(r) && stepsOf(r).some(function (s) { return s.t === 'turnin' && s.q === q; }); }); }) }; }
  };
  function loadSPF(text) {`;
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(PUB, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(PUB)) { r.writeHead(403); return r.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const ty = TY[path.extname(f)] || 'application/octet-stream'; r.writeHead(200, { 'content-type': ty });
  if (f === path.join(PUB, 'level-route', 'index.html')) return r.end(fs.readFileSync(f, 'utf8').replace('  function loadSPF(text) {', HOOK)); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const U = 'http://127.0.0.1:' + srv.address().port + '/level-route/';
  const ids = fs.readdirSync(D + 'routes').filter(f => f.endsWith('.json') && !f.endsWith('-opt.json')).map(f => f.slice(0, -5)).filter(x => !F.length || F.some(y => x.includes(y)));
  const b = await chromium.launch(), bad = []; let k = 0, presses = 0;
  await Promise.all(Array.from({ length: W }, async () => { for (;;) {
    const id = ids[k++]; if (!id) return; const rt = JSON.parse(fs.readFileSync(D + 'routes/' + id + '.json')), say = t => bad.push(id + ': ' + t);
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }), p = await ctx.newPage(); p.on('pageerror', e => say('page error ' + e.message));
    await p.addInitScript(([r, c]) => { localStorage.setItem('lr.race', r); localStorage.setItem('lr.cls', c); }, [rt.race, rt.cls]);
    await p.goto(U, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__lrE && window.__lrE.ok(), null, { timeout: 60000 });
    const ti = [...new Set(rt.steps.filter(s => s.t === 'turnin' && s.q).map(s => s.q))], n = ti.length, left = ti.filter((q, i) => i >= n * 0.86 && i < n * 0.94 && i % 2), log = left.filter((q, i) => i % 3 === 0);
    await p.evaluate(a => window.__lrE.set(a[0], a[1]), [ti.filter(q => !left.includes(q)), log]);
    let s = await p.evaluate(() => window.__lrE.st()), m = 0;
    if (!s.next) say(left.length + ' quests left, ' + log.length + ' of them in the log, and no next step');
    if (/ends near level/.test(s.gaps) && Math.max(...rt.steps.map(x => x.lv || 0)) >= 59.5) say('says "' + s.gaps + '"');
    while (s.next && m++ < 150) { await p.evaluate(() => document.getElementById('doneBtn').click()); s = await p.evaluate(() => window.__lrE.st()); }
    if (process.env.V) console.log(id, left.length, m, s.at); presses += m; if (s.next) say('still at ' + s.at + ' after 150 times Done');
    else if (s.left.length) say('the route ended with quests in the log it never handed in: ' + s.left.join(', '));
    await ctx.close(); } }));
  await b.close(); srv.close(); bad.sort().forEach(x => console.log('FAIL ' + x));
  console.log(ids.length + ' routes, ' + presses + ' times Done, ' + bad.length + ' problems'); process.exit(bad.length ? 1 : 0);
})();
