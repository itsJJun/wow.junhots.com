#!/usr/bin/env node
// Whole-site checks that run on EVERY pull request, whatever files changed (Jun 4 Dec: "this cant happen again").
// Several threads edit the site, so each bug Jun reported gets a check here that no later change can quietly undo.
//   node scripts/check-site.cjs            serves public/ itself and checks it
//   BASE=https://wow.junhots.com/ node scripts/check-site.cjs   checks a running site instead
// Checks (each one is a bug Jun hit):
//   errors   every page opens with no script errors and no missing file (pictures in its styles too)
//   reload   "Load game files" works again and again without refreshing the page (3 Dec, 4 Dec x2):
//            on EVERY page with the menu: close it, reopen it with the button, Pick WTF folder (3 times, newer files each
//            time) and single-file Load (twice, same file); each page loads site.js once; each page's own Load
//            buttons twice with the same file, a linked WoW folder's Refresh 3 times,
//            and a pick that lands after the menu was redrawn while the file picker was open
//   quests   the Quests page (4 Dec): every quest listed, name search, filters kept in the address and after a reload,
//            sorting, and a game file ticks done quests and sets the class
//   search   the site search (4 Dec): on every page, "/" and the Search button open it, it finds dungeons and quests, Enter opens
//   bronze   no dark text on a bronze or gold chosen button (3 Dec, Level route part tabs)
// Synthetic save files only (the repo is public): nothing of a real player's is used.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', 'public');
const fails = [];
const fail = (check, page, msg) => { fails.push(`${check} ${page}: ${msg}`); console.log(`  ✗ ${check} ${page}: ${msg}`); };
const ok = (check, page, msg) => console.log(`  ✓ ${check} ${page}${msg ? ': ' + msg : ''}`);

// ---- a tiny static server for public/ (what the Worker serves, minus its own routes) ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.zip': 'application/zip', '.txt': 'text/plain', '.xml': 'text/xml' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      let f = path.join(ROOT, p);
      if (!f.startsWith(ROOT)) { rsp.writeHead(403); return rsp.end(); }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) { rsp.writeHead(404); return rsp.end('not found'); }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

// ---- synthetic save files ----
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'site-check-'));
const WTF = path.join(TMP, 'WTF'), CHAR_SV = path.join(WTF, 'Account', 'TEST', 'Realm', 'Testchar', 'SavedVariables');
fs.mkdirSync(CHAR_SV, { recursive: true });
fs.mkdirSync(path.join(WTF, 'Account', 'TEST', 'SavedVariables'), { recursive: true });
const snapText = t => `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 20,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = ${t},\n` +
  `["quests"] = {\n["done"] = {\n783,\n789,\n},\n["log"] = {\n},\n["inLog"] = 0,\n["logTime"] = ${t},\n["doneTime"] = ${t},\n},\n}\n`;
const guideText = t => `JunhotsGuideCharDB = {\n["name"] = "Testchar",\n["t"] = ${t},\n}\n`;
function writeSaves(round) {
  const t = 1795000000 + round * 3600, when = new Date(Date.now() - (20 - round) * 60000);
  for (const [n, txt] of [['GearSnapshot.lua', snapText(t)], ['JunhotsGuide.lua', guideText(t)]]) {
    const f = path.join(CHAR_SV, n); fs.writeFileSync(f, txt); fs.utimesSync(f, when, when);
  }
}
const SINGLE = path.join(TMP, 'GearSnapshot.lua');
fs.writeFileSync(SINGLE, snapText(1795000000));

