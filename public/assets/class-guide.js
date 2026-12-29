/* Class leveling guides (/hunter-guide/ and the classes after it, 16 Dec): what to do at every level, with the Warlock guide's
   layout. Drawn from /<class>-guide/data/guide.json (scripts/class_guides.py): the talent order is checked against Forever's
   talent tree, and the trainer, weapons, racials, pet skills and dungeons come from the game's own files. */
(function () {
  'use strict';
  var root = document.getElementById('cg'); if (!root) return;
  var ICON = 'https://wow.zamimg.com/images/wow/icons/medium/';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var img = function (k, cls, alt) { return '<img class="ic ' + (cls || 'm') + '" src="' + ICON + esc(k || 'inv_misc_questionmark') + '.jpg" alt="' + esc(alt || '') + '" loading="lazy" onerror="this.style.visibility=\'hidden\'">'; };
  var tipA = function (t, s, d, e) { return ' data-tt="' + esc(t) + '" data-ts="' + esc(s || '') + '" data-td="' + esc(d || '') + '" data-te="' + esc(e || '') + '"'; };
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  var D, L = 10, FAC = 'H', TAB = 'now', MODE = 'one', byLv = {}, KEY = '';
  var TC = ['#d8a24a', '#6ea8e0', '#7fbf6a'];   // tree colours: first, second, third tab

  function coin(c) {
    if (!c) return 'Free';   // the game's coins (site.css .coin)
    var g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100;
    return '<span class="coin cg-coin">' + (g ? '<span class="g">' + g + '<span class="u"></span></span>' : '') + (s ? '<span class="s">' + s + '<span class="u"></span></span>' : '') +
      (k && !g ? '<span class="c">' + k + '<span class="u"></span></span>' : '') + '</span>';
  }
  function spell(n) {   // a spell, talent, pet skill or racial with its icon (tooltip: its text)
    var ic = D.icon[n], lv = D.known[n];
    return '<span class="sp"' + tipA(n, lv > 1 ? 'From level ' + lv : '', D.text[n] || '') + '>' + (ic ? '<img src="' + ICON + ic + '.jpg" alt="">' : '') + esc(n) + '</span>';
  }
  // {Spell} marks: the spell with its icon and tooltip; bare (no icon) where a big icon already stands beside the line
  var rich = function (t, bare) { return String(t).replace(/\{([^}]+)\}/g, function (m, n) { return bare ? '<b' + tipA(n, D.known[n] > 1 ? 'From level ' + D.known[n] : '', D.text[n] || '') + '>' + esc(n) + '</b>' : spell(n); }); };
  // a note may carry the level it starts at, "(26)": hidden before that level on My level, a "from 26" tag on Rotation
  function note(t, l, from) {
    var m = /\s*\((\d+)\)/.exec(t), n = m ? +m[1] : 0;
    if (from == null && n > l) return null;
    return rich(m ? t.replace(m[0], from != null && n > from ? ' <span class="cg-from">from ' + n + '</span>' : '') : t);
  }
  var li = function (a) { return a.filter(function (x) { return x != null; }).map(function (x) { return '<li>' + x + '</li>'; }).join(''); };
  var petName = function () { return 'pet'; };

  // ---------------------------------------------------------------- talents by level
  function planIndex() {
    var seen = {};
    D.plan.forEach(function (p) {
      var off = seen[p[2]] || 0; seen[p[2]] = off + p[1] - p[0] + 1;
      for (var l = p[0]; l <= p[1]; l++) byLv[l] = { name: p[2], why: p[3], differ: p[4], rank: off + l - p[0] + 1, from: p[0], to: p[1] };
    });
  }
  var TAL = {};
  function talentsAt(l) { var s = {}; for (var x = 10; x <= l; x++) if (byLv[x]) s[byLv[x].name] = (s[byLv[x].name] || 0) + 1; return s; }
  function split(l) { var s = talentsAt(l), t = [0, 0, 0]; Object.keys(s).forEach(function (n) { t[TAL[n].t] += s[n]; }); return t; }

  // ---------------------------------------------------------------- header + bar
  function shell() {
    var saved = +ls.get(KEY + '.lv'), mine = myLv();
    var q = new URLSearchParams(location.search), ql = +q.get('l'), qf = q.get('f');   // a shared link (?l=25&f=A) wins over what this browser saved
    if (mine && +ls.get(KEY + '.me') !== mine) saved = 0;   // you leveled up (or loaded a file) since you last moved the slider: your own level again
    L = Math.min(60, Math.max(1, ql || saved || mine || 10));
    FAC = (qf === 'H' || qf === 'A' ? qf : '') || pickedFac() || myFac() || 'H';
    var best = bestStat(30);
    var tabs = [['now', 'My level', 'classicon_' + D.cls.toLowerCase()], ['rotation', 'Rotation', D.hero.tabs.rotation], ['talents', 'Talents', 'ability_marksmanship'],
      ['pets', 'Pets', 'ability_hunter_beasttaming'], ['gear', 'Gear', D.hero.tabs.gear], ['dungeons', 'Dungeons', 'inv_misc_key_14'],
      ['macros', 'Macros', 'inv_misc_note_02'], ['race', 'Race & tips', 'inv_misc_groupneedmore']].filter(function (t) { return t[0] !== 'pets' || D.pets; });
    if (!tabs.some(function (t) { return t[0] === TAB; })) TAB = 'now';   // an old or mistyped link: never an empty guide
    root.innerHTML = '<header class="ws-ph"><span class="ws-crest" aria-hidden="true"><img src="/assets/icons/classicon_' + D.cls.toLowerCase() + '.webp" alt="" width="30" height="30"></span>' +
        '<div><h1>' + esc(D.name) + ' leveling guide</h1><p class="ws-pl">' + esc(D.hero.sub) + '</p></div></header>' +
      '<div class="ws-prow"><ol class="cg-start"><li>Set your level below</li><li>Follow the cards for that level</li><li>Come back each time you level up</li></ol>' +
        '<span class="cg-fac" role="group" aria-label="Your faction"><button type="button" data-fac="H" aria-pressed="' + (FAC === 'H') + '"><i class="H"></i>Horde</button><button type="button" data-fac="A" aria-pressed="' + (FAC === 'A') + '"><i class="A"></i>Alliance</button></span></div>' +
      '<div class="cg-tags"><span class="cg-tag">' + '<img src="' + ICON + D.spec.icon + '.jpg" alt="">' + esc(D.spec.name) + ' <em>' + esc(D.spec.split) + '</em></span>' +
        '<span class="cg-tag"><img src="' + ICON + best[1] + '.jpg" alt="">Best stat <em>' + esc(best[0]) + '</em></span>' +
        '<span class="cg-tag"><img src="' + ICON + D.hero.tag[0] + '.jpg" alt="">' + esc(D.hero.tag[1]) + ' <em>' + esc(D.hero.tag[2]) + '</em></span></div>' +
      '<div class="cg-bar"><div class="cg-row"><label for="cgLv" id="cgLvLab">My level</label><div class="cg-step"><button type="button" data-d="-1" aria-label="Level down">−</button>' +
        '<input id="cgLv" type="number" min="1" max="60" value="' + L + '" inputmode="numeric"><button type="button" data-d="1" aria-label="Level up">+</button></div>' +
        '<input type="range" min="1" max="60" value="' + L + '" aria-labelledby="cgLvLab" id="cgRange"></div>' +
        '<div class="cg-tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + (t[0] === TAB) + '"><img src="' + ICON + t[2] + '.jpg" alt="">' + t[1] + '</button>'; }).join('') + '</div></div>' +
      tabs.map(function (t) { return '<section class="cg-panel" id="cg-' + t[0] + '" data-p="' + t[0] + '"' + (t[0] === TAB ? '' : ' hidden') + '></section>'; }).join('') +
      '<footer class="cg-foot" id="cgFoot"></footer><div id="cgTip" role="tooltip"></div>';
    root.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { setL(L + +b.dataset.d); }; });
    document.getElementById('cgLv').onchange = function () { setL(+this.value || L); };
    document.getElementById('cgRange').oninput = function () { setL(+this.value); };
    var open = function (id) { TAB = id; tabs.forEach(function (t) { var on = t[0] === TAB; root.querySelector('[data-tab="' + t[0] + '"]').setAttribute('aria-selected', on); document.getElementById('cg-' + t[0]).hidden = !on; }); };
    root.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { open(b.dataset.tab); addr(); }; });
    addEventListener('hashchange', function () { var h = location.hash.slice(1) || 'now'; if (tabs.some(function (t) { return t[0] === h; })) open(h); });   // a link to another tab of this page
    root.querySelectorAll('[data-fac]').forEach(function (b) { b.onclick = function () { FAC = b.dataset.fac; ls.set('cg.fac', FAC); ls.set('cg.facme', myFac()); addr(); root.querySelectorAll('[data-fac]').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.fac === FAC); }); draw(); }; });
    tooltip();
  }
  function addr() {   // level, faction and tab stay in the address, so a copied link opens the same view
    var q = new URLSearchParams(location.search); q.set('l', L); q.set('f', FAC);
    history.replaceState(null, '', location.pathname + '?' + q + (TAB && TAB !== 'now' ? '#' + TAB : ''));
  }
  // your side comes from your character (its race is a number, or the name the Level route keeps); the other side stays picked until your character changes sides
  function myFac() { var r = window.wsRace && wsRace(); return r ? r.fac : ''; }
  function pickedFac() { var f = ls.get('cg.fac'), me = myFac(); return f && (!me || ls.get('cg.facme') === me) ? f : ''; }
  function myLv() { var w = window.WFCHAR ? WFCHAR.get() : {}; return !w.cls || String(w.cls).toUpperCase() === D.cls ? +w.level || 0 : 0; }
  function setL(l) {
    L = Math.min(60, Math.max(1, Math.round(l) || 1)); ls.set(KEY + '.lv', L); ls.set(KEY + '.me', myLv()); addr();
    document.getElementById('cgLv').value = L; document.getElementById('cgRange').value = L; draw();
  }

  // ---------------------------------------------------------------- stats (our stat weights, in attack power)
  var SN = { agi: ['Agility', 'spell_holy_blessingofagility'], str: ['Strength', 'spell_nature_strength'], atkpwr: ['Attack Power', 'ability_warrior_battleshout'],
    critPct: ['Crit chance', 'ability_criticalstrike'], hitPct: ['Hit chance', 'ability_marksmanship'], sta: ['Stamina', 'spell_holy_wordfortitude'],
    int: ['Intellect', 'spell_holy_magicalsentry'], spi: ['Spirit', 'spell_holy_divinespirit'],
    splpwr: ['Spell Power', 'spell_nature_starfall'], spldmg: ['Spell Damage', 'spell_fire_flamebolt'], splheal: ['Healing', 'spell_holy_flashheal'],
    frosplpwr: ['Frost Damage', 'spell_frost_frostbolt02'], firsplpwr: ['Fire Damage', 'spell_fire_flamebolt'], arcsplpwr: ['Arcane Damage', 'spell_nature_starfall'],
    shasplpwr: ['Shadow Damage', 'spell_shadow_shadowbolt'], natsplpwr: ['Nature Damage', 'spell_nature_lightning'], holsplpwr: ['Holy Damage', 'spell_holy_holybolt'],
    manargn: ['Mana per 5 sec', 'spell_shadow_siphonmana'] };
  var CAST = false;   // set on load: a staff caster, whose weapon is worth its stats, not its DPS
  function spellW(w) { return !!(w.splpwr && !w.atkpwr && !w.rgdatkpwr); }   // a caster's weights: a stat is worth so much spell power
  function weightsAt(l) { for (var i = 0; i < D.stats.length; i++) if (l <= D.stats[i][0]) return D.stats[i][1]; return D.stats[D.stats.length - 1][1]; }
  function bestStat(l) { var w = weightsAt(l), b = null; if (spellW(w)) return SN.splpwr; ['agi', 'str', 'sta', 'int', 'spi'].forEach(function (k) { if (w[k] && (!b || w[k] > w[b])) b = k; }); return b ? [SN[b][0], SN[b][1]] : ['', '']; }

  // ---------------------------------------------------------------- My level
  function cardTalent() {
    var p = byLv[L];
    if (!p) return '<div class="cg-card" style="--c:' + TC[0] + '"><span class="k">Talents</span><div class="cg-big">' + img('ability_marksmanship') + '<div><h3>No talents yet</h3><span class="r">Your first point comes at 10</span></div></div></div>';
    var t = TAL[p.name], nx = [];
    for (var l = L + 1; l <= 60 && nx.length < 3; l++) if (byLv[l]) nx.push(l);
    return '<div class="cg-card" style="--c:' + TC[t.t] + '"><span class="k">Talent point this level</span><div class="cg-big"' + tipA(p.name, 'Rank ' + p.rank + ' of ' + t.max + ' · ' + D.trees[t.t].name, t.d) + '>' + img(t.ic, 'l') +
      '<div><h3>' + esc(p.name) + '</h3><span class="r">Rank ' + p.rank + ' of ' + t.max + ' · ' + esc(D.trees[t.t].name) + '</span>' + (p.differ ? '<span class="cg-pill warn cg-dif"' + tipA('Guides differ', '', D.differ[p.name]) + '>guides differ</span>' : '') + '</div></div>' +
      '<p class="desc">' + esc(p.why) + '</p>' +
      (nx.length ? '<div class="cg-list"><b>Coming up</b>' + nx.map(function (l) { var q = byLv[l], tt = TAL[q.name]; return '<div>' + img(tt.ic, 's') + 'Lvl ' + l + ': ' + esc(q.name) + ' ' + q.rank + '/' + tt.max + '</div>'; }).join('') + '</div>' :
        '<div class="cg-list"><b>All ' + (L - 9) + ' points spent: ' + split(L).join(' / ') + '</b><div>' + img(D.spec.icon, 's') + 'Your ' + esc(D.spec.name) + ' build is done.</div></div>') + '</div>';
  }
  function myRace() { var r = window.wsRace && wsRace(); return r ? r.name.toLowerCase() : ''; }
  // a city teleport is one faction's; a priest racial spell only its races' (all of them shown, tagged, until your character file says your race)
  function TR(l) { var me = myRace(), r = (D.train[l] || []).filter(function (x) { return (!x[4] || x[4] === FAC) && (!x[5] || !me || x[5].toLowerCase().split(', ').indexOf(me) >= 0); }); return r.length ? r : null; }   // a city teleport is one faction's
  function trainLevels() { return Object.keys(D.train).map(Number).filter(TR).sort(function (a, b) { return a - b; }); }
  function cardTrainer() {
    var lv = trainLevels(), now = TR(L), nxt = lv.filter(function (l) { return l > L; });
    var list = function (rows) { return '<div class="cg-list">' + rows.map(function (r) { return '<div' + tipA(r[0], r[2], D.text[r[0]] || '') + '>' + img(r[1], 's') + '<b>' + esc(r[0]) + '</b>' + (r[5] && !myRace() ? ' <span>' + esc(r[5]) + ' only</span>' : r[2] ? ' <span>' + esc(r[2].replace('Rank ', 'rank ')) + '</span>' : '') + '<span style="margin-left:auto">' + coin(r[3]) + '</span></div>'; }).join('') + '</div>'; };
    var sum = function (rows) { return rows.reduce(function (a, r) { return a + (r[5] && !myRace() ? 0 : r[3] || 0); }, 0); };   // another race's spell isn't yours to buy
    var h = '<div class="cg-card"><span class="k">Trainer</span>';
    if (now) h += '<div class="cg-big"><i class="wf-i wf-i-trainer"></i><h3>Go train now: ' + now.length + ' new</h3></div>' + list(now) + '<p class="mut" style="font-size:12px">All of it: ' + coin(sum(now)) + '</p>';
    else h += '<div class="cg-big"><i class="wf-i wf-i-trainer"></i><h3>Nothing new at ' + L + '</h3></div>' +
      (nxt.length ? '<p class="mut" style="font-size:12px;margin:0">Next visit, level <b style="color:var(--ink)">' + nxt[0] + '</b>:</p><div class="cg-soon">' + list(TR(nxt[0])) + '</div>' : '');
    if (nxt.length && now) h += '<p class="mut" style="font-size:12px">Next visit: level <b style="color:var(--ink)">' + nxt[0] + '</b>, ' + TR(nxt[0]).length + ' new for ' + coin(sum(TR(nxt[0]))) + '</p>';
    else if (nxt.length) h += '<p class="mut" style="font-size:12px">All of it: ' + coin(sum(TR(nxt[0]))) + '</p>';
    return h + '</div>';
  }
  // the row for your level comes first: three or more rows below it fold into one line (open stays open while the level changes)
  var OPEN = {};
  function earlier(key, rows, n, word) {
    if (n < 3) return rows.join('');
    return '<details class="cg-past" data-past="' + key + '"' + (OPEN[key] ? ' open' : '') + '><summary>' + n + ' ' + word + 's</summary><div class="cg-rows">' + rows.slice(0, n).join('') + '</div></details>' + rows.slice(n).join('');
  }
  document.addEventListener('toggle', function (e) { var k = e.target.dataset && e.target.dataset.past; if (k) OPEN[k] = e.target.open; }, true);
  function roadAt(l) { var r = (D.road || {})[FAC] || [], c = -1; r.forEach(function (x, i) { if (x[0] <= l) c = i; }); return [r, c]; }
  function wline(x, st1) {   // st1: a caster's staff, its stats alone. [lv, id, name, icon, q, kind, where, dps, speed, stats, slug, score]
    var st = Object.keys(x[9] || {}).filter(function (k) { return SN[k]; }).sort(function (a, b) { return st1 ? /spl/.test(b) - /spl/.test(a) : 0; }).map(function (k) { return (x[9][k] < 0 ? '' : '+') + x[9][k] + (/Pct$/.test(k) ? '%\u00a0' : '\u00a0') + SN[k][0].replace(/ /g, '\u00a0'); });   // a stat never breaks in two on a phone
    if (st1) return st.join(', ');
    return x[7].toFixed(1) + ' DPS' + (D.roadName === 'wand' || D.wands ? '' : ', ' + x[8].toFixed(1) + ' speed') + (st.length ? ', ' + st.join(', ') : '');
  }
  function from(x) { return esc(x[5]) + ': ' + esc(x[6]) + (x[12] ? '<span data-buy="' + x[1] + '"></span>' : x[12] === 0 ? ', enchanters only' + (x[13] ? '. Others: <a class="it q' + x[13][3] + '" href="/item/' + x[13][0] + '/' + esc(x[13][2]) + '">' + esc(x[13][1]) + '</a>, ' + (x[13][4] > 99 ? 'just' : x[13][4] + '%') + ' as good' : '') : ''); }   // (12: the auction house can have it, site.js wsBuy adds the price; 0: only its maker can wear it, 13: the next best)
  function cardWeapon() {
    var rc = roadAt(L), r = rc[0], c = rc[1];
    if (!r.length) return '';
    var h = '<div class="cg-card" style="--c:var(--q3)"><span class="k">' + (D.roadName === 'wand' ? 'Your wand now' : 'Best ' + esc(D.roadName) + ' now') + '</span>';
    if (c < 0) h += '<div class="cg-big">' + img(D.roadIcon || 'inv_weapon_bow_02', 'l') + '<div><h3>Your starting ' + esc(D.roadName) + '</h3></div></div>';
    else { var x = r[c]; h += '<div class="cg-big">' + img(x[3], 'l') + '<div><h3><a class="it q' + x[4] + '" href="/item/' + x[1] + '/' + esc(x[10]) + '">' + esc(x[2]) + '</a></h3><span class="r">From level ' + x[0] + '</span></div></div>' +
      '<p class="desc"><b style="color:var(--ink)">' + esc(x[5]) + ':</b> ' + esc(x[6]) + (x[12] === 0 ? ', enchanters only' : '') + '. ' + esc(wline(x, CAST)) + '</p>'; }
    if (r[c + 1]) h += '<div class="cg-list"><div>' + img(r[c + 1][3], 's') + '<p>Next at ' + r[c + 1][0] + ': <a class="it q' + r[c + 1][4] + '" href="/item/' + r[c + 1][1] + '/' + esc(r[c + 1][10]) + '">' + esc(r[c + 1][2]) + '</a></p></div></div>';
    return h + '</div>';
  }
  var CONT = { H: [1, 0], A: [0, 1] };   // which continent's beasts to show first (Horde: Kalimdor, Alliance: Eastern Kingdoms)
  // the other faction's home zones: never send someone there to tame a beast
  var AWAY = { H: /^(Elwynn Forest|Dun Morogh|Teldrassil|Darkshore|Westfall|Loch Modan|Redridge Mountains|Duskwood|Bloodmyst Isle|Azuremyst Isle)$/,
    A: /^(Durotar|Mulgore|Tirisfal Glades|The Barrens|Silverpine Forest|Eversong Woods|Ghostlands)$/ };
  function petRank(key, l) { var a = D.pets.abil.filter(function (x) { return x[0] === key; })[0]; if (!a) return null; var c = -1, n = -1; a[3].forEach(function (r, i) { if (!teacher(r)) return; if (r[0] <= l) c = i; else if (n < 0) n = i; }); return { a: a, c: c, n: n }; }   // only ranks a beast can teach
  function teacher(r) { var o = CONT[FAC], ok = function (t) { return t && !AWAY[FAC].test(t[3]) ? t : null; }; return ok(r[2 + o[0]]) || ok(r[2 + o[1]]); }
  function cardPet() {
    if (!D.pets) return '';
    if (L < 10) return '<div class="cg-card" style="--c:var(--good)"><span class="k">Your pet</span><div class="cg-big">' + img('ability_hunter_beasttaming', 'l') + '<div><h3>Your pet comes at 10</h3><span class="r">' + spell('Tame Beast') + '</span></div></div><p class="desc">Until then you shoot alone. Pull one enemy at a time.</p></div>';
    var rows = ['bite', 'claw'].map(function (k) {
      var p = petRank(k, L); if (!p || p.c < 0) return '';
      var r = p.a[3][p.c], t = teacher(r), nx = p.a[3][p.n];
      return '<div class="cg-pr"' + tipA(p.a[1] + ' ' + (p.c + 1), 'Pet level ' + r[0], r[1], t ? 'Tame ' + t[0] + ' (level ' + t[1] + (t[2] > t[1] ? '–' + t[2] : '') + ', ' + t[3] + ') to learn it' : '') + '>' + img(p.a[2], 's') +
        '<span><b>' + esc(p.a[1]) + ' ' + (p.c + 1) + '</b>' + (nx ? ' <em>· next at ' + nx[0] + '</em>' : '') + (t ? '<small>' + esc(t[0]) + ' · ' + esc(t[3]) + '</small>' : '') + '</span></div>';
    }).join('');
    return '<div class="cg-card" style="--c:var(--good)"><span class="k">Your pet</span><div class="cg-big">' + img('ability_hunter_pet_cat', 'l') + '<div><h3>Best pet skills now</h3><span class="r">Bite or Claw, by family</span></div></div>' +
      '<div class="cg-list">' + rows + '</div><p class="mut" style="font-size:12px">Tame a beast that knows the rank to teach it. <a href="/hunter-pets/">Every beast →</a></p></div>';
  }
  // what to keep up (seals, auras, blessings...): every one you know at your level, and the next one to come
  function cardKeep() {
    var k = D.keep || []; if (!k.length) return '';
    var have = k.filter(function (x) { return x[1] <= L && !(x[3] < L); }), nx = k.filter(function (x) { return x[1] > L; }).sort(function (a, b) { return a[1] - b[1]; })[0];
    var row = function (x) { return '<div class="cg-pr"' + tipA(x[0], x[1] > 1 ? 'From level ' + x[1] : '', D.text[x[0]] || '') + '>' + img(D.icon[x[0]], 's') + '<span><b>' + esc(x[0]) + '</b><small>' + esc(x[2]) + '</small></span></div>'; };
    return '<div class="cg-card" style="--c:var(--good)"><span class="k">Keep up</span><div class="cg-big">' + img(D.icon[have[0][0]], 'l') + '<div><h3>Before every pull</h3><span class="r">' + have.length + ' to keep on you</span></div></div>' +
      '<div class="cg-list">' + have.map(row).join('') + '</div>' + (nx ? '<p class="mut" style="font-size:12px">Next: ' + spell(nx[0]) + ' at ' + nx[1] + '</p>' : '') + '</div>';
  }
  function dunFor(l) { return D.dungeons.filter(function (d) { return (!d[6] || d[6] === FAC) && l >= d[2] && l <= d[3]; }); }
  function cardDungeons() {
    var d = dunFor(L), first = D.dungeons.filter(function (x) { return !x[6] || x[6] === FAC; })[0];
    return '<div class="cg-card cg-wide" style="--c:var(--accent)"><span class="k">Dungeons for you</span>' + (d.length ? '<div class="cg-chips">' + d.map(function (x) { return '<a href="/dungeons/#' + x[1] + '">' + img(x[4], 's') + esc(x[0]) + ' <em>' + x[2] + '–' + x[3] + '</em></a>'; }).join('') + '</div>'
      : '<h3>None yet</h3><p class="mut">Your first is ' + esc(first[0]) + ' at ' + first[2] + ', ' + esc(first[5]) + '.</p>') + '</div>';
  }
  function bandAt(l) { return D.bands.filter(function (b) { return l >= b.from && l <= b.to; })[0]; }
  var PETIC = 'ability_hunter_beastcall';
  function steps(l) {
    var b = bandAt(l), mk = function (n, s) { return [n === 'Pet' ? 'Send your pet' : n, s, n === 'Pet' ? PETIC : D.icon[n], n === 'Pet' ? '' : n]; };
    var ok = function (n, to) { return (to == null || l <= to) && (n === 'Pet' ? l >= 10 : (D.known[n] || 99) <= l); };   // a step may end at a level (its 3rd item)
    if (MODE === 'one') return b.one.map(function (x) { return mk(x[0], x[1]); });
    if (MODE === 'two') {
      if (l < D.two.from) return null;
      return D.two.steps.map(function (x) { (D.two.swap || []).forEach(function (w) { if (l >= w[0] && x[0] === w[1]) x = [w[2], w[3]]; }); return x; })
        .filter(function (x) { return ok(x[0], x[2]); }).map(function (x) { return mk(x[0], x[1]); });
    }
    var p = D.pack.steps.map(function (x) { (D.pack.swap || []).forEach(function (w) { if (l >= w[0] && x[0] === w[1]) x = [w[2], w[3]]; }); return x; })
      .filter(function (x) { return ok(x[0], x[2]); }).map(function (x) { return mk(x[0], x[1]); });
    D.pack.from30.forEach(function (x) { if (l >= x[1]) p.splice(p.length - 1, 0, mk(x[0], x[2])); });
    return p;
  }
  function rules(l) {
    var b = bandAt(l);
    if (MODE === 'one') return b.notes.map(function (n) { return note(n, l); }).filter(function (x) { return x != null; }).slice(0, 3);
    if (MODE === 'two') return (l < D.two.from ? [D.two.early] : D.two.rules.concat(D.two.late.filter(function (x) { return l >= x[0]; }).map(function (x) { return x[2]; }))).map(function (x) { return rich(x); });
    return l < 13 ? ['Your first dungeon comes at 13.'] : D.pack.rules.map(function (n) { return note(n, l); });
  }
  function strip(st) {
    return '<div class="cg-rot">' + st.map(function (s, i) { return '<div class="cg-rs"' + (s[3] ? tipA(s[3], D.known[s[3]] > 1 ? 'From level ' + D.known[s[3]] : '', D.text[s[3]] || '') : '') + '><span class="n">' + (i + 1) + '</span>' + img(s[2], 'm') + '<b>' + esc(s[0]) + '</b><small>' + esc(s[1]) + '</small></div>'; }).join('') + '</div>';
  }
  function fight() {
    var st = steps(L), b = bandAt(L);
    return '<div class="cg-card cg-wide" style="--c:var(--gold)"><div class="cg-ph"><span class="k">Your fight at level ' + L + ' · ' + esc(b.name) + '</span>' +
      '<span class="cg-seg" role="group" aria-label="Fight">' + [['one', 'One enemy'], ['two', 'Two enemies'], ['pack', 'Dungeon pack']].map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="' + (MODE === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</span></div>' +
      (st ? strip(st) : '') + '<ul class="cg-rules">' + li(rules(L)) + '</ul></div>';
  }
  function drawNow() {
    var m = D.milestones[L], sp = split(L), pts = sp[0] + sp[1] + sp[2];
    var h = '<div class="cg-ph"><h2 class="cg-h2">' + img('classicon_' + D.cls.toLowerCase(), '') + 'At level ' + L + '</h2><span class="mut">' + (pts ? pts + (pts === 1 ? ' talent point: ' : ' talent points: ') + sp.join(' / ') : 'No talent points yet') + '</span></div>';
    if (m) { var mm = m.split('|'); h += '<div class="cg-mile">' + img(mm[0], 'm') + '<span>' + rich(mm[1], true) + '</span></div>'; }
    h += '<div class="cg-now">' + cardTalent() + (D.pets ? cardPet() : cardKeep()) + cardTrainer() + cardWeapon() + cardDungeons() + fight() + '</div>';
    var el = document.getElementById('cg-now'); el.innerHTML = h;
    el.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { MODE = b.dataset.mode; drawNow(); drawRot(); }; });
  }

  // ---------------------------------------------------------------- Rotation
  function drawRot() {
    var el = document.getElementById('cg-rotation');
    el.innerHTML = '<div class="cg-ph"><h2 class="cg-h2">' + img(D.hero.tabs.rotation, '') + 'How to fight, level by level</h2><span class="mut">Click a stage to jump to it</span></div><div class="cg-bands">' +
      D.bands.map(function (b) {
        var cur = L >= b.from && L <= b.to;
        return '<button type="button" class="cg-band' + (cur ? ' cur' : b.to < L ? ' past' : '') + '" data-go="' + b.from + '"><div class="lv">' + b.from + (b.to > b.from ? '–' + b.to : '') + '<small>' + esc(b.name) + '</small></div><div>' +
          '<div class="cg-strip">' + b.one.map(function (s, i) { var n = s[0] === 'Pet' ? 'Send your pet' : s[0]; return (i ? '<span class="arr">›</span>' : '') + '<span' + tipA(n, s[1], s[0] === 'Pet' ? '' : D.text[s[0]] || '') + '>' + img(s[0] === 'Pet' ? PETIC : D.icon[s[0]], 's', n) + '</span>'; }).join('') + '</div>' +
          '<ul class="cg-rules">' + li(b.notes.map(function (n) { return note(n, L, b.from); })) + '</ul></div></button>';
      }).join('') + '</div>';
    el.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { setL(+b.dataset.go); }; });
  }

  // ---------------------------------------------------------------- Talents
  function drawTal() {
    var s = talentsAt(L), sp = split(L), el = document.getElementById('cg-talents');
    var trees = D.trees.map(function (t, ti) {
      var cells = t.nodes.map(function (n) {
        var have = s[n[0]] || 0, cls = have ? (have >= n[3] ? ' on max' : ' on') : '', isNew = byLv[L] && byLv[L].name === n[0];
        return '<span class="cg-tile' + cls + (isNew ? ' new' : '') + '" style="grid-row:' + n[1] + ';grid-column:' + n[2] + '"' + tipA(n[0], (have || 0) + '/' + n[3] + ' · ' + t.name + (n[7] ? ' · ' + n[7] + ' points in the tree' : ''), have ? n[5] : n[6]) + '>' +
          '<img src="' + ICON + n[4] + '.jpg" alt="' + esc(n[0]) + '" loading="lazy">' + (have || n[3] > 1 ? '<span class="rk">' + have + '/' + n[3] + '</span>' : '') + '</span>';
      }).join('');
      // prerequisite arrows, as in the game's talent window: gold once the talent they come from is full at this level.
      // Each arrow is a grid item spanning the cells it crosses, so it follows the grid at every width.
      var at = {}; t.nodes.forEach(function (n) { at[n[0]] = n; });
      var arrows = t.nodes.map(function (n) {
        return (n[8] || []).map(function (pn) {
          var a = at[pn]; if (!a) return '';
          var on = (s[pn] || 0) >= a[3] ? ' on' : '';
          return a[1] === n[1] ? '<i class="cg-ar h' + on + '" style="grid-row:' + n[1] + ';grid-column:' + a[2] + '/' + (n[2] + 1) + ';--k:' + (n[2] - a[2] + 1) + '"></i>'
            : '<i class="cg-ar v' + on + '" style="grid-row:' + a[1] + '/' + (n[1] + 1) + ';grid-column:' + n[2] + '"></i>';
        }).join('');
      }).join('');
      var art = t.bg ? ' art" style="--cc:' + TC[ti] + ';--art:url(/assets/talent-bg/' + t.bg + '.webp)' : '" style="--cc:' + TC[ti];
      return '<div class="cg-tree' + (ti === D.spec.tree ? ' main' : '') + art + '"><div class="cg-th"><span>' + (t.ic ? '<img src="' + ICON + t.ic + '.jpg" alt="" loading="lazy">' : '') + esc(t.name) + '</span><span>' + sp[ti] + '</span></div><div class="cg-grid">' + arrows + cells + '</div></div>';
    }).join('');
    var road = '', ticks = '';
    for (var l = 10; l <= 60; l++) { var p = byLv[l]; road += '<button type="button" data-go="' + l + '" class="' + (l > L ? 'fut' : '') + (l === L ? ' now' : '') + '" style="--c:' + TC[TAL[p.name].t] + '"' + tipA('Level ' + l, p.name + ' ' + p.rank + '/' + TAL[p.name].max, '') + ' aria-label="Level ' + l + ': ' + esc(p.name) + '"></button>'; }
    [10, 20, 30, 40, 50, 60].forEach(function (l) { ticks += '<span>' + l + '</span>'; });
    var stepsH = earlier('steps', D.plan.map(function (p) {
      var t = TAL[p[2]], done = p[1] < L, cur = L >= p[0] && L <= p[1], have = Math.min(p[1], Math.max(p[0] - 1, L)) - p[0] + 1, n = p[1] - p[0] + 1, pips = '';
      for (var i = 0; i < n; i++) pips += '<i class="cg-pip' + (i < have ? ' on' : '') + '"></i>';
      return '<div class="cg-st' + (done ? ' done' : '') + (cur ? ' cur' : '') + '" data-go="' + p[0] + '" style="--c:' + TC[t.t] + '"><span class="lv">' + (p[0] === p[1] ? 'Lvl ' + p[0] : 'Lvl ' + p[0] + '–' + p[1]) + '</span>' + img(t.ic, 'm') +
        '<div><h3>' + esc(p[2]) + (cur ? '<span class="cg-pill lit">Now</span>' : '') + (p[4] ? '<span class="cg-pill warn"' + tipA('Guides differ', '', D.differ[p[2]]) + '>guides differ</span>' : '') + '</h3><p>' + esc(p[3]) + '</p></div><span class="cg-pips">' + pips + '</span></div>';
    }), D.plan.filter(function (p) { return p[1] < L; }).length, 'earlier step');
    el.innerHTML = '<div class="cg-ph"><h2 class="cg-h2">' + img('ability_marksmanship', '') + 'Talents at level ' + L + '</h2><span class="mut">' + esc(D.spec.name) + ' ' + esc(D.spec.split) + ' · ' + sp.join(' / ') + ' now</span></div>' +
      '<div class="cg-trees">' + trees + '</div><div><div class="cg-road">' + road + '</div><div class="cg-ticks">' + ticks + '</div></div><div class="cg-steps">' + stepsH + '</div>';
    el.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { setL(+b.dataset.go); }; });
  }

  // ---------------------------------------------------------------- Pets
  function drawPets() {
    var el = document.getElementById('cg-pets'); if (!el) return;
    var ab = D.pets.abil, AB = {}; ab.forEach(function (a) { AB[a[0]] = a; });
    var fam = D.pets.fams.map(function (f) {
      return '<div class="cg-mini">' + img(f[1], 'l') + '<h3>' + esc(f[0]) + '</h3><p>' + f[2].map(function (k) {
        var a = AB[k]; if (!a) return ''; var c = petRank(k, L).c; if (c < 0) a[3].forEach(function (r, i) { if (r[0] <= L) c = i; });   // a family skill no beast list covers
        return '<span class="sp"' + tipA(a[1] + (c >= 0 && a[3].length > 1 ? ' ' + (c + 1) : ''), c >= 0 ? 'Pet level ' + a[3][c][0] : 'From pet level ' + a[3][0][0], (a[3][Math.max(c, 0)] || [])[1] || '') + '>' + '<img src="' + ICON + a[2] + '.jpg" alt="">' + esc(a[1]) + '</span>';
      }).join(' ') + '</p></div>';
    }).join('');
    var ranks = ['bite', 'claw', 'dash', 'dive'].map(function (k) {
      var a = AB[k]; if (!a) return ''; var cur = petRank(k, L).c;
      return '<div class="cg-tr"><span class="lv">' + img(a[2], 'm') + '</span><div><h3>' + esc(a[1]) + '</h3><div class="cg-chips" style="margin-top:3px">' + a[3].map(function (r, i) {
        var t = teacher(r); return '<span class="rkn' + (!t ? ' no' : i === cur ? ' cur' : r[0] > L ? ' lat' : '') + '"' + tipA(a[1] + ' ' + (i + 1), 'Pet level ' + r[0], r[1], t ? 'Tame ' + t[0] + ' (level ' + t[1] + (t[2] > t[1] ? '–' + t[2] : '') + ', ' + t[3] + ')' : 'No beast in our beast list knows this rank.') + '>' + (i + 1) + ' <em>lvl ' + r[0] + '</em></span>';
      }).join('') + '</div></div></div>';
    }).join('');
    el.innerHTML = '<div class="cg-ph"><h2 class="cg-h2">' + img('ability_hunter_beasttaming', '') + 'Your pet</h2><a class="mut" href="/hunter-pets/">Every tameable beast and where it is →</a></div>' +
      '<p class="mut">Any family levels fine. Pick by its skills: hover one to read it. Tame a beast that knows a rank to teach it to your pet.</p>' +
      '<div class="cg-rows cg-two">' + ranks + '</div><div class="cg-cards">' + fam + '</div><p class="mut" style="font-size:12px">' + esc(D.pets.note) + '</p>';
  }

  // ---------------------------------------------------------------- Gear
  function drawGear() {
    var W1 = D.roadName === 'wand', w = weightsAt(L), base = (spellW(w) && w.splpwr) || w.rgdatkpwr || w.atkpwr || 1, unit = spellW(w) ? 'spell power' : (w.rgdatkpwr ? 'ranged ' : '') + 'attack power', el = document.getElementById('cg-gear');
    var list = function (key, r, CAST, now, word) { var c = -1; r.forEach(function (x, i) { if (x[0] <= L) c = i; }); return earlier(key, r.map(function (x, i) {
      return '<div class="cg-r' + (i === c ? ' cur' : i < c ? ' past' : '') + '"><span class="lv">' + x[0] + '</span>' + img(x[3], 'm') + '<div><h3><a class="it q' + x[4] + '" href="/item/' + x[1] + '/' + esc(x[10]) + '">' + esc(x[2]) + '</a>' +
        (i === c ? '<span class="cg-pill lit">' + now + '</span>' : i === c + 1 ? '<span class="cg-pill ghost">Next</span>' : '') + '</h3><p>' + from(x) + '</p></div><div class="x">' + (CAST ? esc(wline(x, 1).split(', ')[0]) + '<small>' + esc(wline(x, 1).split(', ').slice(1).join(', ')) : x[7].toFixed(1) + ' DPS<small>' + esc(wline(x).split(', ').slice(1).join(', '))) + '</small></div></div>';
    }), Math.max(c, 0), word); }, best = '<a style="white-space:nowrap" href="/item/?v=best&cl=' + D.cls.toLowerCase() + '&sp=' + D.spec.key + '&lv=' + L + '&fa=' + FAC + '">Every slot at level ' + L + ' →</a></p>',
      WANDS = '<p class="mut" style="font-size:12px">The steps worth getting, from Best gear by level: each is at least 20% better for you than the one before, stats included, and the last is its pick at 60. ', side = FAC === 'H' ? 'Horde' : 'Alliance';
    var pts = ['agi', 'str', 'sta', 'int', 'spi'].concat(spellW(w) ? ['manargn'] : []).filter(function (k) { return w[k] > 0.05; }).sort(function (a, b) { return w[b] - w[a]; });
    var pct = ['hitPct', 'critPct'].filter(function (k) { return w[k]; }).sort(function (a, b) { return w[b] - w[a]; });
    var mx = Math.max.apply(null, pts.map(function (k) { return w[k]; }));
    var stat = function (k, i, per) { var v = w[k] / base; return '<div class="cg-stat"><span class="no">' + (i + 1) + '</span>' + img(SN[k][1], 'm') + '<div><h3>' + SN[k][0] + '</h3><p>' + per + ' = <b style="color:var(--ink)">' + (v >= 10 ? Math.round(v) : v.toFixed(1)) + '</b> ' + unit + '</p></div>' + (per === '1 point' ? '<div class="cg-sbar"><i style="width:' + (w[k] / mx * 100).toFixed(0) + '%"></i></div>' : '<span></span>') + '</div>'; };
    el.innerHTML = '<div class="cg-ph"><h2 class="cg-h2">' + img(D.hero.tabs.gear, '') + 'Your ' + esc(D.roadName) + ', level by level</h2><span class="mut">' + (W1 ? esc(D.spec.name) + ' · ' : '') + side + (W1 ? '' : ' · quests, dungeons and vendors') + '</span></div>' + (window.wsRem ? wsRem(D.cls) : '') +
      '<div class="cg-rows">' + list('road', (D.road || {})[FAC] || [], CAST, W1 ? 'Now' : 'Best now', W1 ? 'earlier wand' : 'earlier weapon') + '</div>' + (W1 ? WANDS : '<p class="mut" style="font-size:12px">Picked with the same scoring as Gear upgrades: a new line only when it is at least 5% better. ') + best +
      (D.wands ? '<div class="cg-ph"><h2 class="cg-h2">' + img('inv_wand_01', '') + 'Your wand, level by level</h2><span class="mut">' + esc(D.spec.name) + ' · ' + side + '</span></div><div class="cg-rows">' + list('wands', D.wands[FAC] || [], false, 'Now', 'earlier wand') + '</div>' + WANDS + best : '') +
      '<div class="cg-ph"><h2 class="cg-h2">' + img(bestStat(L)[1], '') + 'What a stat is worth at ' + L + '</h2><span class="mut">From our own leveling sims</span></div>' +
      '<div class="cg-rows">' + pts.map(function (k, i) { return stat(k, i, '1 point'); }).join('') + pct.map(function (k, i) { return stat(k, pts.length + i, '1%'); }).join('') + '</div><div id="cg-camp"></div>';
    if (window.wsBuy) wsBuy(el);
    if (window.wsCamp) { var l0 = L; wsCamp(D.cls, D.spec.key, L, FAC).then(function (R) { var c = document.getElementById('cg-camp'); if (!c || L !== l0 || !R.length) return;
      c.innerHTML = '<div class="cg-ph"><h2 class="cg-h2">' + img('spell_fire_fire', '') + 'By a campfire at ' + L + '</h2></div><div class="cg-rows">' + R.map(function (x, i) {
        return '<div class="cg-r"><span class="lv">' + (i + 1) + '</span>' + img(x.ic, 'm') + '<div><h3><a class="it q1" href="' + x.url + '">' + esc(x.n) + '</a></h3><p>Placed with ' + esc(x.p) + '. Doesn\'t stack with ' + esc(x.no) + '</p></div><div class="x">' + esc(x.g.split(', ')[0]) + '<small>' + esc(x.g.split(', ').slice(1).join(', ')) + '</small></div></div>'; }).join('') + '</div><p class="mut" style="font-size:12px">The three that help you most at your level. <a style="white-space:nowrap" href="/camping/?c=' + D.cls.toLowerCase() + '&s=' + D.spec.key + '&l=' + L + '">All camp items and what they cost →</a></p>'; }); }
  }

  // ---------------------------------------------------------------- Dungeons
  function drawDun() {
    var el = document.getElementById('cg-dungeons'), MIN = 13, SPAN = 60 - MIN + 1, x = function (l) { return ((l - MIN) / SPAN * 100).toFixed(2) + '%'; };
    var me = L >= MIN ? '<i class="me" style="left:' + ((L - MIN + .5) / SPAN * 100).toFixed(2) + '%"></i>' : '';
    el.innerHTML = '<div class="cg-ph"><h2 class="cg-h2">' + img('inv_misc_key_14', '') + 'Dungeons by level</h2><a class="mut" href="/dungeons/">Bosses, drops and quests →</a></div><div class="cg-dtl">' +
      D.dungeons.filter(function (d) { return !d[6] || d[6] === FAC; }).map(function (d) {
        var now = L >= d[2] && L <= d[3];
        return '<a class="cg-dr' + (now ? ' now' : d[3] < L ? ' past' : '') + '" href="/dungeons/#' + d[1] + '"><b>' + img(d[4], 's') + esc(d[0]) + '</b><span class="cg-trk"><span class="seg" style="left:' + x(d[2]) + ';width:' + ((d[3] - d[2] + 1) / SPAN * 100).toFixed(2) + '%"></span>' + me + '</span><span class="rng">' + d[2] + '–' + d[3] + '</span></a>';
      }).join('') + '</div>';
  }

  // ---------------------------------------------------------------- Macros
  function drawMac() {
    var el = document.getElementById('cg-macros');
    el.innerHTML = '<div class="cg-ph"><h2 class="cg-h2">' + img('inv_misc_note_02', '') + 'Macros</h2><a class="mut" href="/class-spells/?c=' + D.cls.toLowerCase() + '&v=macros">How to make a macro →</a></div><div class="cg-macros">' +
      D.macros.map(function (m, i) {
        return '<div class="cg-mac' + (m[2] > L ? ' locked' : '') + '"><div class="mh"><span>' + img(m[1], 'm') + '<h3>' + esc(m[0]) + '</h3></span>' + (m[2] > L ? '<span class="cg-pill ghost">At ' + m[2] + '</span>' : '') + '</div><p>' + rich(m[5].replace(/\{([^}]+)\}/g, function (a, n) { return D.icon[n] ? a : n; })) + '</p><pre id="cgm' + i + '">' + esc(m[4]) + '</pre><button type="button" class="cg-copy" data-copy="' + i + '">Copy</button></div>';
      }).join('') + '</div>';
    el.querySelectorAll('[data-copy]').forEach(function (b) { b.onclick = function () {
      var t = D.macros[+b.dataset.copy][4], done = function () { b.textContent = 'Copied!'; b.classList.add('ok'); setTimeout(function () { b.textContent = 'Copy'; b.classList.remove('ok'); }, 1500); };
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, done); else done();
    }; });
  }

  // ---------------------------------------------------------------- Race & tips
  function drawRace() {
    var el = document.getElementById('cg-race'), mine = myRace();
    var races = D.races.filter(function (r) { return r[1] === (FAC === 'H' ? 'Horde' : 'Alliance'); });
    el.innerHTML = '<div class="cg-ph"><h2 class="cg-h2">' + img('inv_misc_groupneedmore', '') + (FAC === 'H' ? 'Horde' : 'Alliance') + ' ' + esc(D.name) + ' races</h2><span class="mut">Racials from the game files</span></div><div class="cg-cards">' +
      races.map(function (r) {
        var on = mine && r[0].toLowerCase().replace(/ /g, '').indexOf(mine.replace(/ /g, '')) >= 0;
        return '<div class="cg-race' + (on ? ' on' : '') + '"><header>' + img(r[2], 'l') + '<h3>' + esc(r[0]) + '</h3>' + (on ? '<span class="cg-pill lit">You</span>' : '') + '</header>' +
          r[3].map(function (x) { var one = x[2].split(/(?<=\.) /)[0]; return '<div class="rl"' + tipA(x[0], x[1], x[2]) + '><span><b>' + esc(x[0]) + '</b><small>' + x[1] + '</small><br>' + esc(one) + (one.length < x[2].length ? ' …' : '') + '</span></div>'; }).join('') + '</div>';
      }).join('') + '</div>' +
      '<div class="cg-ph"><h2 class="cg-h2">' + img('inv_misc_book_09', '') + 'Tips</h2></div><ul class="cg-tips">' +
      D.tips.map(function (t) { var s = D.sources[t[2]]; return '<li>' + img(t[0], 'm') + '<span>' + rich(t[1]) + (t[2] === 'game' ? '<span class="cg-src" title="From the game files">game files</span>' : s ? '<a class="cg-src" href="' + esc(s[1]) + '" rel="noopener" target="_blank" title="' + esc(s[0]) + '">source</a>' : '') + '</span></li>'; }).join('') + '</ul>';
  }

  function foot() {
    var src = {}; Object.keys(D.sources).forEach(function (k) { if (!/^blizz/.test(k)) src[D.sources[k][1]] = D.sources[k][0]; });
    document.getElementById('cgFoot').innerHTML = '<p><b>Updated ' + esc(D.updated) + '.</b> Talents: ' + esc(D.spec.by || 'the ' + D.spec.split + ' build most Forever guides use') + ', checked against Forever\'s tree. ' +
      'Everything else is from the game files.</p>' +
      '<p>Sources: ' + Object.keys(src).map(function (u) { return '<a href="' + esc(u) + '" rel="noopener" target="_blank">' + esc(src[u]) + '</a>'; }).join(' · ') + '. Icons © Blizzard Entertainment.</p>';
  }

  function draw() { drawNow(); drawRot(); drawTal(); drawPets(); drawGear(); drawDun(); drawMac(); drawRace(); }

  // ---------------------------------------------------------------- tooltip
  function tooltip() {
    var t = document.getElementById('cgTip');
    root.addEventListener('mouseover', function (e) {
      var el = e.target.closest('[data-tt]'); if (!el) { t.style.display = 'none'; return; }
      t.innerHTML = '<div class="t">' + esc(el.dataset.tt) + '</div>' + (el.dataset.ts ? '<div class="s">' + esc(el.dataset.ts) + '</div>' : '') + (el.dataset.td ? '<div class="d">' + esc(el.dataset.td) + '</div>' : '') + (el.dataset.te ? '<div class="e">' + esc(el.dataset.te) + '</div>' : '');
      t.style.display = 'block';
    });
    root.addEventListener('mousemove', function (e) {
      if (t.style.display !== 'block') return;
      var x = e.clientX + 14, y = e.clientY + 14, w = t.offsetWidth, h = t.offsetHeight;
      if (x + w > innerWidth - 8) x = e.clientX - w - 14; if (y + h > innerHeight - 8) y = e.clientY - h - 14;
      t.style.left = x + 'px'; t.style.top = y + 'px';
    });
    root.addEventListener('mouseleave', function () { t.style.display = 'none'; });
  }

  fetch(root.dataset.src).then(function (r) { return r.json(); }).then(function (d) {
    D = d; CAST = !!d.roadCast; KEY = 'cg.' + d.cls.toLowerCase();
    D.trees.forEach(function (t, ti) { t.nodes.forEach(function (n) { TAL[n[0]] = { t: ti, max: n[3], ic: n[4], d: n[5] }; }); });
    planIndex();
    var h = location.hash.slice(1); if (h) TAB = h;
    shell(); foot(); draw();
    var follow = function () {
      var f = pickedFac() || myFac(), l = myLv();
      if (f && f !== FAC) { FAC = f; root.querySelectorAll('[data-fac]').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.fac === FAC); }); addr(); draw(); }
      if (l && +ls.get(KEY + '.me') !== l) setL(l);
    };
    if (window.WFCHAR && WFCHAR.on) WFCHAR.on(follow);
    addEventListener('ws-char', follow);   // a file loaded on this page
    // keyboard: left and right arrows step the level, wherever you are on the page (not while typing in a box)
    document.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '') || (e.target || {}).isContentEditable) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setL(L + (e.key === 'ArrowRight' ? 1 : -1)); }
    });
  }).catch(function () {
    root.innerHTML = '<p class="cg-meta">The guide did not load. <button type="button" class="cg-copy" onclick="location.reload()">Try again</button></p>';
  });
})();
