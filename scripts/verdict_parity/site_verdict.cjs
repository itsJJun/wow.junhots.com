// The website's upgrade verdict for every case scripts/check_verdict_parity.py asks for: WSGEAR.compare and
// WSGEAR.verdict (public/assets/gear-score.js, what "Upgrade for you?", Gear upgrades and Dungeons use), on the Gear
// upgrades page's gear file. With --before it also runs the rules the pages used before 22 Dec (the item page's judge()
// and Gear upgrades' gainOf() with its 0.3 cut), each root cause switched to the new rule in turn, for the counts.
//   node site_verdict.cjs <gear-score.js> <gear file json> <sets.json> <cases.json> <out.json> [--before]
global.window = global;
const fs = require('fs');
require(process.argv[2]);
const G = window.WSGEAR;
const GX = JSON.parse(fs.readFileSync(require('path').join(require('path').dirname(process.argv[4]), 'gx.json')));
G.setEffects(GX.e); G.setLimits(GX.one);   // (an effect no score counts; only one of its kind at a time)
const DB = JSON.parse(fs.readFileSync(process.argv[3]));
const SETS = JSON.parse(fs.readFileSync(process.argv[4]));
const IN = JSON.parse(fs.readFileSync(process.argv[5]));
const BEFORE = process.argv.includes('--before');
const D = { wprof: DB.wprof, aprof: DB.aprof, startw: DB.startw, wtrain: DB.wtrain };
const DBI = {}; DB.items.forEach(x => DBI[x.i] = x);
const item = id => { const x = DBI[id]; if (!x) return null; return { id: x.i, inv: x.v, v: x.v, c: x.c, s: x.s, st: x.st || {}, dps: x.w ? x.w[0] : undefined, speed: x.w ? x.w[1] : undefined, r: x.r || 0, u: x.u ? 1 : 0, cm: x.cm, rm: x.rm, rs: x.rs }; };
const CID = { WARRIOR: 1, PALADIN: 2, HUNTER: 3, ROGUE: 4, PRIEST: 5, SHAMAN: 7, MAGE: 8, WARLOCK: 9, DRUID: 11 };
const NO_MANA = { WARRIOR: 1, ROGUE: 1 };
const out = [];
for (const cs of IN.cases) {
  const who = { cid: CID[cs.cls], race: cs.race, faction: cs.faction, wskills: null, skill: () => 0 };
  const worn = {}; for (const s in cs.worn) worn[s] = item(cs.worn[s]);
  const ctx = { L: cs.level, race: cs.race, w: lv => G.weights(DB.W, cs.cls, cs.spec, lv), wear: (x, L) => G.wearLevel(x, L, who, D), worn, sets: SETS, cls: cs.cls, spec: cs.spec };
  const ids = {}; for (const id of cs.bags || []) ids[id] = (ids[id] || 0) + 1;
  ctx.bags = G.handBag({ ids, hands: [] }, item);
  const wornIds = {}; for (const s in worn) if (worn[s]) wornIds[worn[s].id] = 1;
  const rows = [];
  for (const id of cs.items) {
    const x = item(id);
    if (wornIds[id]) { rows.push(['wear']); continue; }   // (the one you wear: both sides say "you wear this", no verdict)
    const c = G.compare(x, ctx);
    const r = [G.verdict(c) || 'none'];
    if (c) r.push(c.new, c.old, c.pct, !!c.empty, c.level || 0, NO_MANA[cs.cls] ? !!c.spirit : false, c.set && c.set.score != null ? c.set.score : 0, c.slot, c.with ? c.with.id : 0, !!c.alone, c.other ? c.other.id : 0, (c.fx || '') + (c.maybe ? ' open' : ''));
    if (BEFORE) r.push(before(x, cs, who, worn, ctx));
    rows.push(r);
  }
  out.push(rows);
}
fs.writeFileSync(process.argv[6], JSON.stringify(out));

