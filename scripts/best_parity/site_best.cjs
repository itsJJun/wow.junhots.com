// The website's "Best gear by level" (/item/?v=best) for every case scripts/check_best_parity.py asks for, read straight
// from the page's own pick(): the served db.js gets one test line (window.__BR = the rows), nothing else changes.
// The page runs with game files of the same character jj Gear is run as (addon_best.py): the class asked for, a race of
// that side the class can be (RACE, the same table), no professions, wearing nothing.
//   node site_best.cjs <public dir> <cases.json> <out.json>
//   cases.json: [[CLASS, spec, side 1|2, level, src[, professions]], ...]   (src: the From chips, db.js BSRC bits;
//   professions: "Engineering=120,Tailoring=300", none if left out)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(process.argv[2]), CASES = JSON.parse(fs.readFileSync(process.argv[3])), OUT = process.argv[4];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const HOOK = 'var rows = pick(), box = ';
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (/^\/(item|recipe)\/\d/.test(p)) p = '/' + p.split('/')[1] + '/';
      let f = path.join(ROOT, p);
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || /\.(jpg|png|webp|woff2)$/.test(f)) { rsp.writeHead(404); return rsp.end(); }
      let body = fs.readFileSync(f);
      if (p === '/assets/db.js') {
        const s = body.toString();
        if (s.split(HOOK).length !== 2) { console.error('db.js: the test hook "' + HOOK + '" is gone (bestPage draw)'); process.exit(2); }
        body = s.replace(HOOK, 'var rows = pick(); if (GAME) window.__BR = rows.map(function (r) { return r.c ? { name: r.name, id: r.c.x.id, lv: r.c.lv, sc: r.off && r.c.off != null ? r.c.off : r.c.sc, s: r.c.s } : { name: r.name, id: 0 }; }); var box = ');
      }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      rsp.end(body);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}
const RACE = { WARRIOR: [1, 2], PALADIN: [1, 5], HUNTER: [3, 2], ROGUE: [1, 2], PRIEST: [1, 5], SHAMAN: [3, 2], MAGE: [7, 8], WARLOCK: [1, 2], DRUID: [4, 6] };
const RN = { 1: 'Human', 2: 'Orc', 3: 'Dwarf', 4: 'NightElf', 5: 'Scourge', 6: 'Tauren', 7: 'Gnome', 8: 'Troll' };
(async () => {
  const srv = await serve(), BASE = `http://127.0.0.1:${srv.address().port}`;
  const br = await chromium.launch(), ctx = await br.newContext();
  await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());   // (only this checkout's files: nothing from the web can hang a page)
  await ctx.addInitScript(([RACE, RN]) => {
    const q = new URLSearchParams(location.search), cls = (q.get('cl') || '').toUpperCase(), fa = q.get('fa');
    const race = RN[(RACE[cls] || [0, 0])[fa === 'A' ? 0 : 1]] || '';
    const sk = (q.get('jjprof') || '').split(',').filter(Boolean).map(p => p.split('=')).map(([n, r]) => '["' + n + '"] = ' + (+r)).join(', ');
    const lua = 'GearSnapshotDB = { name = "Parity", realm = "Test", class = "' + cls + '", race = "' + race + '", level = 30, faction = "' + (fa === 'A' ? 'Alliance' : 'Horde') + '", gear = {}, skills = { ' + sk + ' } }';
    const stub = { get: k => Promise.resolve(k === 'snap' ? { data: new TextEncoder().encode(lua) } : null), sync: () => Promise.resolve(), linked: () => true };
    Object.defineProperty(window, 'wsFiles', { get: () => stub, set: () => {}, configurable: false });
  }, [RACE, RN]);
  const out = {}, queue = CASES.slice();
  async function worker() {
    const pg = await ctx.newPage();
    pg.on('pageerror', e => { console.error('page error: ' + e.message); process.exitCode = 3; });
    for (let c; (c = queue.shift());) {
      const [cl, sp, side, lv, src, prof] = c;   // (jjprof: only this test's game file reads it; the page ignores it)
      await pg.goto(`${BASE}/item/?v=best&cl=${cl.toLowerCase()}&sp=${sp}&lv=${lv}&fa=${side === 1 ? 'A' : 'H'}&src=${src}` + (prof ? '&jjprof=' + encodeURIComponent(prof) : ''), { waitUntil: 'domcontentloaded' });
      await pg.waitForFunction(() => window.__BR, null, { timeout: 60000 });
      out[c.join(':')] = await pg.evaluate(() => window.__BR);
    }
    await pg.close();
  }
  await Promise.all([1, 2].map(worker));   // (two pages: each holds the whole item pool)
  fs.writeFileSync(OUT, JSON.stringify(out));
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
