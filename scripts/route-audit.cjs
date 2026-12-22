#!/usr/bin/env node
// Every route line against the game's own rules (Jun 3 Dec: "how do you make sure theres no other issue on other
// route/quest and entire quest route is not fked up?"). Plays each route start to finish on paper (no browser): your
// level, your quest log, what you handed in, where you stood, and fails on any line the game wouldn't allow or that
// costs a trip it didn't need to. Each bug Jun finds in game becomes one more rule here.
//   node scripts/route-audit.cjs [route ids or files ...]     all routes when none named; exits 1 on any problem
//   JSON=1 ...   the problems as JSON lines
//   BASE=<git ref> ...   CI: fail only on problems the live routes (that ref) don't have, so every update is no worse
//                        and each fix sticks (the full counts are still printed)
// Rules (the name in brackets is what the report calls it):
//   [faction]      a quest only the other faction can take (Jun 3 Dec: An Imp's Request, Alliance, on Horde routes)
//   [race/class]   a quest the game won't give this race or class (scripts/route-gamereq.cjs)
//   [holiday]      a holiday quest: only while the event is on (scripts/data/quest-holiday.json)
//   [repeatable]   a repeatable quest (Jun 3 Dec: Spirit of the Boar)
//   [pre-quest]    picked up before its pre-quest is handed in on the route (all of them, or one of a one-of list)
//   [too high]     picked up below the level the game asks for
//   [grey]         picked up when it is already grey (next to no XP); a dungeon quest only says so (kept on purpose)
//   [order]        done or handed in before it is picked up, or handed in before its objective line
//   [log full]     more than 40 quests in your log at once (the game's limit on WoW Forever); a quest that hangs on a
//                  random drop you will most likely not have (s.rd, under 50%) is not counted
//   [no place]     a pickup or hand-in line with no place to go, or a quest the game data doesn't have
//   [come back]    a pickup or hand-in the route could do on an earlier visit to the same NPC, and that later visit
//                  is a trip of its own (nothing else to do there). Jun 3 Dec: sent back to Jes'rimon in Orgrimmar
//                  for Jes'rimon's Payment to Jediga after handing in there earlier.
//   [dungeon ready] a dungeon's quest picked up outside after you first go into that dungeon, though nothing it needs
//                  comes from inside (Jun 3 Dec: "always do dungeon and be dungeon ready": walk in with all of them)
//   [either/or]    picked up after its either/or partner (taking one closes the other: An Imp's Request / Hot and Itchy),
//                  or after a quest the game says closes it. Jun 3 Dec: "you had the info but still bugged"
//   [max level]    picked up above the highest level the game offers it (battleground quests per level bracket)
//   [either/or choice (check, kept)]  of two either/or starts into the same next quest, the route takes the one away
//                  from the next quest's giver though the other is given right there
//   [reputation (check, kept)]  needs a standing above Neutral with a faction
//   [breadcrumb late]  a lead-in quest picked up after the quest it leads to (the page counts it done then and hides it;
//                      22 Dec: was kept, 8 routes had one, now 0 and a failure)
//   Data: scripts/data/quest-extra.json (game fields quests-all.json leaves out), quest-faction-fix.json (found in game), quest-faction-data.json (giver friendly only to the other faction)
//   [class quest]  a quest for this class (and race) up to level 58 that is on no line of the route and has no reason in
//                  its 'left' list (Jun 3 Dec: "class quest": always on, never dropped for XP per hour alone)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), D = path.join(ROOT, 'public/level-route/data');
const QA = JSON.parse(fs.readFileSync(process.env.QA || path.join(D, 'quests-all.json'))).q;
const HOL = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'data/quest-holiday.json'))).q);
const G = require('./route-gamereq.cjs');
const M = JSON.parse(fs.readFileSync(path.join(D, 'route-meta.json'))).quests;
const LOGMAX = 40;
const XQ = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/quest-extra.json'))).q;
const FFIX = require('./route-factionblock.cjs').FIX;   // (quest-faction-fix.json found in game + quest-faction-data.json from the givers)
const REPN = { 21: 'Booty Bay', 59: 'Thorium Brotherhood', 87: 'Bloodsail Buccaneers', 270: 'Zandalar Tribe', 349: 'Ravenholdt', 509: 'League of Arathor', 510: 'The Defilers', 529: 'Argent Dawn', 576: 'Timbermaw Hold', 609: 'Cenarion Circle', 729: 'Frostwolf Clan', 730: 'Stormpike Guard', 889: 'Warsong Outriders', 890: 'Silverwing Sentinels' };
const STAND = v => v >= 42000 ? 'Exalted' : v >= 21000 ? 'Revered' : v >= 9000 ? 'Honored' : v >= 3000 ? 'Friendly' : v >= 0 ? 'Neutral' : 'Unfriendly';
// a quest with nothing to do between pickup and hand-in (take a letter, speak to someone): ready at once. Anything else
// with no objective line (Investigate the campsite...) may be done on the way, so it can't be told ready from the route.
const talkOnly = q => { const m = M[q] || [], x = QA[q] || []; return !x[16] && m[6] === 'talk' && !(m[8] || []).length && /^(Speak|Talk|Report|Bring|Take|Deliver|Return|Go|Travel|Seek|Find) /.test(m[5] || '') && !/(investigate|kill|slay|collect|gather|explore)/i.test(m[5] || ''); };
const greyAt = L => L <= 5 ? 0 : L <= 39 ? L - 5 - Math.floor(L / 10) : L - 1 - Math.floor(L / 5);
const near = (a, b, d) => a && b && a[0] === b[0] && Math.hypot(a[1] - b[1], a[2] - b[2]) < d;
const QSTEP = new Set(['accept', 'do', 'turnin']);