// ---------------------------------------------------------------- the old rules, one root cause at a time
// stage k: root causes 1..k use the new rule. Causes: 1 threshold, 2 scoring level, 3 who can use it, 4 weapons,
// 5 rings and trinkets, 6 set bonuses. Returns, per page, the verdict at each stage: [item page x7, gear upgrades x7]
function before(x, cs, who, worn, ctx) {
  const res = [];
  for (const page of ['item', 'gu']) for (let k = 0; k <= 6; k++) res.push(oldVerdict(page, k, x, cs, who, worn, ctx));
  return res;
}
function oldVerdict(page, k, x, cs, who, worn, ctx) {
  const thr = k >= 1, lvlR = k >= 2, whoR = k >= 3, weapR = k >= 4, ringR = k >= 5, setR = k >= 6;
  const L = cs.level;
  if (page === 'gu' && { onehand: 1, mainhand: 1, offhand: 1 }[G.WHERE[x.inv]]) return 'skip';   // (Gear upgrades lists one-handers in pairs only)
  // who can use it
  let wl;
  if (whoR) { wl = G.wearLevel(x, L, who, D); if (wl == null) return 'none'; }
  else if (page === 'item') {   // judge(): class, armor type (no "mail at 40"), weapon type (no training), shields, relics
    if (x.cm && !G.hasBit(x.cm, who.cid)) return 'none';
    if (x.c === 4 && x.s >= 1 && x.s <= 4 && x.inv !== 16 && x.s > (+D.aprof[who.cid] || 4)) return 'none';
    if (x.c === 2 && D.wprof[who.cid] && D.wprof[who.cid].indexOf(x.s) < 0) return 'none';
    if (x.c === 4 && x.s === 6 && !G.SHIELD_USERS[who.cid]) return 'none';
    if (x.c === 4 && G.RELIC_OWNER[x.s] && G.RELIC_OWNER[x.s] !== who.cid) return 'none';
    wl = L;
  } else {   // Gear upgrades: wearLevel() as jj Gear, and scored at the level you can wear it (or get it: later rows only)
    wl = G.wearLevel(x, L, who, D); if (wl == null) return 'none';
  }
  // the level both are scored at
  const lvl = lvlR || page === 'gu' ? Math.max(L, x.r || 0, wl) : L;
  const w = ctx.w(lvl);
  const S = (it, hand) => it ? G.score(w, it, hand || 'main', cs.race) : 0;
  const where = G.WHERE[x.inv];
  if (!where) return 'none';
  let nw, old, empty = false, was = [];
  const mh = worn[16], oh = worn[17], two = !!(mh && mh.inv === 17);
  const isW = { twohand: 1, onehand: 1, mainhand: 1, offhand: 1 }[where];
  if (isW && !weapR) {
    if (page === 'item') {   // judge(): both hands together
      const offh = x.inv === 14 || x.inv === 22 || x.inv === 23;
      const mine = S(x, offh ? 'off' : 'main');
      const sM = S(mh, 'main'), sO = oh && !two ? S(oh, 'off') : 0, now = sM + sO;
      if (offh && two) return 'none';
      const rep = x.inv === 17 ? null : offh ? oh : mh;
      if (rep || (x.inv === 17 && now)) { nw = x.inv === 17 ? mine : offh ? sM + mine : mine + sO; old = now; }
      else { nw = mine; old = 0; empty = true; }
      was = x.inv === 17 ? [mh, oh] : [rep];
    } else {   // Gear upgrades: a two-hander against the worn pair (the first worn hand scored as the main hand)
      nw = S(x, 'main');
      if (two) old = S(mh, 'main'); else if (mh || oh) old = S(mh || oh, 'main') + (mh && oh ? S(oh, 'off') : 0); else { old = 0; empty = true; }
      was = [mh, oh];
    }
  } else if ((where === 'finger' || where === 'trinket') && !ringR) {
    const a = worn[where === 'finger' ? 11 : 13], b = worn[where === 'finger' ? 12 : 14];
    nw = S(x);
    if (page === 'item') {   // judge(): the weaker one scored at your level; "You wear this" only for the same id
      if (!a || !b) { old = 0; empty = true; }
      else { const sa = S(a), sb = S(b); old = Math.min(sa, sb); was = [sa <= sb ? a : b]; }
    } else {   // wornFor(): the weaker one picked at your level, scored at the item's
      if (!a || !b) { old = 0; empty = true; }
      else { const wL = ctx.w(L), pa = G.score(wL, a, 'main', cs.race), pb = G.score(wL, b, 'main', cs.race); const e = pa <= pb ? a : b; old = S(e); was = [e]; }
    }
  } else {
    const c = G.compare(x, Object.assign({}, ctx, { wear: () => wl, w: lv => ctx.w(lvlR ? lv : lvl), sets: setR ? ctx.sets : null }));
    if (!c) return 'none';
    nw = c.new; old = c.old; empty = c.empty; was = c.was;
    if (!thr) return oldLabel(page, nw, old, empty);
    return G.isUp(c) ? 'up' : 'not';
  }
  if (setR) { const mv = G.setMove(x, was.filter(Boolean), lvl, ctx); if (mv && mv.score != null) nw += mv.score; }
  if (!thr) return oldLabel(page, nw, old, empty);
  return G.isUp({ new: nw, old, empty: empty && nw > 0, pct: old > 0 ? (nw - old) / old * 100 : null }) ? 'up' : 'not';
}
function oldLabel(page, nw, old, empty) {
  if (page === 'gu') return nw - old > 0.3 ? 'up' : 'not';
  if (empty || old <= 0) return nw > 0.05 ? 'up' : 'not';
  return nw - old > Math.max(0.05, old * 0.02) ? 'up' : 'not';
}
