// Quests a faction can never take (19 Dec, board row "pre-quests from the wrong faction"): the other faction's quest,
// a quest the game or its giver keeps from this faction (data/quest-faction-fix.json, data/quest-faction-data.json), or
// one whose pre-quests this faction can't take: every quest in quests-all x[10] (all of them) or every quest of x[11]
// (one of them), worked out to the end of the chain. The route leaves these out with this reason, never "needs X first,
// which the route leaves out" (Corrupting Tears 92847, Horde, needs Outcast Necromancers 92846, which the data gives the
// Alliance from a Horde-only NPC).
//   const FB = require('./route-factionblock.cjs'); FB.blocked('H') -> Map(quest id -> reason)
const fs = require('fs'), path = require('path');
const QA = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/level-route/data/quests-all.json'))).q;
const FIX = Object.assign({}, JSON.parse(fs.readFileSync(path.join(__dirname, 'data/quest-faction-data.json'))).q,
  JSON.parse(fs.readFileSync(path.join(__dirname, 'data/quest-faction-fix.json'))).q);
const NAME = { A: 'Alliance', H: 'Horde' }, memo = {};
function blocked(fac) {
  if (memo[fac]) return memo[fac];
  const B = new Map(), nm = q => (QA[q] || [])[0] || 'quest ' + q;
  for (const q in QA) { const x = QA[q];
    if (x[3] && x[3] !== fac) B.set(+q, 'the other faction\'s quest (' + NAME[x[3]] + ' only)');
    else if (FIX[q] && FIX[q].not === fac) B.set(+q, 'not for this faction: ' + FIX[q].why); }
  for (let more = true; more;) { more = false;
    for (const q in QA) { if (B.has(+q)) continue; const x = QA[q], all = x[10] || [], one = x[11] || [];
      const pa = all.find(p => B.has(p) && QA[p]), po = one.length && one.every(p => B.has(p) || !QA[p]) && one.some(p => QA[p]) ? one.find(p => QA[p]) : null;
      const p = pa || po; if (!p) continue;
      const why = B.get(p), other = /^(the other faction|not for this faction)/.test(why);
      B.set(+q, 'needs ' + nm(p) + ' (' + p + ') first, ' + (other ? 'the other faction\'s quest' : 'which this faction can\'t take'));
      more = true; } }
  return (memo[fac] = B);
}
module.exports = { blocked, FIX };
