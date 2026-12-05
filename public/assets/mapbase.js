/* The shared map under the site's own maps (5 Dec, board review of the World map: "share the component rather than keeping two maps").
   Taken from the Gathering map (gather.js, PR #230): both continents side by side on an ocean, the game's real ground (minimap tiles in
   three sizes, only what is in view loads) or its painted map (the Real ground / Painted map switch, kept for next time), zone shapes to
   hover and click, and zone names that fade in when you zoom. One zone: its real ground or its painted map.
   Map units: 0-100 across both continents (Kalimdor 0-50, Eastern Kingdoms 50-100), 0-66.7 down.
   Data: /level-route/data/maps/ (mini.json, zones.json, tw/index.json, the continent and zone pictures, t/ t4/ t16/ tw/ tiles).
   Used by world.js (World map). gather.js still has its own copy until its open pull request is in; then it moves here too. */
(function () {
  'use strict';
  var MP = '/level-route/data/maps/', TS = 533.3333333, AR = 2 / 3;
  var f2 = function (v) { return (+v).toFixed(2); }, cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // the game's continent maps (1002 x 668), each cropped to its land; edges in world units from the classic WorldMapArea
  var CONT = { 1: { m: 1414, W: 36799.81, H: 24533.2, L: 17066.6, T: 12799.9, x0: 282, ox: 0, name: 'Kalimdor' },
    0: { m: 1415, W: 35199.9, H: 23466.6, L: 16000, T: 7466.6, x0: 262, ox: 50, name: 'Eastern Kingdoms' } };
  var CY0 = 15, CW = 480, CH = 640, OV = 6;   // crop x0..x0+480, 15..655 -> 50 x 66.7 map units; Kalimdor reaches OV past the middle and fades
  var M = { MINI: null, ZO: null, TW: {}, BLOCK: {}, BLOCK16: {}, ZC: {} }, LOADING = null;

  function load() {
    var js = function (u, dflt) { return fetch(MP + u).then(function (r) { return r.json(); }).catch(function () { return dflt; }); };
    return LOADING || (LOADING = Promise.all([fetch(MP + 'mini.json').then(function (r) { return r.json(); }), js('zones.json', null), js('tw/index.json', {})]).then(function (r) {
      M.MINI = r[0]; M.ZO = r[1]; for (var tw in r[2]) M.TW[tw] = new Set(r[2][tw]);
      for (var k in M.MINI.t) {
        M.MINI.t[k] = new Set(M.MINI.t[k]); M.BLOCK[k] = new Set(); M.BLOCK16[k] = new Set();
        M.MINI.t[k].forEach(function (t) { var a = t.split('_'); M.BLOCK[k].add((a[0] >> 2) + '_' + (a[1] >> 2)); M.BLOCK16[k].add((a[0] >> 4) + '_' + (a[1] >> 4)); });
      }
      return M;
    }));
  }

  // the look: the game's real ground or its painted map (the same choice as the Gathering map: one key)
  var LOOK = 'ground'; try { if (localStorage.getItem('gm.look') === 'paint') LOOK = 'paint'; } catch (e) {}
  function look(v) { if (v === 'ground' || v === 'paint') { LOOK = v; try { localStorage.setItem('gm.look', v); } catch (e) {} } return LOOK; }
  function maxZoom(zone) { return LOOK === 'paint' ? 4 : zone ? 8 : 16; }   // the painted maps are small pictures: past 4x they only blur
  function lookSwitch() {
    return '<div class="gm-look" role="group" aria-label="Map look">' + [['ground', 'Real ground'], ['paint', 'Painted map']].map(function (l) {
      return '<button type="button" data-look="' + l[0] + '" aria-pressed="' + (LOOK === l[0]) + '">' + l[1] + '</button>'; }).join('') + '</div>';
  }

  // world spot -> both-continents map units; zone spot (0-100) -> world spot
  function outer(c, wx, wy) {
    var k = CONT[c]; if (!k) return null;
    var px = (k.L - wy) / k.W * 1002, py = (k.T - wx) / k.H * 668;
    return [k.ox + (px - k.x0) / CW * 50, (py - CY0) / CH * 100 * AR];
  }
  function zoneWorld(um, x, y) { var b = M.MINI.um[um]; if (!b) return null; return [b[0], b[3] - y / 100 * (b[3] - b[1]), b[4] - x / 100 * (b[4] - b[2])]; }
  function zc(um) {   // a zone's middle in continent-picture pixels: the middle of its outline's box
    if (M.ZC[um] !== undefined) return M.ZC[um];
    var n = (M.ZO[um][0].match(/-?[\d.]+/g) || []).map(Number), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (var i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
    return (M.ZC[um] = n.length > 1 ? [(x0 + x1) / 2, (y0 + y1) / 2] : null);
  }

  // both continents: the painted pictures, the ground layers (filled by ground()), zone shapes (class gm-zo, data-z) and names.
  // zones: {uiMap: [name, continent]}; inner(k): more markup in continent k's picture pixels, over the zone shapes.
  // Goes inside <svg class="gm-world" viewBox=...>; put your own layers after it, then call ground(svg, vb, zoom).
  function world(zones, inner) {
    var pics = { 0: '', 1: '' }, grounds = { 0: '', 1: '' }, part = { 0: '', 1: '' }, lbl = { 0: '', 1: '' };
    [1, 0].forEach(function (k) {
      var c = CONT[k], g = '', lb = '';
      Object.keys(zones).forEach(function (um) {
        if (zones[um][1] !== k || !M.ZO || !M.ZO[um]) return;
        g += '<path class="gm-zo" data-z="' + um + '" d="' + M.ZO[um][0] + '"/>';
        var q = zc(um); if (q) lb += '<text x="' + f2(q[0]) + '" y="' + f2(q[1]) + '">' + esc(zones[um][0]) + '</text>';
      });
      if (inner) g += inner(k) || '';
      var px = OV * CW / 50, bx = k === 1 ? c.ox : c.ox - OV, bw = 50 + OV, vx = k === 1 ? c.x0 : c.x0 - px;
      var pic = '<svg x="' + f2(bx) + '" y="0" width="' + f2(bw) + '" height="' + f2(100 * AR) + '" viewBox="' + f2(vx) + ' ' + CY0 + ' ' + f2(CW + px) + ' ' + CH + '" preserveAspectRatio="none">';
      var box = '<svg x="' + c.ox + '" y="0" width="50" height="' + f2(100 * AR) + '" viewBox="' + c.x0 + ' ' + CY0 + ' ' + CW + ' ' + CH + '" preserveAspectRatio="none">';
      lbl[k] = box + '<g class="gm-lb" data-k="' + k + '">' + lb + '</g></svg>';
      pics[k] = '<g' + (k === 1 ? ' mask="url(#gmM1)"' : '') + '>' + pic + '<image href="' + MP + c.m + '.webp" x="0" y="0" width="1002" height="668"/></svg></g>';
      grounds[k] = pic + '<g class="gm-gr" data-k="' + k + '"></g></svg>';
      part[k] = box + g + '</svg>';
    });
    var fade = '<defs><linearGradient id="gmF" gradientUnits="userSpaceOnUse" x1="' + (50 - OV) + '" x2="' + (50 + OV) + '" y1="0" y2="0"><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>' +
      '<mask id="gmM1" maskUnits="userSpaceOnUse" x="0" y="0" width="' + (50 + OV) + '" height="' + f2(100 * AR) + '"><rect x="0" y="0" width="' + (50 + OV) + '" height="' + f2(100 * AR) + '" fill="url(#gmF)"/></mask></defs>';
    return { base: fade + '<g class="gm-pic">' + pics[0] + pics[1] + '</g>' + grounds[1] + grounds[0] + part[1] + part[0], labels: lbl[1] + lbl[0] };
  }
  function labels(svg, vb, s) {   // zone names: fade in from 1.3x to 1.7x, the same size on screen at any zoom
    var w = svg.clientWidth || svg.parentNode.clientWidth || 800, op = cl((s - 1.3) / .4, 0, 1), px = (w < 600 ? 9.5 : 11) + Math.min(2, s - 1);
    var k = (50 / CW) * (w / vb[2]);   // screen px per picture px
    svg.classList.toggle('gm-zb', op > 0);
    svg.querySelectorAll('.gm-lb').forEach(function (g) {
      g.style.opacity = f2(op); if (!op) return;
      g.setAttribute('font-size', f2(px / k)); g.setAttribute('stroke-width', f2(3 / k));
    });
  }
  // the real ground on both continents, always sharper than the screen: 16 x 16 tile pictures below 2.6x, 4 x 4 to 7x, then the game's own tiles
  function ground(svg, vb, s) {
    var on = LOOK === 'ground' ? 1 : 0, mid = s >= 2.6, full = s >= 7;
    labels(svg, vb, s);
    svg.querySelectorAll('.gm-pic').forEach(function (g) { g.style.opacity = f2(1 - on); });
    svg.querySelectorAll('.gm-gr').forEach(function (gr) {
      var k = +gr.dataset.k, c = CONT[k], m = k === 1 ? 1 : 0, set = M.MINI && M.MINI.t[m];
      if (!on || !set) { gr.innerHTML = ''; gr.dataset.on = ''; return; }
      var sx = CW / 50, sy = CH / (100 * AR), pw = TS / c.W * 1002, ph = TS / c.H * 668;
      var x0 = c.x0 + (vb[0] - c.ox) * sx, x1 = c.x0 + (vb[0] + vb[2] - c.ox) * sx, y0 = CY0 + vb[1] * sy, y1 = CY0 + (vb[1] + vb[3]) * sy;
      var col = function (x) { return Math.floor(32 - (c.L - x / 1002 * c.W) / TS); }, row = function (y) { return Math.floor(32 - (c.T - y / 668 * c.H) / TS); };
      var c0 = Math.max(0, col(x0)), c1 = Math.min(63, col(x1)), r0 = Math.max(0, row(y0)), r1 = Math.min(63, row(y1));
      var at = function (r, cc) { return 'x="' + f2((c.L - (32 - cc) * TS) / c.W * 1002) + '" y="' + f2((c.T - (32 - r) * TS) / c.H * 668) + '"'; }, h = '', key = [mid, full, c0, c1, r0, r1].join();
      gr.style.opacity = '1';
      if (gr.dataset.on === key) return;
      for (var Q = r0 >> 4; Q <= r1 >> 4; Q++) for (var P = c0 >> 4; P <= c1 >> 4; P++) {
        if (M.BLOCK16[m].has(Q + '_' + P)) h += '<image href="' + MP + 't16/' + m + '_' + Q + '_' + P + '.webp" ' + at(Q * 16, P * 16) + ' width="' + f2(pw * 16 + .05) + '" height="' + f2(ph * 16 + .05) + '" preserveAspectRatio="none"/>';
      }
      if (mid) for (var R = r0 >> 2; R <= r1 >> 2; R++) for (var C = c0 >> 2; C <= c1 >> 2; C++) {
        if (M.BLOCK[m].has(R + '_' + C)) h += '<image href="' + MP + 't4/' + m + '_' + R + '_' + C + '.webp" ' + at(R * 4, C * 4) + ' width="' + f2(pw * 4 + .05) + '" height="' + f2(ph * 4 + .05) + '" preserveAspectRatio="none"/>';
      }
      if (full) for (var r = r0; r <= r1; r++) for (var cc = c0; cc <= c1; cc++) {
        if (set.has(r + '_' + cc)) h += '<image href="' + MP + (M.TW[m] && M.TW[m].has(r + '_' + cc) ? 'tw/' : 't/') + m + '_' + r + '_' + cc + '.webp" ' + at(r, cc) + ' width="' + f2(pw + .05) + '" height="' + f2(ph + .05) + '" preserveAspectRatio="none"/>';
      }
      gr.innerHTML = h; gr.dataset.on = key;
    });
  }
  // one zone: its real ground (the game's 512 px tiles in view) or its painted map. Returns { svg markup, ground: true when the real ground }
  function zone(um, vb) {
    var b = M.MINI && M.MINI.um[um], on = LOOK === 'ground' && b && M.MINI.t[b[0]];
    if (!on) return { h: '<image href="' + MP + um + '.webp" x="0" y="0" width="100" height="' + f2(100 * AR) + '" preserveAspectRatio="none"/>', ground: false };
    var m = b[0], X0 = b[1], Y0 = b[2], X1 = b[3], Y1 = b[4], tw = TS / (Y1 - Y0) * 100, th = TS / (X1 - X0) * 100 * AR;
    var wy = function (sx) { return Y1 - sx / 100 * (Y1 - Y0); }, wx = function (sy) { return X1 - sy / (100 * AR) * (X1 - X0); };
    var c0 = Math.floor(32 - wy(vb[0]) / TS), c1 = Math.floor(32 - wy(vb[0] + vb[2]) / TS), r0 = Math.floor(32 - wx(vb[1]) / TS), r1 = Math.floor(32 - wx(vb[1] + vb[3]) / TS), g = '';
    for (var rr = r0; rr <= r1; rr++) for (var cc = c0; cc <= c1; cc++) {
      if (!M.MINI.t[m].has(rr + '_' + cc)) continue;
      g += '<image href="' + MP + (M.TW[m] && M.TW[m].has(rr + '_' + cc) ? 'tw/' : 't/') + m + '_' + rr + '_' + cc + '.webp" x="' + f2((Y1 - (32 - cc) * TS) / (Y1 - Y0) * 100) + '" y="' + f2((X1 - (32 - rr) * TS) / (X1 - X0) * 100 * AR) +
        '" width="' + f2(tw + 0.03) + '" height="' + f2(th + 0.03) + '" preserveAspectRatio="none"/>';
    }
    return { h: '<g class="gm-ter">' + g + '</g>', ground: true };
  }

  window.WSMAP = { MP: MP, TS: TS, AR: AR, CONT: CONT, CY0: CY0, CW: CW, CH: CH, data: M, load: load, look: look, maxZoom: maxZoom, lookSwitch: lookSwitch,
    outer: outer, zoneWorld: zoneWorld, world: world, ground: ground, labels: labels, zone: zone };
})();
