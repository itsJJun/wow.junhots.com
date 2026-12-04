// Route quests the game says your race or class can't take (Jun 30 Nov: "full game data swap"; the audit found the Troll
// Hunter, Warrior and Shaman routes sent to the Warlock quests Creature of the Void and The Binding, and Skyborne shamans
// to the Tauren/Orc Call of Fire while they have their own). The race and class lists are the game server's own quest
// data (Blizzard Game Data API, scripts/data/quest-reqs.json). A quest left out takes the quests after it along (their
// pre-quest, route-meta [9]); later lines' levels drop by the XP left out. s.bg line numbers follow.
//   node scripts/route-gamereq.cjs <route.json ...>          leaves them out, prints what
//   node scripts/route-gamereq.cjs --dry <route.json ...>    prints only
//   require('./route-gamereq.cjs').find(R)                   the quests still on the route (for scripts/check-level-route.cjs)
const fs = require('fs'), path = require('path');
const REQ = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'quest-reqs.json'))).q;
const RACE = { SkyborneH: 'Windshaper Skyborne', SkyborneA: 'High Order Skyborne', NightElf: 'Night Elf' };
const XPL = [0,400,900,1400,2100,2800,3600,4500,5400,6500,7600,8800,10100,11400,12900,14400,16000,17700,19400,21300,23200,25200,27300,29400,31700,34000,36400,38900,41400,44300,47400,50800,54500,58600,62800,67100,71600,76100,80800,85700,90700,95800,101000,106300,111800,117500,123200,129100,135100,141200,147500,153900,160400,167100,173900,180800,187900,195000,202300,209800];
const cumXP = lv => { const l = Math.min(60, Math.floor(lv || 1)); let x = 0; for (let k = 1; k < l; k++) x += XPL[k]; return x + (l < 60 ? (lv - l) * XPL[l] : 0); };
const lvOf = x => { let l = 1; while (l < 60 && x >= XPL[l]) { x -= XPL[l]; l++; } return l < 60 ? l + x / XPL[l] : 60; };
// why the game won't give quest q to this route's race and class ('' = it will, or the game names no limit)
function why(R, q) {
  const r = REQ[q]; if (!r) return '';
  const race = RACE[R.race] || R.race;
  if (r[1].length && !r[1].includes(R.cls)) return r[1].join('/') + ' only';
  if (r[0].length && !r[0].includes(race)) return 'not for ' + race;
  return '';
}
// the quests the game gives only to some classes, this route's class among them (and its race, if the game names races)
function classQuests(R) {
  const race = RACE[R.race] || R.race;
  return Object.keys(REQ).filter(q => { const r = REQ[q]; return r[1].length && r[1].includes(R.cls) && (!r[0].length || r[0].includes(race)); }).map(Number);
}
function find(R) {
  const out = [], seen = new Set();
  R.steps.forEach((s, i) => { if (s.q && s.t === 'accept' && !seen.has(s.q)) { seen.add(s.q); const w = why(R, s.q); if (w) out.push({ i, q: s.q, why: w }); } });
  return out;
}
function fix(R, M) {
  const off = new Set(find(R).map(x => x.q));
  if (!off.size) return [];
  const onR = new Set(R.steps.filter(s => s.q).map(s => s.q));
  for (let more = true; more;) { more = false;   // quests that need a left-out one first
    onR.forEach(q => { if (off.has(q)) return; const p = ((M[q] || [])[9]) || [[], []];
      if (p[0].some(x => off.has(x)) || (p[1].length && p[1].every(x => off.has(x) || !onR.has(x)) && p[1].some(x => off.has(x)))) { off.add(q); more = true; } }); }
  const old = R.steps.slice(); let lost = 0;
  R.steps = old.filter(s => {
    if (lost) s.lv = Math.round(lvOf(Math.max(0, cumXP(s.lv) - lost)) * 100) / 100;
    if (s.q && off.has(s.q)) { if (s.t === 'turnin') lost += s.xp || 0; return false; }
    return true;
  });
  R.steps.forEach(s => { if (s.bg != null) { const j = R.steps.indexOf(old[s.bg]); if (j < 0) delete s.bg; else s.bg = j; } });
  return [...off];
}
module.exports = { classQuests, find, fix, why };
if (require.main === module) {
  const dry = process.argv.includes('--dry'), M = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'level-route', 'data', 'route-meta.json'))).quests;
  let n = 0;
  process.argv.slice(2).filter(f => f !== '--dry').forEach(f => {
    const R = JSON.parse(fs.readFileSync(f)), bad = find(R); if (!bad.length) return;
    bad.forEach(x => console.log(path.basename(f), x.q, (M[x.q] || [])[0], '(' + x.why + ')'));
    if (dry) return;
    const off = fix(R, M); n += off.length; console.log('  left out', off.map(q => q + ' ' + (M[q] || [])[0]).join(', '));
    fs.writeFileSync(f, JSON.stringify(R));
  });
  if (!dry) console.log('quests left out', n);
}
