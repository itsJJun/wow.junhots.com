/* Quest pages (3 Dec, Jun: "our own info page, better than Wowhead"). /quest/<id>/<slug> is this one page: it reads
   /quest/data/q<id % 100>.json (scripts/quest_pages.py: the Level route's own data) and draws the quest:
   world map with numbered places, one card per step with its own map (zoom down to the game's minimap, drag, wheel),
   pins and spawn dots copy a /way or the coordinates (click or right-click, tap on phones), step card and world pin
   light up together, rewards in the game's tooltip look, chain, the game's quest text. Your game files (jj Snapshot)
   add what's done and how far you are. /quest/ alone is the Find page. */
(function () {
  var MP = '/level-route/data/maps/', QD = '/quest/data/', AR = 2 / 3, TS = 533.3333333, ZOOMS = [0, 1, 2, 4, 8], RW = 668 / 560;
  var CONT = { 0: [1415, 'Eastern Kingdoms', -16000, 7466.6, -19199.9, 16000], 1: [1414, 'Kalimdor', -11733.3, 12799.9, -19733.2, 17066.6] };
  var ICON = 'https://wow.zamimg.com/images/wow/icons/medium/', NPCPIC = 'https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-';
  var root = document.getElementById('qp'); if (!root) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var f1 = function (v) { return (+v).toFixed(1); }, f2 = function (v) { return (+v).toFixed(2); }, cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var nf = function (n) { return Number(n).toLocaleString('en-US'); };
  // a person past the zone map's edge (the game draws them on the edge: Sebastian Jurgens' oil rig, 13 Dec)
  var offMap = function (u, v) { return u < 0 || u > 100 || v < 0 || v > 100; };
  var THIN = matchMedia('(max-width: 760px)');   // (quest.css hides the list's Req and XP there)
  var FAC = { H: 'Horde', A: 'Alliance' }, MINI = null, INDEX = null, Q = null, GAME = null, STEPS = [];
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function myFac() { if (GAME && GAME.fac) return GAME.fac; return window.WSNPC && WSNPC.fac ? WSNPC.fac() : null; }
  var slugify = function (s) { return String(s).toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'quest'; };
  var qurl = function (id, name) { return '/quest/' + id + '/' + slugify(name || '') ; };
  var qlink = function (p) { return '<a class="hq-ql" href="/quest/' + p[0] + '/' + p[2] + '">' + esc(p[1]) + '</a>'; };
  function coin(c) {
    c = Math.round(c || 0); var g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100;
    return '<span class="coin">' + (g ? '<span class="g">' + g + '<span class="u"></span></span>' : '') + (s ? '<span class="s">' + s + '<span class="u"></span></span>' : '') + (k && !g ? '<span class="c">' + k + '<span class="u"></span></span>' : '') + '</span>';
  }
  var TICK = '<svg class="hq-tick" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.6 6.3 12.2 13.6 3.8"/></svg>';
  function warn(t) { return '<span class="hq-warn"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.6 15 14H1z"/><path class="x" d="M8 6v3.6M8 11.4v.4"/></svg>' + t + '</span>'; }
  function disc(n, c) { return '<b class="hq-disc ' + (c || '') + '">' + esc(n) + '</b>'; }
  function hv(label, card, cls) { return '<span class="hq-hv" tabindex="0"><span class="' + (cls || 'hq-it') + '">' + label + '</span><span class="hq-card" role="tooltip">' + card + '</span></span>'; }
  function ic(name, cls) { return name ? '<img class="' + (cls || 'hq-ic') + '" src="' + ICON + esc(name) + '.jpg" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">' : '<span class="' + (cls || 'hq-ic') + ' none"></span>'; }
  // nobody's picture: the ring holds the step's own mark ("!" gives it, "?" takes it, a skull for a fight), never an empty ring
  function mark(k) { return '<span class="hq-por sym"><img src="/assets/ui/' + ({ give: 'hl-quest.png', turn: 'hl-turnin.png' }[k] || 'skull.webp') + '" alt=""></span>'; }
  window.hqMark = function (img) { img.outerHTML = mark(img.dataset.k); };
  function por(d, k) { return d ? '<img class="hq-por" data-k="' + (k || '') + '" src="' + NPCPIC + d + '.jpg" alt="" loading="lazy" onerror="hqMark(this)">' : mark(k); }
  // a name with a hover card: NPCs the site knows get the site's own card (map, town), other mobs a small card here
  function who(x) {
    if (x.h) return '<span class="hq-hn" data-npc="' + x.id + '" tabindex="0">' + esc(x.n) + '</span>';
    if (x.o || !x.lv) return '<span class="hq-plain">' + esc(x.n) + '</span>';
    return hv(esc(x.n), '<span class="hq-ch">' + por(x.d) + '<span><b class="w">' + esc(x.n) + '</b><small>' + (x.e ? '<span class="hq-elite">Elite</span> · ' : '') + lvs(String(x.lv).split(/[-–]/).pop(), 'Level ' + esc(x.lv)) + '</small></span></span>', 'hq-hn');
  }
  // a level in the game's colour for you (site.js WSLV, 16 Dec); plain when the site doesn't know your level
  function lvs(lv, t) { return window.WSLV ? WSLV.span(lv, t) : t; }
  function yd(n) { return n ? nf(n) + ' yd' : 'close by'; }   // (yards are told in steps of 50: "0 yd", 331 quests)
  function far(f) { return f[2] ? 'Straight line from the flight point' : 'On foot from the flight point'; }   // (24 Dec: quest_flight.py, the shortest way on our own walking map)
  function flyLine(f) {
    if (!f) return '';
    var me = (Q && Q.f) || myFac(), i = me === 'A' ? 1 : 0;   // an Alliance quest: only the Alliance's flight (23 Dec: "Fly to Flame Crest" in Elwynn Forest)
    if (me && f[i]) return '<span class="hq-fly"><img src="/assets/ui/flight.png" alt=""><span class="hq-flyt"><span>Fly to <b>' + esc(f[i][0]) + '</b></span> <i title="' + far(f[i]) + '">' + yd(f[i][1]) + '</i></span></span>';
    if (f[0] && f[1] && f[0][0] === f[1][0]) return '<span class="hq-fly"><img src="/assets/ui/flight.png" alt=""><span class="hq-flyt"><span>Fly to <b>' + esc(f[0][0]) + '</b></span> <i title="' + far(f[0]) + '">' + yd(f[0][1]) + '</i></span></span>';
    return '<span class="hq-fly"><img src="/assets/ui/flight.png" alt=""><span class="hq-flyt">' + [1, 0].filter(function (j) { return f[j]; }).map(function (j, k) { return '<span class="hq-2l">' + (k ? 'or' : 'Fly to') + ' <b>' + esc(f[j][0]) + '</b> <i>(' + (j ? 'Alliance' : 'Horde') + ')</i></span>'; }).join(' ') + '</span></span>';
  }

  // ------------------------------------------------------------------ data
  function shard(id) { var n = id % 100; return QD + 'q' + (n < 10 ? '0' : '') + n + '.json'; }
  var mm = /^\/quest\/(\d+)/.exec(location.pathname);
  fetch(MP + 'mini.json').then(function (r) { return r.json(); }).then(function (d) {
    MINI = d; for (var m in MINI.t) MINI.t[m] = new Set(MINI.t[m]);
    document.querySelectorAll('.hq-map').forEach(drawMap);
  });
  if (!mm) { findPage(); return; }
  fetch(shard(+mm[1])).then(function (r) { return r.json(); }).then(function (d) {
    Q = d[mm[1]];
    if (Q) (Q.o || []).forEach(function (o) { if (o.src) o.src = o.src.filter(function (s, i, l) { return l.findIndex(function (t) { return t.n === s.n; }) === i; }); });   // (a name once: "Bernard Gump, Felicia Gump, Bernard Gump")
    if (!Q) { root.innerHTML = '<div class="hq"><h1 class="hq-404">No quest ' + esc(mm[1]) + '</h1>' + findBox() + '</div>'; wireFind(); return; }
    var want = qurl(Q.id, Q.n); if (location.pathname.replace(/\/$/, '') !== want) history.replaceState(null, '', want + location.search + location.hash);
    // (your own route is a small file: the page waits for it a moment, so the line doesn't change under your eyes)
    var go = function () { if (go) { go = null; render(); game(); ownRoute(); } };
    if (window.wsRoute) { wsRoute().then(function (r) { OWN = r; if (go) go(); }); setTimeout(function () { if (go) go(); }, 900); } else go();
  }).catch(function () { root.innerHTML = '<div class="hq"><p>Could not load this quest. Check your connection and reload.</p></div>'; });

  // ------------------------------------------------------------------ steps
  function obPts(o) { return (o.sp || []).filter(function (s) { return s[0] && s[1] && s[1].length; }); }
  function inDun(o) { return (o.sp || []).length && !obPts(o).length; }
  // all kills of a quest. Steps with the same monsters fill up together: the longest one counts (23 Dec: five scarabs from the same beetles were "about 1023
  // kills"). Where two steps share only some of them, the rest is extra; steps that share none add up (board's rule). No total when a step doesn't say how many
  function killTotal(q) {
    var l = [], r = { n: 0, est: false, elite: false }, part = false;
    q.o.forEach(function (o) {
      var kk = o.k === 'k' && !o.nk, x = o.k === 'i' ? kills(o) : null, n = kk ? o.c : x ? x.n : 0, src = (o.src || []).filter(function (s) { return !s.o; });
      if (kk && !o.c) part = true;
      if (!n) return;
      if (x && !x.sure) r.est = true;
      if (kk ? src.some(function (s) { return s.e; }) : x.e) r.elite = true;
      l.push({ n: n, ids: src.map(function (s) { return s.id || s.n; }) });
    });
    l.sort(function (a, b) { return b.n - a.n; });
    if (!part) l.forEach(function (t, i) {
      var f = 0; l.slice(0, i).forEach(function (u) { var c = t.ids.filter(function (m) { return u.ids.indexOf(m) >= 0; }).length; f = Math.max(f, c / Math.min(t.ids.length, u.ids.length) || 0); });
      r.n += Math.round(t.n * (1 - f));
    });
    return r;
  }
  function kills(o) {   // about how many kills for an item drop: count / (chance x average count), of the first monster the step names
    var s = (o.src || []).filter(function (x) { return !x.o && x.p; })[0];
    if (!s || !o.c || o.src[0].o && (o.src[0].p || 0) >= 3 * s.p) return null;   // (a chest gives it far more often: no count of kills)
    return { n: Math.ceil(o.c / (s.p / 100 * (s.a || 1))), sure: s.p >= 100 && (s.a || 1) === 1, p: s.p, a: s.a || 1, e: !!s.e, qo: s.qo };
  }
  function doorOf(g) { return '<span class="hq-q">Door: ' + esc(g.ez || '') + ' <span class="hq-num">' + Math.round(g.ent[1]) + ', ' + Math.round(g.ent[2]) + '</span></span>'; }
  function whole(n) { return n.replace(/:.*/, '').replace(/^(Lower|Upper) (?=Blackrock)/, ''); }   // ("Stratholme: Undead" = Stratholme)
  // the parts of its dungeon a quest needs, in the order of its steps ("Stratholme: Living and Undead": The Medallion of Faith). Its own part stays when nothing says otherwise
  function partsOf(q) {
    var l = [], own = whole(q.dn.n), add = function (n) { if (whole(n) === own && l.indexOf(n) < 0) l.push(n); };
    [q.s].concat(q.o, [q.t]).forEach(function (w) { if (!w) return; if (w.dg) add(w.dg.n); else if (w.in || w.c !== undefined && inDun(w)) add(q.dn.n); });
    if (l.indexOf(q.dn.n) > 0) { l.splice(l.indexOf(q.dn.n), 1); l.unshift(q.dn.n); }
    return l.length ? l : [q.dn.n];
  }
  function and(l) { return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]; }
  function partNames(l) { return l.length < 2 ? l[0] : /Blackrock Spire$/.test(l[0]) ? and(l.map(function (n) { return n.split(' ')[0]; })) + ' Blackrock Spire' : l[0].split(': ')[0] + ': ' + and(l.map(function (n) { return n.split(': ')[1]; })); }
  // a dungeon quest the Dungeons page doesn't list: the one dungeon its people and steps are in ("Alcaz Prison", it said "Dungeon")
  function inName(n) { return 'Inside ' + esc(n.replace(/^The /, 'the ')); }
  function oneDun(q) {
    var l = [];
    [q.s].concat(q.o, [q.t]).forEach(function (w) { if (w && w.dg) [w.dg.n].concat(w.dg.m || []).forEach(function (n) { if (l.indexOf(n) < 0) l.push(n); }); });
    return l.length === 1 ? l[0] : '';
  }
  function dslug(n) { return Q.dn && n === Q.dn.n ? Q.dn.s : n.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-'); }
  function buildSteps() {
    var q = Q, st = [], dn = q.dn, s = q.s, t = q.t;
    var same = t && s && t.id && t.id === s.id && t.k === s.k;
    // a dungeon's own name; the part as well when the whole quest is in one (Aurius is behind the other gate of Stratholme than the medallion: then "Stratholme")
    var split = dn && [s, t].concat(q.o).some(function (w) { return w && w.dg && w.dg.n !== dn.n && whole(w.dg.n) === whole(dn.n); });
    function inOwn() { return split ? whole(dn.n) : dn.n; }
    function place(w, give) {
      var x = { kind: give ? 'give' : 'end', w: w };
      var own = !w.dg && q.dn, dn = w.dg || q.dn;   // (w.dg: inside a dungeon on a quest that is none, or in another part of it, scripts/quest_inside.py)
      if (w.in && dn) {
        x.ins = dn; x.zone = own ? inOwn() : whole(dn.n); if (own || q.dn && whole(dn.n) === whole(q.dn.n)) x.dun = 1;
        if (dn.ent) { x.map = { um: dn.ent[0], u: dn.ent[1], v: dn.ent[2], zi: 2, zn: dn.ez || '', pin: 'door', way: dn.n + ' entrance' }; x.pin = dn.pin; x.fly = dn.fly; }
      } else if (w.um) {
        x.zone = w.z; x.map = { um: w.um, u: w.x, v: w.y, zi: 2, zn: w.z, pin: give ? 'give' : 'end', way: w.n }; x.pin = w.pin; x.fly = w.fly;
        if (give && w.sp) { x.map.dots = w.sp; x.map.dk = 'mob'; x.map.zi = 1; delete x.map.pin; }   // (every spot of the monsters that drop it, as on a step to collect)
      } else x.zone = w.z || '';
      return x;
    }
    if (s) { var a = place(s, true); a.n = same ? '1·' + (q.o.length + 2) : '1'; a.same = same; st.push(a); }
    q.o.forEach(function (o, i) {
      var p = obPts(o), x = { kind: 'ob', o: o, n: String(i + 2) };
      if (p.length && !o.dg) {
        var z = p[0]; x.zone = (MINI_NAME[z[0]] || ''); x.zi = 0;
        x.map = { um: z[0], u: o.ctr ? o.ctr[1] : z[1][0], v: o.ctr ? o.ctr[2] : z[1][1], zi: z[1].length > 4 ? 1 : 2, zn: x.zone, dots: z[1], dk: dotKind(o), way: o.n };
        if (z[1].length <= 4) { x.map.pin = 'obj'; x.map.u = z[1][0]; x.map.v = z[1][1]; delete x.map.dots; }
        x.pin = z[2] || o.pin; x.fly = o.fly;
      } else if (o.dg || inDun(o) && dn) {   // (o.dg: in another dungeon or raid than the quest's own, scripts/quest_inside.py)
        var dg = o.dg || dn, else_ = o.dg && !(dn && dn.n === o.dg.n); x.ins = dg; x.zone = else_ ? whole(dg.n) : inOwn(); if (!else_ || dn && whole(dg.n) === whole(dn.n)) x.dun = 1;
        if (dg.ent) { x.map = { um: dg.ent[0], u: dg.ent[1], v: dg.ent[2], zi: 2, zn: dg.ez || '', pin: 'door', way: dg.n + ' entrance' }; x.pin = dg.pin; x.fly = dg.fly; }
      }
      st.push(x);
    });
    if (t && !same) { var e = place(t, false); e.n = String(q.o.length + 2); st.push(e); }
    if (!q.o.length && st.length === 2 && st[1].n === '3') st[1].n = '2';
    if (same && !q.o.length) st[0].n = '1';
    st.forEach(function (x) { if (x.dun || x.ins) x.cls = 'dun'; });
    // two gates of one dungeon in one quest: every step says which (The Medallion of Faith)
    st.forEach(function (x) { x.gate = x.kind === 'ob' && x.ins && x.ins.ent && st.some(function (y) { return y.ins && y.ins.ent && whole(y.ins.n) === whole(x.ins.n) && String(y.ins.ent) !== String(x.ins.ent); }); });
    return st;
  }
  var MINI_NAME = {};
  function dotKind(o) { return (o.src || []).some(function (x) { return x.o; }) && !(o.src || []).some(function (x) { return !x.o; }) ? 'herb' : (o.k === 'e' || o.k === 'o' ? 'spot' : 'mob'); }

  // ------------------------------------------------------------------ page
  // Somebody who stands in both sides' lands (scripts/quest_lands.py): your side's place; both without a character; the fair's people where the fair is now or next
  function land(w) {
    if (!w || !w.os) return w;
    var r = Object.assign({}, w), me = myFac(), at = Q.wh === 'df' ? (window.wsWhen ? wsWhen('df').land : '') : me === 'H' ? 'M' : me === 'A' ? 'E' : '';
    if (at === 'M') { delete r.al; return Object.assign(r, w.os); }
    if (!at) { r.fly = [w.os.fly && w.os.fly[0], w.fly && w.fly[1]]; r.two = w.os; }
    return r;
  }
  function render() {
    var q = Q;
    if (!q.raw) q.raw = [q.s, q.t];
    q.s = land(q.raw[0]); q.t = land(q.raw[1]);
    MINI_NAME = q.zn || {};
    STEPS = buildSteps();
    var dn = q.dn, tags = [], DPARTS = dn ? partsOf(q) : null, ONE = !dn && q.ty === 'Dungeon' ? oneDun(q) : '';
    var meLv = window.WSLV ? WSLV.me() : 0, rl = q.fr ? q.fr[0] : q.rl > 1 || q.lv < 6 ? q.rl : 0, why = q.fr ? esc(q.fr[3]) + ', a quest before this one, needs level ' + rl : '';
    // (a quest whose own level says less than what you need for it: "Level 1 · needs 12", "Level -1 · needs 20"; the Quests list says "from 12" too)
    if (rl && q.lv < rl) tags.push('<span' + (meLv && rl > meLv ? ' class="qc-red"' : '') + (why || meLv && rl > meLv ? ' title="' + (why || 'Above your level (' + meLv + ')') + '"' : '') + '>From level\u00a0' + rl + '</span>');
    else tags.push(lvs(q.lv, 'Level ' + q.lv) + (rl ? ' <i>· ' + (meLv && rl > meLv ? '<span class="qc-red" title="' + (why || 'Above your level (' + meLv + ')') + '">needs ' + rl + '</span>' : why ? '<span title="' + why + '">needs ' + rl + '</span>' : 'needs ' + rl) + '</i>' : ''));
    if (dn) tags.push('<a class="hq-dtag" href="/dungeons/#' + esc(dslug(DPARTS[0])) + '">' + esc(partNames(DPARTS)) + '</a>');
    else if (q.ty) tags.push(ONE ? '<a class="hq-dtag" href="/dungeons/#' + esc(dslug(ONE)) + '">' + esc(ONE) + '</a>' : '<span class="hq-ttag">' + esc(q.ty) + '</span>');
    tags.push(q.f ? FAC[q.f] + ' only' : 'Horde and Alliance');
    if (q.c) tags.push(esc(q.c.join(', ')) + ' only');
    if (q.e && !dn) tags.push('<span class="hq-elite">Group quest</span>');
    var h = '<div class="hq">' +
      '<div class="hq-crumb"><a class="hq-cr" href="/quest/">Quests</a>' + (dn ? ' / <a class="hq-cr" href="/dungeons/#' + esc(dslug(DPARTS[0])) + '">' + esc(partNames(DPARTS)) + '</a>' : (STEPS[0] && STEPS[0].zone ? ' / <span>' + esc(STEPS[0].zone) + '</span>' : '')) + '</div>' +
      '<header class="ws-ph hq-head hq-one"><span class="ws-crest" aria-hidden="true"><img class="flat" src="/assets/ui/hl-quest.png" alt=""></span><div><h1>' + esc(q.n).replace(/[\w’']+(?:-[\w’']+)+/g, function (w) { return w.length < 15 ? '<span class="hq-nw">' + w + '</span>' : w; }) + '</h1>' +
      '<p class="hq-meta ws-pl">' + tags.map(function (t) { return t.length < 60 || t.charAt(0) === '<' ? '<span class="hq-t1">' + t + '</span>' : t; }).join(' <i>·</i> ') + '</p></div>' +
      '<span class="hq-acts"><button type="button" class="hq-share" data-copy="' + esc(location.origin + qurl(q.id, q.n)) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>Copy link</button>' + findBox() + '</span></header>' +
      '<div class="hq-top">' + worldFig() + '<div class="hq-sum">' + summary() + '</div></div>' + tips() +
      '<div class="hq-rule"></div><div class="hq-steps">' + STEPS.map(stepHtml).join('') + '</div><div class="hq-rule"></div>' +
      rewards() + chain() + twins() + text() +
      '<p class="hq-srcs"><a href="/about/" title="Quest data: Forever\'s own quest list and text; the steps, who gives and takes a quest, and "What to do": QuestieDB, the Level route. Counts, drop chances: Classic 1.12 data (CMaNGOS), Forever may differ. Flight distances: on foot, from our own walking map of the game\'s ground.">Sources</a> · <button type="button" data-ws-feedback>Something wrong?</button></p>' +
      '</div><div class="hq-menu" role="menu" hidden></div><div class="hq-toast" role="status" hidden></div>';
    root.innerHTML = h;
    document.title = q.n + ' · Quest · WoW Forever · jjWoW';
    wireFind(); drawWorld();
    document.querySelectorAll('[data-chall]').forEach(function (b) { b.addEventListener('click', function () {
      var l = document.getElementById('hqChain'), c = l.classList.toggle('clip'), all = document.querySelector('.hq-call');
      if (all) all.textContent = c ? 'Show all ' + l.querySelectorAll('.hq-crow').length + ' quests' : 'Show fewer'; }); });
    document.querySelectorAll('.hq-map').forEach(drawMap);
  }
  // somebody else for each side, or one person in both lands, and no character: both names, "your city" (scripts/quest_lands.py)
  var CITIES = /^(Stormwind City|Ironforge|Darnassus|Orgrimmar|Thunder Bluff|Undercity)$/;
  function names(w) { if (!w.two || !w.two.n) return w.n; var a = w.n.split(' ')[0] + ' ', b = w.two.n; return w.n + ' or ' + (b.indexOf(a) === 0 ? b.slice(a.length) : b); }
  function zoneOf(x) { var o = x.w && x.w.two; return !o || !o.z || o.z === x.zone ? x.zone : CITIES.test(o.z) && CITIES.test(x.zone) ? 'your city' : x.zone.replace(/ City$/, '') + ' or ' + o.z.replace(/ City$/, ''); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function summary() {
    var q = Q, st = STEPS, h = '';
    var zones = [], dunIn = 0, out = 0;
    st.forEach(function (x) { if (x.dun) dunIn++; else out++; if (x.zone && zones.indexOf(zoneOf(x)) < 0) zones.push(zoneOf(x)); });
    var home = st[0] && st[0].same ? st[0] : st[st.length - 1] || {}, ans, obs = st.filter(function (x) { return x.kind === 'ob'; });
    var bgs = obs.map(function (x) { return x.o && Array.isArray(x.o.it) ? x.o.it[0] : ''; }).filter(function (n, i, l) { return n && l.indexOf(n) === i; });
    if (bgs.length) zones = [bgs.length > 1 ? bgs.length + ' battlegrounds' : bgs[0]].concat(zones.length > 2 ? [zones.length + ' zones'] : zones);   // (a mark is won in a battleground, handed in elsewhere)
    if (q.dn) {
      var oin = obs.filter(function (x) { return x.dun; }).length, oout = obs.length - oin;
      ans = !oout ? inName(partNames(partsOf(q))) : !oin ? (st[0].dun ? 'Mostly outside the dungeon' : 'Outside the dungeon') : 'Inside and outside the dungeon';
    } else if (!obs.length) ans = st.length > 1 && st[1].w && (st[1].zone || st[1].w.n) ? (st[1].zone && st[1].zone !== st[0].zone ? 'Take it to ' + esc(zoneOf(st[1])) : (st[1].w.k === 'o' ? 'Take it to ' : 'Talk to ') + esc(names(st[1].w))) : st.some(function (x) { return x.w && x.w.n; }) ? (st[0].same && st[0].w && st[0].w.k === 'o' ? (/\b(present|gift)\b/i.test(st[0].w.n) ? 'Just open it' : 'Just a click') : 'Just a talk') : 'Not much known yet';
    else if (oneDun(q) && obs.every(function (x) { return x.o.dg; })) ans = inName(oneDun(q));   // (one form for every dungeon quest: the work is in there, who gives it may stand outside)
    else if (q.o[0].k === 't') { var en = st[st.length - 1].w; ans = st[0].same || !en ? 'One task, then come back' : 'One task, then on to ' + esc(st[st.length - 1].zone && st[st.length - 1].zone !== st[0].zone ? zoneOf(st[st.length - 1]) : names(en) || 'someone we don’t know yet'); }
    else if (home.w && home.w.n && obs.every(function (x) { return x.o.k === 'i' && (x.o.it === 1 || x.o.it === 2 || x.o.bu || x.o.mk) && !x.zone && !x.ins; }))   // ("All in Ironforge": the axes are made or bought elsewhere)
      ans = 'Bring ' + (obs.length > 1 || obs[0].o.c > 1 ? 'them' : 'it') + ' to ' + esc(names(home.w));
    else if (!zones.length) ans = 'We don’t know where yet';   // (no place on any step: it said "0 zones")
    else if (bgs.length) ans = 'In ' + zones.map(esc).join(' and ');
    else ans = zones.length === 1 ? 'All in ' + esc(zones[0]) : zones.length === 2 ? cap(esc(zones[0])) + ' and ' + esc(zones[1]) : zones.length + (st.some(function (x) { return x.o && x.o.dg; }) ? ' places' : ' zones');
    h += '<p class="hq-who" id="hqWho" hidden></p><p class="hq-ans">' + ans + '</p>' +
      // (36 quests, the Hinterlands and Feralas Missions. Board, 23 Dec, twice: they stay listed, because only Questie's data says this; Blizzard's own file holds them with text, XP and rewards)
      (/no longer available within the game/.test(q.ot || '') ? '<p class="hq-gone">This quest may no longer be in the game: Blizzard’s data still lists it, another database says it is gone.</p>' : '') + (q.ig ? '<p class="hq-gone hq-ig">Get it as <a href="/quest/' + q.ig[1] + '/' + q.ig[3] + '">' + esc(q.ig[2]) + '</a> from ' + esc(q.ig[4]) + '. ' + esc(q.ig[0]) + ' did not give this one in the game (seen ' + q.ig[5] + ').</p>' : '') + '<dl class="hq-dl">';
    var kl = killTotal(q), k = kl.n, est = kl.est, elite = kl.elite;
    h += '<dt id="hqDoneT" hidden>Done</dt><dd id="hqDoneD" hidden></dd>';
    if (q.wh && window.wsWhen) { var wh = wsWhen(q.wh); h += '<dt>Only during</dt><dd class="hq-wh">' + esc(wh.name) + (wh.when ? '<br><span class="hq-q">' + wh.when + '</span>' : '') + '</dd>'; }   // (scripts/quest_when.py)
    if (q.rn) h += '<dt>You need</dt><dd>' + q.rn.map(standing).join('<br>') + '</dd>';
    if (k) h += '<dt>' + (elite ? 'Elite kills' : 'Kills') + '</dt><dd>' + (est ? 'about ' : '') + nf(k) + '</dd>';
    if (zones.length > 1 && bgs.length < 2 && !/^\d+ (places|zones)$/.test(ans)) h += '<dt>Places</dt><dd>' + zones.length + '</dd>';
    var items = q.rg ? q.rg.length : 0, got = [];
    if (q.xp) got.push(nf(q.xp) + ' XP'); if (q.m) got.push(coin(q.m)); if (items) got.push(items + (items === 1 ? ' item' : ' items')); if (q.rc) got.push('pick 1 of ' + q.rc.length);
    if (got.length) h += '<dt>You get</dt><dd>' + got.join(' · ') + '</dd>';
    if (q.rp) h += '<dt>Reputation</dt><dd>' + q.rp.map(function (r) { return esc(r[0]) + ' ' + (r[1] < 0 ? '−' : '+') + nf(Math.abs(r[1])); }).join('<br>') + '</dd>';
    h += '</dl>';
    if (q.wh === 'wg') h += '<p class="hq-gone hq-src">The December 25 start comes from Classic 1.12 data; on Forever it may differ.</p>';
    return h + '<div class="hq-you">' + routeLine() + '</div>';
  }
  // your own route's level, or why it leaves the quest out (site.js wsRoute, scripts/quest_route_own.py); without a character the middle of all our routes
  var OWN = null;
  function routeLine() {
    var q = Q, r = OWN && !(q.f && q.f !== myFac()) ? OWN : null, i = String(q.id), go = '<a class="hq-go" href="/level-route/">Open in route ›</a>';
    if (r && r.q[i]) { var l = r.q[i]; return '<span><b>On your route</b> at level ' + (l.pop ? l[0] + ', done at ' + l[1] : l) + '</span>' + go; }
    if (r) {
      var ql = function (n, id) { return '<a href="' + (id ? qurl(id, n) : '/quest/?q=' + encodeURIComponent(n)) + '">' + esc(n) + '</a>'; };   // (one of several of that name: the list shows them)
      var m = r.m[i], w = m && m.pop ? m : null, x = r.x[i] != null ? r.t[r.x[i]] : null, need = typeof x === 'string' && /^Needs (.+) (\d+), the route/.exec(x), why = '';
      if (w) m = w[0];
      if (m != null && m >= 0) why = (w ? 'Together with ' + ql(w[1], w[2]) + (w[3] ? ' and the quests before it,' : ',') + ' it' : 'It') + (m ? ' would make the way to 60 about ' + m + '\u00a0min longer' : ' would not get you to 60 sooner');
      else if (x && x.pop) why = x[0] + ql(x[1], x[2]) + esc(x[3]);
      else if (x && !(need && GAME && skill(need[1]) >= +need[2])) why = esc(x);
      return '<span class="hq-q">Not on your route' + (why ? '<br>' + why : '') + '</span>';
    }
    if (q.rt) return '<span><b>On the route</b> at level ' + Math.floor(q.rt[0]) + (q.rt[1] < q.rt[2] ? ' <i title="On ' + q.rt[1] + ' of our ' + q.rt[2] + ' routes">· some routes</i>' : '') + '</span>' + go;
    return '<span class="hq-q">Not on our level route</span>';
  }
  function skill(n) { return +(GAME.skills || {})[n] || 0; }
  function ownRoute() {
    if (window.wsRoute) wsRoute().then(function (d) { if (d === OWN || !d && !OWN) return; OWN = d; var e = document.querySelector('.hq-you'); if (e) e.innerHTML = routeLine(); });
  }
  function standing(r) {   // [faction, points needed] -> "Honored with X", and how far into it when that is not its start
    var S = [[42000, 'Exalted', 1000], [21000, 'Revered', 21000], [9000, 'Honored', 12000], [3000, 'Friendly', 6000], [0, 'Neutral', 3000]], v = r[1], s = S.filter(function (x) { return v >= x[0]; })[0];
    return (s ? s[1] : nf(v) + ' points') + ' with ' + esc(r[0]) + (s && v - s[0] > 1 ? '<br>' + nf(v - s[0]) + ' of ' + nf(s[2]) + ' points' : '');
  }
  // "Good to know" (5 Dec, Jun: "im new to the game, can you find and generate those?"): scripts/quest_tips.py writes q.tp
  // from data we hold; numbers from Classic 1.12 data are underlined and say so when you point at them
  var TIPIC = { tm: 'inv_misc_pocketwatch_01', es: 'ability_warrior_battleshout', sp: 'ability_hunter_snipershot', bd: 'inv_misc_bag_10',
    hi: 'ability_warrior_challange', tg: 'inv_scroll_03', h: 'inv_misc_note_01' };
  var TIPORD = { h: 0, tm: 1, es: 2, us: 3, sp: 4, hi: 5, bd: 6, tg: 7 };
  // where each tip comes from (board review 5 Dec: every tip shows its source on hover, none is a guess)
  var TIPSRC = { tm: 'From the quest data (Classic 1.12 time limit)', es: 'From the quest\'s own objective text', us: 'From the Forever game files: the item\'s own Use text',
    sp: 'From Questie Forever spawn spots; the come-back time is from Classic 1.12 data', hi: 'From Questie Forever monster levels', bd: 'From Classic 1.12 drop chances',
    tg: 'From our quest data: these quests ask for the same monsters', h: 'Checked by hand' };
  function clv(t) { return '<span class="hq-tipcl" tabindex="0" title="From Classic 1.12 data: on Forever it may differ">' + esc(t) + '</span>'; }
  function andList(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function tipHtml(t) {
    var x;
    if (t.k === 'tm') x = '<b>Timed.</b> You have ' + clv(t.t) + ' after you take it. If time runs out, drop it and take it again.';
    else if (t.k === 'es') x = '<b>' + esc(t.n) + '.</b> If they die, the quest fails: drop it and take it again.';
    else if (t.k === 'us') x = 'Use the <b>' + esc(t.n) + '</b>: <q>' + esc(t.t) + '</q>';
    else if (t.k === 'sp') x = 'Only one ' + (t.n.length > 1 ? 'each of ' : '') + andList(t.n.map(function (n) { return '<b>' + esc(n) + '</b>'; })) + '. If someone just killed ' + (t.n.length > 1 ? 'one' : 'it') + ', it comes back' + (t.r ? ' in about ' + clv(t.r) : ': wait near its spot') + '.';
    else if (t.k === 'hi') x = 'The monsters that drop <b>' + esc(t.i) + '</b> are level ' + esc(t.lv) + ', ' + t.d + ' above this quest. Go a few levels later, or bring a friend.';
    else if (t.k === 'bd') x = 'Hunt <b>' + esc(t.n) + '</b> for ' + esc(t.i) + ': ' + clv(t.p + '%') + ' drop. ' + esc(t.w) + ' drops it only ' + clv(t.wp + '%') + '.';
    else if (t.k === 'tg') x = 'Same monsters as ' + t.q.map(function (p) { return qlink(p) + ' <i>' + p[3] + '</i>'; }).join(', ') + (t.more ? ' and ' + t.more + ' more' : '') + '. Take ' + (t.q.length + (t.more || 0) > 1 ? 'them' : 'it') + ' too and do both in one trip.';
    else if (t.k === 'h') x = esc(t.t) + (t.s ? ' <i>' + esc(t.s) + '</i>' : '');
    else return '';
    return '<li title="' + TIPSRC[t.k] + '">' + ic(t.k === 'us' ? t.ic : TIPIC[t.k]) + '<div>' + x + '</div></li>';
  }
  function tips() {
    var tp = (Q.tp || []).slice().sort(function (a, b) { return TIPORD[a.k] - TIPORD[b.k]; });
    if (!tp.length) return '';
    return '<section class="hq-tips"><h2 class="hq-h2">Good to know</h2><ul>' + tp.map(tipHtml).join('') + '</ul></section>';
  }
  // a step that is no kill (scripts/quest_words.py): the sentence of the quest that names it, once ("Inspect the riding horses" for four horses)
  function ownWords(o) {
    var l = fill(Q.ot || '').split(/(?<=[.!?])\s+(?=[A-Z])/), w = o.n.toLowerCase().split(/[^a-z']+/).filter(function (x) { return x.length > 3; });
    var hit = l.filter(function (s) { s = s.toLowerCase(); return w.some(function (x) { return s.indexOf(x.slice(0, -1)) >= 0; }); })[0] || l[0] || '';
    if (o.c > 1) hit = l.filter(function (s) { return new RegExp('\\b' + o.c + '\\b').test(s); })[0] || hit;
    var one = Q.o.filter(function (p) { return p.nk && (p === o || (p._w = p._w || '') === hit); })[0] === o; o._w = hit; return one ? esc(hit) : '';
  }
  function stepHtml(x) {
    var o = x.o, top = '', facts = [];
    if (x.kind === 'ob') {
      var srcs = (o.src || []).slice(0, 3), name = (o.c && o.c > 1 ? '<span class="hq-cnt">' + o.c + '</span> ' : '') + esc(o.n);
      var card = '<span class="hq-ch">' + ic(o.ic) + '<span><b class="w">' + esc(o.n) + '</b><small>' + (o.qi ? 'Quest item' : o.k === 'i' ? 'Item' : '') + '</small></span></span>' +
        (srcs.length ? '<span class="hq-cl">' + (o.k === 'i' ? 'From ' : '') + srcs.map(function (s) { return esc(s.n); }).join(', ') + '</span>' : '');
      var icon = o.k === 'i' ? ic(o.ic) : o.k === 'k' && !(o.nk && (!(o.src[0] || {}).d || o.dg || /\b(Credit|Marker|Trigger)\b/.test(o.src[0].n))) ? por((o.src[0] || {}).d) : '<span class="hq-ic sym">' + (o.k === 'e' ? '◎' : '✦') + '</span>';
      var title = o.k === 'i' ? (o.c > 1 ? '<span class="hq-cnt">' + o.c + '</span> ' : '') + hv(esc(o.n), card) : o.k === 'k' ? (o.c > 1 ? '<span class="hq-cnt">' + o.c + '</span> ' : '') + (srcs[0] ? who(Object.assign({}, srcs[0], { n: o.n })) : esc(o.n)) : (o.c > 1 ? '<span class="hq-cnt">' + o.c + '</span> ' : '') + esc(o.n);
      var sub = '';
      if (o.g) sub = o.g === 'herb' ? 'Herb · pick it with Herbalism, or buy it' : 'Ore · mine it with Mining, or buy it';
      else if (o.k === 'i' && srcs.length && srcs.some(function (s) { return s.o && s.n === o.n; })) {   // (it lies there itself: "Red Power Crystal from Red Power Crystal")
        var up = 'Pick ' + (o.c > 1 ? 'them' : 'it') + ' up', rest = srcs.filter(function (s) { return s.n !== o.n; });
        sub = !rest.length ? up : srcs[0].n === o.n ? up + ', or from ' + rest.map(who).join(', ') : 'from ' + rest.map(who).join(', ') + ', or ' + up.replace('P', 'p');
      }
      else if (o.k === 'i' && srcs.length) sub = (srcs.every(function (s) { return s.o; }) ? 'from ' : srcs.every(function (s) { return s.v; }) ? 'sold by ' : srcs.every(function (s) { return s.g; }) ? 'given by ' : 'from ') + srcs.map(who).join(', ') + ((o.src || []).length > 3 ? ' ' + hv('and ' + (o.src.length - 3) + ' more', '<span class="hq-cl">' + o.src.slice(3, 23).map(function (s) { return esc(s.n) + (s.lv ? ' <small>' + esc(s.lv) + '</small>' : ''); }).join(', ') + (o.src.length > 23 ? ' and ' + (o.src.length - 23) + ' more' : '') + '</span>', 'hq-mo') : o.vn > srcs.length ? ' and <a href="/item/' + o.id + '">other vendors</a>' : '');
      else if (o.k === 'i' && o.how) sub = esc(o.how);
      else if (o.k === 'i' && o.gv) sub = 'You get it when you take the quest';
      else if (o.k === 'i' && (o.fq || o.inn || o.mk || o.bu)) sub = [o.fq ? 'Reward from ' + o.fq.map(qlink).join(', ') : '', o.inn ? 'Inside ' + o.inn.map(esc).join(', ') : '',
        o.mk ? 'Made with ' + o.mk.map(esc).join(', ') : '', o.bu ? (o.mk ? 'or buy it' : 'Buy it at the auction house') : ''].filter(Boolean).join(o.mk && o.bu ? ', ' : ' · ');
      else if (o.k === 'i' && o.it === 3) sub = esc(fill(Q.ot));   // (nothing drops or sells it: the quest's own words say how you get it)
      else if (o.k === 'i' && o.it && o.it[1]) sub = ({ f: 'From fighting in ', w: 'From winning in ', l: 'From losing in ' })[o.it[1]] + esc(o.it[0]);
      else if (o.k === 'i' && o.it) sub = '<a href="/item/' + o.id + '">Where to get it</a>' + (o.it === 2 ? ', or buy it at the auction house' : '');   // (scripts/quest_item_source.py)
      else if (o.k === 'i') sub = '<span title="None of our sources (Questie, CMaNGOS, the game files) say where it comes from">Source not in our data</span>';
      else if (o.k === 't') sub = '<span class="hq-do">' + esc(fill(Q.ot)).replace(/\s*\n\s*/g, ' ') + '</span>';   // (no step in our data: the quest's own words, scripts/quest_words.py)
      else if (o.nk) {
        var many = Q.o.filter(function (p) { return p.nk && p.n === o.n; }), nth = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
        sub = ownWords(o); if (many.length > 1 && many.length < 7) sub = nth[many.indexOf(o)] + ' of ' + ['two', 'three', 'four', 'five', 'six'][many.length - 2] + (sub ? '. ' + sub : '');
      }
      else if (o.k === 'k' && srcs[0] && srcs[0].lv) sub = 'Level ' + esc(srcs[0].lv);
      else if (o.k === 'o') sub = 'Use it';
      if (x.ins && !(!x.ins.m && sub.replace(/<[^>]*>/g, '').toLowerCase().indexOf(x.ins.n.toLowerCase().replace(/^the /, '')) >= 0)) sub = (sub ? sub.replace(/\.$/, '') + ' · ' : '') + (/Basin|Gulch|Valley$/.test(x.ins.n) ? 'in ' : 'inside ') + [x.ins.n].concat(x.ins.m || []).map(esc).join(', ').replace(/, ([^,]*)$/, ' or $1');
      top = icon + '<div><h3>' + title + '</h3><p>' + sub + '</p></div>';
      if (o.fi) facts.push('<span class="hq-fi">First get ' + o.fi.map(function (f) { return '<span class="hq-t1">' + (f[1] > 1 ? f[1] + '\u00a0' : '') + '<a href="/item/' + f[0] + '">' + esc(f[2]) + '</a></span>'; }).join(' and ') + '</span>');
      facts.push('<span class="hq-pg" data-pg="' + x.n + '"></span>');
      var kk = kills(o);
      if (kk) facts.push('<span class="hq-q">' + Math.round(kk.p) + '% drop' + (kk.a > 1 ? ', about ' + kk.a + ' each' : '') + (kk.sure ? '' : ' · about\u00a0' + kk.n + (kk.n === 1 ? '\u00a0kill' : '\u00a0kills')) + '</span>');
      var w = [], el = (o.src || []).filter(function (s) { return s.e && !s.g; }); if (kk && !kk.e) el = [];
      if (el.length) w.push(warn('Elite ' + esc(el.map(function (s) { return s.lv; }).filter(Boolean).sort()[0] || '')));
      if (kk && kk.qo) w.push(warn('Drops only while on the quest'));
      if (w.length) facts.push(w.join(' '));
      if (o.nd) facts.push('<span class="hq-nd">' + warn('<span>' + o.nd[0] + o.nd[1].map(function (r, i) { return (!i ? ' ' : (i === o.nd[1].length - 1 ? ' or ' : ', ') + (/ the$/.test(o.nd[0]) ? 'the ' : '')) + (r[3] ? '<a href="/' + (r[0] === 'q' ? 'quest' : 'item') + '/' + r[1] + '/' + r[3] + '">' + esc(r[2]) + '</a>' : esc(r[2])); }).join('') + (o.nd[2] && ' ' + o.nd[2]) + '</span>') + '</span>');   // (scripts/drop_needs.py)
      if (x.gate) facts.push(doorOf(x.ins));
      var zs = obPts(o);
      if (zs.length > 1 && !x.ins) facts.push('<span class="hq-zs">' + zs.slice(0, 4).map(function (z, i) { return '<button type="button" data-zone="' + x.n + ':' + i + '"' + (i ? '' : ' class="on"') + '>' + esc(zoneName(z[0])) + (z[1].length > 2 || !(o.src || []).every(function (s) { return s.v; }) ? ' <i>' + z[1].length / 2 + '</i>' : '') + '</button>'; }).join('') + '</span>');
    } else {
      var wv = x.w, isItem = wv.k === 'i';
      var nm = isItem ? hv(esc(wv.n), '<span class="hq-ch">' + ic(wv.ic) + '<span><b class="w">' + esc(wv.n) + '</b><small>Starts the quest</small></span></span>' + (wv.src && wv.src.length ? '<span class="hq-cl">From ' + esc(wv.src.join(', ')) + '</span>' : '')) : wv.h ? who({ n: wv.n, id: wv.id, h: 1 }) : esc(wv.n);
      if (wv.two && wv.two.n) nm += ' or ' + (function (n) { return wv.two.h ? who({ n: n, id: wv.two.id, h: 1 }) : esc(n); })(names(wv).slice(wv.n.length + 4));   // (somebody else for each side)
      if (!wv.n) nm = '<span class="hq-q" title="None of our sources (Questie, CMaNGOS, the game files) say who">We don’t know who ' + (x.kind === 'give' ? 'gives' : 'takes') + ' it yet</span>';
      else if (wv.cg) nm = '<span title="From CMaNGOS Classic data: Forever may differ">' + nm + '</span>';
      else if (wv.qt) nm = '<span title="Named in the quest\'s own text">' + nm + '</span>';
      var sb = !wv.n ? '' : x.ins ? 'Inside ' + esc(x.ins.n) : (x.kind === 'give' ? (isItem ? 'Starts the quest' : 'Gives the quest') : 'Hand it in') + (wv.z ? '</span> <span class="hq-at' + (wv.two ? ' hq-2l">Alliance: ' + esc(wv.z.replace(/ City$/, '')) : '">' + esc(wv.z)) : '') + (wv.x != null && wv.um && offMap(wv.x, wv.y) ? ' · <span class="hq-sea-t">out at sea</span>' : wv.x != null && wv.um ? ' <span class="hq-num"' + (wv.cs ? ' title="Spot from CMaNGOS Classic data: Forever may differ"' : '') + '>' + Math.round(wv.x) + ',\u00a0' + Math.round(wv.y) + '</span>' : '') + (wv.z ? '</span>' : '') + (wv.two ? '</span> <span class="hq-at hq-2l">Horde: ' + esc(wv.two.z) + ' <span class="hq-num">' + Math.round(wv.two.x) + ',\u00a0' + Math.round(wv.two.y) + '</span></span>' : '');
      top = (isItem ? ic(wv.ic) : wv.k === 'o' ? '<span class="hq-ic sym">✦</span>' : por(wv.d, x.kind === 'give' ? 'give' : 'turn')) + '<div><h3>' + nm + '</h3>' + (sb ? /hq-at/.test(sb) ? '<p class="hq-flyt"><span>' + sb + '</p>' : '<p>' + sb + '</p>' : '') + '</div>';
      if (wv.x != null && wv.um && offMap(wv.x, wv.y)) facts.push('<span class="hq-q hq-sea">' + (wv.sea ? esc(wv.n + ' ' + wv.sea) : 'Out at sea, past the edge of the ' + esc(wv.z) + ' map') + '</span>');
      facts.push('<span class="hq-pg" data-pg="' + x.n + '"></span>');
      if (wv.al && !wv.two) facts.push('<span class="hq-q hq-al">Also ' + (wv.al[0].pop ? '' : 'in ') + wv.al.map(function (o) { return o.pop ? '<span class="hq-t1">' + (o[3] ? who({ n: o[1], id: o[0], h: 1 }) : esc(o[1])) + ' in ' + esc(o[2].replace(/ City$/, '')) + '</span>' : esc(o); }).join(', ').replace(/, ([^,]*)$/, ' and $1') + '</span>');
      if (x.same) facts.push('<span class="hq-q">Hand it in here too</span>');
      if (x.ins && x.ins.ent) facts.push(doorOf(x.ins));
      if (isItem && wv.src && wv.src.length) facts.push('<span class="hq-q"' + (wv.dc ? ' title="Drop list from CMaNGOS Classic data: Forever may differ"' : '') + '>Drops from ' + (wv.mob ? wv.mob.map(who).join(', ') + (wv.mn ? ' <a href="/item/' + wv.id + '">and ' + wv.mn + ' more</a>' : '') : esc(wv.src.join(', '))) + '</span>');
      else if (isItem && wv.fq) facts.push('<span class="hq-q">Reward from ' + wv.fq.map(qlink).join(', ') + '</span>');
      else if (isItem && wv.inn) facts.push('<span class="hq-q">Inside ' + wv.inn.map(esc).join(', ') + '</span>');
      else if (isItem && wv.it) facts.push('<a href="/item/' + wv.id + '">Where to get it</a>');
    }
    var fl = flyLine(x.fly); if (fl) facts.push(fl);
    return '<article class="hq-s' + (x.map ? '' : ' nomap') + '" data-n="' + x.n + '">' + disc(x.n, x.cls) + (x.map ? mapHtml(x) : '') +
      '<div class="hq-sb"><div class="hq-st">' + top + '</div><ul>' + facts.filter(Boolean).map(function (f) { return '<li>' + f + '</li>'; }).join('') + '</ul></div></article>';
  }
  function zoneName(um) { return MINI_NAME[um] || (ZN[um] || ''); }
  var ZN = {};
  function mapHtml(x) {
    var m = x.map, a = 'data-um="' + m.um + '" data-zn="' + esc(m.zn || zoneName(m.um)) + '" data-u="' + m.u + '" data-v="' + m.v + '" data-zi="' + m.zi + '"' +
      (m.pin ? ' data-pin="' + m.pin + '"' : '') + ' data-way="' + esc(m.way || '') + '"' + (m.dots ? ' data-dots="' + esc(JSON.stringify(m.dots)) + '" data-dk="' + m.dk + '"' : '');
    return '<div class="hq-map" ' + a + '><div class="hq-mv"></div><span class="hq-zl">' + esc(m.zn || zoneName(m.um)) + '</span>' +
      '<div class="hq-zb"><button type="button" data-z="-1" aria-label="Zoom out">&minus;</button><button type="button" data-z="1" aria-label="Zoom in">+</button></div></div>';
  }
  function rewards() {
    var q = Q, h = '';
    function tile(r) {
      var stats = (r[6] || []).map(function (s) { return '<span' + (/^Equip|^Use|Spell Power|Healing|Hit|Crit|Defense|Attack Power|Mana per|Health per|Damage$/.test(s) && !/^\+\d+ (Stamina|Intellect|Spirit|Strength|Agility)$/.test(s) && !/Armor$/.test(s) ? ' class="hq-eq"' : '') + '>' + esc(s) + '</span>'; }).join('');
      var t = r[0] === 19182 ? 'div' : 'a';   // (the Darkmoon ticket has no page of its own)
      return '<' + t + ' class="hq-rw"' + (t === 'a' ? ' href="/item/' + r[0] + '"' : '') + '>' + ic(r[3]) + '<div><b class="q' + (r[2] || 1) + 't">' + esc(r[1]) + (r[8] > 1 ? ' <i>×' + r[8] + '</i>' : '') + '</b>' +
        (r[4] || r[5] ? '<span class="hq-q">' + esc([r[4], r[5]].filter(Boolean).join(' · ')) + '</span>' : '') + (r[7] ? '<span>' + esc(r[7].replace('|', ' dps · ') + ' speed') + '</span>' : '') + stats + '</div></' + t + '>';
    }
    if (q.rc) h += '<h2 class="hq-h2">Reward <span>' + (q.rc.length > 1 ? 'pick one' : '') + '</span></h2><div class="hq-rws">' + q.rc.map(tile).join('') + '</div>';
    if (q.rg) h += '<h2 class="hq-h2">' + (q.rc ? 'You also get' : 'Reward') + '</h2><div class="hq-rws">' + q.rg.map(tile).join('') + '</div>';
    return h;
  }
  // the whole chain in order (4 Dec, Jun: "put all the quest chain in order ... 1. 2. 3."): scripts/quest_chain.py
  // writes q.ch; same-step quests get 3a / 3b, repeated names get "Part 2 of 3", your game files tick what's done
  function chain() {
    var q = Q, all = q.ch, me = myFac(), cls = GAME && GAME.cls ? GAME.cls.charAt(0).toUpperCase() + GAME.cls.slice(1).toLowerCase() : null;   // file says WARLOCK
    if (q.f && me && q.f !== me) me = null;                 // looking at the other faction's quest: show its whole chain
    if (q.c && cls && q.c.indexOf(cls) < 0) cls = null;     // the same for another class's quest
    var head = function (sub) { return '<h2 class="hq-h2">Chain' + (sub ? ' <span>' + sub + '</span>' : '') + '</h2>'; };
    if (!all) {
      var seen = {}, prev = (q.pa || []).concat(q.po || [], q.pv || []).filter(function (p) { return !seen[p[0]] && (seen[p[0]] = 1); }), next = q.nx || [];
      var link = function (p) { return '<a class="hq-cl2" href="' + qurl(p[0], p[1]) + '">' + esc(p[1]) + '</a>'; };
      if (!prev.length && !next.length) return '';   // (no chain: nothing to say)
      var h = '<div class="hq-chainrow">' + head() + '<p class="hq-chain">';
      if (prev.length) h += prev.slice(0, 4).map(link).join((q.po || []).length > 1 ? ' <i class="hq-q">or</i> ' : ' ') + ' <i class="hq-arr">›</i> ';
      h += '<span class="hq-cq">' + esc(q.n) + '</span>';
      if (next.length) h += ' <i class="hq-arr">›</i> ' + next.map(link).join(' ');
      return h + '</p></div>';
    }
    var rows = all.filter(function (r) { return r[0] === q.id || ((!me || !r[8] || r[8] === me) && (!cls || !r[9] || r[9].split(',').indexOf(cls) >= 0)); });
    var nameN = {}, nameI = {}, stepN = {}, stepI = {};
    rows.forEach(function (r) { nameN[r[1]] = (nameN[r[1]] || 0) + 1; stepN[r[4]] = (stepN[r[4]] || 0) + 1; });
    var steps = []; rows.forEach(function (r) { if (steps.indexOf(r[4]) < 0) steps.push(r[4]); });
    var done = function (r) { return GAME && GAME.done.has(r[0]); }, inLog = function (r) { return GAME && GAME.log[r[0]]; };
    var nDone = rows.filter(done).length, next = GAME ? rows.filter(function (r) { return !done(r) && !inLog(r); })[0] : null;
    var cur = 0; rows.forEach(function (r, i) { if (r[0] === q.id) cur = i; });
    var long = rows.length > 10, lo = Math.max(0, cur - 3), hi = Math.min(rows.length, Math.max(cur + 5, lo + 8));
    var li = rows.map(function (r, i) {
      var st = steps.indexOf(r[4]) + 1, letter = stepN[r[4]] > 1 ? 'abcdefghij'.charAt(stepI[r[4]] = (stepI[r[4]] == null ? 0 : stepI[r[4]] + 1)) : '';
      var part = nameN[r[1]] > 1 ? (nameI[r[1]] = (nameI[r[1]] || 0) + 1) : 0, me2 = r[0] === q.id, d = done(r), lg = inLog(r);
      var cls2 = 'hq-crow' + (me2 ? ' cur' : '') + (d ? ' dn' : '') + (lg ? ' lg' : '') + (next === r ? ' nx' : '') + (long && (i < lo || i >= hi) ? ' far' : '') + (rows[i + 1] && rows[i + 1][4] === r[4] ? ' par' : '');
      var name = '<' + (me2 ? 'span' : 'a href="/quest/' + r[0] + '/' + r[2] + '"') + ' class="hq-cn">' + esc(r[1]) + '</' + (me2 ? 'span' : 'a') + '>';
      var tags = (part ? '<span class="hq-cpt">Part ' + part + ' of ' + nameN[r[1]] + '</span>' : '') + (me2 ? '<span class="hq-chere">This quest</span>' : '') +
        (next === r && !me2 ? '<span class="hq-cnext">Next for you</span>' : '') + (lg && !d ? '<span class="hq-clog">' + (lg.ready ? 'Ready to hand in' : 'In your log') + '</span>' : '');
      var from = me2 && r[3] < (q.fr ? q.fr[0] : q.rl) ? q.fr ? q.fr[0] : q.rl : 0;
      var meta = [from ? 'From level ' + from : r[3] > 0 ? lvs(r[3], 'Level ' + esc(r[3])) : '', r[5] && !(r[6] && whole(r[5]) === whole(r[6])) ? esc(r[5]) : '', r[6] ? '<span class="hq-dtag">' + esc(r[6]) + '</span>' : '', r[9] ? esc(r[9].replace(/,/g, ', ')) : ''].filter(Boolean).join(' · ');
      var needs = r[7] && r[7].length ? '<span class="hq-cneed">Also needs ' + r[7].filter(function (p, i, l) { return l.map(function (z) { return z[1]; }).indexOf(p[1]) === i; }).map(function (p) { return '<a href="/quest/' + p[0] + '/' + p[2] + '">' + esc(p[1]) + '</a>'; }).join(' and ') + '</span>' : '';
      return '<li class="' + cls2 + '"><b class="hq-disc">' + (d ? TICK : st + letter) + '</b><div class="hq-cb"><span class="hq-tcl">' + name + tags + '</span><span class="hq-cm">' + meta + '</span>' + needs + '</div></li>';
    }).join('');
    var sub = rows.length + (rows.length === 1 ? ' quest' : ' quests') + (GAME ? ' · ' + nDone + ' done' : '') + (stepN && Object.keys(stepN).some(function (k) { return stepN[k] > 1; }) ? ' · same number = any order' : '');
    var more = function (n, w) { return n ? '<li class="hq-cmore ' + w + '"><button type="button" data-chall>' + n + (w === 'up' ? ' earlier' : ' later') + ' quest' + (n > 1 ? 's' : '') + '</button></li>' : ''; };
    return '<div class="hq-chainbox">' + head(sub) + '<ol class="hq-chl' + (long ? ' clip' : '') + '" id="hqChain">' + (long ? more(lo, 'up') : '') + li + (long ? more(rows.length - hi, 'down') : '') + '</ol>' +
      (long ? '<button type="button" class="hq-call" data-chall>Show all ' + rows.length + ' quests</button>' : '') + '</div>';
  }
  // quests with the same name, zone and side: the list shows those that look the same as one line, so the page says how many
  // there are and what sets the others apart (23 Dec, scripts/quest_twins.py)
  function twins() {
    if (!Q.w) return '';
    var z = Q.w[0] && Q.raw[0].os && !Q.s.two ? Q.s.z : Q.w[0], w = Q.w.slice(1), one = w.length === 1, a = function (r, t) { return '<a href="/quest/' + r[0] + '/' + r[1] + '">' + esc(t) + '</a>'; };
    return '<p class="hq-twins">There are ' + (w.length + 1) + (z ? '' : Q.f ? ' ' + FAC[Q.f] : '') + ' quests with this name' + (z ? ' in ' + esc(z) : '') + '. ' +
      (one ? (w[0][2] ? 'The other one: ' + a(w[0], w[0][2]) : a(w[0], 'See the other one')) : 'The others: ' + w.map(function (r) { return a(r, (r[2] || 'one more').replace(/\blevel (\d)/g, 'level\u00a0$1')); }).join(' · ')) + '</p>';
  }
  // the game puts you into the quest's text: {name}, {class}, {race} (23 Dec: "you are a {class}" stood on 508 quests). With no character: adventurer, hero, friend
  function fill(t) {
    var c = siteChar(), r = window.wsRace && wsRace(), cls = String((GAME && GAME.cls) || c.cls || 'hero').toLowerCase(), race = ((r && r.name) || 'friend').replace(/^.* (?=Skyborne)/, '').toLowerCase();
    var put = function (w) { return function (m, a) { return (a ? a.charAt(0) + (/^[aeiou]/.test(w) ? 'n ' : ' ') : '') + w; }; };
    return t.replace(/\{name\}|<Name>|\$[Nn]/g, (GAME && GAME.name) || 'adventurer').replace(/(\ban? )?(?:\{class\}|\$[Cc]\b)/gi, put(cls)).replace(/(\ban? )?(?:\{race\}|\$[Rr]\b)/gi, put(race))
      .replace(/\$[Gg]([^:;]*):([^;]*);/g, '$1').replace(/<\w+\/\w+>/g, 'friend').replace(/ oa (?=[A-Z])/g, ' ')
      .replace(new RegExp('(^|[.!?]["”]?\\s+|\\n\\s*)(adventurer|' + cls + '|' + race + ')\\b', 'g'), function (m, b, w) { return b + w.charAt(0).toUpperCase() + w.slice(1); });   // ("requesting oa Runecloth Bag" on 151 writs: a mark of the game's own that was left in)
  }
  function text() {
    if (!Q.d) return '';
    var t = fill(Q.d);
    return '<div><h2 class="hq-h2">Quest text</h2><details class="hq-txt"><summary>' + (Q.s && Q.s.k === 'n' && Q.s.n ? 'Read what ' + esc(Q.s.n) + ' says' : 'Read the quest text') + '</summary><div class="hq-par">' +
      t.split(/\n\s*\n/).map(function (p) { return '<p>' + esc(p.trim()) + '</p>'; }).join('') + '</div></details></div>';
  }

  // ------------------------------------------------------------------ world map: Azeroth, then a continent, then closer
  // levels: Azeroth, the continent, then closer; a quest all in one zone gets that zone's own map as the closer levels
  var WS = { li: 0, cont: 1, s: 1, cx: 50, cy: 50 }, WL = [], ZUM = 0, WF = null, PINS = [];
  function worldFig() {
    PINS = STEPS.filter(function (x) { return x.pin; }).map(function (x) {
      var m = x.map || {};
      return { n: x.n, c: x.cls || '', lab: x.zone || '', w: [x.pin[0], x.pin[1]], k: x.pin[2], cp: [x.pin[3], x.pin[4]], zu: m.um ? [m.um, m.u, m.v] : null, t: m.way || x.zone, z: m.zn || '', x: m.u, y: m.v };
    });
    // steps at one and the same place are one mark, "2·3" as "1·4" already is, three in a row "2–4" (designer, 23 Dec: side by side they looked like two places)
    PINS = PINS.reduce(function (l, p) {
      var same = l.filter(function (o) { return o.w[0] === p.w[0] && o.w[1] === p.w[1] && o.x === p.x && o.y === p.y; })[0];
      if (same) same.ns = same.ns.concat(p.n.split('·')); else l.push(Object.assign(p, { ns: p.n.split('·') }));
      return l;
    }, []);
    PINS.forEach(function (p) {
      var a = p.ns.map(Number).sort(function (x, y) { return x - y; }), run = a.length > 2 && a[a.length - 1] - a[0] === a.length - 1;
      if (p.ns.join('·') !== p.n) { p.m = p.ns.concat(p.n).join(' '); p.n = run ? a[0] + '–' + a[a.length - 1] : a.join('·'); }
    });
    var seen = {};
    PINS.forEach(function (p) { if (seen[p.lab]) p.lab = ''; else seen[p.lab] = 1; p.side = p.w[0] > 70 ? 'l' : 'r'; });
    var n = { 0: 0, 1: 0 }; PINS.forEach(function (p) { n[p.k]++; });
    var zs = PINS.map(function (p) { return p.zu && p.zu[0]; }).filter(function (z, i, a) { return a.indexOf(z) === i; });
    ZUM = PINS.length && zs.length === 1 && zs[0] ? zs[0] : 0;
    WL = ZUM ? [{ v: 'w', s: 1 }, { v: 'c', s: 1 }, { v: 'z', s: 1 }, { v: 'z', s: 1.7 }, { v: 'z', s: 2.6 }] : [{ v: 'w', s: 1 }, { v: 'c', s: 1 }, { v: 'c', s: 1.6 }, { v: 'c', s: 2.3 }];
    WS = { li: 0, cont: n[1] >= n[0] ? 1 : 0, s: 1, cx: 50, cy: 50 };
    if (ZUM) setLevel(2); else if (PINS.length && (!n[0] || !n[1])) setLevel(1);   // one zone: its map; one continent: start there
    return '<figure class="hq-world' + (PINS.length ? '' : ' empty') + '"><div class="hq-wi"></div><span class="hq-wl">Azeroth</span>' +
      '<div class="hq-zb"><button type="button" data-z="-1" aria-label="Zoom out">&minus;</button><button type="button" data-z="1" aria-label="Zoom in">+</button></div></figure>';
  }
  function view(li) { return WL[li] ? WL[li].v : 'w'; }
  function wpos(p, v) {
    v = v || view(WS.li);
    return v === 'w' ? p.w : v === 'c' ? (p.k === WS.cont ? p.cp : null) : (p.zu && p.zu[0] === ZUM ? [p.zu[1], p.zu[2]] : null);
  }
  function setLevel(li) {   // a new kind of map: center on the pins it shows
    var v = view(li), ps = PINS.map(function (p) { return wpos(p, v); }).filter(Boolean);
    WS.li = li; WS.s = WL[li].s;
    WS.cx = v === 'w' || !ps.length ? 50 : ps.reduce(function (t, q) { return t + q[0]; }, 0) / ps.length;
    WS.cy = v === 'w' || !ps.length ? 50 : ps.reduce(function (t, q) { return t + q[1]; }, 0) / ps.length;
  }
  function drawWorld() {
    WF = document.querySelector('.hq-world'); if (!WF) return;
    var s = WS.s, Hh = s * 100 * RW, L = cl(50 - WS.cx * s, 100 - 100 * s, 0), T = cl(50 - WS.cy * s * RW, 100 - Hh, 0), v = view(WS.li);
    WS.cx = (50 - L) / s; WS.cy = (50 - T) / (s * RW);
    var src = MP + (v === 'w' ? 947 : v === 'c' ? CONT[WS.cont][0] : ZUM) + '.webp', pts = [], prev = null;
    var trip = PINS.slice(); if (STEPS[0] && STEPS[0].same && PINS[0] && PINS[0].ns.indexOf('1') >= 0) trip.push(PINS[0]);
    trip.forEach(function (p) { var b = wpos(p); if (prev && b && (b[0] !== prev[0] || b[1] !== prev[1])) pts.push('<polyline points="' + prev.join(',') + ' ' + b.join(',') + '"/>'); prev = b; });
    var h = '<img src="' + src + '" alt="Map" draggable="false"><svg viewBox="0 0 100 100" preserveAspectRatio="none">' + pts.join('') + '</svg>';
    var used = [], co = [], fw = WF.clientWidth, fh = WF.clientHeight;
    // a pin is 21px tall and 33px wide (41px with two digits): pins closer than that sit side by side, never on top of each other
    var px = fw ? 100 / (fw * s) : 0, dh = fh ? 23 / (fh * Hh / 10000) : 3 / s;
    // the zoom buttons lie over the map's corner: a pin under them moves out to the left (23 Dec: step 3 at Stratholme could not be seen on a phone)
    var zb = fw && WF.querySelector('.hq-zb').getBoundingClientRect(), fr = zb && WF.getBoundingClientRect(), wall = null;
    if (zb && zb.width) wall = [((zb.left + zb.right) / 2 - fr.left - WF.clientLeft - L / 100 * fw) * px, ((zb.top + zb.bottom) / 2 - fr.top - WF.clientTop - T / 100 * fh) / (fh * Hh / 10000), (zb.width + 6) * px, (zb.height / 2 + 14) / (fh * Hh / 10000)];
    if (wall) used.push(wall);
    PINS.forEach(function (p) {
      var q = wpos(p); if (!q) return;
      var o = q; q = q.slice(); q[2] = px ? (String(p.n).length > 1 ? 28 + 5 * String(p.n).length : 35) * px : 3.2 / s; var k = 0;   // (two steps at one spot: side by side, not one under the other)
      var near = function () { return used.filter(function (u) { return Math.abs(u[0] - q[0]) < (u[2] + q[2]) / 2 - 1e-6 && Math.abs(u[1] - q[1]) < (u[3] || dh); })[0]; }, u0;
      // move it just clear of the pin it touches, on its own side (west stays west), so it never lands far from its spot
      if (px) { var l0 = -L / 100 * fw * px, r0 = l0 + fw * px, hf = q[2] / 2; if (q[0] > l0 && q[0] < r0) q[0] = cl(q[0], l0 + hf, r0 - hf); }   // (a pin at the map's edge stays whole)
      var dir = 0; while ((u0 = near()) && k++ < 12) { dir = u0 === wall ? -1 : dir || (q[0] < u0[0] ? -1 : 1); q[0] = u0[0] + dir * (u0[2] + q[2]) / 2; }
      used.push(q);
      // a pin moved aside keeps a small dot at its true spot, with a thin line to it (board, 5 Dec)
      if (Math.abs(q[0] - o[0]) > 0.01) {
        co.push('<line class="hq-co" x1="' + f2(o[0]) + '" y1="' + f2(o[1]) + '" x2="' + f2(q[0]) + '" y2="' + f2(q[1]) + '"/>');
        h += '<i class="hq-wd" data-n="' + p.n + '"' + (p.m ? ' data-m="' + p.m + '"' : '') + ' style="left:' + f2(o[0]) + '%;top:' + f2(o[1]) + '%"></i>';
      }
      h += '<span class="hq-wp ' + p.c + ' ' + p.side + '" data-n="' + p.n + '"' + (p.m ? ' data-m="' + p.m + '"' : '') + ' style="left:' + q[0] + '%;top:' + q[1] + '%"' + (p.x != null ? pinAttrs(p.t, p.z, f1(p.x), f1(p.y)) : '') + '>' +
        disc(p.n, p.c) + (p.lab && v !== 'z' ? '<em>' + esc(p.lab) + '</em>' : '') + '</span>';
    });
    h = h.replace('</svg>', co.join('') + '</svg>');
    var wi = WF.querySelector('.hq-wi');
    wi.style.cssText = 'width:' + 100 * s + '%;height:' + f2(Hh) + '%;left:' + f2(L) + '%;top:' + f2(T) + '%';
    wi.innerHTML = h;
    declutter(wi);
    WF.querySelector('.hq-wl').textContent = v === 'w' ? 'Azeroth' : v === 'c' ? CONT[WS.cont][1] : (MINI_NAME[ZUM] || (PINS[0] && PINS[0].z) || '');
    setBtns(WF, WS.li, 0, WL.length - 1);
    if (hotN) hot(hotN, true);
  }
  // place names never cover another pin or name (two nearby zones on a continent map read as one blur, 5 Dec):
  // try the other side, else leave the name off (the pin's hover card still has it)
  function declutter(wi) {
    var ps = [].slice.call(wi.querySelectorAll('.hq-wp')), boxes = [], img = wi.querySelector('img'), wr = wi.getBoundingClientRect();
    ps.forEach(function (el) { var d = el.querySelector('.hq-disc'); if (d) boxes.push(d.getBoundingClientRect()); });
    var zb = WF.querySelector('.hq-zb'); if (zb && zb.offsetWidth) boxes.push(zb.getBoundingClientRect());
    var hit = function (r) { return boxes.some(function (b) { return r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1; }); };
    var fr = WF.getBoundingClientRect(), out = function (r) { return r.left < fr.left + 2 || r.right > fr.right - 2; };
    ps.forEach(function (el) {
      var em = el.querySelector('em'); if (!em || !em.offsetWidth) return;
      var best = null, l0 = el.classList.contains('l');
      [l0, !l0].forEach(function (l) {
        el.classList.toggle('l', l);
        var r = em.getBoundingClientRect(); if (hit(r) || out(r)) return;   // (over the map's edge or under the buttons: no name; 24 Dec: "Eastern Plag")
        var c = ink(img, r, wr) + (l === l0 ? 0 : 1.5);   // (a near tie keeps the side the map's shape gave)
        if (!best || c < best.c) best = { l: l, c: c, r: r };
      });
      if (best) { el.classList.toggle('l', best.l); boxes.push(best.r); } else em.hidden = true;
    });
  }
  // how much is drawn on the map under a box (the land's own letters are the busiest part): mean step from pixel to pixel
  var INK = {};
  function ink(img, r, wr) {
    if (!img || !wr.width) return 0;
    var src = img.getAttribute('src'), p = INK[src];
    if (!p) {
      if (!img.complete || !img.naturalWidth) { if (!img._ink) { img._ink = 1; img.addEventListener('load', function () { if (img.isConnected) drawWorld(); }); } return 0; }
      try {
        var cv = document.createElement('canvas'); cv.width = 1002; cv.height = 668;
        var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, 1002, 668);
        p = INK[src] = cx.getImageData(0, 0, 1002, 668).data;
      } catch (e) { p = INK[src] = []; }
    }
    if (!p.length) return 0;
    var k = 1002 / wr.width, ky = 668 / wr.height, x0 = Math.max(0, (r.left - wr.left) * k | 0), x1 = Math.min(1000, (r.right - wr.left) * k | 0), y0 = Math.max(0, (r.top - wr.top) * ky | 0), y1 = Math.min(666, (r.bottom - wr.top) * ky | 0), t = 0, n = 0;
    var g = function (x, y) { var i = (y * 1002 + x) * 4; return p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; };
    for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) { var q = g(x, y); t += Math.abs(q - g(x + 1, y)) + Math.abs(q - g(x, y + 1)); n++; }
    return n ? t / n : 0;
  }
  function zoomWorld(d, fx, fy) {
    var li = cl(WS.li + d, 0, WL.length - 1); if (li === WS.li) return;
    fx = fx == null ? 50 : fx; fy = fy == null ? 50 : fy;
    var s = WS.s, L = 50 - WS.cx * s, T = 50 - WS.cy * s * RW, ax = (fx - L) / s, ay = (fy - T) / (s * RW);
    if (view(li) !== view(WS.li)) {
      if (view(li) === 'c' && view(WS.li) === 'w' && fx !== 50) WS.cont = ax < 48 ? 1 : 0;   // the continent under the mouse
      setLevel(li);
    } else { var s2 = WL[li].s; WS.li = li; WS.s = s2; WS.cx = ax + (50 - fx) / s2; WS.cy = ay + (50 - fy) / (s2 * RW); }
    drawWorld();
  }

  // ------------------------------------------------------------------ step maps: continent / zone / 2x / 4x / 8x (the game's minimap tiles)
  function toWorld(b, u, v) { return [b[3] - v / 100 * (b[3] - b[1]), b[4] - u / 100 * (b[4] - b[2])]; }
  function toCont(c, w) { return [1002 * (c[5] - w[1]) / (c[5] - c[4]), 668 * (c[3] - w[0]) / (c[3] - c[2])]; }
  function pinAttrs(t, z, x, y) { return ' data-t="' + esc(t) + '" data-zn="' + esc(z) + '" data-x="' + x + '" data-y="' + y + '" tabindex="0" role="button" aria-label="' + esc(t) + ': copy map spot"'; }
  function drawMap(el) {
    if (!MINI) return;
    var a = el.dataset, zi = +a.zi, mv = el.querySelector('.hq-mv'), h = '', marks = '', w = el.clientWidth || 220, ar = el.clientHeight ? el.clientHeight / w : AR;   // (on a phone the map is a wide strip, not 3:2)
    var um = +a.um, u = +a.u, v = +a.v, b = MINI.um[um], dots = a.dots ? JSON.parse(a.dots) : [];
    if (!b) { mv.innerHTML = '<img class="hq-flat" src="' + MP + um + '.webp" alt="">'; return; }
    var cn = CONT[b[0]], lv = ZOOMS[zi], vb;
    el.classList.toggle('lv0', lv === 0);
    var pinI = function (l, t) { return a.pin ? '<i class="hq-pin ' + a.pin + '" style="left:' + f2(l) + '%;top:' + f2(t) + '%"' + pinAttrs(a.way, a.zn, f1(u), f1(v)) + '></i>' : ''; };
    if (lv === 0 && cn) {
      var p0 = toCont(cn, toWorld(b, 0, 0)), p1 = toCont(cn, toWorld(b, 100, 100)), pm = toCont(cn, toWorld(b, u, v));
      var cx = (p0[0] + p1[0]) / 2, cy = (p0[1] + p1[1]) / 2, ww = Math.min(1002, Math.max(600, (p1[0] - p0[0]) * 4)), hh = ww * ar;
      var x0 = cl(cx - ww / 2, 0, 1002 - ww), y0 = cl(cy - hh / 2, 0, 668 - hh), r = [p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]].map(f2), k = ww / w;
      vb = [x0, y0, ww, hh];
      h = '<image href="' + MP + cn[0] + '.webp" x="0" y="0" width="1002" height="668"/>' +
        '<path class="wz-dim" d="M0 0H1002V668H0Z M' + r[0] + ' ' + r[1] + 'h' + r[2] + 'v' + r[3] + 'h-' + r[2] + 'Z"/>' +
        '<rect class="wz-box" x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" rx="' + f2(2 * k) + '"/>' +
        '<text class="wz-lab" x="' + f2(cx) + '" y="' + f2(Math.max(y0 + 14 * k, p0[1] - 5 * k)) + '" style="font-size:' + f2(12 * k) + 'px;stroke-width:' + f2(3 * k) + 'px">' + esc(a.zn) + '</text>';
      marks = pinI((pm[0] - x0) / ww * 100, (pm[1] - y0) / hh * 100);
    } else {
      if (lv === 0) { a.zi = zi = 1; lv = 1; }
      var off = offMap(u, v), pu = cl(u, 0, 100), pv = cl(v, 0, 100), W = 100 / lv, H = W * ar, c = el._c || [pu, pv * AR];
      vb = [cl(c[0] - W / 2, 0, 100 - W), cl(c[1] - H / 2, 0, 100 * AR - H), W, H];
      // a mark at the map's lower edge lay on the zone's name: move the cut down until it is clear of it
      var zl = el.querySelector('.hq-zl'), ph = w * ar, up = (vb[1] + H - v * AR) / H * ph; if (!off && a.pin && zl && up < 36 && up > 0 && (u - vb[0]) / W * w < zl.textContent.length * 6.6 + 22) {
        var dn = (36 - up) / ph * H;
        if (!el._c && lv < 4 && vb[1] + dn + H > 100 * AR) { a.zi = zi + 1; drawMap(el); return; }   // (the zone ends there: one step closer instead, "Searing Gorge" lay under the door)
        vb[1] += dn;
      }
      el._c = [vb[0] + W / 2, vb[1] + H / 2];
      h = '<image href="' + MP + um + '.webp" x="0" y="0" width="100" height="' + f2(100 * AR) + '" preserveAspectRatio="none"/>';
      if (lv >= 4 && MINI.t[b[0]]) {
        var m = b[0], X0 = b[1], Y0 = b[2], X1 = b[3], Y1 = b[4], tw = TS / (Y1 - Y0) * 100, th = TS / (X1 - X0) * 100 * AR;
        var wy = function (sx) { return Y1 - sx / 100 * (Y1 - Y0); }, wx = function (sy) { return X1 - sy / (100 * AR) * (X1 - X0); };
        var c0 = Math.floor(32 - wy(vb[0]) / TS), c1 = Math.floor(32 - wy(vb[0] + vb[2]) / TS), r0 = Math.floor(32 - wx(vb[1]) / TS), r1 = Math.floor(32 - wx(vb[1] + vb[3]) / TS), g = '';
        for (var rr = r0; rr <= r1; rr++) for (var cc = c0; cc <= c1; cc++) {
          if (!MINI.t[m].has(rr + '_' + cc)) continue;
          g += '<image href="' + MP + 't/' + m + '_' + rr + '_' + cc + '.webp" x="' + f2((Y1 - (32 - cc) * TS) / (Y1 - Y0) * 100) + '" y="' + f2((X1 - (32 - rr) * TS) / (X1 - X0) * 100 * AR) +
            '" width="' + f2(tw + 0.02) + '" height="' + f2(th + 0.02) + '" preserveAspectRatio="none"/>';
        }
        h += '<g opacity="0.9">' + g + '</g>';
      }
      var rad = 2.6 * vb[2] / w;
      for (var i = 0; i + 1 < dots.length; i += 2)
        h += '<circle class="hq-d ' + a.dk + '" cx="' + f2(dots[i]) + '" cy="' + f2(dots[i + 1] * AR) + '" r="' + f2(rad) + '"' + pinAttrs(a.way, a.zn, f1(dots[i]), f1(dots[i + 1])) + '/>';
      marks = off ? seaMark(el, b, u, v, pu, pv, vb, pinI) : pinI((u - vb[0]) / vb[2] * 100, (v * AR - vb[1]) / vb[3] * 100);
    }
    mv.innerHTML = '<svg viewBox="' + vb.map(f2).join(' ') + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + h + '</svg>' + marks;
    el._vb = vb; setBtns(el, zi, cn ? 0 : 1, 4);
  }
  // off the zone map: the pin just inside the edge, an arrow pointing out to the real spot, the yards past the edge
  function seaMark(el, b, u, v, pu, pv, vb, pinI) {
    var pw = el.clientWidth || 220, ph = el.clientHeight || pw * AR, mx = 34 / pw * 100, my = 34 / ph * 100;   // room for the 30 px arrow, the 22 px pin above
    var l = cl((pu - vb[0]) / vb[2] * 100, mx, 100 - mx), t = cl((pv * AR - vb[1]) / vb[3] * 100, Math.max(24 / ph * 100, my), 100 - my);
    var w0 = toWorld(b, u, v), w1 = toWorld(b, pu, pv), yd = Math.round(Math.hypot(w0[0] - w1[0], w0[1] - w1[1]) / 10) * 10;
    var deg = Math.atan2((v - pv) * AR, u - pu) * 180 / Math.PI;
    return pinI(l, t) + '<i class="hq-off" style="left:' + f2(l) + '%;top:' + f2(t) + '%;transform:rotate(' + f2(deg) + 'deg)" title="Out at sea, ' + nf(yd) + ' yd past the map edge"></i>';
  }
  var WIDE = innerWidth > 760;
  addEventListener('resize', function () { var w = innerWidth > 760; if (w === WIDE) return; WIDE = w; document.querySelectorAll('.hq-map').forEach(drawMap); drawWorld(); });
  function setBtns(el, zi, lo, hi) { var bs = el.querySelectorAll('.hq-zb button'); if (bs.length) { bs[0].disabled = zi <= lo; bs[1].disabled = zi >= hi; } }
  function zoomEl(el, d, fx, fy) {
    if (el === WF) return zoomWorld(d, fx, fy);
    var a = el.dataset, zi = cl(+a.zi + d, 0, 4); if (zi === +a.zi) return;
    if (el._vb && fx != null && ZOOMS[zi] > 0 && ZOOMS[+a.zi] > 0) {
      var vb = el._vb, ax = vb[0] + fx / 100 * vb[2], ay = vb[1] + fy / 100 * vb[3], W = 100 / ZOOMS[zi], H = W * vb[3] / vb[2];
      el._c = [ax + (50 - fx) / 100 * W, ay + (50 - fy) / 100 * H];
    }
    a.zi = zi; drawMap(el);
  }

  // ------------------------------------------------------------------ clicks: zoom, pins, zone switch, copy
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.hq-zb button'); if (b) { if (!b.disabled) zoomEl(b.closest('.hq-map, .hq-world'), +b.dataset.z); return; }
    var zb = e.target.closest('[data-zone]');
    if (zb) {
      var p = zb.dataset.zone.split(':'), x = STEPS.filter(function (s) { return s.n === p[0]; })[0], z = obPts(x.o)[+p[1]], el = document.querySelector('.hq-s[data-n="' + p[0] + '"] .hq-map');
      if (!x || !z || !el) return;
      zb.parentNode.querySelectorAll('button').forEach(function (y) { y.classList.toggle('on', y === zb); });
      var xs = z[1].filter(function (_, i) { return !(i % 2); }).sort(function (m, n) { return m - n; }), ys = z[1].filter(function (_, i) { return i % 2; }).sort(function (m, n) { return m - n; });
      el.dataset.um = z[0]; el.dataset.u = xs[xs.length >> 1]; el.dataset.v = ys[ys.length >> 1]; el.dataset.dots = JSON.stringify(z[1]); el.dataset.zi = 1; el.dataset.zn = zoneName(z[0]);
      el.querySelector('.hq-zl').textContent = zoneName(z[0]); el._c = null; drawMap(el); return;
    }
    var pn = e.target.closest('[data-x]'); if (pn && !dragged) { e.preventDefault(); openMenu(pn); return; }
    var c = e.target.closest('[data-copy]'); if (c) { copy(c.dataset.copy, c.classList.contains('hq-share') ? 'Link copied' : 'Copied'); closeMenu(); return; }
    if (!e.target.closest('.hq-menu')) closeMenu();
  });
  document.addEventListener('contextmenu', function (e) { var p = e.target.closest('[data-x]'); if (p) { e.preventDefault(); openMenu(p); } });
  var lastWheel = 0;
  document.addEventListener('wheel', function (e) {
    var el = e.target.closest('.hq-map, .hq-world'); if (!el) return;
    e.preventDefault(); var now = Date.now(); if (now - lastWheel < 220) return; lastWheel = now;
    var r = el.getBoundingClientRect(); zoomEl(el, e.deltaY < 0 ? 1 : -1, (e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100);
  }, { passive: false });
  var drag = null, dragged = false;
  document.addEventListener('pointerdown', function (e) {
    var el = e.target.closest('.hq-map, .hq-world'); dragged = false;
    if (!el || e.target.closest('.hq-zb') || e.pointerType === 'touch') return;
    drag = { el: el, x: e.clientX, y: e.clientY, c: el === WF ? [WS.cx, WS.cy] : (el._c || []).slice() };
  });
  document.addEventListener('pointermove', function (e) {
    if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) dragged = true; if (!dragged) return;
    var el = drag.el, r = el.getBoundingClientRect();
    if (el === WF) { WS.cx = drag.c[0] - dx / r.width * 100 / WS.s; WS.cy = drag.c[1] - dy / r.height * 100 / (WS.s * RW); drawWorld(); }
    else if (el._vb && drag.c.length) { el._c = [drag.c[0] - dx / r.width * el._vb[2], drag.c[1] - dy / r.height * el._vb[3]]; drawMap(el); }
  });
  document.addEventListener('pointerup', function () { drag = null; setTimeout(function () { dragged = false; }, 0); });

  var tt;
  function openMenu(p) {
    var MENU = document.querySelector('.hq-menu'); if (!MENU) return;
    var d = p.dataset, xy = d.x + ', ' + d.y, way = '/way ' + d.zn + ' ' + d.x + ' ' + d.y + ' ' + d.t;
    MENU.innerHTML = '<b>' + esc(d.t) + '</b><small>' + esc(d.zn) + ' ' + xy + '</small>' +
      '<button type="button" role="menuitem" title="For TomTom or jj Travel" data-copy="' + esc(way) + '">Copy /way<code>' + esc(way) + '</code></button>' +
      '<button type="button" role="menuitem" data-copy="' + esc(xy) + '">Copy coordinates<code>' + esc(xy) + '</code></button>';
    MENU.hidden = false;
    var r = p.getBoundingClientRect(), mw = MENU.offsetWidth, mh = MENU.offsetHeight, left = cl(r.left + r.width / 2 - mw / 2, 8, innerWidth - mw - 8), top = r.bottom + 8;
    if (top + mh > innerHeight - 8) top = r.top - mh - 8;
    MENU.style.left = left + 'px'; MENU.style.top = top + 'px';
    var f = MENU.querySelector('button'); if (f && p.matches(':focus')) f.focus();
  }
  function closeMenu() { var m = document.querySelector('.hq-menu'); if (m) m.hidden = true; }
  function copy(t, label) {
    try { navigator.clipboard.writeText(t).catch(function () {}); } catch (e) {}
    var T = document.querySelector('.hq-toast'); if (!T) return;
    T.innerHTML = TICK + label + ' <code>' + esc(t) + '</code>';
    T.hidden = false; clearTimeout(tt); tt = setTimeout(function () { T.hidden = true; }, 2200);
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-x]')) { e.preventDefault(); openMenu(e.target); } });
  addEventListener('scroll', closeMenu, { passive: true });

  // ------------------------------------------------------------------ step card <-> world pin
  var hotN = null;
  function hot(n, force) {
    if (n === hotN && !force) return; hotN = n;
    document.querySelectorAll('.hq .hot').forEach(function (x) { x.classList.remove('hot'); });
    var hq = document.querySelector('.hq'); if (hq) hq.classList.toggle('hq-hot', !!n);
    if (n) document.querySelectorAll(n.split(' ').map(function (i) { return '.hq [data-n="' + i + '"], .hq [data-m~="' + i + '"]'; }).join(', ')).forEach(function (x) { x.classList.add('hot'); });   // (a mark for several steps: "2 3")
  }
  document.addEventListener('mouseover', function (e) { if (drag) return; var el = e.target.closest && e.target.closest('.hq [data-n]'); hot(el ? el.dataset.m || el.dataset.n : null); });

  // ------------------------------------------------------------------ your game files (jj Snapshot): done, in your log, progress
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
  function list(o) { return Object.keys(o || {}).sort(function (a, b) { return a - b; }).map(function (k) { return o[k]; }); }   // (a declaration: the Quests page runs game() too)
  function game() {
    if (!window.wsFiles || !wsFiles.get) return;
    wsFiles.get('snap').then(function (rec) {
      if (!rec || !rec.data) return;
      var db = parseLua(new TextDecoder('utf-8').decode(rec.data)).GearSnapshotDB, qs = db && db.quests;
      if (!qs) return;
      var fac = db.faction || (db.char && db.char.faction) || '';
      if (!fac) fac = /^(orc|undead|scourge|tauren|troll)$/i.test(db.race || '') ? 'Horde' : /^(human|dwarf|night ?elf|gnome)$/i.test(db.race || '') ? 'Alliance' : '';
      GAME = { name: db.name || '', cls: db['class'] || '', race: db.race || '', fac: /alliance/i.test(fac) ? 'A' : /horde/i.test(fac) ? 'H' : null, level: +db.level || 0, skills: db.skills || {},
               done: new Set(list(qs.done).map(Number)), log: {} };
      list(qs.log).forEach(function (x) { GAME.log[+x.id] = { ready: !!x.ready, obj: list(x.obj) }; });
      showGame();
    }).catch(function () {});
  }
  function showGame() {
    if (GAME && !Q && listRefresh) { listRefresh(); return; }
    if (!GAME || !Q) return;
    var rl = document.querySelector('.hq-you'); if (rl) rl.innerHTML = routeLine();   // (your side and professions)
    var who = document.getElementById('hqWho'), lg = GAME.log[Q.id], done = GAME.done.has(Q.id);
    // the fly lines and quest text now know your faction and name
    var keep = { s: scrollY }; render(); scrollTo(0, keep.s);
    who = document.getElementById('hqWho');
    var tip = function (t) { return hv(t, '<span class="hq-cl">From your game files' + (GAME.name ? ' (' + esc(GAME.name) + ')' : '') + '.</span>', 'hq-hn'); };
    if (done) { who.innerHTML = '<span class="hq-done">' + TICK + '</span>' + tip('You did this quest'); who.hidden = false; }
    else if (lg) {
      who.innerHTML = tip(lg.ready ? 'Ready to hand in' : 'In your log'); who.hidden = false;
      var obs = Q.o, nd = 0;
      obs.forEach(function (o, i) {
        var g = lg.obj.filter(function (x) { return x && x.text && x.text.toLowerCase().indexOf(String(o.n).toLowerCase().split(':')[0]) >= 0; })[0] || lg.obj[i];
        var el = document.querySelector('.hq-pg[data-pg="' + (i + 2) + '"]'); if (!g || !el) return;
        var have = +g.have || 0, need = +g.need || o.c || 1;
        if (g.done || have >= need) { nd++; el.innerHTML = '<span class="hq-done">' + TICK + 'Done</span>'; el.closest('.hq-s').classList.add('done'); }
        else el.innerHTML = '<span class="hq-prog"><span class="hq-bar" style="--p:' + Math.round(100 * have / need) + '%"><i></i></span><b class="hq-cnt2">' + have + '<i>/' + need + '</i></b></span>';
      });
      var s1 = document.querySelector('.hq-pg[data-pg="' + STEPS[0].n + '"]'); if (s1) s1.innerHTML = '<span class="hq-done">' + TICK + 'Taken</span>';
      if (obs.length) { var dt = document.getElementById('hqDoneT'), dd = document.getElementById('hqDoneD'); dt.hidden = dd.hidden = false; dd.textContent = nd + ' of ' + obs.length; }
    }
  }
  addEventListener('ws-files', function () { game(); }); addEventListener('ws-char', ownRoute);

  // ------------------------------------------------------------------ Find: any quest by name
  function findBox() { return '<label class="hq-find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input type="search" placeholder="Find any quest" autocomplete="off" aria-label="Find any quest"><span class="hq-res" hidden></span></label>'; }
  // index rows: [name, level, where, faction, slug, req level, kinds, classes, xp]. Level -1 or 0 = the quest takes your
  // level: the list sorts and filters those by their required level (el).
  function loadIndex() {
    return INDEX ? Promise.resolve(INDEX = own(INDEX)) : fetch(QD + 'index.json').then(function (r) { return r.json(); }).then(function (d) {
      var hol = {}; Object.keys(d.hol || {}).forEach(function (h) { d.hol[h].forEach(function (i) { hol[i] = h; }); });   // (scripts/quest_when.py)
      INDEX = Object.keys(d.q).map(function (k) {
        var v = d.q[k], x = { id: +k, n: v[0], lv: +v[1], w: v[2] || '', wa: v[2], wh: v[9], f: v[3], s: v[4], rl: +(v[5] || v[1]), k: v[6] || 0, cm: v[7] || 0, xp: Math.max(0, v[8] || 0), l: v[0].toLowerCase() };
        if (hol[k]) x.hol = hol[k];
        x.el = x.lv > 0 ? Math.max(x.lv, x.rl) : x.rl; return x;   // (a level 1 quest at the end of a level 12 chain stands with the level 12 ones, 23 Dec)
      });
      return own(INDEX);
    });
  }
  // (somebody gives it in each land: the zone of your side's, scripts/quest_lands.py)
  function own(l) { var h = myFac() === 'H'; l.forEach(function (x) { if (x.wh) x.w = h ? x.wh : x.wa; }); return l; }
  function search(t, max) {
    t = t.trim().toLowerCase(); if (!t) return [];
    var me = myFac(), out = INDEX.filter(function (x) { return x.l.indexOf(t) >= 0 || String(x.id) === t; });
    out.sort(function (a, b) { return (a.l.indexOf(t) !== 0) - (b.l.indexOf(t) !== 0) || ((me && a.f && a.f !== me) - (me && b.f && b.f !== me)) || a.lv - b.lv || a.n.localeCompare(b.n); });
    return out.slice(0, max || 12);
  }
  function rowHtml(x) { return '<a class="hq-ra" href="/quest/' + x.id + '/' + x.s + '"><b>' + esc(x.n) + '</b><i>' + x.lv + '</i><span>' + esc(x.w) + (x.f ? ' · ' + FAC[x.f] : '') + '</span></a>'; }
  function wireFind() {
    document.querySelectorAll('.hq-find input').forEach(function (inp) {
      var res = inp.parentNode.querySelector('.hq-res'), sel = -1;
      inp.addEventListener('focus', loadIndex, { once: true });
      inp.addEventListener('input', function () {
        loadIndex().then(function () { var l = search(inp.value); sel = -1; res.innerHTML = l.map(rowHtml).join('') || (inp.value.trim() ? '<span class="hq-none">No quest by that name</span>' : ''); res.hidden = !res.innerHTML; });
      });
      inp.addEventListener('keydown', function (e) {
        var as = res.querySelectorAll('a'); if (!as.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = cl(sel + (e.key === 'ArrowDown' ? 1 : -1), 0, as.length - 1); as.forEach(function (a, i) { a.classList.toggle('on', i === sel); }); }
        if (e.key === 'Enter') { e.preventDefault(); (as[sel < 0 ? 0 : sel]).click(); }
      });
      inp.addEventListener('blur', function () { setTimeout(function () { res.hidden = true; }, 150); });
    });
  }
  // ------------------------------------------------------------------ Quests page (/quest/): every quest, filters, sort
  // (4 Dec, after studying wowf.io's quest database: ours also knows your faction, class, level and done quests from
  // your game files, and which quests our Level route uses.) Filters live in the address, so a filtered list can be shared.
  var listRefresh;   // (set by findPage: it runs before the lines below, so nothing here may need a value)
  function siteChar() { try { return JSON.parse(ls('wf-char') || '{}') || {}; } catch (e) { return {}; } }
  function findPage() {
    // which holiday a quest belongs to stands on its row, in the filter's list too: they come and go (24 Dec)
    var ofHol = function (k) { return k === 'wg' ? 'wv' : k.slice(0, 2); }, holName = function (k) { return window.wsWhen ? wsWhen(k).name : ''; },
      holShort = function (k) { return holName(k).replace(/^Feast of | Fire Festival$|^Stranglethorn /, ''); };
    // one: every row on the list is of this holiday, which the line above the list names: only what is different stands on the row
    var holTag = function (k, one) {
      if (!window.wsWhen) return ''; var w = wsWhen(k), p = wsWhen(ofHol(k)), when = w.now ? '' : p.now ? 'from ' + w.when.replace(/ to .*/, '') : w.when.replace(/^in [A-Z][a-z ]+[A-Z]?[a-z]*, /, '').replace(/^Sundays.*/, 'Sundays');
      var s = one ? (p.now ? when : '') : holShort(k) + (when ? ', ' + when : '');
      return s ? '<em class="hol' + (w.now ? ' now' : '') + '" title="' + esc(w.when ? w.name + ': ' + w.when : w.name) + '">' + esc(s) + '</em>' : '';
    };
    var KINDS = [[1, 'Dungeon'], [2, 'Raid'], [4, 'Class'], [8, 'Elite'], [16, 'PvP'], [64, 'Holiday'], [32, 'On our route']];
    var LCLS = ['Warrior', 'Paladin', 'Hunter', 'Rogue', 'Priest', 'Shaman', 'Mage', 'Warlock', 'Druid'];
    var CCOL = { Warrior: '#c79c6e', Paladin: '#f58cba', Hunter: '#abd473', Rogue: '#fff569', Priest: '#ffffff', Shaman: '#2a8cff', Mage: '#69ccf0', Warlock: '#9482c9', Druid: '#ff7d0a' };
    root.innerHTML = '<div class="hq hq-findpage hq-loading"><header class="ws-ph"><span class="ws-crest" aria-hidden="true"><img class="flat" src="/assets/ui/hl-quest.png" alt=""></span><div><h1>Quests</h1>' +
      '<div class="ws-pl">Every quest on Forever: where to go, each step on a map, rewards</div></div></header>' +
      '<div class="hq-flt" id="hqFlt"></div><div class="hq-tbl" id="hqList"></div><p class="hq-q hq-wait">Loading quests…</p></div>';
    var P = new URLSearchParams(location.search), F = {
      q: P.get('q') || '', fac: P.get('fac'), lo: +P.get('lo') || 0, hi: +P.get('hi') || 0, k: +P.get('k') || 0,
      z: P.get('z') || '', c: P.get('c'), hide: P.get('hide') === '1', s: P.get('s') || 'lv', d: P.get('d') === '1' ? -1 : 1, v: P.get('v') === 'zones' ? 'z' : P.get('v') === 'mine' ? 'm' : '' }, shown = 100;
    function me() {   // what the site knows about you: game files first, then the class and level picked on Home
      var sc = siteChar(), cls = (GAME && GAME.cls) || sc.cls || '', lv = (GAME && GAME.level) || +sc.level || 0;
      cls = LCLS.filter(function (n) { return n.toLowerCase() === String(cls).toLowerCase(); })[0] || '';
      return { fac: myFac(), cls: cls, lv: lv };
    }
    function eff() {   // the filters in use: unset ones follow you
      var m = me();
      return { fac: F.fac == null ? (m.fac || '') : F.fac, c: F.c == null ? m.cls : F.c, m: m };
    }
    function save() {
      var o = new URLSearchParams();
      if (F.q) o.set('q', F.q); if (F.fac != null) o.set('fac', F.fac); if (F.lo) o.set('lo', F.lo); if (F.hi) o.set('hi', F.hi);
      if (F.k) o.set('k', F.k); if (F.z) o.set('z', F.z); if (F.c != null) o.set('c', F.c); if (F.hide) o.set('hide', '1');
      if (F.s !== 'lv') o.set('s', F.s); if (F.d < 0) o.set('d', '1'); if (F.v) o.set('v', F.v === 'm' ? 'mine' : 'zones');
      var u = location.pathname + (o.toString() ? '?' + o : ''); if (u !== location.pathname + location.search) history.replaceState(null, '', u);
    }
    function seg(name, val, opts) {
      return '<span class="hq-seg" role="group" aria-label="' + name + '">' + opts.map(function (o) {
        return '<button type="button" data-' + name + '="' + o[0] + '" class="' + (String(val) === String(o[0]) ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</span>';
    }
    function controls() {
      var e = eff(), m = e.m, zones = {};
      INDEX.forEach(function (x) { if (x.w) zones[x.w] = 1; });
      var dot = function (f) { return '<i class="hq-fd ' + f + '"></i>'; };
      var vw = seg('v', F.v, [['', 'List'], ['z', 'Zones by level'], ['m', 'Your quests']]).replace('class="hq-seg"', 'class="hq-seg hq-view"');
      if (F.v === 'm') { document.getElementById('hqFlt').innerHTML = '<div class="hq-frow">' + vw + '</div>'; wire(); return; }   // (Your quests: your file sets faction, class and level)
      document.getElementById('hqFlt').innerHTML = '<div class="hq-frow">' + vw + '</div>' +
        '<div class="hq-frow">' + (F.v ? '' : findBox().replace('Find any quest"', 'Find a quest by name"')) +
        seg('fac', e.fac, [['', 'Both factions'], ['A', dot('A') + 'Alliance'], ['H', dot('H') + 'Horde']]) +
        '<span class="hq-lvr"><span>Level</span><input type="number" min="1" max="60" inputmode="numeric" data-lo value="' + (F.lo || '') + '" placeholder="1" aria-label="Lowest level">' +
        '<i>to</i><input type="number" min="1" max="60" inputmode="numeric" data-hi value="' + (F.hi || '') + '" placeholder="60" aria-label="Highest level">' +
        (m.lv ? '<button type="button" class="hq-mylv" data-mylv title="Your level ' + m.lv + ': 3 below to 3 above">Mine</button>' : '') + '</span>' +
        (F.v ? '<button type="button" class="hq-reset" data-reset hidden>Reset</button></div>' : '</div>' +
        '<div class="hq-frow"><span class="hq-kinds">' + KINDS.map(function (k) { return '<button type="button" class="hq-chip' + (F.k & k[0] ? ' on' : '') + '" data-k="' + k[0] + '" aria-pressed="' + !!(F.k & k[0]) + '">' + k[1] + '</button>'; }).join('') + '</span>' +
        '<label class="hq-sel"><span>Zone</span><select data-z><option value="">Any</option>' + Object.keys(zones).sort().map(function (z) { return '<option' + (z === F.z ? ' selected' : '') + '>' + esc(z) + '</option>'; }).join('') + '</select></label>' +
        '<label class="hq-sel" title="Class quests of other classes are left out"><span>Class</span><select data-c><option value="">Any</option>' + LCLS.map(function (c) { return '<option' + (c === e.c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>' +
        (GAME ? '<button type="button" class="hq-chip' + (F.hide ? ' on' : '') + '" data-hide aria-pressed="' + F.hide + '">Hide done</button>' : '') +
        '<button type="button" class="hq-reset" data-reset hidden>Reset</button></div>');
      wire();
    }
    function wire() {
      var box = document.getElementById('hqFlt'), inp = box.querySelector('.hq-find input');
      if (inp) {
        box.querySelector('.hq-res').remove();
        inp.value = F.q;
        inp.addEventListener('input', function () { F.q = inp.value; shown = 100; draw(); });
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var a = document.querySelector('#hqList tbody a'); if (a) a.click(); } });
      }
      // The filter row is redrawn on every pick but the box stays, so its click and change listeners go on once
      // (8 Dec, Jun: Dungeon / Raid / Class did nothing: each redraw added another listener, so the second chip
      // clicked was flipped on and straight back off).
      if (box.dataset.wired) return; box.dataset.wired = '1';
      box.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.v != null) { if (F.v === b.dataset.v) return; F.v = b.dataset.v; }
        else if (b.dataset.fac != null) F.fac = b.dataset.fac;
        else if (b.dataset.k) F.k ^= +b.dataset.k;
        else if (b.hasAttribute('data-hide')) F.hide = !F.hide;
        else if (b.hasAttribute('data-mylv')) { var l = me().lv; F.lo = Math.max(1, l - 3); F.hi = Math.min(60, l + 3); }
        else if (b.hasAttribute('data-reset')) { F = { q: '', fac: null, lo: 0, hi: 0, k: 0, z: '', c: null, hide: false, s: 'lv', d: 1, v: F.v }; }
        else return;
        shown = 100; controls(); draw();
      });
      box.addEventListener('change', function (e) {
        var t = e.target;
        if (t.hasAttribute('data-z')) F.z = t.value;
        else if (t.hasAttribute('data-c')) F.c = t.value;
        else if (t.hasAttribute('data-lo') || t.hasAttribute('data-hi')) {
          var v = t.value ? cl(Math.round(+t.value), 1, 60) : 0; F[t.hasAttribute('data-lo') ? 'lo' : 'hi'] = v; t.value = v || '';
        } else return;
        shown = 100; draw();
      });
    }
    function rows() {
      var e = eff(), t = F.q.trim().toLowerCase(), lo = F.lo || 1, hi = F.hi || 60, ci = LCLS.indexOf(e.c);
      if (lo > hi) { var sw = lo; lo = hi; hi = sw; }
      var out = INDEX.filter(function (x) {
        if (t && x.l.indexOf(t) < 0 && String(x.id) !== t && !(x.hol && holName(x.hol).toLowerCase().indexOf(t) >= 0)) return false;
        if (e.fac && x.f && x.f !== e.fac) return false;
        if ((F.lo || F.hi) && (x.el < lo || x.el > hi)) return false;
        if (F.k && !(x.k & F.k)) return false;
        if (F.z && x.w !== F.z) return false;
        if (ci >= 0 && x.cm && !(x.cm & (1 << ci))) return false;
        if (F.hide && GAME && GAME.done.has(x.id)) return false;
        return true;
      });
      var by = { lv: function (x) { return x.el; }, n: function (x) { return x.l; }, w: function (x) { return x.w.toLowerCase(); }, rl: function (x) { return x.rl; }, xp: function (x) { return x.xp; } }[F.s] || function (x) { return x.el; };
      var open = {}, can = function (x) { if (!(F.k & 64) || !x.hol) return 0; if (open[x.hol] == null) open[x.hol] = window.wsWhen && wsWhen(x.hol).now ? 0 : 1; return open[x.hol]; };   // (holiday quests: what you can do today first)
      out.sort(function (a, b) { var p = by(a), q = by(b); return can(a) - can(b) || (p < q ? -1 : p > q ? 1 : 0) * F.d || a.el - b.el || a.n.localeCompare(b.n); });
      return out;
    }
    function draw() {
      save();
      var custom = F.q || F.fac != null || F.lo || F.hi || F.k || F.z || F.c != null || F.hide;
      var rb = document.querySelector('#hqFlt [data-reset]'); if (rb) rb.hidden = !(F.v ? F.fac != null || F.lo || F.hi : custom);
      if (F.v === 'm') return drawMine();
      if (F.v) return drawZones();
      var list = rows(), e = eff(), box = document.getElementById('hqList'), plv = e.m.lv;
      // quests that look the same in every column (and are as far along for you) stand on one line, which says how many they are
      // (23 Dec: "Onu is Meditating" twice). The numbers above and below the list count quests, so they add up.
      var one = list.length && list[0].hol && list.every(function (x) { return x.hol && ofHol(x.hol) === ofHol(list[0].hol); }) ? ofHol(list[0].hol) : '';
      var at = {}, lines = [], thin = THIN.matches;   // (a phone shows no Req and XP: what differs only there looks the same)
      list.forEach(function (x) {
        var k = [x.l, x.lv, x.w, x.f, thin || x.rl, x.k, x.hol, x.cm, thin || x.xp, GAME && GAME.done.has(x.id) ? 1 : 0, GAME && GAME.log[x.id] ? x.id : 0].join('|');
        if (at[k]) at[k].m++; else lines.push(at[k] = { x: x, m: 1 });
      });
      var sum = function (l) { return l.reduce(function (n, o) { return n + o.m; }, 0); };
      // 16 Dec: the level in the game's quest colour for you (red far above you ... grey), once the site knows your level
      var lvCell = function (x) {
        if (!(x.lv > 0)) return '<td class="num"><span class="hq-any" title="Takes your level">yours</span>';
        if (x.lv < x.rl) return '<td class="num"><span class="hq-any" title="A level ' + x.lv + ' quest that you can take from level ' + x.rl + '">from ' + x.rl + '</span>';
        if (!plv) return '<td class="num">' + x.lv;
        var c = qcol(x.lv, plv); return '<td class="num qc-' + c + '" title="Level ' + x.lv + ', ' + QCOLN[c] + ' (you are ' + plv + ')">' + x.lv;
      };
      var th = function (k, label, cls) { return '<th class="' + (cls || '') + '" aria-sort="' + (F.s === k ? (F.d > 0 ? 'ascending' : 'descending') : 'none') + '"><button type="button" data-s="' + k + '">' + label + (F.s === k ? '<i>' + (F.d > 0 ? '▲' : '▼') + '</i>' : '') + '</button></th>'; };
      var st = function (x) {
        if (!GAME) return '';
        var lg = GAME.log[x.id];
        return '<td class="st">' + (GAME.done.has(x.id) ? '<span class="hq-done" title="You did this quest">' + TICK + '</span>' : lg ? '<span class="hq-lg' + (lg.ready ? ' rd' : '') + '" title="' + (lg.ready ? 'Ready to hand in' : 'In your quest log') + '"></span>' : '') + '</td>';
      };
      var tags = function (x, m) {
        var o = m > 1 ? '<em class="nq" title="' + m + ' quests with this name: the quest&#39;s page lists the others">' + m + ' quests</em>' : '';
        var on = F.k === 0 ? 0 : F.k;   // (a kind you filter by is no news on every row)
        if (x.k & 1 & ~on) o += '<em class="dn">Dungeon</em>'; if (x.k & 2 & ~on) o += '<em class="rd">Raid</em>'; if (x.k & 8 & ~on) o += '<em>Elite</em>'; if (x.k & 16 & ~on) o += '<em>PvP</em>'; if (x.hol) o += holTag(x.hol, one);
        if (x.cm) LCLS.forEach(function (c, i) { if (x.cm & (1 << i)) o += '<em class="cl" style="--c:' + CCOL[c] + '">' + c + '</em>'; });
        return o;
      };
      var head = '<div class="hq-cnt"><b>' + nf(list.length) + '</b> ' + (list.length === 1 ? 'quest' : 'quests') + (one ? ' · <span class="hq-hol">' + esc(holShort(one)) + (wsWhen(one).when ? ', ' + wsWhen(one).when.replace(/^now, /, 'now ') : '') + '</span>' : '') +
        (((e.fac && F.fac == null) || (e.c && F.c == null)) ? '<i title="From your game files or the class you picked on Home"> · for your ' + [F.fac == null && e.fac ? FAC[e.fac] : '', F.c == null && e.c ? e.c : 'character'].filter(Boolean).join(' ') + '</i>' : '') + '</div>';
      if (!list.length) {   // why, and the way back (23 Dec)
        box.innerHTML = head + '<p class="hq-none"></p>';
        var tq = F.q.trim().toLowerCase(), go = function (q) { return function () { F = { q: q, fac: q ? '' : null, lo: 0, hi: 0, k: 0, z: '', c: q ? '' : null, hide: false, s: 'lv', d: 1, v: F.v }; shown = 100; controls(); draw(); var f1 = document.querySelector('#hqFlt .hq-find input'); if (f1 && !matchMedia('(pointer: coarse)').matches) f1.focus(); }; };
        wsNone(box.lastChild, { q: F.q, n: tq ? INDEX.filter(function (x) { return x.l.indexOf(tq) >= 0; }).length : 0, one: 'quest', many: 'quests', show: go(F.q), all: go('') }); return;
      }
      box.innerHTML = head + '<table><thead><tr>' + (GAME ? '<th class="st"><span class="vh">Status</span></th>' : '') + th('n', 'Quest') + th('w', 'Zone') + th('lv', 'Level', 'num') + th('rl', 'Needs', 'num rq') + th('xp', 'XP', 'num xp') + '</tr></thead><tbody>' +
        lines.slice(0, shown).map(function (o) {
          var x = o.x; return '<tr' + (GAME && GAME.done.has(x.id) ? ' class="dn"' : '') + '>' + st(x) + '<td class="nm"><a class="hq-qa" href="/quest/' + x.id + '/' + x.s + '">' + esc(x.n) + '</a>' + tags(x, o.m) + '</td>' +
            '<td class="zn">' + (x.f ? '<i class="hq-fd ' + x.f + '" title="' + FAC[x.f] + ' only"></i>' : '<i class="hq-fd"></i>') + (x.w ? esc(x.w) : '<i class="hq-noz" title="We don\'t know where this one starts">—</i>') + '</td>' + lvCell(x) + '</td><td class="num rq">' + x.rl + '</td><td class="num xp">' + (x.xp ? nf(x.xp) : '') + '</td></tr>';
        }).join('') + '</tbody></table>' +
        (lines.length > shown ? '<button type="button" class="hq-more" data-more>Show ' + nf(sum(lines.slice(shown, shown + 100))) + ' more <i>of ' + nf(sum(lines.slice(shown))) + '</i></button>' : '');
    }

    // Zones by level (4 Dec, after wowf.io's chart): worked out from our own quest data, so Forever's new zones and
    // changed levels are in it. Each zone gets a small bar per level (how many quests of that level it has) and its
    // main range: the narrowest run of levels that holds three quarters of its quests. Cities, dungeon, raid, class,
    // holiday and PvP quests and level 60 quests (Darkmoon Faire turn-ins, crafting) are left out: they don't tell where to level.
    // With a faction picked, the other faction's zones are left out (a few neutral quests don't make Duskwood a Horde zone).
    var CITY = { 'Orgrimmar': 1, 'Stormwind City': 1, 'Ironforge': 1, 'Darnassus': 1, 'Thunder Bluff': 1, 'Undercity': 1, 'Moonglade': 1, 'City of Dalaran': 1 };
    function zoneRanges(fac) {
      var by = {}, side = {}, low = {};   // low: quests of level 1 and 2, class quests too. Five or more: characters start there, so the zone begins at 1 (jj Map 0.2.83, same rule)
      INDEX.forEach(function (x) {
        if (x.lv > 0 && x.lv < 3) low[x.w] = (low[x.w] || 0) + 1;
        if (!x.w || CITY[x.w] || !(x.lv > 0 && x.lv < 60) || x.k & 87) return;
        var s = side[x.w] = side[x.w] || { A: 0, H: 0, N: 0 }; s[x.f || 'N']++;
        if (fac && x.f && x.f !== fac) return;
        (by[x.w] = by[x.w] || []).push(x.lv);
      });
      return Object.keys(by).filter(function (w) { return by[w].length >= 8; }).map(function (w) {
        var a = by[w].sort(function (p, q) { return p - q; }), n = a.length, k = Math.ceil(n * 0.75), lo = a[0], hi = a[n - 1], c = [], s = side[w];
        for (var i = 0; i + k <= n; i++) if (a[i + k - 1] - a[i] < hi - lo) { lo = a[i]; hi = a[i + k - 1]; }
        if (low[w] >= 5) lo = 1;   // characters start here
        a.forEach(function (l) { c[l] = (c[l] || 0) + 1; });
        var all = s.A + s.H + s.N;   // a faction's zone: most of its quests are that faction's, next to none the other's
        return { w: w, n: n, lo: lo, hi: hi, c: c, f: s.A >= all / 2 && s.H <= s.A * 0.1 ? 'A' : s.H >= all / 2 && s.A <= s.H * 0.1 ? 'H' : '' };
      }).filter(function (z) { return !fac || !z.f || z.f === fac; }).sort(function (p, q) { return p.lo - q.lo || p.hi - q.hi || p.w.localeCompare(q.w); });
    }
    function drawZones() {
      var e = eff(), box = document.getElementById('hqList'), zs = zoneRanges(e.fac), my = e.m.lv && e.m.lv < 60 ? e.m.lv : 0;
      var lo = F.lo || 1, hi = F.hi || 60; if (lo > hi) { var sw = lo; lo = hi; hi = sw; }
      var pos = function (l) { return ((l - 1) / 59 * 100).toFixed(2) + '%'; };
      var axis = [1, 10, 20, 30, 40, 50, 60].map(function (l) { return '<i style="left:' + pos(l) + '">' + l + '</i>'; }).join('');
      var rowsH = zs.map(function (z) {
        var mx = Math.max.apply(null, z.c.filter(Boolean)), bars = '';
        for (var l = 1; l < 60; l++) if (z.c[l]) {
          var h = Math.max(1.5, 14 * Math.sqrt(z.c[l] / mx));
          bars += '<rect x="' + (l - 1 + 0.12) + '" y="' + (14 - h).toFixed(2) + '" width=".76" height="' + h.toFixed(2) + '"' + (l >= z.lo && l <= z.hi ? ' class="in"' : '') + '><title>Level ' + l + ': ' + z.c[l] + (z.c[l] === 1 ? ' quest' : ' quests') + '</title></rect>';
        }
        var out = (F.lo || F.hi) && (z.hi < lo || z.lo > hi), fit = my && my >= z.lo && my <= z.hi;
        var q = new URLSearchParams({ z: z.w }); if (F.fac != null) q.set('fac', F.fac);
        return '<a class="hq-zr ' + (z.f || 'N') + (out ? ' out' : '') + (fit ? ' fit' : '') + '" href="/quest/?' + q + '" data-zone="' + esc(z.w) + '">' +
          '<span class="zn"><i class="hq-fd ' + z.f + '"' + (z.f ? ' title="' + FAC[z.f] + ' zone"' : ' title="Both factions"') + '></i>' + esc(z.w) + '</span>' +
          '<span class="tr"><svg viewBox="0 0 59 14" preserveAspectRatio="none" aria-hidden="true">' + bars + '</svg></span>' +
          '<span class="rg">' + (z.lo === z.hi ? z.lo : z.lo + '–' + z.hi) + '</span></a>';
      }).join('');
      box.innerHTML = '<div class="hq-cnt"><b>' + zs.length + '</b> zones' + (e.fac && F.fac == null ? '<i title="From your game files"> · on your side, ' + FAC[e.fac] + '</i>' : '') +
        '<i class="hq-zkey"> · bars: quests at each level, lit part: where most of them are</i></div>' +
        '<div class="hq-zg"' + (my ? ' style="--me:' + pos(my) + '"' : '') + '><div class="hq-zax"><span></span><span class="tr">' + axis +
        (my ? '<b class="me" style="left:' + pos(my) + '">You ' + my + '</b>' : '') + '</span><span class="rg">Level</span></div>' + rowsH + '</div>';
    }
    // Your quests (12 Dec, board pick after the Wowhead Forever study; their Quest Unstuck needs their desktop app to upload
    // your character): every quest chain set against your own jj Snapshot file, read here in the browser. Chains come from
    // scripts/quest_mine.py (whole stories, the game's own "needs" links). A chain falls in one group:
    //   go     you started it (a quest done or in your log) and can go on now: what to do next and where
    //   ready  not started, its first quest is open to you, near your level (5 below to 3 above)
    //   wait   the next quest needs a level or another quest first: which one, as a link
    //   left   everything still to do is grey for you (the game's grey level, the same as for monsters)
    // Inside a group: quests ready to hand in first, then one zone at a time (Jun's #1: less travel), the zone with most first.
    var MINE = null, MSHOW = { go: 9, ready: 9, wait: 6, left: 6 };
    function loadMine() { return MINE ? Promise.resolve(MINE) : fetch(QD + 'mine.json').then(function (r) { return r.json(); }).then(function (d) { MINE = d; return d; }); }
    // the game's quest colours: red 5+ above you, orange 3-4 above, yellow 2 below to 2 above, green down to the grey level, then grey
    function greyLv(p) { return p <= 5 ? 0 : p <= 39 ? p - 5 - Math.floor(p / 10) : p <= 59 ? p - 1 - Math.floor(p / 5) : p - 9; }
    function qcol(q, p) { var d = q - p; return d >= 5 ? 'red' : d >= 3 ? 'ora' : d >= -2 ? 'yel' : q > greyLv(p) ? 'grn' : 'gry'; }
    var QCOLN = { red: 'red: far above you', ora: 'orange: above you', yel: 'yellow: your level', grn: 'green: easy', gry: 'gray: little XP' };
    function mineGroups() {
      var by = {}; INDEX.forEach(function (x) { by[x.id] = x; });
      var m = me(), fac = GAME.fac, ci = LCLS.indexOf(m.cls), lv = GAME.level || m.lv || 1, grey = greyLv(lv);
      var vis = function (id) { var x = by[id]; return !!x && !(fac && x.f && x.f !== fac) && !(x.cm && (ci < 0 || !(x.cm & (1 << ci)))); };
      var did = function (id) { return GAME.done.has(id); };
      var Z = function (i) { return i >= 0 ? MINE.z[i] : ''; };
      var G = { go: [], ready: [], wait: [], left: [], fin: 0, lv: lv, grey: grey };
      MINE.c.forEach(function (c) {
        var rows = c.filter(function (r) { return vis(r[0]); }).map(function (r) {
          // (another copy of the same quest, e.g. a repeatable's first time, is not a quest to do first)
          var own = function (p) { return vis(p) && by[p].n !== by[r[0]].n; };
          return { id: r[0], st: r[1], x: by[r[0]], done: did(r[0]), log: GAME.log[r[0]], all: r[2].filter(own), any: r[3].filter(own) };
        });
        if (rows.length < 2) return;
        var nd = 0, todo = [];
        rows.forEach(function (r) {
          if (r.done) { nd++; return; }
          todo.push(r);
          if (r.log) return;
          r.miss = r.all.filter(function (p) { return !did(p); });
          if (r.any.length && !r.any.some(did)) r.miss.push(r.any[0]);
          r.lvl = r.x.rl > lv ? r.x.rl : 0;
          r.open = !r.miss.length && !r.lvl;
        });
        if (!todo.length) { G.fin++; return; }
        var logs = todo.filter(function (r) { return r.log; }), open = todo.filter(function (r) { return r.open; });
        logs.sort(function (a, b) { return !!b.log.ready - !!a.log.ready; });
        var shut = todo.filter(function (r) { return !r.log && !r.open; });
        var started = nd > 0 || logs.length > 0;
        var far = todo.every(function (r) { return r.x.lv > 0 && r.x.lv <= grey; });
        var next = logs.concat(open)[0] || shut[0], g = MINE.g[next.id] || ['', -1, 0, '', -1, '', -1];
        // the place this card sends you: the hand-in, the objective, or the quest giver
        var where = next.log ? (next.log.ready || !g[5] ? Z(g[4]) : Z(g[6]) || Z(g[1])) : Z(g[1]);
        var ch = { rows: rows, nd: nd, next: next, g: g, more: logs.length + open.length - 1, xp: todo.reduce(function (a, r) { return a + (r.x.xp || 0); }, 0),
          title: rows[0].x.n, w: where || next.x.w, lv: next.x.lv > 0 ? next.x.lv : next.x.rl, started: started, hand: !!(next.log && next.log.ready) };
        if (far && (started || open.length)) { G.left.push(ch); return; }
        if (logs.length || (started && open.length)) { G.go.push(ch); return; }
        if (!started && open.length) { if (ch.lv >= lv - 5 && ch.lv <= lv + 3) G.ready.push(ch); return; }
        if (shut.length && (started || (next.x.rl <= lv + 5 && next.lvl))) G.wait.push(ch);
      });
      // one zone at a time: ready-to-hand-in first, then the zone with the most cards; inside a zone the nearest level first
      ['go', 'ready', 'wait', 'left'].forEach(function (k) {
        var n = {}; G[k].forEach(function (c) { n[c.w] = (n[c.w] || 0) + 1; });
        G[k].sort(function (a, b) { return b.hand - a.hand || (a.hand ? 0 : n[b.w] - n[a.w] || a.w.localeCompare(b.w)) ||
          (k === 'wait' ? (a.next.lvl || 0) - (b.next.lvl || 0) : k === 'left' ? b.lv - a.lv : Math.abs(a.lv - lv) - Math.abs(b.lv - lv)) || b.xp - a.xp; });
      });
      return G;
    }
    function mineCard(ch, lv, showZone) {
      var r = ch.next, x = r.x, g = ch.g, n = ch.rows.length, pct = Math.round(ch.nd / n * 100), what, Z = function (i) { return i >= 0 ? MINE.z[i] : ''; };
      var ql = function (id) { var q = INDEX.filter(function (y) { return y.id === id; })[0]; return q ? '<a href="/quest/' + q.id + '/' + q.s + '">' + esc(q.n) + '</a>' : ''; };
      var at = function (name, z) { return '<b>' + esc(name) + '</b>' + (z ? ' in ' + esc(z) : ''); };
      if (r.log) what = r.log.ready || !g[5] ? (g[3] ? (r.log.ready ? '<em class="rd">Hand in</em> to ' : 'Talk to ') + at(g[3], Z(g[4])) : '<em class="rd">Ready to hand in</em>')
        : '<em class="lg">To do</em> ' + esc(g[5]) + (Z(g[6]) ? ' · ' + esc(Z(g[6])) : '');
      else if (r.open) what = !g[0] ? 'You can take it now' : (g[2] === 2 ? 'Starts from an item: <b>' + esc(g[0]) + '</b>' : (g[2] === 1 ? 'Starts at ' : 'Get it from ') + at(g[0], Z(g[1])));
      else if (r.lvl) what = '<em class="lk">Reach level ' + r.lvl + '</em>' + (r.miss.length ? ' and do ' + ql(r.miss[0]) + ' first' : '');
      else what = '<em class="lk">First do</em> ' + ql(r.miss[0]);
      var ql_ = x.lv > 0 ? x.lv : x.rl, col = qcol(ql_, lv);
      return '<article class="hq-mc">' +
        '<div class="hq-mh"><a class="hq-mt" href="/quest/' + ch.rows[0].x.id + '/' + ch.rows[0].x.s + '#hqChain">' + esc(ch.title) + '</a>' +
          (showZone ? '<span class="hq-mz">' + esc(ch.w) + '</span>' : '') + '</div>' +
        '<div class="hq-mp" title="' + ch.nd + ' of ' + n + ' quests of this chain done"><span class="bar"><i style="width:' + pct + '%"></i></span><span class="n"><b>' + ch.nd + '</b> of ' + n + '</span></div>' +
        '<div class="hq-mn"><span class="lv ' + col + '" title="Quest level ' + ql_ + ' (' + QCOLN[col] + ')">' + ql_ + '</span><a href="/quest/' + x.id + '/' + x.s + '">' + esc(x.n) + '</a>' +
          (x.k & 1 ? '<em class="dn">Dungeon</em>' : x.k & 2 ? '<em class="rd">Raid</em>' : '') +
          (ch.more > 0 ? '<i class="hq-mm">and ' + ch.more + ' more</i>' : '') + '</div>' +
        '<div class="hq-mw">' + what + '</div>' +
        (ch.xp ? '<div class="hq-mx">' + nf(ch.xp) + ' XP left</div>' : '') + '</article>';
    }
    function drawMine() {
      var box = document.getElementById('hqList');
      if (!GAME) {
        box.innerHTML = '<div class="hq-m0"><p><b>Load your game files</b> and this page sorts every quest chain for your character: the ones you started, the ones you can start now, the ones waiting on a level or another quest, and the ones you left behind.</p>' +
          '<p class="hq-q">It reads the jj Snapshot file in your WoW folder, here in your browser. Nothing is uploaded.</p>' +
          '<button type="button" class="hq-more" data-loadfiles>Load game files</button></div>';
        return;
      }
      if (!MINE) { box.innerHTML = '<p class="hq-q">Loading your chains…</p>'; loadMine().then(function () { if (F.v === 'm') drawMine(); }); return; }
      var G = mineGroups(), log = Object.keys(GAME.log).length;
      var sec = function (k, title, line) {
        var l = G[k]; if (!l.length) return '';
        var shown = l.slice(0, MSHOW[k]), h = '', cur = null, nz = {};
        l.forEach(function (c) { var z = c.hand ? '\u0001' : c.w; nz[z] = (nz[z] || 0) + 1; });
        shown.forEach(function (c) {
          var z = c.hand ? '\u0001' : c.w;
          if (z !== cur) { h += (cur === null ? '' : '</div>') + '<h3 class="hq-mzh">' + (c.hand ? 'Ready to hand in' : esc(z || 'Other places')) + ' <span>' + nz[z] + '</span></h3><div class="hq-mg">'; cur = z; }
          h += mineCard(c, G.lv, c.hand);
        });
        return '<section class="hq-ms" data-g="' + k + '"><h2 class="hq-h2">' + title + ' <span>' + l.length + '</span></h2><p class="hq-ml">' + line + '</p>' + h + '</div>' +
          (l.length > MSHOW[k] ? '<button type="button" class="hq-more" data-mmore="' + k + '">Show ' + Math.min(12, l.length - MSHOW[k]) + ' more</button>' : '') + '</section>';
      };
      box.innerHTML = '<div class="hq-cnt"><b>' + esc(GAME.name || 'Your character') + '</b> · level ' + G.lv + ' · ' + nf(GAME.done.size) + ' quests done · ' + log + ' in your log · ' + G.fin + ' chains finished</div>' +
        sec('go', 'Pick up where you left off', 'Chains you started: what to do next, and where.') +
        sec('ready', 'Ready to start', 'Chains you haven\'t started, open to you now, near your level.') +
        sec('wait', 'Waiting on something', 'The next quest needs a higher level or another quest first.') +
        sec('left', 'Left behind', 'Chains where everything left is gray for you (level ' + G.grey + ' or lower).') +
        (G.go.length + G.ready.length + G.wait.length + G.left.length ? '' : '<p class="hq-none">Every chain open to you is done.</p>');
    }
    document.getElementById('hqList').addEventListener('click', function (e) {
      var zr = e.target.closest('.hq-zr');
      if (zr && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); F.v = ''; F.z = zr.dataset.zone; F.lo = F.hi = 0; shown = 100; controls(); draw(); scrollTo(0, 0); return; }
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.s) { if (F.s === b.dataset.s) F.d = -F.d; else { F.s = b.dataset.s; F.d = b.dataset.s === 'xp' ? -1 : 1; } draw(); }
      else if (b.hasAttribute('data-more')) { shown += 100; draw(); }
      else if (b.dataset.mmore) { MSHOW[b.dataset.mmore] += 12; drawMine(); }
      else if (b.hasAttribute('data-loadfiles')) { var lf = document.querySelector('[data-ws-files]'); if (lf) lf.click(); }
    });
    listRefresh = function () { if (INDEX) { controls(); draw(); } };
    THIN.addEventListener('change', function () { if (INDEX && !F.v) draw(); });
    // page jumps (site speed, 6 Dec): the filters and list stay hidden behind one "Loading quests…" line until the data is in
    var loaded = function () { var w = document.querySelector('.hq-loading'); if (w) w.classList.remove('hq-loading'); };
    // "On your route" is your own class and race's, as on the quest's page (without a character: on any of our routes)
    var mine = window.wsRoute ? wsRoute().then(function (d) { if (d) { OWN = d; KINDS[6][1] = 'On your route'; } }) : null;
    Promise.all([loadIndex(), mine]).then(function () { if (OWN) INDEX.forEach(function (x) { x.k = x.k & ~32 | (OWN.q[x.id] ? 32 : 0); }); loaded(); controls(); draw(); var fi = document.querySelector('#hqFlt .hq-find input'); if (fi && !matchMedia('(pointer: coarse)').matches) fi.focus(); })
      .catch(function () { loaded(); document.getElementById('hqList').innerHTML = '<p>Could not load the quests. Check your connection and reload.</p>'; });
    game(); addEventListener('ws-files', function () { game(); });   // (the one further down is never reached on this page)
  }
})();
