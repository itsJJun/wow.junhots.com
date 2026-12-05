// Rares (5 Dec, idea #14 from the wowf.io study): every rare and rare elite on WoW Forever, zone by zone.
// The zone's own map with a numbered pin per rare (the same number as the list); pick one to see every spot it can be at
// and its own loot. The real ground fades in as you zoom, like the Gathering map. Data: /rares/data/rares.json (scripts/rares.py).
(function () {
  'use strict';
  var root = document.getElementById('rr'); if (!root) return;
  var MP = '/level-route/data/maps/', ICON = 'https://wow.zamimg.com/images/wow/icons/medium/', TS = 533.3333333, AR = 2 / 3;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var f2 = function (v) { return (+v).toFixed(2); };
  var cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  function ic(name, cls, q) { return '<img class="' + (cls || 'rr-ic') + (q != null ? ' q' + q : '') + '" src="' + ICON + esc(name || 'inv_misc_questionmark') + '.jpg" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">'; }
  var CONT = ['Kalimdor', 'Eastern Kingdoms', 'New lands'];

  var D = null, MINI = null, BYZ = {}, NUM = {};
  var P = new URLSearchParams(location.search);
  var S = { z: P.get('z') || '', r: +P.get('r') || 0, f: ({ elite: 1, new: 1 })[P.get('f')] ? P.get('f') : '', q: P.get('q') || '', hov: 0 };
  var V = { s: 1, cx: 50, cy: 50 * AR };

  var lv = function (r) { return r[2] === r[3] ? 'Level ' + r[2] : 'Level ' + r[2] + '–' + r[3]; };
  var kind = function (r) { return r[4] === 2 ? 'Rare elite' : 'Rare'; };
  var hasMap = function (z) { return D.z[z] && D.z[z][4]; };
  function pass(r) { return !S.f || (S.f === 'elite' ? r[4] === 2 : r[5] === 1); }
  function spots(r) { var o = []; for (var k = 0; k + 1 < r[7].length; k += 2) o.push([r[7][k], r[7][k + 1]]); return o; }
  function pinAt(r) {   // the spot nearest the middle of all its spots (always a real spot)
    var s = spots(r), mx = 0, my = 0; s.forEach(function (p) { mx += p[0]; my += p[1]; }); mx /= s.length; my /= s.length;
    var best = s[0], bd = 1e9; s.forEach(function (p) { var d = (p[0] - mx) * (p[0] - mx) + (p[1] - my) * (p[1] - my); if (d < bd) { bd = d; best = p; } });
    return best;
  }
  function where(r) { var n = r[7].length / 2; return n === 1 ? 'Always at this spot' : 'Can be at any of ' + n + ' spots'; }
  function loot(r, big) {
    if (!r[8].length) return big ? '<p class="rr-none">No loot of its own: the usual drops for its level.</p>' : '';
    return big ? '<ul class="rr-loot">' + r[8].map(function (i) {
      var it = D.i[i]; return '<li><a class="rr-la" href="/item/' + i + '/' + esc(it[3]) + '">' + ic(it[2], 'rr-lic', it[1]) + '<span class="q' + it[1] + 't">' + esc(it[0]) + '</span></a></li>';
    }).join('') + '</ul>'
      : '<span class="rr-lsm">' + r[8].slice(0, 3).map(function (i) { var it = D.i[i]; return ic(it[2], 'rr-sic', it[1]); }).join('') +
        '<span class="q' + D.i[r[8][0]][1] + 't">' + esc(D.i[r[8][0]][0]) + '</span>' + (r[8].length > 1 ? '<em>+' + (r[8].length - 1) + '</em>' : '') + '</span>';
  }

  // ---------------------------------------------------------------- draw
  function save() {
    var q = new URLSearchParams(); q.set('z', S.z); if (S.r) q.set('r', S.r); if (S.f) q.set('f', S.f); if (S.q) q.set('q', S.q);
    history.replaceState(null, '', location.pathname + '?' + q);
  }
  function row(r, withZone) {
    var on = r[0] === S.r;
    return '<li class="rr-r' + (on ? ' on' : '') + (r[4] === 2 ? ' el' : '') + '" data-id="' + r[0] + '">' +
      '<button type="button" class="rr-rb" aria-expanded="' + on + '"><span class="rr-no">' + (withZone ? '' : NUM[r[0]]) + '</span>' +
      '<span class="rr-tx"><b>' + esc(r[1]) + '</b><small>' + lv(r) + ' · <span class="rr-k">' + kind(r) + '</span>' + (r[5] ? ' <span class="rr-new">New</span>' : '') +
      (withZone ? ' · ' + esc(D.z[r[6]][0]) : '') + '</small>' + (on ? '' : loot(r)) + '</span></button>' +
      (on ? '<div class="rr-more"><p class="rr-where">' + where(r) + '</p>' + loot(r, true) + '</div>' : '') + '</li>';
  }
  function render() {
    if (!D.z[S.z]) S.z = (D.r.filter(function (r) { return r[0] === S.r; })[0] || [])[6] || '1413';
    var z = D.z[S.z], all = BYZ[S.z] || [], list = all.filter(pass);
    if (S.r && !all.some(function (r) { return r[0] === S.r; })) S.r = 0;
    var q = S.q.trim().toLowerCase(), found = null;
    if (q) found = D.r.filter(function (r) { return pass(r) && (r[1].toLowerCase().indexOf(q) >= 0 || r[8].some(function (i) { return D.i[i][0].toLowerCase().indexOf(q) >= 0; })); });
    var opts = [0, 1, 2].map(function (c) {
      var zs = Object.keys(D.z).filter(function (k) { return D.z[k][1] === c; }).sort(function (a, b) { return D.z[a][2] - D.z[b][2] || D.z[a][0].localeCompare(D.z[b][0]); });
      return zs.length ? '<optgroup label="' + CONT[c] + '">' + zs.map(function (k) {
        var n = (BYZ[k] || []).length;
        return '<option value="' + k + '"' + (k === S.z ? ' selected' : '') + '>' + esc(D.z[k][0]) + ' · ' + D.z[k][2] + '–' + D.z[k][3] + ' · ' + n + (n === 1 ? ' rare' : ' rares') + '</option>';
      }).join('') + '</optgroup>' : '';
    }).join('');
    var nNew = D.r.filter(function (r) { return r[5]; }).length;
    root.innerHTML =
      '<div class="rr-head"><span class="rr-crest"><img src="/assets/icons/ability_hunter_snipershot.webp" alt="" width="30" height="30"></span><div><h1>Rares</h1>' +
      '<p class="rr-meta">' + D.r.length + ' rare monsters, ' + nNew + ' of them new in WoW Forever: where each one can be, and what it drops</p></div>' +
      '<div class="rr-seg" role="group" aria-label="Show">' + [['', 'All'], ['elite', 'Rare elite'], ['new', 'New in Forever']].map(function (t) {
        return '<button type="button" aria-pressed="' + (S.f === t[0]) + '" data-f="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="rr-body"><aside class="rr-side">' +
      '<label class="rr-zsel"><span>Zone</span><select aria-label="Zone">' + opts + '</select></label>' +
      '<input class="rr-q" type="search" placeholder="Find a rare or its loot, any zone" aria-label="Find a rare or its loot" value="' + esc(S.q) + '">' +
      (found ? '<p class="rr-cap">' + (found.length ? found.length + ' found' : 'Nothing found') + '</p><ul class="rr-list">' + found.slice(0, 60).map(function (r) { return row(r, true); }).join('') + '</ul>'
        : '<ul class="rr-list">' + (list.length ? list.map(function (r) { return row(r); }).join('') : '<li class="rr-empty">None here' + (S.f ? ' with this filter' : '') + '.</li>') + '</ul>') +
      '</aside><div class="rr-main"><div class="rr-zl"><b>' + esc(z[0]) + '</b><span>' + list.length + (list.length === 1 ? ' rare' : ' rares') + ' · levels ' + z[2] + '–' + z[3] + '</span></div>' +
      '<figure class="rr-map' + (hasMap(S.z) ? '' : ' grid') + '" tabindex="0" aria-label="Map of ' + esc(z[0]) + '"><div class="rr-mv"></div>' +
        '<div class="rr-zbtn"><button type="button" data-zoom="1" aria-label="Zoom in">+</button><button type="button" data-zoom="-1" aria-label="Zoom out">&minus;</button></div>' +
        (hasMap(S.z) ? '' : '<p class="rr-nomap">No map of ' + esc(z[0]) + ' in the game files yet: spots by their map position</p>') +
        '<div class="rr-tip" role="tooltip" hidden></div><p class="rr-hint">' + (S.r ? 'Every spot it can be at · ' : 'Pick a rare to see its spots · ') + 'scroll to zoom</p></figure>' +
      '</div></div>';
    draw(); save();
  }
  function view() {
    var W = 100 / V.s, H = W * AR;
    V.cx = cl(V.cx, W / 2, 100 - W / 2); V.cy = cl(V.cy, H / 2, 100 * AR - H / 2);
    return [V.cx - W / 2, V.cy - H / 2, W, H];
  }
  function draw() {
    var mv = root.querySelector('.rr-mv'); if (!mv) return;
    var vb = view(), b = MINI && MINI.um[S.z], h = '';
    if (hasMap(S.z)) h = '<image href="' + MP + S.z + '.webp" x="0" y="0" width="100" height="' + f2(100 * AR) + '" preserveAspectRatio="none"/>';
    else {   // no map yet: a faint grid every 10 map units, so the spots still sit where the game puts them
      for (var gl = 10; gl < 100; gl += 10) h += '<line x1="' + gl + '" y1="0" x2="' + gl + '" y2="' + f2(100 * AR) + '"/><line x1="0" y1="' + f2(gl * AR) + '" x2="100" y2="' + f2(gl * AR) + '"/>';
      h = '<g class="rr-gl" stroke-width="' + f2(vb[2] / 900) + '">' + h + '</g>';
    }
    var fade = cl((V.s - 1.6) / 1.2, 0, 1);   // the real ground fades in from zoom 1.6x to 2.8x
    if (fade > 0 && hasMap(S.z) && b && MINI.t[b[0]]) {
      var m = b[0], X0 = b[1], Y0 = b[2], X1 = b[3], Y1 = b[4], tw = TS / (Y1 - Y0) * 100, th = TS / (X1 - X0) * 100 * AR;
      var wy = function (sx) { return Y1 - sx / 100 * (Y1 - Y0); }, wx = function (sy) { return X1 - sy / (100 * AR) * (X1 - X0); };
      var c0 = Math.floor(32 - wy(vb[0]) / TS), c1 = Math.floor(32 - wy(vb[0] + vb[2]) / TS), r0 = Math.floor(32 - wx(vb[1]) / TS), r1 = Math.floor(32 - wx(vb[1] + vb[3]) / TS), g = '';
      for (var rr = r0; rr <= r1; rr++) for (var cc = c0; cc <= c1; cc++) {
        if (!MINI.t[m].has(rr + '_' + cc)) continue;
        g += '<image href="' + MP + 't/' + m + '_' + rr + '_' + cc + '.webp" x="' + f2((Y1 - (32 - cc) * TS) / (Y1 - Y0) * 100) + '" y="' + f2((X1 - (32 - rr) * TS) / (X1 - X0) * 100 * AR) +
          '" width="' + f2(tw + 0.03) + '" height="' + f2(th + 0.03) + '" preserveAspectRatio="none"/>';
      }
      h += '<g class="rr-ter" style="opacity:' + f2(fade) + '">' + g + '</g>';
    }
    var w = mv.clientWidth || 800, px = vb[2] / w, list = (BYZ[S.z] || []).filter(pass), focus = S.hov || S.r;
    // every spot of the picked (or hovered) rare: soft rings, so its numbered pin stays the thing to read
    list.forEach(function (r) {
      if (r[0] !== focus) return;
      var g = '';
      var sl = spots(r), sr = (sl.length > 12 ? 3.6 : 5) * px;
      sl.forEach(function (p) { g += '<circle cx="' + f2(p[0]) + '" cy="' + f2(p[1] * AR) + '" r="' + f2(sr) + '" stroke-width="' + f2(1.4 * px) + '"/>'; });
      h += '<g class="rr-sp' + (r[4] === 2 ? ' el' : '') + (focus !== lastFocus ? ' rr-fade' : '') + '">' + g + '</g>';   // fades in once, not on every zoom
    });
    var R = (w < 600 ? 9 : 11) * px, g = '', lines = '', put = [];
    // place pins in list order; one that would cover another moves to the nearest free place around its spot
    var at = {};
    list.forEach(function (r) {
      var p = pinAt(r), x = p[0], y = p[1] * AR, best = [x, y];
      var free = function (q) { return put.every(function (o) { return (o[0] - q[0]) * (o[0] - q[0]) + (o[1] - q[1]) * (o[1] - q[1]) >= 3.6 * R * R; }); };
      if (!free(best)) {
        search: for (var ring = 1; ring <= 4; ring++) for (var k = 0; k < 12; k++) {
          var a = k / 12 * 2 * Math.PI - Math.PI / 2, q = [x + Math.cos(a) * ring * 2 * R, y + Math.sin(a) * ring * 2 * R];
          if (free(q)) { best = q; break search; }
        }
      }
      put.push(best); at[r[0]] = [x, y, best[0], best[1]];
    });
    list.slice().sort(function (a, b) { return (a[0] === focus) - (b[0] === focus); }).forEach(function (r) {   // the picked pin last, so it sits on top
      var c = at[r[0]], dim = focus && r[0] !== focus ? ' dim' : '', on = r[0] === focus ? ' on' : '';
      if (c[0] !== c[2] || c[1] !== c[3]) lines += '<g class="rr-lead' + dim + '"><line x1="' + f2(c[0]) + '" y1="' + f2(c[1]) + '" x2="' + f2(c[2]) + '" y2="' + f2(c[3]) + '" stroke-width="' + f2(1.5 * px) + '"/><circle cx="' + f2(c[0]) + '" cy="' + f2(c[1]) + '" r="' + f2(2.5 * px) + '"/></g>';
      g += '<g class="rr-pin' + (r[4] === 2 ? ' el' : '') + (r[5] ? ' nw' : '') + dim + on + '" data-id="' + r[0] + '" transform="translate(' + f2(c[2]) + ' ' + f2(c[3]) + ')">' +
        '<circle r="' + f2(R) + '" stroke-width="' + f2(2 * px) + '"/><text y="' + f2(R * .36) + '" font-size="' + f2(R * (NUM[r[0]] > 9 ? .95 : 1.1)) + '">' + NUM[r[0]] + '</text></g>';
    });
    h += lines; lastFocus = focus;
    h += '<g class="rr-pins' + (fade > .3 ? ' rr-zin' : '') + '">' + g + '</g>';
    mv.innerHTML = '<svg viewBox="' + vb.map(f2).join(' ') + '" preserveAspectRatio="xMidYMid slice">' + h + '</svg>';
    root.querySelectorAll('.rr-zbtn button').forEach(function (bt) { bt.disabled = +bt.dataset.zoom > 0 ? V.s >= 8 : V.s <= 1; });
  }
  var lastFocus = 0;
  function zoom(f, fx, fy) {
    var vb = view(), s2 = cl(V.s * f, 1, 8); if (s2 === V.s) return;
    fx = fx == null ? .5 : fx; fy = fy == null ? .5 : fy;
    var ax = vb[0] + fx * vb[2], ay = vb[1] + fy * vb[3];
    V.s = s2; var W = 100 / s2, H = W * AR;
    V.cx = ax - (fx - .5) * W; V.cy = ay - (fy - .5) * H; draw();
  }
  function fit(r) {   // zoom so all its spots fill the map (at most 3x, so you still see where in the zone it is)
    var sl = spots(r), x0 = 100, x1 = 0, y0 = 100, y1 = 0;
    sl.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1] * AR); y1 = Math.max(y1, p[1] * AR); });
    var s = Math.min(3, 100 / (x1 - x0 + 24), 100 * AR / (y1 - y0 + 16));
    V = { s: Math.max(1, s), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  function pick(id, fromMap) {
    S.r = S.r === id && !fromMap ? 0 : id;
    var r = D.r.filter(function (x) { return x[0] === id; })[0];
    if (r && r[6] !== S.z) { S.z = r[6]; V = { s: 1, cx: 50, cy: 50 * AR }; }
    if (r && S.q) S.q = '';
    if (r && S.r) fit(r);
    render();
    var li = root.querySelector('.rr-r.on'); if (li && fromMap) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------------------------------------------------------------- input
  root.addEventListener('change', function (e) {
    if (e.target.matches('.rr-zsel select')) { S.z = e.target.value; S.r = 0; V = { s: 1, cx: 50, cy: 50 * AR }; render(); }
  });
  root.addEventListener('input', function (e) {
    if (!e.target.matches('.rr-q')) return;
    S.q = e.target.value; var pos = e.target.selectionStart; render();
    var inp = root.querySelector('.rr-q'); inp.focus(); inp.setSelectionRange(pos, pos);
  });
  root.addEventListener('click', function (e) {
    if (drag && drag.moved) return;
    var t = e.target.closest('[data-f],[data-zoom],.rr-rb,.rr-pin'); if (!t) return;
    if (t.dataset.f != null) { S.f = t.dataset.f; render(); return; }
    if (t.dataset.zoom) { zoom(+t.dataset.zoom > 0 ? 1.6 : 1 / 1.6); return; }
    if (t.classList.contains('rr-pin')) { pick(+t.dataset.id, true); return; }
    pick(+t.closest('.rr-r').dataset.id);
  });
  root.addEventListener('mouseover', function (e) {
    var r = e.target.closest('.rr-r'), id = r ? +r.dataset.id : 0;
    if (id && !(BYZ[S.z] || []).some(function (x) { return x[0] === id; })) id = 0;
    if (id !== S.hov) { S.hov = id; draw(); }
  });
  root.addEventListener('mouseleave', function () { if (S.hov) { S.hov = 0; draw(); } });
  root.addEventListener('wheel', function (e) {
    var m = e.target.closest('.rr-map'); if (!m) return;
    e.preventDefault(); var bx = m.getBoundingClientRect();
    zoom(e.deltaY < 0 ? 1.25 : 1 / 1.25, (e.clientX - bx.left) / bx.width, (e.clientY - bx.top) / bx.height);
  }, { passive: false });
  root.addEventListener('dblclick', function (e) {
    var m = e.target.closest('.rr-map'); if (!m) return; var bx = m.getBoundingClientRect();
    zoom(2, (e.clientX - bx.left) / bx.width, (e.clientY - bx.top) / bx.height);
  });
  var drag = null;
  root.addEventListener('pointerdown', function (e) {
    var m = e.target.closest('.rr-map'); if (!m || e.target.closest('button')) return;
    drag = { x: e.clientX, y: e.clientY, cx: V.cx, cy: V.cy, w: m.getBoundingClientRect().width, moved: false };
  });
  root.addEventListener('pointermove', function (e) {
    var m = e.target.closest('.rr-map');
    if (drag && (e.buttons & 1)) {
      var k = 100 / V.s / drag.w, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      if (drag.moved) { V.cx = drag.cx - dx * k; V.cy = drag.cy - dy * k; draw(); }
      return;
    }
    var c = e.target.closest('.rr-pin'), tp = root.querySelector('.rr-tip'); if (!tp) return;
    if (!c || !m) { tp.hidden = true; return; }
    var r = D.r.filter(function (x) { return x[0] === +c.dataset.id; })[0], bx = m.getBoundingClientRect();
    tp.innerHTML = '<b>' + esc(r[1]) + '</b><em>' + lv(r) + ' · ' + kind(r) + (r[5] ? ' · New in Forever' : '') + '</em><small>' + where(r) +
      (r[8].length ? ' · drops ' + esc(D.i[r[8][0]][0]) + (r[8].length > 1 ? ' and ' + (r[8].length - 1) + ' more' : '') : '') + '</small>';
    tp.hidden = false;
    var tw = tp.offsetWidth, th = tp.offsetHeight, mx = e.clientX - bx.left, my = e.clientY - bx.top;
    tp.style.left = (mx + 16 + tw > bx.width - 6 ? mx - 16 - tw : mx + 16) + 'px';
    tp.style.top = cl(my - th / 2, 6, bx.height - th - 6) + 'px';
  });
  addEventListener('pointerup', function () { setTimeout(function () { drag = null; }, 0); });
  root.addEventListener('keydown', function (e) {
    if (!e.target.closest('.rr-map')) return;
    var st = 8 / V.s, k = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (k) { V.cx += k[0]; V.cy += k[1]; draw(); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') zoom(1.6); else if (e.key === '-') zoom(1 / 1.6);
  });
  addEventListener('resize', function () { draw(); });

  Promise.all([fetch('/rares/data/rares.json').then(function (r) { return r.json(); }), fetch(MP + 'mini.json').then(function (r) { return r.json(); })]).then(function (r) {
    D = r[0]; MINI = r[1];
    for (var k in MINI.t) MINI.t[k] = new Set(MINI.t[k]);
    D.r.forEach(function (x) { x[6] = String(x[6]); (BYZ[x[6]] = BYZ[x[6]] || []).push(x); });
    for (var z in BYZ) BYZ[z].forEach(function (x, i) { NUM[x[0]] = i + 1; });
    var r0 = D.r.filter(function (x) { return x[0] === S.r; })[0]; if (r0) { S.z = r0[6]; fit(r0); }
    render();
  }).catch(function () { root.innerHTML = '<p class="rr-meta">The rares did not load. Try again in a moment.</p>'; });
})();
