/* wow.junhots.com: "Game files" menu shared by every page.
   A WoW file loaded once (from this menu or from a tool's own Load button) is kept in this browser (IndexedDB)
   and handed to every tool page that reads it when you open that page (see "always" below).
   Nothing is uploaded: files never leave the visitor's browser. */
(function () {
  'use strict';
  // Run once per page, even if a page lists this file twice. Two copies each answered the "Load game files" button:
  // one opened the menu, the other shut it again, so files loaded once and then never until a refresh (Level route, 4 Dec).
  if (window.__wsSiteJs) return;
  window.__wsSiteJs = 1;
  // The Top button comes when you scroll back up and goes while you read down a list: it stood on the prices and XP at the right of the
  // last rows (22 Dec, board)
  (function () {
    var last = 0, up = false, wait = false, root = document.documentElement;
    addEventListener('scroll', function () {
      if (wait) return; wait = true;
      requestAnimationFrame(function () {
        wait = false; var y = root.scrollTop;
        if (y > last + 8) { up = false; last = y; } else if (y < last - 24) { up = true; last = y; } else if (up ? y < last : y > last) last = y;
        root.classList.toggle('ws-gotop', up);
      });
    }, { passive: true });
  })();
  // Levels in the game's colours for you (16 Dec, Jun: "hard to tell apart at a glance"). The game's own rule for quests
  // and monsters alike: red 5+ above you, orange 3-4 above, yellow within 2, green down to its grey level, grey below that.
  // me(): your level from My character (a loaded game file sets it). col() is '' without a level, so pages stay neutral.
  window.WSLV = {
    me: function () { try { return Math.round(+(JSON.parse(localStorage.getItem('wf-char') || '{}') || {}).level || 0); } catch (e) { return 0; } },
    grey: function (p) { return p <= 5 ? 0 : p <= 39 ? p - 5 - Math.floor(p / 10) : p <= 59 ? p - 1 - Math.floor(p / 5) : p - 9; },
    col: function (lv, me) {
      me = me == null ? WSLV.me() : me; lv = +lv; if (!me || !lv) return '';
      var d = lv - me; return d >= 5 ? 'red' : d >= 3 ? 'ora' : d >= -2 ? 'yel' : lv > WSLV.grey(me) ? 'grn' : 'gry';
    },
    name: { red: 'red: far above you', ora: 'orange: above you', yel: 'yellow: about your level', grn: 'green: easy', gry: 'gray: little or no XP' },
    // a level as a coloured span with a short why on hover; plain text when the site doesn't know your level
    span: function (lv, text, me) {
      me = me == null ? WSLV.me() : me; var c = WSLV.col(lv, me);
      return c ? '<span class="qc-' + c + '" title="Level ' + lv + ', ' + WSLV.name[c] + ' (you are ' + me + ')">' + text + '</span>' : String(text);
    }
  };
  // page jumps (site speed, 6 Dec): a tool page keeps part of itself out of view (class ws-wait) until its first draw; if that draw
  // never comes (its data failed to load), show the page anyway after 15 s
  // (a page that waits for today's prices, ws-wait-ah, goes on waiting for those: see "Today's prices" below)
  var unwait = function (sel) { document.querySelectorAll(sel).forEach(function (e) { e.classList.remove('ws-wait'); }); };
  setTimeout(function () { unwait('.ws-wait:not(.ws-wait-ah)'); }, 15000);
  var KINDS = [
    // always: hand it over on every visit (the tools keep prices and bags only until the page closes);
    // GearSnapshot only once per new file, since Gear upgrades saves your gear and you may have edited it since
    { key: 'ah', label: 'AH prices', say: 'auction prices', file: 'Auctionator.lua', match: /auctionator|(gear|jj) snapshot scan/i, pre: 'full scan at the auction house (jj Snapshot or Auctionator), then /reload', always: true,
      targets: [['#file', '#msg']] },
    { key: 'snap', label: 'Your character', say: 'character', file: 'GearSnapshot.lua', match: /gearsnapshot/i, pre: 'open your profession windows and bank, then /reload',
      targets: [['#gearfile', '#gearmsg'], ['#knownFile', '.kn-msg'], ['#snapFile', '#msg'], ['#bagFile', '#haveInfo']],
      // pages that don't keep it themselves (Level 1-60 route, Craft finder) get it on every visit, like the other files
      alwaysOn: ['#snapFile', '#bagFile'] },
    { key: 'tsm', label: 'Bags (TSM, backup)', say: 'bags', backup: true, file: 'TradeSkillMaster.lua', match: /tradeskillmaster/i, pre: 'open your bank, then /reload', always: true,
      targets: [['#bagFile', '#haveInfo']] },
    // Level 1-60 route: quests done (Questie, account-wide) and known flights (Shortest Path Forever, per character)
    { key: 'quests', label: 'Quests done (Questie, backup)', say: 'finished quests', backup: true, file: 'Questie.lua', match: /^questie\.lua/i, pre: '/reload', always: true, noCopy: true,
      targets: [['#questieFile', '#msg']] },
    { key: 'flights', label: 'Flights (Shortest Path, backup)', say: 'flight paths', backup: true, file: 'ShortestPathForever.lua', match: /^shortestpathforever\.lua/i, pre: 'open a flight map, then /reload', always: true, noCopy: true,
      targets: [['#spfFile', '#msg']] },
    // jj Guide (in-game level route addon, per character): where it is in game, and if its route is older.
    // quiet: in the menu only once loaded. #guideFile is added to the Level 1-60 route page below (guidePage)
    { key: 'guide', label: 'jj Guide', say: 'place in jj Guide', quiet: true, file: 'JunhotsGuide.lua', match: /^junhotsguide\.lua/i, pre: '/reload', always: true, noCopy: true,
      targets: [['#guideFile', '#gStat']] },
    // jj Recipes (per character): what your own trainers asked for each recipe. Profession leveling counts those instead of the listed fees
    { key: 'recipes', label: 'jj Recipes', say: 'trainer prices', quiet: true, file: 'JunhotsRecipes.lua', match: /^junhotsrecipes\.lua/i, pre: 'open a profession trainer, then /reload', always: true, noCopy: true,
      targets: [['#feeFile', '#haveInfo']] }
  ];
  var BY_INPUT = { file: 'ah', gearfile: 'snap', knownFile: 'snap', bagFile: 'tsm', questieFile: 'quests', spfFile: 'flights', guideFile: 'guide', feeFile: 'recipes' };
  var PAGE = location.pathname;
  var feeding = false;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  // ---- tiny IndexedDB store: one record per kind {key, name, at, text} ----
  var dbp;
  function db() {
    if (!dbp) dbp = new Promise(function (res, rej) {
      var r = indexedDB.open('ws-files', 1);  // store 'files': {key, name, at, size, data: ArrayBuffer}
      r.onupgradeneeded = function () { r.result.createObjectStore('files', { keyPath: 'key' }); };
      r.onsuccess = function () {
        var d = r.result;
        // the browser can close the connection (a long idle tab, another tab, storage pressure): open a new one next time
        d.onclose = d.onversionchange = function () { try { d.close(); } catch (e) {} if (dbp === mine) dbp = null; };
        res(d);
      };
      r.onerror = function () { dbp = null; rej(r.error); };
    });
    var mine = dbp;
    return dbp;
  }
  function tx(mode, fn, again) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction('files', mode), s = t.objectStore('files'), out = fn(s);
        t.oncomplete = function () { res(out && out.result); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('storage transaction failed')); };
      });
    }).catch(function (e) {
      // a closed connection (InvalidStateError) worked again only after a page refresh (Jun 4 Dec): reconnect and retry once
      if (again) throw e;
      dbp = null; return tx(mode, fn, true);
    });
  }
  var getRec = function (k) { return tx('readonly', function (s) { return s.get(k); }); };
  var putRec = function (rec) { return tx('readwrite', function (s) { s.put(rec); }); };
  var delAll = function () { return tx('readwrite', function (s) { s.clear(); }); };
  // a small summary in localStorage so the header can draw without opening the database
  function meta() { try { return JSON.parse(ls.get('ws.files') || '{}'); } catch (e) { return {}; } }
  function setMeta(k, v) { var m = meta(); if (v) m[k] = v; else delete m[k]; ls.set('ws.files', JSON.stringify(m)); }

  var kindOf = function (name, fallback) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].match.test(name)) return KINDS[i];
    return fallback ? KINDS.filter(function (k) { return k.key === fallback; })[0] : null;
  };
  var fedKey = function (k) { return 'ws.fed.' + PAGE + '.' + k; };

  function save(file, fallback) {
    var k = kindOf(file.name, fallback);
    if (!k) return Promise.resolve(null);
    // raw bytes, not text: Auctionator.lua holds binary (CBOR) strings that a text round-trip would break
    return file.arrayBuffer().then(function (data) {
      // jj Snapshot's account-wide file (bags only) is not the character file the gear and quest pages need
      if (k.key === 'snap' && !/GearSnapshotDB\s*=/.test(new TextDecoder('latin1').decode(new Uint8Array(data, 0, Math.min(data.byteLength, 4096))))) return null;
      if (k.key === 'guide' && !/JunhotsGuideCharDB\s*=/.test(new TextDecoder('latin1').decode(new Uint8Array(data, 0, Math.min(data.byteLength, 4096))))) return null;
      if (k.key === 'recipes' && !/JunhotsRecipesDB\s*=/.test(new TextDecoder('latin1').decode(new Uint8Array(data, 0, Math.min(data.byteLength, 4096))))) return null;
      var rec = { key: k.key, name: file.name, at: Date.now(), mod: file.lastModified || 0, size: data.byteLength, data: data };
      var mt = { name: rec.name, at: rec.at, mod: rec.mod, size: rec.size }; if (ADDONS[k.key]) mt.ver = addonVer(data);
      // 'ws-files': pages that read a stored file themselves (Quests, quest pages) redraw now, not after a refresh
      return putRec(rec).then(function () { setMeta(k.key, mt); drawDots(); try { dispatchEvent(new CustomEvent('ws-files', { detail: k.key })); } catch (e) {} return rec; });
    });
  }

  // ---- hand a stored file to this page's own loader ----
  function targetsHere(k) { return k.targets.filter(function (t) { return $(t[0]); }); }
  function feed(k, rec) {
    var ts = targetsHere(k);
    if (!ts.length) return false;
    if (k.key === 'ah') { ahGiven = true; if (wsPxPart()) pxFull(); }
    ts.forEach(function (t) {
      var input = $(t[0]), dt = new DataTransfer();
      dt.items.add(new File([rec.data], rec.name, { type: 'text/plain', lastModified: rec.mod || rec.at }));
      input.files = dt.files;
      // window.wsFeeding: the page can tell this hand-over from a file the visitor picked (e.g. stay quiet about an older file)
      feeding = window.wsFeeding = true;
      try { input.dispatchEvent(new Event('change', { bubbles: true })); } finally { feeding = window.wsFeeding = false; }
    });
    ls.set(fedKey(k.key), String(rec.at));
    if (k.key === 'ah' && !/site scan/i.test(rec.name)) setTimeout(function () { houseFromScan(rec); }, 500);
    return true;
  }

  // ---- WoW folder, linked once (17 Nov). Chrome/Edge: the folder handle is kept in IndexedDB, so later visits
  // re-read the newest save files by themselves (or after one click when the browser asks again).
  // Other browsers: pick the WTF folder each time (input webkitdirectory). Only the three save files are read. ----
  var FSA = typeof window.showDirectoryPicker === 'function';
  var NAMES = { 'auctionator.lua': 'ah', 'tradeskillmaster.lua': 'tsm', 'gearsnapshot.lua': 'snap', 'questie.lua': 'quests', 'shortestpathforever.lua': 'flights', 'junhotsguide.lua': 'guide', 'junhotsrecipes.lua': 'recipes' };
  var SKIP = /^(interface|data|cache|logs|errors|screenshots|fonts|utils|_retail_|_classic_|_classic_era_|_ptr_|_beta_)$/i;
  var dirRec = null;
  function getDir() { return dirRec ? Promise.resolve(dirRec) : getRec('dir').then(function (r) { dirRec = r || null; return dirRec; }, function () { return null; }); }
  // Auctionator and TSM keep their data account-wide (Account/<id>/SavedVariables). Each character also gets a tiny
  // Auctionator.lua (Account/<id>/<realm>/<char>/SavedVariables, 38 bytes, written a moment later): never let it win.
  var ACCT = { ah: 1, tsm: 1, quests: 1 };
  // jj Snapshot 1.7 also writes an account-wide GearSnapshot.lua (bags of all your characters, which every character's
  // own file copies): the character's file is the one to use.
  var CHAR = { snap: 1, guide: 1, recipes: 1 };
  function better(k, file, isChar, old) {
    if (!old) return true;
    if (ACCT[k] && old.isChar !== isChar) return !isChar;
    if (CHAR[k] && old.isChar !== isChar) return isChar;
    return file.lastModified > old.file.lastModified;
  }
  // folders below "Account" before SavedVariables: 1 = account-wide, 3 = one character, -1 = unknown
  function charPath(parts) {
    var a = -1, sv = -1;
    parts.forEach(function (n, i) { if (/^account$/i.test(n)) a = i; if (/^savedvariables$/i.test(n)) sv = i; });
    return a >= 0 && sv - a - 1 === 3;
  }
  function pickBest(found) {
    var best = {};
    found.forEach(function (x) { if (better(x.k, x.file, x.isChar, best[x.k])) best[x.k] = x; });
    Object.keys(best).forEach(function (k) { best[k] = best[k].file; });
    return best;
  }
  // newest copy of each save file under a folder: works from _forever_, WTF, Account, an account or a SavedVariables folder
  function scanDir(dir) {
    var found = [];
    function walk(d, depth, path) {
      var subs = [], files = [], inSV = /^savedvariables$/i.test(d.name);
      return (async function () { for await (const e of d.values()) (e.kind === 'directory' ? subs : files).push(e); })().then(function () {
        var jobs = [];
        if (inSV) files.forEach(function (f) {
          var k = NAMES[f.name.toLowerCase()];
          if (k) jobs.push(f.getFile().then(function (file) {
            var isChar = charPath(path);
            found.push({ k: k, file: file, isChar: isChar });
            if (k === 'snap' && !isChar) found.push({ k: 'gsah', file: file, isChar: false });   // jj Snapshot 1.8 prices
          }));
        });
        if (depth < 6) {
          var only = subs.filter(function (x) { return /^(wtf|account)$/i.test(x.name); });
          (only.length ? only : subs).forEach(function (x) {
            if (!SKIP.test(x.name)) jobs.push(walk(x, depth + 1, path.concat(x.name)));
          });
        }
        return Promise.all(jobs);
      });
    }
    return walk(dir, 0, [dir.name]).then(function () { return pickBest(found); });
  }
  // ---- jj Snapshot 1.8 auction prices (account-wide GearSnapshot.lua, GearSnapshotBags.ah) handed to the pages as
  // an Auctionator-style file, so every price page reads them with no Auctionator file. Used when its scan is at least
  // as new as Auctionator's. ----
  function luaTable(text, at) {
    var i = at, n = text.length;
    function ws() { for (;;) { var c = text.charCodeAt(i); if (c === 32 || c === 9 || c === 10 || c === 13 || c === 44 || c === 59) i++; else if (c === 45 && text.charCodeAt(i + 1) === 45) { while (i < n && text.charCodeAt(i) !== 10) i++; } else return; } }
    function str() {
      var q = text[i++], out = '';
      while (i < n && text[i] !== q) {
        if (text[i] === '\\') { var c = text[i + 1]; if (/\d/.test(c)) { var d = /^\d{1,3}/.exec(text.slice(i + 1, i + 4))[0]; out += String.fromCharCode(+d); i += 1 + d.length; continue; }
          out += ({ n: '\n', t: '\t', r: '\r' })[c] || c; i += 2; continue; }
        out += text[i++];
      }
      i++; return out;
    }
    function val() {
      ws(); var c = text[i];
      if (c === '{') return tbl();
      if (c === '"' || c === "'") return str();
      var m = /^(-?[\d.eE+-]+|true|false|nil)/.exec(text.slice(i, i + 40)); if (!m) throw new Error('bad Lua at ' + i);
      i += m[0].length; return m[0] === 'true' ? true : m[0] === 'false' ? false : m[0] === 'nil' ? null : +m[0];
    }
    function tbl() {
      i++; var o = {}, k = 1;
      for (;;) {
        ws(); if (text[i] === '}') { i++; return o; }
        if (text[i] === '[') { i++; var key = val(); ws(); i++; ws(); i++; o[key] = val(); }
        else o[k++] = val();
      }
    }
    i = text.indexOf('{', at); return tbl();
  }
  function gsPrices(text) {
    var m = /GearSnapshotBags\s*=\s*\{/.exec(text); if (!m || text.indexOf('["ah"]', m.index) < 0) return null;
    var bags = luaTable(text, m.index), ah = bags.ah || {}, pick = null;
    Object.keys(ah).forEach(function (k) { var h = ah[k]; if (k !== 'Neutral' && h && h.p && h.t && (!pick || h.t > pick.h.t)) pick = { k: k, h: h }; });
    return pick;
  }
  function cborOf(v) {
    var out = [];
    function head(mt, n) {
      if (n < 24) out.push(mt << 5 | n);
      else if (n < 256) out.push(mt << 5 | 24, n);
      else if (n < 65536) out.push(mt << 5 | 25, n >> 8, n & 255);
      else if (n < 4294967296) out.push(mt << 5 | 26, n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255);
      else { var hi = Math.floor(n / 4294967296); out.push(mt << 5 | 27, hi >>> 24 & 255, hi >>> 16 & 255, hi >>> 8 & 255, hi & 255); head2(n >>> 0); }
    }
    function head2(lo) { out.push(lo >>> 24 & 255, lo >>> 16 & 255, lo >>> 8 & 255, lo & 255); }
    function item(x) {
      if (typeof x === 'number') { head(0, Math.max(0, Math.round(x))); return; }
      if (typeof x === 'string') { var b = new TextEncoder().encode(x); head(3, b.length); for (var j = 0; j < b.length; j++) out.push(b[j]); return; }
      var ks = Object.keys(x); head(5, ks.length); ks.forEach(function (k) { item(k); item(x[k]); });
    }
    item(v); return out;
  }
  function gsToAuctionator(pick) {
    var h = pick.h, D = function (t) { return Math.floor((t - 1577836800) / 86400); };   // Auctionator's day number (days since 2020)
    var today = String(D(h.t)), db = {};
    Object.keys(h.p).forEach(function (id) {
      var e = h.p[id], hist = (h.hist || {})[id] || {}, hh = {};
      Object.keys(hist).forEach(function (d) { hh[String(D(+d * 86400))] = hist[d]; });
      hh[today] = e[1]; var a = {}; a[today] = e[2];
      db[id] = { m: e[1], a: a, h: hh, l: {} };
    });
    Object.keys(h.s || {}).forEach(function (id) {
      var bySuf = h.s[id];
      Object.keys(bySuf).forEach(function (suf) { var x = bySuf[suf], a = {}, hh = {}; a[today] = x[2]; hh[today] = x[1]; db['gr:' + id + ':of ' + suf] = { m: x[1], a: a, h: hh, l: {} }; });
    });
    return luaAuctionator(db, 'jj Snapshot ' + pick.k, h.t);
  }
  // an Auctionator-style save file (CBOR in a Lua string, as Auctionator writes it) that every price page can read
  function luaAuctionator(db, key, t) {
    var bytes = cborOf(db), esc = '';
    for (var j = 0; j < bytes.length; j++) { var c = bytes[j]; esc += c >= 32 && c < 127 && c !== 34 && c !== 92 ? String.fromCharCode(c) : '\\' + ('00' + c).slice(-3); }
    return 'AUCTIONATOR_PRICE_DATABASE = {\n["__dbversion"] = 8,\n["' + key + '"] = "' + esc + '",\n}\n' +
      'AUCTIONATOR_SAVEDVARS = {\n["TimeOfLastBrowseScan"] = ' + t + ',\n}\n';
  }
  // Reading and converting a big jj Snapshot file takes seconds, so it is done only when it or Auctionator.lua
  // changed since the last time (2 Dec: it ran on every page load and made every page slow for linked folders).
  // ws.gsahSig = both files' time and size, ws.gsahUse = 'gs' when the converted scan won last time.
  function gsAh(best) {
    var gs = best.gsah; delete best.gsah;
    if (!gs) return Promise.resolve();
    var sig = [gs.lastModified, gs.size, best.ah ? best.ah.lastModified : 0, best.ah ? best.ah.size : 0].join(':');
    if (ls.get('ws.gsahSig') === sig && meta().ah) {
      if (ls.get('ws.gsahUse') === 'gs') delete best.ah;   // the converted scan is already saved: keep it
      return Promise.resolve();
    }
    var use = '';
    return gs.text().then(function (text) {
      var pick = gsPrices(text); if (!pick) return;
      return (best.ah ? best.ah.text() : Promise.resolve('')).then(function (at) {
        var mm = /\["TimeOfLastBrowseScan"\] = (\d+)/.exec(at || ''), aucT = mm ? +mm[1] : 0;
        if (best.ah && aucT > pick.h.t + 60) return;   // Auctionator scanned later: keep its file
        best.ah = new File([gsToAuctionator(pick)], 'jj Snapshot scan.lua', { type: 'text/plain', lastModified: gs.lastModified });
        use = 'gs';
      });
    }).then(function () { ls.set('ws.gsahSig', sig); ls.set('ws.gsahUse', use); })
      .catch(function (e) { if (window.console) console.warn('jj Snapshot prices', e); });
  }
  // prices from it say so ("your jj Snapshot scan"), not "your Auctionator scan"
  addEventListener('DOMContentLoaded', function () {
    var W = window.WFAH; if (!W || !W.label) return;
    var old = W.label;
    W.label = function (rec) {
      if (/^blizzard \(/i.test(rec.name || '')) return window.wsSiteName() + ', hourly from Blizzard, ' + new Date(rec.scan * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      if (/^forever ah/i.test(rec.name || '')) return 'Horde auction house, hourly from Forever AH, ' + new Date(rec.scan * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      if (!/^(gear|jj) snapshot scan/i.test(rec.name || '')) return old(rec);
      return 'your jj Snapshot scan, ' + new Date(rec.scan * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    };
  });
  window.wsGsToAuctionator = function (text) { var p = gsPrices(text); return p && gsToAuctionator(p); };   // (tests)
  window.wsFahFile = fahFile; window.wsBlizFile = blizFile;   // (tests)
  function takeFiles(best, quiet) {
    return gsAh(best).then(function () { return takeFiles2(best, quiet); });
  }
  function takeFiles2(best, quiet) {
    var m = meta(), got = [], jobs = [];
    KINDS.forEach(function (k) {
      var f = best[k.key]; if (!f) return;
      if (quiet && m[k.key] && f.lastModified === m[k.key].mod && f.size === m[k.key].size) return;   // same file as last time
      jobs.push(save(f, k.key).then(function (rec) { if (rec) { got.push(k.say); if (!quiet) feed(k, rec); } }));
    });
    return Promise.all(jobs).then(function () { return got; });
  }
  // quiet: page load (no prompts); otherwise a click, which may ask the browser for permission
  function syncFolder(quiet) {
    if (!FSA) return Promise.resolve(null);
    return getDir().then(function (r) {
      if (!r || !r.handle) return null;
      var h = r.handle;
      return h.queryPermission({ mode: 'read' }).then(function (st) {
        if (st === 'granted') return st;
        return quiet ? st : h.requestPermission({ mode: 'read' });
      }).then(function (st) {
        r.ok = st === 'granted';
        if (quiet && st === 'prompt') askBar();
        if (!r.ok) return null;
        return scanDir(h).then(function (best) { return takeFiles(best, quiet); });
      });
    }).catch(function (e) { if (window.console) console.error('WoW folder', e); return null; });
  }
  function linkFolder() {
    window.showDirectoryPicker({ id: 'wow', mode: 'read', startIn: 'desktop' }).then(function (h) {
      return scanDir(h).then(function (best) {
        if (!Object.keys(best).length) { toast('No WoW save files in “' + esc(h.name) + '”. Pick <b>_forever_</b> or the <b>WTF</b> folder in it.', true); return; }
        dirRec = { key: 'dir', handle: h, name: h.name, ok: true };
        return putRec(dirRec).then(function () { ls.set('ws.dir', h.name); return takeFiles(best, false); })
          .then(function (got) { toast('Folder “' + esc(h.name) + '” linked. ' + loadedTxt(got)); drawPop(); });
      });
    }, function () {});
  }
  // Chrome asks again once every tab of the site was closed (a reload keeps the old OK). Asking needs a click,
  // so offer one: Chrome's answer then has "Allow on every visit", and after that files load by themselves.
  function askBar() {
    if ($('.ws-ask') || sessionStorage.getItem('ws.ask')) return;
    var bar = document.createElement('div');
    bar.className = 'ws-nudge ws-ask'; bar.setAttribute('role', 'status');
    bar.innerHTML = '<a href="#">Load new game files</a><button type="button" aria-label="Not now" title="Not now">×</button>';
    bar.querySelector('a').onclick = function (e) { e.preventDefault(); bar.remove(); refreshFolder(); };
    bar.querySelector('button').onclick = function () { try { sessionStorage.setItem('ws.ask', '1'); } catch (e) {} bar.remove(); };
    document.body.appendChild(bar);
  }
  function unlinkFolder() { dirRec = null; ls.set('ws.dir', ''); return tx('readwrite', function (s) { s.delete('dir'); }).then(drawPop); }
  function refreshFolder() {
    syncFolder(false).then(function (got) {
      var b = $('.ws-ask'); if (b) b.remove();
      if (got === null) toast('Could not open your WoW folder. Pick it again.', true);
      else toast(got.length ? loadedTxt(got) : 'No newer files. In game, type /reload first.');
      drawPop();
    });
  }
  // other browsers: a whole folder picked with <input webkitdirectory>
  function pickedFolder(list) {
    var found = [];
    Array.prototype.forEach.call(list, function (f) {
      var k = NAMES[f.name.toLowerCase()], parts = (f.webkitRelativePath || '').split('/');
      if (k && /savedvariables/i.test(f.webkitRelativePath || '')) {
        var isChar = charPath(parts.slice(0, -1));
        found.push({ k: k, file: f, isChar: isChar });
        if (k === 'snap' && !isChar) found.push({ k: 'gsah', file: f, isChar: false });
      }
    });
    var best = pickBest(found);
    if (!Object.keys(best).length) { toast('No WoW save files there. Pick the <b>WTF</b> folder inside _forever_.', true); return; }
    takeFiles(best, false).then(function (got) { toast(loadedTxt(got)); drawPop(); }, loadFailed);
  }
  function loadFailed(e) {
    if (window.console) console.error('Load game files', e);
    toast('Could not load your files (' + esc(e && (e.name || e.message) || 'error') + '). Pick them again; if it keeps failing, use Report a problem.', true);
    try { drawPop(); } catch (e2) {}
  }
  window.wsFiles = { sync: function () { return syncFolder(false); }, get: getRec, linked: function () { return !!ls.get('ws.dir'); } };
  window.wsToast = function (m, err) { toast(m, err); };   // (guide.js: "plan sent, /reload in game")
  // Prices for visitors who have not loaded their own scan:
  //  - hourly from Blizzard's own auction data for the visitor's auction house (/api/bliz?h=us-113, from the GitHub job
  //    scripts/blizzard_prices.py), with suffix prices; for US house 113 (the big Horde house) also
  //  - hourly prices from Forever AH (the Worker's /api/fah, src/fah.js), a backup, and
  //  - the Horde auction scan uploaded on /admin/.
  // All are named "... site scan", which pages read as the site's prices (wsSiteName() says which auction house).
  var SITE_SCAN = 'Auctionator (Horde site scan).lua', FAH_SCAN = 'Forever AH (Horde site scan).lua';
  // ---- Your auction house. Blizzard lists 12 with listings per region (Alliance, Horde, neutral "Blackwater"); the
  // ruleset in the API's path changes nothing, so which ruleset a house serves comes from elsewhere (25 Nov):
  // 110/113/116 PvP (113 = Jun's PvP Horde scan), 111/114/117 Normal (forevermastery.com's Normal pages, worked out
  // from an in-game scan, match them: 6,939 items on 111, Linen 24c on 114, 27c on 116 at 15:26 UTC), 119-121 and
  // 123-125 are Roleplay and Roleplay PvP (which is which is not known). 112/115/118 are empty. A scan you load tells
  // which one is yours (houseFromScan). ----
  var FNAME = { H: 'Horde', A: 'Alliance', N: 'neutral' };
  var RULES = { 110: 'PvP', 113: 'PvP', 116: 'PvP', 111: 'Normal', 114: 'Normal', 117: 'Normal',
    119: 'Roleplay or RP-PvP 1', 120: 'Roleplay or RP-PvP 1', 121: 'Roleplay or RP-PvP 1', 123: 'Roleplay or RP-PvP 2', 124: 'Roleplay or RP-PvP 2', 125: 'Roleplay or RP-PvP 2' };
  function house() {
    var h = ls.get('ws.house') || ''; if (/^(us|eu)-\d{3}$/.test(h)) return h;
    return (ALLIANCE || []).indexOf(+myChar().race) >= 0 ? 'us-110' : 'us-113';   // PvP, until you pick yours or load a scan
  }
  function houseList() {   // -> Promise {us: {asOf, h: {"113": [items, "H"]}}, eu: ...} (kept 6 hours)
    var c = null; try { c = JSON.parse(ls.get('ws.houses') || 'null'); } catch (e) {}
    if (c && Date.now() - c.at < 6 * 3600e3) return Promise.resolve(c.d);
    return fetch('/api/bliz/houses').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (d && d.us) ls.set('ws.houses', JSON.stringify({ at: Date.now(), d: d }));
      return d || (c && c.d) || {};
    }).catch(function () { return (c && c.d) || {}; });
  }
  // Patch and which auction houses are getting new hourly data (/api/bliz/houses, kept 10 minutes):
  // -> Promise {patch: "1.60.1", down: [house], late: bool}. A house is down when its snapshot is 2+ hours behind the
  // newest one of its region (the servers are offline); late = no new data for anyone in 3+ hours (Blizzard or our job).
  var stP = null;
  function siteStatus() {
    if (stP) return stP;
    var c = null; try { c = JSON.parse(ls.get('ws.status') || 'null'); } catch (e) {}
    var get = c && Date.now() - c.at < 600e3 ? Promise.resolve(c.d) : fetch('/api/bliz/houses').then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) ls.set('ws.status', JSON.stringify({ at: Date.now(), d: d })); return d; }).catch(function () { return null; });
    return (stP = get.then(function (d) {
      if (!d) return null;
      var out = { patch: null, down: [], late: false }, now = Date.now() / 1000;
      ['us', 'eu'].forEach(function (r) {
        var x = d[r]; if (!x) return;
        if (x.patch && !out.patch) out.patch = x.patch[0];
        var ts = Object.keys(x.h).map(function (k) { return x.h[k][2] || 0; }), top = Math.max.apply(null, ts.concat([x.asOf || 0]));
        if (now - top > 3 * 3600) out.late = true;
        Object.keys(x.h).forEach(function (k) { var t = x.h[k][2]; if (t && top - t >= 7200) out.down.push(r + '-' + k); });
      });
      return out;
    }));
  }
  // when Blizzard's prices for your auction house were last updated (ms), from the cached /api/bliz/houses
  function houseT() {
    var c = null; try { c = JSON.parse(ls.get('ws.status') || 'null'); } catch (e) {}
    var x = house().split('-'), r = c && c.d && c.d[x[0]], v = r && r.h[x[1]];
    return v ? (v[2] || r.asOf || 0) * 1000 : 0;
  }
  var FAC = { 110: 'A', 111: 'A', 112: 'A', 119: 'A', 123: 'A', 113: 'H', 114: 'H', 115: 'H', 120: 'H', 124: 'H', 116: 'N', 117: 'N', 118: 'N', 121: 'N', 125: 'N' };
  function houseFac(list, h) { var x = h.split('-'), r = list[x[0]], v = r && r.h[x[1]]; return v ? v[1] : FAC[x[1]] || ''; }
  // the realm key an Auctionator-style file gets ("PvP Horde"), which the Craft finder shows as the ruleset
  function houseKey(h) { var id = h.split('-')[1]; return (RULES[id] || 'PvP').replace(/ \d$/, '') + ' ' + (FNAME[FAC[id]] || 'Horde').replace('neutral', 'Neutral'); }
  // "Horde auction house (PvP)"; long: "Horde (PvP), US" for the picker
  function houseLabel(list, h, long) {
    var x = h.split('-'), f = houseFac(list, h), rule = RULES[x[1]] || 'house ' + x[1];
    if (long) return (f === 'N' ? 'neutral (Booty Bay)' : FNAME[f] || 'Auction house') + ' · ' + rule;
    return (FNAME[f] || 'Auction') + ' auction house (' + rule + (x[0] === 'eu' ? ', EU' : '') + ')';
  }
  // what pages call the site's prices: "Horde auction house" (or the one you picked)
  // (a page that asks for a house's prices itself has no feed to name: an Alliance player read "Horde auction house" above Alliance prices until 23 Dec)
  window.wsSiteName = function () { var s = siteMeta(), h = house(); return s && s.name && (!s.house || s.house === h) ? s.name : houseLabel({}, h); };
  // /api/fah text ("#asOf,oldest,items in the house" then "id,price,units,auctions" lines) -> Auctionator-style file, or null
  function fahFile(text) {
    var lines = text.split('\n'), head = /^#(\d+),\d+,(\d+)/.exec(lines[0] || ''); if (!head) return null;
    var asOf = +head[1], D = String(Math.floor((asOf - 1577836800) / 86400)), db = {}, n = 0;
    for (var i = 1; i < lines.length; i++) {
      var f = lines[i].split(','); if (f.length < 3 || !/^\d+$/.test(f[0]) || !(+f[1] > 0)) continue;
      var a = {}, h = {}; a[D] = +f[2]; h[D] = +f[1];
      if (!db[f[0]]) n++;
      db[f[0]] = { m: +f[1], a: a, h: h, l: {} };   // a later slot is newer: it wins
    }
    // only once (almost) the whole house is in: right after a deploy the Worker has just a few slots
    return n >= 1000 && n >= 0.9 * +head[2] ? { asOf: asOf, text: luaAuctionator(db, 'PvP Horde', asOf) } : null;
  }
  // /api/bliz text (Blizzard's own data, summed up hourly by scripts/blizzard_prices.py) -> Auctionator-style file with
  // prices, listed counts and a price per random suffix ("gr:<id>:of the Owl", as Auctionator keys them), or null
  function blizFile(text, key) {
    var lines = text.split('\n'), head = /^#(\d+),\d+,(\d+)/.exec(lines[0] || ''); if (!head) return null;
    var asOf = +head[1], D = String(Math.floor((asOf - 1577836800) / 86400)), db = {}, n = 0, lad = {}, units = {}, usual = {}, worth = {};
    for (var i = 1; i < lines.length; i++) {
      var f = lines[i].split(','), a = {}, h = {};
      if (f[0] === 'l') { lad[f[1]] = f.slice(2).map(function (x) { var y = x.split('x'); return [+y[0], +y[1]]; }); continue; }
      if (f[0] === 'i' && f.length >= 4 && +f[2] > 0) { units[f[1]] = [+f[2], +f[3]]; if (+f[5] > 0) usual[f[1]] = +f[5]; if (+f[6] > 0) worth[f[1]] = +f[6]; a[D] = +f[3]; h[D] = +f[2]; db[f[1]] = { m: +f[2], a: a, h: h, l: {} }; n++; }
      else if (f[0] === 's' && f.length >= 5 && +f[3] > 0) { a[D] = +f[4]; h[D] = +f[3]; db['gr:' + f[1] + ':of ' + f[2]] = { m: +f[3], a: a, h: h, l: {} }; }
    }
    return n ? { asOf: asOf, text: luaAuctionator(db, key || 'PvP Horde', asOf), ladder: lad, units: units, usual: usual, worth: worth } : null;
  }
  // Today's prices (/api/bliz): asked for once a page and shared by everything on it. The scans built into the pages are weeks old, so
  // nothing on a page falls back to them (22 Dec, board: on slow internet Craft finder ranked with November's prices after 8 s):
  // prices(house).p stays open until today's are in. When they can't be had, or take over 20 s, the page says so under its title with
  // a Try again button; an answer that comes later fills the page in by itself, and the site asks again every now and then.
  // st: 'wait', 'in', 'off' (can't be reached), 'none' (a copy of the site on your own computer has no prices: pages use their own; wsNoPrices = the site checks, on the live site too)
  var PX = {}, pxEye = null, pxPart = null, PX_SLOW = 6000, LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || !!window.wsNoPrices, PX_WAIT = 20000;
  // What needs no price must not wait for one (23 Dec, board): a page hands its "without prices" drawing to wsNoPx(draw). It is drawn when the
  // prices can't be reached, or take over 6 s; html.ws-px-part is on meanwhile and wsPxPart() is true (site.css hides what is marked data-px).
  // draw() returns false when the page shows prices of its own instead (kept from your last visit). Prices that come later wait behind a
  // "Show them" button (st 'held'): a list you are reading never moves by itself. Try again, or a tab in the background: they show at once.
  function pxShow(x) {
    if (!pxPart || x.part || PX[house()] !== x) return;
    x.part = true; document.documentElement.classList.add('ws-px-part');
    if (pxPart(x.st) === false) pxFull(); else pxDraw();
  }
  function pxFull() { Object.keys(PX).forEach(function (k) { PX[k].part = false; }); document.documentElement.classList.remove('ws-px-part'); pxDraw(); }
  function pxGive(x) { clearTimeout(x.t); if (x.part) pxFull(); pxSet(x, 'in'); x.give(x.held); x.held = null; }
  window.wsPxFull = pxFull;   // a page has prices of its own after all (a file you loaded)
  window.wsPxPart = function () { return document.documentElement.classList.contains('ws-px-part'); };
  // calm: this page has no list to disturb until you scroll or press something; till then late prices just come in (board, 23 Dec)
  var pxCalm = false, touched = false;
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (n) {
    addEventListener(n, function h(e) { if (n === 'scroll' && document.documentElement.scrollTop < 8) return; touched = true; removeEventListener(n, h, true); }, { capture: true, passive: true });
  });
  // Holidays: when they are, from the game's own calendar (Holidays table, build 1.60.1.71619; scripts/quest_when.py --check holds this against it).
  // [name, days, the dates it starts: no year = every year; E, M = the Darkmoon Faire in Elwynn Forest, in Mulgore]
  var WHEN = {
    "wv": ["Feast of Winter Veil", 18, ["12-15"]],
    "lv": ["Love is in the Air", 5, ["02-11"]],
    "he": ["Hallow's End", 15, ["10-18"]],
    "hf": ["Harvest Festival", 7, ["2027-09-11"]],
    "mf": ["Midsummer Fire Festival", 14, ["06-21"]],
    "lf": ["Lunar Festival", 14, ["2027-02-02"]],
    "cw": ["Children's Week", 0, []],
    "df": ["Darkmoon Faire", 7, ["2026-12-07M", "2027-01-04E", "2027-02-08M", "2027-03-08E", "2027-04-05M", "2027-05-03E", "2027-06-07M", "2027-07-05E", "2027-08-09M", "2027-09-06E", "2027-10-04M", "2027-11-08E", "2027-12-06M", "2028-02-07M"]],
    "fe": ["Stranglethorn Fishing Extravaganza", 0, []]
  };
  window.wsHolidays = function () { return Object.keys(WHEN).map(function (k) { return wsWhen(k); }); };
  // Home: the holidays that are on or start within 30 days (24 Dec; board: further ahead is no news). The dates are the game's own; a click opens the holiday's quests.
  // With your character: how many of its quests you can do now. While Winter Veil's presents wait for December 25, that instead
  var HOLPIC = { wv: 'inv_holiday_christmas_present_01', lv: 'inv_valentinescard02', he: 'inv_misc_bag_28_halloween', hf: 'inv_misc_food_59', mf: 'spell_fire_masterofelements', lf: 'inv_misc_lantern_01', df: 'inv_misc_ticket_darkmoon_01' };
  window.wsHolidayFor = function (H, k) {   // how many quests of a holiday are open for your character, by side, class and the level they ask for
    var c = window.WSNPC || {}, me = myChar(), f = c.fac ? c.fac() : null, b = HOLCLS.indexOf(me.cls), lv = +me.level || 0, n = 0; if (!f || b < 0 || !lv) return 0;
    Object.keys(H).forEach(function (h) { if ((h === 'wg' ? 'wv' : h.slice(0, 2)) !== k || !wsWhen(h).now) return; H[h].forEach(function (q) { if ((!q[0] || q[0] === f) && (!q[1] || q[1] & 1 << b) && q[2] <= lv) n++; }); });
    return n;
  };
  var HOLCLS = ['WARRIOR', 'PALADIN', 'HUNTER', 'ROGUE', 'PRIEST', 'SHAMAN', 'MAGE', 'WARLOCK', 'DRUID'];
  function holidays(H) {
    var e = document.querySelector('.ws-hl'); if (!e) return;
    var l = Object.keys(HOLPIC).map(function (k) { var w = wsWhen(k); w.k = k; return w; }).filter(function (w) { return w.at && w.at < Date.now() + 30 * 864e5; }).sort(function (a, b) { return a.at - b.at; }).slice(0, 3);
    e.parentNode.hidden = !l.length; e.dataset.n = l.length;
    e.innerHTML = l.map(function (w) {
      var gift = w.k === 'wv' && w.now && !wsWhen('wg').now, n = H && H.wv && w.now && !gift ? wsHolidayFor(H, w.k) : 0;
      var more = gift ? 'presents from December 25' : n ? n + (n === 1 ? ' quest' : ' quests') + ' for you' : w.land ? 'in ' + (w.land === 'E' ? 'Elwynn Forest' : 'Mulgore') : '';
      return '<a href="/quest/?k=64&q=' + encodeURIComponent(w.name.toLowerCase()) + '"><img src="https://wow.zamimg.com/images/wow/icons/large/' + HOLPIC[w.k] + '.jpg" alt="" width="36" height="36"><b>' + w.name + '</b>' +
        '<span class="ln"><span class="dy' + (w.now ? ' on' : '') + '">' + (w.now ? '<span class="nw">Now </span>until ' + w.when.replace(/^.*until /, '') : w.when.replace(/^in (.+?), /, '')) + '</span>' + (more ? '<i>' + more + '</i>' : '') + '</span></a>';
    }).join('');
    if (!H && l.some(function (w) { return w.now; }) && myChar().level) fetch('/quest/data/holidays.json').then(function (r) { return r.json(); }).then(holidays).catch(function () {});
  }
  // key -> { name, when: "now, until January 2" | "February 11 to 16" | "", now, land: E | M | "" }. dfE, dfM: the fair in one place only; wg: Winter Veil's presents, from December 25
  window.wsWhen = function (k, at) {
    var w = WHEN[k === 'wg' ? 'wv' : k.slice(0, 2)], now = at || Date.now(), y = new Date(now).getFullYear(), best = null, side = k.length > 2 ? k.slice(2) : '';
    var day = function (d, bare) { return d.toLocaleDateString('en-US', bare ? { day: 'numeric' } : { month: 'long', day: 'numeric' }); };
    if (k === 'fe') return { name: w[0], when: 'Sundays, 2 PM to 4 PM on your realm', now: false };
    w[2].forEach(function (s) {
      var p = s.replace(/[EM]$/, '').split('-'), in_ = /[EM]$/.test(s) ? s.slice(-1) : '';
      if (side && in_ !== side) return;
      (p.length > 2 ? [+p.shift()] : [y - 1, y, y + 1]).forEach(function (yr) {
        var a = new Date(yr, p[0] - 1, +p[1], 6), e = new Date(yr, p[0] - 1, +p[1] + w[1], 6);
        if (k === 'wg') a = new Date(yr, 11, 25, 6);
        if (now < +e && (!best || a < best.a)) best = { a: a, e: e, in_: in_ };
      });
    });
    if (!best) return { name: w[0], when: '', now: false };
    var on = now >= +best.a, land = best.in_ ? 'in ' + (best.in_ === 'E' ? 'Elwynn Forest' : 'Mulgore') + ', ' : '';
    return { name: w[0], now: on, at: +best.a, land: best.in_, when: on ? 'now' + (land ? ' ' : ', ') + land + 'until ' + day(best.e) : land + day(best.a) + ' to ' + day(best.e, best.a.getMonth() === best.e.getMonth()) };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { holidays(); }); else holidays();
  // A list with nothing in it says why and offers the way back (23 Dec). o: q = what was typed, n = how many match it without the filters,
  // one / many = "item" / "items", like = "named like", show = drop the filters but keep the search, all = clear everything
  window.wsNone = function (el, o) {
    var q = (o.q || '').trim(), n = q ? o.n || 0 : 0, b = function (t) { return ' <button type="button" class="ws-lk">' + t + '</button>'; }, Q = ' ' + (o.like || 'named like') + ' “' + esc(q) + '”.';
    el.classList.add('ws-none'); el.setAttribute('role', 'status');
    el.innerHTML = n ? 'Your filters hide ' + n.toLocaleString('en-US') + ' ' + (n === 1 ? o.one : o.many) + Q + b(n === 1 ? 'Show it' : 'Show them') : q ? 'No ' + o.one + Q + b('Show everything') : 'Nothing matches these filters.' + b('Show everything');
    el.lastChild.onclick = n ? o.show : o.all;
  };
  window.wsNoPx = function (draw, calm) { pxPart = draw; pxCalm = !!calm; var x = prices(house()); if (x.st === 'off' || (x.st === 'wait' && x.slow)) pxShow(x); };
  function whole(t) {   // a cut answer is no answer
    var head = /^#\d+,\d+(?:,(\d+))?/.exec(t || ''), n = head ? (t.match(/\ni,/g) || []).length : 0;
    return n > 0 && n >= 0.9 * +(head[1] || 0);
  }
  function prices(hs) {
    var x = PX[hs]; if (x) return x;
    x = PX[hs] = { hs: hs, st: 'wait', fails: 0 };
    x.p = new Promise(function (r) { x.give = r; });
    x.offP = new Promise(function (r) { x.gone = r; });   // settles the first time they can't be reached
    var pre = window.wsPre && wsPre.h === hs ? wsPre.p : null; window.wsPre = null;   // asked for in the page's head (Profession leveling, Gear upgrades)
    setTimeout(function () { x.slow = true; if (x.st === 'wait') pxShow(x); }, PX_SLOW);
    setTimeout(function () { if (x.st === 'wait') pxSet(x, 'off'); }, PX_WAIT);
    pxAsk(x, pre);
    return x;
  }
  function pxAsk(x, pre) {
    clearTimeout(x.t); x.asked = Date.now();
    var ask = function () { return fetch('/api/bliz?h=' + x.hs).then(function (r) { if (r.ok) return r.text(); if (LOCAL && r.status === 404) return null; throw 0; }); };
    (pre ? pre.then(function (t) { return t || ask(); }, ask) : ask()).then(function (t) {
      if (/^(in|none|held)$/.test(x.st) || x.dead) return;
      if (t === null) { if (x.part) pxFull(); pxSet(x, 'none'); x.give(null); return; }
      if (!whole(t)) throw 0;
      x.held = t; clearTimeout(x.t);
      if (x.part && !x.want && !document.hidden && (touched || !pxCalm)) pxSet(x, 'held'); else pxGive(x);
    }).catch(function () {
      if (/^(in|none|held)$/.test(x.st) || x.dead) return;
      x.want = false;
      pxSet(x, 'off'); clearTimeout(x.t);
      x.t = setTimeout(function () { pxAsk(x); }, Math.min(300, 15 * Math.pow(2, x.fails++)) * 1000);   // 15 s, 30 s, 1 min … 5 min
    });
  }
  function pxOff() { return Object.keys(PX).filter(function (k) { return PX[k].st === 'off'; }).map(function (k) { return PX[k]; }); }
  function pxSet(x, st) {
    x.st = st; if (st === 'off') { x.gone(); pxShow(x); }
    pxDraw(); drawDots();
  }
  function pxAgain(e) {   // the button, and when your internet comes back
    var by = e && e.type === 'click', x0 = PX[house()];
    if (by && x0 && x0.st === 'held') { pxGive(x0); return; }
    pxOff().forEach(function (x) { x.fails = 0; x.want = by; pxAsk(x); });
    var b = $('.ws-nopx button'); if (b) { b.disabled = true; b.textContent = 'Trying…'; setTimeout(function () { b.disabled = false; if (b.textContent === 'Trying…') b.textContent = 'Try again'; }, 4000); }
  }
  function pxDraw() {
    if (/^\/level-route\//.test(location.pathname)) return;   // (prices are a side note there)
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', pxDraw, { once: true }); return; }
    var off = pxOff().length > 0, x0 = PX[house()] || {}, el = $('.ws-nopx'), head = $('.ws-ph');
    var say = off ? 'off' : x0.st === 'held' ? 'held' : x0.part ? 'slow' : '';
    document.documentElement.classList.toggle('ws-px-off', off);
    if (!say) { if (el) el.remove(); if (pxEye) { pxEye.disconnect(); pxEye = null; } return; }
    if (!pxEye) { pxEye = new MutationObserver(function () { if (!$('.ws-nopx')) pxDraw(); }); pxEye.observe(document.body, { childList: true, subtree: true }); }   // (item and recipe pages draw their title again)
    if (!head) return;
    if (!el) {
      el = document.createElement('div'); el.className = 'ws-nopx'; el.setAttribute('role', 'status');
      el.innerHTML = '<span></span><button type="button"></button>';
      $('button', el).addEventListener('click', pxAgain);
    }
    if (el.dataset.say !== say) {
      var b = $('button', el); el.dataset.say = say; b.hidden = say === 'slow'; b.disabled = false; b.textContent = say === 'held' ? 'Show them' : 'Try again';
      $('span', el).textContent = say === 'held' ? 'Today\'s prices are in.' : say === 'slow' ? 'Today\'s prices are still on their way.' : 'Today\'s prices can\'t be reached right now.';
    }
    if (el.previousElementSibling !== head) head.after(el);
  }
  addEventListener('online', pxAgain);
  // another auction house picked: the old one's prices don't matter any more
  addEventListener('ws-house', function () { Object.keys(PX).forEach(function (k) { if (/^(wait|off|held)$/.test(PX[k].st)) { PX[k].dead = true; clearTimeout(PX[k].t); PX[k].st = 'dead'; delete PX[k]; delete RAWP[k]; } }); pxFull(); }, true);
  // a craft's cooldown in words: 3600 -> "once an hour", 345600 -> "once every 4 days"
  window.wsEvery = function (s) { var d = Math.round(s / 86400), h = Math.round(s / 3600), m = Math.round(s / 60), e = function (n, one, w) { return n === 1 ? one : 'once every ' + n + ' ' + w; }; return s >= 86400 ? e(d, 'once a day', 'days') : s >= 3600 ? e(h, 'once an hour', 'hours') : e(m, 'once a minute', 'minutes'); };
  // ---------- what an amount really costs (23 Dec, board: 20 Runecloth at 1s 33c moved a plan that buys 4,300 from 234g to 86g) ----------
  // One cheap stack only counts for its own pieces. Every page that works out what an amount costs asks here.
  // BOOK = this auction house's prices: {asOf, items: {id: [cheapest, units listed]}, ladder: {id: [[price, units], ...]} (the cheapest 500
  // or so), usual: {id: the middle of the last 7 full days' usual prices}}; wsRaw gives the same for any house
  var BOOK = null;
  window.wsBook = function () { return BOOK; };
  function listOf(b, id) { return b.ladder[id] || [[b.items[id][0], b.items[id][1]]]; }
  // the price at the 100th piece from the bottom, or at the middle one when fewer than 200 are listed: where the market stands
  // when a few pieces lie far below it
  function depth(l, n) { var k = Math.min(100, Math.ceil(n / 2)); for (var i = 0; i < l.length; i++) { k -= l[i][1]; if (k <= 0) return l[i][0]; } return l[l.length - 1][0]; }
  // wsCurve(id, low, vendor, book) -> [[price each, how many at it], ...], cheapest first, the last without end: the listings, then the usual
  // price for what they don't cover (the last listing's when more stand behind it and it is above the usual). Listings at over twice the
  // usual price are nobody's to buy. low = the page's own cheapest price (your own scan): 20 pieces at it when the site has none there.
  // vendor = a price a vendor always sells at. .mid = where the market stands: the 100th piece's price (with under 200 listed not below the
  // usual one), so what is chosen by it doesn't jump with one cheap stack. null = no price at all
  window.wsCurve = function (id, low, vendor, book) {
    var b = book || BOOK, it = b && b.items[id], out = [], v = vendor > 0 ? vendor : Infinity;
    if (it) {
      var l = listOf(b, id), us = b.usual && b.usual[id] || 0, top = 2 * Math.max(us || depth(l, it[1]), l[0][0], low || 0), got = 0, last = 0;
      out.mid = Math.max(depth(l, it[1]), it[1] < 200 ? us : 0);
      for (var i = 0; i < l.length; i++) { got += l[i][1]; if (l[i][0] <= top && !(low && l[i][0] < low)) { out.push([l[i][0], l[i][1]]); last = l[i][0]; } }
      if (low && !(out.length && out[0][0] <= low)) out.unshift([low, 20]);
      out.push([us && !(got < it[1] && last === l[l.length - 1][0] && last > us) ? us : last || low, Infinity]);
    } else if (low) out.push([low, Infinity]);
    if (v < Infinity) { var mid = Math.min(out.mid || v, v); out = out.filter(function (x) { return x[0] < v; }); out.mid = mid; if (!out.length || out[out.length - 1][1] < Infinity) out.push([v, Infinity]); }
    return out.length ? out : null;
  };
  // wsPay(curve, n) -> what n pieces cost together
  window.wsPay = function (c, n) { var t = 0; for (var i = 0; i < c.length && n > 0; i++) { var q = Math.min(c[i][1], n); t += q * c[i][0]; n -= q; } return t; };
  // wsEach(id, n, low, own) -> what each of n pieces costs, bought together. low = the price the page has (own: from your own scan, not the site's)
  window.wsEach = function (id, n, low, own) {
    var c = low && window.wsCurve(id, BOOK && BOOK.items[id] && !own ? 0 : low);
    return c ? window.wsPay(c, n > 0 ? n : 1) / (n > 0 ? n : 1) : low;
  };
  // wsBuy(el): every <span data-buy="item id"> inside el gets what one costs on your auction house now, once it comes into view (the prices
  // are a big download: a folded row or a section nobody scrolls to costs none). The guides' wands, 28 Dec
  var BUY = null, bcoin = function (v) { var G = Math.floor(v / 1e4), S = Math.floor(v / 100) % 100, C = v % 100, u = function (n, k) { return n ? '<span class="' + k + '">' + n + '<span class="u">' + k + '</span></span>' : ''; };
    return '<span class="coin" style="white-space:nowrap">' + u(G, 'g') + u(S, 's') + (G ? '' : u(C, 'c')) + '</span>'; };
  function buyFill(e) {
    window.wsRaw().then(function (b) { if (!b) return;
      var c = b.items[e.dataset.buy], v = c && c[0], us = b.usual && b.usual[e.dataset.buy];
      e.innerHTML = !v ? ', none for sale now' : us && v > 2 * us ? ', or buy one, usually ' + bcoin(us) + ' (now ' + bcoin(v) + ')' : ', or buy one for ' + bcoin(v);
    }).catch(function () {});
  }
  window.wsBuy = function (el) {
    if (!BUY && window.IntersectionObserver) BUY = new IntersectionObserver(function (l) { l.forEach(function (x) { if (x.isIntersecting) { BUY.unobserve(x.target); buyFill(x.target); } }); }, { rootMargin: '300px' });
    [].forEach.call((el || document).querySelectorAll('[data-buy]'), function (e) { e.innerHTML = '&#8203;'; if (BUY) BUY.observe(e); else buyFill(e); });   // (an empty span has no size to see)
  };
  // wsCamp(class, spec, level, side) -> Promise of the three camp items that help most there, best first: [{id, n, url, ic, g (what it gives), p (who
  // can place it), no (the buff it doesn't stack with)}]. The class guides' campfire rows; the same list as /camping/ (camping.js). 29 Dec
  var CAMPJ = null;
  window.wsCamp = function (cls, spec, lv, side) {
    if (!CAMPJ) CAMPJ = fetch('/camping/data/camp.json').then(function (r) { return r.json(); }).catch(function () { CAMPJ = null; return null; });
    return CAMPJ.then(function (D) {
      var L = D && D.best[cls] && D.best[cls][spec]; if (!L) return [];
      var at = function (l) { return l.reduce(function (v, b) { return lv >= b[0] ? b[1] : v; }, ''); }, of = function (id) { return D.items.filter(function (x) { return x.id === id; })[0]; };
      return at(L).slice(0, 3).map(function (id) { var x = of(id);
        if (x.f && x.f !== side) x = D.items.filter(function (y) { return y.n === x.n && y.f === side; })[0] || x;   // (each side has its own banner)
        return { id: x.id, n: x.n, url: '/item/' + x.id + '/' + x.sl, ic: x.ic, g: at(x.b), p: x.p + ' ' + x.l, no: x.no }; });
    });
  };
  // wsLevel(id, book, hist) -> where its price stands today, for "vs usual", trends and what yours will bring: the middle one of today's usual
  // price, yesterday's, and the price at the 100th piece now. A lone cheap listing moves none of two of them, a real fall moves both
  window.wsLevel = function (id, book, hist) {
    var b = book || BOOK, it = b && b.items[id], h = hist && hist.items[id] || [], v = [];
    var d = it ? depth(listOf(b, id), it[1]) : null; if (d) v.push(d);
    h.slice(-2).forEach(function (x) { if (x[2] && x[0] >= hist.today - 1) v.push(x[2]); });
    return v.length === 3 ? v.sort(function (x, y) { return x - y; })[1] : d || v[v.length - 1] || null;
  };
  // wsSellsAt(id, low, book) -> what one of yours will bring: what people pay for it (.worth, only where that is under the usual price), or
  // where the market stands now when that is lower
  window.wsSellsAt = function (id, low, book) {
    var b = book || BOOK, it = b && b.items[id]; if (!it) return low || null;
    var d = depth(listOf(b, id), it[1]), us = b.worth && b.worth[id] || b.usual && b.usual[id];
    return us ? Math.min(us, d) : d;
  };
  // 14 days of history for your auction house (/api/blizh, the GitHub job): wsHist() -> Promise
  // {asOf, today, items: {id: [[day, lowest, usual, most listed, sold, ran out, TSM sold/day, TSM market, TSM historical], ...]}}
  // (null = not known; TSM market/historical only on today's entry), and
  // wsSales(hist, id) -> {days, since, spd (sold per day), sr (share of listings that sell), usual} from full days
  // wsHist(hs, ids): only a few items' history (6 Dec, phone speed): the full file is ~900 KB a house, so a page about a few
  // items reads just the shards they sit in (/api/blizhs/<house>/<id % 100>, ~9 KB each). If a shard is missing, fails or
  // is older than the hourly prices, the full file is used instead. A shard result has only those shards' items (part: true).
  var HISTP = {}, SHARDP = {}, SHARD_MAX = 8;
  function parseHist(t) {
    var L = (t || '').split('\n'), head = /^#(\d+),(\d+)/.exec(L[0] || ''); if (!head) return null;
    var items = {}, deals = null, today = Math.floor((+head[1] - 1577836800) / 86400), num = function (v) { return v === '' || v === undefined ? null : +v; };
    for (var i = 1; i < L.length; i++) {
      var f = L[i].split(',');
      if (f[0] === 'd') { deals = deals || {}; deals[f[1]] = [+f[2], +f[3]]; }   // how the deals of Flips and deals did (scripts/deals.py)
      if (f[0] !== 'h') continue;
      items[f[1]] = f[2].split(';').map(function (d) { var x = d.split(':'); return [+x[0], num(x[1]), num(x[2]), +x[3] || 0, num(x[4]), num(x[5]), num(x[6]), num(x[7]), num(x[8]), num(x[9]), num(x[10])]; });
    }
    return { asOf: +head[1], today: today, items: items, deals: deals, neutral: FAC[head[2]] === 'N' };
  }
  // (tried three times: null = not to be had now, and the next one who asks tries again)
  function fullHist(hs) {
    if (HISTP[hs]) return HISTP[hs];
    var ask = function (n) {
      return fetch('/api/blizh?h=' + hs).then(function (r) { if (r.ok) return r.text(); if (LOCAL && r.status === 404) return null; throw 0; }).then(function (t) {
        var h = t === null ? null : parseHist(t); if (t !== null && !h) throw 0; return h;
      }).catch(function () {
        if (n < 2) return new Promise(function (r) { setTimeout(r, n ? 15000 : 4000); }).then(function () { return ask(n + 1); });
        delete HISTP[hs]; return null;
      });
    };
    return (HISTP[hs] = ask(0));
  }
  function shardText(hs, n) {
    var k = hs + '/' + n;
    return SHARDP[k] || (SHARDP[k] = fetch('/api/blizhs/' + k).then(function (r) { return r.ok ? r.text() : ''; }).catch(function () { return ''; }));
  }
  window.wsHist = function (hs, ids) {
    hs = hs || house();
    var sh = [];
    (ids || []).forEach(function (id) { var n = +id % 100; if (n >= 0 && sh.indexOf(n) < 0) sh.push(n); });
    if (HISTP[hs] || !sh.length || sh.length > SHARD_MAX) return fullHist(hs);
    return Promise.all([window.wsRaw ? wsRaw(hs) : null].concat(sh.map(function (n) { return shardText(hs, n); }))).then(function (r) {
      var raw = r[0], parts = r.slice(1).map(parseHist), a = parts[0] && parts[0].asOf;
      if (!a || parts.some(function (p) { return !p || p.asOf !== a; }) || (raw && raw.asOf > a)) return fullHist(hs);
      var items = {}; parts.forEach(function (p) { for (var k in p.items) items[k] = p.items[k]; });
      return { asOf: a, today: parts[0].today, items: items, part: true, neutral: parts[0].neutral };
    }).catch(function () { return fullHist(hs); });
  };
  // Any auction house's hourly prices: wsRaw(h) -> Promise {asOf, items: {id: [cheapest, units, listings]},
  // ladder: {id: [[price, units], ...]}, sfx: {id: {"of the Owl": cheapest}} (random suffixes)}. It stays open until they are in ("Today's prices" above);
  // null = there are none at all (a copy of the site on your own computer)
  var RAWP = {};
  window.wsRaw = function (hs) {
    hs = hs || house();
    if (RAWP[hs]) return RAWP[hs];
    return (RAWP[hs] = prices(hs).p.then(function (t) {
      var L = (t || '').split('\n'), head = /^#(\d+),\d+/.exec(L[0] || ''); if (!head) return null;
      var items = {}, ladder = {}, sfx = {}, usual = {}, worth = {};
      for (var i = 1; i < L.length; i++) {
        var f = L[i].split(',');
        if (f[0] === 'i') { items[f[1]] = [+f[2], +f[3], +f[4]]; if (+f[5] > 0) usual[f[1]] = +f[5]; if (+f[6] > 0) worth[f[1]] = +f[6]; }
        else if (f[0] === 'l') ladder[f[1]] = f.slice(2).map(function (x) { var y = x.split('x'); return [+y[0], +y[1]]; });
        else if (f[0] === 's' && +f[3] > 0) (sfx[f[1]] = sfx[f[1]] || {})['of ' + f[2]] = +f[3];
      }
      return { asOf: +head[1], house: hs, items: items, ladder: ladder, sfx: sfx, usual: usual, worth: worth };
    }).catch(function () { return null; }));
  };
  // Your faction's auction house and the neutral one (Booty Bay) of the same realm type: wsPair() -> {mine, neutral}
  var NEUTRAL = { 110: 116, 113: 116, 111: 117, 114: 117, 119: 121, 120: 121, 123: 125, 124: 125 };
  window.wsPair = function () {
    var x = house().split('-'), id = +x[1];
    if (!NEUTRAL[id]) {   // neutral picked: your race's faction
      var a = ALLIANCE.indexOf(+myChar().race) >= 0;
      for (var k in NEUTRAL) if (NEUTRAL[k] === id && (FAC[k] === 'A') === a) { id = +k; break; }
    }
    return NEUTRAL[id] ? { mine: x[0] + '-' + id, neutral: x[0] + '-' + NEUTRAL[id] } : null;
  };
  window.wsSide = function (h) { return FAC[String(h).split('-')[1]] || 'H'; };   // 'A', 'H' or 'N' (Booty Bay)
  window.wsHouseLabel = function (h, long) { return houseList().then(function (l) { return houseLabel(l, h, long); }); };
  // Our own sold count is off until it matches TSM (27 Nov: even without cancelled listings it ran 4-6x TSM on house
  // 113). Off = days 0, so every page keeps using TSM region data. Turn on once checked (scripts/blizzard_prices.py Sold).
  var OWN_SALES = false;
  // TradeSkillMaster's numbers of the latest day (region wide, 3 days old at most) from the same history: wsTsm(hist, id) ->
  // {spd (sold per day), sr (share of listings that sell, null = not sent), avg (average sale price), own: fewer go here than TSM's average} or null
  // Sold per day is the lower of TSM's average house and our own count here (22 Dec, Market thread: 4.7 million sales, 8 houses; at quiet houses
  // "at least half of that sold" was true 36 to 62% of the time with TSM's number alone, 77 to 84% with the lower one). Our count can't tell a
  // sale from a listing taken down, so it is the most that can have sold. None gone at all = 0.05. Off: LOWER_SOLD = false.
  var LOWER_SOLD = true;
  function goneRate(hist, h) {   // gone per day over the full days we have (the first counted day started part way), null with under 3 of them
    if (hist.first === undefined) { var f = Infinity; for (var k in hist.items) hist.items[k].forEach(function (d) { if (d[4] !== null && d[4] !== undefined && d[0] < f) f = d[0]; }); hist.first = f; }
    var n = hist.first === Infinity ? 0 : hist.today - hist.first - 1; if (n < 3) return null;
    var s = 0; h.forEach(function (d) { if (d[0] > hist.first && d[0] < hist.today) s += d[4] || 0; });
    return s > 0 ? s / n : 0.05;
  }
  window.wsTsm = function (hist, id) {
    var h = hist && hist.items[String(id)]; if (!h) return null;
    for (var i = h.length - 1; i >= 0 && hist.today - h[i][0] <= 3; i--) if (h[i][6] !== null && h[i][6] !== undefined)
      { var t = h[i][6], g = LOWER_SOLD && t > 0 ? goneRate(hist, h) : null, own = g !== null && g < t; return { day: h[i][0], spd: own ? g : t, own: own, sr: h[i][9] === null || h[i][9] === undefined ? null : h[i][9] / 1000, avg: h[i][10] || null }; }
    return null;
  };
  // How long until yours sells, in words that were right about 4 times in 5 (22 Dec, Market thread; jj Market says the same):
  // wsSellTime(hours by the sold per day, price asked / usual price (null = unknown), kind: 'g' weapons and armor, 'o' bags, recipes,
  // odds and ends, else things that stack) -> "< 1 h" … "< 7 days", or "Not sure" (4 in 10 of those were still there after a week)
  window.wsSellTime = function (h, r, kind) {
    r = r > 0 ? r : 1.2;
    var T = { g: [[16, 1, '< 1 day'], [16, 1.2, '< 5 days'], [48, 1, '< 7 days']], o: [[16, 1, '< 5 days'], [48, 1, '< 7 days'], [3, 1.2, '< 7 days']] }[kind] ||
      [[1, 1.2, '< 1 h'], [3, 1.6, '< 1 day'], [16, 1, '< 1 day'], [16, 1.2, '< 5 days']];
    for (var i = 0; i < T.length; i++) if (h < T[i][0] && r <= T[i][1] + 1e-9) return T[i][2];
    return 'Not sure';
  };
  // What a craft or flip really brings (22 Dec, board): its usual price, never one lone listing above it.
  // wsUsual(hist, id) -> the middle of the last 7 full days' usual prices (3+ days needed) or null. With an even number of days: the average of the
  // two in the middle, rounded down, as jj Market and Blizzard's hourly file count it (24 Dec, board: one usual price everywhere). Listed on fewer
  // than 3 of those days: the last 7 days it was listed on
  window.wsUsual = function (hist, id) {
    var p = ((hist && hist.items[String(id)]) || []).filter(function (d) { return d[0] < hist.today && d[2]; }), w = p.filter(function (d) { return d[0] >= hist.today - 7; });
    var u = (w.length >= 3 ? w : p.slice(-7)).map(function (d) { return d[2]; }).sort(function (a, b) { return a - b; });
    return u.length >= 3 ? Math.floor((u[(u.length - 1) >> 1] + u[u.length >> 1]) / 2) : null;
  };
  // What a sale really brings (24 Dec, board; jj Market counts the same): on about 1 item in 6 people pay clearly less than the usual price.
  // wsPaid(usual, lows, a day) -> what they pay in percent of it, from the lowest prices of the same days, never under half; null = the usual
  // price itself (90% or more, 2,000 sold a day, how many sell not known, or under 3 days with a price). Tested on real sales. The price job writes the same number (blizzard_prices.py paid)
  window.wsPaid = function (usual, lows, day) {
    var l = lows.slice().sort(function (a, b) { return a - b; }), n = l.length; if (!usual || n < 3 || day === null || day >= 2000) return null;
    var k = Math.max(0.5, Math.pow((l[(n - 1) >> 1] + l[n >> 1]) / 2 / usual, 1 / 3)); return k < 0.9 ? Math.round(k * 100) : null;
  };
  // wsWorth(hist, id) -> the price to count for something you SELL: the usual one, or what people pay for it. Never for what you buy
  window.wsWorth = function (hist, id) {
    var us = window.wsUsual(hist, id); if (!us || hist.neutral) return us;   // (the neutral auction houses: always the usual price)
    var h = hist.items[String(id)], d = h.filter(function (x) { return x[0] < hist.today && x[0] >= hist.today - 7 && x[2]; }), n;
    goneRate(hist, []); n = hist.first === Infinity ? 0 : Math.max(0, hist.today - hist.first - 1);
    var gone = n ? h.reduce(function (a, x) { return a + (x[0] > hist.first && x[0] < hist.today ? x[4] || 0 : 0); }, 0) / n : null;
    var k = window.wsPaid(us, d.map(function (x) { return x[1]; }).filter(Boolean), gone === null ? null : Math.round(gone * 10) / 10);
    return k ? Math.round(us * k / 100) : us;
  };
  // what the hover of a selling price says, where it is not the usual one: 'Usual price 12s 94c, people pay about 10s 74c'
  window.wsWorthSay = function (us, w) {
    var c = function (v) { v = Math.round(v); var g = Math.floor(v / 10000), s = Math.floor(v / 100) % 100, k = v % 100; return [g ? g.toLocaleString('en-US') + 'g' : '', s ? s + 's' : '', k && g < 10 || !v ? k + 'c' : ''].filter(Boolean).join(' '); };
    return us && w && w < us ? 'Usual price ' + c(us) + ', people pay about ' + c(w) : '';
  };
  // wsGone(hist, id) -> our own count of the last 7 full days: {days: how many were counted, n: gone before their time ran out,
  // last: the newest three}. It runs about 4 times TradeSkillMaster's (sellers take things down too), so it only ever says "some may have sold"
  window.wsGone = function (hist, id) {
    var h = ((hist && hist.items[String(id)]) || []).filter(function (d) { return d[0] < hist.today && d[0] >= hist.today - 7 && d[4] !== null && d[4] !== undefined; });
    return { days: h.length, n: h.reduce(function (a, d) { return a + d[4]; }, 0), last: h.slice(-3).map(function (d) { return [d[0], d[4]]; }) };
  };
  // wsHasTsm(hist): did TradeSkillMaster's numbers come at all? wsSells(hist, id) -> true: recorded sales, false: none,
  // or hardly any (Craft finder's Stuck: under 1 in 2 days, or under 15% of its listings), null: not known (no history read, or it came without TradeSkillMaster's numbers)
  window.wsHasTsm = function (hist) {
    if (!hist) return false;
    if (hist.tsmIn === undefined) hist.tsmIn = Object.keys(hist.items).some(function (k) { return !!window.wsTsm(hist, k); });
    return hist.tsmIn;
  };
  window.wsSells = function (hist, id) {
    if (!window.wsHasTsm(hist)) return null;
    var o = window.wsSales(hist, id), t = window.wsTsm(hist, id);
    if (o && o.days >= 3) t = o;
    return !!t && t.spd >= 0.5 && !(t.sr !== null && t.sr < 0.15);
  };
  window.wsSales = function (hist, id) {
    var h = hist && hist.items[String(id)]; if (!hist) return null;
    if (!OWN_SALES) return { days: 0 };
    // full days with sales counted; the first such day of the whole house started part way, so it is left out
    goneRate(hist, []); var first = hist.first;
    if (first === Infinity) return { days: 0 };
    var full = (h || []).filter(function (d) { return d[0] > first && d[0] < hist.today && d[4] !== null; });
    var nDays = Math.max(0, hist.today - first - 1), sold = 0, out = 0, us = [];
    full.forEach(function (d) { sold += d[4]; out += d[5] || 0; if (d[2]) us.push(d[2]); });
    us.sort(function (a, b) { return a - b; });
    return { days: nDays, since: first, spd: nDays ? sold / nDays : 0, sr: sold + out > 0 ? sold / (sold + out) : 0, usual: us.length ? Math.floor((us[(us.length - 1) >> 1] + us[us.length >> 1]) / 2) : null };
  };
  // what is only needed beside today's prices must not hold them up: 2.5 s after those are in, the page goes on without it
  function soon(p, x, or) { return Promise.race([p, x.p.then(function () { return new Promise(function (r) { setTimeout(function () { r(or); }, 2500); }); })]); }
  function siteScan() {
    if (!window.fetch) return Promise.resolve(null);
    var built = +(($('meta[name="ws-prices"]') || {}).content || 0), hs = house(), main = hs === 'us-113';
    var none = Promise.resolve(null);
    var up = main ? fetch('/api/ah/meta').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : none;
    var fah = main ? fetch('/api/fah').then(function (r) { return r.ok ? r.text() : null; }).then(function (t) { return t && fahFile(t); }).catch(function () { return null; }) : none;
    var x = prices(hs), bliz = x.p.then(function (t) { return t && blizFile(t, houseKey(hs)); }).catch(function () { return null; });
    return Promise.all([soon(up, x, null), soon(fah, x, null), bliz, soon(houseList(), x, {})]).then(function (r) {
      var m = r[0] && r[0].at ? r[0] : null, upT = m ? (m.scan || Math.floor(m.at / 1000)) : 0;
      if (r[2] && r[2].ladder) { BOOK = { asOf: r[2].asOf, items: r[2].units, ladder: r[2].ladder, usual: r[2].usual, worth: r[2].worth }; try { dispatchEvent(new Event('ws-ladder')); } catch (e) {} }
      var fac = houseFac(r[3], hs) || 'H', name = houseLabel(r[3], hs);
      // Blizzard's own data first (it also has suffix prices), unless Forever AH is over 2 hours newer
      var f = r[2] && !(r[1] && r[1].asOf > r[2].asOf + 7200) ? { x: r[2], src: 'bliz', name: 'Blizzard (' + FNAME[fac] + ' site scan).lua' } : r[1] ? { x: r[1], src: 'fah', name: FAH_SCAN } : null;
      if (f && f.x.asOf >= upT && !(main && built && f.x.asOf < built)) {
        ls.set('ws.site', JSON.stringify({ scan: f.x.asOf, at: f.x.asOf * 1000, src: f.src, house: hs, name: name })); drawDots();
        return { key: 'ah', name: f.name, at: f.x.asOf * 1000, data: new TextEncoder().encode(f.x.text).buffer };
      }
      if (!m || (m.scan && built && m.scan < built)) { ls.set('ws.site', ''); return null; }   // the pages' own prices are newer
      ls.set('ws.site', JSON.stringify(m)); drawDots();
      return fetch('/api/ah').then(function (r) { return r.ok ? r.arrayBuffer() : null; })
        .then(function (buf) { return buf && { key: 'ah', name: SITE_SCAN, at: m.at, data: buf }; })
        .catch(function () { return f && { key: 'ah', name: f.name, at: f.x.asOf * 1000, data: new TextEncoder().encode(f.x.text).buffer }; });
    }).catch(function () { return null; });
  }
  // AH prices for this page: your own scan, or the site's prices for your auction house when you have none. Once the
  // site knows your auction house (found from your scan, or picked), Blizzard's hourly data for it wins over a scan
  // of yours that is over an hour older. While the site's can't be reached your own scan is used; theirs follow when they come.
  function feedAh() {
    var k = KINDS[0], info = meta().ah;
    if (!info) return siteScan().then(function (rec) { if (rec && !meta().ah) feed(k, rec); });
    var own = getRec('ah'), fromSite = function () { return siteScan().then(function (rec) { if (rec) feed(k, rec); }); };
    if (!ls.get('ws.houseBy')) return own.then(function (rec) { if (!rec) return fromSite(); siteScan(); feed(k, rec); });   // siteScan: the cheapest listings (wsCurve)
    return own.then(function (mine) {
      if (!mine) return fromSite();
      var t = mine.mod || mine.at, fed = false, use = function (rec) { fed = true; feed(k, rec); };
      return Promise.race([
        siteScan().then(function (site) { if (site && /^blizzard/i.test(site.name) && site.at > t + 3600e3) use(site); else if (!fed) use(mine); }),
        prices(house()).offP.then(function () { if (!fed) use(mine); })]);
    });
  }
  // Which auction house a scan you load comes from: its prices against the cheapest price of ~300 common items in
  // every house (/api/blizfp). The middle gap must be small and clearly smaller than the next house's.
  function houseFromScan(rec) {
    if (!window.WFAH || !WFAH.parse || !window.fetch || ls.get('ws.houseChk') === String(rec.at)) return;
    ls.set('ws.houseChk', String(rec.at));
    var own; try { own = WFAH.parse(new Uint8Array(rec.data)); } catch (e) { return; }
    if (!own || !own.p) return;
    Promise.all(['us', 'eu'].map(function (r) {
      return fetch('/api/blizfp?r=' + r).then(function (x) { return x.ok ? x.text() : ''; }).catch(function () { return ''; }).then(function (t) { return [r, t]; });
    })).then(function (all) {
      var res = [];
      all.forEach(function (rt) {
        var L = rt[1].split('\n'), ids = (L[1] || '').split(',').slice(1);
        L.slice(2).forEach(function (l) {
          var f = l.split(','), d = []; if (f[0] !== 'f') return;
          for (var i = 0; i < ids.length; i++) { var p = +f[i + 2], o = own.p[ids[i]]; if (p > 0 && o && o[0] > 0) d.push(Math.abs(Math.log(o[0] / p))); }
          if (d.length >= 50) { d.sort(function (a, b) { return a - b; }); res.push({ h: rt[0] + '-' + f[1], m: d[d.length >> 1] }); }
        });
      });
      res.sort(function (a, b) { return a.m - b.m; });
      if (!res.length || res[0].m > 0.15 || (res[1] && res[1].m < res[0].m * 1.5)) return;
      var was = house(), by = ls.get('ws.houseBy');
      ls.set('ws.house', res[0].h); ls.set('ws.houseBy', 'scan');
      if (was !== res[0].h) try { dispatchEvent(new Event('ws-house')); } catch (e) {}
      if (was !== res[0].h || by !== 'scan') houseList().then(function (l) {
        toast('Your scan is from the <b>' + esc(houseLabel(l, res[0].h)) + '</b>. Hourly prices from Blizzard now follow it.');
        drawPop(); factionNote();
      });
    });
  }
  window.wsHouse = { get: house, fromScan: houseFromScan };   // (tests)
  // window.wsAhFed: settles once the first auction prices this page gets from the site are handed over (or none come), so a page
  // can show its price lists once instead of drawing them twice (page jumps, site speed 6 Dec)
  // (true = prices were handed over and the page is reading them; false = there are none, only on a copy of the site on your own
  // computer; it stays open while today's prices are on their way or can't be reached)
  var ahFed, ahGiven = false; window.wsAhFed = new Promise(function (r) { ahFed = r; });
  // wsAhReady(draw, scan): draw() once a page may draw with the prices it holds without a new file: there are none to come, or today's
  // can't be reached and the ones it kept from your last visit are under a day old (scan() = when those were taken, 0 = it keeps none)
  window.wsAhReady = function (draw, scan) {
    window.wsAhFed.then(function (got) { if (!got) draw(); });
    prices(house()).offP.then(function () { if (scan && scan() > Date.now() / 1000 - 86400) { pxFull(); draw(); } });
  };
  // the file handed over could not be read: today's prices from the site instead (once), draw() when there are none
  var again = false;
  window.wsFeedSite = function (draw) {
    if (again) return; again = true;
    siteScan().then(function (rec) { if (rec) feed(KINDS[0], rec); else if (draw) draw(); });
  };
  // wsDays(house, draw): the days behind today's prices, which must not hold those up. draw(hist) when they are there within 1.5 s of
  // the prices; else draw(undefined) = still loading, and draw(hist) once they come (null = they can't be had)
  window.wsDays = function (hs, draw) {
    hs = hs || house(); var there = false;
    window.wsHist(hs).then(function (h) { there = true; draw(h || null); });
    Promise.race([prices(hs).p, prices(hs).offP]).then(function () { setTimeout(function () { if (!there) draw(undefined); }, 1500); });
  };
  window.wsPxState = function (hs) { var x = PX[hs || house()]; return !x || x.st === 'held' ? 'wait' : x.st; };   // 'wait', 'in', 'off', 'none'
  // prices are in but the page never drew (a script failed): show it anyway
  window.wsAhFed.then(function () { setTimeout(function () { unwait('.ws-wait'); }, 15000); });
  function autoFeed() {
    var m = meta(), ahHere = false;
    KINDS.forEach(function (k) {
      var info = m[k.key];
      if (k.key === 'ah' && targetsHere(k).length) { ahHere = true; var fedNow = function () { ahFed(ahGiven); }; Promise.resolve(feedAh()).then(fedNow, fedNow); return; }
      if (!info || !targetsHere(k).length) return;
      var always = k.always || (k.alwaysOn || []).some(function (sel) { return $(sel); });
      if (!always && +ls.get(fedKey(k.key)) >= info.at) return;   // this page already has this file
      getRec(k.key).then(function (rec) { if (rec) feed(k, rec); });
    });
    if (!ahHere) ahFed();
  }

  // Phones and tablets (board, 23 Dec: "the answer comes before the settings"): what you pick first stays, the other settings fold into one line, "Filters",
  // that says what is on. In the page: <button class="ws-fb" data-none="words when nothing is on"><b>Filters</b><span></span></button>; all that follows it in the same box folds (.ws-stay doesn't; in a list's filter box, the rows under it too).
  // data-say on a setting = its words ({v} = its value or label): a box or button speaks while it is on, a select or number away from data-def (or
  // its first value), a group of buttons names the lit ones unless that is the first or data-def (data-say-first: the first too; data-say-all: unless all are lit). Wider screens show it all.
  // "How it works" (.ws-how) opens the page's steps the same way.
  function lit(b) { return b.getAttribute('aria-pressed') === 'true' || b.classList.contains('on') || b.classList.contains('has'); }
  function words(el) {
    if (el.closest('[hidden]') || (el.dataset.sayIf && !($(el.dataset.sayIf) || {}).value)) return '';
    var t = el.dataset.say || '{v}', v = '';
    if (el.type === 'checkbox') return el.checked ? t : '';
    if (el.tagName === 'BUTTON') return lit(el) ? t.replace('{v}', el.textContent.trim()) : '';
    if (el.tagName === 'SELECT') { if (el.selectedIndex < 0 || el.value === (el.dataset.def || (el.options[0] || {}).value)) return ''; v = el.options[el.selectedIndex].text; }
    else if (el.tagName === 'INPUT') { if (!el.value || el.value === el.dataset.def) return ''; v = el.value; }
    else {
      var bs = [].slice.call(el.querySelectorAll('button')), on = bs.filter(lit), name = function (b) { var c = b.cloneNode(true); [].forEach.call(c.querySelectorAll('.n, small, i'), function (x) { x.remove(); }); return c.textContent.trim(); };
      if (!on.length || ('sayAll' in el.dataset ? on.length === bs.length : on[0] === bs[0] && !('sayFirst' in el.dataset))) return '';
      if (on[0].dataset.v && on[0].dataset.v === el.dataset.def) return '';
      v = on.map(name).join(', ');
    }
    return t.replace('{v}', /^\{v\}/.test(t) || !/^[A-Z][a-z]/.test(v) ? v : v.charAt(0).toLowerCase() + v.slice(1));
  }
  function foldLine() {
    var h = $('.ws-how'), b = $('.ws-fb'); if (h) h.setAttribute('aria-expanded', document.documentElement.classList.contains('ws-how-on')); if (!b) return;
    var l = [].slice.call((b.closest('.hq-flt') || b.parentNode).querySelectorAll('[data-say]')).filter(function (el) { return b.compareDocumentPosition(el) & 4; }).map(words).filter(Boolean), t = l.join(' · ') || b.dataset.none || '', s = b.querySelector('span');
    if (s.textContent !== t) s.textContent = t;
    b.setAttribute('aria-expanded', document.documentElement.classList.contains('ws-fold-on'));
  }
  (function () {
    // what you opened is open again on your next visit to that page
    var foldKey = function (c) { return c + ':' + location.pathname.split('/')[1]; };
    ['ws-fold-on', 'ws-how-on'].forEach(function (c) { if (ls.get(foldKey(c)) === '1') document.documentElement.classList.add(c); });
    var foldQ = 0, foldAsk = function () { if (!foldQ) foldQ = requestAnimationFrame(function () { foldQ = 0; foldLine(); }); };
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.ws-fb, .ws-how'); if (!b) return;
      var c = b.classList.contains('ws-fb') ? 'ws-fold-on' : 'ws-how-on', on = document.documentElement.classList.toggle(c);
      b.setAttribute('aria-expanded', on); ls.set(foldKey(c), on ? '1' : '0');
    });
    // the Level route's race, class, spec and start: one line once the site knows your character, open before that (its first step)
    var routeYou = function () {
      var pk = /^\/level-route\//.test(location.pathname) && $('#you > .pick'), st = pk && $('.wf-head > .wf-start'); if (!pk || $('.ws-fb', pk)) return;
      ['race', 'cls', 'spec'].forEach(function (i) { var e = $('#' + i); if (e) { e.dataset.say = ''; e.dataset.def = '-'; } });
      pk.insertAdjacentHTML('afterbegin', '<button type="button" class="ws-fb"><b>You</b><span></span></button>');
      if (st) st.insertAdjacentHTML('beforebegin', '<button type="button" class="ws-how" aria-expanded="false">How it works</button>');
      var c = window.WFCHAR ? WFCHAR.get() : {}; if (!c.cls && !ls.get(foldKey('ws-fold-on'))) document.documentElement.classList.add('ws-fold-on');
      var sb = $('#startBtn'), nb = $('#nbody'); if (sb && nb && matchMedia('(max-width: 899px)').matches) nb.after(sb);   // (three buttons broke into two rows before the first task)
    };
    var foldGo = function () { routeYou(); foldLine(); ['input', 'change', 'click'].forEach(function (t) { document.addEventListener(t, foldAsk); }); new MutationObserver(foldAsk).observe($('.ws-main') || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', foldGo); else foldGo();
  })();

  // Load again after /reload in game: browsers send no change event when the file picked is the same one as last time,
  // so a second load did nothing until the page was refreshed (Jun, 3 Dec). Clear a file input as its picker opens.
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var lab = t.closest('label'), inp = t.closest('input[type=file]') || (lab && (lab.htmlFor ? document.getElementById(lab.htmlFor) : lab.querySelector('input[type=file]')));
    if (inp && inp.type === 'file') try { inp.value = ''; } catch (e2) {}
  }, true);
  // a file picked in a tool's own Load button is kept for the other pages too
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (feeding || !el || el.type !== 'file' || !BY_INPUT[el.id] || !el.files) return;
    Array.prototype.forEach.call(el.files, function (f) {
      save(f, BY_INPUT[el.id]).then(function (rec) { if (rec) ls.set(fedKey(rec.key), String(rec.at)); });
    });
  }, true);

  // ---- header: dots + menu ----
  function siteMeta() { try { return JSON.parse(ls.get('ws.site') || 'null'); } catch (e) { return null; } }
  var short = function (ms) { return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
  // Sell spare mats reads results the Profession leveling planner works out: keep them fresh in the background,
  // but only once bags are loaded (a first visit has nothing to work out, and the planner page is over 1 MB).
  var framed = false;
  function needFrame() {
    var need = document.documentElement.dataset.wsNeeds, m = meta();
    if (framed || !need || window.top !== window || !(m.snap || m.tsm) || !document.body) return;
    framed = true;
    var f = document.createElement('iframe');
    f.src = need; f.hidden = true; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.loading = 'eager';
    setTimeout(function () { document.body.appendChild(f); }, 400);
  }
  // ---- addon update notice (4 Dec): the version that wrote a save file vs the newest download on this site ----
  // since: files from before the addon saved its version are older than this one
  var ADDONS = { snap: { name: 'jj Snapshot', info: '/downloads/GearSnapshot.json', zip: '/downloads/GearSnapshot.zip', since: '1.14' },
                 guide: { name: 'jj Guide', info: '/downloads/JunhotsGuide.json', zip: '/downloads/JunhotsGuide.zip' } };
  function addonVer(data) {   // saved at the top level of the file: ["addon"] = "1.14" (older guide files: in its "site" table); no tab in front since 12.x
    var t = new TextDecoder('latin1').decode(new Uint8Array(data)), m = /^\s?\["addon"\] = "(\d[\d.]*)"/m.exec(t) || /^\s\s\["addon"\] = "(\d[\d.]*)"/m.exec(t);
    return m ? m[1] : '';
  }
  function cmpVer(a, b) {
    var x = String(a).split('.'), y = String(b).split('.');
    for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (+x[i] || 0) - (+y[i] || 0); if (d) return d; }
    return 0;
  }
  var newest = null, asking = false, verRead = {};
  function newestVers() {   // the newest versions, asked once an hour (kept for this browser tab)
    if (newest || asking) return;
    try { var c = JSON.parse(sessionStorage.getItem('ws.addons') || 'null'); if (c && Date.now() - c.at < 36e5) { newest = c.v; return; } } catch (e) {}
    asking = true;
    var v = {};
    Promise.all(Object.keys(ADDONS).map(function (k) {
      return fetch(ADDONS[k].info, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && j.addon) v[k] = String(j.addon); }, function () {});
    })).then(function () {
      newest = v; asking = false;
      try { sessionStorage.setItem('ws.addons', JSON.stringify({ at: Date.now(), v: v })); } catch (e) {}
      drawDots();
    });
  }
  function updateTag(key, i) {
    var a = ADDONS[key]; if (!a || !i) return '';
    if (i.ver === undefined) {   // stored before the site read versions: read it once from the stored file
      if (!verRead[key]) { verRead[key] = 1; getRec(key).then(function (r) { if (r && r.data) { var m = meta(); if (m[key]) { m[key].ver = addonVer(r.data); setMeta(key, m[key]); drawDots(); } } }).catch(function () {}); }
      return '';
    }
    newestVers();
    var cur = newest && newest[key];
    if (!cur || (i.ver ? cmpVer(i.ver, cur) >= 0 : !a.since || cmpVer(cur, a.since) < 0)) return '';
    // the site only sees the save file, not the AddOns folder: a file saved by the old version can also mean the new one is
    // installed but the game hasn't saved since. Say both, in place (5 Dec: Jun saw "Update" right after an install)
    return '<a class="ws-upd" href="' + a.zip + '" download title="' + esc('Your ' + a.name + ' file was saved by ' + (i.ver || 'an older version') + '. Get ' + cur + ': unzip it into Interface\\AddOns, then restart WoW.') + '"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 11.5v2h11v-2"/></svg><span>' +
      esc(a.name + ' ' + cur) + '</span><em>Get</em></a>' +
      '<small class="ws-updh" title="' + esc('Already installed ' + cur + '? The game writes the new file when you /reload or log out. Then load your game files here again.') + '">Have it? /reload, load again</small>';
  }
  function drawDots() {
    var m = meta(), n = KINDS.filter(function (k) { return m[k.key]; }).length;
    document.querySelectorAll('.ws-dots').forEach(function (d) {
      d.innerHTML = KINDS.map(function (k) { return '<i class="' + (m[k.key] ? 'on' : '') + '"></i>'; }).join('');
    });
    document.querySelectorAll('[data-ws-files]').forEach(function (b) { b.title = n + ' of ' + KINDS.length + ' game files loaded'; b.setAttribute('aria-label', 'Load game files'); });
    if (document.readyState !== 'loading') { syncChar(); factionNote(); startHere(); homeTop(); homeNow(); needFrame(); }   // all depend on which files are loaded
    // side panel: one line per file. Backups (TSM, Questie, Shortest Path) only when jj Snapshot is not loaded.
    // AH prices: the age of the prices the pages use: Blizzard's hourly prices for your auction house, or your own scan
    // when it is newer (same rule as feedAh).
    var saved = function (i) { return i.mod || i.at; }, shown = KINDS.filter(function (k) { return k.quiet ? !!m[k.key] : !k.backup || (m[k.key] && !m.snap); });
    var gone = PX[house()] && PX[house()].st === 'off', sm = siteMeta(), own = m.ah, bt = gone ? 0 : Math.max(houseT(), sm && sm.house === house() && sm.scan ? sm.scan * 1000 : 0), site = bt && (!own || (ls.get('ws.houseBy') && bt > saved(own) + 3600e3)), late = bt && Date.now() - bt > 3 * 3600e3;
    var newest = Math.max.apply(null, shown.map(function (k) { return m[k.key] && !(k.key === 'ah' && site) ? saved(m[k.key]) : 0; }));
    var age = function (ms) { return new Date(ms).toDateString() === new Date().toDateString() ? new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : short(ms); };
    document.querySelectorAll('.ws-fstat').forEach(function (el) {
      el.innerHTML = shown.map(function (k) {
        var i = m[k.key], ah = k.key === 'ah', t = ah && site ? bt : i ? saved(i) : 0;
        var old = ah && site ? late : i && newest - saved(i) > 864e5;
        // one of our addons a day+ behind the other files: the game saved the others since, so it is off in game (16 Dec, Jun:
        // "Your character" still 6 Dec after loading: jj Snapshot was unticked in AddOns and /reload never wrote it). Say so in place.
        var off = old && !ah && ADDONS[k.key];
        var tip = ah && site ? 'Hourly prices for your auction house, updated ' + when(bt) + (late ? '. No new prices for 3+ hours.' : '. Nothing to load.')
          : off ? 'The game saved your other addons on ' + when(newest) + ' but ' + ADDONS[k.key].name + ' last on ' + when(t) + ': it is probably turned off. On the character screen open AddOns, tick ' + ADDONS[k.key].name + ', log in or /reload, then load your game files again.'
          : old ? k.file + ' is older than your other files. In game /reload, then load it again.' : i ? k.file + ', saved ' + when(t) : ah && gone ? 'Today\'s prices can\'t be reached right now' : k.file + ': not loaded';
        return '<div class="' + (t ? 'ok' : '') + (old ? ' old' : '') + '" title="' + esc(tip) + '"><i></i><span>' + esc(k.label) + '</span><em>' +
          (t ? esc(age(t)) : ah && gone ? 'not reached' : 'not loaded') + '</em></div>' + (off ? '<small class="ws-updh ws-off" title="' + esc(tip) + '">' + esc(ADDONS[k.key].name) + ' looks turned off: tick it in AddOns, then /reload</small>' : updateTag(k.key, i));
      }).join('');
    });
  }
  var when = function (ms) { return new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  function drawPop() {
    var pop = $('#wsPop'), m = meta(), site = siteMeta();
    var dname = ls.get('ws.dir');
    var stat = KINDS.filter(function (k) { return k.quiet ? !!m[k.key] : !k.backup || (m[k.key] && !m.snap); }).map(function (k) {
      var i = m[k.key];
      return '<span class="ws-st' + (i ? ' ok' : '') + '">' + (i ? '✓ ' + esc(k.label) + ', ' + esc(when(i.at)) : '– ' + esc(k.label) + ': in game, ' + esc(k.pre)) + '</span>';
    }).join('');
    // "Pick WoW folder" (a linked folder) is gone (24 Nov, Jun): Chrome refuses folders inside Program Files, where most
    // people have WoW. Picking the WTF folder works everywhere. Browsers that already linked a folder keep it.
    // A phone or tablet can't hold the files (23 Dec): the auction house comes first there, then where to load them; picking files is one tap further.
    var touch = matchMedia('(hover: none) and (pointer: coarse)').matches, pick = '<label class="ws-fbtn main ws-big">Pick WTF folder<input type="file" webkitdirectory data-ws-dir></label>',
      stats = Object.keys(m).length ? '<div class="ws-fstats">' + stat + '</div>' : '';
    var top = touch
      ? '<div class="ws-fold"><b>Your character and bags</b><p>Your WoW files are on your gaming PC. Load them there: they stay in that browser.</p>' + stats + '</div>'
      : FSA && dname
      ? '<div class="ws-fold"><b>WoW folder linked</b> <code>' + esc(dname) + '</code><div class="ws-fstats">' + stat + '</div>' +
        '<button type="button" class="ws-fbtn main ws-big" data-ws-refresh>↻ Refresh</button> <span class="ws-hint">after /reload in game</span></div>'
      : '<div class="ws-fold"><b>Load your WoW files</b><p>Pick the <code>WTF</code> folder inside <code>_forever_</code>. Do it again after /reload in game.</p>' +
        pick + stats + '</div>';
    var by = ls.get('ws.houseBy');
    var hs = '<div class="ws-house"><label><b>Your auction house</b> <select data-ws-house><option>' + esc(house()) + '</option></select></label>' +
      '<span class="ws-hint">' + (by === 'scan' ? 'Found from your scan.' : by ? 'Picked by you.' : touch ? 'Pick the one you play on.' : 'Load a scan once and the site finds it.') + ' Prices update hourly from Blizzard.</span>' +
      '<span class="ws-hint" data-ws-status></span></div>';
    top = touch ? hs + top : top + hs;
    siteStatus().then(function (st) {
      var el = $('[data-ws-status]', pop); if (!el || !st) return;
      var mine = st.down.indexOf(house()) >= 0;
      houseList().then(function (l) {
        el.textContent = (st.patch ? 'Patch ' + st.patch + '. ' : '') + (st.late ? 'No new prices for 3+ hours.' : mine ? 'Your auction house has had no new prices for 2+ hours: its servers may be down.'
          : st.down.length ? 'No new prices (servers may be down): ' + st.down.map(function (h) { return houseLabel(l, h, true) + (h.indexOf('eu') === 0 ? ' (EU)' : ''); }).join(', ') + '.' : 'All servers are up.');
      });
    });
    houseList().then(function (l) {
      var sel = $('[data-ws-house]', pop); if (!sel) return;
      var order = { H: 0, A: 1, N: 2 }, cur = house(), rk = function (k) { return { PvP: 0, Normal: 1 }[RULES[k]] === undefined ? 2 + (+k > 121) : { PvP: 0, Normal: 1 }[RULES[k]]; };
      sel.innerHTML = [['us', 'US'], ['eu', 'Europe']].map(function (rg) {
        var r = l[rg[0]]; if (!r) return '';
        var ks = Object.keys(r.h).sort(function (a, b) { return (rk(a) - rk(b)) || (order[r.h[a][1]] - order[r.h[b][1]]); });
        return '<optgroup label="' + rg[1] + '">' + ks.map(function (k) { var h = rg[0] + '-' + k;
          return '<option value="' + h + '"' + (h === cur ? ' selected' : '') + '>' + esc(houseLabel(l, h, true)) + '</option>'; }).join('') + '</optgroup>';
      }).join('') || '<option>' + esc(cur) + '</option>';
    });
    pop.innerHTML = top + '<details class="ws-single"><summary>' + (touch ? 'Load files on this device<a class="ws-hlp" href="/setup/">Help</a>' : 'Single files') + '</summary>' + (touch ? '<div class="ws-fold">' + pick + '</div>' : '') + KINDS.map(function (k) {
      var i = m[k.key];
      return '<div class="ws-frow"><div><b>' + esc(k.label) + '</b> <code>' + esc(k.file) + '</code></div>' +
        '<span class="ws-acts2"><label class="ws-fbtn main">Load<input type="file" accept=".lua,.bak,text/plain" multiple data-ws-kind="' + k.key + '"></label>' +
        (k.noCopy ? '' : '<button type="button" class="ws-fbtn" data-wf-copy="' + k.key + '">Copy path</button>') + '</span>' +
        '<span class="ws-st' + (i ? ' ok' : '') + '">' + (i ? '✓ ' + esc(i.name) + ', ' + esc(when(i.at)) :
          (k.key === 'ah' && site ? 'Using the site\'s prices for the ' + esc(site.name || 'Horde auction house') + ' from ' + esc(when(site.scan ? site.scan * 1000 : site.at)) + '.' : 'Not loaded. In game: ' + esc(k.pre))) + '</span></div>';
    }).join('') +
      '</details>';
    var tail = [touch ? '' : 'Files stay in this browser. <a href="/setup/">Help</a>', dname && FSA ? '<button type="button" data-ws-unlink>Unlink folder</button>' : '',
      Object.keys(m).length ? '<button type="button" data-ws-forget>Forget my files</button>' : ''].filter(Boolean).join(' · ');
    if (tail) pop.insertAdjacentHTML('beforeend', '<div class="ws-tip">' + tail + '</div>');
    // each file input listens itself (not the menu): the menu can be redrawn while the file picker is open, and the
    // picked files then arrive on an input that is no longer in the page (Jun 4 Dec: loads worked only after a refresh)
    pop.querySelectorAll('input[type=file]').forEach(function (inp) { inp.addEventListener('change', popFile); });
  }
  function popFile(e) {
    var inp = e.currentTarget; e.stopPropagation();
    var files = Array.prototype.slice.call(inp.files || []); inp.value = '';
    if (!files.length) return;
    if (inp.hasAttribute('data-ws-dir')) pickedFolder(files); else loadPicked(files, inp.dataset.wsKind);
  }
  // the note after loading: what is loaded, not the file's name; the note's own dot says it worked, so no tick
  // (board 22 Dec). "Your character is loaded." / "Your character and auction prices are loaded."
  function loadedTxt(says) {
    var a = says.filter(function (x, i) { return says.indexOf(x) === i; }), last = a[a.length - 1];
    if (!a.length) return 'Nothing new to load.';
    return 'Your ' + esc(a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + last : last) + (a.length > 1 || /s$/.test(last) ? ' are' : ' is') + ' loaded.';
  }
  var toastT;
  function toast(msg, err) {
    var t = $('#wsToast');
    if (!t) { t = document.createElement('div'); t.id = 'wsToast'; t.className = 'ws-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.className = 'ws-toast' + (err ? ' err' : ''); t.innerHTML = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 6000);
  }
  function loadPicked(files, fallback) {
    var says = [], here = true, bad = [];
    return Array.prototype.reduce.call(files, function (p, f) {
      return p.then(function () {
        return save(f, fallback).then(function (rec) {
          if (!rec) { bad.push(f.name); return; }
          var k = kindOf(rec.name, rec.key), used = feed(k, rec);
          says.push(k.say); if (!used) here = false;
        });
      });
    }, Promise.resolve()).then(function () {
      toast((says.length ? (here ? loadedTxt(says) : loadedTxt(says).replace(/\.$/, ', for the pages that use ' + (/ are loaded/.test(loadedTxt(says)) ? 'them.' : 'it.'))) + (bad.length ? '<br>' : '') : '') +
        bad.map(function (n) { return esc(n) + ' is not a file this site reads.'; }).join('<br>'), bad.length > 0);
      drawPop();
    }, loadFailed);
  }

  function downNote() {
    if (sessionStorage && sessionStorage.getItem('ws.downNote')) return;
    siteStatus().then(function (st) {
      if (!st || st.down.indexOf(house()) < 0) return;
      try { sessionStorage.setItem('ws.downNote', '1'); } catch (e) {}
      toast('No new prices from your auction house for 2+ hours: its servers may be down. Prices shown are older.');
    });
  }
  // Level 1-60 route page: a line for the jj Guide addon (assets/guide.js), next to Quests and Flights
  function guidePage() {
    var q = $('#qStat'); if (!q || $('#guideFile')) return;
    var sp = document.createElement('span'); sp.id = 'gStat'; sp.hidden = true;
    var inp = document.createElement('input'); inp.id = 'guideFile'; inp.className = 'fin'; inp.type = 'file'; inp.tabIndex = -1; inp.setAttribute('aria-hidden', 'true'); inp.accept = '.lua,.bak,text/plain';
    var sum = $('#sum'); q.parentNode.insertBefore(sp, sum && sum.parentNode === q.parentNode ? sum : null); q.parentNode.appendChild(inp);
    var sc = document.createElement('script'); sc.src = '/assets/guide.js'; document.head.appendChild(sc);
  }
  function init() {
    try { guidePage(); } catch (e) {}
    drawDots();
    siteStatus().then(function () { drawDots(); });
    try { downNote(); } catch (e) {}
    patchNotes();
    ownerNudge();
    try { movedNote(); } catch (e) {}
    addEventListener('storage', function (e) { if (e.key === 'wf-char' || e.key === 'ws.files') { factionNote(); startHere(); } });
    // phones: the tabs scroll sideways, so bring the current one into view
    document.querySelectorAll('.ws-tabs [aria-current], .ws-sub [aria-current]').forEach(function (a) {
      var box = a.parentElement, x = a.offsetLeft - (box.clientWidth - a.offsetWidth) / 2;
      if (box.scrollWidth > box.clientWidth) box.scrollLeft = Math.max(0, x);
    });
    // side panel: full or icons only (remembered; the <head> script applies it before the page is drawn)
    var min = $('.ws-min');
    if (min) min.addEventListener('click', function () {
      var on = document.documentElement.classList.toggle('ws-mini');
      ls.set('ws.side', on ? 'mini' : 'full');
      min.title = min.ariaLabel = on ? 'Make the menu bigger' : 'Make the menu smaller';
    });
    // site search (4 Dec): /assets/search.js on the first click on Search, or "/" or Ctrl+K anywhere
    var srch = function (from) {
      if (window.WSSEARCH) return WSSEARCH.open(from);
      if (srch.busy) return; srch.busy = 1;
      var sc = document.createElement('script'); sc.src = '/assets/search.js';
      sc.onload = function () { srch.busy = 0; if (window.WSSEARCH) WSSEARCH.open(from); }; sc.onerror = function () { srch.busy = 0; sc.remove(); };
      document.head.appendChild(sc);
    };
    document.addEventListener('click', function (e) { var b = e.target.closest('[data-ws-search]'); if (b) { e.preventDefault(); srch(b); } });
    addEventListener('keydown', function (e) {
      var t = e.target, typing = t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName));
      if ((e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K'))) { e.preventDefault(); srch(); }
    });
    var cur = $('.ws-snav [aria-current]');
    if (cur) { var sn = cur.parentElement; if (cur.offsetTop + cur.offsetHeight > sn.clientHeight) sn.scrollTop = cur.offsetTop - sn.clientHeight / 2; }
    var pop = $('#wsPop'), btns = document.querySelectorAll('[data-ws-files]');
    if (btns.length && pop) {
      var from = null;
      var place = function () {
        var r = from.getBoundingClientRect();
        if (from.closest('.ws-side')) { pop.style.left = (r.right + 10) + 'px'; pop.style.right = 'auto'; pop.style.top = 'auto'; pop.style.bottom = Math.max(8, innerHeight - r.bottom) + 'px'; }
        else { pop.style.left = 'auto'; pop.style.right = '12px'; pop.style.bottom = 'auto'; pop.style.top = (r.bottom + 8) + 'px'; }
      };
      var open = function (v, b) {
        if (v) { from = b || from || btns[0]; drawPop(); place(); }
        pop.hidden = !v;
        btns.forEach(function (x) { x.setAttribute('aria-expanded', String(v && x === from)); });
      };
      btns.forEach(function (b) { b.addEventListener('click', function () { open(pop.hidden || from !== b, b); }); });
      // "Load your game files" on the home page
      document.addEventListener('click', function (e) {
        var a = e.target.closest('[data-ws-open-files]'); if (!a) return;
        e.preventDefault();
        var vis = Array.prototype.filter.call(btns, function (x) { return x.offsetParent; })[0] || btns[0];
        open(true, vis);
      });
      document.addEventListener('click', function (e) {
        if (!pop.hidden && !e.target.closest('#wsPop') && !e.target.closest('[data-ws-files]') && !e.target.closest('[data-ws-open-files]') && !e.target.closest('#wf-path')) open(false);
      });
      addEventListener('keydown', function (e) { if (e.key === 'Escape') open(false); });
      addEventListener('resize', function () { if (!pop.hidden) place(); });
      pop.addEventListener('change', function (e) {
        var hsel = e.target.closest('[data-ws-house]');
        if (hsel) {
          e.stopPropagation(); ls.set('ws.house', hsel.value); ls.set('ws.houseBy', 'pick');
          if (targetsHere(KINDS[0]).length) feedAh();
          drawPop(); factionNote(); try { dispatchEvent(new Event('ws-house')); } catch (e2) {} return;
        }
      });
      pop.addEventListener('click', function (e) {
        if (e.target.closest('[data-ws-link]')) { linkFolder(); return; }
        if (e.target.closest('[data-ws-refresh]')) { refreshFolder(); return; }
        if (e.target.closest('[data-ws-unlink]')) { unlinkFolder(); return; }
        if (e.target.closest('[data-ws-forget]')) {
          delAll().then(function () { dirRec = null; ls.set('ws.dir', ''); ls.set('ws.files', '{}'); try { localStorage.removeItem('wf-ah'); } catch (e) {} drawDots(); drawPop(); toast('Your game files were removed from this browser.'); });
        }
      });
    }
    needFrame();
  }
  // ---- Alliance players: the site's prices (and census) are Horde's. Race comes from My character / jj Snapshot ----
  var ALLIANCE = [1, 3, 4, 7, 11, 22, 25, 29, 30, 32, 34, 37, 95];
  function myChar() { try { return JSON.parse(ls.get('wf-char') || '{}') || {}; } catch (e) { return {}; } }
  // Your race, only when you picked it or a game file said so (23 Dec): Dungeons, Level route and Gear upgrades open on an Orc
  // Warrior, and that first pick was kept as if it were yours, so every page then took a new visitor for Horde.
  // -> {id, name, key (the route's name), fac: 'A' | 'H'} or null
  var RACES = [[1, 'Human'], [2, 'Orc'], [3, 'Dwarf'], [4, 'Night Elf', 'NightElf'], [5, 'Undead'], [6, 'Tauren'], [7, 'Gnome'], [8, 'Troll'],
    [95, 'High Order Skyborne', 'SkyborneA'], [96, 'Windshaper Skyborne', 'SkyborneH']];
  // ---- what players really wear: the weekly count from Blizzard's character pages (scripts/worn_enchants.py, kept by the Worker, the file on the
  // site is the first one). wsWorn() -> promise of null or the count with share(name, side): how many of 100 of that side's players have the
  // enchant, armor kit or scope of that recipe on, on the piece that has it most (one player can wear a kit on four). A cell = class * 6 + band
  var WORNP;
  window.wsWorn = function () {
    var get = function (u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && j.e && j.n > 0 ? j : null; }).catch(function () { return null; }); };
    return WORNP || (WORNP = get('/api/worn').then(function (j) { return j || get('/enchants/data/worn.json'); }).then(function (j) {
      if (j) j.share = function (name, side) {
        var A = side === 'A', w = j.weight.map(function (x, i) { return j.seen[i] ? x * (A ? 100 - j.horde[i] : j.horde[i]) : 0; }), all = w.reduce(function (a, b) { return a + b; }, 0) || 1, top = { pct: 0, slot: '', cls: [] };
        for (var k in j.e) { var c = k.split('|'); if (c[0] !== name) continue; var v = j.e[k], p = 0, by = {};
          for (var i = 0; i < v.length; i += 2) if (w[v[i]]) { var q = 100 * w[v[i]] * v[i + 1] / j.seen[v[i]] / all, n = j.classes[Math.floor(v[i] / 6)]; p += q; by[n] = (by[n] || 0) + q; }
          if (p > top.pct) top = { pct: p, slot: c[1], cls: Object.keys(by).map(function (n) { return [n.charAt(0) + n.slice(1).toLowerCase(), by[n]]; }).sort(function (a, b) { return b[1] - a[1]; }) }; }
        return top; };
      return j; }));
  };
  window.wsMySide = function () { var r = wsRace(); return r && r.fac === 'A' ? 'A' : 'H'; };   // the Horde while nobody is known, as on Enchants
  window.wsRace = function () {
    var c = myChar(), v = c.race, lr = ls.get('lr.race');
    if (!v && lr && (lr !== 'Orc' || ls.get('lr.cls') !== 'Warrior' || ls.get('lr.picked'))) v = lr;
    if (!v) return null;
    var k = String(v).toLowerCase().replace(/\s/g, '').replace('scourge', 'undead');
    var r = RACES.filter(function (x) { return x[0] === +v || x[1].toLowerCase().replace(/\s/g, '') === k || (x[2] || '').toLowerCase() === k; })[0];
    return r ? { id: r[0], name: r[1], key: r[2] || r[1], fac: ALLIANCE.indexOf(r[0]) >= 0 ? 'A' : 'H' } : +v ? { id: +v, name: '', key: '', fac: ALLIANCE.indexOf(+v) >= 0 ? 'A' : 'H' } : null;
  };
  // your own level route (race and class known): what level it takes a quest at, or why not (scripts/quest_route_own.py). null = no character, or no such route
  var ROUTES = 'Dwarf-Hunter Dwarf-Paladin Dwarf-Priest Dwarf-Rogue Dwarf-Shaman Dwarf-Warrior Gnome-Mage Gnome-Priest Gnome-Rogue Gnome-Warlock Gnome-Warrior Human-Hunter Human-Mage Human-Paladin Human-Priest Human-Rogue Human-Warlock Human-Warrior NightElf-Druid NightElf-Hunter NightElf-Priest NightElf-Rogue NightElf-Warrior Orc-Hunter Orc-Mage Orc-Rogue Orc-Shaman Orc-Warlock Orc-Warrior SkyborneA-Druid SkyborneA-Hunter SkyborneA-Mage SkyborneA-Rogue SkyborneA-Warrior SkyborneH-Druid SkyborneH-Hunter SkyborneH-Rogue SkyborneH-Shaman SkyborneH-Warrior Tauren-Druid Tauren-Hunter Tauren-Shaman Tauren-Warrior Troll-Hunter Troll-Mage Troll-Priest Troll-Rogue Troll-Shaman Troll-Warlock Troll-Warrior Undead-Mage Undead-Paladin Undead-Priest Undead-Rogue Undead-Warlock Undead-Warrior';
  var routeGot = {};
  window.wsRoute = function () {
    var r = wsRace(), c = String(myChar().cls || '').toLowerCase(), k = r && c ? r.key + '-' + c.charAt(0).toUpperCase() + c.slice(1) : '';
    if (!k || (' ' + ROUTES + ' ').indexOf(' ' + k + ' ') < 0) return Promise.resolve(null);
    return routeGot[k] = routeGot[k] || fetch('/quest/data/route/' + k + '.json').then(function (x) { return x.json(); }).then(function (d) { d.k = k; return d; }).catch(function () { delete routeGot[k]; return null; });
  };
  // a zone for your character: -1 the other side's own land, 1 on your race's own continent (0 Eastern Kingdoms, 1 Kalimdor), else 0
  var LANDS = { A: [1429, 1426, 1438, 1439, 1436, 1432], H: [1411, 1412, 1420, 1421, 1413] };
  window.wsLand = function (zone, cont) {
    var me = wsRace(); if (!me) return 0;
    return LANDS[me.fac === 'A' ? 'H' : 'A'].indexOf(+zone) >= 0 ? -1 : cont === ([2, 6, 8, 4].indexOf(me.id) >= 0 ? 1 : [1, 3, 5, 7].indexOf(me.id) >= 0 ? 0 : -1) ? 1 : 0;
  };
  // the first pick Gear upgrades kept for people who never chose it: out, once
  (function () {
    var c = myChar(); if (+c.race === 2 && c.cls === 'WARRIOR' && c.spec === 'arms' && +c.level === 10 && !+c.tailoring && !+c.enchanting && !ls.get('ws.charsig')) {
      ['race', 'cls', 'spec', 'level', 'tailoring', 'enchanting'].forEach(function (k) { delete c[k]; }); ls.set('wf-char', JSON.stringify(c));
    }
  })();
  // a level without a class was never yours either: the Warlock guide and the Demon trainer wrote the level you looked at (until 23 Dec)
  (function () { var c = myChar(); if (c.level && !c.cls && !c.race) { delete c.level; ls.set('wf-char', JSON.stringify(c)); } })();
  if (/^\/(level-route|dungeons)\//.test(location.pathname)) document.addEventListener('change', function (e) {
    if (e.isTrusted !== false && /^(race|cls|char)$/.test(e.target.id || '')) ls.set('lr.picked', '1');
  }, true);
  // a real Orc Warrior finds the right race picked already: opening the race or class list and leaving it as it is counts too (board, 23 Dec)
  if (/^\/(level-route|dungeons|gear-upgrades)\//.test(location.pathname)) (function () {
    var open = null, at = function (e) { var t = e.target; return t && t.tagName === 'SELECT' && /^(race|cls)$/.test(t.id) ? t : null; };
    ['pointerdown', 'keydown'].forEach(function (n) { document.addEventListener(n, function (e) { var t = at(e); if (t && (n !== 'keydown' || /^(Enter| |Arrow(Up|Down))$/.test(e.key))) open = t; }, true); });
    document.addEventListener('focusout', function (e) {
      if (!open || at(e) !== open) return; open = null; var r = $('#race'), c = $('#cls'); if (!r || !r.value) return;
      if (/^\/gear/.test(location.pathname)) { if (window.WFCHAR && !WFCHAR.get().race) WFCHAR.set({ race: +r.value }); } else { ls.set('lr.race', r.value); if (c) ls.set('lr.cls', c.value); ls.set('lr.picked', '1'); }
    }, true);
  })();
  function factionNote() {
    var old = $('.ws-fnote'); if (old) old.remove();
    var c = null; try { c = JSON.parse(ls.get('ws.houses') || 'null'); } catch (e) {}
    var fac = houseFac((c && c.d) || {}, house());
    if (ALLIANCE.indexOf(+myChar().race) < 0 || meta().ah || fac !== 'H') return;   // Horde, their own scan, or an Alliance house picked
    if (!targetsHere(KINDS[0]).length && !/^\/sell-spare-mats\//.test(PAGE)) return;   // no auction prices on this page
    var ph = $('.ws-ph'), lead = (ph && ph.nextElementSibling) || $('.wf-lead') || $('h1'); if (!lead) return;   // under the first row, so the title never moves
    var p = document.createElement('p');
    p.className = 'ws-fnote';
    p.innerHTML = 'These are <b>Horde</b> auction prices. <a href="#" data-ws-open-files>Pick your auction house</a> or load your own scan.';
    lead.insertAdjacentElement('afterend', p);
  }

  // ---- Home: "New here? Start with these" becomes your 3 next steps once the site knows your class and level ----
  var CLASSES = [['WARRIOR', 'Warrior'], ['PALADIN', 'Paladin'], ['HUNTER', 'Hunter'], ['ROGUE', 'Rogue'], ['PRIEST', 'Priest'],
    ['SHAMAN', 'Shaman'], ['MAGE', 'Mage'], ['WARLOCK', 'Warlock'], ['DRUID', 'Druid']];
  var gold = function (c) { c = Math.round(c || 0); var g = Math.floor(c / 10000), s2 = Math.floor(c / 100) % 100; return g ? g + 'g' + (s2 ? ' ' + s2 + 's' : '') : s2 + 's'; };
  // ---- a new visitor's top (22 Dec, design-lead/home-alive/NEW-VISITOR.md): the nine classes take turns, one full round, 8 seconds each;
  // pointing at an icon shows its scene, a click picks it. still: no scenes from here (your own character has the top) ----
  var TURN = 0;
  function turns(pick, still, picked) {
    var bs = [].slice.call(pick.querySelectorAll('[data-c]')), nm = $('.ws-pcn', pick), n = bs.length, at = Math.floor(Math.random() * n), left = n, s = 0, over = null, view = true,
      calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var show = function () {
      var p = picked(), cur = p ? pick.querySelector('[data-c="' + p + '"]') : bs[at], say = over || (p && cur);
      bs.forEach(function (b) {
        b.classList.toggle('lit', b === (over || cur)); b.classList.toggle('on', b.dataset.c === p);
        b.setAttribute('aria-checked', b.dataset.c === p); b.tabIndex = b === (over || cur) ? 0 : -1;
      });
      nm.textContent = say ? say.getAttribute('aria-label') : 'Pick your class'; nm.classList.toggle('on', !!say);
      $('[data-go]', pick).classList.toggle('main', !!p);
      if (!still) scene((calm ? cur : over || cur).dataset.c, '', over || p ? .4 : .9);
    };
    var point = function (b) { if (over === b) return; if (!b && over) { at = bs.indexOf(over); s = 0; } over = b; show(); };
    bs.forEach(function (b, i) {
      b.onpointerenter = function (e) { if (e.pointerType === 'mouse') point(b); };
      b.onfocus = function () { if (b.matches(':focus-visible')) point(b); };
      b.onpointerleave = b.onblur = function () { if (over === b) point(null); };
      b.onkeydown = function (e) {
        var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
        e.preventDefault(); bs[(i + d + n) % n].focus();
      };
    });
    show();
    if (still || calm) return show;
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { view = es[es.length - 1].isIntersecting; }).observe(pick);
    TURN = setInterval(function () {
      if (picked()) return clearInterval(TURN);
      if (document.hidden || !view || over || !$('.ws-scene-art')) return;
      if (++s === 2 && left > 1) new Image().src = sceneUrl(bs[(at + 1) % n].dataset.c);   // the next picture, once this one is on screen
      if (s < 8) return;
      if (!--left) return clearInterval(TURN);
      s = 0; at = (at + 1) % n; show();
    }, 1000);
    return show;
  }
  function startHere() {
    patchMark();
    var sec = $('.ws-start'); if (!sec) return;
    clearInterval(TURN);
    var c = myChar(), cls = (CLASSES.filter(function (x) { return x[0] === c.cls; })[0] || [])[1], lvl = +c.level || 0;
    var pick = $('.ws-pick'), cards = sec.querySelectorAll('.ws-steps .ws-card');
    // a picked class is the title, like your own character's; without one the page says what it is for
    var top = $('.ws-top'), hd = $('.ws-h', top), ld = $('.ws-lead', top), own = top.classList.contains('has-char');
    if (!top.t0) top.t0 = [hd.textContent, ld.textContent];
    if (!own) { hd.textContent = cls && lvl ? 'Level ' + lvl + ' ' + cls : top.t0[0]; ld.textContent = cls && lvl ? 'Your quests, gear and gold.' : top.t0[1]; }
    if (!cls || !lvl) {   // ask once: class + level (saved to My character, which every tool reads)
      pick.hidden = false; top.classList.remove('set');   // (set: picked on an earlier visit, a shorter top; right after the pick the page stays still)
      pick.innerHTML = '<div class="ws-pcn" id="wsPcn">Pick your class</div><div class="ws-pcs" role="radiogroup" aria-labelledby="wsPcn">' + CLASSES.map(function (x) {
        return '<button type="button" role="radio" data-c="' + x[0] + '" aria-label="' + x[1] + '"><img src="/assets/icons/classicon_' + x[0].toLowerCase() + '.webp" alt="" width="44" height="44"></button>'; }).join('') +
        '</div><div class="ws-pgo"><label>Level <input data-l type="number" min="1" max="60" inputmode="numeric" value="' + (lvl || '') + '"></label><button type="button" class="ws-fbtn" data-go title="Saved in your browser">Show my steps</button></div>';
      var nc = cls ? c.cls : '', lv = $('[data-l]', pick), go = $('[data-go]', pick), show = turns(pick, own || !!meta().snap, function () { return nc; });
      pick.onclick = function (e) {
        var b = e.target.closest('[data-c]'); if (!b) return;
        nc = b.dataset.c; show(); lv.focus({ preventScroll: true });
      };
      lv.onkeydown = function (e) { if (e.key === 'Enter') go.click(); };
      go.onclick = function () {
        var nl = Math.max(1, Math.min(60, +lv.value || 0));
        if (!nc || !+lv.value) { (nc ? lv : $('[data-c][tabindex="0"]', pick)).focus(); return; }
        if (window.WFCHAR) WFCHAR.set({ cls: nc, level: nl }); else { c.cls = nc; c.level = nl; ls.set('wf-char', JSON.stringify(c)); }
        startHere();
      };
      return;
    }
    pick.hidden = true;
    if (!$('.ws-top.has-char') && !meta().snap) scene(c.cls, c.spec);   // no game file yet: the class you picked sets the scene
    var steps = [['/gear-upgrades/', 'Gear for your level ' + lvl + ' ' + cls, 'Upgrades, and where to get them']];
    if (lvl < 60) {   // still leveling: the quest route comes first ("Continue" once a stop on it is ticked)
      var went = false;
      try { for (var i = 0; i < localStorage.length && !went; i++) { var k = localStorage.key(i); if (/^lr\.ticks\./.test(k) && /:/.test(localStorage.getItem(k) || '')) went = true; } } catch (e) {}
      steps.unshift(went ? ['/level-route/', 'Continue your route', 'Pick up at your next stop'] : ['/level-route/', 'Level ' + lvl + ' to 60', 'Every quest in order, with flights']);
    }
    if (!Object.keys(meta()).length && !ls.get('ws.dir')) steps.push(['/setup/', 'Set up once', 'Your own gear, bags and prices']);
    var known = {}; try { known = (JSON.parse(ls.get('wf-known') || '{}') || {}).profs || {}; } catch (e) {}
    var prof = Object.keys(known).filter(function (k) { return !/first aid|cooking|fishing/i.test(k) && known[k].rank < known[k].max; })[0];
    steps.push(prof ? ['/profession-leveling/', 'Level ' + prof + ' from ' + known[prof].rank, 'Cheapest way, step by step'] : ['/profession-leveling/', 'Level your professions', 'Cheapest way, step by step']);
    var sm = {}; try { sm = JSON.parse(ls.get('wf-sell-mats') || '{}') || {}; } catch (e) {}
    var rows = (sm.hasHave && sm.rows) || [], tot = rows.reduce(function (a, r) { return a + (r.tot || 0); }, 0);
    steps.push(rows.length && tot >= 100 ? ['/sell-spare-mats/', 'Sell ' + rows.length + ' spare material' + (rows.length > 1 ? 's' : ''), 'About ' + gold(tot) + ' you no longer need'] :
      ['/vendor-flips/', 'Make some gold', 'Buy cheap, sell to a vendor']);
    $('h2', sec).textContent = 'Your next steps';
    if (!own) ld.insertAdjacentHTML('beforeend', ' <button type="button" class="ws-chg" title="Change class or level">Change</button>');
    if (!own) $('.ws-chg', top).onclick = function () { var x = myChar(); delete x.level; ls.set('wf-char', JSON.stringify(x)); startHere(); var l = $('[data-l]', pick); l.value = lvl; l.focus(); };
    steps.slice(0, 3).forEach(function (st, i) {
      var a = cards[i]; if (!a) return;
      var ic = st[0] === '/setup/' ? '/assets/icons/inv_misc_bag_10.webp' : ($('.ws-tc[href="' + st[0] + '"] img') || {}).src || '';
      a.href = st[0]; a.innerHTML = '<img src="' + esc(ic) + '" alt="" width="36" height="36"><span><b>' + esc(st[1]) + '</b><span>' + esc(st[2]) + '</span></span>';
    });
  }

  // ---- Home: the class scene behind the top (22 Dec, Jun: "more alive"): the talent window art of Forever's own files
  // (/assets/char/scene/), a few slow particles that fit the spec, and the light it throws on the character's edge ----
  var SCENE = { 'druid-balance': ['mote', '#9fb4ff', [.22, .21, .62]], 'druid-bear': ['ember', '#ffb27a', [.62, .29, .19]], 'druid-feral': ['mote', '#f0a0d8', [.62, .31, .51]], 'druid-restoration': ['leaf', '#a8d45a', [.5, .62, .16]],
    'hunter-beastmastery': ['mote', '#8cc4ff', [.13, .32, .62]], 'hunter-marksmanship': ['leaf', '#cdbf5a', [.62, .51, .17]], 'hunter-survival': ['ember', '#ff9d6a', [.62, .31, .21]],
    'mage-arcane': ['mote', '#c0a4ff', [.35, .26, .62]], 'mage-fire': ['ember', '#ffa04a', [.62, .3, .12]], 'mage-frost': ['snow', '#dcecff', [.2, .35, .62]],
    'paladin-holy': ['mote', '#ffd98a', [.62, .43, .14]], 'paladin-protection': ['ember', '#ffb27a', [.62, .31, .18]], 'paladin-retribution': ['mote', '#ffd98a', [.62, .48, .26]],
    'priest-discipline': ['mote', '#bfe6ff', [.14, .46, .62]], 'priest-holy': ['mote', '#ffe2a0', [.62, .49, .25]], 'priest-shadow': ['ember', '#c58cff', [.5, .23, .5]],
    'rogue-assassination': ['leaf', '#a8d45a', [.62, .36, .15]], 'rogue-combat': ['mote', '#a5dcc0', [.42, .62, .47]], 'rogue-subtlety': ['ember', '#c58cff', [.62, .27, .39]],
    'shaman-elemental': ['ember', '#ff9d6a', [.43, .43, .62]], 'shaman-enhancement': ['mote', '#a9b8ff', [.22, .26, .62]], 'shaman-restoration': ['mote', '#9fe4ff', [.27, .53, .62]],
    'warlock-affliction': ['ember', '#b890ff', [.3, .26, .62]], 'warlock-demonology': ['ember', '#a6e04a', [.62, .21, .04]], 'warlock-destruction': ['ember', '#ff9040', [.62, .28, .09]],
    'warrior-arms': ['snow', '#cfe2e6', [.31, .57, .62]], 'warrior-fury': ['ember', '#ff8a6a', [.62, .3, .25]], 'warrior-protection': ['ember', '#ffab6a', [.62, .27, .1]] };
  // a class picked by hand has no spec yet: the one its leveling guide on this site plays
  var LEVEL_SPEC = { WARRIOR: 'protection', PALADIN: 'retribution', HUNTER: 'beastmastery', ROGUE: 'combat', PRIEST: 'shadow', SHAMAN: 'enhancement', MAGE: 'frost', WARLOCK: 'demonology', DRUID: 'feral' };
  function sceneUrl(cls) { return '/assets/char/scene/' + cls.toLowerCase() + '-' + LEVEL_SPEC[cls] + '.webp'; }
  function scene(cls, spec, fade) {   // fade: seconds
    var top = $('.ws-top'), c = String(cls || '').toLowerCase(), k;
    if (!top || !c) return null;
    k = c + '-' + (spec === 'survivalmelee' ? 'survival' : spec || LEVEL_SPEC[cls]); if (!SCENE[k]) k = c + '-' + LEVEL_SPEC[cls];
    var S = SCENE[k]; if (!S || top.dataset.scene === k) return S || null;
    top.dataset.scene = k;
    var im = new Image(), url = '/assets/char/scene/' + k + '.webp';
    im.onload = function () {
      if (top.dataset.scene !== k) return;
      var old = $('.ws-scene:not(.out)', top), el = document.createElement('div'), m = '';
      el.className = 'ws-scene'; el.dataset.k = k; el.setAttribute('aria-hidden', 'true');
      // 14 at most: nine around the character (behind it), five by the art's figure at the right; none where the words are
      for (var i = 0; i < 14; i++) {
        var x = i < 9 ? (top.classList.contains('has-char') ? 3 : 42) + i * 3.7 + Math.random() * 2 : 77 + (i - 9) * 4.6 + Math.random() * 2, d = 8 + Math.random() * 6;
        m += '<i style="left:' + x.toFixed(1) + '%;top:' + (S[0] === 'snow' || S[0] === 'leaf' ? 4 + Math.random() * 40 : 45 + Math.random() * 42).toFixed(1) + '%;--s:' + (i % 3 ? 2 : 3) + 'px;--dx:' + (Math.random() * 50 - 25).toFixed(0) + 'px;animation-duration:' + d.toFixed(1) + 's;animation-delay:-' + (Math.random() * d).toFixed(1) + 's"></i>';
      }
      el.innerHTML = '<div class="ws-scene-art" style="background-image:url(' + url + ')"></div><div class="ws-motes ' + S[0] + '" style="--mc:' + S[1] + '">' + m + '</div>';
      old ? old.after(el) : top.insertBefore(el, top.firstChild);
      if (fade) el.style.transitionDuration = fade + 's';
      el.getBoundingClientRect(); el.classList.add('in');
      if (old) { old.classList.add('out'); setTimeout(function () { old.remove(); }, (fade || .6) * 1000 + 100); }
      if (window.IntersectionObserver) new IntersectionObserver(function (es) { el.classList.toggle('off', !es[es.length - 1].isIntersecting); }).observe(el);
    };
    im.src = url; return S;
  }

  // ---- Home: on the auction house now (22 Dec): six of the 60 most traded materials (/api/blizm, the hourly price job):
  // what is in your bags first (your jj Snapshot file), then what moved most against its usual price ----
  var NOWD = null, NOWBAGS = {}, nowT = 0;
  function nowCoin(c) {
    var g = Math.floor(c / 10000), s = Math.floor(c / 100) % 100, k = c % 100;
    return '<span class="coin">' + (g ? '<span class="g">' + g.toLocaleString('en-US') + '<span class="u">g</span></span>' : '') + (s && g < 100 ? '<span class="s">' + s + '<span class="u">s</span></span>' : '') + (k && !g ? '<span class="c">' + k + '<span class="u">c</span></span>' : '') + '</span>';
  }
  function nowLine(p, cls) {
    var w = 88, h = 22, lo = Math.min.apply(null, p), hi = Math.max.apply(null, p), n = p.length;
    var X = function (i) { return (2 + i * (w - 6) / (n - 1)).toFixed(1); }, Y = function (v) { return (hi > lo ? h - 3 - (v - lo) / (hi - lo) * (h - 6) : h / 2).toFixed(1); };
    return '<svg class="ws-nsp ' + cls + '" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="' + p.map(function (v, i) { return (i ? 'L' : 'M') + X(i) + ' ' + Y(v); }).join('') + '"/><circle cx="' + X(n - 1) + '" cy="' + Y(p[n - 1]) + '" r="2.4"/></svg>';
  }
  function nowAge() {
    var el = $('.ws-now .ws-nage'); if (!el || !NOWD) return;
    var d = new Date(NOWD.asOf * 1000), old = Date.now() - d > 3 * 3600e3;
    el.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + (old ? ', no newer prices yet' : ', new every hour'); el.classList.toggle('old', old);
  }
  function drawNow() {
    var sec = $('.ws-now'); if (!sec || !NOWD || !NOWD.i || NOWD.i.length < 6) return;
    var rows = NOWD.i.map(function (r, i) { var v = (r[4] - r[5]) / r[5] * 100; return { r: r, v: v, bag: NOWBAGS[r[0]] || 0, k: Math.min(Math.abs(v), 50) * (1 - i / 90) }; });
    var by = function (a, b) { return b.k - a.k; }, far = rows.filter(function (x) { return Math.abs(x.v) >= 10; }).sort(by), calm = far.length < 3;
    var mine = far.filter(function (x) { return x.bag; }).slice(0, 2);   // up to two you carry come first
    var pick = calm ? rows.slice(0, 6) : mine.concat(far.filter(function (x) { return mine.indexOf(x) < 0; })).slice(0, 6);
    $('.ws-pnh', sec).innerHTML = '<h2>' + (calm ? 'Prices are calm today' : 'Prices on the move') + '</h2><span class="ws-nage"></span><a href="/auction-house/">Auction house</a>';
    $('.ws-nrows', sec).innerHTML = pick.map(function (x) {
      var r = x.r, p = Math.round(Math.abs(x.v)), k = p < 3 ? 'eq' : x.v < 0 ? 'dn' : 'up';   // (signs and colours as on the Auction house page)
      return '<a class="ws-nr" href="/item/' + r[0] + '" data-nm="' + esc(r[1]) + '"><img src="https://wow.zamimg.com/images/wow/icons/medium/' + esc(r[3]) + '.jpg" alt="" width="28" height="28" loading="lazy">' +
        '<span class="nm"><b>' + esc(r[1]) + '</b>' + (x.bag ? '<small>you have ' + x.bag.toLocaleString('en-US') + '</small>' : '') + '</span>' +
        '<span class="pr">' + nowCoin(r[4]) + '</span><span class="ws-nvs ' + k + '" title="' + (k === 'eq' ? 'About its usual price: ' : p + '% ' + (x.v < 0 ? 'below' : 'above') + ' its usual price: ') + esc(gold(r[5])) + '">' + (k === 'eq' ? 'usual' : (x.v < 0 ? '−' : '+') + p + '%') + '</span>' + nowLine(r[8], k) + '</a>';
    }).join('');
    sec.hidden = false; nowAge();
  }
  function homeNow() {
    if (!$('.ws-now') || !window.fetch) return;
    nowT = Date.now();
    fetch('/api/blizm?h=' + house()).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (d && d.i && !(NOWD && NOWD.asOf === d.asOf)) { NOWD = d; drawNow(); }
      if (!NOWD || !$('.ws-nr')) $('.ws-now').hidden = true;   // no prices: the patch notes take the whole width
    }).catch(function () { if (!NOWD) $('.ws-now').hidden = true; });
  }
  // the page left open: the age counts on, and the next hour's prices come in by themselves
  if ($('.ws-now')) setInterval(function () {
    if (document.hidden) return; nowAge();
    if (NOWD && Date.now() / 1000 - NOWD.asOf > 3900 && Date.now() - nowT > 600000) homeNow();
  }, 60000);

  // ---- Home top: your own character in 3D (the Gear page's renderer), once your jj Snapshot file is loaded ----
  var C3_SLOT = { 1: 0, 3: 0, 15: 0, 5: 0, 9: 0, 10: 0, 6: 0, 7: 0, 8: 0, 16: 'main', 17: 'off', 18: 'ranged' };
  var C3_RACE = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 95: 1 };
  // talent tabs in the game's order, as the file names of /assets/char/bg/<class>-<spec>.webp
  var C3_TABS = { WARRIOR: ['arms', 'fury', 'protection'], PALADIN: ['holy', 'protection', 'retribution'], HUNTER: ['beastmastery', 'marksmanship', 'survival'],
    ROGUE: ['assassination', 'combat', 'subtlety'], PRIEST: ['discipline', 'holy', 'shadow'], SHAMAN: ['elemental', 'enhancement', 'restoration'],
    MAGE: ['arcane', 'fire', 'frost'], WARLOCK: ['affliction', 'demonology', 'destruction'], DRUID: ['balance', 'feral', 'restoration'] };
  // wsSpec(class, spec, talents) -> the spec every page counts with: the one named, else the talent tab with most points (in the game's order: the
  // stat weights list Priest and Paladin the other way round), else what the class levels as, the same as its guide (known = 1: '' then). 29 Dec
  window.wsSpec = function (cls, spec, tal, known) {
    var T = C3_TABS[cls] || [], s = typeof spec === 'string' ? spec.toLowerCase().replace(/[^a-z]/g, '') : '', best = 0, by = '';
    if (T.indexOf(s) >= 0 || cls === 'DRUID' && s === 'bear' || cls === 'HUNTER' && s === 'survivalmelee') return s;
    if (tal) T.forEach(function (n, i) { var t = tal[i + 1], p = +(t && typeof t === 'object' ? t.points : t) || 0; if (p > best) { best = p; by = n; } });
    return by || !known && LEVEL_SPEC[cls] || '';
  };
  // your level, class, race, spec and worn items from GearSnapshot.lua (spec: Forever Leveling BiS's pick, else the talent tab with most points)
  // the whole GearSnapshotDB table from a GearSnapshot.lua text, for pages that need more than snapLook (Talent planner)
  window.wsSnapDB = function (t) { var m = /GearSnapshotDB\s*=\s*\{/.exec(t); if (!m) return null; try { return luaTable(t, m.index); } catch (e) { return null; } };
  function snapLook(t) {
    var m = /GearSnapshotDB\s*=\s*\{/.exec(t); if (!m) return null;
    var db; try { db = luaTable(t, m.index); } catch (e) { return null; }
    var gear = [], g = db.gear || {}, lk = db.look || {}, tm = 0;
    // (21 Dec, jj Snapshot 1.19) a slot's transmog (look.v = ItemAppearance id) or hidden slot (look.h) wins over the worn item
    var dress = function (it, k) { var L = lk[k]; if (!L) return it; if (+L.h) { it.hide = true; tm++; } else if (+L.v) { it.look = +L.v; tm++; } return it; };
    Object.keys(g).forEach(function (k) { var e = g[k], id = e && +e.id; if (!id || !C3_SLOT.hasOwnProperty(k)) return; var it = { item: id }; if (C3_SLOT[k]) it.slot = C3_SLOT[k]; gear.push(dress(it, k)); });
    [4, 19].forEach(function (k) { var L = lk[k]; if (L && +L.v && !+L.h) gear.push(dress({ item: 0 }, k)); });   // shirt, tabard: only a transmog (the file has no worn ones)
    var tabs = C3_TABS[db['class']] || [], spec = typeof db.spec === 'string' ? db.spec : '', best = 0;
    if (!spec && db.talents) Object.keys(db.talents).forEach(function (k) { var pts = +(db.talents[k] && db.talents[k].points) || 0; if (pts > best && tabs[+k - 1]) { best = pts; spec = tabs[+k - 1]; } });
    // what this character carries (bags and bank), for Home's auction house rows
    var bags = {}, chars = (db.bags && db.bags.chars) || {}, own = Object.keys(chars).filter(function (k) { return chars[k] && chars[k].name === db.name; })[0];
    if (own) ['bags', 'bank'].forEach(function (b) { var B = chars[own][b] || {}; Object.keys(B).forEach(function (id) { if (+B[id] > 0) bags[id] = (bags[id] || 0) + +B[id]; }); });
    return { bags: bags, top: { level: db.level, 'class': db['class'], race: db.race, raceId: db.raceId, sex: +db.sex || 0, spec: spec, time: db.time, tm: tm }, gear: gear };
  }
  // My character (wf-char, which Home's next steps, Rares, Class spells and the census read) follows your jj Snapshot file:
  // each newly loaded file sets its level and class (8 Dec, Jun at level 60: Home still said "Warlock 35, Level 35 to 60"
  // from the level typed once, next to "Level 60" from the same file). A blank save (loading screen) changes nothing,
  // and a level typed by hand stays until the next file.
  function syncChar() {
    var m = meta().snap, sig = m ? String(m.mod || m.at) : '';
    if (!sig || !window.TextDecoder || (ls.get('ws.charsig') === sig && myChar().race)) return;
    getRec('snap').then(function (rec) {
      if (!rec || !rec.data) return; var seen = ls.get('ws.charsig') === sig;
      var me = snapLook(new TextDecoder('utf-8').decode(rec.data)); if (!me) return;
      var v = me.top, lv = Math.round(+v.level || 0), cls = String(v['class'] || '').toUpperCase(), c = myChar(), ch = false;
      ls.set('ws.charsig', sig);
      if (+v.raceId > 0 && +c.race !== +v.raceId) { c.race = +v.raceId; ch = true; }
      if (!seen && lv >= 1 && lv <= 60 && +c.level !== lv) { c.level = lv; ch = true; }
      if (!seen && CLASSES.some(function (x) { return x[0] === cls; }) && c.cls !== cls) { c.cls = cls; if (c.spec) delete c.spec; ch = true; }
      if (!ch) return;
      c.at = Date.now(); ls.set('wf-char', JSON.stringify(c));
      startHere(); try { dispatchEvent(new Event('ws-char')); } catch (e) {}
    }).catch(function () {});
  }
  // Home's Patch notes: newer days from the Worker (it reads Blizzard's hotfix post every 3 hours, src/notes.js), your own class on top
  function patchMark() {
    var sec = $('.ws-pn'); if (!sec) return;
    var c = String(myChar().cls || '').toUpperCase(), n = (CLASSES.filter(function (x) { return x[0] === c; })[0] || [])[1];
    // Blizzard's page not read for over 3 days: say so, never an old list that looks new
    var h = sec.querySelector('[data-read]'), rd = h && Date.parse(h.dataset.read + 'T12:00:00');
    if (rd && Date.now() - rd > 3 * 864e5 && !/last read/.test(h.textContent)) h.textContent = h.textContent.replace(/, [\d,]+ changes?$/, '') + ', last read ' + new Date(rd).getDate() + ' ' + new Date(rd).toLocaleDateString('en-US', { month: 'short' });
    var me = n && sec.querySelector('[data-me="' + n + '"]'), left = me ? 4 : 5, day = (sec.querySelector('.ws-pnr:not([data-me]) time') || {}).dateTime;
    [].forEach.call(sec.querySelectorAll('.ws-pnr'), function (e) {
      if (e.dataset.me) { e.hidden = e !== me; return; }
      // your class changed on the newest day: its row is on top already
      e.hidden = left <= 0 || (!!me && e.dataset.c === n && me.querySelector('time').dateTime === day); if (!e.hidden) left--;
    });
  }
  function patchNotes() {
    var sec = $('.ws-pn'); if (!sec) return;
    patchMark();
    fetch('/api/notes').then(function (r) { return r.ok ? r.json() : null; }).then(function (v) {
      if (!v || !v.html || (v.sig === sec.dataset.sig && v.read === ($('[data-read]', sec) || { dataset: {} }).dataset.read) || v.sig.slice(0, 10) < sec.dataset.sig.slice(0, 10)) return;
      sec.innerHTML = v.html; sec.dataset.sig = v.sig; patchMark();
    }).catch(function () {});
  }
  var homeSig = null, folderDone, folderRead = new Promise(function (r) { folderDone = r; });
  function homeTop() {
    var top = $('.ws-top'), m = meta().snap, sig = m ? String(m.mod || m.at) : '';
    if (!top || !window.TextDecoder || !sig || sig === homeSig) return;
    homeSig = sig;
    var put = function (T) { $('.ws-h', top).textContent = T.h; $('.ws-lead', top).textContent = T.lead; hold(); scene(T.k[0], T.k[1]); };
    var hold = function () {
      $('.ws-top-char', top).hidden = false; top.classList.add('has-char');
      var st = $('.ws-start'); if (st && st.parentNode !== $('.ws-top-main', top)) $('.ws-top-main', top).appendChild(st);
    };
    var drop = function () {   // nothing to show after all: back to the plain top
      $('.ws-top-char', top).hidden = true; top.classList.remove('has-char'); ls.set('ws.top', '');
      var st = $('.ws-start', top); if (st) top.after(st); startHere();
      var c = myChar(); if (c.cls && +c.level) top.classList.add('set');   // the short top: no room kept for a character that isn't there
      if (c.cls) scene(c.cls, c.spec);   // (an older file, or no 3D here: your class's picture, never an empty top)
    };
    // the title and scene of last time, and room for the character, are there from the first moment, so nothing jumps
    var T0 = null; try { T0 = JSON.parse(ls.get('ws.top') || 'null'); } catch (e) {} if (T0 && T0.k) put(T0); else hold();
    getRec('snap').then(function (rec) {
      if (!rec || !rec.data) return drop();
      var me = snapLook(new TextDecoder('utf-8').decode(rec.data)); if (me) { NOWBAGS = me.bags; drawNow(); }
      if (!me || !me.gear.length) { drop(); if (me) scene(me.top['class'], me.top.spec); return; }
      var v = me.top, race = +v.raceId === 96 ? 95 : +v.raceId, cls = (CLASSES.filter(function (x) { return x[0] === v['class']; })[0] || [])[1];
      if (!C3_RACE[race] || !cls) return drop();
      var s = document.createElement('script'); s.src = '/assets/char/char3d.js';
      var go = function () {
        var box = $('.ws-top-char', top), c = top.c3 || (top.c3 = window.WFChar3D && WFChar3D.mount($('canvas', box), '/assets/char/')); if (!c) return drop();
        if (homeSig !== sig) return;   // (a newer file came in meanwhile: that one is drawn)
        var gs = {}; try { gs = JSON.parse(ls.get('crafted-upgrades-v1') || '{}') || {}; } catch (e) {}
        // (23 Dec, Jun saw a male orc in other gear until the files were loaded again) a file from before jj Snapshot 1.20
        // doesn't say which body you have: say so under the character, with the way to fix it
        var guess = !v.sex && gs.sex === undefined, tag = $('.ws-tag', box);
        if (guess && !box.classList.contains('old')) { tag.dataset.was = tag.innerHTML; tag.innerHTML = 'Not how you look? <a href="#"' + (FSA && ls.get('ws.dir') ? '' : ' data-ws-open-files') + '>Load your game files again</a>';
          if (FSA && ls.get('ws.dir')) $('a', tag).onclick = function (e) { e.preventDefault(); refreshFolder(); }; }   // (a linked folder: one click)
        if (!guess && tag.dataset.was) { tag.innerHTML = tag.dataset.was; delete tag.dataset.was; }
        box.classList.toggle('old', guess);
        c.set({ race: race, sex: v.sex ? (v.sex === 3 ? 1 : 0) : (+gs.sex || 0), gear: me.gear });   // (jj Snapshot 1.20) the body type from your save
        var sp = String(v.spec || ''), spn = ({ beastmastery: 'Beast Mastery', survivalmelee: 'Survival', bear: 'Bear' })[sp] || sp.charAt(0).toUpperCase() + sp.slice(1);
        var sc = scene(v['class'], sp);
        c.live({ rim: sc && sc[2], head: function () { return innerWidth > 1000 ? 0.045 : 0.16; } });   // (a computer's picture starts at the page's top edge: less room above the head)
        // hello, once a visit
        var cv = $('canvas', box), hi = null; cv.onready = function () { box.classList.add('on'); }; if (c.ready()) cv.onready();   // (fades in once it is drawn)
        try { hi = sessionStorage.getItem('ws.hi'); } catch (e) {}
        if (!hi) (function wave(n) { if (c.ready()) setTimeout(function () { c.play('wave').then(function (ok) { if (ok) try { sessionStorage.setItem('ws.hi', '1'); } catch (e) {} }); }, 700); else if (n) setTimeout(wave, 250, n - 1); })(60);
        if (ls.get('ws.emote')) box.classList.add('did');
        cv.onemote = function () { box.classList.add('did'); ls.set('ws.emote', '1'); };   // you know now: the hint goes, also next time
        var rn = ({ Scourge: 'Undead' })[v.race] || String(v.race || '').replace(/([a-z])([A-Z])/g, '$1 $2');
        var when = +v.time ? new Date(v.time * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).replace(' ', '\u00a0') : '';
        var T = { sig: sig, k: [v['class'], sp], h: (+v.level ? 'Level ' + v.level + ' ' : '') + (rn ? rn + ' ' : '') + cls,
          lead: [spn, when && (v.tm ? 'your transmog, ' : 'gear from your game files, ') + when].filter(Boolean).join(' · ') };
        $('canvas', box).setAttribute('aria-label', 'Your character wearing your ' + (v.tm ? 'transmog' : 'gear') + '. Drag to turn, click or tap for an emote.');
        put(T); ls.set('ws.top', JSON.stringify(T));
      };
      var draw = function () { if (window.WFChar3D) go(); else { s.onload = go; s.onerror = drop; document.head.appendChild(s); } };
      // an old file and a linked folder: see first if the folder has a newer one, so the wrong character never flashes by
      if (!v.sex && ls.get('ws.dir')) Promise.race([folderRead, new Promise(function (r) { setTimeout(r, 3000); })]).then(draw); else draw();
    });
  }

  // ---- the move to wow.itsjjun.com (29 Dec): what /bring/ passed on, told once, and the button on Set up once (only at the new address) ----
  function movedNote() {
    var box = document.getElementById('wsBring');
    if (box && location.hostname === 'wow.itsjjun.com') {
      box.hidden = false;
      $('[data-ws-bring]', box).onclick = function () { try { sessionStorage.setItem('ws.bringall', '1'); } catch (e) {} location.href = '/bring/'; };
    }
    var m = null; try { m = JSON.parse(ls.get('ws.moved') || 'null'); } catch (e) {}
    if (!m || m.told) return;
    m.told = 1; ls.set('ws.moved', JSON.stringify(m));
    if (!m.files) { if (m.all) toast(m.n ? 'Your settings are here now.' : 'Nothing was saved at the old address in this browser.', !m.n); return; }
    // game files and the folder link can't change address (the browser's rule): asked for once
    var bar = document.createElement('div');
    bar.className = 'ws-nudge'; bar.setAttribute('role', 'status');
    bar.innerHTML = '<a href="#" data-ws-open-files>Settings moved over. Load your game files again</a><button type="button" aria-label="Hide" title="Hide">×</button>';
    bar.addEventListener('click', function () { bar.remove(); });
    document.body.appendChild(bar);
  }

  // ---- the site owner's reminder (browsers that logged in on /admin/ once): Blizzard prices stopped, new reports ----
  function ownerNudge() {
    if (!ls.get('ws.owner') || /^\/admin/.test(PAGE) || ls.get('ws.nudge') === new Date().toDateString()) return;
    var fb = fetch('/api/fb/new?since=' + (+ls.get('ws.fbseen') || 0)).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    Promise.all([siteStatus(), fb]).then(function (r) {
      var st = r[0], f = r[1], bits = [];
      if (st && st.late) bits.push('No new prices for 3+ hours');
      if (f && f.n) bits.push(f.n + ' new report' + (f.n > 1 ? 's' : ''));
      if (!bits.length) return;
      var bar = document.createElement('div');
      bar.className = 'ws-nudge'; bar.setAttribute('role', 'status');
      bar.innerHTML = '<a href="/admin/">' + esc(bits.join(' · ')) + '</a><button type="button" aria-label="Hide for today" title="Hide for today">×</button>';
      bar.querySelector('button').onclick = function () { ls.set('ws.nudge', new Date().toDateString()); bar.remove(); };
      document.body.appendChild(bar);
    });
  }
  // ---- "Report a problem": a small form, checked by Cloudflare Turnstile, sent to /api/feedback ----
  var fb, tsId = null, tsReady = null;
  function turnstile(key) {
    if (!tsReady) tsReady = new Promise(function (res, rej) {
      window.wsTsLoad = res;
      var sc = document.createElement('script');
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=wsTsLoad'; sc.async = true;
      sc.onerror = function () { tsReady = null; rej(new Error('blocked')); };
      document.head.appendChild(sc);
    });
    return tsReady.then(function () {
      var box = $('.ws-ts', fb);
      if (tsId === null) tsId = window.turnstile.render(box, { sitekey: key, theme: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark', size: 'flexible' });
      else window.turnstile.reset(tsId);
    });
  }
  function openFeedback() {
    if (!fb) {
      fb = document.createElement('dialog'); fb.className = 'ws-dlg'; fb.setAttribute('aria-labelledby', 'wsFbH');
      fb.innerHTML = '<form><h2 id="wsFbH">Report a problem</h2>' +
        '<p class="ws-dsub">A wrong price, a wrong item, something that does not work? Say what you saw and it gets fixed.</p>' +
        '<label><div>What is wrong?</div><textarea name="text" rows="5" maxlength="2000" required minlength="5" placeholder="What you saw, and what you expected. From jj Travel: paste your /jt report code."></textarea></label>' +
        '<label><div>How to reach you <span>(optional)</span></div><input name="contact" maxlength="120" autocomplete="off" placeholder="Discord name or email, if you want an answer"></label>' +
        '<div class="ws-ts"></div><p class="ws-dmsg" role="status"></p>' +
        '<div class="ws-dacts"><button type="button" data-close>Cancel</button><button type="submit" class="main">Send</button></div></form>';
      document.body.appendChild(fb);
      $('[data-close]', fb).onclick = function () { fb.close(); };
      fb.addEventListener('click', function (e) { if (e.target === fb) fb.close(); });
      $('form', fb).addEventListener('submit', function (e) {
        e.preventDefault();
        var f = e.target, msg = $('.ws-dmsg', fb), btn = $('.main', fb);
        var token = window.turnstile && tsId !== null ? window.turnstile.getResponse(tsId) : '';
        if (!token) { msg.textContent = 'Please wait for the robot check to finish.'; return; }
        btn.disabled = true; msg.textContent = 'Sending…';
        fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: f.text.value, contact: f.contact.value, page: location.pathname + location.search, token: token }) })
          .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
          .then(function (r) {
            btn.disabled = false;
            if (!r.ok) { msg.textContent = r.j.error || 'That did not work. Please try again.'; turnstile(fb.dataset.key).catch(function () {}); return; }
            f.reset(); msg.textContent = ''; fb.close(); toast('Thanks! Your report was sent.');
          }, function () { btn.disabled = false; msg.textContent = 'Could not reach the site. Check your connection and try again.'; });
      });
    }
    $('.ws-dmsg', fb).textContent = '';
    fb.showModal();
    fetch('/api/config').then(function (r) { return r.json(); }).then(function (c) {
      if (!c.turnstile) { $('.ws-dmsg', fb).textContent = 'Reports are not switched on yet. Sorry!'; return; }
      fb.dataset.key = c.turnstile;
      return turnstile(c.turnstile);
    }).catch(function () { $('.ws-dmsg', fb).textContent = 'The robot check could not load. Try again in a moment.'; });
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-ws-feedback]')) { e.preventDefault(); openFeedback(); }
  });
  // wow.junhots.com/feedback (what jj Travel's /jt report window says) lands on /?report: open the form
  if (/[?&]report\b/.test(location.search)) setTimeout(openFeedback, 0);

  // ---- motion (5 Dec, idea #3): home groups and update cards rise in as you scroll to them; numbers in the tool cards count up ----
  function reveal() {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var els = [].slice.call(document.querySelectorAll('.ws-tools .ws-tgrp, .ws-ups .ws-up')).filter(function (el) { return el.getBoundingClientRect().top > innerHeight; });
    if (!els.length) return;
    var count = function (em) {
      var m = /^([\d,]+)(.*)$/.exec(em.textContent), to = m && +m[1].replace(/,/g, ''); if (!to) return;
      var t0 = performance.now(), fmt = function (n) { return n.toLocaleString('en-US'); };
      (function step(t) { var k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); em.textContent = fmt(Math.round(to * e)) + m[2]; if (k < 1) requestAnimationFrame(step); })(t0);
    };
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; io.unobserve(e.target); e.target.classList.add('ws-rv');
        [].forEach.call(e.target.querySelectorAll('.ws-tc em'), count);
      });
    });
    els.forEach(function (el) { io.observe(el); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reveal); else reveal();

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // after the tool has set itself up
  var start = function () { setTimeout(function () { syncFolder(true).then(function (got) { folderDone(); return autoFeed(got); }, autoFeed); }, 250); };
  if (document.readyState === 'complete') start(); else addEventListener('load', start);
  // game files loaded in another tab: this page takes the new ones right away (no refresh), once per new file
  var seen = meta();
  addEventListener('storage', function (e) {
    if (e.key !== 'ws.files') return;
    drawDots();
    var m = meta(), fresh = KINDS.filter(function (k) { return m[k.key] && (!seen[k.key] || seen[k.key].at !== m[k.key].at); });
    seen = m;
    var here = fresh.filter(function (k) { return targetsHere(k).length; });
    if (!here.length) return;
    Promise.all(here.map(function (k) {
      return k.key === 'ah' ? feedAh() : getRec(k.key).then(function (rec) { if (rec) feed(k, rec); });
    })).then(function () { toast('Updated with the game files you just loaded.'); });
  });
})();

