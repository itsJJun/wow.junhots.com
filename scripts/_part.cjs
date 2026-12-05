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
//   world    the World map (5 Dec): flight routes, boats, zeppelins, the tram; faction and layers kept in the address; a zone opens;
//            flight master and quest giver cards (/way); phone
//   tips     a quest page's Good to know lines (5 Dec): timed, escort, single spawns, best drop, same-monster quests, phone
//   chain    a quest page's chain (4 Dec, Jun saw "The Rise of the Machines › The Rise of the Machines"): numbered steps in
//            order, a repeated name says Part N of M, any-order steps share a number, long chains fold, your file ticks done
//   gather   the Gathering map (5 Dec): herbs and ores per zone, real ground tiles on zoom, shared spots, picks kept in the
//            address, skill colours from your file
//   profinfo Profession leveling's rank strip, Classic training cost, your trainer on a city map, level warnings, pairs with (5 Dec)
//   updates  the Updates list stays newest first (5 Dec)
//   home     the home page's All tools cards (5 Dec): one per tool in the side menu, each with its fact, no text cut off
//   crest    every tool page: its icon in the gold ring by the title, the faded zone art behind it and never over it (5 Dec)
//   gearbar  Gear upgrades: every row the same height, the jump bar is solid and never covers what you scroll to (5 Dec)
//   bronze   no dark text on a bronze or gold chosen button (3 Dec, Level route part tabs)
//   who      Who plays (5 Dec): the census by faction, class, race and level, filters in the address, your file marks you
//   rares    Rares (5 Dec): numbered pins match the list, a picked rare shows every spot and its own loot and stays after a
//            reload, the New in Forever filter, loot search across zones, a zone with no map yet shows its spots on a grid, fits a phone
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
// wearing Robe of Evocation and Subterranean Cape (Ragefire Chasm drops), nothing on the wrists or in the hands
fs.writeFileSync(DUNQ, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 15,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795300000,\n["gear"] = {\n[5] = {\n["id"] = 14150,\n},\n[15] = {\n["id"] = 14149,\n},\n[16] = {\n["id"] = 1928,\n},\n},\n` +
  `["quests"] = {\n["done"] = {\n5723,\n},\n["log"] = {\n{\n["id"] = 5722,\n},\n{\n["id"] = 5728,\n["ready"] = true,\n},\n},\n["inLog"] = 2,\n["logTime"] = 1795300000,\n["doneTime"] = 1795300000,\n},\n}\n`);
// a level 40 Warlock with no points in Demonology (Class macros: a talent macro it can't have greys out, 5 Dec)
const TALF = path.join(TMP, 'talf', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(TALF));
fs.writeFileSync(TALF, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 40,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795400000,\n["gear"] = {\n},\n` +
  `["talents"] = {\n{\n["points"] = 31,\n},\n{\n["points"] = 0,\n},\n{\n["points"] = 0,\n},\n},\n}\n`);
