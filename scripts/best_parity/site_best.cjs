// The website's "Best gear by level" (/item/?v=best) for every case scripts/check_best_parity.py asks for, read straight
// from the page's own pick(): the served db.js gets one test line (window.__BR = the rows), nothing else changes.
// The page runs with game files of the same character jj Gear is run as (addon_best.py): the class asked for, a race of
// that side the class can be (RACE, the same table), no professions, wearing nothing (unless the case says what is worn: then the rows as the page shows them, yours where it wins).
//   node site_best.cjs <public dir> <cases.json> <out.json>
//   cases.json: [[CLASS, spec, side 1|2, level, src[, professions]], ...]   (src: the From chips, db.js BSRC bits;
//   professions: "Engineering=120,Tailoring=300", none if left out; then {inventory slot: item id} worn, at that level)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(process.argv[2]), CASES = JSON.parse(fs.readFileSync(process.argv[3])), OUT = process.argv[4];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const HOOK = 'var rows = pick(), box = ', KEPT = 'var hasPr = !!PRI;';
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
        for (const h of [HOOK, KEPT]) if (s.split(h).length !== 2) { console.error('db.js: the test hook "' + h + '" is gone (bestPage draw)'); process.exit(2); }
        body = s.replace(KEPT, 'if (GAME) window.__BB = rows.map(function (r) { var f = function (b) { return b ? [b.c.x.id, b.c.roll || "", b.pct == null ? null : b.pct, b.mate ? b.mate.x.id : 0, b.second ? 1 : 0] : null; }; return { name: r.name, id: r.c ? r.c.x.id : 0, sure: f(r.beside), more: f(r.more), alone: f(r.alone), all: r.all ? [r.all.c[0].x.id, r.all.c.map(function (c) { return c.x.id; }).join(" "), r.all.pct, 0, 0] : null }; }); if (showYou) window.__BK = rows.map(function (r) { return { name: r.name, id: r.c ? r.c.x.id : 0, keep: r.keep !== undefined, pick: r.keep ? r.keep.x.id : 0, mate: !!r.mate, up: r.keep === undefined && r.sum && r.you ? [r.sum, r.you.sc] : null, step: r.whole ? [r.whole.sid, r.whole.done ? 1 : 0, r.whole.pct == null ? -1e9 : r.whole.pct, r.whole.left.map(function (c) { return c.x.id; }).join(" ")] : null }; }); ' + KEPT).replace(HOOK, 'var rows = pick(); if (GAME) window.__BR = rows.map(function (r) { return r.c ? { name: r.name, id: r.c.x.id, lv: r.c.lv, sc: r.off && r.c.off != null ? r.c.off : r.c.sc, s: r.c.s } : { name: r.name, id: 0 }; }); var box = ');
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
    const gear = (q.get('jjworn') || '').split(',').filter(Boolean).map(p => p.split('=').map(Number));
    const lua = 'GearSnapshotDB = { name = "Parity", realm = "Test", class = "' + cls + '", race = "' + race + '", level = ' + (gear.length ? +q.get('lv') : 30) + ', faction = "' + (fa === 'A' ? 'Alliance' : 'Horde') + '", gear = { ' + gear.map(([k, id]) => '[' + k + '] = { id = ' + id + ' }').join(', ') + ' }, skills = { ' + sk + ' } }';
    const stub = { get: k => Promise.resolve(k === 'snap' ? { data: new TextEncoder().encode(lua) } : null), sync: () => Promise.resolve(), linked: () => true };
    Object.defineProperty(window, 'wsFiles', { get: () => stub, set: () => {}, configurable: false });
  }, [RACE, RN]);
  const out = {}, queue = CASES.slice();
  async function worker() {
    const pg = await ctx.newPage();
    pg.on('pageerror', e => { console.error('page error: ' + e.message); process.exitCode = 3; });
    for (let c; (c = queue.shift());) {
      const [cl, sp, side, lv, src, prof, worn, turn] = c, key = c.slice(0, 6).concat(worn ? 'worn' : [], turn || []).join(':');   // (jjprof, jjworn: only this test's game file reads it; the page ignores it)
      await pg.goto(`${BASE}/item/?v=best&cl=${cl.toLowerCase()}&sp=${sp}&lv=${lv}&fa=${side === 1 ? 'A' : 'H'}&src=${src}` + (prof ? '&jjprof=' + encodeURIComponent(prof) : '') + (worn ? '&jjworn=' + Object.entries(worn).map(e => e.join('=')).join(',') : ''), { waitUntil: 'domcontentloaded' });
      await pg.waitForFunction(w => w ? window.__BK : window.__BR, !!worn, { timeout: 60000 });
      out[key] = await pg.evaluate(w => w ? window.__BK : window.__BR, !!worn);
      out[key + '|beside'] = await pg.evaluate(() => window.__BB);
    }
    await pg.close();
  }
  await Promise.all([1, 2].map(worker));   // (two pages: each holds the whole item pool)
  fs.writeFileSync(OUT, JSON.stringify(out));
  await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
