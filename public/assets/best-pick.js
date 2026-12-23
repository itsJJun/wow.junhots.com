/* Best gear by level's pick, shared (board 22 Dec): the Items pages' Best gear by level (/item/?v=best, db.js) and Gear
   upgrades' "% of best now" use the same row, the one jj Gear's Best gear window shows (Best.lua ns.ShownRow, checked
   slot by slot by scripts/check_best_parity.py), so "% of best now" is jj Gear's own number (Mine.lua ns.MyGear).
   Data: /item/data/g.json (the pool), roll.json (random rolls), w.json (weights and wear rules): scripts/best_gear.py.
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
  function score(W, me, st, dps, speed, inv, hand, id) {
    return GR.score(GR.weights(W.W, me.cls, me.spec, me.lv), { id: id, st: st, dps: dps, speed: speed, inv: inv }, hand, me.race);
  }
  var WSBEST = { BSLOT: BSLOT };
  // o = { B: { cl, sp, lv, fa ('A'|'H'), src (the From chips' bits) }, W (w.json), G (g.json),
  //       IBY: id -> the item ({ id, inv, c, s, rl, ... }), GAME: your game file ({ cls, race, skills }) or null,
  //       has(id) -> you wear it or carry it (it is open to you then, whatever the From chips say) or null,
  //       R (roll.json: the items with a random roll) or null, listed(id, "of the Boar") -> its price on the auction house now, or 0 }
  // -> the rows Best gear by level lists: [{ name, g (game slots), c ({ x, e, lv, s, sc, off }), alt, pair, off }], and
  //    rows.slots: the 17 picks in jj Gear's order (head ... ranged), each c or null
  WSBEST.pick = function (o) {
    var B = o.B, W = o.W, G = o.G, IBY = o.IBY, GAME = o.GAME;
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
    // the list: the best score in every slot among what is open to you (jj Gear's Best gear does the same: ns.ScoreRow). One
    // score for the list and for every "+6%", so the list never picks what its own numbers call worse (board 22 Dec)
    var BINV = { head: [1], neck: [2], shoulder: [3], back: [16], chest: [5, 20], wrist: [9], hands: [10], waist: [6], legs: [7], feet: [8], finger1: [11], finger2: [11], trinket1: [12], trinket2: [12], ranged: [15, 25, 26, 28] };
    // a score both sides round the same way before comparing (Lua and JavaScript add the stats in another order)
    var rs = function (v) { return Math.round(v * 1e6); };
    function pick() {
      var cid = CLS[B.cl], L = B.lv, side = B.fa === 'A' ? 1 : 2, me = { cls: B.cl, spec: B.sp, lv: L, race: GAME && GAME.cls === B.cl ? GAME.race : 0 };
      var by = {};   // inventory type -> candidates (cand: id -> candidate)
      Object.keys(G.i).forEach(function (id) {
        var x = IBY[id], e = G.i[id]; if (!x || !wears(x, e, cid, L)) return;
        var at = getAt(x, e, cid, side);
        if (!at || at[0] > L) { if (!(o.has && o.has(+id)) || (x.rl || 0) > L) return; at = [x.rl || 0, null]; }
        var c = { x: x, e: e, lv: at[0], s: at[1] };
        c.sc = score(W, me, e[0], e[1], e[2], x.inv, 'main', x.id);
        if (x.inv === 13 || x.inv === 22) c.off = score(W, me, e[0], e[1], e[2], x.inv, 'off', x.id);
        c.off2 = c.off != null ? c.off : c.sc;   // (in the off hand: a weapon's off-hand score, a shield's or held item's own)
        (by[x.inv] = by[x.inv] || []).push(c); cand[x.id] = c;
      });
      // an item with its best roll for you in one hand (rolls: the ones it can come with, or those for sale now), best first
      // as jj Gear's ns.Rolls: the higher score, then the name
      function rolled(x, e, at, hand, ok) {
        var best = null, bs = 0;
        GR.suffixes(R, { id: x.id, c: x.c, s: x.s, v: x.inv, x: e[7], l: e[8], q: e[9] }).forEach(function (sf) {
          if (ok && !ok(sf.name)) return;
          var st = Object.assign({}, e[0]), dps = sf.caster && e[10] ? e[10] : e[1];
          for (var k in sf.st) st[k] = (st[k] || 0) + sf.st[k];
          var v = rs(score(W, me, st, dps, e[2], x.inv, hand, x.id));
          if (v > 0 && (!best || v > bs || v === bs && sf.name < best.roll)) { bs = v; best = { roll: sf.name, st: st, dps: dps }; }
        });
        if (!best) return null;
        var c = { x: Object.assign({}, x, { n: x.n + ' ' + best.roll }), e: [best.st, best.dps, e[2], e[3], e[4], e[5], e[6]], lv: at[0], s: at[1], roll: best.roll };
        c.sc = score(W, me, best.st, best.dps, e[2], x.inv, 'main', x.id);
        if (x.inv === 13 || x.inv === 22) c.off = score(W, me, best.st, best.dps, e[2], x.inv, 'off', x.id);
        c.off2 = c.off != null ? c.off : c.sc;
        return c;
      }
      // a roll that is for sale right now is as sure as any item, with its price (board 22 Dec): in the list with World drops
      // on, beside it otherwise
      var R = o.R || null, sale = {};
      if (R && o.listed) Object.keys(R.i).forEach(function (id) {
        var x = IBY[id], e = R.i[id], price = {}; if (!x || (x.rl || 0) > L || !wears(x, e, cid, L)) return;
        var c = rolled(x, e, [x.rl || 0, ['b', 0, 0, 0]], 'main', function (n) { return (price[n] = o.listed(+id, n) || 0) > 0; });
        if (!c) return;
        c.ah = price[c.roll];
        if (B.src & KBIT.b && !(o.has && o.has(+id))) { (by[x.inv] = by[x.inv] || []).push(c); cand[id] = c; } else sale[id] = c;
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
            var sk = {}; if (mh[0]) sk[mh[0].x.id] = 1;
            var oh = offInv.length ? top(offInv, 3, offInv[0] === 13 ? 'off' : 'sc', sk) : [];
            if (!mh[0] && !oh[0]) return;   // (one hand alone, where your sources have nothing for the other)
            // (two weapons, one with an effect that does more in the off hand: the best main hand goes there and the next one in the
            // main hand, when the two then score more: Felstriker and Dragon's Call. jj Gear: ns.ScoreRow)
            if (k === 'dualwield' && mh[1] && mh[0].off != null && rs(mh[1].sc + mh[0].off) > rs(mh[0].sc + (oh[0] ? oh[0].off : 0))) {
              mh = [mh[1], mh[0]].concat(mh.slice(2)); sk = {}; sk[mh[0].x.id] = 1;
              oh = [mh[1]].concat(top(offInv, 3, 'off', sk).filter(function (c) { return c !== mh[1]; }));
            }
            var osc = oh[0] ? (oh[0].off != null && k === 'dualwield' ? oh[0].off : oh[0].sc) : 0;
            r = { k: k, sc: (mh[0] ? mh[0].sc : 0) + osc, rows: [{ name: 'Main hand', g: [16], c: mh[0], alt: mh.slice(1, 3) }] };
            if (oh[0]) r.rows.push({ name: 'Off hand', g: [17], c: oh[0], alt: oh.slice(1, 3), off: k === 'dualwield' });
          }
          if (r && (!bestSet || rs(r.sc) > rs(bestSet.sc))) bestSet = r;
        });
        return bestSet ? bestSet.rows : [];
      }
      // the best three of a row's kind by score (one: a one-hander for the main hand, two: a two-hander, off: the off hand):
      // what stands in when neither the list's pick nor what you wear is the most you can get (WSBEST.keep)
      // what the list can't count on (WSBEST.beside), worked out when asked for: roll, a drop from your sources that is
      // better if it rolls right; off, anything from a source you switched off; sale, those of them for sale now. The best three of a row's kind
      var M = null, mtop = {};
      // off: only the kinds your spec pairs with a one-hander, or the kind that stands there now (like: 'weapon' or 'held')
      maybe = function (kind, t, like) {
        var pk = kind === 'off' && GR.pairKinds(B.cl, B.sp, L), mk = kind + t + (kind === 'off' && !pk && like || '');
        if (mtop[mk]) return mtop[mk];
        if (!M) {
          M = { roll: {}, off: {}, sale: {}, sure: by };   // (sure: what the list has weighed, for a pair with one of the others)
          var add = function (l, inv, c) { if (c && (c.sc > 0 || c.off2 > 0)) (M[l][inv] = M[l][inv] || []).push(c); };
          Object.keys(G.i).forEach(function (id) {
            var x = IBY[id], e = G.i[id]; if (!x || cand[id] || !wears(x, e, cid, L)) return;
            var at = getAt(x, e, cid, side, true); if (!at || at[0] > L) return;
            var c = { x: x, e: e, lv: at[0], s: at[1], sc: score(W, me, e[0], e[1], e[2], x.inv, 'main', x.id) };
            if (x.inv === 13 || x.inv === 22) c.off = score(W, me, e[0], e[1], e[2], x.inv, 'off', x.id);
            c.off2 = c.off != null ? c.off : c.sc;
            c.ah = o.listed ? o.listed(+id, '') : 0;
            add('off', x.inv, c); if (c.ah) add('sale', x.inv, c);
          });
          Object.keys(sale).forEach(function (id) { add('off', sale[id].x.inv, sale[id]); add('sale', sale[id].x.inv, sale[id]); });
          if (R) Object.keys(R.i).forEach(function (id) {
            var x = IBY[id], e = R.i[id]; if (!x || !wears(x, e, cid, L)) return;
            var at = getAt(x, e, cid, side), on = !!(at && at[0] <= L); if (!on) at = getAt(x, e, cid, side, true);
            if (!at || at[0] > L) return;
            add(on ? 'roll' : 'off', x.inv, rolled(x, e, at, 'main'));
          });
        }
        var dw = DW_LV[cid] && L >= DW_LV[cid], key = kind === 'off' ? 'off2' : 'sc', l = [];
        (kind === 'one' ? [13, 21] : kind === 'two' ? [17] : kind === 'off' ? (dw ? [14, 22, 23, 13] : [14, 22, 23]).filter(function (v) { return pk ? pk[v] : !like || (v === 13 || v === 22) === (like === 'weapon'); }) : BINV[kind]).forEach(function (v) { l = l.concat(M[t][v] || []); });
        return (mtop[mk] = l.filter(function (c) { return c[key] > 0; }).sort(function (a, b) { return rs(b[key]) - rs(a[key]) || a.lv - b.lv || a.x.id - b.x.id; }).slice(0, 3));
      };
      var rows = [];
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

    var maybe, cand = {}, rows = pick();
    rows.slots = slotsOf(rows);
    rows.maybe = maybe;
    rows.open = function (id) { var c = cand[id]; return c && !c.roll ? c : null; };   // (open to you at this level, or yours already)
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
  //    S(worn item, hand) -> its score, set(ids) -> what their set bonuses are worth, dual: your spec fights with two weapons at your level,
  //    sets: WSGEAR.sets (the pieces of the sets you wear one of: their bonus can make one the best)
  var LOSS = 1 - (GR.MIN_GAIN || 0.01);
  WSBEST.keep = function (rows, wornSc, IBY, o) {
    var out = [], hand = /^(Main hand|Off hand|Two-hand)$/, shot = /^(Ranged|Relic)$/, done = false;
    var down = function (p) { return p != null && p <= -GR.UP_PCT + GR.EPS; }, gain = function (a, b) { return b > 0 ? (a - b) / b * 100 : null; };
    var isWorn = function (id) { return Object.keys(wornSc).some(function (k) { return wornSc[k].w.id === id; }); };
    var own = function (w, sc) {
      var x = IBY[w.id] || { id: w.id, sl: w.sl, q: 1, ic: 'inv_misc_questionmark', inv: w.inv }, at = rows.from && rows.from(w.id);
      return { x: w.n && w.n !== x.n ? Object.assign({}, x, { n: w.n }) : x, lv: at ? at[0] : x.rl || 0, s: at ? at[1] : null, sc: sc };
    };
    var dual = o.dual || !!(wornSc[17] && wornSc[17].w.c === 2);
    // the pieces open to you of the sets you wear one of, those you wear left out (Best.lua ns.SetMates)
    var mates = [];
    if (o.sets && rows.open) Object.keys(wornSc).map(function (k) { return o.sets.setOf[wornSc[k].w.id]; }).filter(function (sid, i, l) { return sid != null && l.indexOf(sid) === i; }).forEach(function (sid) {
      o.sets.ids(sid).forEach(function (id) { var c = !isWorn(id) && rows.open(id); if (c) mates.push(c); });
    });
    mates.sort(function (x, y) { return x.x.id - y.x.id; });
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
      // (the other weapon of a set you wear one of: its bonus counts in the pair)
      mates.forEach(function (c) {
        var e = { id: c.x.id, inv: c.x.inv, c: c, s: [c.sc, c.off2] };
        if (e.inv === 13 || e.inv === 21) { tryIt(e, Oe); if (be) tryIt(e, be); }
        if ((e.inv === 13 || e.inv === 22) && dual) { if (Me) tryIt(Me, e); if (ae) tryIt(ae, e); }
      });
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
    rows.forEach(function (r, i) {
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
    setKeeps();
    out.mates = mates; out.from = rows.from; out.slots = rows.slots; out.maybe = rows.maybe;
    return out;
    // the sets you wear a piece of: a row names a set's piece where all the rows together do more with it than without it, the
    // set's bonus counted once and what you wear of it kept (Best.lua ns.SetKeeps: the same steps)
    function setKeeps() {
      if (!o.set) return;
      var setOf = function (id) { return o.sets.setOf[id]; }, bySet = {}, sids = [], best, i;
      mates.forEach(function (c) {
        var row = rowOf(c.x.inv), q = row && o.cmp(c), sid = setOf(c.x.id);
        if (!q || !(q.empty || GR.isUp(q))) return;
        if (!bySet[sid]) { bySet[sid] = []; sids.push(+sid); }
        bySet[sid].push({ id: c.x.id, k: row, s: c.sc, c: c });
      });
      if (!sids.length) return;
      sids.sort(function (x, y) { return x - y; });
      // plan: what each row names ({ id, s }; by row, two for rings and trinkets); rows the list has none for are not there
      var plan = {}, at = {}, hands = [];
      out.forEach(function (r, n) {
        if (hand.test(r.name) || shot.test(r.name)) { if (r.c) hands.push(r.c.x.id); return; }
        (plan[r.name] = plan[r.name] || []).push({ id: r.c ? r.c.x.id : 0, s: r.c ? r.c.sc : 0 }); (at[r.name] = at[r.name] || []).push(n);
      });
      var was = plan;
      var total = function (p) {
        var ids = hands.slice(), t = 0;
        Object.keys(p).forEach(function (k) { p[k].forEach(function (e) { if (e.id) { ids.push(e.id); t += e.s; } }); });
        return t + o.set(ids);
      };
      var put = function (p, e, sid) {   // (a ring: in place of the one that does less, never of the set's own)
        if (!p[e.k] || Object.keys(p).some(function (k) { return p[k].some(function (x) { return x.id === e.id; }); })) return p;
        var l = p[e.k].slice(), n = 0;
        if (l.length > 1) {
          var fa = l[0].id && +setOf(l[0].id) === sid, fb = l[1].id && +setOf(l[1].id) === sid;
          if (fa && fb) return null;
          n = fa || !fb && l[1].s < l[0].s ? 1 : 0;
        }
        l[n] = e;
        var q = Object.assign({}, p); q[e.k] = l; return q;
      };
      best = total(plan);
      for (i = 0; i < 8; i++) {
        var b = null, bt = 0;
        sids.forEach(function (sid) {
          var back = plan;
          for (var k = 1; k <= 15; k++) {
            var w = wornSc[k], rk = w && +setOf(w.w.id) === sid && rowOf(w.w.inv);
            if (rk) back = put(back, { id: w.w.id, k: rk, s: w.sc, w: w, g: k }, sid) || back;
          }
          bySet[sid].forEach(function (m) {
            [put(plan, m, sid), put(back, m, sid)].forEach(function (p) {
              var t = p && p !== plan ? total(p) : 0;
              if (t - best > 0.01 * m.s + 1e-6 && (!b || t > bt + 1e-6)) { b = p; bt = t; }
            });
          });
        });
        if (!b) break;
        plan = b; best = bt;
      }
      Object.keys(plan).forEach(function (name) {
        plan[name].forEach(function (e, n) {
          if (e === was[name][n]) return;
          var r = out[at[name][n]], pick = r.c && !isWorn(r.c.x.id) ? r.c : r.keep || null;
          if (e.w) { out[at[name][n]] = mine(Object.assign({}, r, { c: pick, keep: undefined }), r.name, r.g, e.w, null); return; }
          var k = r.c && e.s > 0 ? r.c.sc / e.s : 0;
          var alt = (pick ? [Object.assign({}, pick, { pct: Math.round(100 * pick.sc / e.s) })] : []).concat((r.alt || []).filter(function (a) { return a.x.id !== e.id && !(pick && a.x.id === pick.x.id); }).map(function (a) {
            return Object.assign({}, a, { pct: Math.round((a.pct != null ? a.pct : r.c && r.c.sc > 0 ? a.sc / r.c.sc * 100 : 0) * k) }); })).slice(0, 2);
          out[at[name][n]] = shown(Object.assign({}, r, { c: e.c, over: pick, keep: undefined, pct: undefined, sum: 0, off: false, mate: null, alt: alt }));
        });
      });
    }
  };
  function rowOf(inv) { var b = BSLOT.filter(function (b) { return b[1].indexOf(inv) >= 0; })[0]; return b && b[0]; }
  // what does more than a row's item on its own, but less with the other rows (a set's bonus counted once: setKeeps): the row's
  // hover says so, r.alone = { c, pct } (Best.lua ns.SetAlone)
  function setAlone(rows, o) {
    if (!o.cmp || !rows.mates || !rows.mates.length) return;
    var on = {}, cand = {};
    rows.forEach(function (r) { if (r.c) on[r.c.x.id] = 1; });
    var add = function (c) { var k = rowOf(c.x.inv); if (k) (cand[k] = cand[k] || []).push(c); };
    rows.mates.forEach(add);
    rows.forEach(function (r) { var p = r.keep || r.over; if (p && r.c && p.x.id !== r.c.x.id) add(p); });   // (the list's own pick too, where another stands for the set)
    Object.keys(cand).forEach(function (name) {
      var does = function (r, was) { if (!r.c) return 0; var q = !o.worn(r.c.x.id) && o.cmp(r.c); return q ? q.new : was; };
      var l = rows.filter(function (r) { return r.name === name; }), r = l[0], b = null;
      if (!r) return;
      if (l[1] && does(l[1], l[1].c && l[1].c.sc) < does(l[0], l[0].c && l[0].c.sc)) r = l[1];
      cand[name].forEach(function (c) {
        var q = !on[c.x.id] && !o.worn(c.x.id) && o.cmp(c);
        if (!q || !(q.empty || GR.isUp(q)) || !(q.new * LOSS > does(r, q.old || 0) + 1e-6)) return;
        if (!b || q.new > b.n + 1e-6) b = { c: c, pct: q.empty ? null : q.pct, n: q.new };
      });
      if (b) r.alone = b;
    });
  }
  // your set's pieces against the list's own picks for their rows, all of them at once: a row keeps a piece for the set's bonus
  // and no single pick beats it, but together they can. r.all = { c: [the picks], pct } (Best.lua ns.SetOut: the same sums)
  function setOut(rows, o) {
    if (!o.cmp || !o.set || !o.sets) return;
    var ids = rows.filter(function (r) { return r.c; }).map(function (r) { return r.c.x.id; }), bySet = {};
    rows.forEach(function (r) {
      var sid = r.c && r.pair == null && rowOf(r.c.x.inv) && o.worn(r.c.x.id) && o.sets.setOf[r.c.x.id], p = r.keep;
      if (sid && p && ids.indexOf(p.x.id) < 0) (bySet[sid] = bySet[sid] || []).push(r);
    });
    Object.keys(bySet).forEach(function (sid) {
      var l = bySet[sid]; if (l.length < 2) return;
      var own = l.map(function (r) { return r.c.x.id; }), none = ids.filter(function (i) { return own.indexOf(i) < 0; }), rest = o.set(none);
      var sum = function (f) { return l.reduce(function (t, r) { return t + f(r).sc; }, 0); };
      var old = sum(function (r) { return r.c; }) + o.set(ids) - rest;
      var now = sum(function (r) { return r.keep; }) + o.set(none.concat(l.map(function (r) { return r.keep.x.id; }))) - rest;
      var pct = old > 0 ? (now - old) / old * 100 : null;
      if (pct != null && GR.isUp({ pct: pct })) l.forEach(function (r) { r.all = { c: l.map(function (q) { return q.keep; }), pct: pct }; });
    });
  }
  // the last word on "the best" (board 22 Dec): no row may say it while something you could still get is better. Each row's
  //   beside = { c, pct }: a drop from your sources that is better if it rolls right (c.roll), or one from a source you
  //            switched off that is for sale now (c.ah its price); pct against what you wear, null with nothing to weigh it against
  //   more   = { c, pct }: better than the row, but from a source you switched off: "best from the sources you picked"
  //   (two together, a one-hander and an off hand: mate = the other one)
  // jj Gear: ns.Beside. o: cmp, dual and set as in WSBEST.keep (cmp left out: by score alone), worn(id): you wear it,
  //    kinds: WSGEAR.pairKinds, wornSc: what you wear
  WSBEST.beside = function (rows, o) {
    if (!rows.maybe) return rows;
    setAlone(rows, o);
    setOut(rows, o);
    var sc = function (r) { return r.c ? r.off && r.c.off != null ? r.c.off : r.c.sc : 0; }, low = {};
    rows.forEach(function (r, i) { if (r.pair != null && r.c && (low[r.name] == null || sc(r) <= sc(rows[low[r.name]]))) low[r.name] = i; });   // (rings: the weaker row gives way first; an empty one says nothing of best)
    // (the two hands count together: a weapon is better than the row when the hands it makes beat the hands the two rows make)
    var h1 = rows.filter(function (r) { return r.name === 'Main hand' || r.name === 'Two-hand'; })[0], h2 = rows.filter(function (r) { return r.name === 'Off hand'; })[0];
    var one = h1 ? sc(h1) : 0, two = h2 ? h2.c ? h2.c.off2 != null ? h2.c.off2 : h2.c.sc : 0 : 0, hands = one + two;
    var took = {};   // (the better ring row is judged without the one that takes the weaker row: two better rings, and neither of yours is the best)
    var weak = rows.filter(function (r, i) { return !(r.pair != null && low[r.name] !== i); });
    weak.concat(rows.filter(function (r) { return weak.indexOf(r) < 0; })).forEach(function (r) {
      if (!r.c) return;
      var strong = weak.indexOf(r) < 0;
      if (strong && !took[r.name]) return;
      var hand = r === h1 || r === h2, other = r === h1 ? two : one;
      var own = o.worn(r.c.x.id), base = own ? 0 : r.you && r.you.sc > 0 ? ((r.sum || sc(r)) - r.you.sc) / r.you.sc * 100 : null;
      var kinds = r.name === 'Two-hand' ? ['two', 'one'] : r.name === 'Main hand' ? ['one', 'two'] : r.name === 'Off hand' ? ['off'] : /^(Ranged|Relic)$/.test(r.name) ? ['ranged'] : [r.name.toLowerCase() + (r.pair != null ? '1' : '')];
      var best = function (t) {
        var b = null;
        kinds.forEach(function (k, kn) {
          rows.maybe(k, t, k === 'off' ? r.c.x.c === 2 ? 'weapon' : 'held' : null).forEach(function (c) {
            if (k === 'off' && c.x.c === 2 && o.dual === false) return;
            var s = k === 'off' ? c.off2 : c.sc, q = o.cmp ? o.cmp(c) : null, p = q && !q.empty ? q.pct : null;
            if (strong && c.x.id === took[r.name].c.x.id) return;
            if (o.cmp && !q) return;   // (no verdict: a unique one you wear already)
            if (q && !q.empty && !(p != null && p >= GR.UP_PCT - GR.EPS) && !(p == null && q.new > q.old)) return;
            if (hand) {   // (and its percent only when its verdict is about this hand)
              s += k === 'two' || k === 'one' && r.name === 'Two-hand' ? 0 : other;
              if (s * LOSS <= hands) return;
              if (p != null && (q.slot === 'off hand') !== (r === h2)) p = null;
            } else if (strong) { p = null; if (s * LOSS <= sc(r)) return;   // (its percent is against your weaker one)
            } else if (p != null && base != null && r.pair == null ? p < base + GR.UP_PCT - GR.EPS : kn || s * LOSS <= sc(r)) return;
            if (!b || hand && s > b.s + 1e-6 || !hand && ((p || 0) > (b.pct || 0) + 1e-6 || !((b.pct || 0) > (p || 0) + 1e-6) && s > b.s + 1e-6)) b = { c: c, pct: p, s: s };
          });
        });
        return b;
      };
      var a = best('roll'), b = best('sale');
      r.more = best('off');
      if (r.pair != null && !strong) took[r.name] = [a, b, r.more].filter(Boolean).sort(function (x, y) { return y.s - x.s; })[0];
      r.beside = a && !(b && (b.pct || 0) >= (a.pct || 0)) ? a : b;
    });
    // two together: a one-hander and an off hand can beat your two-hander, or your two weapons, where neither does alone. t 'roll':
    // both from your sources, one of them with luck; 'off': one from a source you switched off
    if (h1 && h1.c && o.kinds && !h1.beside && !h1.more && !(h2 && (h2.beside || h2.more))) {
      var ws = o.cmp && o.wornSc || {}, w1 = ws[16], w2 = ws[17], wh = (w1 ? w1.sc : 0) + (w2 ? w2.sc : 0);
      var rest = Object.keys(ws).filter(function (k) { return +k !== 16 && +k !== 17; }).map(function (k) { return ws[k].w.id; });
      var worth = function (x, y) { return o.set ? o.set(rest.concat(x || [], y || [])) : 0; };
      var i1 = h1.c.x.id, i2 = h2 && h2.c ? h2.c.x.id : 0, base = wh > 0 ? wh + worth(w1 && w1.w.id, w2 && w2.w.id) : 0;
      var least = Math.max(hands + worth(i1, i2), base);
      ['roll', 'off'].forEach(function (t) {
        var b = null, from = t === 'roll' ? ['sure', 'roll'] : ['sure', 'roll', 'off'];
        from.forEach(function (p) { rows.maybe('one', p).forEach(function (m) { from.forEach(function (q) { rows.maybe('off', q).forEach(function (f) {
          if (p !== t && q !== t || m.x.id === f.x.id || f.x.c === 2 && !o.dual || !o.kinds[f.x.inv]) return;
          var s = m.sc + f.off2 + worth(m.x.id, f.x.id);
          if (s * LOSS > least && (!b || s > b.s + 1e-6)) b = { m: m, f: f, s: s, one: t === 'off' && p !== q ? 1 : 0 };
        }); }); }); });
        if (!b) return;
        var pct = base > 0 ? (b.s - base) / base * 100 : null, key = t === 'roll' ? 'beside' : 'more';
        if (b.m.x.id === i1 && i2) h2[key] = { c: b.f, pct: pct, s: b.s, one: b.one, mate: b.m };   // (your main hand's own weapon: the new one is the other)
        else {
          h1[key] = { c: b.m, pct: pct, s: b.s, one: b.one, mate: b.f };
          if (i2 && b.f.x.id !== i2) h2[key] = { c: b.f, pct: pct, s: b.s, one: b.one, mate: b.m, second: 1 };   // (one number for the two, beside the main hand)
        }
      });
    }
    return rows;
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
  WSBEST.myGear = function (picks, worn, S, w) {   // (w: the weights in force)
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
      // (an effect no score counts: its number is its stats alone, so the whole set's % leaves it out, as jj Gear's does)
      var fx = window.WSGEAR && WSGEAR.hasEffect && (WSGEAR.hasEffect(e.x, w) || (e === mh && oh.joined && WSGEAR.hasEffect(oh.x, w)));
      if (fx && !(e.x && e.x.id === e.best) && Math.min(100, e.w / e.b * 100) < 84.5) return;
      sw += Math.min(e.w, pb); sb += pb;
    });
    return sb > 0 ? sw / sb * 100 : null;
  };
  window.WSBEST = WSBEST;
})();
