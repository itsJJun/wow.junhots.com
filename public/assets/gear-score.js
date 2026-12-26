/* Gear scoring shared by Gear upgrades (/gear-upgrades/) and the Items pages (/item/: "Upgrade for you?", Best gear by
   level), so both always give the same score (board review 5 Dec). Mirrors the jj Gear addon's Scoring.lua:
   stats times the stat weights for your class, spec and level bracket, plus weapon DPS and speed, with racial bonuses.
   Also the wear rules both pages use. Load it before the page's own script. */
(function () {
  'use strict';
  var RANGED_INV = { 15: 1, 25: 1, 26: 1 };
  var G = {
    CID: { WARRIOR: 1, PALADIN: 2, HUNTER: 3, ROGUE: 4, PRIEST: 5, SHAMAN: 7, MAGE: 8, WARLOCK: 9, DRUID: 11 },
    DUAL_WIELD_LEVEL: { 1: 20, 3: 20, 4: 10 }, TRAIN_LEVEL: 10, ARMOR_UP: 40, SHIELD_USERS: { 1: 1, 2: 1, 7: 1 },
    TWO_HAND_SUBS: [1, 5, 6, 8, 10], RANGED_INV: RANGED_INV, RELIC_OWNER: { 7: 2, 8: 11, 9: 7 }, RANGED_SUBCLASSES: { 3: { 2: 1, 3: 1, 18: 1 } },
    DUNGEON_SIDE: { 16919: 1, 717: 1, 2437: 2 },   // Hall of Thanes, the Stockade: Alliance; Ragefire Chasm: Horde
    RACIAL: { 1: { spi: 1.10 }, 7: { int: 1.05 } },   // Human spirit, Gnome intellect
    RACE_ID: { human: 1, orc: 2, dwarf: 3, nightelf: 4, undead: 5, scourge: 5, tauren: 6, gnome: 7, troll: 8 },
    // weapon setups each spec can use (Scoring.lua SPEC_SETUPS): the pages try every one and keep the best
    SPEC_SETUPS: {
      WARRIOR: { arms: ['twohand', 'dualwield'], fury: ['dualwield', 'twohand'], protection: ['shield', 'twohand'] },
      PALADIN: { holy: ['held', 'twohand'], protection: ['shield', 'twohand'], retribution: ['twohand'] },
      HUNTER: { beastmastery: ['twohand', 'dualwield'], marksmanship: ['twohand', 'dualwield'], survival: ['twohand', 'dualwield'], survivalmelee: ['twohand', 'dualwield'] },
      ROGUE: { assassination: ['dualwield'], combat: ['dualwield'], subtlety: ['dualwield'] },
      PRIEST: { discipline: ['twohand', 'held'], holy: ['twohand', 'held'], shadow: ['twohand', 'held'] },
      SHAMAN: { elemental: ['held', 'twohand'], enhancement: ['twohand', 'shield'], restoration: ['held', 'twohand'] },
      MAGE: { arcane: ['twohand', 'held'], fire: ['twohand', 'held'], frost: ['twohand', 'held'] },
      WARLOCK: { affliction: ['twohand', 'held'], demonology: ['twohand', 'held'], destruction: ['twohand', 'held'] },
      DRUID: { balance: ['twohand', 'held'], feral: ['twohand', 'held'], bear: ['twohand', 'held'], restoration: ['twohand', 'held'] }
    },
    SETUP_OFF: { dualwield: { 13: 1, 22: 1 }, shield: { 14: 1 }, held: { 14: 1, 23: 1 } }
  };
  G.raceId = function (r) { return typeof r === 'number' ? r : G.RACE_ID[String(r || '').toLowerCase().replace(/[^a-z]/g, '')] || 0; };
  // the stat weights for a class, spec and level: W = { CLASS: { spec: { b: [[upTo, weights], ...] } } }
  G.weights = function (W, cls, spec, level) {
    var sw = W && W[cls] && W[cls][spec]; if (!sw) return {};
    for (var i = 0; i < sw.b.length; i++) if (level <= sw.b[i][0]) return sw.b[i][1];
    return sw.b[sw.b.length - 1][1];
  };
  G.HAIR = 0.0001;
  G.isHair = function (it, s) { return !!(it && it.st && it.st.armor > 0) && s === it.st.armor * G.HAIR; };   // (none of its stats count for you)
  G.statScore = function (st, w, race) {
    var m = G.RACIAL[G.raceId(race)], s = 0;
    for (var k in st || {}) s += st[k] * (w[k] || 0) * (m && m[k] || 1);
    return s;
  };
  function speedScore(it, w, key) {
    var wt = w[key]; if (!wt || !it.speed) return 0;
    var ref = w[key + 'Ref'] || (it.inv === 17 ? 3.3 : RANGED_INV[it.inv] ? 2.8 : 2.4);
    return (it.speed - ref) * 10 * wt;
  }
  function wpn(it, dw, w, key) { return Math.max(0, it.dps * dw + speedScore(it, w, key)); }
  // what an item's effect is worth to this spec (a proc, a chance on hit, a Use), measured in the sim with and without it
  // (scripts/own-weights/effects.py: fx, in the off hand fo); null where nothing was measured. jj Gear: Score.lua fxWorth
  G.fxWorth = function (it, w, hand) { var t = it && w && (hand === 'off' ? w.fo : w.fx), v = t && t[it.id]; return v == null ? null : v; };
  // one item's score: it = { id, st, dps, speed, inv }; hand 'off' for the off-hand slot
  G.score = function (w, it, hand, race) {
    if (!it) return 0;
    var s = G.statScore(it.st, w, race);
    if (it.dps) {
      var ranged = !!RANGED_INV[it.inv];
      if (hand === 'off') { if (!ranged) s += wpn(it, w.ohDps != null ? w.ohDps : 0.5 * (w.dps || 0), w, 'ohSpeed'); }
      else s += wpn(it, ranged ? (w.rangedDps || 0) : (w.dps || 0), w, ranged ? 'rangedSpeed' : 'speed');
    }
    if (hand !== 'off' || !RANGED_INV[it.inv]) s += G.fxWorth(it, w, hand) || 0;
    // nothing on it counts for you: its armor still does, by a hair, so it beats an empty slot and less armor, and any stat beats it
    if (Math.abs(s) < 1e-9 && it.st && it.st.armor > 0) s = it.st.armor * G.HAIR;   // (stats that cancel out leave 5e-17)
    return s;
  };
  // how every page prints an upgrade (Gear upgrades, Best gear by level, item pages, Rares): how much better it is than what
  // you wear, "+34%", as jj Gear says it in game ("big upgrade" from twice as good: designer 22 Dec); "fills an empty slot" when you wear nothing there; '' when it's not an upgrade: under 1% more than
  // what you wear (jj Gear's rule, G.UP_PCT below: board 22 Dec, one verdict on the site and in game)
  G.MIN_GAIN = 0.01;
  G.BIG = 100;
  G.fmtGain = function (pct) { return pct == null || Math.round(pct) >= G.BIG ? 'big upgrade' : '+' + Math.round(pct) + '%'; };
  G.fmtLoss = function (pct) { return '−' + Math.min(100, Math.round(Math.abs(pct))) + '%'; };
  // a score gap either way, as a gain is written: "-0.7", "-0.04", "+0.05" (never a bare "0.0" for a real gap)
  // two scores side by side, as many decimals as their gap needs (designer 22 Dec: "7.94 against 7.98", not "7.9 against 8.0")
  G.scorePair = function (a, b) { var n = Math.max(a, b) < 0.05 ? 4 : Math.abs(a - b) < 0.095 ? 2 : 1; return a.toFixed(n) + ' against ' + b.toFixed(n); };
  G.fmtGap = function (d) { var a = Math.abs(d); return (d < 0 ? '−' : '+') + (a >= 0.095 ? (Math.round(a * 10) / 10).toFixed(1) : a.toFixed(2)); };
  G.upgradeLabel = function (mine, worn) {
    mine = mine || 0; worn = worn || 0;
    if (worn <= 0) return mine > 0 ? 'fills an empty slot' : '';
    var gain = mine - worn; if (gain < worn * G.MIN_GAIN - 1e-9) return '';
    return G.fmtGain(gain / worn * 100);
  };
  // ---------------------------------------------------------------- who can wear what (jj Gear Score.lua EquipOK, WearLevel)
  // who = { cid (class id), race, faction ('Alliance'|'Horde'), wskills ({ [weapon subclass]: true } trained, or null),
  //         skill(line) -> your rank in that profession line }; D = { wprof, aprof, startw, wtrain } (the gear file, w.json).
  // x: an item as the gear file has it { v (inventory type), c, s, cm, rm, rs: [line, rank] }.
  var SKYBORNE_BIT = { 95: 4294967296, 96: 8589934592 }, FACTION_RACES = { Alliance: 77, Horde: 178 };
  var hasBit = function (m, i) { return i <= 32 && Math.floor(m / Math.pow(2, i - 1)) % 2 === 1; };
  G.hasBit = hasBit;
  G.raceAllowed = function (mask, who) {
    var r = G.raceId(who.race);
    if (r <= 32) return hasBit(mask, r);
    var own = SKYBORNE_BIT[r]; if (own && Math.floor(mask / own) % 2 === 1) return true;
    var cl = FACTION_RACES[who.faction]; return cl !== undefined && ((mask % 4294967296) & cl) === cl;
  };
  G.canUseWeapon = function (sub, who, D) { return sub === 14 || ((D.wprof[who.cid] || []).indexOf(sub) >= 0 && sub !== 20); };
  G.wields = function (sub, level, who, D) {
    if (!G.canUseWeapon(sub, who, D)) return false;
    if (sub === 14 || (who.wskills && who.wskills[sub])) return true;
    var st = D.startw[G.raceId(who.race)] && D.startw[G.raceId(who.race)][who.cid];
    if (!st || st.indexOf(sub) >= 0) return true;
    return level >= Math.max(G.TRAIN_LEVEL, (D.wtrain || {})[sub] || 0);
  };
  G.maxArmor = function (level, who, D) { var m = D.aprof[who.cid] || 1; if (m >= 3 && level < G.ARMOR_UP) m--; return m; };
  G.equipOK = function (x, level, who, D) {
    if (x.cm && !hasBit(x.cm, who.cid)) return false;
    if (x.rm && !G.raceAllowed(x.rm, who)) return false;
    if (x.rs && (who.skill ? who.skill(x.rs[0]) : 0) < x.rs[1]) return false;
    if (x.c === 2) {
      if (x.v === 22 && level < (G.DUAL_WIELD_LEVEL[who.cid] || 1e9)) return false;
      var rg = G.RANGED_SUBCLASSES[who.cid]; if (rg && RANGED_INV[x.v] && !rg[x.s]) return false;
      return G.wields(x.s, level, who, D);
    }
    var sc = x.s;
    if (x.v === 16 || sc <= 0) return true;
    if (sc === 6) return !!G.SHIELD_USERS[who.cid];
    if (G.RELIC_OWNER[sc]) return G.RELIC_OWNER[sc] === who.cid;
    if (sc >= 1 && sc <= 4) return sc <= G.maxArmor(level, who, D);
    return false;
  };
  // the first level (now or later) you can wear it; null = never
  G.wearLevel = function (x, L, who, D) {
    var w = D.wtrain || {}, lv = [L, G.TRAIN_LEVEL, G.ARMOR_UP, G.DUAL_WIELD_LEVEL[who.cid] || 0];
    for (var k in w) lv.push(w[k]);
    lv = lv.filter(function (v) { return v >= L; }).sort(function (a, b) { return a - b; });
    for (var i = 0; i < lv.length; i++) if (G.equipOK(x, lv[i], who, D)) return lv[i];
    return null;
  };

  // ---------------------------------------------------------------- the upgrade verdict (jj Gear Gear.lua ns.Compare)
  // One rule for every page and jj Gear (board 22 Dec): an item against what you wear in its place, both scored at the
  // level you can wear it (your level, the item's required level, or the level you can first wear it: plate at 40, a
  // weapon skill's trainer), a set bonus it completes or breaks counted in, and the same verdict:
  //   an upgrade = it fills an empty slot, or it scores at least 1% more (G.UP_PCT), or yours there scores nothing;
  //   about the same = within 1% either way; worse = 1% or more under.
  G.UP_PCT = 1;
  // (Lua and JavaScript add a score's parts in another order: a tie on the line falls the same way on both, jj Gear's EPS)
  var EPS = G.EPS = 1e-9;
  // item sets (jj Gear Sets.lua, the game's own tables; /item/data/sets.json): { sid: [name, [ids], [[pieces, "stat=v,..", text, spell], ...]] }
  // (four sets give their bonus only to a crafter: a fourth part, [profession line, rank], Tailoring 300 for Bloodvine Garb)
  G.sets = function (data) {
    if (!data) return null;
    if (data.__idx) return data.__idx;
    var setOf = {}, bonus = {};
    Object.keys(data).forEach(function (sid) {
      var s = data[sid]; sid = +sid;
      s[1].forEach(function (id) { if (setOf[id] == null) setOf[id] = sid; });
      bonus[sid] = s[2].map(function (b) {
        var st = {}, any = false;
        String(b[1] || '').replace(/(\w+)=([\-\d.e]+)/g, function (m, k, v) { st[k] = +v; any = true; return m; });
        return { n: b[0], st: st, scored: any, need: s[3] || null };
      });
    });
    Object.defineProperty(data, '__idx', { value: { setOf: setOf, bonus: bonus, ids: function (sid) { return data[sid][1]; }, name: function (sid) { return data[sid][0]; } } });
    return data.__idx;
  };
  // does this bonus count for you? ctx.skill(line) -> your rank in a profession (none said: you have none; jj Gear ns.SetCounts)
  G.setCounts = function (bn, ctx) { return bn.scored && !(bn.need && !((ctx.skill ? ctx.skill(bn.need[0]) : 0) >= bn.need[1])); };
  // the worn slots (game slot numbers 1-18: 16 main hand, 17 off hand, 11/12 rings, 13/14 trinkets) -> item
  var INVW = { 1: 'head', 2: 'neck', 3: 'shoulder', 5: 'chest', 20: 'chest', 6: 'waist', 7: 'legs', 8: 'feet', 9: 'wrist', 10: 'hands', 16: 'back',
    11: 'finger', 12: 'trinket', 15: 'ranged', 25: 'ranged', 26: 'ranged', 28: 'ranged', 17: 'twohand', 13: 'onehand', 21: 'mainhand', 22: 'offhand', 14: 'offhand', 23: 'offhand' };
  var WSLOT = { head: 1, neck: 2, shoulder: 3, chest: 5, waist: 6, legs: 7, feet: 8, wrist: 9, hands: 10, back: 15, ranged: 18 };
  var NAMES = { head: 'head', neck: 'neck', shoulder: 'shoulders', chest: 'chest', waist: 'waist', legs: 'legs', feet: 'feet', wrist: 'wrists', hands: 'hands',
    back: 'back', finger: 'ring', trinket: 'trinket', ranged: 'ranged slot', twohand: 'weapon', onehand: 'weapon', mainhand: 'main hand', offhand: 'off hand' };
  G.WHERE = INVW;
  // what the set bonuses change when x goes on in place of `was` (jj Gear ns.SetMove): { score (null: none scored), moves } or null
  // mv: { add: { id: true }, drop: { id: true } }, as if already done (the other hand of a pair)
  function setMove(x, was, lvl, ctx, mv) {
    var S = G.sets(ctx.sets); if (!S || !x) return null;
    var before = {}, worn = ctx.worn || {};
    for (var s = 1; s <= 18; s++) if (worn[s] && worn[s].id) before[worn[s].id] = true;
    if (mv) { Object.keys(mv.drop || {}).forEach(function (i) { delete before[i]; }); Object.keys(mv.add || {}).forEach(function (i) { before[i] = true; }); }
    var after = {}; for (var id in before) after[id] = true;
    was.forEach(function (w) {
      if (!w || !w.id) return;
      var n = 0; for (var s2 = 1; s2 <= 18; s2++) if (worn[s2] && worn[s2].id === w.id) n++;   // (two of one ring: the other copy stays on)
      if (n <= 1) delete after[w.id];
    });
    after[x.id] = true;
    var touched = {};
    if (S.setOf[x.id] != null) touched[S.setOf[x.id]] = true;
    was.forEach(function (w) { if (w && S.setOf[w.id] != null) touched[S.setOf[w.id]] = true; });
    var count = function (sid, have) { var n = 0; S.ids(sid).forEach(function (i) { if (have[i]) n++; }); return n; };
    var moves = [], total = 0, any = false;
    Object.keys(touched).forEach(function (sid) {
      sid = +sid;
      var a = count(sid, before), b = count(sid, after);
      if (a === b) return;
      var lo = Math.min(a, b), hi = Math.max(a, b), crossed = null, sum = 0, scored = false;
      S.bonus[sid].forEach(function (bn) {
        if (bn.n > lo && bn.n <= hi) { crossed = bn.n; if (G.setCounts(bn, ctx)) { sum += G.score(ctx.w(lvl), { st: bn.st }, 'main', ctx.race); scored = true; } }
      });
      if (crossed != null) {
        var sc = scored ? (b > a ? sum : -sum) : null;
        moves.push({ sid: sid, from: a, to: b, n: crossed, gain: b > a, score: sc });
        if (sc != null) { total += sc; any = true; }
      }
    });
    if (!moves.length) return null;
    moves.sort(function (p, q) { var u = Math.abs(p.score || 0), v = Math.abs(q.score || 0); return u !== v ? v - u : p.sid - q.sid; });
    return { score: any ? total : null, moves: moves };
  }
  G.setMove = setMove;
  // what the set bonuses of these items (ids) are worth together (jj Gear ns.SetWorth)
  G.setWorth = function (ids, lvl, ctx) {
    var S = G.sets(ctx.sets), t = 0, n = {}, have = {}; if (!S) return 0;
    ids.forEach(function (i) { have[i] = 1; });
    Object.keys(have).forEach(function (i) { var sid = S.setOf[i]; if (sid != null) n[sid] = 0; });
    Object.keys(n).forEach(function (sid) {
      S.ids(sid).forEach(function (i) { if (have[i]) n[sid]++; });
      S.bonus[sid].forEach(function (bn) { if (bn.n <= n[sid] && G.setCounts(bn, ctx)) t += G.score(ctx.w(lvl), { st: bn.st }, 'main', ctx.race); });
    });
    return t;
  };
  // x: { id, inv, c, st, dps, speed, r (required level), u (unique) }; ctx: { L (your level), w(level) -> weights, race,
  //   wear(x, L) -> the first level you can wear it or null, worn: { slot 1-18: item like x }, sets (sets.json) }
  // One hand against two (board 22 Dec): a one-hander or an off-hand item is weighed against the two-hander you hold
  // together with the best partner in your bags (ctx.bags, G.handBag), as jj Gear does, never alone when one is there:
  // with = that partner; alone = a one-hander weighed by itself, nothing in your bags to go with it; other = the piece in
  // your bags counted with the one you hold, against a two-hander (between the two clicks of a swap).
  G.pairKinds = function (cls, spec, L) {   // the off-hand kinds your spec pairs with a one-hander, or null (jj Gear ns.PairKinds)
    var out = null, dw = G.DUAL_WIELD_LEVEL[G.CID[cls]];
    ((G.SPEC_SETUPS[cls] || {})[spec] || ['twohand', 'held']).forEach(function (k) {
      if (k === 'twohand' || (k === 'dualwield' && !(dw && L >= dw))) return;
      out = out || {}; for (var v in G.SETUP_OFF[k]) out[v] = 1;
    });
    return out;
  };
  function partner(x, hand, lvl, ctx, kinds) {
    var got = [], w = ctx.w(lvl), skipped = false;
    (ctx.bags || []).forEach(function (p) {
      if (!(hand === 'off' ? kinds[p.inv] : p.inv === 13 || p.inv === 21) || (p.r || 0) > lvl || ctx.wear(p, lvl) !== lvl) return;
      var s = G.score(w, p, hand, ctx.race);
      if (s > 0) got.push({ s: s, p: p });
    });
    got.sort(function (a, b) { return b.s - a.s || a.p.id - b.p.id; });
    for (var i = 0; i < got.length; i++) {   // (one copy of x itself left out, and every copy of a unique one)
      var p = got[i].p, n = p.cnt || 1;
      if (p.id === x.id) { if (x.u) continue; if (!skipped) { skipped = true; if (n < 2) continue; } }
      return got[i];
    }
    return null;
  }
  // the set bonuses x and then its partner complete or break, in place of what comes off
  function pairMove(x, p, was, lvl, ctx) {
    var a = setMove(x, was, lvl, ctx), mv = { add: {}, drop: {} };
    mv.add[x.id] = true; was.forEach(function (w) { if (w && w.id) mv.drop[w.id] = true; });
    var b = setMove(p, [], lvl, ctx, mv);
    if (!a || !b) return a || b;
    return { score: a.score == null && b.score == null ? null : (a.score || 0) + (b.score || 0), moves: a.moves.concat(b.moves) };
  }
  // the two weapons of one set, both in your bags (Dal'Rend's swords): what they do together with their bonus, against all you hold
  // now (jj Gear ns.SetHands, the same sums), or null: not such a weapon, its other half isn't in your bags, one of them is on
  // already (the other one's own verdict counts the bonus), or your spec doesn't hold two weapons
  function setHands(x, lvl, ctx, S, kinds) {
    var I = G.sets(ctx.sets), sid = I && x.c === 2 && (x.inv === 13 || x.inv === 21 || x.inv === 22) ? I.setOf[x.id] : null;
    if (sid == null || !(kinds && kinds[13])) return null;
    var mh = (ctx.worn || {})[16], oh = (ctx.worn || {})[17], two = !!(mh && mh.inv === 17), best = null;
    if ((mh && I.setOf[mh.id] === sid) || (oh && I.setOf[oh.id] === sid)) return null;
    var was = [mh, two ? null : oh].filter(Boolean), old = S(mh, 'main') + (two ? 0 : S(oh, 'off'));
    (ctx.bags || []).forEach(function (p) {
      if (p.id === x.id || p.c !== 2 || I.setOf[p.id] !== sid || (p.r || 0) > lvl || ctx.wear(p, lvl) !== lvl) return;
      var mv = pairMove(x, p, was, lvl, ctx);
      ['main', 'off'].forEach(function (hand) {
        var m = hand === 'main' ? x : p, o = hand === 'main' ? p : x;
        if (!((m.inv === 13 || m.inv === 21) && (o.inv === 13 || o.inv === 22))) return;
        var own = S(m, 'main') + S(o, 'off'), nw = own + (mv && mv.score || 0);
        if (!best || nw > best.nw + EPS) best = { nw: nw, own: own, old: old, was: was, mate: p, where: hand === 'main' ? 'mainhand' : 'offhand', mv: mv };
      });
    });
    return best;
  }
  // a weapon that does more in one hand while the one you hold there goes over to the other: the two against all you hold now, or
  // against your two changed over where that does more (jj Gear ns.MoveHands, the same sums). with.over: it is the one you hold
  function moveHands(x, lvl, ctx, S, kinds) {
    if (!(x.c === 2 && (x.inv === 13 || x.inv === 21 || x.inv === 22)) || !(kinds && kinds[13])) return null;
    var mh = (ctx.worn || {})[16], oh = (ctx.worn || {})[17], best = null;
    if ((mh && mh.inv === 17) || (x.u && ((mh && mh.id === x.id) || (oh && oh.id === x.id)))) return null;
    var was = [mh, oh].filter(Boolean), old = S(mh, 'main') + S(oh, 'off');
    if (oh && oh.inv === 13 && (!mh || mh.inv === 13)) old = Math.max(old, S(oh, 'main') + S(mh, 'off'));   // (your two changed over already do that much)
    var go = function (m, o, mine, hand) {
      var mv = pairMove(x, mine, was, lvl, ctx), own = S(m, 'main') + S(o, 'off'), nw = own + (mv && mv.score || 0);
      if (!best || nw > best.nw + EPS) best = { nw: nw, own: own, old: old, was: was, mv: mv, where: hand === 'main' ? 'offhand' : 'mainhand', mate: Object.assign({}, mine, { nm: mine.nm || mine.n, over: hand }) };
    };
    if (mh && mh.inv === 13 && (x.inv === 13 || x.inv === 21)) go(x, mh, mh, 'off');
    if (oh && oh.inv === 13 && (x.inv === 13 || x.inv === 22)) go(oh, x, oh, 'main');
    return best;
  }
  // An effect no score counts (a Use line, a chance on hit, a proc: gx.json "e", scripts/effect_items.py). Its item is worth
  // more than its number, by nobody knows how much, so no verdict stands on a number that leaves it out: one that looks
  // worse, or one that would take such a trinket or relic off (those are their effect). A weapon or armor with one still
  // says what beats it, by its stats. jj Gear: Gear.lua effects(). -> [whose effect: 'new' | 'old' | 'both' | null, open]
  var FX = {};
  G.addEffect = function (id) { FX[id] = 1; };
  G.setEffects = function (ids) { FX = {}; (ids || []).forEach(function (i) { FX[i] = 1; }); };
  // "Unique-Equipped: Artisan's Tier (1)": of all the pieces with that line you wear one at a time (gx.json "one", scripts/data/
  // limits.json: { group: [name, [ids]] }). A set's crafted pieces, the Undermine trinkets, Argent Dawn's. jj Gear: ns.OneOf
  var ONE = {}, ONEN = {};
  G.setLimits = function (m) { ONE = {}; ONEN = {}; Object.keys(m || {}).forEach(function (g) { ONEN[g] = m[g][0]; m[g][1].forEach(function (i) { ONE[i] = g; }); }); };
  G.oneOf = function (id) { return ONE[id] || null; };
  G.oneName = function (g) { return ONEN[g] || ''; };
  // (w: the weights in force; an effect they have a worth for is counted)
  G.hasEffect = function (it, w) { return !!(it && (it.fx || FX[it.id]) && G.fxWorth(it, w) == null && G.fxWorth(it, w, 'off') == null); };
  G.whole = function (it) { return it.inv === 12 || it.inv === 28; };
  G.effects = function (n, was, pct, own, nw, old, empty, whole, w) {   // own: the item by itself, no set bonus
    var o = was.some(function (it) { return G.hasEffect(it, w); }), open;
    if (n && own <= 0 && nw <= 0 && !whole) n = false;   // (armor or a weapon none of whose stats count for you: no use to you)
    if (empty || !(n || o)) return [null, false];
    if (pct != null) open = (n && pct <= -1 + 1e-9) || (o && whole && pct >= 1 - 1e-9);
    else open = (n && nw <= old) || (o && whole && nw > old);   // (nothing against nothing is no question)
    return [n && o ? 'both' : n ? 'new' : 'old', !!open];
  };
  // -> { new, old, pct (null when yours scores nothing), empty, slot, level (null: now), lvl, spirit, was, set } or null
  //    (null: no verdict: you can never wear it, a unique one you wear, an off-hand item while you hold a two-hander)
  G.compare = function (x, ctx) {
    var L = ctx.L;
    if (!x || !x.inv) return null;
    var where = INVW[x.inv]; if (!where) return null;
    var wl = ctx.wear(x, L); if (wl == null) return null;
    var lvl = Math.max(L, x.r || 0, wl), w = ctx.w(lvl), worn = ctx.worn || {};
    var S = function (it, hand) { return it ? G.score(w, it, hand || 'main', ctx.race) : 0; };
    var nw = 0, old = 0, empty = false, was = [], mate = null, alone = false, other = null, mv = null, one = null;
    if (where === 'finger' || where === 'trinket') {
      var a = worn[where === 'finger' ? 11 : 13], b = worn[where === 'finger' ? 12 : 14];
      if (x.u && ((a && a.id === x.id) || (b && b.id === x.id))) return null;   // unique: you wear it already
      nw = S(x);
      var g1 = ONE[x.id], held = !g1 ? null : a && ONE[a.id] === g1 ? a : b && ONE[b.id] === g1 ? b : null;
      if (held) { old = S(held); was = [held]; one = { g: g1, w: held }; }   // (only one of its kind at a time: it takes that one's place)
      else if (!a || !b) empty = true;
      else {
        var lo = S(a) <= S(b) + EPS ? a : b;
        // one of yours has an effect no score counts: against the other, whose number is all of it. When it doesn't beat that one, but
        // does beat this one's stats, it could take its place: "effect not counted", never "29% worse"
        if (G.whole(x) && G.hasEffect(a, w) !== G.hasEffect(b, w)) {
          var op = G.hasEffect(a, w) ? a : b, kn = op === a ? b : a; lo = kn;
          if (S(kn) > 0 && nw > S(op) && (nw - S(kn)) / S(kn) * 100 < G.UP_PCT - EPS) lo = op;
        }
        old = S(lo); was = [lo];
      }
    } else {
      var mh = worn[16], oh = worn[17], mh2 = !!(mh && mh.inv === 17);
      if (where === 'twohand') {
        nw = S(x, 'main');
        old = mh2 ? S(mh, 'main') : S(mh, 'main') + S(oh, 'off');
        was = [mh, !mh2 ? oh : null];
        empty = !mh && !oh;
        var k0 = !mh2 && !mh !== !oh && G.pairKinds(ctx.cls, ctx.spec, lvl);
        var h0 = k0 && partner(x, mh ? 'off' : 'main', lvl, ctx, k0);
        if (h0) { old += h0.s; other = h0.p; was = mh ? [mh, other] : [other, oh]; }
      } else if (where === 'onehand' || where === 'mainhand') {
        nw = S(x, 'main'); old = S(mh, 'main'); was = [mh]; empty = !mh;
        var kinds = G.pairKinds(ctx.cls, ctx.spec, lvl);
        if (mh2 && kinds) {
          var po = partner(x, 'off', lvl, ctx, kinds), sum = po ? nw + po.s : null;
          if (where === 'onehand' && kinds[13]) {   // (two weapons: it may be the off-hand one of the two)
            var pm = partner(x, 'main', lvl, ctx, kinds), s2 = pm ? pm.s + S(x, 'off') : null;
            if (pm && s2 > (sum == null ? nw : sum) + EPS) { sum = s2; po = pm; where = 'offhand'; }
          }
          if (po) { nw = sum; mate = po.p; } else alone = true;
        }
        // a one-hander may serve better in the off hand (two weapons): one is there now, or the hand is empty (or holds a
        // shield) and your spec fights with two
        if (where === 'onehand' && !mh2 && ((oh && oh.c === 2) || (mh && kinds && kinds[13]))) {
          var n2 = S(x, 'off'), o2 = S(oh, 'off');
          if (n2 - o2 > nw - old + EPS) { nw = n2; old = o2; where = 'offhand'; was = [oh]; empty = !oh; }
        }
      } else if (where === 'offhand') {
        if (mh2) {   // you hold a two-hander: an off-hand item alone says nothing, with a one-hander in your bags the two do
          var k2 = G.pairKinds(ctx.cls, ctx.spec, lvl), m2 = k2 && k2[x.inv] ? partner(x, 'main', lvl, ctx, k2) : null;
          if (!m2) return null;
          nw = S(x, 'off') + m2.s; old = S(mh, 'main'); was = [mh]; mate = m2.p;
        } else { nw = S(x, 'off'); old = S(oh, 'off'); was = [oh]; empty = !oh; }
      } else {
        var wo = worn[WSLOT[where]];
        nw = S(x); old = S(wo); was = [wo]; empty = !wo;
      }
    }
    was = was.filter(Boolean);
    // (only one of its kind at a time: yours in another slot comes off for it too)
    if (ONE[x.id] && !one) Object.keys(worn).forEach(function (k) {
      var it = worn[k];
      if (!it || ONE[it.id] !== ONE[x.id] || one) return;
      one = { g: ONE[x.id], w: it };
      if (was.indexOf(it) < 0) { was = was.concat(it); old += S(it, +k === 17 ? 'off' : 'main'); empty = false; one.far = true; }
    });
    if (mate) mv = pairMove(x, mate, was, lvl, ctx);
    else { var add = {}; if (other) add[other.id] = true; mv = setMove(x, was, lvl, ctx, other ? { add: add } : null); }
    var own = nw;
    if (mv && mv.score != null) nw += mv.score;
    // (two weapons of one set in your bags: the pair with its bonus, where the item alone, or with a better partner, does less)
    var hk = G.pairKinds(ctx.cls, ctx.spec, lvl), up = (empty && nw > 0) || (old > 0 ? (nw - old) / old * 100 >= G.UP_PCT - EPS : nw > old);
    var wins = function (t) { return t && t.nw > t.old && (t.old <= 0 || (t.nw - t.old) / t.old * 100 >= G.UP_PCT - EPS); };
    var sh = setHands(x, lvl, ctx, S, hk), take = sh && (alone || (mate ? sh.nw > nw + EPS : !up && wins(sh)));
    // (yours goes over to the other hand: where it wins only so, or by a bigger share than in place of one)
    if (!take && !mate && !alone && !(empty && nw > 0)) {
      sh = moveHands(x, lvl, ctx, S, hk); take = wins(sh) && (!up || (old > 0 && sh.old > 0 && sh.nw / sh.old > nw / old + EPS));
    }
    if (take) {
      nw = sh.nw; own = sh.own; old = sh.old; was = sh.was; mate = sh.mate; mv = sh.mv; where = sh.where; empty = alone = false; other = null;
    }
    var plain = G.isHair(x, own) && nw <= own;   // (nothing on it counts for you but its armor, by a hair)
    var pct = old > 0 ? (nw - old) / old * 100 : null;
    var spiOf = function (it) { return it && it.st && it.st.spi ? it.st.spi * (w.spi || 0) * ((G.RACIAL[G.raceId(ctx.race)] || {}).spi || 1) : 0; };
    var spi = spiOf(x) + spiOf(mate); was.forEach(function (it) { spi -= spiOf(it); });
    // (an open verdict: pct 0, so nothing calls it better or worse; real is what the scores alone say)
    var fx = G.effects(G.hasEffect(x, w) || G.hasEffect(mate, w), was, pct, plain ? 0 : own, plain ? 0 : nw, old, empty && nw > 0, G.whole(x), w), real = pct;
    if (fx[1]) pct = 0;
    return { fx: fx[0], maybe: fx[1], real: real, new: nw, own: own, old: old, pct: pct, empty: empty && nw > 0, slot: NAMES[where] || where, level: lvl > L ? lvl : null, lvl: lvl,
      spirit: !fx[1] && nw > old && spi > 0 && spi >= 0.5 * (nw - old) - EPS, was: was, set: mv,
      with: mate, alone: alone, other: other, one: one };
  };
  // the verdict, the same words jj Gear's tooltip uses: 'up' | 'same' | 'down' | '' (no verdict)
  G.isUp = function (c) { return !!c && (c.empty || (c.pct != null ? c.pct >= G.UP_PCT - EPS : c.new > c.old)); };
  G.verdict = function (c) {
    if (!c) return '';
    if (G.isUp(c)) return 'up';
    if (c.maybe) return 'unsure';   // ("effect not counted")
    if (c.pct == null) return '';
    return c.pct <= -G.UP_PCT + EPS ? 'down' : 'same';
  };
  // the gain as every page prints it: "+34%", "big upgrade", "fills an empty slot", '' when it is no upgrade
  G.gainLabel = function (c) {
    if (!G.isUp(c)) return '';
    if (c.empty) return 'fills an empty slot';
    return G.fmtGain(c.pct);
  };
  // random rolls ("of the Boar"): the ones an item can come with, [{ id, name, st, caster }], from the game's roll tables
  // (D: { trees, suf, bud }; x: { c, s, v (inventory type), x (its table), l (item level), q }). jj Gear: ns.Suffixes
  var RFULL = { 1: 1, 5: 1, 7: 1, 20: 1 }, RMINOR = { 3: 1, 6: 1, 8: 1, 10: 1, 12: 1 }, RTWO = { 1: 1, 5: 1, 6: 1, 8: 1, 10: 1 }, RRANGED = { 2: 1, 3: 1, 16: 1, 18: 1, 19: 1 };
  G.suffixes = function (D, x) {
    var tree = D.trees[x.x], b = D.bud[x.l], out = [];
    b = b && b[x.q]; b = b && b[x.c === 2 ? (RTWO[x.s] ? 0 : RRANGED[x.s] ? 4 : 3) : (RFULL[x.v] ? 0 : RMINOR[x.v] ? 1 : 2)];
    if (!tree || !b) return out;
    tree.forEach(function (id) {
      var s = D.suf[id], st = {}; if (!s || !s[0]) return;
      for (var k in s[1]) { var v = Math.floor(s[1][k] * b / 10000 + 0.5); if (v) st[k] = v; }
      out.push({ id: id, name: s[0], st: st, caster: !!s[2] });
    });
    return out;
  };
  // What you already have, from your jj Snapshot file: your bags, bank and mail first, then your other characters
  // (board, 5 Dec: an upgrade you already own says where it is, "equip it", and isn't counted as one to go and get).
  // the one-handers and off-hand items in your bags, for ctx.bags: [{ id, inv, c, s, st, dps, speed, r, u, cnt (how many) }].
  // item(id) -> an item as G.compare takes it (or null). A random-suffix one is scored on its own rolled stats, which jj
  // Snapshot 1.22 saves (bags.chars[me].hands: { { id, name, stats, dps }, ... }); older files only have its number.
  var HANDINV = { 13: 1, 14: 1, 21: 1, 22: 1, 23: 1 };
  G.bagIds = function (db) {
    var chars = (db && db.bags && db.bags.chars) || {}, me = db ? db.name + '-' + (db.realm || '') : '', c = null;
    Object.keys(chars).forEach(function (k) { if ((chars[k].name === db.name && (!db.realm || chars[k].realm === db.realm)) || k === me) c = c || chars[k]; });
    return { ids: (c && c.bags) || {}, hands: Object.keys((c && c.hands) || {}).map(function (k) { return c.hands[k]; }).filter(function (h) { return h && h.id; }) };
  };
  G.handBag = function (B, item) {
    var out = [], rolled = {};
    (B && B.hands || []).forEach(function (h) {
      var x = item(+h.id); if (!x || !HANDINV[x.inv]) return;
      rolled[h.id] = (rolled[h.id] || 0) + 1;
      out.push(Object.assign({}, x, { nm: h.name || x.nm, st: h.stats || {}, dps: x.dps != null ? x.dps : h.dps, cnt: 1 }));
    });
    Object.keys(B && B.ids || {}).forEach(function (id) {
      var n = (+B.ids[id] || 0) - (rolled[id] || 0), x = n > 0 ? item(+id) : null;
      if (x && HANDINV[x.inv]) out.push(Object.assign({}, x, { cnt: n }));
    });
    return out;
  };
  // the same from the item pages' files (hands: gx.json's h, so only the files of those few bag items are read), and only
  // when a pair can matter: you hold a two-hander, one hand is empty, or two weapons of one set are in your bags (sets: sets.json).
  // item(x): a row of those files as G.compare takes it
  G.bagItems = function (B, hands, worn, item, sets) {
    var mh = worn && worn[16], oh = worn && worn[17], H = {}, sh = {}, I = G.sets(sets), n = {}, two = false;
    if (B && I) (hands || []).forEach(function (id) {
      var sid = I.setOf[id]; if (sid == null || !(+B.ids[id] > 0 || B.hands.some(function (h) { return +h.id === +id; }))) return;
      n[sid] = (n[sid] || 0) + 1; if (n[sid] > 1) two = true;
    });
    if (!B || !(two || (mh ? mh.inv === 17 || !oh : oh))) return Promise.resolve([]);
    (hands || []).forEach(function (id) { H[id] = 1; });
    Object.keys(B.ids).concat(B.hands.map(function (h) { return h.id; })).forEach(function (id) { if (H[id]) sh[id % 100] = 1; });
    return Promise.all(Object.keys(sh).map(function (n) {
      return fetch('/item/data/i' + (n < 10 ? '0' : '') + n + '.json').then(function (r) { return r.json(); }).catch(function () { return {}; });
    })).then(function (ds) {
      var all = {}; ds.forEach(function (d) { for (var k in d) if (H[k]) all[k] = d[k]; });
      return G.handBag(B, function (id) { return all[id] ? item(all[id]) : null; });
    });
  };
  // id -> { w: 'in your bags' | 'in your bank' | 'in your mail' | 'on Name', alt: 1 on another character }
  G.ownedWhere = function (db) {
    var H = {}, chars = (db && db.bags && db.bags.chars) || {}, me = db ? db.name + '-' + (db.realm || '') : '';
    var mine = function (k) { var c = chars[k]; return (c.name === db.name && (!db.realm || c.realm === db.realm)) || k === me; };
    var add = function (id, o) { id = +id; if (id && !H[id]) H[id] = o; };
    Object.keys(chars).forEach(function (k) {
      if (!mine(k)) return;
      [['bags', 'in your bags'], ['bank', 'in your bank'], ['mail', 'in your mail']].forEach(function (p) { Object.keys(chars[k][p[0]] || {}).forEach(function (id) { add(id, { w: p[1] }); }); });
    });
    Object.keys(chars).forEach(function (k) {
      var c = chars[k]; if (mine(k) || c.name === db.name) return;
      var nm = c.name || k.split('-')[0];
      ['bags', 'bank', 'mail'].forEach(function (p) { Object.keys(c[p] || {}).forEach(function (id) { add(id, { w: 'on ' + nm, alt: 1, who: nm }); }); });
    });
    return H;
  };
  // what to do about it: "equip it", "get it from the bank", "get it from your mail", "get it from Altname"
  G.ownedLabel = function (o) {
    return !o ? '' : o.w === 'in your bags' ? 'equip it' : o.w === 'in your bank' ? 'get it from the bank' : o.w === 'in your mail' ? 'get it from your mail' : 'get it from ' + (o.who || o.w.replace(/^on /, ''));
  };
  // the owned entries for these ids that you can really use: an item on another character that binds when picked up
  // stays with them (our item data's bd 1 or 4), so it isn't yours. Fetches only the item files those alts' items are in.
  G.ownedUsable = function (own, ids) {
    var out = {}, alt = [];
    (ids || []).forEach(function (id) { var o = own && own[id]; if (!o) return; if (o.alt) alt.push(+id); else out[id] = o; });
    if (!alt.length) return Promise.resolve(out);
    var sh = {}; alt.forEach(function (id) { sh[id % 100] = 1; });
    return Promise.all(Object.keys(sh).map(function (n) { return fetch('/item/data/i' + (n < 10 ? '0' : '') + n + '.json').then(function (r) { return r.json(); }).catch(function () { return {}; }); })).then(function (ds) {
      var all = {}; ds.forEach(function (d) { for (var k in d) all[k] = d[k]; });
      alt.forEach(function (id) { var x = all[id]; if (x && x.bd !== 1 && x.bd !== 4) out[id] = own[id]; });
      return out;
    });
  };
  window.WSGEAR = G;
})();