const meta = pg => pg.evaluate(() => { try { return JSON.parse(localStorage.getItem('ws.files') || '{}'); } catch (e) { return {}; } });
const toastText = pg => pg.evaluate(() => { const t = document.querySelector('#wsToast'); return t && !t.hidden ? t.textContent : ''; });
const clearToast = pg => pg.evaluate(() => { const t = document.querySelector('#wsToast'); if (t) { t.textContent = ''; t.hidden = true; } });
const menuOpen = pg => pg.evaluate(() => { const p = document.querySelector('#wsPop'); return !!p && !p.hidden; });
// Like a visitor: close the menu if it is open (Esc), then open it with the "Load game files" button. Never reuse an open
// menu: the 4 Dec bug only showed on the SECOND open (two copies of site.js, one opened the menu and the other shut it).
async function openMenu(pg) {
  if (await menuOpen(pg)) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(150); }
  if (await menuOpen(pg)) { await pg.mouse.click(5, 895); await pg.waitForTimeout(150); }
  const b = pg.locator('[data-ws-files]:visible').first();
  if (!await b.count()) return false;
  await b.click(); await pg.waitForTimeout(250);
  return menuOpen(pg);
}
async function choose(pg, locator, files) {
  // 10 s: a busy machine can take over 4 s to open the picker; a failed click must not leave the wait unhandled
  const w = pg.waitForEvent('filechooser', { timeout: 10000 });
  try { await locator.click(); } catch (e) { w.catch(() => {}); throw e; }
  const ch = await w; await ch.setFiles(files);
}
async function until(pg, fn, ms = 6000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await pg.waitForTimeout(150); } return false; }

function pages() {
  const out = [''];
  for (const d of fs.readdirSync(ROOT)) {
    if (['assets', 'data', 'downloads', 'admin'].includes(d)) continue;
    if (fs.existsSync(path.join(ROOT, d, 'index.html'))) out.push(d + '/');
  }
  return out;
}

