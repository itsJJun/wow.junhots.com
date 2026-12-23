// Travel planner for the level route page.
// Uses travel data from Shortest Path Forever by cjber (GPL-3.0-or-later):
// flight paths and times, boats, zeppelins, lifts, portals and walking costs between fixed places.
(function (root) {
  'use strict';
  const RUN = 7, MOUNT = 7 * 1.6, DETOUR = 1.4, MAXDIRECT = 2500, FLY_START = 10, SWIM = 4.722222, SWIMDET = 1.1;   // (SWIM: the base swim speed, CMaNGOS baseMoveSpeed[MOVE_SWIM]; a mount does not swim)

  function Travel(data) {
    this.d = data;
    const taxi = this.taxi = {};
    for (const id in data.taxi) {
      const t = data.taxi[id];
      taxi[id] = { id: +id, map: t[0], x: t[1], y: t[2], name: t[3], fac: t[4], cls: t[5] };
    }
    this.adj = {};
    for (const [a, b, s] of data.tpaths) (this.adj[a] = this.adj[a] || []).push([b, s]);
    // fixed places: every taxi node, dock and portal end
    const P = this.places = {};
    for (const id in taxi) P['taxi' + id] = { key: 'taxi' + id, map: taxi[id].map, x: taxi[id].x, y: taxi[id].y, taxi: +id };
    for (const id in data.docks) {
      const d = data.docks[id];
      P['dock' + id] = { key: 'dock' + id, map: d[0], x: d[1], y: d[2], dock: +id, name: d[3] };
    }
    data.portals.forEach((p, i) => {
      P['pa' + i] = { key: 'pa' + i, map: p.a[0], x: p.a[1], y: p.a[2], portal: i };
      P['pb' + i] = { key: 'pb' + i, map: p.b[0], x: p.b[1], y: p.b[2] };
    });
    // walk place keys -> our keys (same names for taxi/dock; portals by position)
    this.walkKey = {};
    for (const k in data.places) {
      const [m, x, y] = data.places[k];
      if (P[k]) { this.walkKey[k] = k; continue; }
      let best = null;
      for (const pk in P) {
        const p = P[pk];
        if (p.map !== m || !pk.startsWith('p')) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < 30 && (!best || d < best[0])) best = [d, pk];
      }
      if (best) this.walkKey[k] = best[1];
    }
    this.walk = {};
    for (const k in data.walks) {
      const [a, b] = k.split(' ');
      const ka = this.walkKey[a], kb = this.walkKey[b];
      if (!ka || !kb) continue;
      const v = data.walks[k];
      this.walk[ka + ' ' + kb] = v[0];
      this.walk[kb + ' ' + ka] = v.length > 1 ? v[1] : v[0];
    }
    this.walkMaps = new Set(Object.values(data.places).map(p => p[0]));
    // zones you can't cross in a straight line (travel.json noWalk; place zones in pz, from the game's zone outlines)
    this.noWalk = new Set((data.noWalk || []).flatMap(([x, y]) => [x + '|' + y, y + '|' + x]));
    this.detour = data.detour || {};   // zone name -> real walk / straight line (walkfactor.js)
    this.walls = data.walls || [];   // ridges you can't walk over (travel.json walls, placezones.py)
    for (const k in data.pz || {}) { const pk = this.walkKey[k]; if (pk && P[pk]) P[pk].zone = data.pz[k]; }
    this.routes = data.routes;
  }

  Travel.prototype.land = function (map, x, y) {
    for (const l of this.d.lands) if (l[0] === map && x >= l[1] && x <= l[2] && y >= l[3] && y <= l[4]) return l[5];
    return 'main' + map;
  };
  Travel.prototype.zoneAt = function (map, x, y) {
    let best = null;
    for (const z of this.d.zones) {
      if (z[1] !== map || x < z[2] || x > z[3] || y < z[4] || y > z[5]) continue;
      const a = (z[3] - z[2]) * (z[5] - z[4]);
      if (!best || a < best[0]) best = [a, z[6]];
    }
    return best ? best[1] : null;
  };
  // does the straight walk p -> q cross a wall (a ridge you can't walk over, Jun 27 Nov)?
  const cross = (ax, ay, bx, by, cx, cy, dx, dy) => {
    const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
    const d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx), d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
    return d1 * d2 < 0 && d3 * d4 < 0;
  };
  Travel.prototype.walled = function (p, q) {
    for (const w of this.walls) {
      if (w.map !== p.map) continue;
      for (let i = 1; i < w.pts.length; i++) if (cross(p.x, p.y, q.x, q.y, w.pts[i - 1][0], w.pts[i - 1][1], w.pts[i][0], w.pts[i][1])) return true;
    }
    return false;
  };
  const facOk = (f, fac) => !f || f === 'N' || f === fac;
  // class-only flight masters (Nighthaven druids): game data says 'DRUID', routes say 'Druid'
  const clsOk = (c, cls) => !c || String(c).toUpperCase() === String(cls || '').toUpperCase();
  // Teleport: Moonglade (druids): learned with the level 10 quest 'Moonglade' (What's Training Forever data: quests 5921,
  // 5922, 94913, 94914; the quest text says to use the spell, so you have it once the quest is accepted). 10 s cast from
  // anywhere; you land in Nighthaven (taken as its druid flight master).
  Travel.TP_MG_Q = [5921, 5922, 94913, 94914];
  Travel.TP_MG = { H: 'taxi63', A: 'taxi62' };
  // the Nighthaven druid flight (to Thunder Bluff / Rut'theran) is a druid gossip flight: no flight path to learn first
  Travel.TP_MG_FP = { H: 63, A: 62 };
  Travel.learnMG = function (known, fac) { known.add('tpmg'); known.add(Travel.TP_MG_FP[fac === 'A' || fac === 'Alliance' ? 'A' : 'H']); };
  Travel.prototype.taxiOk = function (id, o) {
    const t = this.taxi[id];
    return t && o.known.has(+id) && facOk(t.fac, o.fac) && clsOk(t.cls, o.cls);
  };

  // Fastest way from a to b ({map,x,y}). o = {known:Set(taxi ids), fac:'H'|'A', lvl, cls}
  // places only the sea reaches (travel.json swimIn: a box and the shore spot you swim from; Jun 6 Dec, Half-Buried
  // Mech on the Tanaris coast: "omg siwiming takes forever", the cliffs leave only the sea from 63.5, 63): the way in
  // or out is a swim at swim speed (no mount in water) from that spot, the rest of the trip as usual
  Travel.prototype.swimAt = function (p) {
    for (const c of this.d.swimIn || []) if (p && c.map === p.map && p.x >= c.box[0] && p.x <= c.box[1] && p.y >= c.box[2] && p.y <= c.box[3]) return c;
    return null;
  };
  Travel.prototype.route = function (a, b, o) {
    const cA = this.swimAt(a), cB = this.swimAt(b);
    if (cA !== cB) {
      const E = c => ({ map: c.map, x: c.entry[0], y: c.entry[1] }), sw = (c, p, to) => ({ k: 'walk', swim: true, to: to, secs: Math.hypot(p.x - c.entry[0], p.y - c.entry[1]) * SWIMDET / SWIM });
      const A = cA ? E(cA) : a, B = cB ? E(cB) : b, pre = cA ? [sw(cA, a, 'shore')] : [], post = cB ? [sw(cB, b, 'T')] : [];
      const r = A.map === B.map && Math.hypot(A.x - B.x, A.y - B.y) < 1 ? { secs: 0, legs: [], all: [] } : this.route0(A, B, o);
      if (!r) return null;
      return { secs: r.secs + pre.concat(post).reduce((t, l) => t + l.secs, 0), legs: pre.concat(r.legs, post), all: pre.concat(r.all, post), swim: 1 };
    }
    return this.route0(a, b, o);
  };
  Travel.prototype.route0 = function (a, b, o) {
    const speed = (o.lvl || 1) >= 40 ? MOUNT : RUN;
    const nodes = [{ key: 'S', map: a.map, x: a.x, y: a.y, zone: a.zone || null }, { key: 'T', map: b.map, x: b.x, y: b.y, zone: b.zone || null }];
    for (const k in this.places) {
      const p = this.places[k];
      if (p.taxi && !(facOk(this.taxi[p.taxi].fac, o.fac))) continue;
      nodes.push(p);
    }
    const idx = {}; nodes.forEach((n, i) => idx[n.key] = i);
    const lands = nodes.map(n => this.land(n.map, n.x, n.y));
    const dist = new Array(nodes.length).fill(Infinity), prev = new Array(nodes.length).fill(null);
    const done = new Array(nodes.length).fill(false);
    dist[0] = 0;
    const relax = (u, v, c, leg) => {
      if (dist[u] + c < dist[v]) { dist[v] = dist[u] + c; prev[v] = [u, leg]; }
    };
    // nearest fixed places for S and T so far-away points still connect
    // (places across a ridge you can't walk over don't count: else a spot by a ridge had no way out, 27 Nov)
    const nearest = (i, n) => nodes.map((p, j) => [j, p]).filter(([j, p]) => j > 1 && p.map === nodes[i].map && lands[j] === lands[i] && (o.loose || !this.walled(nodes[i], p)))
      .map(([j, p]) => [Math.hypot(p.x - nodes[i].x, p.y - nodes[i].y), j]).sort((x, y) => x[0] - y[0]).slice(0, n).map(x => x[1]);
    const nearS = new Set(nearest(0, 4)), nearT = new Set(nearest(1, 4));
    // TRUEWALK (19 Dec): every on-foot leg costs the shortest way on Junhots Travel's walking network (meshwalk.js:
    // floors, walls, swims, cliff drops) at any distance; no straight line over mountains, no detour factor. Rides and
    // flights stay as they are. A leg the network has no way for keeps the old cost.
    const MW = Travel.MESH && !o.loose ? Travel.MESH : null;
    if (MW) MW.init(this.places);
    const tS = MW && MW.has(a.map) ? MW.toPlaces(a, speed) : null, fT = MW && MW.has(b.map) ? MW.fromPlaces(b, speed) : null;
    let ubST = Infinity;
    if (tS && fT) for (let i = 0; i < tS.length; i++) if (tS[i] + fT[i] < ubST) ubST = tS[i] + fT[i];
    const mg = o.known && o.known.has('tpmg') ? idx[Travel.TP_MG[o.fac]] : undefined;   // (not when you are in Moonglade already)
    if (mg !== undefined && !(a.map === nodes[mg].map && Math.hypot(a.x - nodes[mg].x, a.y - nodes[mg].y) < 1500)) relax(0, mg, 10, { k: 'teleport', n: 'Teleport: Moonglade' });
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === 1) break;
      done[u] = true;
      const n = nodes[u], fz = this.detour[this.zoneAt(n.map, n.x, n.y)];
      // walking
      for (let v = 1; v < nodes.length; v++) {
        if (v === u || done[v]) continue;
        const m = nodes[v];
        if (m.map !== n.map) continue;
        if (MW) {
          let c = null;
          if (u === 0 && v === 1) { if (tS && fT) c = MW.pair(a, b, speed, ubST); }
          else if (u === 0) { const i = tS && MW.pidx(m.key); if (i !== undefined && i !== null) c = tS[i]; }
          else if (v === 1) { const i = fT && MW.pidx(n.key); if (i !== undefined && i !== null) c = fT[i]; }
          else { const i = MW.pidx(n.key), j = MW.pidx(m.key); if (i !== undefined && j !== undefined) { c = MW.pp(i, j, speed); if (!(c < Infinity)) c = null; } }
          if (c !== null) { if (c < Infinity) relax(u, v, c, { k: 'walk' }); continue; }
        }
        const swim = lands[v] !== lands[u];
        if (swim && !(o.swim && (u === 0 || v === 1))) continue;
        let c = null;
        const fixed = u > 1 && v > 1;
        if (fixed && this.walkMaps.has(n.map)) {
          const w = this.walk[n.key + ' ' + m.key];
          if (w === undefined) { if (Math.hypot(m.x - n.x, m.y - n.y) < 60) c = 0; else continue; }
          else c = w;
        } else {
          const d = Math.hypot(m.x - n.x, m.y - n.y);
          const near = (u === 0 && nearS.has(v)) || (v === 1 && nearT.has(u)) || (u === 0 && v === 1);
          if (d > MAXDIRECT && !near) continue;
          if (!o.loose && this.walled(n, m)) continue;   // never a straight walk over a ridge you can't cross (Jun, 27 Nov)
          c = d * (fz || (v === 1 && this.detour[this.zoneAt(m.map, m.x, m.y)]) || DETOUR);
        }
        if (swim) { const sd = Math.hypot(m.x - n.x, m.y - n.y); if (sd > 3000) continue; relax(u, v, sd * SWIMDET / SWIM, { k: 'walk', swim: true }); }   // (3 Dec: swim at the game's swim speed, mount or not; was walk cost x2.5)
        else relax(u, v, c / speed, { k: 'walk' });
      }
      // flights between known nodes
      if (n.taxi && this.taxiOk(n.taxi, o)) {
        for (const [to, s] of this.adj[n.taxi] || []) {
          if (!this.taxiOk(to, o)) continue;
          const v = idx['taxi' + to];
          if (v === undefined) continue;
          const startCost = prev[u] && prev[u][1].k === 'fly' ? 0 : FLY_START;
          relax(u, v, s + startCost, { k: 'fly', a: n.taxi, b: to });
        }
      }
      // boats, zeppelins, lifts, tram
      if (n.dock) {
        for (const r of this.routes) {
          if (!facOk(r.f, o.fac)) continue;
          const i0 = r.st.findIndex(s => s[0] === n.dock);
          if (i0 < 0) continue;
          for (let j = 1; j < r.st.length; j++) {
            const s = r.st[(i0 + j) % r.st.length];
            const v = idx['dock' + s[0]];
            if (v === undefined) continue;
            const ride = ((s[1] - r.st[i0][2]) % r.p + r.p) % r.p / 1000;
            relax(u, v, ride + r.p / 2000, { k: r.k, a: n.dock, b: s[0] });
          }
        }
      }
      if (n.portal !== undefined) {
        const p = this.d.portals[n.portal];
        if (facOk(p.f, o.fac)) relax(u, idx['pb' + n.portal], p.s, { k: p.k, n: p.n });
      }
    }
    if (dist[1] === Infinity && MW) Travel.MESHFALL = (Travel.MESHFALL || 0) + 1;
    if (dist[1] === Infinity) return o.swim ? (o.loose ? null : this.route0(a, b, Object.assign({}, o, { swim: false, loose: true }))) : this.route0(a, b, Object.assign({}, o, { swim: true }));
    const legs = [];
    for (let v = 1; prev[v]; v = prev[v][0]) legs.unshift(Object.assign({ to: nodes[v].key, secs: dist[v] - dist[prev[v][0]] }, prev[v][1]));
    // merge legs of the same kind (walks, multi-stop flights)
    const out = [];
    for (const l of legs) {
      const last = out[out.length - 1];
      if (last && last.k === 'walk' && l.k === 'walk') { (last.wp = last.wp || []).push(last.to); last.secs += l.secs; last.to = l.to; last.swim = last.swim || l.swim; continue; }   // wp: places the walk goes through
      if (last && last.k === 'fly' && l.k === 'fly') { last.via.push(last.b); last.b = l.b; last.to = l.to; last.secs += l.secs; continue; }
      if (l.k === 'fly') l.via = [];
      out.push(l);
    }
    return { secs: dist[1], legs: out.filter(l => !(l.k === 'walk' && l.secs < 1) && l.k !== 'lift'), all: out };
  };

  const DIRS = ['north', 'northwest', 'west', 'southwest', 'south', 'southeast', 'east', 'northeast'];
  // world x = north, world y = west
  Travel.dir = function (a, b) {
    const ang = Math.atan2(b.y - a.y, b.x - a.x); // 0 = north, +90 = west
    return DIRS[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
  };
  Travel.prototype.town = function (id) { return this.taxi[id].name.split(',')[0]; };
  Travel.prototype.dockName = function (id) { const d = this.d.docks[id]; return (d && d[3]) || 'the dock'; };

  // Plain words for a planned trip, e.g. "Fly Orgrimmar to Crossroads, then run north".
  Travel.prototype.describe = function (r, from, dest) {
    const parts = [];
    let pos = from;
    const legs = r.legs;
    const hasRide = legs.some(l => l.k !== 'walk');
    legs.forEach((l, i) => {
      const p = this.places[l.to] || dest;
      if (l.k === 'fly') parts.push(`fly ${this.town(l.a)} to ${this.town(l.b)}`);
      else if (l.k === 'boat' || l.k === 'zeppelin') parts.push(`take the ${l.k} ${this.dockName(l.a)} to ${this.dockName(l.b)}`);
      else if (l.k === 'tram') parts.push('take the Deeprun Tram');
      else if (l.k === 'teleport') parts.push('cast ' + l.n);
      else if (l.k === 'portal' || (l.k === 'passage' && !legs.some(x => x.k === 'tram'))) parts.push(`take the ${l.n}`);
      else if (l.k === 'walk') {
        const last = i === legs.length - 1;
        const verb = l.swim ? 'swim' : 'run';
        if (!hasRide) parts.push(`${verb} ${Travel.dir(pos, dest)}${dest.zone ? ' to ' + dest.zone : ''}`);
        else if (last) { if (l.secs > 30) parts.push(`${verb} ${Travel.dir(pos, dest)}`); }
        else if (l.secs > 240) {
          const n = this.places[l.to];
          const z = n && this.zoneAt(n.map, n.x, n.y);
          parts.push(`run ${Travel.dir(pos, n || dest)}${z ? ' to ' + z : ''}`);
        }
      }
      pos = p;
    });
    if (!parts.length) return '';
    const s = parts.join(', then ');
    return s[0].toUpperCase() + s.slice(1);
  };


  // Starting flight paths: every race knows its capital's flight master.
  Travel.START_FP = { Orc: [23], Troll: [23], Tauren: [22], Undead: [11], Human: [2], Dwarf: [6], Gnome: [6], NightElf: [27], SkyborneH: [], SkyborneA: [] };

  // Walk a compiled route and add travel between steps.
  // o = {race, cls, fac:'H'|'A', known: Set|null (null = only what the route has learned)}
  // returns {travel: {stepIndex: {secs, text, legs}}, fp: {stepIndex: taxiId}, warn: [...]}
  Travel.prototype.plan = function (steps, o, zoneName) {
    const known = new Set(o.known ? [...o.known] : []);
    (Travel.START_FP[o.race] || []).forEach(x => known.add(x));
    const res = { travel: {}, fp: {}, warn: [], skip: {}, total: 0 };
    let pos = null, bind = null, posZone = null, hearthAt = -1, prePos = null, prePosZone = null;
    let ob = o.bind || null, tm = 0, lastH = -1e9, lastH0 = -1e9;   // (o.bind: your own hearth, from step o.bindAt on; tm: route time so far)
    // the hearthstone's cooldown is 1 hour (Forever game data: spell 8690, 3,600,000 ms). Our route time leaves out
    // fights and looting, so only a hearth under 30 minutes of route time after the last one counts as not ready.
    const HEARTH_CD = 1800;
    const lvl = s => Math.floor(s.lv || 1);
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (s.t === 'section' || s.t === 'fly') continue;
      if (ob && pos && i >= (o.bindAt || 0)) { bind = ob; ob = null; }
      if (s.t === 'do') tm += s.ds != null ? s.ds : 60; else if (s.t === 'accept' || s.t === 'turnin') tm += 10;
      if (s.t === 'hearth') {
        if (bind && tm - lastH < HEARTH_CD) { res.warn.push({ i, k: 'hearth-cd', m: 'hearthstone not ready yet (used ' + Math.round((tm - lastH) / 60) + ' min ago): skipped' }); res.skip[i] = true; continue; }
        if (bind) { prePos = pos; prePosZone = posZone; pos = bind.w; posZone = bind.z; hearthAt = i; lastH0 = lastH; lastH = tm; }
        else if (pos) res.warn.push({ i, k: 'no-bind', m: 'hearth before any bind point' });
        continue;
      }
      if ((s.t === 'accept' || s.t === 'turnin') && o.cls && /druid/i.test(o.cls) && Travel.TP_MG_Q.includes(s.q)) Travel.learnMG(known, o.fac);
      if (s.t === 'fp' && s.nd) {
        s._have = known.has(s.nd);
        known.add(s.nd);
      }
      if (!s.w) continue;
      const w = { map: s.w[0], x: s.w[1], y: s.w[2] };
      if (!pos) { pos = w; posZone = s.z; bind = { w, z: s.z }; this.pickup(w, known, o, res, i, s.z); continue; }
      if (hearthAt >= 0) {
        // the guide's hearth should not be slower than just travelling on
        const o2 = { known, fac: o.fac, lvl: lvl(s), cls: o.cls };
        const zn = z => zoneName && z ? zoneName(z) : null, wz = Object.assign({ zone: zn(s.z) }, w);
        const a = this.route(Object.assign({ zone: zn(posZone) }, pos), wz, o2), b = prePos && this.route(Object.assign({ zone: zn(prePosZone) }, prePos), wz, o2);
        if (a && b && a.secs > b.secs + 60) {
          // skip it: going on is faster (e.g. your hearth is still set somewhere else)
          res.warn.push({ i: hearthAt, k: 'hearth-slow', m: `hearth is slower (${Math.round(a.secs / 60)} min) than going on (${Math.round(b.secs / 60)} min): skipped` });
          res.skip[hearthAt] = true; pos = prePos; posZone = prePosZone; lastH = lastH0;
        }
        hearthAt = -1;
      }
      const far = pos.map !== w.map || Math.hypot(pos.x - w.x, pos.y - w.y) > 300 || this.walled(pos, w);   // a ridge between: a real trip round it
      if (far || (s.z && posZone && s.z !== posZone && Math.hypot(pos.x - w.x, pos.y - w.y) > 150)) {
        const dest = Object.assign({ zone: zoneName ? zoneName(s.z) : null }, w);
        const r = this.route(Object.assign({ zone: zoneName && posZone ? zoneName(posZone) : null }, pos), dest, { known, fac: o.fac, lvl: lvl(s), cls: o.cls });
        if (!r) res.warn.push({ i, k: 'no-route', m: 'no way found from the last step' });
        else {
          const ride = r.legs.some(l => l.k !== 'walk');
          if (ride || s.z !== posZone || this.walled(pos, w)) res.travel[i] = { secs: Math.round(r.secs), text: this.describe(r, pos, dest), legs: r.legs, from: pos, to: dest };
          res.total += r.secs; tm += r.secs;
          // flight masters you pass on the way
          for (const l of r.all) if (l.k === 'fly') { known.add(l.a); known.add(l.b); }
        }
      }
      pos = w; posZone = s.z || posZone;
      if (s.t === 'bind') bind = { w, z: s.z };
      this.pickup(w, known, o, res, i, s.z);
    }
    return res;
  };
  // capital city zone -> its flight master: in a capital, the guide makes you pick it up
  Travel.CAPITAL_FP = { 1637: 23, 1638: 22, 1497: 11, 1519: 2, 1537: 6 };
  // standing next to a flight master you don't have (or in its capital): learn it
  Travel.prototype.pickup = function (w, known, o, res, i, z) {
    const cap = Travel.CAPITAL_FP[z];
    if (cap && !known.has(cap) && facOk(this.taxi[cap].fac, o.fac)) { known.add(cap); res.fp[i] = cap; return; }
    for (const id in this.taxi) {
      const t = this.taxi[id];
      if (known.has(+id) || t.map !== w.map || !facOk(t.fac, o.fac) || !clsOk(t.cls, o.cls)) continue;
      if (Math.hypot(t.x - w.x, t.y - w.y) < 250) { known.add(+id); res.fp[i] = +id; }
    }
  };

  Travel.MESH = require('./meshwalk.js');
  if (typeof module !== 'undefined') module.exports = Travel; else root.RouteTravel = Travel;
})(this);
