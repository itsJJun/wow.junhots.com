// True walking clock for the route planner (19 Dec 2026): on-foot legs cost the shortest way on Junhots Travel's own
// walking network (export walk_1.12.70.json: game ground mesh, floors, walls, swims, one-way cliff drops), not a
// straight line x a detour factor. No rides here: boats, zeppelins, the tram, portals and flights stay the planner's.
//   M.init(places)          the planner's fixed places (flight masters, docks, portal ends): trees from/to each one
//   M.toPlaces(p, speed)    secs from spot p to every place (by M.pidx(key)), Infinity = no way on foot
//   M.fromPlaces(p, speed)  secs from every place to spot p
//   M.pair(a, b, speed)     secs a -> b straight on the network (searched up to WALKCAP secs)
//   M.pp(i, j, speed)       place i -> place j
'use strict';
const fs = require('fs'), os = require('os'), zlib = require('zlib');
const NET = __dirname + '/walk.json.gz';
const SWIM = 4.722222, SNAP = 1.15, SNAPR = 300, CAP = 2400;
const SPEEDS = [7, 7 * 1.6];
let G = null;
function load() {
  if (G) return G;
  const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(NET)));
  G = {};
  for (const m in d.maps) {
    const N = d.maps[m].nodes, E = d.maps[m].edges, n = N.length;
    const x = new Float64Array(n), y = new Float64Array(n), ok = new Uint8Array(n), main = new Uint8Array(n);
    N.forEach((v, i) => { x[i] = v[0]; y[i] = v[1]; ok[i] = v[5] || v[6] ? 0 : 1; main[i] = v[4] ? 1 : 0; });
    const mk = (rev) => {
      const deg = new Int32Array(n + 1);
      for (const e of E) deg[(rev ? e[1] : e[0]) + 1]++;
      for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
      const to = new Int32Array(E.length), yd = new Float32Array(E.length), sw = new Float32Array(E.length), wd = new Float32Array(E.length), fill = deg.slice(0, n);
      for (const e of E) { const a = rev ? e[1] : e[0], k = fill[a]++; to[k] = rev ? e[0] : e[1]; yd[k] = e[2]; sw[k] = e[4] || 0; wd[k] = e[5] || 0; }
      return { off: deg, to, yd, sw, wd };
    };
    const cell = {}, C = 200;   // 200 yd grid for snapping
    for (let i = 0; i < n; i++) if (ok[i]) { const k = Math.floor(x[i] / C) + ',' + Math.floor(y[i] / C); (cell[k] = cell[k] || []).push(i); }
    G[m] = { n, x, y, main, f: mk(false), b: mk(true), cell, C };
  }
  return G;
}
const R = p => p.map + ':' + Math.round(p.x) + ',' + Math.round(p.y);
// a free spot joins the network as the addon joins one: the 4 nearest walkable nodes within 300 yd and the 2 nearest
// main-land nodes, each step 1.15x its straight yards
const snapCache = new Map();
function snap(p) {
  const g = load()[p.map]; if (!g) return null;
  const key = R(p);
  if (snapCache.has(key)) return snapCache.get(key);
  const cx = Math.floor(p.x / g.C), cy = Math.floor(p.y / g.C), near = [], mains = [];
  for (let r = 0; r <= 12; r++) {
    for (let i = cx - r; i <= cx + r; i++) for (let j = cy - r; j <= cy + r; j++) {
      if (Math.max(Math.abs(i - cx), Math.abs(j - cy)) !== r) continue;
      for (const v of g.cell[i + ',' + j] || []) { const d = Math.hypot(g.x[v] - p.x, g.y[v] - p.y); near.push([d, v]); if (g.main[v]) mains.push([d, v]); }
    }
    if (r >= 2 && mains.length >= 2 && near.length >= 4) break;
  }
  near.sort((a, b) => a[0] - b[0]); mains.sort((a, b) => a[0] - b[0]);
  const pick = new Map();
  for (const [d, v] of near.slice(0, 4)) if (d <= SNAPR) pick.set(v, d * SNAP);
  for (const [d, v] of mains.slice(0, 2)) if (d <= 2500 && !(pick.get(v) <= d * SNAP)) pick.set(v, d * SNAP);
  if (!pick.size && near.length) pick.set(near[0][1], near[0][0] * SNAP);
  const s = pick.size ? { m: String(p.map), nodes: [...pick] } : null;
  snapCache.set(key, s);
  return s;
}
// binary heap
function Heap() { this.d = []; this.v = []; }
Heap.prototype.push = function (v, d) { const H = this.d, V = this.v; let i = H.length; H.push(d); V.push(v); while (i > 0) { const p = (i - 1) >> 1; if (H[p] <= d) break; H[i] = H[p]; V[i] = V[p]; i = p; } H[i] = d; V[i] = v; };
Heap.prototype.pop = function () { const H = this.d, V = this.v, d = H[0], v = V[0], ld = H.pop(), lv = V.pop(); const n = H.length; if (n) { let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = -1, md = ld; if (l < n && H[l] < md) { m = l; md = H[l]; } if (r < n && H[r] < md) { m = r; md = H[r]; } if (m < 0) break; H[i] = H[m]; V[i] = V[m]; i = m; } H[i] = ld; V[i] = lv; } this.top = d; return v; };
// edge cost in secs at `speed`: swims at swim speed (a mount wades the shallow part)
const cost = (A, k, speed) => { const sw = speed > 8 ? Math.max(0, A.sw[k] - A.wd[k]) : A.sw[k]; return (A.yd[k] - sw) / speed + sw / SWIM; };
function dijkstra(g, A, src, speed) {
  const dist = new Float64Array(g.n).fill(Infinity), h = new Heap();
  for (const [v, c] of src) { const s = c / speed; if (s < dist[v]) { dist[v] = s; h.push(v, s); } }
  while (h.d.length) {
    const u = h.pop(), d = h.top;
    if (d > dist[u]) continue;
    for (let k = A.off[u]; k < A.off[u + 1]; k++) { const v = A.to[k], nd = d + cost(A, k, speed); if (nd < dist[v]) { dist[v] = nd; h.push(v, nd); } }
  }
  return dist;
}
let PL = null;
function init(places) {
  if (PL) return PL;
  PL = { keys: [], idx: {}, map: [], pt: [], f: {}, b: {} };
  const L = load(), fn = os.tmpdir() + '/route-clock-places.bin';
  const list = Object.values(places).filter(p => L[p.map] && snap(p)).sort((a, b) => a.key < b.key ? -1 : 1);
  list.forEach((p, i) => { PL.keys.push(p.key); PL.idx[p.key] = i; PL.map.push(String(p.map)); PL.pt.push(p); });
  const sig = 'walk 1.12.70|' + fs.statSync(NET).size + '|' + list.map(p => p.key + '@' + R(p)).join(';');
  let buf = null;
  try { const raw = fs.readFileSync(fn), n = raw.readUInt32LE(0); if (raw.slice(4, 4 + n).toString() === sig) buf = raw.slice(4 + n); } catch (e) { }
  let off = 0; const parts = [];
  for (const sp of SPEEDS) for (const dir of ['f', 'b']) {
    PL[dir][sp] = list.map(p => {
      const g = L[p.map];
      if (buf) { const a = new Float32Array(g.n); Buffer.from(a.buffer).set(buf.subarray(off, off + g.n * 4)); off += g.n * 4; return a; }
      const d = Float32Array.from(dijkstra(g, dir === 'f' ? g.f : g.b, snap(p).nodes, sp));
      parts.push(Buffer.from(d.buffer)); return d;
    });
  }
  if (!buf) { const sb = Buffer.from(sig), h = Buffer.alloc(4); h.writeUInt32LE(sb.length); const tmp = fn + '.' + process.pid; fs.writeFileSync(tmp, Buffer.concat([h, sb, ...parts])); fs.renameSync(tmp, fn); }
  return PL;
}
const look = (T, s, speed) => { let best = Infinity; for (const [v, c] of s.nodes) { const x = T[v] + c / speed; if (x < best) best = x; } return best; };
const spotCache = new Map();
function spotPlaces(p, speed, toPlaces) {
  const s = snap(p); if (!s) return null;
  const key = (toPlaces ? 't' : 'f') + speed + ':' + R(p);
  let r = spotCache.get(key); if (r) return r;
  const T = PL[toPlaces ? 'b' : 'f'][speed]; r = new Float64Array(PL.keys.length).fill(Infinity);
  for (let i = 0; i < PL.keys.length; i++) if (PL.map[i] === s.m) r[i] = look(T[i], s, speed);
  if (spotCache.size > 50000) spotCache.clear();
  spotCache.set(key, r); return r;
}
const near = (sa, sb) => sa.nodes.some(([v]) => sb.nodes.some(([u]) => u === v));
const pairCache = new Map();
function pair(a, b, speed, ub) {
  if (a.map !== b.map) return Infinity;
  if (a.x === b.x && a.y === b.y) return 0;   // (22 Dec: two lines at one NPC cost the way to the network and back, up to 20 s each time)
  const sa = snap(a), sb = snap(b); if (!sa || !sb) return Infinity;
  const st = near(sa, sb) ? Math.hypot(a.x - b.x, a.y - b.y) * SNAP / speed : Infinity;   // (two spots that join at the same node: straight across, as the joins themselves are)
  const key = speed + ':' + R(a) + '>' + R(b);
  const hit = pairCache.get(key); if (hit !== undefined) return hit;
  const g = load()[sa.m], A = g.f, tgt = new Map(sb.nodes.map(([v, c]) => [v, c / speed])), dist = new Map(), h = new Heap();
  for (const [v, c] of sa.nodes) { const s = c / speed; if (!(dist.get(v) <= s)) { dist.set(v, s); h.push(v, s); } }
  let best = Infinity;
  while (h.d.length) {
    const u = h.pop(), d = h.top;
    if (d > dist.get(u)) continue;
    if (d >= best || d > CAP || d >= ub) break;
    const t = tgt.get(u); if (t !== undefined && d + t < best) best = d + t;
    for (let k = A.off[u]; k < A.off[u + 1]; k++) { const v = A.to[k], nd = d + cost(A, k, speed); if (!(dist.get(v) <= nd)) { dist.set(v, nd); h.push(v, nd); } }
  }
  if (pairCache.size > 500000) pairCache.clear();
  if (st < best) best = st;
  if (best === Infinity && ub < Infinity) return best;   // (cut by the bound: not cached, the bound may differ next time)
  pairCache.set(key, best); M.pairs++;
  return best;
}
const M = {
  pairs: 0,
  has: m => !!load()[m],
  init,
  pidx: k => PL ? PL.idx[k] : undefined,
  toPlaces: (p, speed) => spotPlaces(p, speed, true),
  fromPlaces: (p, speed) => spotPlaces(p, speed, false),
  pair,
  pp: (i, j, speed) => PL.map[i] !== PL.map[j] ? Infinity : look(PL.f[speed][i], snap(PL.pt[j]), speed),
  walk: (a, b, speed) => pair(a, b, speed, Infinity),
  // (22 Dec, lvpass) one search from spot a, then secs to any spot b on its map (same answer as pair with no bound)
  from: (a, speed) => { const sa = snap(a); if (!sa) return () => Infinity; const g = load()[sa.m], d = dijkstra(g, g.f, sa.nodes, speed);
    return b => { if (b.map !== a.map) return Infinity; const sb = snap(b); if (!sb) return Infinity; let v = look(d, sb, speed); if (near(sa, sb)) v = Math.min(v, Math.hypot(a.x - b.x, a.y - b.y) * SNAP / speed); return v > CAP ? Infinity : v; }; },
};
module.exports = M;
