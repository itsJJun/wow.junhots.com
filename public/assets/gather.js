// Gathering map (5 Dec, idea #1 from the wowf.io study): every herb and ore spot on WoW Forever, zone by zone.
// The zone's own map, and the game's minimap pictures (real terrain) fading in as you zoom in. Dots coloured per herb;
// with your Gear Snapshot file each herb's skill is coloured like the game (orange / yellow / green / grey) and the
// list starts with what still gives you points. Prices: the site's hourly auction house prices for your realm.
// Data: /gathering-map/data/nodes.json (scripts/gather_map.py). Zone pictures: the Level route's maps/ and maps/t/.
// Opens on both continents (Jun, 5 Dec: "should it not show both continents"): every spot of what you picked across
// Kalimdor and the Eastern Kingdoms; hover a zone for its count, click it to open the zone.
(function () {
  'use strict';
  var root = document.getElementById('gm'); if (!root) return;
  var MP = '/level-route/data/maps/', ICON = 'https://wow.zamimg.com/images/wow/icons/medium/', TS = 533.3333333, AR = 2 / 3;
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

  var D = null, MINI = null, ZO = null, PRICE = {}, SKILL = { herb: null, ore: null };
  // both continents side by side: the game's continent maps (1002 x 668), each cropped to its land. Continent edges in world
  // units from the classic WorldMapArea (checked 5 Dec: every zone's outline sits inside its projected zone box)
  var CONT = { 1: { m: 1414, W: 36799.81, H: 24533.2, L: 17066.6, T: 12799.9, x0: 282, ox: 0, name: 'Kalimdor' },
    0: { m: 1415, W: 35199.9, H: 23466.6, L: 16000, T: 7466.6, x0: 262, ox: 50, name: 'Eastern Kingdoms' } };
  var CY0 = 15, CW = 480, CH = 640, OV = 6;   // the crop of each continent picture: x0..x0+480, 15..655 -> 50 x 66.7 map units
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
  var TCOL = { no: '#e05a4f', or: '#ff9a3d', ye: '#ffd23f', gr: '#5fd16a', gy: '#a39d92', new: '#b48cf0' };
  function bySkill() { return SKILL[S.p] != null; }
  function colourOf(i) { var l = onIdx(), k = l.indexOf(i); return k < 0 ? null : bySkill() ? TCOL[tier(D.n[i][3])] || COL[0] : COL[k % COL.length]; }

  // ---------------------------------------------------------------- best zones for what you picked (with your skill: only herbs that still give points)
  function pointNodes() { return kindNodes().filter(function (i) { var t = tier(D.n[i][3]); return t === 'or' || t === 'ye' || t === 'gr'; }); }
  // what the list ranks: your picks; else (your file) every herb that still gives you points; else every herb
  function bestFor() { return S.picked ? 'picked' : SKILL[S.p] != null && pointNodes().length ? 'points' : 'all'; }
  function bestZones() {
    var w = bestFor(), l = w === 'picked' ? onIdx() : w === 'points' ? pointNodes() : kindNodes(); if (!l.length) l = kindNodes();
    return Object.keys(D.z).map(function (um) {
      var n = 0, gold = 0;
      l.forEach(function (i) { var c = zoneCount(um, i); n += c; gold += c * (PRICE[D.n[i][4]] || 0); });
      return { um: +um, n: n, gold: gold, name: D.z[um][0], cont: D.z[um][1] };
    }).filter(function (z) { return z.n > 0; }).sort(function (a, b) { return b.n - a.n; });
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
    var max = zs.length ? zs[0].n : 1, z = S.z ? D.z[S.z] : ['both continents'], tot = 0;
    kindNodes().forEach(function (i) { tot += zoneCount(S.z, i); });
    var rows = kindNodes().map(function (i) {
      var n = D.n[i], c = zoneCount(S.z, i), col = colourOf(i), t = tier(n[3]), pr = PRICE[n[4]];
      return '<li class="gm-row' + (col ? ' on' : '') + (c ? '' : ' none') + '" data-i="' + i + '" style="--c:' + (col || 'transparent') + '"' + (c ? '' : ' title="None in ' + esc(z[0]) + '"') + '>' +
        '<button type="button" class="gm-tog" aria-pressed="' + !!col + '" title="' + (col ? 'Hide' : 'Show') + ' ' + esc(n[1]) + ' on the map"><i class="gm-sw"></i>' + ic(n[5], S.p === 'herb' ? 'trade_herbalism' : 'trade_mining') +
        '<span class="gm-nm">' + esc(n[1]) + '</span></button>' +
        '<span class="gm-sk ' + t + '" title="' + esc(t ? TIER[t] : 'Skill needed') + '">' + (n[3] == null ? 'New' : n[3]) + '</span>' +
        '<span class="gm-n" title="' + (S.z ? 'Spots in ' + esc(z[0]) : 'Spots on both continents') + '">' + (c ? nf(c) : '–') + '</span>' +
        '<span class="gm-pr" title="Cheapest on your auction house now">' + (pr ? coin(pr) : '') + '</span></li>';
    }).join('');
    var sk = SKILL[S.p], who = sk != null ? 'Your ' + (S.p === 'herb' ? 'Herbalism' : 'Mining') + ' <b>' + sk + '</b>' : '<button type="button" class="gm-load" data-ws-files>Load your game files</button> to colour skills for you';
    if (sk != null) {   // the next herb or ore your skill opens (from the ranked list: "the next herb to aim for")
      var nx = kindNodes().filter(function (i) { return D.n[i][3] != null && D.n[i][3] > sk; }).sort(function (a, b) { return D.n[a][3] - D.n[b][3]; })[0];
      if (nx != null) who += ' <span class="gm-next">· next: <b>' + esc(D.n[nx][1]) + '</b> at ' + D.n[nx][3] + '</span>';
    }
    var zl = zs.slice(0, 10).map(function (x) {
      return '<li><button type="button" class="gm-zb' + (x.um === S.z ? ' cur' : '') + '" data-z="' + x.um + '"><span class="gm-zn">' + esc(x.name) + '</span>' +
        '<span class="gm-bar"><i style="width:' + f2(x.n / max * 100) + '%"></i></span><span class="gm-zc">' + nf(x.n) + '</span>' +
        (x.gold ? '<span class="gm-zg" title="All these spots at today\'s price, one of each">' + coin(x.gold) + '</span>' : '') + '</button></li>';
    }).join('');
    root.innerHTML =
      '<div class="gm-head"><span class="gm-crest">' + ic(S.p === 'herb' ? 'trade_herbalism' : 'trade_mining') + '</span><div><h1>Gathering map</h1>' +
      '<p class="gm-meta">' + nf(D.total) + ' herb and ore spots from the game\'s own data, on its real ground</p></div>' +
      '<div class="gm-tabs" role="tablist">' + [['herb', 'Herbalism', 'trade_herbalism'], ['ore', 'Mining', 'trade_mining']].map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (S.p === t[0]) + '" data-p="' + t[0] + '">' + ic(t[2]) + t[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="gm-body"><aside class="gm-side' + (Object.keys(PRICE).length ? ' has-pr' : '') + '"><div class="gm-you">' + who + '</div>' +
      '<div class="gm-lh" aria-hidden="true"><span>' + (S.p === 'herb' ? 'Herb' : 'Ore') + '</span><span title="Skill needed">Skill</span>' + (S.z ? '<span title="Spots in this zone">Here</span>' : '<span title="Spots on both continents">All</span>') + '<span title="Cheapest on your auction house now">' + (Object.keys(PRICE).length ? 'AH' : '') + '</span></div>' +
      '<ul class="gm-list" aria-label="' + (S.p === 'herb' ? 'Herbs' : 'Ores') + '">' + rows + '</ul>' +
      (bySkill() ? '<p class="gm-key">Dots and skills in the game\'s colours: <i style="--k:' + TCOL.or + '"></i>always a point <i style="--k:' + TCOL.ye + '"></i>usually <i style="--k:' + TCOL.gr + '"></i>sometimes <i style="--k:' + TCOL.gy + '"></i>none</p>' : '') + '</aside>' +
      '<div class="gm-main"><div class="gm-zl">' + (S.z ? '<button type="button" class="gm-back" data-z="0" title="Show both continents">&larr; Both continents</button><b>' + esc(z[0]) + '</b>'
        : '<b>Kalimdor <i>&amp;</i> Eastern Kingdoms</b>') + '<span>' + nf(tot) + ' ' + (S.p === 'herb' ? 'herb' : 'ore') + ' spots' + (S.z ? '' : ' · click a zone to open it') + '</span></div>' +
      '<figure class="gm-map' + (S.z ? '' : ' world') + '" tabindex="0" aria-label="Map of ' + esc(z[0]) + '"><div class="gm-mv"></div>' +
      '<div class="gm-look" role="group" aria-label="Map look">' + [['ground', 'Real ground'], ['paint', 'Painted map']].map(function (l) {
        return '<button type="button" data-look="' + l[0] + '" aria-pressed="' + (LOOK === l[0]) + '">' + l[1] + '</button>'; }).join('') + '</div>' +
      '<div class="gm-zbtn"><button type="button" data-zoom="1" aria-label="Zoom in">+</button><button type="button" data-zoom="-1" aria-label="Zoom out">&minus;</button></div>' +
      '<div class="gm-tip" role="tooltip" hidden></div><p class="gm-hint">Scroll or + to zoom · drag to move</p></figure>' +
      '<section class="gm-best"><h2>Best zones <span>' + ({ picked: 'for what you picked', points: 'for ' + (S.p === 'herb' ? 'herbs' : 'ores') + ' that still give you points', all: 'for all ' + (S.p === 'herb' ? 'herbs' : 'ores') })[bestFor()] + '</span></h2><ol>' + zl + '</ol></section></div></div>';
    var sig = S.p + ':' + S.z; POP = sig !== lastSig; lastSig = sig; WSIG = '';   // a new zone or tab: the dots pop in once (not on every zoom or drag)
    draw(); save();
  }
  var POP = false, lastSig = '';
  function view() {
    var W = 100 / V.s, H = W * AR;
    V.cx = cl(V.cx, W / 2, 100 - W / 2); V.cy = cl(V.cy, H / 2, 100 * AR - H / 2);
    return [V.cx - W / 2, V.cy - H / 2, W, H];
  }
  var WSIG = '', BLOCK = {}, BLOCK16 = {}, TW = {}, ZC = {};
  // the map's look (Jun, 5 Dec: "is there option to have both?"): the game's real ground (minimap) or its painted map; kept for next time
  var LOOK = 'ground'; try { if (localStorage.getItem('gm.look') === 'paint') LOOK = 'paint'; } catch (e) {}
  function world(mv) {   // both continents: one path per herb (round dots that keep their size on screen), zone outlines to click
    var vb = view(), svg = mv.firstChild, sig = S.p + '|' + S.on.join(',') + '|' + S.hov + '|' + bySkill() + '|' + Object.keys(SKILL).map(function (k) { return SKILL[k]; });
    if (svg && WSIG === sig) { svg.setAttribute('viewBox', vb.map(f2).join(' ')); svg.style.setProperty('--dw', dotW()); ground(svg, vb); return; }
    WSIG = sig;
    var on = onIdx(), part = { 0: '', 1: '' }, pics = { 0: '', 1: '' }, grounds = { 0: '', 1: '' }, lbl = { 0: '', 1: '' }, box;
    [1, 0].forEach(function (k) {
      var c = CONT[k], g = '';
      // zone outlines (the game's zone shapes on the continent map): hover lights one up, click opens it
      var lb = '';
      Object.keys(D.z).forEach(function (um) {
        if (D.z[um][1] !== k || !ZO || !ZO[um]) return;
        g += '<path class="gm-zo" data-z="' + um + '" d="' + ZO[um][0] + '"/>';
        var q = zc(um); if (q) lb += '<text x="' + f2(q[0]) + '" y="' + f2(q[1]) + '" data-a="' + Math.round(q[2]) + '">' + esc(D.z[um][0]) + '</text>';
      });
      on.forEach(function (i) {
        var d = '';
        Object.keys(D.d).forEach(function (um) {
          if (!D.z[um] || D.z[um][1] !== k) return; var pts = D.d[um][i]; if (!pts) return;
          for (var j = 0; j + 1 < pts.length; j += 2) { var q = cpx(um, pts[j], pts[j + 1]); if (q) d += 'M' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + 'h0'; }
        });
        if (d) g += '<g class="gm-wg' + (S.hov >= 0 && S.hov !== i ? ' dim' : '') + '" data-n="' + i + '"><path class="gm-wh" d="' + d + '"/><path class="gm-wr" d="' + d + '"/><path class="gm-wd" stroke="' + colourOf(i) + '" d="' + d + '"/></g>';
      });
      // the picture: Kalimdor reaches OV past the middle and fades out there over the Eastern Kingdoms' own sea (5 Dec, Jun:
      // the dark gap and side fades looked bad). The real ground (the game's minimap tiles) fills in as you zoom (ground()).
      var px = OV * CW / 50, bx = k === 1 ? c.ox : c.ox - OV, bw = 50 + OV, vx = k === 1 ? c.x0 : c.x0 - px;
      var pic = '<svg x="' + f2(bx) + '" y="0" width="' + f2(bw) + '" height="' + f2(100 * AR) + '" viewBox="' + f2(vx) + ' ' + CY0 + ' ' + f2(CW + px) + ' ' + CH + '" preserveAspectRatio="none">';
      box = '<svg x="' + c.ox + '" y="0" width="50" height="' + f2(100 * AR) + '" viewBox="' + c.x0 + ' ' + CY0 + ' ' + CW + ' ' + CH + '" preserveAspectRatio="none">';
      lbl[k] = box + '<g class="gm-lb" filter="url(#gmH' + k + ')" data-k="' + k + '"><text class="gm-cn" x="' + f2(c.x0 + CW * (k === 1 ? .6 : .5)) + '" y="' + f2(CY0 + CH * .045) + '" data-a="1e9">' + (k === 1 ? 'Kalimdor' : 'Eastern Kingdoms') + '</text>' + lb + '</g></svg>';
      pics[k] = '<g' + (k === 1 ? ' mask="url(#gmM1)"' : '') + '>' + pic + '<image href="' + MP + c.m + '.webp" x="0" y="0" width="1002" height="668"/></svg></g>';
      grounds[k] = pic + '<g class="gm-gr" data-k="' + k + '"></g></svg>';
      part[k] = box + g + '</svg>';
    });
    var fade = '<defs><linearGradient id="gmF" gradientUnits="userSpaceOnUse" x1="' + (50 - OV) + '" x2="' + (50 + OV) + '" y1="0" y2="0"><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>' +
      [0, 1].map(function (k) { return '<filter id="gmH' + k + '" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feMorphology class="gm-hd" in="SourceAlpha" operator="dilate" radius="1"/>' +
      '<feGaussianBlur class="gm-hb" stdDeviation="1"/><feComponentTransfer><feFuncA type="linear" slope="2"/></feComponentTransfer><feComposite operator="arithmetic" k2=".8" result="h"/>' +
      '<feMerge><feMergeNode in="h"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'; }).join('') +
      '<mask id="gmM1" maskUnits="userSpaceOnUse" x="0" y="0" width="' + (50 + OV) + '" height="' + f2(100 * AR) + '"><rect x="0" y="0" width="' + (50 + OV) + '" height="' + f2(100 * AR) + '" fill="url(#gmF)"/></mask></defs>';
    mv.innerHTML = '<svg class="gm-world" viewBox="' + vb.map(f2).join(' ') + '" preserveAspectRatio="xMidYMid slice" style="--dw:' + dotW() + '">' + fade + '<g class="gm-pic">' + pics[0] + pics[1] + '</g>' + grounds[1] + grounds[0] + part[1] + part[0] + lbl[1] + lbl[0] + '</svg>';   // names on top: a dot never hides one
    if (POP) { mv.firstChild.classList.add('gm-pop'); POP = false; }
    ground(mv.firstChild, vb);
  }
  // the real ground on both continents, always sharper than the screen (5 Dec, Jun: "full highest resolution"): it takes over from the
  // painted map over the first zoom steps (1x to 1.4x, one map, no pop); 16 x 16 tile pictures (32 px a tile) below 2.6x, 4 x 4 (128 px a tile) to 7x,
  // then the game's own 512 px tiles. Only the pictures in view load; the coarser layer stays under the finer one so nothing blinks.
  // zone names when zoomed in (board review 5 Dec, the gap vs wowf.io): fade in from 1.3x to 1.7x, the same size on screen at any zoom
  function zc(um) {   // where a zone's name goes (the zone file's label point, else the middle of its outline's box) and the box's size
    if (ZC[um] !== undefined) return ZC[um];
    var n = (ZO[um][0].match(/-?[\d.]+/g) || []).map(Number), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (var i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
    var at = ZO[um][2] != null ? [ZO[um][1], ZO[um][2]] : [(x0 + x1) / 2, (y0 + y1) / 2];   // zones.json: [outline, label x, label y]
    return (ZC[um] = n.length > 1 ? [at[0], at[1], (x1 - x0) * (y1 - y0)] : null);
  }
  // at 1x the two continents and the big zones only (board review: wowf.io's last edge), every zone from 1.3x; a name that would
  // cover another hides (bigger zones first), a name cut by the map's edge slides inside or hides; the hover card does the rest
  function labels(svg, vb) {
    var w = svg.clientWidth || svg.parentNode.clientWidth || 800, all = V.s >= 1.3, px = (w < 600 ? 9.5 : 11) + Math.min(2, V.s - 1);
    var k = (50 / CW) * (w / vb[2]), big = (w < 600 ? 9000 : 6000) / (V.s * V.s);   // screen px per picture px; a big zone at this zoom (picture px^2)
    svg.classList.toggle('gm-zb', all);
    // a soft dark halo past the outline, so a name reads on snow and sand too (board review 5 Dec: Winterspring, Dun Morogh, Tanaris);
    // an SVG filter (Chrome draws no CSS drop-shadow on SVG parts), the letters grown 2 screen px then blurred 3.5, the same at any zoom
    svg.querySelectorAll('.gm-hb').forEach(function (e) { e.setAttribute('stdDeviation', f2(3.5 / k)); });
    svg.querySelectorAll('.gm-hd').forEach(function (e) { e.setAttribute('radius', f2(2 / k)); });
    var R = svg.getBoundingClientRect(), keep = [], ts = [];
    svg.querySelectorAll('.gm-lb').forEach(function (g) {
      var m = g.getScreenCTM(), fl = svg.querySelector('#gmH' + g.dataset.k);   // the halo works only over the part in view (deep zooms stay smooth)
      if (m && fl) { fl.setAttribute('x', f2((R.left - m.e) / m.a)); fl.setAttribute('y', f2((R.top - m.f) / m.d)); fl.setAttribute('width', f2(R.width / m.a)); fl.setAttribute('height', f2(R.height / m.d)); }
      g.setAttribute('font-size', f2(px / k)); g.setAttribute('stroke-width', f2(3 / k)); g.style.opacity = all ? 1 : .85;

      g.querySelectorAll('text').forEach(function (t) { ts.push(t); });
    });
    ts.sort(function (a, b) { return +b.dataset.a - +a.dataset.a; }).forEach(function (t) {
      var cn = t.classList.contains('gm-cn'), on = cn ? V.s < 1.6 : all || +t.dataset.a >= big;
      t.removeAttribute('transform');
      if (cn) t.setAttribute('font-size', f2((w < 600 ? 12 : 15) / k));
      if (!on) { t.setAttribute('visibility', 'hidden'); return; }
      t.setAttribute('visibility', 'visible');
      var r = t.getBoundingClientRect(), m = 4, cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      if (cx < R.left || cx > R.right || cy < R.top || cy > R.bottom || r.width > R.width - 2 * m) { t.setAttribute('visibility', 'hidden'); return; }
      var dx = r.left < R.left + m ? R.left + m - r.left : r.right > R.right - m ? R.right - m - r.right : 0, dy = r.top < R.top + m ? R.top + m - r.top : r.bottom > R.bottom - m ? R.bottom - m - r.bottom : 0;
      if (dx || dy) t.setAttribute('transform', 'translate(' + f2(dx / k) + ' ' + f2(dy / k) + ')');
      var b = { l: r.left + dx - 3, r: r.right + dx + 3, t: r.top + dy - 2, b: r.bottom + dy + 2 };
      if (keep.some(function (o) { return b.l < o.r && b.r > o.l && b.t < o.b && b.b > o.t; })) { t.setAttribute('visibility', 'hidden'); return; }
      keep.push(b);
    });
  }
  function ground(svg, vb) {
    var fade = LOOK === 'ground' ? 1 : 0, mid = V.s >= 2.6, full = V.s >= 7;
    labels(svg, vb);
    svg.querySelectorAll('.gm-pic').forEach(function (g) { g.style.opacity = f2(1 - fade); });   // one group: the seam stays one picture
    svg.querySelectorAll('.gm-gr').forEach(function (gr) {
      var k = +gr.dataset.k, c = CONT[k], m = k === 1 ? 1 : 0, set = MINI && MINI.t[m];
      if (!fade || !set) { gr.innerHTML = ''; gr.dataset.on = ''; return; }
      var sx = CW / 50, sy = CH / (100 * AR), pw = TS / c.W * 1002, ph = TS / c.H * 668;
      // the view in this picture's pixels, then the tile rows and columns it covers
      var x0 = c.x0 + (vb[0] - c.ox) * sx, x1 = c.x0 + (vb[0] + vb[2] - c.ox) * sx, y0 = CY0 + vb[1] * sy, y1 = CY0 + (vb[1] + vb[3]) * sy;
      var col = function (x) { return Math.floor(32 - (c.L - x / 1002 * c.W) / TS); }, row = function (y) { return Math.floor(32 - (c.T - y / 668 * c.H) / TS); };
      var c0 = Math.max(0, col(x0)), c1 = Math.min(63, col(x1)), r0 = Math.max(0, row(y0)), r1 = Math.min(63, row(y1));
      var at = function (r, cc) { return 'x="' + f2((c.L - (32 - cc) * TS) / c.W * 1002) + '" y="' + f2((c.T - (32 - r) * TS) / c.H * 668) + '"'; }, h = '', key = [fade > .99, mid, full, c0, c1, r0, r1].join();
      gr.style.opacity = f2(fade);
      if (gr.dataset.on === key) return;
      for (var Q = r0 >> 4; Q <= r1 >> 4; Q++) for (var P = c0 >> 4; P <= c1 >> 4; P++) {
        if (BLOCK16[m].has(Q + '_' + P)) h += '<image href="' + MP + 't16/' + m + '_' + Q + '_' + P + '.webp" ' + at(Q * 16, P * 16) + ' width="' + f2(pw * 16 + .05) + '" height="' + f2(ph * 16 + .05) + '" preserveAspectRatio="none"/>';
      }
      if (mid) for (var R = r0 >> 2; R <= r1 >> 2; R++) for (var C = c0 >> 2; C <= c1 >> 2; C++) {
        if (!BLOCK[m].has(R + '_' + C)) continue;
        h += '<image href="' + MP + 't4/' + m + '_' + R + '_' + C + '.webp" ' + at(R * 4, C * 4) + ' width="' + f2(pw * 4 + .05) + '" height="' + f2(ph * 4 + .05) + '" preserveAspectRatio="none"/>';
      }
      if (full) for (var r = r0; r <= r1; r++) for (var cc = c0; cc <= c1; cc++) {
        if (set.has(r + '_' + cc)) h += '<image href="' + MP + (TW[m] && TW[m].has(r + '_' + cc) ? 'tw/' : 't/') + m + '_' + r + '_' + cc + '.webp" ' + at(r, cc) + ' width="' + f2(pw + .05) + '" height="' + f2(ph + .05) + '" preserveAspectRatio="none"/>';
      }
      gr.innerHTML = h; gr.dataset.on = key;
    });
  }
  function dotW() { var w = (root.querySelector('.gm-mv') || {}).clientWidth || 800; return f2(Math.min(w < 600 ? 7 : 9, (w < 600 ? 2.2 : 3.2) + (V.s - 1) * (w < 600 ? .7 : 1))) + 'px'; }   // ~3 px across both continents, growing as you zoom in (to 9 px)
  function draw() {
    var mv = root.querySelector('.gm-mv'); if (!mv) return;
    if (!S.z) { world(mv); root.querySelectorAll('.gm-zbtn button').forEach(function (bt) { bt.disabled = +bt.dataset.zoom > 0 ? V.s >= MAXZ() : V.s <= 1; }); return; }
    var fade = LOOK === 'ground' && MINI && MINI.um[S.z] ? 1 : 0;   // the real ground (the game's own 512 px tiles) or the zone's painted map
    var vb = view(), b = MINI && MINI.um[S.z], h = fade ? '' : '<image href="' + MP + S.z + '.webp" x="0" y="0" width="100" height="' + f2(100 * AR) + '" preserveAspectRatio="none"/>';
    if (fade > 0 && b && MINI.t[b[0]]) {
      var m = b[0], X0 = b[1], Y0 = b[2], X1 = b[3], Y1 = b[4], tw = TS / (Y1 - Y0) * 100, th = TS / (X1 - X0) * 100 * AR;
      var wy = function (sx) { return Y1 - sx / 100 * (Y1 - Y0); }, wx = function (sy) { return X1 - sy / (100 * AR) * (X1 - X0); };
      var c0 = Math.floor(32 - wy(vb[0]) / TS), c1 = Math.floor(32 - wy(vb[0] + vb[2]) / TS), r0 = Math.floor(32 - wx(vb[1]) / TS), r1 = Math.floor(32 - wx(vb[1] + vb[3]) / TS), g = '';
      for (var rr = r0; rr <= r1; rr++) for (var cc = c0; cc <= c1; cc++) {
        if (!MINI.t[m].has(rr + '_' + cc)) continue;
        g += '<image href="' + MP + (TW[m] && TW[m].has(rr + '_' + cc) ? 'tw/' : 't/') + m + '_' + rr + '_' + cc + '.webp" x="' + f2((Y1 - (32 - cc) * TS) / (Y1 - Y0) * 100) + '" y="' + f2((X1 - (32 - rr) * TS) / (X1 - X0) * 100 * AR) +
          '" width="' + f2(tw + 0.03) + '" height="' + f2(th + 0.03) + '" preserveAspectRatio="none"/>';
      }
      h += '<g class="gm-ter" style="opacity:' + f2(fade) + '">' + g + '</g>';
    }
    h += zoneFrame(b);
    var w = mv.clientWidth || 800, r = (w < 600 ? 3 : 4.2) * vb[2] / w, sw = (w < 600 ? 1 : 1.4) * (fade > .3 ? 1.5 : 1) * vb[2] / w;   // dots stay the same size on screen
    // one spot can grow several herbs or ores (the game picks one each time): those spots are split pies
    var at = {}, keys = [];
    onIdx().forEach(function (i) {
      var pts = (D.d[S.z] || {})[i]; if (!pts) return;
      for (var k = 0; k + 1 < pts.length; k += 2) {   // spots under half a map unit apart are the same spot (the data has them 0.1-0.4 apart)
        var key = (Math.round(pts[k] * 2) / 2) + ',' + (Math.round(pts[k + 1] * 2) / 2);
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
    h += '<g class="gm-dots' + (POP ? ' gm-pop' : '') + (fade > .3 ? ' gm-zin' : '') + '">' + g + '</g>'; POP = false;   // on the real ground: dark rim, soft shadow
    mv.innerHTML = '<svg viewBox="' + vb.map(f2).join(' ') + '" preserveAspectRatio="xMidYMid slice">' + h + '</svg>';
    root.querySelectorAll('.gm-zbtn button').forEach(function (bt) { bt.disabled = +bt.dataset.zoom > 0 ? V.s >= MAXZ() : V.s <= 1; });
  }
  // an open zone (board review 5 Dec: you couldn't see where the Barrens ends): everything outside it dimmed, its own soft border,
  // and the neighbours you can see stay zones you can hover and click
  function zoneFrame(b) {
    var k = D.z[S.z] && D.z[S.z][1], c = CONT[k]; if (!b || !ZO || !ZO[S.z] || !c) return '';
    var to = function (d) { return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, x, y) {
      var Y = c.L - x / 1002 * c.W, X = c.T - y / 668 * c.H; return f2((b[4] - Y) / (b[4] - b[2]) * 100) + ' ' + f2((b[3] - X) / (b[3] - b[1]) * 100 * AR); }); };
    var own = to(ZO[S.z][0]), nb = '';
    Object.keys(D.z).forEach(function (um) { if (+um !== S.z && D.z[um][1] === k && ZO[um]) nb += '<path class="gm-zo" data-z="' + um + '" d="' + to(ZO[um][0]) + '"/>'; });
    return '<path class="gm-out" fill-rule="evenodd" d="M-400 -400H500V500H-400Z' + own + '"/>' + nb + '<path class="gm-own" d="' + own + '"/>';
  }
  function MAXZ() { return LOOK === 'paint' ? 4 : S.z ? 8 : 16; }   // the painted maps are small pictures: past 4x they only blur
  function zoom(f, fx, fy) {   // f: factor; fx, fy: the point under the mouse (0-1 of the map box), kept still
    var vb = view(), s2 = cl(V.s * f, 1, MAXZ()); if (s2 === V.s) return;
    fx = fx == null ? .5 : fx; fy = fy == null ? .5 : fy;
    var ax = vb[0] + fx * vb[2], ay = vb[1] + fy * vb[3];
    V.s = s2; var W = 100 / s2, H = W * AR;
    V.cx = ax - (fx - .5) * W; V.cy = ay - (fy - .5) * H; draw();
  }

  // ---------------------------------------------------------------- hover and click
  var tip = function () { return root.querySelector('.gm-tip'); };
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-p],[data-z],[data-zoom],[data-look],.gm-tog'); if (!t || t.classList.contains('gm-zo')) return;   // zones open on pointerup
    if (t.dataset.look) {
      LOOK = t.dataset.look; try { localStorage.setItem('gm.look', LOOK); } catch (er) {}
      root.querySelectorAll('[data-look]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.look === LOOK)); });
      if (V.s > MAXZ()) zoom(MAXZ() / V.s); else draw(); return;
    }
    if (t.dataset.p) { if (t.dataset.p !== S.p) { S.p = t.dataset.p; S.picked = false; S.on = []; V = { s: 1, cx: 50, cy: 50 * AR }; render(); } return; }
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

  // ---------------------------------------------------------------- your game file (Gear Snapshot: skills) and today's prices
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
      if (h === SKILL.herb && o === SKILL.ore) return;
      SKILL = { herb: h, ore: o }; if (D) { if (!S.picked) S.on = []; render(); }
    }).catch(function () {});
  }
  function prices() {
    if (!window.wsRaw) return;
    wsRaw().then(function (r) {
      if (!r || !r.items) return;
      D.n.forEach(function (n) { var x = r.items[n[4]]; if (x && x[0]) PRICE[n[4]] = x[0]; });
      if (D) { var keepV = V; render(); V = keepV; draw(); }
    }).catch(function () {});
  }

  Promise.all([fetch('/gathering-map/data/nodes.json').then(function (r) { return r.json(); }), fetch(MP + 'mini.json').then(function (r) { return r.json(); }),
    fetch(MP + 'zones.json').then(function (r) { return r.json(); }).catch(function () { return null; }),
    fetch(MP + 'tw/index.json').then(function (r) { return r.json(); }).catch(function () { return {}; })]).then(function (r) {
    D = r[0]; MINI = r[1]; ZO = r[2]; for (var tw in r[3]) TW[tw] = new Set(r[3][tw]);
    D.all = {}; for (var zz in D.z) for (var ii in D.z[zz][2]) D.all[ii] = (D.all[ii] || 0) + D.z[zz][2][ii];
    for (var k in MINI.t) { MINI.t[k] = new Set(MINI.t[k]); BLOCK[k] = new Set(); BLOCK16[k] = new Set(); MINI.t[k].forEach(function (t) { var a = t.split('_'); BLOCK[k].add((a[0] >> 2) + '_' + (a[1] >> 2)); BLOCK16[k].add((a[0] >> 4) + '_' + (a[1] >> 4)); }); }
    D.total = 0; for (var z in D.z) for (var i in D.z[z][2]) D.total += D.z[z][2][i];
    render(); game(); prices();
    addEventListener('ws-files', game); addEventListener('ws-house', function () { PRICE = {}; prices(); });
  }).catch(function () { root.innerHTML = '<p class="gm-meta">The map did not load. Try again in a moment.</p>'; });
})();
