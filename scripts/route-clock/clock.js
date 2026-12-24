// The route clock: how long a route takes, counted the same way for every route, ours before and after a change and
// anyone else's. EVERY HOUR WE PUBLISH COMES FROM HERE and names its version (version.json). A change to any file in this
// folder is a new version in a pull request of its own that says what it does to the averages; no route changes in it.
//   clock({ id, race, cls, steps }, target) -> { h, travel, above, grind, level }   hours to level `target`
// What it counts, line by line: the way there (walking on jj Travel's own network of the game's ground, flights, boats,
// hearthstone), 10 s for a talk, the time of each objective, and more time for monsters above your level (killprice.js).
// Levels come from the XP really earned: quest XP (Blizzard's own numbers below level 60) and the kills the quests ask for.
// Below a quest's minimum level you grind monsters of your level first, 42 s each; so too for what is missing at the end.
// ASSUMED until measured in the game: 42 s for a monster of your level, the XP of a kill (45 + 5 x level), the objective times
// (tasks.json has the ones written by hand, each with its why).
'use strict';
const fs = require('fs'), zlib = require('zlib'), D = __dirname + '/';
const gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(D + f))), js = f => JSON.parse(fs.readFileSync(D + f));
const Travel = require('./travel.js'), KP = require('./killprice.js'), T = new Travel(js('travel.json'));
const QA = gz('quests.json.gz').q, KILLS = gz('kills.json.gz'), DROPF = js('dropf.json'), STARTS = js('starts.json').spots, ACC = {}, TASK = js('tasks.json').q;
for (const q in TASK) if (QA[q]) QA[q][20] = TASK[q][0];   // (tasks.json: a time for every task the game data has none for; assumed)
for (const a of js('access.json')) ACC[a.npc || 'o' + a.object] = a;
const XPLVL = [0,400,900,1400,2100,2800,3600,4500,5400,6500,7600,8800,10100,11400,12900,14400,16000,17700,19400,21300,23200,25200,27300,29400,31700,34000,36400,38900,41400,44300,47400,50800,54500,58600,62800,67100,71600,76100,80800,85700,90700,95800,101000,106300,111800,117500,123200,129100,135100,141200,147500,153900,160400,167100,173900,180800,187900,195000,202300,209800,1e12];
const KSEC = 42, UNK = 240;   // seconds a kill; an objective whose time nobody knows
const zd = pl => pl <= 7 ? 5 : pl <= 9 ? 6 : pl <= 11 ? 7 : pl <= 15 ? 8 : pl <= 19 ? 9 : pl <= 29 ? 10 : pl <= 39 ? 11 : pl <= 44 ? 12 : pl <= 49 ? 13 : pl <= 54 ? 14 : 15;
const mobxp = (pl, ml, el) => { const b = pl * 5 + 45; let x; if (ml >= pl) x = b * (1 + 0.05 * Math.min(ml - pl, 4)); else { if (pl - ml >= zd(pl)) return 0; x = b * (1 - (pl - ml) / zd(pl)); } return x * (el ? 2 : 1); };
const xpf = d => d <= 5 ? 1 : d === 6 ? 0.8 : d === 7 ? 0.6 : d <= 9 ? 0.5 : 0.1;   // a quest's XP by levels below you

