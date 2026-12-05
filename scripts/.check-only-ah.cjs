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
//            sorting, and a game file ticks done quests and sets the class; Zones by level: ranges, faction, a zone opens its quests
//   items    item and recipe pages (5 Dec): an item page shows the game's tooltip, where to get it and what it is for;
//            "Upgrade for you?" against what your game file wears; the Items list filters and keeps them in the address;
//            a recipe page counts the cost to craft and ticks a recipe your game file knows; the Recipes list per profession
//   search   the site search (4 Dec): on every page, "/" and the Search button open it, it finds dungeons, quests and items, Enter opens
//   fixed    one check per site bug Jun reported before 4 Dec (Gear upgrades items, duplicates, AH house, blank saves;
//            Profession leveling Silk Cloth, rows add up, trend tile, skill 300 = Done; Felblood Soul Bag; hover cards;
//            account-wide Auctionator; character GearSnapshot; linked folder re-reads), from the 4 Dec audit
//   talents  the Talent planner's build order (4 Dec): a level per point in click order, kept in the shared link
//   chain    a quest page's chain (4 Dec, Jun saw "The Rise of the Machines › The Rise of the Machines"): numbered steps in
//            order, a repeated name says Part N of M, any-order steps share a number, long chains fold, your file ticks done
//   gather   the Gathering map (5 Dec): herbs and ores per zone, real ground tiles on zoom, shared spots, picks kept in the
//            address, skill colours from your file
//   updates  the Updates list stays newest first (5 Dec)
//   home     the home page's All tools cards (5 Dec): one per tool in the side menu, each with its fact, no text cut off
//   crest    every tool page: its icon in the gold ring by the title, the faded zone art behind it and never over it (5 Dec)
//   gearbar  Gear upgrades: every row the same height, the jump bar is solid and never covers what you scroll to (5 Dec)
//   bronze   no dark text on a bronze or gold chosen button (3 Dec, Level route part tabs)
//   who      Who plays (5 Dec): the census by faction, class, race and level, filters in the address, your file marks you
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
      if (/^\/quest\/\d+(\/[^/]*)?$/.test(p)) p = '/quest/index.html';   // the Worker's own quest page route
      if (/^\/(item|recipe)\/\d/.test(p)) p = '/' + p.split('/')[1] + '/';   // the Worker serves these from the list page's shell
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
// for the "fixed" checks: a character with a worn item and two professions, and the same file saved during a loading screen
const gearText = (t, blank) => `GearSnapshotDB = {\n["name"] = "Testchar",\n["realm"] = "${blank ? '' : 'Forever'}",\n["level"] = 40,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = ${t},\n` +
  (blank ? `["gear"] = {\n},\n` : `["talents"] = {\n},\n["gear"] = {\n[9] = {\n["id"] = 6550,\n["name"] = "Soldier's Wristguards",\n},\n},\n` +
  `["skills"] = {\n["Tailoring"] = 300,\n["Enchanting"] = 120,\n},\n["recipes"] = {\n["Tailoring"] = {\n["rank"] = 300,\n["max"] = 300,\n["t"] = ${t},\n["known"] = {\n[2385] = "Brown Linen Vest",\n},\n},\n` +
  `["Enchanting"] = {\n["rank"] = 120,\n["max"] = 150,\n["t"] = ${t},\n["known"] = {\n[7418] = "Enchant Bracer - Minor Health",\n},\n},\n},\n`) + `}\n`;
