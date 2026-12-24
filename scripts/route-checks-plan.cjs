#!/usr/bin/env node
// Which route checks a change needs (Jun 2 Dec, "cut the merge time without sacrificing quality").
//   node scripts/route-checks-plan.cjs <base sha or ''>   -> GITHUB_OUTPUT lines: matrix=<json>, any=0|1
// Only route data changed: only those routes are checked. Anything else the checks read changed (the page, other
// level-route data, the check scripts, this workflow), no base (a run by hand) or FULL=1: every base route.
// Routes go in groups of up to 3 of one start zone and race, so a full run spreads over many machines.
// Every job has a key: a hash of every file it reads (shared files + its own routes + the check). A job whose key
// already passed (actions/cache in the workflow) is not run again.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), D = 'public/level-route/data/routes/';
const base = process.argv[2] || '';
// (trip first: the one check that must have no fault at all, so a fault shows in the first half hour, not in the last; 23 Dec)
const CHECKS = ['trip', 'order', 'buttons', 'follow', 'play'], GROUP = +(process.env.GROUP || 3);
const all = fs.readdirSync(path.join(ROOT, D)).filter(f => !/-opt\.json$|-u[0-9a-f]{8}\.json$/.test(f) && f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
// files the checks also read (check-level-route.cjs requires these and replays the saved cases): a change to one runs
// every route and is part of every job's key (14 Dec: a PR changing only a saved case ran no route job at all)
const CHECK_READS = /^scripts\/(route-cases\/.+\.json|route-(npc-merge|gamedata|citymerge|dropflag|gamereq)\.cjs|data\/quest-reqs\.json)$/;
let changed = null;   // null = full
if (base && !process.env.FULL) {
  const files = execSync('git diff --name-only ' + base + ' HEAD', { cwd: ROOT }).toString().split('\n').filter(Boolean);
  const shared = files.filter(f => (f.startsWith('public/level-route/') && !f.startsWith(D)) || /^scripts\/(check-level-route|route-checks-)/.test(f) || f === '.github/workflows/route-checks.yml' || CHECK_READS.test(f));
  if (!shared.length) changed = new Set(files.filter(f => f.startsWith(D)).map(f => path.basename(f, '.json').replace(/-opt$|-u[0-9a-f]{8}$/, '')).filter(r => all.includes(r)));
}
const routes = changed ? all.filter(r => changed.has(r)) : all;
// every file a check reads, other than route files: the page, the other level-route data, the check scripts
const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? (d + e.name + '/' === D ? [] : walk(d + e.name + '/')) : [d + e.name]);
const sharedFiles = walk('public/level-route/').concat(fs.readdirSync(path.join(ROOT, 'scripts')).filter(f => /^(check-level-route|route-checks-compare)/.test(f)).map(f => 'scripts/' + f), ['.github/workflows/route-checks.yml'],
  walk('scripts/').filter(f => CHECK_READS.test(f))).sort();
// (the workflow's max-parallel line and its comment don't change what a check does: left out, so a change to how
// many jobs run at once keeps every earlier pass)
const readKey = f => { const b = fs.readFileSync(path.join(ROOT, f)); if (f !== '.github/workflows/route-checks.yml') return b;
  const t = b.toString();
  return Buffer.from(t.replace(/^ *max-parallel: *\d+ *\n/m, '').replace(/^ *# \(at most \d+ route jobs at once[\s\S]*?re-runs nothing\) *\n/m, '')); };
// (each check's key leaves out the other checks' own scripts, which it never runs: a change to the play check keeps the passes
// of order, buttons and trip; 23 Dec)
const OWN = { order: ['check-level-route.cjs'], buttons: ['check-level-route-buttons.cjs'], follow: ['check-level-route-follow.cjs'], play: ['check-level-route-follow.cjs'], trip: ['check-level-route-trip.cjs', 'check-level-route-onway.cjs'] };
const MINE = new Set([].concat(...Object.values(OWN), 'check-level-route-sync.cjs', 'check-level-route-end.cjs').map(f => 'scripts/' + f));
const sharedHash = check => { const h = crypto.createHash('sha256'); sharedFiles.filter(f => (!MINE.has(f) || OWN[check].includes(path.basename(f))) && (check === 'order' || !CHECK_READS.test(f))).forEach(f => { h.update(f); h.update(readKey(f)); }); return h.digest('hex'); };
const routeHash = r => { const x = crypto.createHash('sha256'); fs.readdirSync(path.join(ROOT, D)).filter(f => f === r + '.json' || f === r + '-opt.json' || (f.startsWith(r + '-u') && /-u[0-9a-f]{8}\.json$/.test(f))).sort().forEach(f => { x.update(f); x.update(fs.readFileSync(path.join(ROOT, D, f))); }); return x.digest('hex'); };
const fam = r => r.split('-').slice(0, 2).join('-');
const groups = []; let cur = null;
for (const r of routes) { if (!cur || fam(cur[0]) !== fam(r) || cur.length >= GROUP) groups.push(cur = []); cur.push(r); }
const include = [];
for (const check of CHECKS) for (const g of groups) {
  const k = crypto.createHash('sha256').update(check + '|' + sharedHash(check) + '|' + g.map(r => r + ':' + routeHash(r)).join('|')).digest('hex').slice(0, 32);
  include.push({ check, routes: g.join(','), name: fam(g[0]) + ' ' + g.map(r => r.split('-').slice(2).join('-')).join(' '), key: k });
}
const out = 'matrix=' + JSON.stringify({ include }) + '\nany=' + (include.length ? 1 : 0) + '\n';
process.stdout.write(out);
process.stderr.write((changed ? 'changed routes only: ' + routes.length : 'full: ' + routes.length + ' routes') + ', ' + include.length + ' jobs\n');