// a hover card on a quest, item or recipe page never runs past the screen's edge (22 Dec): slide it left (or right) just enough
(function () {
  function fit(e) {
    var h = e.target.closest && e.target.closest('.hq-hv'), c = h && h.querySelector('.hq-card'); if (!c) return;
    requestAnimationFrame(function () {
      c.style.marginLeft = ''; var r = c.getBoundingClientRect(), W = document.documentElement.clientWidth, d = 0; if (!r.width) return;
      if (r.right > W - 8) d = W - 8 - r.right; if (r.left + d < 8) d = 8 - r.left;
      if (d) c.style.marginLeft = Math.round(d) + 'px';
    });
  }
  document.addEventListener('mouseover', fit); document.addEventListener('focusin', fit); document.addEventListener('click', fit);
})();
// "Back" lands where you were (23 Dec). The lists are drawn after the page has loaded, so the browser put you back near the top.
// Kept for this tab only: the link you followed and how high it stood, else the scroll. The Level route has its own.
(function () {
  if (location.pathname.indexOf('/level-route') === 0) return;
  var K = function () { return 'ws-back:' + location.pathname + location.search + location.hash; }, link = null, more = 0;
  var same = function (h) { return [].filter.call(document.querySelectorAll('a[href]'), function (a) { return a.getAttribute('href') === h; }); };
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]'); if (e.target.closest && e.target.closest('.hq-more[data-more]')) more++;
    if (a && !a.closest('nav, .ws-side')) { var h = a.getAttribute('href'); link = { h: h, i: same(h).indexOf(a), t: Math.round(a.getBoundingClientRect().top) }; }
  }, true);
  addEventListener('pagehide', function () {
    try { if (scrollY > 40) sessionStorage.setItem(K(), JSON.stringify({ y: Math.round(scrollY), l: link, m: more })); else sessionStorage.removeItem(K()); } catch (e) {}
  });
  addEventListener('pageshow', function (e) { if (e.persisted) link = null; });
  var nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {}, was = null;
  if (nav.type !== 'back_forward') return;
  try { was = JSON.parse(sessionStorage.getItem(K())); } catch (e) {} if (!was) return;
  var t0 = Date.now(), at = 0, off = false, stop = function () { off = true; };
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (n) { addEventListener(n, stop, { once: true, passive: true }); });
  (function go() {
    var now = Date.now(); if (off || now - t0 > 9000 || (at && now - at > 2500)) return;
    var l = was.l, a = l && l.t > -50 && l.t < innerHeight + 50 && same(l.h)[l.i], d;
    if (more < was.m) { var b = document.querySelector('.hq-more[data-more]'); if (b) b.click(); }
    if (a && a.getClientRects().length) { d = Math.round(a.getBoundingClientRect().top) - l.t; if (d) scrollBy({ top: d, behavior: 'instant' }); if (!at) at = now; }
    else if ((!l || now - t0 > 5000) && document.documentElement.scrollHeight >= was.y + innerHeight) { if (Math.abs(scrollY - was.y) > 1) scrollTo({ top: was.y, behavior: 'instant' }); if (!at) at = now; }
    setTimeout(go, at ? 120 : 60);
  })();
})();
// A finger can't hover (23 Dec): on a phone or tablet a tap on anything that explains itself in a hover (title="…") shows those words in the
// game's own card, until the next tap or scroll. Links, buttons and rows that open keep their own tap.
(function () {
  var tip = null, tap = 0, from = null, y0 = 0;
  function hide() { if (tip) tip.hidden = true; from = null; }
  document.addEventListener('touchend', function () { tap = Date.now(); }, { passive: true, capture: true });
  document.addEventListener('click', function (e) {
    if (Date.now() - tap > 800 || !e.target.closest) return;
    var t = e.target.closest('[title]'), was = from; hide(); if (!t || t === was || e.defaultPrevented) return;
    var s = t.getAttribute('title').trim();
    if (!s || s === t.textContent.trim() || t.matches('abbr, .gl, .mkt, .pill, .mv') /* the pages' own tap card */ || t.closest('a, button, input, select, textarea, label, summary, nav, [role=button], .hq-hv') || getComputedStyle(e.target).cursor === 'pointer') return;
    if (!tip) { tip = document.createElement('div'); tip.className = 'ws-tt'; tip.setAttribute('role', 'status'); document.body.appendChild(tip); }
    tip.textContent = s; tip.hidden = false; tip.style.left = tip.style.top = '0px'; from = t; y0 = scrollY;
    var r = t.getBoundingClientRect(), b = tip.getBoundingClientRect(), W = document.documentElement.clientWidth, up = r.bottom + b.height + 14 > innerHeight && r.top > b.height + 14;
    if (r.height > 90) { r = { left: e.clientX - 20, width: 40, top: e.clientY - 14, bottom: e.clientY + 14 }; up = r.bottom + b.height + 14 > innerHeight; }   // (a tall box: beside the finger)
    tip.style.left = Math.round(Math.max(8, Math.min(W - b.width - 8, r.left + r.width / 2 - b.width / 2)) + scrollX) + 'px';
    tip.style.top = Math.round((up ? r.top - b.height - 6 : r.bottom + 6) + scrollY) + 'px';
  });
  // A card that opens at the tap and says the same words itself needs no tip over them (Mat timing's "Buy now").
  addEventListener('click', function (e) {
    var c = window.WF_MORE && e.target.closest && e.target.closest(window.WF_MORE); if (!c) return;
    setTimeout(function () {
      var w = function (x) { return x.textContent.replace(/\s+/g, ' ').trim(); }, all = w(c);
      document.querySelectorAll('.wf-tapTip, .ws-tt').forEach(function (n) { if (all.indexOf(w(n)) >= 0) { if (n === tip) hide(); else n.remove(); } });
    }, 0);
  }, true);
  addEventListener('scroll', function () { if (from && Math.abs(scrollY - y0) > 60) hide(); }, { passive: true });
  addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
})();
// A dot between two facts never starts or ends a line (23 Dec, designer: "Level 13-18 · Cleft of Shadow, Orgrimmar ·"). Where a line breaks at
// one, the dot goes out of sight there; the words stay as they are. Looked at again when the page draws or its width changes.
// Lines of facts: short paragraphs, list lines and small print; anything else gets class ws-dots. Not on the Level route, which redraws its own steps.
(function () {
  if (/^\/level-route\//.test(location.pathname)) return;
  var SEL = '.ws-ph .ws-pl, .ws-dots, .hq-cnt, .hd-k, .srw, .hq-cm, .shead, .wf-fold-head, .meta, .ps, .k, .sw, .ws-it-src > div > span, #rows td, p, li, small', wide = 0, at = 0;
  function block(el, out) {
    if (el.textContent.indexOf('\u00b7') < 0 || el.textContent.length > 600 || !el.offsetWidth || el.closest('.ws-side, .ws-foot')) return;
    var L = [], D = [], T = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n, r = document.createRange();
    while ((n = T.nextNode())) {
      if (!n.data.trim()) continue;
      for (var i = -1; (i = n.data.indexOf('\u00b7', i + 1)) >= 0;) { r.setStart(n, i); r.setEnd(n, i + 1); var b = r.getBoundingClientRect(); if (b.width) D.push([n, i, b]); }
      r.selectNodeContents(n); [].push.apply(L, [].slice.call(r.getClientRects()).filter(function (c) { return c.width > 2; }));
    }
    [].push.apply(L, [].map.call(el.querySelectorAll('img, svg, button, input'), function (x) { return x.getBoundingClientRect(); }).filter(function (c) { return c.width > 0; }));
    D.reverse().forEach(function (d) {
      var b = d[2], before = 0, after = 0;
      L.forEach(function (c) { if (Math.min(c.bottom, b.bottom) - Math.max(c.top, b.top) > b.height / 2) { if (c.left < b.left - 2) before = 1; if (c.right > b.right + 5) after = 1; } });
      if (!before !== !after) out.push([d[0], d[1], !before, b.width]);
    });
  }
  function run() {
    at = 0; wide = document.documentElement.clientWidth;
    document.querySelectorAll('.ws-sep').forEach(function (s) { var p = s.parentNode; p.replaceChild(document.createTextNode('\u00b7'), s); p.normalize(); });
    var out = [], done = new Set(); document.querySelectorAll(SEL).forEach(function (e) {
      // words beside it on the same line count too: "Hands" and "· Auction house" are two parts of one row (Gear upgrades on a phone lost that dot)
      while (e.parentElement && (/^inline/.test(getComputedStyle(e).display) || /flex/.test(getComputedStyle(e.parentElement).display) && getComputedStyle(e.parentElement).flexDirection === 'row' && e.parentElement.textContent.length < 200)) e = e.parentElement;
      if (!done.has(e)) { done.add(e); block(e, out); } });
    out = out.filter(function (o, i) { return !out.some(function (q, j) { return j < i && q[0] === o[0] && q[1] === o[1]; }); });   // (a list line and the paragraph in it name the same dot)
    out.sort(function (x, y) { return y[1] - x[1]; });
    out.forEach(function (o) {   // last dot of a text first, so the places of the others stay true
      var t = o[0].splitText(o[1]), s = document.createElement('span'); t.splitText(1); s.className = 'ws-sep'; s.textContent = '\u00b7'; if (o[2]) s.style.marginRight = -(o[3] + 3.6) + 'px'; t.parentNode.replaceChild(s, t);   // (3.6: the blank after it)
    });
    seen.takeRecords();
  }
  function soon() { if (!at) at = setTimeout(run, 120); }
  var seen = new MutationObserver(soon);
  function go() { seen.observe(document.body, { childList: true, subtree: true, characterData: true }); soon(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon); }
  if (document.body) go(); else addEventListener('DOMContentLoaded', go);
  addEventListener('resize', function () { if (document.documentElement.clientWidth !== wide) soon(); });
})();

// Scores under review: a pet's damage was counted twice for Hunters and Warlocks (23 Dec). wsRem('HUNTER') = the quiet line for a page that ranks their gear.
// It is tied to the scores themselves (item/data/w.json, a sum per class): new scores land and the line is gone, nobody has to remember it.
(function () {
  var OF = { HUNTER: 1838266823, WARLOCK: 1458915463 }, SAY = 'Hunter and Warlock picks are being measured again and may change.', W = null, want = null;
  function sum(o) { var s = JSON.stringify(o), v = 5381; for (var i = 0; i < s.length; i++) v = (v * 33 ^ s.charCodeAt(i)) >>> 0; return v; }
  function show() { [].forEach.call(document.querySelectorAll('.ws-rem'), function (e) { var c = (e.getAttribute('data-cls') || '').toUpperCase(), on = !!(W && OF[c] && W[c] && sum(W[c]) === OF[c]); if (on && !e.firstChild) e.textContent = SAY; e.hidden = !on; }); }
  window.wsRem = function (cls) {   // the line's place in the page; it fills itself
    cls = String(cls || '').toUpperCase(); if (!OF[cls]) return '';
    if (!want) want = fetch('/item/data/w.json').then(function (r) { return r.json(); }).then(function (d) { W = d.W; show(); }).catch(function () { want = null; });
    var on = !!(W && W[cls] && sum(W[cls]) === OF[cls]);
    if (!W) want && want.then(show);
    return '<p class="ws-rem" data-cls="' + cls + '"' + (on ? '>' + SAY : ' hidden>') + '</p>';
  };
  window.wsRemIn = function () { [].forEach.call(document.querySelectorAll('[data-rem]'), function (e) { if (e._rem !== e.dataset.rem) { e._rem = e.dataset.rem; e.innerHTML = wsRem(e._rem); } }); };
  wsRemIn(); document.addEventListener('DOMContentLoaded', wsRemIn);
})();
