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
    var e = text.indexOf('}', s), o = {}, re = /\["(\w+)"\]\s*=\s*("(?:[^"\\]|\\.)*"|-?[\d.]+|true|false)/g, x;
    var body = text.slice(s + 12, e);
    while ((x = re.exec(body))) o[x[1]] = x[2][0] === '"' ? x[2].slice(1, -1).replace(/\\(.)/g, '$1') : x[2] === 'true' ? true : x[2] === 'false' ? false : +x[2];
    return o.route ? o : null;
  }

  function show(g, j) {
    if (!g) { out.hidden = true; return; }
    var p = String(g.route).split('-'), race = p[1], cls = p[2];   // (a plan's route can be name-opt: the same race and class)
    var when = g.t ? new Date(g.t * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    // (the stop's name, not its number: the addon numbers stops per part, the page its own way)
    var h = 'Guide in game: <b>' + esc(g.title || ('line ' + g.here)) + '</b>' + (g.zone ? ', ' + esc(g.zone) : '') +
      (when ? ' <span class="muted">(' + esc(when) + ')</span>' : '');
    if (g.plan) h += ' · <span class="muted">follows this page\'s plan</span>';
    var other = $('race') && $('cls') && race && cls && ($('race').value !== race || $('cls').value !== cls);
    if (other) h += ' · follows <b>' + esc((NAMES[race] || race) + ' ' + cls) + '</b> · <a href="#" data-g-show>show it</a>';
    var old = j && ((!g.plan && j.routes && j.routes[g.route] && j.routes[g.route] !== g.routeV) || newer(j.addon, g.addon));   // (with the page's plan the addon has the page's own route lines)
    if (old) h += ' · <span style="color:var(--warn)">older route than this page</span> <a href="/downloads/JunhotsGuide.zip" download>get the new addon</a>';
    out.innerHTML = h; out.hidden = false;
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
  function take(file) {
    if (!file) return;
    file.text().then(function (t) {
      last = parse(t);
      return info.then(function (j) { show(last, j); });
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
      ['o', 'dk', 'dm', 'dun', 'dq', 'nd', 'npc', 'lvls', 'cost'].forEach(function (k) { if (s[k] != null) ex[k] = s[k]; });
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
  window.wsGuidePlan = function () { return window.lrState ? planOf(window.lrState()) : null; };   // (tests)
  window.wsGuidePlanText = function () { var p = window.wsGuidePlan(); return p && planText(p, Math.floor(Date.now() / 1000)); };   // (tests)

  // where it goes: the WoW folder the site reads your files from (when it is _forever_ or World of Warcraft), or a
  // folder picked for this (the addon's own folder, or _forever_)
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
  function pickFolder(text, k, h0) {
    if (!window.showDirectoryPicker) return;
    window.showDirectoryPicker({ id: 'wow', mode: 'readwrite', startIn: 'desktop' }).then(function (h) {
      return addonDir(h).then(function (d) {
        if (!d) { toast('No Junhots Guide addon in “' + esc(h.name) + '”. Pick <b>_forever_</b> (or Interface\\AddOns\\JunhotsGuide in it).', true); return; }
        return idb('readwrite', function (s) { return s.put({ key: 'guideDir', handle: h, name: h.name, at: Date.now() }); })
          .then(function () { return write({ dir: d, h: h }, text, false); })
          .then(function (ok) { if (ok) { var m = sentOf(); m[k] = h0; localStorage.setItem(KEY, JSON.stringify(m)); toast('✓ Plan sent to Junhots Guide. In game, type <b>/reload</b>.'); } });
      });
    }, function () {});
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
    busy = true;
    target().then(function (t) {
      if (!t) { if (sentOf()[k] !== h0 && !sessionStorage.getItem('ws.guideNo')) bar('Send this plan to Junhots Guide', function () { pickFolder(text, k, h0); }); return; }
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
  document.addEventListener('lr:here', function () { clearTimeout(pend); pend = setTimeout(send, 1500); });
})();
