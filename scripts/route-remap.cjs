// Your ticks are saved by line number, so a route file whose lines moved would tick the wrong lines. Each changed route
// file gets prev = { h: the live file's hash, rm: [[old line, new line, how many], ...] }; the page moves saved ticks
// with it (Jun 29 Nov: lines moved for one block per NPC and the chain moves).
//   node scripts/route-remap.cjs <git ref of the live site> <route.json ...>
const fs = require('fs'), cp = require('child_process'), path = require('path');
// the same hash as the page's stepHash()
function hash(steps) {
  let h = 5381; const s = steps.map(x => x.t + (x.q || '')).join(',');
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
  return h.toString(36) + '.' + steps.length;
}
function remap(oldS, newS) {
  const key = x => x.t + ':' + (x.q || '') + ':' + (x.q ? '' : (x.npc || x.tx || ''));
  const at = {}; newS.forEach((x, j) => (at[key(x)] = at[key(x)] || []).push(j));
  const used = {}, map = oldS.map(x => { const k = key(x), n = used[k] = (used[k] || 0) + 1, l = at[k]; return l && l[n - 1] != null ? l[n - 1] : -1; });
  const rm = []; let cur = null;
  map.forEach((j, i) => { if (j < 0) { cur = null; return; }
    if (cur && cur[0] + cur[2] === i && cur[1] + cur[2] === j) cur[2]++; else rm.push(cur = [i, j, 1]); });
  return rm;
}
module.exports = { hash, remap };
if (require.main === module) {
  const [ref, ...files] = process.argv.slice(2); let n = 0;
  for (const f of files) {
    const rel = path.relative(cp.execSync('git rev-parse --show-toplevel').toString().trim(), path.resolve(f));
    let old; try { old = JSON.parse(cp.execSync('git show ' + ref + ':' + rel, { maxBuffer: 1 << 28 }).toString()); } catch (e) { continue; }
    const R = JSON.parse(fs.readFileSync(f)); delete R.prev;
    const ho = hash(old.steps), hn = hash(R.steps);
    if (ho !== hn) { R.prev = { h: ho, rm: remap(old.steps, R.steps) }; n++; }
    fs.writeFileSync(f, JSON.stringify(R));
  }
  console.log('route files with moved lines', n);
}
