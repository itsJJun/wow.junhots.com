/* wow.junhots.com level route: what the Junhots Guide addon saved in game (JunhotsGuide.lua, one per character).
   One line under the route: the stop the guide is at, a "show it" link when the guide follows another route,
   and a download link when the addon's copy of the route is older than the site's (/downloads/JunhotsGuide.json).
   site.js adds #guideFile + #gStat to the page and hands the file over like every other game file. */
(function () {
  'use strict';
  var input = document.getElementById('guideFile'), out = document.getElementById('gStat');
  if (!input || !out) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var info = fetch('/downloads/JunhotsGuide.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  var infoJ = null; info.then(function (j) { infoJ = j; });
  var NAMES = { NightElf: 'Night Elf', SkyborneA: 'Skyborne', SkyborneH: 'Skyborne' };
  var newer = function (a, b) {   // version a newer than b ("0.1.10" > "0.1.9")
    a = String(a || '0').split('.').map(Number); b = String(b || '0').split('.').map(Number);
    for (var i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
    return false;
  };

  // the flat ["site"] = { ["key"] = value, } table inside JunhotsGuideCharDB
  function parse(text) {
    var m = /JunhotsGuideCharDB\s*=\s*\{/.exec(text); if (!m) return null;
    var s = text.indexOf('["site"] = {', m.index); if (s < 0) return null;
    // (to its own closing brace: 0.3.68 saves a table inside it, site.rep = { ["Timbermaw Hold"] = 2 }, in any order)
    var e = s + 12, d = 1, q = false, o = {}, re = /\["(\w+)"\]\s*=\s*("(?:[^"\\]|\\.)*"|-?[\d.]+|true|false)/g, x;
    for (; e < text.length && d; e++) { var c = text[e]; if (q) { if (c === '\\') e++; else if (c === '"') q = false; } else if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') d--; }
    var body = text.slice(s + 12, e - 1), sub = /\["(\w+)"\]\s*=\s*\{([^{}]*)\}/g, flat = body.replace(sub, '');
    while ((x = re.exec(flat))) o[x[1]] = x[2][0] === '"' ? x[2].slice(1, -1).replace(/\\(.)/g, '$1') : x[2] === 'true' ? true : x[2] === 'false' ? false : +x[2];
    while ((x = sub.exec(body))) { var t = {}, y, kr = /\["((?:[^"\\]|\\.)*)"\]\s*=\s*(-?[\d.]+)/g; while ((y = kr.exec(x[2]))) t[y[1]] = +y[2]; o[x[1]] = t; }
    // (0.3.13) quests the addon saw handed in: the game's done list leaves repeatable ones out
    var h = text.indexOf('["handed"] = {', m.index);
    if (h >= 0) { var hb = text.slice(h + 14, text.indexOf('}', h)), hr = /\[(\d+)\]\s*=\s*true/g; o.handed = []; while ((x = hr.exec(hb))) o.handed.push(+x[1]); }
    return o.route ? o : null;
  }

  // the button people look for: top right of "Your start" (Jun 30 Nov: "if I can't see it in a second, others can't")
  function startBtn() {
    var sec = $('startSec'), S0 = window.lrState && window.lrState(), b = $('gCopyBtn');
    if (!sec || !(S0 && S0.snap && S0.hereStop)) { if (b) b.hidden = true; return; }
    if (!b) {
      var st = document.createElement('style');
      st.textContent = '#startSec{position:relative}#gCopyBtn{position:absolute;top:12px;right:14px;display:inline-flex;align-items:center;gap:7px;border-color:var(--accent);color:var(--accent);font-weight:600}' +
        '#gCopyBtn:hover{background:color-mix(in srgb,var(--accent) 14%,transparent)}#gCopyBtn svg{width:14px;height:14px}#gCopyBtn.ok{color:var(--good);border-color:var(--good)}' +
        '@media (max-width:700px){#gCopyBtn{position:static;margin:0 0 8px}}';
      document.head.appendChild(st);
      b = document.createElement('button'); b.id = 'gCopyBtn'; b.type = 'button'; b.className = 'btn';
      b.title = 'For the Junhots Guide addon. Then in game: /jg paste, Ctrl+V';
      b.onclick = function () { if (window.wsGuideCopy) window.wsGuideCopy(); };
      var h = sec.querySelector('h2'); sec.insertBefore(b, h ? h.nextSibling : sec.firstChild);
    }
    if (!b.classList.contains('ok')) b.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="5" y="5" width="8.5" height="8.5" rx="1.6"/><path d="M3 10.5V3.6C3 3 3.4 2.5 4 2.5h6.5"/></svg>Copy plan for the game';
    b.hidden = false;
  }
  window.wsGuideCopied = function () {   // (copyCode: the button says it worked, then goes back)
    var b = $('gCopyBtn'); if (!b) return;
    b.classList.add('ok'); b.innerHTML = '✓ Copied · in game: /jg paste, Ctrl+V';
    clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('ok'); startBtn(); }, 6000);
  };
  function show(g, j) {
    if (!g) { out.hidden = true; return; }
    var p = String(g.route).split('-'), race = p[1], cls = p[2];   // (a plan's route can be name-opt: the same race and class)
    var when = g.t ? new Date(g.t * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    // (the stop's name, not its number: the addon numbers stops per part, the page its own way)
    var h = 'Guide in game: <b>' + esc(g.title || ('line ' + g.here)) + '</b>' + (g.zone ? ', ' + esc(g.zone) : '') +
      (when ? ' <span class="muted">(' + esc(when) + ')</span>' : '');
    // (Guide 0.3.110: at level 60 the addon follows the Dungeon Set 2 quests, not this route: no line numbers sent)
    if (g.l60) h = 'Guide in game: <b>level 60</b>, Dungeon Set 2 quests' + (when ? ' <span class="muted">(' + esc(when) + ')</span>' : '');
    if (g.plan) h += ' · <span class="muted">follows this page\'s plan</span>';
    var other = $('race') && $('cls') && race && cls && ($('race').value !== race || $('cls').value !== cls);
    if (other) h += ' · follows <b>' + esc((NAMES[race] || race) + ' ' + cls) + '</b> · <a href="#" data-g-show>show it</a>';
    var old = j && ((!g.plan && !g.l60 && j.routes && j.routes[g.route] && j.routes[g.route] !== g.routeV) || newer(j.addon, g.addon));   // (with the page's plan the addon has the page's own route lines)
    if (old) h += ' · <span style="color:var(--warn)">older route than this page</span> <a href="/downloads/JunhotsGuide.zip" download>get the new addon</a>';
    h += ' · <a href="#" data-g-copy title="Then in game: /jg paste, Ctrl+V">copy plan for the game</a>';
    out.innerHTML = h; out.hidden = false;
    out.querySelector('[data-g-copy]').onclick = function (e) { e.preventDefault(); if (window.wsGuideCopy) window.wsGuideCopy(); };
    var a = out.querySelector('[data-g-show]');
    if (a) a.onclick = function (e) {
      e.preventDefault();
      var r = $('race'), c = $('cls');
      r.value = race; if (r.onchange) r.onchange.call(r);
      c.value = cls; if (c.onchange) c.onchange.call(c);
      show(g, j);
    };
  }

  var last = null;
  // the addon's copy of this route is the site's (its line numbers are the page's): the page may tick what it saw done (Jun 2 Dec sync)
  var sameRoute = function (g, j) { return !!(g && j && j.routes && j.routes[g.route] && j.routes[g.route] === g.routeV); };
  window.wsGuideLast = function () { return last ? { g: last, same: sameRoute(last, infoJ) } : null; };
  function take(file) {
    if (!file) return;
    file.text().then(function (t) {
      last = parse(t);
      return info.then(function (j) { show(last, j); if (window.lrSync && last) window.lrSync(last, sameRoute(last, j)); });
    }).catch(function () { out.hidden = true; });
  }
  input.addEventListener('change', function () { take(input.files && input.files[0]); });
  if (input.files && input.files[0]) take(input.files[0]);   // handed over before this file loaded
  // the route picked on the page changed: the "follows another route" part may change too
  document.addEventListener('change', function (e) { if (last && e.target && (e.target.id === 'race' || e.target.id === 'cls')) info.then(function (j) { show(last, j); }); });

  // ---- the page's plan, saved into the addon (Jun 30 Nov: "the addon should match the website") ----
  // The page works out where you are and the trip back (your ticks, your answers, gear upgrades: things only this
  // browser knows). After each redraw it is written to Interface/AddOns/JunhotsGuide/Plan.lua; the addon loads it on
  // /reload and follows it: the same stops, numbers, parts and order, with your progress in game ticked live.
  var T1 = { accept: 'a', turnin: 't', do: 'd', section: 's', hearth: 'h', bind: 'b', fp: 'f', train: 'r', note: 'n', grind: 'd' };
  var lua = function (v) {
    if (v == null) return 'nil';
    if (v === true || v === false) return String(v);
    if (typeof v === 'number') return isFinite(v) ? String(Math.round(v * 100) / 100) : 'nil';
    if (typeof v === 'string') return '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
    if (Array.isArray(v)) { var n = v.length; while (n && v[n - 1] == null) n--; return '{' + v.slice(0, n).map(lua).join(',') + '}'; }
    return '{' + Object.keys(v).filter(function (k) { return v[k] != null; }).map(function (k) { return (/^[A-Za-z_]\w*$/.test(k) ? k : '[' + (/^\d+$/.test(k) ? k : lua(k)) + ']') + '=' + lua(v[k]); }).join(',') + '}';
  };
  function planOf(S) {
    var R = S.R, L = [], idx = {}, Q = {}, N = {}, M = S.M || {};
    // a route line the way the addon's own data has it (scripts/guide_addon.py): {t, q, zone, x, y, map, wx, wy, extra, level, xp}
    var rec = function (s, extra) {
      var a = s.a || [s.z], w = s.w || [], ex = {};
      ['o', 'dk', 'dm', 'dun', 'dq', 'nd', 'npc', 'lvls', 'cost', 'rd', 'ds', 'sk', 'sq', 'bg', 'by', 'ah', 'el', 'nl', 'acc', 'up', 'secs', 'lk'].forEach(function (k) { if (s[k] != null) ex[k] = s[k]; });
      if (s.t === 'accept' && ((M.quests || {})[s.q] || [])[7]) ex.it = 1;   // (starts from an item you loot)
      if (s.sp && s.sp.length) ex.sp = s.sp.map(function (x) { return x[0]; });   // (a trainer line's spells: the game names them)
      if (s.name) ex.tx = s.name; else if (s.tx) ex.tx = s.tx;
      if (s.ad && !s.dq) ex.ad = s.ad;
      if (s.in) ex.i = 1;
      if (extra) Object.keys(extra).forEach(function (k) { ex[k] = extra[k]; });
      if (s.q && M.quests && M.quests[s.q]) { var m = M.quests[s.q]; Q[s.q] = [m[0], m[1], m[3], m[4], null, (m[8] || []).map(function (o) { return o[0]; })]; }
      ['dm', 'npc'].forEach(function (k) { if (s[k] && M.npcs && M.npcs[s[k]]) N[s[k]] = M.npcs[s[k]]; });
      return [T1[s.t] || 'n', s.q || 0, a[0] || 0, a[1], a[2], w[0], w[1], w[2], Object.keys(ex).length ? ex : null, s.lv || 0, s.xp || 0];
    };
    R.steps.forEach(function (s, i) { L.push(rec(s)); idx[i] = L.length; });
    var fl = Math.floor, parts = S.chaps.map(function (c) { return [c.name, c.lv1 ? fl(c.lv1) + (fl(c.lv2) > fl(c.lv1) ? '-' + fl(c.lv2) : '') : null]; });   // (levels as the page's part tabs show them)
    var fpLine = {};
    var stops = S.stops.map(function (st) {
      var ls = [];
      st.rows.forEach(function (r) {
        if (r.k === 'fp') {
          var tx = S.T && S.T.taxi && S.T.taxi[r.nd], near = R.steps[r.i] || {};
          L.push(['f', 0, (near.a || [])[0] || 0, (near.a || [])[1], (near.a || [])[2], tx ? tx.map : null, tx ? tx.x : null, tx ? tx.y : null, { nd: r.nd }, near.lv || 0, 0]);
          fpLine[r.i] = L.length; ls.push(L.length); return;
        }
        if (r.k !== 'step') return;
        [r.i].concat((r.more || []).map(function (m) { return m.i; })).forEach(function (i) { if (idx[i]) ls.push(idx[i]); });
      });
      return { c: S.chaps.indexOf(st.ch) + 1, n: st.num, ti: st.title || null, d: st.loc && st.loc.dun || null, L: ls, N: (st.notes || []).length ? st.notes : null };
    });
    var g = function (st) { return st ? S.stops.indexOf(st) + 1 : null; };
    var order = (S.trip || [S.hereStop]).map(g).filter(function (x, k, a) { return x && a.indexOf(x) === k; });
    var done = [];
    Object.keys(S.ticks || {}).forEach(function (k) {
      if (!S.ticks[k]) return;
      var m = /^(\d+):\w+$/.exec(k); if (m && idx[+m[1]]) { done.push(idx[+m[1]]); return; }
      m = /^fp(\d+)$/.exec(k); if (m && fpLine[+m[1]]) { done.push(fpLine[+m[1]]); return; }
      m = /^q(\d+):do$/.exec(k); if (m) R.steps.forEach(function (s, i) { if (s.q === +m[1] && s.t === 'do') done.push(idx[i]); });
    });
    return { v: 1, route: R.id, name: S.snap && S.snap.name || null, L: L, C: parts, P: stops, order: order,
      from: g(S.skipStop || S.hereStop), here: S.rows[S.here] && S.rows[S.here].k === 'step' ? idx[S.rows[S.here].i] : null,
      done: done.sort(function (a, b) { return a - b; }), Q: Q, NPC: N };
  }
  function planText(p, t, h0) {
    return '-- Junhots Guide: the plan from wow.junhots.com/level-route/ (made by the page, ' + new Date(t * 1000).toISOString() + ').\n' +
      '-- plan ' + (h0 || '') + '\n' +
      '-- The addon follows it after /reload. Delete this file to go back to the addon\'s own route order.\n' +
      'local _, ns = ...\nns.PLAN = ' + lua(Object.assign({ t: t }, p)) + '\n';
  }
  // ---- the plan as a code to paste in game (/jg paste): Chrome can't write into Program Files, where most WoW
  // installs are, so this works for everyone. The addon has the route's own lines: the code carries the stops, the
  // order and the ticks, plus lines the page added (quests from your log, flight paths). LZW-packed, 6 bits a char.
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function pack(json) {
    var b = new TextEncoder().encode(json), dict = new Map(), next = 256, w = 9, out = [], acc = 0, nb = 0, sum = 0;
    var put = function (c) { acc += c * Math.pow(2, nb); nb += w; while (nb >= 6) { out.push(B64[acc % 64]); acc = Math.floor(acc / 64); nb -= 6; } };
    var cur = b.length ? b[0] : -1;
    for (var i = 1; i < b.length; i++) {
      var k = cur * 256 + b[i], f = dict.get(k);
      if (f !== undefined) { cur = f; continue; }
      put(cur);
      if (next < 65536) { dict.set(k, next++); if (next > Math.pow(2, w) && w < 16) w++; }
      cur = b[i];
    }
    if (cur >= 0) put(cur);
    if (nb > 0) out.push(B64[acc % 64]);
    for (var j = 0; j < b.length; j++) sum = (sum * 31 + b[j]) % 16777213;
    return 'JG1.' + b.length.toString(36) + '.' + sum.toString(36) + '.' + out.join('');
  }
  var runs = function (a) {
    var out = [];
    for (var k = 0; k < a.length;) { var j = k; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(j === k ? String(a[k]) : a[k] + '-' + a[j]); k = j + 1; }
    return out.join(',');
  };
  // lines where the page says "also get: <objective>" for a quest in your log (Jun 2 Dec): plan line number -> [[quest, objective names...]]
  function owOf(S, p) { var W = null; Object.keys(S.ow || {}).forEach(function (i) { var n = +i + 1; W = W || {}; W[n] = S.ow[i].map(function (x) { return [x.q].concat(x.ow); }); }); return W; }
  function codeOf(S) {
    var p = planOf(S), n0 = S.R.n0 || S.R.steps.length, ck = 0, Q = {}, N = {};
    // (the addon checks the route's lines are the same as this page's: line type and quest, in order)
    for (var i = 0; i < n0; i++) ck = (ck * 31 + p.L[i][0].charCodeAt(0) * 7 + (p.L[i][1] || 0)) % 2147483629;
    // the route's own lines too (A, with all their quests and people) unless the addon's saved file shows it has this
    // site's route data: an addon from before the last route update still follows the plan
    // (guides 0.3.53-0.3.58 count a talk-to line as "g", not "n": their check fails, so they always get the lines. Jun 4 Dec)
    var vOk = last && /^(\d+)\.(\d+)\.(\d+)$/.exec(last.addon || ''), fixed = vOk && (+vOk[1] * 1e6 + +vOk[2] * 1e3 + +vOk[3]) >= 3059;
    var same = last && infoJ && last.data && last.data === infoJ.data && fixed, A = same ? null : p.L.slice(0, n0);
    var F = p.L.slice(n0);
    (A ? p.L : F).forEach(function (l) { var ex = l[8] || {}; if (l[1] && p.Q[l[1]]) Q[l[1]] = p.Q[l[1]]; ['dm', 'npc'].forEach(function (k) { if (ex[k] && p.NPC[ex[k]]) N[ex[k]] = p.NPC[ex[k]]; }); });
    var o = { v: 1, t: Math.floor(Date.now() / 1000), r: p.route, nm: p.name, n: n0, k: ck, C: p.C, A: A,
      P: p.P.map(function (st) { var a = [st.c, st.n, st.ti || 0, st.d || 0, runs(st.L)]; if (st.N) a.push(st.N); return a; }),
      F: F, Q: Q, N: N, o: p.order, f: p.from, h: p.here, d: runs(p.done),
      s: S.snap ? [S.snap.level || 0, (S.snap.done || []).length, S.snap.at || ''] : null,
      w: S.snap && S.snap.where && S.snap.where.wx != null ? [S.snap.where.cont, Math.round(S.snap.where.wx), Math.round(S.snap.where.wy)] : null,   // (where your game files had you: the guide keeps the page's order there, and re-routes from anywhere else)
      W: owOf(S, p) };   // (W: quests from your log to get at a line too, {line: [[quest, objective, ...]]})
    return pack(JSON.stringify(o));
  }
  window.wsGuideCopy = function () { copyCode(lastK, lastH); };
  var lastK = null, lastH = null;   // (the plan send() saw last: copying it from the line counts as sent too)
  window.wsGuideCode = function () { return window.lrState ? codeOf(window.lrState()) : null; };   // (tests)
  function copyCode(k, h0) {
    var S = window.lrState && window.lrState();
    if (!S || !S.snap || !S.hereStop) { toast('Load your character first (Gear Snapshot file), so the page knows where you are.', true); return; }
    var c; try { c = codeOf(S); } catch (e) { toast('Could not make the plan code.', true); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(c) : Promise.reject()).then(function () {
      if (k) { var m = sentOf(); m[k] = h0; localStorage.setItem(KEY, JSON.stringify(m)); }
      bar(null); if (window.wsGuideCopied) window.wsGuideCopied();
      toast('✓ Plan copied. In game: <b>/jg paste</b>, then <b>Ctrl+V</b>.');
    }, function () { toast('Your browser blocked copying. Try again.', true); });
  }

  window.wsGuidePlan = function () { return window.lrState ? planOf(window.lrState()) : null; };   // (tests)
  window.wsGuidePlanText = function () { var p = window.wsGuidePlan(); return p && planText(p, Math.floor(Date.now() / 1000)); };   // (tests)

  // written by itself when the page may write in the WoW folder it reads your files from (_forever_ or World of
  // Warcraft, not in Program Files); else the bar offers the code to paste
  var idb = function (mode, fn) {
    return new Promise(function (ok, no) {
      var r = indexedDB.open('ws-files', 1);
      r.onerror = function () { no(r.error); };
      r.onsuccess = function () { try { var db = r.result, t = db.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = function () { ok(q && q.result); }; t.onerror = function () { no(t.error); }; } catch (e) { no(e); } };
    });
  };
  var getH = function (k) { return idb('readonly', function (s) { return s.get(k); }).then(function (r) { return r && r.handle || null; }).catch(function () { return null; }); };
  var sub = function (h, names) { return names.reduce(function (p, n) { return p.then(function (d) { return d && d.getDirectoryHandle(n).catch(function () { return null; }); }); }, Promise.resolve(h)); };
  function addonDir(h) {   // -> the JunhotsGuide folder inside a picked WoW folder, or null
    if (!h) return Promise.resolve(null);
    var n = h.name.toLowerCase();
    if (n === 'junhotsguide') return Promise.resolve(h);
    if (n === 'addons') return sub(h, ['JunhotsGuide']);
    if (n === 'interface') return sub(h, ['AddOns', 'JunhotsGuide']);
    if (n === '_forever_') return sub(h, ['Interface', 'AddOns', 'JunhotsGuide']);
    return sub(h, ['_forever_', 'Interface', 'AddOns', 'JunhotsGuide']);   // World of Warcraft
  }
  function target() {   // -> {dir, handle} or null
    return getH('guideDir').then(function (h) { return addonDir(h).then(function (d) { return d ? { dir: d, h: h } : null; }); })
      .then(function (t) { return t || getH('dir').then(function (h) { return addonDir(h).then(function (d) { return d ? { dir: d, h: h } : null; }); }); });
  }
  var KEY = 'guide.plan';   // what was sent last: {route|name: hash}
  var hash = function (s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  var sentOf = function () { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  var toast = function (m, err) { if (window.wsToast) window.wsToast(m, err); };
  function write(t, text, quiet) {
    return t.h.queryPermission({ mode: 'readwrite' }).then(function (st) { return st === 'granted' || quiet ? st : t.h.requestPermission({ mode: 'readwrite' }); })
      .then(function (st) {
        if (st !== 'granted') return false;
        return t.dir.getFileHandle('Plan.lua', { create: true }).then(function (fh) { return fh.createWritable(); })
          .then(function (w) { return w.write(text).then(function () { return w.close(); }); }).then(function () { return true; });
      });
  }
  function bar(html, onClick) {   // one small button at the bottom right (like the site's "Load new game files")
    var old = document.querySelector('.ws-guide'); if (old) old.remove();
    if (!html) return;
    var b = document.createElement('div');
    b.className = 'ws-nudge ws-guide'; b.setAttribute('role', 'status');
    b.innerHTML = '<a href="#">' + html + '</a><button type="button" aria-label="Not now" title="Not now">×</button>';
    b.querySelector('a').onclick = function (e) { e.preventDefault(); b.remove(); onClick(); };
    b.querySelector('button').onclick = function () { try { sessionStorage.setItem('ws.guideNo', '1'); } catch (e) {} b.remove(); };
    document.body.appendChild(b);
  }
  var pend = null, busy = false;
  function send() {
    var S = window.lrState && window.lrState(); if (!S || !S.snap || !S.R || !S.hereStop) return;   // (only with your character loaded: a plan for you)
    if (!last || !last.route) return;   // (only with the addon installed: its save file is loaded)
    if (!window.FileSystemHandle || busy) return;
    // (a new plan is a new trip back or other stops: not your progress along it, which the addon follows by itself)
    var p = planOf(S), k = p.route + '|' + (p.name || ''), g = function (st) { return S.stops.indexOf(st) + 1; };
    var h0 = hash(lua([p.route, p.name, p.P, S.pick && S.skipStop ? (S.pick.all || S.pick.sts).map(g).concat(g(S.skipStop)) : 0]));
    var text = planText(p, Math.floor(Date.now() / 1000), h0);
    lastK = k; lastH = h0;
    busy = true;
    target().then(function (t) {
      // (no folder the page may write to, like WoW in Program Files: a code to paste in game, offered when the plan is new)
      if (!t) { if (sentOf()[k] !== h0 && !sessionStorage.getItem('ws.guideNo')) bar('New plan · <b>copy it for Junhots Guide</b>', function () { copyCode(k, h0); }); return; }
      // the plan in the addon folder now: the same one, nothing to do (a new addon download has none: send it again)
      return t.dir.getFileHandle('Plan.lua').then(function (fh) { return fh.getFile(); }).then(function (f) { return f.text(); }, function () { return ''; })
        .then(function (cur) { return cur.indexOf('-- plan ' + h0 + '\n') >= 0 ? null : write(t, text, true); }).then(function (ok) {
        if (ok === null) return;
        if (ok) { var m = sentOf(); m[k] = h0; localStorage.setItem(KEY, JSON.stringify(m)); bar(null); toast('✓ New plan sent to Junhots Guide. In game, type <b>/reload</b>.'); return; }
        if (!sessionStorage.getItem('ws.guideNo')) bar('Send this plan to Junhots Guide', function () {   // (Chrome asks once per visit, or never with "Allow on every visit")
          write(t, text, false).then(function (ok2) { if (ok2) { var m = sentOf(); m[k] = h0; localStorage.setItem(KEY, JSON.stringify(m)); toast('✓ Plan sent to Junhots Guide. In game, type <b>/reload</b>.'); } });
        });
      });
    }).catch(function (e) { if (window.console) console.warn('Junhots Guide plan', e); }).then(function () { busy = false; });
  }
  // (the page redraws in a few passes: send once it has settled)
  document.addEventListener('lr:here', function () { clearTimeout(pend); pend = setTimeout(function () { startBtn(); send(); }, 1500); });
})();
