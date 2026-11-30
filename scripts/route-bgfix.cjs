// A route rebuilt by moving lines (route-npc-merge, planner fardo.py) keeps s.bg ("Also here: loot for X" at line N)
// pointing at the old line numbers. This points each one at the same line in the new file (the same matching as
// route-remap.cjs), or drops it when that line is gone.
//   node scripts/route-bgfix.cjs <git ref of the live site> <route.json ...>      (run before route-remap.cjs)
const fs = require('fs'), cp = require('child_process'), path = require('path');
function idxMap(oldS, newS) {
  const key = x => x.t + ':' + (x.q || '') + ':' + (x.q ? '' : (x.npc || x.tx || ''));
  const at = {}; newS.forEach((x, j) => (at[key(x)] = at[key(x)] || []).push(j));
  const used = {}; return oldS.map(x => { const k = key(x), n = used[k] = (used[k] || 0) + 1, l = at[k]; return l && l[n - 1] != null ? l[n - 1] : -1; });
}
const [ref, ...files] = process.argv.slice(2); let fixed = 0, dropped = 0;
for (const f of files) {
  const rel = path.relative(cp.execSync('git rev-parse --show-toplevel').toString().trim(), path.resolve(f));
  let old; try { old = JSON.parse(cp.execSync('git show ' + ref + ':' + rel, { maxBuffer: 1 << 28 }).toString()); } catch (e) { continue; }
  const R = JSON.parse(fs.readFileSync(f)), m = idxMap(old.steps, R.steps);
  // the line's own bg in the live file (bg values here are still the live file's numbers)
  R.steps.forEach(s => { if (s.bg == null) return; const j = m[s.bg]; if (j == null || j < 0) { delete s.bg; dropped++; } else if (j !== s.bg) { s.bg = j; fixed++; } });
  fs.writeFileSync(f, JSON.stringify(R));
}
console.log('bg moved', fixed, 'dropped', dropped);
