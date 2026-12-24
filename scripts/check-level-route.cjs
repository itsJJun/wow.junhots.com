#!/usr/bin/env node
// Level route check (Jun, 25 Nov: "double triple fully check on every single route"). Never tell a player to do or
// hand in a quest they don't have, or pick up a quest before its pre-quest is handed in.
//   node scripts/check-level-route.cjs            (after scripts/build_site.py; needs Playwright + Chromium)
//   SEED=3 LVS=12,20,28 node scripts/check-level-route.cjs [route filter]
// For every base route and several progress states per level (random gaps in finished quests, quests dropped from
// the log, a whole part skipped), it loads the page, then checks in order the going-back list and the route ahead
// of where you left off: every objective / hand-in comes after its pickup (or the quest is in your log or done),
// every pickup comes after its pre-quests are handed in, every hand-in of a quest with objectives comes after an
// objective line (Jun 27 Nov: Screecher Spirits hand-in shown before its objectives), every quest picked up is handed in later,
// a pickup ticked on the trip back keeps its objectives before its hand-in (Jun 29 Nov: War on the Woodpaw),
// and a ready quest whose hand-in is at the stop you're at (or the one you just marked done) is shown there (Jun 28 Nov). A test hook is injected into the served copy only.
// Exits 1 on any problem or page error.
const { chromium } = require('playwright');
const fs = require('fs');
const FILT = process.argv[2] || '';
// SEED=n picks other random progress states; LVS=12,16,20 sets the levels (default 14,22,30,38,46,54)
const SEED = +(process.env.SEED || 0), TICKS = +(process.env.TICKS || 2), TALL = process.env.TALL !== '0', LVS = (process.env.LVS || '14,22,30,38,46,54').split(',').map(Number);
const path = require('path'), http = require('http');
const GAMEREQ = require('./route-gamereq.cjs');
const PUB = process.env.PUB || path.join(__dirname, '..', 'public'), D = PUB + '/level-route/data/';   // PUB=<folder>: test another copy of the site (the live one, to compare)
const META = JSON.parse(fs.readFileSync(D + 'route-meta.json'));
const QA = JSON.parse(fs.readFileSync(D + 'quests-all.json')).q;
const OFFQ = Object.keys(QA).map(Number).filter(q => QA[q][1] > 0 && QA[q][0]);   // (quests to put in your log off the route)
const HOOK = `
  // a stop's own key, the same across redraws (stop numbers move when lines from your log come or go)
  // (a stop made only of lines from your log: by quest, kind and place, as their numbers change on every redraw)
  function SK(st) { var r = st.rows.find(function (r) { return (r.k === 'step' || r.k === 'fp') && r.i < R.n0; }) || st.rows[0]; return r.i >= R.n0 && r.s ? 'v' + r.s.q + r.s.t + ':' + (r.s.a || []).join(',') : (r.k === 'fp' ? 'f' : 'r') + r.i; }
  function ST(k) { return stops.find(function (st) { return SK(st) === k; }); }
  window.__lrT = {
    set: function (done, log, level) {
      logQ = new Map(); log.forEach(function (q) { logQ.set(q, { ready: false, obj: ((M.quests[q] || [])[8] || []).map(function (ob) { return { text: ob[0] + ': 0/5', have: 0, need: 5, done: false }; }), title: '' }); });   // (objectives from game data, none done yet: log quests on the way, 2 Dec)
      snap = { name: 'T', level: level, where: null, hearth: '', cls: R.cls, done: done, n: log.length, folded: false, at: '' };
      ticks = {}; ls.set('lr.skip', ''); if (typeof pmClear === 'function') pmClear(); $('char').innerHTML = '<option>T</option>'; REPS = null; REPS0 = null; if (typeof HFSET !== 'undefined') { HFSET = ''; HFANS = null; HFNEW = null; } applyQuests();
    },
    qa: function () { return !!QA && !!R && rows.length > 0; },
    // the route's pace (lvPace, the yardstick side trips are weighed by) worked out afresh with dungeons on or off
    // (board 14 Dec: it was cached from whatever the page first showed, on levels applyHide had shifted)
    paceAt: function (Ls, dun) { var d0 = dunOn; dunOn = dun; render(); R._pace = null; var v = Ls.map(function (L) { return lvPace(L); }); dunOn = d0; R._pace = null; render(); return v; },
    // tick the first pickup on the trip back whose quest has objectives, like a click on its line (Jun 29 Nov: War on
    // the Woodpaw ticked at Camp Mojache, its kill stop went grey while its hand-in stayed)
    tickAcc: function (nth) { var seen = 0;
      if (!pick || !skipStop) return null; var hasDo = {}; R.steps.forEach(function (s) { if (s.t === 'do' && s.q) hasDo[s.q] = 1; });
      var L = [hereStop].concat(catchNext()).filter(function (x) { return x !== skipStop; });
      for (var k = 0; k < L.length; k++) for (var j = 0; j < L[k].rows.length; j++) { var r = L[k].rows[j]; if (r.k !== 'step' || isDone(r)) continue;
        var s = stepsOf(r).find(function (s) { return s.t === 'accept' && s.q && hasDo[s.q] && !doneQ.has(s.q) && !logQ.has(s.q); });
        if (s && seen++ < (nth || 0)) continue; if (s) { var sw = L[k].rows.map(function (x) { return x.s; }).find(function (x) { return x && x.w; }); if (sw && typeof zn === 'function') snap.where = { cont: sw.w[0], wx: sw.w[1], wy: sw.w[2], zone: zn(sw.z) };   // (you stand where you picked it up)
        setTick(r, true); render(); return stepsOf(r).filter(function (x) { return x.t === 'accept' && x.q; }).map(function (x) { return x.q; }); } }
      return null;
    },   // quest data and the route both loaded
    // tick each line of the first K stops shown, one at a time, then untick it (Jun 29 Nov: ticking A New Cloak's Sheen
    // turned Alpha Strike to "skip"): no other stop may change. You stand at the stop you're at (your file doesn't move).
    // a saved case (scripts/route-cases): your game file's quests and where you stood
    // where a saved case puts you: is there a trip back, and the zone of its first stop (or of where you left off, without one)
    caseAt: function () { render(); var z = function (st) { var w = st && stW(st); return w ? zn(w.z) : null; };
      return { trip: !!(pick && skipStop), first: hereStop ? hereStop.num + ' ' + hereStop.title : null, firstZone: z(hereStop) }; },
    // the trip back's stops in order: each stop's zone and the quests whose objective lines it still has open
    tripZ: function () { render(); if (!pick || !skipStop) return null; return [hereStop].concat(catchNext()).filter(function (x) { return x !== skipStop; }).map(function (st) { var d = [], w = stW(st);
      st.rows.forEach(function (r) { if (r.k === 'step' && !isDone(r)) stepsOf(r).forEach(function (s) { if (s.t === 'do' && s.q && !inLogDone(s)) d.push(s.q); }); }); return { z: w ? w.z : null, d: d }; }); },
    setCase: function (c) {
      logQ = new Map(); c.log.forEach(function (x) { logQ.set(x.id, { ready: x.ready, obj: x.obj, title: '' }); });
      snap = { name: 'T', level: c.level, xp: c.xp || 0, xpMax: c.xpMax || 0, where: c.where, hearth: '', cls: R.cls, done: c.done, n: c.log.length, folded: false, at: '' };
      if (c.nearFirst != null) ls.set('lr.nearf.' + R.id, JSON.stringify({ m: { [[c.where.cont, Math.round(c.where.wx), Math.round(c.where.wy), 0, c.done.length].join(':')]: c.nearFirst }, o: [] }));   // (the trip's order as this case saw it)
      ticks = {}; ls.set('lr.skip', ''); if (typeof pmClear === 'function') pmClear(); $('char').innerHTML = '<option>T</option>';
      REPS = c.rep ? { s: c.rep, v: null } : null; REPS0 = REPS ? JSON.stringify(REPS) : null; if (typeof HFSET !== 'undefined') { HFSET = ''; HFANS = null; HFNEW = null; } applyQuests();   // (your standings, site.repS)
    },
    // why a quest is left out for your standing, and its quest-log row state (Jun 6 Dec, Kernda while Hostile)
    repNow: function (q) { render(); return { why: REPWHY[q] || null, st: LOGST[q] ? LOGST[q].st : null }; },
    // the trip back: how many stops, and the zones they are in (far visits, Jun 4 Dec)
    trip: function () { render(); if (!pick || !skipStop) return { n: 0, z: [] }; var L = [hereStop].concat(catchNext()).filter(function (x) { return x !== skipStop; }), z = [];
      L.forEach(function (st) { var w = stW(st); if (w && z.indexOf(zn(w.z)) < 0) z.push(zn(w.z)); });
      // each stop's dungeon and pickups (a dungeon waits for its pickups, Jun 4 Dec at Kargath)
      var sq = L.map(function (st) { var a = []; st.rows.forEach(function (r) { if (r.k === 'step' && !isDone(r)) stepsOf(r).forEach(function (s) { if (s.t === 'accept' && s.q) a.push(s.q); }); }); return { d: st.loc && st.loc.dun || '', a: a, t: st.title }; });
      return { n: L.length, z: z, s: sq }; },
    // the trip's stops in order, each with the quests whose objective lines it still has open
    tripDo: function () { render(); if (!pick || !skipStop) return []; return [hereStop].concat(catchNext()).filter(function (x) { return x !== skipStop; }).map(function (st) { var d = [];
      st.rows.forEach(function (r) { if (r.k === 'step' && !isDone(r)) stepsOf(r).forEach(function (s) { if (s.t === 'do' && s.q && !inLogDone(s)) d.push(s.q); }); }); return d; }); },
    // the quests the page says to abandon: [quest, state, no-time-data quest, trip secs, dungeon quest]
    ab: function (extra) { extra.forEach(function (q) { if (!logQ.has(q)) logQ.set(q, { ready: false, obj: [], title: '' }); }); applyQuests(); render();
      if (typeof ABQ === 'undefined') return null;   // (a page from before the abandon rules)
      return ABQ.map(function (q) { var g = LOGST[q] || {}; return [q, g.st || '', g.nd || '', g.secs || 0, DH.has(q) || !!(QA.q[q] && QA.q[q][21] & 4), !!g.gr]; }); },
    // a saved case's lines ticked one after another, as you play (Jun 29 Nov: after the Camp Mojache ticks the page said
    // to hand in A Grim Discovery with no step to do it): after each tick no other stop may change, and no hand-in
    // may come before its objectives
    tickSeq: function (labs, MX) {
      var nm = function (g) { var st = ST(g); return st ? st.num + ' ' + st.title + (window.__NMDBG ? '[' + g + ':' + st.rows.filter(function (r) { return r.k === 'step'; }).map(function (r) { return r.i + (isDone(r) ? 'd' : ''); }).join(',') + ']' : '') : '#' + g; }, out = [], n = 0;
      var labOf = function (r) { return stepsOf(r).map(function (s) { return s.t + ' ' + ((M.quests[s.q] || [])[0] || s.q || ''); }).join(' + ').toLowerCase(); };
      var list = function () {
        if (pick && skipStop) return [hereStop].concat(catchNext()).filter(function (x) { return !stopDone(x); }).map(SK);
        var o = []; for (var j = hereStop ? hereStop.gi : stops.length; j < stops.length && o.length < MX; j++) if (!stopDone(stops[j])) o.push(SK(stops[j])); return o;
      };
      var hasDo = {}; R.steps.forEach(function (s) { if (s.t === 'do' && s.q) hasDo[s.q] = 1; });
      var objFirst = function (L) {   // in the order shown: a hand-in only after its objective lines (or once they're done)
        var seen = {}, bad = null;
        rows.forEach(function (r) { if (r.k === 'step' && isDone(r)) stepsOf(r).forEach(function (s) { if (s.t === 'do' && s.q) seen[s.q] = 1; }); });
        L.forEach(function (g) { ST(g).rows.forEach(function (r) { if (r.k !== 'step') return;
          [{ i: r.i, s: r.s }].concat(r.more || []).forEach(function (m) { var s = m.s; if (!s.q || bad) return;
            if (s.t === 'do') seen[s.q] = 1;
            if (s.t === 'turnin' && hasDo[s.q] && !seen[s.q] && !isDone(r) && !doneQ.has(s.q) && !(logQ.get(s.q) || {}).ready) bad = 'hand-in before its objectives: ' + ((M.quests[s.q] || [])[0] || s.q) + ' @ ' + nm(g);
          }); }); });
        return bad;
      };
      var B = list();
      labs.forEach(function (lab) {
        var r0 = null; [].concat(B, stops.map(SK)).some(function (g) { return ST(g).rows.some(function (r) {
          if (r.k === 'step' && !isDone(r) && labOf(r).indexOf(lab.toLowerCase()) >= 0) { r0 = r; return true; } }); });
        if (!r0) { out.push([lab, 'line not found']); return; }
        var qs = stepsOf(r0).map(function (s) { return s.q; }).filter(Boolean);
        setTick(r0, true); render(); n++;
        var A = list(), exp = B.filter(function (g) { return ST(g) && !stopDone(ST(g)); }), inB = A.filter(function (g) { return B.indexOf(g) >= 0; }), bad = null;
        for (var k = 0; k < Math.min(inB.length, exp.length) && !bad; k++) if (inB[k] !== exp[k]) bad = 'stop ' + nm(exp[k]) + ' moved (now ' + nm(inB[k]) + ')';
        if (!bad && inB.length < exp.length && (pick && skipStop || A.length < MX)) bad = 'stop ' + nm(exp[inB.length]) + ' dropped';
        if (!bad) A.forEach(function (g, k) { var x = ST(g); if (!bad && B.indexOf(g) < 0 && k < exp.length && !x.rows.some(function (r) { return r.k === 'step' && stepsOf(r).some(function (s) { return qs.indexOf(s.q) >= 0 || s.rd && qs.indexOf(s.rd[0]) >= 0; }); })) bad = 'stop ' + nm(g) + ' appeared'; });   // (or of the drop quest ticked: its next quests show once you have it; CI 22 Dec, Night Elf Hunter 14, The Collector -> Manhunt)
        if (!bad) bad = objFirst(A);
        if (bad) out.push([lab, bad, 'before: ' + B.slice(0, 12).map(nm).join(' / ') + ' || after: ' + A.slice(0, 12).map(nm).join(' / ')]);
        B = A;
      });
      return { n: n, bad: out };
    },
    tickAll: function (K, MX, wk, only) {
      // (a redraw makes new stop objects: stops are kept by number, lines by their place in the stop)
      var list = function () {
        if (pick && skipStop) return [hereStop].concat(catchNext()).filter(function (x) { return !stopDone(x); }).map(SK);
        var out = []; for (var j = hereStop ? hereStop.gi : stops.length; j < stops.length && out.length < MX; j++) if (!stopDone(stops[j])) out.push(SK(stops[j]));
        return out;
      };
      if (!hereStop) return null;
      var L0 = list(), ws = wk < 0 ? null : ST(L0[Math.min(wk || 0, L0.length - 1)]) || hereStop;   // where your file says you are: at the stop you're at, or a stop or two on
      var sw = ws && ws.rows.map(function (x) { return x.s; }).find(function (x) { return x && x.w; });
      if (sw && typeof zn === 'function') { snap.where = { cont: sw.w[0], wx: sw.w[1], wy: sw.w[2], zone: zn(sw.z) }; render(); }
      var B = list(), save = JSON.stringify(ticks), out = [], nt = 0, nm = function (g) { var st = ST(g); return st ? st.num + ' ' + st.title : '#' + g; };
      var restore = function () { Object.keys(ticks).forEach(function (k) { delete ticks[k]; }); Object.assign(ticks, JSON.parse(save)); render(); };
      var sig = function (g) { var st = ST(g); return st ? st.rows.map(function (r) { return r.k + (r.i == null ? '' : r.i); }).join(',') : ''; };
      var sigB = {}; B.forEach(function (g) { sigB[g] = sig(g); });
      B.slice(0, only ? B.length : K).forEach(function (g0) {
        var nr = ST(g0) ? ST(g0).rows.length : 0;
        for (var j0 = 0; j0 < nr; j0++) {
          var st0 = ST(g0), r0 = st0 && st0.rows[j0];
          // (a hearth line moves you: a trip back that was worth it from where you stood may not be from the inn)
          if (!r0 || sig(g0) !== sigB[g0] || r0.k !== 'step' || isDone(r0) || r0.s.t === 'note' || r0.s.t === 'hearth') continue;
          var qs = stepsOf(r0).map(function (s) { return s.q; }).filter(Boolean), lab = stepsOf(r0).map(function (s) { return s.t + ' ' + ((M.quests[s.q] || [])[0] || s.q || ''); }).join(' + ');
          if (only && lab.toLowerCase().indexOf(only.toLowerCase()) < 0) continue;
          var hfG = typeof HFSET !== 'undefined' && HFSET ? HFSET.split(',').map(Number) : [], hfB = B.filter(function (g) { return ST(g) && hfG.indexOf(ST(g).gi) >= 0; });   // (by stop key: a stop's gi can change with the redraw)
          // (a hand-in ticked before its objective, at an earlier stop: that stop was there first for this objective, which now
          // counts done, so its other lines may come where they fit again; 22 Dec, Orc Warlock 54, The Annals of Darrowshire)
          var tq = stepsOf(r0).filter(function (s) { return s.t === 'turnin'; }).map(function (s) { return s.q; }), obG = B.filter(function (g) { return g !== g0 && ST(g) && ST(g).rows.some(function (r) { return r.k === 'step' && !isDone(r) && stepsOf(r).some(function (s) { return s.t === 'do' && tq.indexOf(s.q) >= 0; }); }); }), obQ = {};
          obG.forEach(function (g) { ST(g).rows.forEach(function (r) { if (r.k === 'step' && !isDone(r)) stepsOf(r).forEach(function (s) { obQ[s.q] = 1; }); }); });
          var left0 = pick && skipStop ? SK(skipStop) : null;
          setTick(r0, true); render(); nt++;
          // (a tick that ends the trip back: stops from later on the route it had put first go back to their place)
          // (a stop behind you left with only its flight path line: the trip back never goes back for one, so it may leave
          // with the quest line that held it, like a finished stop; it is compared as usual while it stays. CI 14 Dec,
          // Human Hunter 14: the hand-in of WANTED: Jai'vhanel at Auberdine counts its pickup done, and stop 1 Auberdine
          // had only the Auberdine flight path left)
          // (... and on a trip back, a stop before where you left off: CI 22 Dec, Troll Shaman 14, Border Crossings ticked at
          // the Sepulcher flight master moved where you left off on to The Sepulcher, the flight path line stayed behind)
          // (... and a trainer line left behind like the flight path: CI 22 Dec, Skyborne Rogue 14, Seek out SI: 7 handed in at
          // Stormwind, only Goldshire's rogue trainer left behind it)
          var fpLeft = function (g, A) { var x = ST(g); return A.indexOf(g) < 0 && hereStop && x.gi < (pick && skipStop ? Math.max(hereStop.gi, skipStop.gi) : hereStop.gi) && x.rows.every(function (r) { return isDone(r) || r.k === 'fp' || r.k === 'step' && (r.s.t === 'fp' || r.s.t === 'train' || r.s.t !== 'note' && stepsOf(r).every(rdOff)); }); };
          var A = list(), exp = B.filter(function (g) { return ST(g) && !stopDone(ST(g)) && !fpLeft(g, A) && (pick && skipStop || hfB.indexOf(g) < 0) && obG.indexOf(g) < 0; }), inB = A.filter(function (g) { return B.indexOf(g) >= 0 && obG.indexOf(g) < 0; });
          // (ticked at the stop where you left off, shown after the trip back: where you left off moves on, so what is left at the stop
          // you stand at comes first now. The other stops keep their order. CI 24 Dec, Gnome Warlock 14: As Water Cascades at Auberdine)
          if (g0 === left0 && A[0] === g0) { var noG0 = function (g) { return g !== g0; }; exp = exp.filter(noG0); inB = inB.filter(noG0); }
          var n = Math.min(inB.length, exp.length), bad = null;
          for (var k = 0; k < n && !bad; k++) if (inB[k] !== exp[k]) bad = 'stop ' + nm(exp[k]) + ' moved (now ' + nm(inB[k]) + ')';
          if (!bad && inB.length < exp.length && (pick && skipStop || A.length < MX)) bad = 'stop ' + nm(exp[inB.length]) + ' dropped';
          if (!bad) A.forEach(function (g, k) { var x = ST(g); if (!bad && B.indexOf(g) < 0 && k < exp.length && !x.rows.some(function (r) { return r.k === 'step' && stepsOf(r).some(function (s) { return qs.indexOf(s.q) >= 0 || obQ[s.q] || s.rd && qs.indexOf(s.rd[0]) >= 0; }); })) bad = 'stop ' + nm(g) + ' appeared'; });   // (or of the drop quest ticked: its next quests show once you have it; CI 22 Dec, Night Elf Hunter 14, The Collector -> Manhunt)
          if (bad) out.push([nm(g0), lab, bad, 'before: ' + B.slice(0, 8).map(nm).join(' / ') + ' || after: ' + A.slice(0, 8).map(nm).join(' / ')]);
          restore();
          var B2 = list(); if (!bad && (B2.length !== B.length || B2.some(function (x, k) { return x !== B[k]; }))) out.push([nm(g0), lab, 'untick did not bring the list back']);
        }
      });
      return { n: nt, bad: out };
    },
    // ready hand-ins at the stop you're at (Jun 28 Nov): these quests ready, then what the stop you're at shows
    rh: function (ready) { logQ.forEach(function (v, q) { v.ready = ready.indexOf(q) >= 0; }); render(); return window.__lrT.rhNow(); },
    // ready hand-ins shown at a stop ahead, near their NPC, before the route's own hand-in (the guide's OnWay): [quest, stop title, stop number, drawn]
    ow: function () { render(); var o = [], c0 = cur; Object.keys(typeof OWM === 'object' && OWM || {}).forEach(function (g) { OWM[g].forEach(function (y) {
      cur = stops[g].ch.idx; drawChapter(); o.push([y.q, stops[g].title, stops[g].num, !!document.querySelector('#st' + g + ' [data-rh="' + y.q + '"]')]); }); }); cur = c0; drawChapter(); return o; },
    talk: function (q) { render(); return typeof talkTo === 'function' ? talkTo(q) : ''; },
    rhNow: function () {
      if (!hereStop) return null;
      var tin = []; hereStop.rows.forEach(function (r) { if (r.k === 'step' && !isDone(r)) stepsOf(r).forEach(function (s) { if (s.t === 'turnin') tin.push(s.q); }); });
      return { w: hereStop.rows.map(function (r) { return r.s; }).filter(function (s) { return s && s.w; }).map(function (s) { return s.w; }), tin: tin,
        rh: typeof readyHere === 'function' ? readyHere(hereStop).map(function (o) { return o.q; }) : [], tt: Object.keys(TT).map(Number),
        cz: typeof cityOf === 'function' ? cityOf(hereStop) : null,
        vt: typeof cityOf === 'function' && cityOf(hereStop) ? [].concat.apply([], visitAfter(hereStop, cityOf(hereStop)).map(function (x) { return [].concat.apply([], x.rows.map(function (r) { return r.k === 'step' && !isDone(r) ? stepsOf(r).filter(function (s) { return s.t === 'turnin'; }).map(function (s) { return s.q; }) : []; })); })) : [],
        ready: Array.from(logQ.keys()).filter(function (q) { return logQ.get(q).ready; }),
        also: typeof alsoHere === 'function' ? alsoHere(hereStop).map(function (o) { return o.q; }) : [] };
    },
    done: function () { sel = hereStop; $('doneBtn').click(); return window.__lrT.rhNow(); },
    // "Also turn in here" (Jun 30 Nov: ticking The Gordunni Orb at Uthel'nay moved "you are here" on before Shadowshard
    // Fragments, same NPC, was ticked): tick the stop's own lines one at a time, "you are here" stays with its Also
    // lines; then tick those, you move on and no stop still hands them in. at: press Done until that stop first.
    // finish the stop you're at with real clicks, stop after stop: the list must move on with you, into the next
    // part too (Jun 30 Nov: after the last going-back stop in Razorfen Downs the page stayed there)
    follow: function (MX) {
      if (!pick || !skipStop || !hereStop) return null;
      var out = [], n = 0, parts = 0;
      for (var k = 0; k < (MX || 10) && hereStop && pick; k++) {
        var k0 = SK(hereStop), c0 = hereStop.ch.idx;
        cur = c0; sel = hereStop; curZone = null; drawTabs(); drawChapter();   // (you look at the stop you're at)
        for (var g = 0; g < 40 && hereStop && SK(hereStop) === k0; g++) { var e = document.querySelector('#side #st' + hereStop.gi + ' input[type=checkbox][data-r]:not(:checked)'); if (!e) break; e.click(); }
        if (!hereStop || SK(hereStop) === k0) break;   // (a line that can't be ticked here, or the end)
        n++; if (hereStop.ch.idx !== c0) parts++;
        var shown = document.querySelector('#side #st' + hereStop.gi);
        if (cur !== hereStop.ch.idx || sel !== hereStop || !shown) out.push(['finished the stop you are at, the list did not move on', ST(k0) ? ST(k0).num + ' ' + ST(k0).title + ' (' + ST(k0).ch.name + ')' : k0, hereStop.num + ' ' + hereStop.title + ' (' + hereStop.ch.name + ')']);
      }
      return { n: n, parts: parts, bad: out };
    },
    hold: function (at, MX) {
      for (var n = 0; at && n < (MX || 8) && hereStop && hereStop.title.indexOf(at) < 0; n++) { sel = hereStop; $('doneBtn').click(); }
      if (!hereStop || typeof alsoHere !== 'function') return null;
      var k0 = SK(hereStop), nm = function (q) { return (QA.q[q] || [q])[0]; }, al = alsoHere(hereStop).map(function (o) { return o.q; }), bad = [];
      if (!al.length) return { n: 0, at: hereStop.title, bad: bad };
      var nr = hereStop.rows.length, ri0 = hereStop.rows.map(function (r) { return r.k + r.i; });
      var same = function () { return hereStop && (SK(hereStop) === k0 || hereStop.rows.some(function (r) { return !isDone(r) && ri0.indexOf(r.k + r.i) >= 0; })); };   // (a tick can split a stop: its lines left are still where you are)
      for (var j = 0; j < nr && !bad.length; j++) { var st = ST(k0), r = st && st.rows[j];
        if (!r || !(r.k === 'step' && r.s.t !== 'note' || r.k === 'fp') || isDone(r)) continue;
        var lab = r.k === 'fp' ? 'flight path' : stepsOf(r).map(function (s) { return s.t + ' ' + nm(s.q); }).join(' + ');
        var inGo = function () { return !!(pick && skipStop && goSeq().some(function (x) { return SK(x) === k0; })); }, inGo0 = inGo();
        setTick(r, true); render();
        if (!same() && inGo0 && !inGo()) { gone0 = 1; break; }   // (the tick took the stop off the trip back: 'tick changed another stop' already counts that, 30 Nov)
        else if (!same()) bad.push(['"you are here" moved on before its "Also turn in here" lines were ticked', lab + ' @ ' + st.num + ' ' + st.title + ' -> ' + (hereStop ? hereStop.num + ' ' + hereStop.title : '-') + (ST(k0) && !stopDone(ST(k0)) ? ' (its other lines not done yet)' : ''), al.map(nm).join(', ')]);
        else { var a2 = alsoHere(hereStop).map(function (o) { return o.q; }), gone = al.filter(function (q) { return a2.indexOf(q) < 0 && !TT[q]; });
          if (gone.length) bad.push(['"Also turn in here" line gone before it was ticked', lab + ' @ ' + st.num + ' ' + st.title, gone.map(nm).join(', ')]); }
      }
      var gone0 = gone0 || 0;
      if (!bad.length && !gone0) {
        al.forEach(function (q) { ticks['q' + q + ':turnin'] = 1; }); render();
        if (hereStop && SK(hereStop) === k0 && stopDone(hereStop)) bad.push(['still "you are here" after every line was ticked', hereStop.num + ' ' + hereStop.title, al.map(nm).join(', ')]);
        stops.forEach(function (x) { x.rows.forEach(function (r) { if (r.k === 'step' && !isDone(r)) stepsOf(r).forEach(function (s) {
          if (s.t === 'turnin' && al.indexOf(s.q) >= 0 && !TT[s.q] && !doneQ.has(s.q)) bad.push(['hand-in ticked with "Also turn in here" still due at a stop', x.num + ' ' + x.title, nm(s.q)]); }); }); });
      }
      return { n: 1, at: ST(k0) ? ST(k0).title : '', bad: bad };
    },
    // hand-ins on the way (Jun 30 Nov: Vark Battlescar, Umarak, Centaur Pariah passed on the way to Woodwyrd, listed 60
    // stops later): a later going-back stop with only ready hand-ins that fits into an earlier leg (3+ min) for 1 min or
    // less is a miss. [stop, leg, extra secs]
    // the nearby-first order of the trip back is used only when its travel is no slower than the route's own order
    // (Jun 3 Dec: "wouldnt that not screw up with the travel time?"): [nearby-first secs, route order secs] when not
    nearSlow: function () { return typeof NEARF !== 'undefined' && NEARF && NEARF.kept && NEARF.near > NEARF.route ? [NEARF.near, NEARF.route] : null; },
    // (... and the other way round: the route's own order kept though nearest first is faster for the whole trip, asked again
    // with the other answer; 23 Dec, Orc Warlock 52 at Dalaran, 77 minutes)
    routeSlow: function () { if (typeof NEARF === 'undefined' || !NEARF || !NEARF.k || NEARF.kept || NEARF.near > NEARF.route - 60) return null;
      var k = 'lr.nearf.' + R.id, a = NEARF.route, m0 = ls.get(k), m = JSON.parse(m0); if (m.m[NEARF.k] !== false) return null; m.m[NEARF.k] = true; ls.set(k, JSON.stringify(m)); render();
      var b = NEARF ? NEARF.kept ? NEARF.near : NEARF.route : Infinity; ls.set(k, m0); render(); return b < a - 60 ? [a, b] : null; },
    otw: function () {
      if (!pick || !skipStop || typeof onTheWay !== 'function') return null;
      var seq = goSeq().filter(function (x) { return x !== skipStop && !stopDone(x); }), out = [];
      var kn = new Set(known ? Array.from(known) : []); (RouteTravel.START_FP[R.race] || []).forEach(function (x) { kn.add(x); });
      var o = { known: kn, fac: R.fac[0], lvl: Math.floor(myLevel() || 1), cls: R.cls };
      var pt = function (st, l) { var w = stW(st, l); return w && w.w ? { map: w.w[0], x: w.w[1], y: w.w[2] } : null; };
      var tt = function (a, b) { var r = null; try { r = T.route(a, b, o); } catch (e) {} return r && isFinite(r.secs) ? r.secs : Infinity; };
      var ready = function (st) { var n = 0, bad = false; st.rows.forEach(function (r) { if (r.k !== 'step' || isDone(r) || r.s.t === 'note') return; stepsOf(r).forEach(function (x) {
        if (x.t === 'turnin' && x.q && logQ.get(x.q) && logQ.get(x.q).ready) n++; else bad = true; }); }); return n && !bad; };
      for (var j = 3; j < seq.length && out.length < 3; j++) { var S = seq[j]; if (!ready(S)) continue; var sa = pt(S), sb = pt(S, true); if (!sa) continue;
        for (var i = 1; i < j - 1; i++) { var P = pt(seq[i - 1], true), N = pt(seq[i]); if (!P || !N || P.map !== sa.map && N.map !== sa.map) continue;
          if (Math.min(P.map === sa.map ? Math.hypot(P.x - sa.x, P.y - sa.y) : 1e9, N.map === sa.map ? Math.hypot(N.x - sa.x, N.y - sa.y) : 1e9) > 2500) continue;
          var leg = tt(P, N); if (leg < 180) continue; var x = tt(P, sa) + tt(sb, N) - leg;
          if (x <= 60) { out.push([S.num + ' ' + S.title, seq[i - 1].title + ' -> ' + seq[i].title, Math.round(x)]); break; } } }
      return out;
    },
    // where on the trip (0 = first stop) each of these quests is handed in (-1: not on the trip)
    tinAt: function (qs) { var seq = goSeq().filter(function (x) { return x !== skipStop; }); return qs.map(function (q) {
      for (var k = 0; k < seq.length; k++) if (seq[k].rows.some(function (r) { return r.k === 'step' && !isDone(r) && stepsOf(r).some(function (s) { return s.t === 'turnin' && s.q === q; }); })) return k; return -1; }); },
    // going back: each part's going-back stops are listed in the order you do them (Jun 30 Nov: a trip line between two
    // Orgrimmar stops came from Gadgetzan); [part, wanted order, shown order] per part that differs
    goOrder: function () {
      if (!pick || !skipStop) return null;
      var gs = goSeq(), out = [], c0 = cur;
      chaps.forEach(function (c, ci) { if (!gs.some(function (x) { return x.ch === c && x !== skipStop && !stopDone(x); })) return;
        cur = ci; drawChapter();
        var want = gs.filter(function (x) { return x.ch === c && x !== skipStop && !stopDone(x); }).map(function (x) { return x.gi; });
        var got = Array.prototype.map.call(document.querySelectorAll('#side .stop'), function (e) { return +e.dataset.st; }).filter(function (g) { return want.indexOf(g) >= 0; });
        if (got.join() !== want.join()) out.push([c.name, want.join(','), got.join(',')]); });
      cur = c0; drawChapter(); return out;
    },
    cu: function () {
      if (!pick || !skipStop) return null;
      var L = [hereStop].concat(catchNext()).filter(function (x) { return x !== skipStop; });
      return { here: hereStop.gi, skip: skipStop.gi, sts: L.map(function (st) { return { gi: st.gi, ch: st.ch.name, title: st.title, mv: typeof DUNMV !== 'undefined' && DUNMV.has(st),
        steps: [].concat.apply([], st.rows.map(function (r) { return r.k !== 'step' ? [] : [{ i: r.i, s: r.s }].concat(r.more || []).map(function (m) {
          return { t: m.s.t, q: m.s.q, done: !!(m.s.q && (doneQ.has(m.s.q) || inLogDone(m.s))) || !!ticks[m.i + ':' + m.s.t] }; }); })) }; }) };
    },
    // the route ahead of where you are (after a detour: from where you left off), as shown (hidden steps are not in rows)
    // a random drop you don't have (Jun 30 Nov, Find OOX-22/FE): never in the going-back list, never worth a trip back
    rdBad: function () {
      if (typeof rdOff !== 'function') return [];   // (a page from before this check)
      var out = [], ln = function (r) { return [r.s].concat((r.more || []).map(function (m) { return m.s; })); };
      var off = function (st) { return st.rows.some(function (r) { return r.k === 'step' && !isDone(r, 1); }) && st.rows.every(function (r) { return r.k !== 'step' || isDone(r, 1) || ln(r).every(rdOff); }); };
      if (pick && skipStop) catchNext().forEach(function (st) { if (off(st)) out.push(['going back to a drop quest you do not have', st.title]); });
      Object.keys(WORTH).forEach(function (p) { if (R.steps.some(function (s) { return s.rd && s.rd[0] === +p; })) out.push(['going back for a random drop', +p]); });
      return out;
    },
    // a quest your last game files say isn't finished, its objective ticked Done (Jun 2 Dec, Revantusk 6/10): its hand-in must say "not finished", not look ready
    nfBad: function () {
      if (typeof nfQ !== 'function') return [];   // (a page from before this check)
      var out = [], t0 = Object.assign({}, ticks), sel0 = sel, Qs = Array.from(logQ.keys()).filter(function (q) { return R.steps.some(function (s) { return s.t === 'do' && s.q === q; }) && R.steps.some(function (s) { return s.t === 'turnin' && s.q === q; }); }).slice(0, 3);
      Qs.forEach(function (q) { var v = logQ.get(q), o0 = v.obj, r0 = v.ready; v.obj = [{ have: 6, need: 10, done: false }]; v.ready = false;
        var di = R.steps.findIndex(function (s) { return s.t === 'do' && s.q === q; }); ticks[di + ':do'] = 1; render();
        var tr = rows.find(function (r) { return r.k === 'step' && !isDone(r) && stepsOf(r).some(function (s) { return s.t === 'turnin' && s.q === q; }); }), st = tr && stops.find(function (x) { return x.rows.indexOf(tr) >= 0; });
        if (st) { sel = st; render(); var el = document.querySelector('[data-r="' + tr.n + '"]'); if (!el || !/not finished · 6\\/10/.test(el.parentNode.textContent)) out.push(['unfinished quest (game files) shown as not finished after a Done click', q]); }
        v.obj = o0; v.ready = r0; delete ticks[di + ':do']; });
      ticks = t0; sel = sel0; render(); return out;
    },
    fwd: function () {
      var h = skipStop ? skipStop.rows[0].n : here;
      return rows.filter(function (r) { return r.k === 'step' && r.n >= h; }).map(function (r) {
        return [{ i: r.i, s: r.s }].concat(r.more || []).map(function (m) {
          return { t: m.s.t, q: m.s.q, z: m.s.z, n: r.n, done: !!(m.s.q && (doneQ.has(m.s.q) || inLogDone(m.s))) || !!ticks[m.i + ':' + m.s.t] }; }); });
    }
  };
  function loadSPF(text) {`;
