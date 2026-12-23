#!/usr/bin/env node
// Level route TRIP RULES sweep (Jun, 4 Dec at Kargath: "why is it telling me to run brd before i got other dungeon
// quest", "even if you fix this time, it breaks 999999 other times", "what if im somewhere else").
//   node scripts/check-level-route-trip.cjs [route filter]     STRIDE=n (every nth route stop; 1 = every stop) MODES=... W=4 SEED=n
// Stands you at stops all along every route (where your game file says you are), with progress up to there that has
// holes: quests missed here and there (gaps), a whole part skipped (skippart), only a few scattered quests done
// (scatter), or standing somewhere else on the map (elsewhere). Builds the trip back and checks every rule on it:
//   - a pickup before its objectives and hand-in, a hand-in after its objectives, a pickup after its pre-quests
//   - no quest left out (reputation, Leave out) on the trip
//   - a hand-in on the trip keeps its objective stop: a quest your game files say isn't finished has an objective
//     line of it on the trip before its hand-in (Jun 5 Dec in Moonglade, A Reliquary of Purity: its Silithus stop was
//     cut and the hand-in said "do it first"; "i really need to not have this issue")
//   - the page knows two orders for the trip (nearest stop first, or the route's own) and must keep the one with less travel
//     (more than a minute more is a break; 23 Dec, Orc Warlock 52 at Dalaran: 77 minutes)
//   mode oldsave: a Junhots Guide save made on older line numbers (every line done up to here, shifted a few lines)
//   is synced on top of the game file, then every rule again
//   - a dungeon only once you have its pickups on the trip, wherever they are (that you can take by then)
//   (a dungeon break counts when the trip could keep the rule: the pickup's stop sooner, with no other line then
//   coming before what it needs)
// Exits 1 on any break or page error.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const FILT = process.argv[2] || '';
const SEED = +(process.env.SEED || 0), STRIDE = +(process.env.STRIDE || 25), W = +(process.env.W || 4);
const MODES = (process.env.MODES || 'gaps,skippart,scatter,elsewhere,oldsave').split(',');
const PUB = process.env.PUB || path.join(__dirname, '..', 'public'), D = PUB + '/level-route/data/';
const MQ = JSON.parse(fs.readFileSync(D + 'route-meta.json')).quests;
const XPL = [0,400,900,1400,2100,2800,3600,4500,5400,6500,7600,8800,10100,11400,12900,14400,16000,17700,19400,21300,23200,25200,27300,29400,31700,34000,36400,38900,41400,44300,47400,50800,54500,58600,62800,67100,71600,76100,80800,85700,90700,95800,101000,106300,111800,117500,123200,129100,135100,141200,147500,153900,160400,167100,173900,180800,187900,195000,202300,209800];
const qrnd = (s0, q, k) => { let h = (s0 ^ Math.imul(q, 2654435761) ^ Math.imul(k, 40503)) >>> 0; h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };   // (per quest: a route with a quest more or less keeps the same random state for the rest, so live and new are compared on the same states)
const gen = s0 => { let s = s0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; return { rnd, pickOne: a => a[Math.floor(rnd() * a.length)] }; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const HOOK = `
  window.__lrT = {
    qa: function () { return !!QA && !!R && rows.length > 0; },
    // your game file: quests done, in your log, your level, and where you stand (a route step's place)
    set: function (done, log, level, at, old) {
      // (with an old save: each quest in your log has its objectives, none finished, as Gear Snapshot saves them)
      logQ = new Map(); log.forEach(function (q) { logQ.set(q, { ready: false, obj: old ? ((M.quests[q] || [])[8] || []).map(function (ob) { return { text: String(ob[0]) + ': 0/1', done: false }; }) : [], title: '' }); });
      var s = R.steps[at], where = s && s.w ? { cont: s.w[0], wx: s.w[1], wy: s.w[2], zone: zn(s.z), x: 50, y: 50, map: 0, time: 0 } : null;
      snap = { name: 'T', level: level, where: where, hearth: '', cls: R.cls, done: done, n: log.length, folded: false, at: '' };
      ticks = {}; SYNC = null; ls.set('lr.guideT.' + R.id, ''); ls.set('lr.gskip.' + R.id, ''); ls.set('lr.skip', ''); ls.set('lr.logoff', ''); saveTicks(); if (typeof pmClear === 'function') pmClear();
      try { localStorage.removeItem('lr.nearf.' + R.id); } catch (e) {}
      $('char').innerHTML = '<option>T</option>'; applyQuests();
      if (old) { snap.t = 1700000000; lrSync({ route: R.id, name: 'T', t: snap.t + 5, done: old, hand: '', skip: '' }, true); }
    },
    dump: function () { if (!pick || !skipStop) return ''; var L = [hereStop].concat(catchNext()).filter(function (x) { return x !== skipStop; });
      var sim = tripSim(L); return 'simbad ' + sim.bad + '\\n' + L.map(function (st, k) { return (k + 1) + ' ' + st.title + (stDun(st) ? ' [' + stDun(st) + ']' : '') + ' ' + sim.lines[k].map(function (s) { return s.t[0] + s.q; }).join(','); }).join('\\n'); },
    // the whole trip's travel as drawn (from where you stand, stop by stop, to where you left off) in the order the page kept,
    // and in the other order; when one order leaves stops out, the two orders of the same stops
    orders: function () {
      if (!pick || !skipStop || !NEARF || !snap || !snap.where || snap.where.wx == null) return null;
      var C = function () { return NEARF ? NEARF.kept ? NEARF.near : NEARF.route : null; }, W = function () { var q = [hereStop].concat(catchNext()).filter(function (x, i, l) { return x && x !== skipStop && l.indexOf(x) === i; }); return { c: C(), m: NEARF && NEARF.n, n: q.length, t: orderSecs(q, [], snap.where, skipStop)[0] }; };
      var a = W(); if (Math.abs(NEARF.near - NEARF.route) <= 60) return [a.t, a.t];
      var k = 'lr.nearf.' + R.id, m0 = ls.get(k), m = JSON.parse(m0), n = Object.keys(m.m).pop(); m.m[n] = !NEARF.kept; ls.set(k, JSON.stringify(m)); render();
      var b = pick && skipStop ? W() : a; ls.set(k, m0); render(); if (b.c == null) return [a.t, a.t];
      return a.n === b.n ? [a.t, Math.min(a.t, b.t)] : [a.t, a.t + (a.m === b.m ? Math.min(0, b.c - a.c) : 0)]; },   // (asked about other stops, 84 and 67: no two orders of one trip)
    // the rules, on the trip back as the page draws it
    rules: function () {
      var L0 = pick && skipStop ? [hereStop].concat(catchNext()).filter(function (x) { return x !== skipStop; }) : [];   // (no trip back: the route ahead is still checked)
      var nm = function (q) { return (M.quests[q] || [])[0] || q; };
      var dunQ = {}; R.steps.forEach(function (s) { if (s.q && (s.dun || s.dq)) (dunQ[s.dun || s.dq] = dunQ[s.dun || s.dq] || {})[s.q] = 1; });
      var dunOf = function (st) { return st.loc && st.loc.dun || null; };
      var preOk = function (q, T) { var p = (M.quests[q] || [])[9] || [[], []]; return p[0].every(function (y) { return T.has(y); }) && (!p[1].length || p[1].some(function (y) { return T.has(y); })); };
      // the trip played line by line: what breaks, and what you have before each stop
      // a quest the game says isn't finished (no Done clicks count: only your game files) with an objective line of it
      // that the trip, up to stop k, doesn't hold
      var dl = {}; for (var i = 0; i < R.n0; i++) { var x = R.steps[i]; if (x.t === 'do' && x.q && !rdOff(x)) (dl[x.q] = dl[x.q] || []).push(x); }
      var cut = function (q, k) { if (doneQ.has(q) || (logQ.get(q) || {}).ready || !dl[q]) return false;
        var left = dl[q].filter(function (x) { return !inLogDone(x); }); if (!left.length) return false;
        for (var j = 0; j <= k; j++) if (stepsAll[j].some(function (x) { return x.t === 'do' && x.q === q; })) return false;
        return true; };
      var stepsAll = [];
      var sim = function (L) {
        stepsAll = L.map(function (st) { var a = []; st.rows.forEach(function (r) { if (r.k === 'step') stepsOf(r).forEach(function (s) { a.push(s); }); }); return a; });
        var bad = [], steps = L.map(function (st) { var a = []; st.rows.forEach(function (r) { if (r.k === 'step' && !isDone(r)) stepsOf(r).forEach(function (s) { if (s.q && !doneQ.has(s.q) && !rdOff(s) && !(s.t === 'accept' && logQ.has(s.q))) a.push(s); }); }); return a; });
        var oLeft = {}; steps.forEach(function (a) { a.forEach(function (s) { if (s.t === 'do' && !inLogDone(s)) oLeft[s.q] = (oLeft[s.q] || 0) + 1; }); });
        var have = new Set(Array.from(logQ.keys())), tin = new Set(Array.from(doneQ)), hist = [];
        L.forEach(function (st, k) { hist.push({ have: new Set(have), tin: new Set(tin) });
          steps[k].forEach(function (s) { var q = s.q, w = k + 1 + ' ' + st.title + ': ' + s.t + ' ' + nm(q) + ' (' + q + ')';
            if (hidden(s)) bad.push(['left-out quest on the trip', w]);
            if (s.t === 'accept') { if (!preOk(q, tin)) bad.push(['pickup before its pre-quest', w]); have.add(q); }
            else if (!have.has(q)) bad.push([(s.t === 'do' ? 'objective' : 'hand-in') + ' before its pickup', w]);
            else if (s.t === 'do' && !inLogDone(s) && oLeft[q]) oLeft[q]--;
            if (s.t === 'turnin') { if (oLeft[q]) bad.push(['hand-in before its objectives', w]); else if (cut(q, k)) bad.push(['hand-in without its objective', w]); tin.add(q); } }); });
        hist.push({ have: have, tin: tin });
        return { bad: bad, hist: hist, steps: steps };
      };
      var S = sim(L0), bad = S.bad.slice(), nb = S.bad.length;
      // dungeons: their pickups first (anywhere on the trip). A break only when the trip could do it (the pickup's stop
      // sooner, with nothing else breaking)
      var seen = {};
      L0.forEach(function (st, f) { var Dn = dunOf(st); if (!Dn || seen[Dn] || !dunQ[Dn]) return; seen[Dn] = 1; var w0 = stW(st).w;
        L0.forEach(function (x, k) { if (k <= f || dunOf(x) === Dn) return;
          S.steps[k].forEach(function (s) { if (!(s.t === 'accept' && dunQ[Dn][s.q] && !S.hist[f].have.has(s.q) && preOk(s.q, S.hist[f].tin))) return;
            var t1 = L0.slice(0, f).concat([x], L0.slice(f).filter(function (y) { return y !== x; }));
            if (sim(t1).bad.length <= nb) bad.push(['into a dungeon before its pickup', (f + 1) + ' ' + Dn + ' before ' + (k + 1) + ' ' + x.title + ': accept ' + nm(s.q)]); }); });
      });
      // the same on the route ahead (what you see after the trip back): a hand-in of a quest your game files say isn't
      // finished, with no objective line of it before it on the trip or the route ahead, can only say "do it first"
      // (Jun 5 Dec, Alien Ecology in Un'Goro: the guide jumped to the hand-in's stop)
      var hh = skipStop ? skipStop.rows[0].n : here, seen = {}; S.steps.forEach(function (a) { a.forEach(function (s) { if (s.t === 'do') seen[s.q] = 1; }); });
      rows.forEach(function (r) { if (r.k !== 'step' || r.n < hh || isDone(r)) return; stepsOf(r).forEach(function (s) { if (!s.q || doneQ.has(s.q) || rdOff(s)) return;
        if (s.t === 'do') seen[s.q] = 1;
        else if (s.t === 'turnin' && !seen[s.q] && !(logQ.get(s.q) || {}).ready && dl[s.q] && dl[s.q].some(function (x) { return !inLogDone(x); }) && (logQ.has(s.q) || rows.some(function (y) { return y.k === 'step' && y.n >= hh && y.n < r.n && !isDone(y) && stepsOf(y).some(function (x) { return x.q === s.q && x.t === 'accept'; }); })))   // (a quest you have, or pick up on the way first)
          bad.push(['hand-in without its objective', 'route ahead line ' + (r.i + 1) + ': turnin ' + nm(s.q) + ' (' + s.q + ')']); }); });
      // a lead-in quest the game no longer offers (the quest it leads to is in your log or done, per your game files) is
      // never a line to do, on the trip or the route ahead (Jun 6 Dec: sent to Yuka Screwspigot with Ribbly Screwspigot
      // already in the log)
      var gd = new Set((snap && snap.done) || []);
      rows.forEach(function (r) { if (r.k !== 'step' || r.n < hh && L0.every(function (st) { return st.rows.indexOf(r) < 0; }) || isDone(r) || hidden(r.s)) return;
        stepsOf(r).forEach(function (s) { var t = s.q && BREAD[s.q]; if (t && s.t === 'accept' && !logQ.has(s.q) && !gd.has(s.q) && !doneQ.has(s.q) && (logQ.has(t) || gd.has(t))) bad.push(['lead-in quest after the quest it leads to', 'line ' + (r.i + 1) + ': accept ' + nm(s.q) + ' (' + s.q + '), leads to ' + nm(t) + ' (' + t + ')']); }); });
      return { n: L0.length, bad: bad };
    }
  };
  function loadSPF(text) {`;
const srv = http.createServer((q, r) => {
  let f = path.join(PUB, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(PUB)) { r.writeHead(403); return r.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (process.env.PAGE && f === path.join(PUB, 'level-route', 'index.html')) f = process.env.PAGE;   // test a saved copy
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const PORT = srv.address().port;
  const b = await chromium.launch();
  const ids = fs.readdirSync(D + 'routes').filter(f => !/-opt\.json$|-u[0-9a-f]{8}\.json$/.test(f) && FILT.split(',').some(x => f.includes(x))).map(f => f.replace('.json', ''));
  let nPos = 0, nTrip = 0, nStops = 0, nOrd = 0, nSlow = 0, secs0 = 0, bad = [], errs = []; const t0 = Date.now();
  const worker = async (list) => {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.route('**/level-route/', async rt => { let s = fs.readFileSync(process.env.PAGE || path.join(PUB, 'level-route', 'index.html'), 'utf8');   // (from disk: a fetch through the test server could reset under load, CI 5 Dec)
      if (!s.includes('  function loadSPF(text) {')) throw new Error('hook anchor'); s = s.replace('  function loadSPF(text) {', HOOK); await rt.fulfill({ status: 200, contentType: 'text/html', body: s }); });
    for (const id of list) {
      const R = JSON.parse(fs.readFileSync(D + 'routes/' + id + '.json')), st = R.steps;
      const p = await ctx.newPage(); p.on('pageerror', e => errs.push(id + ': ' + e.message));
      await p.addInitScript(([r, c]) => { if (!sessionStorage.getItem('init')) { localStorage.clear(); sessionStorage.setItem('init', 1); } localStorage.setItem('lr.race', r); localStorage.setItem('lr.cls', c); }, [R.race, R.cls]);
      await p.goto('http://127.0.0.1:' + PORT + '/level-route/', { waitUntil: 'networkidle' }); await p.waitForFunction(() => window.__lrT && window.__lrT.qa(), null, { timeout: 60000 }); await p.waitForTimeout(300);
      const secs = []; st.forEach((s, i) => { if (s.t === 'section') secs.push(i); });
      // where you stand: every STRIDE-th place on the route with a spot (a pickup, objective or hand-in)
      const at = []; st.forEach((s, i) => { if (s.w && s.q && (s.t === 'accept' || s.t === 'turnin' || s.t === 'do') && s.lv >= 6) at.push(i); });
      const spots = process.env.STEPS ? process.env.STEPS.split(',').map(Number) : at.filter((i, n) => n % STRIDE === (SEED % STRIDE));
      for (const i of spots) for (const mode of MODES) {
        const QS = (id.length * 7919 + i * 31 + mode.length * 977 + SEED * 104729) % 2147483646 + 1, { rnd } = gen(QS);
        const done = new Set(), log = new Set(); let skipFrom = -1, skipTo = -1, where = i;
        if (mode === 'skippart') { const c = secs.filter(x => x < i); if (c.length) { const k = Math.floor(rnd() * c.length); skipFrom = c[k]; skipTo = secs[secs.indexOf(c[k]) + 1] || i; } }
        const keep = mode === 'scatter' ? 0.35 : mode === 'gaps' || mode === 'elsewhere' || mode === 'oldsave' ? 0.88 : 1;
        st.forEach((s, j) => { if (j < i && s.q && s.t === 'turnin' && !(j >= skipFrom && j < skipTo) && qrnd(QS, s.q, 1) < keep) done.add(s.q); });
        st.forEach((s, j) => { if (j < i && s.q && s.t === 'accept' && !done.has(s.q) && !(j >= skipFrom && j < skipTo) && qrnd(QS, s.q, 3) < (mode === 'scatter' ? 0.5 : 0.85)) log.add(s.q); });
        // the game never has a quest done or in your log without its pre-quests done: a done quest's pre-quests are done too
        const pre = q => (MQ[q] || [])[9] || [[], []];
        const close = q => { const p0 = pre(q); p0[0].forEach(y => { if (!done.has(y)) { done.add(y); close(y); } }); if (p0[1].length && !p0[1].some(y => done.has(y))) { done.add(p0[1][0]); close(p0[1][0]); } };
        [...done].forEach(close); [...log].forEach(q => { if (done.has(q)) log.delete(q); });
        [...log].forEach(q => { const p0 = pre(q); if (!p0[0].every(y => done.has(y)) || p0[1].length && !p0[1].some(y => done.has(y))) log.delete(q); });
        while (log.size > 25) log.delete([...log][Math.floor(rnd() * log.size)]);
        if (mode === 'elsewhere') where = at[Math.floor(rnd() * at.length)];
        const lvl = Math.min(60, Math.floor(st[i].lv) + Math.floor(rnd() * 4));
        // (oldsave: the addon's lines done up to here, on numbers shifted 3 to 40 lines from this route's)
        let old = null; if (mode === 'oldsave') { const d = (3 + Math.floor(rnd() * 38)) * (rnd() < 0.5 ? -1 : 1), o = []; st.forEach((s, j) => { if (j < i && s.t !== 'section' && s.t !== 'note' && j + d >= 0) o.push(j + d + 1); }); old = o.join(','); }
        await p.evaluate(([d, l, L, a, o]) => window.__lrT.set(d, l, L, a, o), [[...done], [...log], lvl, where, old]); nPos++;
        const r = await p.evaluate(() => window.__lrT.rules());
        if (r.n) { nTrip++; nStops += r.n; }
        const od = r.n ? await p.evaluate(() => window.__lrT.orders()) : null;
        if (od) { nOrd++; secs0 += od[0]; if (od[1] < od[0] - 60) { nSlow++; r.bad.push(['the slower order of the trip kept', Math.round(od[0] / 60) + ' min of travel, the other order ' + Math.round(od[1] / 60)]); } }
        if (process.env.TRIPLOG && od) fs.appendFileSync(process.env.TRIPLOG, [id, i, mode, r.n, Math.round(od[0]), Math.round(od[1])].join(' ') + '\n');
        if (process.env.DUMP && r.bad.length) console.log('\n' + id + ' ' + i + ' ' + mode + '\n' + await p.evaluate(() => window.__lrT.dump()));
        r.bad.forEach(x => bad.push([id, 'step ' + i + ' lv ' + lvl, mode + (mode === 'elsewhere' ? ' (at step ' + where + ')' : ''), x[0], x[1]]));
      }
      await p.close(); process.stdout.write(id + ' ');
    }
    await ctx.close();
  };
  const per = Math.ceil(ids.length / W); await Promise.all(Array.from({ length: W }, (_, k) => worker(ids.slice(k * per, (k + 1) * per))));
  console.log('\nroutes ' + ids.length + ' places ' + nPos + ' with a trip back ' + nTrip + ' trip stops checked ' + nStops + ' in ' + Math.round((Date.now() - t0) / 1000) + ' s');
  console.log('trips with two orders to choose from ' + nOrd + ', travel ' + (secs0 / 3600).toFixed(1) + ' h, slower one kept ' + nSlow);
  const kinds = {}; bad.forEach(x => { kinds[x[3]] = (kinds[x[3]] || 0) + 1; });
  console.log('BREAKS ' + bad.length + ' ' + JSON.stringify(kinds));
  bad.slice(0, +(process.env.SHOW || 40)).forEach(x => console.log('  ' + x.join(' | ')));
  console.log('PAGE ERRORS ' + errs.length + ' ' + errs.slice(0, 5).join(' / '));
  if (process.env.OUTJ) fs.writeFileSync(process.env.OUTJ, JSON.stringify({ bad, errs }));
  await b.close(); srv.close(); process.exit(bad.length || errs.length ? 1 : 0);
})();
