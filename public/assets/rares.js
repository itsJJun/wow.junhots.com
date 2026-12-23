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
  var CONT = ['Eastern Kingdoms', 'Kalimdor', 'New lands'];   // the game's continent order in the zone data (0 Eastern Kingdoms, 1 Kalimdor)

  var D = null, MINI = null, BYZ = {}, NUM = {};
  var P = new URLSearchParams(location.search);
  var S = { z: P.get('z') || '', r: +P.get('r') || 0, f: ({ elite: 1, new: 1 })[P.get('f')] ? P.get('f') : '', q: P.get('q') || '', hov: 0 };
  var V = { s: 1, cx: 50, cy: 50 * AR };
  var who = window.WFCHAR ? WFCHAR.get() : {}, ME = +who.level || 0;   // your level: the game file wins over My character
  // the game's grey level: a monster at or below it gives you no XP
  var grey = function (L) { return L <= 5 ? 0 : L < 40 ? L - Math.floor(L / 10) - 5 : L < 60 ? L - Math.floor(L / 5) - 1 : L - 9; };
  var low = function (r) { return ME > 0 && r[3] <= grey(ME); };

  var lv = function (r) { return r[2] === r[3] ? 'Level ' + r[2] : 'Level ' + r[2] + '–' + r[3]; };
  // the level in the game's colour for you (16 Dec): by its top level, the same one the faded rows go by
  var lvc = function (r) { return window.WSLV && ME ? WSLV.span(r[3], lv(r), ME) : lv(r); };
  // no zone in the link: the one with the most rares for your level (it was always the Barrens, so at 40 every row was a faded one)
  // the other side's own lands are never the pick (23 Dec: a level 11 Night Elf opened on Tirisfal Glades)
  var AUTO = false, LANDS = { A: [1429, 1426, 1438, 1439, 1436, 1432], H: [1411, 1412, 1420, 1421, 1413] };
  function myZone() {
    var me = window.wsRace && wsRace(), off = me ? LANDS[me.fac === 'A' ? 'H' : 'A'] : [];
    var c = [], home = me ? [2, 6, 8, 4].indexOf(me.id) >= 0 ? 1 : [1, 3, 5, 7].indexOf(me.id) >= 0 ? 0 : -1 : -1; if (!ME) return '1413';
    for (var z in BYZ) {
      if (!hasMap(z) || off.indexOf(+z) >= 0) continue;
      var k = BYZ[z].filter(function (r) { return r[3] > grey(ME) && r[2] <= ME + 2; }).length, d = D.z[z];
      if (k) c.push([z, k + (d[1] === home ? 2 : 0), d[2] <= ME && ME <= d[3] && k > 1, ME < 13 && d[1] === home]);
    }
    // below 13 you stay on your race's own continent; a zone your level is in comes before one you have outgrown (once two of its rares are near your level); then the most rares, about equal: your own continent
    c.sort(function (a, b) { return b[3] - a[3] || b[2] - a[2] || b[1] - a[1] || (b[0] === '1413') - (a[0] === '1413'); });
    return c.length ? c[0][0] : me ? String({ 1: 1429, 3: 1426, 4: 1438, 5: 1420, 6: 1412, 7: 1426 }[me.id] || (me.fac === 'A' ? 1429 : 1411)) : '1413';   // (too low for any rare: where you start)
  }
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
  // by a dungeon's door: say which, with its icon, and link its Dungeons page
  function door(r, plain) {
    var d = r[9] && D.d[r[9]]; if (!d) return '';
    return plain ? 'By the ' + esc(d[0]) + ' entrance' : '<a class="rr-dg" href="/dungeons/#' + esc(r[9]) + '">' + ic(d[1], 'rr-dic') + 'By the ' + esc(d[0]) + ' entrance</a>';
  }
  function loot(r, big) {
    if (!r[8].length) return big ? '<p class="rr-none">No loot of its own: the usual drops for its level.</p>' : '';
    return big ? '<ul class="rr-loot">' + r[8].map(function (i) {
      var it = D.i[i], u = UPS[i];
      return '<li><a class="rr-la" href="/item/' + i + '/' + esc(it[3]) + '">' + ic(it[2], 'rr-lic', it[1]) + '<span class="q' + it[1] + 't">' + esc(it[0]) + '</span>' +
        (u && u.own ? '<em class="rr-up" title="An upgrade you already have: ' + esc(u.where) + '">▲ ' + esc(u.own) + (u.lv ? ' at level ' + u.lv : '') + '</em>'
          : u ? '<em class="rr-up" title="' + (u.wi ? 'With your ' + esc(u.wi) + ': how much better the two are than the two-hander you hold' : u.emp ? 'You wear nothing in this slot now' : 'How much better it is than what you wear in that slot (the same number as Gear upgrades)') + '">▲ ' + u.t + (u.lv ? ' at level ' + u.lv : '') + '</em>' : '') + '</a></li>';
    }).join('') + '</ul>'
      : '<span class="rr-lsm">' + r[8].slice(0, 3).map(function (i) { var it = D.i[i]; return ic(it[2], 'rr-sic', it[1]); }).join('') +
        '<span class="rr-ln"><span class="q' + D.i[r[8][0]][1] + 't">' + esc(D.i[r[8][0]][0]) + '</span>' + (r[8].length > 1 ? ' <em>and ' + (r[8].length - 1) + ' more</em>' : '') + '</span>' +
        (r[8].some(function (i) { return UPS[i] && !UPS[i].own && !UPS[i].emp; }) ? '<b class="rr-upm" title="Drops an upgrade for you">▲ upgrade</b>'
          : r[8].some(function (i) { return UPS[i] && !UPS[i].own; }) ? '<b class="rr-upm" title="Drops something for a slot you have empty">▲ empty slot</b>' : '') + '</span>';
  }

  // ---------------------------------------------------------------- draw
  function save() {
    var q = new URLSearchParams(); q.set('z', S.z); if (S.r) q.set('r', S.r); if (S.f) q.set('f', S.f); if (S.q) q.set('q', S.q);
    history.replaceState(null, '', location.pathname + '?' + q);
  }
  function row(r, withZone) {
    var on = r[0] === S.r;
    return '<li class="rr-r' + (on ? ' on' : '') + (r[4] === 2 ? ' el' : '') + (low(r) ? ' lo" title="Gray to you: no XP at level ' + ME : '') + '" data-id="' + r[0] + '">' +
      '<button type="button" class="rr-rb" aria-expanded="' + on + '"><span class="rr-no">' + (withZone ? '' : NUM[r[0]]) + '</span>' +
      '<span class="rr-tx"><b>' + esc(r[1]) + '</b><small>' + lvc(r) + ' · <span class="rr-k">' + kind(r) + '</span>' + (r[5] ? ' <span class="rr-new">New</span>' : '') +
      (withZone ? ' · ' + esc(D.z[r[6]][0]) : '') + '</small>' + (on ? '' : loot(r)) + '</span></button>' +
      (on ? '<div class="rr-more"><p class="rr-where">' + where(r) + '</p>' + door(r) + loot(r, true) + '</div>' : '') + '</li>';
  }
  function render() {
    if (!D.z[S.z]) { S.z = (D.r.filter(function (r) { return r[0] === S.r; })[0] || [])[6]; if (!S.z) { S.z = myZone(); AUTO = true; } }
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
      '<header class="ws-ph"><span class="ws-crest" aria-hidden="true"><img src="/assets/icons/ability_hunter_snipershot.webp" alt="" width="30" height="30"></span><div><h1>Rares</h1>' +
      '<p class="ws-pl">' + D.r.length + ' rare monsters, ' + nNew + ' new in WoW Forever: where each one can be and what it drops</p></div></header>' +
      '<div class="ws-prow"><div class="rr-seg" role="group" aria-label="Show">' + [['', 'All'], ['elite', 'Rare elite'], ['new', 'New in Forever']].map(function (t) {
        return '<button type="button" aria-pressed="' + (S.f === t[0]) + '" data-f="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="rr-body"><aside class="rr-side">' +
      '<label class="rr-zsel"><span>Zone</span><select aria-label="Zone">' + opts + '</select></label>' +
      '<input class="rr-q" type="search" placeholder="Find a rare or its loot, any zone" aria-label="Find a rare or its loot" value="' + esc(S.q) + '">' +
      (found ? '<p class="rr-cap">' + (found.length ? found.length + ' found' : 'No rare or loot named like “' + esc(S.q.trim()) + '”.') + '</p><ul class="rr-list">' + found.slice(0, 60).map(function (r) { return row(r, true); }).join('') + '</ul>'
        : '<ul class="rr-list">' + (list.length ? list.map(function (r) { return row(r); }).join('') : '<li class="rr-empty">None here' + (S.f ? ' with this filter' : '') + '.</li>') + '</ul>') +
      '</aside><div class="rr-main"><div class="rr-zl"><b>' + esc(z[0]) + '</b><span>' + list.length + (list.length === 1 ? ' rare' : ' rares') + ' · levels ' + z[2] + '–' + z[3] + '</span></div>' +
      '<figure class="rr-map' + (hasMap(S.z) ? '' : ' grid') + '" tabindex="0" aria-label="Map of ' + esc(z[0]) + '"><div class="rr-mv"></div>' +
        '<div class="rr-zbtn"><button type="button" data-zoom="1" aria-label="Zoom in">+</button><button type="button" data-zoom="-1" aria-label="Zoom out">&minus;</button></div>' +
        (hasMap(S.z) ? '' : '<p class="rr-nomap">No map of ' + esc(z[0]) + ' in the game files yet: spots by their map position</p>') +
        '<div class="rr-tip" role="tooltip" hidden></div><p class="rr-hint">' + (S.r ? 'Every spot it can be at · ' : 'Pick a rare to see its spots · ') + 'scroll to zoom</p></figure>' +
      '<p class="rr-key"><span><i class="rr-kp"></i>Rare</span><span><i class="rr-kp el"></i>Rare elite</span><span><i class="rr-kc">3 rares</i>Close together: ' + (matchMedia('(hover: none)').matches ? 'tap' : 'click') + ' to zoom in</span>' +
        (list.some(low) ? '<span><i class="rr-kp lo"></i>Faded: no XP for you at level ' + ME + '</span>' : '') + '</p>' +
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
    var R = (w < 600 ? 9 : 11) * px, g = '', lines = '', put = [], items = [], anc = {}, used = {};
    list.forEach(function (r) { var p = pinAt(r); anc[r[0]] = [p[0], p[1] * AR]; });
    // 3 or more pins this close become one bubble with a count (click it to zoom in); the picked rare always keeps its own pin
    var CR = 2.6 * R, near = function (a, b) { return (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) < CR * CR; };
    list.slice().sort(function (a, b) { return (b[0] === S.r) - (a[0] === S.r); }).forEach(function (r) {   // the picked rare first: it keeps its true spot
      if (used[r[0]]) return; used[r[0]] = 1;
      var mem = [r];
      if (r[0] !== S.r && V.s < 8) list.forEach(function (o) { if (!used[o[0]] && o[0] !== S.r && near(anc[r[0]], anc[o[0]])) mem.push(o); });
      if (mem.length < 3) { items.push({ r: r, x: anc[r[0]][0], y: anc[r[0]][1] }); return; }
      var cx = 0, cy = 0; mem.forEach(function (o) { used[o[0]] = 1; cx += anc[o[0]][0]; cy += anc[o[0]][1]; });
      items.push({ m: mem, x: cx / mem.length, y: cy / mem.length });
    });
    // one that would cover another moves to the nearest free place around its spot, with a thin line back to it
    var pw = function (it) { return it.m ? R * (1.25 + .5 * (String(it.m.length).length + 6) * .56 * .9) : R; };   // half the width of a pin or a pill
    items.forEach(function (it) {
      var x = it.x, y = it.y, best = [x, y], hw = pw(it);
      var free = function (q) { return put.every(function (o) { return Math.abs(o[0] - q[0]) >= .95 * (o[2] + hw) || Math.abs(o[1] - q[1]) >= 1.9 * R; }); };
      if (!free(best)) {
        search: for (var ring = 1; ring <= 4; ring++) for (var k = 0; k < 12; k++) {
          var a = k / 12 * 2 * Math.PI - Math.PI / 2, q = [x + Math.cos(a) * ring * 2 * R, y + Math.sin(a) * ring * 2 * R];
          if (free(q)) { best = q; break search; }
        }
      }
      put.push([best[0], best[1], hw]); it.c = [x, y, best[0], best[1]];
    });
    var has = function (it, id) { return it.r ? it.r[0] === id : it.m.some(function (o) { return o[0] === id; }); };
    items.sort(function (a, b) { return has(a, focus) - has(b, focus); }).forEach(function (it) {   // the picked pin last, so it sits on top
      var c = it.c, inF = focus && has(it, focus), dim = focus && !inF ? ' dim' : '', on = inF ? ' on' : '';
      if (c[0] !== c[2] || c[1] !== c[3]) lines += '<g class="rr-lead' + dim + '"><line x1="' + f2(c[0]) + '" y1="' + f2(c[1]) + '" x2="' + f2(c[2]) + '" y2="' + f2(c[3]) + '" stroke-width="' + f2(1.5 * px) + '"/><circle cx="' + f2(c[0]) + '" cy="' + f2(c[1]) + '" r="' + f2(2.5 * px) + '"/></g>';
      if (it.m) {
        var hw = pw(it), ids = it.m.map(function (o) { return o[0]; });
        g += '<g class="rr-cl' + dim + on + (it.m.every(low) ? ' lo' : '') + '" data-ids="' + ids.join(',') + '" transform="translate(' + f2(c[2]) + ' ' + f2(c[3]) + ')">' +
          '<rect x="' + f2(-hw) + '" y="' + f2(-R) + '" width="' + f2(2 * hw) + '" height="' + f2(2 * R) + '" rx="' + f2(R) + '" stroke-width="' + f2(2 * px) + '"/>' +
          '<text y="' + f2(R * .34) + '" font-size="' + f2(R * .9) + '">' + it.m.length + ' rares</text></g>';
        return;
      }
      var r = it.r;
      g += '<g class="rr-pin' + (r[4] === 2 ? ' el' : '') + (r[5] ? ' nw' : '') + (low(r) ? ' lo' : '') + dim + on + '" data-id="' + r[0] + '" transform="translate(' + f2(c[2]) + ' ' + f2(c[3]) + ')">' +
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
  function open(cg) {
    var ids = cg.dataset.ids.split(',').map(Number), pts = ids.map(function (id) { var p = pinAt(D.r.filter(function (x) { return x[0] === id; })[0]); return [p[0], p[1] * AR]; }), d = 1e9;
    for (var a = 0; a < pts.length; a++) for (var b = a + 1; b < pts.length; b++) d = Math.min(d, Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]));
    var w = root.querySelector('.rr-mv').clientWidth || 800, Rm = (w < 600 ? 9 : 11) * 100 / w;   // a pin's size in map units at 1x
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var all = Math.min(100 / (x1 - x0 + 8 * Rm), 100 * AR / (y1 - y0 + 6 * Rm)), apart = d > 0 ? 2.6 * Rm / d * 1.15 : 8;
    V = { s: cl(Math.max(V.s * 1.4, Math.min(all, apart)), 1, 8), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; draw();
    var tp = root.querySelector('.rr-tip'); if (tp) tp.hidden = true;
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
    if (e.target.matches('.rr-zsel select')) { AUTO = false; S.z = e.target.value; S.r = 0; V = { s: 1, cx: 50, cy: 50 * AR }; render(); }
  });
  root.addEventListener('input', function (e) {
    if (!e.target.matches('.rr-q')) return;
    S.q = e.target.value; var pos = e.target.selectionStart; render();
    var inp = root.querySelector('.rr-q'); inp.focus(); inp.setSelectionRange(pos, pos);
  });
  root.addEventListener('click', function (e) {
    if (drag && drag.moved) return;
    var t = e.target.closest('[data-f],[data-zoom],.rr-rb,.rr-pin,.rr-cl'); if (!t) return;
    if (t.classList.contains('rr-cl')) { open(t); return; }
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
    var c = e.target.closest('.rr-pin,.rr-cl'), tp = root.querySelector('.rr-tip'); if (!tp) return;
    if (!c || !m) { tp.hidden = true; return; }
    var bx = m.getBoundingClientRect(), byId = function (id) { return D.r.filter(function (x) { return x[0] === id; })[0]; };
    if (c.dataset.ids) {
      tp.innerHTML = '<b>' + c.dataset.ids.split(',').length + ' rares close together</b><ul class="rr-tl">' + c.dataset.ids.split(',').map(function (id) { var r = byId(+id);
        return '<li class="' + (r[4] === 2 ? 'el' : '') + '"><i>' + NUM[r[0]] + '</i>' + esc(r[1]) + ' <small>' + lv(r).replace('Level ', '') + '</small></li>'; }).join('') + '</ul><small>Click to zoom in</small>';
    } else {
      var r = byId(+c.dataset.id);
      tp.innerHTML = '<b>' + esc(r[1]) + '</b><em>' + lvc(r) + ' · ' + kind(r) + (r[5] ? ' · New in Forever' : '') + '</em>' + (r[9] ? '<small>' + door(r, 1) + '</small>' : '') + '<small>' + where(r) +
        (r[8].length ? ' · drops ' + esc(D.i[r[8][0]][0]) + (r[8].length > 1 ? ' and ' + (r[8].length - 1) + ' more' : '') : '') + '</small>' +
        (low(r) ? '<small>Gray to you: no XP at level ' + ME + '</small>' : '');
    }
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

  function parseLua(src) {
    var i = 0, n = src.length;
    function ws() { for (;;) { while (i < n && /\s/.test(src[i])) i++; if (src[i] === '-' && src[i + 1] === '-') { while (i < n && src[i] !== '\n') i++; } else return; } }
    function str() { var q = src[i++], s = ''; while (i < n && src[i] !== q) { if (src[i] === '\\') { i++; var c = src[i]; s += c === 'n' ? '\n' : c === 't' ? '\t' : c; } else s += src[i]; i++; } i++; return s; }
    function val() {
      ws(); var c = src[i];
      if (c === '{') return tbl();
      if (c === '"' || c === "'") return str();
      var m = /^(-?[0-9.]+(?:e[-+]?\d+)?|true|false|nil)/i.exec(src.slice(i, i + 40));
      if (m) { i += m[0].length; return m[0] === 'true' ? true : m[0] === 'false' ? false : m[0] === 'nil' ? null : +m[0]; }
      throw new Error('bad lua at ' + i);
    }
    function tbl() {
      i++; var o = {}, k = 1;
      for (;;) {
        ws(); if (src[i] === '}') { i++; return o; }
        if (src[i] === '[') { i++; var key = val(); ws(); i++; ws(); i++; o[key] = val(); }
        else { var m = /^[A-Za-z_]\w*\s*=(?!=)/.exec(src.slice(i, i + 80)); if (m) { i += m[0].length; o[m[0].replace(/\s*=$/, '')] = val(); } else o[k++] = val(); }
        ws(); if (src[i] === ',' || src[i] === ';') i++;
      }
    }
    var out = {};
    for (;;) { ws(); if (i >= n) return out; var m = /^([A-Za-z_]\w*)\s*=/.exec(src.slice(i, i + 200)); if (!m) return out; i += m[0].length; out[m[1]] = val(); }
  }
  function game() {
    if (!window.wsFiles || !wsFiles.get) return;
    wsFiles.get('snap').then(function (rec) {
      if (!rec || !rec.data) return;
      var db; try { db = parseLua(new TextDecoder('utf-8').decode(rec.data)).GearSnapshotDB; } catch (e) { return; }
      var l = db && +db.level; if (!l) return;
      if (l !== ME && AUTO && !S.r && !S.q) { ME = l; var mz = myZone(); if (mz !== S.z) { S.z = mz; V = { s: 1, cx: 50, cy: 50 * AR }; } }
      ME = l; YOU = { cls: String(db['class'] || '').toUpperCase(), race: db.race || '', level: l, gear: db.gear || {}, spec: db.spec, talents: db.talents,
        own: window.WSGEAR && WSGEAR.ownedWhere ? WSGEAR.ownedWhere(db) : {}, bagB: window.WSGEAR && WSGEAR.bagIds ? WSGEAR.bagIds(db) : null,
        skills: db.skills || {}, recipes: db.recipes || {}, faction: db.faction || '', wskills: db.wskills ? Object.keys(db.wskills).reduce(function (o, k) { o[k] = true; return o; }, {}) : null };
      if (D) { var keep = V; render(); V = keep; draw(); }
      upgrades();
    }).catch(function () {});
  }

  // ---------------------------------------------------------------- upgrade for you: the item pages' "Upgrade for you?" for each rare's loot
  // (the shared verdict, WSGEAR.compare in /assets/gear-score.js: the item pages', Gear upgrades' and jj Gear's own)
  var YOU = null, UPS = {};
  var CID = { WARRIOR: 1, PALADIN: 2, HUNTER: 3, ROGUE: 4, PRIEST: 5, SHAMAN: 7, MAGE: 8, WARLOCK: 9, DRUID: 11 };
  var CMASK = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 7: 64, 8: 128, 9: 256, 11: 1024 };
  var SLOTS = { 1: [1], 2: [2], 3: [3], 5: [5], 20: [5], 6: [6], 7: [7], 8: [8], 9: [9], 10: [10], 11: [11, 12], 12: [13, 14], 16: [15], 13: [16], 17: [16], 21: [16], 22: [17], 14: [17], 23: [17], 15: [18], 25: [18], 26: [18], 28: [18] };
  var json = function (u) { return fetch(u).then(function (r) { return r.json(); }); };
  function upgrades() {
    var G = window.WSGEAR, cid = YOU && CID[YOU.cls]; if (!G || !cid || !D) return;
    var sh = {}; Object.keys(YOU.gear).forEach(function (k) { var e = YOU.gear[k]; if (e && e.id) sh[e.id % 100] = 1; });
    var opt = function (u) { return json(u).catch(function () { return null; }); };
    Promise.all([json('/item/data/w.json'), opt('/item/data/gx.json'), opt('/item/data/sets.json')].concat(Object.keys(sh).map(function (n) { return json('/item/data/i' + (n < 10 ? '0' : '') + n + '.json').catch(function () { return {}; }); }))).then(function (r) {
      var W = r[0], GX = (r[1] && r[1].i) || {}, all = {}; G.setEffects(r[1] && r[1].e); r.slice(3).forEach(function (d) { for (var k in d) all[k] = d[k]; });
      if (!W.W[YOU.cls]) return;
      // your spec: the file's spec, else the talent tree with the most points (as the item pages do)
      var specs = Object.keys(W.W[YOU.cls]), sp = specs[0], nm = function (t) { return String(t).toLowerCase().replace(/[^a-z]/g, ''); };
      if (typeof YOU.spec === 'string' && W.W[YOU.cls][nm(YOU.spec)]) sp = nm(YOU.spec);
      else {
        var pts = [1, 2, 3].map(function (k) { return YOU.spec && typeof YOU.spec === 'object' ? +YOU.spec[k] || 0 : +(YOU.talents && YOU.talents[k] && YOU.talents[k].points) || 0; });
        var mx = Math.max.apply(null, pts); if (mx > 0 && specs[pts.indexOf(mx)]) sp = specs[pts.indexOf(mx)];
      }
      // an item as the shared verdict has it
      var it = function (id, o) { var g = GX[id] || [0, 0, 0, 0]; o.id = +id; o.v = o.inv; o.st = o.st || {}; o.u = g[0]; o.rs = g[1] ? [g[1], g[2]] : null; o.rm = g[3] || 0; return o; };
      var ofFile = function (d) { return it(d.id, { nm: d.n, inv: d.inv, c: d.c, s: d.s, st: d.st, dps: d.w && d.w[0], speed: d.w && d.w[1], r: d.rl || 0, cm: d.cm }); };
      var worn = {};
      Object.keys(YOU.gear).forEach(function (k) {   // what you wear, from our item data (the file's own stats when a random suffix renamed it)
        var e = YOU.gear[k]; if (!e || !e.id) return;
        var d = all[e.id], same = d && d.st && (!e.name || d.n === e.name);
        worn[k] = same ? ofFile(d) : it(e.id, { inv: d ? d.inv : 0, c: d ? d.c : 0, s: d ? d.s : 0, st: e.stats, dps: e.dps, speed: null, r: d ? d.rl || 0 : 0 });
      });
      var SKL = { 202: 'Engineering', 164: 'Blacksmithing', 165: 'Leatherworking', 197: 'Tailoring', 171: 'Alchemy', 333: 'Enchanting' };
      var who = { cid: cid, race: YOU.race, faction: YOU.faction, wskills: YOU.wskills, skill: function (l) { var n = SKL[l]; return +YOU.skills[n] || +(YOU.recipes[n] && YOU.recipes[n].rank) || 0; } };
      return G.bagItems(YOU.bagB, r[1] && r[1].h, worn, ofFile).then(function (bags) {
        var ctx = { L: YOU.level, race: YOU.race, w: function (lv) { return G.weights(W.W, YOU.cls, sp, lv); }, wear: function (x, L) { return G.wearLevel(x, L, who, W); }, worn: worn, sets: r[2], cls: YOU.cls, spec: sp, bags: bags };
        UPS = {};
        Object.keys(D.i).forEach(function (id) {
          var x = D.i[id][5]; if (!x || !SLOTS[x[3]]) return;
          for (var k in worn) if (worn[k].id === +id) return;   // (you wear it)
          var c = G.compare(it(id, { inv: x[3], c: x[4], s: x[5], st: x[0], dps: x[1], speed: x[2], r: x[7] || 0, cm: x[6] }), ctx), t = G.gainLabel(c);
          if (t) UPS[id] = { t: t, emp: c.empty, lv: c.level || 0, wi: c.with ? c.with.nm : '' };
        });
        return own(G);
      });
    }).catch(function () {});
    function own(G) {
      // an upgrade you already have says where it is ("equip it") and doesn't mark the rare (board, 5 Dec)
      return (G.ownedUsable ? G.ownedUsable(YOU.own, Object.keys(UPS)) : Promise.resolve({})).then(function (ok) {
        Object.keys(ok).forEach(function (id) { UPS[id].own = G.ownedLabel(ok[id]); UPS[id].where = ok[id].w; });
        var keep = V; render(); V = keep; draw();
      });
    }
  }

  Promise.all([fetch('/rares/data/rares.json').then(function (r) { return r.json(); }), fetch(MP + 'mini.json').then(function (r) { return r.json(); })]).then(function (r) {
    D = r[0]; MINI = r[1];
    for (var k in MINI.t) MINI.t[k] = new Set(MINI.t[k]);
    D.r.forEach(function (x) { x[6] = String(x[6]); (BYZ[x[6]] = BYZ[x[6]] || []).push(x); });
    for (var z in BYZ) BYZ[z].forEach(function (x, i) { NUM[x[0]] = i + 1; });
    for (var zk in BYZ) if (D.z[zk] && D.z[zk][2] == null) {   // cities have no level range in the zone data: the rares' own levels
      D.z[zk][2] = Math.min.apply(null, BYZ[zk].map(function (x) { return x[2]; })); D.z[zk][3] = Math.max.apply(null, BYZ[zk].map(function (x) { return x[3]; }));
    }
    var r0 = D.r.filter(function (x) { return x[0] === S.r; })[0]; if (r0) { S.z = r0[6]; fit(r0); }
    render(); game(); addEventListener('ws-files', game);
    var li = root.querySelector('.rr-r.on'), ul = li && li.parentNode;   // opened on a rare: its row in view in the list (the list scrolls, not the page)
    if (ul && ul.scrollHeight > ul.clientHeight) ul.scrollTop = li.offsetTop - ul.offsetTop - 8;
  }).catch(function () { root.innerHTML = '<p class="rr-meta">The rares did not load. Try again in a moment.</p>'; });
})();
