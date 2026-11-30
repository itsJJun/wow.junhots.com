/* wow.junhots.com level route: what the Junhots Guide addon saved in game (JunhotsGuide.lua, one per character).
   One line under the route: the stop the guide is at, a "show it" link when the guide follows another route,
   and a download link when the addon's copy of the route is older than the site's (/downloads/JunhotsGuide.json).
   site.js adds #guideFile + #gStat to the page and hands the file over like every other game file. */
(function () {
  'use strict';
  var input = document.getElementById('guideFile'), out = document.getElementById('gStat');
  if (!input || !out) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var info = fetch('/downloads/JunhotsGuide.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  var NAMES = { NightElf: 'Night Elf', SkyborneA: 'Skyborne', SkyborneH: 'Skyborne' };
  var newer = function (a, b) {   // version a newer than b ("0.1.10" > "0.1.9")
    a = String(a || '0').split('.').map(Number); b = String(b || '0').split('.').map(Number);
    for (var i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
    return false;
  };

  // the flat ["site"] = { ["key"] = value, } table inside JunhotsGuideCharDB
  function parse(text) {
    var m = /JunhotsGuideCharDB\s*=\s*\{/.exec(text); if (!m) return null;
    var s = text.indexOf('["site"] = {', m.index); if (s < 0) return null;
    var e = text.indexOf('}', s), o = {}, re = /\["(\w+)"\]\s*=\s*("(?:[^"\\]|\\.)*"|-?[\d.]+|true|false)/g, x;
    var body = text.slice(s + 12, e);
    while ((x = re.exec(body))) o[x[1]] = x[2][0] === '"' ? x[2].slice(1, -1).replace(/\\(.)/g, '$1') : x[2] === 'true' ? true : x[2] === 'false' ? false : +x[2];
    return o.route ? o : null;
  }

  function show(g, j) {
    if (!g) { out.hidden = true; return; }
    var p = String(g.route).split('-'), race = p[1], cls = p[2];
    var when = g.t ? new Date(g.t * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    // (the stop's name, not its number: the addon numbers stops per part, the page its own way)
    var h = 'Guide in game: <b>' + esc(g.title || ('line ' + g.here)) + '</b>' + (g.zone ? ', ' + esc(g.zone) : '') +
      (when ? ' <span class="muted">(' + esc(when) + ')</span>' : '');
    var other = $('race') && $('cls') && race && cls && ($('race').value !== race || $('cls').value !== cls);
    if (other) h += ' · follows <b>' + esc((NAMES[race] || race) + ' ' + cls) + '</b> · <a href="#" data-g-show>show it</a>';
    var old = j && ((j.routes && j.routes[g.route] && j.routes[g.route] !== g.routeV) || newer(j.addon, g.addon));
    if (old) h += ' · <span style="color:var(--warn)">older route than this page</span> <a href="/downloads/JunhotsGuide.zip" download>get the new addon</a>';
    out.innerHTML = h; out.hidden = false;
    var a = out.querySelector('[data-g-show]');
    if (a) a.onclick = function (e) {
      e.preventDefault();
      var r = $('race'), c = $('cls');
      r.value = race; if (r.onchange) r.onchange.call(r);
      c.value = cls; if (c.onchange) c.onchange.call(c);
      show(g, j);
    };
  }

  var last = null;
  function take(file) {
    if (!file) return;
    file.text().then(function (t) {
      last = parse(t);
      return info.then(function (j) { show(last, j); });
    }).catch(function () { out.hidden = true; });
  }
  input.addEventListener('change', function () { take(input.files && input.files[0]); });
  if (input.files && input.files[0]) take(input.files[0]);   // handed over before this file loaded
  // the route picked on the page changed: the "follows another route" part may change too
  document.addEventListener('change', function (e) { if (last && e.target && (e.target.id === 'race' || e.target.id === 'cls')) info.then(function (j) { show(last, j); }); });
})();