// a level 57 Warlock with Jun's 5 Dec gear spell power (Shadow Bolt check): 166 Shadow + 116 all spells + 7 spell damage = 289 Shadow damage
const SPF = path.join(TMP, 'spf', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(SPF));
fs.writeFileSync(SPF, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 57,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795500000,\n["gear"] = {\n` +
  `[1] = {\n["id"] = 14281,\n["stats"] = {\n["armor"] = 56,\n["shasplpwr"] = 93,\n},\n},\n[5] = {\n["id"] = 1,\n["stats"] = {\n["shasplpwr"] = 73,\n["splpwr"] = 60,\n},\n},\n` +
  `[7] = {\n["id"] = 2,\n["stats"] = {\n["splpwr"] = 56,\n["spldmg"] = 7,\n["firsplpwr"] = 23,\n["splheal"] = 9,\n},\n},\n},\n` +
  `["talents"] = {\n{\n["points"] = 17,\n},\n{\n["points"] = 31,\n},\n{\n["points"] = 0,\n},\n},\n}\n`);
// the same Warlock with Gear Snapshot 1.15's own tooltips: Jun's in-game Shadow Bolt Rank 8 (567 to 596, 2.9 sec cast, 315 Mana)
const SPT = path.join(TMP, 'spt', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(SPT));
fs.writeFileSync(SPT, fs.readFileSync(SPF, 'utf8').replace('["time"] = 1795500000,', '["time"] = 1795500100,\n["addon"] = "1.15",\n["tips"] = {\n[11660] = {\n["d"] = "Sends a shadowy bolt at the enemy, causing 567 to 596 Shadow damage.",\n["c"] = 2900,\n["m"] = 315,\n},\n},'));
// a level 12 Warlock holding Felweaver's Staff and nothing else (Rares: loot that's an upgrade for you, 5 Dec)
const UPF = path.join(TMP, 'upf', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(UPF));
fs.writeFileSync(UPF, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 12,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795400000,\n["gear"] = {\n[16] = {\n["id"] = 284287,\n["name"] = "Felweaver's Staff",\n},\n},\n}\n`);
// Waylaid Crates: 25 Tin Ore in the bags (fills Apprentice Ore's Tin Ore bundle), 5 Copper Ore in the bank
const CRATES = path.join(TMP, 'crates', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(CRATES));
fs.writeFileSync(CRATES, `GearSnapshotDB = {\n["name"] = "Testchar",\n["realm"] = "Forever",\n["level"] = 30,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795300000,\n["gear"] = {\n},\n` +
  `["bags"] = {\n["chars"] = {\n["Testchar-Forever"] = {\n["name"] = "Testchar",\n["realm"] = "Forever",\n["bags"] = {\n[2771] = 25,\n},\n["bank"] = {\n[2770] = 5,\n},\n},\n},\n},\n}\n`);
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

  // ---- lighttext: the own pages drawn for the dark look stay readable in the light theme (5 Dec: Gathering map words were cream on cream) ----
  console.log('lighttext: own pages in the light theme');
  for (const [p, sel] of [['gathering-map/?z=1411', ['.gm-head h1', '.gm-row .gm-nm', '.gm-zn', '.gm-zl b']], ['class-spells/?c=warlock', ['.cs-head h1', '.cs-nm b', '.cs-lv h2 span']], ['census/', ['.wh-head h1', '.wh-nm', '.wh-pc', '.wh-grid td:not(.no)']], ['waylaid-crates/', ['.wc .hq-head h1', '.wc-t td.cr .hd-il span', '.wc-hh b', '.wc-bn']], ['auction-house/', ['.ah-head h1', '.ah-cat span', '.ah-seg button[aria-selected="true"]', '.ah-empty b']], ['rares/?z=1411', ['.rr-head h1', '.rr-r .rr-tx b', '.rr-zl b', '.rr-seg button[aria-pressed="true"]']], ['world-map/?z=1454', ['.gm-head h1', '.gm-row .gm-nm', '.wm-zl b', '.wm-g', '.wm-chip span']]]) {
    const pg = await newPage();
    await pg.addInitScript(() => { try { localStorage.setItem('wf-theme', 'light'); } catch (e) {} });
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    if (await pg.evaluate(() => document.documentElement.dataset.theme !== 'light')) { await pg.click('[data-wf-toggle]:visible'); await pg.waitForTimeout(300); }
    const bad = await pg.evaluate(sels => {
      const rgb = c => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number).map(x => /^color\(srgb/.test(c) ? x * 255 : x);   // color-mix() comes back as color(srgb 0-1)
      const lum = c => { const v = rgb(c).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b) && !/rgba\([^)]*, 0\.[0-4]\d*\)/.test(b)) return b; } return 'rgb(255,255,255)'; };
      const out = [];
      for (const s of sels) { const el = document.querySelector(s); if (!el) { out.push(s + ' missing'); continue; }
        const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        if (r < 4.5) out.push(s + ' contrast ' + r.toFixed(1)); }
      return out;
    }, sel);
    const light = await pg.evaluate(() => document.documentElement.dataset.theme === 'light');
    light && !bad.length ? ok('lighttext', '/' + p, 'readable in the light theme') : fail('lighttext', '/' + p, light ? bad.join(', ') : 'could not switch to the light theme');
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

  // ---- world: the World map (5 Dec, Wowhead idea #5; Jun: "the wowhead one has a full path of the zep boat"): every layer, boats and zeppelins drawn ----
  console.log('world: the World map: flights, boats, zeppelins, trainers, services');
  {
    const W = JSON.parse(fs.readFileSync(path.join(ROOT, 'world-map', 'data', 'world.json'), 'utf8')), bad = [];
    for (const l of W.L) for (const q of l[4]) { if (!W.z[q[0]]) bad.push(l[0] + ': zone ' + q[0]); if (!(q[1] >= 0 && q[1] <= 100 && q[2] >= 0 && q[2] <= 100)) bad.push(l[0] + ': spot ' + q[3]); }
    for (const e of W.F.e) if (!W.F.n[e[0]] || !W.F.n[e[1]]) bad.push('flight route ' + e);
    const kinds = k => W.T.filter(t => t[0] === k).length, keys = W.L.map(l => l[0]);
    for (const k of ['inn', 'bank', 'ah', 'dun', 'quest', 'rare', 'c-warlock', 'c-druid', 'p-tailoring', 'p-firstaid']) if (!keys.includes(k)) bad.push('no layer ' + k);
    W.F.n.length >= 60 && W.F.e.length >= 140 && kinds('boat') >= 6 && kinds('zeppelin') >= 4 && kinds('tram') >= 1 && !bad.length
      ? ok('world', '/world-map/data/world.json', `${W.L.length} layers, ${W.F.n.length} flight masters, ${W.F.e.length} routes, ${kinds('boat')} boats, ${kinds('zeppelin')} zeppelins, every spot on a map`)
      : fail('world', '/world-map/data/world.json', bad.slice(0, 4).join(' | ') || `${W.F.n.length} fm, ${W.F.e.length} routes, ${kinds('boat')} boats, ${kinds('zeppelin')} zeppelins`);
    const pg = await newPage();
    const st = () => pg.evaluate(() => ({ boat: document.querySelectorAll('.wm-tr.boat').length, zep: document.querySelectorAll('.wm-tr.zeppelin').length, tram: document.querySelectorAll('.wm-tr.tram').length,
      zdock: document.querySelectorAll('.wm-p[data-p^="t:"]').length, fp: document.querySelectorAll('.wm-fp').length, blue: document.querySelectorAll('.wm-fp[stroke="#4a8cff"]').length, red: document.querySelectorAll('.wm-fp[stroke="#e0554a"]').length,
      zone: (document.querySelector('.wm-zl b') || {}).textContent || '', q: location.search }));
    await pg.goto(BASE + 'world-map/?f=all', { waitUntil: 'load' }); await until(pg, async () => (await st()).fp > 0, 10000);
    let s = await st();
    s.boat >= 6 && s.zep >= 3 && s.tram === 1 && s.zdock === 2 && s.fp >= 140 && s.blue && s.red ? ok('world', '/world-map/', `opens with ${s.fp} flight routes, ${s.boat} boat and ${s.zep} zeppelin lines, the tram, the 2 Zephras Isle zeppelin docks`) : fail('world', '/world-map/', JSON.stringify(s));
    // a boat line says where it goes
    await pg.evaluate(() => { const g = document.querySelector('.wm-ln.tr .wm-tr.boat'); g.closest('.wm-ln').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 900, clientY: 400 })); });
    const lc = await pg.evaluate(() => (document.querySelector('.wm-tip') || {}).innerText || '');
    /↔[\s\S]*Boat · /.test(lc) ? ok('world', '/world-map/', 'a boat line\'s card: "' + lc.split('\n')[0] + '"') : fail('world', '/world-map/', 'boat line card: ' + lc.slice(0, 120));
    // Horde only: no Alliance routes, kept in the address and after a reload; a layer ticked stays too
    await pg.click('.wm-fac button[data-f="H"]'); await pg.click('.gm-tog[data-l="inn"]'); await pg.waitForTimeout(200);
    s = await st();
    const h1 = s.blue === 0 && s.red > 0 && /f=H/.test(s.q) && /l=[^&]*inn/.test(s.q);
    await pg.reload({ waitUntil: 'load' }); await until(pg, async () => (await st()).fp > 0, 10000); const s2 = await st();
    const kept = await pg.evaluate(() => (document.querySelector('.gm-tog[data-l="inn"]') || { getAttribute: () => '' }).getAttribute('aria-pressed') === 'true');
    h1 && s2.blue === 0 && s2.red > 0 && kept ? ok('world', '/world-map/?f=H', `Horde only: ${s2.red} red routes, no Alliance ones, Innkeepers ticked, both kept after a reload`) : fail('world', '/world-map/?f=H', JSON.stringify({ s, s2, kept }));
    await pg.context().close();
    // a zone opens on click; in a zone, a flight master says where it flies; a quest giver's card links its quests and copies /way
    const zp = await newPage();
    await zp.goto(BASE + 'world-map/?l=dun&f=all', { waitUntil: 'load' }); await until(zp, async () => (await zp.$$('.gm-zo[data-z="1411"]')).length > 0, 10000);
    const zb = await (await zp.$('.gm-zo[data-z="1411"]')).boundingBox();
    await zp.mouse.click(zb.x + zb.width * .45, zb.y + zb.height * .55); await zp.waitForTimeout(300);
    const zn = await zp.evaluate(() => [(document.querySelector('.wm-zl b') || {}).textContent, location.search]);
    zn[0] === 'Durotar' && /z=1411/.test(zn[1]) ? ok('world', '/world-map/', 'clicking Durotar opens its map, kept in the address') : fail('world', '/world-map/', 'zone click: ' + zn);
    await zp.goto(BASE + 'world-map/?z=1454&l=fm,fp,quest&f=H', { waitUntil: 'load' }); await until(zp, async () => (await zp.$$('.wm-p[data-p^="fm:"]')).length > 0, 10000);
    const pinCard = async sel => { const b = await (await zp.$(sel)).boundingBox(); await zp.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await zp.waitForTimeout(250);
      return zp.evaluate(() => { const t = document.querySelector('.wm-tip'); return { txt: t && !t.hidden ? t.innerText : '', pinned: !!(t && t.classList.contains('pinned')), links: t ? t.querySelectorAll('a.wm-q').length : 0, way: ((t && t.querySelector('.wm-way')) || { dataset: {} }).dataset.way || '' }; }); };
    const fm = await pinCard('.wm-p[data-p^="fm:"]');
    const fmN = await zp.evaluate(() => document.querySelectorAll('.wm-p[data-p^="fm:"]').length);
    fmN === 1 && /Orgrimmar/.test(fm.txt) && /Flies to [^]*Thunder Bluff/.test(fm.txt) && fm.pinned ? ok('world', '/world-map/?z=1454', 'Orgrimmar: one flight master, its card lists where it flies (Thunder Bluff ...)') : fail('world', '/world-map/?z=1454', `${fmN} flight masters, card: ${fm.txt.slice(0, 150)}`);
    await zp.keyboard.press('Escape');
    const qg = await pinCard('.wm-p[data-p^="quest:"]');
    qg.links > 0 && /^\/way Orgrimmar \d+\.\d \d+\.\d$/.test(qg.way) ? ok('world', '/world-map/?z=1454', `a quest giver's card: ${qg.links} quest links, "${qg.way}"`) : fail('world', '/world-map/?z=1454', JSON.stringify(qg).slice(0, 200));
    zp.errs.length ? fail('world', '/world-map/', zp.errs.join(' | ')) : ok('world', '/world-map/', 'no script errors');
    await zp.context().close();
    const ph = await newPage(); await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(BASE + 'world-map/', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('.wm-fp')).length > 0, 10000);
    const w = await ph.evaluate(() => { const t = document.querySelector('.wm-zl b'); return { wide: document.documentElement.scrollWidth > innerWidth + 1, map: (document.querySelector('.wm-map') || {}).clientWidth || 0, title: t ? t.getBoundingClientRect().height : 99 }; });
    !w.wide && w.map > 300 && w.title < 30 ? ok('world', '/world-map/ (phone)', 'fits a 390px phone, map first, title on one line') : fail('world', '/world-map/ (phone)', JSON.stringify(w));
    await ph.context().close();
  }

  // ---- crest: every tool page has its icon in the gold ring by the title and faded art behind, never over the page (5 Dec, idea #2) ----
  console.log('crest: tool page titles');
  {
    const pg = await newPage(); await pg.goto(BASE, { waitUntil: 'load' });
    const tools = await pg.evaluate(() => [...document.querySelectorAll('.ws-tools .ws-tc')].map(a => a.getAttribute('href')).filter(u => !/^\/(quest|gathering-map|world-map|item|recipe|waylaid-crates|rares)\//.test(u)));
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
