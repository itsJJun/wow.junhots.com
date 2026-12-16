/* Gear scoring shared by Gear upgrades (/gear-upgrades/) and the Items pages (/item/: "Upgrade for you?", Best gear by
   level), so both always give the same score (board review 5 Dec). Mirrors the Junhots Gear addon's Scoring.lua:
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
  // you wear, "+11.1"; "fills an empty slot" when you wear nothing there; '' when it's not an upgrade, or the gain is under
  // 2% of what you wear (a +0.1 is noise, not an upgrade)
  G.MIN_GAIN = 0.02;
  G.upgradeLabel = function (mine, worn) {
    mine = mine || 0; worn = worn || 0;
    if (worn <= 0) return mine > 0.05 ? 'fills an empty slot' : '';
    var gain = mine - worn; if (gain <= Math.max(0.05, worn * G.MIN_GAIN)) return '';
    return '+' + (Math.round(gain * 10) / 10).toFixed(1);
  };
  // What you already have, from your Gear Snapshot file: your bags, bank and mail first, then your other characters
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
