#!/usr/bin/env node
// Honest levels (board, 19 Dec 2026: "nothing broken"): every route is played on paper from level 1 with the XP its own
// quests give, and fails when
//   early   a quest is picked up before you reach the level the game asks for (quests-all x[2]) on that XP
//   level   a line shows a level more than half a level above the one that XP gives there (the page plans, colours and
//           times quests by the line's level: routes ran 2 to 6 levels ahead of the real one until this check)
// XP counted: each hand-in's quest XP (less when the quest is far below you) and the monsters its objective makes you
// kill (scripts/data/quest-kills.json), never more of them than fit in its objective time at 42 s each. No other kills,
// no rested XP. A quest that hangs on a random monster drop (s.rd, scripts/route-dropflag.cjs) counts times its chance, as the page
// and the Guide do: a real player is at this level or above it. Those two (42 s, the kill XP formula) are assumptions until
// they are checked against recorded play; the XP per level is the game's own table (LevelExperience, 1.60.1.71309).
//   node scripts/check-route-levels.cjs [route ids, comma separated]      env: V=1 lists every problem, DIR=<routes dir>
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../public/level-route/data'), RD = process.env.DIR || path.join(D, 'routes');
const QA = JSON.parse(fs.readFileSync(process.env.QA || path.join(D, 'quests-all.json'))).q, KQ = JSON.parse(fs.readFileSync(process.env.KILLS_ALL || path.join(__dirname, 'data/quest-kills.json'))).k;
const XPL = [0,400,900,1400,2100,2800,3600,4500,5400,6500,7600,8800,10100,11400,12900,14400,16000,17700,19400,21300,23200,25200,27300,29400,31700,34000,36400,38900,41400,44300,47400,50800,54500,58600,62800,67100,71600,76100,80800,85700,90700,95800,101000,106300,111800,117500,123200,129100,135100,141200,147500,153900,160400,167100,173900,180800,187900,195000,202300,209800];
const KILLS = 42, SLACK = 0.5;
// (the time of a task the game data has none for: the route clock's own list, so that the clock and this check reach a level at the same line)
const TASK = JSON.parse(fs.readFileSync(path.join(__dirname, 'route-clock/tasks.json'))).q, secs = (q, x) => TASK[q] ? (TASK[q][1] === 'kills' ? TASK[q][0] : 0) : (x && x[20]) || 0;
const zd = p => p <= 7 ? 5 : p <= 9 ? 6 : p <= 11 ? 7 : p <= 15 ? 8 : p <= 19 ? 9 : p <= 29 ? 10 : p <= 39 ? 11 : p <= 44 ? 12 : p <= 49 ? 13 : p <= 54 ? 14 : 15;
const mobxp = (p, m, el) => { const b = p * 5 + 45, x = m >= p ? b * (1 + 0.05 * Math.min(m - p, 4)) : p - m >= zd(p) ? 0 : b * (1 - (p - m) / zd(p)); return x * (el ? 2 : 1); };
const xpf = d => d <= 5 ? 1 : d === 6 ? 0.8 : d === 7 ? 0.6 : d <= 9 ? 0.5 : 0.1;
function levels(R) {   // level at each line, before it is done; at: after it
  let lvl = 1, xp = 0; const lv = () => lvl >= 60 ? 60 : lvl + xp / XPL[lvl], did = new Set(), killed = new Set(), out = [];
  const add = v => { xp += v; while (lvl < 60 && xp >= XPL[lvl]) { xp -= XPL[lvl]; lvl++; } };
  R.steps.forEach((s, i) => { const o = out[i] = { int: lvl, before: lv() }, x = QA[s.q], c = s.rd && s.rd[1] > 0 ? s.rd[1] / 100 : 1;
    if (s.q && (s.t === 'do' || s.t === 'turnin')) { const K = KQ[s.q];
      if (K && !killed.has(s.q) && (s.t === 'do' || !did.has(s.q))) { killed.add(s.q); const n = K.reduce((a, k) => a + k[2], 0), f = n ? Math.min(1, secs(s.q, x) / KILLS / n) : 0; add(Math.round(c * K.reduce((a, k) => a + k[2] * f * mobxp(lvl, k[0], k[1]), 0))); }
      if (s.t === 'do') did.add(s.q); else if (x) add(Math.round(c * (x[17] || 0) * xpf(lvl - (x[1] > 0 ? x[1] : lvl)))); }
    o.after = lv(); });
  return out; }
function check(R) {
  const L = levels(R), out = [];
  R.steps.forEach((s, i) => { const x = QA[s.q];
    if (s.t === 'accept' && x && (x[2] || 0) > L[i].int) out.push({ rule: 'early', i, q: s.q, why: x[0] + ' needs level ' + x[2] + ', the route has earned level ' + L[i].before.toFixed(2) });
    if (s.lv != null && s.lv > L[i].after + SLACK) out.push({ rule: 'level', i, q: s.q, why: 'the line says level ' + s.lv + ', the route has earned level ' + L[i].after.toFixed(2) }); });
  return { out, end: L.length ? L[L.length - 1].after : 1 }; }
module.exports = { levels, check };
if (require.main === module) {
  const want = (process.argv[2] || '').split(',').filter(Boolean); let bad = 0, n = 0; const c = { early: 0, level: 0 };
  for (const f of fs.readdirSync(RD).filter(f => f.endsWith('.json')).sort()) { const id = f.slice(0, -5); if (want.length && !want.includes(id)) continue;
    const R = JSON.parse(fs.readFileSync(path.join(RD, f))); if (!R.steps) continue; n++; const r = check(R); if (!r.out.length) continue; bad++; r.out.forEach(p => c[p.rule]++);
    console.log('FAIL', id, r.out.filter(p => p.rule === 'early').length, 'pickups too early,', r.out.filter(p => p.rule === 'level').length, 'lines above the level earned'); r.out.slice(0, process.env.V ? 1e9 : 3).forEach(p => console.log('   ', p.rule, 'line', p.i, p.why)); }
  console.log(bad ? '\n' + bad + ' of ' + n + ' routes fail: ' + c.early + ' early pickups, ' + c.level + ' lines above the level earned' : '\nok: on all ' + n + ' routes every pickup waits for its level and no line shows a level the route has not earned');
  process.exit(bad ? 1 : 0); }
