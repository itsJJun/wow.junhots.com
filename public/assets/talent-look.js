// Talent planner extras (12 Dec, board after the wowf.io look check): each tree title gets its spec icon and a reset
// button, the prerequisite lines get arrowheads (gold once the talent above is full, like the line), a thin level bar
// shows the level the build needs with a segment per tree, builds can be saved by name in this browser, and the tooltip
// says what a click does. The planner keeps its state in the address (#class-ranks-level-perk[-o order]) and follows
// it on hashchange, so the tree reset and saved builds go through the address. Spec icons: Classic Era TalentTab.
(function () {
  'use strict';
  var trees = document.getElementById('trees'), top = document.getElementById('topSec');
  if (!trees || !top || typeof DATA === 'undefined') return;
  var Z = 'https://wow.zamimg.com/images/wow/icons/medium/', KEY = 'wf-talent-builds';
  var SPEC = { MAGE: { Arcane: 'spell_holy_magicalsentry', Fire: 'spell_fire_firebolt02', Frost: 'spell_frost_frostbolt02' },
    WARRIOR: { Arms: 'ability_rogue_eviscerate', Fury: 'ability_warrior_innerrage', Protection: 'inv_shield_06' },
    ROGUE: { Assassination: 'ability_rogue_eviscerate', Combat: 'ability_backstab', Subtlety: 'ability_stealth' },
    PRIEST: { Discipline: 'spell_holy_wordfortitude', Holy: 'spell_holy_guardianspirit', Shadow: 'spell_shadow_shadowwordpain' },
    SHAMAN: { Elemental: 'spell_nature_lightning', Enhancement: 'spell_nature_lightningshield', Restoration: 'spell_nature_magicimmunity' },
    DRUID: { Balance: 'spell_nature_starfall', 'Feral Combat': 'ability_racial_bearform', Restoration: 'spell_nature_healingtouch' },
    WARLOCK: { Affliction: 'spell_shadow_deathcoil', Demonology: 'spell_shadow_metamorphosis', Destruction: 'spell_shadow_rainoffire' },
    HUNTER: { 'Beast Mastery': 'ability_hunter_beasttaming', Marksmanship: 'ability_marksmanship', Survival: 'ability_hunter_swiftstrike' },
    PALADIN: { Holy: 'spell_holy_holybolt', Protection: 'spell_holy_devotionaura', Retribution: 'spell_holy_auraoflight' } };
  var OA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_';
  var RX = /^#([a-z]+)-([0-9.]+)(?:-(\d+))?(?:-(\d))?(?:-o([0-9a-zA-Z_]+))?$/;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var cur = function () { var c = document.querySelector('#classes .chip.on'); return c ? c.dataset.c : ''; };
  var touch = matchMedia('(hover: none)').matches;
  var klass = function (id) { return (DATA.classes || []).filter(function (c) { return c.id === id; })[0]; };
  var RESET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';

  // ---- one tree back to 0: its digits out of the address, and its points out of the click order
  function resetTree(ti) {
    var m = RX.exec(location.hash || ''), c = klass(cur()); if (!m || !c) return;
    var parts = m[2].split('.'); while (parts.length < c.tabs.length) parts.push('');
    parts[ti] = '';
    var code = parts.join('.').replace(/\.+$/, '') || '0';
    var from = 0; for (var i = 0; i < ti; i++) from += window.wsTalSlots(c.tabs[i]).length;
    var to = from + window.wsTalSlots(c.tabs[ti]).length;
    var o = (m[5] || '').split('').filter(function (ch) { var k = OA.indexOf(ch); return k < from || k >= to; }).join('');
    location.hash = '#' + m[1] + '-' + code + '-' + (m[3] || 60) + '-' + (m[4] || 0) + (o ? '-o' + o : '');
  }

  // ---- after each draw of the trees: spec icon + reset on the titles, arrowheads on the lines, the level bar
  function deco() {
    var c = klass(cur()); if (!c) return;
    trees.querySelectorAll('.tree').forEach(function (sec, ti) {
      var h = sec.querySelector('h3'), t = c.tabs[ti]; if (!h || !t || h.querySelector('.tl-si')) return;
      var name = h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild : null, pts = h.querySelector('span');
      var ic = SPEC[c.id] && SPEC[c.id][t.name];
      var b = document.createElement('b'); b.className = 'tl-nm'; b.textContent = t.name;
      if (name) h.replaceChild(b, name); else h.insertBefore(b, h.firstChild);
      if (ic) { var im = document.createElement('img'); im.className = 'tl-si'; im.alt = ''; im.src = Z + ic + '.jpg'; im.width = 26; im.height = 26; h.insertBefore(im, b); }
      var n = pts ? +pts.textContent || 0 : 0, bt = document.createElement('button');
      bt.type = 'button'; bt.className = 'tl-rs'; bt.innerHTML = RESET; bt.disabled = !n;
      bt.title = 'Take every point out of ' + t.name; bt.setAttribute('aria-label', 'Reset ' + t.name);
      bt.addEventListener('click', function (e) { e.stopPropagation(); resetTree(ti); });
      h.appendChild(bt);
      var svg = sec.querySelector('svg.arrows');
      if (svg && !svg.querySelector('marker')) {
        svg.insertAdjacentHTML('afterbegin', '<defs>' + ['', 'on'].map(function (k) {
          return '<marker id="tlA' + ti + k + '" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="2.6" markerHeight="2.6" orient="auto"><path class="tl-ah' + (k ? ' on' : '') + '" d="M0 0 L10 5 L0 10 z"/></marker>';
        }).join('') + '</defs>');
        svg.querySelectorAll(':scope > path').forEach(function (p) {   // stop the line short of the talent so the head shows
          var d = p.getAttribute('d'), m = /([VH])(-?[\d.]+)$/.exec(d);
          if (m) p.setAttribute('d', d.slice(0, m.index) + m[1] + (+m[2] - (m[1] === 'V' ? 6 : 4)));
          p.setAttribute('marker-end', 'url(#tlA' + ti + (p.classList.contains('on') ? 'on' : '') + ')');
        });
      }
    });
    bar();
  }

  // ---- the level bar: what level this build needs, a segment per tree, out of the points your level has
  // (it takes over the "N points left · a/b/c · ready at level X" line, and the click hint moves into the tooltip)
  var lvb = document.createElement('div'); lvb.className = 'tl-lv'; lvb.setAttribute('role', 'status');
  var bars = top.querySelectorAll(':scope > .bar'); (bars[1] || bars[0]).insertAdjacentElement('afterend', lvb);
  top.classList.add('tl-on');
  function bar() {
    var c = klass(cur()); if (!c) return;
    var L = +(document.getElementById('level') || {}).value || 60, P = +(document.getElementById('talented') || {}).value || 0;
    var pts = [].map.call(trees.querySelectorAll('.tree h3 > span'), function (s) { return +s.textContent || 0; });
    var spent = pts.reduce(function (a, b) { return a + b; }, 0), have = Math.max(0, Math.min(51, L - (10 - P) + 1));
    var need = spent ? Math.max(10 - P, spent + 9 - P) : 0, w = function (n) { return (have ? n / have * 100 : 0).toFixed(2) + '%'; };
    lvb.innerHTML = '<div class="tl-lvh"><span>' + (need ? 'Needs level <b>' + need + '</b>' : 'No points yet') + '</span><span>' + (have - spent) + ' of ' + have + ' points left at level ' + L + '</span></div>' +
      '<div class="tl-lvt">' + pts.map(function (n, i) { return n ? '<i class="t' + i + '" style="width:' + w(n) + '" title="' + esc(c.tabs[i].name) + ': ' + n + '"></i>' : ''; }).join('') + '</div>';
  }

  // ---- saved builds: a name and the address, kept in this browser
  var builds = []; try { builds = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { builds = []; }
  var keep = function () { try { localStorage.setItem(KEY, JSON.stringify(builds.slice(0, 24))); } catch (e) {} };
  var sv = document.createElement('div'); sv.className = 'tl-sv';
  top.appendChild(sv);
  var wide = matchMedia('(min-width: 1200px)');
  function saved() {
    var up = wide.matches && !builds.length, to = up ? bars[1] : top; sv.classList.toggle('up', up); if (sv.parentNode !== to) to.appendChild(sv);   // nothing saved yet: beside the level, so the trees stay high
    sv.innerHTML = '<form class="tl-svf"><input type="text" maxlength="40" placeholder="Name this build" aria-label="Name this build"><button type="submit" class="btn">Save build</button></form>' +
      (builds.length ? '<div class="tl-svl">' + builds.map(function (b, i) {
        var on = b.h === location.hash, k = klass(b.c);
        return '<span class="tl-sb' + (on ? ' on' : '') + '"><button type="button" class="tl-sbo" data-i="' + i + '" title="Open ' + esc(b.n) + (k ? ' (' + esc(k.name) + ')' : '') + '">' +
          '<img alt="" src="' + Z + 'classicon_' + esc(String(b.c).toLowerCase()) + '.jpg" width="18" height="18">' + esc(b.n) + '</button>' +
          '<button type="button" class="tl-sbx" data-x="' + i + '" aria-label="Forget ' + esc(b.n) + '" title="Forget this build">×</button></span>';
      }).join('') + '</div>' : '');
  }
  sv.addEventListener('submit', function (e) {
    e.preventDefault();
    var inp = sv.querySelector('input'), n = inp.value.trim(), c = cur(); if (!RX.test(location.hash || '')) return;
    if (!n) { var k = klass(c), pts = [].map.call(trees.querySelectorAll('.tree h3 > span'), function (s) { return s.textContent; }); n = (k ? k.name : c) + ' ' + pts.join('/'); }
    builds = builds.filter(function (b) { return b.n !== n; }); builds.unshift({ n: n, c: c, h: location.hash }); keep(); saved();
  });
  sv.addEventListener('click', function (e) {
    var o = e.target.closest('.tl-sbo'), x = e.target.closest('.tl-sbx');
    if (o) { var b = builds[+o.dataset.i]; if (b) location.hash = b.h; }
    if (x) { builds.splice(+x.dataset.x, 1); keep(); saved(); }
  });

  // ---- the tooltip: what a click does
  var tip = document.getElementById('tip');
  if (tip) new MutationObserver(function () {
    if (tip.hidden || tip.querySelector('.tl-hint') || !tip.firstChild) return;
    if (document.querySelector('.ord li:hover')) return;   // the build order list shows the same tip, but a click there adds nothing
    var full = /(\d+)\/(\d+)/.exec((tip.querySelector('.rk') || {}).textContent || ''), max = full && full[1] === full[2], none = full && full[1] === '0';
    var add = touch ? 'Tap: add a point' : 'Click: add a point', back = 'Right-click: take one back';
    var hint = touch ? (max ? '' : add) : max ? back : none ? add : add + ' · ' + back; if (!hint) return;
    tip.insertAdjacentHTML('beforeend', '<div class="tl-hint">' + hint + '</div>');
    var r = tip.getBoundingClientRect(); if (r.bottom > innerHeight - 8) tip.style.top = Math.max(8, innerHeight - 8 - r.height) + 'px';
  }).observe(tip, { childList: true });

  new MutationObserver(function () { deco(); saved(); }).observe(trees, { childList: true });
  addEventListener('hashchange', function () { setTimeout(saved, 0); });
  wide.addEventListener('change', saved);
  deco(); saved();
})();
