// Gathering map (5 Dec, idea #1 from the wowf.io study): every herb and ore spot on WoW Forever, zone by zone.
// The zone's own map, and the game's minimap pictures (real terrain) fading in as you zoom in. Dots coloured per herb;
// with your jj Snapshot file each herb's skill is coloured like the game (orange / yellow / green / grey) and the
// list starts with what still gives you points. Prices: the site's hourly auction house prices for your realm.
// Data: /gathering-map/data/nodes.json (scripts/gather_map.py). Zone pictures: the Level route's maps/ and maps/t/.
// Opens on both continents (Jun, 5 Dec: "should it not show both continents"): every spot of what you picked across
// Kalimdor and the Eastern Kingdoms; hover a zone for its count, click it to open the zone.
// The map itself (ocean, real ground, painted map switch, zone shapes, names, open-zone frame) is the site's shared map: mapbase.js.
(function () {
  'use strict';
  var root = document.getElementById('gm'); if (!root) return;
  var MB = window.WSMAP, ICON = 'https://wow.zamimg.com/images/wow/icons/medium/', AR = MB.AR, CONT = MB.CONT, MINI = null;   // the shared map (mapbase.js)
  var COL = ['#ffd23f', '#ff5a5f', '#4cc9f0', '#80ed99', '#c77dff', '#ff9f1c', '#f15bb5', '#e9ecef'];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nf = function (n) { return Number(n).toLocaleString('en-US'); }, f2 = function (v) { return (+v).toFixed(2); };
  var cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  function coin(c) {
    c = Math.round(c || 0); var g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100;
    return '<span class="coin">' + (g ? '<span class="g">' + g + '<span class="u"></span></span>' : '') + (s ? '<span class="s">' + s + '<span class="u"></span></span>' : '') +
      (k && !g ? '<span class="c">' + k + '<span class="u"></span></span>' : '') + '</span>';
  }
  function ic(name, fb) { return '<img class="gm-ic" src="' + ICON + esc(name || fb) + '.jpg" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">'; }

  var D = null, PRICE = {}, SKILL = { herb: null, ore: null }, LOADED = false;
  function cpx(um, x, y) {   // a zone spot (0-100) -> its continent picture's pixels
    var b = MINI.um[um], c = CONT[D.z[um][1]]; if (!b || !c) return null;
    var Y = b[4] - x / 100 * (b[4] - b[2]), X = b[3] - y / 100 * (b[3] - b[1]);
    return [(c.L - Y) / c.W * 1002, (c.T - X) / c.H * 668];
  }
  var P = new URLSearchParams(location.search);
  var S = { p: P.get('p') === 'ore' ? 'ore' : 'herb', z: +P.get('z') || 0, on: (P.get('n') || '').split(',').filter(Boolean), hov: -1, picked: !!P.get('n'), zPicked: !!P.get('z') };   // z 0: both continents
  var V = { s: 1, cx: 50, cy: 50 * AR };   // map view: zoom and centre (map units: 0-100 across, 0-66.7 down)

  // ---------------------------------------------------------------- your skill: orange / yellow / green / grey, as the game colours a node
  function tier(req) {
    var sk = SKILL[S.p]; if (req == null) return 'new'; if (sk == null) return '';
    return sk < req ? 'no' : sk < req + 25 ? 'or' : sk < req + 50 ? 'ye' : sk < req + 100 ? 'gr' : 'gy';
  }
  var TIER = { no: 'Needs more skill', or: 'Always a skill point', ye: 'Usually a skill point', gr: 'Sometimes a skill point', gy: 'No more skill points', new: 'New in WoW Forever' };
  function kindNodes() { var out = []; D.n.forEach(function (n, i) { if (n[2] === S.p) out.push(i); }); return out; }
  // one spot can grow several herbs or ores (the game picks one each time), so a zone's number is its spots, not the sum of its rows: Burning
  // Steppes said 1,441 ore spots for 225 dots on its map (24 Dec). Spots under half a map unit apart are the same one (the data has them 0.1-0.4 apart)
  function spotKey(x, y) { return (Math.round(x * 2) / 2) + ',' + (Math.round(y * 2) / 2); }
  var SEEN = {};
  function spots(um, l) {
    if (!+um) return Object.keys(D.z).reduce(function (n, u) { return n + spots(u, l); }, 0);
    var id = um + ':' + l.join(); if (SEEN[id] != null) return SEEN[id];
    var at = {}, n = 0, d = D.d[um] || {};
    l.forEach(function (i) { var p = d[i] || []; for (var k = 0; k + 1 < p.length; k += 2) { var key = spotKey(p[k], p[k + 1]); if (!at[key]) { at[key] = 1; n++; } } });
    return SEEN[id] = n;
  }
  function zoneCount(um, i) { if (!+um) return D.all[i] || 0; var z = D.z[um]; return z ? z[2][i] || 0 : 0; }   // um 0: everywhere

  // ---------------------------------------------------------------- which herbs are on: your pick, or what suits you in this zone
  function defaults() {
    var ns = kindNodes().filter(function (i) { return zoneCount(S.z, i); });
    var good = ns.filter(function (i) { var t = tier(D.n[i][3]); return t === 'or' || t === 'ye' || t === 'gr'; });
    var RK = { or: 0, ye: 1, gr: 2 }, rk = function (i) { var t = tier(D.n[i][3]); return t in RK ? RK[t] : 3; };   // most skill points first, then most spots
    var l = (good.length ? good : ns).sort(function (a, b) { return rk(a) - rk(b) || zoneCount(S.z, b) - zoneCount(S.z, a); });
    return l.slice(0, 4).map(function (i) { return D.n[i][0]; });
  }
  function onIdx() { var m = {}; D.n.forEach(function (n, i) { m[n[0]] = i; }); return S.on.map(function (k) { return m[k]; }).filter(function (i) { return i != null && D.n[i][2] === S.p; }); }
  // one meaning per colour (board review 5 Dec): without your file each herb has its own colour; with it, the game's skill colour
  var TCOL = { no: '#e05a4f', or: '#ff9a3d', ye: '#ffd23f', gr: '#5fd16a', gy: '#a39d92', new: '#7cc4ff' };
  function bySkill() { return SKILL[S.p] != null; }
  function colourOf(i) { var l = onIdx(), k = l.indexOf(i); return k < 0 ? null : bySkill() ? TCOL[tier(D.n[i][3])] || COL[0] : COL[k % COL.length]; }

  // ---------------------------------------------------------------- best zones for what you picked (with your skill: only herbs that still give points)
  function pointNodes() { return kindNodes().filter(function (i) { var t = tier(D.n[i][3]); return t === 'or' || t === 'ye' || t === 'gr'; }); }
  // what the list ranks: your picks; else (your file) every herb that still gives you points; else every herb
  function bestFor() { return S.picked ? 'picked' : SKILL[S.p] != null && pointNodes().length ? 'points' : 'all'; }
  // their order: a click on "Spots" or "Worth"; until then by worth when several herbs count (seven gold of Peacebloom stood above
  // Eastern Plaguelands, 24 Dec), and by spots for one herb, for skill points and without prices
  function zoneBy() { return !Object.keys(PRICE).length ? 'n' : S.by || (bestFor() === 'points' || bestFor() === 'picked' && onIdx().length < 2 ? 'n' : 'gold'); }
  // worth: what stands at one time (D.u, about 1 in 6 herb spots, 1 in 4 ore spots: scripts/gather_map.py standing()), what one pick gives on average (D.n[i][8]: 2 herbs, 3 ore), at today's price. Not in it
  // unless it is all you picked: the zone's one Black Lotus, worth more than everything else in Winterspring or Silithus together (board, 24 Dec)
  function bestZones() {
    var by = zoneBy(), w = bestFor(), l = w === 'picked' ? onIdx() : w === 'points' ? pointNodes() : kindNodes(); if (!l.length) l = kindNodes();
    return Object.keys(D.z).map(function (um) {
      var n = spots(um, l), gold = 0, up = 0, lotus = false;
      l.forEach(function (i) { var c = ((D.u || {})[um] || {})[i] || 0; up += c; if (l.length > 1 && c && D.n[i][1] === 'Black Lotus') lotus = true; else gold += c * (D.n[i][8] || 1) * (PRICE[D.n[i][4]] || 0); });
      return { um: +um, lotus: lotus, n: n, up: Math.max(1, Math.round(up)), gold: Math.round(gold), name: D.z[um][0], cont: D.z[um][1] };
    }).filter(function (z) { return z.n > 0; }).sort(function (a, b) { return b[by] - a[by] || b.n - a.n; });
  }

  // ---------------------------------------------------------------- draw
  function save() {
    var q = new URLSearchParams(); if (S.p === 'ore') q.set('p', 'ore'); if (S.z) q.set('z', S.z); if (S.picked) q.set('n', S.on.join(','));
    history.replaceState(null, '', location.pathname + '?' + q);
  }
  function render() {
    var zs = bestZones();
    if (S.z && (!D.z[S.z] || !kindNodes().some(function (i) { return zoneCount(S.z, i); }))) S.z = 0;   // no such zone (or none of these in it): both continents
    if (!S.picked) S.on = defaults();
    zs = bestZones();
    var by = zoneBy(), max = zs.length ? zs[0][by] || 1 : 1, z = S.z ? D.z[S.z] : ['both continents'], tot = spots(S.z, kindNodes());
    var rows = kindNodes().map(function (i) {
      var n = D.n[i], c = zoneCount(S.z, i), col = colourOf(i), t = tier(n[3]), pr = PRICE[n[4]];
      return '<li class="gm-row' + (col ? ' on' : '') + (c ? '' : ' none') + '" data-i="' + i + '" style="--c:' + (col || 'transparent') + '"' + (c ? '' : ' title="None in ' + esc(z[0]) + '"') + '>' +
        '<button type="button" class="gm-tog" aria-pressed="' + !!col + '" title="' + (col ? 'Hide' : 'Show') + ' ' + esc(n[1]) + ' on the map"><i class="gm-sw"></i>' + ic(n[5], S.p === 'herb' ? 'trade_herbalism' : 'trade_mining') +
        '<span class="gm-nm">' + esc(n[1]) + '</span></button>' +
        '<span class="gm-sk ' + t + '" title="' + esc(t ? TIER[t] : 'Skill needed') + '">' + (n[3] == null ? 'New' : n[3]) + '</span>' +
        '<span class="gm-n" title="' + (S.z ? 'Spots in ' + esc(z[0]) : 'Spots on both continents') + '">' + (c ? nf(c) : '–') + '</span>' +
        '<span class="gm-pr" title="What one costs on your auction house now">' + (pr ? coin(pr) : '') + '</span></li>';
    }).join('');
    var sk = SKILL[S.p], who = sk != null ? 'Your ' + (S.p === 'herb' ? 'Herbalism' : 'Mining') + ' <b>' + sk + '</b>' : LOADED ? 'Your character has no ' + (S.p === 'herb' ? 'Herbalism' : 'Mining') : '<button type="button" class="gm-load" data-ws-files>Load your game files</button> to color skills for you';
    if (sk != null) {   // the next herb or ore your skill opens (from the ranked list: "the next herb to aim for")
      var nx = kindNodes().filter(function (i) { return D.n[i][3] != null && D.n[i][3] > sk; }).sort(function (a, b) { return D.n[a][3] - D.n[b][3]; })[0];
      if (nx != null) who += ' <span class="gm-next">· next: <b>' + esc(D.n[nx][1]) + '</b> at ' + D.n[nx][3] + '</span>';
    }
    var zl = zs.slice(0, 10).map(function (x) {
      return '<li><button type="button" class="gm-zb' + (x.um === S.z ? ' cur' : '') + '" data-z="' + x.um + '" title="About ' + nf(x.up) + ' of ' + nf(x.n) + ' spots ' + (x.up === 1 ? 'is' : 'are') + ' up at a time' + (x.lotus && x.gold ? '. One may be a Black Lotus: not counted in Worth' : '') + '"><span class="gm-zn">' + esc(x.name) + '</span>' +
        '<span class="gm-bar"><i style="width:' + f2(x[by] / max * 100) + '%"></i></span><span class="gm-zc">' + nf(x.n) + '</span>' +
        (x.gold ? '<span class="gm-zg">' + coin(x.gold) + '</span>' : '') + '</button></li>';
    }).join('');
    // one head over each column of zones: the row is as wide as the list, what does not fit wraps out of sight (gather.css .gm-bh)
    var hb = function (k, word, tip, c) { return '<button type="button" data-by="' + k + '" class="' + c + (by === k ? ' gm-by' : '') + '" title="' + tip + (by === k ? '. Sorted by it' : '. Click to sort by it') + '">' + word + '</button>'; };
    var bh = [0, 1, 2].map(function (i) { return '<div' + (i ? ' aria-hidden="true"' : '') + '><span></span><i></i>' + hb('n', 'Spots', 'How many spots a zone has. Most are empty at any one time', 'gm-bn') +
      (Object.keys(PRICE).length ? hb('gold', 'Worth', 'What is up at one time, at today\'s price. ' + (S.p === 'herb' ? 'A herb gives 2 on average' : 'A vein gives 3 ore on average, a small one 1 or 2'), 'gm-bg') : '<i></i>') + '</div>'; }).join('').replace(/(aria-hidden="true">.*)/, function (m) { return m.replace(/<button /g, '<button tabindex="-1" '); });
    var keep = root.querySelector('.gm-mv');
    root.innerHTML =
      '<header class="ws-ph"><span class="ws-crest" aria-hidden="true">' + ic(S.p === 'herb' ? 'trade_herbalism' : 'trade_mining') + '</span><div><h1>Gathering map</h1>' +
      '<p class="ws-pl">' + nf(D.total) + ' herb and ore spots from the game\'s own data, on its real ground</p></div></header>' +
      '<div class="ws-prow"><div class="gm-tabs" role="tablist">' + [['herb', 'Herbalism', 'trade_herbalism'], ['ore', 'Mining', 'trade_mining']].map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (S.p === t[0]) + '" data-p="' + t[0] + '">' + ic(t[2]) + t[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="gm-body"><aside class="gm-side' + (Object.keys(PRICE).length ? ' has-pr' : '') + '"><div class="gm-you">' + who + '</div>' +
      '<div class="gm-lh" aria-hidden="true"><span>' + (S.p === 'herb' ? 'Herb' : 'Ore') + '</span><span title="Skill needed">Skill</span>' + (S.z ? '<span title="Spots in this zone">Here</span>' : '<span title="Spots on both continents">All</span>') + '<span title="What one costs on your auction house now">' + (Object.keys(PRICE).length ? 'AH' : '') + '</span></div>' +
      '<ul class="gm-list" aria-label="' + (S.p === 'herb' ? 'Herbs' : 'Ores') + '">' + rows + '</ul>' +
      (bySkill() ? '<p class="gm-key">Dots and skills in the game\'s colors: <i style="--k:' + TCOL.or + '"></i>always a point <i style="--k:' + TCOL.ye + '"></i>usually <i style="--k:' + TCOL.gr + '"></i>sometimes <i style="--k:' + TCOL.gy + '"></i>none</p>' : '') + '</aside>' +
      '<div class="gm-main"><div class="gm-zl">' + (S.z ? '<button type="button" class="gm-back" data-z="0" title="Show both continents">&larr; Both continents</button><b>' + esc(z[0]) + '</b>'
        : '<b>Kalimdor <i>&amp;</i> Eastern Kingdoms</b>') + '<span>' + nf(tot) + ' ' + (S.p === 'herb' ? 'herb' : 'ore') + ' spots' + (S.z ? '' : ' · ' + (matchMedia('(pointer: coarse)').matches ? 'tap' : 'click') + ' a zone') + '</span></div>' +
      '<figure class="gm-map' + (S.z ? '' : ' world') + '" tabindex="0" aria-label="Map of ' + esc(z[0]) + '"><div class="gm-mv"></div>' +
      MB.lookSwitch() +
      '<div class="gm-zbtn"><button type="button" data-zoom="1" aria-label="Zoom in">+</button><button type="button" data-zoom="-1" aria-label="Zoom out">&minus;</button></div>' +
      '<div class="gm-tip" role="tooltip" hidden></div><p class="gm-hint">Scroll or + to zoom · drag to move</p></figure>' +
      '<section class="gm-best"><h2>Best zones <span>' + ({ picked: 'for what you picked', points: 'for ' + (S.p === 'herb' ? 'herbs' : 'ores') + ' that still give you points', all: 'for all ' + (S.p === 'herb' ? 'herbs' : 'ores') })[bestFor()] + '</span></h2><div class="gm-bh">' + bh + '</div><ol>' + zl + '</ol></section></div></div>';
    var sig = S.p + ':' + S.z; POP = sig !== lastSig; lastSig = sig; WSIG = '';   // a new zone or tab: the dots pop in once (not on every zoom or drag)
    var mv = root.querySelector('.gm-mv'); if (keep && keep.firstChild && mv) { mv.dataset.sig = keep.dataset.sig; mv.appendChild(keep.firstChild); }   // the map itself stays (made again it flashed: Jun 5 Dec)
    draw(); save();
  }
  var POP = false, lastSig = '';
  function boxAR() { var m = root.querySelector('.gm-mv'); return !S.z && m && m.clientWidth ? m.clientHeight / m.clientWidth : AR; }   // both continents: a band of sea above and below
  function view() {
    var W = 100 / V.s, H = W * boxAR();
    if (S.z) MB.zonePan(V);   // a zone: drag past its edge too (Jun 5 Dec)
    else { V.cx = cl(V.cx, W / 2, 100 - W / 2); V.cy = H >= 100 * AR ? 50 * AR : cl(V.cy, H / 2, 100 * AR - H / 2); }
    return [V.cx - W / 2, V.cy - H / 2, W, H];
  }
  var WSIG = '';
  function base(mv, sig, html, cls) {   // the map under the dots: made once per view (both continents, or one zone), then only changed in place
    var svg = mv.firstChild;
    if (!svg || mv.dataset.sig !== sig) { mv.innerHTML = '<svg class="' + cls + '" preserveAspectRatio="xMidYMid slice">' + html + '</svg>'; svg = mv.firstChild; mv.dataset.sig = sig; WSIG = ''; }
    return svg;
  }
  function world(mv) {   // both continents: one path per herb (round dots that keep their size on screen) over the shared map's zones to click
    var vb = view(), sig = S.p + '|' + S.on.join(',') + '|' + S.hov + '|' + bySkill() + '|' + Object.keys(SKILL).map(function (k) { return SKILL[k]; });
    var svg = base(mv, 'w', (function () { var wb = MB.world(D.z); return wb.base + '<g class="gm-wdots"></g>' + wb.labels; })(), 'gm-world');   // names on top: a dot never hides one
    svg.setAttribute('viewBox', vb.map(f2).join(' ')); svg.style.setProperty('--dw', dotW());
    if (WSIG !== sig) {
      WSIG = sig;
      var on = onIdx(), h = '';
      [1, 0].forEach(function (k) {
        var g = '';
        on.forEach(function (i) {
          var d = '';
          Object.keys(D.d).forEach(function (um) {
            if (!D.z[um] || D.z[um][1] !== k) return; var pts = D.d[um][i]; if (!pts) return;
            for (var j = 0; j + 1 < pts.length; j += 2) { var q = cpx(um, pts[j], pts[j + 1]); if (q) d += 'M' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + 'h0'; }
          });
          if (d) g += '<g class="gm-wg' + (S.hov >= 0 && S.hov !== i ? ' dim' : '') + '" data-n="' + i + '"><path class="gm-wh" d="' + d + '"/><path class="gm-wr" d="' + d + '"/><path class="gm-wd" stroke="' + colourOf(i) + '" d="' + d + '"/></g>';
        });
        h += MB.box(k) + g + '</svg>';
      });
      var wd = svg.querySelector('.gm-wdots'); wd.innerHTML = h;
      svg.classList.toggle('gm-pop', POP); POP = false;
    }
    MB.ground(svg, vb, V.s);
  }
  function dotW() { var w = (root.querySelector('.gm-mv') || {}).clientWidth || 800; return f2(Math.min(w < 600 ? 7 : 9, (w < 600 ? 2.2 : 3.2) + (V.s - 1) * (w < 600 ? .7 : 1))) + 'px'; }   // ~3 px across both continents, growing as you zoom in (to 9 px)
  function draw() {
    var mv = root.querySelector('.gm-mv'); if (!mv) return;
    if (!S.z) { world(mv); root.querySelectorAll('.gm-zbtn button').forEach(function (bt) { bt.disabled = +bt.dataset.zoom > 0 ? V.s >= MB.maxZoom(S.z) : !S.z && V.s <= 1; }); return; }
    var vb = view(), zv = MB.zone(S.z, vb), fade = zv.ground ? 1 : 0;   // the real ground (the game's own 512 px tiles) or the zone's painted map
    var svg = base(mv, 'z' + S.z, '<g class="gm-zbase"></g><g class="gm-dots"></g>', 'gm-zone');
    svg.setAttribute('viewBox', vb.map(f2).join(' ')); MB.patch(svg.querySelector('.gm-zbase'), zv.h + MB.zoneFrame(S.z, D.z));
    var w = mv.clientWidth || 800, r = (w < 600 ? 3 : 4.2) * vb[2] / w, sw = (w < 600 ? 1 : 1.4) * (fade > .3 ? 1.5 : 1) * vb[2] / w;   // dots stay the same size on screen
    // one spot can grow several herbs or ores (the game picks one each time): those spots are split pies
    var at = {}, keys = [];
    onIdx().forEach(function (i) {
      var pts = (D.d[S.z] || {})[i]; if (!pts) return;
      for (var k = 0; k + 1 < pts.length; k += 2) {
        var key = spotKey(pts[k], pts[k + 1]);
        if (!at[key]) { at[key] = []; keys.push(key); } if (at[key].indexOf(i) < 0) at[key].push(i);
      }
    });
    var g = '';
    keys.forEach(function (key, k) {
      var l = at[key], xy = key.split(','), x = +xy[0], y = +xy[1] * AR, dim = S.hov >= 0 && l.indexOf(S.hov) < 0 ? ' dim' : '';
      var st = POP ? ' style="animation-delay:' + (k * 53 % 320) + 'ms"' : '';
      if (l.length === 1) { g += '<circle class="gm-d' + dim + '"' + st + ' data-n="' + l[0] + '" cx="' + f2(x) + '" cy="' + f2(y) + '" r="' + f2(r) + '" fill="' + colourOf(l[0]) + '" stroke-width="' + f2(sw) + '"/>'; return; }
      var p = '';
      l.forEach(function (i, j) {
        var a0 = j / l.length * 2 * Math.PI - Math.PI / 2, a1 = (j + 1) / l.length * 2 * Math.PI - Math.PI / 2;
        p += '<path d="M' + f2(x) + ' ' + f2(y) + 'L' + (x + r * Math.cos(a0)).toFixed(3) + ' ' + (y + r * Math.sin(a0)).toFixed(3) + 'A' + f2(r) + ' ' + f2(r) + ' 0 0 1 ' +
          (x + r * Math.cos(a1)).toFixed(3) + ' ' + (y + r * Math.sin(a1)).toFixed(3) + 'Z" fill="' + colourOf(i) + '"/>';
      });
      g += '<g class="gm-d gm-pie' + dim + '"' + st + ' data-n="' + l.join(',') + '">' + p + '<circle cx="' + f2(x) + '" cy="' + f2(y) + '" r="' + f2(r) + '" fill="none" stroke-width="' + f2(sw) + '"/></g>';
    });
    var dg = svg.querySelector('.gm-dots'); dg.setAttribute('class', 'gm-dots' + (POP ? ' gm-pop' : '') + (fade > .3 ? ' gm-zin' : '')); POP = false;   // on the real ground: dark rim, soft shadow
    dg.innerHTML = g;
    root.querySelectorAll('.gm-zbtn button').forEach(function (bt) { bt.disabled = +bt.dataset.zoom > 0 ? V.s >= MB.maxZoom(S.z) : !S.z && V.s <= 1; });
  }
  function zoom(f, fx, fy) {   // f: factor; fx, fy: the point under the mouse (0-1 of the map box), kept still
    var vb = view();
    if (S.z && V.s * f < MB.ZMIN - 1e-6) {   // zoomed out past the zone: both continents, at the same place
      var o = MB.zoneOut(S.z, vb); if (!o) return;
      S.z = 0; S.zPicked = false; tip().hidden = true; if (!S.picked) S.on = []; var nv = { s: cl(o.s * Math.max(f, .62), 1, 16), cx: o.cx, cy: o.cy }; render(); V = nv; draw(); save(); return;
    }
    var s2 = cl(V.s * f, S.z ? MB.ZMIN : 1, MB.maxZoom(S.z)); if (s2 === V.s) return;
    fx = fx == null ? .5 : fx; fy = fy == null ? .5 : fy;
    var ax = vb[0] + fx * vb[2], ay = vb[1] + fy * vb[3];
    V.s = s2; var W = 100 / s2, H = W * boxAR();
    V.cx = ax - (fx - .5) * W; V.cy = ay - (fy - .5) * H; draw();
  }

  // ---------------------------------------------------------------- hover and click
  var tip = function () { return root.querySelector('.gm-tip'); };
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-p],[data-by],[data-z],[data-zoom],[data-look],.gm-tog'); if (!t || t.classList.contains('gm-zo')) return;   // zones open on pointerup
    if (t.dataset.look) {
      MB.look(t.dataset.look);
      root.querySelectorAll('[data-look]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.look === MB.look())); });
      if (V.s > MB.maxZoom(S.z)) zoom(MB.maxZoom(S.z) / V.s); else draw(); return;
    }
    if (t.dataset.p) { if (t.dataset.p !== S.p) { S.p = t.dataset.p; S.picked = false; S.on = []; V = { s: 1, cx: 50, cy: 50 * AR }; render(); } return; }
    if (t.dataset.by) { S.by = t.dataset.by; var kv = V; render(); V = kv; draw(); root.querySelector('.gm-bh [data-by="' + S.by + '"]').focus({ preventScroll: true }); return; }
    if (t.dataset.z) { S.z = +t.dataset.z; S.zPicked = !!S.z; tip().hidden = true; if (!S.picked) S.on = []; V = { s: 1, cx: 50, cy: 50 * AR }; render(); return; }
    if (t.dataset.zoom) { zoom(+t.dataset.zoom > 0 ? 1.6 : 1 / 1.6); return; }
    var i = +t.closest('.gm-row').dataset.i, k = D.n[i][0], at = S.on.indexOf(k);
    S.picked = true; if (at >= 0) S.on.splice(at, 1); else S.on.push(k);
    var keepV = V; render(); V = keepV; draw();
  });
  root.addEventListener('mouseover', function (e) {
    var r = e.target.closest('.gm-row');
    var i = r && r.classList.contains('on') ? +r.dataset.i : -1;
    if (i !== S.hov) { S.hov = i; draw(); }
  });
  root.addEventListener('mouseleave', function () { if (S.hov >= 0) { S.hov = -1; draw(); } });
  root.addEventListener('pointerout', function (e) {   // the card goes when the mouse leaves the map (it stayed over the dots before)
    var to = e.relatedTarget; if (e.target.closest('.gm-map') && !(to && to.closest && to.closest('.gm-map'))) { var t = tip(); if (t) t.hidden = true; }
  });
  root.addEventListener('wheel', function (e) {
    var m = e.target.closest('.gm-map'); if (!m) return;
    e.preventDefault(); var bx = m.getBoundingClientRect();
    zoom(e.deltaY < 0 ? 1.25 : 1 / 1.25, (e.clientX - bx.left) / bx.width, (e.clientY - bx.top) / bx.height);
  }, { passive: false });
  root.addEventListener('dblclick', function (e) {
    var m = e.target.closest('.gm-map'); if (!m) return; var bx = m.getBoundingClientRect();
    zoom(2, (e.clientX - bx.left) / bx.width, (e.clientY - bx.top) / bx.height);
  });
  var drag = null;
  root.addEventListener('pointerdown', function (e) {
    var m = e.target.closest('.gm-map'); if (!m || e.target.closest('button')) return;
    drag = { x: e.clientX, y: e.clientY, cx: V.cx, cy: V.cy, w: m.getBoundingClientRect().width, moved: false }; m.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', function (e) {
    var m = e.target.closest('.gm-map');
    if (drag) {
      var k = 100 / V.s / drag.w, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      V.cx = drag.cx - dx * k; V.cy = drag.cy - dy * k; draw(); return;
    }
    var c = e.target.closest('.gm-d'), tp = tip(); if (!tp) return;
    var zo = e.target.closest('.gm-zo');
    if (zo && m) {   // both continents: the zone under the mouse, how many of what you picked, and that a click opens it
      var um = zo.dataset.z, n = 0, by = onIdx().map(function (i) { var k = zoneCount(um, i); n += k; return [i, k]; }).filter(function (x) { return x[1]; }).sort(function (a, b) { return b[1] - a[1]; });
      tp.innerHTML = '<b class="gm-tz">' + esc(D.z[um][0]) + '</b>' + by.slice(0, 5).map(function (x) {
        return '<span class="gm-tn"><i style="background:' + colourOf(x[0]) + '"></i>' + esc(D.n[x[0]][1]) + '<em>' + nf(x[1]) + '</em></span>'; }).join('') +
        (n ? '' : '<span class="gm-tn">None of what you picked</span>') + '<small>Click to open the zone</small>';
      tp.hidden = false; var bz = m.getBoundingClientRect(), tw2 = tp.offsetWidth, th2 = tp.offsetHeight, mx2 = e.clientX - bz.left, my2 = e.clientY - bz.top;
      if (!S.z && V.s < 1.2) {   // whole map: the card sits at the top of the other continent, next to the gap, so it never covers the one you look at
        tp.style.left = (D.z[um][1] === 1 ? bz.width / 2 + 12 : bz.width / 2 - 12 - tw2) + 'px'; tp.style.top = '12px';
      } else {   // zoomed in: beside the mouse, on the side away from the zone's middle
        var zb = zo.getBoundingClientRect(), left = e.clientX < zb.left + zb.width / 2;
        tp.style.left = cl(left ? mx2 - 22 - tw2 : mx2 + 22, 6, bz.width - tw2 - 6) + 'px'; tp.style.top = cl(my2 - th2 / 2, 6, bz.height - th2 - 6) + 'px';
      }
      return;
    }
    if (!c || !m) { tp.hidden = true; return; }
    var ids = c.dataset.n.split(',').map(Number), bx = m.getBoundingClientRect(), ci = c.tagName === 'circle' ? c : c.querySelector('circle');
    var line = function (i) {
      var n = D.n[i], t = tier(n[3]), pr = PRICE[n[4]];
      return '<span class="gm-tl">' + ic(n[5], S.p === 'herb' ? 'trade_herbalism' : 'trade_mining') + '<span><b>' + esc(n[1]) + '</b><em>' + (n[3] == null ? 'New in WoW Forever' : 'Skill ' + n[3] + (t && t !== 'new' ? ' · ' + TIER[t] : '')) +
        (pr ? ' · ' + coin(pr) : '') + '</em></span></span>';
    };
    tp.innerHTML = (ids.length > 1 ? '<small class="gm-tor">One of these grows here</small>' : '') + ids.map(line).join('') +
      '<small>' + (+ci.getAttribute('cx')).toFixed(1) + ', ' + (+ci.getAttribute('cy') / AR).toFixed(1) + '</small>';
    tp.hidden = false;   // beside the mouse, always inside the map (flips left near the right edge)
    var tw = tp.offsetWidth, th = tp.offsetHeight, mx = e.clientX - bx.left, my = e.clientY - bx.top;
    tp.style.left = (mx + 14 + tw > bx.width - 6 ? mx - 14 - tw : mx + 14) + 'px';
    tp.style.top = cl(my - th / 2, 6, bx.height - th - 6) + 'px';
  });
  root.addEventListener('pointerup', function (e) {
    // both continents: a press and release without a drag on a zone opens it (the map holds the pointer, so the click lands on the map, not the zone)
    var d = drag; drag = null; if (!d || d.moved) return;   // in a zone too: a dimmed neighbour opens
    var el = document.elementFromPoint(e.clientX, e.clientY), zo = el && el.closest('.gm-zo'); if (!zo) return;
    S.z = +zo.dataset.z; S.zPicked = true; tip().hidden = true; if (!S.picked) S.on = []; V = { s: 1, cx: 50, cy: 50 * AR }; render();
  });
  root.addEventListener('keydown', function (e) {
    if (!e.target.closest('.gm-map')) return;
    var st = 8 / V.s, k = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (k) { V.cx += k[0]; V.cy += k[1]; draw(); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') zoom(1.6); else if (e.key === '-') zoom(1 / 1.6);
  });
  addEventListener('resize', function () { draw(); });

  // ---------------------------------------------------------------- your game file (jj Snapshot: skills) and today's prices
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
      var sk = (db && db.skills) || {};
      var h = sk.Herbalism != null ? +sk.Herbalism : null, o = sk.Mining != null ? +sk.Mining : null;
      if (LOADED && h === SKILL.herb && o === SKILL.ore) return; LOADED = !!db;
      SKILL = { herb: h, ore: o }; if (D) { if (!S.picked) S.on = []; render(); }
    }).catch(function () {});
  }
  // (a few cheap ones are not the price: the same number as on the item's page and in the Auction house, 24 Dec)
  function prices() {
    if (!window.wsRaw || !window.wsLevel) return;
    wsRaw().then(function (r) {
      if (!r || !r.items) return;
      D.n.forEach(function (n) { var x = r.items[n[4]]; if (x && x[0]) PRICE[n[4]] = wsLevel(n[4], r) || x[0]; });
      if (D) { var keepV = V; render(); V = keepV; draw(); }
    }).catch(function () {});
  }

  Promise.all([fetch('/gathering-map/data/nodes.json').then(function (r) { return r.json(); }), MB.load()]).then(function (r) {
    D = r[0]; MINI = r[1].MINI;
    D.all = {}; for (var zz in D.z) for (var ii in D.z[zz][2]) D.all[ii] = (D.all[ii] || 0) + D.z[zz][2][ii];
    D.total = ['herb', 'ore'].reduce(function (n, k) { return n + spots(0, D.n.map(function (x, i) { return i; }).filter(function (i) { return D.n[i][2] === k; })); }, 0);
    render(); game(); prices();
    addEventListener('ws-files', game); addEventListener('ws-house', function () { PRICE = {}; prices(); });
  }).catch(function () { root.innerHTML = '<p class="gm-meta">The map did not load. Try again in a moment.</p>'; });
})();