function clock(R, target) {
  const { race, cls } = R, KQ = KILLS[race + '-' + cls] || {}, NOK = q => TASK[q] && TASK[q][1] !== 'kills', fac = ['Orc', 'Troll', 'Tauren', 'Undead', 'SkyborneH'].includes(race) ? 'H' : 'A';
  const evs = R.steps.filter(s => (s.q && ['accept', 'do', 'turnin'].includes(s.t)) || s.acc || ['bind', 'hearth', 'xp'].includes(s.t) || (s.t === 'fp' && s.w));
  const known = new Set(Travel.START_FP[race] || []), didDo = new Set(), killed = new Set(), did = {};
  let lvl = 1, xp = 0, tm = 0, tr = 0, grind = 0, above = 0, bind = null, hs = -1e9;
  const sp = STARTS[(R.id || '').replace(/-opt$/, '')]; let pos = sp ? { map: sp[0], x: sp[1], y: sp[2] } : null;
  const earn = n => { xp += n; while (lvl < 60 && xp >= XPLVL[lvl]) { xp -= XPLVL[lvl]; lvl++; } };
  const grindTo = (L, X) => { while (lvl < 60 && (lvl < L || (lvl === L && xp < X))) { const to = lvl < L ? XPLVL[lvl] : X, g = (to - xp) * KSEC / mobxp(lvl, lvl, 0); tm += g; grind += g; if (lvl < L) { xp = 0; lvl++; } else xp = to; } };
  const killXp = (q, secs) => { const K = KQ[q] || []; let s = 0, n0 = 0; for (const k of K) n0 += k[2]; if (!n0) return 0; const f = Math.min(1, secs / 42 / n0); for (const [ml, el, n] of K) s += n * f * mobxp(lvl, ml, el); return Math.round(s); };
  const full = () => lvl + xp / XPLVL[lvl];
  for (const s of evs) {
    const t = s.acc ? 'acc' : s.t, q = s.q, x = QA[q];
    if (t === 'bind' && s.w) bind = { map: s.w[0], x: s.w[1], y: s.w[2] };
    if (t === 'hearth') { if (bind && tm - hs >= 3600) { pos = bind; tm += 10; tr += 10; hs = tm; } continue; }
    if (t === 'xp') { grindTo(s.L, s.X); continue; }   // RestedXP's own "grind to" lines
    // a quest that hangs on a random drop: its XP times the chance, no way of its own (you only go if it drops)
    if (DROPF[q]) { if (t === 'turnin' && x) earn(Math.round(DROPF[q] * (x[17] || 0) * xpf(lvl - (x[1] > 0 ? x[1] : lvl)))); if (full() >= target) break; continue; }
    const objT = () => { const k = TASK[q], v = did[q] ? 0 : k && k[3] && t === 'do' ? k[3] : x && x[20] != null ? x[20] : UNK; did[q] = 1; return v; };
    let w = s.w; if (!w && x) { const p = t === 'accept' ? x[19] : t === 'do' ? x[16] : x[18]; w = p && p[2]; }
    if (!w) { if (t === 'do') tm += objT(); continue; }
    const b = { map: w[0], x: w[1], y: w[2] };
    if (pos) { const r = T.route(pos, b, { known, fac, lvl, cls }), c = r ? r.secs : 0; if (r) for (const l of r.all) if (l.k === 'fly') { known.add(l.a); known.add(l.b); } tm += c; tr += c; }
    T.pickup(b, known, { fac, cls }, { fp: {} }, 0, null); pos = b;
    if (t === 'acc' && ACC[s.acc]) { const to = ACC[s.acc].to; pos = { map: to[0], x: to[1], y: to[2] }; }
    if (t === 'accept' && x && (x[2] || 0) > lvl) grindTo(Math.min(60, x[2]), 0);
    if ((t === 'accept' || t === 'turnin') && cls === 'Druid' && Travel.TP_MG_Q && Travel.TP_MG_Q.includes(q)) Travel.learnMG(known, fac);
    const kill = (t === 'do' || (t === 'turnin' && !didDo.has(q))) && !killed.has(q) && !NOK(q) && KQ[q];
    if (kill && x) { const e = KP.extra(cls, x, KQ[q], lvl); tm += e; above += e; }
    tm += t === 'do' ? objT() : t === 'acc' ? (s.secs || 15) : 10;
    if (t === 'turnin' && TASK[q] && !did[q]) tm += objT();   // (a task the route has no line for takes its time all the same)
    if (t === 'do') didDo.add(q);
    if (kill) { killed.add(q); earn(killXp(q, x && x[20] != null ? x[20] : 0)); }
    if (t === 'turnin' && x) earn(Math.round((x[17] || 0) * xpf(lvl - (x[1] > 0 ? x[1] : lvl))));
    if (full() >= target) break;
  }
  const level = full(); if (lvl < target) grindTo(target, 0);
  const h = v => +(v / 3600).toFixed(2); return { h: h(tm), travel: h(tr), above: h(above), grind: h(grind), level: +level.toFixed(2) };
}
module.exports = { clock, VERSION: js('version.json').version };
