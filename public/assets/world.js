/* World map (5 Dec, Wowhead idea #5; Jun: "the wowhead one has a full path of the zep boat and stuff").
   One map of both continents with layers you tick: flight masters and their routes, boats, zeppelins, the tram, dungeons,
   quest givers, rares, innkeepers, bankers, auctioneers, stable masters, vendors, every class and profession trainer.
   Your faction only if you want. The address keeps what you ticked, the zone and the view, so a link shows the same map.
   Click a zone for its own map (the game's ground pictures when zoomed in). Data: /world-map/data/world.json (scripts/world_map.py).
   Map pictures, zone shapes and the ground tiles are the Gathering map's (/level-route/data/maps/). */
(function () {
  'use strict';
  var root = document.getElementById('wm'); if (!root) return;
  var MP = '/level-route/data/maps/', ICON = 'https://wow.zamimg.com/images/wow/icons/medium/', TS = 533.3333333, AR = 2 / 3;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nf = function (n) { return Number(n).toLocaleString('en-US'); }, f2 = function (v) { return (+v).toFixed(2); };
  var cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  function ic(name, cls) { return '<img class="' + (cls || 'gm-ic') + '" src="' + ICON + esc(name) + '.jpg" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">'; }
  // same continent pictures and projection as the Gathering map (gather.js)
  var CONT = { 1: { m: 1414, W: 36799.81, H: 24533.2, L: 17066.6, T: 12799.9, x0: 282, ox: 0, name: 'Kalimdor' },
    0: { m: 1415, W: 35199.9, H: 23466.6, L: 16000, T: 7466.6, x0: 262, ox: 50, name: 'Eastern Kingdoms' } };
  var CY0 = 15, CW = 480, CH = 640;
  var D = null, MINI = null, ZO = null;

  // the travel layers come first: they are what the map is for (Jun); colours stay the same everywhere
  var TRAVEL = [['fm', 'Flight masters', 'ability_mount_wyvern_01', '#ffd23f'], ['fp', 'Flight routes', 'inv_misc_map_01', '#e8c170'],
    ['boat', 'Boats', 'inv_misc_anchor', '#4cc9f0'], ['zeppelin', 'Zeppelins', 'inv_misc_balloon_01', '#ff9f1c'], ['tram', 'Deeprun Tram', 'inv_gizmo_01', '#c9c3b6']];
  var COL = { dun: '#b48cf0', quest: '#ffd100', rare: '#ff5a5f', inn: '#f4a259', bank: '#80ed99', ah: '#e9c46a', stable: '#a3c4bc', vendor: '#c9b38f' };
  var CCOL = { warrior: '#c79c6e', paladin: '#f58cba', hunter: '#abd473', rogue: '#fff569', priest: '#ffffff', shaman: '#0070de', mage: '#69ccf0', warlock: '#9482c9', druid: '#ff7d0a' };
  var PCOL = '#e0a54c';
  function colOf(k) { if (COL[k]) return COL[k]; if (k.indexOf('c-') === 0) return CCOL[k.slice(2)] || '#fff'; if (k.indexOf('p-') === 0) return PCOL; var t = TRAVEL.filter(function (x) { return x[0] === k; })[0]; return t ? t[3] : '#fff'; }
  var FCOL = { A: '#4a8cff', H: '#e0554a', N: '#e8c170' };

  var P = new URLSearchParams(location.search);
  var mine = '';   // your faction, when the site knows your race (npc.js); set when the data is in
  var S = { on: P.has('l') ? P.get('l').split(',').filter(Boolean) : ['fm', 'fp', 'boat', 'zeppelin', 'tram', 'dun'], f: P.has('f') ? (P.get('f') === 'A' || P.get('f') === 'H' ? P.get('f') : '') : mine,
    z: +P.get('z') || 0, pin: null };
  var V = { s: 1, cx: 50, cy: 50 * AR };
  (function () { var v = (P.get('v') || '').split(',').map(Number); if (v.length === 3 && v.every(isFinite)) V = { s: cl(v[0], 1, 8), cx: v[1], cy: v[2] }; })();
  function isOn(k) { return S.on.indexOf(k) >= 0; }
  function facOk(f) { return !S.f || !f || f === 'N' || f === S.f; }

  // ---------------------------------------------------------------- spots
  function zoneWorld(um, x, y) { var b = MINI.um[um]; if (!b) return null; return [b[0], b[3] - y / 100 * (b[3] - b[1]), b[4] - x / 100 * (b[4] - b[2])]; }   // [continent, world X, world Y]
  function outer(c, wx, wy) {   // world spot -> both-continents map units (0-100 across)
    var k = CONT[c]; if (!k) return null;
    var px = (k.L - wy) / k.W * 1002, py = (k.T - wx) / k.H * 668;
    return [k.ox + (px - k.x0) / CW * 50, (py - CY0) / CH * 100 * AR];
  }
  function inZone(um, c, wx, wy) {   // world spot -> this zone's map units (0-100 across), or null if another continent
    var b = MINI.um[um]; if (!b || b[0] !== c) return null;
    return [(b[4] - wy) / (b[4] - b[2]) * 100, (b[3] - wx) / (b[3] - b[1]) * 100 * AR];
  }
  function inBox(p) { return p[0] >= 0 && p[0] <= 100 && p[1] >= 0 && p[1] <= 100 * AR; }
  function at(c, wx, wy) { return S.z ? inZone(S.z, c, wx, wy) : outer(c, wx, wy); }
  function pinAt(p) { if (S.z) return p[0] === S.z ? [p[1], p[2] * AR] : null; var w = zoneWorld(p[0], p[1], p[2]); return w && outer(w[0], w[1], w[2]); }

  // ---------------------------------------------------------------- counts (your faction only when picked)
  function layerOf(k) { return D.L.filter(function (l) { return l[0] === k; })[0]; }
  function count(k) {
    if (k === 'fm') return D.F.n.filter(function (n) { return facOk(n[4]); }).length;
    if (k === 'fp') return D.F.e.filter(function (e) { return facOk(D.F.n[e[0]][4]) && facOk(D.F.n[e[1]][4]); }).length;
    if (k === 'boat' || k === 'zeppelin' || k === 'tram') return D.T.filter(function (t) { return t[0] === k && facOk(t[1]); }).length;
    var l = layerOf(k); return l ? l[4].filter(function (p) { return facOk(p[5]) && (!S.z || p[0] === S.z); }).length : 0;
  }

  // ---------------------------------------------------------------- page
  function save() {
    var q = new URLSearchParams(); q.set('l', S.on.join(',')); if (S.f !== mine) q.set('f', S.f || 'all'); if (S.z) q.set('z', S.z);
    if (V.s > 1.01) q.set('v', [f2(V.s), f2(V.cx), f2(V.cy)].join(','));
    history.replaceState(null, '', location.pathname + '?' + q.toString().replace(/%2C/g, ','));
  }
  function row(k, label, icon, n, title) {
    var on = isOn(k), col = colOf(k);
    return '<li class="gm-row' + (on ? ' on' : '') + (n ? '' : ' none') + '" style="--c:' + col + '"><button type="button" class="gm-tog" data-l="' + k + '" aria-pressed="' + on + '" title="' + esc(title || ((on ? 'Hide ' : 'Show ') + label)) + '">' +
      '<i class="gm-sw"></i>' + ic(icon) + '<span class="gm-nm">' + esc(label) + '</span></button><span class="gm-n">' + (n ? nf(n) : '–') + '</span></li>';
  }
  function chip(k, label, icon) {
    var on = isOn(k), n = count(k);
    return '<button type="button" class="wm-chip' + (on ? ' on' : '') + (n ? '' : ' none') + '" data-l="' + k + '" aria-pressed="' + on + '" style="--c:' + colOf(k) + '" title="' + esc(label + ' trainers' + (S.z ? ' here' : '') + ': ' + n) + '">' + ic(icon) + '<span>' + esc(label) + '</span></button>';
  }
  function render() {
    if (S.z && !D.z[S.z]) S.z = 0;
    var groups = {}; D.L.forEach(function (l) { (groups[l[2]] = groups[l[2]] || []).push(l); });
    var side = '<div class="wm-fac" role="radiogroup" aria-label="Faction">' + [['', 'Both'], ['A', 'Alliance'], ['H', 'Horde']].map(function (f) {
      return '<button type="button" role="radio" aria-checked="' + (S.f === f[0]) + '" data-f="' + (f[0] || 'all') + '"' + (f[0] ? ' style="--fc:' + FCOL[f[0]] + '"' : '') + '>' + f[1] + '</button>'; }).join('') + '</div>' +
      '<h3 class="wm-g">Travel</h3><ul class="gm-list wm-list">' + TRAVEL.map(function (t) { return row(t[0], t[1], t[2], count(t[0]), t[0] === 'fp' ? 'Every flight route between two flight masters' : null); }).join('') + '</ul>' +
      ['Places', 'Services'].map(function (g) { return '<h3 class="wm-g">' + g + '</h3><ul class="gm-list wm-list">' + (groups[g] || []).map(function (l) { return row(l[0], l[1], l[3], count(l[0])); }).join('') + '</ul>'; }).join('') +
      ['Class trainers', 'Profession trainers'].map(function (g) { return '<h3 class="wm-g">' + g + '</h3><div class="wm-chips">' + (groups[g] || []).map(function (l) { return chip(l[0], l[1], l[3]); }).join('') + '</div>'; }).join('') +
      '<a class="wm-more" href="/gathering-map/">' + ic('trade_herbalism') + '<span>Herbs and ore are on the <b>Gathering map</b></span></a>';
    var z = S.z ? D.z[S.z] : null;
    root.innerHTML =
      '<div class="gm-head"><span class="gm-crest">' + ic('inv_misc_map_01') + '</span><div><h1>World map</h1>' +
      '<p class="gm-meta">Tick what to show · your faction only if you like · the address keeps it, so you can send the link</p></div></div>' +
      '<div class="gm-body"><aside class="gm-side wm-side">' + side + '</aside>' +
      '<div class="gm-main"><div class="gm-zl wm-zl">' + (S.z ? '<button type="button" class="gm-back" data-z="0" title="Show both continents">&larr; Both continents</button><b>' + esc(z[0]) + '</b>' : '<b>Kalimdor <i>&amp;</i> Eastern Kingdoms</b>') +
      '<span>' + (S.z ? 'zoom in for the real ground' : 'click a zone to open it') + '</span><button type="button" class="wm-copy" data-copy title="Copy a link to this map, with what you ticked">Copy link</button></div>' +
      '<figure class="gm-map wm-map' + (S.z ? '' : ' world') + '" tabindex="0" aria-label="Map of ' + esc(z ? z[0] : 'both continents') + '"><div class="gm-mv"></div>' +
      '<div class="gm-zbtn"><button type="button" data-zoom="1" aria-label="Zoom in">+</button><button type="button" data-zoom="-1" aria-label="Zoom out">&minus;</button></div>' +
      '<div class="gm-tip wm-tip" role="tooltip" hidden></div><p class="gm-hint">Scroll or + to zoom · drag to move · click a pin to keep its card</p></figure>' +
      legend() + '</div></div>';
    WSIG = ''; draw(); save();
  }
  function legend() {
    var l = [];
    if (isOn('fp') || isOn('fm')) l.push('<span><i class="wm-k" style="--c:' + FCOL.A + '"></i>Alliance</span><span><i class="wm-k" style="--c:' + FCOL.H + '"></i>Horde</span><span><i class="wm-k" style="--c:' + FCOL.N + '"></i>Both</span>');
    ['boat', 'zeppelin', 'tram'].forEach(function (k) { if (isOn(k)) l.push('<span><i class="wm-k dash" style="--c:' + colOf(k) + '"></i>' + ({ boat: 'Boat', zeppelin: 'Zeppelin', tram: 'Tram' })[k] + '</span>'); });
    return l.length ? '<p class="wm-legend">' + l.join('') + '</p>' : '';
  }

  // ---------------------------------------------------------------- drawing
  function view() {
    var W = 100 / V.s, H = W * AR;
    V.cx = cl(V.cx, W / 2, 100 - W / 2); V.cy = cl(V.cy, H / 2, 100 * AR - H / 2);
    return [V.cx - W / 2, V.cy - H / 2, W, H];
  }
  var WSIG = '';
  function base(vb) {   // the picture under everything: both continents (fading at their cut sides) or one zone with its ground tiles
    if (!S.z) {
      var part = '';
      [1, 0].forEach(function (k) {
        var c = CONT[k], g = '';
        Object.keys(D.z).forEach(function (um) { if (D.z[um][1] === k && ZO && ZO[um]) g += '<path class="gm-zo" data-z="' + um + '" d="' + ZO[um][0] + '"/>'; });
        var box = '<svg x="' + c.ox + '" y="0" width="50" height="' + f2(100 * AR) + '" viewBox="' + c.x0 + ' ' + CY0 + ' ' + CW + ' ' + CH + '" preserveAspectRatio="none">';
        part += '<g mask="url(#wmM' + k + ')">' + box + '<image href="' + MP + c.m + '.webp" x="0" y="0" width="1002" height="668"/></svg></g>' + box + g + '</svg>';
      });
      return '<defs><linearGradient id="wmF"><stop offset=".06" stop-color="#000"/><stop offset=".2" stop-color="#fff"/><stop offset=".8" stop-color="#fff"/><stop offset=".94" stop-color="#000"/></linearGradient>' +
        [1, 0].map(function (k) { return '<mask id="wmM' + k + '" maskUnits="userSpaceOnUse" x="' + CONT[k].ox + '" y="0" width="50" height="' + f2(100 * AR) + '"><rect x="' + CONT[k].ox + '" y="0" width="50" height="' + f2(100 * AR) + '" fill="url(#wmF)"/></mask>'; }).join('') + '</defs>' + part;
    }
    var b = MINI.um[S.z], h = '<image href="' + MP + S.z + '.webp" x="0" y="0" width="100" height="' + f2(100 * AR) + '" preserveAspectRatio="none"/>';
    var fade = cl((V.s - 1.6) / 1.2, 0, 1);   // the real ground fades in from zoom 1.6x to 2.8x (as on the Gathering map)
    if (fade > 0 && b && MINI.t[b[0]]) {
      var m = b[0], X0 = b[1], Y0 = b[2], X1 = b[3], Y1 = b[4], tw = TS / (Y1 - Y0) * 100, th = TS / (X1 - X0) * 100 * AR;
      var wy = function (sx) { return Y1 - sx / 100 * (Y1 - Y0); }, wx = function (sy) { return X1 - sy / (100 * AR) * (X1 - X0); };
      var c0 = Math.floor(32 - wy(vb[0]) / TS), c1 = Math.floor(32 - wy(vb[0] + vb[2]) / TS), r0 = Math.floor(32 - wx(vb[1]) / TS), r1 = Math.floor(32 - wx(vb[1] + vb[3]) / TS), g = '';
      for (var rr = r0; rr <= r1; rr++) for (var cc = c0; cc <= c1; cc++) {
        if (!MINI.t[m].has(rr + '_' + cc)) continue;
        g += '<image href="' + MP + 't/' + m + '_' + rr + '_' + cc + '.webp" x="' + f2((Y1 - (32 - cc) * TS) / (Y1 - Y0) * 100) + '" y="' + f2((X1 - (32 - rr) * TS) / (X1 - X0) * 100 * AR) +
          '" width="' + f2(tw + 0.03) + '" height="' + f2(th + 0.03) + '" preserveAspectRatio="none"/>';
      }
      h += '<g class="gm-ter" style="opacity:' + f2(fade) + '">' + g + '</g>';
    }
    return h;
  }
  function lines() {   // flight routes (thin, by faction), then boats, zeppelins and the tram (dashed): each with a wide line to hover
    var g = '';
    if (isOn('fp')) D.F.e.forEach(function (e, i) {
      var a = D.F.n[e[0]], b = D.F.n[e[1]]; if (!facOk(a[4]) || !facOk(b[4]) || a[0] !== b[0]) return;
      var p = at(a[0], a[1], a[2]), q = at(b[0], b[1], b[2]); if (!p || !q) return;
      if (S.z && !inBox(p) && !inBox(q)) return;   // in a zone: only the routes that start here (not every line flying over)
      var f = a[4] === b[4] ? a[4] : a[4] === 'N' ? b[4] : b[4] === 'N' ? a[4] : 'N';
      var d = 'M' + f2(p[0]) + ' ' + f2(p[1]) + 'L' + f2(q[0]) + ' ' + f2(q[1]);
      g += '<g class="wm-ln fp" data-fp="' + i + '"><path class="wm-hit" d="' + d + '"/><path class="wm-fp" stroke="' + FCOL[f] + '" d="' + d + '"/></g>';
    });
    D.T.forEach(function (t, i) {
      if (!isOn(t[0]) || !facOk(t[1])) return;
      var d = '';
      for (var j = 0; j + 1 < t[2].length; j++) {
        var a = t[2][j], b = t[2][j + 1], p, q;
        if (S.z) { p = inZone(S.z, a[0], a[1], a[2]); q = inZone(S.z, b[0], b[1], b[2]); if (!p && !q) continue; if (!p || !q) { var o = p || q; d += 'M' + f2(o[0]) + ' ' + f2(o[1]) + 'h0'; continue; } }
        else { p = outer(a[0], a[1], a[2]); q = outer(b[0], b[1], b[2]); }
        if (!p || !q) continue;
        // a gentle bow so boats and zeppelins read as sea and air routes, not as roads
        var mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], k = t[0] === 'tram' ? 0 : .12;
        d += 'M' + f2(p[0]) + ' ' + f2(p[1]) + 'Q' + f2(mx - dy * k) + ' ' + f2(my + dx * k) + ' ' + f2(q[0]) + ' ' + f2(q[1]);
      }
      if (d) g += '<g class="wm-ln tr" data-t="' + i + '"><path class="wm-hit" d="' + d + '"/><path class="wm-tr ' + t[0] + '" stroke="' + colOf(t[0]) + '" d="' + d + '"/></g>';
    });
    return g;
  }
  function pins(vb, w) {
    var g = '', zin = !!S.z, R = (zin ? (w < 600 ? 8 : 10.5) : (w < 600 ? 2.6 : 3.6)) * vb[2] / w, n = 0;
    var put = function (xy, k, ref, f, iconName) {
      var col = colOf(k), ring = f && f !== 'N' && (k === 'fm') ? FCOL[f] : col;
      if (zin) g += '<g class="wm-p" data-p="' + ref + '" style="--c:' + col + '"><circle cx="' + f2(xy[0]) + '" cy="' + f2(xy[1]) + '" r="' + f2(R) + '" fill="#0d0a07" stroke="' + ring + '" stroke-width="' + f2(R * .22) + '"/>' +
        '<image href="' + ICON + iconName + '.jpg" x="' + f2(xy[0] - R * .7) + '" y="' + f2(xy[1] - R * .7) + '" width="' + f2(R * 1.4) + '" height="' + f2(R * 1.4) + '" clip-path="circle(50%)"/></g>';
      else g += '<circle class="wm-p wm-dot" data-p="' + ref + '" cx="' + f2(xy[0]) + '" cy="' + f2(xy[1]) + '" r="' + f2(R) + '" fill="' + ring + '" stroke-width="' + f2(R * .35) + '"/>';
      n++;
    };
    // big layers first so the few (flight masters, dungeons) sit on top
    var order = D.L.slice().sort(function (a, b) { return b[4].length - a[4].length; });
    order.forEach(function (l) {
      if (!isOn(l[0])) return;
      l[4].forEach(function (p, j) { if (!facOk(p[5])) return; var xy = pinAt(p); if (xy) put(xy, l[0], l[0] + ':' + j, p[5], l[3]); });
    });
    if (isOn('fm')) D.F.n.forEach(function (p, j) { if (!facOk(p[4])) return; var xy = at(p[0], p[1], p[2]); if (xy && (!S.z || inBox(xy))) put(xy, 'fm', 'fm:' + j, p[4], 'ability_mount_wyvern_01'); });
    D.T.forEach(function (t, i) {   // in a zone: the docks; on both continents: a dock whose other end has no map here (Zephras Isle)
      if (!isOn(t[0]) || !facOk(t[1])) return;
      var off = t[2].some(function (s) { return !CONT[s[0]]; }); if (!S.z && !off) return;
      t[2].forEach(function (s, j) { var xy = S.z ? inZone(S.z, s[0], s[1], s[2]) : outer(s[0], s[1], s[2]); if (xy && (!S.z || inBox(xy))) put(xy, t[0], 't:' + i + ':' + j, t[1], TRAVEL.filter(function (x) { return x[0] === t[0]; })[0][2]); });
    });
    return g;
  }
  function draw() {
    var mv = root.querySelector('.gm-mv'); if (!mv) return;
    var vb = view(), w = mv.clientWidth || 800;
    mv.innerHTML = '<svg class="' + (S.z ? 'wm-zone' : 'gm-world wm-world') + '" viewBox="' + vb.map(f2).join(' ') + '" preserveAspectRatio="xMidYMid slice">' + base(vb) +
      '<g class="wm-lines">' + lines() + '</g><g class="wm-pins">' + pins(vb, w) + '</g></svg>';
    root.querySelectorAll('.gm-zbtn button').forEach(function (bt) { bt.disabled = +bt.dataset.zoom > 0 ? V.s >= 8 : V.s <= 1; });
    if (S.pin) place(S.pin.el ? S.pin : null);
  }
  function zoom(f, fx, fy) {
    var vb = view(), s2 = cl(V.s * f, 1, 8); if (s2 === V.s) return;
    fx = fx == null ? .5 : fx; fy = fy == null ? .5 : fy;
    var ax = vb[0] + fx * vb[2], ay = vb[1] + fy * vb[3];
    V.s = s2; var W = 100 / s2, H = W * AR;
    V.cx = ax - (fx - .5) * W; V.cy = ay - (fy - .5) * H; unpin(); draw(); save();
  }

  // ---------------------------------------------------------------- cards
  function zoneName(um) { return (D.z[um] || [''])[0]; }
  function way(um, x, y) { return '/way ' + zoneName(um) + ' ' + (+x).toFixed(1) + ' ' + (+y).toFixed(1); }
  function card(ref) {
    var a = ref.split(':'), k = a[0], h = '';
    if (k === 'fm') {
      var n = D.F.n[+a[1]], to = D.F.e.filter(function (e) { return e[0] === +a[1] || e[1] === +a[1]; }).map(function (e) { return D.F.n[e[0] === +a[1] ? e[1] : e[0]]; }).filter(function (m) { return facOk(m[4]); });
      h = '<span class="gm-tl">' + ic('ability_mount_wyvern_01') + '<span><b>' + esc(n[3]) + '</b><em>Flight master · ' + ({ A: 'Alliance', H: 'Horde', N: 'Both factions' })[n[4]] + '</em></span></span>' +
        (to.length ? '<span class="wm-to">Flies to ' + to.slice(0, 8).map(function (m) { return esc(m[3].split(',')[0]); }).join(', ') + (to.length > 8 ? ' +' + (to.length - 8) : '') + '</span>' : '');
      return h;
    }
    if (k === 't') {
      var t = D.T[+a[1]], s = t[2][+a[2]];
      return '<span class="gm-tl">' + ic(TRAVEL.filter(function (x) { return x[0] === t[0]; })[0][2]) + '<span><b>' + esc(s[3]) + '</b><em>' + ({ boat: 'Boat', zeppelin: 'Zeppelin', tram: 'Tram' })[t[0]] + ' to ' +
        esc(t[2].filter(function (x, j) { return j !== +a[2]; }).map(function (x) { return x[3]; }).join(', ')) + '</em></span></span>';
    }
    var l = layerOf(k), p = l[4][+a[1]], sub = String(p[4] || ''), link = '';
    if (k === 'quest') {
      var qs = sub.split('; ').map(function (x) {
        var m = /^(\d+) (.*)\|(\d+)\/(.*)$/.exec(x); if (!m) return '<span class="wm-q">' + esc(x) + '</span>';
        return '<a class="wm-q" href="/quest/' + m[3] + '/' + esc(m[4]) + '"><i>' + m[1] + '</i>' + esc(m[2]) + '</a>';
      });
      sub = ''; link = '<span class="wm-qs">' + qs.join('') + '</span>';
    } else if (sub.indexOf('|') >= 0) { var sp = sub.split('|'); sub = sp[0]; link = '<a class="wm-go" href="' + esc(sp[1]) + '">' + (k === 'dun' ? 'Open the dungeon' : 'Open on Rares') + ' ›</a>'; }
    return '<span class="gm-tl">' + ic(l[3]) + '<span><b>' + esc(p[3]) + '</b><em>' + esc(sub || l[1].replace(/s$/, '')) + (p[5] && p[5] !== 'N' ? ' · ' + ({ A: 'Alliance', H: 'Horde' })[p[5]] : '') + '</em></span></span>' + link +
      '<small>' + esc(zoneName(p[0])) + ' ' + (+p[1]).toFixed(1) + ', ' + (+p[2]).toFixed(1) + '</small>' +
      '<button type="button" class="wm-way" data-way="' + esc(way(p[0], p[1], p[2])) + '">Copy /way</button>';
  }
  function lineCard(g) {
    if (g.dataset.fp != null) { var e = D.F.e[+g.dataset.fp]; return '<span class="gm-tl">' + ic('inv_misc_map_01') + '<span><b>' + esc(D.F.n[e[0]][3].split(',')[0]) + ' &harr; ' + esc(D.F.n[e[1]][3].split(',')[0]) + '</b><em>Flight route</em></span></span>'; }
    var t = D.T[+g.dataset.t];
    return '<span class="gm-tl">' + ic(TRAVEL.filter(function (x) { return x[0] === t[0]; })[0][2]) + '<span><b>' + t[2].map(function (s) { return esc(s[3]); }).join(' &harr; ') + '</b><em>' +
      ({ boat: 'Boat', zeppelin: 'Zeppelin', tram: 'Deeprun Tram' })[t[0]] + ' · ' + ({ A: 'Alliance', H: 'Horde', N: 'Both factions' })[t[1]] + '</em></span></span>';
  }
  var tip = function () { return root.querySelector('.wm-tip'); };
  function show(html, x, y, sticky) {
    var tp = tip(), m = root.querySelector('.wm-map'); if (!tp || !m) return;
    tp.innerHTML = html; tp.hidden = false; tp.classList.toggle('pinned', !!sticky);
    var bx = m.getBoundingClientRect(), tw = tp.offsetWidth, th = tp.offsetHeight, mx = x - bx.left, my = y - bx.top;
    tp.style.left = cl(mx + 14 + tw > bx.width - 6 ? mx - 14 - tw : mx + 14, 6, bx.width - tw - 6) + 'px';
    tp.style.top = cl(my - th / 2, 6, bx.height - th - 6) + 'px';
  }
  function place() {}
  function unpin() { S.pin = null; var tp = tip(); if (tp) { tp.hidden = true; tp.classList.remove('pinned'); } }

  // ---------------------------------------------------------------- input
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-l],[data-f],[data-z],[data-zoom],[data-copy],[data-way]'); if (!t || t.classList.contains('gm-zo')) return;
    if (t.dataset.way) { copy(t.dataset.way, t, 'Copied'); return; }
    if (t.hasAttribute('data-copy')) { copy(location.href, t, 'Link copied'); return; }
    if (t.dataset.zoom) { zoom(+t.dataset.zoom > 0 ? 1.6 : 1 / 1.6); return; }
    if (t.dataset.f) { S.f = t.dataset.f === 'all' ? '' : t.dataset.f; unpin(); render(); return; }
    if (t.dataset.z) { S.z = +t.dataset.z; V = { s: 1, cx: 50, cy: 50 * AR }; unpin(); render(); return; }
    var k = t.dataset.l, i = S.on.indexOf(k); if (i >= 0) S.on.splice(i, 1); else S.on.push(k);
    unpin(); render();
  });
  function copy(text, btn, said) {
    var done = function () { var o = btn.textContent; btn.textContent = said; btn.classList.add('ok'); setTimeout(function () { btn.textContent = o; btn.classList.remove('ok'); }, 1400); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else done();
  }
  root.addEventListener('wheel', function (e) {
    var m = e.target.closest('.wm-map'); if (!m) return;
    e.preventDefault(); var bx = m.getBoundingClientRect();
    zoom(e.deltaY < 0 ? 1.25 : 1 / 1.25, (e.clientX - bx.left) / bx.width, (e.clientY - bx.top) / bx.height);
  }, { passive: false });
  root.addEventListener('dblclick', function (e) {
    var m = e.target.closest('.wm-map'); if (!m || e.target.closest('.wm-tip')) return; var bx = m.getBoundingClientRect();
    zoom(2, (e.clientX - bx.left) / bx.width, (e.clientY - bx.top) / bx.height);
  });
  var drag = null;
  root.addEventListener('pointerdown', function (e) {
    var m = e.target.closest('.wm-map'); if (!m || e.target.closest('button') || e.target.closest('.wm-tip')) return;
    drag = { x: e.clientX, y: e.clientY, cx: V.cx, cy: V.cy, w: m.getBoundingClientRect().width, moved: false, el: e.target }; m.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', function (e) {
    var m = e.target.closest('.wm-map');
    if (drag) {
      var k = 100 / V.s / drag.w, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) { drag.moved = true; unpin(); }
      if (drag.moved) { V.cx = drag.cx - dx * k; V.cy = drag.cy - dy * k; draw(); }
      return;
    }
    if (S.pin || !m || e.target.closest('.wm-tip')) return;
    var p = e.target.closest('.wm-p'), ln = !p && e.target.closest('.wm-ln'), zo = !p && !ln && e.target.closest('.gm-zo');
    if (p) { show(card(p.dataset.p), e.clientX, e.clientY); return; }
    if (ln) { show(lineCard(ln), e.clientX, e.clientY); return; }
    if (zo) {
      var um = +zo.dataset.z, c = [];
      D.L.forEach(function (l) { if (!isOn(l[0])) return; var n = l[4].filter(function (q) { return q[0] === um && facOk(q[5]); }).length; if (n) c.push([l, n]); });
      show('<b class="gm-tz">' + esc(D.z[um][0]) + '</b>' + c.slice(0, 6).map(function (x) { return '<span class="gm-tn"><i style="background:' + colOf(x[0][0]) + '"></i>' + esc(x[0][1]) + '<em>' + nf(x[1]) + '</em></span>'; }).join('') +
        '<small>Click to open the zone</small>', e.clientX, e.clientY);
      return;
    }
    var tp = tip(); if (tp) tp.hidden = true;
  });
  root.addEventListener('pointerup', function (e) {
    var d = drag; drag = null; if (!d) return;
    if (d.moved) { save(); return; }
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var p = el && el.closest('.wm-p');
    if (p) { S.pin = { ref: p.dataset.p }; show(card(p.dataset.p), e.clientX, e.clientY, true); return; }   // a click keeps the card, with its links
    if (S.pin) { unpin(); return; }
    var zo = el && el.closest('.gm-zo');
    if (zo && !S.z) { S.z = +zo.dataset.z; V = { s: 1, cx: 50, cy: 50 * AR }; unpin(); render(); }
  });
  root.addEventListener('pointerleave', function () { if (!S.pin) { var tp = tip(); if (tp) tp.hidden = true; } });
  root.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { unpin(); return; }
    if (!e.target.closest('.wm-map')) return;
    var st = 8 / V.s, k = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (k) { V.cx += k[0]; V.cy += k[1]; draw(); save(); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') zoom(1.6); else if (e.key === '-') zoom(1 / 1.6);
  });
  addEventListener('resize', function () { draw(); });

  Promise.all([fetch('/world-map/data/world.json').then(function (r) { return r.json(); }), fetch(MP + 'mini.json').then(function (r) { return r.json(); }),
    fetch(MP + 'zones.json').then(function (r) { return r.json(); }).catch(function () { return null; })]).then(function (r) {
    D = r[0]; MINI = r[1]; ZO = r[2];
    mine = (window.WSNPC && WSNPC.fac && WSNPC.fac()) || ''; if (!P.has('f')) S.f = mine;
    for (var k in MINI.t) MINI.t[k] = new Set(MINI.t[k]);
    render();
  }).catch(function () { root.innerHTML = '<p class="gm-meta">The map did not load. Try again in a moment.</p>'; });
})();
