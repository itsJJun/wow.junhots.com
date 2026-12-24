#!/usr/bin/env node
// Level route: what the Junhots Guide addon saves reaches the page (Jun 3 Dec: "i skiped these on addon but i dont
// think websiste knew it", then "add a check so this is caught before release").
//   node scripts/check-level-route-sync.cjs [route filter]      (needs Playwright + Chromium)
// For a few routes it writes a Gear Snapshot file and a Junhots Guide save (as the game would) for a character part
// way along, loads both through the page's own file buttons, and checks:
//   skip pickup   a pickup skipped in the addon (site.skip) is left out on the page, with its other lines
//   skip line     an objective line skipped in the addon counts as done, and a newer game file doesn't undo it
//   done line     a hand-in the game has done and the addon saved as done shows as done
//   off-route     a quest the addon saved as done off the saved route (site.offQ) counts as done
//   old done      Done clicked on an objective, then newer game files say it isn't finished: the Done goes, the
//                 hand-in isn't ready (Jun 2 Dec, Revantusk Village)
//   not taken     the addon save marks the objective and hand-in lines of a quest you haven't taken as done (a save
//                 on older line numbers, Jun 5 Dec in Moonglade, A Reliquary of Purity): they stay to do; a Done on that
//                 objective goes at newer game files
//   skipped list  the quest log list (Jun 5 Dec: "Quest 654" with no name; "it has abandon and 'abandoned'", "is it worth it
//                 to add or not"): no row is a bare quest number, a quest you dropped that the route still passes is listed
//                 once, by name, as "Worth adding back", and a dropped quest on no route is not listed
//   route update  a route changed after you ticked by hand: every tick stays with its line, and a quest far below you that the new version
//                 has and you never did is ticked off, not where you go on (23 Dec)
//   same place    "you go on from here" is the line the addon has you on (site.at, Guide 0.3.161), also when lines before
//                 it are still open, and moves on with Done on that line; without site.at the page works it out itself
//   no quest      a trainer, inn, hearth or flight point line the addon saved as done shows as done (it is in no game
//                 file, so the addon can only save it as ticked there; 23 Dec: the page stood at a trainer 98 stops back)
//   dungeons off  the dungeons left out in the Guide (site.dun, 0.3.167) leave the page too, with their quests, and keep a
//                 row to turn them on again; a click there brings one back, and the next game file (nothing changed in the
//                 Guide) doesn't undo the click; "off" = all of them; "" = all back; an older save says nothing
//   reputation    Hostile with Timbermaw Hold (site.rep, Jun 4 Dec): its givers' quests are left out, with the reason
// Exits 1 on any problem or page error.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const PUB = process.env.PUB || path.join(__dirname, '..', 'public'), D = PUB + '/level-route/data/';
const FILT = (process.argv[2] || 'durotar-Orc-Warlock,elwynn-Human-Mage,tirisfal-Undead-Priest,mulgore-Tauren-Hunter').split(',');
const QAQ = JSON.parse(fs.readFileSync(D + 'quests-all.json')).q, MQ = JSON.parse(fs.readFileSync(D + 'route-meta.json')).quests;
const OFFQ = Object.keys(QAQ).map(Number).find(q => !MQ[q] && QAQ[q][0] && !(QAQ[q][21] & 16));   // (a quest on no route)
const ent = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const GJ = JSON.parse(fs.readFileSync(PUB + '/downloads/JunhotsGuide.json'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = path.join(PUB, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(PUB)) { r.writeHead(403); return r.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
const HOOK = '  window.__lrX = function (src) { return eval(src); };\n  function loadSPF(text) {';
const runs = a => { a = [...new Set(a)].sort((x, y) => x - y); const o = []; for (let k = 0; k < a.length;) { let j = k; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; o.push(j === k ? String(a[k]) : a[k] + '-' + a[j]); k = j + 1; } return o.join(','); };
const luaList = a => '{\n' + a.map(x => '\t' + x + ',\n').join('') + '}';
function gearFile(c, t, unf) {   // unf: a quest whose objective the file says is not finished
  const log = c.log.map(q => '{ ["id"] = ' + q + ', ["ready"] = false, ["obj"] = {' + (q === unf ? ' { ["text"] = "Thing slain: 2/8", ["done"] = false },' : '') + '}, ["title"] = "Q' + q + '" }');
  return 'GearSnapshotDB = {\n["name"] = "Testy",\n["level"] = ' + c.level + ',\n["class"] = "' + c.cls + '",\n["time"] = ' + t + ',\n' +
    '["quests"] = {\n["done"] = ' + luaList(c.done) + ',\n["log"] = ' + luaList(log) + ',\n["logTime"] = ' + t + ',\n["inLog"] = ' + c.log.length + ',\n},\n}\n';
}
function guideFile(c, t) {
  const s = { repS: 'Timbermaw Hold=2', repV: 'Timbermaw Hold=-5000', rep: { 'Timbermaw Hold': 2 }, route: c.route, routeV: GJ.routes[c.route], data: GJ.data, addon: '0.3.45', v: 1, t: t, name: 'Testy', level: c.level, lines: c.lines,
    here: c.here, ...(c.at ? { at: c.at } : {}), ...(c.dun != null ? { dun: c.dun } : {}), done: runs(c.gDone), hand: runs(c.gHand), skip: runs(c.gSkip), offQ: runs(c.offQ) };   // (rep first: a table inside site must not cut off the rest, Guide 0.3.68)
  return 'JunhotsGuideCharDB = {\n["site"] = {\n' + Object.keys(s).map(k => '["' + k + '"] = ' + (k === 'rep' ? '{ ' + Object.keys(s.rep).map(f => '["' + f + '"] = ' + s.rep[f]).join(', ') + ' }' : typeof s[k] === 'number' ? s[k] : JSON.stringify(String(s[k] == null ? '' : s[k])))).join(',\n') + ',\n},\n}\n';
}
// a character part way along the route: what is done, in the log, and what the addon saved
function makeCase(R) {
  const st = R.steps, L = Math.max(10, st.findIndex(s => s.lv >= 22)), done = new Set(), log = new Set();
  st.forEach((s, i) => { if (i < L && s.q && s.t === 'accept') log.add(s.q); if (i < L && s.q && s.t === 'turnin') { done.add(s.q); log.delete(s.q); } });
  const ahead = (pred) => { for (let i = L; i < st.length; i++) if (pred(st[i], i)) return i; return -1; };
  const later = (q, i0, t) => st.some((s, i) => i > i0 && s.q === q && (!t || s.t === t));
  const c = { route: R.id, cls: R.cls, level: Math.floor(st[L].lv), lines: st.length, here: L + 1, done: [...done], log: [...log].slice(0, 25), gDone: [], gHand: [], gSkip: [], offQ: [] };
  const inLog = new Set(c.log);
  for (let i = 0; i < L; i++) if (!['section', 'note'].includes(st[i].t)) c.gDone.push(i + 1);
  // a pickup ahead, skipped in the addon (with its other lines, as the addon saves them)
  const iS = ahead((s, i) => s.t === 'accept' && s.q && !done.has(s.q) && !inLog.has(s.q) && later(s.q, i, 'turnin') && !s.in && !s.dq);
  c.QS = iS >= 0 ? st[iS].q : null;
  if (c.QS) st.forEach((s, i) => { if (s.q === c.QS && i >= iS) { c.gSkip.push(i + 1); c.gHand.push(i + 1); c.gDone.push(i + 1); } });
  // an objective line ahead of a quest in your log, skipped in the addon
  const iD = ahead((s) => s.t === 'do' && s.q && inLog.has(s.q) && !s.in && !s.dq && !s.rd);
  if (iD >= 0) { c.iD = iD; c.gSkip.push(iD + 1); c.gHand.push(iD + 1); c.gDone.push(iD + 1); }
  // a quest from your log the game says is handed in, with its hand-in line ahead: the addon saved that line as done
  const iT = ahead((s) => s.t === 'turnin' && s.q && inLog.has(s.q) && (iD < 0 || s.q !== st[iD].q) && !s.in && !s.dq);
  if (iT >= 0) { c.iT = iT; c.QT = st[iT].q; c.done.push(c.QT); c.log = c.log.filter(q => q !== c.QT); c.gDone.push(iT + 1);
    st.forEach((s, i) => { if (s.q === c.QT && i >= L) c.gDone.push(i + 1); }); }
  // a quest done off the saved route (site.offQ): a pickup ahead the game says you already did
  const iO = ahead((s, i) => s.t === 'accept' && s.q && s.q !== c.QS && s.q !== c.QT && !done.has(s.q) && !inLog.has(s.q) && !s.in && !s.dq);
  c.QO = iO >= 0 ? st[iO].q : null; if (c.QO) c.offQ.push(c.QO);
  // a quest from your log with its objective line ahead (one line), for the old-done check
  const iU = ahead((s) => s.t === 'do' && s.q && inLog.has(s.q) && (iD < 0 || s.q !== st[iD].q) && s.q !== c.QT && !s.in && !s.dq && !s.rd && st.filter(x => x.t === 'do' && x.q === s.q).length === 1);
  if (iU >= 0) { c.iU = iU; c.QU = st[iU].q; }
  // a quest you haven't taken, its pickup and objective ahead: the save says its objective and hand-in lines are done
  const iN = ahead((s, i) => s.t === 'do' && s.q && ![c.QS, c.QT, c.QO, c.QU].includes(s.q) && (iD < 0 || s.q !== st[iD].q) && !done.has(s.q) && !inLog.has(s.q) && !s.in && !s.dq && !s.rd && st.some((x, j) => j >= L && j < i && x.q === s.q && x.t === 'accept'));
  if (iN >= 0) { c.iN = iN; c.QN = st[iN].q; st.forEach((s, i) => { if (s.q === c.QN && i >= L && s.t !== 'accept') c.gDone.push(i + 1); }); }
  return c;
}
(async () => {
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const PORT = srv.address().port;
  const b = await chromium.launch(), bad = [], errs = []; let nChk = 0;
  const ids = fs.readdirSync(D + 'routes').filter(f => /\.json$/.test(f) && !/-opt\.json$|-u[0-9a-f]{8}\.json$/.test(f)).map(f => f.replace('.json', '')).filter(id => FILT.some(x => id.includes(x)));
  for (const id of ids) {
    const R = JSON.parse(fs.readFileSync(D + 'routes/' + id + '.json')); R.id = id;
    if (!GJ.routes[id]) { bad.push(id + ': not in JunhotsGuide.json'); continue; }
    const c = makeCase(R), t = Math.floor(Date.now() / 1000) - 600;
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.route('**/level-route/', async rt => { let s = fs.readFileSync(process.env.PAGE || path.join(PUB, 'level-route', 'index.html'), 'utf8');   // (from disk: a fetch through the test server could reset under load, CI 5 Dec)
      if (!s.includes('  function loadSPF(text) {')) throw new Error('hook anchor'); await rt.fulfill({ status: 200, contentType: 'text/html', body: s.replace('  function loadSPF(text) {', HOOK) }); });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(id + ': ' + e.message));
    await p.addInitScript(([r, k]) => { if (!sessionStorage.getItem('init')) { localStorage.clear(); sessionStorage.setItem('init', 1); } localStorage.setItem('lr.race', r); localStorage.setItem('lr.cls', k); }, [R.race, R.cls]);
    await p.goto('http://127.0.0.1:' + PORT + '/level-route/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__lrX && window.__lrX('!!(QA && R && rows.length)'), null, { timeout: 60000 });
    const put = async (sel, name, text) => { await p.waitForSelector(sel, { state: 'attached', timeout: 30000 }); await p.setInputFiles(sel, { name, mimeType: 'text/plain', buffer: Buffer.from(text) }); await p.waitForTimeout(1500); };
    const LASTQ = R.steps.filter(s => s.t === 'accept' && s.q && MQ[s.q] && R.steps.some(x => x.q === s.q && x.t === 'turnin')).pop().q;   // (dropped in game, the route passes its giver later)
    await p.evaluate(l => localStorage.setItem('lr.aband.Testy', l), OFFQ + ',' + LASTQ);
    await put('#snapFile', 'GearSnapshot.lua', gearFile(c, t));
    await put('#guideFile', 'JunhotsGuide.lua', guideFile(c, t + 5));
    const look = () => p.evaluate(c => window.__lrX(`(function (c) {
      var rowOf = function (i) { return rows.find(function (r) { return r.k === 'step' && [r.i].concat((r.more || []).map(function (m) { return m.i; })).indexOf(i) >= 0; }); };
      var shown = function (q) { return rows.some(function (r) { return r.k === 'step' && stepsOf(r).some(function (s) { return s.q === q; }); }); };
      var o = { synced: !!(SYNC && SYNC.t) };
      if (c.QS) o.skipPickup = ABH.has(c.QS) && !shown(c.QS);
      // (the line itself: a row can hold several lines of the same kind)
      if (c.iD != null) o.skipLine = !!ticks[c.iD + ':do'] || !rowOf(c.iD);
      if (c.iT != null) o.doneLine = doneQ.has(c.QT) && (!!ticks[c.iT + ':turnin'] || !rowOf(c.iT) || isDone(rowOf(c.iT)) || stepsOf(rowOf(c.iT)).length > 1);
      if (c.QO) o.offRoute = doneQ.has(c.QO);
      if (c.iN != null) o.notTaken = !ticks[c.iN + ':do'] && !doneQ.has(c.QN) && !R.steps.some(function (s, i) { return s.q === c.QN && ticks[i + ':' + s.t]; });
      // (Hostile: every Timbermaw pickup ahead you can't take is left out and says why)
      var tw = M.rep && M.rep['576'] ? Object.keys(M.rep['576'].need).map(Number).filter(function (q) { return R.steps.some(function (s) { return s.q === q && s.t === 'accept'; }) && !doneQ.has(q) && !logQ.has(q); }) : [];
      if (tw.length) o.reputation = tw.every(function (q) { return ABH.has(q) && !shown(q) && REPWHY[q] && REPWHY[q].f === 'Timbermaw Hold' && REPWHY[q].has === 'Hostile' && /^(Neutral|Friendly)$/.test(REPWHY[q].need); });
      return o; })(${JSON.stringify(c)})`), c);
    const tell = (o, when) => {
      if (!o.synced) { bad.push(id + when + ': the page did not sync with the guide save'); return; }
      const name = { skipPickup: 'skip pickup (quest ' + c.QS + ')', skipLine: 'skip line (line ' + (c.iD + 1) + ')', doneLine: 'done line (line ' + (c.iT + 1) + ')', offRoute: 'off-route (quest ' + c.QO + ')', notTaken: 'not taken (quest ' + c.QN + ', line ' + (c.iN + 1) + ')', reputation: 'reputation (Timbermaw Hold quests)' };
      Object.keys(name).forEach(k => { if (o[k] == null) return; nChk++; if (!o[k]) bad.push(id + when + ': ' + name[k] + (k === 'notTaken' ? ': its lines count as done' : ' not shown on the page')); });
    };
    tell(await look(), '');
    // (the way to a flight, boat or zeppelin: its own start is named, never a zone, whose boxes overlap: "Run north to Durotar" for Ratchet, 23 Dec)
    { nChk++; const tx = await p.evaluate(() => window.__lrX(`(function () { var a = R.fac[0] === 'A' ? 6 : 1, b = R.fac[0] === 'A' ? 5 : 2, p = { map: 1, x: -2000, y: -2600 }, d = T.d.docks[b], e = T.d.docks[a], w = Object.keys(T.places).filter(function (k) { var q = T.places[k]; return q.map === e[0] && Math.hypot(q.x - e[1], q.y - e[2]) < 60; })[0], to = { map: 0, x: d[1] - 900, y: d[2], zone: 'There' };
        return T.describe({ legs: [{ k: 'walk', to: w, secs: 600 }, { k: 'boat', a: a, b: b, secs: 200 }, { k: 'walk', to: null, secs: 90 }] }, p, to) + '|' + T.describe({ legs: [{ k: 'walk', to: null, secs: 90 }] }, p, to); })()`));
      if (!/^Run \w+, then take the boat (Ratchet to Booty Bay|Theramore to Menethil Harbor), then run \w+\|Run \w+ to There$/.test(tx)) bad.push(id + ': the way to a boat reads "' + tx + '"'); }
    { nChk++; const tile = await p.$('[data-ys="off"]'); if (tile) { await tile.click(); await p.waitForTimeout(300); }
      const L = await p.evaluate(() => { var u = document.querySelector('.ys-list'); return u ? Array.from(u.querySelectorAll('li')).map(li => li.innerHTML) : []; });
      const un = L.filter(h => /<span class="ys-n">[^<]*\bQuest \d+\b/.test(h)), heads = L.filter(h => !/ys-n/.test(h)).map(h => h.replace(/<[^>]+>/g, ''));
      const mine = L.filter(h => h.indexOf('>' + ent(MQ[LASTQ][0]) + '<') >= 0), off = L.filter(h => h.indexOf('>' + ent(QAQ[OFFQ][0]) + '<') >= 0);
      if (!tile) bad.push(id + ': skipped list: no quest log tile with a dropped quest');
      else if (un.length) bad.push(id + ': skipped list: rows show a number, not a name: ' + un.slice(0, 2).join(' | '));
      else if (mine.length !== 1 || !/Worth adding back/.test(mine[0]) || !/data-abq/.test(mine[0])) bad.push(id + ': skipped list: dropped quest ' + LASTQ + ' (' + MQ[LASTQ][0] + ') not listed once as "Worth adding back": ' + mine.length + ' ' + (mine[0] || '').replace(/<[^>]+>/g, ' ').slice(0, 120));
      else if (off.length) bad.push(id + ': skipped list: a dropped quest on no route is listed: ' + QAQ[OFFQ][0]);
      else if (heads.filter(h => /abandon/i.test(h)).length) bad.push(id + ': skipped list: two abandon headers: ' + heads.join(' / ')); }
    // newer game files (the same state, saved a minute later): what the addon skipped stays done
    await put('#snapFile', 'GearSnapshot.lua', gearFile(c, t + 60));
    tell(await look(), ' (after newer game files)');
    // old done: Done on that objective now, then newer game files that say it isn't finished
    if (c.iU != null) {
      await p.evaluate(i => window.__lrX('ticks[' + i + " + ':do'] = 1; saveTicks(); render(); 1"), c.iU);
      await put('#snapFile', 'GearSnapshot.lua', gearFile(c, t + 120, c.QU));
      const od = await p.evaluate(c => window.__lrX(`(function (c) { return { tick: !!ticks[c.iU + ':do'], nf: typeof nfQ === 'function' ? nfQ(c.QU) : null, left: !!objLeft(c.QU) }; })(${JSON.stringify(c)})`), c);
      nChk++; if (od.tick || !od.left) bad.push(id + ': old done (quest ' + c.QU + ', line ' + (c.iU + 1) + '): Done kept after newer game files say it is not finished');
    }
    // not taken: Done on its objective, then newer game files (still not in your log): the Done goes
    if (c.iN != null) {
      await p.evaluate(i => window.__lrX('ticks[' + i + " + ':do'] = 1; saveTicks(); render(); 1"), c.iN);
      await put('#snapFile', 'GearSnapshot.lua', gearFile(c, t + 180));
      nChk++; if (await p.evaluate(i => window.__lrX('!!ticks[' + i + " + ':do']"), c.iN)) bad.push(id + ': not taken (quest ' + c.QN + ', line ' + (c.iN + 1) + '): Done on its objective kept after newer game files say it is not in your log');
    }
    // route update: the route was changed after you ticked by hand up to level 40, with a low quest now on it that you never did
    { const st = R.steps, n = st.length, K = st.findIndex(s => s.lv >= 40 && s.w), alone = q => !st.some(s => s.q !== q && MQ[s.q] && (MQ[s.q][9] || [[], []]).some(l => (l || []).includes(q)));
      const X = (st.slice(0, K).find((s, i) => s.t === 'accept' && MQ[s.q] && MQ[s.q][1] <= 20 && alone(s.q) && st.some((x, j) => j > i && j < K && x.q === s.q && x.t === 'turnin')) || {}).q, tk = {};
      st.slice(0, K).forEach((s, i) => { if (s.t !== 'section' && s.t !== 'note' && s.q !== X) tk[i + ':' + s.t] = 1; });
      const c2 = await b.newContext({ viewport: { width: 1300, height: 900 } }), p2 = await c2.newPage(); p2.on('pageerror', e => errs.push(id + ' update: ' + e.message));
      await c2.route('**/level-route/', async rt => { let s = fs.readFileSync(process.env.PAGE || path.join(PUB, 'level-route', 'index.html'), 'utf8');   // (from disk: a fetch through the test server could reset under load, CI 5 Dec)
      if (!s.includes('  function loadSPF(text) {')) throw new Error('hook anchor'); await rt.fulfill({ status: 200, contentType: 'text/html', body: s.replace('  function loadSPF(text) {', HOOK) }); });
      await p2.route(/\/data\/routes\/[^/]+\.json/, r => r.request().url().includes('/' + id + '.json') ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.assign({}, R, { prev: { h: 'old.' + n, rm: [[0, 0, n]] } })) }) : r.continue());
      await p2.addInitScript(([i, r, k, t, h]) => { localStorage.setItem('lr.race', r); localStorage.setItem('lr.cls', k); if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('lr.ticks.' + i, t); localStorage.setItem('lr.th.' + i, h); } }, [id, R.race, R.cls, JSON.stringify(tk), 'old.' + n]);
      await p2.goto('http://127.0.0.1:' + PORT + '/level-route/', { waitUntil: 'load' }); await p2.waitForSelector('.stop.here', { timeout: 60000 });
      const got = await p2.evaluate(i => ({ t: JSON.parse(localStorage.getItem('lr.ticks.' + i) || '{}'), h: ((document.querySelector('.stop.here') || {}).innerText || '').replace(/\s+/g, ' '), n: ((document.querySelector('#side .stop.here') || {}).previousElementSibling || {}).innerText || '',
        u: [...document.querySelectorAll('#nbody .then li .n')].map(e => +e.textContent) }), id), lost = Object.keys(tk).filter(k => !got.t[k]), lv = +(got.h.match(/level (\d+)/) || [])[1] || 0;
      nChk++; if (!/^The route changed\. \d+ early quests? you no longer need (is|are) ticked off\./.test(got.n)) bad.push(id + ': route update: no note above the stop you are at that quests were ticked off: ' + got.n.slice(0, 60));
      // ("Coming up" lists stops with something left to do, never one that is done; board 23 Dec)
      const cd = await p2.evaluate(u => window.__lrX('(function (u) { return u.filter(function (n) { return stops.some(function (t) { return t.num === n && stopDone(t); }); }); })')(u), got.u);
      nChk++; if (!got.u.length || cd.length) bad.push(id + ': route update: "Coming up" ' + (got.u.length ? 'lists stops that are done: ' + cd.join(', ') : 'lists no stop'));
      nChk += 2; if (lost.length) bad.push(id + ': route update: ' + lost.length + ' ticks lost (' + lost.slice(0, 3).join(', ') + ')');
      if (!X || !got.t[st.findIndex(s => s.q === X && s.t === 'accept') + ':accept'] || lv && lv < 20) bad.push(id + ': route update: at level 40 the page goes back for a quest far below you (' + X + ' ' + ((MQ[X] || [])[0]) + '): ' + got.h.slice(0, 90)); await c2.close(); }
    console.log(id + ': skip pickup ' + (c.QS || '-') + ', skip line ' + (c.iD != null ? c.iD + 1 : '-') + ', done line ' + (c.iT != null ? c.iT + 1 : '-') + ', off-route ' + (c.QO || '-') + ', old done ' + (c.QU || '-') + ', not taken ' + (c.QN || '-'));
    // same place, no quest: a fresh start (no ticks), the addon's plan some lines further on
    { const st = R.steps, L0 = c.here - 1, inLog = new Set(c.log), dn = new Set(c.done);
      const NQ = st.map((s, i) => i).filter(i => i < L0 && ['train', 'hearth', 'bind', 'fp'].includes(st[i].t));
      const iAt = st.findIndex((s, i) => i > L0 + 30 && s.t === 'accept' && s.q && !dn.has(s.q) && !inLog.has(s.q) && !s.in && !s.dq && !s.rd && s.q !== c.QS && s.q !== c.QO && s.q !== c.QN
        // (never a follow-up of a quest that isn't handed in: the addon can't have you there. Tauren Hunter 23 Dec: 529 after 527 and 528)
        && !((MQ[s.q] || [])[9] || []).some(l => (l || []).some(x => !dn.has(x) && st.some(y => y.q === x))));
      const c2 = Object.assign({}, c, { gSkip: [], gHand: [], gDone: [], at: iAt + 1 });
      for (let i = 0; i < L0; i++) if (!['section', 'note'].includes(st[i].t)) { c2.gDone.push(i + 1); if (!st[i].q) c2.gHand.push(i + 1); }
      const place = () => p.evaluate(([i, nq]) => window.__lrX(`(function (i, nq) {
        var idx = function (r) { return r.k === 'step' ? [r.i].concat((r.more || []).map(function (m) { return m.i; })) : [r.i]; };
        var row = function (i) { return rows.find(function (r) { return r.k === 'step' && idx(r).indexOf(i) >= 0; }); };
        var on = skipStop || hereStop, rw = row(i), nx = rows.find(function (r) { return r.n >= (rw ? rw.n : 0) && r.k === 'step' && r.i < R.n0 && r.s.t !== 'note' && !isDone(r) && !stepsOf(r).every(rdOff); });
        return { row: !!rw, ok: !!(on && nx && on.rows.indexOf(nx) >= 0), nq: nq.filter(function (n) { return row(n) && !isDone(row(n)); }), nqN: nq.filter(function (n) { return row(n); }).length, at: SYNC && SYNC.at }; })(${i}, ${JSON.stringify(nq)})`), [iAt, NQ]);
      const clear = () => p.evaluate(() => { window.__lrX('ticks = {}; saveTicks(); 1'); Object.keys(localStorage).filter(k => /^lr\.(guideT|gskip|plan|hold|skip)/.test(k)).forEach(k => localStorage.removeItem(k)); });
      await clear();
      await put('#snapFile', 'GearSnapshot.lua', gearFile(c2, t + 240)); await clear();   // (the addon save from before is read again with every jj Snapshot file)
      await put('#guideFile', 'JunhotsGuide.lua', guideFile(c2, t + 245));
      let o = await place(); nChk += 2;
      if (!o.row || !o.ok) bad.push(id + ': same place: the addon has you on line ' + (iAt + 1) + ', the page goes on from somewhere else');
      if (o.nq.length || !o.nqN) bad.push(id + ': no quest: ' + o.nq.length + ' of ' + o.nqN + ' trainer, inn, hearth and flight point lines done in the addon, not on the page: ' + o.nq.slice(0, 3).map(i => (i + 1) + ' ' + st[i].t).join(', '));
      await p.evaluate(i => window.__lrX('ticks[' + i + " + ':accept'] = 1; saveTicks(); render(); 1"), iAt);
      o = await place(); nChk++; if (!o.ok) bad.push(id + ': same place: Done on line ' + (iAt + 1) + ' did not move the page on to the next one');
      const c3 = Object.assign({}, c2, { at: null });
      await put('#snapFile', 'GearSnapshot.lua', gearFile(c3, t + 300)); await put('#guideFile', 'JunhotsGuide.lua', guideFile(c3, t + 305));
      o = await place(); nChk++; if (o.at != null) bad.push(id + ': same place: an older addon save without a place still moved you'); }
    { const st = R.steps, W = { 'Scarlet Monastery': 1, 'Dire Maul': 1, 'Stratholme': 1 }, nm = d => { const m = /^(.+?): /.exec(d || ''); return m && W[m[1]] ? m[1] : d; };
      const all = [...new Set(st.filter(s => s.in && s.dun).map(s => nm(s.dun)))], off = [all[all.length - 3], 'Scarlet Monastery'].sort();
      const c4 = Object.assign({}, c, { gSkip: [], gHand: [], gDone: [], offQ: [], at: null });
      let n = 400; const load = async dun => { n += 60; await put('#snapFile', 'GearSnapshot.lua', gearFile(c4, t + n)); await put('#guideFile', 'JunhotsGuide.lua', guideFile(Object.assign({}, c4, { dun }), t + n + 5));
        return p.evaluate(() => window.__lrX(`(function () { var on = {}; rows.forEach(function (r) { if (r.k === 'step') stepsOf(r).forEach(function (s) { if ((s.in || s.dq) && !doneQ.has(s.q)) on[dunName(s.dq || s.dun)] = 1; }); });
          var b = {}; document.querySelectorAll('#duns [data-dun]').forEach(function (x) { b[x.dataset.dun] = x.checked; }); return { on: Object.keys(on), box: b, all: dunOn }; })()`)); };
      const want = (o, out, what) => { nChk++; const bad1 = out.filter(d => o.on.includes(d) || o.box[d] !== false), miss = all.filter(d => !out.includes(d) && !o.on.includes(d) && st.some(s => s.in && nm(s.dun) === d && s.q && !c4.done.includes(s.q)) && o.box[d] !== true);
        if (bad1.length || miss.length || !o.all) bad.push(id + ': dungeons off: ' + what + ': still on the page ' + JSON.stringify(bad1) + ', gone with them ' + JSON.stringify(miss)); };
      want(await load(null), [], 'an older save');
      want(await load(off.join(',')), off, off.join(' and ') + ' off in the Guide');
      await p.evaluate(d => { document.querySelector('#duns [data-dun="' + d + '"]').click(); }, off[0]);
      want(await load(off.join(',')), [off[1]], off[0] + ' back on with a click');
      nChk++; if ((await load('off')).all) bad.push(id + ': dungeons off: all off in the Guide, still on the page');
      want(await load(''), [], 'all on again in the Guide'); }
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log('\n' + ids.length + ' routes, ' + nChk + ' checks');
  console.log('PROBLEMS ' + bad.length); bad.forEach(x => console.log('  ' + x));
  console.log('PAGE ERRORS ' + errs.length); errs.slice(0, 20).forEach(x => console.log('  ' + x));
  process.exit(bad.length || errs.length || !ids.length ? 1 : 0);
})();
