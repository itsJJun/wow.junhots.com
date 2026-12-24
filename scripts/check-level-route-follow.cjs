#!/usr/bin/env node
// Level route FOLLOW check (Jun, 26 Nov: "every time I reload and upload it ... it tells me a different route. If I'm
// following the route and I update it while following it, it should keep it the same").
//   node scripts/check-level-route-follow.cjs [route filter]      SEED=n LVS=20,44 MODES=gaps,droplog W=4 ROUNDS=4
// For every base route and many progress states: press Done a few times like a player following the route, then
// load new game files with that progress (those quests done or in your log, the XP gained, maybe a level up).
// The route must stay the same: what is left of the going-back list and of the route ahead must not change.
// Exits 1 on any change or page error.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const FILT = process.argv[2] || '';
const SEED = +(process.env.SEED || 0), LVS = (process.env.LVS || '14,22,30,38,46,54').split(',').map(Number);
const PLAY = !!process.env.PLAY;
const MODES = (process.env.MODES || 'gaps,droplog,skippart').split(','), W = +(process.env.W || 4), ROUNDS = +(process.env.ROUNDS || 4);
const PUB = process.env.PUB || path.join(__dirname, '..', 'public'), D = PUB + '/level-route/data/';   // PUB=<folder>: test another copy of the site (the live one, to compare)
const META = JSON.parse(fs.readFileSync(D + 'route-meta.json'));
const XPL = [0,400,900,1400,2100,2800,3600,4500,5400,6500,7600,8800,10100,11400,12900,14400,16000,17700,19400,21300,23200,25200,27300,29400,31700,34000,36400,38900,41400,44300,47400,50800,54500,58600,62800,67100,71600,76100,80800,85700,90700,95800,101000,106300,111800,117500,123200,129100,135100,141200,147500,153900,160400,167100,173900,180800,187900,195000,202300,209800];
const HOOK = `
  window.__lrT = {
    set: function (done, log, level, keep, ready) {
      logQ = new Map(); log.forEach(function (q) { logQ.set(q, { ready: !!(ready && ready.indexOf(q) >= 0), obj: [], title: '' }); });
      snap = { name: 'T', level: level, where: null, hearth: '', cls: R.cls, done: done, n: log.length, folded: false, at: '' };
      if (!keep) { ticks = {}; ls.set('lr.skip', ''); ls.set('lr.logoff', ''); saveTicks(); if (typeof pmClear === 'function') pmClear(); }   // (a new state: no answers left from the one before)
      $('char').innerHTML = '<option>T</option>'; applyQuests();
    },
    // a stop's place: its first route step (a line added from your log counts as just after the step before it)
    id1: function (st) { if (!st) return null; for (var k = 0; k < st.rows.length; k++) if (st.rows[k].k === 'step') { var r = st.rows[k]; if (r.i < R.n0) return r.i; for (var n = r.n - 1; n >= 0; n--) if (rows[n].i < R.n0) return rows[n].i + 0.5; return 0.5; } return 'g' + st.gi; },
    st: function () {
      var f = window.__lrT.id1, plan = [], dn = function (r) { return isDone(r); };
      if (pick && skipStop) [hereStop].concat(catchNext()).forEach(function (x) { if (x !== skipStop) x.rows.forEach(function (r) { if (r.k === 'step' && !dn(r)) plan.push(r.i < R.n0 ? r.i : 'q' + r.s.q + ':' + r.s.t); }); });   // a line added from your log: by quest (its number changes)
      var h = pick && skipStop ? skipStop.rows[0].n : here, fwd = [];
      // (the stop you are at counts from its first line, as on the page, the lock pass and the buttons check; CI 6 Dec play
      // check, Troll Rogue 22: The Glowing Shard's pickup in the Wailing Caverns stop you're at)
      if (!(pick && skipStop) && hereStop && rows[here] && hereStop.rows.indexOf(rows[here]) >= 0) hereStop.rows.forEach(function (r) { if (r.n < h) h = r.n; });
      rows.forEach(function (r) { if (r.k === 'step' && r.n >= h && !dn(r) && fwd.length < 300) fwd.push(r.s.q + ':' + r.s.t); });
      return { here: f(hereStop), hereDone: hereStop ? stopDone(hereStop) : null, skip: f(skipStop), sel: f(sel), pick: pick ? (pick.cs || [pick.c.name]).join('|') : '',
        plan: plan, fwd: fwd.join(' '), name: hereStop ? hereStop.ch.name + ' #' + hereStop.num + ' ' + hereStop.title : 'end' };
    },
    // the going-back list and the route ahead, for the order rules (ticked steps count as done)
    cu: function () {
      if (!pick || !skipStop) return null;
      var L = [hereStop].concat(catchNext()).filter(function (x) { return x !== skipStop; });
      return L.map(function (st) { return [].concat.apply([], st.rows.map(function (r) { return r.k !== 'step' ? [] : [{ i: r.i, s: r.s }].concat(r.more || []).map(function (m) {
          return { t: m.s.t, q: m.s.q, lg: !!m.s.lg, rd: typeof rdOff === 'function' && rdOff(m.s), done: !!(m.s.q && (doneQ.has(m.s.q) || inLogDone(m.s) || typeof TT !== 'undefined' && TT[m.s.q])) || !!ticks[m.i + ':' + m.s.t] }; }); })); });
    },
    fwd: function () {
      var h = skipStop ? skipStop.rows[0].n : here;
      if (!skipStop && hereStop && rows[here] && hereStop.rows.indexOf(rows[here]) >= 0) hereStop.rows.forEach(function (r) { if (r.n < h) h = r.n; });
      return [].concat.apply([], rows.filter(function (r) { return r.k === 'step' && r.n >= h; }).map(function (r) {
        return [{ i: r.i, s: r.s }].concat(r.more || []).map(function (m) {
          return { t: m.s.t, q: m.s.q, lg: !!m.s.lg, rd: typeof rdOff === 'function' && rdOff(m.s), done: !!(m.s.q && (doneQ.has(m.s.q) || inLogDone(m.s) || typeof TT !== 'undefined' && TT[m.s.q])) || !!ticks[m.i + ':' + m.s.t] }; }); }));
    },
    // quests whose pickup, objective or hand-in you ticked anywhere (they count as in your log / handed in)
    ticked: function () {
      var a = {}, t = {}, d = {};
      rows.forEach(function (r) { if (r.k === 'step') [{ i: r.i, s: r.s }].concat(r.more || []).forEach(function (m) {
        if (m.s.q && m.s.t === 'do') d[m.s.q] = d[m.s.q] !== 0 && !!(ticks[m.i + ':do'] || ticks['q' + m.s.q + ':do']) ? 1 : 0;
        if (m.s.q && ticks[m.i + ':' + m.s.t]) { if (m.s.t === 'accept' || m.s.t === 'do') a[m.s.q] = 1; if (m.s.t === 'turnin') t[m.s.q] = 1; } }); });
      Object.keys(ticks).forEach(function (k) { var m = /^q(\\d+):(\\w+)$/.exec(k); if (m) { if (m[2] === 'turnin') t[m[1]] = 1; } });
      return { a: Object.keys(a).map(Number), t: Object.keys(t).map(Number), d: Object.keys(d).filter(function (q) { return d[q]; }).map(Number) };   // d: every objective line ticked (the game says it's ready)
    },
    // quests not in your log that turn grey between two levels
    grey: function (qs, L0, L1) { return qs.filter(function (q) { var m = M.quests[q]; return m && !logQ.has(q) && (m[1] || 0) <= greyAt(L1) && (m[1] || 0) > greyAt(L0); }); },
    // a line by kind and step ('step:434', 'fp:499': a flight path line shares the number of its step)
    untickI: function (key) { var r = rows.find(function (r) { return r.k + ':' + r.i === key; }); if (r) { setTick(r, false); saveTicks(); render(); } },
    dbgHere: function () { var st = hereStop; return st.ch.name + ' #' + st.num + ' done=' + stopDone(st) + ' :: ' + st.rows.map(function (r) { return r.k + (r.k === 'step' ? ' ' + [{ i: r.i, s: r.s }].concat(r.more || []).map(function (m) { return m.i + ':' + m.s.t + ':' + (M.quests[m.s.q] || [])[0] + (ticks[m.i + ':' + m.s.t] ? ' T' + ticks[m.i + ':' + m.s.t] : '') + (doneQ.has(m.s.q) ? ' D' : '') + (logQ.has(m.s.q) ? ' LOG' : '') + (m.i >= R.n0 ? ' V' : ''); }).join(' + ') : '') + ' isDone=' + isDone(r); }).join(' | ') + ' SEL=' + (sel && sel.gi) + ' HERE=' + st.gi + ' ROWS ' + rows.slice(st.rows[0].n - 1, st.rows[0].n + 5).map(function (r) { return r.n + r.k[0] + r.i + (r.k === 'travel' ? '(' + r.tr.text + ')' : ''); }).join(' ') + ' || ' + st.rows.filter(function (r) { return r.k === 'step' && r.s.q; }).map(function (r) { var q = r.s.q; return q + ' LOCK=' + LOCK[q] + ' steps=' + R.steps.map(function (s, i) { return s.q === q ? i + s.t[0] + (hidden(s) ? 'H' : '') + (LOCKS.has(s) ? 'L' : '') + (plan.skip[i] ? 'S' : '') + (rows.some(function (x) { return x.i === i || (x.more || []).some(function (m) { return m.i === i; }); }) ? 'R' : '') : null; }).filter(Boolean).join(','); }).join(' ; '); },
    rowI: function (n) { return rows[n] ? rows[n].k + ':' + rows[n].i : null; },
    rowN: function (key) { var r = rows.find(function (r) { return r.k + ':' + r.i === key; }); return r ? r.n : null; },
    qa: function () { return !!QA && !!R && rows.length > 0; },   // quest data and the route both loaded
    tk: function () { return Object.keys(ticks).filter(function (k) { return ticks[k]; }); },
    // lines you still have to do between two places (route step numbers); 0 = nothing skipped between them
    // (ro: only the route's own lines, not ones added from your log)
    gap: function (a, b, ro) { var base = -1, n = 0; rows.forEach(function (r) { var v = r.i >= R.n0, x = !v ? (base = r.i) : base + 0.5; if (x >= a && x < b && r.k === 'step' && r.s.t !== 'note' && !isDone(r) && !(ro && v)) n++; }); return n; },
    wt: function (q) { var p = lkAll[q] || q; var e = (window.__trErr || []).filter(function (x) { return x.indexOf(p + ':') === 0; }).slice(-2); window.__trErr = []; return JSON.stringify({ err: e, root: p, worth: WORTH[p], trip: WTRIP[p], lock: LOCK[q], kn: known ? known.size : 'route', here: here, hs: hereStop && hereStop.gi, skipN: skipStop && skipStop.rows[0].n, lkAll: lkAll[q], rowsQ: rows.filter(function (r) { return r.k === 'step' && stepsOf(r).some(function (s) { return s.q === q; }); }).map(function (r) { return r.n + r.s.t[0] + (isDone(r) ? 'd' : ''); }), sts: pick ? pick.sts.map(function (x) { return x.gi; }) : null, pre: (M.quests[q] || [])[9], preDone: ((M.quests[q] || [])[9] || [[], []])[1].map(function (y) { return y + ':' + doneQ.has(y) + logQ.has(y); }) }); },
    stopsN: function () { return stops.length; },
    hereG: function () { return HEREG; },   // the last route line your game files alone have done
    rr: function () { render(); },
    dump: function (a) { return JSON.stringify(rows.filter(function (r) { return r.k === 'step' && r.i >= a - 8 && r.i < a + 8; }).map(function (r) { return r.n + ':' + r.i + ':' + r.s.t + ':' + r.s.q + (isDone(r) ? 'D' : ''); })) + ' hidden ' + JSON.stringify(R.steps.slice(a - 8, a + 8).map(function (s, k) { return hidden(s) ? a - 8 + k : null; }).filter(function (x) { return x != null; })) + ' here=' + here + ' hs=' + hereStop.num + ' win=' + (myLevel() ? levelWindow(myLevel()) : '') + ' skip=' + ls.get('lr.skip'); },
    cn: function () { return pick && skipStop ? [hereStop].concat(catchNext()).map(function (x) { return x.ch.name + ' #' + x.num + ' ' + x.title + (x === skipStop ? ' (back here)' : ''); }).join(' | ') : ''; },
    // quests in your log the page leaves out because they'd be grey by the time the route gets to their hand-in
    // log quests the page now leaves "far" (not worth the trip) because a level up cut their XP (Classic: 6+ levels
    // below you a quest gives 80/60/40/20/10%)
    lgFar: function (L0, L1) { var f = function (d) { return d <= 5 ? 1 : d === 6 ? 0.8 : d === 7 ? 0.6 : d <= 9 ? 0.5 : 0.1; };
      return typeof LOGST === 'undefined' ? [] : Object.keys(LOGST).filter(function (q) { var m = M.quests[q], l = m && (m[1] || 0); return LOGST[q] && LOGST[q].st === 'far' && m && f(L1 - l) < f(L0 - l); }).map(Number); },
    lgGrey: function () { return typeof LOGST === 'undefined' ? [] : Object.keys(LOGST).filter(function (q) { return LOGST[q] && LOGST[q].st === 'grey'; }).map(Number); },
    logList: function () { return Array.from(logQ.keys()); },
    // going-back parts: their quests when at least one of them has all hand-ins left 9+ levels below you (the page's old
    // "yes" for it expires and the trip is worked out again, so the other parts of that trip may go too), else null
    oldPart: function (names) { var out = [], L = snap.level, nOld = 0; for (var k = 0; k < names.length; k++) { var c = chaps.find(function (c) { return c.name === names[k]; }); if (!c) return null; var n = 0, lo = 0;
      c.rows.forEach(function (r) { if (r.k === 'step') stepsOf(r).forEach(function (s) { if (s.q) out.push(s.q); if (!isDone(r) && s.t === 'turnin' && s.q && M.quests[s.q] && !doneQ.has(s.q)) { n++; if (L - (M.quests[s.q][1] || 0) >= 9) lo++; }
        else if (!isDone(r) && s.t === 'accept' && s.q && M.quests[s.q] && !doneQ.has(s.q) && !logQ.has(s.q) && L - (M.quests[s.q][1] || 0) < 9 && !(typeof rdOff === 'function' && rdOff(s))) n++; }); });   // (a pickup near your level keeps the part's yes, as on the page)
      if (n && lo === n) nOld++; } return nOld ? out : null; },
    // the quests on these parts' lines 9+ levels below you
    lowQ: function (names) { var out = [], L = snap.level; names.forEach(function (nm) { var c = chaps.find(function (c) { return c.name === nm; }); if (c) c.rows.forEach(function (r) { if (r.k === 'step') stepsOf(r).forEach(function (s) { if (s.q && M.quests[s.q] && L - (M.quests[s.q][1] || 0) >= 9) out.push(s.q); }); }); }); return out; },
    // the trip back's stops: the pickups you don't have at each, its other lines, and whether the page goes to that part for
    // its own sake (yes) or only for a line of another part's quest (no)
    // (then the next stops of the route ahead)
    trSt: function () { var pm = pmOn() ? pmGet().c : {}, on = pick && skipStop, h0 = stops.indexOf(on ? skipStop : hereStop), T0 = on ? [hereStop].concat(catchNext()).filter(function (x) { return x !== skipStop; }) : [];
      return T0.concat(h0 < 0 ? [] : stops.slice(h0, h0 + 60)).map(function (st, k) { var a = [], l = [], c = st.ch;
        st.rows.forEach(function (r) { if (r.k === 'step' && !isDone(r)) stepsOf(r).forEach(function (s) { if (!s.q || doneQ.has(s.q)) return; l.push(s.q + ':' + s.t); if (s.t === 'accept' && !logQ.has(s.q)) a.push(s.q); }); });
        return { a: a, l: l, no: k < T0.length && c !== skipStop.ch && pm[c.idx + ':' + c.name] !== 1 }; }); },
    greyNow: function (qs) { var g = greyAt(myLevel() || snap.level); return qs.filter(function (q) { var m = M.quests[q]; return m && !logQ.has(q) && (m[1] || 0) <= g; }); },
    // every quest on the lines of these parts
    partQ: function (names) { var out = []; names.forEach(function (nm) { var c = chaps.find(function (c) { return c.name === nm; }); if (c) c.rows.forEach(function (r) { if (r.k === 'step') stepsOf(r).forEach(function (s) { if (s.q) out.push(s.q); }); }); }); return out; }
  };
  function loadSPF(text) {`;
