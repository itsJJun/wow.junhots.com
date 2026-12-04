/* Site search (4 Dec, after studying wowf.io: a search on every page). site.js loads this on the first click on Search,
   or on "/" or Ctrl+K anywhere. One box finds tools (from this page's side menu), dungeons (/data/search.json),
   zones (opens the Quests list for that zone) and quests (/quest/data/index.json, fetched when the box first opens).
   Keys: arrows move, Enter opens, Esc closes. */
(function () {
  'use strict';
  if (window.WSSEARCH) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nf = function (n) { return Number(n).toLocaleString('en-US'); };
  var ICON = { d: '/assets/icons/inv_misc_bone_humanskull_01.webp', z: '/assets/icons/inv_misc_map_01.webp', q: '/assets/ui/hl-quest.png' };
  var TOOLS = null, DUN = null, QUESTS = null, ZONES = null, box = null, inp = null, res = null, sel = 0, last = null, back = null;

  function tools() {
    if (TOOLS) return TOOLS;
    var seen = {};
    TOOLS = Array.prototype.map.call(document.querySelectorAll('.ws-snav a[href]'), function (a) {
      var img = a.querySelector('img, svg'), t = (a.querySelector('span') || a).textContent.trim();
      return { n: t, l: t.toLowerCase(), h: a.getAttribute('href'), ic: img ? img.outerHTML.replace(/ width="\d+" height="\d+"/, '') : '' };
    }).filter(function (x) { if (!x.n || seen[x.h]) return false; seen[x.h] = 1; return true; });
    return TOOLS;
  }
  function load() {
    if (QUESTS) return Promise.resolve();
    var j = function (u) { return fetch(u).then(function (r) { return r.json(); }).catch(function () { return null; }); };
    return Promise.all([j('/data/search.json'), j('/quest/data/index.json')]).then(function (r) {
      DUN = ((r[0] || {}).d || []).map(function (x) { return { n: x[0], l: x[0].toLowerCase(), h: '/dungeons/#' + x[1], lo: x[2], hi: x[3] }; });
      var z = {}, q = (r[1] || {}).q || {}, dn = {};
      QUESTS = Object.keys(q).map(function (k) {
        var v = q[k]; if (v[2]) z[v[2]] = (z[v[2]] || 0) + 1;
        return { n: v[0], l: v[0].toLowerCase(), h: '/quest/' + k + '/' + v[4], lv: +v[1] > 0 ? +v[1] : +(v[5] || 0), w: v[2] || '', f: v[3], id: k };
      });
      DUN.forEach(function (x) { dn[x.n] = 1; });   // (a dungeon is listed as a dungeon, not again as a zone)
      ZONES = Object.keys(z).filter(function (n) { return !dn[n]; }).map(function (n) { return { n: n, l: n.toLowerCase(), h: '/quest/?z=' + encodeURIComponent(n), c: z[n] }; });
    });
  }
  // best first: whole name, starts with, a word starts with, anywhere
  function score(x, t) {
    var i = x.l.indexOf(t); if (i < 0) return -1;
    return (x.l === t ? 0 : i === 0 ? 1 : /[\s:'(-]/.test(x.l[i - 1]) ? 2 : 3);
  }
  function find(list, t, max, tie) {
    if (!list) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) { var s = score(list[i], t); if (s >= 0 || String(list[i].id) === t) out.push([s < 0 ? 0 : s, list[i]]); }
    out.sort(function (a, b) { return a[0] - b[0] || (tie ? tie(a[1], b[1]) : 0) || a[1].n.length - b[1].n.length; });
    return out.slice(0, max).map(function (x) { return x[1]; });
  }
  function myFac() { return window.WSNPC && WSNPC.fac ? WSNPC.fac() : null; }
  function mark(n, t) {
    var i = n.toLowerCase().indexOf(t); if (!t || i < 0) return esc(n);
    return esc(n.slice(0, i)) + '<mark>' + esc(n.slice(i, i + t.length)) + '</mark>' + esc(n.slice(i + t.length));
  }
  function row(x, kind, t, meta) {
    var ic = kind === 't' ? x.ic : '<img src="' + ICON[kind] + '" alt="">';
    return '<a class="ws-sr" href="' + esc(x.h) + '"><span class="ws-sri">' + ic + '</span><b>' + mark(x.n, t) + '</b>' + (meta ? '<i>' + meta + '</i>' : '') + '</a>';
  }
  function draw() {
    var t = inp.value.trim().toLowerCase(), html = '', fac = myFac();
    var group = function (label, rows) { if (rows) html += '<div class="ws-sg" role="presentation">' + label + '</div>' + rows; };
    if (!t) {
      group('Tools', tools().map(function (x) { return row(x, 't', ''); }).join(''));
      res.innerHTML = html; mv(0); return;
    }
    group('Tools', find(tools(), t, 4).map(function (x) { return row(x, 't', t); }).join(''));
    group('Dungeons', find(DUN, t, 4).map(function (x) { return row(x, 'd', t, 'Level ' + x.lo + '–' + x.hi); }).join(''));
    group('Zones', find(ZONES, t, 4, function (a, b) { return b.c - a.c; }).map(function (x) { return row(x, 'z', t, nf(x.c) + ' quests'); }).join(''));
    group('Quests', find(QUESTS, t, 7, function (a, b) { return (fac && a.f && a.f !== fac) - (fac && b.f && b.f !== fac) || a.lv - b.lv; }).map(function (x) {
      return row(x, 'q', t, (x.lv ? 'Level ' + x.lv : '') + (x.w ? ' · ' + esc(x.w) : '') + (x.f ? ' · ' + (x.f === 'A' ? 'Alliance' : 'Horde') : '')); }).join(''));
    if (!QUESTS) html += '<div class="ws-snone">Loading quests…</div>';
    else if (!html) html = '<div class="ws-snone">Nothing by that name. Try part of a word.</div>';
    res.innerHTML = html; mv(0);
  }
  function mv(i) {
    var as = res.querySelectorAll('a'); if (!as.length) { sel = 0; return; }
    sel = (i + as.length) % as.length;
    as.forEach(function (a, j) { a.classList.toggle('on', j === sel); a.setAttribute('aria-selected', String(j === sel)); });
    if (as[sel].scrollIntoView) as[sel].scrollIntoView({ block: 'nearest' });
  }
  function build() {
    box = document.createElement('div');
    box.className = 'ws-search'; box.hidden = true;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Search the site');
    box.innerHTML = '<div class="ws-sbox"><label class="ws-sin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input type="search" placeholder="Search tools, quests, dungeons, zones" autocomplete="off" spellcheck="false" aria-label="Search the site" aria-controls="wsSres"><kbd>Esc</kbd></label>' +
      '<div class="ws-sres" id="wsSres" role="listbox"></div></div>';
    document.body.appendChild(box);
    inp = box.querySelector('input'); res = box.querySelector('.ws-sres');
    inp.addEventListener('input', function () { draw(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mv(sel + (e.key === 'ArrowDown' ? 1 : -1)); }
      else if (e.key === 'Enter') { var a = res.querySelectorAll('a')[sel]; if (a) { e.preventDefault(); a.click(); } }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') e.preventDefault();   // (keep focus in the box)
    });
    res.addEventListener('mousemove', function (e) { var a = e.target.closest('a'); if (!a) return; var as = Array.prototype.indexOf.call(res.querySelectorAll('a'), a); if (as !== sel) mv(as); });
    box.addEventListener('mousedown', function (e) { if (e.target === box) close(); });
    res.addEventListener('click', function (e) {
      var a = e.target.closest('a'); if (!a) return;
      // the Quests list on its own page: a zone link only changes the address, so open it for real
      if (location.pathname === '/quest/' && /^\/quest\/\?/.test(a.getAttribute('href'))) { e.preventDefault(); location.href = a.href; }
      close(true);
    });
  }
  function open(from) {
    if (!box) build();
    if (!box.hidden) { inp.focus(); return; }
    last = from || document.activeElement; back = document.documentElement.style.overflow;
    box.hidden = false; document.documentElement.style.overflow = 'hidden';
    inp.value = ''; draw(); inp.focus();
    load().then(function () { if (!box.hidden) draw(); });
  }
  function close(nav) {
    if (!box || box.hidden) return;
    box.hidden = true; document.documentElement.style.overflow = back || '';
    if (!nav && last && last.focus) last.focus();
  }
  window.WSSEARCH = { open: open, close: close };
})();
