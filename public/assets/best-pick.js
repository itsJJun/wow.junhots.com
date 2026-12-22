/* Best gear by level's pick, shared (board 22 Dec): the Items pages' Best gear by level (/item/?v=best, db.js) and Gear
   upgrades' "% of best now" use the same row, the one jj Gear's Best gear window shows (Best.lua ns.ShownRow, checked
   slot by slot by scripts/check_best_parity.py), so "% of best now" is jj Gear's own number (Mine.lua ns.MyGear).
   Data: /item/data/g.json (the pool), best.json (the sim's lists), w.json (weights and wear rules): scripts/best_gear.py.
   Load after gear-score.js. */
(function () {
  'use strict';
  var GR = window.WSGEAR || {}, DW_LV = GR.DUAL_WIELD_LEVEL, SHIELDS = GR.SHIELD_USERS, RELIC = GR.RELIC_OWNER, HUNT_RG = (GR.RANGED_SUBCLASSES || {})[3], SETUPS = GR.SPEC_SETUPS;
  var CLS = { WARRIOR: 1, PALADIN: 2, HUNTER: 3, ROGUE: 4, PRIEST: 5, SHAMAN: 7, MAGE: 8, WARLOCK: 9, DRUID: 11 };
  var CMASK = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 7: 64, 8: 128, 9: 256, 11: 1024 };
  var RANGED_INV = { 15: 1, 25: 1, 26: 1 };
  var SKL = { 202: 'Engineering', 164: 'Blacksmithing', 165: 'Leatherworking', 197: 'Tailoring', 171: 'Alchemy', 333: 'Enchanting' };
  // slot rows: name, inventory types, gear slot numbers in your game file (for "you wear")
  var BSLOT = [['Head', [1], [1]], ['Neck', [2], [2]], ['Shoulder', [3], [3]], ['Back', [16], [15]], ['Chest', [5, 20], [5]], ['Wrist', [9], [9]], ['Hands', [10], [10]],
    ['Waist', [6], [6]], ['Legs', [7], [7]], ['Feet', [8], [8]], ['Finger', [11], [11, 12]], ['Trinket', [12], [13, 14]]];
  function score(W, me, st, dps, speed, inv, hand) {
    return GR.score(GR.weights(W.W, me.cls, me.spec, me.lv), { st: st, dps: dps, speed: speed, inv: inv }, hand, me.race);
  }
  var WSBEST = { BSLOT: BSLOT };
  // o = { B: { cl, sp, lv, fa ('A'|'H'), src (the From chips' bits) }, W (w.json), G (g.json), BT (best.json),
  //       IBY: id -> the item ({ id, inv, c, s, rl, ... }), GAME: your game file ({ cls, race, skills }) or null }
  // -> the rows Best gear by level lists: [{ name, g (game slots), c ({ x, e, lv, s, sc, off }), alt, pair, off }], and
  //    rows.slots: the 17 picks in jj Gear's order (head ... ranged), each c or null
  WSBEST.pick = function (o) {
    var B = o.B, W = o.W, G = o.G, BT = o.BT, IBY = o.IBY, GAME = o.GAME;
    // can this class wear it at this level? (Gear upgrades' equipOK: armor type, mail and plate from 40, weapon skills, shields, relics,
    // a profession the item needs, a race it is only for: the same rules as jj Gear's Best gear, scripts/best_gear.py)
    function raceBit(m) { var r = me0().race; return !m || (r > 0 && Math.floor(m / Math.pow(2, r - 1)) % 2 === 1); }
    function me0() { return { race: GAME && GAME.cls === B.cl ? WSGEAR.raceId(GAME.race) : 0 }; }
    function wears(x, e, cid, L) {
      if (e[3] && !(e[3] & CMASK[cid])) return false;
      if (e[5] && !(GAME && +GAME.skills[SKL[e[5][0]]] > 0)) return false;   // (worn only with a profession: yours at any rank, it still grows; jj Gear's EquipOK grow)
      if (e[6] && !raceBit(e[6])) return false;
      if (x.c === 2) {
        if (x.s !== 14 && (x.s === 20 || (W.wprof[cid] || []).indexOf(x.s) < 0)) return false;   // (a fishing pole is no weapon: jj Gear's canUseWeapon)
        if (x.inv === 22 && !(DW_LV[cid] && L >= DW_LV[cid])) return false;
        if (cid === 3 && RANGED_INV[x.inv] && !HUNT_RG[x.s]) return false;
        // a weapon your race doesn't start with waits for its trainer (level 10, or the weapon's own trainer level)
        var r = me0().race, st = x.s !== 14 && r && W.startw && W.startw[r] && W.startw[r][cid];
        return !st || st.indexOf(x.s) >= 0 || L >= Math.max(GR.TRAIN_LEVEL || 10, (W.wtrain || {})[x.s] || 0);
      }
      if (x.inv === 16 || x.s <= 0) return true;
      if (x.s === 6) return !!SHIELDS[cid];
      if (RELIC[x.s]) return RELIC[x.s] === cid;
      if (x.s >= 1 && x.s <= 4) { var m = +W.aprof[cid] || 1; if (m >= 3 && L < 40) m--; return x.s <= m; }
      return false;
    }
    var KBIT = { q: 1, d: 2, t: 2, c: 4, b: 8, r: 32, v: 16 }, KORD = { q: 0, d: 1, t: 2, v: 3, c: 4, r: 5, b: 6 };   // (r: a world rare's own loot, its own Rares chip)
    function getAt(x, e, cid, side, all) {   // the easiest place to get it: [level, source] (lowest level, then KORD)
      var best = null;
      e[4].forEach(function (s) {
        if ((!all && !(B.src & KBIT[s[0]])) || (s[2] && s[2] !== side) || (s[3] && !(s[3] & CMASK[cid]))) return;
        if (s[0] === 'q' && s[7] && !raceBit(s[7])) return;   // a quest only some races can take
        if (s[0] === 'c' && s[6] && GAME && GAME.cls === B.cl && !(+GAME.skills[s[4]] > 0)) return;   // made-by-you gear: only your own professions
        var lv = Math.max(x.rl || 0, s[1]);
        if (!best || lv < best[0] || (lv === best[0] && KORD[s[0]] < KORD[best[1][0]])) best = [lv, s];
      });
      return best;
    }
    // the list: the sim-checked picks (best.json) where this spec has them, each kept while it's open to you, else the best
    // score among what is; with no sim list, the best score in every slot (jj Gear's Best gear does the same: ns.ShownRow)
    var BSL = ['head', 'neck', 'shoulder', 'back', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet', 'finger1', 'finger2', 'trinket1', 'trinket2', 'mainhand', 'offhand', 'ranged'];
    var BINV = { head: [1], neck: [2], shoulder: [3], back: [16], chest: [5, 20], wrist: [9], hands: [10], waist: [6], legs: [7], feet: [8], finger1: [11], finger2: [11], trinket1: [12], trinket2: [12], ranged: [15, 25, 26, 28] };
    function tableRow(L) {   // 17 ids for level L (inside the list's levels), or null
      var t = BT && BT.T[B.cl + ':' + B.sp + ':' + (B.fa === 'A' ? 1 : 2)]; if (!t) return null;
      L = Math.max(t.f, Math.min(t.t, L));
      var row = t.r[t.f].slice();
      for (var lv = t.f + 1; lv <= L; lv++) { var d = t.r[lv]; if (d) for (var k in d) row[k - 1] = d[k]; }
      return row;
    }
    // a score both sides round the same way before comparing (Lua and JavaScript add the stats in another order)
    var rs = function (v) { return Math.round(v * 1e6); };
    function pick() {
      var cid = CLS[B.cl], L = B.lv, side = B.fa === 'A' ? 1 : 2, me = { cls: B.cl, spec: B.sp, lv: L, race: GAME && GAME.cls === B.cl ? GAME.race : 0 };
      var by = {}, cand = {};   // inventory type -> candidates; id -> candidate
      Object.keys(G.i).forEach(function (id) {
        var x = IBY[id], e = G.i[id]; if (!x || !wears(x, e, cid, L)) return;
        var at = getAt(x, e, cid, side); if (!at || at[0] > L) return;
        var c = { x: x, e: e, lv: at[0], s: at[1] };
        c.sc = score(W, me, e[0], e[1], e[2], x.inv, 'main');
        if (x.inv === 13 || x.inv === 22) c.off = score(W, me, e[0], e[1], e[2], x.inv, 'off');
        c.off2 = c.off != null ? c.off : c.sc;   // (in the off hand: a weapon's off-hand score, a shield's or held item's own)
        (by[x.inv] = by[x.inv] || []).push(c); cand[x.id] = c;
      });
      var top = function (invs, n, key, skip) {
        var l = []; invs.forEach(function (v) { l = l.concat(by[v] || []); });
        key = key || 'sc';
        return l.filter(function (c) { return c[key] > 0 && !(skip && skip[c.x.id]); })
          .sort(function (a, b) { return rs(b[key]) - rs(a[key]) || a.lv - b.lv || a.x.id - b.x.id; }).slice(0, n);
      };
      // weapons by score: every setup the spec uses (two-hander, two weapons, one-hander + shield or off-hand item), the best
      function arms() {
        var list = (SETUPS[B.cl] || {})[B.sp] || ['twohand', 'held'];
        list = list.filter(function (k) { return k === 'dualwield' ? DW_LV[cid] && L >= DW_LV[cid] : k === 'shield' ? !!SHIELDS[cid] : true; });
        if (!list.some(function (k) { return k !== 'twohand'; })) list.push('onehand');
        var bestSet = null;
        list.forEach(function (k) {
          var r;
          if (k === 'twohand') { var t2 = top([17], 3); r = t2[0] ? { k: k, sc: t2[0].sc, rows: [{ name: 'Two-hand', g: [16, 17], c: t2[0], alt: t2.slice(1) }] } : null; }
          else {
            var mh = top([13, 21], 3), offInv = k === 'dualwield' ? [13, 22] : k === 'shield' ? [14] : k === 'held' ? [14, 23] : [];
            if (!mh[0]) return;
            var sk = {}; sk[mh[0].x.id] = 1;
            var oh = offInv.length ? top(offInv, 3, offInv[0] === 13 ? 'off' : 'sc', sk) : [];
            if (offInv.length && !oh[0]) return;
            var osc = oh[0] ? (oh[0].off != null && k === 'dualwield' ? oh[0].off : oh[0].sc) : 0;
            r = { k: k, sc: mh[0].sc + osc, rows: [{ name: 'Main hand', g: [16], c: mh[0], alt: mh.slice(1, 3) }] };
            if (oh[0]) r.rows.push({ name: 'Off hand', g: [17], c: oh[0], alt: oh.slice(1, 3), off: k === 'dualwield' });
          }
          if (r && (!bestSet || rs(r.sc) > rs(bestSet.sc))) bestSet = r;
        });
        return bestSet ? bestSet.rows : [];
      }
      var rows = [], tr = tableRow(L);
      if (tr) {
        var got = {}, taken = {};
        tr.forEach(function (id) { if (id) taken[id] = 1; });
        var mh0 = tr[14] && IBY[tr[14]], two = !!(mh0 && mh0.inv === 17);
        BSL.forEach(function (k, i) {
          var id = tr[i], c = id && cand[id];
          // (one you wear or have stays the pick, open or not, when you can wear it: jj Gear's ShownRow; o.has, Gear upgrades only)
          if (id && !c && o.has && o.has(+id) && IBY[id] && G.i[id] && wears(IBY[id], G.i[id], cid, L)) {
            var hx = IBY[id], he = G.i[id];
            c = cand[id] = { x: hx, e: he, lv: hx.rl || 0, s: null, sc: score(W, me, he[0], he[1], he[2], hx.inv, 'main') };
            if (hx.inv === 13 || hx.inv === 22) c.off = score(W, me, he[0], he[1], he[2], hx.inv, 'off');
            c.off2 = c.off != null ? c.off : c.sc;
          }
          if (id && !c) {   // the list's pick isn't open to you: the best of what is, in the same weapon setup
            var invs = k === 'mainhand' ? (two ? [17] : [13, 21]) : k === 'offhand' ? (DW_LV[cid] && L >= DW_LV[cid] ? [14, 22, 23, 13] : [14, 22, 23]) : BINV[k];
            c = top(invs, 1, k === 'offhand' ? 'off2' : 'sc', taken)[0] || null;
            if (c) taken[c.x.id] = 1;
          }
          // (the sim never tried anything there (a rogue's bow or gun is only its stats, a second trinket before 20): the best
          //  score, as every slot of a list without a sim; jj Gear 0.2.62 ShownRow does the same)
          if (!id && k !== 'mainhand' && k !== 'offhand') {
            c = top(BINV[k], 1, 'sc', taken)[0] || null;
            if (c) taken[c.x.id] = 1;
          }
          got[k] = c || null;
        });
        var alt = function (k, c) { var invs = k === 'mainhand' ? (two ? [17] : [13, 21]) : k === 'offhand' ? [14, 22, 23] : BINV[k]; var sk = {}; if (c) sk[c.x.id] = 1; return top(invs, 2, 'sc', sk); };
        BSLOT.forEach(function (s) {
          var k = s[0].toLowerCase();
          if (s[2].length > 1) {
            rows.push({ name: s[0], g: [s[2][0], s[2][1]], c: got[k + '1'], alt: alt(k + '1', got[k + '1']), pair: 0 });
            rows.push({ name: s[0], g: [s[2][0], s[2][1]], c: got[k + '2'], alt: [], pair: 1 });
          } else rows.push({ name: s[0], g: s[2], c: got[k], alt: alt(k, got[k]) });
        });
        // (a sim that already fights with two weapons before you can learn Dual Wield (warriors and hunters below 20): the two
        //  hands by score, as a list without a sim; jj Gear 0.2.64 ShownRow does the same)
        var o0 = tr[15] && IBY[tr[15]];
        if (o0 && (o0.inv === 13 || o0.inv === 22) && !(DW_LV[cid] && L >= DW_LV[cid])) rows = rows.concat(arms());
        else if (two && got.mainhand) rows.push({ name: 'Two-hand', g: [16, 17], c: got.mainhand, alt: alt('mainhand', got.mainhand) });
        else {   // (an off-hand item with no weapon open to you yet stays: jj Gear lists it too)
          if (got.mainhand) rows.push({ name: 'Main hand', g: [16], c: got.mainhand, alt: alt('mainhand', got.mainhand) });
          if (got.offhand) rows.push({ name: 'Off hand', g: [17], c: got.offhand, alt: [], off: got.offhand.x.c === 2 });
        }
        if (got.ranged) rows.push({ name: got.ranged.x.inv === 28 ? 'Relic' : 'Ranged', g: [18], c: got.ranged, alt: alt('ranged', got.ranged) });
        return rows;
      }
      BSLOT.forEach(function (s) {
        var t = top(s[1], (s[2].length > 1 ? 2 : 1) + 2);
        if (s[2].length > 1) {
          rows.push({ name: s[0], g: [s[2][0], s[2][1]], c: t[0], alt: t.slice(2, 4), pair: 0 });
          rows.push({ name: s[0], g: [s[2][0], s[2][1]], c: t[1], alt: [], pair: 1 });
        } else rows.push({ name: s[0], g: s[2], c: t[0], alt: t.slice(1, 3) });
      });
      rows = rows.concat(arms());
      var rg = top([15, 25, 26, 28], 3);
      if (rg[0]) rows.push({ name: rg[0].x.inv === 28 ? 'Relic' : 'Ranged', g: [18], c: rg[0], alt: rg.slice(1) });
      return rows;
    }

    var rows = pick();
    rows.slots = slotsOf(rows);
    // where an item you wear comes from, whatever the From chips say: [level, source] or null
    rows.from = function (id) { var x = IBY[id], e = G.i[id]; return x && e ? getAt(x, e, CLS[B.cl], B.fa === 'A' ? 1 : 2, true) : null; };
    return rows;
  };
  // the 17 picks in jj Gear's slot order (Best.lua B.slots: head ... ranged), from the rows
  var BSL17 = ['head', 'neck', 'shoulder', 'back', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet', 'finger1', 'finger2', 'trinket1', 'trinket2', 'mainhand', 'offhand', 'ranged'];
  WSBEST.SLOTS = BSL17;
  // the two ring (trinket) rows against the two you wear. A pick you wear stands against itself; else a pick takes the weaker
  // one's place, and your stronger one keeps the other row when it beats the other pick (jj Gear: ns.KeepTwo)
  WSBEST.two = function (rows, wornSc) {
    ['Finger', 'Trinket'].forEach(function (name) {
      var two = rows.filter(function (r) { return r.name === name; }), a = two[0], b = two[1];
      if (!a) return;
      var ws = a.g.map(function (g) { return wornSc[g]; }).filter(Boolean).sort(function (x, y) { return y.sc - x.sc; });
      var is = function (r, w) { return !!(r && r.c && w && r.c.x.id === w.w.id); }, sc = function (r) { return r && r.c ? r.c.sc : 0; };
      var beats = function (r, w) { return sc(r) > w.sc * LOSS + 1e-9; };
      if (b && sc(b) > sc(a)) { a = two[1]; b = two[0]; }
      var top = ws[0] || null, low = ws[1] || null;
      if (!b) { a.you = is(a, top) ? top : is(a, low) ? low : low || null; return; }
      if (!top) { a.you = b.you = null; return; }
      var worn = is(a, top) || is(a, low) ? a : is(b, top) || is(b, low) ? b : null;
      if (worn && worn === b && low && is(b, low) && beats(a, low) && !beats(b, top)) { a.you = low; b.you = top; }
      else if (worn) { var o = worn === a ? b : a; worn.you = is(worn, top) ? top : low; o.you = is(worn, top) ? low : top; }
      else if (!low) { if (beats(b, top)) { a.you = top; b.you = null; } else { a.you = null; b.you = top; } }
      else if (!beats(a, low) || beats(b, top)) { a.you = top; b.you = low; }
      else { a.you = low; b.you = top; }   // (the pick replaces the weaker one, the stronger one stays)
    });
  };
  // the rows once you know what is worn: where that beats the pick by 1% or more (jj Gear's rule), the row is your own
  // item and the pick is its first other choice, keep = the pick (Best.lua ns.Keeps, board 22 Dec: a row never names an
  // item you should not get). Each row's you = { w: worn item, sc, plus: the off hand beside it } (db.js draw)
  // o: cmp(c) -> WSGEAR.compare of a pick against what you wear (the item page's number: set bonuses, either hand),
  //    S(worn item, hand) -> its score, set(ids) -> what their set bonuses are worth, dual: your spec fights with two weapons at your level
  var LOSS = 1 - (GR.MIN_GAIN || 0.01);
  WSBEST.keep = function (rows, wornSc, IBY, o) {
    var out = [], hand = /^(Main hand|Off hand|Two-hand)$/, shot = /^(Ranged|Relic)$/, done = false;
    var down = function (p) { return p != null && p <= -GR.UP_PCT + GR.EPS; }, gain = function (a, b) { return b > 0 ? (a - b) / b * 100 : null; };
    var isWorn = function (id) { return Object.keys(wornSc).some(function (k) { return wornSc[k].w.id === id; }); };
    var own = function (w, sc) {
      var x = IBY[w.id] || { id: w.id, sl: w.sl, q: 1, ic: 'inv_misc_questionmark', inv: w.inv }, at = rows.from && rows.from(w.id);
      return { x: w.n && w.n !== x.n ? Object.assign({}, x, { n: w.n }) : x, lv: at ? at[0] : x.rl || 0, s: at ? at[1] : null, sc: sc };
    };
    // your own item's row: r the pick's row (null: the list has none), e = { w, sc }, p: how much worse the pick is, in %
    var mine = function (r, name, g, e, p, alts) {
      var c = r && r.c, pct = p == null ? 0 : Math.round(100 + p);
      var alt = (c ? [Object.assign({}, c, { pct: pct, pick: 1 })] : []).concat(alts || (r && r.alt) || []).slice(0, 2);
      return Object.assign({}, r || {}, { name: name, g: g, c: own(e.w, e.sc), keep: c || null, pct: pct, off: false, sum: 0, mate: null, alt: alt, you: { w: e.w, sc: e.sc } });
    };
    // a pick's row: the number the item's own page and jj Gear say, against what comes off
    var shown = function (r) {
      var on = r.c && Object.keys(wornSc).filter(function (k) { return wornSc[k].w.id === r.c.x.id; })[0];
      if (on) return Object.assign({}, r, { sum: 0, you: { w: wornSc[on].w, sc: wornSc[on].sc } });   // (you wear it, in whichever hand)
      var q = r.c && o.cmp(r.c);
      if (!q) return r;
      if (q.empty || !q.was.length) return Object.assign({}, r, { you: null });
      return Object.assign({}, r, { sum: q.new, you: { w: q.was[0], sc: q.old, plus: q.was[1] } });
    };
    // the two hands: what you'd hold once you have the picks worth getting (Best.lua ns.KeepHands: the same steps)
    function hands() {
      var mR = null, oR = null, M = wornSc[16] || null, O = wornSc[17] || null;
      rows.forEach(function (r) { if (r.name === 'Off hand') oR = r; else if (hand.test(r.name)) mR = r; });
      var a = mR && mR.c, b = oR && oR.c, S = o.S, p, q;
      var list = [mR, oR].filter(Boolean);
      if (!M && !O) return list.map(shown);
      if (M && M.w.inv === 17) {
        if (mR && mR.mate) p = gain(mR.sum, M.sc);
        else { q = a && !isWorn(a.x.id) && o.cmp(a); p = q && !q.empty ? q.pct : null; }
        if (a && !down(p)) return mR.mate ? list : list.map(shown);
        var both = [a, b].filter(Boolean).map(function (x) { return Object.assign({}, x, { pct: Math.round(100 + (p || 0)), pick: 1, both: a && b ? 1 : 0 }); });
        var two = mine(mR, 'Two-hand', [16, 17], M, p, []);
        two.alt = (b ? both : both.concat((mR && mR.alt) || [])).slice(0, 2); two.keep = a || b || null;
        return [two];
      }
      var id = function (x) { return x ? x.x.id : 0; }, A = id(a), B = id(b);
      if (a && a.x.inv === 17) {
        q = M && !isWorn(A) && o.cmp(a);
        if (!q || q.empty || !down(q.pct)) return list.map(shown);
        return [mine(mR, 'Main hand', [16], M, q.pct)].concat(O ? [mine(null, 'Off hand', [17], O, null)] : []);
      }
      // every pair that you hold and the picks can make, the best of them: { id, c (the pick) or w (you hold it), s: [main, off] }
      var dual = o.dual || (O && O.w.c === 2);
      var E = function (w, m, f) { return { id: w.w.id, inv: w.w.inv, w: w.w, s: [m, f] }; };
      var Me = M && E(M, M.sc, S(M.w, 'off')), Oe = O && E(O, S(O.w, 'main'), O.sc);
      var pickE = function (c) { return !c ? null : Me && Me.id === c.x.id ? Me : Oe && Oe.id === c.x.id ? Oe : { id: c.x.id, inv: c.x.inv, c: c, s: [c.sc, c.off2 != null ? c.off2 : c.sc] }; };
      var ae = pickE(a), be = pickE(b), twice = a && b && A === B;
      if (twice) be = Oe && Oe.id === B && Oe !== ae ? Oe : { id: B, inv: b.x.inv, c: b, s: [b.sc, b.off2 != null ? b.off2 : b.sc] };   // (two copies of one weapon)
      // (a pick its own page calls worse than yours never goes in)
      var bad = {}, loses = function (x) { if (!x || isWorn(x.x.id)) return null; var v = o.cmp(x); return v && !v.empty && down(v.pct) ? v.pct : null; };
      if (a) bad[A] = loses(a);
      if (b && bad[B] == null) bad[B] = loses(b);
      var rest = Object.keys(wornSc).filter(function (k) { return +k !== 16 && +k !== 17; }).map(function (k) { return wornSc[k].w.id; });
      var top = null, bm = null, bo = null;
      var tryIt = function (m, f) {
        if (!m && !f || m && f && (m === f || m.id === f.id && !(twice || m === Me && f === Oe))) return;
        if (m && !m.w && bad[m.id] != null || f && !f.w && bad[f.id] != null) return;
        if (f && f.inv === 13 && f !== Oe && f !== be && !dual) return;
        var t = (m ? m.s[0] : 0) + (f ? f.s[1] : 0);
        // (the list's two stand as the list has them; which hand each does more in is no reason to leave one out)
        if (m && m === ae && f && f === be && !ae.w && !be.w && ae.inv === 13 && be.inv === 13 && dual) t = Math.max(t, be.s[0] + ae.s[1]);
        t += o.set(rest.concat(m ? m.id : [], f ? f.id : []));
        // (only what you hold already: both of them, and the other way round when that is worth a step)
        if ((!m || m.w) && (!f || f.w)) {
          if (Me && Oe && !(m && f)) return;
          if (m && m === Oe || f && f === Me) t = t / 1.01;
        }
        if (top == null || t > top + 1e-6) { top = t; bm = m; bo = f; }
      };
      var offs = function (m) { if (be) tryIt(m, be); tryIt(m, Oe); if (ae && ae.inv === 13) tryIt(m, ae); if (Me && Me.inv === 13) tryIt(m, Me); tryIt(m, null); };
      if (ae) offs(ae);
      if (Me) offs(Me);
      if (be && be.inv === 13 && be !== Me) { tryIt(be, Oe); if (Me && Me.inv === 13) tryIt(be, Me); }
      offs(null);
      // each hand's row: the pick, yours in its place, or the list's other pick (it stands beside yours)
      var side = function (r, name, g, h, e) {
        var c = r && r.c;
        if (!e || c && e.id === c.x.id) return r && shown(r);
        if (e.w) { p = c ? bad[c.x.id] != null ? bad[c.x.id] : gain((h ? be : ae).s[h], e.s[h]) : null; return mine(r, name, [g], { w: e.w, sc: e.s[h] }, down(p) ? p : null); }
        var alt = (c && !isWorn(c.x.id) ? [Object.assign({}, c, { pct: 100 })] : []).concat(((r && r.alt) || []).filter(function (x) { return x.x.id !== e.id; }));
        var k = e.s[h] > 0 && c ? (h ? be : ae).s[h] / e.s[h] : 1;
        return shown(Object.assign({}, r || {}, { name: name, g: [g], c: Object.assign({}, e.c, { sc: e.s[h] }), off: false, mate: null,
          alt: alt.map(function (x) { return Object.assign({}, x, { pct: Math.round(x.pct * k) }); }).slice(0, 2) }));
      };
      return [side(mR, 'Main hand', 16, 0, bm), side(oR, 'Off hand', 17, 1, bo)].filter(Boolean);
    }
    var put = function () { if (!done) { done = true; out = out.concat(hands()); } };
    rows.forEach(function (r) {
      if (hand.test(r.name)) { put(); return; }
      if (shot.test(r.name)) put();
      var y = r.you, c = r.c, n = r;
      if (r.pair == null) { n = shown(r); if (n.you) y = n.you; }   // (a ring or a trinket: WSBEST.two said which of yours it is against)
      var sc = c ? n.sum || c.sc : 0;
      if (!r.you || (c && (!n.you || !(y.sc > 0) || isWorn(c.x.id) && c.x.id === r.you.w.id || sc > y.sc * LOSS + 1e-9))) { out.push(n); return; }
      out.push(mine(r, r.name, r.g, { w: r.you.w, sc: r.you.sc }, c ? gain(sc, y.sc) : null));
    });
    put();
    if (wornSc[18] && !rows.some(function (r) { return shot.test(r.name); })) out.push(mine(null, wornSc[18].w.inv === 28 ? 'Relic' : 'Ranged', [18], wornSc[18], null));
    out.from = rows.from; out.slots = rows.slots;
    return out;
  };
  function slotsOf(rows) {
    var out = {};
    rows.forEach(function (r) {
      var k = r.name === 'Two-hand' || r.name === 'Main hand' ? 'mainhand' : r.name === 'Off hand' ? 'offhand' : r.name === 'Ranged' || r.name === 'Relic' ? 'ranged'
        : r.name.toLowerCase() + (r.pair != null ? r.pair + 1 : '');
      out[k] = r.c || null;
    });
    return BSL17.map(function (k) { return out[k] || null; });
  }
  // how close what you wear is to that list (jj Gear's Mine.lua ns.MyGear, its overall %): every slot your item's score
  // against the pick's (rings and trinkets: your better one against the better pick; weapons: a two-hander against a main
  // hand plus off hand counts as one), each slot at most the pick's. picks: 17 items ({ inv, st, dps, speed, id }) or null;
  // worn: game slot (1-18) -> item; S(item, hand) -> its score at the list's level. -> 0-100, or null (no list)
  WSBEST.myGear = function (picks, worn, S) {
    var NUM = { head: 1, neck: 2, shoulder: 3, back: 15, chest: 5, wrist: 9, hands: 10, waist: 6, legs: 7, feet: 8, finger1: 11, finger2: 12, trinket1: 13, trinket2: 14, mainhand: 16, offhand: 17, ranged: 18 };
    var out = [], at = {};
    BSL17.forEach(function (k, i) {
      var x = worn[NUM[k]] || null, b = picks[i] || null, hand = k === 'offhand' ? 'off' : k === 'mainhand' ? 'main' : 'main';
      out[i] = { key: k, x: x, bx: b, best: b ? b.id : 0, w: x ? S(x, hand) : 0, b: b ? S(b, hand) : 0 };
      at[k] = out[i];
    });
    [['finger1', 'finger2'], ['trinket1', 'trinket2']].forEach(function (pr) {
      var a = at[pr[0]], c = at[pr[1]];
      var hi = a.b >= c.b ? a.b : c.b, lo = a.b >= c.b ? c.b : a.b, hiB = a.b >= c.b ? a.best : c.best, loB = a.b >= c.b ? c.best : a.best;
      var first = a.w >= c.w ? a : c, second = first === a ? c : a;
      first.pairB = hi; second.pairB = lo; a.b = hi; c.b = hi; first.best = hiB; second.best = loB;
    });
    var two = function (x) { return !!(x && x.inv === 17); };
    var mh = at.mainhand, oh = at.offhand;
    if (two(mh.x) !== two(mh.bx) || (two(mh.bx) && oh.x)) { mh.w += oh.w; mh.b += oh.b; oh.joined = true; }
    var sw = 0, sb = 0;
    out.forEach(function (e) {
      if (e.joined || !(e.b > 0)) return;
      var pb = e.pairB != null ? e.pairB : e.b;
      sw += Math.min(e.w, pb); sb += pb;
    });
    return sb > 0 ? sw / sb * 100 : null;
  };
  window.WSBEST = WSBEST;
})();
