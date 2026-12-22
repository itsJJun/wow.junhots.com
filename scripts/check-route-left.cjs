#!/usr/bin/env node
// Every quest your race and class can take is on the route or left out with a reason (Jun 6 Dec, the pylon quests in
// Un'Goro, said for the "99999999th time": "IF IT SHOULD BE ON ROUTE IT SHOULD BE, IF IT SHOULDN'T BE ON ROUTE IT
// SHOULDN'T BE"). The 2 Dec weigh pass left 76 quests on Orc Warlock "not yet scored" and its reasons never reached the
// route, and no check looked. Two rules, on every route file (base and -opt):
//   reason   each quest in scripts/data/route-takeable.json for the route's race and class is on the route, or the
//            quest data marks it (elite group, item you can't get, dungeon, not on Forever, repeatable: quests-all x[21]),
//            or the route's 'left' map gives a reason. A placeholder ("not yet scored") is no reason.
//   pays     the outcome Jun sees: a quest left out whose pickup, objective and hand-in sit close to the route at its
//            level and which clearly pays at the route's own pace (route 'pace', seconds per XP at each level: the XP
//            is worth at least twice a generous straight-line time) was timed on the whole route ("slower: ..."), or
//            is left out for a rule; never only an estimate ("not worth the time") or nothing. Only places after its
//            pre-quests' hand-ins on the route count, and only the XP still missing to 60 there.
//   faction  a quest this faction can never take (route-factionblock.cjs: the other faction's quest, or its pre-quests
//            are; 19 Dec) is left out with that reason, never one that hides it ("needs X first, which the route leaves out").
//   PIN      quests that must be on a route (Jun's cases).
//   node scripts/check-route-left.cjs [route ids, comma separated]       env: V=1 lists every problem
const fs = require('fs'), path = require('path'), FB = require('./route-factionblock.cjs');
const D = path.join(__dirname, '../public/level-route/data'), T = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/route-takeable.json')));
const QA = JSON.parse(fs.readFileSync(path.join(D, 'quests-all.json'))).q;
const PIN = { 'durotar-Orc-Warlock': [4285, 4287, 4288] };   // J.D. Collie's pylons, Un'Goro (Jun 6 Dec)
const ONLY = process.argv[2] ? new Set(process.argv[2].split(',')) : null;
const BAD = /not yet scored|worth it on pace/i;
// reasons that are a rule or a measurement, not an estimate
const SURE = /^(slower:|objective about \d+ min plus travel; the route reaches 60|not for this character|replaced by|same kind of reward|not in the game|not on the route|leads only to|its part inside a dungeon|only one of these|a battleground|the other faction|not for this faction|no-faction quest|giver or hand-in place unknown|objective place unknown|needs |quest log full there|kill objective, no known place|objective missing from quest data|the route is never near)/;
const xpf = d => d <= 5 ? 1 : d === 6 ? 0.8 : d === 7 ? 0.6 : d === 8 ? 0.4 : d === 9 ? 0.2 : 0.1;
const P = p => p && p[2] && p[2][0] != null ? p[2] : null, dist = (a, b) => Math.hypot(a[1] - b[1], a[2] - b[2]);
const XP59 = 209800;   // XP from 59 to 60 (wago.tools LevelExperience, build 1.60.1.71309)
let bad = 0, nf = 0, out = [];
for (const f of fs.readdirSync(path.join(D, 'routes')).sort()) {
  if (!f.endsWith('.json')) continue;
  const id = f.replace(/\.json$/, ''), rid = id.replace(/-opt$/, '');
  if (ONLY && !ONLY.has(rid)) continue;
  const R = JSON.parse(fs.readFileSync(path.join(D, 'routes', f))), rc = R.race + '-' + R.cls, fac = R.fac[0];
  const tk = (T.fac[fac] || []).concat(T.rc[rc] || []); if (!tk.length) { out.push(id + ': no takeable list for ' + rc); bad++; continue; }
  const on = new Set(R.steps.filter(s => s.q).map(s => s.q)), L = R.left || {}, probs = [];
  for (const q of PIN[rid] || []) if (!on.has(q)) probs.push(['pin', q, "must be on the route (Jun's case)"]);
  const at = new Map(R.steps.map((s, i) => [s, i])), lines = R.steps.filter(s => s.w && s.w[0] != null && s.t !== 'section');
  const tin = new Map(); R.steps.forEach((s, i) => { if (s.t === 'turnin') tin.set(s.q, i); });
  for (const q of tk) {
    const x = QA[q]; if (!x) continue;                                     // not in the quest data: nothing to take
    if (on.has(q) || (x[3] && x[3] !== fac) || (x[21] & 31)) continue;
    const why = L[q], fb = FB.blocked(fac).get(q);
    if (fb && !(typeof why === 'string' && /other faction|this faction can't|not for this/.test(why))) { probs.push(['faction', q, fb + ', but the reason says "' + why + '"']); continue; }
    if (!why || typeof why !== 'string' || BAD.test(why)) { probs.push(['reason', q, why ? 'placeholder reason "' + why + '"' : 'neither on the route nor a reason']); continue; }
    if (SURE.test(why) || !R.pace) continue;
    // pays: straight-line detour from the nearest route lines at its level (x1.3, walking 7 yd/s, 9.8 from level 40)
    const ga = P(x[19]), gd = P(x[16]), gt = P(x[18]); if (!ga || !gt) continue;
    const req = x[2] || 1, top = (x[1] > 0 ? x[1] : 60) + 4; let best = null;
    const one = (x[11] || []).map(p => tin.get(p)).filter(i => i != null), from = Math.max(-1, ...(x[10] || []).map(p => tin.has(p) ? tin.get(p) : -1), one.length ? Math.min(...one) : -1);
    for (const s of lines) { const lv = s.lv || 1; if (at.get(s) < from || lv >= 60) continue; if (lv < req || lv > top || s.w[0] !== ga[0]) continue;
      const pts = [ga].concat(gd ? [gd] : [], [gt]); if (pts.some(p => p[0] !== s.w[0])) continue;
      let d = dist(s.w, ga); for (let i = 1; i < pts.length; i++) d += dist(pts[i - 1], pts[i]); d += dist(gt, s.w);
      const secs = d * 1.3 / (lv >= 40 ? 9.8 : 7) + (x[20] != null ? x[20] : gd ? 240 : 0) + 30, li = Math.floor(lv);
      const earn = Math.min(Math.round((x[17] || 0) * xpf(li - (x[1] > 0 ? x[1] : li))), li === 59 ? (60 - lv) * XP59 : 1e9) * (R.pace[li] || 0);
      if (!best || earn - 2 * secs > best.earn - 2 * best.secs) best = { secs, earn, lv }; }
    if (best && best.earn >= 2 * best.secs) probs.push(['pays', q, 'clearly pays (about ' + Math.round(best.secs / 60) + ' min for what the route earns in ' + Math.round(best.earn / 60) + ' min at level ' + Math.floor(best.lv) + ') but only estimated: "' + why + '"']);
  }
  if (probs.length) { bad += probs.length; nf++;
    const c = {}; probs.forEach(p => c[p[0]] = (c[p[0]] || 0) + 1);
    out.push(id + ': ' + Object.entries(c).map(([k, v]) => v + ' ' + k).join(', '));
    probs.slice(0, process.env.V ? 1e9 : 5).forEach(p => out.push('   ' + p[0] + ' ' + p[1] + ' ' + (QA[p[1]] || ['?'])[0] + ' (' + ((QA[p[1]] || [])[1] || '?') + '): ' + p[2])); }
}
console.log(out.join('\n'));
console.log(bad ? 'FAIL: ' + bad + ' quests neither on the route nor rightly left out, on ' + nf + ' route files' : 'ok: every takeable quest is on its route or left out with a reason');
process.exit(bad ? 1 : 0);
