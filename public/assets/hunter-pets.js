// Hunter pets (12 Dec, Wowhead gap list): every tameable beast on WoW Forever, what each pet family learns, and the
// thing Wowhead doesn't do: for your level, the best rank of each ability and the beasts you can tame to learn it.
// Three views: Next ranks (default), Where to tame (zone map with numbered pins, like Rares) and Forever changes.
// Data: /hunter-pets/data/pets.json (scripts/hunter_pets.py). Shares the Rares look (rares.css) plus hunter-pets.css.
(function () {
  'use strict';
  var root = document.getElementById('hp'); if (!root) return;
  var MP = '/level-route/data/maps/', ICON = 'https://wow.zamimg.com/images/wow/icons/medium/', TS = 533.3333333, AR = 2 / 3;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var f2 = function (v) { return (+v).toFixed(2); };
  var cl = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  function ic(name, cls) { return '<img class="' + (cls || 'hp-ic') + '" src="' + ICON + esc(name || 'inv_misc_questionmark') + '.jpg" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">'; }
  var CONT = ['Eastern Kingdoms', 'Kalimdor', 'New lands'];
  var mark = function (t) { return esc(t).replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>'); };
  var plain = function (t) { return esc(String(t).replace(/[\u0001\u0002]/g, '')); };

  var D = null, MINI = null, BYZ = {}, NUM = {}, FAM = {}, TEACH = {}, BEAST = {};
  var P = new URLSearchParams(location.search), LS = 'wf-petfam';
  var famSaved = ''; try { famSaved = localStorage.getItem(LS) || ''; } catch (e) {}
  var S = { v: ({ beasts: 1, changes: 1 })[P.get('v')] ? P.get('v') : 'ranks', fam: P.get('fam') || famSaved, z: P.get('z') || '', b: +P.get('b') || 0,
            l: +P.get('l') || 0, q: P.get('q') || '', sel: {}, more: {}, hov: 0 };
  var V = { s: 1, cx: 50, cy: 50 * AR };
  var who = window.WFCHAR ? WFCHAR.get() : {}, ME = +who.level || 0;
  var L = function () { return cl(S.l || ME || 60, 1, 60); };
  var lv = function (b) { return b[2] === b[3] ? 'Level ' + b[2] : 'Level ' + b[2] + '–' + b[3]; };
  var tag = function (b) { return b[5] === 4 ? 'Rare' : b[5] === 2 ? 'Rare elite' : b[5] === 1 ? 'Elite' : ''; };
  var gold = function (b) { return b[5] > 0; };
  var high = function (b) { return b[2] > L(); };   // you can tame beasts up to your own level
  // its level in the game's colour for your level (16 Dec): by its lowest level, the one you can tame first
  var lvc = function (b, t) { return window.WSLV ? WSLV.span(b[2], t, L()) : t; };
  var hasMap = function (z) { return D.z[z] && D.z[z][4]; };
  var famOk = function (b) { return !S.fam || String(b[4]) === S.fam; };
  function spots(b) { var o = []; for (var k = 0; k + 1 < b[7].length; k += 2) o.push([b[7][k], b[7][k + 1]]); return o; }
  function pinAt(b) {
    var s = spots(b), mx = 0, my = 0; s.forEach(function (p) { mx += p[0]; my += p[1]; }); mx /= s.length; my /= s.length;
    var best = s[0], bd = 1e9; s.forEach(function (p) { var d = (p[0] - mx) * (p[0] - mx) + (p[1] - my) * (p[1] - my); if (d < bd) { bd = d; best = p; } });
    return best;
  }
  var rankName = function (k, i) { return D.a[k][4].length > 1 ? 'Rank ' + (i + 1) : ''; };
  // the best rank of an ability for your level (pet level at or below yours), and its index
  function best(k) { var rk = D.a[k][4], o = -1; rk.forEach(function (r, i) { if (r[1] <= L()) o = i; }); return o; }
  // where it lives, for you (23 Dec: a Night Elf of 11 was sent to Durotar): the other side's land last, below 13 your race's own continent first
  function far(b) { var l = window.wsLand ? wsLand(b[6], (D.z[b[6]] || [])[1]) : 0; return l < 0 ? 2 : l > 0 || L() > 12 || !(window.wsRace && wsRace()) ? 0 : 1; }
  function teachers(k, i) {   // beasts that teach this rank: ones you can tame first, nearest your level first, one per name
    var seen = {}, out = [];
    (TEACH[k + ':' + i] || []).slice().sort(function (a, b) {   // tameable now first, nearest your level first; then the ones above you, lowest first
      return high(a) - high(b) || a.dun - b.dun || far(a) - far(b) || (high(a) ? a[2] - b[2] : Math.abs(L() - a[3]) - Math.abs(L() - b[3]));
    }).forEach(function (b) {
      if (seen[b[1]]) return; seen[b[1]] = 1; out.push(b);
    });
    return out;
  }
  function save() {
    var q = new URLSearchParams();
    if (S.v !== 'ranks') q.set('v', S.v);
    if (S.fam) q.set('fam', S.fam);
    if (S.v === 'beasts') { q.set('z', S.z); if (S.b) q.set('b', S.b); if (S.q) q.set('q', S.q); }
    if (S.l) q.set('l', S.l);
    var s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : ''));
  }

  // ---------------------------------------------------------------- head, family chips
  function head() {
    var nb = D.b.length;
    return '<header class="ws-ph"><span class="ws-crest" aria-hidden="true"><img src="/assets/icons/ability_hunter_pet_bear.webp" alt="" width="30" height="30"></span><div><h1>Hunter pets</h1>' +
      '<p class="ws-pl">' + nb + ' tameable beasts: what your pet can learn now, and which beast teaches it</p></div></header>' +
      '<div class="ws-prow"><div class="rr-seg" role="group" aria-label="Show">' + [['ranks', 'Next ranks'], ['beasts', 'Where to tame'], ['changes', 'Forever changes']].map(function (t) {
        return '<button type="button" aria-pressed="' + (S.v === t[0]) + '" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div></div>';
  }
  function bar() {
    var n = {}; D.b.forEach(function (b) { n[b[4]] = (n[b[4]] || 0) + 1; });
    return '<div class="hp-bar"><label class="hp-lv"><span>Your level</span><input type="number" min="1" max="60" inputmode="numeric" value="' + L() + '" aria-label="Your level"></label>' +
      '<div class="hp-fams" role="group" aria-label="Pet family"><button type="button" class="hp-f" data-fam="" aria-pressed="' + !S.fam + '">All families</button>' +
      D.f.map(function (f) {
        var c = n[f[0]] || 0;
        return '<button type="button" class="hp-f" data-fam="' + f[0] + '" aria-pressed="' + (S.fam === String(f[0])) + '" title="' + esc(f[1]) + ': ' + (c ? c + ' tameable' : 'none tameable in our data') + '">' +
          ic(f[2], 'hp-fi') + '<span>' + esc(f[1]) + '</span>' + (f[5] === 0 ? '<em class="rr-new">New</em>' : '') + '</button>';
      }).join('') + '</div></div>';
  }

  // ---------------------------------------------------------------- Next ranks
  function teachHtml(k, i) {
    var a = D.a[k], ts = teachers(k, i), pl = a[4][i][1];
    if (!ts.length) return '<p class="hp-none">' + (a[3] ? 'New in Forever: no beast in our data teaches it yet.' : 'No beast in our data teaches this rank.') + '</p>';
    var show = S.more[k + ':' + i] ? ts : ts.slice(0, 4);
    return '<div class="hp-tl"><span class="hp-tlh">Tame to learn it</span>' + show.map(function (b) {
      // too high: you can't tame it yet; below the rank's pet level: your pet learns it only once it reaches that level (Classic's rule)
      var dn = b.dun ? b[6].split('-').map(function (w, j) { return w === 'of' ? w : w.charAt(0).toUpperCase() + w.slice(1); }).join(' ').replace('Monastery ', 'Monastery: ') : '';   // inside a dungeon: its page, no spot to show
      var note = high(b) ? 'too high to tame yet' : b[3] < pl ? 'your pet learns it at ' + pl : '';
      return (dn ? '<a class="hp-tb' : '<button type="button" class="hp-tb') + (high(b) ? ' hi' : '') + (gold(b) ? ' el' : '') + (dn ? '" href="/dungeons/#' + b[6] + '" title="Inside a dungeon: open its page">' : '" data-b="' + b[0] + '" title="Show it on the map">') + ic(FAM[b[4]][2], 'hp-tfi') +
        '<b>' + esc(b[1]) + '</b><small>' + lvc(b, lv(b).replace('Level ', '')) + '\u00a0· ' + esc(dn || D.z[b[6]][0]) + (tag(b) ? '\u00a0·\u00a0' + tag(b) : '') + (note ? ' · <i>' + note + '</i>' : '') + '</small>' + (dn ? '</a>' : '</button>');
    }).join('') + (ts.length > show.length ? '<button type="button" class="hp-more" data-more="' + k + ':' + i + '">and ' + (ts.length - show.length) + ' more</button>' : '') + '</div>';
  }
  function abilityRow(k) {
    var a = D.a[k], rk = a[4], bi = best(k), si = S.sel[k] != null ? S.sel[k] : (bi >= 0 ? bi : 0), r = rk[si];
    var fams = D.f.filter(function (f) { return f[4].indexOf(k) >= 0; });
    var changed = rk.some(function (x) { return x[4] === 'c'; });
    return '<li class="hp-ab" data-k="' + k + '">' + ic(a[1], 'hp-aic') +
      '<div class="hp-abm"><div class="hp-abh"><b>' + esc(a[0]) + '</b>' + (a[3] ? '<em class="rr-new">New in Forever</em>' : changed ? '<em class="hp-chg" title="See Forever changes">Changed</em>' : '') +
        (S.fam ? '' : '<span class="hp-abf" title="' + esc(fams.map(function (f) { return f[1]; }).join(', ')) + '">' + (fams.length === D.f.length ? 'Every family' :
          fams.slice(0, 6).map(function (f) { return ic(f[2], 'hp-mfi'); }).join('') + (fams.length > 6 ? '<span>and ' + (fams.length - 6) + ' more</span>' : '')) + '</span>') + '</div>' +
        '<div class="hp-lad" role="group" aria-label="' + esc(a[0]) + ' ranks by pet level">' + rk.map(function (x, i) {
          return '<button type="button" class="hp-rk' + (x[1] <= L() ? ' ok' : '') + (i === bi ? ' best' : '') + '" data-i="' + i + '" aria-pressed="' + (i === si) + '" title="' +
            (rankName(k, i) ? rankName(k, i) + ', ' : '') + 'pet level ' + x[1] + (i === bi ? ': the best for your level' : x[1] > L() ? ': above your level' : '') + '">' + (x[1] || 1) + '</button>';
        }).join('') + '</div>' +
        '<p class="hp-rt"><span class="hp-rn">' + (rankName(k, si) ? rankName(k, si) + ' · ' : '') + 'pet level ' + (r[1] || 1) + (si === bi ? ' · <i>best for you</i>' : '') + '</span> ' + plain(r[2]) + '</p>' +
        teachHtml(k, si) + '</div></li>';
  }
  function ranksView() {
    var f = S.fam && FAM[S.fam], keys = f ? f[4] : Object.keys(D.a).sort(function (a, b) { return D.a[a][4][0][1] - D.a[b][4][0][1] || a.localeCompare(b); });
    var nf = f ? D.b.filter(famOk).length : 0;
    return '<div class="hp-pane">' +
      (f ? '<div class="hp-fh">' + ic(f[2], 'hp-fhi') + '<div><b>' + esc(f[1]) + '</b><small>' + (f[3] ? 'Was ' + esc(f[3]) + ' in Classic · ' : '') + (f[5] === 0 ? 'New family in Forever · ' : '') +
        (nf ? '<button type="button" class="hp-lnk" data-v="beasts">' + nf + ' tameable ' + (nf === 1 ? 'beast' : 'beasts') + ' on the map</button>' : 'None tameable in our data yet') + '</small></div></div>' : '') +
      '<p class="hp-how">Gold number: the best rank for level ' + L() + '. Tame a beast that knows it, fight with it until you learn it, then teach it to your pet with Beast Training. Who teaches what is from Classic\'s game data.</p>' +
      '<ul class="hp-abl">' + keys.map(abilityRow).join('') + '</ul>' +
      '<p class="hp-how">Growl, Great Stamina, Natural Armor and the resistances come from the Pet Trainer, not from beasts.</p></div>';
  }

  // ---------------------------------------------------------------- Where to tame (map)
  function teachChips(b, big) {
    if (!b[8].length) return big ? '<p class="hp-none">Teaches nothing: tame it for its looks.</p>' : '';
    return '<span class="hp-tc' + (big ? ' big' : '') + '">' + b[8].map(function (t) {
      var a = D.a[t[0]], r = a[4][t[1]];
      return '<span title="' + esc(a[0]) + (rankName(t[0], t[1]) ? ' ' + rankName(t[0], t[1]).toLowerCase() : '') + ', pet level ' + (r[1] || 1) + '">' + ic(a[1], 'hp-tci') +
        esc(a[0]) + (a[4].length > 1 ? ' ' + (big ? rankName(t[0], t[1]).toLowerCase() : t[1] + 1) : '') + '</span>';
    }).join('') + '</span>';
  }
  function row(b, withZone) {
    var on = b[0] === S.b, f = FAM[b[4]];
    return '<li class="rr-r' + (on ? ' on' : '') + (gold(b) ? ' el' : '') + (high(b) ? ' lo" title="Above your level: you can tame it at ' + b[2] : '') + '" data-id="' + b[0] + '">' +
      '<button type="button" class="rr-rb" aria-expanded="' + on + '"><span class="rr-no">' + (withZone ? '' : NUM[b[0]]) + '</span>' +
      '<span class="rr-tx"><b>' + esc(b[1]) + '</b><small>' + ic(f[2], 'hp-rfi') + esc(f[1]) + ' · ' + lvc(b, lv(b)) + (tag(b) ? ' · <span class="rr-k">' + tag(b) + '</span>' : '') +
      (withZone ? ' · ' + esc(D.z[b[6]][0]) : '') + '</small>' + (on ? '' : teachChips(b)) + '</span></button>' +
      (on ? '<div class="rr-more">' + teachChips(b, 1) + '<p class="rr-where">' + (b[7].length === 2 ? 'Always at this spot' : 'At any of ' + b[7].length / 2 + ' spots') +
        (high(b) ? ' · you can tame it at level ' + b[2] : '') + '</p>' +
        '<button type="button" class="hp-lnk" data-fam="' + b[4] + '" data-v="ranks">What a ' + esc(f[1]) + ' learns</button></div>' : '') + '</li>';
  }
  function beastsView() {
    if (!D.z[S.z]) {   // a zone for your level with the most beasts of your family
      var bz = (BEAST[S.b] || [])[6], sc = {};
      if (bz) S.z = String(bz);
      else {
        D.b.forEach(function (b) { if (famOk(b) && !high(b) && hasMap(b[6])) sc[b[6]] = (sc[b[6]] || 0) + 1 + (b[3] >= L() - 6 ? 3 : 0); });
        S.z = Object.keys(sc).sort(function (a, b) { return far([0, 0, 0, 0, 0, 0, a]) - far([0, 0, 0, 0, 0, 0, b]) || sc[b] - sc[a]; })[0] || '1413';
      }
    }
    var z = D.z[S.z], all = BYZ[S.z] || [], list = all.filter(famOk);
    if (S.b && !all.some(function (b) { return b[0] === S.b; })) S.b = 0;
    var q = S.q.trim().toLowerCase(), found = null;
    if (q) found = D.b.filter(function (b) {
      return famOk(b) && (b[1].toLowerCase().indexOf(q) >= 0 || b[8].some(function (t) { return D.a[t[0]][0].toLowerCase().indexOf(q) >= 0; }));
    });
    var opts = [0, 1, 2].map(function (c) {
      var zs = Object.keys(D.z).filter(function (k) { return D.z[k][1] === c; }).sort(function (a, b) { return D.z[a][2] - D.z[b][2] || D.z[a][0].localeCompare(D.z[b][0]); });
      return zs.length ? '<optgroup label="' + CONT[c] + '">' + zs.map(function (k) {
        var n = (BYZ[k] || []).filter(famOk).length;
        return '<option value="' + k + '"' + (k === S.z ? ' selected' : '') + '>' + esc(D.z[k][0]) + ' · ' + D.z[k][2] + '–' + D.z[k][3] + ' · ' + n + (n === 1 ? ' beast' : ' beasts') + '</option>';
      }).join('') + '</optgroup>' : '';
    }).join('');
    return '<div class="rr-body"><aside class="rr-side">' +
      '<label class="rr-zsel"><span>Zone</span><select aria-label="Zone">' + opts + '</select></label>' +
      '<input class="rr-q" type="search" placeholder="Find a beast or an ability, any zone" aria-label="Find a beast or an ability" value="' + esc(S.q) + '">' +
      (found ? '<p class="rr-cap">' + (found.length ? found.length + ' found' : 'No beast or ability named like “' + esc(S.q.trim()) + '”.') + '</p><ul class="rr-list">' + found.slice(0, 80).map(function (b) { return row(b, true); }).join('') + '</ul>'
        : '<ul class="rr-list">' + (list.length ? list.map(function (b) { return row(b); }).join('') : '<li class="rr-empty">No ' + (S.fam ? esc(FAM[S.fam][1]).toLowerCase() + ' ' : '') + 'beasts here.</li>') + '</ul>') +
      '</aside><div class="rr-main"><div class="rr-zl"><b>' + esc(z[0]) + '</b><span>' + list.length + (list.length === 1 ? ' beast' : ' beasts') + ' · levels ' + z[2] + '–' + z[3] + '</span></div>' +
      '<figure class="rr-map' + (hasMap(S.z) ? '' : ' grid') + '" tabindex="0" aria-label="Map of ' + esc(z[0]) + '"><div class="rr-mv"></div>' +
        '<div class="rr-zbtn"><button type="button" data-zoom="1" aria-label="Zoom in">+</button><button type="button" data-zoom="-1" aria-label="Zoom out">&minus;</button></div>' +
        (hasMap(S.z) ? '' : '<p class="rr-nomap">No map of ' + esc(z[0]) + ' in the game files yet: spots by their map position</p>') +
        '<div class="rr-tip" role="tooltip" hidden></div><p class="rr-hint">' + (S.b ? 'Every spot it can be at · ' : 'Pick a beast to see its spots · ') + 'scroll to zoom</p></figure>' +
      '<p class="rr-key"><span><i class="rr-kp"></i>Beast</span><span><i class="rr-kp el"></i>Rare or elite</span><span><i class="hp-kt"></i>Teaches an ability</span><span><i class="rr-kc">3 beasts</i>Close together: ' + (matchMedia('(hover: none)').matches ? 'tap' : 'click') + ' to zoom in</span>' +
        (list.some(high) ? '<span><i class="rr-kp lo"></i>Faded: above level ' + L() + ', too high to tame</span>' : '') + '</p>' +
      '</div></div>';
  }

  // ---------------------------------------------------------------- Forever changes
  function changesView() {
    var A = D.a, fam = D.f;
    var newAb = fam.filter(function (f) { return f[4].some(function (k) { return A[k][3]; }); });
    var gain = {}, lose = {};   // ability -> families that now learn it / no longer do
    fam.forEach(function (f) {
      if (!f[5]) return;
      f[4].forEach(function (k) { if (f[5].indexOf(k) < 0 && !A[k][3]) (gain[k] = gain[k] || []).push(f); });
      f[5].forEach(function (k) { if (f[4].indexOf(k) < 0) (lose[k] = lose[k] || []).push(f); });
    });
    var famList = function (fs) { return fs.map(function (f) { return '<span class="hp-wf">' + ic(f[2], 'hp-mfi') + esc(f[1]) + '</span>'; }).join(''); };
    var abName = function (k) { return A[k] ? esc(A[k][0]) : esc(k.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); })); };
    var abIc = function (k) { return A[k] ? ic(A[k][1], 'hp-ci') : ''; };
    var famIc = function (f) { return ic(f[2], 'hp-ci'); };
    var renF = fam.filter(function (f) { return f[3]; }), renA = Object.keys(A).filter(function (k) { return A[k][2]; });
    var chg = Object.keys(A).filter(function (k) { return A[k][4].some(function (r) { return r[4] === 'c'; }); }).sort(function (a, b) { return A[a][0].localeCompare(A[b][0]); });
    var nNew = Object.keys(A).filter(function (k) { return A[k][3]; }).length;
    return '<div class="hp-pane hp-chs">' +
      '<section><h2>' + nNew + ' new abilities</h2><p class="hp-sub">Each family below learns one that Classic never had.</p><ul class="hp-new">' + newAb.map(function (f) {
        return f[4].filter(function (k) { return A[k][3]; }).map(function (k) {
          var rk = A[k][4], r = rk[rk.length - 1];
          return '<li title="' + plain(r[2]) + '">' + famIc(f) + '<span><b>' + esc(f[1]) + (f[5] === 0 ? ' <em class="rr-new">New family</em>' : '') + '</b><small>' + abIc(k) + abName(k) +
            '</small><i>' + (rk.length > 1 ? 'Pet levels ' : 'Pet level ') + rk.map(function (x) { return x[1]; }).join(', ') + '</i></span></li>';
        }).join('');
      }).join('') + '</ul></section>' +
      (Object.keys(gain).length || Object.keys(lose).length ? '<section><h2>Who learns what</h2><ul class="hp-who">' +
        Object.keys(gain).map(function (k) { return '<li>' + abIc(k) + '<b>' + abName(k) + '</b><span class="hp-plus">now also for</span>' + famList(gain[k]) + '</li>'; }).join('') +
        Object.keys(lose).map(function (k) { var gone = !A[k];
          return '<li>' + abIc(k) + (gone ? '<s>' + abName(k) + '</s><span class="hp-minus">gone from the game</span>' : '<b>' + abName(k) + '</b><span class="hp-minus">no longer for</span>') + famList(lose[k]) + '</li>'; }).join('') +
        '</ul></section>' : '') +
      (renF.length || renA.length ? '<section><h2>New names</h2><ul class="hp-who">' +
        renF.map(function (f) { return '<li>' + famIc(f) + '<s>' + esc(f[3]) + '</s> is now <b>' + esc(f[1]) + '</b></li>'; }).join('') +
        renA.map(function (k) { return '<li>' + abIc(k) + '<s>' + esc(A[k][2]) + '</s> is now <b>' + esc(A[k][0]) + '</b></li>'; }).join('') + '</ul></section>' : '') +
      '<section><h2>Changed numbers</h2><p class="hp-sub">Its highest changed rank, Forever over Classic. Marked words differ.</p><div class="hp-ct">' + chg.map(function (k) {
        var rk = A[k][4], r = rk.filter(function (x) { return x[4] === 'c'; }).pop(), i = rk.indexOf(r);
        return '<div class="hp-cr">' + ic(A[k][1], 'hp-aic') + '<div><b>' + esc(A[k][0]) + '</b><small>' + (rankName(k, i) ? rankName(k, i) + ', ' : '') + 'pet level ' + r[1] + '</small></div>' +
          '<p class="hp-fv"><span>Forever</span>' + mark(r[2]) + '</p><p class="hp-cv"><span>Classic</span>' + mark(r[3]) + '</p></div>';
      }).join('') + '</div></section></div>';
  }

  // ---------------------------------------------------------------- draw
  function render() {
    root.innerHTML = head() + (S.v === 'changes' ? '' : bar()) + (S.v === 'beasts' ? beastsView() : S.v === 'changes' ? changesView() : ranksView());
    if (S.v === 'beasts') draw();
    save();
  }
  function view() {
    var W = 100 / V.s, H = W * AR;
    V.cx = cl(V.cx, W / 2, 100 - W / 2); V.cy = cl(V.cy, H / 2, 100 * AR - H / 2);
    return [V.cx - W / 2, V.cy - H / 2, W, H];
  }
  var lastFocus = 0;
  function draw() {
    var mv = root.querySelector('.rr-mv'); if (!mv) return;
    var vb = view(), bm = MINI && MINI.um[S.z], h = '';
    if (hasMap(S.z)) h = '<image href="' + MP + S.z + '.webp" x="0" y="0" width="100" height="' + f2(100 * AR) + '" preserveAspectRatio="none"/>';
    else {
      for (var gl = 10; gl < 100; gl += 10) h += '<line x1="' + gl + '" y1="0" x2="' + gl + '" y2="' + f2(100 * AR) + '"/><line x1="0" y1="' + f2(gl * AR) + '" x2="100" y2="' + f2(gl * AR) + '"/>';
      h = '<g class="rr-gl" stroke-width="' + f2(vb[2] / 900) + '">' + h + '</g>';
    }
    var fade = cl((V.s - 1.6) / 1.2, 0, 1);
    if (fade > 0 && hasMap(S.z) && bm && MINI.t[bm[0]]) {
      var m = bm[0], X0 = bm[1], Y0 = bm[2], X1 = bm[3], Y1 = bm[4], tw = TS / (Y1 - Y0) * 100, th = TS / (X1 - X0) * 100 * AR;
      var wy = function (sx) { return Y1 - sx / 100 * (Y1 - Y0); }, wx = function (sy) { return X1 - sy / (100 * AR) * (X1 - X0); };
      var c0 = Math.floor(32 - wy(vb[0]) / TS), c1 = Math.floor(32 - wy(vb[0] + vb[2]) / TS), r0 = Math.floor(32 - wx(vb[1]) / TS), r1 = Math.floor(32 - wx(vb[1] + vb[3]) / TS), tg = '';
      for (var rr = r0; rr <= r1; rr++) for (var cc = c0; cc <= c1; cc++) {
        if (!MINI.t[m].has(rr + '_' + cc)) continue;
        tg += '<image href="' + MP + 't/' + m + '_' + rr + '_' + cc + '.webp" x="' + f2((Y1 - (32 - cc) * TS) / (Y1 - Y0) * 100) + '" y="' + f2((X1 - (32 - rr) * TS) / (X1 - X0) * 100 * AR) +
          '" width="' + f2(tw + 0.03) + '" height="' + f2(th + 0.03) + '" preserveAspectRatio="none"/>';
      }
      h += '<g class="rr-ter" style="opacity:' + f2(fade) + '">' + tg + '</g>';
    }
    var w = mv.clientWidth || 800, px = vb[2] / w, list = (BYZ[S.z] || []).filter(famOk), focus = S.hov || S.b;
    list.forEach(function (b) {
      if (b[0] !== focus) return;
      var g = '', sl = spots(b), sr = (sl.length > 12 ? 3.6 : 5) * px;
      sl.forEach(function (p) { g += '<circle cx="' + f2(p[0]) + '" cy="' + f2(p[1] * AR) + '" r="' + f2(sr) + '" stroke-width="' + f2(1.4 * px) + '"/>'; });
      h += '<g class="rr-sp' + (gold(b) ? ' el' : '') + (focus !== lastFocus ? ' rr-fade' : '') + '">' + g + '</g>';
    });
    var R = (w < 600 ? 9 : 11) * px, g = '', lines = '', put = [], items = [], anc = {}, used = {};
    list.forEach(function (b) { var p = pinAt(b); anc[b[0]] = [p[0], p[1] * AR]; });
    var CR = 2.6 * R, near = function (a, c) { return (a[0] - c[0]) * (a[0] - c[0]) + (a[1] - c[1]) * (a[1] - c[1]) < CR * CR; };
    list.slice().sort(function (a, c) { return (c[0] === S.b) - (a[0] === S.b); }).forEach(function (b) {
      if (used[b[0]]) return; used[b[0]] = 1;
      var mem = [b];
      if (b[0] !== S.b && V.s < 8) list.forEach(function (o) { if (!used[o[0]] && o[0] !== S.b && near(anc[b[0]], anc[o[0]])) mem.push(o); });
      if (mem.length < 3) { items.push({ r: b, x: anc[b[0]][0], y: anc[b[0]][1] }); return; }
      var cx = 0, cy = 0; mem.forEach(function (o) { used[o[0]] = 1; cx += anc[o[0]][0]; cy += anc[o[0]][1]; });
      items.push({ m: mem, x: cx / mem.length, y: cy / mem.length });
    });
    var pw = function (it) { return it.m ? R * (1.25 + .5 * (String(it.m.length).length + 7) * .56 * .9) : R; };
    items.forEach(function (it) {
      var x = it.x, y = it.y, bst = [x, y], hw = pw(it);
      var free = function (q) { return put.every(function (o) { return Math.abs(o[0] - q[0]) >= o[2] + hw + .45 * R || Math.abs(o[1] - q[1]) >= 2.6 * R; }); };   // a clear gap (about 5 px), never touching
      if (!free(bst)) {
        search: for (var ring = 1; ring <= 4; ring++) for (var k = 0; k < 12; k++) {
          var an = k / 12 * 2 * Math.PI - Math.PI / 2, q = [x + Math.cos(an) * ring * 2 * R, y + Math.sin(an) * ring * 2 * R];
          if (free(q)) { bst = q; break search; }
        }
      }
      put.push([bst[0], bst[1], hw]); it.c = [x, y, bst[0], bst[1]];
    });
    var has = function (it, id) { return it.r ? it.r[0] === id : it.m.some(function (o) { return o[0] === id; }); };
    items.sort(function (a, c) { return has(a, focus) - has(c, focus); }).forEach(function (it) {
      var c = it.c, inF = focus && has(it, focus), dim = focus && !inF ? ' dim' : '', on = inF ? ' on' : '';
      if (c[0] !== c[2] || c[1] !== c[3]) lines += '<g class="rr-lead' + dim + '"><line x1="' + f2(c[0]) + '" y1="' + f2(c[1]) + '" x2="' + f2(c[2]) + '" y2="' + f2(c[3]) + '" stroke-width="' + f2(1.5 * px) + '"/><circle cx="' + f2(c[0]) + '" cy="' + f2(c[1]) + '" r="' + f2(2.5 * px) + '"/></g>';
      if (it.m) {
        var hw = pw(it), ids = it.m.map(function (o) { return o[0]; });
        g += '<g class="rr-cl' + dim + on + (it.m.every(high) ? ' lo' : '') + '" data-ids="' + ids.join(',') + '" transform="translate(' + f2(c[2]) + ' ' + f2(c[3]) + ')">' +
          '<rect x="' + f2(-hw) + '" y="' + f2(-R) + '" width="' + f2(2 * hw) + '" height="' + f2(2 * R) + '" rx="' + f2(R) + '" stroke-width="' + f2(2 * px) + '"/>' +
          '<text y="' + f2(R * .34) + '" font-size="' + f2(R * .9) + '">' + it.m.length + ' beasts</text></g>';
        return;
      }
      var b = it.r;
      g += '<g class="rr-pin' + (gold(b) ? ' el' : '') + (high(b) ? ' lo' : '') + dim + on + '" data-id="' + b[0] + '" transform="translate(' + f2(c[2]) + ' ' + f2(c[3]) + ')">' +
        '<circle r="' + f2(R) + '" stroke-width="' + f2(2 * px) + '"/>' + (b[8].length ? '<circle class="hp-pt" cx="' + f2(R * .72) + '" cy="' + f2(-R * .72) + '" r="' + f2(R * .36) + '" stroke-width="' + f2(1.2 * px) + '"/>' : '') +
        '<text y="' + f2(R * .36) + '" font-size="' + f2(R * (NUM[b[0]] > 9 ? .95 : 1.1)) + '">' + NUM[b[0]] + '</text></g>';
    });
    h += lines; lastFocus = focus;
    h += '<g class="rr-pins' + (fade > .3 ? ' rr-zin' : '') + '">' + g + '</g>';
    mv.innerHTML = '<svg viewBox="' + vb.map(f2).join(' ') + '" preserveAspectRatio="xMidYMid slice">' + h + '</svg>';
    root.querySelectorAll('.rr-zbtn button').forEach(function (bt) { bt.disabled = +bt.dataset.zoom > 0 ? V.s >= 8 : V.s <= 1; });
  }
  function zoom(f, fx, fy) {
    var vb = view(), s2 = cl(V.s * f, 1, 8); if (s2 === V.s) return;
    fx = fx == null ? .5 : fx; fy = fy == null ? .5 : fy;
    var ax = vb[0] + fx * vb[2], ay = vb[1] + fy * vb[3];
    V.s = s2; var W = 100 / s2, H = W * AR;
    V.cx = ax - (fx - .5) * W; V.cy = ay - (fy - .5) * H; draw();
  }
  function fit(b) {
    var sl = spots(b), x0 = 100, x1 = 0, y0 = 100, y1 = 0;
    sl.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1] * AR); y1 = Math.max(y1, p[1] * AR); });
    var s = Math.min(3, 100 / (x1 - x0 + 24), 100 * AR / (y1 - y0 + 16));
    V = { s: Math.max(1, s), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  function openCl(cg) {
    var ids = cg.dataset.ids.split(',').map(Number), pts = ids.map(function (id) { var p = pinAt(BEAST[id]); return [p[0], p[1] * AR]; }), d = 1e9;
    for (var a = 0; a < pts.length; a++) for (var c = a + 1; c < pts.length; c++) d = Math.min(d, Math.hypot(pts[a][0] - pts[c][0], pts[a][1] - pts[c][1]));
    var w = root.querySelector('.rr-mv').clientWidth || 800, Rm = (w < 600 ? 9 : 11) * 100 / w;
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var all = Math.min(100 / (x1 - x0 + 8 * Rm), 100 * AR / (y1 - y0 + 6 * Rm)), apart = d > 0 ? 2.6 * Rm / d * 1.15 : 8;
    V = { s: cl(Math.max(V.s * 1.4, Math.min(all, apart)), 1, 8), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; draw();
    var tp = root.querySelector('.rr-tip'); if (tp) tp.hidden = true;
  }
  function pick(id, fromMap) {
    S.b = S.b === id && !fromMap ? 0 : id;
    var b = BEAST[id];
    if (b && String(b[6]) !== S.z) { S.z = String(b[6]); V = { s: 1, cx: 50, cy: 50 * AR }; }
    if (b && S.q) S.q = '';
    if (b && S.fam && String(b[4]) !== S.fam) S.fam = '';
    if (b && S.b) fit(b);
    S.v = 'beasts'; render();
    var li = root.querySelector('.rr-r.on'); if (li) li.scrollIntoView({ block: 'nearest', behavior: fromMap ? 'smooth' : 'auto' });
  }
  function setFam(f) { S.fam = f; try { localStorage.setItem(LS, f); } catch (e) {} }

  // ---------------------------------------------------------------- input
  root.addEventListener('change', function (e) {
    if (e.target.matches('.rr-zsel select')) { S.z = e.target.value; S.b = 0; V = { s: 1, cx: 50, cy: 50 * AR }; render(); }
    if (e.target.matches('.hp-lv input')) { var v = Math.round(+e.target.value); S.l = v >= 1 && v <= 60 ? v : 0; S.sel = {}; render(); }
  });
  root.addEventListener('input', function (e) {
    if (!e.target.matches('.rr-q')) return;
    S.q = e.target.value; var pos = e.target.selectionStart; render();
    var inp = root.querySelector('.rr-q'); inp.focus(); inp.setSelectionRange(pos, pos);
  });
  root.addEventListener('click', function (e) {
    if (drag && drag.moved) return;
    var t = e.target.closest('[data-v],[data-fam],[data-zoom],[data-b],[data-more],.hp-rk,.rr-rb,.rr-pin,.rr-cl'); if (!t) return;
    if (t.dataset.more) { S.more[t.dataset.more] = 1; var y = scrollY; render(); scrollTo(0, y); return; }
    if (t.classList.contains('rr-cl')) { openCl(t); return; }
    if (t.dataset.b) { pick(+t.dataset.b); return; }
    if (t.dataset.fam != null || t.dataset.v) {
      if (t.dataset.fam != null) { setFam(t.dataset.fam); S.sel = {}; if (S.v === 'beasts' && !t.dataset.v) { S.b = 0; S.z = ''; } }
      if (t.dataset.v) { S.v = t.dataset.v; if (S.v === 'beasts' && t.closest('.hp-fh')) { S.z = ''; S.b = 0; } }
      V = S.v === 'beasts' && S.b && BEAST[S.b] ? V : { s: 1, cx: 50, cy: 50 * AR };
      render(); return;
    }
    if (t.classList.contains('hp-rk')) { var k = t.closest('.hp-ab').dataset.k; S.sel[k] = +t.dataset.i; render(); var nb = root.querySelector('.hp-ab[data-k="' + k + '"] .hp-rk[aria-pressed="true"]'); if (nb) nb.focus(); return; }
    if (t.dataset.zoom) { zoom(+t.dataset.zoom > 0 ? 1.6 : 1 / 1.6); return; }
    if (t.classList.contains('rr-pin')) { pick(+t.dataset.id, true); return; }
    pick(+t.closest('.rr-r').dataset.id);
  });
  root.addEventListener('mouseover', function (e) {
    if (S.v !== 'beasts') return;
    var r = e.target.closest('.rr-r'), id = r ? +r.dataset.id : 0;
    if (id && !(BYZ[S.z] || []).some(function (x) { return x[0] === id; })) id = 0;
    if (id !== S.hov) { S.hov = id; draw(); }
  });
  root.addEventListener('mouseleave', function () { if (S.hov) { S.hov = 0; draw(); } });
  root.addEventListener('wheel', function (e) {
    var m = e.target.closest('.rr-map'); if (!m) return;
    e.preventDefault(); var bx = m.getBoundingClientRect();
    zoom(e.deltaY < 0 ? 1.25 : 1 / 1.25, (e.clientX - bx.left) / bx.width, (e.clientY - bx.top) / bx.height);
  }, { passive: false });
  root.addEventListener('dblclick', function (e) {
    var m = e.target.closest('.rr-map'); if (!m) return; var bx = m.getBoundingClientRect();
    zoom(2, (e.clientX - bx.left) / bx.width, (e.clientY - bx.top) / bx.height);
  });
  var drag = null;
  root.addEventListener('pointerdown', function (e) {
    var m = e.target.closest('.rr-map'); if (!m || e.target.closest('button')) return;
    drag = { x: e.clientX, y: e.clientY, cx: V.cx, cy: V.cy, w: m.getBoundingClientRect().width, moved: false };
  });
  root.addEventListener('pointermove', function (e) {
    var m = e.target.closest('.rr-map');
    if (drag && (e.buttons & 1)) {
      var k = 100 / V.s / drag.w, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      if (drag.moved) { V.cx = drag.cx - dx * k; V.cy = drag.cy - dy * k; draw(); }
      return;
    }
    var c = e.target.closest('.rr-pin,.rr-cl'), tp = root.querySelector('.rr-tip'); if (!tp) return;
    if (!c || !m) { tp.hidden = true; return; }
    var bx = m.getBoundingClientRect();
    if (c.dataset.ids) {
      tp.innerHTML = '<b>' + c.dataset.ids.split(',').length + ' beasts close together</b><ul class="rr-tl">' + c.dataset.ids.split(',').map(function (id) { var b = BEAST[id];
        return '<li class="' + (gold(b) ? 'el' : '') + '"><i>' + NUM[b[0]] + '</i>' + esc(b[1]) + ' <small>' + lv(b).replace('Level ', '') + '</small></li>'; }).join('') + '</ul><small>Click to zoom in</small>';
    } else {
      var b = BEAST[c.dataset.id], f = FAM[b[4]];
      tp.innerHTML = '<b>' + esc(b[1]) + '</b><em>' + esc(f[1]) + ' · ' + lv(b) + (tag(b) ? ' · ' + tag(b) : '') + '</em>' +
        (b[8].length ? '<small>Teaches ' + b[8].map(function (t) { return esc(D.a[t[0]][0]) + (D.a[t[0]][4].length > 1 ? ' ' + (t[1] + 1) : ''); }).join(', ') + '</small>' : '') +
        (high(b) ? '<small>Above your level: tame it at ' + b[2] + '</small>' : '');
    }
    tp.hidden = false;
    var tw = tp.offsetWidth, th = tp.offsetHeight, mx = e.clientX - bx.left, my = e.clientY - bx.top;
    tp.style.left = (mx + 16 + tw > bx.width - 6 ? mx - 16 - tw : mx + 16) + 'px';
    tp.style.top = cl(my - th / 2, 6, bx.height - th - 6) + 'px';
  });
  addEventListener('pointerup', function () { setTimeout(function () { drag = null; }, 0); });
  root.addEventListener('keydown', function (e) {
    if (!e.target.closest('.rr-map')) return;
    var st = 8 / V.s, k = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (k) { V.cx += k[0]; V.cy += k[1]; draw(); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') zoom(1.6); else if (e.key === '-') zoom(1 / 1.6);
  });
  addEventListener('resize', function () { draw(); });
  // your level from your game file when it loads (the same file Rares reads), unless you typed one
  addEventListener('ws-files', function () { var w2 = window.WFCHAR ? WFCHAR.get() : {}; if (+w2.level && +w2.level !== ME) { ME = +w2.level; if (D && !S.l) render(); } });

  Promise.all([fetch('/hunter-pets/data/pets.json').then(function (r) { return r.json(); }), fetch(MP + 'mini.json').then(function (r) { return r.json(); })]).then(function (r) {
    D = r[0]; MINI = r[1];
    for (var k in MINI.t) MINI.t[k] = new Set(MINI.t[k]);
    D.f.forEach(function (f) { FAM[f[0]] = f; });
    if (S.fam && !FAM[S.fam]) S.fam = '';
    D.b.concat(D.d || []).forEach(function (b, i) {   // (D.d: inside dungeons, only named as teachers)
      b[6] = String(b[6]); b.dun = i >= D.b.length ? 1 : 0; if (!b.dun) { BEAST[b[0]] = b; (BYZ[b[6]] = BYZ[b[6]] || []).push(b); }
      b[8].forEach(function (t) { (TEACH[t[0] + ':' + t[1]] = TEACH[t[0] + ':' + t[1]] || []).push(b); });
    });
    for (var z in BYZ) BYZ[z].forEach(function (x, i) { NUM[x[0]] = i + 1; });
    var b0 = BEAST[S.b]; if (b0) { S.z = b0[6]; fit(b0); } else S.b = 0;
    render();
    var li = root.querySelector('.rr-r.on'), ul = li && li.parentNode;
    if (ul && ul.scrollHeight > ul.clientHeight) ul.scrollTop = li.offsetTop - ul.offsetTop - 8;
  }).catch(function () { root.innerHTML = '<p class="rr-meta">The hunter pets did not load. Try again in a moment.</p>'; });
})();
