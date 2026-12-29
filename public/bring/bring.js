/* The hand-over between the site's two addresses (the move to wow.itsjjun.com): what you saved in this browser comes along.
   A browser keeps saved settings per address, so the new address can't read the old one's. This page passes them on:
     1. here, on the address you are going to:  /bring/?to=<page>    makes a one-time number and asks the other address
     2. the other address:                      /bring/?n=<number>   packs its saved settings into the part after the # and goes back
     3. here again:                             /bring/#ws1.<...>    checks the number, saves what isn't set here yet, opens the page
   The settings travel after the #, which a browser never sends to a server. Nothing is taken without the number this address made
   itself, so no link from elsewhere can put anything in your browser. It works the same way in both directions.
   Tested by the "bring" block in scripts/check-site.cjs. */
(function () {
  'use strict';
  var A = 'wow.junhots.com', B = 'wow.itsjjun.com', L = location, KEY = 'ws.bring';
  var other = L.hostname === A ? B : L.hostname === B ? A : '';
  var PART = 8e5;   // one trip's worth: Firefox stops at addresses over 1 MB, so a big save comes in parts
  // stays behind: the owner's mark, and what belongs to game files (their copies and the folder link can't change address)
  var SKIP = /^(wf-ah$|ws\.(files|dir|owner|fbseen|nudge|bring|moved)$|ws\.fed\.)/;
  var safe = function (p) { return /^\/(?![\/\\])/.test(p || '') && !/^\/bring(\/|$|\?|#)/.test(p) ? p : '/'; };
  var go = function (u) { L.replace(u); };
  var there = function (rest) { return L.protocol + '//' + other + (L.port ? ':' + L.port : '') + '/bring/' + rest; };
  var S = { get: function () { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set: function (o) { try { sessionStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } },
    del: function () { try { sessionStorage.removeItem(KEY); } catch (e) {} } };
  var link = function (to) { var a = document.getElementById('go'); if (a) a.href = to; };
  var sum = function (s) { var h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return s.length.toString(36) + '-' + h.toString(36); };

  var b64 = function (u) { var s = ''; for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var un64 = function (s) { return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); }); };
  var through = function (u, T) { return new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); };
  // g = packed small, p = plain (browsers from before 2023)
  var pack = function (t) { var u = new TextEncoder().encode(t); return window.CompressionStream ? through(u, new CompressionStream('gzip')).then(function (z) { return 'g' + b64(z); }) : Promise.resolve('p' + b64(u)); };
  var unpack = function (s) { var u = un64(s.slice(1)); return (s[0] === 'g' ? through(u, new DecompressionStream('gzip')) : Promise.resolve(u)).then(function (r) { return new TextDecoder().decode(r); }); };

  // 1. ask the other address
  function ask(to, all) {
    var n = [].map.call(crypto.getRandomValues(new Uint8Array(12)), function (x) { return (x + 256).toString(16).slice(1); }).join('');
    if (!other || !S.set({ n: n, to: to, all: all, id: '', got: [], tries: 0 })) return go(to);
    go(there('?n=' + n + '&p=0'));
  }
  // 2. answer with what is saved here
  function answer(n, p) {
    var d = {}, had = 0;
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (!SKIP.test(k)) d[k] = localStorage.getItem(k); }
      had = localStorage.getItem('ws.dir') || (localStorage.getItem('ws.files') || '{}') !== '{}' ? 1 : 0; } catch (e) {}
    var keys = Object.keys(d).sort(), o = {}; keys.forEach(function (k) { o[k] = d[k]; });
    pack(JSON.stringify({ d: o, had: had })).then(function (z) {
      var of = Math.ceil(z.length / PART); p = Math.min(p, of - 1);
      // done here once the last part leaves: from now on old links go straight to the same page over there
      if (p === of - 1) document.cookie = 'ws_moved=1; path=/; max-age=31536000; samesite=lax' + (L.protocol === 'https:' ? '; secure' : '');
      go(there('#ws1.' + [n, p, of, sum(z)].join('.') + '.' + z.slice(p * PART, (p + 1) * PART)));
    }).catch(function () { go(there('#ws1.' + n + '.0.0.0.')); });
  }
  // 3. take it in
  function take(h) {
    var m = /^#ws1\.([0-9a-f]+)\.(\d+)\.(\d+)\.([^.]*)\.(.*)$/.exec(h), s = S.get();
    if (!m || !s || s.n !== m[1]) { var home = s ? safe(s.to) : '/'; S.del(); return go(home); }
    var to = safe(s.to), p = +m[2], of = +m[3]; link(to);
    if (!of) { S.del(); return go(to); }
    if (s.id !== m[4]) { if (p) { if (++s.tries > 2) { S.del(); return go(to); } s.id = ''; s.got = []; S.set(s); return go(there('?n=' + s.n + '&p=0')); } s.id = m[4]; s.got = []; }   // (saved anew in another tab between two parts: from the start)
    s.got[p] = m[5];
    if (p + 1 < of) { if (S.set(s)) return go(there('?n=' + s.n + '&p=' + (p + 1))); S.del(); return go(to); }
    S.del();
    var z = s.got.join('');
    if (sum(z) !== m[4]) return go(to);
    return unpack(z).then(function (t) {
      var r = JSON.parse(t), d = r.d || {}, put = 0;
      Object.keys(d).sort(function (a, b) { return d[a].length - d[b].length; }).forEach(function (k) {   // (small ones first, should the space run out)
        if (SKIP.test(k)) return;
        try { if (s.all || localStorage.getItem(k) === null) { localStorage.setItem(k, d[k]); put++; } } catch (e) {}
      });
      try { localStorage.setItem('ws.moved', JSON.stringify({ at: Date.now(), n: put, all: s.all, files: r.had && !localStorage.getItem('ws.dir') ? 1 : 0 })); } catch (e) {}
    }).then(function () { go(to); }, function () { go(to); });
  }

  try {
    var q = /[?&]n=([0-9a-f]{8,64})&p=(\d+)$/.exec(L.search);
    if (/^#ws1\./.test(L.hash)) take(L.hash);
    else if (q && other) answer(q[1], +q[2]);
    else {   // everything after "?to=" is the page, its own ? and & included
      var t = /^\?to=(.*)$/.exec(L.search), all = 0;
      try { all = sessionStorage.getItem('ws.bringall') ? 1 : 0; sessionStorage.removeItem('ws.bringall'); } catch (e) {}   // (set by the button on the Set up page only, never by a link)
      var to = safe(t ? t[1] : all ? '/setup/' : '/') + L.hash; link(to); ask(to, all);
    }
  } catch (e) { go('/'); }
})();
