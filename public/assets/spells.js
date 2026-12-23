// Class spells (5 Dec, idea #13 from the wowf.io study): every trainer spell of every class on WoW Forever, the tooltip
// text from the game files, the usual trainer cost, and what changed from Classic (changed words marked).
// Two views: new spells by the level you get them, or every rank (what to train at each level, with the total).
// Your jj Snapshot file picks your class and level. Data: /class-spells/data/<class>.json (scripts/class_spells.py).
(function () {
  'use strict';
  var root = document.getElementById('cs'); if (!root) return;
  var ICON = 'https://wow.zamimg.com/images/wow/icons/medium/';
  var CL = [['WARRIOR', 'Warrior', '#c69b6d'], ['PALADIN', 'Paladin', '#f48cba'], ['HUNTER', 'Hunter', '#aad372'], ['ROGUE', 'Rogue', '#fff468'], ['PRIEST', 'Priest', '#ffffff'],
    ['SHAMAN', 'Shaman', '#0070dd'], ['MAGE', 'Mage', '#3fc7eb'], ['WARLOCK', 'Warlock', '#8788ee'], ['DRUID', 'Druid', '#ff7c0a']];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var slug = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
  function coin(c) {
    if (c == null) return '';
    c = Math.round(c); var g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100;
    return '<span class="coin">' + (g ? '<span class="g">' + g + '<span class="u"></span></span>' : '') + (s ? '<span class="s">' + s + '<span class="u"></span></span>' : '') +
      (k && !g ? '<span class="c">' + k + '<span class="u"></span></span>' : '') + '</span>';
  }
  // changed words come wrapped in \u0001 ... \u0002
  var marked = function (t) { return esc(t).replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>'); };
  var plain = function (t) { return String(t || '').replace(/[\u0001\u0002]/g, ''); };
  function ic(name) { return '<img class="cs-ic" src="' + ICON + esc(name || 'inv_misc_questionmark') + '.jpg" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">'; }

  var P = new URLSearchParams(location.search), IDX = null, D = null, GAME = null, MAC = null;
  var who = window.WFCHAR ? WFCHAR.get() : {};
  var last = ''; try { last = localStorage.getItem('cs.class') || ''; } catch (e) {}
  var S = { c: (P.get('c') || who.cls || last || 'WARRIOR').toUpperCase(), v: P.get('v') === 'ranks' || P.get('v') === 'macros' ? P.get('v') : 'new', f: P.get('f') || '', q: P.get('q') || '', open: {}, rk: {}, deep: P.get('s') || '' };
  if (!CL.some(function (x) { return x[0] === S.c; })) S.c = 'WARRIOR';
  var cls = function () { return CL.filter(function (x) { return x[0] === S.c; })[0]; };
  var level = function () { return GAME && GAME.cls === S.c ? GAME.level : who.cls === S.c ? +who.level || 0 : 0; };

  function url() {
    var p = new URLSearchParams();
    p.set('c', S.c.toLowerCase());   // always: a link always opens the same class
    if (S.v !== 'new') p.set('v', S.v); if (S.f) p.set('f', S.f); if (S.q) p.set('q', S.q);
    var q = p.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
  }
  function shown() {
    var q = S.q.trim().toLowerCase();
    return D.s.map(function (s, i) { return i; }).filter(function (i) {
      var s = D.s[i];
      if (S.f === 'c' && s[3] !== 'c') return false;
      if (S.f === 'n' && s[3] !== 'n') return false;
      return !q || s[0].toLowerCase().indexOf(q) >= 0 || plain(s[4][s[4].length - 1][3]).toLowerCase().indexOf(q) >= 0;
    });
  }
  var TAG = { n: '<span class="cs-tag n" title="Not in Classic">New</span>', c: '<span class="cs-tag c" title="Different from Classic in the game\'s own files: open it to see what changed">Changed</span>' };
  var FACT = ['Cost', 'Cast', 'Cooldown', 'Range', 'Lasts'];

  function body(i) {
    var s = D.s[i], k = S.rk[i] != null ? S.rk[i] : s[4].length - 1, r = s[4][k];
    var rn = function (x, j) { return x[9] || 'Rank ' + (j + 1); };
    var chips = s[4].length > 1 ? '<div class="cs-rks" role="group" aria-label="Rank">' + s[4].map(function (x, j) {
      // two ranks at the same level (a Rank 10 not sold by the trainer, Polymorph: Turtle): the chip says which one
      var twin = s[4].some(function (y, i) { return i !== j && y[1] === x[1]; });
      var short = /^Rank (\d+)$/.test(rn(x, j)) ? 'R' + rn(x, j).slice(5) : rn(x, j);
      return '<button type="button" data-rk="' + j + '"' + (j === k ? ' aria-pressed="true"' : '') + ' title="' + esc(rn(x, j)) + ', level ' + x[1] +
        (x[2] != null ? ', trainer ' + Math.round(x[2] / 100) / 100 + 'g' : j ? ', not sold by the trainer' : '') + '">' + x[1] + (twin ? '<small>' + esc(short) + '</small>' : '') + '</button>';
    }).join('') + '</div>' : '';
    var facts = r[5].map(function (f, j) {
      var was = r[6] && r[6][j] !== f ? r[6][j] : null;
      if (!f && !was) return '';
      return '<span' + (was != null ? ' class="ch" title="Classic: ' + esc(was || 'none') + '"' : '') + '>' + esc(f || (j === 2 ? 'No cooldown' : '—')) + (was != null ? ' <s>' + esc(was || 'none') + '</s>' : '') + '</span>';
    }).filter(Boolean).join('');
    var lvTxt = (s[4].length > 1 ? '<span>' + esc(rn(r, k)) + '</span>' : '') +
      (r[8] ? '<span class="ch" title="Classic: level ' + r[8] + '">Level ' + r[1] + ' <s>' + r[8] + '</s></span>' : '<span>Level ' + r[1] + '</span>');
    return chips +
      '<div class="cs-facts">' + lvTxt + facts + (r[2] != null ? '<span class="cs-tr">Trainer ' + coin(r[2]) + '</span>' : '') + '</div>' + fromLine(r) +
      '<p class="cs-tx" title="As written in WoW Forever\'s own game files (the tooltip text and numbers)">' + (r[3] ? marked(r[3]) : '<i>No tooltip text in the game files.</i>') + '</p>' +
      spLine(r) +
      (r[4] ? '<div class="cs-cl"><b title="From the Classic game files">In Classic</b><p>' + marked(r[4]) + '</p></div>' : r[7] === 'n' && s[3] !== 'n' ? '<div class="cs-cl"><b>In Classic</b><p>This rank is new in WoW Forever.</p></div>' : '');
  }
  // what spell power adds: the files' numbers are the base, the game's tooltip adds your gear's spell power and talents
  // (Jun, 5 Dec, level 57: Shadow Bolt Rank 8 says 567-596 in game = (188-210 + 0.857 x his gear's 289 Shadow damage) x his talents)
  var SCHOOL = { 2: ['hol', 'Holy'], 4: ['fir', 'Fire'], 8: ['nat', 'Nature'], 16: ['fro', 'Frost'], 32: ['sha', 'Shadow'], 64: ['arc', 'Arcane'] };
  function spLine(r) {
    // jj Snapshot 1.15+: your own tooltip for this rank, as the game shows it (gear, talents and buffs in it)
    var tp = GAME && GAME.cls === S.c && GAME.tips && GAME.tips[r[0]];
    if (tp && tp.d) {
      var base = r[5][1] || '', bms = /sec cast/.test(base) ? Math.round(parseFloat(base) * 1000) : /instant/i.test(base) ? 0 : null;
      var cast = tp.c != null && tp.c !== bms ? (tp.c ? +(tp.c / 1000).toFixed(2) + ' sec cast' : 'Instant') : '';   // only when yours differs
      var extra = [tp.m && tp.m + ' Mana' !== r[5][0] ? tp.m + ' Mana' : '', cast].filter(Boolean).join(' · ');
      return '<div class="cs-pow you" title="Your tooltip in the game (from your jj Snapshot file): your gear, talents and buffs are in these numbers">' +
        '<b>In your game, with your gear and talents</b><span>' + String(tp.d).split(/(\d[\d,.]*\d|\d)/).map(function (x, k) { return k % 2 ? '<em>' + esc(x) + '</em>' : esc(x); }).join('') + (extra ? ' <i>' + esc(extra) + '</i>' : '') + '</span></div>';
    }
    var p = r[11]; if (!p) return '';
    var sc = SCHOOL[p[1]], what = p[2] ? 'healing' : (sc ? sc[1] : 'spell') + ' damage', pc = Math.round(p[0] * 100) + '%';
    var g = GAME && GAME.cls === S.c && GAME.sp, n = 0;
    if (g) n = (g.splpwr || 0) + (p[2] ? g.splheal || 0 : (g.spldmg || 0) + (sc ? g[sc[0] + 'splpwr'] || 0 : 0));
    var tip = 'The numbers above are the base from the game files. In game the tooltip adds ' + pc + ' of your ' + what + ' from gear, then your talents and buffs.';
    return '<div class="cs-pow" title="' + esc(tip) + '">' + (n
      ? '<b>' + Math.round(p[3] + p[0] * n) + (p[4] !== p[3] ? ' to ' + Math.round(p[4] + p[0] * n) : '') + '</b><span>with your gear\'s ' + n + ' ' + esc(what) + ' (+' + pc + ' of it), before talents and buffs</span>'
      : '<b>+' + pc + '</b><span>of your gear\'s ' + esc(what) + ' is added in game, then talents and buffs</span>') + '</div>';
  }
  // the biggest change from Classic in a few words, for the closed row (board review 5 Dec): level, then cost/cast/cooldown,
  // then the tooltip's own numbers (as a % with what they are), then new / removed effects; blank when only the wording changed
  var NOUN = /\b(damage|health|armor|mana|resistances?|threat|rage|energy|attack power|healing|absorbs?|speed|chance|duration|range)\b/i;
  function hint(s, rank) {
    var k = rank != null ? rank : -1;
    if (k < 0) for (var j = s[4].length - 1; j >= 0; j--) if (s[4][j][7] === 'c') { k = j; break; }
    if (k < 0) return '';
    var r = s[4][k];
    if (r[8]) return r[8] > r[1] ? 'learn ' + (r[8] - r[1]) + ' levels sooner' : 'learn ' + (r[1] - r[8]) + ' levels later';
    if (r[6]) for (var f = 0; f < 3; f++) if (r[6][f] !== r[5][f]) {
      var a = parseFloat(r[6][f]), b = parseFloat(r[5][f]);
      if (f === 0 && a && b && /mana|rage|energy|health/i.test(r[5][f])) return r[5][f].replace(/^[\d.]+\s*/, '').toLowerCase() + ' cost ' + (b > a ? '+' : '−') + Math.abs(b - a);
      if (f === 1) return 'cast ' + (r[6][f] || 'none').replace(/ cast$/, '') + ' → ' + (r[5][f] || 'none').replace(/ cast$/, '');
      if (f === 2) return 'cooldown ' + (r[6][f] || 'none').replace(/ cooldown$/, '') + ' → ' + (r[5][f] || 'none').replace(/ cooldown$/, '');
    }
    var seg = function (t) { var o = []; String(t || '').replace(/\u0001([^\u0002]*)\u0002/g, function (m, x) { o.push(x); }); return o; };
    var num = function (l) { return l.every(function (x) { return /^\d+(\.\d+)?%?\.?$/.test(x.trim()); }); };
    var pct = function (x) {   // the change of the tooltip's marked numbers in one rank, as a %; null when they aren't simple numbers
      var fv = seg(x[3]), cv = seg(x[4]); if (!fv.length || fv.length !== cv.length || !num(fv) || !num(cv)) return null;
      var sf = 0, sc = 0; fv.forEach(function (v, j) { sf += parseFloat(v); sc += parseFloat(cv[j]); });
      return sc && sf !== sc ? Math.round((sf - sc) / sc * 100) || (sf > sc ? 1 : -1) : null;
    };
    // the closed row in "New spells" stands for every rank: give the range over the changed ranks (rank 1 can differ from the top one)
    var ps = (rank != null ? [r] : s[4].filter(function (x) { return x[7] === 'c'; })).map(pct).filter(function (v) { return v != null; });
    if (ps.length) {
      var lo = Math.min.apply(null, ps), hi = Math.max.apply(null, ps), at = r[3] ? r[3].lastIndexOf('\u0002') : -1;
      var nn = at >= 0 ? NOUN.exec(r[3].slice(at, at + 40).replace(/[\u0001\u0002]/g, '')) : null;
      var sg = function (v) { return (v > 0 ? '+' : '−') + Math.abs(v); };
      return (r[11] && nn && /damage|healing/i.test(nn[1]) ? 'base ' : '') + (nn ? nn[1].toLowerCase() : 'numbers') + ' ' + (lo === hi ? sg(lo) + '%' : lo < 0 && hi > 0 ? sg(lo) + '% to ' + sg(hi) + '%' : (hi < 0 ? sg(hi) + ' to ' + sg(lo) : sg(lo) + ' to ' + sg(hi)) + '%');
    }
    if (!r[3] || !r[4]) return '';
    // words Forever's tooltip has that Classic's doesn't (and the other way): 3+ real words = a new or a dropped effect
    var STOP = /^(a|an|the|of|by|to|for|and|or|in|on|at|is|are|be|you|your|it|its|with|that|this|which|while|from|up|per|sec|min|second|seconds)$/;
    var words = function (t) { var o = {}; String(t).replace(/[\u0001\u0002]/g, '').toLowerCase().replace(/[^a-z' ]+/g, ' ').split(' ').forEach(function (w) { if (w.length > 2 && !STOP.test(w)) o[w] = 1; }); return o; };
    var wf = words(r[3]), wc = words(r[4]), add = Object.keys(wf).filter(function (w) { return !wc[w]; }), gone = Object.keys(wc).filter(function (w) { return !wf[w]; });
    if (add.length >= 3 && add.length > gone.length) return 'new effect';
    if (gone.length >= 3 && gone.length > add.length) return 'effect removed';
    if (add.length >= 3) return 'effect changed';
    return '';   // only the wording changed: nothing worth a word in the row
  }
  // no trainer sells it (23 Dec, scripts/spell_source.py): the row says talent, quest or book, the open spell links it
  var FROM = { t: ['Talent', 'You get it with a talent point, no trainer sells it'], q: ['Quest', 'A quest teaches it, no trainer sells it. Open the spell for the quest'], b: ['Book', 'A book teaches it, no trainer sells it. Open the spell for the book'] };
  function from(x) {
    var w = FROM[((D.w || {})[x[0]] || [])[0]] || ['Unknown', 'No trainer price in our data yet, and no quest or book we know of teaches it'];
    return '<span class="cs-free" title="' + w[1] + '">' + w[0] + '</span>';
  }
  function fromLine(x) {
    var w = (D.w || {})[x[0]], h = ''; if (!w || x[2] != null) return '';
    if (w[0] === 't') h = 'A talent. <a href="/talent-planner/">Talent planner</a>';
    if (w[0] === 'b') h = 'The book <a href="/item/' + w[1] + '/' + w[3] + '">' + esc(w[2]) + '</a>';
    if (w[0] === 'q') {   // one side's quests once yours is known; of several with one name (one per race) the list of them
      var me = window.WSNPC && WSNPC.fac ? WSNPC.fac() : null, l = w[1].filter(function (q) { return !me || !q[1] || q[1] === me; });
      var names = function (f) { return (l.length ? l : w[1]).filter(function (q) { return q[1] === f; }).map(function (q) { return '<a href="/quest/' + (q[2] ? q[2] + '/' + q[3] : '?q=' + encodeURIComponent(q[0].toLowerCase())) + '">' + esc(q[0]) + '</a>'; }).join(', ').replace(/, (?!.*, )/, ' or '); };
      h = [['', ''], ['H', 'Horde: '], ['A', 'Alliance: ']].map(function (s) { var x = names(s[0]); return x && s[1] + 'quest ' + x; }).filter(Boolean).join('<br>').replace(/^quest/, 'Quest');
    }
    return '<p class="cs-from"><b>How to get it</b><span>' + h + '</span></p>';
  }
  function coCell(s, r) {   // r = the rank the row stands for, or null for the closed row (rank 1)
    var x = r || s[4][0], cost = x[2];
    return '<span class="cs-co"' + (cost != null ? ' title="What the trainer charges for ' + (r ? 'rank ' + (s[4].indexOf(r) + 1) : 'the first rank') + '"' : '') + '>' +
      (cost != null ? coin(cost) : x[1] <= 1 ? '<span class="cs-free" title="You start with it">Free</span>' : from(x)) + '</span>';
  }
  function row(i, rank) {
    var s = D.s[i], o = !!S.open[i], r = rank != null ? s[4][rank] : null;
    var sub = rank != null ? 'Rank ' + (rank + 1) + (s[1] ? ' · ' + esc(s[1]) : '') : (s[1] ? esc(s[1]) + ' · ' : '') + (s[4].length > 1 ? s[4].length + ' ranks' : '1 rank');
    // the cost cell follows the rank you are looking at: the picked row's rank, the rank shown in an open row, else rank 1
    var cr = r || (o ? s[4][S.rk[i] != null ? S.rk[i] : s[4].length - 1] : null);
    var tag = r ? (r[7] === 'n' && s[3] === 'n' ? TAG.n : r[7] === 'c' ? TAG.c : r[7] === 'n' ? '<span class="cs-tag n" title="This rank is not in Classic">New rank</span>' : '') : TAG[s[3]] || '';
    return '<div class="cs-sp' + (o ? ' open' : '') + '" data-i="' + i + '"' + (rank != null ? ' data-r="' + rank + '"' : '') + ' id="' + slug(s[0]) + (rank != null ? '-' + (rank + 1) : '') + '">' +
      '<button type="button" class="cs-h" aria-expanded="' + o + '">' + ic(s[2]) +
      '<span class="cs-nm"><b>' + esc(s[0]) + '</b><small>' + sub + '</small></span>' +
      (function (h) { return '<span class="cs-hint' + (/effect/.test(h) ? ' soft' : '') + '">' + esc(h) + '</span>'; })(/class="cs-tag c"/.test(tag) ? hint(s, rank) : '') + (tag || '<span></span>') +
      coCell(s, cr) + '<i class="cs-car" aria-hidden="true"></i></button>' +
      (o ? '<div class="cs-b">' + body(i) + '</div>' : '') + '</div>';
  }
  function draw() {
    var c = cls(), lv = level(), list = shown(), groups = {}, total = {};
    if (S.v === 'new') list.forEach(function (i) { var l = D.s[i][4][0][1]; (groups[l] = groups[l] || []).push([i, null]); });
    else list.forEach(function (i) { D.s[i][4].forEach(function (r, k) { (groups[r[1]] = groups[r[1]] || []).push([i, k]); total[r[1]] = (total[r[1]] || 0) + (r[2] || 0); }); });
    var lvs = Object.keys(groups).map(Number).sort(function (a, b) { return a - b; });
    var n = IDX[S.c] || [D.s.length, 0, 0], nC = D.s.filter(function (s) { return s[3] === 'c'; }).length, nN = D.s.filter(function (s) { return s[3] === 'n'; }).length;
    var nowCost = 0; if (lv) D.s.forEach(function (s) { s[4].forEach(function (r) { if (r[1] <= lv && r[2]) nowCost += r[2]; }); });
    var html = '<header class="ws-ph"><span class="ws-crest" aria-hidden="true">' + ic('classicon_' + S.c.toLowerCase()) + '</span><div><h1>' + esc(c[1]) + ' spells</h1>' +
      '<p class="ws-pl">' + n[0] + ' trainer spells on WoW Forever · <b>' + nC + '</b> changed from Classic · <b>' + nN + '</b> new</p></div></header>' +
      '<div class="cs-cls" role="tablist" aria-label="Class">' + CL.map(function (x) {
        return '<button type="button" role="tab" data-c="' + x[0] + '" aria-selected="' + (x[0] === S.c) + '" style="--cc:' + x[2] + '" title="' + x[1] + '">' + ic('classicon_' + x[0].toLowerCase()) + '<span>' + x[1] + '</span></button>';
      }).join('') + '</div>' +
      '<div class="cs-bar"><div class="cs-seg" role="group" aria-label="Show">' +
      '<button type="button" data-v="new"' + (S.v === 'new' ? ' aria-pressed="true"' : '') + ' title="Each spell once, at the level you first get it">New spells</button>' +
      '<button type="button" data-v="ranks"' + (S.v === 'ranks' ? ' aria-pressed="true"' : '') + ' title="Every rank at the level the trainer teaches it, with the cost per level">Every rank</button>' +
      '<button type="button" data-v="macros"' + (S.v === 'macros' ? ' aria-pressed="true"' : '') + ' title="Ready-to-paste macros for this class">Macros</button></div>' +
      (S.v === 'macros' ? '' : '<div class="cs-seg" role="group" aria-label="Filter">' +
      '<button type="button" data-f=""' + (!S.f ? ' aria-pressed="true"' : '') + '>All</button>' +
      '<button type="button" data-f="c"' + (S.f === 'c' ? ' aria-pressed="true"' : '') + '><i class="d c"></i>Changed <small>' + nC + '</small></button>' +
      '<button type="button" data-f="n"' + (S.f === 'n' ? ' aria-pressed="true"' : '') + '><i class="d n"></i>New <small>' + nN + '</small></button></div>') +
      '<label class="cs-q"><input type="search" placeholder="' + (S.v === 'macros' ? 'Find a macro' : 'Find a spell') + '" value="' + esc(S.q) + '" aria-label="' + (S.v === 'macros' ? 'Find a macro' : 'Find a spell') + '"></label>' +
      '<span class="cs-you">' + (lv ? 'Level <b>' + lv + '</b>' + (nowCost ? ' · ' + coin(nowCost) + ' to train to here' : '') : GAME || who.cls ? '' : '<button type="button" class="cs-load" data-ws-files>Load your game files</button> to mark your level') + '</span></div>' +
      '<div class="cs-list">' + (S.v === 'macros' ? '' : '<div class="cs-colh" aria-hidden="true"><span>Spell</span><span>What changed</span><span>Train cost</span></div>');
    if (S.v === 'macros') { var yy = scrollY; root.innerHTML = html + macros(lv) + '</div>'; scrollTo(0, yy); return; }
    lvs.forEach(function (l) {
      var ahead = lv && l > lv ? l - lv : 0, past = lv && l <= lv;
      html += '<section class="cs-lv' + (past ? ' past' : '') + (lv && l > lv && (lvs.filter(function (x) { return x > lv; })[0] === l) ? ' next' : '') + '">' +
        '<h2><span>Level ' + l + '</span>' + (ahead ? '<small>in ' + ahead + ' level' + (ahead > 1 ? 's' : '') + '</small>' : '') +
        (S.v === 'ranks' && total[l] ? '<em>' + coin(total[l]) + '</em>' : '') + '</h2>' +
        groups[l].map(function (x) { return row(x[0], x[1]); }).join('') + '</section>';
    });
    if (!lvs.length) html += '<p class="cs-none">No spell matches. <button type="button" class="cs-load" data-clear>Show all</button></p>';
    html += '</div><p class="cs-foot">Numbers at the level you learn each rank, without talents or gear. Forever: the game files. Classic: CMaNGOS. ' +
      'Trainer costs: What\'s Training Forever data (MIT). Which quest or book teaches a spell: Classic\'s data (CMaNGOS).</p>';
    var y = scrollY; root.innerHTML = html; scrollTo(0, y);
  }
  var TREES = { WARRIOR: ['Arms', 'Fury', 'Protection'], PALADIN: ['Holy', 'Protection', 'Retribution'], HUNTER: ['Beast Mastery', 'Marksmanship', 'Survival'],
    ROGUE: ['Assassination', 'Combat', 'Subtlety'], PRIEST: ['Discipline', 'Holy', 'Shadow'], SHAMAN: ['Elemental', 'Enhancement', 'Restoration'],
    MAGE: ['Arcane', 'Fire', 'Frost'], WARLOCK: ['Affliction', 'Demonology', 'Destruction'], DRUID: ['Balance', 'Feral Combat', 'Restoration'] };
  // ---- macros (wowf.io idea #12): ready to paste, every spell name checked against the game's (scripts/class_macros.py)
  function macros(lv) {
    if (!MAC) { fetch('/class-spells/data/macros.json').then(function (r) { return r.json(); }).then(function (m) { MAC = m; draw(); }).catch(function () { MAC = {}; draw(); }); return '<p class="cs-meta">Loading the macros…</p>'; }
    var q = S.q.trim().toLowerCase(), all = MAC[S.c] || [], list = all.filter(function (m) { return !q || (m[0] + ' ' + m[4] + ' ' + m[5]).toLowerCase().indexOf(q) >= 0; });
    if (!list.length) return '<p class="cs-none">No macro matches. <button type="button" class="cs-load" data-clear>Show all</button></p>';
    var what = function (m) { return esc(m[5]).replace(/\{([^}]+)\}/g, function (x, n) { var k = n.replace(/&#39;/g, "'"); return '<span class="cs-msp">' + (m[6][k] ? ic(m[6][k]) : '') + '<b>' + n + '</b></span>'; }); };
    return '<p class="cs-mhow">Copy one, then in the game type <kbd>/macro</kbd>, make a new macro and paste it in.' + (lv ? '' : ' Load your game files to see which ones you can use yet.') + '</p>' +
      '<div class="cs-mac">' + list.map(function (m) {
        var later = lv && m[2] > lv, i = all.indexOf(m), tal = m[7] || [], tn = TREES[S.c] || [];
        // a talent macro: the chip names the talent. jj Snapshot 1.15+ saves each talent, so the chip says if you have it (idea 38, 5 Dec);
        // older files only have points per tree, which only tell when you can't have it yet
        var mine = GAME && GAME.cls === S.c, ex = mine && GAME.tal, pts = mine && GAME.pts;
        var miss = ex ? tal.filter(function (t) { return !(ex[t[0]] > 0); }) : pts ? tal.filter(function (t) { return (pts[t[1]] || 0) < t[2] + 1; }) : [];
        var have = ex && tal.length && !miss.length;
        var tTip = tal.map(function (t) { return t[0] + ' (' + (tn[t[1] - 1] || 'tree ' + t[1]) + ' talent, ' + (t[2] + 1) + '+ points there)'; }).join(', ');
        var off = later || miss.length;
        return '<article class="cs-mc' + (off ? ' later' : '') + '"><div class="cs-mh">' + ic(m[1]) + '<b>' + esc(m[0]) + '</b>' +
          '<span class="cs-mlv"' + (later ? ' title="You get it in ' + (m[2] - lv) + ' level' + (m[2] - lv > 1 ? 's' : '') + '"' : '') + '>Level ' + m[2] + '</span>' +
          (tal.length ? (have ? '<span class="cs-tag t have" title="You have ' + esc(tal.map(function (t) { return t[0]; }).join(' and ')) + ' (your game file)">&#10003; Talent</span>'
            : '<span class="cs-tag t" title="Needs ' + esc(tTip) + (miss.length ? '. Your file: ' + (ex ? miss.map(function (t) { return t[0]; }).join(', ') + ' not learned yet' : miss.map(function (t) { return (pts[t[1]] || 0) + ' in ' + (tn[t[1] - 1] || 'tree ' + t[1]); }).join(', ')) : '') + '">Talent</span>') : '') +
          (m[3] ? '<span class="cs-tag n" title="It uses a spell that is new in WoW Forever">New</span>' : '') +
          '<button type="button" class="cs-copy" data-copy="' + i + '">Copy</button></div>' +
          '<pre class="cs-mt">' + esc(m[4]) + '</pre><p class="cs-mw">' + what(m) + '</p></article>';
      }).join('') + '</div><p class="cs-foot">Every spell name in these macros is checked against WoW Forever\'s own spell list. A macro holds up to 255 characters; all of these fit.</p>';
  }
  function copy(btn) {
    var m = (MAC[S.c] || [])[+btn.dataset.copy]; if (!m) return;
    var done = function () { btn.textContent = 'Copied'; btn.classList.add('ok'); setTimeout(function () { btn.textContent = 'Copy'; btn.classList.remove('ok'); }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(m[4]).then(done, function () { pick(btn); });
    else pick(btn);
  }
  function pick(btn) {   // no clipboard: select the text, so Ctrl+C copies it
    var pre = btn.closest('.cs-mc').querySelector('.cs-mt'), r = document.createRange(); r.selectNodeContents(pre);
    var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); btn.textContent = 'Press Ctrl+C';
  }
  function load(c) {
    S.c = c; S.open = {}; S.rk = {};
    return fetch('/class-spells/data/' + c.toLowerCase() + '.json').then(function (r) { return r.json(); }).then(function (d) {
      D = d; draw(); url();
      if (S.deep) {
        var k = -1; D.s.forEach(function (s, i) { if (slug(s[0]) === S.deep) k = i; }); S.deep = '';
        if (k >= 0) { S.open[k] = true; draw(); var el = document.getElementById(slug(D.s[k][0])); if (el) el.scrollIntoView({ block: 'center' }); }
      }
    });
  }

  root.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-copy]'))) { copy(b); return; }
    if ((b = e.target.closest('[data-c]'))) { try { localStorage.setItem('cs.class', b.dataset.c); } catch (x) {} if (b.dataset.c !== S.c) load(b.dataset.c); return; }
    if ((b = e.target.closest('[data-v]'))) { S.v = b.dataset.v; S.open = {}; draw(); url(); return; }
    if ((b = e.target.closest('[data-f]'))) { S.f = b.dataset.f; draw(); url(); return; }
    if ((b = e.target.closest('[data-clear]'))) { S.f = ''; S.q = ''; draw(); url(); return; }
    if ((b = e.target.closest('[data-rk]'))) { var sp = b.closest('.cs-sp'), i = +sp.dataset.i; S.rk[i] = +b.dataset.rk; sp.querySelector('.cs-b').innerHTML = body(i); if (sp.dataset.r == null) sp.querySelector('.cs-co').outerHTML = coCell(D.s[i], D.s[i][4][S.rk[i]]); return; }
    if ((b = e.target.closest('.cs-h'))) {
      var el = b.closest('.cs-sp'), j = +el.dataset.i, rank = el.dataset.r;
      if (rank != null) S.rk[j] = +rank;
      S.open[j] = !S.open[j]; if (!S.open[j]) delete S.rk[j];
      el.outerHTML = row(j, rank != null ? +rank : null);
      // the same spell's other rank rows (Every rank view) stay as they are
    }
  });
  root.addEventListener('input', function (e) {
    if (!e.target.matches('.cs-q input')) return;
    S.q = e.target.value; var pos = e.target.selectionStart; draw(); url();
    var inp = root.querySelector('.cs-q input'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (x) {} }
  });

  // ---------------------------------------------------------------- your game file: class and level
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
  var TN = null; function talNames() { return TN || (TN = fetch('/data/talent-spells.json').then(function (r) { return r.json(); }).catch(function () { return {}; })); }
  function game() {
    if (!window.wsFiles || !wsFiles.get) return;
    wsFiles.get('snap').then(function (rec) {
      if (!rec || !rec.data) return;
      var db; try { db = parseLua(new TextDecoder('utf-8').decode(rec.data)).GearSnapshotDB; } catch (e) { return; }
      if (!db || !db.class) return;
      var first = !GAME, pts = {};
      if (db.talents) Object.keys(db.talents).forEach(function (k) { pts[+k] = +(db.talents[k] && db.talents[k].points) || 0; });   // points per talent tree
      var sp = {};   // spell power on your gear, by stat (splpwr all, spldmg damage, splheal healing, shasplpwr Shadow...)
      if (db.gear) Object.keys(db.gear).forEach(function (k) { var st = db.gear[k] && db.gear[k].stats; if (st) Object.keys(st).forEach(function (n) { if (/spl(pwr|dmg|heal)$/.test(n)) sp[n] = (sp[n] || 0) + (+st[n] || 0); }); });
      GAME = { cls: String(db.class).toUpperCase(), level: +db.level || 0, pts: Object.keys(pts).length ? pts : null, sp: Object.keys(sp).length ? sp : null,
        tips: db.tips && typeof db.tips === 'object' ? db.tips : null };   // (jj Snapshot 1.15) your spells as their tooltips show them
      // (jj Snapshot 1.15) each talent's rank: by spell id on WoW Forever (/data/talent-spells.json names them), by name on other clients
      var tt = db.talents ? Object.keys(db.talents).map(function (k) { return db.talents[k] && db.talents[k].t; }).filter(function (t) { return t && typeof t === 'object'; }) : [];
      if (tt.length) { var G0 = GAME; talNames().then(function (N) { if (GAME !== G0) return; var ex = {};
        tt.forEach(function (t) { Object.keys(t).forEach(function (k) { var nm = /^\d+$/.test(k) ? N[k] : k; if (nm) ex[nm] = Math.max(ex[nm] || 0, +t[k] || 0); }); });
        GAME.tal = ex; if (D) draw(); }); }
      // your file picks your class, unless the address asked for another one
      if (first && !P.get('c') && GAME.cls !== S.c && CL.some(function (x) { return x[0] === GAME.cls; })) load(GAME.cls); else if (D) draw();
    }).catch(function () {});
  }

  fetch('/class-spells/data/index.json').then(function (r) { return r.json(); }).then(function (x) { IDX = x; return load(S.c); }).then(function () {
    game(); addEventListener('ws-files', game);
  }).catch(function () { root.innerHTML = '<p class="cs-meta">The spells did not load. Try again in a moment.</p>'; });
})();