const GEAR = path.join(TMP, 'gear', 'GearSnapshot.lua'), BLANK = path.join(TMP, 'blank', 'GearSnapshot.lua');
fs.mkdirSync(path.dirname(GEAR)); fs.mkdirSync(path.dirname(BLANK));
fs.writeFileSync(GEAR, gearText(1795100000)); fs.writeFileSync(BLANK, gearText(1795200000, true));
fs.writeFileSync(SINGLE, snapText(1795000000));
// gathering map: a character with Herbalism 150 and Mining 80
const GATHER = path.join(TMP, 'gather', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(GATHER));
fs.writeFileSync(GATHER, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 30,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795300000,\n["gear"] = {\n},\n["skills"] = {\n["Herbalism"] = 150,\n["Mining"] = 80,\n},\n}\n`);
// a level 15 Orc with Ragefire Chasm quests: one done, one in the log, one ready to hand in (Dungeons "Ready?", 5 Dec)
const DUNQ = path.join(TMP, 'dunq', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(DUNQ));
fs.writeFileSync(DUNQ, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 15,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795300000,\n["gear"] = {\n},\n` +
  `["quests"] = {\n["done"] = {\n5723,\n},\n["log"] = {\n{\n["id"] = 5722,\n},\n{\n["id"] = 5728,\n["ready"] = true,\n},\n},\n["inLog"] = 2,\n["logTime"] = 1795300000,\n["doneTime"] = 1795300000,\n},\n}\n`);
{ const d = new Date(Date.now() - 86400e3); fs.utimesSync(SINGLE, d, d); }   // (the older file of the 24 Nov check)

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

  // ---- spells: Class spells (5 Dec, wowf.io idea #13): every class, Forever vs Classic, your class and level from your file ----
  console.log('spells: Class spells');
  {
    const pg = await newPage();
    const st = () => pg.evaluate(() => ({ h1: (document.querySelector('.cs-head h1') || {}).textContent, rows: document.querySelectorAll('.cs-sp').length,
      lv: document.querySelectorAll('.cs-lv').length, tags: [...document.querySelectorAll('.cs-sp .cs-tag')].map(t => t.textContent),
      open: [...document.querySelectorAll('.cs-sp.open')].map(o => ({ n: o.querySelector('.cs-nm b').textContent, tx: (o.querySelector('.cs-tx') || {}).textContent || '',
        cl: (o.querySelector('.cs-cl p') || {}).textContent || '', marks: o.querySelectorAll('.cs-tx mark').length, rk: o.querySelectorAll('.cs-rks button').length })),
      totals: document.querySelectorAll('.cs-lv h2 em').length, you: (document.querySelector('.cs-you') || {}).textContent || '',
      sel: (document.querySelector('.cs-cls [aria-selected="true"]') || {}).title, wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    await pg.goto(BASE + 'class-spells/?c=warlock&s=shadow-bolt', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    let s = await st(), sb = s.open[0] || {};
    s.h1 === 'Warlock spells' && s.rows >= 40 && s.lv >= 20 && sb.n === 'Shadow Bolt' && /Sends a shadowy bolt at the enemy, causing \d+ to \d+ Shadow damage/.test(sb.tx) && sb.marks > 0 && /\d+ to \d+/.test(sb.cl) && sb.rk >= 9
      ? ok('spells', '/class-spells/', `Warlock: ${s.rows} spells, Shadow Bolt opens with ${sb.rk} ranks, changed words marked`) : fail('spells', '/class-spells/', JSON.stringify(s).slice(0, 400));
    // every rank chip says which rank it is, and Changed compares the same rank (board review 5 Dec: Shadow Bolt showed "60" twice)
    const chipTx = await pg.$$eval('.cs-sp.open .cs-rks button', bs => bs.map(b => b.textContent));
    new Set(chipTx).size === chipTx.length && chipTx.slice(-2).join(',') === '60R9,60R10'
      ? ok('spells', '/class-spells/', 'two ranks at level 60 say R9 and R10') : fail('spells', '/class-spells/', 'Shadow Bolt chips: ' + chipTx.join(','));
    {
      const dir = path.join(ROOT, 'class-spells', 'data'), bad = [];
      for (const f of fs.readdirSync(dir).filter(f => f !== 'index.json')) {
        for (const sp of JSON.parse(fs.readFileSync(path.join(dir, f))).s) {
          const keys = sp[4].map(r => r[1] + '|' + r[9]);
          if (new Set(keys).size !== keys.length) bad.push(`${f} ${sp[0]}: the same rank twice (${keys.join(', ')})`);
          for (const r of sp[4]) if (r[10] != null && /^Rank \d+$/.test(r[9]) && /^Rank \d+$/.test(r[10]) && r[9] !== r[10]) bad.push(`${f} ${sp[0]} ${r[9]} compared with Classic ${r[10]}`);
        }
      }
      !bad.length ? ok('spells', '/class-spells/data/', 'no rank twice in a spell, Changed always compares the same rank') : fail('spells', '/class-spells/data/', bad.slice(0, 4).join(' | '));
    }
    // rank chip: rank 1 text
    await pg.click('.cs-sp.open .cs-rks button:first-child'); await pg.waitForTimeout(150); s = await st();
    /causing \d+ to \d+ Shadow damage/.test(s.open[0].tx) && s.open[0].tx !== sb.tx ? ok('spells', '/class-spells/', 'a rank chip shows that rank') : fail('spells', '/class-spells/', 'rank 1: ' + s.open[0].tx);
    // filters, view, class switch, all in the address
    await pg.click('[data-f="c"]'); await pg.waitForTimeout(150); s = await st();
    s.tags.length === s.rows && s.tags.every(t => t === 'Changed') && /f=c/.test(pg.url()) ? ok('spells', '/class-spells/?f=c', `Changed filter: ${s.rows} spells`) : fail('spells', '/class-spells/?f=c', `${s.rows} rows, tags ${[...new Set(s.tags)]}, ${pg.url()}`);
    await pg.click('[data-f=""]'); await pg.click('[data-v="ranks"]'); await pg.waitForTimeout(150); s = await st();
    s.totals >= 10 && /v=ranks/.test(pg.url()) ? ok('spells', '/class-spells/?v=ranks', `Every rank: ${s.rows} ranks, a cost per level`) : fail('spells', '/class-spells/?v=ranks', JSON.stringify(s).slice(0, 300));
    await pg.click('.cs-cls [data-c="MAGE"]'); await until(pg, async () => (await st()).h1 === 'Mage spells'); s = await st();
    s.h1 === 'Mage spells' && /c=mage/.test(pg.url()) && s.sel === 'Mage' ? ok('spells', '/class-spells/?c=mage', `Mage: ${s.rows} rows`) : fail('spells', '/class-spells/?c=mage', JSON.stringify(s).slice(0, 300));
    // your file (a level 15 Warlock): no class in the address -> your class and level
    await pg.goto(BASE + 'class-spells/', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), DUNQ);
    await until(pg, async () => /Loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => /Level 15/.test((await st()).you), 6000); s = await st();
    s.h1 === 'Warlock spells' && /Level 15/.test(s.you) ? ok('spells', '/class-spells/', 'game file: Warlock, level 15') : fail('spells', '/class-spells/', `game file: ${s.h1}, "${s.you}"`);
    pg.errs.length ? fail('spells', '/class-spells/', pg.errs.join(' | ')) : ok('spells', '/class-spells/', 'no script errors');
    await pg.context().close();
    const ph = await newPage(); await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(BASE + 'class-spells/?c=druid&s=moonfire', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('.cs-sp')).length > 0, 10000);
    const w = await ph.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    !w ? ok('spells', '/class-spells/ (phone)', 'fits a 390px phone') : fail('spells', '/class-spells/ (phone)', 'wider than the phone');
    await ph.context().close();
  }

  // ---- who: Who plays (5 Dec, wowf.io idea #18): the census by faction, class, race and level; your file finds you ----
  console.log('who: Who plays');
  {
    const pg = await newPage();
    const st = () => pg.evaluate(() => ({ h1: (document.querySelector('.wh-head h1') || {}).textContent, sub: (document.querySelector('.wh-sub') || {}).textContent || '',
      cls: document.querySelectorAll('.wh-two .wh-sec:first-child .wh-row').length, races: [...document.querySelectorAll('.wh-two .wh-sec:last-child .wh-nm')].map(e => e.firstChild.textContent),
      bars: document.querySelectorAll('.wh-chart g[data-l]').length, grid: document.querySelectorAll('.wh-grid tr').length, you: (document.querySelector('.wh-you') || {}).textContent || '',
      me: [...document.querySelectorAll('.wh-row.me .wh-nm')].map(e => e.firstChild.textContent), cell: !!document.querySelector('.wh-grid td.me'),
      ro: (document.querySelector('.wh-ro') || {}).textContent || '' }));
    const total = x => +((x.sub.match(/^([\d,]+)/) || [0, '0'])[1].replace(/,/g, ''));
    await pg.goto(BASE + 'census/', { waitUntil: 'load' }); await until(pg, async () => (await st()).bars > 0, 10000);
    let s = await st(); const all = total(s);
    s.h1 === 'Who plays WoW Forever' && all > 100000 && s.cls === 9 && s.races.length >= 8 && s.bars === 51 && s.grid >= 9
      ? ok('who', '/census/', `${all.toLocaleString('en-US')} characters, 9 classes, ${s.races.length} races, levels 10-60`) : fail('who', '/census/', JSON.stringify(s).slice(0, 300));
    const g = await pg.$('.wh-chart g[data-l="25"]'), bb = g && await g.boundingBox();
    if (bb) { await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height - 4); await pg.waitForTimeout(150); }
    s = await st();
    /^Level 25: [\d,]+ characters/.test(s.ro) ? ok('who', '/census/', 'pointing at a bar tells its level') : fail('who', '/census/', 'hover: ' + s.ro);
    await pg.click('[data-f="horde"]'); await pg.click('[data-r="pvp"]'); await pg.waitForTimeout(150); s = await st();
    s.races.every(r => /^(Orc|Undead|Tauren|Troll|Skyborne)$/.test(r)) && total(s) < all && /f=horde/.test(pg.url()) && /r=pvp/.test(pg.url())
      ? ok('who', '/census/?f=horde&r=pvp', `Horde on PvP: ${total(s).toLocaleString('en-US')}, races ${s.races.join(', ')}`) : fail('who', '/census/?f=horde&r=pvp', JSON.stringify(s).slice(0, 300) + ' ' + pg.url());
    // your file (a level 15 Orc Warlock): marked in the classes, races and the grid
    await pg.goto(BASE + 'census/', { waitUntil: 'load' }); await until(pg, async () => (await st()).bars > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), DUNQ);
    await until(pg, async () => /Loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => /Level 15/.test((await st()).you), 6000); s = await st();
    /Level 15/.test(s.you) && /Orc Warlocks/.test(s.you) && s.me.includes('Warlock') && s.me.includes('Orc') && s.cell
      ? ok('who', '/census/', 'game file: ' + s.you.trim()) : fail('who', '/census/', `game file: "${s.you}", marked ${s.me}, cell ${s.cell}`);
    pg.errs.length ? fail('who', '/census/', pg.errs.join(' | ')) : ok('who', '/census/', 'no script errors');
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(200);
    const w = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.wh-gw')].some(e => e.scrollWidth > e.clientWidth + 1));
    !w ? ok('who', '/census/ (phone)', 'fits a 390px phone, the race and class grid too') : fail('who', '/census/ (phone)', 'wider than the phone');
    await pg.context().close();
  }

  // ---- updates: the Updates list is newest first (5 Dec: two new entries were added at the bottom and never showed on Home) ----
  console.log('updates: newest first');
  {
    const u = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'updates.json'), 'utf8'));
    const bad = u.findIndex((x, i) => i && x.date > u[i - 1].date);
    bad < 0 ? ok('updates', '/updates/', `${u.length} entries, newest first`) : fail('updates', '/updates/', `"${u[bad].title}" (${u[bad].date}) sits below an older entry`);
  }

  // ---- home: the All tools cards (5 Dec, idea #2): every tool in the side menu has a card, with its fact, nothing cut off ----
  console.log('home: All tools cards');
  for (const [w, h] of [[1920, 1000], [1366, 800], [390, 844]]) {
    const pg = await newPage(); await pg.setViewportSize({ width: w, height: h });
    await pg.goto(BASE, { waitUntil: 'load' }); await pg.evaluate(() => document.querySelector('.ws-tools').scrollIntoView()); await pg.waitForTimeout(300);
    const s = await pg.evaluate(() => {
      const cards = [...document.querySelectorAll('.ws-tools .ws-tc')], hrefs = cards.map(a => a.getAttribute('href'));
      const menu = [...document.querySelectorAll('.ws-side a[href^="/"]')].map(a => a.getAttribute('href')).filter(u => u !== '/' && !/^\/(updates|setup|feedback)\//.test(u));
      return { n: cards.length, missing: menu.filter(u => !hrefs.includes(u)), dup: hrefs.filter((u, i) => hrefs.indexOf(u) !== i),
        noFact: cards.filter(a => !(a.querySelector('em') || {}).textContent).map(a => a.getAttribute('href')),
        cut: cards.flatMap(a => [...a.querySelectorAll('b, small, em')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)),
        art: [...document.querySelectorAll('.ws-tgrp')].every(g => /art-[a-z]+\.webp/.test(getComputedStyle(g).getPropertyValue('--art'))) };
    });
    s.n >= 16 && !s.missing.length && !s.dup.length && !s.noFact.length && !s.cut.length && s.art && !pg.missing.length
      ? ok('home', '/', `${w}px: ${s.n} tool cards, each with its fact, nothing cut off`) : fail('home', '/', `${w}px: ${JSON.stringify(s).slice(0, 300)} missing files ${pg.missing.slice(0, 3)}`);
    await pg.context().close();
  }

  // ---- crest: every tool page has its icon in the gold ring by the title and faded art behind, never over the page (5 Dec, idea #2) ----
  console.log('crest: tool page titles');
  {
    const pg = await newPage(); await pg.goto(BASE, { waitUntil: 'load' });
    const tools = await pg.evaluate(() => [...document.querySelectorAll('.ws-tools .ws-tc')].map(a => a.getAttribute('href')).filter(u => !/^\/(quest|gathering-map|item|recipe)\//.test(u)));
    const bad = [];
    for (const u of tools) {
      await pg.goto(BASE + u.slice(1), { waitUntil: 'load' });
      await pg.waitForSelector('main h1', { timeout: 6000 }).catch(() => {});   // Class spells draws its title after its data loads
      const r = await pg.evaluate(() => {
        const h1 = document.querySelector('h1'), im = document.querySelector('.ws-crest img'), art = document.querySelector('.ws-headart');
        const b = h1 && h1.getBoundingClientRect(), top = b && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return { crest: !!im && im.complete && im.naturalWidth > 0, own: /warlock-guide|demon-trainer|class-spells|census|auction-house/.test(location.pathname), art: !!art && getComputedStyle(art).zIndex === '-1',
          artOk: !!art && /art-[a-z]+\.webp/.test(art.style.getPropertyValue('--art')), above: !!top && !!top.closest('h1, header, .wf-head, .top, .wrap, main') };
      });
      if (!((r.crest || r.own) && r.art && r.artOk && r.above)) bad.push(u + ' ' + JSON.stringify(r));
    }
    !bad.length && tools.length >= 14 ? ok('crest', '/', `${tools.length} tool pages: ring icon by the title, art behind the page`) : fail('crest', '/', bad.slice(0, 3).join(' | ') || `only ${tools.length} tool pages`);
    pg.missing.length ? fail('crest', '/', 'missing ' + pg.missing.slice(0, 3)) : 0;
    await pg.context().close();
  }

  // ---- search: the site search on every page ("/", Ctrl+K or the Search button) ----
  console.log('search: one box finds tools, dungeons, zones, quests and items from any page');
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
    await pg.click('.ws-side [data-ws-search]'); await until(pg, shown, 3000); await pg.fill('.ws-search input', 'arcanite bar');   // items too (5 Dec)
    await until(pg, async () => /^\/item\/12360\//.test(await first()), 10000);
    /^\/item\/12360\//.test(await first()) ? ok('search', '/gear-upgrades/', 'finds the item Arcanite Bar first') : fail('search', '/gear-upgrades/', 'top result for "arcanite bar": ' + await first());
    await pg.keyboard.press('Escape'); await until(pg, async () => !await shown(), 3000);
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

  await browser.close(); if (srv) srv.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails.length ? `\n${fails.length} problem(s):\n` + fails.join('\n') : '\nAll site checks passed.');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
