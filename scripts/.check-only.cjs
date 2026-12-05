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
// Gear Snapshot 1.16: the spec comes from our own Junhots Gear (a bear druid picked with /jgear spec), not Forever Leveling BiS (drop plan step 6)
const GSPEC = path.join(TMP, 'gspec', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(GSPEC));
fs.writeFileSync(GSPEC, gearText(Math.floor(Date.now() / 1000) - 600).replace('["class"] = "WARLOCK",\n["race"] = "Orc",', '["class"] = "DRUID",\n["race"] = "Tauren",\n["addon"] = "1.16",\n["spec"] = "bear",\n["specFrom"] = "gear-you",'));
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

  // ---- fixed: one check for each site bug Jun reported before 4 Dec that a page test can see (4 Dec audit:
  // Jun, "if that issue comes back, other issues might come back"). The rest run in check-vendor-prices.cjs,
  // check-routes.cjs and check_gear_snapshot.py (same workflow) or in the route checks. ----
  console.log('fixed: site bugs Jun reported before stay fixed');
  {
    const p = 'gear-upgrades/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    const r = await pg.evaluate(() => {
      let n = 0; const dup = [];
      for (const s of document.querySelectorAll('article.slot')) { const seen = {}; for (const o of s.querySelectorAll('.opt[data-cid]')) { n++; if (seen[o.dataset.cid]) dup.push(s.id + ' ' + o.dataset.cid); seen[o.dataset.cid] = 1; } }
      const ah = [...document.querySelectorAll('.opt .sn')].map(e => e.textContent).filter(t => /auction house/i.test(t));
      return { n, dup, ah: ah.length, bad: ah.filter(t => !/(Horde|Alliance) auction house/.test(t)).length };
    });
    r.n >= 100 ? ok('fixed', '/' + p, `${r.n} upgrade options listed (18 Nov: the page lost all its items)`) : fail('fixed', '/' + p, `only ${r.n} upgrade options (18 Nov: the page lost its items)`);
    !r.dup.length ? ok('fixed', '/' + p, 'no item listed twice in a slot (25 Nov: same weapon pair twice)') : fail('fixed', '/' + p, 'listed twice: ' + r.dup.slice(0, 3).join(', '));
    r.ah && !r.bad ? ok('fixed', '/' + p, 'auction house rows name the Horde or Alliance house (22 Nov: Band of the Unicorn at Booty Bay)') : fail('fixed', '/' + p, `auction house rows that don't say which house: ${r.bad} of ${r.ah}`);
    // 28 Nov: a save from a loading screen (no gear, blank realm) wiped the gear; it must be skipped, keeping the gear
    const worn = () => pg.evaluate(() => { const w = document.querySelector('#slot-wrist .worn'); return w ? w.textContent : ''; });
    try {
      await pg.setInputFiles('#gearfile', GEAR); await until(pg, async () => /Soldier's Wristguards/.test(await worn()));
      const w1 = await worn();
      await pg.setInputFiles('#gearfile', BLANK); await pg.waitForTimeout(1200);
      const w2 = await worn(), msg = await pg.evaluate(() => (document.querySelector('#gearmsg') || {}).textContent || '');
      !/Soldier's Wristguards/.test(w1) ? fail('fixed', '/' + p, 'a gear file did not show its wrist item') :
        /Soldier's Wristguards/.test(w2) && /still loading/.test(msg) ? ok('fixed', '/' + p, 'a blank loading-screen save keeps your gear (28 Nov)') :
        fail('fixed', '/' + p, `a blank loading-screen save replaced the gear (wrist: "${w2.trim().slice(0, 60)}", note: "${msg.slice(0, 60)}")`);
    } catch (e) { fail('fixed', '/' + p, 'gear file: ' + e.message.slice(0, 120)); }
    // (Gear Snapshot 1.16) the spec Junhots Gear saved opens directly with the site's own key, and the page says where it came from
    try {
      await pg.setInputFiles('#gearfile', GSPEC);
      await until(pg, async () => /Junhots Gear/.test(await pg.evaluate(() => document.getElementById('charNote').textContent)), 6000);
      const g = await pg.evaluate(() => ({ spec: (document.querySelector('#specPick [aria-pressed="true"]') || {}).dataset, note: document.getElementById('charNote').textContent }));
      g.spec && g.spec.s === 'bear' && /spec: your pick in Junhots Gear/.test(g.note) ? ok('fixed', '/' + p, 'Gear Snapshot 1.16: a Bear spec picked in Junhots Gear opens as Bear, "spec: your pick in Junhots Gear"')
        : fail('fixed', '/' + p, 'Junhots Gear spec: ' + JSON.stringify({ spec: g.spec && g.spec.s, note: g.note.slice(0, 120) }));
      await pg.setInputFiles('#gearfile', GEAR); await until(pg, async () => /Soldier's Wristguards/.test(await worn()));
    } catch (e) { fail('fixed', '/' + p, 'Junhots Gear spec: ' + e.message.slice(0, 120)); }
    // 20 Nov: the character's hover card offered Living Cowl as "Upgrade now", but the Head list didn't have it.
    // Every upgrade a slot's hover card offers must be in that slot's list.
    {
      const ks = await pg.evaluate(() => [...document.querySelectorAll('#doll [data-k]')].filter(e => e.offsetParent).map(e => e.dataset.k));
      const miss = []; let n = 0;
      for (const k of ks) {
        await pg.locator(`#doll [data-k="${k}"]`).first().hover(); await pg.waitForTimeout(120);
        const got = await pg.evaluate(() => [...document.querySelectorAll('#dtip:not([hidden]) .up-sec')].map(e => [e.dataset.slot, e.dataset.cid]));
        for (const [sl, cid] of got) { n++; if (!(await pg.evaluate(([sl, cid]) => !!document.querySelector(`#slot-${sl} .opt[data-cid="${cid}"], #slot-${sl.replace(/\d$/, '')} .opt[data-cid="${cid}"]`), [sl, cid]))) miss.push(k + ': ' + cid); }
      }
      await pg.mouse.move(5, 5);
      n && !miss.length ? ok('fixed', '/' + p, `all ${n} upgrades on the character's hover cards are in their slot's list (20 Nov: Living Cowl)`) :
        fail('fixed', '/' + p, n ? 'hover card upgrades missing from the slot list: ' + miss.slice(0, 4).join(', ') : 'no upgrades on the character\'s hover cards');
    }
    pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }
  {
    // 24 Nov: a crafted item with a random suffix (Wild Leather Cloak of ...) showed the base item's price, not its suffix's.
    // The site's suffix prices (mocked here) must price each suffix version, crafted or not, and a suffix that the
    // full scan didn't see says None listed (not another suffix's price).
    const p = 'gear-upgrades/', pg = await newPage(), t = Math.floor(Date.now() / 1000) - 600;
    await pg.route('**/api/sfx', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ full: t, items: {
      'Wild Leather Cloak of Shadow Wrath': { p: 23456, n: 3, t }, 'Lunar Coronet of Shadow Wrath': { p: 34567, n: 2, t } } }) }));
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    try {
      await pg.setInputFiles('#gearfile', GEAR);
      const opt = n => pg.evaluate(n => { const o = [...document.querySelectorAll('.opt')].find(o => (o.querySelector('.nm') || {}).textContent === n); return o ? o.textContent.replace(/\s+/g, ' ') : ''; }, n);
      await until(pg, async () => /listed with/.test(await opt('Wild Leather Cloak of Shadow Wrath')), 8000);
      const cloak = await opt('Wild Leather Cloak of Shadow Wrath'), lunar = await opt('Lunar Coronet of Shadow Wrath'), royal = await opt('Royal Headband of Shadow Wrath');
      /Buy 2g 34s/.test(cloak) && /3 listed with “of Shadow Wrath”/.test(cloak) ? ok('fixed', '/' + p, 'a crafted item with a random suffix uses that suffix\'s price (24 Nov: Wild Leather Cloak)') : fail('fixed', '/' + p, 'crafted suffix price: ' + (cloak.slice(0, 160) || 'Wild Leather Cloak of Shadow Wrath not listed'));
      /3g 45s/.test(lunar) && /2 listed with/.test(lunar) && /None listed/.test(royal) ? ok('fixed', '/' + p, 'suffix prices for dropped greens too, and None listed for a suffix the scan did not see') : fail('fixed', '/' + p, `suffix prices: Lunar "${lunar.slice(0, 120)}", Royal "${royal.slice(0, 120)}"`);
    } catch (e) { fail('fixed', '/' + p, 'suffix prices: ' + e.message.slice(0, 120)); }
    pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }
  {
    const p = 'profession-leveling/', pg = await newPage();
    await pg.goto(BASE + p + '#tailoring', { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    const rows = await pg.evaluate(() => [...document.querySelectorAll('#shop tr')].map(tr => [...tr.cells].map(c => c.textContent.trim())));
    const num = t => +String(t || '').replace(/[^\d]/g, '') || 0;
    const silk = rows.find(c => /^Silk Cloth/.test(c[0] || ''));
    silk && num(silk[1]) > 0 ? ok('fixed', '/' + p, `Tailoring needs ${silk[1]} Silk Cloth (28 Nov: shopping list said 0)`) : fail('fixed', '/' + p, 'Tailoring shopping list: no Silk Cloth needed (28 Nov: it said 0)');
    // 28 Nov: "buy 211 but materials 304": Buy = Need - I have + spare on every row
    const off = rows.filter(c => c.length >= 4 && /\+\s*[\d,]+ spare/.test(c[3]) && !/^make/.test(c[3])).filter(c => {
      const m = /^([\d,]+)\s*\+\s*([\d,]+) spare/.exec(c[3]); return m && num(m[1]) !== num(c[1]) - num(c[2]) + num(m[2]);
    });
    rows.length > 3 && !off.length ? ok('fixed', '/' + p, 'every shopping row adds up: buy = need - have + spare (28 Nov)') : fail('fixed', '/' + p, off.length ? 'rows that don\'t add up: ' + off.slice(0, 3).map(c => c[0] + ' ' + c[1] + '/' + c[3]).join('; ') : 'no shopping list');
    const trend = await pg.evaluate(() => { const t = document.querySelector('#tiles .trt'); return t ? t.textContent.replace(/Price trend/, '').trim() : null; });
    trend ? ok('fixed', '/' + p, 'the Price trend tile shows (28 Nov: it was empty)') : fail('fixed', '/' + p, trend === null ? 'no Price trend tile (28 Nov)' : 'the Price trend tile is empty (28 Nov)');
    // 27 Nov: a profession at 300 in your game file said "299 → 300"
    try {
      await pg.setInputFiles('#knownFile', GEAR);
      const done = await until(pg, () => pg.evaluate(() => { const t = (document.querySelector('#profs') || {}).innerText || ''; return /Tailoring\s*300\s*✓?\s*Done/.test(t) && /Enchanting[\s▲▼]*(can wait\s*)?120 → 300/.test(t); }));
      const t = await pg.evaluate(() => ((document.querySelector('#profs') || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 160));
      done && !/299 → 300/.test(t) ? ok('fixed', '/' + p, 'Tailoring 300 from your file shows Done, Enchanting 120 starts at 120 (27 Nov)') : fail('fixed', '/' + p, 'skills from the file: ' + t);
      // 24 Nov: an older file kept by the site overwrote the newer one loaded on the page ("still 544 Silk after every
      // update"). Keep an older file in the menu, load the newer one with the page's own button, reload: the newer stays.
      await clearToast(pg); await openMenu(pg);
      await pg.evaluate(() => { const d = document.querySelector('#wsPop details.ws-single'); if (d) d.open = true; });
      await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), SINGLE); await pg.waitForTimeout(800);
      await pg.keyboard.press('Escape');
      await pg.setInputFiles('#knownFile', GEAR); await pg.waitForTimeout(800);
      await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(1500);
      const kept = await pg.evaluate(() => /Tailoring\s*300\s*✓?\s*Done/.test((document.querySelector('#profs') || {}).innerText || ''));
      const m = await meta(pg);
      kept && m.snap && m.snap.size === fs.statSync(GEAR).size ? ok('fixed', '/' + p, 'the newer file loaded on the page stays after a reload, over an older one (24 Nov)') :
        fail('fixed', '/' + p, `after a reload the page went back to the older file (kept: ${kept}, stored: ${m.snap && m.snap.size} bytes) (24 Nov)`);
    } catch (e) { fail('fixed', '/' + p, 'recipes file: ' + e.message.slice(0, 120)); }
    pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }
  {
    // 15 Nov: "Most gold you need at once" did not match the BUY lines. Gold to bring's "All at once" = every step's BUY
    // line added up (each line is shown rounded, so up to 1s a line), on every profession.
    const p = 'profession-leveling/', bad = []; let n = 0;
    for (const prof of ['tailoring', 'enchanting', 'alchemy', 'blacksmithing', 'engineering', 'leatherworking', 'cooking', 'firstaid']) {
      const pg = await newPage();
      await pg.goto(BASE + p + '#' + prof, { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => document.querySelectorAll('#steps .buyrow').length > 0), 8000);
      const r = await pg.evaluate(() => {
        const cp = el => { let v = 0; el.querySelectorAll('.g,.s,.c').forEach(x => { if (x.classList.contains('u')) return; const k = +x.textContent.replace(/[^\d]/g, ''); v += x.classList.contains('g') ? k * 1e4 : x.classList.contains('s') ? k * 100 : k; }); return v; };
        const rows = [...document.querySelectorAll('#steps .buyrow .btot .coin')];
        const tile = [...document.querySelectorAll('#tiles .tile')].find(t => /Gold to bring/.test(t.textContent)), cs = tile ? tile.querySelectorAll('.d .coin') : [];
        return { sum: rows.reduce((a, e) => a + cp(e), 0), rows: rows.length, all: cs.length ? cp(cs[cs.length - 1]) : null };
      });
      if (r.all === null || !r.rows) bad.push(prof + ': no Gold to bring or BUY lines');
      else if (Math.abs(r.all - r.sum) > 100 * (r.rows + 1)) bad.push(`${prof}: all at once ${r.all}c, BUY lines ${r.sum}c`);
      else n++;
      await pg.context().close();
    }
    !bad.length ? ok('fixed', '/' + p, `"All at once" = the BUY lines added up, on ${n} professions (15 Nov)`) : fail('fixed', '/' + p, bad.join('; '));
  }
  {
    // 21 Nov: Felblood Soul Bag missing when searching "bag" (the finder had only part of Tailoring)
    const p = 'tailoring-finder/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    await pg.fill('#q', 'bag'); await pg.waitForTimeout(800);
    (await pg.evaluate(() => document.body.innerText.includes('Felblood Soul Bag'))) ? ok('fixed', '/' + p, 'searching "bag" finds Felblood Soul Bag (21 Nov)') : fail('fixed', '/' + p, 'searching "bag" does not find Felblood Soul Bag (21 Nov)');
    await pg.context().close();
  }
  {
    // 28 Nov: an item's hover card covered the items under it (Theka's Last Breath on Dungeons)
    const p = 'dungeons/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    const items = pg.locator('li [data-item]:visible');
    if (await items.count() < 2) fail('fixed', '/' + p, 'no item list to hover');
    else {
      await items.nth(0).hover(); await pg.waitForTimeout(900);
      const hit = await pg.evaluate(() => {
        if (!document.querySelector('.ws-npc.ws-it')) return 'no card';
        const a = [...document.querySelectorAll('li [data-item]')].filter(e => e.offsetParent), r = a[1].getBoundingClientRect();
        const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return h && h.closest('.ws-npc') ? 'covers' : 'ok';
      });
      hit === 'ok' ? ok('fixed', '/' + p, 'an item\'s hover card leaves the next item free (28 Nov)') : fail('fixed', '/' + p, hit === 'no card' ? 'hovering an item shows no card' : 'the hover card covers the next item (28 Nov)');
    }
    await pg.context().close();
  }
  {
    // 20 Nov: tools read the tiny per-character Auctionator.lua (no prices) instead of the account-wide one;
    // 24 Nov: the account-wide GearSnapshot.lua (bags of every character) must not stand in for your character's file
    const dir = path.join(TMP, 'acct'), W = path.join(dir, 'WTF'), A = path.join(W, 'Account', 'TEST', 'SavedVariables'), C = path.join(W, 'Account', 'TEST', 'Realm', 'Testchar', 'SavedVariables');
    fs.mkdirSync(A, { recursive: true }); fs.mkdirSync(C, { recursive: true });
    const old = new Date(Date.now() - 3600e3), now = new Date();
    const big = 'AUCTIONATOR_PRICE_DATABASE = {\n["__dbversion"] = 8,\n["Forever Horde"] = "' + 'x'.repeat(4000) + '",\n}\n';
    for (const [f, t, when] of [[path.join(A, 'Auctionator.lua'), big, old], [path.join(C, 'Auctionator.lua'), 'AUCTIONATOR_SAVEDVARS = {\n}\n', now],
      [path.join(A, 'GearSnapshot.lua'), 'GearSnapshotBags = {\n}\n', now], [path.join(C, 'GearSnapshot.lua'), snapText(1795300000), old]]) { fs.writeFileSync(f, t); fs.utimesSync(f, when, when); }
    const p = 'gear-upgrades/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    try {
      await openMenu(pg); await choose(pg, pg.locator('#wsPop label:has([data-ws-dir])'), W);
      await until(pg, async () => { const m = await meta(pg); return m.ah && m.snap; });
      const m = await meta(pg);
      m.ah && m.ah.size === Buffer.byteLength(big) ? ok('fixed', '/' + p, 'AH prices come from the account-wide Auctionator.lua, not the empty one (20 Nov)') : fail('fixed', '/' + p, `AH prices file: ${m.ah ? m.ah.size + ' bytes' : 'none'} (20 Nov: the empty per-character file won)`);
      m.snap && m.snap.size === Buffer.byteLength(snapText(1795300000)) ? ok('fixed', '/' + p, 'your character\'s GearSnapshot.lua wins over the account-wide one (24 Nov)') : fail('fixed', '/' + p, 'the account-wide GearSnapshot.lua was used as your character (24 Nov)');
    } catch (e) { fail('fixed', '/' + p, 'folder pick: ' + e.message.slice(0, 120)); }
    await pg.context().close();
  }

  {
    // 25 Nov: the side panel's AH prices said "2 days old" even after new prices came in. It follows the hourly
    // prices for your auction house: fresh = a time, no warning; nothing new for 3+ hours = marked old.
    const p = 'mat-timing/', res = {};
    for (const [label, agoMin] of [['fresh', 30], ['late', 300]]) {
      const pg = await newPage(), t = Math.floor(Date.now() / 1000) - agoMin * 60;
      await pg.route(/\/api\/bliz\/houses/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ us: { asOf: t, patch: ['1.15.8'], h: { 113: [40000, 'H', t], 110: [40000, 'A', t] } } }) }));
      await pg.goto(BASE + p, { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('.ws-fstat div')].some(d => /AH prices/.test(d.textContent) && d.classList.contains('ok'))), 5000);
      res[label] = await pg.evaluate(() => { const d = [...document.querySelectorAll('.ws-fstat div')].find(d => /AH prices/.test(d.textContent)); return d ? { ok: d.classList.contains('ok'), old: d.classList.contains('old'), txt: d.textContent } : null; });
      await pg.context().close();
    }
    const f = res.fresh, l = res.late;
    f && f.ok && !f.old && !/not loaded/.test(f.txt) && l && l.old ? ok('fixed', '/' + p, 'AH prices in the side panel follow the hourly prices: fresh shows the time, 3+ hours behind is marked (25 Nov)')
      : fail('fixed', '/' + p, `AH prices badge: fresh ${JSON.stringify(f)}, 5 hours behind ${JSON.stringify(l)} (25 Nov: stuck "2 days old")`);
  }

  await browser.close(); if (srv) srv.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails.length ? `\n${fails.length} problem(s):\n` + fails.join('\n') : '\nAll site checks passed.');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
