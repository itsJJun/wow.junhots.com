// Talent planner: "Classic changes" (Wowhead Forever's talent-changes tool, 12 Dec board sweep). One button marks each
// talent Forever changed (gold dot) or added (blue dot), adds Classic's text to the tooltip with the changed words marked,
// and lists under each tree the Classic talents Forever dropped. Data: scripts/talent_changes.py -> /data/talent-changes.json.
(function () {
  var trees = document.getElementById('trees'), tip = document.getElementById('tip'), btn = document.getElementById('chg');
  if (!trees || !tip || !btn || typeof DATA === 'undefined') return;
  var KEY = 'wf-tchg', J = null, on = false, byId = {}, root = document.documentElement;
  try { on = localStorage.getItem(KEY) === '1'; } catch (e) {}
  DATA.classes.forEach(function (c) { c.tabs.forEach(function (t, ti) { t.nodes.forEach(function (n) { byId[n.id] = { n: n, ti: ti, c: c }; }); }); });
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var marked = function (t) { return esc(t).replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>'); };
  var cls = function () { var b = document.querySelector('#classes .chip.on'); return b ? b.dataset.c : ''; };
  var ICON = function (ic) { return typeof ICONS !== 'undefined' && ICONS[ic] ? ICONS[ic] : 'https://wow.zamimg.com/images/wow/icons/medium/' + (ic || 'inv_misc_questionmark') + '.jpg'; };
  var LABEL = { c: 'Changed from Classic', r: 'Same as Classic', n: 'New in Forever' };

  function load() {
    if (J) return J;
    return (J = fetch('/data/talent-changes.json').then(function (r) { return r.json(); }).then(function (d) { J = d; paint(); return d; }).catch(function () { J = null; }));
  }
  function info(id) {   // [status, ...] for a node: 'c' changed, 'r' renamed or moved, 'n' new, null the same as Classic
    var x = byId[id]; if (!x || !J || !J.c) return null;
    return (J.c[x.c.id] || {})[x.n.n] || null;
  }

  // ---- the trees: a dot on each changed or new talent, the dropped Classic talents under each tree ----
  function paint() {
    root.classList.toggle('tc-on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    var sum = document.getElementById('tcSum');
    if (on && sum && !(J && J.c)) { sum.hidden = false; sum.innerHTML = '<span class="tc-src">Loading Classic changes…</span>'; }   // holds the line: no jump when it fills
    if (!on || !J || !J.c) { if (sum && !on) sum.hidden = true; return; }
    var c = cls(), n = (J.n || {})[c];
    if (sum && n) {
      sum.hidden = false;
      sum.innerHTML = '<span class="tc-k c"><i></i>' + n[1] + ' changed</span><span class="tc-k n"><i></i>' + n[2] + ' new</span>' +
        '<span class="tc-k g"><i></i>' + n[3] + ' gone</span><span class="tc-k s">' + n[0] + ' the same, no dot</span><span class="tc-src">vs Classic Era 1.15</span>';
    }
    // the dot sits beside the talent in its grid cell, not inside it: a locked talent is greyed out, its dot keeps its colour
    trees.querySelectorAll('.t[data-n]').forEach(function (el) {
      var r = info(+el.dataset.n), st = r ? (r[0] === 'r' ? '' : r[0]) : '';
      el.classList.toggle('tc-c', st === 'c'); el.classList.toggle('tc-n', st === 'n');
      if (st && !el.parentNode.querySelector('.tc-d[data-n="' + el.dataset.n + '"]'))
        el.insertAdjacentHTML('afterend', '<i class="tc-d ' + st + '" data-n="' + el.dataset.n + '" style="grid-row:' + el.style.gridRow + ';grid-column:' + el.style.gridColumn + '" aria-hidden="true"></i>');
      if (st) el.setAttribute('aria-label', el.getAttribute('aria-label').replace(/ · .*$/, '') + ' · ' + LABEL[st]);
    });
    var gone = (J.g || {})[c] || [], C = DATA.classes.filter(function (x) { return x.id === c; })[0];
    trees.querySelectorAll('.tree').forEach(function (sec, ti) {
      if (!C || sec.querySelector('.tc-gone')) return;
      var tab = C.tabs[ti] && C.tabs[ti].name, g = gone.filter(function (x) { return x[0] === tab; });
      var k = { c: 0, n: 0 }; (C.tabs[ti] ? C.tabs[ti].nodes : []).forEach(function (n) { var r = info(n.id); if (r && k[r[0]] !== undefined) k[r[0]]++; });
      var h = sec.querySelector('h3'), hp = h && h.querySelector('span');   // this tree's count by its name, beside the points
      if (h && hp) hp.insertAdjacentHTML('beforebegin', '<em class="tc-h">' + [k.c ? '<i class="c"></i>' + k.c + ' changed' : '', k.n ? '<i class="n"></i>' + k.n + ' new' : ''].filter(Boolean).join('') + '</em>');
      sec.insertAdjacentHTML('beforeend', '<div class="tc-gone"><b>Gone from Classic</b>' + (g.length ? g.map(function (x, i) {
        return '<span class="tc-g" tabindex="0" data-g="' + gone.indexOf(x) + '"><img src="' + esc(ICON(x[4])) + '" alt="" width="18" height="18" loading="lazy" onerror="this.style.visibility=\'hidden\'">' + esc(x[1]) + '</span>';
      }).join('') : '<span class="tc-none">nothing</span>') + '</div>');
    });
  }

  // ---- the tooltip: what Classic had, with the changed words marked in both texts ----
  function place() {
    var top = parseFloat(tip.style.top) || 8, th = tip.offsetHeight;
    tip.style.top = Math.max(8, Math.min(innerHeight - th - 8, top)) + 'px';
  }
  function more() {
    if (!on || !J || !J.c || tip.hidden || tip.querySelector('.tc-x')) return;
    var b = tip.querySelector('b'); if (!b) return;
    var c = cls(), name = b.textContent, x = null;
    for (var id in byId) if (byId[id].c.id === c && byId[id].n.n === name) { x = byId[id]; break; }
    if (!x) return;
    var r = (J.c[c] || {})[name], rk = /^(\d+)\//.exec((tip.querySelector('.rk') || {}).textContent || ''), at = Math.max(0, (rk ? +rk[1] : 0) - 1);
    var html;
    if (!r) html = '<div class="tc-x"><span class="tc-tag s">Same as Classic</span></div>';
    else if (r[0] === 'n') html = '<div class="tc-x"><span class="tc-tag n">New in Forever</span><span class="tc-why">Classic had no talent like it.</span></div>';
    else {
      var pairs = r[4] || [], one = pairs.length === 1 && r[2] !== x.n.max, p = one ? pairs[0] : pairs[Math.min(at, pairs.length - 1)];
      var tags = '<span class="tc-tag ' + (r[0] === 'c' ? 'c' : 's') + '">' + (r[0] === 'c' ? 'Changed' : 'Same as Classic') + '</span>' +
        (r[1] ? '<span class="tc-tag w">Was ' + esc(r[1]) + '</span>' : '') + (r[3] ? '<span class="tc-tag w">Was in ' + esc(r[3]) + '</span>' : '');
      var full = !one || at === x.n.max - 1 && rk && +rk[1] === x.n.max, f = tip.querySelector('p');
      if (p && full && f) f.innerHTML = marked(p[1]);
      // a different rank count: Classic's full rank, and what Forever's full rank changed (unless that rank is the one shown)
      var segs = []; if (p) String(p[1]).replace(/\u0001([^\u0002]*)\u0002/g, function (m, w) { segs.push(w.replace(/[.,]$/, '')); });
      var now = one && !full ? '<div class="tc-now">At ' + x.n.max + '/' + x.n.max + ' in Forever: ' + (segs.length ? segs.map(function (w) { return '<mark>' + esc(w) + '</mark>'; }).join(' · ') : 'the same as Classic') + '</div>' : '';
      html = '<div class="tc-x">' + tags + (p && r[0] === 'c' ? '<div class="tc-cl"><b>In Classic' + (one ? ' · ' + r[2] + (r[2] === 1 ? ' rank' : ' ranks') : '') + '</b><p>' + marked(p[0]) + '</p>' + now + '</div>' : '') + '</div>';
    }
    tip.insertAdjacentHTML('beforeend', html);
    place();
  }
  function goneTip(el) {
    var x = ((J && J.g) || {})[cls()], g = x && x[+el.dataset.g]; if (!g) return;
    tip.innerHTML = '<b>' + esc(g[1]) + '</b> <span class="rk">' + g[2] + (g[2] === 1 ? ' rank' : ' ranks') + ' in Classic</span><div class="tc-x"><span class="tc-tag g">Gone in Forever</span></div><p>' + esc(g[3]) + '</p>';
    tip.hidden = false;
    var b = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, b.left)) + 'px';
    tip.style.top = (b.bottom + 6 + th > innerHeight - 8 ? Math.max(8, b.top - th - 6) : b.bottom + 6) + 'px';
  }

  btn.addEventListener('click', function () {
    on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
    if (on) { trees.querySelectorAll('.tc-gone').forEach(function (g) { g.remove(); }); }
    var p = load(); if (p && p.then) p.then(paint); else paint();
  });
  document.addEventListener('mouseover', function (e) { var g = e.target.closest && e.target.closest('.tc-g'); if (g) goneTip(g); });
  document.addEventListener('focusin', function (e) { var g = e.target.closest && e.target.closest('.tc-g'); if (g) goneTip(g); });
  new MutationObserver(paint).observe(trees, { childList: true });
  new MutationObserver(more).observe(tip, { childList: true });
  if (on) load(); else paint();
})();
