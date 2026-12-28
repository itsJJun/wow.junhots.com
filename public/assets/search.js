/* Site search (4 Dec, after studying wowf.io: a search on every page). site.js loads this on the first click on Search,
   or on "/" or Ctrl+K anywhere. One box finds tools (from this page's side menu), dungeons (/data/search.json),
   zones (opens the Quests list for that zone) and quests (/quest/data/index.json, fetched when the box first opens),
   items and recipes (5 Dec: /item/data/index.json and /recipe/data/index.json, fetched once you type).
   Keys: arrows move, Enter opens, Esc closes. */
(function () {
  'use strict';
  if (window.WSSEARCH) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nf = function (n) { return Number(n).toLocaleString('en-US'); };
  var ICON = { d: '/assets/icons/inv_misc_bone_humanskull_01.webp', z: '/assets/icons/inv_misc_map_01.webp', q: '/assets/ui/hl-quest.png' };
  var ITEMS = null, RECS = null, DBP = null, PROFN = {};
  function loadDb() {   // items and recipes: bigger lists, so only once something is typed
    if (DBP) return DBP;
    var j = function (u) { return fetch(u).then(function (r) { return r.json(); }).catch(function () { return null; }); };
    return (DBP = Promise.all([j('/item/data/index.json'), j('/recipe/data/index.json')]).then(function (r) {
      var it = (r[0] || {}).i || {}, rc = (r[1] || {}).r || {};
      Object.keys((r[1] || {}).p || {}).forEach(function (k) { PROFN[k] = r[1].p[k][0]; });
      ITEMS = Object.keys(it).filter(function (k) { return it[k][8]; }).map(function (k) { var v = it[k]; return { n: v[0], l: v[0].toLowerCase(), h: '/item/' + k + '/' + v[9], q: v[1], ic: v[2], il: v[3], id: k, tg: +(v[5] === 7) }; });   // (tg: a material, what a crafter means by "copper" or "linen")
      RECS = Object.keys(rc).map(function (k) { var v = rc[k]; return { n: v[0], l: v[0].toLowerCase(), h: '/recipe/' + k + '/' + v[7], p: v[1], sk: v[2], ic: v[3], q: v[4], id: k }; });
    }));
  }
  var TOOLS = null, DUN = null, QUESTS = null, ZONES = null, box = null, inp = null, res = null, sel = 0, last = null, back = null;

  // what people type for a page or a dungeon that has another name
  var ALSO = {
    '/auction-house/': 'ah prices market trading history sold', '/mat-timing/': 'materials when to buy prices ah', '/vendor-flips/': 'vendor deals gold making prices ah', '/tailoring-finder/': 'crafting profit gold making professions what to craft',
    '/sell-spare-mats/': 'materials selling', '/farm-finder/': 'farming gold making grinding where to farm', '/profession-leveling/': 'professions trainers 1-300', '/enchants/': 'enchanting', '/enchant-macros/': 'enchanting macros',
    '/recipe/': 'crafting patterns formulas plans schematics professions', '/gathering-map/': 'herbs herbalism mining ore veins skinning fishing nodes', '/waylaid-crates/': 'waylaid supplies reputation',
    '/gear-upgrades/': 'bis best in slot weapons armor compare', '/talent-planner/': 'talents builds specs trees calculator', '/level-route/': 'leveling guide 1-60 questing', '/dungeons/': 'instances loot bosses', '/item/': 'gear loot weapons armor database',
    '/camping/': 'campfire camp fire buffs tent lute mana well first aid kit', '/world-map/': 'zones cities flight paths', '/demon-trainer/': 'pets grimoires imp voidwalker succubus felhunter', '/hunter-pets/': 'taming beasts', '/class-spells/': 'skills abilities trainers ranks', '/census/': 'players population realms races classes factions horde alliance', '/setup/': 'addons snapshot load files help', '/updates/': 'news patch notes changes'
  }, SHORT = { 'ragefire-chasm': 'rfc', 'the-deadmines': 'dm vc', 'wailing-caverns': 'wc', 'shadowfang-keep': 'sfk', 'blackfathom-deeps': 'bfd', 'the-stockade': 'stocks', gnomeregan: 'gnomer', 'razorfen-kraul': 'rfk', 'razorfen-downs': 'rfd',
    'scarlet-monastery-graveyard': 'sm gy', 'scarlet-monastery-library': 'sm lib', 'scarlet-monastery-armory': 'sm arms', 'scarlet-monastery-cathedral': 'sm cath', zulfarrak: 'zf', 'sunken-temple': 'st', 'blackrock-depths': 'brd', 'lower-blackrock-spire': 'lbrs', 'upper-blackrock-spire': 'ubrs',
    'dire-maul-east': 'dm dme', 'dire-maul-west': 'dm dmw', 'dire-maul-north': 'dm dmn' }, PROFS = [['Alchemy', 'trade_alchemy'], ['Blacksmithing', 'trade_blacksmithing'], ['Enchanting', 'trade_engraving'], ['Engineering', 'trade_engineering'], ['Herbalism', 'trade_herbalism'],
    ['Leatherworking', 'inv_misc_armorkit_17'], ['Mining', 'trade_mining'], ['Skinning', 'inv_misc_pelt_wolf_01'], ['Tailoring', 'trade_tailoring'], ['First Aid', 'spell_holy_sealofsacrifice'], ['Cooking', 'inv_misc_food_15'], ['Fishing', 'trade_fishing']];
  function tools() {
    if (TOOLS) return TOOLS;
    var seen = {};
    TOOLS = Array.prototype.map.call(document.querySelectorAll('.ws-snav a[href]'), function (a) {
      var img = a.querySelector('img, svg'), t = (a.querySelector('span') || a).textContent.trim();
      return { n: t, l: t.toLowerCase(), h: a.getAttribute('href'), ic: img ? img.outerHTML.replace(/ width="\d+" height="\d+"/, '') : '' };
    }).filter(function (x) { if (!x.n || seen[x.h]) return false; seen[x.h] = 1; return true; });
    TOOLS.forEach(function (x) { x.k = ALSO[x.h]; });
    // a holiday opens its quests (24 Dec: "winter veil" found two quests of that name, not the 32 of the holiday)
    if (window.wsHolidays) wsHolidays().forEach(function (w) { TOOLS.push({ n: w.name.replace(/^Feast of | Fire Festival$|^Stranglethorn /, '') + ' quests', l: w.name.toLowerCase() + ' quests', k: 'holiday holidays event seasonal' + (w.now ? ' now' : ''), typed: 1, m: w.when,
      h: '/quest/?k=64&q=' + encodeURIComponent(w.name.toLowerCase()), ic: '<img src="/assets/ui/hl-quest.png" alt="">' }); });
    // a profession opens on its own plan
    PROFS.forEach(function (p) { TOOLS.push({ n: p[0] + ' leveling', l: p[0].toLowerCase() + ' leveling', h: '/profession-leveling/#' + p[0].toLowerCase().replace(' ', ''), typed: 1,
      ic: '<img src="https://wow.zamimg.com/images/wow/icons/medium/' + p[1] + '.jpg" alt="" style="border-radius:2px">' }); });
    TOOLS.forEach(function (x, i) { x.o = i; });
    return TOOLS;
  }
  function load() {
    if (QUESTS) return Promise.resolve();
    var j = function (u) { return fetch(u).then(function (r) { return r.json(); }).catch(function () { return null; }); };
    return Promise.all([j('/data/search.json'), j('/quest/data/index.json')]).then(function (r) {
      DUN = ((r[0] || {}).d || []).map(function (x) { return { n: x[0], l: x[0].toLowerCase(), h: '/dungeons/#' + x[1], lo: x[2], hi: x[3], s: SHORT[x[1]] }; });
      var z = {}, q = (r[1] || {}).q || {}, dn = {};
      QUESTS = Object.keys(q).map(function (k) {
        var v = q[k]; if (v[2]) z[v[2]] = (z[v[2]] || 0) + 1;
        return { n: v[0], l: v[0].toLowerCase(), h: '/quest/' + k + '/' + v[4], lv: Math.max(+v[1] || 0, +(v[5] || 0)), w: v[2] || '', wh: v[9], f: v[3], id: k };
      });
      DUN.forEach(function (x) { dn[x.n] = 1; });   // (a dungeon is listed as a dungeon, not again as a zone)
      ZONES = Object.keys(z).filter(function (n) { return !dn[n]; }).map(function (n) { return { n: n, l: n.toLowerCase(), h: '/quest/?z=' + encodeURIComponent(n), c: z[n] }; });
    });
  }
  // best first: whole name (or a dungeon's short name), starts with the word, starts with it, a word starts with it, anywhere (not for two letters)
  function score(x, t) {
    var i = x.l.indexOf(t); if (x.s && (' ' + x.s + ' ').indexOf(' ' + t + ' ') >= 0) return 0;
    if (i < 0) return x.k && t.length > 1 && (' ' + x.k + ' ').indexOf(' ' + t + (t.length < 3 ? ' ' : '')) >= 0 ? 2 : -1;
    return (x.l === t ? 0 : i === 0 ? (/[a-z]/.test(x.l[t.length] || '') ? 1.1 : 1) : /[\s:'(-]/.test(x.l[i - 1]) ? 2 : t.length < 3 ? -1 : 3);
  }
  function find(list, t, max, tie) {
    if (!list) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) { var s = score(list[i], t); if (s >= 0 || String(list[i].id) === t) out.push([s < 0 ? 0 : s, list[i]]); }
    out.sort(function (a, b) { return a[0] - b[0] || (tie ? tie(a[1], b[1]) : 0) || a[1].n.length - b[1].n.length; });
    return out.slice(0, max).map(function (x) { return x[1]; });
  }
  // three or more quests of one name (parts of a chain, or one per city) are one line that opens the list
  function once(l) {
    var n = {}; l.forEach(function (x) { n[x.l] = (n[x.l] || 0) + 1; });
    return l.filter(function (x) { return n[x.l]; }).map(function (x) { var c = n[x.l]; if (!c) return null; if (c < 3) return x; n[x.l] = 0; return { n: x.n, l: x.l, h: '/quest/?q=' + encodeURIComponent(x.l), c: c }; }).filter(Boolean);
  }
  function myFac() { return window.WSNPC && WSNPC.fac ? WSNPC.fac() : null; }
  function mark(n, t) {
    var i = n.toLowerCase().indexOf(t); if (!t || i < 0) return esc(n);
    return esc(n.slice(0, i)) + '<mark>' + esc(n.slice(i, i + t.length)) + '</mark>' + esc(n.slice(i + t.length));
  }
  var QC = ['#9d9d9d', '#fff', '#1eff00', '#4d9dff', '#c27cf2', '#ff8000'];
  // level, zone, side; on a phone the quest's name comes first: side, then zone, are left out whole where the line has no room
  function qmeta(x) {
    var p = [x.lv ? 'Level ' + x.lv : '', x.wh && myFac() === 'H' ? x.wh : x.w || '', x.f ? (x.f === 'A' ? 'Alliance' : 'Horde') : ''].filter(Boolean), room = innerWidth > 640 ? 1e9 : (innerWidth - 84) / 6.9;
    while (p.length > 1 && x.n.length + .87 * p.join(' · ').length > room) p.pop();
    return esc(p.join(' · '));
  }
  function row(x, kind, t, meta) {
    var ic = kind === 't' ? x.ic : kind === 'i' || kind === 'r' ? '<img src="https://wow.zamimg.com/images/wow/icons/medium/' + esc(x.ic) + '.jpg" alt="" loading="lazy" style="border-radius:2px">' : '<img src="' + ICON[kind] + '" alt="">';
    return '<a class="ws-sr" href="' + esc(x.h) + '"><span class="ws-sri">' + ic + '</span><b' + (kind === 'i' && x.q !== 1 ? ' style="color:' + QC[x.q] + '"' : '') + '>' + mark(x.n, t) + '</b>' + (meta ? '<i>' + meta + '</i>' : '') + '</a>';
  }
  function draw() {
    var t = inp.value.trim().toLowerCase(), html = '', fac = myFac();
    var group = function (label, rows) { if (rows) html += '<div class="ws-sg" role="presentation">' + label + '</div>' + rows; };
    if (!t) {
      group('Tools', tools().filter(function (x) { return !x.typed; }).map(function (x) { return row(x, 't', ''); }).join(''));
      res.innerHTML = html; mv(0); return;
    }
    group('Tools', find(tools(), t, 5, function (a, b) { return a.o - b.o; }).map(function (x) { return row(x, 't', t, x.m && innerWidth > 640 ? esc(x.m) : ''); }).join(''));
    group('Dungeons', find(DUN, t, 4, function (a, b) { return a.lo - b.lo; }).map(function (x) { return row(x, 'd', t, 'Level ' + x.lo + '–' + x.hi); }).join(''));
    group('Zones', find(ZONES, t, 4, function (a, b) { return b.c - a.c; }).map(function (x) { return row(x, 'z', t, nf(x.c) + (x.c === 1 ? ' quest' : ' quests')); }).join(''));
    // quests, items and recipes: the group with the closest name first
    var gs = [], best = function (l) { return l.length ? Math.max(0, score(l[0], t)) : 9; };
    var ql = once(find(QUESTS, t, 60, function (a, b) { return (fac && a.f && a.f !== fac) - (fac && b.f && b.f !== fac) || a.lv - b.lv; })).slice(0, 7);
    gs.push([best(ql), 0, 'Quests', ql.map(function (x) { return row(x, 'q', t, x.c ? x.c + ' quests' : qmeta(x)); }).join('')]);
    if (t.length >= 2) {
      if (!ITEMS) loadDb().then(function () { if (box && !box.hidden) draw(); });
      var il = find(ITEMS, t, 5, function (a, b) { return b.tg - a.tg || b.q - a.q; }), rl = find(RECS, t, 4, function (a, b) { return a.sk - b.sk; });
      // (the thing itself before a quest named after it: Runecloth)
      var short = function (l) { return Math.min.apply(null, l.map(function (x) { return x.n.length; }).concat(99)); };
      gs.push([best(il), il.length && il[0].n.length <= short(ql) ? -1 : 1, 'Items', il.map(function (x) { return row(x, 'i', t, x.tg ? 'Material' : x.il ? 'Item level ' + x.il : ''); }).join('')]);
      gs.push([best(rl), 2, 'Recipes', rl.map(function (x) { return row(x, 'r', t, esc(PROFN[x.p] || '') + ' ' + x.sk); }).join('')]);
    }
    gs.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).forEach(function (g) { group(g[2], g[3]); });
    if (!QUESTS) html += '<div class="ws-snone">Loading quests…</div>';
    else if (!html) html = '<div class="ws-snone">Nothing by that name. Try part of a word.</div>';
    res.innerHTML = html; mv(0);
  }
  function mv(i) {
    var as = res.querySelectorAll('a'); if (!as.length) { sel = 0; return; }
    sel = (i + as.length) % as.length;
    as.forEach(function (a, j) { a.classList.toggle('on', j === sel); a.setAttribute('aria-selected', String(j === sel)); });
    if (as[sel].scrollIntoView) as[sel].scrollIntoView({ block: 'nearest' });
  }
  function build() {
    var touch = matchMedia('(hover: none)').matches;   // (a finger has no Esc key)
    box = document.createElement('div');
    box.className = 'ws-search'; box.hidden = true;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Search the site');
    box.innerHTML = '<div class="ws-sbox"><label class="ws-sin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input type="search" placeholder="' + (matchMedia('(max-width: 640px)').matches ? 'Search the site' : 'Search tools, quests, items, recipes, dungeons') + '" autocomplete="off" spellcheck="false" aria-label="Search the site" aria-controls="wsSres">' + (touch ? '<button type="button" class="ws-sx">Close</button>' : '<kbd>Esc</kbd>') + '</label>' +
      '<div class="ws-sres" id="wsSres" role="listbox"></div></div>';
    document.body.appendChild(box);
    inp = box.querySelector('input'); res = box.querySelector('.ws-sres');
    inp.addEventListener('input', function () { draw(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mv(sel + (e.key === 'ArrowDown' ? 1 : -1)); }
      else if (e.key === 'Enter') { var a = res.querySelectorAll('a')[sel]; if (a) { e.preventDefault(); a.click(); } }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') e.preventDefault();   // (keep focus in the box)
    });
    res.addEventListener('mousemove', function (e) { var a = e.target.closest('a'); if (!a) return; var as = Array.prototype.indexOf.call(res.querySelectorAll('a'), a); if (as !== sel) mv(as); });
    box.addEventListener('mousedown', function (e) { if (e.target === box) close(); });
    if (touch) box.querySelector('.ws-sx').addEventListener('click', function () { close(); });
    res.addEventListener('click', function (e) {
      var a = e.target.closest('a'); if (!a) return;
      // the Quests list on its own page: a zone link only changes the address, so open it for real
      if (location.pathname === '/quest/' && /^\/quest\/\?/.test(a.getAttribute('href'))) { e.preventDefault(); location.href = a.href; }
      // another profession on the leveling page: the same page with another #, which it reads only when it opens
      if (location.pathname === '/profession-leveling/' && a.pathname === location.pathname && a.hash && a.hash !== location.hash) { e.preventDefault(); location.hash = a.hash; location.reload(); }
      close(true);
    });
  }
  function open(from) {
    if (!box) build();
    if (!box.hidden) { inp.focus(); return; }
    last = from || document.activeElement; back = document.documentElement.style.overflow;
    box.hidden = false; document.documentElement.style.overflow = 'hidden';
    inp.value = ''; draw(); inp.focus();
    load().then(function () { if (!box.hidden) draw(); });
  }
  function close(nav) {
    if (!box || box.hidden) return;
    box.hidden = true; document.documentElement.style.overflow = back || '';
    if (!nav && last && last.focus) last.focus();
  }
  // the page that wasn't found (/404.html, 23 Dec): up to eight pages named like the words of its address, the whole name first, then its longest word
  function near(text, max) {
    var t = String(text || '').toLowerCase().trim(); if (!t) return Promise.resolve('');
    return Promise.all([load(), loadDb()]).then(function () {
      var tries = [t].concat(t.split(/\s+/).filter(function (w) { return w.length > 3; }).sort(function (a, b) { return b.length - a.length; })), fac = myFac();
      for (var i = 0; i < tries.length; i++) {
        var w = tries[i], l = [[tools(), 't'], [DUN, 'd'], [ITEMS, 'i'], [QUESTS, 'q'], [RECS, 'r'], [ZONES, 'z']].reduce(function (o, g, k) {
          return o.concat(find(g[0], w, max, g[1] === 'q' ? function (a, b) { return (fac && a.f && a.f !== fac) - (fac && b.f && b.f !== fac) || a.lv - b.lv; } : g[1] === 'i' ? function (a, b) { return b.q - a.q; } : null).map(function (x) { return [score(x, w), k, x, g[1]]; })); }, []);
        // seven quests of one name = one line that opens the list
        var many = {}; l.forEach(function (r) { if (r[3] === 'q') many[r[2].l] = (many[r[2].l] || 0) + 1; });
        l = l.filter(function (r) { var n = r[3] === 'q' ? many[r[2].l] : 1; if (n > 1) { many[r[2].l] = 0; r[2] = { n: r[2].n, l: r[2].l, h: '/quest/?q=' + encodeURIComponent(r[2].l), c: n }; } return n; });
        if (l.length) return l.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).slice(0, max).map(function (r) {
          var x = r[2], k = r[3]; return row(x, k, w, { t: 'Tool', d: 'Dungeon · level ' + x.lo + '–' + x.hi, i: 'Item' + (x.il ? ' · level ' + x.il : ''), q: x.c ? x.c + ' quests' : 'Quest' + (x.lv ? ' · level ' + x.lv : ''), z: 'Quests of this zone', r: 'Recipe · ' + esc(PROFN[x.p] || '') + ' ' + x.sk }[k]); }).join('');
      }
      return '';
    });
  }
  window.WSSEARCH = { open: open, close: close, near: near };
})();