function audit(R) {
  const st = R.steps, out = [], fac = (R.fac || '')[0], name = q => (QA[q] || [])[0] || 'quest ' + q;
  const bad = (rule, i, q, why, to) => out.push({ route: R.id, rule, line: i, q, quest: q ? name(q) : '', lv: st[i] ? st[i].lv : null, why, to });
  const firstAcc = {}, tin = {}, lastDo = {}, firstDo = {};
  st.forEach((s, i) => { if (!s.q) return;
    if (s.t === 'accept' && firstAcc[s.q] == null) firstAcc[s.q] = i;
    if (s.t === 'turnin' && tin[s.q] == null) tin[s.q] = i;
    if (s.t === 'do') { lastDo[s.q] = i; if (firstDo[s.q] == null) firstDo[s.q] = i; } });
  const opens = {}; Object.keys(firstAcc).forEach(q => { const y = QA[q] || []; (y[10] || []).concat(y[11] || []).forEach(p => { if (!opens[p]) opens[p] = +q; }); });
  // [race/class]
  G.find(R).forEach(x => bad('race/class', x.i, x.q, x.why));
  const log = new Set(); let logPeak = 0, logAt = -1;
  st.forEach((s, i) => {
    if (!s.q || !QSTEP.has(s.t)) return;
    const x = QA[s.q], L = Math.floor(s.lv || 1);
    if (!x) { if (s.t === 'accept') bad('no place', i, s.q, 'the game data has no such quest'); return; }
    // (a quest started by an item has no giver's place: The Unsent Letter. The game data has the NPC's place, the line doesn't)
    const gw = s.t === 'accept' ? x[19] : s.t === 'turnin' ? x[18] : null;
    if (gw && gw[2] && !s.rd && !s.w) bad('no place', i, s.q, (s.t === 'accept' ? 'pickup' : 'hand-in') + ' line without its place on the map (the game has it: ' + gw[0] + ', ' + gw[1] + ')');
    if (s.t === 'accept') {
      if (firstAcc[s.q] !== i) return;
      if (x[3] && fac && x[3] !== fac) bad('faction', i, s.q, (x[3] === 'A' ? 'Alliance' : 'Horde') + ' only');
      if (FFIX[s.q] && FFIX[s.q].not === fac) bad('faction', i, s.q, FFIX[s.q].why);
      const e = XQ[s.q] || {};
      (e.x || []).forEach(o => { if (firstAcc[o] != null && firstAcc[o] < i) bad('either/or', i, s.q, 'you took ' + name(o) + ' (' + o + ') at line ' + firstAcc[o] + ', which closes this one'); });
      if (e.mx && L > e.mx) bad('max level', i, s.q, 'the game offers it up to level ' + e.mx + ', you are ' + L);
      if (e.rep && e.rep[1] > 0) bad('reputation (check, kept)', i, s.q, 'needs ' + STAND(e.rep[1]) + ' with ' + (REPN[e.rep[0]] || 'faction ' + e.rep[0]));
      if (e.b && firstAcc[e.b] != null && firstAcc[e.b] < i) bad('breadcrumb late', i, s.q, 'leads to ' + name(e.b) + ', picked up at line ' + firstAcc[e.b]);
      (e.x || []).forEach(o => { const y = QA[o] || [], nx = QA[x[12]] || [];
        if (x[12] && y[12] === x[12] && nx[19] && y[19] && near(y[19][2], nx[19][2], 5) && s.w && !near(s.w, nx[19][2], 5))
          bad('either/or choice (check, kept)', i, s.q, name(o) + ' (' + o + ') is given by ' + nx[4] + ', where ' + name(x[12]) + ' starts'); });
      if (HOL.has(s.q)) bad('holiday', i, s.q, 'only while the event is on');
      if (x[21] & 16) bad('repeatable (kept: the guide remembers the hand-in)', i, s.q, 'repeatable');
      if ((x[2] || 0) > L) bad('too high', i, s.q, 'needs level ' + x[2] + ', you are ' + L);
      // (grey, but it opens a quest later on the route: kept for that one)
      if ((x[1] || 0) > 0 && x[1] <= greyAt(L)) bad(x[21] & 4 ? 'grey (dungeon, kept)' : opens[s.q] ? 'grey (opens a later quest, kept)' : 'grey (kept by the planner, info)', i, s.q, 'level ' + x[1] + ' quest at ' + L + (opens[s.q] ? ', opens ' + name(opens[s.q]) : ''));
      const all = x[10] || [], one = x[11] || [], by = p => tin[p] != null && tin[p] < i;
      all.filter(p => !by(p)).forEach(p => bad('pre-quest', i, s.q, 'needs ' + name(p) + ' (' + p + ') first' + (tin[p] != null ? ': handed in later, line ' + tin[p] : ': not on the route')));
      if (one.length && !one.some(by)) bad('pre-quest', i, s.q, 'needs one of ' + one.map(p => name(p) + ' (' + p + ')').join(', ') + ' first');
      if (!(s.rd && s.rd[1] > 0 && s.rd[1] < 50)) log.add(s.q); if (log.size > logPeak) { logPeak = log.size; logAt = i; }
    }
    if (s.t === 'do' && (firstAcc[s.q] == null || firstAcc[s.q] > i) && !s.rd) bad('order', i, s.q, 'objective before the pickup');
    if (s.t === 'turnin') {
      if (firstAcc[s.q] == null || firstAcc[s.q] > i) bad('order', i, s.q, 'hand-in with no pickup before it');
      else if (lastDo[s.q] != null && lastDo[s.q] > i) bad('order', i, s.q, 'hand-in before its objective (line ' + lastDo[s.q] + ')');
      log.delete(s.q);
    }
  });
  if (logPeak > LOGMAX) bad('log full', logAt, null, logPeak + ' quests in your log');
  // [come back]: visits = runs of lines at one spot (within 30 yd of the first)
  const vis = []; let cur = null;
  st.forEach((s, i) => { if (!s.w || !QSTEP.has(s.t) && s.t !== 'note') return;
    if (cur && near(cur.w, s.w, 30)) { cur.hi = i; return; }
    cur = { w: s.w, lo: i, hi: i }; vis.push(cur); });
  const visOf = i => vis.find(v => v.lo <= i && i <= v.hi);
  const leadsTo = {}; Object.keys(firstAcc).forEach(l => { const b = (XQ[l] || {}).b; if (b) (leadsTo[b] = leadsTo[b] || []).push(+l); });   // (a pickup waits for its lead-in's: the game closes the lead-in once it is taken; 22 Dec, Mayara Brightwing before Doomrigger's Clasp)
  const ready = (q, i) => { // could this line be done at line i? (pre-quests, level, picked up, objective done)
    const x = QA[q] || [], L = Math.floor(st[i].lv || 1);
    return { acc: (x[2] || 0) <= L && !(leadsTo[q] || []).some(l => firstAcc[l] > i) && (x[10] || []).every(p => tin[p] != null && tin[p] <= i) && (!(x[11] || []).length || x[11].some(p => tin[p] != null && tin[p] <= i)),
             tin: firstAcc[q] != null && firstAcc[q] < i && (lastDo[q] != null ? lastDo[q] < i : talkOnly(q)) };
  };
  // (a pickup is no trip back when the log is full between the two visits: taking it the first time would overflow it,
  // 35 quests as the weigh pass keeps 5 of 40 free; 6 Dec, Orc Warlock 55, Gahz'ridian once Half-Buried Mech left the route)
  const lgN = []; { const o = new Set(); st.forEach(y => { if (y.q && y.t === 'accept') o.add(y.q); else if (y.q && y.t === 'turnin') o.delete(y.q); lgN.push(o.size); }); }
  const logFull = (a, b) => { for (let k = a; k < b; k++) if (lgN[k] >= 35) return true; return false; };
  // the line before and after a visit (with a place): how far out of the way the visit is
  const wAt = (i, d) => { for (let k = i + d; k >= 0 && k < st.length; k += d) { const s = st[k]; if (s.t === 'hearth' || s.t === 'fly') return null; if (s.w) return s.w; } return null; };
  const hy = (a, b) => Math.hypot(a[1] - b[1], a[2] - b[2]);
  vis.forEach((v, vi) => {
    const lines = [];
    for (let i = v.lo; i <= v.hi; i++) { const s = st[i]; if (s.q && (s.t === 'accept' || s.t === 'turnin') && !s.rd) lines.push(i); else if (s.q && s.t === 'do' || s.t === 'train' || s.t === 'fp' || s.t === 'bind') return; }
    if (!lines.length) return;
    // every line: the same NPC (within 5 yd) on an earlier visit, ready by then
    const at = lines.map(i => { const s = st[i]; let hit = null;
      for (const e of vis) { if (e.lo >= v.lo) break;
        for (let k = e.lo; k <= e.hi; k++) if (st[k].w && near(st[k].w, s.w, 5)) { const to = st[k].t === 'train' ? k : e.hi, r = ready(s.q, to); if (s.t === 'accept' ? r.acc && !logFull(to, i) : r.tin) hit = { lo: e.lo, hi: to }; break; } }   // (a trainer line in the middle of another stop's lines: right there, not after them)
      return hit; });
    if (at.some(e => !e)) return;
    const a = wAt(v.lo, -1), b = wAt(v.hi, 1);
    const extra = a && b && a[0] === v.w[0] && b[0] === v.w[0] ? hy(a, v.w) + hy(v.w, b) - hy(a, b) : Infinity;
    if (extra < 150) return;   // (right on the way)
    if (a && a[0] === v.w[0] && hy(a, v.w) < 60) return;   // (a few steps from the line before: one stop, not a trip back; 22 Dec, Morgan's Vigil, three NPCs in 32 yd)
    lines.forEach((i, n) => bad('come back', i, st[i].q, (st[i].t === 'accept' ? 'pick up' : 'hand in') + ' on the visit at line ' + at[n].lo + ' (level ' + Math.floor(st[at[n].lo].lv) + '), not a trip back' + (extra < Infinity ? ' (' + Math.round(extra) + ' yd out of the way)' : ''), at[n].hi));
  });
  // [dungeon ready]: where each dungeon starts (its inside lines, and inside lines without a name at the same door)
  const dunAt = {};
  st.forEach((s, i) => { if (s.in && s.dq) (dunAt[s.dq] = dunAt[s.dq] || []).push(i); });
  st.forEach((s, i) => { if (s.in && !s.dq && s.w) for (const d in dunAt) if (dunAt[d].some(k => near(st[k].w, s.w, 60))) { dunAt[d].push(i); break; } });
  // runs: a dungeon's inside lines in a row, with no hearth, flight or far trip (400 yd from the door) between them.
  // A pickup outside is flagged when it comes after the first run ends and before a later run starts.
  Object.keys(dunAt).forEach(d => { const ks = [...new Set(dunAt[d])].sort((a, b) => a - b), door = (st[ks[0]] || {}).w, runs = [];
    ks.forEach(k => { const r = runs[runs.length - 1];
      if (r) { let gone = false; for (let j = r[1] + 1; j < k && !gone; j++) { const t = st[j]; if (t.t === 'hearth' || t.t === 'fly' || t.t === 'section' || t.w && door && (t.w[0] !== door[0] || Math.hypot(t.w[1] - door[1], t.w[2] - door[2]) > 400)) gone = true; }
        if (!gone) { r[1] = k; return; } }
      runs.push([k, k]); });
    if (runs.length < 2) return;
    const e0 = runs[0][1], r0 = runs[0][0], last = runs[runs.length - 1][0];
    // ready at the first run: in your log by then, or nothing it needs comes from inside and you are its level
    const can = q => { const x = QA[q] || [], by = p => tin[p] != null && tin[p] < r0;
      return firstAcc[q] != null && firstAcc[q] < r0 || (x[10] || []).every(by) && (!(x[11] || []).length || x[11].some(by)) && (x[2] || 0) <= Math.floor(st[r0].lv || 1); };
    // a later run is a trip back for nothing only when every quest it does inside could have come along on the first
    // one; when one of them couldn't, you go back anyway and the others riding along cost nothing (4 Dec: LBRS's
    // Bijou's Belongings first, the full run later)
    const runOf = j => runs.findIndex(r => j >= r[0] && j <= r[1]), waste = runs.map((r, k) => k > 0 && st.slice(r[0], r[1] + 1).every(t => !t.q || !t.in || can(t.q)));
    st.forEach((s, i) => { if (s.t !== 'accept' || s.dq !== d || s.in || i <= e0 || i > last || firstAcc[s.q] !== i) return;
      const ins = []; st.forEach((t, j) => { if (j > i && t.q === s.q && t.in) ins.push(runOf(j)); });
      if (!ins.length) return;   // (its objective isn't inside)
      if (can(s.q) && ins.every(k => k > 0 && waste[k]))
        bad('dungeon ready', i, s.q, 'picked up after your first run of ' + d + ' (lines ' + r0 + '-' + e0 + '): nothing it needs comes from inside, so it could have come along then, and the run it goes back for does nothing else'); }); });
  // [class quest]
  // (the same quest from several trainers, The Hunter's Path x3: one of them on the route is enough)
  const onR = new Set(st.filter(s => s.q).map(s => s.q)), left = R.left || {}, onN = new Set([...onR].map(name));
  G.classQuests(R).forEach(q => { const x = QA[q]; if (!x || onR.has(q) || onN.has(x[0]) || left[q] || (x[1] || 0) > 58 || x[21] & 16 || HOL.has(q) || x[3] && fac && x[3] !== fac || FFIX[q] && FFIX[q].not === fac || ((XQ[q] || {}).x || []).some(o => onR.has(o)) || (x[2] || 0) >= 60 || (XQ[q] || {}).b && onR.has(XQ[q].b)) return;   // (a level 60 quest comes after the route; a breadcrumb is optional when the route does its quest)
    onN.add(x[0]);
    bad('class quest', -1, q, 'level ' + x[1] + ' ' + R.cls + ' quest: not on the route and no reason given'); });
  return out;
}

