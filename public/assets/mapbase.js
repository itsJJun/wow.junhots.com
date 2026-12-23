/* The shared map under the site's own maps (5 Dec, board review of the World map: "share the component rather than keeping two maps").
   Taken from the Gathering map (gather.js, PR #230): both continents side by side on an ocean, the game's real ground (minimap tiles in
   three sizes, only what is in view loads) or its painted map (the Real ground / Painted map switch, kept for next time), zone shapes to
   hover and click, and zone names that fade in when you zoom. One zone: its real ground or its painted map.
   Map units: 0-100 across both continents (Kalimdor 0-50, Eastern Kingdoms 50-100), 0-66.7 down.
   Data: /level-route/data/maps/ (mini.json, zones.json, tw/index.json, the continent and zone pictures, t/ t4/ t16/ tw/ tiles).
   Used by gather.js (Gathering map) and world.js (World map): one map, so a fix here reaches both (check-site "mapbase" guards it). */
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

  // change an SVG group to new markup without remaking what is already there (Jun 5 Dec: the map flashed when you ticked a layer): a picture
  // made again shows nothing until it is decoded, so pictures, pins and shapes that stay are kept and only their changed attributes are set.
  // Matched by data-p, data-t, data-fp, data-z or href, else by the whole markup.
  var SVGNS = 'http://www.w3.org/2000/svg';
  function keyOf(n) { var k = n.getAttribute('data-p') || n.getAttribute('data-t') || n.getAttribute('data-fp') || n.getAttribute('data-z') || n.getAttribute('href'); var c = n.getAttribute('class'); return k || c ? n.nodeName + '|' + c + '|' + (k || '') : n.outerHTML; }
  function same(o, n) {   // make o look like n in place; false when they are not the same kind of thing
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) return false;
    if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return true; }
    for (var i = o.attributes.length - 1; i >= 0; i--) { var a = o.attributes[i].name; if (!n.hasAttribute(a)) o.removeAttribute(a); }
    for (var j = 0; j < n.attributes.length; j++) { var b = n.attributes[j]; if (o.getAttribute(b.name) !== b.value) o.setAttribute(b.name, b.value); }
    if (o.nodeName === 'g') { kids(o, n); return true; }   // a group: its parts matched the same way
    var oa = Array.prototype.slice.call(o.childNodes), na = Array.prototype.slice.call(n.childNodes);
    if (oa.length !== na.length) { while (o.firstChild) o.removeChild(o.firstChild); na.forEach(function (c) { o.appendChild(c); }); return true; }
    oa.forEach(function (c, k) { if (!same(c, na[k])) o.replaceChild(na[k], c); });
    return true;
  }
  function patch(g, html) { var t = document.createElementNS(SVGNS, 'g'); t.innerHTML = html; kids(g, t); }
  function kids(g, t) {
    var pool = {}; Array.prototype.slice.call(g.children).forEach(function (c) { var k = keyOf(c); (pool[k] = pool[k] || []).push(c); });
    var want = Array.prototype.slice.call(t.children).map(function (n) {
      var l = pool[keyOf(n)], o = l && l.shift(); if (!o) return n;
      if (same(o, n)) return o; o.remove(); return n;
    });
    for (var k in pool) pool[k].forEach(function (c) { c.remove(); });
    var cur = g.firstElementChild;
    want.forEach(function (n) { if (n === cur) cur = cur.nextElementSibling; else g.insertBefore(n, cur); });
  }
  // a continent's picture-pixel box (both-continents map units outside, the continent picture's pixels inside): close it with </svg>
  function box(k) { var c = CONT[k]; return '<svg x="' + c.ox + '" y="0" width="50" height="' + f2(100 * AR) + '" viewBox="' + c.x0 + ' ' + CY0 + ' ' + CW + ' ' + CH + '" preserveAspectRatio="none">'; }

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
  function zc(um) {   // where a zone's name goes (the zone file's label point, else the middle of its outline's box) and the box's size
    if (M.ZC[um] !== undefined) return M.ZC[um];
    var n = (M.ZO[um][0].match(/-?[\d.]+/g) || []).map(Number), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (var i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
    var at = M.ZO[um][2] != null ? [M.ZO[um][1], M.ZO[um][2]] : [(x0 + x1) / 2, (y0 + y1) / 2];   // zones.json: [outline, label x, label y]
    return (M.ZC[um] = n.length > 1 ? [at[0], at[1], (x1 - x0) * (y1 - y0)] : null);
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
        var q = zc(um); if (q) lb += '<text x="' + f2(q[0]) + '" y="' + f2(q[1]) + '" data-a="' + Math.round(q[2]) + '">' + esc(zones[um][0]) + '</text>';
      });
      if (inner) g += inner(k) || '';
      var px = OV * CW / 50, bx = k === 1 ? c.ox : c.ox - OV, bw = 50 + OV, vx = k === 1 ? c.x0 : c.x0 - px;
      var pic = '<svg x="' + f2(bx) + '" y="0" width="' + f2(bw) + '" height="' + f2(100 * AR) + '" viewBox="' + f2(vx) + ' ' + CY0 + ' ' + f2(CW + px) + ' ' + CH + '" preserveAspectRatio="none">';
      var bx0 = box(k);   // (names may reach past their continent's picture into the sea: on a phone "Dustwallow Marsh" was cut there)
      lbl[k] = bx0.replace('<svg ', '<svg style="overflow:visible" ') + '<g class="gm-lb" filter="url(#gmH' + k + ')" data-k="' + k + '"><text class="gm-cn" x="' + f2(c.x0 + CW * (k === 1 ? .6 : .5)) + '" y="' + f2(CY0 + CH * .045) + '" data-a="1e9">' + c.name + '</text>' + lb + '</g></svg>';
      pics[k] = '<g' + (k === 1 ? ' mask="url(#gmM1)"' : '') + '>' + pic + '<image href="' + MP + c.m + '.webp" x="0" y="0" width="1002" height="668"/></svg></g>';
      grounds[k] = pic + '<g class="gm-gr" data-k="' + k + '"></g></svg>';
      part[k] = bx0 + g + '</svg>';
    });
    var fade = '<defs><linearGradient id="gmF" gradientUnits="userSpaceOnUse" x1="' + (50 - OV) + '" x2="' + (50 + OV) + '" y1="0" y2="0"><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>' +
      // a soft dark halo past each name (board review 5 Dec: names read on snow and sand too): an SVG filter, sized by labels()
      [0, 1].map(function (k) { return '<filter id="gmH' + k + '" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feMorphology class="gm-hd" in="SourceAlpha" operator="dilate" radius="1"/>' +
      '<feGaussianBlur class="gm-hb" stdDeviation="1"/><feComponentTransfer><feFuncA type="linear" slope="2"/></feComponentTransfer><feComposite operator="arithmetic" k2=".8" result="h"/>' +
      '<feMerge><feMergeNode in="h"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'; }).join('') +
      '<mask id="gmM1" maskUnits="userSpaceOnUse" x="0" y="0" width="' + (50 + OV) + '" height="' + f2(100 * AR) + '"><rect x="0" y="0" width="' + (50 + OV) + '" height="' + f2(100 * AR) + '" fill="url(#gmF)"/></mask></defs>';
    return { base: fade + '<g class="gm-pic">' + pics[0] + pics[1] + '</g>' + grounds[1] + grounds[0] + part[1] + part[0], labels: lbl[1] + lbl[0] };
  }
  // names: at 1x the two continents and the big zones only, every zone from 1.3x, the same size on screen at any zoom; a name that would
  // cover another hides (bigger zones first), a name cut by the map's edge slides inside or hides; the hover card does the rest
  // avoid: a selector of marks a name must not sit under (the World map's pins: "Dar●kshore" read badly); up to 900 of them
  function labels(svg, vb, s, avoid) {
    var w = svg.clientWidth || svg.parentNode.clientWidth || 800, all = s >= 1.3, px = (w < 600 ? 9.5 : 11) + Math.min(2, s - 1);
    var k = (50 / CW) * (w / vb[2]), big = (w < 600 ? 9000 : 6000) / (s * s);   // screen px per picture px; a big zone at this zoom (picture px^2)
    svg.classList.toggle('gm-zb', all);
    // the halo: the letters grown 2 screen px then blurred 3.5, the same at any zoom (Chrome draws no CSS drop-shadow on SVG parts)
    svg.querySelectorAll('.gm-hb').forEach(function (e) { e.setAttribute('stdDeviation', f2(3.5 / k)); });
    svg.querySelectorAll('.gm-hd').forEach(function (e) { e.setAttribute('radius', f2(2 / k)); });
    var R = svg.getBoundingClientRect(), keep = [], ts = [], marks = [];
    if (avoid) { var av = svg.querySelectorAll(avoid); if (av.length <= 900) av.forEach(function (e) { var q = e.getBoundingClientRect(); if (q.right > R.left && q.left < R.right && q.bottom > R.top && q.top < R.bottom) marks.push({ l: q.left, r: q.right, t: q.top, b: q.bottom }); }); }
    // the same view, pins and fonts as last time: every name is already where it goes (a hover redraws the map, and placing
    // 41 names among 100 pins a few times over is too slow to redo on every mouse move)
    var key = vb.map(f2).join() + '|' + w + '|' + s + '|' + (document.fonts ? document.fonts.status + document.fonts.size : '') + '|' + marks.map(function (o) { return Math.round(o.l) + ',' + Math.round(o.t); }).join(';');
    if (svg._wfLabels === key) return;
    svg._wfLabels = key;
    svg.querySelectorAll('.gm-lb').forEach(function (g) {
      var m = g.getScreenCTM(), fl = svg.querySelector('#gmH' + g.dataset.k);   // the halo works only over the part in view (deep zooms stay smooth)
      if (m && fl) { fl.setAttribute('x', f2((R.left - m.e) / m.a)); fl.setAttribute('y', f2((R.top - m.f) / m.d)); fl.setAttribute('width', f2(R.width / m.a)); fl.setAttribute('height', f2(R.height / m.d)); }
      g.setAttribute('font-size', f2(px / k)); g.setAttribute('stroke-width', f2(3 / k)); g.style.opacity = all ? 1 : .85;
      g.querySelectorAll('text').forEach(function (t) { ts.push(t); });
    });
    // every name gets a spot: first at full size, the biggest zones first; a name with no room then tries again one size
    // smaller (on one line, then on two) and then one more, after every other name has its spot (12 Dec board review: 12 Eastern Kingdoms levelling
    // zones still had no name zoomed out). A name still never sits on a pin or on another name.
    var later = [];
    function lines(t, two) {   // a long name may go on two lines, split at the space nearest its middle
      var n = t.dataset.n || t.textContent, sp = -1;
      if (two) for (var i = 0; i < n.length; i++) if (n[i] === ' ' && (sp < 0 || Math.abs(i - n.length / 2) < Math.abs(sp - n.length / 2))) sp = i;
      if (sp < 0) { if (t.dataset.n) { t.textContent = n; delete t.dataset.n; } return !two; }
      var x = t.getAttribute('x');
      t.dataset.n = n; t.innerHTML = '<tspan x="' + x + '" dy="-.5em">' + esc(n.slice(0, sp)) + ' </tspan><tspan x="' + x + '" dy="1.05em">' + esc(n.slice(sp + 1)) + '</tspan>';
      return true;
    }
    function place(t, sc, two) {
      var cn = t.classList.contains('gm-cn');
      t.removeAttribute('transform');
      if (!lines(t, two)) return false;
      if (cn) t.setAttribute('font-size', f2(15 / k)); else if (sc < 1) t.setAttribute('font-size', f2(px * sc / k)); else t.removeAttribute('font-size');
      t.setAttribute('visibility', 'visible');
      var r = t.getBoundingClientRect(), mg = 4, cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      if (cx < R.left || cx > R.right || cy < R.top || cy > R.bottom || r.width > R.width - 2 * mg) return false;
      var dx = r.left < R.left + mg ? R.left + mg - r.left : r.right > R.right - mg ? R.right - mg - r.right : 0, dy = r.top < R.top + mg ? R.top + mg - r.top : r.bottom > R.bottom - mg ? R.bottom - mg - r.bottom : 0;
      // a name that would sit on a pin or another name first tries a little above or below, then a little to the side, inside
      // the map (8 Dec, Jun: zoomed all the way out the World map named 3 of 41 zones, the rest hid under flight masters)
      var lh = r.height / (t.dataset.n ? 2 : 1), hw = r.width / 2, tries = cn ? [[0, 0]] : [[0, 0], [0, -lh * .8], [0, lh * .8], [-hw * .5, 0], [hw * .5, 0], [0, -lh * 1.5], [0, lh * 1.5], [-hw * .5, -lh * .8], [hw * .5, lh * .8], [hw * .5, -lh * .8], [-hw * .5, lh * .8], [-hw, 0], [hw, 0], [0, -lh * 2.2], [0, lh * 2.2], [-hw, -lh], [hw, -lh], [-hw, lh], [hw, lh], [0, -lh * 3], [0, lh * 3]].concat(sc < 1 ? [[-hw * .25, -lh * 1.2], [hw * .25, -lh * 1.2], [-hw * .25, lh * 1.2], [hw * .25, lh * 1.2], [-hw * .75, -lh * .4], [hw * .75, -lh * .4], [-hw * .75, lh * .4], [hw * .75, lh * .4]] : []), b = null;
      var hit = function (c) { return function (o) { return c.l < o.r && c.r > o.l && c.t < o.b && c.b > o.t; }; };
      for (var i = 0; i < tries.length && !b; i++) {
        var ox = dx + tries[i][0], oy = dy + tries[i][1], tm = (ox || oy) && t.getScreenCTM();
        // screen px to the name's own units (the continent pictures stretch, so across and down differ), then measured where it really is
        if (tm) t.setAttribute('transform', 'translate(' + f2(ox / tm.a) + ' ' + f2(oy / tm.d) + ')'); else t.removeAttribute('transform');
        var q = tm ? t.getBoundingClientRect() : r, c = { l: q.left - 3, r: q.right + 3, t: q.top - 2, b: q.bottom + 2 };
        if (c.l < R.left || c.r > R.right || c.t < R.top || c.b > R.bottom) continue;
        if (!keep.some(hit(c)) && (cn || !marks.some(hit(c)))) b = c;
      }
      if (!b) { t.removeAttribute('transform'); return false; }
      keep.push(b); return true;
    }
    function run(ord) {   // place every name in this order; returns how many found no spot
      keep = []; later = [];
      ts.slice().sort(ord).forEach(function (t) {
        var cn = t.classList.contains('gm-cn'), on = cn ? s < 1.6 && w >= 600 : all || +t.dataset.a >= big || !!avoid;   // the World map names every zone that fits at 1x too (8 Dec); a phone's title says both continents already, and the names need the room
        if (!on) { lines(t); t.removeAttribute('font-size'); t.removeAttribute('transform'); t.setAttribute('visibility', 'hidden'); return; }
        if (!place(t, 1)) { if (cn || !avoid && !all) t.setAttribute('visibility', 'hidden'); else later.push(t); }
      });
      [[.86], [.86, 1], [.74], [.74, 1]].forEach(function (p) { later = later.filter(function (t) { return !place(t, p[0], p[1]); }); });
      later.forEach(function (t) { lines(t); t.removeAttribute('font-size'); t.setAttribute('visibility', 'hidden'); });
      return later.length;
    }
    // among pins no single order fits every name on every screen: try a few (small zones first, big first, north to south)
    // and keep the one that names the most
    var big1 = function (a, b) { return +b.dataset.a - +a.dataset.a; }, cnf = function (f) { return function (a, b) { var x = a.classList.contains('gm-cn'), y = b.classList.contains('gm-cn'); return x !== y ? (x ? -1 : 1) : f(a, b); }; };
    var orders = avoid ? [function (a, b) { return -big1(a, b); }, big1, function (a, b) { return +a.getAttribute('y') - +b.getAttribute('y'); }].map(cnf) : [big1], best = -1, bn = 1e9;
    for (var o = 0; o < orders.length && bn; o++) { var n = run(orders[o]); if (n < bn) { bn = n; best = o; } }
    if (best !== o - 1) run(orders[best]);
  }
  // the real ground on both continents, always sharper than the screen: 16 x 16 tile pictures below 2.6x, 4 x 4 to 7x, then the game's own tiles
  function ground(svg, vb, s, avoid) {
    var on = LOOK === 'ground' ? 1 : 0, mid = s >= 2.6, full = s >= 7;
    labels(svg, vb, s, avoid);
    svg.querySelectorAll('.gm-pic').forEach(function (g) { g.style.opacity = f2(1 - on); });
    svg.querySelectorAll('.gm-gr').forEach(function (gr) {
      var k = +gr.dataset.k, c = CONT[k], m = k === 1 ? 1 : 0, set = M.MINI && M.MINI.t[m];
      if (!set) { gr.innerHTML = ''; gr.dataset.on = ''; return; }
      if (!on) { gr.style.opacity = '0'; return; }   // the painted map: the ground stays underneath, so switching back shows it at once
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
      patch(gr, h); gr.dataset.on = key;
    });
  }
  // an opened zone is a closer look, not a locked frame (Jun 5 Dec video: "i want it be able to zoom out/drag around"): its view may zoom
  // out to ZMIN and its middle may go 30 units past the zone's edge (the real ground goes on around it); zooming out further goes back
  // to both continents, showing the same place (zoneOut)
  var ZMIN = .55;
  function zonePan(V) { V.cx = cl(V.cx, -30, 130); V.cy = cl(V.cy, -30 * AR, 130 * AR); }
  function zoneOut(um, vb) {   // the both-continents view {s, cx, cy} that shows what this zone view shows
    var a = zoneWorld(um, vb[0], vb[1] / AR), b = zoneWorld(um, vb[0] + vb[2], (vb[1] + vb[3]) / AR); if (!a || !b) return null;
    var p = outer(a[0], a[1], a[2]), q = outer(b[0], b[1], b[2]); if (!p || !q) return null;
    return { s: cl(100 / Math.abs(q[0] - p[0]), 1, 16), cx: (p[0] + q[0]) / 2, cy: (p[1] + q[1]) / 2 };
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
  // an open zone (board review 5 Dec: you couldn't see where the Barrens ends): everything outside it dimmed, its own soft border,
  // and the neighbours you can see stay zone shapes (class gm-zo, data-z) to hover and click. zones: {uiMap: [name, continent]}
  function zoneFrame(um, zones) {
    var b = M.MINI && M.MINI.um[um], k = zones[um] && zones[um][1], c = CONT[k]; if (!b || !M.ZO || !M.ZO[um] || !c) return '';
    var to = function (d) { return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, x, y) {
      var Y = c.L - x / 1002 * c.W, X = c.T - y / 668 * c.H; return f2((b[4] - Y) / (b[4] - b[2]) * 100) + ' ' + f2((b[3] - X) / (b[3] - b[1]) * 100 * AR); }); };
    var own = to(M.ZO[um][0]), nb = '';
    Object.keys(zones).forEach(function (z) { if (+z !== +um && zones[z][1] === k && M.ZO[z]) nb += '<path class="gm-zo" data-z="' + z + '" d="' + to(M.ZO[z][0]) + '"/>'; });
    return '<path class="gm-out" fill-rule="evenodd" d="M-400 -400H500V500H-400Z' + own + '"/>' + nb + '<path class="gm-own" d="' + own + '"/>';
  }

  window.WSMAP = { MP: MP, TS: TS, AR: AR, CONT: CONT, CY0: CY0, CW: CW, CH: CH, data: M, load: load, look: look, maxZoom: maxZoom, lookSwitch: lookSwitch,
    outer: outer, zoneWorld: zoneWorld, world: world, ground: ground, labels: labels, zone: zone, zoneFrame: zoneFrame, patch: patch, box: box, ZMIN: ZMIN, zonePan: zonePan, zoneOut: zoneOut };
})();
