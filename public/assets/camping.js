/* Camping (28 Dec): /camping/
   Every camp item: what it gives at your level, the best three for your class, who can place it, and what one costs to make today (the Recipes
   pages' cost, or buying one where that is cheaper), then the three fires, and the bigger items folded away.
   Data: /camping/data/camp.json (scripts/camping.py, from the item pages; which are best: scripts/camping.cjs). Drawn with the Items pages'
   helpers: db.js calls window.wsCamping(A) on this page. The level and class are your character's; looking at others changes nothing elsewhere. */
(function () {
  'use strict';
  window.wsCamping = function (A) {
    var esc = A.esc, coin = A.coin, root = A.root, D = null, PRI = null, RX = null, cur = null, LV = 20, CL = '', SP = '', big = false;
    var $ = function (s) { return root.querySelector(s); };
    var icon = function (x) { return A.ic(x.ic, 'hd-ic cp-ic', 1); };
    var link = function (x) { return '<a href="/item/' + x.id + '/' + x.sl + '">' + esc(x.n) + '</a>'; };
    var a = function (n) { return (/^[AEIOU]/.test(n) ? 'an ' : 'a ') + '<b>' + esc(n) + '</b>'; };
    var gives = function (x) { return x.b.reduce(function (v, b) { return LV >= b[0] ? b[1] : v; }, '').split(', ').map(function (p) { return '<span class="cp-g">' + p + '</span>'; }).join(', '); };
    // what one costs: its parts from a vendor, the auction house, or made from cheaper parts; or buying it done, where that is less -> {c, buy} or null
    function cost(x) {
      var t = 0, ok = !!RX;
      if (ok) x.m.forEach(function (m) { var u = A.unitCost(m[0], PRI, RX, 0, m[1]); if (u) t += u.c * m[1]; else ok = false; });
      var b = PRI && window.wsEach ? A.unitCost(x.id, PRI, null, 0, 1) : null;
      return ok && (!b || t <= b.c) ? { c: t } : b ? { c: b.c, buy: 1 } : null;
    }
    function price(x) {
      if (PRI === null || !RX) return '<span class="ws-load">…</span>';
      var c = cost(x);
      return c ? coin(c.c) + (c.buy ? '<small>to buy</small>' : '') : '<span class="cp-no" title="' + (PRI ? 'A part of it isn\'t on the auction house right now' : 'Today\'s prices can\'t be reached right now') + '">—</span>';
    }
    // your own spell does the same, so this adds nothing for you -> its name or ''
    function own(x) { var o = (D.own[CL] || []).filter(function (o) { return o[0] === x.id || x.f && o[0] === D.items.filter(function (y) { return y.f === 'H' && y.n === x.n; })[0].id; })[0]; return o && LV >= o[1] && (!o[3] || o[3].indexOf(SP) >= 0) ? o[2] : ''; }
    function order() {
      var L = CL && D.best[CL] && D.best[CL][SP], ids = L ? L.reduce(function (v, b) { return LV >= b[0] ? b[1] : v; }, []) : [], f = A.myFac() || 'H';
      var side = D.items.filter(function (x) { return !x.f || x.f === f; }), key = function (x) { return x.f ? D.items.filter(function (y) { return y.f === 'H' && y.n === x.n; })[0].id : x.id; };
      var l = side.map(function (x, i) { var k = ids.indexOf(key(x)); return [k < 0 ? 100 + i : k, x]; }).sort(function (p, q) { return p[0] - q[0]; }).map(function (v) { return v[1]; });
      return { best: L ? l.slice(0, 3) : [], rest: L ? l.slice(3) : l };
    }
    var td = function (x, sub) { return '<td class="nm"><span class="cp-n">' + icon(x) + '<span>' + link(x) + '<small class="ph">' + sub + '</small></span></span></td>'; };
    function row(x, best) {
      var g = gives(x), me = own(x), no = me ? 'Your own ' + me : x.no, who = x.p + ' ' + x.l;
      return '<tr' + (best ? ' class="b"' : '') + '>' + td(x, '<b>' + g + '</b><i>' + who + '</i>' + (no ? '<i>' + (me ? 'You cast ' + esc(me) + ' yourself' : 'Doesn\'t stack with ' + esc(no)) + '</i>' : '')) +
        '<td class="gv">' + g + '</td><td class="sm">' + esc(no) + '</td><td class="fr">' + who + '</td><td class="num pr">' + price(x) + '</td></tr>';
    }
    function draw() {
      var o = order(), cn = CL ? A.clsName(CL) : '', head = function (t, c) { return '<tr class="gh' + (c ? ' g' : '') + '"><td colspan="5">' + t + '</td></tr>'; };
      $('#cpAns').innerHTML = o.best.length ? 'At ' + LV + ' a ' + cn + ' gets the most from ' + a(o.best[0].n) + ', then ' + a(o.best[1].n) + ' and ' + a(o.best[2].n) + '. That fills a basic campfire.' : 'Pick your class to see which three help you most.';
      $('#cpList').innerHTML = '<table><thead><tr><th>Camp item</th><th class="gv">What it gives you at ' + LV + '</th><th class="sm">Doesn\'t stack with</th><th class="fr">Who can place it</th><th class="num">To make today</th></tr></thead><tbody>' +
        (o.best.length ? head('Best for a ' + cn + ' at ' + LV, 1) + o.best.map(function (x) { return row(x, 1); }).join('') + head('The others') : '') + o.rest.map(function (x) { return row(x); }).join('') + '</tbody></table>';
      $('#cpFire').innerHTML = '<table class="ft"><thead><tr><th>Fire</th><th class="gv">Holds</th><th class="fr">How to get it</th><th class="num">Cost today</th></tr></thead><tbody>' + D.fire.map(function (x) {
        var h = x.h + ' camp items', w = esc(x.p + ' ' + x.l + ', ' + x.w); return '<tr>' + td(x, '<b>' + h + '</b><i>' + w + '</i>') + '<td class="gv">' + h + '</td><td class="fr">' + w + '</td><td class="num pr">' + price(x) + '</td></tr>'; }).join('') + '</tbody></table>';
      $('#cpAsOf').textContent = PRI && PRI.raw ? 'Prices: ' + A.houseName() + ', ' + A.ago(PRI.raw.asOf) : '';
      if (big) drawBig();
    }
    function drawBig() {
      $('#cpBig').innerHTML = '<p class="cp-how">Most of them take the place of a smaller item and give its buff too.</p><table><thead><tr><th>Camp item</th><th class="gv">What it adds</th><th class="sm">Takes the place of</th><th class="fr">Who can place it</th><th class="num">To make today</th></tr></thead><tbody>' + D.big.map(function (x) {
        var who = x.p + ' ' + x.l; return '<tr>' + td(x, '<b>' + x.g + '</b>' + (x.on ? '<i>Takes the place of the ' + esc(x.on) + '</i>' : '') + '<i>' + who + '</i>') + '<td class="gv">' + x.g + '</td><td class="sm">' + esc(x.on) + '</td><td class="fr">' + who + '</td><td class="num pr">' + price(x) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    function controls() {
      $('#cpLv').value = LV; var s = $('#cpCls'); s.value = CL ? CL + ' ' + SP : ''; if (s.options[0].value === '' && CL) s.remove(0);
    }
    function setL(v) { LV = Math.max(1, Math.min(60, Math.round(+v) || LV)); controls(); draw(); }
    // your character: the loaded file first, then My character. A new one wins over what you looked at here; a link from a class guide
    // (?c=warlock&s=demonology&l=57&f=H) opens with its own, so both pages say the same
    var Q = new URLSearchParams(location.search), qc = String(Q.get('c') || '').toUpperCase(), linked = false;
    function follow() {
      if (!linked && D.best[qc]) { linked = true; var m0 = A.me(D.best) || {}; cur = [m0.cls, m0.spec, m0.cls ? m0.lv : A.siteChar().level, A.myFac()].join(); CL = qc; SP = wsSpec(qc, Q.get('s') || ''); if (!D.best[CL][SP]) SP = Object.keys(D.best[CL])[0]; LV = Math.max(1, Math.min(60, Math.round(+Q.get('l')) || 20)); controls(); draw(); return; }
      var m = A.me(D.best) || {}, c = A.siteChar(), k = [m.cls, m.spec, m.cls ? m.lv : c.level, A.myFac()].join(); if (k === cur) { draw(); return; }
      cur = k; CL = m.cls || ''; SP = m.spec || ''; LV = Math.max(1, Math.min(60, +(m.cls ? m.lv : c.level) || 20)); controls(); draw();
    }
    root.innerHTML = '<div class="hq hd cmpg hq-loading"><header class="ws-ph"><span class="ws-crest" aria-hidden="true">' + A.ic('inv_camelot_camping_welcomingcampfire', 'hd-cimg') + '</span><div><h1>Camping</h1>' +
      '<div class="ws-pl">What each camp item gives you at your level, and what it costs today</div></div></header><p class="hq-q hq-wait">Loading the camp items…</p><div class="hq-tbl" id="cpAll"></div></div>';
    fetch('/camping/data/camp.json').then(function (r) { return r.json(); }).then(function (d) {
      D = d;
      $('#cpAll').innerHTML = '<div class="cp-ctl"><label for="cpLv">My level</label><span class="cp-step"><button type="button" data-d="-1" aria-label="Level down">−</button><input id="cpLv" type="number" min="1" max="60" inputmode="numeric"><button type="button" data-d="1" aria-label="Level up">+</button></span>' +
        '<select id="cpCls" aria-label="Your class"><option value="">Pick your class</option>' + Object.keys(D.best).sort().map(function (c) { return '<optgroup label="' + A.clsName(c) + '">' + Object.keys(D.best[c]).map(function (s) {
          return '<option value="' + c + ' ' + s + '">' + A.specName(s).replace(/ tank$/, '') + ' ' + A.clsName(c) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select></div>' +
        '<p class="cp-ans" id="cpAns"></p><p class="cp-how">Each player puts down one item. Sit or craft by the fire for a minute, and the buffs stay for an hour. Any player can use what others put down.</p>' +
        '<div id="cpList"></div><h2>The fire itself</h2><div id="cpFire"></div>' +
        '<details class="cp-more"><summary>' + D.big.length + ' bigger camp items from skill ' + D.big[0].l + ': workbenches, a repair bot, a greenhouse</summary><div id="cpBig"></div></details><p class="cp-asof" id="cpAsOf"></p>';
      $('.cp-more').addEventListener('toggle', function () { big = this.open; if (big) drawBig(); });
      $('#cpLv').addEventListener('change', function () { setL(this.value); }); $('#cpLv').addEventListener('focus', function () { this.select(); });
      $('#cpCls').addEventListener('change', function () { var v = this.value.split(' '); CL = v[0]; SP = v[1] || ''; controls(); draw(); });
      root.addEventListener('click', function (e) { var b = e.target.closest('.cp-step [data-d]'); if (b) setL(LV + +b.dataset.d); });
      follow(); $('.hq-loading').classList.remove('hq-loading');
      Promise.all([A.prices(), A.recipeIdx()]).then(function (r) { PRI = r[0] || false; RX = r[1] || { r: {}, by: {}, vend: {} }; draw(); });
      A.game(follow); addEventListener('ws-files', function () { A.game(follow); }); addEventListener('ws-char', follow); if (window.WFCHAR && WFCHAR.on) WFCHAR.on(follow);
    }).catch(function () { $('.hq-wait').textContent = 'Could not load the camp items. Check your connection and reload.'; });
  };
})();