const qrnd = (s0, q, k) => { let h = (s0 ^ Math.imul(q, 2654435761) ^ Math.imul(k, 40503)) >>> 0; h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };   // (per quest: a route with a quest more or less keeps the same random state for the rest, so live and new are compared on the same states)
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = path.join(PUB, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(PUB)) { r.writeHead(403); return r.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (process.env.PAGE && f === path.join(PUB, 'level-route', 'index.html')) f = process.env.PAGE;   // test a saved copy
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
let PORT;
(async () => {
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); PORT = srv.address().port;
  const b = await chromium.launch();
  const ids = fs.readdirSync(D + 'routes').filter(f => !/-opt\.json$|-u[0-9a-f]{8}\.json$/.test(f) && FILT.split(',').some(x => f.includes(x))).map(f => f.replace('.json', ''));
  let nPace = 0, nHold = 0, nFol = 0, nFolP = 0, nCity = 0, nTick = 0, nTall = 0, nCase = 0, nAb = 0, nFwd = 0, nScen = 0, nDet = 0, nStops = 0, nRdy = 0, bad = [], errs = [];
  const worker = async (list) => {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx.route('**/level-route/', async rt => { let s = fs.readFileSync(process.env.PAGE || path.join(PUB, 'level-route', 'index.html'), 'utf8');   // (from disk: a fetch through the test server could reset under load, CI 5 Dec)
      if (!s.includes('  function loadSPF(text) {')) throw new Error('hook anchor'); s = s.replace('  function loadSPF(text) {', HOOK); await rt.fulfill({ status: 200, contentType: 'text/html', body: s }); });
    for (const id of list) {
      const R = JSON.parse(fs.readFileSync(D + 'routes/' + id + '.json'));
      GAMEREQ.find(R).forEach(x => bad.push([id, 0, 'game data', 'quest your race or class cannot take', x.q, x.why]));   // (Blizzard's own quest requirements)
      const p = await ctx.newPage(); p.on('pageerror', e => errs.push(id + ': ' + e.message));
      await p.addInitScript(([r, c]) => { localStorage.clear(); localStorage.setItem('lr.race', r); localStorage.setItem('lr.cls', c); }, [R.race, R.cls]);
      await p.goto('http://127.0.0.1:' + PORT + '/level-route/', { waitUntil: 'networkidle' }); await p.waitForFunction(() => window.__lrT && window.__lrT.qa(), null, { timeout: 60000 });   // the every-quest list is loaded
      await p.waitForTimeout(300);
      const onR = new Set(R.steps.filter(s => s.q).map(s => s.q));
      // the pace is the route file's own: the same with dungeons on or off, whatever the page showed first
      { const PL = [20, 40, 50], a = await p.evaluate(L => window.__lrT.paceAt(L, true), PL), b2 = await p.evaluate(L => window.__lrT.paceAt(L, false), PL); nPace++;
        PL.forEach((L, k) => { if (Math.abs(a[k] - b2[k]) > 1e-9) bad.push([id, L, 'pace', 'route pace changes with the dungeon switch', a[k].toFixed(3), b2[k].toFixed(3)]); }); }
      // a ready hand-in anywhere in the capital you're in shows on this visit (Jun 30 Nov: A Strange Request in Orgrimmar)
      const cityChk = (r1, L, mode) => { if (!r1 || !r1.cz) return; nCity++; r1.ready.forEach(q => { const x = QA[q];
        if (x && x[9] === r1.cz && x[18] && x[18][2] && !(x[3] && x[3] !== R.fac[0]) && !r1.tin.includes(q) && !r1.rh.includes(q) && !r1.vt.includes(q) && !r1.tt.includes(q))
          bad.push([id, L, mode, 'ready hand-in in the city you are in not shown', q, x[0]]); }); };
      const abChk = (ab, L, mode) => { nAb++; (ab || []).forEach(x => {
        if (x[4]) bad.push([id, L, mode, 'abandon: dungeon quest', x[0], QA[x[0]] && QA[x[0]][0]]);
        else if (x[1] === 'far' && !x[5] && (x[2] || !x[3])) bad.push([id, L, mode, 'abandon: no time data', x[0], QA[x[0]] && QA[x[0]][0]]); }); };
      // saved cases from players' game files (Jun 29 Nov: A New Cloak's Sheen): tick that line, no other stop may change
      // (they test the page, not today's route: each runs on the route it was saved on, route-cases/routes/, so a new route
      // never changes what they set up; 22 Dec, the honest-level routes, where the same game file stands somewhere else)
      const cases = fs.readdirSync(path.join(__dirname, 'route-cases')).filter(f => f.endsWith('.json')).map(f => [f, JSON.parse(fs.readFileSync(path.join(__dirname, 'route-cases', f)))]).filter(x => x[1].route === id);
      const own = path.join(__dirname, 'route-cases/routes', id + '.json'), casePage = !cases.length ? null : !fs.existsSync(own) ? p : await ctx.newPage();
      if (casePage && casePage !== p) { casePage.on('pageerror', e => errs.push(id + ' (saved cases): ' + e.message));
        await casePage.route(u => u.pathname.endsWith('/data/routes/' + id + '.json') || u.pathname.endsWith('/data/routes/' + id + '-opt.json'), rt => rt.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(own, 'utf8') }));
        await casePage.addInitScript(([r, c]) => { localStorage.clear(); localStorage.setItem('lr.race', r); localStorage.setItem('lr.cls', c); }, [R.race, R.cls]);
        await casePage.goto('http://127.0.0.1:' + PORT + '/level-route/', { waitUntil: 'networkidle' }); await casePage.waitForFunction(() => window.__lrT && window.__lrT.qa(), null, { timeout: 60000 }); await casePage.waitForTimeout(300); }
      for (const [f, c] of cases) { const p = casePage;
        await p.evaluate(c => window.__lrT.setCase(c), c); nCase++;
        // (each case says what it sets up, and fails loudly once today's route no longer puts you there: a case whose game
        // file drifts with the route data tests nothing and passes; 14 Dec, fel-essence-zone had you past Blasted Lands)
        { const su = c.setup, at = await p.evaluate(() => window.__lrT.caseAt());
          if (!su) bad.push([id, c.level, 'case ' + f, 'saved case: no setup to check', '', c.note]);
          else if (su.trip != null && su.trip !== at.trip || su.firstZone && su.firstZone !== at.firstZone)
            bad.push([id, c.level, 'case ' + f, 'saved case: no longer sets up its situation', JSON.stringify(su), 'trip ' + at.trip + ', first stop ' + at.first + ' (' + at.firstZone + ')']); }
        cityChk(await p.evaluate(() => window.__lrT.rhNow()), c.level, 'case ' + f);
        (await p.evaluate(() => window.__lrT.goOrder()) || []).forEach(x => bad.push([id, c.level, 'case ' + f, 'going back: stops not listed in the order you do them', x[0], x[1] + ' / ' + x[2]]));
        if (c.tick) { const ta = await p.evaluate(c => window.__lrT.tickAll(3, 12, -1, c.tick), c);
          if (!ta || !ta.n) bad.push([id, c.level, 'case ' + f, 'saved case: line not found', c.tick, c.note]);
          else ta.bad.forEach(x => bad.push([id, c.level, 'case ' + f, 'tick changed another stop', x[2], x[1] + ' @ ' + x[0]])); }
        if (c.seq) { await p.evaluate(c => { window.__NMDBG = 1; window.__lrT.setCase(c); }, c); const ts = await p.evaluate(c => window.__lrT.tickSeq(c.seq, 12), c);
          ts.bad.forEach(x => bad.push([id, c.level, 'case ' + f, 'tick changed another stop', x[1], x[0], x[2]])); }
        if (c.hold) { await p.evaluate(c => window.__lrT.setCase(c), c); const hd = await p.evaluate(c => window.__lrT.hold(c.hold, 8), c); nHold++;
          if (!hd || !hd.n) bad.push([id, c.level, 'case ' + f, 'saved case: no "Also turn in here" at that stop', c.hold, hd && hd.at]);
          else hd.bad.forEach(x => bad.push([id, c.level, 'case ' + f].concat(x))); }
        if (c.otw) { await p.evaluate(c => window.__lrT.setCase(c), c); const at = await p.evaluate(c => window.__lrT.tinAt(c.otw.q), c);
          at.forEach((k, n) => { if (k < 0 || k > c.otw.by) bad.push([id, c.level, 'case ' + f, 'going back: ready hand-in on the way listed later', c.otw.q[n], 'trip stop ' + k + ', want by ' + c.otw.by]); }); }
        if (c.follow) { await p.evaluate(c => window.__lrT.setCase(c), c); const fo = await p.evaluate(n => window.__lrT.follow(n), c.follow);
          if (!fo || !fo.parts) bad.push([id, c.level, 'case ' + f, 'saved case: no going-back stop in another part reached', c.follow, fo && fo.n]);
          else { nFol += fo.n; nFolP += fo.parts; fo.bad.forEach(x => bad.push([id, c.level, 'case ' + f].concat(x))); } }
        if (c.far) { await p.evaluate(c => window.__lrT.setCase(c), c); const tr = await p.evaluate(() => window.__lrT.trip());   // (far visits, Jun 4 Dec)
          if (tr.n > c.far.maxStops) bad.push([id, c.level, 'case ' + f, 'going back: far visits not worth the flight kept', tr.n + ' stops', 'want ' + c.far.maxStops + ' or fewer']);
          c.far.out.filter(z => tr.z.includes(z)).forEach(z => bad.push([id, c.level, 'case ' + f, 'going back: far visits not worth the flight kept', z, tr.z.join(', ')])); }
        // a quest in your log with an objective line on a later visit to the zone you are in comes on this visit (Jun 3 Dec:
        // Flawless Fel Essence at the Dark Portal came after Orgrimmar and Felwood)
        if (c.zoneAhead) { await p.evaluate(c => window.__lrT.setCase(c), c); const fw = (await p.evaluate(() => window.__lrT.fwd())).flat();
          const Z = c.zoneAhead.zone, at = fw.findIndex(x => x.t === 'do' && x.q === c.zoneAhead.q && x.z === Z), out = fw.findIndex(x => x.z != null && x.z !== Z);
          // (a trip back comes first: there, the line on a trip stop in this zone before the trip leaves it; 14 Dec, today's
          // route puts Flawless Fel Essence first on the trip back from Blasted Lands)
          const tz = await p.evaluate(() => window.__lrT.tripZ()), tAt = tz ? tz.findIndex(x => x.z === Z && x.d.includes(c.zoneAhead.q)) : -1, tOut = tz ? tz.findIndex(x => x.z != null && x.z !== Z) : -1;
          if (tAt >= 0 && (tOut < 0 || tAt < tOut)) {}
          else if (at < 0 || out >= 0 && at > out) bad.push([id, c.level, 'case ' + f, 'objective in the zone you are in comes after the route leaves it', c.zoneAhead.q, 'line ' + at + ', zone left at ' + out]); }
        if (c.dunReady) { await p.evaluate(c => window.__lrT.setCase(c), c); const tr = await p.evaluate(() => window.__lrT.trip());   // (Jun 4 Dec, Kargath: into Blackrock Depths 4 times, pickups after)
          const D = c.dunReady.dungeon, at = (tr.s || []).map((x, k) => x.d === D ? k : -1).filter(k => k >= 0), first = at.length ? at[0] : Infinity;
          const visits = at.filter((k, n) => n === 0 || at[n - 1] !== k - 1).length;
          if (visits > c.dunReady.maxVisits) bad.push([id, c.level, 'case ' + f, 'going back: into a dungeon before its pickups', D + ' ' + visits + ' visits', 'want ' + c.dunReady.maxVisits + ' or fewer']);
          c.dunReady.before.forEach(q => { const k = (tr.s || []).findIndex(x => x.a.includes(q));
            if (k < 0) bad.push([id, c.level, 'case ' + f, 'going back: into a dungeon before its pickups', q, 'pickup not on the trip']);
            else if (k > first) bad.push([id, c.level, 'case ' + f, 'going back: into a dungeon before its pickups', q, 'picked up at trip stop ' + (k + 1) + ', ' + D + ' at ' + (first + 1)]); }); }
        // your log's quest with objectives in the zone you are in, that the route only gets to later: first on the trip
        // (Jun 6 Dec in Winterspring, Winterfall Activity: "why is it not telling me to do this quest when im in the same zone")
        if (c.hereFirst) { await p.evaluate(c => window.__lrT.setCase(c), c); const td = await p.evaluate(() => window.__lrT.tripDo());
          const at = td.findIndex(d => d.includes(c.hereFirst.q));
          if (at < 0 || at > c.hereFirst.by) bad.push([id, c.level, 'case ' + f, 'objective in the zone you are in left for a later visit', c.hereFirst.q, at < 0 ? 'not on the trip (' + td.length + ' stops)' : 'trip stop ' + (at + 1) + ', want by ' + (c.hereFirst.by + 1)]); }
        // a hand-in to someone who won't talk to you at your standing is no stop, in your log too (Jun 6 Dec, Winterfall
        // Ritual Totem to Kernda while Hostile with Timbermaw Hold)
        // ready hand-ins near the stop you are at come there, ones the route hands in later show at the first stop ahead near
        // their NPC (Jun 5 Dec at Kargath; the guide's OnWay), and a quest left only to talk to someone says so (Blood and
        // Thunder; the guide's TalkTo)
        if (c.near) { await p.evaluate(c => window.__lrT.setCase(c), c); const rh = await p.evaluate(() => window.__lrT.rhNow());
          c.near.forEach(q => { if (!rh || !(rh.tin.includes(q) || rh.rh.includes(q))) bad.push([id, c.level, 'case ' + f, 'ready hand-in near the stop you are at not shown', q, rh && JSON.stringify(rh.rh)]); }); }
        if (c.ahead) { await p.evaluate(c => window.__lrT.setCase(c), c); const ow = await p.evaluate(() => window.__lrT.ow());
          c.ahead.forEach(([q, at]) => { const x = ow.find(y => y[0] === q); if (!x || x[1] !== at || !x[3]) bad.push([id, c.level, 'case ' + f, 'ready hand-in not shown at the stop ahead near its NPC', q, at + (x ? ' (shown at ' + x[1] + (x[3] ? '' : ', not drawn') + ')' : '')]); }); }
        if (c.talk) { await p.evaluate(c => window.__lrT.setCase(c), c); const tw = await p.evaluate(q => window.__lrT.talk(q), c.talk.q);
          const shown = await p.evaluate(() => Array.from(document.querySelectorAll('.tag')).some(t => /talk first/.test(t.textContent)));
          if (tw !== c.talk.who || !shown) bad.push([id, c.level, 'case ' + f, 'talk-only quest not shown as talk first', c.talk.q, tw]); }
        if (c.repOut) { await p.evaluate(c => window.__lrT.setCase(c), c); const fw = (await p.evaluate(() => window.__lrT.fwd())).flat();
          for (const q of c.repOut) { const rn = await p.evaluate(q => window.__lrT.repNow(q), q);
            fw.filter(x => x.q === q && !x.done).forEach(x => bad.push([id, c.level, 'case ' + f, 'hand-in to someone who needs better standing on the route', q, x.t + ' line, ' + (rn.why ? rn.why.who : 'no reason')]));
            if (!rn.why || rn.st !== 'rep') bad.push([id, c.level, 'case ' + f, 'hand-in to someone who needs better standing on the route', q, 'quest log row ' + rn.st]); } }
        await p.evaluate(c => window.__lrT.setCase(c), c); abChk(await p.evaluate(() => window.__lrT.ab([])), c.level, 'case ' + f);
      }
      if (casePage && casePage !== p) await casePage.close();
      // one block per NPC at a stop (Jun 29 Nov: Hadoken Swiftstrider twice at Camp Mojache)
      require('./route-npc-merge.cjs').find(R, META).forEach(x => bad.push([id, 0, 'data', 'same NPC twice at a stop', x.npc, x.t + ' ' + x.name + ' (line ' + x.i + ')']));
      // an objective line where its monsters are (game spawn data; Jun 30 Nov: "Do Testing the Vessel" at Camp Mojache)
      require('./route-gamedata.cjs').find(R, D).forEach(x => bad.push([id, 0, 'data', 'objective line away from its monsters', x.q, ((QA[x.q] || [])[0] || '') + ' (line ' + x.i + (x.own ? ', own spot' : ', no spot') + ')']));
      // no extra city trip for lines that fit the visit before, and a same-NPC follow-up taken at the hand-in (Jun 30 Nov:
      // Portents of Uldum, a flight back to Thunder Bluff; Seeing What Happens left for a later visit)
      require('./route-citymerge.cjs').find(R, META.quests).forEach(x => bad.push([id, 0, 'data', x.kind === 'trip' ? 'extra city trip: fits the visit before' : 'same-NPC follow-up not taken at the hand-in', x.q, x.lines + ' (line ' + x.i + ')']));
      // every line of a quest that starts from a random drop says "only if it drops" (Jun 30 Nov: Find OOX-22/FE)
      const DF = require('./route-dropflag.cjs');
      R.steps.forEach((s, i) => { if (!s.q || !['accept', 'turnin', 'do'].includes(s.t)) return; const r = DF.rootOf(s.q);
        if (!!r !== !!s.rd || r && s.rd[0] !== r) bad.push([id, 0, 'data', 'drop quest line without "only if it drops"', s.q, ((QA[s.q] || [])[0] || '') + ' (line ' + i + ')']); });
      const st = R.steps;
      const secs = []; st.forEach((s, i) => { if (s.t === 'section') secs.push(i); });
      for (const L of LVS) for (const mode of ['gaps', 'droplog', 'skippart']) {
        seed = (id.length * 7919 + L * 31 + mode.length + SEED * 104729) % 2147483646 + 1; const QS = seed;
        const done = new Set(), log = new Set(), accLv = {};
        st.forEach(s => { if (s.t === 'accept' && s.q && accLv[s.q] == null) accLv[s.q] = s.lv; });
        let skipFrom = -1, skipTo = -1;
        if (mode === 'skippart') { const c = secs.filter(i => st[i].lv < L - 4); if (c.length) { const k = Math.floor(rnd() * c.length); skipFrom = c[k]; skipTo = secs[secs.indexOf(c[k]) + 1] || st.length; } }
        st.forEach((s, i) => {
          if (!s.q || s.t !== 'turnin') return;
          if (s.lv <= L && !(i >= skipFrom && i < skipTo) && !(mode === 'gaps' && qrnd(QS, s.q, 1) < 0.12)) done.add(s.q);
        });
        st.forEach(s => { if (s.q && s.t === 'accept' && s.lv <= L && !done.has(s.q) && !(mode === 'droplog' && qrnd(QS, s.q, 2) < 0.4) && !(mode === 'gaps' && qrnd(QS, s.q, 3) < 0.2)) log.add(s.q); });
        // quests skipped above are neither done nor in the log: the detour must pick them up again
        // (a state the game can't have is no test: a done quest's pre-quests are done, one in your log has them done, as in check-level-route-trip.cjs;
        // 22 Dec, Sky Rogue 14: Crossroads Conscription in the log with Conscript of the Horde not handed in)
        { const close = q => { const p0 = (META.quests[q] || [])[9] || [[], []]; p0[0].forEach(y => { if (!done.has(y)) { done.add(y); close(y); } }); if (p0[1].length && !p0[1].some(y => done.has(y))) { done.add(p0[1][0]); close(p0[1][0]); } }; [...done].forEach(close);
          let cut = 1; while (cut) { cut = 0; [...log].forEach(q => { const p0 = (META.quests[q] || [])[9] || [[], []]; if (!p0[0].every(y => done.has(y)) || p0[1].length && !p0[1].some(y => done.has(y))) { log.delete(q); cut = 1; } }); } }
        [...log].forEach(q => { if (done.has(q)) log.delete(q); });
        await p.evaluate(([d, l, L]) => window.__lrT.set(d, l, L), [[...done], [...log], L]);
        const cu = await p.evaluate(() => window.__lrT.cu()), fwd = await p.evaluate(() => window.__lrT.fwd()); nScen++;
        // a drop quest you don't have (its first quest neither done nor in your log): its lines are "only if it drops",
        // and the item starts it wherever it drops, so a hand-in without the pickup line is fine (30 Nov)
        const rdR = {}; st.forEach(s => { if (s.rd && s.q) rdR[s.q] = s.rd[0]; });
        const rdNo = q => rdR[q] != null && !done.has(rdR[q]) && !log.has(rdR[q]) && !log.has(q);
        const have = new Set([...done, ...log]), turned = new Set(done), objd = new Set(), hasDo = new Set(st.filter(s => s.t === 'do' && s.q).map(s => s.q));
        const chk = (x, where) => {
          if (x.q && x.t === 'do') objd.add(x.q);
          if (!x.q || x.done) { if (x.q && x.t === 'turnin' && x.done) turned.add(x.q); return; }
          const m = META.quests[x.q], pre = (m && m[9]) || [[], []];
          if (x.t === 'accept') {
            const miss = pre[0].filter(y => !turned.has(y)), one = pre[1].length && !pre[1].some(y => turned.has(y));
            if (miss.length || one) bad.push([id, L, mode, where + ': pickup before pre-quest', x.q, m && m[0], miss.concat(one ? pre[1] : [])]);
            have.add(x.q);
          } else {
            if (!have.has(x.q) && !rdNo(x.q)) bad.push([id, L, mode, where + ': ' + x.t + ' before pickup', x.q, m && m[0]]);
            if (x.t === 'turnin') { if (hasDo.has(x.q) && !objd.has(x.q)) bad.push([id, L, mode, where + ': hand-in before objectives', x.q, m && m[0]]); turned.add(x.q); }
          }
        };
        if (cu) { nDet++; nStops += cu.sts.length; }
        if (cu) (await p.evaluate(() => window.__lrT.otw()) || []).forEach(x => { bad.push([id, L, mode, 'going back: ready hand-in on the way listed later', x[0], x[1] + ' (+' + x[2] + ' s)']); });
        if (cu) { const rs = await p.evaluate(() => window.__lrT.routeSlow()); if (rs) bad.push([id, L, mode, 'going back: route order kept, nearby-first is faster', 0, Math.round(rs[0]) + ' s / ' + Math.round(rs[1]) + ' s']); }
        if (cu) { const ns = await p.evaluate(() => window.__lrT.nearSlow ? window.__lrT.nearSlow() : null); if (ns) bad.push([id, L, mode, 'going back: nearby-first order slower than the route order', 0, ns[0] + ' s / ' + ns[1] + ' s']); }
        if (cu) (await p.evaluate(() => window.__lrT.goOrder()) || []).forEach(x => bad.push([id, L, mode, 'going back: stops not listed in the order you do them', x[0], x[1] + ' / ' + x[2]]));
        (await p.evaluate(() => window.__lrT.rdBad ? window.__lrT.rdBad() : []) || []).forEach(x => bad.push([id, L, mode, x[0], x[1], '']));
        (await p.evaluate(() => window.__lrT.nfBad ? window.__lrT.nfBad() : []) || []).forEach(x => bad.push([id, L, mode, x[0], x[1], '']));
        let prevGi = -1;
        for (const s of cu ? cu.sts : []) {
          if (!s.mv) { if (s.gi <= prevGi) bad.push([id, L, mode, 'order', s.gi]); prevGi = s.gi; }   // (a stop the dungeon rule moved: Jun 4 Dec, pickups before the dungeon)
          s.steps.forEach(x => chk(x, 'going back'));
        }
        nFwd += fwd.length; fwd.forEach(r => r.forEach(x => chk(x, 'route ahead')));
        // every quest picked up (going back or ahead) is handed in later on the page (not one whose item you may never see drop:
        // its hand-in comes along once you pick it up; 22 Dec, Tauren Shaman 38, Crystal in the Mountains)
        const accd = new Map(), tins = new Set(turned);
        [...(cu ? cu.sts.map(s => s.steps.map(x => [x, 'going back'])).flat() : []), ...fwd.flat().map(x => [x, 'route ahead'])].forEach(([x, w]) => {
          if (!x.q) return; if (x.t === 'accept' && !x.done && !accd.has(x.q)) accd.set(x.q, w); if (x.t === 'turnin') tins.add(x.q); });
        accd.forEach((w, q) => { if (!tins.has(q) && !rdNo(q)) bad.push([id, L, mode, w + ': picked up, never handed in', q, META.quests[q] && META.quests[q][0]]); });
        // a quest in your log ready to hand in, with its hand-in at the stop you're at (or at the stop you just marked
        // done): that stop shows its hand-in (Jun 28 Nov: Gadgetzan Water Survey, "it should still tell me to turn in")
        const near = (w, ws) => ws.some(v => v[0] === w[0] && Math.hypot(v[1] - w[1], v[2] - w[2]) < 150);
        const rdyList = [...log], tinOf = q => { const x = QA[q]; return x && x[18] && x[18][2] && !(x[3] && x[3] !== R.fac[0]) ? x[18][2] : null; };
        const r1 = await p.evaluate(l => window.__lrT.rh(l), rdyList);
        cityChk(r1, L, mode);
        if (r1) {
          rdyList.forEach(q => { const w = tinOf(q); if (w && near(w, r1.w) && !r1.tin.includes(q) && !r1.rh.includes(q) && !(r1.vt || []).includes(q)) bad.push([id, L, mode, 'ready hand-in at your stop not shown', q, META.quests[q] && META.quests[q][0] || QA[q][0]]); });
          const r2 = await p.evaluate(() => window.__lrT.done());
          // (in a city: a hand-in later in the same visit counts, like at your stop)
          if (r2) rdyList.forEach(q => { const w = tinOf(q); if (w && near(w, r1.w) && !r2.tt.includes(q) && !r2.tin.includes(q) && !r2.rh.includes(q) && !(r2.vt || []).includes(q)) bad.push([id, L, mode, 'ready hand-in at the stop you left not shown', q, META.quests[q] && META.quests[q][0] || QA[q][0]]); });
          nRdy++;
          if ((r1.also || []).length) { await p.evaluate(([d, l, L]) => window.__lrT.set(d, l, L), [[...done], [...log], L]); await p.evaluate(l => window.__lrT.rh(l), rdyList);
            const hd = await p.evaluate(() => window.__lrT.hold()); if (hd && hd.n) { nHold++; hd.bad.forEach(x => bad.push([id, L, mode].concat(x))); } }
        }
        // the same state again, then a pickup on the trip back ticked: its objectives stay before its hand-in
        for (let nth = 0; cu && nth < TICKS; nth++) {   // TICKS env: how many pickups to try, one at a time (default 2)
        let tq = null, cu2 = null, fwd2 = null;
        await p.evaluate(([d, l, L]) => window.__lrT.set(d, l, L), [[...done], [...log], L]); tq = await p.evaluate(n => window.__lrT.tickAcc(n), nth);
        if (!tq) break; cu2 = await p.evaluate(() => window.__lrT.cu()); fwd2 = await p.evaluate(() => window.__lrT.fwd());
        {
          nTick++; const h2 = new Set([...done, ...log, ...tq]), t2 = new Set(done), o2 = new Set(), w0 = 'after a pickup ticked going back';
          const chk2 = x => {
            if (x.q && x.t === 'do') o2.add(x.q);
            if (!x.q || x.done) { if (x.q && x.t === 'accept' && x.done) h2.add(x.q); if (x.q && x.t === 'turnin' && x.done) t2.add(x.q); return; }
            const m = META.quests[x.q];
            if (x.t === 'accept') h2.add(x.q);
            else {
              if (!h2.has(x.q) && !rdNo(x.q)) bad.push([id, L, mode, w0 + ': ' + x.t + ' before pickup', x.q, m && m[0]]);
              if (x.t === 'turnin') { if (hasDo.has(x.q) && !o2.has(x.q)) bad.push([id, L, mode, w0 + ': hand-in before objectives', x.q, m && m[0]]); t2.add(x.q); }
            }
          };
          (cu2 ? cu2.sts : []).forEach(s => s.steps.forEach(chk2)); fwd2.forEach(r => r.forEach(chk2));
          tq.filter(q => !log.has(q) && !done.has(q)).forEach(q => { if (!(cu2 ? cu2.sts : []).some(s => s.steps.some(x => x.q === q && x.t === 'turnin')) && !fwd2.flat().some(x => x.q === q && x.t === 'turnin'))
            bad.push([id, L, mode, w0 + ': never handed in', q, META.quests[q] && META.quests[q][0]]); });
        }
        }
        // the same state: finish the stops you're at one by one; the list follows you
        if (cu) { await p.evaluate(([d, l, L]) => window.__lrT.set(d, l, L), [[...done], [...log], L]);
          const fo = await p.evaluate(() => window.__lrT.follow(10));
          if (fo) { nFol += fo.n; nFolP += fo.parts; fo.bad.forEach(x => bad.push([id, L, mode].concat(x))); } }
        // the same state + quests off this route near your level (some dungeon quests): what it says to abandon
        { const off = OFFQ.filter(q => !onR.has(q) && Math.abs((QA[q][1] || 0) - L) <= 4); const pick = [];
          for (let k = 0; k < 6 && off.length; k++) pick.push(off.splice(Math.floor(rnd() * off.length), 1)[0]);
          await p.evaluate(([d, l, L]) => window.__lrT.set(d, l, L), [[...done], [...log], L]); abChk(await p.evaluate(x => window.__lrT.ab(x), pick), L, mode); }
        // the same state again: tick every line of the first stops, one at a time; no other stop may change
        if (TALL) { await p.evaluate(([d, l, L]) => window.__lrT.set(d, l, L), [[...done], [...log], L]);
          const ta = await p.evaluate(w => window.__lrT.tickAll(3, 12, w), mode === 'gaps' ? 0 : mode === 'droplog' ? 1 : 2);
          if (ta) { nTall += ta.n; ta.bad.forEach(x => bad.push([id, L, mode, 'tick changed another stop', x[2], x[1] + ' @ ' + x[0], x[3]])); }
          (await p.evaluate(() => window.__lrT.goOrder()) || []).forEach(x => bad.push([id, L, mode, 'going back: stops not listed in the order you do them (where set)', x[0], x[1] + ' / ' + x[2]])); }
      }
      await p.close();
      process.stdout.write(id + ' ');
    }
    await ctx.close();
  };
  const N = 4, parts = Array.from({ length: N }, (_, k) => ids.filter((_, i) => i % N === k));
  await Promise.all(parts.map(worker));
  console.log('\nroutes', ids.length, 'scenarios', nScen, 'with a going-back list', nDet, 'going-back stops checked', nStops, 'route-ahead steps checked', nFwd, 'ready-here states', nRdy, 'city visits', nCity, '"Also turn in here" holds', nHold, 'stops finished with clicks', nFol, '(into another part', nFolP + ')', 'pickup ticks', nTick, 'lines ticked one at a time', nTall, 'saved cases', nCase, 'abandon lists', nAb, 'route paces', nPace);
  const kinds = {}; bad.forEach(x => kinds[x[3]] = (kinds[x[3]] || 0) + 1);
  console.log('PROBLEMS', bad.length, JSON.stringify(kinds));
  const byQ = {}; bad.forEach(x => { const k = x[3] + ' | ' + x[5] + ' (' + x[4] + ')'; byQ[k] = (byQ[k] || 0) + 1; });
  Object.entries(byQ).sort((a, b) => b[1] - a[1]).slice(0, 40).forEach(([k, v]) => console.log(' ', v, k));
  if (process.env.SHOWBAD) bad.slice(0, +process.env.SHOWBAD).forEach(x => console.log('  BAD', JSON.stringify(x)));
    console.log('PAGE ERRORS', errs.length, errs.slice(0, 5).join('\n'));
  await b.close(); srv.close();
  if (process.env.OUTJ) fs.writeFileSync(process.env.OUTJ, JSON.stringify({ bad, errs }));   // for scripts/route-checks-compare.cjs
  process.exitCode = bad.length || errs.length ? 1 : 0;
})();
