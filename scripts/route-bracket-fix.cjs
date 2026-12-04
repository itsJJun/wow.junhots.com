#!/usr/bin/env node
// Battleground mark quests come in level brackets (Claiming Arathi Basin 20-29, 30-39, ...): the game offers only the
// one for your level. A route that kept the 20-29 quest at level 35 sends you to a quest you can't take (Jun 3 Dec:
// "you had the info but still bugged"; [max level] in scripts/route-audit.cjs). This swaps each such pickup and hand-in
// for the same quest of your bracket (same name and giver, the once-only version, not the repeatable one), sets its
// XP, and moves the levels of every later line by the XP it adds.
//   node scripts/route-bracket-fix.cjs [route ids or files ...]      all routes when none named; prints each swap
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..', 'public/level-route/data');
const QA = JSON.parse(fs.readFileSync(path.join(D, 'quests-all.json'))).q;
const XQ = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/quest-extra.json'))).q;
const XPL = [0,400,900,1400,2100,2800,3600,4500,5400,6500,7600,8800,10100,11400,12900,14400,16000,17700,19400,21300,23200,25200,27300,29400,31700,34000,36400,38900,41400,44300,47400,50800,54500,58600,62800,67100,71600,76100,80800,85700,90700,95800,101000,106300,111800,117500,123200,129100,135100,141200,147500,153900,160400,167100,173900,180800,187900,195000,202300,209800];
const toXp = lv => { const L = Math.floor(lv); let t = 0; for (let k = 1; k < L; k++) t += XPL[k]; return t + (lv - L) * (XPL[L] || 0); };
const toLv = xp => { let L = 1; while (L < 60 && xp >= XPL[L]) { xp -= XPL[L]; L++; } return L >= 60 ? 60 : L + xp / XPL[L]; };
// the game's XP for a quest at your level (build.py qxp)
const qxp = (q, L) => { const x = QA[q], d = L - (x[1] || L); return Math.floor((x[17] || 0) * (d <= 5 ? 1 : ({ 6: .8, 7: .6, 8: .4, 9: .2 })[d] || .1)); };
// the same quest for another bracket: same name and giver, not repeatable
const sib = {}; Object.keys(QA).forEach(k => { const x = QA[k]; if (x[21] & 16 || !(x[2] > 0)) return; (sib[x[0] + '|' + x[4]] = sib[x[0] + '|' + x[4]] || []).push(+k); });
const args = process.argv.slice(2);
const files = args.length ? args.flatMap(a => a.split(',')).map(a => a.endsWith('.json') ? a : path.join(D, 'routes', a + '.json'))
  : fs.readdirSync(path.join(D, 'routes')).filter(f => f.endsWith('.json')).sort().map(f => path.join(D, 'routes', f));
let n = 0;
for (const f of files) {
  const R = JSON.parse(fs.readFileSync(f)), st = R.steps; let changed = false;
  st.forEach((s, i) => {
    if (s.t !== 'accept' || !s.q) return;
    const e = XQ[s.q] || {}, L = Math.floor(s.lv || 1), x = QA[s.q];
    if (!e.mx || L <= e.mx || !x) return;
    const to = (sib[x[0] + '|' + x[4]] || []).filter(k => k !== s.q && (QA[k][2] || 0) <= L && (!(XQ[k] || {}).mx || L <= XQ[k].mx)).sort((a, b) => QA[b][17] - QA[a][17])[0];
    if (!to) { console.log(path.basename(f) + ' line ' + i + ' ' + x[0] + ' (' + s.q + '): no quest for level ' + L); return; }
    const from = s.q; let add = 0;
    (R.left = R.left || {})[from] = 'replaced by the same quest for your level bracket (' + to + '): the game offers this one only up to level ' + e.mx;
    st.forEach((t, j) => { if (j < i || t.q !== from) return; t.q = to;
      if (t.t === 'turnin' && t.xp != null) { const nx = qxp(to, Math.floor(t.lv || L)); add += nx - t.xp; t.xp = nx; t._at = j; } });
    if (add) { const at = st.findIndex(t => t._at != null); st.forEach((t, j) => { if (j >= at && t.lv != null) t.lv = Math.round(toLv(toXp(t.lv) + add) * 100) / 100; }); }
    st.forEach(t => { delete t._at; });
    console.log(path.basename(f) + ' line ' + i + ' ' + x[0] + ': ' + from + ' -> ' + to + ' (level ' + L + ', ' + (add >= 0 ? '+' : '') + add + ' XP)'); n++; changed = true;
  });
  if (changed) fs.writeFileSync(f, JSON.stringify(R));
}
console.log(n + ' swapped');
