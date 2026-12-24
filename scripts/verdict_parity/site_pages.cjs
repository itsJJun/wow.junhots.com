// The real pages' verdicts in Chromium, for scripts/check_verdict_parity.py --pages: for each made-up character (a
// jj Snapshot file written here: class, race, level, spec, what it wears; synthetic, nothing of a real player's), load
// the file through the site menu, then read
//   Gear upgrades: "% of best now" (addonRef) and the verdict of every single item it lists (verdictOf, at the level you
//                  can get it), and the ring's number as the page shows it
//   an item page:  wsVerdictOf (db.js judge, what "Upgrade for you?" and Dungeons say) for a sample of items
//   node site_pages.cjs <cases.json> <out.json>
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..', 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const serve = () => new Promise(res => {
  const srv = http.createServer((req, rsp) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (/^\/(item|recipe)\/\d/.test(p)) p = '/' + p.split('/')[1] + '/';
    let f = path.join(ROOT, p);
    if (!f.startsWith(ROOT)) { rsp.writeHead(403); return rsp.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { rsp.writeHead(404); return rsp.end(); }
    rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rsp);
  });
  srv.listen(0, '127.0.0.1', () => res(srv));
});
const until = async (pg, fn, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true; } catch (e) {} await pg.waitForTimeout(150); } return false; };
// Best gear's 17 slots in jj Gear's order (head .. trinket2, then weapons) -> the game's slot numbers
const KEEP_SLOT = [1, 2, 3, 15, 5, 9, 10, 6, 7, 8, 11, 12, 13, 14];
const RACE = { 1: 'Human', 2: 'Orc', 3: 'Dwarf', 4: 'NightElf', 5: 'Scourge', 6: 'Tauren', 7: 'Gnome', 8: 'Troll' };
function snap(cs) {
  const g = Object.entries(cs.worn).map(([s, id]) => `[${s}] = {\n["id"] = ${id},\n},`).join('\n');
  return `GearSnapshotDB = {\n["name"] = "${cs.name || 'Parity' + cs.n}",\n["realm"] = "Forever",\n["level"] = ${cs.level},\n["class"] = "${cs.cls}",\n["race"] = "${RACE[cs.race]}",\n["raceId"] = ${cs.race},\n` +
    `["faction"] = "${cs.faction}",\n["addon"] = "1.20",\n["spec"] = "${cs.spec}",\n["specFrom"] = "gear-you",\n["time"] = ${Math.floor(Date.now() / 1000) - 60},\n["talents"] = {\n},\n["gear"] = {\n${g}\n},\n` +
    (cs.bags || cs.carry ? `["bags"] = {\n["chars"] = {\n["${cs.name || 'Parity' + cs.n}-Forever"] = {\n["name"] = "${cs.name || 'Parity' + cs.n}",\n["realm"] = "Forever",\n["bags"] = {\n${(cs.bags || []).map(i => `[${i}] = 1,`).join('\n')}\n},\n${cs.carry ? '["carry"] = {\n' + cs.carry.join(',\n') + ',\n},\n' : ''}},\n},\n},\n` : '') + '}\n';
}
(async () => {
  const CASES = JSON.parse(fs.readFileSync(process.argv[2]));
  const srv = await serve(), BASE = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verdict-pages-'));
  const out = [];
  for (const cs of CASES) {
    const dir = path.join(tmp, 'c' + cs.n); fs.mkdirSync(dir); const file = path.join(dir, 'GearSnapshot.lua'); fs.writeFileSync(file, snap(cs));
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage(), errs = [];
    pg.on('pageerror', e => errs.push(e.message.slice(0, 200)));
    await pg.route(/\/api\//, r => r.fulfill({ status: 404, body: '' }));
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => !!window.__gearUpgrades));
    // the site menu's single-file Load, as a player does it
    const load = async (name) => {
      await pg.locator('[data-ws-files]:visible').first().click(); await pg.waitForTimeout(250);
      await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
      const w = pg.waitForEvent('filechooser', { timeout: 10000 });
      await pg.locator('#wsPop label:has([data-ws-kind="snap"])').click(); await (await w).setFiles(file);
      const ok = await until(pg, () => pg.evaluate(nm => { const G = window.__gearUpgrades; return G.S.gear && G.S.gear.name === nm; }, name));
      await pg.keyboard.press('Escape');
      await until(pg, () => pg.evaluate(() => /of best now/.test((document.getElementById('dollO') || {}).textContent || '')));
      return ok;
    };
    let loaded = await load('Parity' + cs.n), kept = null;
    // a list pick you'd keep only because you have it (its source is closed to you: jj Gear's ShownRow): wear it, load again
    if (loaded) {
      const k = (await pg.evaluate(() => window.__gearUpgrades.keptPicks())).find(([i]) => i < 14);
      if (k) {
        kept = { slot: KEEP_SLOT[k[0]], id: k[1] }; cs.worn[kept.slot] = kept.id; cs.name = 'Parity' + cs.n + 'k';
        fs.writeFileSync(file, snap(cs)); loaded = await load(cs.name);
      }
    }
    const gu = loaded ? await pg.evaluate(() => {
      const G = window.__gearUpgrades, ref = G.addonRef(), rows = [], pool = G.buildPool();
      for (const s in pool.slots) for (const c of pool.slots[s]) {
        if (!c || c.pair || !/^\d+$/.test(String(c.id))) continue;   // (weapon pairs and random-suffix rolls: the item check covers one item)
        const v = G.verdictOf(c), L = Math.max(+G.S.level, G.obtainLv(c));
        rows.push([+c.id, L, v ? (window.WSGEAR.verdict(v) || 'none') : 'none', v ? v.new : 0, v ? v.old : 0, G.gainOf(c)]);
      }
      const ring = (document.querySelector('#dollO .ring b') || {}).textContent || '';
      return { pct: ref.pct, level: ref.level, ring, rows, cls: G.P.cls, spec: G.P.spec, lv: +G.S.level };
    }) : null;
    // "I got this" on a ring: it takes the weaker ring's place, the better one stays (as in game)
    const got = loaded ? await pg.evaluate(() => {
      const G = window.__gearUpgrades, w0 = G.wornMap(); if (!w0[11] || !w0[12] || w0[11].id === w0[12].id) return null;
      const pool = G.buildPool().slots.finger || [], c = pool.find(r => r && !r.pair && /^\d+$/.test(String(r.id)) && +r.id !== w0[11].id && +r.id !== w0[12].id);
      if (!c) return null;
      G.S.got.finger = c.id; const w1 = G.wornMap(); delete G.S.got.finger;
      return { r: [w0[11].id, w0[12].id], got: +c.id, after: [w1[11] && w1[11].id, w1[12] && w1[12].id] };
    }) : null;
    // an item page, with the file already in the site's store
    await pg.goto(BASE + 'item/' + cs.items[0], { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => !!window.wsVerdictOf));
    const it = await pg.evaluate(ids => window.wsVerdictOf(ids), cs.items);
    const bagSays = cs.carry ? await pg.evaluate(ids => window.wsBagsOf(ids), cs.bagItems) : null;   // (a bag bigger than your smallest one)
    // the panel's words for one "about the same" and one "worse" item (designer 22 Dec: no bracket on about the same)
    const panel = {};
    for (const v of ['same', 'down', 'unsure']) {
      const id = cs.items.find(i => (it.v[i] || [])[0] === v && !it.sets[i]); if (!id) continue;
      await pg.goto(BASE + 'item/' + id, { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => !!document.querySelector('#hdUp .hd-verdict')));
      panel[v] = await pg.evaluate(() => { const p = document.querySelector('#hdUp .hd-verdict'); return p ? { id: 0, text: p.textContent, title: p.getAttribute('title') || '', bracket: p.querySelector('i') ? p.querySelector('i').textContent : '' } : null; });
      if (panel[v]) panel[v].id = id;
      if (process.env.SHOTS) await (await pg.$('#hdUp')).screenshot({ path: process.env.SHOTS + '/' + cs.n + '_' + v + '.png' });
    }
    // a piece of a set Best gear takes whole: what all of it does first, then the piece on its own (jj Gear's tooltip, ns.VerdictLines)
    for (const id of cs.items.filter(i => it.sets[i]).slice(0, 1)) {
      await pg.goto(BASE + 'item/' + id, { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => /more of/.test((document.querySelector('#hdUp') || {}).textContent)));
      panel.whole = await pg.evaluate(i => { const l = [...document.querySelectorAll('#hdUp .hd-verdict')]; return { id: i, lines: l.map(p => p.textContent), rest: (document.querySelector('#hdUp .hd-rest') || {}).textContent || '' }; }, id);
      if (process.env.SHOTS) await (await pg.$('#hdUp')).screenshot({ path: process.env.SHOTS + '/' + cs.n + '_whole.png' });
    }
    // two weapons of one set in the bags: the panel names the other one and says what the two do
    if (cs.pair) {
      await pg.goto(BASE + 'item/' + cs.pair[0], { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => !!document.querySelector('#hdUp .hd-verdict')));
      panel.pair = await pg.evaluate(() => { const p = document.querySelector('#hdUp'); return p ? { text: p.textContent } : null; });
      if (process.env.SHOTS) await (await pg.$('#hdUp')).screenshot({ path: process.env.SHOTS + '/' + cs.n + '_pair.png' });
    }
    // Dungeons marks a piece that is no upgrade by itself but one with the rest of its set (jj Gear's Dungeons page: ns.Judge)
    let dun = null; const inSet = cs.items.filter(i => it.sets[i]);
    if (inSet.length) {
      await pg.goto(BASE + 'dungeons/', { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => !!window.wsWornUps));
      dun = await pg.evaluate(ids => new Promise(ok => { setTimeout(() => ok(null), 15000); let now; wsWornUps(ids, r => ok(r.ups)).then(r => { now = r; setTimeout(() => ok(now && now.ups), 6000); }); }), inSet);
    }
    out.push({ n: cs.n, loaded, gu, item: it, errs, kept, worn: cs.worn, panel, got, dun, bagSays });
    await ctx.close();
  }
  fs.writeFileSync(process.argv[3], JSON.stringify(out));
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