module.exports = { audit };
if (require.main === module) {
  const args = process.argv.slice(2);
  const files = args.length ? args.flatMap(a => a.split(',')).map(a => a.endsWith('.json') ? a : path.join(D, 'routes', a + '.json'))
    : fs.readdirSync(path.join(D, 'routes')).filter(f => f.endsWith('.json')).sort().map(f => path.join(D, 'routes', f));
  const all = [];
  files.forEach(f => all.push(...audit(JSON.parse(fs.readFileSync(f)))));
  const by = {}; all.forEach(p => { by[p.rule] = (by[p.rule] || 0) + 1; });
  if (process.env.JSON) all.forEach(p => console.log(JSON.stringify(p)));
  else {
    console.log('routes ' + files.length + ', problems ' + all.length + (all.length ? ' ' + JSON.stringify(by) : ''));
    Object.keys(by).forEach(r => { const xs = all.filter(p => p.rule === r);
      console.log('[' + r + '] ' + xs.length); xs.slice(0, +(process.env.N || 8)).forEach(p => console.log('  ' + p.route + ' line ' + p.line + ' ' + p.quest + ': ' + p.why)); });
  }
  let fail = all.filter(p => !/kept/.test(p.rule));
  if (process.env.BASE) {
    const cp = require('child_process'), key = p => p.route + '|' + p.rule + '|' + (p.q || '');
    const was = new Set(); files.forEach(f => { let R; try { R = JSON.parse(cp.execSync('git show ' + process.env.BASE + ':' + path.relative(ROOT, f), { cwd: ROOT, maxBuffer: 1 << 28 }).toString()); } catch (e) { return; }
      audit(R).forEach(p => was.add(key(p))); });
    fail = fail.filter(p => !was.has(key(p)));
    console.log('new since ' + process.env.BASE + ': ' + fail.length); fail.slice(0, 40).forEach(p => console.log('  ' + p.route + ' line ' + p.line + ' [' + p.rule + '] ' + p.quest + ': ' + p.why));
  }
  process.exit(fail.length ? 1 : 0);
}
