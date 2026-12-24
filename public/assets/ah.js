// Auction house (/auction-house/, 5 Dec, idea #7 from the wowf.io study): everything listed on one auction house right
// now, sorted into the game's own categories. Each item: the cheapest price, its usual price (last 7 days), how far
// today is from usual, how many are listed, and a 14 day line. Click an item: its tooltip, a 14 day chart (usual and
// lowest), what buying the cheapest listings costs, and its item page.
// Data: Blizzard's hourly data for every auction house (site.js wsRaw / wsHist, trend.js WSTREND) and the item index
// (/item/data/index.json, scripts/db_pages.py). The house picked here is the one the whole site uses (ws.house).
(function () {
  'use strict';
  var root = document.getElementById('ah'); if (!root) return;
  var ICON = 'https://wow.zamimg.com/images/wow/icons/medium/';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nf = function (n) { return Math.round(n).toLocaleString('en-US'); };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  function coin(c) {
    if (c == null) return '<span class="ah-na">–</span>';
    c = Math.round(c); var g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100;
    if (!c) return '<span class="coin"><span class="c">0<span class="u">c</span></span></span>';
    return '<span class="coin">' + (g ? '<span class="g">' + nf(g) + '<span class="u">g</span></span>' : '') + (s && g < 100 ? '<span class="s">' + s + '<span class="u">s</span></span>' : '') +
      (k && !g ? '<span class="c">' + k + '<span class="u">c</span></span>' : '') + '</span>';
  }
  var plainCoin = function (c) { c = Math.round(c || 0); var g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100; return (g ? nf(g) + 'g ' : '') + (s && g < 100 ? s + 's ' : '') + (k && !g ? k + 'c' : '') || '0c'; };
  function ic(name, cls, q) { return '<img class="' + (cls || 'ah-ic') + (q != null ? ' q' + q : '') + '" src="' + ICON + esc(name || 'inv_misc_questionmark') + '.jpg" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">'; }
  var slugify = function (s) { return String(s).toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'; };

  // ---- the game's categories (in-game auction house order). An index row: [name, quality, icon, ilvl, req level, class, subclass, slot, ...]
  var S = function (cls, subs) { return function (r) { return r[5] === cls && (!subs || subs.indexOf(r[6]) >= 0); }; };
  var SLOT = function (slots) { return function (r) { return (r[5] === 4 || r[5] === 2) && slots.indexOf(r[7]) >= 0; }; };
  var AR = function (sub) { return function (r) { return r[5] === 4 && r[6] === sub && r[7] !== 16; }; };
  var CATS = [
    ['w', 'Weapons', 'inv_sword_04', [['1ha', 'One-handed axes', S(2, [0])], ['2ha', 'Two-handed axes', S(2, [1])], ['bow', 'Bows', S(2, [2])], ['gun', 'Guns', S(2, [3])],
      ['1hm', 'One-handed maces', S(2, [4])], ['2hm', 'Two-handed maces', S(2, [5])], ['pole', 'Polearms', S(2, [6])], ['1hs', 'One-handed swords', S(2, [7])],
      ['2hs', 'Two-handed swords', S(2, [8])], ['staff', 'Staves', S(2, [10])], ['fist', 'Fist weapons', S(2, [13])], ['dag', 'Daggers', S(2, [15])],
      ['thr', 'Thrown', S(2, [16])], ['xbow', 'Crossbows', S(2, [18])], ['wand', 'Wands', S(2, [19])], ['fish', 'Fishing poles', S(2, [20])], ['wo', 'Other weapons', S(2)]]],
    ['a', 'Armor', 'inv_chest_chain_05', [['cloth', 'Cloth', AR(1)], ['leather', 'Leather', AR(2)], ['mail', 'Mail', AR(3)], ['plate', 'Plate', AR(4)],
      ['shield', 'Shields', S(4, [6])], ['back', 'Cloaks', SLOT([16])], ['ring', 'Rings', SLOT([11])], ['neck', 'Necklaces', SLOT([2])], ['trink', 'Trinkets', SLOT([12])],
      ['held', 'Held in off-hand', SLOT([23])], ['shirt', 'Shirts and tabards', SLOT([4, 19])], ['relic', 'Librams, idols, totems', S(4, [7, 8, 9])], ['ao', 'Other armor', S(4)]]],
    ['c', 'Containers', 'inv_misc_bag_08', [['bag', 'Bags', S(1, [0])], ['soul', 'Soul bags', S(1, [1])], ['herbbag', 'Herb bags', S(1, [2])], ['ench', 'Enchanting bags', S(1, [3])], ['co', 'Other bags', S(1)]]],
    ['p', 'Consumables', 'inv_potion_51', [['food', 'Food and drink', S(0, [5])], ['pot', 'Potions', S(0, [1])], ['elix', 'Elixirs', S(0, [2])], ['flask', 'Flasks', S(0, [3])],
      ['scroll', 'Scrolls', S(0, [4])], ['band', 'Bandages', S(0, [7])], ['enh', 'Item enhancements', S(0, [6])], ['expl', 'Explosives', S(0, [0])], ['dev', 'Devices', S(0, [14])], ['po', 'Other', S(0)]]],
    ['t', 'Trade goods', 'inv_fabric_silk_01', [['tcloth', 'Cloth', S(7, [5])], ['tleather', 'Leather', S(7, [6])], ['metal', 'Metal and stone', S(7, [7])], ['herb', 'Herbs', S(7, [9])],
      ['meat', 'Cooking', S(7, [8])], ['tench', 'Enchanting', S(7, [12])], ['elem', 'Elemental', S(7, [10])], ['parts', 'Parts', S(7, [1])],
      ['reag', 'Reagents', function (r) { return r[5] === 5 || (r[5] === 15 && r[6] === 1); }], ['to', 'Other', S(7)]]],
    ['m', 'Ammo and quivers', 'inv_ammo_arrow_02', [['arrow', 'Arrows', S(6, [2])], ['bullet', 'Bullets', S(6, [3])], ['quiver', 'Quivers', S(11, [2])], ['pouch', 'Ammo pouches', S(11, [3])],
      ['mo', 'Other', function (r) { return r[5] === 6 || r[5] === 11; }]]],
    ['r', 'Recipes', 'inv_scroll_03', [['alch', 'Alchemy', S(9, [6])], ['bs', 'Blacksmithing', S(9, [4])], ['cook', 'Cooking', S(9, [5])], ['rench', 'Enchanting', S(9, [8])],
      ['eng', 'Engineering', S(9, [3])], ['fa', 'First aid', S(9, [7])], ['rfish', 'Fishing', S(9, [9])], ['lw', 'Leatherworking', S(9, [1])], ['tail', 'Tailoring', S(9, [2])],
      ['book', 'Books', S(9, [0])], ['ro', 'Other', S(9)]]],
    ['q', 'Quest items', 'inv_misc_note_01', [['quest', 'Quest items', S(12)], ['key', 'Keys', S(13)]]],
    ['x', 'Miscellaneous', 'inv_misc_gear_01', [['pet', 'Pets', S(15, [2])], ['junk', 'Junk', S(15, [0])], ['xo', 'Other', function () { return true; }]]]
  ];
  var SUBOF = {}; CATS.forEach(function (c, ci) { c[3].forEach(function (s, si) { SUBOF[s[0]] = [ci, si]; }); });
  function catOf(r) {
    for (var ci = 0; ci < CATS.length; ci++) {
      var subs = CATS[ci][3];
      for (var si = 0; si < subs.length; si++) if (subs[si][2](r)) return [ci, si];
    }
    return [CATS.length - 1, CATS[CATS.length - 1][3].length - 1];
  }
  var ARMOR_SLOTS = [[1, 'Head'], [3, 'Shoulder'], [5, 'Chest'], [6, 'Waist'], [7, 'Legs'], [8, 'Feet'], [9, 'Wrist'], [10, 'Hands']];

  // ---- auction houses: realm type x side (site.js RULES / FAC)
  var REALMS = [['pvp', 'PvP', { H: 113, A: 110, N: 116 }, 'Player versus player realms'], ['normal', 'Normal', { H: 114, A: 111, N: 117 }, 'Normal realms'],
    ['rp1', 'Roleplay 1', { H: 120, A: 119, N: 121 }, 'One of the two Roleplay realm types (Roleplay or RP-PvP: which is which is not known)'],
    ['rp2', 'Roleplay 2', { H: 124, A: 123, N: 125 }, 'The other Roleplay realm type (Roleplay or RP-PvP: which is which is not known)']];
  var SIDES = [['H', 'Horde'], ['A', 'Alliance'], ['N', 'Booty Bay']];
  function parseHouse(h) {
    var m = /^(us|eu)-(\d+)$/.exec(h || ''), id = m ? +m[2] : 113;
    for (var i = 0; i < REALMS.length; i++) for (var f in REALMS[i][2]) if (REALMS[i][2][f] === id) return { rg: m ? m[1] : 'us', rl: REALMS[i][0], f: f };
    return { rg: 'us', rl: 'pvp', f: 'H' };
  }
  function makeHouse(p) { var r = REALMS.filter(function (x) { return x[0] === p.rl; })[0] || REALMS[0]; return p.rg + '-' + r[2][p.f]; }
  var houseNow = function () { return window.wsHouse ? wsHouse.get() : (lsGet('ws.house') || 'us-113'); };
  function houseName(p) {
    var r = REALMS.filter(function (x) { return x[0] === p.rl; })[0];
    return (p.f === 'N' ? 'Booty Bay' : p.f === 'A' ? 'Alliance' : 'Horde') + ' auction house (' + r[1] + (p.rg === 'eu' ? ', EU' : '') + ')';
  }

  var DESC = { traded: 1, listed: 1 };   // these sort biggest first
  // ---- state (in the address: ?c=herb&q=silk&s=price&d=asc&i=2589&cheap=1&lv=20-30&sl=5&p=2)
  var Q = new URLSearchParams(location.search);
  var st = { c: Q.get('c') || '', q: Q.get('q') || '', s: Q.get('s') || 'traded', d: Q.get('d') || (DESC[Q.get('s') || 'traded'] ? 'desc' : 'asc'),
    i: Q.get('i') || '', cheap: Q.get('cheap') === '1', lv: Q.get('lv') || '', sl: +Q.get('sl') || 0, p: Math.max(1, +Q.get('p') || 1) };
  if (/^(us|eu)-\d{3}$/.test(Q.get('h') || '')) { lsSet('ws.house', Q.get('h')); lsSet('ws.houseBy', 'pick'); }
  var PER = 50;
  function writeUrl() {
    var u = new URLSearchParams();
    if (st.c) u.set('c', st.c); if (st.q) u.set('q', st.q); if (st.s !== 'traded') u.set('s', st.s);
    if (st.d !== (DESC[st.s] ? 'desc' : 'asc')) u.set('d', st.d);
    if (st.cheap) u.set('cheap', '1'); if (st.lv) u.set('lv', st.lv); if (st.sl) u.set('sl', st.sl); if (st.p > 1) u.set('p', st.p); if (st.i) u.set('i', st.i);
    var s = u.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : ''));
  }

  // ---- data
  var IDX = null, RAW = null, HIST = null, ROWS = [], HOUSE = houseNow(), LOADING = true, FAILED = false;
  var idxP = fetch('/item/data/index.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  function load() {
    HOUSE = houseNow(); LOADING = true; FAILED = false; HIST = null; drawHead(); drawMid();
    var h = HOUSE;
    Promise.all([idxP, window.wsRaw ? wsRaw(h) : null]).then(function (r) {
      if (h !== HOUSE) return;
      IDX = r[0]; RAW = r[1]; LOADING = false; FAILED = !IDX || !RAW;
      build(); drawHead(); drawTree(); drawMid(); drawPanel();
      (window.wsHist ? wsHist(h) : Promise.resolve(null)).then(function (hi) {
        if (h !== HOUSE || !hi) return;
        HIST = hi; addTrends(); drawMid(); drawPanel();
      });
    });
  }
  function build() {
    ROWS = [];
    if (FAILED) return;
    var ix = IDX.i;
    Object.keys(RAW.items).forEach(function (id) {
      var r = ix[id], a = RAW.items[id]; if (!r || !(a[0] > 0)) return;
      var co = catOf(r);
      ROWS.push({ id: id, r: r, n: r[0], nl: r[0].toLowerCase(), q: r[1], lv: r[4] || 0, price: WSTREND.price(RAW, id, r[5]), units: a[1], lists: a[2], ci: co[0], si: co[1], usual: null, vs: null, pts: null });
    });
  }
  function addTrends() {
    if (!window.WSTREND) return;
    ROWS.forEach(function (x) {
      var t = WSTREND.of(RAW, HIST, x.id, 0, false, x.price);
      if (t) { x.usual = t.u7; x.vs = t.vs; x.pts = t.pts; }
    });
  }

  // ---- filtering and sorting
  function lvRange() { var m = /^(\d+)-(\d+)$/.exec(st.lv); return m ? [+m[1], +m[2]] : null; }
  function picked() {
    var cs = st.c ? SUBOF[st.c] : null, ci = cs ? cs[0] : CATS.map(function (c) { return c[0]; }).indexOf(st.c);
    return { ci: ci, si: cs ? cs[1] : -1 };
  }
  function list() {
    var pk = picked(), q = st.q.trim().toLowerCase(), lr = lvRange();
    var out = ROWS.filter(function (x) {
      if (pk.ci >= 0 && x.ci !== pk.ci) return false;
      if (pk.si >= 0 && x.si !== pk.si) return false;
      if (q && x.nl.indexOf(q) < 0) return false;
      if (st.cheap && !(x.vs !== null && x.vs <= -10)) return false;
      if (lr && (x.lv < lr[0] || x.lv > lr[1])) return false;
      if (st.sl && x.r[7] !== st.sl && !(st.sl === 5 && x.r[7] === 20)) return false;
      return true;
    });
    var key = { name: 'n', lv: 'lv', price: 'price', usual: 'usual', vs: 'vs', listed: 'units', traded: 'lists' }[st.s] || 'lists', dir = st.d === 'asc' ? 1 : -1;
    out.sort(function (a, b) {
      var x = a[key], y = b[key];
      if (x === null && y === null) return a.nl < b.nl ? -1 : 1;
      if (x === null) return 1; if (y === null) return -1;
      if (key === 'n') return (x < y ? -1 : x > y ? 1 : 0) * dir;
      return (x - y) * dir || b.units - a.units || (a.nl < b.nl ? -1 : 1);
    });
    return out;
  }

  // ---- drawing
  root.innerHTML =
    '<header class="ws-ph"><span class="ws-crest" aria-hidden="true">' + ic('inv_misc_coin_02', 'ah-ci') + '</span><div><h1>Auction house</h1><p class="ws-pl ah-lead"></p></div></header>' +
    '<div class="ah-bar0">' +
      '<div class="ah-seg" role="tablist" aria-label="Region" data-g="rg"><button type="button" data-v="us">US</button><button type="button" data-v="eu">EU</button></div>' +
      '<div class="ah-seg" role="tablist" aria-label="Realm type" data-g="rl">' + REALMS.map(function (r) { return '<button type="button" data-v="' + r[0] + '" title="' + esc(r[3]) + '">' + r[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ah-seg" role="tablist" aria-label="Auction house" data-g="f">' + SIDES.map(function (s) { return '<button type="button" data-v="' + s[0] + '" title="' + (s[0] === 'N' ? 'The neutral auction house in Booty Bay, Gadgetzan and Everlook' : 'The ' + s[1] + ' auction house') + '">' + s[1] + '</button>'; }).join('') + '</div>' +
      '<span class="ah-hint">The whole site uses the house you pick.</span>' +
    '</div>' +
    '<div class="ah-body">' +
      '<aside class="ah-left"><label class="ah-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input type="search" placeholder="Search items" aria-label="Search items" autocomplete="off" spellcheck="false"></label>' +
        '<details class="ah-cats" open><summary>Category <span class="ah-cnow"></span></summary><nav class="ah-tree" aria-label="Categories"></nav></details></aside>' +
      '<section class="ah-mid" aria-live="polite"></section>' +
      '<aside class="ah-pan" aria-label="Item"></aside>' +
    '</div>';
  var $ = function (s) { return root.querySelector(s); };
  var search = $('.ah-search input'); search.value = st.q;

  function drawHead() {
    var p = parseHouse(HOUSE);
    root.querySelectorAll('.ah-seg').forEach(function (g) {
      var cur = p[g.getAttribute('data-g')];
      g.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-v') === cur ? 'true' : 'false'); b.setAttribute('role', 'tab'); });
    });
    var sub = $('.ah-lead');
    if (LOADING) { sub.innerHTML = '<b>' + esc(houseName(p)) + '</b> <span class="ws-load">· loading the prices…</span>'; return; }
    if (FAILED) { sub.innerHTML = '<b>' + esc(houseName(p)) + '</b>'; return; }
    var t = new Date(RAW.asOf * 1000), hm = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    sub.innerHTML = '<b>' + nf(ROWS.length) + '</b> items on the <b>' + esc(houseName(p)) + '</b> · prices from <b title="' + esc(t.toLocaleString()) + '">' + esc(hm) + '</b>, new every hour';
  }

  function drawTree() {
    var pk = picked(), cnt = {}, scnt = {};
    ROWS.forEach(function (x) { cnt[x.ci] = (cnt[x.ci] || 0) + 1; scnt[x.ci + '.' + x.si] = (scnt[x.ci + '.' + x.si] || 0) + 1; });
    var h = '<button type="button" class="ah-cat' + (pk.ci < 0 ? ' on' : '') + '" data-c=""><span class="ah-cico all"></span><span>All items</span><em>' + (ROWS.length ? nf(ROWS.length) : '') + '</em></button>';
    CATS.forEach(function (c, ci) {
      if (!cnt[ci] && ROWS.length) return;
      h += '<button type="button" class="ah-cat' + (pk.ci === ci && pk.si < 0 ? ' on' : pk.ci === ci ? ' open' : '') + '" data-c="' + c[0] + '" aria-expanded="' + (pk.ci === ci) + '">' + ic(c[2], 'ah-cico') + '<span>' + c[1] + '</span><em>' + (cnt[ci] ? nf(cnt[ci]) : '') + '</em></button>';
      if (pk.ci === ci) h += '<div class="ah-subs">' + c[3].map(function (s, si) {
        var n = scnt[ci + '.' + si]; if (!n) return '';
        return '<button type="button" class="ah-sub' + (pk.si === si ? ' on' : '') + '" data-c="' + s[0] + '"><span>' + s[1] + '</span><em>' + nf(n) + '</em></button>';
      }).join('') + '</div>';
    });
    $('.ah-tree').innerHTML = h;
    $('.ah-cnow').textContent = pk.ci < 0 ? 'All items' : pk.si < 0 ? CATS[pk.ci][1] : CATS[pk.ci][3][pk.si][1];
  }

  var ARROW = '<svg class="ah-ar" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 4l3 3 3-3"/></svg>';
  function th(k, label, cls, tip) {
    var on = st.s === k;
    return '<th class="' + (cls || '') + (on ? ' on ' + st.d : '') + '"' + (on ? ' aria-sort="' + (st.d === 'asc' ? 'ascending' : 'descending') + '"' : '') + '><button type="button" data-s="' + k + '"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + label + ARROW + '</button></th>';
  }
  function vsChip(v, usual) {
    if (v === null || v === undefined) return '<span class="ah-vs na" title="Not known yet: it needs 3 days of prices">–</span>';
    var r = Math.round(v), u = usual ? ' (usual ' + plainCoin(usual) + ')' : '';
    if (Math.abs(r) < 3) return '<span class="ah-vs eq" title="About its usual price' + u + '">usual</span>';
    var big = Math.abs(r) > 999 ? '999+' : Math.abs(r);
    return r < 0 ? '<span class="ah-vs dn" title="' + Math.abs(r) + '% cheaper than usual' + u + '">−' + big + '%</span>'
      : '<span class="ah-vs up" title="' + r + '% dearer than usual' + u + '">+' + big + '%</span>';
  }
  function spark(pts, vs) {
    if (!pts || pts.length < 2) return '<span class="ah-sp none"></span>';
    var w = 72, h = 22, lo = Math.min.apply(null, pts), hi = Math.max.apply(null, pts), n = pts.length, pad = 3;
    var X = function (i) { return (pad + i * (w - 2 * pad) / (n - 1)).toFixed(1); };
    var Y = function (v) { return (hi === lo ? h / 2 : pad + (hi - v) / (hi - lo) * (h - 2 * pad)).toFixed(1); };
    var line = pts.map(function (v, i) { return (i ? 'L' : 'M') + X(i) + ' ' + Y(v); }).join('');
    var k = vs === null || vs === undefined || Math.abs(vs) < 3 ? '' : vs < 0 ? ' dn' : ' up';
    return '<svg class="ah-sp' + k + '" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="' + line + '"/><circle cx="' + X(n - 1) + '" cy="' + Y(pts[n - 1]) + '" r="2.4"/></svg>';
  }
  function pager(n, pages) {
    return '<div class="ah-pg"><button type="button" data-pg="-1"' + (st.p <= 1 ? ' disabled' : '') + ' aria-label="Previous page">‹</button><span>' + st.p + ' / ' + pages + '</span>' +
      '<button type="button" data-pg="1"' + (st.p >= pages ? ' disabled' : '') + ' aria-label="Next page">›</button></div>';
  }
  function drawMid() {
    var mid = $('.ah-mid'), pk = picked();
    var lr = lvRange(), armor = pk.ci === 1 && (pk.si < 0 || pk.si <= 3), gear = pk.ci === 0 || pk.ci === 1;
    var bar = '<div class="ah-bar">' +
      '<button type="button" class="ah-chip' + (st.cheap ? ' on' : '') + '" data-cheap aria-pressed="' + st.cheap + '" title="Only items listed at least 10% under their usual price">' +
        '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M4 9l4 4 4-4"/></svg>Cheaper than usual</button>' +
      '<label class="ah-lv" title="The level you need to use it">Level <input type="number" min="1" max="60" inputmode="numeric" data-lv="0" value="' + (lr ? lr[0] : '') + '" placeholder="1" aria-label="From level">' +
        '<span>to</span><input type="number" min="1" max="60" inputmode="numeric" data-lv="1" value="' + (lr ? lr[1] : '') + '" placeholder="60" aria-label="To level"></label>' +
      (armor ? '<label class="ah-sl">Slot <select data-sl><option value="0">Any</option>' + ARMOR_SLOTS.map(function (s) { return '<option value="' + s[0] + '"' + (st.sl === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select></label>' : '') + '</div>';
    if (LOADING) {
      mid.innerHTML = bar + '<div class="ah-cap"><span class="ah-count">&nbsp;</span></div><div class="ah-tw ws-load"><table class="ah-t"><tbody>' +
        new Array(12).join('<tr class="sk"><td class="w-n"><span class="ah-skel ic"></span><span class="ah-skel"></span></td><td><span class="ah-skel s"></span></td><td><span class="ah-skel s"></span></td><td><span class="ah-skel s"></span></td><td class="w-sp"></td></tr>') + '</tbody></table></div>';
      return;
    }
    if (FAILED) {
      mid.innerHTML = '<div class="ah-empty"><b>The prices are not loading right now.</b><span>Blizzard\'s hourly data for this auction house could not be fetched. Try again in a few minutes.</span></div>';
      return;
    }
    var all = list(), pages = Math.max(1, Math.ceil(all.length / PER));
    if (st.p > pages) st.p = pages;
    var rows = all.slice((st.p - 1) * PER, st.p * PER);
    var head = '<thead><tr>' + th('name', 'Item', 'w-n') + (gear ? th('lv', 'Level', 'w-lv', 'The level you need to use it') : '') + th('price', 'Price', 'w-p', 'What one costs right now. For materials and consumables a few cheap ones do not count: it is the price once they are gone') +
      th('vs', 'vs usual', 'w-v', 'Right now against its usual price (the middle of the last 7 days\' typical prices). Green: cheaper than usual, good to buy. Amber: dearer than usual, good to sell') +
      th('listed', 'Listed', 'w-l', 'How many are listed right now') + '<th class="w-sp" title="Its typical price each day, for the last 14 days, then now">14 days</th></tr></thead>';
    var body = rows.map(function (x) {
      var sel = x.id === st.i;
      return '<tr data-id="' + x.id + '"' + (sel ? ' class="sel" aria-selected="true"' : '') + ' tabindex="0">' +
        '<td class="w-n"><span class="ah-it">' + ic(x.r[2], 'ah-ic', x.q) + '<span class="ah-nm q' + x.q + 't">' + esc(x.n) + '</span></span></td>' + (gear ? '<td class="w-lv">' + (x.lv || 1) + '</td>' : '') +
        '<td class="w-p">' + coin(x.price) + '</td>' +
        '<td class="w-v">' + (HIST ? vsChip(x.vs, x.usual) : '<span class="ah-skel s"></span>') + '</td>' +
        '<td class="w-l" title="' + nf(x.units) + ' in ' + nf(x.lists) + ' listing' + (x.lists === 1 ? '' : 's') + '">' + nf(x.units) + '</td>' +
        '<td class="w-sp">' + (HIST ? spark(x.pts, x.vs) : '') + '</td></tr>';
    }).join('');
    var none = !all.length ? '<div class="ah-empty"><b>Nothing listed matches.</b><span>' + (st.q ? 'No item named like "' + esc(st.q) + '" here. ' : '') +
      '<button type="button" class="ah-link" data-reset>Show everything</button></span></div>' : '';
    mid.innerHTML = bar + '<div class="ah-cap"><span class="ah-count"><b>' + nf(all.length) + '</b> item' + (all.length === 1 ? '' : 's') + (st.s === 'traded' && all.length > 1 ? '<span title="The items with the most listings come first. Click a column to sort by it."> · most traded first</span>' : '') + '</span>' + (all.length > PER ? pager(all.length, pages) : '') + '</div>' +
      (all.length ? '<div class="ah-tw"><table class="ah-t">' + head + '<tbody>' + body + '</tbody></table></div>' + (all.length > PER ? '<div class="ah-foot">' + pager(all.length, pages) + '</div>' : '') : none);
  }

  // ---- the item panel
  var SH = {};
  function shard(id) {
    var n = id % 100, u = '/item/data/i' + (n < 10 ? '0' : '') + n + '.json';
    return SH[u] || (SH[u] = fetch(u).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }));
  }
  function tooltip(x, fall) {
    if (!x) return '<div class="ah-tt"><b class="q' + fall.q + 't">' + esc(fall.n) + '</b></div>';
    var h = '<div class="ah-tt"><b class="ah-tn q' + x.q + 't">' + esc(x.n) + '</b>';
    (x.tt || []).forEach(function (l) {
      var cls = { g: 'g', y: 'y', k: 'k', r: 'r' }[l[1]] || '';
      h += l[2] != null && l[2] !== '' ? '<div class="ah-tl2' + (cls ? ' ' + cls : '') + '"><span>' + esc(l[0]) + '</span><span>' + esc(l[2]) + '</span></div>' : (l[0] ? '<div class="ah-tl' + (cls ? ' ' + cls : '') + '">' + esc(l[0]) + '</div>' : '');
    });
    if (x.sell) h += '<div class="ah-tl" title="What a vendor pays you for one (not the auction price)">Vendor pays: ' + coin(x.sell) + '</div>';
    return h + '</div>';
  }
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayName(d) { var t = new Date((d * 86400 + 1577836800) * 1000); return DAYS[t.getUTCDay()] + ' ' + t.getUTCDate() + ' ' + MON[t.getUTCMonth()]; }
  // 14 days: the typical price (gold) and the lowest (blue) of each day; points carry their own readout
  function chart(x) {
    var d = HIST && HIST.items[x.id]; if (!d) return '';
    d = d.filter(function (e) { return e[2] || e[1]; });
    // the line ends at the price of now, the one the list and the % beside it say
    var tl = d[d.length - 1], td = tl && tl[0] === HIST.today; if (x.price) d = (td ? d.slice(0, -1) : d).concat([[HIST.today, td ? tl[1] : RAW.items[x.id][0], x.price, td ? tl[3] : 0]]);
    d = d.slice(-14);
    if (d.length < 2) return '<p class="ah-note">Not enough days of prices for a chart yet.</p>';
    var W = 320, H = 120, L = 4, R = 4, T = 10, B = 18, vals = [];
    d.forEach(function (e) { if (e[2]) vals.push(e[2]); if (e[1]) vals.push(e[1]); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals); if (hi === lo) { hi *= 1.1; lo *= 0.9; }
    var n = d.length, X = function (i) { return L + i * (W - L - R) / (n - 1); }, Y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
    var path = function (k) { var s = '', pen = false; d.forEach(function (e, i) { if (e[k]) { s += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(e[k]).toFixed(1); pen = true; } else pen = false; }); return s; };
    var hits = d.map(function (e, i) {
      var cw = (W - L - R) / (n - 1);
      return '<rect x="' + (X(i) - cw / 2).toFixed(1) + '" y="0" width="' + cw.toFixed(1) + '" height="' + H + '" data-ro="' + esc('<b>' + dayName(e[0]) + (e[0] === HIST.today && x.price ? '</b> now ' : '</b> typical ') +
        plainCoin(e[2]) + ' · lowest ' + plainCoin(e[1]) + (e[3] ? ' · up to ' + nf(e[3]) + ' listed' : '')) + '" data-x="' + X(i).toFixed(1) + '"/>';
    }).join('');
    var u = path(2);
    return '<div class="ah-ch"><div class="ah-lg"><span><i class="u"></i>Typical</span><span><i class="lo"></i>Lowest</span><span class="ah-ro"></span></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-label="Price over the last ' + n + ' days">' +
      '<defs><linearGradient id="ahg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0a54c" stop-opacity=".28"/><stop offset="1" stop-color="#e0a54c" stop-opacity="0"/></linearGradient></defs>' +
      '<line class="ax" x1="0" x2="' + W + '" y1="' + (H - B) + '" y2="' + (H - B) + '"/>' +
      (u ? '<path class="ar" d="' + u + 'L' + X(n - 1).toFixed(1) + ' ' + (H - B) + 'L' + X(0).toFixed(1) + ' ' + (H - B) + 'Z"/>' : '') +
      '<path class="lo" d="' + path(1) + '"/><path class="u" d="' + u + '"/><line class="cur" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '" visibility="hidden"/>' +
      '<g class="hit">' + hits + '</g></svg>' +
      '<div class="ah-cax"><span>' + dayName(d[0][0]) + '</span><span>low ' + coin(lo) + ' · high ' + coin(hi) + '</span><span>' + (d[n - 1][0] === HIST.today ? 'today' : dayName(d[n - 1][0])) + '</span></div></div>';
  }
  function ladder(x) {
    var l = RAW && RAW.ladder && RAW.ladder[x.id]; if (!l || !l.length) return '';
    var got = 0, cost = 0, rows = l.slice(0, 6).map(function (s) {
      got += s[1]; cost += s[0] * s[1];
      return '<tr><td>' + coin(s[0]) + '</td><td>× ' + nf(s[1]) + '</td><td title="Buying every listing down to here">' + nf(got) + ' for ' + coin(cost) + '</td></tr>';
    }).join('');
    return '<h3>Cheapest listings</h3><table class="ah-lad"><thead><tr><th>Each</th><th>Listed</th><th>Buy all to here</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (l.length > 6 ? '<p class="ah-note">' + (l.length - 6) + ' more price' + (l.length - 6 === 1 ? '' : 's') + ' above these.</p>' : '');
  }
  function sold(x) {
    var d = HIST && HIST.items[x.id]; if (!d) return null;
    for (var i = d.length - 1; i >= 0; i--) if (d[i][6] !== null && d[i][6] !== undefined) return d[i][6];
    return null;
  }
  var PANREQ = 0;
  function drawPanel() {
    var pan = $('.ah-pan');
    if (LOADING || FAILED) { pan.innerHTML = ''; pan.classList.remove('has'); return; }
    var x = null;
    if (st.i) x = ROWS.filter(function (y) { return y.id === st.i; })[0] || null;
    if (!x && !narrow()) { var l = list(); x = l[(st.p - 1) * PER] || l[0] || null; }
    pan.classList.toggle('has', !!x && !!st.i);
    if (!x) { pan.innerHTML = '<div class="ah-pe">Pick an item to see its price over 14 days and its cheapest listings.</div>'; return; }
    root.querySelectorAll('.ah-t tr.cur').forEach(function (t) { t.classList.remove('cur'); });
    var tr = root.querySelector('.ah-t tr[data-id="' + x.id + '"]'); if (tr) tr.classList.add('cur');
    var few = WSTREND.few(RAW, x.id, x.price), spd = sold(x), sfx = RAW.sfx && RAW.sfx[x.id];
    var stats = '<dl class="ah-st"><div><dt>Price now</dt><dd>' + coin(x.price) + (few ? ' <small>' + nf(few[0]) + (few[2] ? ' cheaper, from ' : ' at ') + coin(few[1]) + '</small>' : '') + '</dd></div>' +
      '<div><dt title="The middle of the last 7 days\' typical prices">Usual</dt><dd>' + (HIST ? coin(x.usual) + (x.vs !== null && Math.abs(Math.round(x.vs)) < 3 ? '' : ' ' + vsChip(x.vs, x.usual)) : '<span class="ah-skel s"></span>') + '</dd></div>' +
      '<div><dt>Listed</dt><dd>' + nf(x.units) + ' <small>in ' + nf(x.lists) + ' listing' + (x.lists === 1 ? '' : 's') + '</small></dd></div>' +
      (spd !== null ? '<div><dt title="Sold a day on all ' + (HOUSE.indexOf('eu') === 0 ? 'EU' : 'US') + ' realms, from TradeSkillMaster\'s region data">Sold a day</dt><dd>' + (spd >= 10 ? nf(spd) : spd.toFixed(1)) + ' <small>all ' + (HOUSE.indexOf('eu') === 0 ? 'EU' : 'US') + ' realms</small></dd></div>' : '') + '</dl>';
    var req = ++PANREQ;
    pan.innerHTML = '<button type="button" class="ah-x" data-close aria-label="Close">×</button>' +
      '<div class="ah-ph">' + ic(x.r[2], 'ah-pic', x.q) + '<div class="ah-ptt"><span class="ah-skel"></span></div></div>' + stats +
      (sfx ? '<p class="ah-note">It comes with random bonuses (of the Bear, of the Owl…): the price is the cheapest one listed.</p>' : '') +
      '<h3>Last 14 days</h3>' + (HIST ? chart(x) : '<span class="ah-skel ch"></span>') + ladder(x) +
      '<a class="ah-go" href="/item/' + x.id + '/' + esc(x.r[9] || slugify(x.n)) + '">Item page: where it drops, who sells it <span aria-hidden="true">→</span></a>';
    shard(+x.id).then(function (d) { if (req !== PANREQ) return; var t = pan.querySelector('.ah-ptt'); if (t) t.innerHTML = tooltip(d[x.id], x); });
  }
  var narrow = function () { return matchMedia('(max-width: 1279px)').matches; };

  // ---- events
  root.addEventListener('click', function (e) {
    var b = e.target.closest('.ah-seg button');
    if (b) {
      var p = parseHouse(HOUSE); p[b.parentNode.getAttribute('data-g')] = b.getAttribute('data-v');
      var h = makeHouse(p); if (h === HOUSE) return;
      lsSet('ws.house', h); lsSet('ws.houseBy', 'pick');
      try { dispatchEvent(new Event('ws-house')); } catch (e2) {}
      if (houseNow() !== HOUSE) load();
      return;
    }
    var c = e.target.closest('[data-c]');
    if (c) {
      var v = c.getAttribute('data-c');
      st.c = v === st.c && !SUBOF[v] && v ? '' : v; st.p = 1; st.sl = 0;
      drawTree(); drawMid(); drawPanel(); writeUrl();
      if (matchMedia('(max-width: 899px)').matches && SUBOF[v]) $('.ah-cats').open = false;
      return;
    }
    var s = e.target.closest('[data-s]');
    if (s) {
      var k = s.getAttribute('data-s');
      if (st.s === k) st.d = st.d === 'asc' ? 'desc' : 'asc'; else { st.s = k; st.d = DESC[k] ? 'desc' : 'asc'; }
      st.p = 1; drawMid(); drawPanel(); writeUrl(); return;
    }
    var pg = e.target.closest('[data-pg]');
    if (pg) { st.p += +pg.getAttribute('data-pg'); drawMid(); writeUrl(); var t = $('.ah-mid'); if (t.getBoundingClientRect().top < 0) t.scrollIntoView({ block: 'start' }); return; }
    if (e.target.closest('[data-cheap]')) { st.cheap = !st.cheap; st.p = 1; drawMid(); drawPanel(); writeUrl(); return; }
    if (e.target.closest('[data-reset]')) { st = { c: '', q: '', s: 'traded', d: 'desc', i: '', cheap: false, lv: '', sl: 0, p: 1 }; search.value = ''; drawTree(); drawMid(); drawPanel(); writeUrl(); return; }
    if (e.target.closest('[data-close]')) { st.i = ''; root.querySelectorAll('.ah-t tr.sel').forEach(function (t) { t.classList.remove('sel'); t.removeAttribute('aria-selected'); }); writeUrl(); drawPanel(); return; }
    var tr = e.target.closest('.ah-t tbody tr[data-id]');
    if (tr && !e.target.closest('a')) pick(tr.getAttribute('data-id'));
  });
  function pick(id) {
    st.i = id; writeUrl();
    root.querySelectorAll('.ah-t tr.sel').forEach(function (t) { t.classList.remove('sel'); t.removeAttribute('aria-selected'); });
    var tr = root.querySelector('.ah-t tr[data-id="' + id + '"]'); if (tr) { tr.classList.add('sel'); tr.setAttribute('aria-selected', 'true'); }
    drawPanel();
  }
  root.addEventListener('keydown', function (e) {
    var tr = e.target.closest && e.target.closest('.ah-t tbody tr[data-id]');
    if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(tr.getAttribute('data-id')); }
    if (tr && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { var n = e.key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling; if (n) { e.preventDefault(); n.focus(); pick(n.getAttribute('data-id')); } }
  });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && st.i && narrow()) { st.i = ''; writeUrl(); drawPanel(); } });
  // narrower screens: a click outside the drawer closes it
  document.addEventListener('click', function (e) {
    if (!st.i || !narrow() || e.target.closest('.ah-pan') || e.target.closest('.ah-t tbody tr[data-id]')) return;
    st.i = ''; writeUrl(); drawPanel();
  });
  var qt = 0;
  search.addEventListener('input', function () { clearTimeout(qt); qt = setTimeout(function () { st.q = search.value; st.p = 1; drawMid(); drawPanel(); writeUrl(); }, 120); });
  root.addEventListener('change', function (e) {
    if (e.target.matches('[data-lv]')) {
      var a = root.querySelectorAll('[data-lv]'), lo = +a[0].value || 1, hi = +a[1].value || 60;
      lo = Math.max(1, Math.min(60, lo)); hi = Math.max(lo, Math.min(60, hi));
      st.lv = lo === 1 && hi === 60 ? '' : lo + '-' + hi; st.p = 1; drawMid(); drawPanel(); writeUrl();
    } else if (e.target.matches('[data-sl]')) { st.sl = +e.target.value; st.p = 1; drawMid(); drawPanel(); writeUrl(); }
  });
  // the chart readout: point at a day
  root.addEventListener('pointerover', function (e) {
    var r = e.target.closest && e.target.closest('.ah-ch rect[data-ro]'); if (!r) return;
    var ch = r.closest('.ah-ch'), cur = ch.querySelector('line.cur');
    ch.querySelector('.ah-ro').innerHTML = r.getAttribute('data-ro');
    cur.setAttribute('x1', r.getAttribute('data-x')); cur.setAttribute('x2', r.getAttribute('data-x')); cur.setAttribute('visibility', 'visible');
  });
  root.addEventListener('pointerout', function (e) {
    var r = e.target.closest && e.target.closest('.ah-ch svg'); if (!r || (e.relatedTarget && r.contains(e.relatedTarget))) return;
    var ch = r.closest('.ah-ch'); ch.querySelector('.ah-ro').innerHTML = ''; ch.querySelector('line.cur').setAttribute('visibility', 'hidden');
  });
  // the house picked in the site menu (or found from a scan) changes this page too
  addEventListener('ws-house', function () { if (houseNow() !== HOUSE) load(); });
  if (matchMedia('(max-width: 899px)').matches) $('.ah-cats').open = false;
  load();
})();
