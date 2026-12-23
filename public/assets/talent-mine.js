// Talent planner: "Your build" opens the talents your game file saved (idea 38, 5 Dec). jj Snapshot 1.15+ saves each
// talent's rank: by its spell id on WoW Forever (/data/talent-spells.json turns ids into the planner's names), by name
// on older clients. Older files only have points per tree: the button says what to update instead.
(function () {
  var btn = document.getElementById('mine'), msg = document.getElementById('msg');
  if (!btn || typeof DATA === 'undefined') return;
  var NAMES = null, mine = null;
  function names() { return NAMES || (NAMES = fetch('/data/talent-spells.json').then(function (r) { return r.json(); }).catch(function () { return {}; })); }
  function build(db, N) {
    var cls = String(db['class'] || '').toUpperCase(), c = (DATA.classes || []).filter(function (x) { return x.id === cls; })[0], tal = db.talents;
    if (!c || !tal || typeof tal !== 'object') return null;
    var saved = Object.keys(tal).map(function (k) { return tal[k]; }).filter(function (t) { return t && typeof t === 'object'; });
    if (!saved.some(function (t) { return t.t && Object.keys(t.t).length; })) return { old: true };
    var total = 0;
    var tabs = c.tabs.map(function (t, ti) {
      var s = saved.filter(function (x) { return x.name === t.name; })[0] || saved[ti] || {}, by = {};
      Object.keys(s.t || {}).forEach(function (k) { var nm = /^\d+$/.test(k) ? N[k] : k; if (nm) by[nm] = +s.t[k] || 0; });
      return window.wsTalSlots(t).map(function (n) { if (!n) return 0; var r = Math.min(n.max, by[n.n] || 0); total += r; return r; }).join('');
    });
    var level = Math.max(10, Math.min(60, +db.level || 60)), talented = Math.max(0, Math.min(5, total - (level - 9)));
    return { hash: '#' + cls.toLowerCase() + '-' + tabs.join('.') + '-' + level + '-' + talented, level: level, total: total, name: c.name };
  }
  function read() {
    if (!window.wsFiles || !window.wsSnapDB) return;
    wsFiles.get('snap').then(function (rec) {
      var db = rec && rec.data ? wsSnapDB(new TextDecoder('utf-8').decode(rec.data)) : null;
      if (!db || !db.talents) { mine = null; show(); return; }
      return names().then(function (N) { mine = build(db, N); show(); });
    }).catch(function () {});
  }
  function show() {
    btn.hidden = !mine;
    if (!mine) return;
    btn.classList.toggle('dim', !!mine.old);
    btn.title = mine.old ? 'Your game file has points per tree, not each talent. Get jj Snapshot 1.15 or newer, /reload in game, then load your files again.'
      : 'Open the ' + mine.total + ' talent points your game file saved (' + mine.name + ', level ' + mine.level + ')';
  }
  btn.addEventListener('click', function () {
    if (!mine) return;
    if (mine.old) { if (msg) msg.textContent = 'Needs jj Snapshot 1.15 or newer: /reload in game, then load your files again.'; return; }
    location.hash = mine.hash;   // the planner opens any build in the address, dropping what its trees don't allow
    setTimeout(function () {   // after the planner's own hashchange: say if any saved point didn't fit its trees
      var m = /·\s*([\d\/]+)/.exec((document.getElementById('left') || {}).textContent || ''), shown = m ? m[1].split('/').reduce(function (a, b) { return a + (+b || 0); }, 0) : mine.total;
      if (msg) msg.textContent = shown < mine.total ? 'Your build: ' + shown + ' of your ' + mine.total + ' points fit these trees. Use Report a problem so we can fix the planner.'
        : 'Your build: ' + mine.total + ' points, level ' + mine.level + '.';
    }, 120);
  });
  read(); addEventListener('ws-files', read);
})();
