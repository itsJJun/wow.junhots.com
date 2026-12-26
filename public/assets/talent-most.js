// Talent planner: "What other Warlocks play" (Jun's yes 26 Dec; design-lead/most-played/SPEC.md). Counted once a week from Blizzard's character pages
// (scripts/worn_enchants.py most(), numbers only): /api/worn/most, and without it the count that came with the page, /talent-planner/data/most.json.
// {at, c: {warlock: {t: [talent names], r: {"60" or "20-29": {n: players, k: [per tree], s: {"35/11/5": n}, p: [name, [n with 1 point, 2, ...], ...],
// b: [p of the players of each tree], x: [[n, [name, points, ...]]]}}}}}. "Most take", never "best": our class guides stay the advice.
(function () {
  'use strict';
  const box = document.getElementById('most'), trees = document.getElementById('trees'), tip = document.getElementById('tip'), top = document.getElementById('topSec');
  if (!box || !trees || !window.wsTal) return;
  const FEW = 50, SHOW = 10, sum = a => a.reduce((x, y) => x + y, 0), at = a => a.indexOf(Math.max(...a)), nf = n => n.toLocaleString('en-US');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const many = c => c.name + 's', perTree = (c, R) => c.tabs.map(t => sum(t.nodes.map(n => R[n.id] || 0)));
  let J = null;

  // the players of this very level, else of its band; nobody to show under 50
  function group(c, l) {
    const K = J && J.c[c.id.toLowerCase()]; if (!K) return null;
    if (!K.no) { K.no = {}; K.t.forEach((n, i) => { K.no[n] = i; }); }
    if (K.r[l] && K.r[l].n >= FEW) return { K, r: K.r[l], who: 'at level ' + l };
    const b = Object.keys(K.r).find(k => { const m = /^(\d+)-(\d+)$/.exec(k); return m && +m[1] <= l && l <= +m[2] && K.r[k].n >= FEW; });
    return b ? { K, r: K.r[b], who: 'from level ' + b.replace('-', ' to ') } : null;
  }
  // how many have at least k points in a talent
  function counts(K, list) { const o = {}; for (let i = 0; i < list.length; i += 2) o[list[i]] = list[i + 1]; return (n, k) => sum((o[K.no[n.n]] || []).slice((k || 1) - 1)); }

  // ---- the build a tree's button opens: one that 3 or more play exactly, else put together point by point by the trees' own rules
  function whole(c, g, ti, total) {
    const id = {}; c.tabs.forEach(t => t.nodes.forEach(n => { id[n.n] = n; }));
    let best = null;
    g.r.x.forEach(([n, l]) => {
      if (n < 3 || best && n <= best.n) return;
      const R = {}; for (let i = 0; i < l.length; i += 2) { const x = id[g.K.t[l[i]]]; if (!x || l[i + 1] > x.max) return; R[x.id] = l[i + 1]; }
      const p = perTree(c, R); if (sum(p) === total && at(p) === ti) best = { n, R };
    });
    return best;
  }
  function put(c, num, total, cap) {   // the talent most of them have comes next, with as many points as most of them put in: one half-filled talent at the end, not five
    const R = {}, by = {}; c.tabs.forEach(t => t.nodes.forEach(n => { by[n.id] = n; }));
    const above = (ti, row) => sum(c.tabs[ti].nodes.map(n => n.r < row ? R[n.id] || 0 : 0));
    const usual = n => { let b = 1, m = 0; for (let k = 1; k <= n.max; k++) { const x = num(n, k) - num(n, k + 1); if (x >= m) { m = x; b = k; } } return b; };
    let on = null, goal = 0, ot = 0;
    for (let i = 0; i < total; i++) {
      if (on && R[on.id] < goal && !(cap && above(ot, 99) >= cap[ot])) { R[on.id]++; continue; }
      let best = null, most = 0; on = null;
      c.tabs.forEach((t, ti) => { if (cap && above(ti, 99) >= cap[ti]) return; t.nodes.forEach(n => {
        const r = R[n.id] || 0; if (r >= n.max || above(ti, n.r) < n.need || !n.pre.every(p => !by[p] || (R[p] || 0) >= by[p].max)) return;
        const s = num(n, r + 1); if (s > most) { most = s; best = n; ot = ti; } }); });
      if (!best) break; if (!R[best.id]) { on = best; goal = usual(best); } R[best.id] = (R[best.id] || 0) + 1;
    }
    return R;
  }
  const memo = new Map();
  function build(c, g, ti, total) {   // {R: points, n: how many play exactly this, 0 = put together}
    const key = [c.id, g.who, ti, total].join(); if (memo.has(key)) return memo.get(key);
    let b = whole(c, g, ti, total);
    if (!b) {
      const num = counts(g.K, g.r.b[ti]); let cap = null, most = 2, R = null;
      Object.entries(g.r.s).forEach(([k, n]) => { const a = k.split('/').map(Number); if (sum(a) === total && at(a) === ti && n > most) { most = n; cap = a; } });
      if (cap) { R = put(c, num, total, cap); if (sum(perTree(c, R)) !== total) R = null; }
      if (!R) { R = put(c, num, total); const p = perTree(c, R); if (p.includes(1)) R = put(c, num, total, p.map(x => x === 1 ? 0 : 99)); }   // one stray point in another tree: none there
      const p = perTree(c, R); if (at(p) !== ti || p.filter(x => x === p[ti]).length > 1) R = put(c, num, total, p.map((x, i) => i === ti ? 99 : 0));   // the tree you click holds the most
      b = { R, n: 0 };
    }
    memo.set(key, b); return b;
  }
  const hash = (c, R, l, tal) => '#' + c.id.toLowerCase() + '-' + (c.tabs.map(t => window.wsTalSlots(t).map(n => n && R[n.id] || 0).join('').replace(/0+$/, '')).join('.').replace(/\.+$/, '') || '0') + '-' + l + '-' + tal;
  function percent(a) {   // whole numbers that make 100 together
    const f = a.map(x => x / sum(a) * 100), o = f.map(Math.floor); let left = 100 - sum(o);
    f.map((x, i) => [x - o[i], i]).sort((x, y) => y[0] - x[0]).forEach(x => { if (left-- > 0) o[x[1]]++; }); return o;
  }

  function draw() {
    trees.querySelectorAll('.mpk').forEach(e => e.remove()); if (!J) return;
    const { c, level, tal, total, R } = window.wsTal(), g = group(c, level); box.hidden = !g; if (!g) return;
    const k = g.r.k, my = perTree(c, R), spent = sum(my), mine = spent ? at(my) : -1, pc = percent(k); let line = '';
    if (mine >= 0 && k[mine] >= SHOW) {
      const b = build(c, g, mine, total), name = c.tabs[mine].name + ' ' + many(c), all = c.tabs.flatMap(t => t.nodes);
      const play = 'the build ' + b.n + ' of ' + k[mine] + ' ' + name + ' play';
      if (all.every(n => (b.R[n.id] || 0) === (R[n.id] || 0))) line = b.n ? b.n + ' of ' + k[mine] + ' ' + name + ' play exactly this build.' : 'This is what most ' + name + ' take, talent by talent.';
      else if (spent >= total) {   // marks only when every point is spent, and against the very build the button opens
        const num = counts(g.K, g.r.b[mine]); let up = 0, down = 0;
        all.forEach(n => {
          const have = R[n.id] > 0, they = b.R[n.id] > 0, u = they && !have && (b.n || num(n) >= k[mine] / 2), d = have && !they; if (!u && !d) return;
          const el = trees.querySelector('.t[data-n="' + n.id + '"]'); if (!el) return;
          if (u) up++; else down++;
          el.insertAdjacentHTML('afterend', '<i class="mpk ' + (u ? 'u' : 'd') + '" style="grid-row:' + n.r + ';grid-column:' + n.c + '"></i>');
        });
        line = up || down ? 'Compared with ' + (b.n ? play : 'most ' + name) + ':' + (up ? ' <span><i class="mpk u"></i>' + up + (up === 1 ? ' talent' : ' talents') + ' they take and you don\'t</span>' : '') +
          (down ? ' <span><i class="mpk d"></i>' + down + ' you take and they don\'t</span>' : '') : 'The same talents as ' + (b.n ? play : 'most ' + name + ' take') + ', with other points.';
      }
    }
    const day = new Date(J.at + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const f = document.activeElement, was = box.contains(f) ? f.dataset.i : null;
    box.innerHTML = '<div class="mp-h"><h2>What other ' + esc(many(c)) + ' play</h2><span>' + nf(sum(k)) + ' ' + esc(many(c)) + ' ' + g.who + ', counted ' + day + '</span></div><div class="mp-g">' + c.tabs.map((t, i) => {
      const ok = k[i] >= SHOW, b = ok && build(c, g, i, total);
      return '<button type="button" class="mp-c' + (i === mine ? ' on' : '') + '" data-i="' + i + '"' + (ok ? ' data-h="' + hash(c, b.R, level, tal) + '"' : ' disabled') + '><b>' + pc[i] + '%</b><span class="mp-n">' + esc(t.name) + '</span><span class="mp-o">' +
        (ok ? '<i>Open </i><u>' + perTree(c, b.R).join('/') + '</u>' : 'too few<i> to show</i>') + '</span><i class="mp-b"><i style="width:' + pc[i] + '%"></i></i></button>'; }).join('') + '</div><p class="mp-d">' + line + '</p>';
    if (was != null) { const e = box.querySelector('[data-i="' + was + '"]'); if (e) e.focus({ preventScroll: true }); }
  }
  box.addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (b) location.hash = b.dataset.h; });
  new MutationObserver(l => { if (l.some(m => [...m.addedNodes].some(n => n.classList && n.classList.contains('tree')))) draw(); }).observe(trees, { childList: true });

  // ---- pointing at a talent: how many take it, of the players of the tree with most of your points, else of all
  if (tip) new MutationObserver(() => {
    if (tip.hidden || !tip.firstChild || tip.querySelector('.mp-t')) return;
    const { c, level, R } = window.wsTal(), g = group(c, level), n = c.tabs.flatMap(t => t.nodes).find(n => String(n.id) === tip.dataset.n); if (!g || !n) return;
    const my = perTree(c, R), i = sum(my) ? at(my) : -1, own = i >= 0 && g.r.k[i] >= SHOW, num = counts(g.K, own ? g.r.b[i] : g.r.p), of = own ? g.r.k[i] : g.r.n, a = num(n);
    const who = (own ? c.tabs[i].name + ' ' : '') + many(c), rk = Array.from({ length: n.max }, (_, k) => num(n, k + 1) - num(n, k + 2)), top = at(rk) + 1;
    const d = document.createElement('div'); d.className = 'mp-t';
    d.textContent = a ? (of < 100 ? a + ' of ' + of : (Math.round(a / of * 100) || 'Under 1') + '% of') + ' ' + who + ' take it' + (n.max > 1 ? ', most with ' + (top === n.max ? (top === 2 ? 'both' : 'all ' + top) + ' points' : top + (top === 1 ? ' point' : ' points')) : '') : 'None of the ' + nf(of) + ' ' + who + ' takes it';
    const h = tip.querySelector('.tl-hint'); if (h) h.before(d); else tip.append(d);
    const r = tip.getBoundingClientRect(); if (r.bottom > innerHeight - 8) tip.style.top = Math.max(8, innerHeight - 8 - r.height) + 'px';
  }).observe(tip, { childList: true });

  const good = j => { if (!j || !j.c || !j.c.warlock) throw 0; return j; };
  fetch('/api/worn/most').then(r => r.json()).then(good).catch(() => fetch('/talent-planner/data/most.json').then(r => r.json()).then(good)).then(j => { J = j; draw(); }).catch(() => { box.hidden = true; });
})();
