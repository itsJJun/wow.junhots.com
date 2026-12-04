// The route page's own travel plan (RouteTravel in public/level-route/index.html) for each route: the hearth lines
// it skips, because the hearthstone isn't ready yet or hearthing is slower than going on. The page hides them; the
// guide addon does too (scripts/guide_addon.py puts them in each route's "hs").
//   node scripts/guide_hearth_skip.cjs IN.json OUT.json   (IN: {route id: {steps, race, cls, fac}}; OUT: {route id: [step index]})
const fs = require('fs'), vm = require('vm'), path = require('path');
const D = path.join(__dirname, '..', 'public', 'level-route');
const html = fs.readFileSync(path.join(D, 'index.html'), 'utf8').split('\n');
const a = html.findIndex(l => l.startsWith('(function (root) {')), b = html.findIndex((l, i) => i > a && l.startsWith('})(this);'));
if (a < 0 || b < 0) throw new Error('RouteTravel not found in level-route/index.html');
const ctx = { module: { exports: null } }; vm.createContext(ctx);
vm.runInContext(html.slice(a, b + 1).join('\n'), ctx);
const Travel = ctx.module.exports;
if (typeof Travel !== 'function') throw new Error('RouteTravel did not load');
const T = new Travel(JSON.parse(fs.readFileSync(path.join(D, 'data', 'travel.json'))));
const M = JSON.parse(fs.readFileSync(path.join(D, 'data', 'route-meta.json')));
const zn = z => M.zones[z] || '';
const routes = JSON.parse(fs.readFileSync(process.argv[2])), out = {};
for (const id of Object.keys(routes)) {
  const r = routes[id], p = T.plan(r.steps, { race: r.race, cls: r.cls, fac: r.fac[0], known: null }, zn);   // (as the page's lvPace)
  out[id] = Object.keys(p.skip || {}).map(Number).filter(i => r.steps[i] && r.steps[i].t === 'hearth').sort((x, y) => x - y);
}
fs.writeFileSync(process.argv[3], JSON.stringify(out));