// random presses, one generator per state (workers run side by side: a shared one would mix their sequences)
const qrnd = (s0, q, k) => { let h = (s0 ^ Math.imul(q, 2654435761) ^ Math.imul(k, 40503)) >>> 0; h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };   // (per quest: a route with a quest more or less keeps the same random state for the rest, so live and new are compared on the same states)
const gen = s0 => { let s = s0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; return { rnd, pickOne: a => a[Math.floor(rnd() * a.length)] }; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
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
  let nScen = 0, nUp = 0, bad = [], errs = [];
  const worker = async (list) => {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.route('**/level-route/', async rt => { let s = fs.readFileSync(process.env.PAGE || path.join(PUB, 'level-route', 'index.html'), 'utf8');   // (from disk: a fetch through the test server could reset under load, CI 5 Dec)
      if (!s.includes('  function loadSPF(text) {')) throw new Error('hook anchor'); s = s.replace('  function loadSPF(text) {', HOOK); await rt.fulfill({ status: 200, contentType: 'text/html', body: s }); });
    for (const id of list) {
      const R = JSON.parse(fs.readFileSync(D + 'routes/' + id + '.json'));
      const xpOf = {}; R.steps.forEach(s => { if (s.t === 'turnin' && s.q) xpOf[s.q] = s.xp || 0; });
      const p = await ctx.newPage();
      p.on('pageerror', e => errs.push(id + ': ' + e.message));
      await p.addInitScript(([r, c]) => { if (!sessionStorage.getItem('init')) { localStorage.clear(); sessionStorage.setItem('init', 1); } localStorage.setItem('lr.race', r); localStorage.setItem('lr.cls', c); }, [R.race, R.cls]);
      await p.goto('http://127.0.0.1:' + PORT + '/level-route/', { waitUntil: 'networkidle' }); await p.waitForFunction(() => window.__lrT && window.__lrT.qa(), null, { timeout: 60000 }); await p.waitForTimeout(300);
      const st = R.steps, secs = []; st.forEach((s, i) => { if (s.t === 'section') secs.push(i); });
      for (const L of LVS) for (const mode of MODES) {
        const QS = (id.length * 7919 + L * 31 + mode.length + SEED * 104729) % 2147483646 + 1, { rnd } = gen(QS);
        const done = new Set(), log = new Set();
        let skipFrom = -1, skipTo = -1;
        if (mode === 'skippart') { const c = secs.filter(i => st[i].lv < L - 4); if (c.length) { const k = Math.floor(rnd() * c.length); skipFrom = c[k]; skipTo = secs[secs.indexOf(c[k]) + 1] || st.length; } }
        st.forEach((s, i) => { if (s.q && s.t === 'turnin' && s.lv <= L && !(i >= skipFrom && i < skipTo) && !(mode === 'gaps' && qrnd(QS, s.q, 1) < 0.12)) done.add(s.q); });
        st.forEach(s => { if (s.q && s.t === 'accept' && s.lv <= L && !done.has(s.q) && !(mode === 'droplog' && qrnd(QS, s.q, 2) < 0.4) && !(mode === 'gaps' && qrnd(QS, s.q, 3) < 0.2)) log.add(s.q); });
        // (a state the game can't have is no test: a done quest's pre-quests are done, one in your log has them done, as in check-level-route-trip.cjs;
        // 22 Dec, Sky Rogue 14: Crossroads Conscription in the log with Conscript of the Horde not handed in)
        { const close = q => { const p0 = (META.quests[q] || [])[9] || [[], []]; p0[0].forEach(y => { if (!done.has(y)) { done.add(y); close(y); } }); if (p0[1].length && !p0[1].some(y => done.has(y))) { done.add(p0[1][0]); close(p0[1][0]); } }; [...done].forEach(close);
          let cut = 1; while (cut) { cut = 0; [...log].forEach(q => { const p0 = (META.quests[q] || [])[9] || [[], []]; if (!p0[0].every(y => done.has(y)) || p0[1].length && !p0[1].some(y => done.has(y))) { log.delete(q); cut = 1; } }); } }
        [...log].forEach(q => { if (done.has(q)) log.delete(q); });
        const ev = (f, a) => p.evaluate(f, a);
        let lvl = L, xp = Math.floor(rnd() * XPL[L] * 0.9);
        await ev(([d, l, L]) => window.__lrT.set(d, l, L), [[...done], [...log], lvl]); nScen++;
        // what is still to do: the going-back list, then the route ahead (quest:kind, one entry per line); a drop quest
        // you don't have is only done if it drops, so it isn't played and isn't compared
        const left = async () => { const s = await ev(() => window.__lrT.st()); const f = await ev(() => window.__lrT.fwd());
          const cu = [].concat(...((await ev(() => window.__lrT.cu())) || []));
          return { cu: s.plan.length, pick: s.pick, seq: cu.concat(f).filter(x => !x.done && x.q && !x.rd).map(x => x.q + ':' + x.t), lg: new Set(cu.concat(f).filter(x => x.lg).map(x => x.q + ':' + x.t)), name: s.name }; };
        const ready = new Set();
        for (let r = 0; r < ROUNDS; r++) {
          const n = 2 + Math.floor(rnd() * 18);
          let tk; const st0 = PLAY ? await ev(() => window.__lrT.trSt()) : [], hg0 = PLAY ? await ev(() => window.__lrT.hereG()) : 0;
          if (PLAY) {
            // playing without ticking anything on the page: the next lines are done in the game only
            const b0 = await left(); tk = { a: [], t: [], d0: [] };   // (d0: objectives done this time)
            b0.seq.slice(0, n * 2).forEach(x => { const [q, t] = x.split(':'); if (t === 'accept') tk.a.push(+q); else if (t === 'turnin') tk.t.push(+q); else if (t === 'do') { ready.add(+q); tk.d0.push(+q); } });
          } else {
            for (let k = 0; k < n; k++) { await p.click('#doneBtn').catch(() => {}); }
            await p.waitForTimeout(50);
            tk = await ev(() => window.__lrT.ticked()); tk.d.forEach(q => ready.add(q));
          }
          const before = await left();
          if (PLAY) { const dn = new Set([...tk.a.map(q => q + ':accept'), ...tk.t.map(q => q + ':turnin'), ...[...ready].map(q => q + ':do')]); before.seq = before.seq.filter(x => !dn.has(x)); }
          // the new game files: hand-ins done, pickups in your log, the XP they gave
          tk.t.forEach(q => { if (!done.has(q)) { done.add(q); xp += xpOf[q] || 0; } log.delete(q); });
          tk.a.forEach(q => { if (!done.has(q)) log.add(q); });
          const lv0 = lvl;
          while (lvl < 60 && xp >= XPL[lvl]) { xp -= XPL[lvl]; lvl++; }
          await ev(([d, l, L, rd]) => window.__lrT.set(d, l, L, true, rd), [[...done], [...log], lvl, [...ready]]); nUp++;
          const after = await left();
          // the same lines, in the same order (only the first 80 matter: what you'd do next). A quest that opens
          // because of what you just did may slot in; lines dropped or swapped are changes.
          // a level up turns some quests grey: one not in your log drops from the route then (not a change)
          { const lg = new Set(await ev(() => window.__lrT.lgGrey())); before.seq = before.seq.filter(x => !lg.has(+x.split(':')[0])); }   // (a log quest grey by the time the route gets to its hand-in drops out: not a change)
          // a line from your log is drawn at the next visit to its place: when that stop leaves the route (its quests turn
          // grey, or a drop quest you didn't take hides its follow-ups) it moves on to the visit after, not a change
          { const lgs = new Set([...before.lg, ...after.lg]); before.seq = before.seq.filter(x => !lgs.has(x)); after.seq = after.seq.filter(x => !lgs.has(x)); }
          // a going-back part whose hand-ins left are all 9+ levels below you leaves the list (an old "yes" expires and the
          // trip is worked out again): not a change
          if (before.pick !== after.pick) { const ap = after.pick.split('|'), gone = before.pick.split('|').filter(x => x && ap.indexOf(x) < 0);
            if (gone.length && ap.every(x => !x || before.pick.split('|').indexOf(x) >= 0)) { let oq = await ev(n => window.__lrT.oldPart(n), gone);
              // (or a part that stays on the trip got old: its quests' lines in the other parts go with its expired "yes")
              if (!oq) { const olds = []; for (const nm of ap) if (nm && await ev(n => window.__lrT.oldPart(n), [nm])) olds.push(nm); if (olds.length) oq = await ev(n => window.__lrT.partQ(n), olds.concat(gone)); }
              if (oq) { const s = new Set(oq); before.seq = before.seq.filter(x => !s.has(+x.split(':')[0])); before.pick = after.pick; } } }
          // (a part that stays on the trip but got old with this update: its "yes" expires (all its hand-ins left are 9+
          // levels below you), so its quests that far below leave the trip; the page's oldC rule, Jun 1 Dec; CI 6 Dec play
          // check, Human Rogue 38: The Legend of Stalvan once the Stranglethorn hand-ins around it were done)
          { const olds = []; for (const nm of new Set(before.pick.split('|').concat(after.pick.split('|')))) if (nm && await ev(n => window.__lrT.oldPart(n), [nm])) olds.push(nm);
            if (olds.length) { const lo = new Set(await ev(n => window.__lrT.lowQ(n), olds)); before.seq = before.seq.filter(x => !lo.has(+x.split(':')[0])); } }
          if (lvl > lv0) { const gq = new Set(await ev(a => window.__lrT.grey(a[0], a[1], a[2]), [[...new Set(before.seq.map(x => +x.split(':')[0]))], lv0, lvl])); before.seq = before.seq.filter(x => !gq.has(+x.split(':')[0])); }
          // (a log quest whose XP a level up cut leaves the trip when it is no longer worth it: not a change)
          if (lvl > lv0) { const fq = new Set(await ev(a => window.__lrT.lgFar(a[0], a[1]), [lv0, lvl])); before.seq = before.seq.filter(x => !fq.has(+x.split(':')[0])); }
          // (play check: a pickup you walked past. You did other lines of its stop, or the trip came through that part only for a line
          // of another part's quest, or it is grey: the page doesn't send you back for it alone, so it may leave, with the quests that
          // need it. CI 23 Dec: Orc Hunter 22, The Decrepit Ferry; Human Warrior 38, Abridged Notes; Troll Warrior 14, The
          // Admiral's Orders; Night Elf Priest 14, Onu)
          // (and lines you played that sit further on in the route, like the objective of a quest in your log, can put you past others:
          // those then belong to the trip back, planned with them, so a pickup among them may leave and the rest may come in
          // another order. CI 24 Dec: Undead Rogue 46, Safety First; Orc Shaman 46, Reclaimed Treasures)
          const over = new Set(); if (PLAY) { const hg1 = await ev(() => window.__lrT.hereG()); for (let i = hg0 + 1; i <= hg1 && i < st.length; i++) if (st[i].q) over.add(st[i].q + ':' + st[i].t); }
          const back = new Set();   // pickups walked past
          if (PLAY && st0.length) { const pl = new Set([...tk.a.map(q => q + ':accept'), ...tk.t.map(q => q + ':turnin'), ...[...ready].map(q => q + ':do')]), past = new Set();
            st0.forEach(x => { if (x.no || x.l.some(l => pl.has(l))) x.a.forEach(q => past.add(q)); });
            (await ev(q => window.__lrT.greyNow(q), [].concat(...st0.map(x => x.a)))).forEach(q => past.add(q));
            const has = new Set([...done, ...log]); over.forEach(l => { const [q, t] = l.split(':'); if (t === 'accept') past.add(+q); }); [...past].forEach(q => { if (has.has(q)) past.delete(q); });
            for (let c = 1; c;) { c = 0; before.seq.forEach(l => { const q = +l.split(':')[0], p = (META.quests[q] || [])[9]; if (!past.has(q) && !has.has(q) && p && (p[0].some(y => past.has(y)) || p[1].length && p[1].every(y => past.has(y)))) { past.add(q); c = 1; } }); }
            past.forEach(q => back.add(q + ':accept'));
            const now = new Set(after.seq.map(x => +x.split(':')[0])); before.seq = before.seq.filter(x => { const q = +x.split(':')[0]; return !past.has(q) || now.has(q); }); }
          // (play check: the order only, both lines are still there. A hand-in whose objective you just did may come sooner, with the
          // dungeon pickup it opens: CI 23 Dec, Gnome Rogue 30, Lost Relic Carry. And once the trip back is over, a line it only
          // passed for a quest in your log comes ahead instead: Dwarf Shaman 46, Ledger from Tanaris. And a pickup you walked past at
          // a stop where you did other lines is another visit there, whenever that is near: CI 24 Dec, Orc Rogue 38, Grim Message)
          if (PLAY) { const now = new Set(after.seq), sk = new Set(); tk.d0.forEach(q => { sk.add(q + ':turnin'); before.seq.forEach(l => { const m = l.split(':'), p = (META.quests[m[0]] || [])[9]; if (m[1] === 'accept' && p && (p[0].includes(q) || p[1].includes(q))) sk.add(l); }); });
            if (before.pick && !after.pick) st0.forEach(x => { if (x.no) x.l.forEach(l => { if (log.has(+l.split(':')[0])) sk.add(l); }); });
            over.forEach(l => sk.add(l)); back.forEach(l => sk.add(l));
            before.seq = before.seq.filter(x => !sk.has(x) || !now.has(x)); }
          const A = before.seq.slice(0, 80), B2 = after.seq.slice(0, 80), Bf = after.seq;
          const nth = (L, x, n) => { for (let i = 0, c = 0; i < L.length; i++) if (L[i] === x && c++ === n) return i; return -1; };   // the same line can come twice (two spots)
          const pos = A.map((x, i) => nth(Bf, x, A.slice(0, i).filter(y => y === x).length)), dropped = A.filter((x, i) => pos[i] < 0);
          let k = 0; while (k < A.length && (pos[k] < 0 ? false : k === 0 || pos[k] > Math.max(...pos.slice(0, k)))) k++;
          if (k < A.length) {
            const gone = dropped.slice(0, 6), added = B2.filter(x => A.indexOf(x) < 0).slice(0, 6);
            bad.push([id, L, mode, 'round ' + (r + 1) + ' lv ' + lvl, (pos[k] < 0 ? 'dropped at line ' : 'moved at line ') + k + ' (' + A[k] + ')',
              before.pick !== after.pick ? 'going back: "' + before.pick + '" -> "' + after.pick + '"' : '', 'gone ' + gone.join(' '), 'new ' + added.join(' '), before.name + ' -> ' + after.name]);
            if (process.env.DUMP) console.log('\n' + id + ' ' + L + ' ' + mode + '\n  before ' + A.join(' ') + '\n  after  ' + B2.join(' ') + '\n  played ' + JSON.stringify(tk));
            break;
          }
        }
      }
      await p.close();
      process.stdout.write(id + ' ');
    }
    await ctx.close();
  };
  const per = Math.ceil(ids.length / W); await Promise.all(Array.from({ length: W }, (_, k) => worker(ids.slice(k * per, (k + 1) * per))));
  console.log('\nroutes ' + ids.length + ' states ' + nScen + ' uploads ' + nUp);
  const kinds = {}; bad.forEach(x => { const k = x[5] ? 'going back changed' : 'route ahead changed'; kinds[k] = (kinds[k] || 0) + 1; });
  console.log('CHANGED ' + bad.length + ' ' + JSON.stringify(kinds));
  bad.slice(0, +(process.env.SHOW || 40)).forEach(x => console.log('  ' + x.filter(Boolean).join(' | ')));
  console.log('PAGE ERRORS ' + errs.length + ' ' + errs.slice(0, 5).join(' / '));
  if (process.env.OUTJ) fs.writeFileSync(process.env.OUTJ, JSON.stringify({ bad, errs }));   // for scripts/route-checks-compare.cjs
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(bad));
  await b.close(); srv.close(); process.exit(bad.length || errs.length ? 1 : 0);
})();
