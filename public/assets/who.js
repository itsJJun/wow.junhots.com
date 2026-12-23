/* Who plays (/census/, 5 Dec, wowf.io idea #18): every character level 10 and up on WoW Forever, by faction, class,
   race and level. Data: /api/census/full (the Worker keeps the daily classicplus.io census), or the page's built-in copy
   /census/data.json. Your game file marks your class, race and level. Settings live in the address (?r=pvp&f=horde). */
(function () {
  var root = document.getElementById('who');
  if (!root) return;
  var ICON = 'https://wow.zamimg.com/images/wow/icons/medium/';
  var RACE_IC = { Human: 'human', Dwarf: 'dwarf', 'Night Elf': 'nightelf', Gnome: 'gnome', Orc: 'orc', Undead: 'undead', Tauren: 'tauren', Troll: 'troll', Skyborne: 'bloodelf' };
  var FAC = { Horde: '#c0473b', Alliance: '#3f7fc8' };
  var P = new URLSearchParams(location.search);
  var S = { r: /^(pve|pvp)$/.test(P.get('r')) ? P.get('r') : 'all', f: /^(horde|alliance)$/.test(P.get('f')) ? P.get('f') : '' };
  var D = null, GAME = null, hoverLv = 0;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function n(x) { return Math.round(x).toLocaleString('en-US'); }
  function pc(x, t) { return t ? (100 * x / t).toFixed(x / t >= 0.1 ? 0 : 1) + '%' : '–'; }
  function ic(name, cls) { return '<img class="' + (cls || 'wh-ic') + '" src="' + ICON + esc(name) + '.jpg" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">'; }
  function raceIc(r) { return ic('achievement_character_' + (RACE_IC[r[0]] || 'human') + '_male'); }
  function clsIc(c) { return ic('classicon_' + c[0].toLowerCase()); }
  function facOk(r) { return !S.f || r[1].toLowerCase() === S.f; }
  function sum(a) { var t = 0; for (var i = 0; i < a.length; i++) t += a[i]; return t; }
  function fmtDay(d) { var x = new Date(d + 'T12:00:00Z'); return x.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][x.getUTCMonth()]; }

  // totals for the chosen realms and faction
  function tally() {
    var L = D.lv[S.r], t = { all: 0, fac: { Horde: 0, Alliance: 0 }, cls: D.classes.map(function () { return 0; }), race: D.races.map(function () { return 0; }),
      lv: [], lvH: [], lvA: [], combo: [] };
    for (var l = 0; l < 60; l++) { t.lv[l] = 0; t.lvH[l] = 0; t.lvA[l] = 0; }
    D.combos.forEach(function (c, i) {
      var r = D.races[c[0]], row = L[i], s = sum(row);
      t.fac[r[1]] += s;
      if (!facOk(r)) { t.combo[i] = 0; return; }
      t.combo[i] = s; t.all += s; t.cls[c[1]] += s; t.race[c[0]] += s;
      for (var l = 0; l < 60; l++) { t.lv[l] += row[l]; (r[1] === 'Horde' ? t.lvH : t.lvA)[l] += row[l]; }
    });
    var h = 0; t.median = 0;
    for (var l2 = 0; l2 < 60; l2++) { h += t.lv[l2]; if (h >= t.all / 2) { t.median = l2 + 1; break; } }
    return t;
  }

  function seg(name, opts, cur) {
    return '<div class="wh-seg" role="tablist">' + opts.map(function (o) {
      return '<button type="button" role="tab" data-' + name + '="' + o[0] + '" aria-selected="' + (o[0] === cur) + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }

  function spark(a) {
    if (!a || a.length < 2) return '';
    var lo = Math.min.apply(0, a), hi = Math.max.apply(0, a), w = 64, h = 18, sp = (hi - lo) || 1;
    var pts = a.map(function (v, i) { return (i * w / (a.length - 1)).toFixed(1) + ',' + (h - 2 - (v - lo) / sp * (h - 4)).toFixed(1); }).join(' ');
    var d = a[a.length - 1] - a[0], cls = Math.abs(d) < 0.1 ? 'flat' : d > 0 ? 'up' : 'down';
    return '<span class="wh-tr ' + cls + '" title="Share of all characters, ' + fmtDay(D.share.days[0]) + ' to ' + fmtDay(D.share.days[D.share.days.length - 1]) + '">' +
      '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true"><polyline points="' + pts + '"/></svg>' +
      '<em>' + (Math.abs(d) < 0.1 ? 'steady' : (d > 0 ? '+' : '−') + Math.abs(d).toFixed(1)) + '</em></span>';
  }

  function bars(rows, total, mine) {
    var max = Math.max.apply(0, rows.map(function (r) { return r.v; })) || 1;
    return rows.map(function (r) {
      return '<li class="wh-row' + (r.k === mine ? ' me' : '') + '"' + (r.k === mine ? ' title="You"' : '') + '>' + r.ic + '<span class="wh-nm">' + esc(r.name) +
        (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</span>' +
        '<span class="wh-bar"><i style="width:' + (100 * r.v / max).toFixed(1) + '%;--bc:' + r.c + '"></i></span>' +
        '<b class="wh-pc">' + pc(r.v, total) + '</b><span class="wh-n">' + n(r.v) + '</span>' + (r.tr || '') + '</li>';
    }).join('');
  }

  function chart(t) {
    var W = 1000, H = 200, lo = 10, cnt = 51, bw = W / cnt, max = 0, l;
    for (l = lo - 1; l < 59; l++) max = Math.max(max, t.lv[l]);
    // level 60 piles up (everyone who got there stays): when it towers over the rest, it is cut and labelled, so the climb stays readable
    var top = t.lv[59], cut = top > max * 1.6; max = cut ? max * 1.25 : Math.max(max, top);
    var g = '';
    for (l = lo - 1; l < 60; l++) {
      var k = l === 59 && cut ? (H - 8) / (t.lv[l] / max * (H - 8)) : 1;
      var x = ((l - lo + 1) * bw + 1).toFixed(1), w = (bw - 2).toFixed(1), hh = t.lvH[l] / max * (H - 8) * k, ha = t.lvA[l] / max * (H - 8) * k;
      g += '<g data-l="' + (l + 1) + '"' + (GAME && GAME.level === l + 1 ? ' class="me"' : '') + '><rect class="hit" x="' + (x - 1) + '" y="0" width="' + bw.toFixed(1) + '" height="' + H + '"/>' +
        (ha ? '<rect class="a" x="' + x + '" y="' + (H - ha).toFixed(1) + '" width="' + w + '" height="' + ha.toFixed(1) + '"/>' : '') +
        (hh ? '<rect class="h" x="' + x + '" y="' + (H - ha - hh).toFixed(1) + '" width="' + w + '" height="' + hh.toFixed(1) + '"/>' : '') + '</g>';
    }
    var mx = ((t.median - lo + 0.5) * bw).toFixed(1);
    if (cut) { var cx = ((60 - lo) * bw).toFixed(1); g += '<line class="cut" x1="' + cx + '" x2="' + (+cx + bw).toFixed(1) + '" y1="40" y2="32"/>'; }
    g += '<line class="med" x1="' + mx + '" x2="' + mx + '" y1="0" y2="' + H + '"/>';
    var ticks = [10, 20, 30, 40, 50, 60].map(function (v) { return '<span style="left:' + ((v - lo + 0.5) / cnt * 100).toFixed(2) + '%">' + v + '</span>'; }).join('');
    var lab = cut ? '<span class="wh-top">Level 60: ' + pc(top, t.all) + '</span>' : '';
    return '<div class="wh-chart">' + lab + '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Characters per level">' + g + '</svg>' +
      '<div class="wh-ax">' + ticks + '</div></div>';
  }

  function readout(t) {
    var l = hoverLv || (GAME && GAME.level >= 10 ? GAME.level : 0);
    if (!l) return 'Half are level <b>' + t.median + '</b> or lower. ' + (matchMedia('(hover: none)').matches ? 'Tap' : 'Point at') + ' a bar for its level.';
    var v = t.lv[l - 1], above = 0; for (var i = l; i < 60; i++) above += t.lv[i];
    return (GAME && l === GAME.level && !hoverLv ? 'You · ' : '') + 'Level <b>' + l + '</b>: ' + n(v) + ' characters (' + pc(v, t.all) + ')' + (l < 60 ? ', ' + pc(above, t.all) + ' are higher' : ', the top level');
  }

  function grid(t) {
    var races = D.races.map(function (r, i) { return [r, i]; }).filter(function (x) { return facOk(x[0]) && t.race[x[1]] > 0; });
    var cell = {}; D.combos.forEach(function (c, i) { cell[c[0] + ':' + c[1]] = [i, c[2]]; });
    var head = '<tr><th></th>' + D.classes.map(function (c) { return '<th title="' + esc(c[0]) + '">' + clsIc(c) + '</th>'; }).join('') + '</tr>';
    var body = races.map(function (x) {
      var r = x[0], ri = x[1], tot = t.race[ri];
      return '<tr><th title="' + esc(r[2]) + '"><span class="wh-gr ' + r[1].charAt(0).toLowerCase() + '">' + raceIc(r) + '<span>' + esc(r[0]) + (r[0] === 'Skyborne' && !S.f ? '<small>' + r[1] + '</small>' : '') + '</span></span></th>' + D.classes.map(function (c, ci) {
        var k = cell[ri + ':' + ci];
        if (!k) return '<td class="no" title="' + esc(r[2]) + ' can\'t be ' + esc(c[0]) + '"></td>';
        var v = t.combo[k[0]], s = tot ? v / tot : 0;
        return '<td style="--s:' + Math.min(1, s * 2.4).toFixed(3) + '" title="' + esc(r[2] + ' ' + c[0]) + ': ' + n(v) + ' (' + pc(v, tot) + ' of ' + esc(r[0]) + ')' + (k[1] ? ' · new in WoW Forever' : '') + '"' +
          (GAME && GAME.race === ri && GAME.ci === ci ? ' class="me"' : '') + '>' + pc(v, tot) + (k[1] ? '<i class="nw"></i>' : '') + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<div class="wh-gw"><table class="wh-grid">' + head + body + '</table></div>';
  }

  function you(t) {
    if (!GAME) return '<span class="wh-you"><button type="button" class="wh-load" data-ws-files>Load your game files</button> to find yourself</span>';
    var bits = [];
    if (GAME.race >= 0 && GAME.ci >= 0) {
      var i = -1; D.combos.forEach(function (c, k) { if (c[0] === GAME.race && c[1] === GAME.ci) i = k; });
      if (i >= 0) { var row = D.lv[S.r][i], same = GAME.level ? row[GAME.level - 1] : 0;
        bits.push('one of <b>' + n(sum(row)) + '</b> ' + esc(D.races[GAME.race][0] + ' ' + D.classes[GAME.ci][0]) + 's' + (same ? ', <b>' + n(same) + '</b> at your level' : '')); }
    }
    return '<span class="wh-you">' + (GAME.level ? 'Level <b>' + GAME.level + '</b> · ' : '') + (bits.join('') || 'your class is marked') + '</span>';
  }

  function draw() {
    var t = tally(), mineCls = GAME ? GAME.ci : -1, mineRace = GAME ? GAME.race : -1, both = !S.f;
    var fh = t.fac.Horde, fa = t.fac.Alliance, ft = fh + fa;
    var cls = D.classes.map(function (c, i) {
      return { k: i, ic: clsIc(c), name: c[0], c: c[1], v: t.cls[i], tr: both && D.share[S.r] ? spark(D.share[S.r][i]) : '' };
    }).sort(function (a, b) { return b.v - a.v; });
    var races = D.races.map(function (r, i) { return { k: i, r: r, ic: raceIc(r), name: r[0], sub: r[0] === 'Skyborne' ? r[2].replace(' Skyborne', '') : '', c: FAC[r[1]], v: t.race[i] }; })
      .filter(function (x) { return facOk(x.r); }).sort(function (a, b) { return b.v - a.v; });
    root.innerHTML =
      '<header class="ws-ph"><span class="ws-crest" aria-hidden="true">' + ic('inv_misc_groupneedmore', 'wh-ci') + '</span><div><h1>Who plays WoW Forever</h1>' +
      '<p class="ws-pl"><b>' + n(t.all) + '</b> characters level 10 and up · counted ' + fmtDay(D.snapshot) + '</p></div></header>' +
      '<div class="wh-bar0">' + seg('r', [['all', 'All realms'], ['pve', 'PvE'], ['pvp', 'PvP']], S.r) + seg('f', [['', 'Both'], ['horde', 'Horde'], ['alliance', 'Alliance']], S.f) + you(t) + '</div>' +
      '<section class="wh-sec wh-fac"><div class="wh-fb" title="Horde ' + n(fh) + ' · Alliance ' + n(fa) + '">' +
        '<span class="h" style="flex:' + fh + '"><b>Horde</b> ' + pc(fh, ft) + '</span><span class="a" style="flex:' + fa + '">' + pc(fa, ft) + ' <b>Alliance</b></span></div></section>' +
      '<section class="wh-sec"><h2>Levels <span>' + (both ? '<i class="k h"></i>Horde <i class="k a"></i>Alliance ' : '') + '<i class="k m"></i>half are below</span></h2>' + chart(t) + '<p class="wh-ro" aria-live="polite">' + readout(t) + '</p></section>' +
      '<div class="wh-two"><section class="wh-sec"><h2>Classes' + (both ? ' <span>trend since ' + fmtDay(D.share.days[0]) + '</span>' : '') + '</h2><ul class="wh-list">' + bars(cls, t.all, mineCls) + '</ul></section>' +
      '<section class="wh-sec"><h2>Races</h2><ul class="wh-list">' + bars(races, t.all, mineRace) + '</ul></section></div>' +
      '<section class="wh-sec"><h2>Race and class <span><i class="nw"></i>new in WoW Forever · share of each race</span></h2>' + grid(t) + '</section>' +
      '<p class="wh-foot">Census by classicplus.io, refreshed daily. Counts characters level 10 and up.</p>';
    var svg = root.querySelector('.wh-chart svg'), ro = root.querySelector('.wh-ro');
    svg.addEventListener('pointermove', function (e) { var g = e.target.closest('g[data-l]'); var l = g ? +g.dataset.l : 0; if (l !== hoverLv) { hoverLv = l; ro.innerHTML = readout(t); mark(svg, l); } });
    svg.addEventListener('pointerleave', function () { hoverLv = 0; ro.innerHTML = readout(t); mark(svg, 0); });
  }
  function mark(svg, l) { [].forEach.call(svg.querySelectorAll('g.hov'), function (g) { g.classList.remove('hov'); }); if (l) { var g = svg.querySelector('g[data-l="' + l + '"]'); if (g) g.classList.add('hov'); } }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-r],[data-f]');
    if (!b) return;
    if (b.hasAttribute('data-r')) S.r = b.dataset.r; else S.f = b.dataset.f;
    var u = new URL(location.href);
    S.r === 'all' ? u.searchParams.delete('r') : u.searchParams.set('r', S.r);
    S.f ? u.searchParams.set('f', S.f) : u.searchParams.delete('f');
    history.replaceState(null, '', u);
    draw();
  });

  // ---- your game file (jj Snapshot): class, race, level
  function parseLua(src) {
    var i = 0, len = src.length;
    function ws() { for (;;) { while (i < len && /\s/.test(src[i])) i++; if (src[i] === '-' && src[i + 1] === '-') { while (i < len && src[i] !== '\n') i++; } else return; } }
    function str() { var q = src[i++], s = ''; while (i < len && src[i] !== q) { if (src[i] === '\\') { i++; var c = src[i]; s += c === 'n' ? '\n' : c === 't' ? '\t' : c; } else s += src[i]; i++; } i++; return s; }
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
    for (;;) { ws(); if (i >= len) return out; var m = /^([A-Za-z_]\w*)\s*=/.exec(src.slice(i, i + 200)); if (!m) return out; i += m[0].length; out[m[1]] = val(); }
  }
  function game() {
    if (!window.wsFiles || !wsFiles.get) return;
    wsFiles.get('snap').then(function (rec) {
      if (!rec || !rec.data || !D) return;
      var db; try { db = parseLua(new TextDecoder('utf-8').decode(rec.data)).GearSnapshotDB; } catch (e) { return; }
      if (!db || !db['class']) return;
      var cn = String(db['class']).toLowerCase(), rn = String(db.race || '').toLowerCase().replace(/\s/g, '').replace('scourge', 'undead');
      var fac = /alliance/i.test(db.faction || '') ? 'Alliance' : /horde/i.test(db.faction || '') ? 'Horde' : '';
      var ci = -1, ri = -1;
      D.classes.forEach(function (c, i) { if (c[0].toLowerCase() === cn) ci = i; });
      D.races.forEach(function (r, i) {
        if (r[0].toLowerCase().replace(/\s/g, '') !== rn && !(/skyborne/.test(rn) && r[0] === 'Skyborne')) return;
        if (r[0] === 'Skyborne' && fac && r[1] !== fac) return;
        if (r[0] === 'Skyborne' && !fac && D.combos.every(function (c) { return !(c[0] === i && c[1] === ci); })) return;
        if (ri < 0) ri = i;
      });
      GAME = { level: +db.level || 0, ci: ci, race: ri };
      draw();
    }).catch(function () {});
  }

  function start(d) {
    // the two Skyborne races by the game's own table (ChrRaces 95 and 96): a census kept from before 23 Dec has the names swapped
    d.races.forEach(function (r) { if (r[0] === 'Skyborne') r[2] = (r[1] === 'Alliance' ? 'High Order' : 'Windshaper') + ' Skyborne'; });
    D = d; draw(); game(); addEventListener('ws-files', game); }
  fetch('/api/census/full').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { if (!d || !d.lv) throw 0; start(d); })
    .catch(function () {
      return fetch('/census/data.json').then(function (r) { return r.json(); }).then(start);
    }).catch(function () { root.innerHTML = '<p class="wh-meta">The census did not load. Try again in a moment.</p>'; });
})();
