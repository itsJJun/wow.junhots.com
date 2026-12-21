// The website's stops for every route, a new character (nothing done, nothing saved): each stop's number (one numbering
// through the whole route, route page PR 392) and the route steps in it (row i and its merged rows), in the page's own
// grouping (its travel legs, flight master rows, dungeon stops). scripts/guide_addon.py bakes them into the Guide so
// its stops and their numbers are the page's (Guide 0.3.153, board 21 Dec); the Guide's stop_num_parity_test checks it.
//   REPO=<wow.junhots.com checkout> [ROUTES=a,b] [W=6] node scripts/guide_page_stops.cjs > page_stops.json
//   (needs playwright's chromium, as scripts/check-level-route.cjs)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const REPO = process.env.REPO || path.join(__dirname, '..'), PUB = REPO + '/public', D = PUB + '/level-route/data/';
const src = fs.readFileSync(REPO + '/scripts/check-level-route.cjs', 'utf8');
let HOOK = src.slice(src.indexOf('const HOOK = `') + 14, src.indexOf('  function loadSPF(text) {`;'));
HOOK = HOOK.replace(/\\\\/g, '\\');
HOOK += `
  window.__PS = { stops: function () { return stops.map(function (st) { var ii = []; st.rows.forEach(function (r) { if (r.k !== 'step' || r.i == null) return; ii.push(r.i); (r.more || []).forEach(function (m) { if (m.i != null) ii.push(m.i); }); }); return [st.num, ii]; }); },
    route: function () { return R && R.id; } };
  function loadSPF(text) {`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(PUB, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(PUB)) { r.writeHead(403); return r.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const ids = (process.env.ROUTES ? process.env.ROUTES.split(',') : fs.readdirSync(D + 'routes').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5))).sort();
(async () => {
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const PORT = srv.address().port;
  const b = await chromium.launch(); const out = {}, errs = [];
  const one = async id => {
    const R = JSON.parse(fs.readFileSync(D + 'routes/' + id + '.json')), opt = /-opt$/.test(id);
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.route('**/level-route/', async rt => { let s = fs.readFileSync(PUB + '/level-route/index.html', 'utf8'); s = s.replace('  function loadSPF(text) {', HOOK); await rt.fulfill({ status: 200, contentType: 'text/html', body: s }); });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(id + ': ' + e.message));
    await p.addInitScript(([r, cl, o]) => { localStorage.clear(); localStorage.setItem('lr.race', r); localStorage.setItem('lr.cls', cl); localStorage.setItem('lr.opt', o ? '1' : '0'); }, [R.race, R.cls, opt]);
    await p.goto('http://127.0.0.1:' + PORT + '/level-route/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__lrT && window.__lrT.qa(), null, { timeout: 90000 }); await p.waitForTimeout(200);
    const got = await p.evaluate(() => window.__PS.route()); if (got !== id) errs.push(id + ': page shows ' + got);
    out[id] = await p.evaluate(() => window.__PS.stops()); await ctx.close();
  };
  const q = ids.slice(), W = +(process.env.W || 6);
  await Promise.all(Array.from({ length: W }, async () => { while (q.length) { const id = q.shift(); try { await one(id); } catch (e) { errs.push(id + ': ' + e.message.split('\n')[0]); } } }));
  await b.close(); srv.close();
  let data = null; try { data = JSON.parse(fs.readFileSync(PUB + '/downloads/JunhotsGuide.json')).data; } catch (e) {}
  process.stdout.write(JSON.stringify({ data, routes: out }) + '\n');
  if (errs.length) process.exitCode = 1;
  console.error(Object.keys(out).length + ' routes' + (errs.length ? ', errors: ' + errs.slice(0, 5).join(' | ') : ''));
})();