(async () => {
  let srv = null, BASE = process.env.BASE;
  if (!BASE) { srv = await serve(); BASE = `http://127.0.0.1:${srv.address().port}/`; }
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const newPage = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pg = await ctx.newPage();
    pg.errs = []; pg.missing = [];
    pg.on('pageerror', e => pg.errs.push(e.message.slice(0, 200)));
    // a page's own file that is not there (Level route's upgrade arrow was a 404 for a week, 27 Nov - 4 Dec)
    pg.on('response', r => { const u = r.url(); if (r.status() === 404 && u.startsWith(BASE) && !/\/api\//.test(u)) pg.missing.push(u.slice(BASE.length - 1)); });
    await pg.addInitScript(() => { window.__chg = {}; document.addEventListener('change', e => { const t = e.target; if (t && t.type === 'file' && t.id) window.__chg[t.id] = (window.__chg[t.id] || 0) + 1; }, true); });
    // the site's own price feeds are not part of these checks
    await pg.route(/\/api\//, r => r.fulfill({ status: 404, body: '' }));
    return pg;
  };
  const list = pages();

  // ---- errors: every page opens cleanly ----
  console.log('errors: every page opens with no script errors');
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    // the style rules' pictures load only when something uses them: ask for every url() in the page's own styles
    const urls = await pg.evaluate(() => { const out = new Set(); for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; }
      for (const r of rules) { const t = r.cssText || ''; for (const m of t.matchAll(/url\(["']?(\/[^"')]+)["']?\)/g)) out.add(m[1]); } } return [...out]; });
    for (const u of urls) { const st = await pg.evaluate(async u => { try { return (await fetch(u, { method: 'HEAD' })).status; } catch (e) { return 0; } }, u); if (st === 404) pg.missing.push(u + ' (style)'); }
    // each shared script once (4 Dec: Level route listed site.js twice, so "Load game files" worked once per refresh)
    const twice = await pg.evaluate(() => ['site.js', 'npc.js', 'search.js'].filter(f => document.querySelectorAll(`script[src$="/assets/${f}"]`).length > 1));
    if (twice.length) pg.errs.push('loads ' + twice.join(', ') + ' more than once');
    pg.errs.length ? fail('errors', '/' + p, pg.errs.join(' | ')) : pg.missing.length ? fail('errors', '/' + p, 'missing files: ' + [...new Set(pg.missing)].slice(0, 5).join(', ')) : ok('errors', '/' + p);
    await pg.context().close();
  }

  // ---- worker: pages the Cloudflare Worker makes (only on a real site: BASE=<preview or live URL>) ----
  if (process.env.BASE) {
    console.log('worker: quest pages made by the Worker');
    for (const [p, want] of [['quest/783', /\/quest\/783\/[a-z0-9-]+$/], ['quest/4201/the-love-potion', /\/quest\/4201\/the-love-potion$/]]) {
      const pg = await newPage();
      const r = await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
      const h1 = await pg.evaluate(() => { const h = document.querySelector('h1'); return h ? h.textContent.trim() : ''; });
      const why = !r || r.status() !== 200 ? 'status ' + (r && r.status()) : !want.test(new URL(pg.url()).pathname) ? 'ended at ' + pg.url() : !h1 ? 'no title' : pg.errs.length ? pg.errs.join(' | ') : pg.missing.length ? 'missing files: ' + [...new Set(pg.missing)].slice(0, 5).join(', ') : '';
      why ? fail('worker', '/' + p, why) : ok('worker', '/' + p, h1.slice(0, 40));
      await pg.context().close();
    }
    const pg = await newPage(), r = await pg.goto(BASE + 'quest/99999999/none', { waitUntil: 'load' });
    r && r.status() === 404 ? ok('worker', '/quest/99999999', 'unknown quest gives 404') : fail('worker', '/quest/99999999', 'unknown quest gave ' + (r && r.status()));
    await pg.context().close();
  }

  // ---- reload: menu Pick WTF folder, 3 rounds with newer files ----
  console.log('reload: on every page with the menu, close and reopen it and Pick WTF folder 3 times, no page refresh');
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    if (!await pg.locator('[data-ws-files]:visible').count()) { await pg.context().close(); continue; }   // (pages without the button)
    let last = null, good = 0;
    for (let i = 1; i <= 3; i++) {
      writeSaves(i); await clearToast(pg);
      if (!await openMenu(pg)) { fail('reload', '/' + p, i === 1 ? 'the Load game files menu did not open' : `round ${i}: the menu did not open again after it was closed`); break; }
      try { await choose(pg, pg.locator('#wsPop label:has([data-ws-dir])'), WTF); } catch (e) { fail('reload', '/' + p, `round ${i}: the folder picker did not open`); break; }
      const loaded = await until(pg, async () => /Loaded/.test(await toastText(pg)) && (await meta(pg)).snap && (await meta(pg)).snap.mod !== last);
      if (!loaded) { fail('reload', '/' + p, `round ${i}: nothing loaded (toast: "${await toastText(pg)}")`); break; }
      last = (await meta(pg)).snap.mod; good++;
    }
    if (good === 3) ok('reload', '/' + p, 'menu closed and reopened, Pick WTF folder x3');
    await pg.context().close();
  }

  // ---- reload: the menu redrawn while the picker was open ----
  {
    const p = 'level-route/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    writeSaves(5); await openMenu(pg);
    const w = pg.waitForEvent('filechooser', { timeout: 10000 });
    await pg.locator('#wsPop label:has([data-ws-dir])').click();
    const ch = await w;
    // the menu closes and opens again (redrawn) before the visitor picks the folder
    const b = pg.locator('[data-ws-files]:visible').first(); await b.click(); await pg.waitForTimeout(150); await b.click(); await pg.waitForTimeout(150);
    await ch.setFiles(WTF);
    (await until(pg, async () => /Loaded/.test(await toastText(pg)))) ? ok('reload', '/' + p, 'pick after the menu was redrawn') : fail('reload', '/' + p, 'a pick made while the menu was redrawn loaded nothing');
    await pg.context().close();
  }

  // ---- reload: the menu's single-file Load, same file twice, menu closed in between, every page ----
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    if (!await pg.locator('[data-ws-files]:visible').count()) { await pg.context().close(); continue; }
    let good = 0;
    for (let i = 1; i <= 2; i++) {
      await clearToast(pg);
      if (!await openMenu(pg)) { fail('reload', '/' + p, `single file round ${i}: the menu did not open`); break; }
      await pg.evaluate(() => { const d = document.querySelector('#wsPop details.ws-single'); if (d) d.open = true; });
      try { await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), SINGLE); } catch (e) { fail('reload', '/' + p, `single file round ${i}: no picker`); break; }
      if (await until(pg, async () => /Your character/.test(await toastText(pg)))) good++; else { fail('reload', '/' + p, `single file round ${i}: nothing loaded`); break; }
    }
    if (good === 2) ok('reload', '/' + p, 'single-file Load x2, same file');
    await pg.context().close();
  }

  // ---- reload: every page's own Load buttons, same file twice ----
  const OWN = ['file', 'gearfile', 'knownFile', 'bagFile', 'questieFile', 'spfFile', 'guideFile', 'snapFile'];
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    const ids = await pg.evaluate(OWN => OWN.filter(id => { const i = document.getElementById(id); return i && i.type === 'file' && document.querySelector(`label[for="${id}"]`); }), OWN);
    for (const id of ids) {
      const lab = pg.locator(`label[for="${id}"]:visible`).first();
      if (!await lab.count()) continue;
      let n = 0;
      for (let i = 1; i <= 2; i++) {
        try { await choose(pg, pg.locator(`label[for="${id}"]:visible`).first(), SINGLE); } catch (e) { break; }
        await pg.waitForTimeout(400);
        n = await pg.evaluate(id => window.__chg[id] || 0, id);
      }
      n >= 2 ? ok('reload', '/' + p, `own Load #${id} x2, same file`) : fail('reload', '/' + p, `own Load #${id}: the same file picked twice loaded ${n} time(s)`);
    }
    await pg.context().close();
  }

  // ---- reload: linked WoW folder (Chrome), Refresh 3 times ----
  {
    const p = 'level-route/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' });
    const put = async (round) => pg.evaluate(async ([s, g]) => {
      const root = await navigator.storage.getDirectory();
      let d = await root.getDirectoryHandle('WTF', { create: true });
      for (const n of ['Account', 'TEST', 'Realm', 'Testchar', 'SavedVariables']) d = await d.getDirectoryHandle(n, { create: true });
      for (const [n, t] of [['GearSnapshot.lua', s], ['JunhotsGuide.lua', g]]) { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(t); await w.close(); }
    }, [snapText(1795000000 + round * 3600) + '-- ' + 'x'.repeat(round), guideText(1795000000 + round * 3600)]);
    let good = 0;
    try {
      await put(0);
      await pg.evaluate(async () => {
        const h = await (await navigator.storage.getDirectory()).getDirectoryHandle('WTF');
        await new Promise((res, rej) => { const r = indexedDB.open('ws-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'key' });
          r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); t.objectStore('files').put({ key: 'dir', handle: h, name: 'WTF' }); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; }; });
        localStorage.setItem('ws.dir', 'WTF');
      });
      await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(1500);
      let last = ((await meta(pg)).snap || {}).size;
      for (let i = 1; i <= 3; i++) {
        await put(i); await clearToast(pg); await openMenu(pg);
        const r = pg.locator('#wsPop [data-ws-refresh]');
        if (!await r.count()) { fail('reload', '/' + p, 'linked folder: no Refresh button'); break; }
        await r.click();
        if (!await until(pg, async () => /Refreshed/.test(await toastText(pg)) && ((await meta(pg)).snap || {}).size !== last)) { fail('reload', '/' + p, `linked folder Refresh round ${i}: nothing new loaded (toast: "${await toastText(pg)}")`); break; }
        last = (await meta(pg)).snap.size; good++;
      }
    } catch (e) { fail('reload', '/' + p, 'linked folder: ' + e.message.slice(0, 120)); }
    if (good === 3) ok('reload', '/' + p, 'linked folder Refresh x3');
    await pg.context().close();
  }

  // ---- light: Sell spare mats on a first visit downloads nothing it cannot show yet ----
  console.log('light: Sell spare mats waits for your bags before the heavy downloads');
  {
    const p = 'sell-spare-mats/', pg = await newPage(), heavy = [];
    pg.on('request', r => { if (/\/api\/blizh?\?|\/profession-leveling\//.test(r.url())) heavy.push(r.url().replace(/^https?:\/\/[^/]+/, '')); });
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(2000);
    const frame0 = await pg.evaluate(() => document.querySelectorAll('iframe[src="/profession-leveling/"]').length);
    if (heavy.length || frame0) fail('light', '/' + p, 'first visit (no files) still loads ' + (heavy.join(', ') || 'the planner frame'));
    else ok('light', '/' + p, 'first visit: no planner frame, no price history');
    writeSaves(7); await openMenu(pg);
    try {
      await choose(pg, pg.locator('#wsPop label:has([data-ws-dir])'), WTF);
      const framed = await until(pg, () => pg.evaluate(() => document.querySelectorAll('iframe[src="/profession-leveling/"]').length === 1));
      framed ? ok('light', '/' + p, 'bags loaded: the planner frame starts, once') : fail('light', '/' + p, 'bags loaded but the planner frame never started');
    } catch (e) { fail('light', '/' + p, 'folder pick: ' + e.message.slice(0, 120)); }
    await pg.context().close();
  }

  // ---- update: the side panel says when a newer addon is out ----
  console.log('update: addon versions and the side panel Update tag');
  {
    const { execFileSync } = require('child_process');
    const vers = {};
    for (const n of ['GearSnapshot', 'JunhotsGuide']) {
      try {
        const want = JSON.parse(fs.readFileSync(path.join(ROOT, 'downloads', n + '.json'), 'utf8')).addon;
        const toc = execFileSync('unzip', ['-p', path.join(ROOT, 'downloads', n + '.zip'), `${n}/${n}.toc`]).toString();
        const has = (/^## Version:\s*(\S+)/m.exec(toc) || [])[1];
        vers[n] = has;
        want === has ? ok('update', '/downloads/' + n, `${n}.json says ${want}, same as the zip`) : fail('update', '/downloads/' + n, `${n}.json says ${want} but the zip is ${has}`);
      } catch (e) { fail('update', '/downloads/' + n, e.message.slice(0, 120)); }
    }
    const tagFor = async (extra, kind = 'snap', text = snapText(1795000000).replace('GearSnapshotDB = {\n', 'GearSnapshotDB = {\n' + extra)) => {
      const pg = await newPage();
      await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(600);
      const f = path.join(TMP, 'upd', kind === 'snap' ? 'GearSnapshot.lua' : 'JunhotsGuide.lua'); fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, text);
      await openMenu(pg);
      await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
      await choose(pg, pg.locator(`#wsPop label:has([data-ws-kind="${kind}"])`), f);
      await until(pg, async () => /Loaded/.test(await toastText(pg)));
      await pg.keyboard.press('Escape');
      await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-fstat a.ws-upd')), 3000);
      const tag = await pg.evaluate(() => { const a = document.querySelector('.ws-fstat a.ws-upd'); return a ? a.getAttribute('href') : ''; });
      await pg.context().close(); return tag;
    };
    const old = await tagFor('');
    old === '/downloads/GearSnapshot.zip' ? ok('update', '/gear-upgrades/', 'a file from an old Gear Snapshot shows Update') : fail('update', '/gear-upgrades/', `no Update tag for an old Gear Snapshot file (got "${old}")`);
    const cur = await tagFor(`\t["addon"] = "${vers.GearSnapshot}",\n`);
    cur === '' ? ok('update', '/gear-upgrades/', 'the newest Gear Snapshot shows no Update') : fail('update', '/gear-upgrades/', 'Update shown although the file is from the newest Gear Snapshot');
    const g = await tagFor('', 'guide', 'JunhotsGuideCharDB = {\n\t["name"] = "Testchar",\n\t["site"] = {\n\t\t["addon"] = "0.1.0",\n\t},\n}\n');
    g === '/downloads/JunhotsGuide.zip' ? ok('update', '/gear-upgrades/', 'a file from an old Junhots Guide shows Update') : fail('update', '/gear-upgrades/', `no Update tag for an old Junhots Guide file (got "${g}")`);
  }

  // ---- quests: the Quests page lists every quest, its filters work and stay in the address, your game file marks done ----
  console.log('quests: the Quests list, its filters and your done quests');
  {
    const pg = await newPage(), rows = () => pg.evaluate(() => document.querySelectorAll('#hqList tbody tr').length);
    const count = () => pg.evaluate(() => { const b = document.querySelector('.hq-cnt b'); return b ? +b.textContent.replace(/\D/g, '') : 0; });
    await pg.goto(BASE + 'quest/?fac=', { waitUntil: 'load' });
    await until(pg, async () => await count() > 3000, 10000);
    const all = await count();
    all > 3000 && await rows() === 100 ? ok('quests', '/quest/', `${all} quests, first 100 shown`) : fail('quests', '/quest/', `list shows ${all} quests, ${await rows()} rows`);
    await pg.fill('#hqFlt .hq-find input', 'love potion');
    await until(pg, async () => await count() < all);
    const names = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.nm a')].map(a => a.textContent));
    names.includes('The Love Potion') ? ok('quests', '/quest/', 'typing a name finds The Love Potion') : fail('quests', '/quest/', 'typing "love potion" gave ' + names.slice(0, 3).join(', '));
    await pg.fill('#hqFlt .hq-find input', '');
    await pg.click('#hqFlt [data-k="1"]');
    await until(pg, async () => await count() < all);
    const dn = await count(), url = pg.url();
    dn > 100 && dn < all / 3 && /[?&]k=1\b/.test(url) ? ok('quests', '/quest/', `Dungeon filter: ${dn} quests`) : fail('quests', '/quest/', `Dungeon filter gave ${dn} of ${all} (address ${url})`);
    await pg.reload({ waitUntil: 'load' }); await until(pg, async () => await count() > 0, 10000);
    const kept = await pg.evaluate(() => { const b = document.querySelector('#hqFlt [data-k="1"]'); return b && b.classList.contains('on'); });
    kept && await count() === dn ? ok('quests', '/quest/', 'filters stay after a reload') : fail('quests', '/quest/', `after a reload: Dungeon ${kept ? 'on' : 'off'}, ${await count()} quests`);
    await pg.click('#hqList th [data-s="xp"]');
    const xp = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.xp')].slice(0, 5).map(t => +t.textContent.replace(/\D/g, '')));
    xp.length === 5 && xp.every((v, i) => !i || xp[i - 1] >= v) ? ok('quests', '/quest/', 'XP sort puts the most XP first') : fail('quests', '/quest/', 'XP sort gave ' + xp.join(', '));
    // your game file: done quests get a tick, class quests follow your class
    await pg.goto(BASE + 'quest/?fac=&q=threat+within', { waitUntil: 'load' }); await until(pg, async () => await count() > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), SINGLE);
    await until(pg, async () => /Loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    const done = await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('#hqList tr')].some(r => /A Threat Within/.test(r.textContent) && r.querySelector('.hq-done'))), 5000);
    const who = await pg.evaluate(() => (document.querySelector('.hq-cnt') || {}).textContent || '');
    done && /Warlock/.test(who) ? ok('quests', '/quest/', 'game file: done quest ticked, class from the file') : fail('quests', '/quest/', `game file: tick ${done ? 'shown' : 'missing'}, count line "${who}"`);
    pg.errs.length ? fail('quests', '/quest/', pg.errs.join(' | ')) : ok('quests', '/quest/', 'no script errors');
    await pg.context().close();
  }

  // ---- search: the site search on every page ("/", Ctrl+K or the Search button) ----
  console.log('search: one box finds tools, dungeons, zones and quests from any page');
  {
    const dj = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons', 'data', 'dungeons.json'), 'utf8')).d.map(x => x.s).join();
    const sj = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'search.json'), 'utf8')).d.map(x => x[1]).join();
    dj === sj ? ok('search', '/data/search.json', 'same dungeons as the Dungeons page') : fail('search', '/data/search.json', 'out of date: run python3 scripts/search_index.py');
    const noBtn = list.filter(p => !/data-ws-search/.test(fs.readFileSync(path.join(ROOT, p, 'index.html'), 'utf8')));
    noBtn.length ? fail('search', '/', 'no Search button on ' + noBtn.join(', ')) : ok('search', '/', 'Search button on every page');
    const pg = await newPage(), shown = () => pg.evaluate(() => { const b = document.querySelector('.ws-search'); return !!b && !b.hidden; });
    const first = () => pg.evaluate(() => { const a = document.querySelector('.ws-sres a.on'); return a ? a.getAttribute('href') : ''; });
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(600);
    await pg.keyboard.press('/');
    (await until(pg, shown, 5000)) ? ok('search', '/gear-upgrades/', '"/" opens the search') : fail('search', '/gear-upgrades/', '"/" did not open the search');
    await pg.keyboard.type('deadmines');
    await until(pg, async () => (await first()) === '/dungeons/#the-deadmines', 8000);
    (await first()) === '/dungeons/#the-deadmines' ? ok('search', '/gear-upgrades/', 'finds The Deadmines first') : fail('search', '/gear-upgrades/', 'top result for "deadmines": ' + await first());
    await pg.keyboard.press('Escape');
    !(await shown()) ? ok('search', '/gear-upgrades/', 'Esc closes it') : fail('search', '/gear-upgrades/', 'Esc did not close it');
    await pg.click('.ws-side [data-ws-search]'); await until(pg, shown, 3000);
    await pg.keyboard.type('love potion');
    await until(pg, async () => /^\/quest\/4201\//.test(await first()), 8000);
    await pg.keyboard.press('Enter');
    await until(pg, async () => /\/quest\/4201\//.test(pg.url()), 5000);
    /\/quest\/4201\//.test(pg.url()) ? ok('search', '/gear-upgrades/', 'Search button, then Enter opens The Love Potion') : fail('search', '/gear-upgrades/', 'Enter on "love potion" went to ' + pg.url());
    const errs = pg.errs.filter(e => !/Transition was aborted/.test(e));   // (Chrome's page-change animation cut short by the navigation itself)
    errs.length ? fail('search', '/gear-upgrades/', errs.join(' | ')) : ok('search', '/gear-upgrades/', 'no script errors');
    await pg.context().close();
  }

  // ---- bronze: no dark text on a chosen (bronze or gold) control ----
  console.log('bronze: chosen buttons and tabs keep light text');
  const lum = c => { let m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(c), k = 255; if (!m) { m = /color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)/.exec(c); k = 1; } if (!m) return null; const f = v => { v /= k; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3]); };
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    const bad = await pg.evaluate(() => {
      const out = [];
      const solid = el => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none') return null; const b = cs.backgroundColor; const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(b) || /color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?/.exec(b); if (m && (m[4] === undefined || +m[4] > 0.5)) return b; } return 'rgb(17,14,11)'; };
      document.querySelectorAll('[aria-pressed="true"], [aria-selected="true"], .on, .tab.on, button.on').forEach(el => {
        if (!el.offsetParent) return;
        const text = c => { const cs = getComputedStyle(c); return !/rgba\([^)]*,\s*0\)/.test(cs.color) && cs.visibility !== 'hidden'; };
        el.querySelectorAll('*').forEach(c => { if (text(c) && c.childNodes.length && [...c.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) out.push([c.tagName + '.' + c.className, getComputedStyle(c).color, solid(c)]); });
        if (text(el) && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) out.push([el.tagName + '.' + el.className, getComputedStyle(el).color, solid(el)]);
      });
      return out;
    });
    let n = 0;
    for (const [what, fg, bg] of bad) {
      if (!bg) continue;   // (on art or a gradient: not measured)
      const a = lum(fg), b = lum(bg); if (a == null || b == null) continue;
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 3) { n++; if (n <= 3) fail('bronze', '/' + p, `${what} text ${fg} on ${bg} (contrast ${ratio.toFixed(1)})`); }
    }
    if (!n) ok('bronze', '/' + p);
    await pg.context().close();
  }

  await browser.close(); if (srv) srv.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails.length ? `\n${fails.length} problem(s):\n` + fails.join('\n') : '\nAll site checks passed.');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
