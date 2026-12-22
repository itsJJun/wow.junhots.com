/* Gear scoring shared by Gear upgrades (/gear-upgrades/) and the Items pages (/item/: "Upgrade for you?", Best gear by
   level), so both always give the same score (board review 5 Dec). Mirrors the jj Gear addon's Scoring.lua:
   stats times the stat weights for your class, spec and level bracket, plus weapon DPS and speed, with racial bonuses.
   Also the wear rules both pages use. Load it before the page's own script. */
(function () {
  'use strict';
  var RANGED_INV = { 15: 1, 25: 1, 26: 1 };
  var G = {
    DUAL_WIELD_LEVEL: { 1: 20, 3: 20, 4: 10 }, TRAIN_LEVEL: 10, ARMOR_UP: 40, SHIELD_USERS: { 1: 1, 2: 1, 7: 1 },
    TWO_HAND_SUBS: [1, 5, 6, 8, 10], RANGED_INV: RANGED_INV, RELIC_OWNER: { 7: 2, 8: 11, 9: 7 }, RANGED_SUBCLASSES: { 3: { 2: 1, 3: 1, 18: 1 } },
    DUNGEON_SIDE: { 16919: 1, 717: 1, 2437: 2 },   // Hall of Thanes, the Stockade: Alliance; Ragefire Chasm: Horde
    RACIAL: { 1: { spi: 1.10 }, 7: { int: 1.05 } },   // Human spirit, Gnome intellect
    RACE_ID: { human: 1, orc: 2, dwarf: 3, nightelf: 4, undead: 5, scourge: 5, tauren: 6, gnome: 7, troll: 8 },
    // weapon setups each spec can use (Scoring.lua SPEC_SETUPS): the pages try every one and keep the best
    SPEC_SETUPS: {
      WARRIOR: { arms: ['twohand', 'dualwield'], fury: ['dualwield', 'twohand'], protection: ['shield'] },
      PALADIN: { holy: ['held', 'twohand'], protection: ['shield'], retribution: ['twohand'] },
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
  // one item's score: it = { st, dps, speed, inv }; hand 'off' for the off-hand slot
  G.score = function (w, it, hand, race) {
    if (!it) return 0;
    var s = G.statScore(it.st, w, race);
    if (it.dps) {
      var ranged = !!RANGED_INV[it.inv];
      if (hand === 'off') { if (!ranged) s += wpn(it, w.ohDps != null ? w.ohDps : 0.5 * (w.dps || 0), w, 'ohSpeed'); }
      else s += wpn(it, ranged ? (w.rangedDps || 0) : (w.dps || 0), w, ranged ? 'rangedSpeed' : 'speed');
    }
    return s;
  };
  // how every page prints an upgrade (Gear upgrades, Best gear by level, item pages, Rares): the gear score it adds over what
  // you wear, "+11.1"; "fills an empty slot" when you wear nothing there; '' when it's not an upgrade: under 1% more than
  // what you wear (jj Gear's rule, G.UP_PCT below: board 22 Dec, one verdict on the site and in game)
  G.MIN_GAIN = 0.01;
  G.fmtGain = function (g) { return '+' + (g >= 0.095 ? (Math.round(g * 10) / 10).toFixed(1) : g.toFixed(2)); };
  // a score gap either way, as a gain is written: "-0.7", "-0.04", "+0.05" (never a bare "0.0" for a real gap)
  // two scores side by side, as many decimals as their gap needs (designer 22 Dec: "7.94 against 7.98", not "7.9 against 8.0")
  G.scorePair = function (a, b) { var n = Math.abs(a - b) < 0.095 ? 2 : 1; return a.toFixed(n) + ' against ' + b.toFixed(n); };
  G.fmtGap = function (d) { var a = Math.abs(d); return (d < 0 ? '-' : '+') + (a >= 0.095 ? (Math.round(a * 10) / 10).toFixed(1) : a.toFixed(2)); };
  G.upgradeLabel = function (mine, worn) {
    mine = mine || 0; worn = worn || 0;
    if (worn <= 0) return mine > 0 ? 'fills an empty slot' : '';
    var gain = mine - worn; if (gain < worn * G.MIN_GAIN - 1e-9) return '';
    return G.fmtGain(gain);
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
        return { n: b[0], st: st, scored: any };
      });
    });
    Object.defineProperty(data, '__idx', { value: { setOf: setOf, bonus: bonus, ids: function (sid) { return data[sid][1]; } } });
    return data.__idx;
  };
  // the worn slots (game slot numbers 1-18: 16 main hand, 17 off hand, 11/12 rings, 13/14 trinkets) -> item
  var INVW = { 1: 'head', 2: 'neck', 3: 'shoulder', 5: 'chest', 20: 'chest', 6: 'waist', 7: 'legs', 8: 'feet', 9: 'wrist', 10: 'hands', 16: 'back',
    11: 'finger', 12: 'trinket', 15: 'ranged', 25: 'ranged', 26: 'ranged', 28: 'ranged', 17: 'twohand', 13: 'onehand', 21: 'mainhand', 22: 'offhand', 14: 'offhand', 23: 'offhand' };
  var WSLOT = { head: 1, neck: 2, shoulder: 3, chest: 5, waist: 6, legs: 7, feet: 8, wrist: 9, hands: 10, back: 15, ranged: 18 };
  var NAMES = { head: 'head', neck: 'neck', shoulder: 'shoulders', chest: 'chest', waist: 'waist', legs: 'legs', feet: 'feet', wrist: 'wrists', hands: 'hands',
    back: 'back', finger: 'ring', trinket: 'trinket', ranged: 'ranged slot', twohand: 'weapon', onehand: 'weapon', mainhand: 'main hand', offhand: 'off hand' };
  G.WHERE = INVW;
  // what the set bonuses change when x goes on in place of `was` (jj Gear ns.SetMove): { score (null: none scored), moves } or null
  function setMove(x, was, lvl, ctx) {
    var S = G.sets(ctx.sets); if (!S || !x) return null;
    var before = {}, worn = ctx.worn || {};
    for (var s = 1; s <= 18; s++) if (worn[s] && worn[s].id) before[worn[s].id] = true;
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
        if (bn.n > lo && bn.n <= hi) { crossed = bn.n; if (bn.scored) { sum += G.score(ctx.w(lvl), { st: bn.st }, 'main', ctx.race); scored = true; } }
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
  // x: { id, inv, c, st, dps, speed, r (required level), u (unique) }; ctx: { L (your level), w(level) -> weights, race,
  //   wear(x, L) -> the first level you can wear it or null, worn: { slot 1-18: item like x }, sets (sets.json) }
  // -> { new, old, pct (null when yours scores nothing), empty, slot, level (null: now), lvl, spirit, was, set } or null
  //    (null: no verdict: you can never wear it, a unique one you wear, an off-hand item while you hold a two-hander)
  G.compare = function (x, ctx) {
    var L = ctx.L;
    if (!x || !x.inv) return null;
    var where = INVW[x.inv]; if (!where) return null;
    var wl = ctx.wear(x, L); if (wl == null) return null;
    var lvl = Math.max(L, x.r || 0, wl), w = ctx.w(lvl), worn = ctx.worn || {};
    var S = function (it, hand) { return it ? G.score(w, it, hand || 'main', ctx.race) : 0; };
    var nw = 0, old = 0, empty = false, was = [];
    if (where === 'finger' || where === 'trinket') {
      var a = worn[where === 'finger' ? 11 : 13], b = worn[where === 'finger' ? 12 : 14];
      if (x.u && ((a && a.id === x.id) || (b && b.id === x.id))) return null;   // unique: you wear it already
      nw = S(x);
      if (!a || !b) empty = true; else { old = Math.min(S(a), S(b)); was = [S(a) <= S(b) + EPS ? a : b]; }
    } else {
      var mh = worn[16], oh = worn[17], mh2 = !!(mh && mh.inv === 17);
      if (where === 'twohand') {
        nw = S(x, 'main');
        old = mh2 ? S(mh, 'main') : S(mh, 'main') + S(oh, 'off');
        was = [mh, !mh2 ? oh : null];
        empty = !mh && !oh;
      } else if (where === 'onehand' || where === 'mainhand') {
        nw = S(x, 'main'); old = S(mh, 'main'); was = [mh]; empty = !mh;
        // a one-hander may serve better in the off hand (two weapons)
        if (where === 'onehand' && !mh2 && oh && oh.c === 2) {
          var n2 = S(x, 'off'), o2 = S(oh, 'off');
          if (n2 - o2 > nw - old + EPS) { nw = n2; old = o2; where = 'offhand'; was = [oh]; empty = !oh; }
        }
      } else if (where === 'offhand') {
        if (mh2) return null;   // you hold a two-hander: an off-hand item alone says nothing
        nw = S(x, 'off'); old = S(oh, 'off'); was = [oh]; empty = !oh;
      } else {
        var wo = worn[WSLOT[where]];
        nw = S(x); old = S(wo); was = [wo]; empty = !wo;
      }
    }
    was = was.filter(Boolean);
    var mv = setMove(x, was, lvl, ctx);
    if (mv && mv.score != null) nw += mv.score;
    var pct = old > 0 ? (nw - old) / old * 100 : null;
    var spiOf = function (it) { return it && it.st && it.st.spi ? it.st.spi * (w.spi || 0) * ((G.RACIAL[G.raceId(ctx.race)] || {}).spi || 1) : 0; };
    var spi = spiOf(x); was.forEach(function (it) { spi -= spiOf(it); });
    return { new: nw, old: old, pct: pct, empty: empty && nw > 0, slot: NAMES[where] || where, level: lvl > L ? lvl : null, lvl: lvl,
      spirit: nw > old && spi > 0 && spi >= 0.5 * (nw - old) - EPS, was: was, set: mv };
  };
  // the verdict, the same words jj Gear's tooltip uses: 'up' | 'same' | 'down' | '' (no verdict)
  G.isUp = function (c) { return !!c && (c.empty || (c.pct != null ? c.pct >= G.UP_PCT - EPS : c.new > c.old)); };
  G.verdict = function (c) {
    if (!c) return '';
    if (G.isUp(c)) return 'up';
    if (c.pct == null) return '';
    return c.pct <= -G.UP_PCT + EPS ? 'down' : 'same';
  };
  // the gain as every page prints it: "+11.1" (score points), "fills an empty slot", '' when it is no upgrade
  G.gainLabel = function (c) {
    if (!G.isUp(c)) return '';
    if (c.empty) return 'fills an empty slot';
    return G.fmtGain(c.new - c.old);
  };
  // What you already have, from your jj Snapshot file: your bags, bank and mail first, then your other characters
  // (board, 5 Dec: an upgrade you already own says where it is, "equip it", and isn't counted as one to go and get).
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
