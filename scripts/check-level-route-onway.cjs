#!/usr/bin/env node
// Level route: a quest from your log with its hand-in ON THE WAY is handed in, never "abandon" (Jun 5 Dec in Un'Goro:
// Volcanic Activity, ready, hand-in at Ratchet, said "abandon, 27 min trip" though the route flies past Ratchet; "its on
// the way so can turn in real quick", "well fix the anything like that error").
//   node scripts/check-level-route-onway.cjs [route filter]     STRIDE=n (every nth route spot) SEED=n W=4 PAGE=<other index.html>
// Stands you at spots all along every route with the route done up to there, and puts in your log quests the route
// doesn't have (ready, or still to do with a spot and a time for their objectives) whose hand-in is near a flight
// master and little out of the way between two stops ahead (as the crow flies), the 8 least out of the way per spot. For each it times, by itself, the cheapest stop between two stops the route goes to anyway (from the stop
// before, to its objectives, to its hand-in, on to the next stop, minus the trip the route takes anyway), over the next
// 2 levels of the route. Where that clearly pays (XP per minute at least 1.5x the route's own pace there), the page must
// hand it in on the route: on the route in the quest log list, with a hand-in line, not "Abandon it".
// Exits 1 on any miss or page error.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const FILT = process.argv[2] || '';
const SEED = +(process.env.SEED || 0), STRIDE = +(process.env.STRIDE || 40), W = +(process.env.W || 4), PAY = 1.5, NC = 8;
const PUB = process.env.PUB || path.join(__dirname, '..', 'public'), D = PUB + '/level-route/data/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const HOOK = `window.__ow = function (c, a) { return eval(c).apply(null, a); };\n  function loadSPF(text) {`;
// in the page: your game file, then the quests to test, and what the page did with each
// Jun's own case, always tested: Orc Warlock in Un'Goro at level 55, Volcanic Activity ready
// (by place, not by line number: the route's last line in Un'Goro before level 56; the new route of 23 Dec had line 2100 in Arathi)
const PINZ = { 'durotar-Orc-Warlock': [{ z: 490, lv: 56, q: [4502] }] };
const pinOf = (id, st) => { const o = {}; (PINZ[id] || []).forEach(p => { let k = -1; st.forEach((s, i) => { if (s.z === p.z && s.w && !s.in && (s.t === 'accept' || s.t === 'turnin') && s.lv < p.lv) k = i; }); if (k < 0) throw new Error(id + ': no line in zone ' + p.z + ' for the pinned case'); o[k] = p.q; }); return o; };
// Jun's own case, always tested: Orc Warlock at 55 in Swamp of Sorrows near Stonard, The Burning Beast ready (6 Dec)
const PINH = { 'durotar-Orc-Warlock': { 2209: { L: 55, c: [{ q: 81900, Y: { map: 0, x: -10495.7, y: -3248.4, z: 8 } }] } } };
// The order quests stand in your log changes nothing: a quest that found no trip is looked at again once the others are drawn (the Guide thread,
// 23 Dec: Troll Mage 46 in the Hinterlands, two quests of Faldir's Cove left behind; whichever stood first in the log was called grey).
const PINO = { 'durotar-Troll-Mage': { at: 7840, q: [662, 665] } };
const RUN = `(function (done, log, L, at, nc, pay, mode, pin) {
  // (the flight masters you know: the route's own up to here)
  known = new Set(); R.steps.slice(0, at).forEach(function (s) { if (s.t === 'fp' && s.nd) known.add(s.nd); });
  var s0 = R.steps[at], P = function (p) { return p && p[2] ? { map: p[2][0], x: p[2][1], y: p[2][2] } : null; };
  var onR = {}; R.steps.forEach(function (s) { if (s.q) onR[s.q] = 1; });
  var setUp = function (extra, Y) {
    pmClear();   // (no answers from another spot: each spot is a first look)
    logQ = new Map(); log.forEach(function (q) { logQ.set(q, { ready: false, obj: [], title: '' }); });
    extra.forEach(function (c) { logQ.set(c.q, { ready: c.ready, obj: c.ready ? [] : [{ text: 'x: 0/1', done: false }], title: '' }); });
    snap = { name: 'T', level: L, where: Y ? { cont: Y.map, wx: Y.x, wy: Y.y, zone: zn(Y.z), x: 50, y: 50, map: 0, time: 0 } : { cont: s0.w[0], wx: s0.w[1], wy: s0.w[2], zone: zn(s0.z), x: 50, y: 50, map: 0, time: 0 }, hearth: '', cls: R.cls, done: done, n: logQ.size, folded: false, at: '' };
    ticks = {}; $('char').innerHTML = '<option>T</option>'; applyQuests(); };
  setUp([]);
  if (mode === 'order') { var bO = [], nO = 0; pin.forEach(function (q) { doneQ.delete(q); }); var dn = done.filter(function (q) { return pin.indexOf(q) < 0; }); done = dn;
    [[0, 0], [0, 1], [1, 0], [1, 1]].forEach(function (rd) { var l = pin.map(function (q, i) { return { q: q, ready: !!rd[i % 2] }; });
      var ask = function (l) { LOGAT.R = null; ls.set('lr.logat', ''); LOGKEEP = {}; setUp(l); return l.map(function (c) { return QA.q[c.q][0] + ' (' + c.q + ') ' + (LOGST[c.q] || {}).st; }).sort().join(', '); }, a = ask(l), b = ask(l.slice().reverse()); nO++;
      if (a !== b) bO.push('the order of your quest log decides: ' + a + ' or ' + b); });
    return { n: nO, bad: bO, info: 'order' }; }
  // the stops ahead (as the page draws them, the route's own lines), next 2 levels
  var mkStops = function () { var stops = [], lv0 = null;
  var hz = false;   // (a hearth between two stops: no trip to time, the hand-in then the hearth)
  // (from where the trip goes on: stops of your zone put first are skipped, as the page's side trips do, addLogSteps hh)
  var h0 = here; if (typeof HFSET !== 'undefined' && HFSET && pick && skipStop) { var hfG = HFSET.split(',').map(Number), st0h = pick.sts.find(function (st) { return hfG.indexOf(st.gi) < 0 && !stopDone(st); }); if (st0h) h0 = st0h.rows[0].n; }
  for (var n = h0; n < rows.length && stops.length < 400; n++) { var r = rows[n]; if (r.k === 'step' && r.s.t === 'hearth' && stops.length) hz = true; if (r.k !== 'step' || !r.s.w || r.s.in || r.i >= R.n0 || isDone(r)) continue;   // (a line you did is no stop ahead: with one line left open far behind, 'here' is that line and all you did since came after it; CI 23 Dec, Skyborne Warrior 55, Wake Memories)
    if (lv0 == null) lv0 = r.s.lv || L; if ((r.s.lv || L) > lv0 + 2) break;
    var w = { map: r.s.w[0], x: r.s.w[1], y: r.s.w[2], lv: Math.floor(r.s.lv || L), i: r.i }, pv = stops[stops.length - 1];
    if (hz) { w.h = 1; hz = false; }
    if (!pv || w.h || pv.map !== w.map || Math.hypot(pv.x - w.x, pv.y - w.y) > 30) stops.push(w);
    else pv.lv = w.lv; }   // (the level you leave a stop at: a hand-in on the way comes after its last line; CI 6 Dec, SkyborneH Rogue 58->59)
  stops.h0 = h0; return stops; };
  var stops = mkStops();
  if (stops.length < 2) return { n: 0, bad: [] };
  var kn = new Set(known ? Array.from(known) : []); (RouteTravel.START_FP[R.race] || []).forEach(function (y) { kn.add(y); }); tpKn(kn);
  var o = { known: kn, fac: R.fac[0], lvl: L, cls: R.cls }, rt = function (a, b) { var r = T.route(a, b, o); return r ? r.secs : 1e9; };
  var fms = Object.keys(T.taxi).map(Number).filter(function (id) { var t = T.taxi[id]; return !t.cls && (!t.fac || t.fac === R.fac[0] || t.fac === 'N') && kn.has(id); });
  // quests the route doesn't have, for you, not grey, hand-in near a flight master you know, on a continent the stops ahead are on
  if (mode === 'here') {
    // you stand near a ready hand-in the route never goes near: handed in from where you are, then on to the route's next
    // stop, when that pays (Jun 6 Dec in Swamp of Sorrows: The Burning Beast ready, Bloodmage Lynnore just south in the
    // Blasted Lands; "its little different zone but its close")
    // (a dungeon you go to next counts as the next stop, at its door: CI 22 Dec, Orc Shaman 35, Martek the Exiled was timed
    // on to Ratchet, two stops past City of Dalaran)
    var mkF = function (stops) { var F = stops[0]; for (var nf = stops.h0; nf < rows.length; nf++) { var rf = rows[nf]; if (rf.k !== 'step' || !rf.s.w || rf.i >= R.n0 || isDone(rf)) continue; if (rf.s.in) F = { map: rf.s.w[0], x: rf.s.w[1], y: rf.s.w[2], lv: Math.floor(rf.s.lv || L), i: rf.i }; break; } return F; }, F = mkF(stops);
    var o2 = { known: kn, fac: R.fac[0], lvl: L, cls: R.cls }, rt2 = function (a, b) { var r = T.route(a, b, o2); return r ? r.secs : 1e9; };
    var hc = (pin || []).map(function (p) { return { q: p.q, Y: p.Y, pin: 1 }; }), gen = [];
    Object.keys(QA.q).forEach(function (k) { var q = +k, x = QA.q[q];
      if (onR[q] || doneQ.has(q) || logQ.has(q) || x[21] & 31 || !forMe(q) || (x[2] || 0) > L || (x[1] || 0) <= greyAt(L + 2) || (x[1] || 0) > L || !x[17]) return;
      var E = P(x[18]); if (E) gen.push({ q: q, Y: { map: E.map, x: E.x + 300, y: E.y, z: x[9] }, lv: x[1] }); });
    gen.sort(function (a, b) { return Math.abs(a.lv - L) - Math.abs(b.lv - L) || a.q - b.q; }); hc = hc.concat(gen.slice(0, nc));
    var badH = [], nH = 0;
    hc.forEach(function (c) { var x = QA.q[c.q], E = P(x[18]); if (!E || c.pin && doneQ.has(c.q)) return;   // (a pinned quest the route itself has handed in by here: Orc Warlock's The Burning Beast, 22 Dec)
      var d = rt2(c.Y, E) + 10 + rt2(E, F) - rt2(c.Y, F), xp = Math.round(x[17] * xpf(L - x[1]));
      if (!c.pin && (!(d < 1e8) || xp / Math.max(60, d) < pay * lvPace(L))) return;   // (a pinned case is checked either way)
      nH++; setUp([{ q: c.q, ready: true }], c.Y); var g = LOGST[c.q] || {};
      // (timed on to the stop the page goes to from there: standing there can put another part of the trip back first. A
      // pinned case is checked either way; CI 23 Dec, Orc Shaman 28 in Stonetalon, Further Instructions: on to Ashenvale, not Thousand Needles)
      if (!c.pin) { var s2 = mkStops(); if (!s2.length) return; var F2 = mkF(s2); d = rt2(c.Y, E) + 10 + rt2(E, F2) - rt2(c.Y, F2); if (!(d < 1e8) || xp / Math.max(60, d) < pay * lvPace(L)) return; }
      var tin = rows.some(function (r) { return r.k === 'step' && stepsOf(r).some(function (s) { return s.q === c.q && s.t === 'turnin'; }); });
      // (with the hand-in on the trip the page can go on to another stop first, where it no longer pays: then "no" is right. Both
      // answers are tried; CI 24 Dec, Gnome Warrior 36 at the Mirage Raceway, Delivery to the Gnomes: 30 s on the way to the Swamp
      // of Sorrows, but with it done the page goes to Booty Bay next, 114 s)
      if (!c.pin && (g.st !== 'on' || !tin) && pmOn()) { pmGet().s[c.q + 'r'] = 1; applyQuests(); var s3 = mkStops(); if ((LOGST[c.q] || {}).st === 'on' && s3.length) { var F3 = mkF(s3), d3 = rt2(c.Y, E) + 10 + rt2(E, F3) - rt2(c.Y, F3); if (xp / Math.max(60, d3) < pay * lvPace(L)) return; } }
      if (g.st !== 'on' || !tin) badH.push(x[0] + ' (' + c.q + ', ready, you ' + Math.round(Math.hypot(c.Y.x - E.x, c.Y.y - E.y)) + ' yd away): ' + (g.st || 'not listed') + (g.secs ? ' ' + Math.round(g.secs) + ' s trip' : '') + (tin ? '' : ', no hand-in line') + '; from where you are it costs ' + Math.round(d) + ' s for ' + xp + ' xp'); });
    return { n: nH, bad: badH, info: 'here ' + hc.map(function (c) { return c.q; }).join(' ') };
  }
  var maps = {}; stops.forEach(function (w) { maps[w.map] = 1; });
  var cand = [];
  Object.keys(QA.q).forEach(function (k) { var q = +k, x = QA.q[q];
    if (onR[q] || doneQ.has(q) || logQ.has(q) || x[21] & 31 || !forMe(q) || (x[2] || 0) > L || (x[1] || 0) <= greyAt(L + 2) || !x[17]) return;
    var E = P(x[18]); if (!E || !maps[E.map]) return;
    var ready = mode === 'ready', O = ready ? null : P(x[16]); if (!ready && (!O || O.map !== E.map || x[20] == null)) return;
    var fm = fms.some(function (id) { var t = T.taxi[id]; return t.map === E.map && Math.hypot(t.x - E.x, t.y - E.y) < 400; }); if (!fm) return;
    var nr = Math.min.apply(null, stops.map(function (w) { return w.map === E.map ? Math.hypot(w.x - E.x, w.y - E.y) : 1e9; }));
    if (nr < 300) return;   // (near a stop of the route: handed in there, another check's case)
    // little out of the way of a trip between two stops, as the crow flies (A to it to B, less A to B)
    var sg = 1e9; for (var i = 0; i + 1 < stops.length; i++) { var A = stops[i], B = stops[i + 1]; if (A.map !== E.map || !B.h && B.map !== E.map) continue;
      sg = Math.min(sg, Math.hypot(A.x - E.x, A.y - E.y) + (B.h ? 0 : Math.hypot(E.x - B.x, E.y - B.y) - Math.hypot(A.x - B.x, A.y - B.y))); }
    if (sg > 2500) return;
    cand.push({ q: q, x: x, E: E, O: O, ready: ready, nr: sg }); });
  cand.sort(function (a, b) { return a.nr - b.nr; }); var pk = cand.slice(0, nc);
  if (mode === 'ready') (pin || []).forEach(function (q) { if (!pk.some(function (c) { return c.q === q; })) pk.push({ q: q, x: QA.q[q], E: P(QA.q[q][18]), O: null, ready: true, nr: 0, pin: 1 }); });
  // the cheapest stop on the way, timed by itself
  var test = [];
  // (its XP where you'd be then, against the route's own pace there)
  var cost = function (c, stops) { var base = []; for (var i = 0; i + 1 < stops.length; i++) base.push(stops[i + 1].h ? 0 : rt(stops[i], stops[i + 1]));
    var bestD = 1e9, bx = 0, ok = false;
    for (var i = 0; i + 1 < stops.length; i++) { var A = stops[i], B = stops[i + 1], lA = Math.max(L, A.lv); if (!B.h && A.map !== c.E.map && B.map !== c.E.map || (c.x[1] || 0) <= greyAt(lA)) continue;   // (at your level when the route line's is lower, as the page: CI 6 Dec)
      var t = 0, cur = A; if (c.O) { t += rt(cur, c.O) + c.x[20]; cur = c.O; } t += rt(cur, c.E) + 10 + (B.h ? 0 : rt(c.E, B)) - base[i];
      var xp = Math.round(c.x[17] * xpf(lA - c.x[1])); if (t < 1e8 && xp / Math.max(60, t) >= pay * lvPace(lA) && (!ok || t < bestD)) { ok = true; bestD = t; bx = xp; c.pair = A.i + '>' + B.i + ' base ' + Math.round(base[i]) + ' d(AB) ' + Math.round(Math.hypot(A.x - B.x, A.y - B.y)); } }
    return { ok: ok, d: bestD, xp: bx }; };
  pk.forEach(function (c) { var k = cost(c, stops); if (c.pin || k.ok) test.push({ q: c.q, ready: c.ready, d: Math.round(k.d), xp: k.xp, pair: c.pair, x: c.x, E: c.E, O: c.O, pin: c.pin }); });
  var info = pk.map(function (c) { return c.q + ':' + Math.round(c.nr); }).join(' ') + ' | ' + test.map(function (c) { return c.q + ' ' + c.d + 's ' + c.xp; }).join(', ') + ' | pace ' + lvPace(L);
  if (!test.length) return { n: 0, bad: [], info: info };
  setUp(test);
  // (the stops as the page draws them with these quests in your log: they can change the trip back, which chains are
  // worth going back for; CI 6 Dec, Dwarf Priest 57: two ready quests in the log took the trip back to 2080-2160 away,
  // so the cheap pair the empty-log stops had wasn't on the trip any more. A pinned quest is checked either way.)
  var stops2 = mkStops(), gone = [];
  var bad = [];
  test.forEach(function (c) { var g = LOGST[c.q] || {};
    if (!c.pin) { var k2 = cost(c, stops2); if (!k2.ok) { gone.push(c.q); return; } c.d = Math.round(k2.d); c.xp = k2.xp; }
    var tin = rows.some(function (r) { return r.k === 'step' && stepsOf(r).some(function (s) { return s.q === c.q && s.t === 'turnin'; }); });
    var dbg = ''; if (window.__owV && (g.st !== 'on' || !tin)) { var o0 = ORDER || R.steps.map(function (s, i) { return i; }), k0 = Math.max(0, o0.indexOf(rows[here].i)); var sd = logSide(c.q, QA.q[c.q], o0, k0, c.ready);
      dbg = ' [side ' + JSON.stringify(sd && { ok: sd.ok, k: sd.k, secs: Math.round(sd.secs), xp: sd.xp, cx: sd.cx, lv: sd.lv, way: sd.way }) + ' pace ' + (sd && lvPace(Math.floor(sd.lv || 1)).toFixed(1)) + ' q lv ' + QA.q[c.q][1] + ' grey@' + greyAt(L) + ' page ' + ((window.__SD || {})[c.q] || '-') + ' here.i ' + rows[here].i + ' pair ' + c.pair + ']'; }
    if (c.pin && onR[c.q] && tin) return;   // (a pinned quest the route itself has now: its own hand-in line; 6 Dec, Volcanic Activity on the Orc Warlock route)
    if (g.st !== 'on' || !tin) bad.push(QA.q[c.q][0] + ' (' + c.q + (c.ready ? ', ready' : ', to do') + '): ' + (g.st || 'not listed') + (g.secs ? ' ' + Math.round(g.secs) + ' s trip' : '') + (tin ? '' : ', no hand-in line') + '; on the way costs ' + c.d + ' s for ' + c.xp + ' xp' + dbg); });
  return { n: test.length, bad: bad, info: info + (gone.length ? ' | not on the way with them in the log: ' + gone.join(',') : '') };
})`;
const srv = http.createServer((q, r) => {
  let f = path.join(PUB, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(PUB)) { r.writeHead(403); return r.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const PORT = srv.address().port;
  const b = await chromium.launch();
  const ids = fs.readdirSync(D + 'routes').filter(f => /\.json$/.test(f) && !/-opt\.json$|-u[0-9a-f]{8}\.json$/.test(f) && FILT.split(',').some(x => f.includes(x))).map(f => f.replace('.json', ''));
  let nPos = 0, nQ = 0; const bad = [], errs = [], t0 = Date.now();
  const worker = async (list) => {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } });
  await ctx.route('**/level-route/', async rt => { const s = fs.readFileSync(process.env.PAGE || path.join(PUB, 'level-route', 'index.html'), 'utf8');
    if (!s.includes('  function loadSPF(text) {')) throw new Error('hook anchor'); await rt.fulfill({ status: 200, contentType: 'text/html', body: s.replace('  function loadSPF(text) {', HOOK) }); });
  for (const id of list) {
    const R = JSON.parse(fs.readFileSync(D + 'routes/' + id + '.json')), st = R.steps;
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(id + ': ' + e.message));
    await p.addInitScript(([r, c, v]) => { window.__owV = v; localStorage.clear(); localStorage.setItem('lr.race', r); localStorage.setItem('lr.cls', c); }, [R.race, R.cls, !!process.env.V]);
    await p.goto('http://127.0.0.1:' + PORT + '/level-route/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__ow && window.__ow('(function () { return !!(QA && R && rows.length); })', []), null, { timeout: 60000 });
    const at = []; st.forEach((s, i) => { if (s.w && s.q && (s.t === 'accept' || s.t === 'turnin') && s.lv >= 10 && s.lv < 59) at.push(i); });
    const pin = pinOf(id, st), spots = process.env.STEPS ? process.env.STEPS.split(',').map(Number) : at.filter((x, n) => n % STRIDE === SEED % STRIDE);
    for (const i of [...new Set(spots.concat(Object.keys(pin).map(Number), Object.keys(PINH[id] || {}).map(Number), PINO[id] ? st.findIndex(s => s.q === PINO[id].at && s.t === 'accept') : []).filter(i => i >= 0))].sort((x, y) => x - y)) {
      const done = new Set(), log = new Set(); st.slice(0, i).forEach(s => { if (!s.q) return; if (s.t === 'turnin') { done.add(s.q); log.delete(s.q); } else if (s.t === 'accept' && !done.has(s.q)) log.add(s.q); });
      for (const mode of ['ready', 'todo', 'here', 'order']) {
        if (mode === 'order' && !(PINO[id] && st[i].q === PINO[id].at && st[i].t === 'accept')) continue;
        const r = await p.evaluate(([c, a]) => window.__ow(c, a), [RUN, [[...done], [...log].slice(0, 25), mode === 'here' && PINH[id] && PINH[id][i] ? PINH[id][i].L : Math.floor(st[i].lv), i, NC, PAY, mode, (mode === 'here' ? (PINH[id] || {})[i] && PINH[id][i].c : mode === 'order' ? PINO[id].q : pin[i]) || []]]);
        if (process.env.V) console.log(id, i, mode, r.info);
        nPos++; nQ += r.n; r.bad.forEach(x => bad.push(id + ' line ' + i + ' (level ' + Math.floor(st[i].lv) + '): ' + x));
      }
    }
    await p.close();
  }
  await ctx.close(); };
  await Promise.all([...Array(W)].map((_, k) => worker(ids.filter((x, n) => n % W === k))));
  await b.close(); srv.close();
  console.log('routes ' + ids.length + ', spots ' + nPos + ', quests on the way tested ' + nQ + ', ' + Math.round((Date.now() - t0) / 1000) + ' s');
  bad.slice(0, +(process.env.SHOW || 40)).forEach(x => console.log('  ' + x)); errs.slice(0, 10).forEach(x => console.log('  PAGE ERROR ' + x));
  console.log('PROBLEMS ' + bad.length + (errs.length ? ' PAGE ERRORS ' + errs.length : ''));
  process.exit(bad.length || errs.length ? 1 : 0);
})();
