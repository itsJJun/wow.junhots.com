/* Waylaid Crates (5 Dec, wowf.io idea #10): /waylaid-crates/
   What each material crate asks for, what every bundle costs you today (vendor, auction house, or made yourself from
   cheaper parts: the Recipes pages' cost), the cheapest bundle per crate, and how much of each you already have
   (your game files: bags, bank and mail, alts too). Where to hand in for your faction, on a map.
   Data: /waylaid-crates/data/crates.json (scripts/crates_data.py, from the game's own files). Drawn with the Items pages'
   helpers: db.js calls window.wsCrates(A) on this page. */
(function () {
  'use strict';
  var TYI = ['inv_misc_herb_07', 'inv_ore_copper_01', 'inv_fabric_wool_01', 'inv_enchant_duststrange', 'inv_fabric_linen_02', 'inv_ingot_02', 'inv_gizmo_bronzeframework_01'];
  var TIER_ABOUT = ['level 10 and up', 'level 10 and up', 'level 20 and up', 'level 35 and up'];
  window.wsCrates = function (A) {
    var esc = A.esc, coin = A.coin, ic = A.ic, root = A.root;
    var P = new URLSearchParams(location.search), D = null, PRI = null, RX = null, open = '';
    var B = { ty: P.has('ty') ? +P.get('ty') : -1, t: P.has('t') ? +P.get('t') : -1, f: P.get('f') || '', mine: P.get('mine') === '1' };
    root.innerHTML = '<div class="hq hd wc"><header class="hq-head"><span class="hd-crest q2">' + ic('inv_crate_05', 'hd-cimg') + '</span><div><h1>Waylaid Crates</h1>' +
      '<div class="hq-meta"><span>Fill a crate with any one bundle and hand it in for Merchant\'s Favor. What every bundle costs you today, and what you already have.</span></div></div></header>' +
      '<div id="wcLoop" class="wc-loop"></div><div id="wcHub" class="wc-hubs"></div><div class="hq-flt" id="wcFlt"></div><div id="wcBest" class="wc-best"></div>' +
      '<div class="hq-tbl" id="wcList"><p class="hq-q">Loading the crates…</p></div>' +
      '<p class="hq-srcs"><a href="/about/" title="Crates and bundles: the game\'s own files (each crate\'s Stock Crate spell). Hand-in NPCs and the Supply Officers\' wares: QuestieDB (Forever). Shipping Label reward: Blizzard\'s Forever quest data. Prices: Blizzard\'s hourly auction data.">Sources</a> · <button type="button" data-ws-feedback>Something wrong?</button></p></div>';
    var it = function (id) { return D.items[id] || ['Item ' + id, 1, '', '']; };
    var iurl = function (id) { var x = it(id); return x[3] ? '/item/' + id + '/' + x[3] : ''; };
    function fac() { return B.f === 'A' || B.f === 'H' ? B.f : A.myFac() || 'H'; }
    function have(id) { var G = A.getGame(); return G ? [G.have[id] || 0, G.alts[id] || 0] : null; }
    function save() {
      var o = new URLSearchParams();
      if (B.ty >= 0) o.set('ty', B.ty); if (B.t >= 0) o.set('t', B.t); if (B.f && B.f !== A.myFac()) o.set('f', B.f); if (B.mine) o.set('mine', 1);
      history.replaceState(null, '', location.pathname + (o.toString() ? '?' + o : ''));
    }
    // one bundle: count x the cheapest way to get one (vendor, auction house, or make it), and how many you have
    function bundle(b) {
      var u = PRI && RX ? A.unitCost(b[0], PRI, RX, 0) : null, h = have(b[0]);
      return { id: b[0], n: b[1], u: u, cost: u ? u.c * b[1] : null, h: h, ready: h ? h[0] >= b[1] : false };
    }
    function crateRows() {
      return D.crates.map(function (c) {
        var bs = c.b.map(bundle), priced = bs.filter(function (x) { return x.cost != null; });
        var best = priced.length ? priced.reduce(function (a, x) { return x.cost < a.cost ? x : a; }) : null;
        return { c: c, bs: bs, best: best, ready: bs.some(function (x) { return x.ready; }) };
      });
    }

    // ---- the loop, as pictures: crate -> label -> material crate -> one bundle -> sealed crate -> hand in -> favour
    function loop() {
      var F = fac(), hub = D.hubs[F], intake = D.npcs[hub.intake], sealed = D.loop.sealed[2][0], mat = D.crates.filter(function (c) { return c.t === 0; });
      var step = function (pic, name, sub, card) {
        return '<span class="hq-hv wc-st" tabindex="0"><span class="hq-hn">' + pic + '<b>' + name + '</b><i>' + sub + '</i></span><span class="hq-card" role="tooltip">' + card + '</span></span>';
      };
      var arrow = '<span class="wc-ar" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
      var x0 = it(D.loop.crate), fav = D.favor;
      document.getElementById('wcLoop').innerHTML = '<div class="wc-steps">' + [
        step(ic(x0[2], 'hd-ic wc-sic', x0[1]), 'Waylaid Crate', 'read its label', '<b class="q2t">Waylaid Crate</b><span>Read the label on it and it turns into one of the material crates below.</span>'),
        step('<span class="wc-pile">' + mat.slice(0, 4).map(function (c) { return ic(it(c.id)[2], 'hd-ic', c.q); }).join('') + '</span>', 'Material crate', D.crates.length + ' kinds',
          '<b>A material crate</b><span>Herbs, ore, cloth and leather, enchanting dust, and crafted fabrics, bars and parts, in four tiers. Each lists a few bundles.</span>'),
        step('<span class="wc-pile">' + mat[0].b.slice(0, 3).map(function (b) { return ic(it(b[0])[2], 'hd-ic', it(b[0])[1]); }).join('') + '</span>', 'Fill it', 'with any one bundle',
          '<b>Pick one bundle</b><span>You only need one of the listed bundles, not all of them. The list below shows which one is cheapest today.</span>'),
        step(ic(it(sealed)[2], 'hd-ic wc-sic', 2), 'Sealed crate', 'same tier', '<b>Sealed crate</b><span>' + esc(it(sealed)[0].replace(/Apprentice /, '')) + ': deliver it to your faction\'s trade representative.</span>'),
        step(ic('inv_tabard_merchant' + (F === 'A' ? 'alliance' : 'horde') + 'c60', 'hd-ic wc-sic', 1), 'Hand it in', esc(intake.n), '<b>' + esc(hub.org) + '</b><span>' + esc(intake.n) + ', ' + esc(intake.title) + ', ' + esc(D.zones[intake.zone] || '') + '.</span>'),
        step(ic(fav.ic, 'hd-ic wc-sic', 2), fav.n, 'spend it there', '<b class="q2t">' + esc(fav.n) + '</b><span>' + esc(fav.d) + '</span>')
      ].join(arrow) + '</div>';
    }

    // ---- your faction's trade hub: who takes the crates, who sells for Merchant's Favor, a map
    function hubs() {
      var F = fac(), h = D.hubs[F], intake = D.npcs[h.intake], off = D.npcs[h.officer], lab = D.label[F];
      var who = function (id, n) { return '<span class="wc-npc" data-npc="' + id + '" tabindex="0"><b>' + esc(n.n) + '</b> <i>' + esc(n.title) + '</i></span>'; };
      var wares = [h.officer].concat(h.more).reduce(function (a, n) { return a.concat(D.npcs[n].sells); }, []);
      var ware = function (id) {
        var x = it(id), u = iurl(id), inner = ic(x[2], 'hd-ic s', x[1]) + '<span class="q' + x[1] + 't">' + esc(x[0]) + '</span>';
        return u ? '<a class="wc-ware" href="' + u + '">' + inner + '</a>' : '<span class="wc-ware">' + inner + '</span>';
      };
      document.getElementById('wcHub').innerHTML = '<div class="wc-hub">' +
        '<div class="wc-hmap" id="wcMap"></div>' +
        '<div class="wc-hinfo"><div class="wc-hh">' + ic('inv_tabard_merchant' + (F === 'A' ? 'alliance' : 'horde') + 'c60', 'hd-ic', 1) + '<div><b>' + esc(h.org) + '</b><span>' +
        (F === 'A' ? 'Three Corners, Redridge Mountains' : 'West of the Crossroads, The Barrens') + seg() + '</span></div></div>' +
        '<ul class="wc-hl"><li><span class="hd-bk q">Hand in</span>' + who(h.intake, intake) + '</li><li><span class="hd-bk c">Buy</span>' + who(h.officer, off) +
        h.more.map(function (n) { return ' · ' + who(n, D.npcs[n]); }).join('') + '</li>' +
        '<li><span class="hd-bk">Label</span><span>The crate\'s <b>Shipping Label</b> quest: ' + D.labelFavor + ' ' + esc(D.favor.n) + ' and ' + Number(lab.rep).toLocaleString('en-US') + ' reputation</span></li></ul>' +
        (wares.length ? '<div class="wc-wares"><span class="hd-k">Some of what they sell</span>' + wares.map(ware).join('') + '</div>' : '') + '</div></div>';
      if (window.WSNPC && WSNPC.mapOf) WSNPC.mapOf(String(h.intake), 2).then(function (m) { var el = document.getElementById('wcMap'); if (m && el && fac() === F) el.innerHTML = m.html; });
    }
    function seg() {
      return '<span class="hq-seg wc-fseg" role="group" aria-label="Faction">' + [['H', 'Horde'], ['A', 'Alliance']].map(function (o) {
        return '<button type="button" data-f="' + o[0] + '" class="' + (fac() === o[0] ? 'on' : '') + '"><i class="hq-fd ' + o[0] + '"></i>' + o[1] + '</button>'; }).join('') + '</span>';
    }

    function controls() {
      var G = A.getGame();
      document.getElementById('wcFlt').innerHTML = '<div class="hq-frow"><span class="hd-cats">' +
        '<button type="button" class="hq-chip' + (B.ty < 0 ? ' on' : '') + '" data-ty="-1">All</button>' + D.types.map(function (t, i) {
          return '<button type="button" class="hq-chip' + (B.ty === i ? ' on' : '') + '" data-ty="' + i + '">' + ic(TYI[i], 'hd-ic xs') + t + '</button>'; }).join('') + '</span></div>' +
        '<div class="hq-frow"><span class="hq-seg" role="group" aria-label="Tier"><button type="button" data-t="-1" class="' + (B.t < 0 ? 'on' : '') + '">Every tier</button>' +
        D.tiers.map(function (t, i) { return '<button type="button" data-t="' + i + '" class="' + (B.t === i ? 'on' : '') + '" title="Crates for ' + TIER_ABOUT[i] + '">' + t + '</button>'; }).join('') + '</span>' +
        (G ? '<button type="button" class="hq-chip wc-mine' + (B.mine ? ' on' : '') + '" data-mine aria-pressed="' + B.mine + '"><svg class="hq-tick" viewBox="0 0 16 16"><path d="m3 8.5 3 3 7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Ready to fill from your bags</button>' :
          '<span class="wc-hint">Load your game files to see what you already have</span>') +
        '<span class="wc-key"><span><svg class="wc-ok" viewBox="0 0 16 16"><path d="m3 8.5 3 3 7-7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>you can fill it now</span>' +
        '<span><i class="wc-kb"></i>cheapest bundle</span><span><b class="q2t">Green</b> crate = crafted materials</span></span></div>';
    }

    function tileCard(c, x, best) {
      var n = it(x.id), u = x.u, how = !u ? '' : u.how === 'make' ? 'Make it yourself' + (RX.r[u.rid] && RX.p[RX.r[u.rid][1]] ? ' (' + esc(RX.p[RX.r[u.rid][1]][0]) + ')' : '') + ': ' + u.from.map(function (f) { return f[1] + ' ' + esc(it(f[0])[0]); }).join(' + ') + ' each' :
        u.how === 'vendor' ? 'Sold by ' + soldBy(x.id) : 'Cheapest on the auction house now';
      var sd = D.sold && D.sold[x.id], lim = sd && sd.lim ? '<span class="hq-q">Vendors sell only a few at a time: ' + soldBy(x.id) + '</span>' : '';
      return '<b class="q' + n[1] + 't">' + x.n + ' × ' + esc(n[0]) + '</b>' +
        (u ? '<span>' + coin(u.c) + ' each · ' + how + '</span><span>Whole bundle: <b>' + coin(x.cost) + '</b>' + (best ? ' · the cheapest for this crate' : '') + '</span>' : '<span>Not on the auction house right now</span>') + lim +
        (x.h ? '<span>' + (x.h[0] >= x.n ? 'You have enough: ' : 'You have ') + x.h[0] + ' of ' + x.n + (x.h[1] ? ' · alts ' + x.h[1] : '') + '</span>' : '') +
        (iurl(x.id) ? '<span class="hq-q">Click: open the item page</span>' : '');
    }
    function tile(c, x, best) {
      var n = it(x.id), pct = x.h ? Math.min(1, x.h[0] / x.n) : 0, u = iurl(x.id);
      var cls = 'wc-b' + (best ? ' best' : '') + (x.ready ? ' ready' : '') + (x.cost == null && PRI ? ' none' : '');
      var inner = '<span class="wc-bi">' + ic(n[2], 'hd-ic', n[1]) + '<em>' + x.n + '</em>' + (x.ready ? '<svg class="wc-ok" viewBox="0 0 16 16"><path d="m3 8.5 3 3 7-7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '') + '</span>' +
        '<span class="wc-bt"><span class="wc-bn">' + esc(n[0]) + '</span><span class="wc-bc">' + (x.cost != null ? coin(x.cost) : PRI === null ? '…' : '—') + (x.u && x.u.how === 'make' ? '<i class="wc-mk">make</i>' : x.u && x.u.how === 'vendor' ? '<i class="wc-mk v">vendor</i>' : '') + '</span>' +
        (x.h ? '<span class="wc-hv" style="--p:' + Math.round(pct * 100) + '%"><i></i><span>' + Math.min(x.h[0], 9999) + '/' + x.n + '</span></span>' : '') + '</span>';
      return '<span class="hq-hv ' + cls + '" tabindex="0">' + (u ? '<a class="hq-hn" href="' + u + '">' + inner + '</a>' : '<span class="hq-hn">' + inner + '</span>') +
        '<span class="hq-card" role="tooltip">' + tileCard(c, x, best) + '</span></span>';
    }
    function draw() {
      var rows = crateRows().filter(function (r) { return (B.ty < 0 || r.c.ty === B.ty) && (B.t < 0 || r.c.t === B.t) && (!B.mine || r.ready); });
      // the cheapest crate to fill in each tier (of what's shown)
      var tiers = D.tiers.map(function (t, i) {
        var l = rows.filter(function (r) { return r.c.t === i && r.best; });
        return l.length ? l.reduce(function (a, r) { return r.best.cost < a.best.cost ? r : a; }) : null;
      });
      document.getElementById('wcBest').innerHTML = PRI ? '<div class="wc-bh"><span class="hd-k">Cheapest to fill now</span><span class="wc-ah"><b>' + esc(A.houseName()) + '</b>' + (PRI.raw ? ' · prices from <b title="' + esc(new Date(PRI.raw.asOf * 1000).toLocaleString()) + '">' + hhmm(PRI.raw.asOf) + '</b>, new every hour' : '') + '</span>' +
        '<span class="wc-fv">How much ' + esc(D.favor.n) + ' each crate gives: not known yet</span></div>' + tiers.map(function (r, i) {
        if (!r) return '';
        var b = it(r.best.id);
        return '<button type="button" class="wc-bk" data-go="' + r.c.id + '" title="The cheapest ' + D.tiers[i] + ' crate to fill today: click to see it">' + ic(it(r.c.id)[2], 'hd-ic s', r.c.q) +
          '<span class="wc-bkn">' + esc(crateName(r.c)) + '<i>' + r.best.n + ' ' + esc(b[0]) + '</i></span><b>' + coin(r.best.cost) + '</b></button>';
      }).join('') : '';
      var list = document.getElementById('wcList');
      if (!rows.length) { list.innerHTML = '<p class="hq-none">' + (B.mine ? 'Nothing in your bags fills a crate yet. Try another type or tier.' : 'No crates match.') + '</p>'; return; }
      list.innerHTML = '<table class="wc-t"><colgroup><col class="c-cr"><col><col class="c-pr"></colgroup><thead><tr><th title="Level = the level you need to open the crate (the game\'s files)">Crate</th><th>Fill it with any one bundle <i>· price of the whole bundle today</i></th><th>Cheapest bundle</th></tr></thead><tbody>' +
        rows.map(function (r) {
          var c = r.c, x = it(c.id), u = iurl(c.id);
          return '<tr id="wc' + c.id + '" class="' + (open === String(c.id) ? 'hl' : '') + '"><td class="cr">' + (u ? '<a class="hd-il q' + c.q + 't" href="' + u + '">' : '<span class="hd-il q' + c.q + 't">') + ic(x[2], 'hd-ic s', c.q) +
            '<span>' + esc(crateName(c)) + '<i>' + D.types[c.ty] + ' · level ' + c.rl + '</i></span>' + (u ? '</a>' : '</span>') + '</td>' +
            '<td><div class="wc-bs">' + r.bs.map(function (b) { return tile(c, b, r.best && b === r.best && r.bs.length > 1); }).join('') + '</div></td>' +
            '<td class="pr">' + (r.best ? coin(r.best.cost) : PRI === null ? '…' : '<span class="hq-q" title="None of its bundles is on the auction house right now">—</span>') + '</td></tr>';
        }).join('') + '</tbody></table>';
    }
    // a bundle is 10-20 at once, so recipes on a cooldown (Transmute: Iron to Gold makes one Gold Bar per cast) don't count as "make it"
    function noCooldown(rx) {
      var by = {}; Object.keys(rx.by).forEach(function (id) { var l = rx.by[id].filter(function (rid) { return !/^Transmute:/.test(rx.r[rid][0]); }); if (l.length) by[id] = l; });
      return by;
    }
    function hhmm(t) { return new Date(t * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
    function soldBy(id) { var sd = D.sold && D.sold[id]; return sd ? sd.w.map(function (w) { return esc(w[0]) + (w[1] ? ' (' + esc(w[1]) + ')' : ''); }).join(', ') + (sd.n > sd.w.length ? ' and ' + (sd.n - sd.w.length) + ' more' : '') : 'vendors'; }
    function crateName(c) { return it(c.id)[0].replace(/^Waylaid Crate: /, ''); }

    root.addEventListener('click', function (e) {
      var t = e.target.closest('[data-ty],[data-t],[data-f],[data-mine],[data-go]'); if (!t) return;
      if (t.hasAttribute('data-go')) {
        var row = document.getElementById('wc' + t.dataset.go); if (!row) return;
        open = t.dataset.go; row.scrollIntoView({ block: 'center', behavior: 'smooth' });
        document.querySelectorAll('.wc-t tr.hl').forEach(function (r) { r.classList.remove('hl'); }); row.classList.add('hl'); return;
      }
      if (t.hasAttribute('data-ty')) B.ty = +t.dataset.ty;
      if (t.hasAttribute('data-t')) B.t = +t.dataset.t;
      if (t.hasAttribute('data-mine')) B.mine = !B.mine;
      if (t.hasAttribute('data-f')) { B.f = t.dataset.f; loop(); hubs(); }
      open = ''; save(); controls(); draw();
    });
    fetch('/waylaid-crates/data/crates.json').then(function (r) { return r.json(); }).then(function (d) {
      D = d; loop(); hubs(); controls(); draw();
      // vendor prices: only sellers with unlimited stock (crates.json "vend"), never the 1-5 at a time herb and part sellers
      Promise.all([A.prices(), A.recipeIdx()]).then(function (r) { PRI = r[0] || false; RX = r[1] ? { r: r[1].r, by: noCooldown(r[1]), p: r[1].p, vend: D.vend || {} } : null; draw(); });
      var again = function () { controls(); draw(); };
      A.game(again); addEventListener('ws-files', function () { A.game(again); });
    }).catch(function () { document.getElementById('wcList').innerHTML = '<p>Could not load the crates. Check your connection and reload.</p>'; });
  };
})();
