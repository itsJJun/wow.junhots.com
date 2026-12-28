/* Item and recipe pages (5 Dec, from the wowf.io study: ideas 4 and 5). One script for four pages:
     /item/<id>/<slug>     one item: the game's tooltip, live auction price with 14 days of history, "upgrade for you?",
                           where to get it (drops, vendors, quests, crafting, dungeon bosses) and what it is for
     /item/                every item: name search, filters (kind, quality, slot, level, source), sort, live price column
     /recipe/<id>/<slug>   one recipe: what it makes, cost to craft at today's prices, profit, how to learn it, your skill
     /recipe/              every recipe: profession bar, filters, cost and profit columns at today's prices
   Data: /item/data/ and /recipe/data/ (scripts/db_pages.py). Prices: site.js wsRaw/wsHist (Blizzard's hourly data for
   your auction house) and /assets/trend.js. Your game files (jj Snapshot) add your gear, bags, recipes and skill. */
(function () {
  'use strict';
  var root = document.getElementById('dbp'), DUNGEONS = /^\/dungeons\//.test(location.pathname); if (!root && !DUNGEONS) return;
  var ICON = 'https://wow.zamimg.com/images/wow/icons/medium/', ICONL = 'https://wow.zamimg.com/images/wow/icons/large/';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var nf = function (n) { return Number(n).toLocaleString('en-US'); };
  var cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var KIND = /^\/recipe\//.test(location.pathname) ? 'recipe' : 'item';
  var mm = /^\/(?:item|recipe)\/(\d+)/.exec(location.pathname);
  var FAC = { H: 'Horde', A: 'Alliance' };
  var QN = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Artifact', 'Heirloom'];
  var PROF = { alchemy: 'Alchemy', blacksmithing: 'Blacksmithing', enchanting: 'Enchanting', engineering: 'Engineering', leatherworking: 'Leatherworking',
    tailoring: 'Tailoring', cooking: 'Cooking', firstaid: 'First Aid', mining: 'Mining' };
  var PORDER = ['alchemy', 'blacksmithing', 'enchanting', 'engineering', 'leatherworking', 'tailoring', 'mining', 'cooking', 'firstaid'];
  var CLS = { WARRIOR: 1, PALADIN: 2, HUNTER: 3, ROGUE: 4, PRIEST: 5, SHAMAN: 7, MAGE: 8, WARLOCK: 9, DRUID: 11 };
  var CMASK = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 7: 64, 8: 128, 9: 256, 11: 1024 };
  var CNAME = { 1: 'Warrior', 2: 'Paladin', 3: 'Hunter', 4: 'Rogue', 5: 'Priest', 7: 'Shaman', 8: 'Mage', 9: 'Warlock', 11: 'Druid' };
  var ARMOR = { 1: 'Cloth', 2: 'Leather', 3: 'Mail', 4: 'Plate' };
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function siteChar() { try { return JSON.parse(ls('wf-char') || '{}') || {}; } catch (e) { return {}; } }
  function myFac() { if (GAME && GAME.fac) return GAME.fac; return window.WSNPC && WSNPC.fac ? WSNPC.fac() : null; }
  function coin(c, plain) {
    c = Math.round(c || 0); if (!c) return '<span class="coin"><span class="c">0<span class="u"></span></span></span>';
    var g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100;
    return '<span class="coin">' + (g ? '<span class="g">' + nf(g) + '<span class="u"></span></span>' : '') + (s && (g < 100 || plain) ? '<span class="s">' + s + '<span class="u"></span></span>' : '') +
      (k && !g ? '<span class="c">' + k + '<span class="u"></span></span>' : '') + '</span>';
  }
  function ic(name, cls, q) {
    return name ? '<img class="' + (cls || 'hd-ic') + (q != null ? ' q' + q : '') + '" src="' + ICON + esc(name) + '.jpg" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">' : '<span class="' + (cls || 'hd-ic') + ' none"></span>';
  }
  // a craft with a cooldown: "Once every 4 days" (the game's own text = Forever) or Classic's spell data (said so)
  function cdText(t) { var d = t / 86400, h = t / 3600; return d >= 1 && d === Math.round(d) ? (d === 1 ? 'once a day' : 'once every ' + d + ' days') : h >= 1 ? (h === 1 ? 'once an hour' : 'once every ' + Math.round(h) + ' hours') : 'once every ' + Math.round(t / 60) + ' minutes'; }
  function cdFact(r) {
    if (!r.cd) return '';
    var t = cdText(r.cd[0]), c = r.cd[1] === 'c';
    return '<div class="hd-fact hd-cd" title="' + (c ? 'From Classic\'s spell data: Forever may differ' : 'From the game\'s own recipe text') + '">' + ic('spell_holy_borrowedtime', 'hd-ic') +
      '<span>You can make it <b>' + t + '</b>' + (c ? ' <i>(Classic)</i>' : '') + '</span></div>';
  }
  function pic(p) { return '<img class="hd-pi" src="/assets/ui/p-' + p + '.webp" alt="" title="' + esc(PROF[p] || '') + '">'; }
  var slugify = function (s) { return String(s).toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'; };
  var iurl = function (id, sl) { return '/item/' + id + '/' + (sl || ''); };
  var rurl = function (id, sl) { return '/recipe/' + id + '/' + (sl || ''); };
  // on two lines the count stays right behind the last word, and no line starts with "-" ("Formula: Enchant Bracer -" / "Greater Intellect")
  function dash(n) { return esc(n).replace(/ - /g, '\u00a0- '); }
  // a title too long for one line breaks after its dash, never inside "2H Weapon" (24 Dec, designer: "Formula: Enchant 2H Weapon -" / "Mighty Spell Power")
  function title(n) { var p = dash(n).split('\u00a0- '); return p.length < 2 ? p[0] : p.map(function (s, i) { return '<span class="hd-tw">' + s + (i < p.length - 1 ? '\u00a0-' : '') + '</span>'; }).join(' '); }
  function nameOf(n, extra) { return '<span>' + dash(n) + (/<em>/.test(extra || '') ? extra.replace(/^ /, '\u00a0') : '') + '</span>' + (/<em>/.test(extra || '') ? '' : extra || ''); }
  function ilink(c, extra) {   // c = [id, name, quality, icon]
    // (an item the game files don't name, e.g. "Item 23567" in Crystal Infused Bandage, has no page: no link to a 404, 12 Dec sweep)
    if (!c[3] && /^Item \d+$/.test(c[1])) return '<span class="hd-il q' + c[2] + 't">' + ic(c[3], 'hd-ic s', c[2]) + nameOf(c[1], extra) + '</span>';
    return '<a class="hd-il q' + c[2] + 't" href="' + iurl(c[0], slugify(c[1])) + '">' + ic(c[3], 'hd-ic s', c[2]) + nameOf(c[1], extra) + '</a>';
  }
  function inl(c) { return '<a href="' + iurl(c[0], slugify(c[1])) + '">' + esc(c[1]) + '</a>'; }   // an item in the middle of a sentence
  function qlink(q) { return '<a class="hd-ql" href="/quest/' + q[0] + '/' + q[2] + '">' + esc(q[1]) + '</a>'; }
  function fdot(f) { return '<i class="hq-fd ' + (f === 'A' || f === 'H' ? f : '') + '"' + (FAC[f] ? ' title="' + FAC[f] + '"' : '') + '></i>'; }
  function tip(label, card) { return '<span class="hq-hv" tabindex="0"><span class="hq-hn">' + label + '</span><span class="hq-card" role="tooltip">' + card + '</span></span>'; }
  var CLASSIC = '';   // (Classic-only numbers say so in their tooltip and in one line under the heading)
  var TICK = '<svg class="hq-tick" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.6 6.3 12.2 13.6 3.8"/></svg>';
  var LINK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>';
  function shard(id) { var n = id % 100; return '/' + KIND + '/data/' + KIND[0] + (n < 10 ? '0' : '') + n + '.json'; }

  // ------------------------------------------------------------------ your game files (jj Snapshot)
  var GAME = null;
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
  function game(done) {
    if (!window.wsFiles || !wsFiles.get) return;
    wsFiles.get('snap').then(function (rec) {
      if (!rec || !rec.data) return;
      var db = parseLua(new TextDecoder('utf-8').decode(rec.data)).GearSnapshotDB;
      if (!db || !db.name) return;
      var fac = db.faction || '';
      if (!fac) fac = /^(orc|undead|scourge|tauren|troll)$/i.test(db.race || '') ? 'Horde' : /^(human|dwarf|night ?elf|gnome)$/i.test(db.race || '') ? 'Alliance' : '';
      var g = { name: db.name, cls: String(db['class'] || '').toUpperCase(), race: db.race || '', level: +db.level || 0, fac: /alliance/i.test(fac) ? 'A' : /horde/i.test(fac) ? 'H' : null,
                gear: db.gear || {}, spec: db.spec, recipes: db.recipes || {}, skills: db.skills || {}, have: {}, alts: {},
                wskills: db.wskills ? Object.keys(db.wskills).reduce(function (o, k) { o[k] = true; return o; }, {}) : null,
                own: window.WSGEAR && WSGEAR.ownedWhere ? WSGEAR.ownedWhere(db) : {}, bagB: window.WSGEAR && WSGEAR.bagIds ? WSGEAR.bagIds(db) : null };
      var me = db.name + '-' + (db.realm || '');
      var chars = (db.bags && db.bags.chars) || {};
      Object.keys(chars).forEach(function (k) {
        var c = chars[k], into = (c.name === db.name && (!db.realm || c.realm === db.realm)) || k === me ? g.have : g.alts;
        if (into === g.have && c.carry) g.carry = c.carry;
        ['bags', 'bank', 'mail'].forEach(function (p) { var it = c[p] || {}; Object.keys(it).forEach(function (id) { into[id] = (into[id] || 0) + (+it[id] || 0); }); });
      });
      GAME = g; done();
    }).catch(function () {});
  }
  // your class and spec: game files first, then what you picked on Home
  function mySpec(W) {
    var sc = siteChar(), cls = (GAME && GAME.cls) || String(sc.cls || '').toUpperCase(), lv = (GAME && GAME.level) || +sc.level || 0;
    if (!W[cls]) return null;
    var specs = Object.keys(W[cls]), sp = String(sc.spec || '').toLowerCase().replace(/[^a-z]/g, '');
    if (GAME && typeof GAME.spec === 'string' && W[cls][GAME.spec.toLowerCase().replace(/[^a-z]/g, '')]) sp = GAME.spec.toLowerCase().replace(/[^a-z]/g, '');
    else if (GAME && GAME.spec && typeof GAME.spec === 'object') {   // points per talent tree
      var pts = [1, 2, 3].map(function (k) { return +GAME.spec[k] || 0; }), best = pts.indexOf(Math.max.apply(null, pts));
      if (Math.max.apply(null, pts) > 0) sp = specs[best];
    }
    if (!W[cls][sp]) sp = specs[0];
    return { cls: cls, cid: CLS[cls], spec: sp, lv: lv || 60, name: (GAME && GAME.name) || '', race: GAME ? GAME.race : sc.race };
  }

  // ------------------------------------------------------------------ prices (your auction house, Blizzard's hourly data)
  // the 14 days of history are ~900 KB a house and only the item page's price chart draws them (site speed, 6 Dec):
  // prices() = {raw, hist: null}; prices([ids]) = with those items' history (site.js wsHist reads just their shards)
  var PR = null, PRH = {};
  function prices(histIds) {
    if (!window.wsRaw) return Promise.resolve(false);
    if (!PR) PR = wsRaw().then(function (raw) { return raw ? { raw: raw, hist: null } : false; }).catch(function () { return false; });
    if (!histIds) return PR;
    var k = histIds.join();
    return PRH[k] || (PRH[k] = Promise.all([PR, window.wsHist ? wsHist(null, histIds) : null]).then(function (r) { return r[0] ? { raw: r[0].raw, hist: r[1] } : false; }).catch(function () { return false; }));
  }
  // draw(P) as soon as today's prices are in; the days behind them, when they take longer, with a second draw
  function pricesFirst(histIds, draw) {
    var full = false;
    prices(histIds).then(function (P) { full = true; draw(P); });
    if (histIds) prices().then(function (P) { if (P) setTimeout(function () { if (!full) draw(P); }, 1500); });
  }
  function nowPrice(P, id) { var r = P && P.raw && P.raw.items[String(id)]; return r ? r[0] : null; }
  // what selling one brings: today's cheapest listing, or what people pay for it (its usual price, or less: site.js wsWorth) when that listing stands above it (one lone listing
  // is no price: 22 Dec, board). -> {c, now, us, w} or null. sure(): are its sales known? (site.js wsSells; null = can't tell)
  function sellAt(P, id) {
    var now = nowPrice(P, id), us = P && P.hist && window.wsUsual ? wsUsual(P.hist, id) : null, w = us ? wsWorth(P.hist, id) : null;
    return now ? { c: w && w < now ? w : now, now: now, us: us, w: w } : null;
  }
  function sure(P, id) { return P && P.hist && window.wsSells ? wsSells(P.hist, id) : null; }
  function houseName() { return window.wsSiteName ? wsSiteName() : 'Horde auction house'; }
  function ago(t) {
    var m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60));
    return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago';
  }

  // ------------------------------------------------------------------ what a reagent costs you: vendor, auction house, or
  // made yourself from its own reagents (Bolt of Woolen Cloth = 3 Wool Cloth), whichever is cheapest today
  var RXP = null;
  function recipeIdx(raw) {
    if (raw) return Promise.resolve(buildRx(raw));
    return RXP || (RXP = fetch('/recipe/data/index.json').then(function (r) { return r.json(); }).then(buildRx).catch(function () { return null; }));
  }
  // recipes on a cooldown (index row [11] = seconds: the transmutes, Mooncloth...) never count as "make it": one cast a
  // day can't make a stack (board review 5 Dec)
  function buildRx(d) {
    if (d.__rx) return d.__rx;
    var by = {}, vend = {};
    Object.keys(d.r).forEach(function (k) { var v = d.r[k]; if (v[8] && !v[11]) (by[v[8]] = by[v[8]] || []).push(k); (v[10] || []).forEach(function (a) { if (a[2]) vend[a[0]] = a[2]; }); });
    return (d.__rx = { r: d.r, by: by, vend: vend, p: d.p || {} });
  }
  function unitCost(id, P, RX, depth, n) {   // -> {c: copper each, how: 'vendor' | 'AH' | 'make', from: [[id, count, how]]} or null
    n = n > 0 ? n : 1;   // how many are bought together: the listings from the cheapest up (site.js wsEach's rule)
    var v = RX && RX.vend[id], ah = nowPrice(P, id), best = null, cv = ah && window.wsCurve ? wsCurve(id, 0, 0, P.raw) : null;
    if (cv) ah = wsPay(cv, n) / n;
    if (v) best = { c: v, how: 'vendor' };
    if (ah && (!best || ah < best.c)) best = { c: ah, how: 'AH' };
    if (RX && (depth || 0) < 2 && RX.by[id]) RX.by[id].forEach(function (rid) {
      var rv = RX.r[rid], sum = 0, from = [], ok = true;
      (rv[10] || []).forEach(function (a) { var u = unitCost(a[0], P, RX, (depth || 0) + 1, a[1] * Math.ceil(n / (rv[9] || 1))); if (!u) ok = false; else { sum += u.c * a[1]; from.push([a[0], a[1], u.how]); } });
      var each = sum / (rv[9] || 1);
      if (ok && sum && (!best || each < best.c * 0.98)) best = { c: each, how: 'make', from: from, rid: rid };
    });
    return best;
  }
  function recipeCost(rv, P, RX) {   // rv = a recipe index row -> [cost, profit, a profit that may not come: no sales known] (null when not known)
    if (!P) return [null, null];
    var c = 0, ok = true;
    (rv.r || []).forEach(function (a) { var u = unitCost(a[0], P, RX, 0, a[1]); if (!u) ok = false; else c += u.c * a[1]; });
    if (!ok) return [null, null];
    var sp = rv.it ? sellAt(P, rv.it) : null, pf = sp ? Math.floor(sp.c * rv.cnt * 0.95) - c : null;
    return [c, pf, pf > 0 && sure(P, rv.it) === false];
  }

  // ------------------------------------------------------------------ find box (any item / recipe by name)
  var INDEX = null, IDXP = null;
  function itemRows() { return loadIndex().then(function (l) { if (!IBY) { IBY = {}; l.forEach(function (x) { IBY[x.id] = x; }); } return IBY; }); }
  function loadIndex() {
    if (IDXP) return IDXP;
    return (IDXP = fetch('/' + KIND + '/data/index.json').then(function (r) { return r.json(); }).then(function (d) {
      if (KIND === 'item') {
        INDEX = Object.keys(d.i).map(function (k) { var v = d.i[k]; return { id: +k, n: v[0], l: v[0].toLowerCase(), q: v[1], ic: v[2], il: v[3], rl: v[4], c: v[5], s: v[6], inv: v[7], sb: v[8], sl: v[9], st: v[10] || 0, dg: (v[11] || []).map(function (n) { return d.dg[n]; }), no: v[12] }; });
        INDEX.sub = d.sub; INDEX.cls = d.cls; INDEX.dg = (d.dg || []).slice().sort();
      } else {
        INDEX = Object.keys(d.r).map(function (k) { var v = d.r[k]; return { id: +k, n: v[0], l: v[0].toLowerCase(), p: v[1], sk: v[2], ic: v[3], q: v[4], hb: v[5], cat: v[6], sl: v[7], it: v[8], cnt: v[9] || 1, r: v[10] || [], dc: v[12] || [], le: v[13] }; });
        INDEX.rx = buildRx(d);
      }
      return INDEX;
    }));
  }
  function search(t) {
    t = t.trim().toLowerCase(); if (!t || !INDEX) return [];
    var out = [];
    INDEX.forEach(function (x) { var i = x.l.indexOf(t); if (i >= 0 || String(x.id) === t) out.push([x.l === t ? 0 : i === 0 ? 1 : i > 0 && /[\s:'(-]/.test(x.l[i - 1]) ? 2 : 3, x]); });
    out.sort(function (a, b) { return a[0] - b[0] || b[1].q - a[1].q || a[1].n.length - b[1].n.length; });
    return out.slice(0, 12).map(function (x) { return x[1]; });
  }
  function findBox(ph) { return '<label class="hq-find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input type="search" placeholder="' + (ph || (KIND === 'item' ? 'Find any item' : 'Find any recipe')) + '" autocomplete="off" aria-label="' + (KIND === 'item' ? 'Find any item' : 'Find any recipe') + '"><span class="hq-res" hidden></span></label>'; }
  function resRow(x) {
    var meta = KIND === 'item' ? (x.il ? 'Item\u00a0level\u00a0' + x.il : '') : (PROF[x.p] || '') + (x.le ? ' about ' : ' ') + x.sk;
    return '<a href="/' + KIND + '/' + x.id + '/' + x.sl + '" class="hd-rr">' + ic(x.ic, 'hd-ic s', x.q) + '<b class="q' + x.q + 't">' + esc(x.n) + '</b><i>' + esc(meta) + '</i></a>';
  }
  function wireFind() {
    document.querySelectorAll('.hd-findwrap .hq-find input').forEach(function (inp) {
      var res = inp.parentNode.querySelector('.hq-res'), sel = -1;
      inp.addEventListener('focus', loadIndex, { once: true });
      inp.addEventListener('input', function () {
        loadIndex().then(function () { var l = search(inp.value); sel = -1; res.innerHTML = l.map(resRow).join('') || (inp.value.trim() ? '<span class="hq-none">Nothing by that name</span>' : ''); res.hidden = !res.innerHTML; });
      });
      inp.addEventListener('keydown', function (e) {
        var as = res.querySelectorAll('a'); if (!as.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = cl(sel + (e.key === 'ArrowDown' ? 1 : -1), 0, as.length - 1); as.forEach(function (a, i) { a.classList.toggle('on', i === sel); }); }
        if (e.key === 'Enter') { e.preventDefault(); (as[sel < 0 ? 0 : sel]).click(); }
      });
      inp.addEventListener('blur', function () { setTimeout(function () { res.hidden = true; }, 150); });
    });
  }
  function shareBtn(url) { return '<button type="button" class="hq-share" data-copy="' + esc(url) + '">' + LINK + 'Copy link</button>'; }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]'); if (!b) return;
    var t = b.getAttribute('data-copy');
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Link copied'); }, function () { toast('Copy: ' + t); });
  });
  function toast(m) {
    var t = document.querySelector('.hq-toast');
    if (!t) { t = document.createElement('div'); t.className = 'hq-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = TICK + esc(m); t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 1800);
  }

  // ------------------------------------------------------------------ the game's tooltip
  function tooltip(x, extra) {
    var h = '<div class="hd-tt"><b class="hd-tn q' + x.q + 't">' + esc(x.n) + '</b>';
    var me = window.WSLV ? WSLV.me() : 0;
    var own = me && byAt(x, me), top = own && x.by[x.by.length - 1];   // (what it gives at your level, like the game's tooltip)
    (x.tt || []).forEach(function (l) {
      if (own && l[0].indexOf(top[1]) > 0) l = [l[0].replace(top[1], own[1]), l[1]];
      var cls = { g: 'g', y: 'y', k: 'k', r: 'r' }[l[1]] || '', m = /^Requires Level (\d+)$/.exec(l[0] || '');
      if (m && me && +m[1] > me) cls = 'r';   // above your level: red, like the game (16 Dec)
      h += l[2] != null && l[2] !== '' ? '<div class="hd-tl2' + (cls ? ' ' + cls : '') + '"><span>' + esc(l[0]) + '</span><span>' + esc(l[2]) + '</span></div>' : (l[0] ? '<div class="hd-tl' + (cls ? ' ' + cls : '') + (l[3] ? '" title="' + esc(l[3]) : '') + '">' + esc(l[0]) + '</div>' : '');
    });
    if (x.sell) h += '<div class="hd-tl hd-sell">Sell Price: ' + coin(x.sell, 1) + '</div>';
    return h + (extra || '') + '</div>';
  }

  // a camping thing gives more at a higher level (24 Dec): each step, your own marked
  function byAt(x, lv) { var o = null; (x.by || []).forEach(function (r) { if (lv >= r[0]) o = r; }); return o; }
  function byLevel(x) {
    var camp = (x.tt || []).some(function (l) { return /camping features|camp features/.test(l[0]); }) ? '<p class="hd-foot"><a href="/camping/">The best camp items for your level</a></p>' : '';
    if (!x.by) return camp;
    var own = byAt(x, window.WSLV ? WSLV.me() : 0);
    return '<div class="hd-by"><span class="hd-k">What it gives, by level</span><ul>' + x.by.map(function (r, i) {
      var to = x.by[i + 1] ? x.by[i + 1][0] - 1 : 60;
      return '<li' + (r === own ? ' class="on" title="Your level"' : '') + '><span>' + (to === r[0] ? r[0] : r[0] + ' to ' + to) + '</span><b>' + esc(r[2]) + '</b></li>';
    }).join('') + '</ul></div>' + camp;
  }

  // ------------------------------------------------------------------ price panel with a 14 day line
  function chart(pts, now) {
    if (!pts || pts.length < 2) return '';
    var W = 300, H = 74, lo = Math.min.apply(null, pts), hi = Math.max.apply(null, pts); if (hi === lo) { hi *= 1.05; lo *= 0.95; }
    var x = function (i) { return (i / (pts.length - 1) * (W - 8) + 4).toFixed(1); }, y = function (v) { return (H - 6 - (v - lo) / (hi - lo) * (H - 14)).toFixed(1); };
    var line = pts.map(function (v, i) { return (i ? 'L' : 'M') + x(i) + ' ' + y(v); }).join(' ');
    // (the drawing is stretched to the width: the dots stand over it as page elements, so they stay round, 23 Dec)
    var px = function (v) { return (v / W * 100).toFixed(2) + '%'; }, py = function (v) { return (y(v) / H * 100).toFixed(2) + '%'; }, w = W / pts.length;
    var dots = pts.map(function (v, i) {
      var last = i === pts.length - 1, ago = pts.length - 1 - i, l = Math.max(0, +x(i) - w / 2), e = Math.min(W, +x(i) + w / 2);
      return '<span class="hd-cpt' + (last ? ' now' : '') + '" style="left:' + px(l) + ';width:' + px(e - l) + '" title="' + (last && now ? 'Now' : ago + (ago === 1 ? ' day ago' : ' days ago')) + ': ' + (v / 10000 >= 1 ? (v / 10000).toFixed(2) + 'g' : (v / 100).toFixed(2) + 's') + '">' +
        '<i style="left:' + ((+x(i) - l) / (e - l) * 100).toFixed(1) + '%;top:' + py(v) + '"></i></span>';
    }).join('');
    return '<div class="hd-cbox"><svg class="hd-chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-label="Price over the last ' + (pts.length - 1) + ' days">' +
      '<defs><linearGradient id="hdg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0a54c" stop-opacity=".35"/><stop offset="1" stop-color="#e0a54c" stop-opacity="0"/></linearGradient></defs>' +
      '<path class="hd-ca" d="' + line + ' L' + x(pts.length - 1) + ' ' + H + ' L' + x(0) + ' ' + H + ' Z"/><path class="hd-cl2" d="' + line + '"/></svg>' + dots + '</div>' +
      '<div class="hd-cax"><span>' + (pts.length - 1) + ' days ago</span><span>low ' + coin(Math.min.apply(null, pts)) + ' · high ' + coin(Math.max.apply(null, pts)) + '</span><span>' + (now ? 'now' : 'today') + '</span></div>';
  }
  // a vendor of your side who never runs out sells it for less than the auction house (24 Dec: Coarse Thread "24c, 50% dearer than usual", a vendor asks 10c): his price for one, else 0
  function vendorFor(x, now) {   // (worth reading only when it saves a tenth and more than 2 copper on a whole stack: board, 24 Dec)
    var me = myFac(), v = (x.src || {}).v || [], one = x.buy ? Math.ceil(x.buy / (x.bs || 1)) : 0;
    if (!one || x.cu || x.nr || x.pr || !v.some(function (r) { return !r[7] && !away(r) && !(me && theirs(r, me)); })) return 0;
    return now && now - one >= now / 10 && (now - one) * (x.stk || 1) > 2 ? one : 0;
  }
  window.wsSellers = { cheaper: vendorFor, place: function (r) { return vplace(r); } };   // (site check)
  function pricePanel(x, P) {
    if (x.bd === 1 || x.bd === 4) return '';   // binds when picked up: never on the auction house (the tooltip says so)
    var id = String(x.id), at = P && window.WSTREND ? WSTREND.price(P.raw, id, x.c) : null, t = P && window.WSTREND ? WSTREND.of(P.raw, P.hist, id, 0, false, at) : null;   // (30 of 5,954 Sungrass at 1s made it "91% cheaper", 24 Dec)
    var head = '<span class="hd-k">' + esc(houseName()) + (P && P.raw ? ' <i>· ' + ago(P.raw.asOf) + '</i>' : '') + '</span>';
    if (P === null) return '<div class="hd-pp ws-load">' + head + '<p class="hq-q">Loading prices…</p></div>';
    if (!P) return '<div class="hd-pp">' + head + '<p class="hd-none">Today\'s prices can\'t be reached right now.</p></div>';
    if (!t || (!t.now && !(t.pts && t.pts.length))) return '<div class="hd-pp">' + head + '<p class="hd-none">None listed in the last 14 days.</p></div>';
    var few = at ? WSTREND.few(P.raw, id, at) : null, ven = vendorFor(x, at), chip = t.vs != null && Math.abs(t.vs) >= 3 ? '<span class="hd-vs ' + (t.vs < 0 ? 'dn' : 'up') + '" title="Now against its usual price of the last 7 days (' + (t.u7 / 10000).toFixed(2) + 'g)">' + (t.vs < 0 ? '▼ ' : '▲ ') + (t.vs >= 900 ? 'far above the usual price' : t.vs >= 200 ? 'about ' + Math.round(1 + t.vs / 100) + ' times the usual price' : Math.abs(Math.round(t.vs)) + '% ' + (t.vs < 0 ? 'cheaper' : 'dearer') + ' than usual') + '</span>' : (t.u7 ? '<span class="hd-vs">About its usual price</span>' : '');
    return '<div class="hd-pp">' + head +
      '<div class="hd-big">' + (t.now ? coin(at) + '<small>' + (few ? 'each, ' + nf(few[0]) + (few[2] ? ' cheaper, from ' : ' at ') + coin(few[1]) : WSTREND.bulk(x.c) ? 'each' : 'each, cheapest now') + '</small>' : '<span class="hd-none">None listed right now</span>') + '</div>' +
      '<div class="hd-pmeta">' + chip + (t.listed ? '<span>' + nf(t.listed) + ' listed</span>' : '') + '</div>' + (ven ? '<p class="hd-ven"><img src="/assets/ui/vendor.png" alt=""><span>Cheaper from <a href="#sold-by">a vendor</a>: ' + coin(ven) + ' each' + (x.bs > 1 ? ', <span class="hd-keep">' + x.bs + ' at a time</span>' : '') + '</span></p>' : '') + chart(t.pts, !!t.now) + '</div>';
  }

  // ------------------------------------------------------------------ upgrade for you? (same scoring as Gear upgrades)
  var WP = null;
  function weights() { return WP || (WP = fetch('/item/data/w.json').then(function (r) { return r.json(); }).catch(function () { return null; })); }
  var RANGED_INV = { 15: 1, 25: 1, 26: 1 };
  var WPN = { 13: 1, 21: 1, 17: 1, 14: 1, 22: 1, 23: 1 };
  var SLOTS = { 1: [1], 2: [2], 3: [3], 5: [5], 20: [5], 6: [6], 7: [7], 8: [8], 9: [9], 10: [10], 11: [11, 12], 12: [13, 14], 16: [15], 13: [16], 17: [16], 21: [16], 22: [17], 14: [17], 23: [17], 15: [18], 25: [18], 26: [18], 28: [18] };
  // the same score as Gear upgrades (/assets/gear-score.js): stats x weights for the level, weapon DPS and speed, racial bonus
  // how every page prints an upgrade: the score gained, "+11.1" (board, 5 Dec); '' = not an upgrade (under 1% more than what
  // you wear: jj Gear's rule), "fills an empty slot" when you wear nothing scored there (WSGEAR.upgradeLabel)
  function upLabel(mine, worn) { return WSGEAR.upgradeLabel(mine, worn); }
  function score(W, me, st, dps, speed, inv, hand, id) {
    return WSGEAR.score(WSGEAR.weights(W.W, me.cls, me.spec, me.lv), { id: id, st: st, dps: dps, speed: speed, inv: inv }, hand, me.race);
  }
  window.wsScoreOf = function (id, cls, spec, level, race) {   // (site check: same as Gear upgrades' score for this item)
    return fetch(shard(id)).then(function (r) { return r.json(); }).then(function (d) {
      var x = d[id]; return weights().then(function (W) { return x && x.st ? WSGEAR.score(WSGEAR.weights(W.W, cls, spec, level), { id: +id, st: x.st, dps: x.w && x.w[0], speed: x.w && x.w[1], inv: x.inv }, 'main', race) : null; });
    });
  };
  // what an upgrade verdict needs beside the stat weights (w.json): unique items, the profession or race an item needs
  // (gx.json, scripts/best_gear.py) and the item sets (sets.json, the same file jj Gear's Sets.lua is built from)
  var VP = null, STP = null, getJ = function (u) { return fetch(u).then(function (r) { return r.json(); }).catch(function () { return null; }); };
  function setData() { return STP || (STP = getJ('/item/data/sets.json')); }
  function verdictData() {
    return VP || (VP = Promise.all([weights(), getJ('/item/data/gx.json'), setData()]).then(function (r) {
      if (!r[0]) return null;
      var W = Object.create(r[0]); W.gx = (r[1] && r[1].i) || {}; W.hands = (r[1] && r[1].h) || []; if (window.WSGEAR) { WSGEAR.setEffects(r[1] && r[1].e); WSGEAR.setLimits(r[1] && r[1].one); } W.sets = r[2] || null; return W;
    }));
  }
  // what you wear, scored from our own item data (the same as Gear upgrades); the file's own stats only when a random
  // suffix renamed the item or we don't have it
  function wornData() {
    if (!GAME) return Promise.resolve(null);
    if (GAME.wornP) return GAME.wornP;
    var sh = {};
    Object.keys(GAME.gear).forEach(function (k) { var e = GAME.gear[k]; if (e && e.id) sh[e.id % 100] = 1; });
    return (GAME.wornP = Promise.all(Object.keys(sh).map(function (n) {
      return fetch('/item/data/i' + (n < 10 ? '0' : '') + n + '.json').then(function (r) { return r.json(); }).catch(function () { return {}; });
    })).then(function (ds) {
      var all = {}; ds.forEach(function (d) { for (var k in d) all[k] = d[k]; });
      var out = {};
      Object.keys(GAME.gear).forEach(function (k) {
        var e = GAME.gear[k]; if (!e || !e.id) return;
        var d = all[e.id], same = d && d.st && (!e.name || d.n === e.name);
        out[k] = { id: +e.id, n: e.name || (d && d.n) || 'Item ' + e.id, sl: d ? d.sl : slugify(e.name || ''), st: same ? d.st : e.stats || {}, dps: same ? d.w && d.w[0] : e.dps, sp: same ? d.w && d.w[1] : null, inv: d ? d.inv : 0, c: d ? d.c : 0 };
        out[k].speed = out[k].sp;
      });
      return out;
    }));
  }
  var SKL0 = { 202: 'Engineering', 164: 'Blacksmithing', 165: 'Leatherworking', 197: 'Tailoring', 171: 'Alchemy', 333: 'Enchanting' };
  // an item as the shared verdict (WSGEAR.compare) and jj Gear's Data.lua have it
  function vItem(x, W) {
    var g = (W.gx || {})[x.id] || [0, 0, 0, 0];
    return { id: x.id, inv: x.inv, v: x.inv, c: x.c, s: x.s, st: x.st || {}, dps: x.w && x.w[0], speed: x.w && x.w[1], r: x.rl || 0, cm: x.cm, u: g[0], rs: g[1] ? [g[1], g[2]] : null, rm: g[3] || 0 };
  }
  // the one-handers and off-hand items in your bags (a pair is weighed as one against a two-hander, and so are the two weapons of a set: G.compare's ctx.bags)
  function bagData(W, WORN) {
    if (!GAME || !WORN || !W) return Promise.resolve([]);
    return GAME.bagP || (GAME.bagP = WSGEAR.bagItems(GAME.bagB, W.hands, WORN, function (x) { return Object.assign(vItem(x, W), { nm: x.n, sl: x.sl }); }, W.sets).then(function (l) { GAME.bagI = l; return l; }));
  }
  function upData() { return Promise.all([verdictData(), wornData(), carryData()]).then(function (r) { return bagData(r[0], r[1]).then(function () { return r; }); }); }
  // a bag for anything (no quiver, soul or herb bag) and its slots; the ones you carry (jj Snapshot 1.27: 0 = a free bag slot): jj Gear's ns.BagGain
  function bagSize(x) { var m = x && x.inv === 18 && /(?:^|\|)(\d+) Slot Bag(?:\||$)/.exec((x.tt || []).map(function (t) { return t[0]; }).join('|')); return m && !/Quest Item/.test(m.input) ? +m[1] : 0; }
  function carryData() {
    if (!GAME || !GAME.carry) return Promise.resolve(null);
    var ids = Object.keys(GAME.carry).map(function (k) { return +GAME.carry[k]; });
    return GAME.carryP || (GAME.carryP = Promise.all(ids.map(function (id) {
      return id ? fetch('/item/data/i' + ('0' + id % 100).slice(-2) + '.json').then(function (r) { return r.json(); }).then(function (d) { return d[id] || {}; }).catch(function () { return {}; }) : 0;
    })).then(function (l) { return (GAME.carryI = l); }));
  }
  function bagPanel(x, box) {
    var n = bagSize(x), l = GAME && GAME.carryI; if (!n || !l) return '';
    if (l.some(function (b) { return b && b.id === x.id; }) && (x.tt || []).some(function (t) { return t[0] === 'Unique'; })) return box('no', 'You already have this one');
    if (l.some(function (b) { return b === 0; })) return box('yes', '<span class="hd-arrow">▲</span>Fills an empty bag slot');
    var least = Math.min.apply(null, l.map(bagSize).filter(Boolean)); if (least === Infinity) return '';
    return n > least ? box('yes', '<span class="hd-arrow">▲</span><b class="hd-upl">' + (n - least) + ' more slot' + (n - least > 1 ? 's' : '') + '</b> than your smallest bag') :
      box('no', n === least ? 'The same size as your smallest bag' : (least - n) + ' fewer slot' + (least - n > 1 ? 's' : '') + ' than your smallest bag');
  }
  function vWho(me) {
    return { cid: me.cid, race: me.race, faction: GAME ? (GAME.fac === 'A' ? 'Alliance' : GAME.fac === 'H' ? 'Horde' : '') : '', wskills: GAME && GAME.wskills || null,
      skill: function (line) { return GAME ? +GAME.skills[SKL0[line]] || 0 : 0; } };
  }
  // why you can never wear it, in jj Gear's words (Score.lua ns.WhyNot)
  function whyNot(x, xi, me) {
    var cn = CNAME[me.cid] + 's';
    if (xi.rm && !WSGEAR.raceAllowed(xi.rm, vWho(me))) return 'Not for your race.';
    if (xi.rs) { var have = vWho(me).skill(xi.rs[0]); return 'Needs ' + (SKL0[xi.rs[0]] || 'a profession') + ' ' + xi.rs[1] + (have > 0 ? ' (you have ' + have + ')' : '') + '.'; }
    if (x.c === 2 && x.inv === 22 && !WSGEAR.DUAL_WIELD_LEVEL[me.cid]) return cn + ' can\'t hold a weapon in the off hand.';
    if (x.c === 2 && WSGEAR.RANGED_SUBCLASSES[me.cid] && { 15: 1, 25: 1, 26: 1 }[x.inv]) return 'Not for your ranged slot.';
    return cn + ' can\'t use this.';
  }
  // the verdict for one item against what you wear (Items pages and Dungeons use the same; jj Gear's tooltip says the same:
  // the shared WSGEAR.compare and WSGEAR.verdict, board 22 Dec): {no: why} | {nost} | {wear} | {two} | {c, v, lab, mine, vsc, vs}
  function judge(x, W, WORN, me) {
    if (x.cm && !(x.cm & CMASK[me.cid])) return { no: 'Only for ' + esc((x.cmn || 'other classes').replace(/, ([^,]*)$/, ' and $1')) + '.' };
    if (x.c === 4 && x.s >= 1 && x.s <= 4 && x.inv !== 16) {
      var mx = +(W.aprof[me.cid] || 4); if (x.s > mx) return { no: CNAME[me.cid] + 's can\'t wear ' + ARMOR[x.s] + '.' };
    }
    if (x.c === 2 && (x.s === 14 || x.s === 20)) return { nost: 1, tool: 1 };   // a Mining Pick or a Fishing Pole asks for no weapon skill (it said "Hunters can't use Miscellaneous")
    if (x.c === 2 && W.wprof[me.cid] && W.wprof[me.cid].indexOf(x.s) < 0) return { no: CNAME[me.cid] + 's can\'t use ' + esc(x.ty) + '.' };
    var G = WSGEAR;
    if (x.c === 4 && x.s === 6 && !G.SHIELD_USERS[me.cid]) return { no: CNAME[me.cid] + 's can\'t use shields.' };
    if (x.c === 4 && G.RELIC_OWNER[x.s] && G.RELIC_OWNER[x.s] !== me.cid) return { no: 'Only for ' + CNAME[G.RELIC_OWNER[x.s]] + 's.' };
    var xi = vItem(x, W), who = vWho(me), wear = function (it, L) { return G.wearLevel(it, L, who, W); };
    var wl = wear(xi, me.lv);
    if (wl == null) return { no: esc(whyNot(x, xi, me)) };
    if (!x.st) return { nost: 1 };
    if (x.fx) G.addEffect(x.id);   // (a page the gear file doesn't have: its effect is on no list, scripts/new_items.py)
    var lvl = Math.max(me.lv, xi.r, wl), offh = x.inv === 22 || x.inv === 14 || x.inv === 23;
    var mine = G.score(G.weights(W.W, me.cls, me.spec, lvl), xi, offh ? 'off' : 'main', me.race);
    if (!WORN) return { mine: mine };
    for (var k in WORN) if (WORN[k] && WORN[k].id === x.id) return { wear: 1, mine: mine };
    var c = G.compare(xi, { L: me.lv, race: me.race, w: function (lv) { return G.weights(W.W, me.cls, me.spec, lv); }, wear: wear, worn: WORN, sets: W.sets, skill: who.skill, cls: me.cls, spec: me.spec, bags: GAME && GAME.bagI });
    if (!c) return offh && WORN[16] && WORN[16].inv === 17 ? { two: 1, mine: mine, vs: { e: WORN[16], s: 16 } } : { wear: 1, mine: mine };
    // (one from your bags carries its name as nm, one you wear as n: every reader of vs gets n)
    var named = function (o) { return o ? (o.n ? o : Object.assign({}, o, { n: o.nm })) : null; }, e = named(c.was[0]), plus = named(c.was[1]);
    return { c: c, v: G.verdict(c), lab: G.gainLabel(c), mine: c.new, vsc: c.old, mate: c.with, alone: c.alone, vs: { e: e, plus: plus, s: 0, sc: c.old } };
  }
  // (site check, scripts/check_verdict_parity.py --pages: the verdict this page gives an item, against your game file)
  // (the same check for bags: what an item page says of each, no tags; '' = nothing)
  window.wsBagsOf = function (ids) {
    return new Promise(function (ok) { game(ok); setTimeout(ok, 4000); }).then(carryData).then(function () {
      return Promise.all(ids.map(function (id) {
        return fetch('/item/data/i' + ('0' + id % 100).slice(-2) + '.json').then(function (r) { return r.json(); }).then(function (d) { return bagPanel(d[id], function (c, t) { return c + ': ' + t.replace(/<[^>]*>/g, ''); }); });
      }));
    });
  };
  window.wsVerdictOf = function (ids) {
    return new Promise(function (ok) { game(ok); setTimeout(ok, 4000); }).then(function () {
      var sh = {}; ids.forEach(function (i) { sh[i % 100] = 1; });
      return Promise.all([verdictData(), wornData()].concat(Object.keys(sh).map(function (n) {
        return fetch('/item/data/i' + (n < 10 ? '0' : '') + n + '.json').then(function (r) { return r.json(); }).catch(function () { return {}; });
      }))).then(function (r) {
        return bagData(r[0], r[1]).then(function () { return r; });
      }).then(function (r) {
        var W = r[0], WORN = r[1], all = {}, me = W && mySpec(W.W || {}); if (!me || !WORN) return null;
        r.slice(2).forEach(function (d) { for (var k in d) all[k] = d[k]; });
        var out = {};
        ids.forEach(function (id) {
          var x = all[id]; if (!x) { out[id] = ['missing']; return; }
          var J = judge(x, W, WORN, me);
          out[id] = J.no ? ['none'] : J.wear ? ['wear'] : J.two ? ['none'] : J.c ? [J.v || 'none', J.c.new, J.c.old, J.c.level || 0] : ['none'];
        });
        return setSteps(ids, W, WORN, me).then(function (st) {   // (st: id -> [how many more pieces, its gain in %, the set's name])
          var sets = {}; ids.forEach(function (id) { if (st[id]) sets[id] = [st[id].left.length - 1, st[id].pct, st[id].name]; });
          return { me: me, v: out, sets: sets };
        });
      });
    });
  };
  // the sets your Best gear takes whole at your level (WSBEST.steps), by the pieces you don't wear yet: { item id: the set }. Such a piece can
  // lose on its own and win with the rest of its set, and jj Gear's tooltip says both (ns.SetCompare). Worked out once per game file, and only
  // when one of these items is a piece of a set whose bonus counts for you: the list needs every item's row
  function setSteps(ids, W, WORN, me) {
    var S = GAME && WORN && W.sets && window.WSBEST && WSGEAR.sets(W.sets), skill = vWho(me).skill, none = Promise.resolve({});
    if (!S) return none;
    var setw = function (l) { return WSGEAR.setWorth(l, me.lv, { race: me.race, sets: W.sets, skill: skill, w: function (lv) { return WSGEAR.weights(W.W, me.cls, me.spec, lv); } }); };
    if (!ids.some(function (id) { return S.setOf[id] != null && setw(S.ids(S.setOf[id])) > 0; })) return none;
    var file = GAME, key = me.cls + me.spec + me.lv;
    return GAME.stepP && GAME.stepK === key ? GAME.stepP : (GAME.stepK = key, GAME.stepP = Promise.all([gearData(), itemRows()]).then(function (r) {
      var on = {}; Object.keys(WORN).forEach(function (k) { on[WORN[k].id] = 1; });
      var has = function (id) { return !!(on[id] || file.have[id]); }, sc = {}, out = {}, worn = function (id) { return !!on[id]; };
      Object.keys(WORN).forEach(function (k) { var w = WORN[k]; sc[k] = { w: w, sc: score(W, me, w.st, w.dps, w.sp, w.inv, +k === 17 ? 'off' : 'main', w.id) }; });
      var rows = WSBEST.pick({ B: { cl: me.cls, sp: me.spec, lv: me.lv, fa: myFac() || 'H', src: 55 }, W: W, G: r[0], IBY: r[1], GAME: file, SETS: W.sets, has: has, worn: worn });
      WSBEST.steps(rows, sc, { set: setw, sets: S, has: has });
      (rows.sets || []).forEach(function (s) { s.places = r[0].p; if (s.up && s.left.length > 1) s.left.forEach(function (c) { out[c.x.id] = s; }); });
      return out;
    }).catch(function () { return {}; }));
  }
  // "With 2 more of Rotmender's Raiment" (jj Gear ns.StepWords)
  function stepWords(s) { return 'With ' + (s.left.length - 1) + ' more of ' + s.name; }
  // the pieces that go with this one: [{ x (item), at: where it comes from in a word or two }] (what you have already says so)
  function stepRest(s, id) {
    return s.left.filter(function (c) { return c.x.id !== id; }).map(function (c) {
      var w = c.s || [], k = w[0], at = s.have[c.x.id] ? 'you have it' : k === 'd' ? w[4] : k === 't' ? s.places[w[5]] || '' : k === 'q' ? 'quest: ' + w[4] : k === 'v' || k === 'r' ? w[4] : k === 'c' ? w[4] : '';
      return { x: c.x, at: at, pl: at !== 'you have it' && k === 'd' && s.places[w[5]] || '' };
    });
  }
  // an item you already have, on this character or (when it doesn't bind on pickup) on another one: { w, alt, who }
  function ownedHere(x) {
    var o = GAME && GAME.own && GAME.own[x.id];
    return o && window.WSGEAR && WSGEAR.ownedLabel && (!o.alt || (x.bd !== 1 && x.bd !== 4)) ? o : null;
  }
  function upStep(x, r, then) { var me = GAME && r[0] && mySpec(r[0].W || {}); if (me && r[1]) setSteps([x.id], r[0], r[1], me).then(function (o) { if (o[x.id]) then(o[x.id]); }); }
  // (bosses of one dungeon: the dungeon once, at the end)
  function restHtml(l) {
    var one = l.length > 1 && l[0].pl && l.every(function (o) { return o.pl === l[0].pl; }) ? l[0].pl : '';
    return listAnd(l.map(function (o) {
      var at = o.at + (o.pl && !one ? ', ' + o.pl : '');
      return '<a class="q' + o.x.q + 't" href="' + iurl(o.x.id, o.x.sl) + '">' + esc(o.x.n) + '</a>' + (at ? ' (' + esc(at) + ')' : ''); })) + (one ? ', ' + esc(one) : '');
  }
  function listAnd(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; }
  function upgradePanel(x, W, WORN, step) {   // (step: its set, when your Best gear takes that whole)
    var me = mySpec(W.W || {}), head = '<span class="hd-k">Upgrade for you?</span>';
    if (bagSize(x)) return me && bagPanel(x, function (c, t) { return '<div class="hd-up">' + head + '<p class="hd-who">' + esc(me.name || CNAME[me.cid]) + ' <i>· ' + CNAME[me.cid] + ' ' + me.lv + '</i></p><p class="hd-verdict ' + c + '">' + t + '</p></div>'; }) || '';
    if (!SLOTS[x.inv] || !(x.c === 2 || x.c === 4)) return '';
    var whole = step ? '<p class="hd-verdict yes hd-step"><span class="hd-arrow">▲</span><span>' + esc(stepWords(step)) + ':</span> <b class="hd-upl">' + WSGEAR.fmtGain(step.pct) + '</b> over what you wear</p><p class="hd-sc hd-rest">It goes with ' + restHtml(stepRest(step, x.id)) + '</p>' : '';
    if (!me) return '<div class="hd-up">' + head + '<p class="hq-q">Load your game files, or pick your class on <a href="/">Home</a>, to see.</p></div>';
    var who = esc(me.name || CNAME[me.cid]) + ' <i>· ' + esc(me.spec.replace(/^./, function (c) { return c.toUpperCase(); })) + ' ' + CNAME[me.cid] + ' ' + (GAME ? me.lv : '') + '</i>';
    var no = function (t) { return '<div class="hd-up">' + head + '<p class="hd-who">' + who + '</p><p class="hd-verdict no">' + t + '</p></div>'; };
    if (GAME && !WORN) return '<div class="hd-up">' + head + '<p class="hd-who">' + who + '</p><p class="hq-q">Checking what you wear…</p></div>';
    var J = judge(x, W, GAME ? WORN : null, me);
    if (J.no) return no(J.no);
    if (J.nost) return '<div class="hd-up">' + head + '<p class="hd-who">' + who + '</p><p class="hq-q">' + (J.tool ? 'Not rated: a tool, every class can hold it.' : 'Not rated: no stats for this one in our gear data.') + '</p></div>';
    var later = J.c && J.c.level ? ' <span class="hd-lv">at level ' + J.c.level + '</span>' : '';
    if (!GAME) return '<div class="hd-up">' + head + '<p class="hd-who">' + who + '</p><p class="hq-q"><button type="button" class="hd-load" data-ws-open-files>Load your game files</button> to see if it beats what you wear.</p></div>';
    if (J.two) return no('<span>Goes beside a one-hander. You hold a two-hander, <a href="' + iurl(J.vs.e.id, J.vs.e.sl) + '">' + esc(J.vs.e.n) + '</a>.</span>');
    if (J.wear) return '<div class="hd-up">' + head + '<p class="hd-who">' + who + '</p><p class="hd-verdict yes">' + TICK + 'You wear this.</p></div>';
    var vs = J.vs, mine = J.mine;
    var name = vs.e ? '<a href="' + iurl(vs.e.id, vs.e.sl) + '">' + esc(vs.e.n) + '</a>' + (vs.plus ? ' and ' + esc(vs.plus.n) : J.mate && J.mate.over ? ' alone' : '') : 'an empty slot';
    // one hand against your two-hander: what the verdict hangs on comes first (the partner in your bags, or none: jj
    // Gear's words, designer 22 Dec)
    var pre = J.mate ? '<span>With your <a href="' + iurl(J.mate.id, J.mate.sl) + '">' + esc(J.mate.nm) + '</a>' + (J.mate.over ? ' in the ' + J.mate.over + ' hand' : '') + ':</span> ' : whole || J.alone && !J.lab && J.v === 'down' ? 'On its own: ' : '';
    var cap = function (t) { return pre ? t.charAt(0).toLowerCase() + t.slice(1) : t; };
    var lab = J.lab, mine0 = ownedHere(x);
    var got = mine0 ? '<p class="hd-have hd-ownup">' + TICK + (mine0.alt ? '<span><b>' + esc(mine0.who) + '</b> has one. Get it from ' + esc(mine0.who) + '.</span>' : J.mate && !J.mate.over && mine0.w === 'in your bags' ? '<span>Both are in your bags. Equip both.</span>' : '<span>You have one ' + esc(mine0.w) + '. ' + esc(window.WSGEAR.ownedLabel(mine0).replace(/^./, function (c) { return c.toUpperCase(); })) + '.</span>') + '</p>' : '';
    if (lab) return '<div class="hd-up">' + head + '<p class="hd-who">' + who + '</p>' + whole + '<p class="hd-verdict yes">' + (whole ? '' : '<span class="hd-arrow">▲</span>') + pre +
      (/^\+/.test(lab) ? '<b class="hd-upl">' + lab + '</b> better than ' + name : lab === 'big upgrade' && vs.e ? '<b class="hd-upl">' + cap('Big upgrade') + '</b> over ' + name : vs.e ? cap('Better than ') + name : 'Fills an empty slot') + (J.c.fx === 'old' || J.c.fx === 'both' ? ' <span class="hd-lv">(its effect not counted)</span>' : '') + later + '</p>' + got +
      '<p class="hd-sc">Score ' + WSGEAR.scorePair(mine, vs.sc) + ' · <a href="/gear-upgrades/">all your upgrades</a></p></div>';
    // (jj Gear's words: "About the same as your X" within 1% either way, "Worse than your X" from 1% under)
    var tip = 'Score ' + WSGEAR.scorePair(mine, vs.sc) + (mine > vs.sc ? ': under 1% better does not count' : '');
    // a score gap as the site writes a gain: signed, 2 decimals under 0.095 (never a bare "0.0" for a real gap)
    var d = mine - vs.sc, gap = WSGEAR.fmtGap(d);
    // (an effect no score counts, on it or on yours: no verdict, jj Gear's words)
    if (J.v === 'unsure') {
      var p = J.c.real, own = J.c.fx === 'old', off = J.c.fx === 'new' ? '' : ' <span class="hd-lv">(its effect not counted)</span>';
      var t = p == null ? (own ? 'The effect of ' + name + ' is not counted' : 'Effect not counted')
        : (own ? pre : 'Effect not counted. ' + pre + cap('By its stats alone, ')) + (p > 0 ? (WSGEAR.fmtGain(p) === 'big upgrade' ? (own && !pre ? 'Far' : 'far') + ' more than ' : Math.round(p) + '% more than ') : Math.min(99, Math.round(-p)) + '% less than ') + name + off;
      t = t.charAt(0).toUpperCase() + t.slice(1);
      return '<div class="hd-up">' + head + '<p class="hd-who">' + who + '</p>' + whole + '<p class="hd-verdict no" title="' + tip + '">' + t + later + '</p></div>';
    }
    if (J.v === 'same') {   // (designer 22 Dec: no "(+0.0)" beside "about the same"; the exact gain is in the hover)
      tip = 'Score ' + WSGEAR.scorePair(mine, vs.sc) + ': ' + (d === 0 ? 'the same score' : (d > 0 ? 'under 1% better does not count' : 'within 1% is about the same') +
        ' · ' + gap + (vs.sc > 0 ? ' (' + (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d / vs.sc * 100).toFixed(1) + '%)' : ''));
      return '<div class="hd-up">' + head + '<p class="hd-who">' + who + '</p>' + whole + '<p class="hd-verdict no" title="' + tip + '">' + pre + cap('About the same as ') + name + later + '</p></div>';
    }
    return '<div class="hd-up">' + head + '<p class="hd-who">' + who + '</p>' + whole + '<p class="hd-verdict no">' + pre + cap(J.v === 'down' ? 'Worse than ' : 'Not better than ') + name + later + (J.v === 'down' && vs.sc > 0 ? ' <i title="' + tip + '">(' + WSGEAR.fmtLoss(d / vs.sc * 100) + ')</i>' : d ? ' <i title="' + tip + '">(' + gap + ')</i>' : '') + '</p></div>';
  }

  // ------------------------------------------------------------------ item page
  function asks(x) { return x.nr ? esc(x.nr[1]) + ' with ' + esc(x.nr[0]) : 'PvP rank ' + x.pr[0] + ', ' + esc(x.pr[1]); }   // what the game asks for first (scripts/item_needs.py)
  // what a seller asks who takes no gold (scripts/vendor_ask.py): cu = [how many (0 = not known), coin's item id (0 = Merchant's Favor), its name, standing he asks]
  function takes(c) { return (c[0] ? 'Costs <b>' + nf(c[0]) + '</b> ' : 'Costs ') + '<a href="' + (c[1] ? '/item/' + c[1] : '/waylaid-crates/') + '">' + esc(c[2]) + (c[1] && c[0] > 1 ? 's' : '') + '</a>'; }
  // PvP gear (scripts/pvp_gear.py): hp = [Honor, marks, whose, the mark's item, PvP rank]
  function honor(h) { return '<p class="hd-foot"><b class="hd-hon">' + nf(h[0]) + '</b> Honor' + (h[1] ? ' and <b class="hd-hon">' + h[1] + '</b> <a href="/item/' + h[3] + '">' + h[2] + ' marks</a>' : '') + '. ' + (h[4] ? 'Needs PvP\u00a0rank\u00a0' + h[4] : 'No PvP rank needed') + '</p>'; }
  function hub(c) { return c && c[3] ? '<p class="hd-foot">Needs ' + (c[3] > 1 ? 'Honored' : 'Friendly') + ' with Durotar Supply and Logistics (Horde) or the Azeroth Commerce Authority (Alliance)</p>' : ''; }
  function box(title, count, body, more, cls, right, order) {
    return '<section class="hd-box' + (cls ? ' ' + cls : '') + '"><h3>' + title + (count ? ' <span>' + nf(count) + '</span>' : '') + (order ? '<span class="hd-ord" title="' + order + '">best first</span>' : '') + (right ? '<span class="hd-hr">' + right + '</span>' : '') + '</h3>' + body + (more || '') + '</section>';
  }
  function shown(list, n) { return n > list.length ? '<p class="hd-foot">' + list.length + ' of ' + nf(n) + ' listed</p>' : ''; }   // a long list keeps its best rows only
  // The Darkmoon Faire's own people are only there while the fair is, a week at a time
  var FAIRE = [10445,14822,14823,14827,14828,14829,14832,14833,14841,14844,14845,14846,14847,14849,14860,14864,14865,14866,14868,14869,14871];
  function atFaire(r) { return FAIRE.indexOf(r[0]) >= 0; }
  function faire() { var w = window.wsWhen ? wsWhen('df') : {}; return !w.when ? 'Only while the fair is there' : w.now ? 'Now ' + w.when.replace(/^now /, '') : 'Only while the fair is there: next ' + w.when; }   // (the dates: site.js WHEN)
  // sellers who are only there during a holiday (CMaNGOS game_event_creature; the dates: site.js WHEN). Orgrimmar's Penney Copperpinch stood there all year (24 Dec)
  var FEAST = { wv: [13418,13420,13429,13430,13431,13432,13433,13434,13435,13436], cw: [14480,14481], hf: [15011,15012], he: [15197,15353,15354], lf: [15898], fe: [15078] };
  function feast(r) { for (var k in FEAST) if (FEAST[k].indexOf(r[0]) >= 0) return k; return ''; }
  function away(r) { var k = feast(r); return atFaire(r) || !!k && !(window.wsWhen && wsWhen(k).now); }   // not there today, or not every day
  function stay(r) {   // when a holiday's seller is there
    var k = feast(r), w = k && window.wsWhen ? wsWhen(k) : null;
    return w ? '<span class="hd-fair" title="' + esc(w.name + (w.when ? ': ' + w.when : '')) + '">' + (k === 'fe' ? 'contest Sundays only' : w.now ? w.when.replace(/^now,? /, '') : 'only for ' + (k === 'cw' || k === 'he' ? '' : 'the ') + esc(w.name)) + '</span>' : '';
  }
  function vplace(r, said) {
    if (atFaire(r)) return '<span class="hd-fair" title="' + faire() + '">Darkmoon Faire</span>';
    var s = said ? '' : stay(r); return esc(r[4]) + (s ? ' · ' + s : '');
  }
  function costs(v, n) { return '<span title="Less with a better reputation">Costs</span> ' + coin(v, 1) + (n > 1 ? ' <span title="You buy ' + n + ' at once">for ' + n + '</span>' : ''); }   // the vendors' price, at the right end of their head
  function npcName(r) { return r[6] ? '<span class="hd-np" data-npc="' + r[0] + '" tabindex="0">' + esc(r[1]) + '</span>' : '<span class="hd-np0">' + esc(r[1]) + '</span>'; }
  function pct(v, classic) {
    if (v == null) return '<span class="hd-pc none" title="Nobody has counted this one yet">—</span>';
    var t = v >= 10 ? Math.round(v) + '%' : v >= 1 ? v.toFixed(1) + '%' : v >= 0.1 ? v.toFixed(2) + '%' : '<0.1%';
    return '<span class="hd-pc"' + ' title="' + (classic ? 'Chance from Classic 1.12 data: on Forever it may differ' : 'Counted on Forever (Dungeon Journal addon)') + '"' + '><i style="--p:' + Math.min(100, Math.max(4, v)).toFixed(0) + '%"></i>' + t + '</span>';
  }
  function chance(l, r, k) { k = k || 4; return l.some(function (y) { return y[k] != null; }) ? pct(r[k], r[8] !== 2) : ''; }   // (no chance known in the whole list: no column of dashes)
  function lvl(t, e) { return t ? '<span class="hd-lvt">' + (e ? '<b>Elite</b> ' : '') + esc(t) + '</span>' : ''; }
  function rowsOf(list, fn, n) {
    n = n || 6; if (list.length === n + 1) n++;   // (one more row takes no more room than "Show 1 more")
    var h = '<ul class="hd-rows">';
    list.forEach(function (r, i) { h += '<li' + (i >= n ? ' class="hd-x" hidden' : '') + '>' + fn(r) + '</li>'; });
    return h + '</ul>' + (list.length > n ? '<button type="button" class="hd-more" data-more>Show ' + (list.length - n) + ' more</button>' : '');
  }
  function sortFac(list, fi) {   // your faction's people first
    var me = myFac(); if (!me) return list;
    var k = function (r) { var f = r[fi]; return f === me ? 0 : f && f.indexOf(me) < 0 ? 2 : 1; };   // then everybody's, then the other side's
    return list.slice().sort(function (a, b) { return k(a) - k(b); });
  }
  // Sellers: your own capitals, your side's places, everybody's, and last the other side's cities and camps, whoever stands there (board, 24 Dec: the holiday goblins of Stormwind belong to no side)
  var CAPS = { 'Stormwind City': 'A', 'Ironforge': 'A', 'Darnassus': 'A', 'Orgrimmar': 'H', 'Undercity': 'H', 'Thunder Bluff': 'H' },
    HOME = { 'Elwynn Forest': 'A', 'Dun Morogh': 'A', 'Teldrassil': 'A', 'Durotar': 'H', 'Mulgore': 'H', 'Tirisfal Glades': 'H' };
  function ground(r) { return atFaire(r) ? '' : CAPS[r[4]] || HOME[r[4]] || ''; }
  function theirs(r, me) { var g = ground(r); return !!r[5] && r[5].indexOf(me) < 0 || !!g && g !== me; }
  function sortSell(list) {
    var me = myFac(); if (!me) return list;
    var k = function (r) { return theirs(r, me) ? 3 : CAPS[r[4]] ? 0 : r[5] === me || ground(r) === me ? 1 : 2; };
    return list.slice().sort(function (a, b) { return k(a) - k(b); });
  }
  function soldBy(list, n, foot, right, first) {   // the box; what is true of every seller (until when a holiday's are there) stands once, in its head
    var l = sortSell(list), all = l.map(stay), one = l.length > 1 && all[0] && all.every(function (s) { return s === all[0]; }) ? all[0] : '';
    return box('Sold by vendors' + (n > 1 ? ' <span>' + nf(n) + '</span>' : '') + (one ? ' <span class="hd-stay">· ' + one + '</span>' : ''), '', (first || '') + rowsOf(l, function (r) {
      return fdot(r[5].length === 1 ? r[5] : '') + npcName(r) + '<span class="hd-rt">' + vplace(r, one) + (r[7] ? ' · <b class="hd-lim" title="The vendor has only a few, more come back over time">limited</b>' : '') + '</span>';
    }), shown(l, n) + foot, 'hd-vend', right).replace('<section ', '<section id="sold-by" ');
  }
  // Three fish go by the clock too: El's Anglin' tables and Legacy WoW's count by six-hour blocks agree (Classic). Their one chance for the whole day would be wrong most of it: not shown
  var BY_CLOCK = { 13759: ['midnight to 6 AM', 'none from noon to 6 PM'], 13422: ['midnight to 6 AM', 'hardly any from noon to 6 PM'], 13760: ['noon to 6 PM', 'none from midnight to 6 AM'] };
  function fished(id, l) {   // rows: [zone, where in it, chance, the Fishing from which nothing gets away, season] (scripts/fish_source.py). 95 less = what it takes to catch anything there
    var clock = BY_CLOCK[id], sea = l[0][4], right = '', bars = l.some(function (r) { return r[2] !== l[0][2]; });
    function need(r) { return Math.max(1, r[3] - 95); }
    var cnt = {}, top = l[0][3]; l.slice(0, 6).forEach(function (r) { cnt[r[3]] = (cnt[r[3]] || 0) + 1; }); l.forEach(function (r) { if (cnt[r[3]] > cnt[top]) top = r[3]; });   // (what most of the rows you see need, said once)
    var one = l.every(function (r) { return r[3] === top; }), n = Math.max(1, top - 95), md = new Date(), day = (md.getMonth() + 1) * 100 + md.getDate(), cold = day >= 923 || day < 321;
    if (clock) right = '<span class="hd-fair" title="Players\' counts from Classic: most from ' + clock[0] + ', ' + clock[1] + '. On Forever it may differ">mostly ' + clock[0] + ', server time</span>';
    else if (sea) right = '<span class="hd-fair" title="' + (sea === 1 ? 'From September 23 to March 20' : 'From March 21 to September 22') + '">' + (sea === 1 ? 'fall and winter only' : 'spring and summer only') + '</span>' + ((sea === 1) === cold ? ', in season now' : '');
    var say = one ? (n > 1 ? 'Needs Fishing ' + n + '. From ' + top + ' no fish gets away.' : 'From Fishing ' + top + ' no fish gets away. Below that you can still catch it.')
      : (n > 1 ? 'Needs Fishing ' + n : 'Any Fishing will do') + ' (from ' + top + ' no fish gets away) unless the row says otherwise.';
    return box('Fished in', l.length > 1 ? l.length : '', '<p class="hd-foot hd-fsay">' + say + '</p>' + rowsOf(l, function (r) {
      return '<span class="hd-np0">' + esc(r[0]) + '</span><span class="hd-rt">' + esc(r[1]) + '</span>' +
        (r[3] === top ? '' : '<span class="hd-fs hd-fair" title="' + (need(r) > 1 ? 'You need Fishing ' + need(r) + ' to catch anything here. From ' : 'Any Fishing will do here. From ') + r[3] + ' no fish gets away. Your pole and lure count">' + (need(r) > 1 ? 'needs ' + need(r) : 'any skill') + '</span>') +
        (clock ? '' : bars ? pct(r[2], 1) : pct(r[2], 1).replace(/<i .*?<\/i>/, ''));
    }), '', 'hd-fish', right);
  }
  function getIntro(x) {   // one line above the columns: what the drop lists mean
    var s = x.src || {}, t = [];
    if (s.nd) t.push('<span class="hd-need">' + s.nd[0] + s.nd[1].map(function (r, i) { return (!i ? ' ' : (i === s.nd[1].length - 1 ? ' or ' : ', ') + (/ the$/.test(s.nd[0]) ? 'the ' : '')) + (r[3] ? '<a class="hd-ql" href="/' + (r[0] === 'q' ? 'quest' : 'item') + '/' + r[1] + '/' + r[3] + '">' + esc(r[2]) + '</a>' : '<b>' + esc(r[2]) + '</b>'); }).join('') + (s.nd[2] && ' ' + s.nd[2]) + (s.nd[3] && window.wsWhen && wsWhen(s.nd[3]).when ? ': ' + wsWhen(s.nd[3]).when : '') + '.</span>');   // (scripts/drop_needs.py)
    if (s.wd) t.push(worldDrop(s));
    else if (s.ds) t.push('Drops from <b>' + nf(s.dn) + '</b> kinds of monster, most level\u00a0' + s.ds[0] + '–' + s.ds[1] + '. Below, the highest chances.');
    var cl = (s.d || []).some(function (r) { return r[8] !== 2 && r[7] != null; }) || (s.sk || []).some(function (r) { return r[7] != null; }) || (s.o || []).some(function (r) { return r[3] != null; }) || (s.ct || []).some(function (r) { return r[4] != null; });
    if (s.wd && s.wd[3]) t.push('<span class="hd-cln">Which monsters drop it comes from Classic 1.12 data; on Forever it may differ.</span>');
    if (cl) t.push('<span class="hd-cln">Drop chances ' + (s.nd ? 'and rules ' : '') + 'come from Classic 1.12 data; on Forever they may differ.</span>');
    else if (s.nd) t.push('<span class="hd-cln">That rule comes from Classic 1.12 data; on Forever it may differ.</span>');
    else if (s.f) t.push('<span class="hd-cln">' + (BY_CLOCK[x.id] ? 'Where it bites comes' : 'Catch chances come') + ' from Classic 1.12 data; on Forever ' + (BY_CLOCK[x.id] ? 'it' : 'they') + ' may differ.</span>');
    if ((s.de || []).some(function (r) { return r[7]; })) t.push('<span class="hd-cln">What purple gear gives comes from Classic 1.12 data; on Forever it may differ.</span>');
    var first = function (x) { return /^<span class="hd-need/.test(x) ? 0 : /^<span class="hd-cln/.test(x) ? 1 : 2; };
    t.sort(function (a, b) { return first(a) - first(b); });   // (what the drop asks of you first, then whose data it is)
    return t.length ? '<p class="hd-intro">' + t.join(' ') + '</p>' : '';
  }
  function oneQ(list, gv) {   // the same quest at several givers (cloth donations: one per capital) shows once
    var me = myFac(), by = {}, out = [];
    list.forEach(function (r) { var k = r[1]; if (!by[k]) { by[k] = []; out.push(k); } by[k].push(r); });
    return out.map(function (k) {
      var l = by[k], pick = l.filter(function (r) { return me && r[5] === me; })[0] || l[0], f = {};
      l.forEach(function (r) { f[r[5] || ''] = 1; });
      var c = pick.slice(); c.many = l.length > 1 ? (gv || {})[k] || l.length : 1; c.facs = Object.keys(f).sort().reverse(); return c;
    });
  }
  function qdots(r, fi) { return '<span class="hd-fds">' + (r.facs ? r.facs.map(fdot).join('') : fdot(r[fi])) + '</span>'; }
  function qmany(r) { return r.many > 1 ? '<i class="hd-many" title="' + r.many + ' quest givers have this quest">' + r.many + ' givers</i>' : ''; }
  // a dungeon as a place links its page, by the name that page has (a wing we do not know, "Scarlet Monastery", stays plain)
  var DUNG = "|Hall of Thanes|Ragefire Chasm|Ruins of Lordaeron|The Deadmines|Wailing Caverns|Shadowfang Keep|Blackfathom Deeps|The Stockade|Excavation Site: Wetlands|City of Dalaran|Gnomeregan|Razorfen Kraul|The Drowned City|Razorfen Downs|Krol'dok Stronghold|Uldaman|Zul'Farrak|Maraudon|Alcaz Prison|Sunken Temple|Blackrock Depths|Blackmaw Hold|Scholomance|Shaper's Terrace|", DUNAS = { "The Temple of Atal'Hakkar": 'Sunken Temple', 'The Hall of Thanes': 'Hall of Thanes' };
  function dunLink(n) { return '<a href="/dungeons/#' + n.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-') + '">' + esc(n) + '</a>'; }
  var RAIDS = ['Hyjal Summit', 'The Barrow Deeps'];   // scripts/new_items.py; they get a link once the Dungeons page has them
  // the bosses of the dungeons that come in parts: which part each one is in (check-site.cjs compares it with the Dungeons page)
  var WING = {"Scarlet Monastery: Graveyard":[3983,4543,6488,6489,6490],"Scarlet Monastery: Library":[3974,6487],"Scarlet Monastery: Armory":[3975],"Scarlet Monastery: Cathedral":[3976,3977,4542],"Lower Blackrock Spire":[9196,9217,9218,9219,9236,9237,9568,9596,9718,9736,10220,10263,10268,10376,10584,10596,16080],"Upper Blackrock Spire":[9816,10264,10339,10363,10429,10430,10509,10899,16042],"Dire Maul: East":[11490,11492,13280,14327,14354,16097],"Dire Maul: West":[11467,11486,11487,11488,11489,11496,14506],"Dire Maul: North":[11501,14321,14322,14323,14324,14325,14326],"Stratholme: Living":[10393,10516,10558,10808,10811,10813,10997,11032,11058,11143,16101,16102],"Stratholme: Undead":[10435,10436,10437,10438,10439,10440,10809]}, INWING = {};
  // the ordinary monsters of the same dungeons (scripts/dungeon_parts.py)
  var MOBS = {"Dire Maul: East":[11451,11452,11453,11454,11455,11456,11457,11461,11462,11464,11465,13021,13022,13196,13197,13276,13285,14349],"Dire Maul: North":[11441,11444,11445,11448,11450,13036,13160,14338],"Dire Maul: West":[11458,11459,11469,11470,11471,11472,11473,11475,11476,11477,11480,11483,11484,14303,14308,14371,14398,14399,14400,14690],"Lower Blackrock Spire":[9045,9097,9098,9197,9198,9199,9200,9201,9216,9239,9240,9241,9257,9258,9259,9260,9261,9262,9263,9264,9265,9266,9267,9268,9269,9416,9583,9692,9693,9696,9701,9716,9717,10177,10221,10374,10375],"Scarlet Monastery: Armory":[4286,4289,4290,4292,4297],"Scarlet Monastery: Cathedral":[4294,4300,4301,4302,4303],"Scarlet Monastery: Graveyard":[4293,4306,4308,6426,6427],"Scarlet Monastery: Library":[4287,4288,4291,4296,4304],"Stratholme: Living":[10381,10382,10384,10385,10387,10390,10391,10414,10418,10419,10420,10421,10422,10423,10424,10425,10426,10812,11043,11082,11120,14684],"Stratholme: Undead":[10398,10399,10400,10406,10407,10408,10409,10412,10413,10416,10417,10463,10464,11121],"Upper Blackrock Spire":[10083,10316,10317,10319,10366,10762,10814]};
  [WING, MOBS].forEach(function (w) { Object.keys(w).forEach(function (n) { w[n].forEach(function (i) { INWING[i] = n; }); }); });
  function zoneOf(z, id) { return INWING[id] && /^(Scarlet Monastery|Dire Maul|Stratholme|Blackrock Spire)$/.test(z) ? INWING[id] : DUNAS[z] || z || ''; }
  function at(z, id) { if (INWING[id] && zoneOf(z, id) === INWING[id]) return '<span class="hd-rt">' + dunLink(INWING[id]) + '</span>'; z = zoneOf(z, id); return '<span class="hd-rt">' + (DUNG.indexOf('|' + z + '|') >= 0 && z ? dunLink(z) : esc(z)) + '</span>'; }
  // the bosses that drop it, each with the row it has in the drop list (level, chance); what is left of that list is everybody else
  // (23 Dec: King Op, Snowtalon and Vitrix stood in "Dungeon boss" and again in "Dropped by" next to it: 1,300 items)
  function bosses(list, drops, found) {   // -> {l: [[dungeon, name, npc, row or null]], left: rows}
    var used = {}, d = drops || [], l = (list || []).map(function (b) {
      var part = b[1].split(/ & | \/ | and /), m = d.filter(function (r) { return r[0] === b[2] || (b[2] ? part.length > 1 && part.indexOf(r[1]) >= 0 : r[1] === b[1]); });
      m.forEach(function (r) { used[r[0]] = 1; }); m.sort(function (a, c) { return (c[7] || 0) - (a[7] || 0); });
      return b.slice(0, 3).concat([m[0] || null]);
    }), left = d.filter(function (r) { return !used[r[0]]; }), some = l.some(function (b) { return b[2]; });
    l = l.filter(function (b) {   // no boss at all: the monsters are listed next to it, the chest is under "Found in", the altar's six stand here one by one
      return !(b[1] === 'Trash Drops' ? left.length : b[1] === 'Altar Bosses' ? some : !b[2] && /Chest|Cache|Safe/.test(b[1]) && (found || []).length); });
    if (l.some(function (b) { return b[3] && b[3][7] != null; })) l.sort(function (a, c) { return ((c[3] || [])[7] || 0) - ((a[3] || [])[7] || 0); });
    return { l: l, left: left };
  }
  function bossBox(l) {
    var any = l.some(function (b) { return b[3] && b[3][7] != null; }), all = l.some(function (b) { return b[1] !== 'Trash Drops'; });
    var raid = l.every(function (b) { return RAIDS.indexOf(b[0]) >= 0; });
    return box(raid ? 'Raid boss' : all ? 'Dungeon boss' : 'Dungeon', all && l.length > 1 ? l.length : '', rowsOf(l, function (b) {
      var r = b[3];
      return '<img class="hd-pi" src="/assets/icons/inv_misc_bone_humanskull_01.webp" alt="">' + (b[1] === 'Trash Drops' ? (all ? 'Other monsters' : 'Any monster') : b[2] ? '<span class="hd-np" data-npc="' + b[2] + '" tabindex="0">' + esc(b[1]) + '</span>' : b[1] ? esc(b[1]) : 'We don\'t know which boss yet') + (r ? lvl(r[2], 0) : '') +
        '<span class="hd-rt">' + (RAIDS.indexOf(b[0]) < 0 || DUNG.indexOf('|' + b[0] + '|') >= 0 ? dunLink(b[0]) : esc(b[0])) + '</span>' + (any ? pct(r ? r[7] : null, r && r[8] !== 2) : '');
    }), '', 'hd-boss');
  }
  function sources(x) {
    var s = x.src || {}, out = []; if (x.fv && x.pr) return out;   // (Classic's rank gear: its vendors have Forever's own instead)
    if (s.c) out.push(box('Crafted', '', rowsOf(s.c, craftedRow)));
    if (s.b) { var bd = bosses(s.b, s.d, s.o); if (bd.l.length) out.push(bossBox(bd.l)); if (s.d) { s = Object.assign({}, s, { d: bd.left, dn: (s.dn || s.d.length) - s.d.length + bd.left.length }); if (!bd.left.length) delete s.d; } }
    if (s.q) { var sq = sortFac(oneQ(s.q, x.gv), 5); out.push(box('Quest reward', sq.length > 1 ? sq.length : '', rowsOf(sq, function (r) { return qdots(r, 5) + qlink(r) + qmany(r) + '<span class="hd-rt">' + (r[4] === 'c' ? 'a choice' : 'given') + ' · level ' + (r[3] > 0 ? r[3] : 'any') + '</span>'; }))); }
    if (s.gq) { var gq = sortFac(oneQ(s.gq, x.gv), 5); out.push(box('Comes with a quest', gq.length > 1 ? gq.length : '', rowsOf(gq, function (r) { return qdots(r, 5) + qlink(r) + qmany(r) + '<span class="hd-rt">when you take it · level ' + (r[3] > 0 ? r[3] : 'any') + '</span>'; }))); }
    if (s.v) {
      out.push(soldBy(s.v, s.vn, (x.hp ? honor(x.hp) : x.nr || x.pr ? '<p class="hd-foot">Needs ' + asks(x) + '</p>' : '') + hub(x.cu), x.buy ? costs(x.buy, x.bs) : x.cu ? takes(x.cu) : '',
        x.vq ? '<p class="hd-foot hd-first">Only after your last Dungeon Set 2 quest, ' + qlink([x.vq[myFac() === 'A' ? 0 : 1], 'Saving the Best for Last', 'saving-the-best-for-last']) + '</p>' : ''));
    }
    if (s.d) {   // (a world drop with no named monster is said once, in the line above the boxes)
      var body = '';
      body += rowsOf(s.d, function (r) { return npcName(r) + lvl(r[2], r[3]) + at(r[4], r[0]) + chance(s.d, r, 7); }, s.wd ? 3 : 6);
      // (why the chances do not fall from row to row, where they don't: the order of scripts/db_pages.py `rank`)
      var why = !s.d.some(function (r, i) { return i && r[7] > s.d[i - 1][7]; }) ? '' :
        (s.d.some(function (r) { return r[3]; }) ? 'Elites count half: they take longer or need a group. ' : '') +
        (s.d.some(function (r) { return r[4] && r[5]; }) ? 'A town\'s own people come after the rest. ' : '') + (s.d.some(function (r) { return !r[4]; }) ? 'Monsters without a known place come last.' : '');
      out.push(box(s.wd ? 'Drops' : 'Dropped by', !s.wd && s.dn > 1 ? s.dn : '', body, s.wd || s.ds ? '' : shown(s.d, s.dn), 'hd-drop', '', why.trim()));
    }
    if (s.sk) out.push(box('Skinned from', s.skn > 1 ? s.skn : '', rowsOf(s.sk, function (r) { return npcName(r) + lvl(r[2], r[3]) + at(r[4], r[0]) + chance(s.sk, r, 7); }), shown(s.sk, s.skn)));
    if (s.o) { var seen = {}, all = !s.on || s.on <= s.o.length; s.o = s.o.filter(function (r) { var k = r[1] + '|' + r[2]; if (seen[k]) return false; seen[k] = 1; return true; }); s.on = all ? s.o.length : 0; }   // (the number = the rows; only the best are kept of a long list: no number then)
    if (s.o) out.push(box('Found in', s.on > 1 ? s.on : '', rowsOf(s.o, function (r) { return '<span class="hd-np0">' + esc(r[1]) + '</span>' + at(r[2]) + chance(s.o, r, 3); })));
    if (s.f) out.push(fished(x.id, s.f));
    if (s.de) out.push(box('Disenchanting', '', rowsOf(s.de, function (r) {   // [quality, armor or weapon, item level from, to, chance, least, most, Classic's data]
      return '<span class="hd-np0 q' + r[0] + 't">' + ({ 2: 'Green', 3: 'Blue', 4: 'Purple' })[r[0]] + ' ' + ({ a: 'armor', w: 'weapons' }[r[1]] || 'gear') + '</span><span class="hd-rt">' + (r[6] > 1 ? '×' + (r[5] === r[6] ? r[5] : r[5] + '–' + r[6]) + ' · ' : '') + 'item level ' + (r[3] ? (r[2] > 1 ? r[2] + '–' + r[3] : 'up to ' + r[3]) : r[2] + ' and up') + '</span>' + pct(r[4], r[7]);
    })));
    if (s.dt) out.push(box('Disenchanting', '', '<ul class="hd-rows"><li><span class="hd-np0">' + esc(s.dt) + '</span></li></ul>'));
    if (s.tf) out.push(box('Made from', '', '<ul class="hd-rows"><li>' + ilink(s.tf[0]) + '<span class="hd-rt">' + (s.tf[3] ? 'with a <a href="' + iurl(s.tf[3][0], s.tf[3][1]) + '">' + esc(s.tf[3][1]) + '</a>, Leatherworking 250' : s.tf[1] + (s.tf[2] > 1 ? ' gives ' : ' give ') + s.tf[2]) + '</span></li></ul>'));
    if (s.ct) out.push(box('Comes in', '', rowsOf(s.ct, function (r) { return ilink(r) + chance(s.ct, r) + (r[5] ? '<span class="hd-from">From ' + qlink([r[5][myFac() === 'A' ? 0 : 1], r[5][2], slugify(r[5][2])]) + '</span>' : ''); })));   // (r[5]: the quest that gives the box, scripts/set2.py)
    if (s.mk) {   // [profession, skill, [thing, how many]..., the quest that sends you to a trainer] (scripts/made_source.py)
      var mq = s.mk[3].length ? sortFac(oneQ(s.mk[3], x.gv), 5)[0] : null;
      out.push(box('Made from', '', rowsOf(s.mk[2], function (r) { return ilink(r) + '<span class="hd-rt">×' + r[4] + '</span>'; }), mq ? '<p class="hd-foot">The quest ' + qlink(mq) + ' sends you to a trainer</p>' : '', '', esc(s.mk[0]) + (s.mk[1] ? ' ' + s.mk[1] : '')));
    }
    if (s.tk) out.push(box('Raid token', '', '<ul class="hd-rows hd-tk"><li><span class="hd-il q4t">' + ic(s.tk[1], 'hd-ic s', 4) + nameOf(s.tk[0]) + '</span><span class="hd-rt">' + '<span>' + esc(s.tk[2]) + ',</span> <span>' + esc(s.tk[3]) + '</span>' + '</span></li>' +   // [token, icon, boss, raid, quest, where it goes] (scripts/new_items.py)
      '<li><img class="hd-pi" src="/assets/ui/hl-quest.png" alt=""><span class="hd-np0">' + esc(s.tk[4]) + '</span><span class="hd-rt">' + s.tk[5].map(function (n) { return '<span>' + dunLink(n) + '</span>'; }).join(' and ') + '</span></li></ul>',
      '<p class="hd-foot">Give the token to <span class="hd-np" data-npc="268044" tabindex="0">Loren Ravenlock</span> on Mount Hyjal, then do the quest</p>'));
    if (s.up) out.push(box('Made from', '', '<ul class="hd-rows"><li><span class="hd-il q1t">' + ic('inv_scroll_11', 'hd-ic s', 1) + nameOf(s.up[0]) + '</span><span class="hd-rt">rare</span></li><li>' + ilink(s.up[1]) + '</li></ul>',
      '<p class="hd-foot">Use the scroll on the weapon. A mage finds it, with luck, by reading untranslated scrolls at Comprehension ' + s.up[2] + '</p>'));
    if (s.se) out.push(box('Made from', '', '<ul class="hd-rows"><li>' + ilink(s.se[0]) + '<span class="hd-rt">' + nf(s.se[8]) + ' Honor, ' + s.se[9] + ' marks</span></li><li><span class="hd-np0 hd-noic">Premier Emboldened ' + s.se[1] + ' Seal</span><span class="hd-rt">' + nf(s.se[2]) + ' Honor, PvP\u00a0rank\u00a0' + s.se[3] + '</span></li></ul>',
      '<p class="hd-foot">Buy both from ' + npcName([s.se[4], s.se[6], '', 0, '', '', s.se[5]]) + ', ' + esc(s.se[7]) + '</p>'));
    if (s.qh) out.push(box('The quest says how', '', '<p class="hd-foot hd-say">' + esc(s.qh[3]) + '</p>'));   // (scripts/quest_item_source.py; the quest itself stands under "Needed for quests")
    if (s.dc) out.push(box('A mage reads it from these', '', rowsOf(s.dc[1], function (r) { return ilink(r); }), '<p class="hd-foot">Which scroll you get is luck</p>', '', 'Comprehension ' + s.dc[0]));
    if (s.cj) out.push(box('Conjured by a mage', '', '<ul class="hd-rows"><li><a class="hd-rl" href="/class-spells/?c=mage&amp;s=' + slugify(s.cj[0]) + '">' + esc(s.cj[0]) + '</a><span class="hd-rt">from mage level ' + s.cj[1] + '</span></li></ul>'));
    if (s.pt) out.push(box('Made from', '', rowsOf(s.pt, function (r) { return ilink(r) + (r[4] > 1 ? '<span class="hd-rt">×' + r[4] + '</span>' : ''); }, 8), '<p class="hd-foot">' + (s.pt.length > 1 ? 'Carry ' + (['', '', 'both', 'all three', 'all four', 'all five', 'all six', 'all seven', 'all eight'][s.pt.length] || 'all') + ', then right-click ' + esc(s.pt[0][1]) : s.pt[0][4] > 1 ? 'Carry ' + s.pt[0][4] + ', then right-click one' : 'Right-click it') + '</p>'));
    if (s.bg) out.push(box('Battleground', '', '<ul class="hd-rows"><li><span class="hd-np0">' + esc(s.bg[0]) + '</span><span class="hd-rt">' + ({ f: 'for fighting there', w: 'for winning a battle', l: 'for a battle your side lost' })[s.bg[1]] + '</span></li></ul>', '<p class="hd-foot">From the item\'s own text</p>'));
    if (s.st) out.push(box('New characters start with it', '', s.st === 1 ? '<ul class="hd-rows"><li><span class="hd-np0">Everyone</span></li></ul>' : rowsOf(s.st, function (r) { return '<span class="hd-np0">' + r[0] + '</span><span class="hd-rt">' + (r[1] ? r[1].join(', ') : 'every race') + '</span>'; }, 9)));
    if (s.wc) out.push(box('Comes from', '', '<ul class="hd-rows"><li><span class="hd-np0">A Waylaid Crate</span><span class="hd-rt">read its label and it turns into one of these</span></li></ul>'));
    return out;
  }
  // a box whose only use is to open it: one heading says so, not two (board 26 Dec)
  function insideWords(x) { return /^Sealed .* Writ$/.test(x.n) ? 'Open it: one of these' : 'Open it: has inside'; }
  function onlyIn(x) { var u = x.use || {}; return !!x.in && !Object.keys(u).some(function (k) { return u[k] && (u[k].length !== 0); }); }
  function inBare(t, n, body, more) { return '<section class="hd-box">' + body + (more || '') + '</section>'; }
  function useHead(x, use) { return x.in && use.length === 1 && onlyIn(x) ? (/one of these/.test(insideWords(x)) ? 'One of these is inside' : 'What\'s inside') + (x.inn || x.in.length > 1 ? ' <span>' + nf(x.inn || x.in.length) + '</span>' : '') : 'What it\'s for'; }
  // what a quest gives you to open is no junk, whatever the game files it under
  function questBox(x) { var s = x.src || {}; return !!x.in && !!(s.q || s.gq) && /^(Junk|Other)$/.test(x.ty || ''); }
  function uses(x) {
    var u = x.use || {}, out = [];
    if (x.in) out.push((onlyIn(x) ? inBare : box)(onlyIn(x) ? '' : insideWords(x), x.inn || (x.in.length > 1 ? x.in.length : ''), rowsOf(x.in, function (r) { return ilink(r) + chance(x.in, r); }), x.inn ? '<p class="hd-foot">' + x.in.length + ' of ' + x.inn + ' listed</p>' : ''));   // (a box's own page, 12 Dec sweep)
    if (u.t) out.push(box('Teaches', '', '<div class="hd-teach">' + pic(u.t[2]) + '<a class="hd-rl" href="' + rurl(u.t[0], u.t[4]) + '">' + dash(u.t[1]) + '</a><span class="hd-rt">' + esc(PROF[u.t[2]] || '') + (u.t[5] ? ' about ' : ' ') + u.t[3] + '</span></div>', '', 'hd-wide'));
    if (u.cr) out.push(box('Fill it with one of these', '', rowsOf(u.cr, function (r) { return ilink(r) + '<span class="hd-rt">×' + r[4] + '</span>'; }), '<p class="hd-foot"><a href="/waylaid-crates/">The cheapest today, and where to hand it in</a></p>'));   // (a material crate)
    if (u.se) out.push(box('A seal makes it epic', '', '<ul class="hd-rows"><li>' + ilink(u.se[0]) + '<span class="hd-rt">PvP\u00a0rank\u00a0' + u.se[3] + '</span></li></ul>', '<p class="hd-foot">The Premier Emboldened ' + u.se[1] + ' Seal costs <b class="hd-hon">' + nf(u.se[2]) + '</b> Honor, at the same vendor</p>'));
    if (u.dc) out.push(box('A mage turns it into one of these', u.dc.length, rowsOf(u.dc, function (r) { return ilink(r); }, 8), u.dr ? '<p class="hd-foot">Or, rarely, the ' + esc(u.dr[0]) + ', which turns a ' + inl(u.dr[1]) + ' into ' + inl(u.dr[2]) + '</p>' : ''));   // (an untranslated scroll)
    if (u.pt) out.push(box(u.pt.length > 1 ? 'Part of one of these' : 'Part of', '', rowsOf(u.pt, function (r) { return ilink(r); }, 10)));   // (put together by right-clicking: Sulfuras, a Darkmoon deck)
    if (u.sq) out.push(box('Starts a quest', '', '<ul class="hd-rows"><li>' + qlink(u.sq) + '<span class="hd-rt">level ' + (u.sq[3] > 0 ? u.sq[3] : 'any') + '</span></li></ul>'));
    if (u.q) { var uq = sortFac(oneQ(u.q, x.gv), 5); out.push(box('Needed for quests', uq.length > 1 ? uq.length : '', rowsOf(uq, function (r) { return qdots(r, 5) + qlink(r) + qmany(r) + '<span class="hd-rt">' + (r[4] > 1 ? '×' + r[4] + ' · ' : '') + 'level ' + (r[3] > 0 ? r[3] : 'any') + '</span>'; }))); }
    if (u.r) {
      var by = {}; u.r.forEach(function (r) { (by[r[2]] = by[r[2]] || []).push(r); });
      var tabs = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length; });
      var few = innerWidth < 900 ? 24 : 48;   // icons of one profession at first (thread is in 276 recipes)
      var grid = tabs.map(function (p) {
        return '<div class="hd-rg"><div class="hd-rgh">' + pic(p) + '<b>' + esc(PROF[p] || p) + '</b><i>' + by[p].length + '</i></div><div><div class="hd-icons">' + by[p].sort(function (a, b) { return a[3] - b[3]; }).map(function (r, i) {
          return '<a class="hd-ri' + (i >= few ? ' hd-x" hidden' : '"') + ' href="' + rurl(r[0], r[4]) + '">' + ic(r[6], 'hd-ic m') + (r[5] > 1 ? '<em>' + r[5] + '</em>' : '') + '<span class="hd-ritip"><b>' + esc(r[1]) + '</b><i>' + esc(PROF[r[2]] || '') + (r[7] ? ' about ' : ' ') + r[3] + ' · needs ' + r[5] + '</i></span></a>';
        }).join('') + '</div>' + (by[p].length > few ? '<button type="button" class="hd-more" data-more>Show ' + (by[p].length - few) + ' more</button>' : '') + '</div></div>';
      }).join('');
      out.push(box('Used to make', u.rn > 1 ? u.rn : '', '<div class="hd-rgs">' + grid + '</div>', '', 'hd-wide'));
    }
    return out;
  }
  function classicOwn(x) { return (x.fc ? 'A copy nobody wears. The one players get: ' : 'This is Classic\'s piece. WoW Forever has its own: ') + x.fv.map(function (f) { return '<a class="hd-ql" href="' + iurl(f[0], f[1]) + '">' + esc(f[2]) + '</a>'; }).join(', ') + '.'; }
  function itemPage(x) {
    var qb = questBox(x), cn = qb ? (/ Set$/.test(x.n) && x.in.length < 4 ? 'Quest box <i>·</i> ' + x.in.length + ' pieces inside' : 'Quest reward to open') : x.cn && x.ty && x.cn !== x.ty ? esc(x.ty) + ' <i>·</i> ' + esc(x.cn) : esc(x.ty || x.cn || '');
    var meta = [cn, SIDE[x.id] ? SIDE[x.id] + ' only' : '', x.il ? 'Item\u00a0level\u00a0' + x.il : '', x.rl > 1 ? (window.WSLV && WSLV.me() && x.rl > WSLV.me() ? '<span class="qc-red" title="Above your level (' + WSLV.me() + ')">Needs\u00a0level\u00a0' + x.rl + '</span>' : 'Needs\u00a0level\u00a0' + x.rl) : '', x.stk ? 'Stacks to ' + x.stk : ''].filter(Boolean).join(' <i>·</i> ');
    var src = sources(x), use = uses(x), bop = x.bd === 1 || x.bd === 4;   // (binds when picked up: no price. The verdict on it is the first card at the right on every page: designer 22 Dec)
    var h = '<div class="hq hd">' +
      '<div class="hq-crumb"><a class="hq-cr" href="/item/">Items</a> / ' + (qb ? 'Quest rewards' : '<a class="hq-cr" href="/item/?c=' + x.c + '">' + esc(x.cn || '') + '</a>') + '</div>' +
      '<header class="ws-ph hq-head hq-one"><span class="hd-sq q' + x.q + '">' + ic(x.ic, 'hd-cimg') + '</span><div><h1 class="q' + x.q + 't">' + title(x.n) + '</h1>' +
      '<p class="hq-meta ws-pl">' + meta + '</p></div><span class="hq-acts">' + shareBtn(location.origin + iurl(x.id, x.sl)) + findBox() + '</span></header>' +
      '<div class="hd-top"><div class="hd-tcol">' + tooltip(x) + glance(x) + byLevel(x) + '<div id="hdHave"></div></div><div class="hd-side">' + (x.fv ? '<p class="hq-q">' + classicOwn(x) + '</p>' : '<div id="hdUp"></div>') + (bop ? '' : '<div id="hdPrice">' + pricePanel(x, null) + '</div>') + sideFacts(x) + '</div></div>' +
      (src.length || (x.src || {}).wd ? '<div class="hq-rule"></div><h2 class="hd-h2" id="hd-get">Where to get it</h2>' + getIntro(x) + (src.length ? '<div class="hd-grid">' + src.join('') + '</div>' : '') : x.fv ? '' : '<div class="hq-rule"></div><p class="hq-q' + (x.sod ? ' hd-gone' : '') + '">' + (x.sod === 2 ? 'From Season of Discovery. WoW Forever has <a class="hd-ql" href="/waylaid-crates/">Waylaid Crates</a> instead, so you can\'t get this one.' : x.sod ? 'From Season of Discovery. WoW Forever has no runes, so you can\'t get this one.' : x.nr || x.pr ? 'We don\'t know who sells it yet. It needs ' + asks(x) + '.'
        : 'We don\'t know a source for this item yet.') + '</p>') +
      (use.length ? '<h2 class="hd-h2" id="hd-use">' + useHead(x, use) + '</h2><div class="hd-grid">' + use.join('') + '</div>' : '') +
      '<p class="hq-srcs"><a href="/about/" title="Item data: the game\'s own files and Blizzard\'s Forever item data. Who drops or sells it: QuestieDB (Forever) and the Forever Dungeon Journal. A dungeon boss\'s drop chance: counted on Forever (Dungeon Journal addon). Drop chances marked C, vendor stock and trainer prices: Classic 1.12 data (CMaNGOS), Forever may differ. Prices: Blizzard\'s hourly auction data.">Sources</a> · <button type="button" data-ws-feedback>Something wrong?</button></p></div>';
    root.innerHTML = h;
    document.title = x.n + ' · Item · WoW Forever · jjWoW';
    wireFind(); wireMore();
    pricesFirst([x.id], function (P) {
      var pe = document.getElementById('hdPrice'); if (pe) pe.innerHTML = pricePanel(x, P);
      if (!P || !document.querySelector('[data-rc]')) return;
      recipeIdx().then(function (RX) {   // cost to make it now
        if (!RX) return;
        document.querySelectorAll('[data-rc]').forEach(function (el) {
          var v = RX.r[el.getAttribute('data-rc')]; if (!v) return;
          var c = recipeCost({ r: v[10] || [] }, P, RX)[0];
          if (c) el.innerHTML = '<span title="What its reagents cost you today: vendor, auction house or made yourself, the cheapest">' + coin(c / (v[9] || 1)) + '</span>';
        });
      });
    });
    // only the latest answer draws (5 Dec: an answer started before your game file loaded came back last and said "Fills an empty slot"
    // next to the staff you wear)
    var upN = 0, up = function () { if (x.fv) return; var n = ++upN; upData().then(function (r) { if (r[0] && n === upN) { document.getElementById('hdUp').innerHTML = upgradePanel(x, r[0], r[1]); upStep(x, r, function (s) { if (n === upN) document.getElementById('hdUp').innerHTML = upgradePanel(x, r[0], r[1], s); }); } }); };
    up(); have(x);
    var refresh = function () { up(); have(x); };
    game(refresh); addEventListener('ws-files', function () { game(refresh); });
  }
  function glance(x) {   // what this item is about, in one row of chips (each jumps to its section)
    var s = x.src || {}, u = x.use || {}, c = []; if (x.fv && x.pr) return '';
    var add = function (n, label, img, id) { if (n) c.push('<a class="hd-gl" href="#' + id + '"><img src="' + img + '" alt="">' + (n > 1 ? '<b>' + nf(n) + '</b> ' : '') + label + '</a>'); };
    add(s.c ? s.c.length : 0, s.c && s.c.length > 1 ? 'recipes make it' : 'Crafted', '/assets/ui/profession.png', 'hd-get');
    var bs = bosses(s.b, s.d, s.o), nb = bs.l.filter(function (b) { return b[1] !== 'Trash Drops'; }).length, nm = (s.dn || 0) - (s.d || []).length + bs.left.length, tr = bs.l.length > nb;
    add(s.wd ? 1 : nm + nb || (tr ? 1 : 0), s.wd ? 'World drop' : nm + nb > 1 ? (nm || tr ? 'monsters drop it' : 'bosses drop it') : nb && !tr ? 'A boss drops it' : 'Drops', '/assets/ui/skull.webp', 'hd-get');
    if (s.v && !(s.vn <= s.v.length && s.v.every(away))) add(s.vn || 1, (s.vn || 1) > 1 ? 'vendors sell it' : 'A vendor sells it', '/assets/ui/vendor.png', 'hd-get');
    add(s.f ? 1 : 0, 'You can fish it', '/assets/ui/p-fishing.webp', 'hd-get');
    add(s.mk ? 1 : 0, 'Made with ' + (s.mk || [''])[0], '/assets/ui/profession.png', 'hd-get');
    add(s.pt ? 1 : 0, 'You put it together', '/assets/ui/profession.png', 'hd-get');
    add(s.st ? 1 : 0, 'New characters start with it', '/assets/ui/hl-quest.png', 'hd-get');
    add(s.bg ? 1 : 0, 'From a battleground', ICON + 'inv_bannerpvp_02.jpg', 'hd-get');
    add(s.tk ? 1 : 0, 'From a raid token', '/assets/ui/skull.webp', 'hd-get');
    add(s.up ? 1 : 0, 'A mage makes it', '/assets/icons/classicon_mage.webp', 'hd-get');
    add(s.se ? 1 : 0, 'Made with a seal', ICON + 'inv_bannerpvp_02.jpg', 'hd-get');
    add(s.dc ? 1 : 0, 'A mage reads it', '/assets/icons/classicon_mage.webp', 'hd-get');
    add(s.cj ? 1 : 0, 'A mage makes it', '/assets/icons/classicon_mage.webp', 'hd-get');
    add(s.de || s.dt ? 1 : 0, 'From disenchanting', '/assets/ui/p-enchanting.webp', 'hd-get');
    add(s.q ? oneQ(s.q).length : 0, s.q && oneQ(s.q).length > 1 ? 'quests give it' : 'Quest reward', '/assets/ui/hl-quest.png', 'hd-get');
    add(s.gq && !s.q ? 1 : 0, 'Comes with a quest', '/assets/ui/hl-quest.png', 'hd-get');
    add(u.rn || 0, (u.rn || 0) > 1 ? 'recipes use it' : 'A recipe uses it', '/assets/ui/profession.png', 'hd-use');
    add(u.q ? oneQ(u.q).length : 0, u.q && oneQ(u.q).length > 1 ? 'quests need it' : 'A quest needs it', '/assets/ui/hl-turnin.png', 'hd-use');
    return c.length ? '<div class="hd-gls">' + c.join('') + '</div>' : '';
  }
  var OWN = null;
  function sideFacts(x) {
    var h = '', t = x.rt && 'On our <a href="/level-route/">Level route</a>: reward from ' + qlink(x.rt) + ' at level ' + x.rt[3];
    if (OWN && x.rt) {   // your own route: when you hand the quest in (site.js wsRoute)
      var l = ((x.src || {}).q || [x.rt]).filter(function (r) { return OWN.q[r[0]]; }).map(function (r) { var v = OWN.q[r[0]]; return [v.pop ? v[1] : v, r]; }).sort(function (a, b) { return a[0] - b[0]; })[0];
      t = l ? 'On your <a href="/level-route/">Level route</a>: reward from ' + qlink(l[1]) + ' at level ' + l[0] : 'Not on your <a href="/level-route/">Level route</a>, only on others: reward from ' + qlink(x.rt);
    }
    if (t) h += '<div class="hd-fact"><img src="/assets/ui/hl-quest.png" alt=""><span>' + t + '</span></div>';
    return h;
  }
  function have(x) {
    var el = document.getElementById('hdHave'); if (!el) return;
    if (!GAME) { el.innerHTML = ''; return; }
    var n = GAME.have[x.id] || 0, a = GAME.alts[x.id] || 0;
    el.innerHTML = n || a ? '<p class="hd-have">' + TICK + (n ? 'You have <b>' + nf(n) + '</b>' : '') + (n && a ? ', ' : '') + (a ? (n ? '' : 'Your other characters have ') + '<b>' + nf(a) + '</b>' + (n ? ' on your other characters' : '') : '') + '</p>' : '';
  }
  function wireMore() {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-more]'); if (!b || b.closest('#hqList')) return;
      var sec = b.parentNode; sec.querySelectorAll('.hd-x').forEach(function (li) { li.hidden = false; }); b.remove();
    });
  }

  // ------------------------------------------------------------------ recipe page
  var SKC = ['or', 'ye', 'gr', 'gy'];
  // no colour data: the game files give one number for every colour (or none), so show the number, not a made-up bar (board 5 Dec)
  // a skill no source names (le, scripts/recipe_skill.py): "about 175", and the hover says why
  function about(n, est, trainer) { return est ? '<span class="hd-ab" title="The game doesn\'t list the ' + (trainer ? 'trainer\'s skill. By ' + n + ' you can learn it.' : 'skill you learn it at. By ' + n + ' you can make it.') + '"><i class="ab">about </i>' + n + '</span>' : String(n); }
  // who teaches it: any trainer of the profession, or the one for its kind of engineer (h.sp, scripts/recipe_source.py)
  function anyTrainer(r) { var k = (r.how || {}).sp, p = esc(PROF[r.p] || ''); return k ? p + ' trainer for ' + esc(k) + 's' : 'Any ' + p + ' trainer'; }
  function noSkillColours(r) { var k = r.sk || []; return !k.length || (k[0] === k[1] && k[1] === k[2]); }
  function skillBar(r, mine) {
    if (noSkillColours(r)) return '<p class="hd-sk1">' + (r.le ? about(r.l, 1, (r.how || {}).t === 'trainer').replace('>about', '>About') : r.l > 1 ? r.l : r.sk[0] || 1) + ' <i title="Forever\'s files have no skill-up colors for this recipe">· no skill-up colors known</i></p>';
    var l = r.l || 1, y = r.sk[0] || l, g = r.sk[1] || y, gy = r.sk[2] || g, pad = Math.max(5, Math.round((gy - l) * 0.2));
    var lo = Math.max(0, l - pad), top = gy + pad;   // the bar shows this recipe's own range, a little either side
    var p = function (v) { return (cl(v - lo, 0, top - lo) / (top - lo) * 100).toFixed(2) + '%'; };
    var seg = function (a, b, c) { return b > a ? '<i class="' + c + '" style="left:' + p(a) + ';width:' + ((Math.min(b, top) - Math.max(a, lo)) / (top - lo) * 100).toFixed(2) + '%"></i>' : ''; };
    var me = mine != null ? '<b class="hd-me' + (mine > top ? ' past' : mine < lo ? ' before' : '') + '" style="left:' + p(mine) + '" title="Your skill ' + mine + '"></b>' : '';
    return '<div class="hd-skb" role="img" aria-label="Skill: ' + (r.le ? '' : 'orange from ' + l + ', ') + 'yellow from ' + y + ', green from ' + g + ', gray from ' + gy + '">' + seg(l, y, 'or') + seg(y, g, 'ye') + seg(g, gy, 'gr') + seg(gy, top, 'gy') + me + '</div>' +
      '<div class="hd-skn">' + (function () {
        var L = [[l, 'or', 'Orange: a skill point every craft'], [y, 'ye', 'Yellow: a skill point most crafts'], [g, 'gr', 'Green: a skill point now and then'], [gy, 'gy', 'Gray: no more skill points']];
        var at = L.map(function (v) { return parseFloat(p(v[0])); }), gap = 12;   // labels at least 12% apart, kept inside the bar
        for (var i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + (r.le && i === 1 ? 0 : gap));   // (an estimated skill has no orange of its own)
        at[at.length - 1] = Math.min(at[at.length - 1], 90);
        for (var j = at.length - 2; j >= 0; j--) at[j] = Math.min(at[j], at[j + 1] - gap);
        return L.map(function (v, i) { return r.le && !i ? '' : '<span class="' + v[1] + '" style="left:' + Math.max(0, at[i]).toFixed(1) + '%" title="' + v[2] + '">' + v[0] + '</span>'; }).join('');
      })() + '</div>';
  }
  function skillWord(r, s) {
    if (s == null) return '';
    if (s < r.l) return '<span class="hd-sw no">Your skill ' + s + ': you need ' + (r.le ? 'about ' : '') + r.l + '</span>';
    if (noSkillColours(r)) return '<span class="hd-sw">Your skill ' + s + ': you can learn it</span>';
    var c = s < (r.sk[0] || r.l) ? ['or', 'orange: a skill point every craft'] : s < (r.sk[1] || 0) ? ['ye', 'yellow: a skill point most crafts'] : s < (r.sk[2] || 0) ? ['gr', 'green: a skill point now and then'] : ['gy', 'gray: no more skill points'];
    return '<span class="hd-sw ' + c[0] + '">Your skill ' + s + ': ' + c[1] + '</span>';
  }
  function costPanel(r, P, RX) {
    var rows = '', total = 0, known = true;
    RX = RX || { r: {}, by: {}, vend: {} };
    r.r.forEach(function (a) { if (a[5] && !RX.vend[a[0]]) RX.vend[a[0]] = a[5]; });
    r.r.forEach(function (a) {
      var u = P ? unitCost(a[0], P, RX, 0, a[4]) : a[5] ? { c: a[5], how: 'vendor' } : null;
      if (!u) known = false; else total += u.c * a[4];
      var tag = !u ? (P ? '<span class="hd-ctag">none listed</span>' : '<span class="hd-ctag"></span>') :
        u.how === 'make' ? '<a class="hd-ctag mk" href="' + rurl(u.rid, RX.r[u.rid][7]) + '" title="Make it yourself from its own reagents: cheaper than buying it today">make it</a>' :
        '<span class="hd-ctag ' + (u.how === 'AH' ? 'ah' : 'vendor') + '" title="' + (u.how === 'AH' ? 'Cheapest on the auction house now' : 'Sold by vendors at this price') + '">' + u.how + '</span>';
      var alt = '';
      if (u && u.how === 'make') { var ah = nowPrice(P, a[0]); if (ah && window.wsCurve) ah = wsPay(wsCurve(a[0], 0, 0, P.raw), a[4]) / a[4];
        alt = '<span class="hd-calt">instead of ' + (ah ? coin(ah * a[4]) + ' on the auction house' : 'buying it: none listed') + '</span>'; }
      rows += '<li>' + ilink(a, a[4] > 1 ? ' <em>×' + a[4] + '</em>' : '') + tag + '<span class="hd-cc">' + (u ? coin(u.c * a[4]) : '<span class="hd-pc none" title="Nobody has counted this one yet">—</span>') + '</span>' + alt + '</li>';
    });
    var out = '<div class="hd-cost"><span class="hd-k">Cost to craft' + (P ? ' <i>·\u00a0' + esc(houseName()) + ', ' + ago(P.raw.asOf).replace(/ /g, '\u00a0') + '</i>' : '') + '</span><ul class="hd-crows">' + rows + '</ul>';
    // a total of 0 only because nothing has a price is no total (board 5 Dec)
    if (!known && !total && P !== null) out += '<div class="hd-ctot"><span>Total</span><b>—</b></div><p class="hd-none">' + (P ? 'None of these are on the auction house right now.' : 'Today\'s prices can\'t be reached right now.') + '</p>';
    else out += '<div class="hd-ctot"><span>' + (known || P === null ? 'Total' : 'Total, without the unpriced') + '</span><b>' + (P === null ? '<span class="ws-load">…</span>' : coin(total)) + '</b></div>';
    var n = (r.it && r.it[4]) || 1, ven = r.isell ? r.isell * n : 0, at = r.it && P && !r.ibop ? sellAt(P, r.it[0]) : null, sell = at && at.c, back = sell ? Math.floor(sell * n * 0.95) : 0;
    var made = n > 1 ? ' (' + n + ' made)' : '';
    // (nobody makes it to sell: no vendor price and no loss, designer 24 Dec)
    if (r.ibop) return out + '<p class="hd-none">Binds when picked up, so you make it for yourself.</p></div>';
    if (r.it && P && !sell) out += '<p class="hd-none">' + esc(r.it[1]) + ' isn\'t listed on the auction house right now.</p>';
    if (back) out += '<div class="hd-ctot"><span>Auction house' + made + ' <i title="The auction house keeps 5% of the sale">after the 5% cut</i></span><b>' + coin(back) + '</b></div>' +
      (sell < at.now ? '<p class="hd-none">Counted at ' + (at.w < at.us ? 'what people pay' : 'its usual price') + ', ' + (at.w < at.us ? '<span title="' + esc(wsWorthSay(at.us, at.w)) + '">' + coin(sell) + '</span>' : coin(sell)) + ' each. Listed at ' + coin(at.now) + ' now.</p>' : '');
    if (ven) out += '<div class="hd-ctot"><span>A vendor pays' + made + '</span><b>' + coin(ven) + '</b></div>';
    var best = Math.max(back, ven);   // sell where it pays more
    if (best && known && P !== null) {
      var pr = best - total, may = pr > 0 && back >= ven && sure(P, r.it[0]) === false;   // hardly any sales known: said, never praised in green
      out += '<div class="hd-profit ' + (may ? 'may' : pr >= 0 ? 'up' : 'dn') + '"><span>' + (pr >= 0 ? 'Profit' : 'Loss') + ' per craft <i>' + (back >= ven ? 'on the auction house' : 'at a vendor') + '</i></span><b>' + coin(Math.abs(pr)) + '</b></div>' +
        (may ? '<p class="hd-none hd-may">It may not sell: hardly any sales recorded lately.</p>' : '');
    }
    return out + '</div>';
  }
  // where the recipe item itself comes from (its own page's data, scripts/recipe_source.py `from_item`)
  function wdLv(w) { return (w[2] > w[1] + 1 ? 'mostly level ' : 'level ') + (w[1] === w[2] ? w[1] : w[1] + '–' + w[2]); }   // (the levels of nine in ten of them: world_drops.py near())
  function worldDrop(s) { return '<b>World drop</b>: any of ' + nf(s.wd[0]) + ' monsters, ' + wdLv(s.wd).replace(/\d+–\d+/, '<span style="white-space:nowrap">$&</span>') + (s.ow ? ', and ' + nf(s.ow) + ' kinds of chest' : '') + ', with a small chance each.'; }
  function noSource(h) { return !(h.v || h.d || h.dn || h.b || h.q || h.o || h.ct || h.c || h.rep); }
  function craftedRow(r) { return pic(r[2]) + '<a class="hd-rl" href="' + rurl(r[0], r[4]) + '">' + dash(r[1]) + '</a><span class="hd-rt">' + esc(PROF[r[2]] || '') + ' ' + about(r[3], r[5], 0) + '</span><span class="hd-mk" data-rc="' + r[0] + '"></span>'; }
  function learnPanel(r) {
    var h = r.how || {}, out = [];
    if (h.t === 'start') {
      out.push(box('Comes with the profession', '', '<div class="hd-train"><img class="hd-pi" src="/assets/ui/trainer.png" alt=""><span>You know it as soon as you learn Apprentice ' + esc(PROF[r.p] || '') + ' from any trainer.</span></div><p class="hd-foot" title="The game\'s own profession data (SkillLineAbility) marks it as learned with the profession">From the game\'s own files</p>', '', 'hd-wide'));
      return out;
    }
    var CLS = '<p class="hd-foot" title="From Classic 1.12 data (CMaNGOS): not yet checked on Forever">Classic data</p>';
    if (h.t === 'quest') {
      out.push(box('Quest reward', '', rowsOf(h.q, function (q) { return fdot(q[4]) + (q[2] ? qlink(q) : esc(q[1])) + '<span class="hd-rt">level ' + (q[3] > 0 ? q[3] : 'any') + '</span>'; }), CLS, 'hd-wide'));
      return out;
    }
    if (h.t === 'npc') {
      out.push(box('Taught when you talk to', '', rowsOf(h.n, function (n) { return npcName(n) + '<span class="hd-rt">' + esc(n[4] || '') + '</span>'; }),
        '<p class="hd-foot" title="From Classic 1.12 data (CMaNGOS): not yet checked on Forever">' + (h.need ? 'First: ' + needText(h.need, 1) + '. ' : '') + 'Classic data</p>', 'hd-talk'));
      return out;
    }
    if (h.t === 'trainer') {
      out.push(box('From a trainer', '', '<div class="hd-train"><img class="hd-pi" src="/assets/ui/trainer.png" alt=""><span>' + anyTrainer(r) + (h.rq ? ', from skill\u00a0' + h.rq : r.le ? ', skill\u00a0' + about(r.l, 1, 1) : r.l > 1 ? ', from skill\u00a0' + r.l : '') + '</span>' +
        (h.cost != null ? (h.cf ? '<b title="Trainer price on Forever (What\'s Training addon data)">' + coin(h.cost, 1) + '</b>' : '<b title="Trainer price from Classic 1.12 data: on Forever it may differ">' + coin(h.cost, 1) + '<i class="hd-clw">Classic price</i></b>') : '') + '</div><p class="hd-foot"><a href="/profession-leveling/#' + r.p + '">Trainers and ranks on Profession leveling</a></p>', '', 'hd-wide'));
      return out;
    }
    if (h.it) {
      out.push(box(h.bop ? 'From this recipe item (binds when picked up)' : 'From this recipe item', '', '<div class="hd-teach">' + ilink(h.it) + '<span id="hdPat" class="hd-rt"></span></div>' + (h.rep ? '<p class="hd-foot">Needs ' + esc(h.rep) + ' reputation</p>' : '') +
        (h.wd ? '<p class="hd-foot hd-wd">' + worldDrop(h) + (h.wd[3] ? ' Which monsters: Classic data, on Forever it may differ.' : '') + '</p>' : '') +
        (noSource(h) ? '<p class="hd-foot">We don\'t know where the recipe item comes from yet.</p>' : ''), '', 'hd-wide'));
      if (h.c) out.push(box('The recipe item is crafted', '', rowsOf(h.c, craftedRow)));
      if (h.v) out.push(soldBy(h.v, h.vn, hub(h.cu), h.buy ? costs(h.buy) : h.cu ? takes(h.cu) : ''));
      var hb = bosses(h.b, h.d, h.o), hd = hb.left, hn = (h.dn || 0) - (h.d || []).length + hd.length;
      if (hb.l.length) out.push(bossBox(hb.l));
      if (hd.length) out.push(box(h.wd ? 'Drops' : 'Dropped by', !h.wd && hn > 1 ? hn : '', rowsOf(hd, function (r) { return npcName(r) + lvl(r[2], r[3]) + at(r[4], r[0]) + (r[7] != null ? pct(r[7], r[8] !== 2) : ''); }), h.wd ? '' : shown(hd, hn), 'hd-drop'));
      if (h.q) out.push(box('Quest reward', '', rowsOf(h.q, function (r) { return fdot(r[5]) + qlink(r) + '<span class="hd-rt">level ' + (r[3] > 0 ? r[3] : 'any') + '</span>'; })));
      if (h.o) out.push(box('Found in', '', rowsOf(h.o, function (r) { return '<span class="hd-np0">' + esc(r[1]) + '</span>' + at(r[2]) + chance(h.o, r, 3); })));
      if (h.ct) out.push(box('Comes in', '', rowsOf(h.ct, function (r) { return ilink(r) + pct(r[4], 1); })));
    } else out.push(box('How to learn', '', '<p class="hq-q">We don\'t know where this recipe comes from yet.</p>', '', 'hd-wide'));
    return out;
  }
  // one line under the title: how you learn it (wowf.io shows "Learned from" up top, 5 Dec board)
  // what an NPC asks before teaching a recipe (Classic gossip conditions): quests first, then skills and specialisations
  function needText(nd, links) {
    var q = nd.filter(function (k) { return k[0] === 'q'; }).map(function (k) { return 'the quest ' + (links && k[3] ? qlink([k[2], k[1], k[3]]) : esc(k[1])); });
    return q.concat(nd.filter(function (k) { return k[0] !== 'q'; }).map(function (k) { return esc(k[1]); })).join(', ');
  }
  function learnLine(r) {
    var h = r.how || {}, txt = '', tag = '';
    var zones = function (l) { var o = []; (l || []).forEach(function (x) { var z = zoneOf(x[4], x[0]); if (z && o.indexOf(z) < 0) o.push(z); }); return o; };
    var and = function (a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || ''; };
    if (h.t === 'start') txt = 'Comes with Apprentice ' + esc(PROF[r.p] || '');
    else if (h.t === 'quest') txt = 'Reward from the quest ' + esc(h.q[0][1]);
    else if (h.t === 'npc') txt = 'Talk to ' + esc(h.n[0][1]) + (h.n[0][4] ? ' in ' + esc(h.n[0][4]) : '') + (h.need ? ' after ' + needText(h.need) : '');
    else if (h.t === 'trainer') txt = anyTrainer(r) + (h.cost != null ? ', ' + coin(h.cost, 1) + (h.cf ? '' : ' <i class="hd-clw">Classic price</i>') : '');
    else if (h.it) {
      var bits = [];
      if (h.v) { var vz = zones(h.v); bits.push(h.v.length === 1 ? 'sold by ' + esc(h.v[0][1]) + (vz[0] ? ' in ' + esc(vz[0]) : '') + (h.buy ? ', ' + coin(h.buy, 1) : '') : 'sold by ' + (h.vn || h.v.length) + ' vendors' + (vz.length ? ' in ' + esc(and(vz.slice(0, 3))) + (vz.length > 3 ? ' and more' : '') : '') + (h.cu && h.cu[0] ? ' for ' + h.cu[0] + '\u00a0' + esc(h.cu[2]) : '')); }
      if (h.wd) bits.push('drops from any of ' + nf(h.wd[0]) + ' monsters, ' + wdLv(h.wd));
      else if (h.d) { var dz = zones(h.d), dn = h.dn || h.d.length; bits.push('drops from ' + (dn === 1 ? esc(h.d[0][1]) : dn + ' monsters') + (dz.length ? ' in ' + (dz.length > 2 ? esc(dz.slice(0, 2).join(', ')) + ' and more' : esc(and(dz))) : '')); }
      if (h.b && (h.wd || !h.d)) bits.push('drops from a boss in ' + esc(h.b[0][0]));   // one drop clause is enough for the short line
      if (h.q) bits.push('is a quest reward');
      if (h.o) bits.push('is found in ' + esc(h.o[0][1]));
      if (h.ct && !bits.length) bits.push('comes in ' + esc(h.ct[0][1]));
      if (h.c) bits.push('is made with ' + esc(PROF[h.c[0][2]] || '') + ' ' + h.c[0][3]);
      txt = bits.length ? 'Recipe ' + bits.join(', or ') : h.rep ? 'Recipe item, needs ' + esc(h.rep) : 'Recipe item, we don\'t know where it comes from yet';
      tag = h.bop ? '<span class="hd-trd bop" title="The recipe item binds when picked up: you have to get it yourself">Binds when picked up</span>' : '<span class="hd-trd" title="You can buy and sell the recipe item on the auction house">Tradeable</span>';
    }
    return txt ? '<div class="hd-learn"><span class="hd-k">Learn it</span><a href="#hd-learn" class="hd-lgo">' + txt + '</a>&#8194;' + tag + '</div>' : '';
  }
  function npcSpot(h) {   // the first seller or dropper with a map spot: its card goes on the page
    var l = [].concat(h.v || [], h.d || []).filter(function (x) { return x[6]; });
    return l.length ? l[0] : null;
  }
  // a recipe each side has a version of its own of, and what it makes (game files, SkillLineAbility RaceMasks: the only two of 2,181 kept to one side)
  var SIDE = { 1229504: 'Horde', 279972: 'Horde', 1263425: 'Alliance', 279973: 'Alliance' };
  function recipePage(r) {
    var meta = [pic(r.p) + esc(PROF[r.p] || ''), SIDE[r.id] ? SIDE[r.id] + ' only' : '', r.cat ? esc(r.cat) : '', r.lc ? '<span title="From Forever\'s game files (the pattern asks for ' + r.l + '). Classic needed ' + r.lc + '.">Skill\u00a0' + r.l + ' <i class="hd-lc">(Classic\u00a0' + r.lc + ')</i></span>' : 'Skill\u00a0' + about(r.l, r.le, (r.how || {}).t === 'trainer'), r.new ? '<span class="hd-new" title="Added on Forever">New in Forever</span>' : ''].filter(Boolean).join(' <i>·</i> ');
    var made = r.it ? r.it : null, q = made ? made[2] : 1;
    var tt = made ? tooltip({ n: made[1], q: made[2], tt: r.tt || [], sell: r.isell || 0, by: r.by }) + byLevel(r) : '<div class="hd-tt"><b class="hd-tn q1t">' + esc(r.n) + '</b>' + (r.txt ? '<div class="hd-tl g">' + esc(r.txt) + '</div>' : '') + '</div>';
    var ART = { alchemy: 1, blacksmithing: 1, cooking: 1, enchanting: 1, engineering: 1, fishing: 1, herbalism: 1, leatherworking: 1, mining: 1, skinning: 1, tailoring: 1 };
    var h = '<div class="hq hd hd-rec"' + (ART[r.p] ? ' style="--art:url(/assets/prof-art/' + r.p + '.webp)"' : '') + '>' +
      '<div class="hq-crumb"><a class="hq-cr" href="/recipe/">Recipes</a> / <a class="hq-cr" href="/recipe/?p=' + r.p + '">' + esc(PROF[r.p] || '') + '</a>' + (r.cat ? ' / <a class="hq-cr" href="/recipe/?p=' + r.p + '&amp;cat=' + encodeURIComponent(r.cat) + '">' + esc(r.cat) + '</a>' : '') + '</div>' +
      '<header class="ws-ph hq-head hq-one"><span class="hd-sq q' + q + '">' + ic(made ? made[3] : r.ic, 'hd-cimg') + '</span><div><h1>' + title(r.n) + '</h1>' +
      '<p class="hq-meta ws-pl">' + meta + '</p></div><span class="hq-acts">' + shareBtn(location.origin + rurl(r.id, r.sl)) + findBox() + '</span></header>' + learnLine(r) +
      '<div class="hd-top"><div class="hd-tcol">' + (made ? '<div class="hd-makes"><span class="hd-k">Makes' + (made[4] > 1 ? ' ' + made[4] : '') + '</span>' + ilink(made) + '</div>' : '') + tt +
      '<div class="hd-skill"><span class="hd-k">Skill</span>' + skillBar(r, null) + '<p id="hdSkill"></p></div><div id="hdKnown"></div></div>' +
      '<div class="hd-side"><div id="hdCost">' + costPanel(r, null) + '</div>' + (r.tools ? '<div class="hd-fact"><img src="/assets/icons/inv_misc_gear_01.webp" alt=""><span>Needs ' + esc(r.tools.join(', ')) + '</span></div>' : '') + cdFact(r) + (r.p === 'enchanting' && / - /.test(r.n) ? '<div class="hd-fact" id="hdWorn" hidden></div>' : '') + '</div></div>' +
      '<div class="hq-rule"></div><h2 class="hd-h2" id="hd-learn">How to learn it</h2><div class="hd-grid">' + learnPanel(r).join('') + '</div>' +
      '<p class="hq-srcs"><a href="/about/" title="Recipes: Profession leveling data (Forever), the game\'s own files and Blizzard\'s Forever recipe data. Trainer prices and drop chances marked C: Classic 1.12 data (CMaNGOS), Forever may differ. Prices: Blizzard\'s hourly auction data.">Sources</a> · <button type="button" data-ws-feedback>Something wrong?</button></p></div>';
    root.innerHTML = h;
    // an enchant: how many players wear it, and who most of them are (the Enchants page's count)
    var hw = document.getElementById('hdWorn');
    if (hw && window.wsWorn) wsWorn().then(function (j) { if (!j) return; var t = j.share(r.n, wsMySide()), c = t.cls.slice(0, 2).filter(function (x, i) { return !i || x[1] > t.pct / 5; });
      hw.innerHTML = '<img src="/assets/icons/' + (c.length ? 'classicon_' + c[0][0].toLowerCase() : 'inv_enchant_duststrange') + '.webp" alt="">' + '<span title="' + (t.pct ? 'From ' : 'None of ') + nf(j.n) + ' players in guilds, last ' + j.days + ' days"><b>' + (!t.pct ? 0 : t.pct < .5 ? 'Under 1' : Math.round(t.pct)) + ' of 100</b> players wear it' + (c.length ? (c.reduce(function (a, x) { return a + x[1]; }, 0) > t.pct / 2 ? ', most are ' : ', most often ') + c.map(function (x) { return x[0] + 's'; }).join(' and ') : '') + '</span>'; hw.hidden = false; });
    // the seller's or dropper's card on the page, beside its list: the first row with a map spot to start, any row switches it
    var lst = root.querySelector('.hd-grid .hd-vend') || root.querySelector('.hd-grid .hd-drop') || root.querySelector('.hd-grid .hd-talk');
    if (lst && window.wsNpcInline) {
      // only rows whose NPC has a map spot can be picked; the rest say so quietly (board 5 Dec)
      var rows = [].slice.call(lst.querySelectorAll('li')).filter(function (li) { return li.querySelector('.hd-np'); });
      [].forEach.call(lst.querySelectorAll('li .hd-np0'), function (n) { if (!n.parentNode.querySelector('.hd-nospot')) n.insertAdjacentHTML('afterend', '<span class="hd-nospot">no spot known</span>'); });
      var first = rows[0];
      if (first) {
        var pair = document.createElement('div'); pair.className = 'hd-pair'; lst.parentNode.insertBefore(pair, lst); pair.appendChild(lst);
        var mb = document.createElement('section'); mb.className = 'hd-box hd-mapbox'; mb.innerHTML = '<h3></h3><div class="hd-inmap"></div>'; pair.appendChild(mb);
        var pick = function (li) {
          rows.forEach(function (x) { x.classList.toggle('on', x === li); x.setAttribute('aria-current', x === li ? 'true' : 'false'); });
          var n = li.querySelector('.hd-np'), key = n.getAttribute('data-npc') || n.textContent.trim(), m = mb.querySelector('.hd-inmap');
          mb.querySelector('h3').textContent = 'Where to find ' + n.textContent.trim();
          var fresh = m.cloneNode(false); m.parentNode.replaceChild(fresh, m); wsNpcInline(fresh, key, n.textContent.trim());
        };
        rows.forEach(function (li) { li.classList.add('hd-pk'); li.tabIndex = 0; li.addEventListener('click', function (e) { if (!e.target.closest('a')) pick(li); });
          li.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(li); } }); });
        pick(first);
      }
    }
    document.title = r.n + ' · ' + (PROF[r.p] || '') + ' recipe · WoW Forever · jjWoW';
    wireFind(); wireMore();
    var RXN = recipeIdx();
    pricesFirst(r.it && !r.ibop ? [r.it[0]] : null, function (P) { RXN.then(function (RX) {
      var hc = document.getElementById('hdCost'); if (!hc) return; hc.innerHTML = costPanel(r, P, RX);
      var pp = document.getElementById('hdPat');
      if (pp && r.how && r.how.it && !r.how.bop) { var v = nowPrice(P, r.how.it[0]); pp.innerHTML = v ? '<span class="hd-ahl">on the auction house</span><span class="hd-ahs" title="On the auction house">AH</span> ' + coin(v) : ''; }
    }); });
    var you = function () {
      if (!GAME) return;
      var pr = GAME.recipes[PROF[r.p]] || GAME.recipes[PROF[r.p] === 'Mining' ? 'Smelting' : ''] || null, s = GAME.skills[PROF[r.p]];
      if (s == null && pr) s = pr.rank;
      var k = document.getElementById('hdKnown'), sk = document.getElementById('hdSkill');
      if (s != null) { document.querySelector('.hd-skill').innerHTML = '<span class="hd-k">Skill</span>' + skillBar(r, s) + '<p id="hdSkill">' + skillWord(r, s) + '</p>'; }
      var known = pr && pr.known && (pr.known[r.id] || Object.keys(pr.known).some(function (kk) { return pr.known[kk] === r.n; }));
      if (k) k.innerHTML = known ? '<p class="hd-have">' + TICK + 'You know this recipe' + (GAME.name ? ' <i>(' + esc(GAME.name) + ')</i>' : '') + '</p>' : pr ? '<p class="hd-have no">You don\'t know it yet</p>' : '';
    };
    game(you); addEventListener('ws-files', function () { game(you); });
  }

  // ------------------------------------------------------------------ lists: /item/ and /recipe/
  function seg(name, val, opts) {
    return '<span class="hq-seg" role="group" aria-label="' + name + '">' + opts.map(function (o) {
      return '<button type="button" data-' + name + '="' + o[0] + '" class="' + (String(val) === String(o[0]) ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</span>';
  }
  var ICATS = [[2, 'Weapons', 'inv_sword_04'], [4, 'Armor', 'inv_chest_chain_05'], [0, 'Consumables', 'inv_potion_51'], [7, 'Trade goods', 'inv_fabric_linen_01'],
    [1, 'Bags', 'inv_misc_bag_08'], [9, 'Recipes', 'inv_scroll_03'], [12, 'Quest items', 'inv_misc_note_01'], [15, 'Other', 'inv_misc_gift_05']];
  // long dungeon names get a short form in pickers ("Scarlet Monastery: Library" -> "SM: Library"); the full name is the value
  function dgShort(n) { var m = /^([^:]+): (.+)$/.exec(n); return m && n.length > 20 ? m[1].split(/\s+/).map(function (w) { return w[0]; }).join('').toUpperCase() + ': ' + m[2] : n; }
  // stat filter (5 Dec, after wowf.io's item database): same order as scripts/db_pages.py STATBITS
  var STATF = ['Stamina', 'Intellect', 'Spirit', 'Strength', 'Agility', 'Spell Power', 'Healing', 'Crit', 'Hit', 'Attack Power', 'Mana per 5', 'Defense', 'Resistance'];
  var ISRC = [[1, 'Drops'], [2, 'Quests'], [4, 'Crafted'], [8, 'Vendors'], [32, 'Dungeon bosses']];
  var RHOW = [[1, 'Trainer'], [2, 'Vendor'], [4, 'Drop'], [8, 'Quest']];
  // 16 Dec (Jun: "too flat, hard to tell apart at a glance"): each way to learn has its own game icon and colour
  // (the icon alone on phones), and the Skill cell shows the recipe's colours the way the trainer does:
  // orange from the skill you learn it at, then yellow, green and grey. With your game file, the colour it is for you now
  // stays lit and the others fade (red: your skill is too low to learn it).
  var RHIC = { 1: 'trainer', 2: 'vendor', 4: 'skull', 8: 'quest' };
  function hwIc(h) { return '<i class="wf-i wf-i-' + RHIC[h] + '"></i>'; }
  var DKC = ['ora', 'yel', 'grn', 'gry'], DKW = ['always', 'usually', 'sometimes', 'never'];
  // the Skill cell: the skill you learn it at, then a small bar of its colours (Jun 16 Dec: four bare numbers read as noise);
  // the exact numbers are on hover, and the line above the list says what the colours mean
  function skCell(x, mine) {
    var b = x.dc, pts = [x.sk], cut = x.sk;
    if (!b || b.length < 3 || Math.max(b[0], b[1], b[2]) <= x.sk) return '<td class="num">' + about(x.sk, x.le, x.hb & 1) + '</td>';   // no colour data
    b.forEach(function (n) { cut = Math.max(cut, n); pts.push(cut); });
    var seg = [];   // [from, colour index, to or 0]
    pts.forEach(function (n, i) { if (i === 3 || n < pts[i + 1]) seg.push([n, i, i < 3 ? pts[i + 1] - 1 : 0]); });
    var S = pts[3] - x.sk, G = Math.max(4, Math.round(S * 0.22)), at = -2;
    if (mine > 0) { at = mine < x.sk ? -1 : 0; seg.forEach(function (g, k) { if (mine >= g[0]) at = k; }); }
    var tip = (x.le ? 'The game doesn\'t list the skill to learn it. By ' + x.sk + ' you can' : 'Learn at ' + x.sk) + ' · ' + seg.map(function (g) {
      return ['orange', 'yellow', 'green', 'gray'][g[1]] + ' ' + (g[2] ? (g[0] === g[2] ? g[0] : g[0] + '–' + g[2]) : g[0] + '+') + ': ' + DKW[g[1]];
    }).join(', ') + (at === -2 ? '' : ' · you: ' + mine + (at < 0 ? ', too low to learn' : ''));
    var bar = seg.map(function (g) { return '<i class="b' + g[1] + '" style="flex-grow:' + (g[2] ? g[2] + 1 - g[0] : G) + '"></i>'; }).join('');
    if (at >= 0) bar += '<em style="left:' + (100 * Math.min(mine - x.sk + 0.5, S + G - 0.5) / (S + G)).toFixed(1) + '%"></em>';
    return '<td class="num sk"><span class="dk" title="' + tip + '"><span class="dkn' + (at === -2 ? '' : ' qc-' + (at < 0 ? 'red' : DKC[seg[at][1]])) + '">' + (x.le ? 'about ' : '') + x.sk + '</span><span class="dkb">' + bar + '</span></span></td>';
  }
  function dkKey(you) {
    return '<span class="dkey" title="The Skill bar: how likely each craft is to raise your skill, as the trainer colors it. ' + (matchMedia('(hover: none)').matches ? 'Tap' : 'Point at') + ' a bar for its numbers.">Skill-up chance per craft: ' +
      DKC.map(function (c, i) { return '<span><i class="b' + i + '"></i>' + DKW[i] + '</span>'; }).join('') + (you ? '<span><em></em>your skill</span>' : '') + '</span>';
  }
  var SLOTN = { 1: 'Head', 2: 'Neck', 3: 'Shoulder', 16: 'Back', 5: 'Chest', 9: 'Wrist', 10: 'Hands', 6: 'Waist', 7: 'Legs', 8: 'Feet', 11: 'Finger', 12: 'Trinket',
    13: 'One-Hand', 17: 'Two-Hand', 21: 'Main Hand', 22: 'Off Hand', 14: 'Shield', 23: 'Held In Off-hand', 15: 'Ranged', 25: 'Thrown', 26: 'Ranged', 28: 'Relic' };
  // page jumps (site speed, 6 Dec): the filters and list stay hidden behind one "Loading…" line until the data is in, then show at once
  function loaded() { var w = document.querySelector('.hq-loading'); if (w) w.classList.remove('hq-loading'); }
  // about how many sell a day on one auction house (site.js wsTsm: TradeSkillMaster's average, or our own count when it is lower)
  function soldTxt(v) { return v == null ? '' : v >= 10 ? nf(Math.round(v)) : v >= 1 ? String(Math.round(v)) : '<span class="hd-nop" title="Less than one a day">< 1</span>'.replace('>< 1<', '>&lt; 1<'); }
  function listPage() {
    var isI = KIND === 'item';
    if (isI && new URLSearchParams(location.search).get('v') === 'best') return bestPage();
    var my = ++VIEW;
    root.innerHTML = '<div class="hq hq-findpage hd hd-list hq-loading"><header class="ws-ph"><span class="ws-crest" aria-hidden="true">' + (isI ? ic('inv_misc_bag_10', 'hd-cimg') : ic('inv_scroll_03', 'hd-cimg')) + '</span><div><h1>' + (isI ? 'Items' : 'Recipes') + '</h1>' +
      '<div class="ws-pl">' + (isI ? 'Every item on Forever: where to get it, what it\'s for, today\'s price' : 'Every recipe on Forever: cost to craft and profit at today\'s prices, how to learn it') + '</div></div></header>' +
      (isI ? '' : '<div class="hd-pbar" id="hdPbar"></div>') + '<div class="hq-flt" id="hqFlt"></div><div class="hq-tbl" id="hqList"></div><p class="hq-q hq-wait">Loading…</p></div>';
    var P = new URLSearchParams(location.search), shown = 100, PRI = null, stOpen = false, HIST, SLOW = false, LATE = null;   // HIST: Items' sold a day (undefined = on its way, null = not to be had); SLOW: the list stands without it, by item level; LATE: it came while that list was being read
    var F = isI ? { q: P.get('q') || '', c: P.has('c') ? +P.get('c') : null, qa: +P.get('qa') || 0, sb: +P.get('sb') || 0, lo: +P.get('lo') || 0, hi: +P.get('hi') || 0, ns: +P.get('ns') || 0, inv: +P.get('inv') || 0, st: +P.get('st') || 0, dg: P.get('dg') || '', s: P.get('s') || '', d: P.get('d') === '1' ? 1 : -1 }
                : { q: P.get('q') || '', p: P.get('p') || '', hb: +P.get('hb') || 0, cat: P.get('cat') || '', lo: +P.get('lo') || 0, hi: +P.get('hi') || 0, kn: P.get('kn') || '', s: P.get('s') || 'sk', d: P.get('d') === '1' ? -1 : 1 };
    var DEF = isI ? { s: '', d: -1 } : { s: 'sk', d: 1 };
    function save() {
      var o = new URLSearchParams();
      Object.keys(F).forEach(function (k) { var v = F[k]; if (k === 'd') { if (v !== DEF.d) o.set('d', '1'); return; } if (k === 's') { if (v !== DEF.s) o.set('s', v); return; } if (v !== '' && v !== 0 && v != null && v !== false) o.set(k, v); });
      var u = location.pathname + (o.toString() ? '?' + o : ''); if (u !== location.pathname + location.search) history.replaceState(null, '', u);
    }
    function pbar() {
      if (isI) return;
      var counts = {}; INDEX.forEach(function (x) { counts[x.p] = (counts[x.p] || 0) + 1; });
      document.getElementById('hdPbar').innerHTML = '<button type="button" class="hd-pb all' + (!F.p ? ' on' : '') + '" data-p="" title="Every profession"><span>All</span></button>' + PORDER.filter(function (p) { return counts[p]; }).map(function (p) {
        return '<button type="button" class="hd-pb' + (F.p === p ? ' on' : '') + '" data-p="' + p + '" aria-pressed="' + (F.p === p) + '"><img src="/assets/ui/p-' + p + '.webp" alt=""><span class="hd-pbn">' + PROF[p] + ' <i>' + counts[p] + '</i></span></button>';
      }).join('');
    }
    function controls() {
      var h = (isI ? '<div class="hq-frow">' + seg('v', '', [['', 'All items'], ['best', 'Best gear by level']]).replace('class="hq-seg"', 'class="hq-seg hq-view"') + '</div>' : '') + '<div class="hq-frow">' + findBox(isI ? 'Find an item by name' : 'Find a recipe by name').replace('class="hq-find"', 'class="hq-find hd-lf"');
      h += '<button type="button" class="ws-fb" aria-expanded="false" data-none="'+ (isI ? 'every kind, any level' : 'any skill, every source') + '"><b>Filters</b><span></span></button>';
      if (isI) {
        h += '<span class="hq-lvr"><span>Needs level</span><input type="number" min="1" max="60" inputmode="numeric" data-lo data-say="level {v} up" value="' + (F.lo || '') + '" placeholder="1" aria-label="Lowest level"><i>to</i><input type="number" min="1" max="60" inputmode="numeric" data-hi data-say="up to {v}" value="' + (F.hi || '') + '" placeholder="60" aria-label="Highest level"></span>' +
          (F.c === 2 || F.c === 4 ? '<label class="hq-sel"><span>Slot</span><select data-inv data-say><option value="0">Any</option>' + Object.keys(SLOTN).filter(function (k) { return F.c === 2 ? [13, 17, 21, 22, 15, 25].indexOf(+k) >= 0 : [13, 17, 21, 15, 25, 26].indexOf(+k) < 0; }).map(function (k) { return '<option value="' + k + '"' + (+k === F.inv ? ' selected' : '') + '>' + SLOTN[k] + '</option>'; }).join('') + '</select></label>' : '') +
          '<label class="hq-sel"><span>Dungeon or raid</span><select data-dg data-say><option value="">Any</option>' + INDEX.dg.map(function (n) { return '<option value="' + esc(n) + '"' + (n === F.dg ? ' selected' : '') + ' title="' + esc(n) + '">' + esc(dgShort(n)) + '</option>'; }).join('') + '</select></label>' +
          '<button type="button" class="hd-stf' + (F.st ? ' has' : '') + (stOpen ? ' open' : '') + '" data-stt data-say="{v}" aria-expanded="' + stOpen + '" aria-controls="hdStRow">' + (F.st ? 'Has ' + STATF.filter(function (n, i) { return F.st & (1 << i); }).join(', ') : 'Stats') + '</button>' +
          '</div>' + (stOpen ? '<div class="hq-frow hd-strow" id="hdStRow" role="group" aria-label="Has every stat picked"><span class="hd-srcl">Has every stat picked</span>' +
            STATF.map(function (n, i) { return '<button type="button" class="hq-chip' + (F.st & (1 << i) ? ' on' : '') + '" data-st="' + (1 << i) + '" aria-pressed="' + !!(F.st & (1 << i)) + '">' + n + '</button>'; }).join('') + '<button type="button" class="hq-reset" data-stt>Done</button></div>' : '') +
          '<div class="hq-frow">';
        h += '<span class="hd-cats" data-say>' + '<button type="button" class="hq-chip' + (F.c == null ? ' on' : '') + '" data-c="">All</button>' + ICATS.map(function (c) { return '<button type="button" class="hq-chip' + (F.c === c[0] ? ' on' : '') + '" data-c="' + c[0] + '">' + ic(c[2], 'hd-ic xs') + c[1] + '</button>'; }).join('') + '</span></div>';
        h += '<div class="hq-frow"><span class="hd-quals" data-say data-say-first>' + [0, 1, 2, 3, 4, 5].map(function (q) { return '<button type="button" class="hq-chip hd-qc q' + q + 't' + (F.qa & (1 << q) ? ' on' : '') + '" data-qa="' + (1 << q) + '" title="' + QN[q] + '">' + QN[q] + '</button>'; }).join('') + '</span>' +
          '<span class="hd-srcl hd-from">From</span>' + ISRC.map(function (s) { return '<button type="button" class="hq-chip' + (F.sb & s[0] ? ' on' : '') + '" data-say data-sb="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '<button type="button" class="hq-reset" data-reset hidden>Reset</button></div>';
      } else {
        var cats = {}; INDEX.forEach(function (x) { if (!F.p || x.p === F.p) cats[x.cat] = 1; });
        h += '<span class="hq-lvr"><span>Skill</span><input type="number" min="1" max="300" inputmode="numeric" data-lo data-say="skill {v} up" value="' + (F.lo || '') + '" placeholder="1" aria-label="Lowest skill"><i>to</i><input type="number" min="1" max="300" inputmode="numeric" data-hi data-say="up to {v}" value="' + (F.hi || '') + '" placeholder="300" aria-label="Highest skill"></span>' +
          '<label class="hq-sel"><span>Kind</span><select data-cat data-say><option value="">Any</option>' + Object.keys(cats).filter(Boolean).sort().map(function (c) { return '<option' + (c === F.cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label></div>' +
          '<div class="hq-frow"><span class="hd-srcl">Learn from</span>' + RHOW.map(function (s) { return '<button type="button" class="hq-chip' + (F.hb & s[0] ? ' on' : '') + '" data-say data-hb="' + s[0] + '">' + hwIc(s[0]) + s[1] + '</button>'; }).join('') +
          (GAME ? seg('kn', F.kn, [['', 'All'], ['y', 'Known'], ['n', 'Not known']]) : '') + '<button type="button" class="hq-reset" data-reset hidden>Reset</button></div>';
      }
      document.getElementById('hqFlt').innerHTML = h;
      var inp = document.querySelector('#hqFlt .hq-find input'); inp.parentNode.querySelector('.hq-res').remove(); inp.value = F.q;
      inp.addEventListener('input', function () { F.q = inp.value; shown = 100; draw(); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var a = document.querySelector('#hqList tbody a'); if (a) a.click(); } });
    }
    var flt = document.getElementById('hqFlt');
    flt.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.v != null) { if (b.dataset.v === 'best') { history.replaceState(null, '', '/item/?v=best'); bestPage(); } return; }
      if (b.dataset.c != null) F.c = b.dataset.c === '' ? null : +b.dataset.c, F.inv = 0;
      else if (b.dataset.qa) F.qa ^= +b.dataset.qa;
      else if (b.dataset.sb) F.sb ^= +b.dataset.sb;
      else if (b.hasAttribute('data-stt')) { stOpen = !stOpen; controls(); var f0 = document.querySelector(stOpen ? '#hdStRow [data-st]' : '#hqFlt .hd-stf'); if (f0) f0.focus(); return; }
      else if (b.dataset.st) { F.st ^= +b.dataset.st; shown = 100; controls(); var d0 = document.querySelector('#hqFlt [data-st="' + b.dataset.st + '"]'); if (d0) d0.focus(); draw(); return; }
      else if (b.dataset.hb) F.hb ^= +b.dataset.hb;
      else if (b.dataset.kn != null) F.kn = b.dataset.kn;
      else if (b.hasAttribute('data-reset')) { Object.keys(F).forEach(function (k) { if (k !== 's' && k !== 'd' && k !== 'p') F[k] = k === 'c' ? null : typeof F[k] === 'number' ? 0 : ''; }); }
      else return;
      shown = 100; controls(); draw();
    });
    flt.addEventListener('change', function (e) {
      var t = e.target;
      if (t.hasAttribute('data-inv')) F.inv = +t.value;
      else if (t.hasAttribute('data-dg')) F.dg = t.value;
      else if (t.hasAttribute('data-cat')) F.cat = t.value;
      else if (t.hasAttribute('data-lo') || t.hasAttribute('data-hi')) { var v = t.value ? cl(Math.round(+t.value), 1, isI ? 60 : 300) : 0; F[t.hasAttribute('data-lo') ? 'lo' : 'hi'] = v; t.value = v || ''; }
      else return;
      shown = 100; draw();
    });
    if (!isI) document.getElementById('hdPbar').addEventListener('click', function (e) {
      var b = e.target.closest('[data-p]'); if (!b) return; F.p = b.dataset.p; F.cat = ''; shown = 100; pbar(); controls(); draw();
    });
    function rcost(x) { return recipeCost(x, PRI, INDEX.rx); }   // [cost, profit] at today's prices, cheapest way to each reagent
    var rcClose = isI ? function () {} : rcard(function () { return PRI; });   // the ingredients card (below)
    function known(x) { var pr = GAME && GAME.recipes[PROF[x.p]]; return !!(pr && pr.known && (pr.known[x.id] || pr.known[String(x.id)])); }
    // an item a player can get: a source we know (128 only says it can be sold), or it is on your auction house right now
    function gettable(x) { return !!(x.sb & 383) || nowPrice(PRI, x.id) != null; }
    // Items with nothing picked opens with what is traded most now (board, 23 Dec); pick anything and the highest item level comes first.
    // A column head you click wins over both
    function custom() { return Object.keys(F).some(function (k) { return k !== 's' && k !== 'd' && k !== 'p' && F[k] !== '' && F[k] !== 0 && F[k] != null; }); }
    function soldOf(x) { var t = HIST && window.wsTsm ? wsTsm(HIST, x.id) : null; return t && t.spd > 0 ? t.spd : null; }
    function sortKey() { return F.s || (isI ? !custom() && HIST !== null && !SLOW ? 'so' : 'il' : 'sk'); }
    var topIl = 0;   // the highest item level of anything that drops or a quest gives
    // only a vendor in the data has it, above every known drop, and never on the auction house: we can't say it is in the game's reach yet, so it stands last
    function doubtful(x) { return (x.sb & 127) === 8 && x.il > topIl && nowPrice(PRI, x.id) == null && !(HIST && HIST.items[String(x.id)]); }
    function rows() {
      var S = sortKey(); if (isI && !topIl) INDEX.forEach(function (x) { if (x.sb & 35 && x.il > topIl) topIl = x.il; });
      var t = F.q.trim().toLowerCase();
      var lo = F.lo || 1, hi = F.hi || (isI ? 60 : 300); if (lo > hi) { var sw = lo; lo = hi; hi = sw; }
      var out = INDEX.filter(function (x) {
        if (t && x.l.indexOf(t) < 0 && String(x.id) !== t) return false;
        if (isI) {
          if (x.no) return false;   // left over from Season of Discovery: "Waylaid Supplies", runes (scripts/season_items.py); Classic's Dungeon Set 2 (set2.py)
          if (!t && !F.ns && !gettable(x)) return false;   // no known source: only when searched by name, or with the switch (board, 23 Dec)
          if (F.c != null && (F.c === 15 ? [2, 4, 0, 7, 1, 9, 12].indexOf(x.c) >= 0 : x.c !== F.c)) return false;
          if (F.qa && !(F.qa & (1 << x.q))) return false;
          if (F.sb && !(x.sb & F.sb)) return false;
          if ((F.lo || F.hi) && (x.rl < lo || x.rl > hi)) return false;
          if (F.inv && (x.inv === 20 ? 5 : x.inv === 26 ? 15 : x.inv) !== F.inv) return false;
          if (F.st && (x.st & F.st) !== F.st) return false;
          if (F.dg && x.dg.indexOf(F.dg) < 0) return false;
        } else {
          if (F.p && x.p !== F.p) return false;
          if (F.cat && x.cat !== F.cat) return false;
          if (F.hb && !(x.hb & F.hb)) return false;
          if ((F.lo || F.hi) && (x.sk < lo || x.sk > hi)) return false;
          if (F.kn && GAME && (known(x) !== (F.kn === 'y'))) return false;
        }
        return true;
      });
      var by = isI ? { n: function (x) { return x.l; }, il: function (x) { return x.il; }, rl: function (x) { return x.rl; }, q: function (x) { return x.q; }, so: function (x) { var v = soldOf(x); return v == null ? (F.d > 0 ? Infinity : -Infinity) : v; }, ty: function (x) { return tyOf(x); }, pr: function (x) { var v = nowPrice(PRI, x.id); return v == null ? (F.d > 0 ? Infinity : -Infinity) : v; } }[S]
                   : { n: function (x) { return x.l; }, sk: function (x) { return x.sk; }, p: function (x) { return x.p; }, co: function (x) { var c = rcost(x)[0]; return c == null ? (F.d > 0 ? Infinity : -Infinity) : c; }, pf: function (x) { var c = rcost(x)[1]; return c == null ? (F.d > 0 ? Infinity : -Infinity) : c; } }[F.s];
      by = by || function (x) { return x.l; };
      if (!isI && F.s === 'pf' && F.d < 0) {   // highest profit first: the ones with no sales known stand after every one that sells at a profit
        var byP = by; by = function (x) { var c = rcost(x); return c[2] ? c[1] / 1e12 - 0.5 : byP(x); };
      }
      if (isI && S === 'il' && F.d < 0) { var byI = by; by = function (x) { return doubtful(x) ? -1 : byI(x); }; }
      if (isI && S === 'so' && !F.s) { var byS = by; by = function (x) { return x.c === 6 && soldOf(x) != null ? 0 : byS(x); }; }   // arrows and bullets sell by the hundred: nothing else would be in sight
      out.sort(function (a, b) { var p = by(a), q = by(b); return (p < q ? -1 : p > q ? 1 : 0) * F.d || a.n.localeCompare(b.n); });
      return out;
    }
    function tyOf(x) {
      if ((x.c === 2 || x.c === 4) && SLOTN[x.inv === 20 ? 5 : x.inv]) return SLOTN[x.inv === 20 ? 5 : x.inv] + (x.c === 4 && ARMOR[x.s] ? ' · ' + ARMOR[x.s] : x.c === 2 ? ' · ' + ((INDEX.sub || {})[x.c + '.' + x.s] || '') : '');
      return (INDEX.sub || {})[x.c + '.' + x.s] || (INDEX.cls || {})[x.c] || '';
    }
    function draw() {
      if (LATE && (custom() || F.s)) { HIST = LATE; LATE = null; SLOW = false; }   // you picked something: the list changes anyway
      save();
      var cus = custom(), S = sortKey(), top = isI && S === 'so' && !cus && F.d < 0;
      var rb = document.querySelector('#hqFlt [data-reset]'); if (rb) rb.hidden = !cus;
      var list = rows(), box = document.getElementById('hqList'); rcClose();
      var th = function (k, label, cls) { return '<th class="' + (cls || '') + '"' + (k === 'so' ? ' title="About how many sell a day on one auction house: TradeSkillMaster\'s number, or our own count when it is lower"' : '') + ' aria-sort="' + (S === k ? (F.d > 0 ? 'ascending' : 'descending') : 'none') + '"><button type="button" data-s="' + k + '">' + label + (S === k ? '<i>' + (F.d > 0 ? '▲' : '▼') + '</i>' : '') + '</button></th>'; };
      var head = '<div class="hq-cnt">' + (top ? '<b' + (F.s ? '' : ' title="By how many sell a day on one auction house. Arrows and bullets stand last here: they sell by the hundred"') + '>Most traded now</b><i> · </i>' : isI && S === 'il' && !cus && F.d < 0 ? '<b>Highest item level</b><i> · </i>' : '') + '<b>' + nf(list.length) + '</b> ' + (isI ? (list.length === 1 ? 'item' : 'items') + (F.q.trim() || F.ns ? '' : ' with a known source') : (list.length === 1 ? 'recipe' : 'recipes')) +
        (PRI ? '<i> · prices: ' + esc(houseName()) + ', ' + ago(PRI.raw.asOf) + '</i>' : '') + (isI ? F.q.trim() ? '' : '<button type="button" class="hq-reset hd-nsb" data-ns aria-pressed="' + !!F.ns + '" title="We know no monster, quest, vendor, recipe or chest for them, and none is on your auction house now. They may still be in the game.">' + (F.ns ? 'Hide' : 'Show') + ' items with no known source</button>' + (LATE ? '<button type="button" class="hq-reset hd-nsb" data-late>Show what is traded most now</button>' : '') : dkKey(GAME && (F.p ? +GAME.skills[PROF[F.p]] > 0 : true))) + '</div>';
      if (top && HIST === undefined) { box.innerHTML = head + '<div class="ws-sk-g rw" aria-hidden="true">' + '<i></i>'.repeat(12) + '</div>'; return; }   // sold a day is on its way: no list that turns over a second later
      if (!list.length) {   // why, and the way back (23 Dec)
        box.innerHTML = head + '<p class="hq-none"></p>';
        var tq = F.q.trim().toLowerCase(), go = function (q) { return function () { if (F.p) { F.p = ''; pbar(); } document.querySelector('#hqFlt [data-reset]').click(); if (q) { F.q = q; controls(); draw(); } var f1 = document.querySelector('#hqFlt .hq-find input'); if (f1 && !matchMedia('(pointer: coarse)').matches) f1.focus(); }; };
        wsNone(box.lastChild, { q: F.q, n: tq ? INDEX.filter(function (x) { return x.l.indexOf(tq) >= 0; }).length : 0, one: isI ? 'item' : 'recipe', many: isI ? 'items' : 'recipes', show: go(F.q), all: go('') }); return;
      }
      var mylv = isI ? (GAME && GAME.level) || +siteChar().level || 0 : 0;
      var body = list.slice(0, shown).map(function (x) {
        if (isI) {
          var pv = nowPrice(PRI, x.id);
          return '<tr><td class="nm"><a class="hd-la q' + x.q + 't" href="/item/' + x.id + '/' + x.sl + '">' + ic(x.ic, 'hd-ic s', x.q) + '<span>' + dash(x.n) + '</span></a>' + (gettable(x) ? '' : '<small class="hd-ns">No known source</small>') + (SIDE[x.id] ? '<small class="hd-ns">' + SIDE[x.id] + '</small>' : '') + '</td><td class="ty">' + esc(tyOf(x)) + '</td>' +
            '<td class="num il">' + (x.il || '') + '</td><td class="num rq' + (mylv && x.rl > mylv ? ' qc-red" title="Above your level (' + mylv + ')' : '') + '">' + (x.rl > 1 ? x.rl : '') + '</td>' + (HIST ? '<td class="num so">' + soldTxt(soldOf(x)) + '</td>' : '') + '<td class="num pr">' + (pv ? coin(pv) : PRI ? '<span class="hd-nop" title="Not on the auction house now">—</span>' : window.wsPxPart && wsPxPart() ? '<span class="hd-nop" title="Today\'s prices aren\'t in">—</span>' : '') + '</td></tr>';
        }
        var rc = rcost(x), kn = GAME && known(x), hw = RHOW.filter(function (h) { return x.hb & h[0]; });
        return '<tr data-r="' + x.id + '"' + (kn ? ' class="kn"' : '') + '><td class="nm"><a class="hd-la q' + x.q + 't" href="/recipe/' + x.id + '/' + x.sl + '">' + ic(x.ic, 'hd-ic s', x.q) + '<span>' + dash(x.n) + '</span>' +
          (kn ? '<span class="hd-kn" title="You know this recipe">' + TICK + '</span>' : '') + '</a>' + (SIDE[x.id] ? '<small class="hd-ns">' + SIDE[x.id] + '</small>' : '') + '</td>' +
          '<td class="ty">' + (F.p ? '' : pic(x.p)) + esc(x.cat || '') + '</td>' + skCell(x, GAME ? +GAME.skills[PROF[x.p]] || 0 : 0).replace('</td>',   // phone: the learn-from marks stand in one column beside the skill, not behind names of every length (23 Dec)
            hw.length ? '<span class="hw-ph">' + hw.map(function (h) { return '<i class="wf-i wf-i-' + RHIC[h[0]] + '" title="' + h[1] + '"></i>'; }).join('') + '</span></td>' : '</td>') +
          '<td class="hw">' + (hw.map(function (h) { return '<span class="hb' + h[0] + '">' + hwIc(h[0]) + h[1] + '</span>'; }).join('') || '<span class="hb0">' + (x.hb & 16 ? 'Reputation' : 'Not known yet') + '</span>') + '</td>' +
          '<td class="num pr">' + (rc[0] != null ? coin(rc[0]) : '') + '</td><td class="num pf' + (rc[1] != null ? rc[2] ? ' may" title="It may not sell: hardly any sales recorded lately' : Math.abs(rc[1]) < .5 ? '' : rc[1] >= 0 ? ' up' : ' dn' : '') + '">' + (rc[1] != null ? (Math.abs(rc[1]) < .5 ? '' : rc[1] < 0 ? '−' : '+') + coin(Math.abs(rc[1])) : '') + '</td></tr>';
      }).join('');
      box.innerHTML = head + '<table' + (isI && HIST && !(cus && S !== 'so') ? ' class="by-so"' : '') + '><thead><tr>' + (isI ? th('n', 'Item') + th('ty', 'Type') + th('il', 'Item level', 'num il') + th('rl', 'Needs', 'num rq') + (HIST ? th('so', 'Sold a day', 'num so') : '') + th('pr', 'Price now', 'num')
        : th('n', 'Recipe') + th('p', F.p ? 'Kind' : 'Profession') + th('sk', 'Skill', 'num') + '<th>Learn from</th>' + th('co', 'Cost now', 'num') + th('pf', 'Profit', 'num')) + '</tr></thead><tbody>' + body + '</tbody></table>' +
        (list.length > shown ? '<button type="button" class="hq-more" data-more>Show ' + nf(Math.min(100, list.length - shown)) + ' more <i>of ' + nf(list.length - shown) + '</i></button>' : '');
    }
    document.getElementById('hqList').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.s) { if (sortKey() === b.dataset.s) { F.s = b.dataset.s; F.d = -F.d; } else { F.s = b.dataset.s; F.d = ['so', 'il', 'rl', 'q', 'pr', 'pf'].indexOf(b.dataset.s) >= 0 ? -1 : 1; } draw(); }
      else if (b.hasAttribute('data-late')) { HIST = LATE; LATE = null; SLOW = false; shown = 100; draw(); }
      else if (b.hasAttribute('data-more')) { shown += 100; draw(); }
      else if (b.dataset.ns != null) { F.ns = F.ns ? 0 : 1; shown = 100; draw(); var nb = document.querySelector('#hqList [data-ns]'); if (nb) nb.focus({ preventScroll: true }); }
    });
    loadIndex().then(function () {
      if (!isI && !F.p && !P.has('p') && GAME) { /* (stays on All: the bar shows your professions) */ }
      loaded(); pbar(); controls(); draw();
      var fi = document.querySelector('#hqFlt .hq-find input'); if (fi && !matchMedia('(pointer: coarse)').matches) fi.focus();
      if (isI && window.wsNoPx) wsNoPx(function () { if (VIEW !== my || PRI) return false; SLOW = true; draw(); });   // prices off or slow: the items by level
      prices().then(function (p) {
        PRI = p; if (VIEW !== my) return; if (!p) { if (isI) { HIST = null; draw(); } return; }
        if (isI) {   // the days behind the prices: what sells most (a phone on data saver keeps the item levels)
          if (!window.wsHist || (navigator.connection || {}).saveData) HIST = null;
          else {   // over 4 s: by item level meanwhile, and that list never turns over under your eyes (23 Dec, board)
            var t0 = Date.now(), late = setTimeout(function () { if (HIST === undefined && VIEW === my) { SLOW = true; draw(); } }, 4000), got = function (h) {
              clearTimeout(late); if (VIEW !== my) return;
              if (h && SLOW && Date.now() - t0 > 4000 && !custom() && !F.s) LATE = h; else { HIST = h || null; SLOW = false; }
              draw();
            };
            wsHist().then(got, function () { got(null); });
          }
        }
        draw();
        // recipes: then the days behind the prices, so a profit counts from the usual price here as on the recipe's own page
        if (!isI && window.wsHist && !(navigator.connection || {}).saveData) wsHist().then(function (h) { if (h && VIEW === my) { PRI = { raw: p.raw, hist: h }; draw(); } }).catch(function () {});
      });
    }).catch(function () { loaded(); document.getElementById('hqList').innerHTML = '<p>Could not load the list. Check your connection and reload.</p>'; });
    var again = function () { if (INDEX && VIEW === my) { controls(); draw(); } };
    game(again); addEventListener('ws-files', function () { game(again); });
  }

  // ------------------------------------------------------------------ Recipes list: the ingredients card
  // (16 Dec, Jun: "a simple window showing the ingredients to make that thing"). Point at a recipe row, or tap its cost on
  // a phone, for the recipe page's own Cost to craft: each reagent with where it's cheapest now, the total, what it sells
  // for and the profit. The recipe's details come from its shard (the same file its page reads), once per shard.
  // Returns close(), for the list to call when it draws again.
  function rcard(getP) {
    var box = document.getElementById('hqList'), card = null, cur = null, showT = 0, hideT = 0, RS = {}, ptr = 'mouse', byId = null;
    function shardOf(id) { var n = id % 100; return RS[n] || (RS[n] = fetch(shard(id)).then(function (r) { return r.json(); }).catch(function () { delete RS[n]; return null; })); }
    function rowOf(id) { if (!byId) { byId = {}; INDEX.forEach(function (x) { byId[x.id] = x; }); } return byId[id]; }
    function html(x, r) {
      return '<div class="hd-rch">' + ic(x.ic, 'hd-ic', x.q) + '<span><b class="q' + x.q + 't">' + esc(x.n) + '</b><small>' + esc(PROF[x.p] || '') + ' ' + x.sk + (x.cnt > 1 ? ' · makes ' + x.cnt : '') + '</small></span></div>' +
        (r ? costPanel(r, getP(), INDEX.rx) : r === null ? '<p class="hd-none">Could not load this recipe.</p>' : '<p class="hq-q">Loading…</p>');
    }
    function place(tr) {
      if (!card || ptr === 'touch') return;   // a phone: the card sits at the bottom of the screen (CSS)
      var rr = tr.getBoundingClientRect(), nx = tr.querySelector('td.nm + td') || tr, a = nx.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
      var x = a.left + w <= innerWidth - 8 ? a.left : Math.max(8, innerWidth - 8 - w);   // beside the names, like the game's tooltips (no name under it cut off)
      var y = Math.max(8, Math.min(rr.top - 6, innerHeight - h - 8));
      card.style.left = x + 'px'; card.style.top = y + 'px';
    }
    function open(tr) {
      clearTimeout(hideT);
      var id = +tr.dataset.r, x = rowOf(id); if (!x) return;
      if (cur === tr && card) return;
      close(); cur = tr; tr.classList.add('rc-on');
      card = document.createElement('div'); card.className = 'hd-rcard' + (ptr === 'touch' ? ' sheet' : ''); card.setAttribute('role', 'tooltip');
      var fill = function (r) { if (card && cur === tr) { card.innerHTML = html(x, r); place(tr); } };
      fill(undefined); box.appendChild(card); place(tr);   // inside the list: its colours and theme apply
      requestAnimationFrame(function () { if (card) card.classList.add('in'); });
      shardOf(id).then(function (d) { fill(d ? d[String(id)] || null : null); });
    }
    function close() { clearTimeout(showT); clearTimeout(hideT); if (cur) cur.classList.remove('rc-on'); if (card) card.remove(); card = null; cur = null; }
    document.addEventListener('pointerdown', function (e) { ptr = e.pointerType; }, true);
    box.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      ptr = e.pointerType;
      var tr = e.target.closest('tbody tr[data-r]');
      if (!tr) { clearTimeout(showT); if (card) { clearTimeout(hideT); hideT = setTimeout(close, 120); } return; }
      if (tr === cur) { clearTimeout(hideT); return; }
      clearTimeout(showT); showT = setTimeout(function () { open(tr); }, card ? 0 : 140);   // once one is open, the next row's opens at once
    });
    box.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') { clearTimeout(showT); hideT = setTimeout(close, 120); } });
    // a phone: tap the cost or profit to open it, tap anywhere else to close it (a tap on its reagents opens their pages)
    document.addEventListener('click', function (e) {
      var c = e.target.closest && e.target.closest('#hqList tbody tr[data-r] td:is(.pr, .pf)');
      if (c && ptr === 'touch') { var tr = c.parentNode; if (cur === tr) close(); else open(tr); return; }
      if (card && !card.contains(e.target)) close();
    });
    box.addEventListener('focusin', function (e) { var tr = e.target.closest('tbody tr[data-r]'); if (tr && ptr !== 'touch') { ptr = 'key'; open(tr); } });
    box.addEventListener('focusout', function (e) { if (!(e.relatedTarget && box.contains(e.relatedTarget))) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    addEventListener('scroll', function () { if (card && ptr !== 'touch') close(); }, { passive: true });
    return close;
  }

  // ------------------------------------------------------------------ Best gear by level (/item/?v=best, wowf.io idea 11)
  // For any class, spec and level: the best item for each slot that you can get by then, with Gear upgrades' item data,
  // rules and scoring (our own stat weights). Ticks for what you wear or own, and "Gear by source": the places that give
  // the most of those pieces. Data: /item/data/g.json (scripts/db_pages.py).
  var VIEW = 0, GP = null, IBY = null;
  function gearData() { return GP || (GP = fetch('/item/data/g.json').then(function (r) { return r.json(); })); }
  var BP = null, BT = null;   // whose picks are estimates (scripts/best_gear.py; jj Gear says the same)
  var RP = null, RL = null;   // the items with a random roll ("of the Boar") and the game's roll tables
  function rollData() { return RP || (RP = fetch('/item/data/roll.json').then(function (r) { return r.json(); }).catch(function () { return null; })); }
  function bestData() { return BP || (BP = fetch('/item/data/best.json').then(function (r) { return r.json(); })); }
  var GR = window.WSGEAR || {}, DW_LV = GR.DUAL_WIELD_LEVEL, SHIELDS = GR.SHIELD_USERS, RELIC = GR.RELIC_OWNER, HUNT_RG = (GR.RANGED_SUBCLASSES || {})[3], SETUPS = GR.SPEC_SETUPS;   // shared with Gear upgrades
  var SKL = { 202: 'Engineering', 164: 'Blacksmithing', 165: 'Leatherworking', 197: 'Tailoring', 171: 'Alchemy', 333: 'Enchanting' };
  var SPECN = { beastmastery: 'Beast Mastery', survivalmelee: 'Survival melee', bear: 'Bear tank' };
  var CLC = { WARRIOR: '#c79c6e', PALADIN: '#f58cba', HUNTER: '#abd473', ROGUE: '#fff569', PRIEST: '#ffffff', SHAMAN: '#0070de', MAGE: '#69ccf0', WARLOCK: '#9482c9', DRUID: '#ff7d0a' };
  var BSRC = [[1, 'Quests'], [2, 'Dungeons'], [32, 'Rares'], [16, 'Vendors'], [4, 'Crafted'], [8, 'World drops']];
  var REP = { 4: 'Friendly', 5: 'Honored', 6: 'Revered', 7: 'Exalted' };   // reputation a vendor item needs (the game's item data)
  // slot rows: name, inventory types, gear slot numbers in your game file (for "you wear")
  var BSLOT = [['Head', [1], [1]], ['Neck', [2], [2]], ['Shoulder', [3], [3]], ['Back', [16], [15]], ['Chest', [5, 20], [5]], ['Wrist', [9], [9]], ['Hands', [10], [10]],
    ['Waist', [6], [6]], ['Legs', [7], [7]], ['Feet', [8], [8]], ['Finger', [11], [11, 12]], ['Trinket', [12], [13, 14]]];
  var specName = function (s) { return SPECN[s] || s.replace(/^./, function (c) { return c.toUpperCase(); }); };
  function bestPage() {
    var my = ++VIEW;
    root.innerHTML = '<div class="hq hq-findpage hd hd-list hd-best hq-loading"><header class="ws-ph"><span class="ws-crest" aria-hidden="true">' + ic('inv_chest_plate16', 'hd-cimg') + '</span><div><h1>Best gear by level</h1>' +
      '<div class="ws-pl">The best piece for every slot, at any level. <a class="hd-xl" href="/gear-upgrades/">Or start from your gear</a></div></div></header>' +
      '<div class="hq-flt" id="hqFlt"></div><div class="hd-bsrc" id="hdBsrc"></div><div class="hq-tbl" id="hqList"></div><p class="hq-q hq-wait">Loading…</p></div>';
    var P = new URLSearchParams(location.search), W = null, G = null, PRI = null, WORN = null, VW = null, SETS = null, hl = '', touched = false, allSrc = false;
    var B = { cl: (P.get('cl') || '').toUpperCase(), sp: P.get('sp') || '', lv: +P.get('lv') || 0, fa: P.get('fa') || '', src: P.has('src') ? +P.get('src') : 55 };
    function save() {
      var o = new URLSearchParams({ v: 'best' }), me = mySpec(W.W) || {};
      if (B.cl && B.cl !== me.cls) o.set('cl', B.cl.toLowerCase());
      if (B.sp && (B.cl !== me.cls || B.sp !== me.spec)) o.set('sp', B.sp);
      if (B.lv && B.lv !== myLv()) o.set('lv', B.lv);
      if (B.fa && B.fa !== myFac()) o.set('fa', B.fa);
      if (B.src !== 55) o.set('src', B.src);
      history.replaceState(null, '', '/item/?' + o);
    }
    function myLv() { return (GAME && GAME.level) || +siteChar().level || 0; }
    function fill() {   // anything not in the address: yours (game files, then Home), else a level 30 Warrior
      var me = mySpec(W.W);
      if (!W.W[B.cl]) B.cl = me ? me.cls : 'WARRIOR';
      if (!W.W[B.cl][B.sp]) B.sp = me && me.cls === B.cl ? me.spec : Object.keys(W.W[B.cl])[0];
      if (!B.lv) B.lv = myLv() || 30;
      if (B.fa !== 'A' && B.fa !== 'H') B.fa = myFac() || 'H';
    }
    function controls() {
      var vw = seg('v', 'best', [['', 'All items'], ['best', 'Best gear by level']]).replace('class="hq-seg"', 'class="hq-seg hq-view"');
      var lvMine = myLv();
      document.getElementById('hqFlt').innerHTML = '<div class="hq-frow">' + vw + '</div>' +
        '<div class="hq-frow"><span class="hd-bcls" role="group" aria-label="Class">' + Object.keys(CLS).map(function (c) {
          return '<button type="button" class="hd-bc' + (c === B.cl ? ' sel' : '') + '" data-cl="' + c + '" style="--cc:' + CLC[c] + '" title="' + CNAME[CLS[c]] + '" aria-label="' + CNAME[CLS[c]] + '" aria-pressed="' + (c === B.cl) + '">' +
            '<img src="' + ICON + 'classicon_' + c.toLowerCase() + '.jpg" alt=""></button>'; }).join('') + '</span>' +
        seg('sp', B.sp, Object.keys(W.W[B.cl]).map(function (s) { return [s, specName(s)]; })) +
        seg('fa', B.fa, [['H', '<i class="hq-fd H"></i>Horde'], ['A', '<i class="hq-fd A"></i>Alliance']]) + '</div>' +
        '<div class="hq-frow"><label class="hd-blv"><span>Level</span><input type="range" min="1" max="60" value="' + B.lv + '" data-lv aria-label="Level"' + (lvMine ? ' style="--me:' + ((lvMine - 1) / 59 * 100).toFixed(1) + '%"' : '') + '><b>' + B.lv + '</b></label>' +
        (lvMine && lvMine !== B.lv ? '<button type="button" class="hq-mylv" data-mylv>Your level ' + lvMine + '</button>' : '') +
        '<span class="hd-bfrom"><span class="hd-srcl hd-from">From</span>' + BSRC.map(function (s) { return '<button type="button" class="hq-chip' + (B.src & s[0] ? ' on' : '') + '" data-src="' + s[0] + '" aria-pressed="' + !!(B.src & s[0]) + '">' + s[1] + '</button>'; }).join('') + '</span></div>';
    }
    // the list: the best score in every slot among what is open to you or yours already (jj Gear's Best gear does the same:
    // ns.ScoreRow). Shared with Gear upgrades: /assets/best-pick.js
    function pick() { return WSBEST.pick({ B: B, W: W, G: G, IBY: IBY, GAME: GAME, R: RL, SETS: SETS, listed: listed, has: function (id) { var o = GAME && GAME.cls === B.cl && B.lv >= (myLv() || 0) && own(id); return o === 'w' || o === 'b'; }, worn: function (id) { return !!GAME && GAME.cls === B.cl && B.lv >= (myLv() || 0) && own(id) === 'w'; } }); }
    // what one costs on the auction house right now (0: none for sale); with a name, that very roll ("of the Boar")
    function listed(id, roll) { var raw = PRI && PRI.raw, x = raw && raw.sfx[id]; return !raw ? 0 : roll ? x && x[roll] || 0 : !x && raw.items[id] ? raw.items[id][0] : 0; }
    function own(id) { if (!GAME) return ''; for (var k in GAME.gear) if (GAME.gear[k] && +GAME.gear[k].id === id) return 'w'; return GAME.have[id] ? 'b' : GAME.alts[id] ? 'a' : ''; }
    var BESTW = TICK + '<span class="hd-yd">The best</span><span class="hd-yp">You wear the best</span>';   // (a phone has no "You wear" heading)
    var FROMW = TICK + '<span class="hd-ofw">Best of these</span>', WEARW = TICK + '<span class="hd-yd">Wearing it</span><span class="hd-yp">You wear it</span>';
    // better than the row, but not to count on (WSBEST.beside): "+40% with luck", or for sale from a source you switched off
    // ("with luck": it drops with random stats, and with these it beats the pick: the hover says so)
    // two together (b.mate): "A and B" beside a two-hander; beside two rows each names its own, its hover both
    function besideHtml(b, r) {
      var c = b.c, m = b.mate, lk = c.roll && !c.ah ? c : m && m.roll && !m.ah ? m : null, g = b.pct != null ? WSGEAR.fmtGain(b.pct) : 'better';
      var luck = lk ? ' title="It drops with random stats. ' + (m ? esc(c.x.n) + ' and ' + esc(m.x.n) + ' together beat' : 'With &quot;' + esc(lk.roll) + '&quot; it beats') + ' the pick."' : '';
      var a = function (x) { return '<a class="q' + x.q + 't" href="' + iurl(x.id, x.sl) + '">' + esc(x.n) + '</a>'; }, both = m && r.name === 'Two-hand';
      return '<span class="hd-bsd' + (c.ah ? ' ah' : '') + '"' + luck + '>' + ic(c.x.ic, 'hd-ic xs', c.x.q) + '<span>' + a(c.x) + (both ? ' and ' + a(m.x) : '') + '<span class="hd-bsw">' +
        (b.second ? 'with it' : '<b>' + g + '</b> ' + (c.ah ? 'at auction, ' + coin(c.ah) : 'with luck')) + '</span></span></span>';
    }
    function besidePlace(b, c) { var h = b.s ? srcHtml(b) : ''; return h && h !== (c.s ? srcHtml(c) : '') ? '<span class="hd-bs two">' + h + '</span>' : ''; }
    // "Dungeons and World drops are off": said once, above the list; the rows say "Best of these" (designer 23 Dec)
    function offSay() {
      var o = BSRC.filter(function (s) { return !(B.src & s[0]); }).map(function (s) { return s[1]; }), l = o.pop();
      return (o.length ? o.join(', ') + ' and ' + l : l) + (o.length || l !== 'Crafted' ? ' are off' : ' is off');
    }
    function bestWord(r) { return r.more ? FROMW : r.beside ? WEARW : BESTW; }
    // (your set's bonus counts once, so another piece of it can be better alone and not with the other rows: WSBEST.beside)
    function aloneTip(r) { return r.alone ? '. ' + esc(r.alone.c.x.n) + ' is better' + (r.alone.pct != null ? ' (' + WSGEAR.fmtGain(r.alone.pct) + ')' : '') + ' alone, not with the other picks' : ''; }
    // (your set stands for its bonus; the list's picks for its rows beat it once you have them all: WSBEST.beside)
    function allTip(r) { var l = r.all ? r.all.c.map(function (c) { return esc(c.x.n); }) : [], e = l.pop(); return r.all ? '. ' + l.join(', ') + ' and ' + e + ' together are better (' + WSGEAR.fmtGain(r.all.pct) + ')' : ''; }
    function moreTip(r) { return r.more ? '. ' + esc(r.more.c.x.n) + (r.more.mate ? ' and ' + esc(r.more.mate.x.n) + ' are better' : ' is better') + (r.more.pct != null ? ' (' + WSGEAR.fmtGain(r.more.pct) + ')' : '') + ([r.more.c, r.more.mate].some(function (c) { return c && c.roll && !c.ah; }) ? ' with luck' : '') + (r.more.one ? ', one of them' : ',') + ' from a source you switched off' : aloneTip(r); }
    // a piece of a set the list takes whole that you don't wear yet: the set's number once, on the piece you get first, and what it
    // takes; "" for one that is an upgrade by itself and in your bags already (its own number then). jj Gear: ns.PaintStep
    function stepHtml(r, up) {
      var s = r.whole, c = r.c, n = s.left.length, all = n === 2 ? 'both' : 'all ' + n;
      var g = s.pct != null ? WSGEAR.fmtGain(s.pct) : 'empty slots', t = ' title="' + esc(s.name) + ', all ' + s.n + ' pieces on: ' + (s.pct != null ? WSGEAR.fmtGain(s.pct) + ' over what you wear' : 'nothing worn there now') + '"';
      if (s.all) return '<span class="hd-yw hd-yset"' + t + '><b class="up">▲ ' + (c === s.left[0] ? g + ', ' : '') + 'equip ' + all + '</b></span>';
      if (s.have[c.x.id]) return up ? '' : '<span class="hd-yq"' + t + '>in your bags</span>';
      if (c !== s.left[0]) return '<span class="hd-yq"' + t + '>same set</span>';
      return '<span class="hd-yw"' + t + '><b class="up">' + g + '</b></span>' + (n > 1 ? '<small class="hd-yq hd-ystep">with ' + (s.n === 2 ? 'both' : 'all ' + s.n) + '</small>' : '');
    }
    var OWN = { w: 'You wear it', b: 'In your bags', a: 'On another character' };
    // owned upgrades you can use (another character's soulbound item isn't yours): id -> { w, alt, who } | null, checked once
    var OWNC = {};
    function ownCheck(ids) {
      var need = ids.filter(function (id) { return GAME && GAME.own && GAME.own[id] && !(id in OWNC); });
      if (!need.length || !window.WSGEAR || !WSGEAR.ownedUsable) return;
      need.forEach(function (id) { OWNC[id] = null; });
      WSGEAR.ownedUsable(GAME.own, need).then(function (ok) { var any = false; need.forEach(function (id) { if (ok[id]) { OWNC[id] = ok[id]; any = true; } }); if (any) draw(); });
    }
    function srcHtml(c) {
      var s = c.s, pn = function (i) { return esc(G.p[i] || ''); };
      if (c.ah && c.roll) return '<span class="hd-bk b">Auction</span><span>For sale now</span><i>with this roll</i>';
      if (s[0] === 'q') return '<span class="hd-bk q">Quest</span><a class="hd-ql" href="/quest/' + s[6] + '/' + slugify(s[4]) + '">' + esc(s[4]) + '</a>' + (G.p[s[5]] ? '<i>' + pn(s[5]) + '</i>' : '');
      if (s[0] === 'd') return '<span class="hd-bk d">Boss</span><span>' + esc(s[4]) + '</span><i>' + pn(s[5]) + '</i>';
      if (s[0] === 't') return '<span class="hd-bk d">Drop</span><span>Any monster</span><i>' + pn(s[5]) + '</i>';
      if (s[0] === 'v') return '<span class="hd-bk v">Vendor</span><span>' + esc(s[4]) + '</span><i>' + pn(s[5]) + (s[6] ? ' · ' + (REP[s[6][1]] || '') + ' with ' + esc(s[6][0]) : '') + (s[8] ? ' · <span title="Tarnished Undermine Reals: a dungeon boss of level 55 or more drops one a day">' + s[8] + ' Undermine Reals</span>' : '') + '</i>';
      if (s[0] === 'c') return '<span class="hd-bk c">Craft</span><span>' + esc(s[4]) + ' ' + s[5] + '</span>' + (s[6] ? '<i>you must make it</i>' : '<i>or buy it</i>');
      if (s[0] === 'r') return '<span class="hd-bk b">Rare</span><a class="hd-ql" href="/rares/?z=' + encodeURIComponent(s[7]) + '&amp;r=' + s[6] + '">' + esc(s[4]) + '</a><i>' + pn(s[5]) + '</i>';
      return '<span class="hd-bk b">World</span><span>Rare drop</span><i>auction house</i>';
    }
    function placeOf(c) {
      var s = c.s;
      return s[0] === 'q' ? ['q' + s[5], G.p[s[5]] ? 'Quests in ' + G.p[s[5]] : 'Other quests', 'q'] : s[0] === 'd' || s[0] === 't' ? ['d' + s[5], G.p[s[5]] || '', 'd'] : s[0] === 'c' ? ['c' + s[4], s[4], 'c'] : s[0] === 'v' ? ['v' + s[4], s[4] + (G.p[s[5]] ? ', ' + G.p[s[5]] : ''), 'v'] : s[0] === 'r' ? ['r' + s[5], 'Rares in ' + (G.p[s[5]] || 'the world'), 'b'] : ['b', 'World drops', 'b'];
    }
    // "Most worn" (Jun, 26 Dec), level 60 only: what players of the same talent tree wear, from the weekly count (scripts/worn_enchants.py wear();
    // the page's own copy until there is one). Under 10 of them, or no tree of its own (Bear tank): the whole class. Only items with a page,
    // worn by 3 and more, and by somebody of your side. The number counts both sides, or only yours for an item only your side can have
    // ("18 of 34", scripts/worn_enchants.py one_side()); the biggest share first
    var MW = null, MWP = null;
    function mostData() {
      if (MW || MWP) return;
      var good = function (r) { if (!r.ok) throw 0; return r.json(); }, use = function (j) { if (!j || !j.c || !j.c[B.cl]) throw 0; MW = j; if (VIEW === my) draw(); };
      MWP = fetch('/api/worn/wear').then(good).then(use).catch(function () { return fetch('/item/data/wear.json').then(good).then(use); }).catch(function () {});   // (no count: no column)
    }
    var MSLOT = { 1: 'HEAD', 2: 'NECK', 3: 'SHOULDER', 5: 'CHEST', 6: 'WAIST', 7: 'LEGS', 8: 'FEET', 9: 'WRIST', 10: 'HANDS', 11: 'FINGER', 12: 'FINGER', 13: 'TRINKET', 14: 'TRINKET', 15: 'BACK', 16: 'MAIN_HAND', 17: 'OFF_HAND', 18: 'RANGED' };
    function mostWear(rows) {
      if (B.lv !== 60) return null;
      if (!MW) { mostData(); return null; }
      var L = MW.c[B.cl], first = specName(B.sp).split(' ')[0], T = L.filter(function (t) { return t[0] && t[0].split(' ')[0] === first; })[0] || L[0], by = {}, cell = new Map();
      var all = T[1][0] + T[1][1], mine = T[1][B.fa === 'H' ? 0 : 1];
      var ok = function (slot) { return (T[2][slot] || []).filter(function (x) { return IBY[x[0]] && x[B.fa === 'H' ? 1 : 2] > 0 && (!x[3] || x[3] === B.fa); }).map(function (x) { return [IBY[x[0]], x[1] + x[2], x[3] ? mine : all]; }).sort(function (a, b) { return b[1] / b[2] - a[1] / a[2]; }); };
      rows.forEach(function (r) { var s = MSLOT[r.g[0]]; (by[s] = by[s] || []).push(r); });
      var mh = ok('MAIN_HAND')[0], two = mh && mh[0].inv === 17;
      Object.keys(by).forEach(function (s) {   // two rings, two trinkets: each beside the row with the same item, if there is one
        var rs = by[s], left = ok(s).slice(0, rs.length);
        rs.forEach(function (r) { var k = left.findIndex(function (x) { return r.c && x[0].id === r.c.x.id; }); if (k >= 0) cell.set(r, left.splice(k, 1)[0]); });
        rs.forEach(function (r) { if (!cell.has(r)) cell.set(r, left.shift() || null); });
      });
      return { n: all, who: 'by ' + all + ' ' + (T[0] ? T[0] + ' ' : '') + CNAME[CLS[B.cl]] + 's at level 60, counted ' + new Date(MW.at + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        td: function (r) {
          var x = cell.get(r), same = x && r.c && x[0].id === r.c.x.id;
          if (r.name === 'Off hand' && two) return '<td class="mw mw-no"><i>none: two-handed weapon</i></td>';
          if (!x) return '<td class="mw mw-no"><i>no clear favorite</i></td>';
          var part = x[2] !== all, side = B.fa === 'H' ? 'Horde' : 'Alliance';
          return '<td class="mw"><span class="mw-c"><i class="mw-p">' + x[1] + ' of ' + x[2] + (part ? ' ' + side : '') + ' wear' + (same ? ' it too' : '') + '</i>' + (same ? '<i class="mw-s">the same</i>' : '<a class="q' + x[0].q + 't" href="' + iurl(x[0].id, x[0].sl) + '">' + ic(x[0].ic, 'hd-ic xs', x[0].q) + '<span>' + dash(x[0].n) + '</span></a>') + '<b' + (part ? ' title="' + x[1] + ' of ' + x[2] + ' ' + side + ' wear it. Only the ' + side + ' can have it."' : '') + '>' + x[1] + (part ? ' <i>of ' + x[2] + '</i>' : '') + '</b></span></td>';
        } };
    }
    function draw() {
      save();
      var rows = pick(), box = document.getElementById('hqList'), cid = CLS[B.cl];
      var me = { cls: B.cl, spec: B.sp, lv: B.lv, race: GAME && GAME.cls === B.cl ? GAME.race : 0 };
      // what you wear now, scored the same way (only with your game files, for your own class)
      var wornSc = {};
      if (WORN && GAME && GAME.cls === B.cl) Object.keys(WORN).forEach(function (k) { var w = WORN[k]; wornSc[k] = { w: w, sc: score(W, me, w.st, w.dps, w.sp, w.inv, +k === 17 ? 'off' : 'main', w.id) }; });
      var showYou = !!(WORN && GAME && GAME.cls === B.cl);
      var gaps = {};
      rows.forEach(function (r) {   // two ring and trinket rows: the better one you wear sits against the better pick
        if (!showYou) return;
        var ws = r.g.map(function (g) { return wornSc[g]; }).filter(Boolean).sort(function (a, b) { return b.sc - a.sc; });
        if (r.name === 'Two-hand') { var m = wornSc[16], o = wornSc[17]; r.you = m ? { w: m.w, sc: m.sc + (o ? o.sc : 0), plus: o && o.w } : null; }
        else if (r.pair != null) r.you = null;   // (below: the two rows together)
        else r.you = ws[0] || null;
      });
      // (a set the list takes whole is one step: all of it against what you wear in its slots: WSBEST.steps)
      var skill = vWho({ cid: cid, race: me.race }).skill;
      var setw = function (ids) { return WSGEAR.setWorth(ids, B.lv, { race: me.race, sets: SETS, skill: skill, w: function (lv) { return WSGEAR.weights(W.W, B.cl, B.sp, lv); } }); };
      if (SETS) WSBEST.steps(rows, showYou ? wornSc : {}, { set: setw, sets: WSGEAR.sets(SETS), has: function (id) { var o = showYou && own(id); return o === 'w' || o === 'b'; } }, showYou && B.lv >= (myLv() || 0));
      if (showYou) WSBEST.two(rows, wornSc);
      // you hold a two-hander and the list picks a pair: the two together against it, the gain on the main hand's row (one
      // number for the two), each row says it goes with the other (board 22 Dec: it read "Best" and "Empty")
      var mR = rows.filter(function (r) { return r.name === 'Main hand' && r.c; })[0], oR = rows.filter(function (r) { return r.name === 'Off hand' && r.c; })[0];
      if (showYou && mR && oR && !mR.whole && !oR.whole && WORN[16] && WORN[16].inv === 17 && wornSc[16]) {
        mR.sum = mR.c.sc + (oR.off && oR.c.off != null ? oR.c.off : oR.c.sc); mR.you = oR.you = wornSc[16]; oR.sum = mR.sum;
        mR.mate = oR.c.x; oR.mate = mR.c.x;
      }
      // (each pick's number is WSGEAR.compare's, as on its own page and in jj Gear: set bonuses, a weapon for either hand)
      var cx = showYou && VW && { L: myLv() || B.lv, race: me.race, w: function (lv) { return WSGEAR.weights(W.W, B.cl, B.sp, lv); }, worn: WORN, sets: VW.sets, skill: skill, cls: B.cl, spec: B.sp, bags: GAME.bagI,
        wear: function (it, L) { return WSGEAR.wearLevel(it, L, vWho({ cid: cid, race: me.race }), VW); } };
      var kinds = window.WSGEAR && WSGEAR.pairKinds(B.cl, B.sp, B.lv);
      if (cx && B.lv >= (myLv() || 0)) rows = WSBEST.keep(rows, wornSc, IBY, { dual: !!(kinds && kinds[13]),
        cmp: function (c) { return WSGEAR.compare(vItem(Object.assign({}, c.x, { st: c.e[0], w: [c.e[1], c.e[2]], cm: c.e[3] }), VW), cx); },
        set: setw, sets: SETS && WSGEAR.sets(SETS),
        S: function (w, hand) { return score(W, me, w.st, w.dps, w.sp, w.inv, hand, w.id); } });   // (levels behind you: what was best then)
      WSBEST.beside(rows, { dual: !!(kinds && kinds[13]) || !!(wornSc[17] && wornSc[17].w.c === 2), worn: function (id) { return showYou && own(id) === 'w'; }, set: setw, sets: SETS && WSGEAR.sets(SETS), kinds: kinds, wornSc: wornSc,
        cmp: cx && B.lv >= (myLv() || 0) ? function (c) { return WSGEAR.compare(Object.assign(vItem(Object.assign({}, c.x, { st: c.e[0], w: [c.e[1], c.e[2]], cm: c.e[3] }), VW), { rs: null }), cx); } : null });   // (a profession you have still grows: weighed as if you could wear it, as the picks are)
      var hasPr = !!PRI; var mw = mostWear(rows);
      if (showYou) ownCheck(rows.map(function (r) { return r.c && r.c.x.id; }).filter(Boolean));
      // (a set's row where the other choices' icons have no room, tablet and phone: the best piece on its own by name, .hd-balt says it elsewhere)
      var orHtml = function (r) {
        var a = (r.alt || []).filter(function (x) { return x.alone; })[0];
        return a ? '<i class="hd-bor">or <a class="q' + a.x.q + 't" href="' + iurl(a.x.id, a.x.sl) + '" title="Best on its own">' + esc(a.x.n) + '</a></i>' : '';
      };
      var body = rows.map(function (r) {
        var c = r.c, pk = c && c.s ? placeOf(c) : ['', '', ''];
        if (!c) return '<tr class="none"><td class="sl">' + r.name + '</td><td class="nm" colspan="' + (3 + (showYou ? 1 : 0) + (hasPr ? 1 : 0)) + '"><span class="hq-q">Nothing yet at this level</span></td>' + (mw ? mw.td(r) : '') + '</tr>';
        var o = own(c.x.id), pv = c.ah || nowPrice(PRI, c.x.id), sc = r.off && c.off != null ? c.off : c.sc;
        var you = '';
        var step = showYou && r.whole ? o === 'w' ? '<span class="hd-yok" title="You wear it' + moreTip(r) + '">' + bestWord(r) + '</span>' : stepHtml(r, r.you ? !!upLabel(sc, r.you.sc) : true) : '';
        if (step) you = step;
        else if (showYou) {
          if (!r.you) you = o !== 'w' && OWNC[c.x.id] ? '<span class="hd-yw hd-yown" title="Your slot is empty, and you already have this: ' + esc(OWNC[c.x.id].w) + '"><b class="up">▲ ' + esc(WSGEAR.ownedLabel(OWNC[c.x.id])) + '</b></span>'
            : '<span class="hd-yn" title="Nothing in this slot in your game file">empty slot</span>';
          else {
            var wn = esc(r.you.w.n) + (r.you.plus ? ' and ' + esc(r.you.plus.n) : '');
            var lab = r.you.sc > 0 ? upLabel(r.sum || sc, r.you.sc) : (r.sum || sc) > 0 ? 'big upgrade' : '';   // (worn, but worth nothing to you: jj Gear's words)
            var ow = lab && o !== 'w' && OWNC[c.x.id], mine = r.you.w.id === c.x.id || !!(r.you.plus && r.you.plus.id === c.x.id);
            if (r.keep !== undefined) you = '<span class="hd-yok" title="You wear ' + wn + (r.keep ? ': better for you than the list\'s pick, ' + esc(r.keep.x.n) + (r.pct ? ' (' + r.pct + '% as good)' : '') : '') + moreTip(r) + allTip(r) + '">' + bestWord(r) + '</span>';
            else if (r.mate && lab && !(ow && OWNC[r.mate.id])) {
              var goes = '<small class="hd-yn hd-ywith">' + (r === mR ? 'with the off hand' : 'with the main hand') + '</small>';
              you = r === mR ? '<a class="hd-yw" href="' + iurl(r.you.w.id, r.you.w.sl) + '" title="With ' + esc(r.mate.n) + ': score ' + WSGEAR.scorePair(r.sum, r.you.sc) + ' for ' + wn + ', what you wear">' +
                (IBY[r.you.w.id] ? ic(IBY[r.you.w.id].ic, 'hd-ic xs', IBY[r.you.w.id].q) : '') + '<b class="up">' + lab + '</b></a>' + goes : goes;
            } else if (ow) you = '<span class="hd-yw hd-yown" title="An upgrade you already have: ' + esc(ow.w) + ' (score ' + WSGEAR.scorePair(r.sum || sc, r.you.sc) + ' for ' + wn + ')"><b class="up">▲ ' + esc(r.mate && ow.w === 'in your bags' && OWNC[r.mate.id].w === ow.w ? 'equip both' : WSGEAR.ownedLabel(ow)) + '</b></span>';
            else if (mine || !lab) you = '<span class="hd-yok" title="You wear ' + wn + (mine ? '' : ': as good as this pick, or within 1% of it') + moreTip(r) + allTip(r) + '">' + (mine ? bestWord(r) : TICK + '<span class="hd-yd">As good</span><span class="hd-yp">Yours is as good</span>') + '</span>';
            else you = '<a class="hd-yw" href="' + iurl(r.you.w.id, r.you.w.sl) + '" title="Score ' + WSGEAR.scorePair(sc, r.you.sc) + ' for ' + wn + ', what you wear' + aloneTip(r) + '">' + (IBY[r.you.w.id] ? ic(IBY[r.you.w.id].ic, 'hd-ic xs', IBY[r.you.w.id].q) : '') +
              '<b class="up">' + lab + '</b></a>';
          }
        }
        if (you.indexOf(bestWord(r)) > 0) o = '';   // (one tick for one fact: the last column says it in words)
        var alts = r.alt && r.alt.length ? '<span class="hd-balt"><i>or</i>' + r.alt.map(function (a) {
          return tip('<a href="' + iurl(a.x.id, a.x.sl) + '" aria-label="' + esc(a.x.n) + '">' + ic(a.x.ic, 'hd-ic xs', a.x.q) + '</a>', '<span class="q' + a.x.q + 't hd-btn">' + esc(a.x.n) + '</span><small>Level ' + a.lv + ' · ' + (a.alone ? 'Best on its own' : (a.pct != null ? a.pct : Math.round((r.off && a.off != null ? a.off : a.sc) / sc * 100)) + '% as good') + (a.ah ? ', on the auction house' : '') + (a.both ? ', main hand and off hand together' : '') + (a.pick ? ' · the list\'s pick' : '') + '</small>');
        }).join('') + '</span>' : '';
        return '<tr data-pl="' + esc(pk[0]) + '"' + (hl && hl !== pk[0] ? ' class="dim"' : hl ? ' class="hl"' : '') + '><td class="sl">' + r.name + '</td>' +
          '<td class="nm"><span class="hd-bnm"><a class="hd-la q' + c.x.q + 't" href="' + iurl(c.x.id, c.x.sl) + '">' + ic(c.x.ic, 'hd-ic s', c.x.q) + '<span>' + dash(c.x.n) + '</span></a>' +
            (o ? '<span class="hd-own ' + o + '" title="' + OWN[o] + '">' + TICK + '</span>' : '') + alts + '</span>' + (r.beside ? besideHtml(r.beside, r) : '') + '</td>' +
          '<td class="num lv">' + (r.keep !== undefined ? c.x.rl > 1 ? c.x.rl : '' : c.lv || 1) + '</td><td class="src"><span class="hd-bs">' + (c.s ? srcHtml(c) : '<i>' + (own(c.x.id) === 'b' ? OWN.b : OWN.w) + '</i>') + (r.whole ? '<i class="hd-bset">' + esc(r.whole.name) + '</i>' + orHtml(r) : '') + '</span>' + (r.beside ? besidePlace(r.beside.c, c) + besideHtml(r.beside, r) : '') + '</td>' +
          (showYou ? '<td class="you">' + you + '</td>' : '') + (hasPr ? '<td class="num pr">' + (pv ? coin(pv) : '<span class="hd-nop" title="Not on the auction house now (most dungeon and quest gear is soulbound)">—</span>') + '</td>' : '') + (mw ? mw.td(r) : '') + '</tr>';
      }).join('');
      var who = specName(B.sp) + ' ' + CNAME[cid] + ', level ' + B.lv + ', ' + FAC[B.fa];
      var est = BT && BT.est && BT.est[B.cl + ':' + B.sp];   // (healers and tanks: their picks are estimates until real fights are measured; jj Gear says the same)
      box.innerHTML = '<div class="hq-cnt"><b>' + esc(who) + '</b>' + (est ? '<i class="hd-est" title="These picks are estimates until we measure real fights."> · estimated for ' + esc(est) + '</i>' : '') + (GAME && GAME.cls === B.cl ? '<i> · ticks and "you wear" from your game files</i>' : GAME ? '' : '<i> · <button type="button" class="hd-load" data-ws-open-files>Load your game files</button> to tick what you own</i>') + (mw ? '<span class="mw-n">Most worn ' + esc(mw.who) + '</span>' : '') + '</div>' + (window.wsRem ? wsRem(B.cl) : '') +
        (body.indexOf(FROMW) > 0 ? '<p class="hd-off">' + offSay() + ', a better piece may be there.</p>' : '') +
        '<table class="hd-bt' + (mw ? ' has-mw' : '') + '"><colgroup><col class="c-sl"><col><col class="c-lv"><col class="c-src">' + (showYou ? '<col class="c-you">' : '') + (hasPr ? '<col class="c-pr">' : '') + (mw ? '<col class="c-mw">' : '') + '</colgroup><thead><tr><th>Slot</th><th>Best item</th><th class="num">Level</th><th>Where</th>' + (showYou ? '<th title="How much better it is than what you wear, the same number as Gear upgrades and jj Gear in game">You wear</th>' : '') + (hasPr ? '<th class="num">Price now</th>' : '') + (mw ? '<th class="mw"><span class="mw-c">Most worn<b>of ' + mw.n + '</b></span></th>' : '') + '</tr></thead><tbody>' + body + '</tbody></table>' +
        (rows.sets || []).filter(function (s) { return s.up; }).map(function (s) { var all = s.n === 2 ? 'both' : 'all ' + s.n;
          return '<p class="hd-off hd-setsay">' + (showYou && s.left.length > 1 && s.pct != null ? (WSGEAR.fmtGain(s.pct) + ' is for ' + all + ' pieces of ' + esc(s.name) + ', against what you wear now.').replace(/^b/, 'B') : esc(s.name) + ' counts with ' + all + ' pieces on.') + '</p>'; }).join('');
      // Gear by source: the places that give the most of these pieces
      var pl = {};
      rows.forEach(function (r) { if (!r.c || !r.c.s || r.keep !== undefined) return; var k = placeOf(r.c); (pl[k[0]] = pl[k[0]] || { k: k, l: [] }).l.push(r.c); });
      var pls = Object.keys(pl).map(function (k) { return pl[k]; }).sort(function (a, b) { return b.l.length - a.l.length || a.k[1].localeCompare(b.k[1]); });
      var more = pls.length - 4, shownP = allSrc || more <= 1 ? pls : pls.slice(0, 4);
      if (hl && !shownP.some(function (p) { return p.k[0] === hl; })) shownP = pls;
      document.getElementById('hdBsrc').innerHTML = '<span class="hd-bsl" title="Where these pieces come from. Click a place to light up its pieces.">Gear by source</span>' + shownP.map(function (p) {
        return '<button type="button" class="hd-bp' + (hl === p.k[0] ? ' sel' : '') + '" data-pl="' + esc(p.k[0]) + '" aria-pressed="' + (hl === p.k[0]) + '" title="' + esc(p.k[1]) + ': ' + p.l.map(function (c) { return esc(c.x.n); }).join(', ') + '">' +
          '<span class="hd-bk ' + p.k[2] + '"></span><span class="hd-bpn">' + esc(p.k[1]) + '</span><span class="hd-bpi">' + p.l.map(function (c) { return ic(c.x.ic, 'hd-ic xs', c.x.q); }).join('') + '</span></button>';
      }).join('') + (more > 1 ? '<button type="button" class="hq-reset hd-bmore" data-more aria-expanded="' + (shownP === pls) + '">' + (shownP === pls ? 'Fewer' : 'and ' + more + ' more') + '</button>' : '');
    }
    var flt = document.getElementById('hqFlt');
    flt.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.v != null) { if (b.dataset.v === '') { history.replaceState(null, '', '/item/'); listPage(); } return; }
      if (b.dataset.cl) { B.cl = b.dataset.cl; B.sp = ''; fill(); }
      else if (b.dataset.sp) B.sp = b.dataset.sp;
      else if (b.dataset.fa) B.fa = b.dataset.fa;
      else if (b.dataset.src) { B.src ^= +b.dataset.src; if (!B.src) B.src = +b.dataset.src; }
      else if (b.hasAttribute('data-mylv')) B.lv = myLv();
      else return;
      touched = true; hl = ''; controls(); draw();
    });
    flt.addEventListener('input', function (e) {
      if (!e.target.hasAttribute('data-lv')) return;
      touched = true; B.lv = +e.target.value; e.target.nextElementSibling.textContent = B.lv; hl = ''; draw();
      var mb = flt.querySelector('[data-mylv]'), lm = myLv(); if (lm && (!!mb) !== (lm !== B.lv)) { controls(); flt.querySelector('[data-lv]').focus(); }
    });
    document.getElementById('hdBsrc').addEventListener('click', function (e) {
      if (e.target.closest('[data-more]')) { allSrc = !allSrc; draw(); return; }
      var b = e.target.closest('[data-pl]'); if (!b) return; hl = hl === b.dataset.pl ? '' : b.dataset.pl; draw();
    });
    Promise.all([loadIndex(), weights(), gearData(), bestData(), rollData(), setData(), verdictData()]).then(function (r) {   // (verdictData: gx.json's G.setLimits, before the first pick)
      if (VIEW !== my) return;
      W = r[1]; G = r[2]; BT = r[3]; RL = r[4]; SETS = r[5];
      if (!IBY) { IBY = {}; INDEX.forEach(function (x) { IBY[x.id] = x; }); }
      loaded(); fill(); controls(); draw();
      if (GAME) again();   // (the game files came before the item data)
      prices().then(function (p) { PRI = p; if (p && VIEW === my) draw(); });
    }).catch(function () { loaded(); document.getElementById('hqList').innerHTML = '<p>Could not load the list. Check your connection and reload.</p>'; });
    var again = function () {   // your game files arrived: your class, spec, level and faction (unless you already picked)
      if (VIEW !== my || !G) return;
      upData().then(function (r) {
        if (VIEW !== my) return; VW = r[0]; WORN = r[0] && r[1];
        if (!touched) { if (!P.has('cl')) B.cl = B.sp = ''; if (!P.has('lv')) B.lv = 0; if (!P.has('fa')) B.fa = ''; fill(); }
        controls(); draw();
      });
    };
    game(again); addEventListener('ws-files', function () { game(again); });
  }

  // ------------------------------------------------------------------ item side panel (board 13 Dec, as on wowf.io)
  // Click an item in any list: its card opens beside the list, the list stays where it was. Right on desktop, a bottom
  // sheet on phones. Esc, the close button, a click outside or the browser's Back close it. Ctrl/Cmd/Shift/middle click
  // still opens the full page; so does "Full page" in the panel.
  var HP = null, HPN = 0, HPfrom = null, HPpushed = false;
  var phone = function () { return matchMedia('(max-width: 600px)').matches; };
  function hpEl() {
    if (HP) return HP;
    HP = document.createElement('aside');
    HP.className = 'hq hd hp'; HP.setAttribute('role', 'dialog'); HP.setAttribute('aria-label', 'Item'); HP.tabIndex = -1; HP.hidden = true;
    var scrim = document.createElement('div'); scrim.className = 'hp-scrim'; scrim.hidden = true;
    document.body.appendChild(scrim); document.body.appendChild(HP);
    HP.addEventListener('click', function (e) {
      if (e.target.closest('.hp-x')) { hpClose(); return; }
      var b = e.target.closest('[data-more]'); if (b) { b.parentNode.querySelectorAll('.hd-x').forEach(function (li) { li.hidden = false; }); b.remove(); }
    });
    scrim.addEventListener('click', function () { hpClose(); });
    return HP;
  }
  function hpCard(x) {
    // (the name once: board 13 Dec. The header has the icon, the name in its quality colour, Copy link and ×; the tooltip
    //  under it drops its own title line)
    var src = sources(x), use = uses(x), bop = x.bd === 1 || x.bd === 4, url = iurl(x.id, x.sl);
    var tt = tooltip(x).replace(/<b class="hd-tn[^"]*">[\s\S]*?<\/b>/, '');
    return '<div class="hp-grab" aria-hidden="true"></div>' +
      '<header class="hp-head"><span class="hd-crest q' + x.q + '">' + ic(x.ic, 'hd-cimg') + '</span><h2 class="q' + x.q + 't">' + esc(x.n) + '</h2>' +
      shareBtn(location.origin + url) + '<button type="button" class="hp-x" aria-label="Close">×</button></header>' +
      '<div class="hp-body">' + tt + '<div class="hp-have"></div>' + (x.fv ? '<p class="hq-q">' + classicOwn(x) + '</p>' : '<div class="hp-up"></div>') + (bop ? '' : '<div class="hp-price"></div>') +
      (src.length ? '<h3 class="hp-h">Where to get it</h3>' + getIntro(x) + src.join('') : (x.src || {}).wd ? '<h3 class="hp-h">Where to get it</h3>' + getIntro(x) : '') +
      (use.length ? '<h3 class="hp-h">' + useHead(x, use) + '</h3>' + use.join('') : '') + '</div>' +
      '<footer class="hp-foot"><a class="hp-full" href="' + url + '">Full page</a></footer>';
  }
  function hpOpen(id, from) {
    var el = hpEl(), n = ++HPN, wasOpen = !el.hidden && el.classList.contains('on');
    HPfrom = from || HPfrom;
    if (!wasOpen) {
      el.innerHTML = '<div class="hp-grab" aria-hidden="true"></div><p class="hp-wait">Loading…</p>';
      el.hidden = false; el.previousSibling.hidden = !phone();
      document.documentElement.classList.toggle('hp-lock', phone());   // (phones: the page behind keeps its place, it just can't scroll)
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('on'); el.previousSibling.classList.add('on'); }); });
      try { history.pushState({ hp: id }, '', location.href); HPpushed = true; } catch (e) { HPpushed = false; }
    } else { try { if (HPpushed) history.replaceState({ hp: id }, '', location.href); } catch (e) {} }
    document.querySelectorAll('.hp-cur').forEach(function (a) { a.classList.remove('hp-cur'); });
    if (from) { var row = from.closest('tr, li') || from; row.classList.add('hp-cur'); }
    hpSide(true);
    var nn = id % 100;
    fetch('/item/data/i' + (nn < 10 ? '0' : '') + nn + '.json').then(function (r) { return r.json(); }).then(function (d) {
      var x = d[id]; if (n !== HPN || el.hidden) return;
      if (!x) { el.innerHTML = '<p class="hp-wait">Nothing with the number ' + esc(id) + '.</p>'; return; }
      el.innerHTML = hpCard(x); el.setAttribute('aria-label', x.n); el.scrollTop = 0;
      if (!wasOpen) el.focus({ preventScroll: true });
      pricesFirst([x.id], function (P) {   // (no price: one faint line, never an empty box; prices not reachable: nothing)
        var pe = el.querySelector('.hp-price'); if (!pe || n !== HPN || !P) return;
        pe.innerHTML = nowPrice(P, x.id) ? pricePanel(x, P) : '<p class="hp-np">No auction price yet</p>';
      });
      upData().then(function (r) { var ue = el.querySelector('.hp-up'); if (r[0] && ue && n === HPN) ue.innerHTML = upgradePanel(x, r[0], r[1]); if (r[0] && ue && n === HPN) upStep(x, r, function (s) { if (n === HPN) ue.innerHTML = upgradePanel(x, r[0], r[1], s); }); });
      var he = el.querySelector('.hp-have');
      if (GAME && he) { var k = GAME.have[x.id] || 0, a = GAME.alts[x.id] || 0; if (k || a) he.innerHTML = '<p class="hd-have">' + TICK + (k ? 'You have <b>' + nf(k) + '</b>' : 'Your other characters have <b>' + nf(a) + '</b>') + '</p>'; }
    }).catch(function () { if (n === HPN) el.innerHTML = '<p class="hp-wait">Could not load this item. Check your connection.</p>'; });
  }
  // wide screens (1280 px and up): the list narrows beside the panel so Type, Item level and Price stay in sight (board
  // 13 Dec); the row you clicked stays where it was on screen. Narrower: the panel lies over the list.
  function hpSide(on) {
    var want = !!on && innerWidth >= 1280 && !phone(), h = document.documentElement;
    if (h.classList.contains('hp-side') === want) return;
    var row = document.querySelector('.hp-cur'), t0 = row ? row.getBoundingClientRect().top : 0;
    h.classList.toggle('hp-side', want);
    if (row) scrollBy(0, row.getBoundingClientRect().top - t0);
  }
  function hpHide() {
    if (!HP || HP.hidden) return;
    HPN++; HPpushed = false;
    HP.classList.remove('on'); HP.previousSibling.classList.remove('on');
    hpSide(false);
    document.documentElement.classList.remove('hp-lock');
    document.querySelectorAll('.hp-cur').forEach(function (a) { a.classList.remove('hp-cur'); });
    var el = HP, done = function () { if (!el.classList.contains('on')) { el.hidden = true; el.previousSibling.hidden = true; } };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else setTimeout(done, 230);
    if (HPfrom && document.contains(HPfrom)) HPfrom.focus({ preventScroll: true });
    HPfrom = null;
  }
  function hpClose() { if (!HP || HP.hidden || !HP.classList.contains('on')) return; if (HPpushed && history.state && history.state.hp) { HP.classList.remove('on'); history.back(); } else hpHide(); }   // (Back: popstate hides it)
  if (root) {
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest('a[href]');
      var m = a && !a.closest('.hp-foot') && /^\/item\/(\d+)(\/[^?#]*)?$/.exec(a.getAttribute('href'));
      if (m && !(mm && KIND === 'item' && +m[1] === +mm[1] && !a.closest('.hp'))) { e.preventDefault(); hpOpen(+m[1], a.closest('.hp') ? null : a); return; }
      if (HP && !HP.hidden && !HP.contains(e.target) && !e.target.closest('.hp-scrim, .ws-npc, .ws-search, .hq-toast')) hpClose();   // a click outside
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && HP && !HP.hidden && !document.querySelector('.ws-search:not([hidden])')) { e.preventDefault(); hpClose(); } });
    addEventListener('popstate', function (e) { if (HP && !HP.hidden && !(e.state && e.state.hp)) hpHide(); });
    addEventListener('resize', function () { if (HP && HP.classList.contains('on')) hpSide(true); });
  }

  // ------------------------------------------------------------------ start
  if (DUNGEONS) {   // Dungeons (wowf.io idea #8): which boss drops beat what you wear, judged exactly like the Items pages
    window.wsWornUps = function (ids, sets) {   // (sets(ups): the same once the sets your Best gear takes whole are known, when that adds one)
      return new Promise(function (ok) { game(ok); setTimeout(ok, 4000); }).then(function () {
        if (!GAME) return null;
        var sh = {}; ids.forEach(function (i) { sh[i % 100] = 1; });
        return Promise.all([verdictData(), wornData()].concat(Object.keys(sh).map(function (n) {
          return fetch('/item/data/i' + (n < 10 ? '0' : '') + n + '.json').then(function (r) { return r.json(); }).catch(function () { return {}; });
        }))).then(function (r) { return bagData(r[0], r[1]).then(function () { return r; }); }).then(function (r) {
          var W = r[0], WORN = r[1] || {}, all = {}, me = W && mySpec(W.W || {}), out = {};
          if (!me) return null;
          r.slice(2).forEach(function (d) { for (var k in d) all[k] = d[k]; });
          ids.forEach(function (id) {
            var x = all[id]; if (!x || !SLOTS[x.inv] || !(x.c === 2 || x.c === 4)) return;
            var J = judge(x, W, WORN, me);
            if (J.lab) out[id] = { lab: J.lab, wi: J.mate ? J.mate.nm : '', by: J.vs.e ? J.vs.e.n + (J.vs.plus ? ' and ' + J.vs.plus.n : '') : '', mine: J.mine, vsc: J.vsc, emp: !J.vs.e || J.lab === 'fills an empty slot', rl: (J.c && J.c.level) || x.rl || 0 };   // (rl: the level it is scored at, when you can wear it)
          });
          // (no upgrade by itself, but with the rest of its set: jj Gear's Dungeons page does the same, ns.Judge)
          if (sets) setSteps(ids, W, WORN, me).then(function (st) {
            var l = ids.filter(function (id) { return st[id] && !out[id]; });
            l.forEach(function (id) { var s = st[id], n = s.left.length; out[id] = { lab: WSGEAR.fmtGain(s.pct) + ' as a set', set: stepWords(s) + ' (' + listAnd(stepRest(s, id).map(function (o) { return o.x.n; })) + ')', sid: s.sid, all: s.now - s.old, wi: '', by: '', mine: s.old + (s.now - s.old) / n, vsc: s.old, emp: false, rl: 0 }; });
            ids.forEach(function (id) { if (st[id] && out[id] && !out[id].sid) out[id].part = st[id].sid; });   // (an upgrade by itself too: its gain is in the set's)
            if (l.length) sets({ me: me, ups: out });
          });
          return { me: me, ups: out };
        });
      });
    };
    return;
  }
  if (/^\/waylaid-crates\//.test(location.pathname)) {   // Waylaid Crates (crates.js) draws with these helpers
    if (window.wsCrates) wsCrates({ root: root, esc: esc, coin: coin, ic: ic, prices: function () { return prices(); }, unitCost: unitCost, recipeIdx: recipeIdx, myFac: myFac,
      houseName: houseName, ago: ago, game: game, getGame: function () { return GAME; } });
    return;
  }
  if (/^\/camping\//.test(location.pathname)) {   // Camping (camping.js) draws with these helpers
    if (window.wsCamping) wsCamping({ root: root, esc: esc, coin: coin, ic: ic, prices: function () { return prices(); }, unitCost: unitCost, recipeIdx: recipeIdx, myFac: myFac, houseName: houseName, ago: ago, game: game,
      siteChar: siteChar, me: mySpec, clsName: function (c) { return CNAME[CLS[c]]; }, specName: specName });
    return;
  }
  if (!mm) { listPage(); return; }
  fetch(shard(+mm[1])).then(function (r) { return r.json(); }).then(function (d) {
    var x = d[mm[1]];
    if (!x) { root.innerHTML = '<div class="hq hd"><h1 class="hq-404">Nothing with the number ' + esc(mm[1]) + '</h1><span class="hd-findwrap">' + findBox() + '</span></div>'; wireFind(); return; }
    var want = '/' + KIND + '/' + x.id + '/' + x.sl; if (location.pathname.replace(/\/$/, '') !== want) history.replaceState(null, '', want + location.search + location.hash);
    if (KIND !== 'item') { recipePage(x); return; }
    if (!x.rt || !window.wsRoute) { itemPage(x); return; }
    var go = function () { if (go) { go = null; itemPage(x); } };   // (your own route is a small file; not longer than a moment)
    wsRoute().then(function (d) { OWN = d; if (go) go(); }); setTimeout(function () { if (go) go(); }, 900);
  }).catch(function () { root.innerHTML = '<div class="hq"><p>Could not load this page. Check your connection and reload.</p></div>'; });
})();
