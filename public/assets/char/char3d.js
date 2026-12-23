/* WFChar3D: the Gear page's 3D character, drawn from Forever's own game files (export_site.py builds the data).
   var c = WFChar3D.mount(canvas, '/assets/char/');
   c.set({ race: 2, sex: 0, gear: [{ item: 8348 }, { item: 812, slot: 'main' }, ...] })   // wear these (slot 'off' for off-hand)
   A gear entry may carry look: <ItemAppearance id> (its transmog, drawn from looks.json, falling back to the item) or
   hide: true (a hidden slot).
   Body by race and sex, the game's idle animation, armor painted on the body, helm/shoulders/weapons/shield on their
   attachment points (weapons put away like the game's character panel). Drag to turn. No WebGL2 -> mount returns null.
   c.live({ rim: [r, g, b] })  Home only (22 Dec, Jun: "more alive"): the game's own idle moves every 12 to 20 seconds, the head
   follows the mouse, a click plays the next emote. c.play('wave') plays one now. b/<race>-<sex>.idle.bin and .emote.bin hold the
   moves (export_anims.py). With reduced motion only a click moves it. The Gear page doesn't call it and stays as it was. */
(function () {
  'use strict';
  function key(tr, t, n, out, def) {
    var i;
    if (!tr) { for (i = 0; i < n; i++) out[i] = def[i]; return out; }
    var ts = tr[0], vs = tr[1], k = ts.length - 1;
    if (k === 0 || t <= ts[0]) { for (i = 0; i < n; i++) out[i] = vs[i]; return out; }
    if (t >= ts[k]) { for (i = 0; i < n; i++) out[i] = vs[k * n + i]; return out; }
    var a = 0, b = k; while (b - a > 1) { var mid = (a + b) >> 1; if (ts[mid] <= t) a = mid; else b = mid; }
    var f = (t - ts[a]) / ((ts[b] - ts[a]) || 1), sg = 1;
    if (n === 4) { var d = 0; for (i = 0; i < 4; i++) d += vs[a * 4 + i] * vs[b * 4 + i]; if (d < 0) sg = -1; }
    for (i = 0; i < n; i++) out[i] = vs[a * n + i] * (1 - f) + sg * vs[b * n + i] * f;
    if (n === 4) { var l = Math.hypot(out[0], out[1], out[2], out[3]) || 1; for (i = 0; i < 4; i++) out[i] /= l; }
    return out;
  }
  var I3 = [0, 0, 0], I4 = [0, 0, 0, 1], S1 = [1, 1, 1], tq = [0, 0, 0, 0], tt = [0, 0, 0], ts3 = [0, 0, 0], L = new Array(12);
  var uq = [0, 0, 0, 0], ut = [0, 0, 0], us = [0, 0, 0];
  // every bone at time t (ms) -> G, 12 floats each (3x3 by columns, then translation). more = moves laid over the standing
  // pose, in order: [{ c: clip bones, t: ms, w: 0..1 }]; look = { b: head bone, yaw, pitch } turns the head
  function pose(bones, t, G, more, look) {
    for (var b = 0; b < bones.length; b++) {
      var B = bones[b], q = key(B.r, t, 4, tq, I4), tr = key(B.t, t, 3, tt, I3), sc = key(B.s, t, 3, ts3, S1);
      if (more) for (var m = 0; m < more.length; m++) {
        var K = more[m].c[b], mt = more[m].t, mw = more[m].w, j, dq = 0;
        key(K.r, mt, 4, uq, I4); key(K.t, mt, 3, ut, I3); key(K.s, mt, 3, us, S1);
        for (j = 0; j < 4; j++) dq += q[j] * uq[j];
        for (j = 0; j < 4; j++) q[j] = q[j] * (1 - mw) + (dq < 0 ? -mw : mw) * uq[j];
        dq = Math.hypot(q[0], q[1], q[2], q[3]) || 1; for (j = 0; j < 4; j++) q[j] /= dq;
        for (j = 0; j < 3; j++) { tr[j] += (ut[j] - tr[j]) * mw; sc[j] += (us[j] - sc[j]) * mw; }
      }
      var x = q[0], y = q[1], z = q[2], w = q[3], v = B.v, i, c;
      L[0] = (1 - 2 * (y * y + z * z)) * sc[0]; L[1] = 2 * (x * y + z * w) * sc[0]; L[2] = 2 * (x * z - y * w) * sc[0];
      L[3] = 2 * (x * y - z * w) * sc[1]; L[4] = (1 - 2 * (x * x + z * z)) * sc[1]; L[5] = 2 * (y * z + x * w) * sc[1];
      L[6] = 2 * (x * z + y * w) * sc[2]; L[7] = 2 * (y * z - x * w) * sc[2]; L[8] = (1 - 2 * (x * x + y * y)) * sc[2];
      for (i = 0; i < 3; i++) L[9 + i] = v[i] + tr[i] - (L[i] * v[0] + L[3 + i] * v[1] + L[6 + i] * v[2]);
      var o = b * 12, p = B.p;
      if (p < 0) for (i = 0; i < 12; i++) G[o + i] = L[i];
      else {
        var P = p * 12;
        for (c = 0; c < 4; c++) for (i = 0; i < 3; i++)
          G[o + c * 3 + i] = G[P + i] * L[c * 3] + G[P + 3 + i] * L[c * 3 + 1] + G[P + 6 + i] * L[c * 3 + 2] + (c === 3 ? G[P + 9 + i] : 0);
      }
      if (look && b === look.b && (look.yaw || look.pitch)) turn(G, o, v, look.yaw, look.pitch);
    }
  }
  // turn one posed bone (and so all that hangs on it) about its own joint: yaw left/right, then pitch up/down (the model faces +x, z up)
  function turn(G, o, v, yaw, pitch) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), i;
    var px = G[o] * v[0] + G[o + 3] * v[1] + G[o + 6] * v[2] + G[o + 9], py = G[o + 1] * v[0] + G[o + 4] * v[1] + G[o + 7] * v[2] + G[o + 10], pz = G[o + 2] * v[0] + G[o + 5] * v[1] + G[o + 8] * v[2] + G[o + 11];
    G[o + 9] -= px; G[o + 10] -= py; G[o + 11] -= pz;
    for (i = 0; i < 12; i += 3) {
      var x = G[o + i] * cp - G[o + i + 2] * sp, z = G[o + i] * sp + G[o + i + 2] * cp, y = G[o + i + 1];
      G[o + i] = x * cy - y * sy; G[o + i + 1] = x * sy + y * cy; G[o + i + 2] = z;
    }
    G[o + 9] += px; G[o + 10] += py; G[o + 11] += pz;
  }
  // a moves file (export_anims.py): per clip and bone T, R, S keys -> the same [times, values] tracks the body json has
  function moves(P, bones) {
    return { head: P.head, clips: P.clips.map(function (c, k) {
      var ab = P.part(k), dv = new Int16Array(ab.slice(0, ab.byteLength & ~1)), uv = new Uint16Array(dv.buffer), at = 0, out = [];
      function tr(n, d) {
        var cnt = uv[at++]; if (!cnt) return null;
        var ts = Array.from(uv.subarray(at, at + cnt)), vs = new Float32Array(cnt * n); at += cnt;
        for (var i = 0; i < cnt * n; i++) vs[i] = dv[at + i] / d; at += cnt * n;
        return [ts, vs];
      }
      for (var b = 0; b < bones.length; b++) out.push({ t: tr(3, 4096), r: tr(4, 32767), s: tr(3, 4096) });
      return { n: c.n, d: c.d, f: c.f || 1, bones: out };
    }) };
  }
  function skin(G, S) {
    var P0 = S.P0, N0 = S.N0, BI = S.BI, BW = S.BW, P = S.P, N = S.N;
    for (var v = 0, nv = P0.length / 3; v < nv; v++) {
      var px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0, x = P0[v * 3], y = P0[v * 3 + 1], z = P0[v * 3 + 2], a = N0[v * 3], b = N0[v * 3 + 1], c = N0[v * 3 + 2];
      for (var k = 0; k < 4; k++) {
        var w = BW[v * 4 + k]; if (!w) continue; w /= 255; var o = BI[v * 4 + k] * 12;
        px += w * (G[o] * x + G[o + 3] * y + G[o + 6] * z + G[o + 9]); py += w * (G[o + 1] * x + G[o + 4] * y + G[o + 7] * z + G[o + 10]); pz += w * (G[o + 2] * x + G[o + 5] * y + G[o + 8] * z + G[o + 11]);
        nx += w * (G[o] * a + G[o + 3] * b + G[o + 6] * c); ny += w * (G[o + 1] * a + G[o + 4] * b + G[o + 7] * c); nz += w * (G[o + 2] * a + G[o + 5] * b + G[o + 8] * c);
      }
      P[v * 3] = px; P[v * 3 + 1] = py; P[v * 3 + 2] = pz; N[v * 3] = nx; N[v * 3 + 1] = ny; N[v * 3 + 2] = nz;
    }
  }
  var VS = '#version 300 es\nin vec3 p; in vec3 n; in vec2 uv; uniform mat4 mvp; uniform mat3 nm; uniform mat4 bm; out vec3 vn; out vec2 vuv;\n' +
    'void main(){ vec4 w = bm * vec4(p, 1.0); vec3 m = mat3(bm) * n; gl_Position = mvp * vec4(w.y, w.z, w.x, 1.0); vn = nm * vec3(m.y, m.z, m.x); vuv = uv; }';
  var FS = '#version 300 es\nprecision mediump float; in vec3 vn; in vec2 vuv; uniform sampler2D tex; uniform float cut; uniform float add; uniform vec3 rim; uniform float rx; out vec4 o;\n' +
    'void main(){ vec4 c = texture(tex, vuv); if (c.a < cut) discard; if (add > 0.5) { o = c; return; } vec3 N = normalize(vn);\n' +
    ' float d = max(dot(N, normalize(vec3(0.35, 0.55, 0.75))), 0.0); float r = max(dot(N, normalize(vec3(rx, 0.2, -0.5))), 0.0);\n' +
    ' vec3 l = vec3(0.42) + vec3(0.78) * d + rim * r; o = vec4(c.rgb * l, cut > 0.0 ? 1.0 : c.a); }';
  var ID4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  // armor is painted in this order (later covers earlier): shirt, legs, boots, chest, robe, wrists, gloves, belt, tabard
  var PAINT = [4, 7, 8, 5, 20, 9, 10, 6, 19];
  // weapons put away: SheatheType -> [main hand, off hand] attachment point
  var SHEATH = { 1: [26, 27], 2: [30, 31], 3: [32, 33], 4: [28, 28], 7: [32, 33] };
  function sh(gl, t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(x); return x; }
  function persp(f, a, n, fa) { var t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]; }
  function mul(a, b) { var o = new Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  var cache = {};
  function get(url, kind) { return cache[url] || (cache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(url); return kind === 'json' ? r.json() : r.arrayBuffer(); })); }
  // packed mesh (export_site.py mesh()): int16 positions in box q, int8 normals, int16 uv / 4096, u16 indices; returns the end offset too
  function mesh(buf, off, nv, ni, q) {
    var al = function (x) { return (x + 3) & ~3; }, ps = new Int16Array(buf, off, nv * 3), o2 = off + al(nv * 6), ns = new Int8Array(buf, o2, nv * 3), o3 = o2 + al(nv * 3);
    var us = new Int16Array(buf, o3, nv * 2), o4 = o3 + nv * 4, I = new Uint16Array(buf, o4, ni), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), T = new Float32Array(nv * 2);
    for (var i = 0; i < nv * 3; i++) { var k = i % 3; P[i] = q[k] + (ps[i] + 32768) * q[3 + k]; N[i] = ns[i] / 127; }
    for (i = 0; i < nv * 2; i++) T[i] = us[i] / 4096;
    return { P: P, N: N, T: T, I: I, end: o4 + al(ni * 2) };
  }
  // m/ packs: u32 json length, json, then binary parts at meta.b[i] = [offset, length] after the json
  function unpack(buf) {
    var n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = 4 + n;
    meta.part = function (i) { var s = meta.b[i]; return buf.slice(at + s[0], at + s[0] + s[1]); };
    return meta;
  }
  function pack(url) { return cache['p' + url] || (cache['p' + url] = get(url).then(unpack)); }
  function bitmap(ab) { return createImageBitmap(new Blob([ab], { type: 'image/webp' })); }
  function image(url) { return cache['i' + url] || (cache['i' + url] = fetch(url).then(function (r) { return r.blob(); }).then(function (b) { return createImageBitmap(b); })); }

  function mount(cv, base) {
    var gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false });
    if (!gl) return null;
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl, gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    var U = {}; ['mvp', 'nm', 'bm', 'tex', 'cut', 'add', 'rim', 'rx'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    var loc = { p: gl.getAttribLocation(pr, 'p'), n: gl.getAttribLocation(pr, 'n'), uv: gl.getAttribLocation(pr, 'uv') };
    var st = { yaw: 0.25, dead: false, t0: performance.now(), want: null, busy: false, dirty: true },
      body = null, look = null, gtex = new Map(), idx = null, lidx = null, comp = document.createElement('canvas');
    function texture(src) {
      var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t;
    }
    function vao(P, N, T, I, dyn) {
      var M = { vao: gl.createVertexArray(), buf: {} }; gl.bindVertexArray(M.vao);
      [[P, 'p', 3], [N, 'n', 3], [T, 'uv', 2]].forEach(function (a) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a[0], dyn && a[1] !== 'uv' ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.enableVertexAttribArray(loc[a[1]]); gl.vertexAttribPointer(loc[a[1]], a[2], gl.FLOAT, false, 0, 0); M.buf[a[1]] = b; });
      var ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
      gl.bindVertexArray(null); M.it = I instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT; M.isz = I instanceof Uint16Array ? 2 : 4; return M;
    }
    function loadBody(rs) {
      var url = base + 'b/' + rs;
      return Promise.all([get(url + '.json', 'json'), get(url + '.bin')]).then(function (res) {
        var meta = res[0], buf = res[1], nv = meta.nv;
        var ms = mesh(buf, 0, nv, meta.ni, meta.q), P = ms.P, N = ms.N, T = ms.T, I = ms.I;
        var bw = new Uint8Array(buf, ms.end, nv * 8), S = { BI: new Uint8Array(nv * 4), BW: new Uint8Array(nv * 4), P0: P, N0: N, P: new Float32Array(nv * 3), N: new Float32Array(nv * 3), G: new Float32Array(meta.bones.length * 12) };
        for (var v = 0; v < nv; v++) for (var k = 0; k < 4; k++) { S.BI[v * 4 + k] = bw[v * 8 + k]; S.BW[v * 4 + k] = bw[v * 8 + 4 + k]; }
        var B = { rs: rs, meta: meta, S: S, M: vao(P, N, T, I, true), tex: {}, img: {}, idx: I };
        B.ids = new Set(meta.draws.map(function (d) { return d.geoset; }));
        return Promise.all(Object.keys(meta.tex).map(function (k) {
          return meta.tex[k] ? image(base + meta.tex[k]).then(function (im) { B.img[k] = im; B.tex[k] = texture(im); }) : null;
        })).then(function () { return B; });
      });
    }
    // transmog looks the Gear page never needed sit in lp/<n>.bin packs (dm.p, pack_looks.py); every other file is loose
    function part(dm, key) {
      if (dm.p == null) return Promise.resolve(null);
      return pack(base + 'lp/' + dm.p + '.bin').then(function (pk) { return pk.f[key] === undefined ? null : pk.part(pk.f[key]); }, function () { return null; });
    }
    function packTex(dm, fid) { return part(dm, 't' + fid).then(function (ab) { return ab ? bitmap(ab) : image(base + 't/' + fid + '.webp'); }); }
    function loadModel(fid, dm) {
      return cache['m' + fid] || (cache['m' + fid] = part(dm || {}, 'm' + fid).then(function (ab) { return ab ? unpack(ab) : pack(base + 'm/' + fid + '.bin'); }).then(function (meta) {
        var ms = mesh(meta.part(0), 0, meta.nv, meta.ni, meta.q), M = vao(ms.P, ms.N, ms.T, ms.I, false);
        M.draws = meta.draws; M.fixed = {};
        var used = new Set(); meta.draws.forEach(function (d) { for (var i = d.start; i < d.start + d.count; i++) used.add(ms.I[i]); });
        M.rim = []; rim(ms.P, Array.from(used)).forEach(function (v) { M.rim.push(ms.P[v * 3], ms.P[v * 3 + 1], ms.P[v * 3 + 2]); });   // its outermost points, so the camera can fit big shoulders, horns and weapons
        return Promise.all(meta.draws.map(function (d) {
          if (d.tex === 'i' || M.fixed[d.tex]) return null;
          M.fixed[d.tex] = true;
          // part 0 is the mesh; d.tex counts the model's own pictures from 0 (export_site.py), so picture k is part k + 1.
          // (22 Dec: read as part k, Soul Harvester and 69 other weapons with their own picture never showed.)
          return bitmap(meta.part(d.tex + 1)).then(function (im) { M.fixed[d.tex] = texture(im); });
        })).then(function () { return M; });
      }));
    }
    function itemTex(fid, dm) { if (!gtex.has(fid)) gtex.set(fid, packTex(dm || {}, fid).then(texture, function () { return null; })); return gtex.get(fid); }
    // what the character wears -> geosets on, painted body texture, cloak texture, models on attachment points
    function dress(B, want) {
      var sx = want.sex, rs = B.rs;
      var gear = want.gear || [], tm = gear.some(function (g) { return g.look; });
      return Promise.all([idx || (idx = get(base + 'items.json', 'json')),
        tm ? (lidx || (lidx = get(base + 'looks.json', 'json').catch(function () { return {}; }))) : {}]).then(function (r) {
        var index = r[0], looks = r[1];
        function wear(g, e) {
          if (e === undefined || e === null) return Promise.resolve(null);
          var did = Array.isArray(e) ? e[0] : e, sheath = Array.isArray(e) ? e[1] : 0;
          return get(base + 'd/' + (did % 64) + '.json', 'json').then(function (sh) { var dm = sh[did]; return dm ? { g: g, dm: dm, sheath: sheath } : null; }, function () { return null; });
        }
        // a transmog look (ItemAppearance id from jj Snapshot 1.19) first, then the worn item; a hidden slot shows nothing
        return Promise.all(gear.map(function (g) {
          if (g.hide) return null;
          return wear(g, g.look ? looks[g.look] : undefined).then(function (w) { return w || wear(g, g.item ? index[g.item] : undefined); });
        }));
      }).then(function (worn) {
        worn = worn.filter(Boolean).sort(function (a, b) { return PAINT.indexOf(a.dm.inv) - PAINT.indexOf(b.dm.inv); });
        var meta = B.meta, on = new Set(meta.on), hide = new Set(), cape = null, jobs = [], parts = [];
        function group(g) { on.forEach(function (id) { if (Math.floor(id / 100) === g && (g || id)) on.delete(id); }); }
        worn.forEach(function (w) {
          var dm = w.dm, geo = dm.geo || {};
          Object.keys(geo).forEach(function (g) {
            g = +g; var want = g * 100 + geo[g]; group(g);
            if (B.ids.has(want)) on.add(want); else if (g === 15 && B.ids.has(1502)) on.add(1502);
          });
          if (dm.hide && dm.hide[rs]) dm.hide[rs].forEach(function (g) { hide.add(g); });
          if (dm.cape && (dm.cape[sx] || dm.cape[0])) cape = itemTex(dm.cape[sx] || dm.cape[0], dm);
          (dm.m || []).forEach(function (m, k) {
            var fid = typeof m.f === 'object' ? m.f[rs] : m.f, at = null;
            if (!fid) return;
            if (dm.inv === 1) at = 11;
            else if (dm.inv === 3) at = k ? 5 : 6;
            else if (SHEATH[w.sheath]) at = SHEATH[w.sheath][w.g.slot === 'off' || dm.inv === 22 || dm.inv === 23 || (dm.inv === 15 || dm.inv === 26) ? 1 : 0];
            if (at === null || !meta.att[at]) return;
            var ti = m.t[sx] || m.t[0];
            jobs.push(Promise.all([loadModel(fid, dm), ti ? itemTex(ti, dm) : null]).then(function (r) { parts.push({ M: r[0], tex: r[1], at: at }); }, function () { }));
          });
        });
        hide.forEach(function (g) { group(g); });
        if (cape === null) group(15);
        // body texture: the bare skin, then each armor piece's section pictures (game order)
        var bi = B.img.t1, secs = meta.secs, paint = [];
        worn.forEach(function (w) { (w.dm.sec || []).forEach(function (s) { var f = s[1 + sx] || s[2 - sx]; if (secs[s[0]] && f) paint.push([s[0], packTex(w.dm, f).catch(function () { return null; })]); }); });
        return Promise.all([Promise.all(paint.map(function (p) { return p[1]; })), cape, Promise.all(jobs)]).then(function (r) {
          var t1 = null;
          if (bi) {
            comp.width = bi.width; comp.height = bi.height; var x = comp.getContext('2d'); x.clearRect(0, 0, comp.width, comp.height); x.drawImage(bi, 0, 0);
            r[0].forEach(function (im, i) { var s = secs[paint[i][0]]; if (im) x.drawImage(im, s[0], s[1], s[2], s[3]); });
            t1 = texture(comp);
          }
          return { on: on, t1: t1, t2: r[1], parts: parts };
        });
      });
    }
    function sameWant(a, b) { return a && b && JSON.stringify(a) === JSON.stringify(b); }
    function pump() {
      if (st.busy || !st.want || sameWant(st.want, st.have)) return;
      var want = st.want; st.busy = true;
      var rs = want.race + '-' + want.sex;
      (body && body.rs === rs ? Promise.resolve(body) : loadBody(rs)).then(function (B) {
        return dress(B, want).then(function (lk) {
          if (look && look.t1 && look.t1 !== lk.t1) gl.deleteTexture(look.t1);
          body = B; look = lk; st.have = want;
        });
      }).catch(function (e) { if (window.console) console.warn('3D character:', e); st.have = want; })
        .then(function () { st.busy = false; if (cv.onready) cv.onready(); pump(); });
    }
    var drag = null, moved = 0;
    cv.addEventListener('pointerdown', function (e) { drag = e.clientX; moved = 0; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function (e) { if (drag !== null) { moved += Math.abs(e.clientX - drag); st.yaw += (e.clientX - drag) * 0.012; drag = e.clientX; } });
    cv.addEventListener('pointerup', function () { if (drag !== null && moved < 6 && LV) emote(); drag = null; });
    // ---- the living character (c.live, Home) ----
    var LV = null, calm = matchMedia('(prefers-reduced-motion: reduce)');
    function files(kind) {   // the body's idle or emote moves; loaded once, the emotes only when first wanted
      var B = body, k = 'mv' + kind; if (!B) return Promise.reject(new Error('no body'));
      return B[k] || (B[k] = pack(base + 'b/' + B.rs + '.' + kind + '.bin').then(function (P) { return moves(P, B.meta.bones); }));
    }
    // clips played one after another (the dance has parts), each blending into the next
    function start(list) { LV.now = { list: list, i: 0, t: performance.now(), rs: body.rs, fit: reach(list) }; }
    // how far these moves reach: the camera steps back for a jump or wide arms, so nothing leaves the picture; read in frame()
    function reach(list) {
      var k = list.map(function (c) { return c.n + c.d; }).join(), F = (look.moves = look.moves || {})[k], T = new Float32Array(body.S.G.length); if (F) return F;
      F = look.moves[k] = [];
      list.forEach(function (c) { for (var n = 0, N = Math.min(120, Math.ceil(c.d / 45)); n < N; n++) { pose(body.meta.bones, 0, T, [{ c: c.bones, t: c.d * (n + 0.5) / N, w: 1 }]); spots(T, F); } });
      F.look = look; return F;
    }
    function play(name) {
      if (!LV || !body) return Promise.resolve(false);
      return files('emote').then(function (mv) {
        var l = mv.clips.filter(function (c) { return c.n === name; }); if (!l.length) return false;
        start(l); if (name === 'wave') LV.next = 1;   // hello was said: the first click is the next one
        return true;
      }).catch(function () { return false; });
    }
    function emote() {
      if ((LV.now && LV.now.emote && performance.now() - LV.now.t < 600)) return;
      files('emote').then(function (mv) {
        var names = ['wave', 'cheer', 'flex', 'laugh', 'roar', 'salute', 'dance'].filter(function (n) { return mv.clips.some(function (c) { return c.n === n; }); });
        play(names[LV.next++ % names.length]).then(function (ok) { if (ok) { LV.now.emote = true; if (cv.onemote) cv.onemote(); } });
      }).catch(function () {});
    }
    function live(opt) {
      if (opt && opt.rim) st.rim = opt.rim;
      if (opt && opt.head) st.head = opt.head;
      if (LV) return;
      LV = { now: null, next: 0, idle: performance.now() + 9000, mx: null, my: 0, seen: 0, yaw: 0, pitch: 0, last: 0 };
      if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', function (e) { LV.mx = e.clientX; LV.my = e.clientY; LV.seen = performance.now(); }, { passive: true });
    }
    var ease = function (x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    // what lies over the standing pose right now -> [layers, head turn]
    function acts(now) {
      if (!LV || (calm.matches && !LV.now)) return [null, null];
      var N = LV.now, layers = null, busy = 0;
      if (N && N.rs !== body.rs) N = LV.now = null;
      if (N) {
        var c = N.list[N.i], t = now - N.t;
        while (N && t >= c.d) {
          if (N.i + 1 < N.list.length) { N.prev = c; N.i++; N.t += c.d; t -= c.d; c = N.list[N.i]; }
          else { N = LV.now = null; st.dirty = true; LV.idle = now + 12000 + Math.random() * 8000; }
        }
        if (N) {
          var first = !N.i, last = N.i === N.list.length - 1, w = Math.min(first ? ease(t / 260) : 1, last ? ease((c.d - t) / 320) : 1);
          layers = []; busy = w;
          if (N.prev && t < 180) layers.push({ c: N.prev.bones, t: N.prev.d, w: 1 }, { c: c.bones, t: t, w: ease(t / 180) });
          else layers.push({ c: c.bones, t: t, w: w });
        }
      } else if (now > LV.idle) {
        LV.idle = now + 12000 + Math.random() * 8000;
        files('idle').then(function (mv) {
          if (LV.now || !mv.clips.length) return;
          var l = mv.clips.length > 1 ? mv.clips.filter(function (x) { return x !== LV.was; }) : mv.clips;   // never the same twice in a row
          var sum = 0, r, i; l.forEach(function (x) { sum += x.f; }); r = Math.random() * sum;
          for (i = 0; i < l.length - 1 && (r -= l[i].f) > 0; i++);
          LV.was = l[i]; start([l[i]]);
        }).catch(function () {});
      }
      // the head follows the mouse a little, then looks ahead again after 4 quiet seconds; never during a move
      var dt = Math.min(100, now - (LV.last || now)) / 1000, ty = 0, tp = 0; LV.last = now;
      var hb = body.mvidleHead; if (hb === undefined) { hb = body.mvidleHead = -1; files('idle').then(function (B) { return function (mv) { B.mvidleHead = mv.head; }; }(body)).catch(function () {}); }
      if (LV.mx !== null && now - LV.seen < 4000 && drag === null && !calm.matches) {
        var r = cv.getBoundingClientRect(), hx = r.left + r.width / 2, hy = r.top + r.height * 0.3;
        var yaw = Math.atan((LV.mx - hx) / 420) - Math.atan2(Math.sin(st.yaw), Math.cos(st.yaw));
        ty = Math.abs(yaw) > 1.9 ? 0 : Math.max(-0.6, Math.min(0.6, yaw)); tp = Math.max(-0.22, Math.min(0.22, (hy - LV.my) / 1400));
      }
      var k = 1 - Math.exp(-dt * 3.5); LV.yaw += (ty * (1 - busy) - LV.yaw) * k; LV.pitch += (tp * (1 - busy) - LV.pitch) * k;
      return [layers, hb >= 0 ? { b: hb, yaw: LV.yaw, pitch: LV.pitch } : null];
    }
    cv.addEventListener('pointercancel', function () { drag = null; });
    function draw(M, draws, texOf, pass) {
      gl.bindVertexArray(M.vao);
      draws.forEach(function (d) {
        var t = texOf(d), bl = d.blend >= 2;
        if (!t || bl !== pass) return;
        gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1f(U.cut, d.blend === 1 ? 0.5 : 0.0); gl.uniform1f(U.add, d.blend >= 3 ? 1 : 0);
        if (bl) gl.blendFunc(gl.SRC_ALPHA, d.blend >= 3 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
        gl.drawElements(gl.TRIANGLES, d.count, M.it, d.start * M.isz);
      });
    }
    // ---- the view: nothing that is drawn may leave the picture (23 Dec, Jun: "the model kinda cuts off", a male orc's scythe) ----
    // the outermost points of a cloud (indices v of P) in 26 directions
    var DIRS = []; [-1, 0, 1].forEach(function (x) { [-1, 0, 1].forEach(function (y) { [-1, 0, 1].forEach(function (z) { if (x || y || z) { var l = Math.hypot(x, y, z); DIRS.push([x / l, y / l, z / l]); } }); }); });
    function rim(P, v) {
      var got = {};
      DIRS.forEach(function (d) { var at = -1, m = -1e9; for (var i = 0; i < v.length; i++) { var o = v[i] * 3, q = P[o] * d[0] + P[o + 1] * d[1] + P[o + 2] * d[2]; if (q > m) { m = q; at = v[i]; } } if (at >= 0) got[at] = 1; });
      return Object.keys(got).map(Number);
    }
    // the outermost skin points of each joint, for the parts this look shows
    function skinRim() {
      var S = body.S, by = {}, seen = new Uint8Array(body.meta.nv), out = [];
      body.meta.draws.forEach(function (d) {
        if (!look.on.has(d.geoset)) return;
        for (var i = d.start; i < d.start + d.count; i++) { var v = body.idx[i]; if (seen[v]) continue; seen[v] = 1; var b = 0; for (var k = 1; k < 4; k++) if (S.BW[v * 4 + k] > S.BW[v * 4 + b]) b = k; b = S.BI[v * 4 + b]; (by[b] = by[b] || []).push(v); }
      });
      Object.keys(by).forEach(function (b) { out = out.concat(rim(S.P0, by[b])); });
      return out;
    }
    // where they and everything worn are in pose G -> F gets x (to the front), y (to the side), z (up) per point
    function spots(G, F) {
      var S = body.S, V = look.rim || (look.rim = skinRim());
      V.forEach(function (v) {
        var x = 0, y = 0, z = 0, a = S.P0[v * 3], b = S.P0[v * 3 + 1], c = S.P0[v * 3 + 2];
        for (var k = 0; k < 4; k++) { var w = S.BW[v * 4 + k] / 255; if (!w) continue; var o = S.BI[v * 4 + k] * 12; x += w * (G[o] * a + G[o + 3] * b + G[o + 6] * c + G[o + 9]); y += w * (G[o + 1] * a + G[o + 4] * b + G[o + 7] * c + G[o + 10]); z += w * (G[o + 2] * a + G[o + 5] * b + G[o + 8] * c + G[o + 11]); }
        F.push(x, y, z);
      });
      look.parts.forEach(function (p) {
        var m = partM(p, G), q = p.M.rim;
        for (var i = 0; i < q.length; i += 3) F.push(m[0] * q[i] + m[4] * q[i + 1] + m[8] * q[i + 2] + m[12], m[1] * q[i] + m[5] * q[i + 1] + m[9] * q[i + 2] + m[13], m[2] * q[i] + m[6] * q[i + 1] + m[10] * q[i + 2] + m[14]);
      });
    }
    // how far back the camera must be so every point stays inside: feet (height z0) at K of the half height, tz = tan(half
    // angle), qx = the same for the half width, mt = how high of the half height; yaw undefined = however the character is turned
    function back(F, z0, K, tz, qx, mt, yaw) {
      var d = 0, low = 0, mb = 0.985, sx = Math.sqrt(1 + 1 / (qx * qx)), any = yaw === undefined, c = any ? 0 : Math.cos(yaw), s = any ? 0 : Math.sin(yaw);
      for (var i = 0; i < F.length; i += 3) {
        var x = F[i], y = F[i + 1], r = any ? Math.sqrt(x * x + y * y) : c * x - s * y;   // (how much nearer the camera it comes)
        d = Math.max(d, any ? r * sx : Math.abs(c * y + s * x) / qx + r, (F[i + 2] - z0 + mt * r * tz) / ((mt - K) * tz)); low = Math.max(low, (z0 - F[i + 2] + mb * r * tz) / ((mb + K) * tz));
      }
      return [Math.max(d, low), low > d];
    }
    // the nearest such view -> [distance, K]. A very long weapon can reach below the feet: then the feet stand a little higher
    function view(F, z0, K, tz, qx, mt, least, yaw) {
      var b = back(F, z0, K, tz, qx, mt, yaw), best = [Math.max(least, b[0]), K];
      for (var k = K + 0.03; b[1] && best[0] > least && k < -0.3; k += 0.03) { b = back(F, z0, k, tz, qx, mt, yaw); if (b[0] < best[0] * 0.985) best = [Math.max(least, b[0]), k]; }
      return best;
    }
    // the same for a move, for the way the character faces now and a little to both sides (it can be turned meanwhile)
    function viewMove(F, z0, K, tz, qx, least) {
      var N = 24, at = Math.floor((st.yaw / (2 * Math.PI) - Math.floor(st.yaw / (2 * Math.PI))) * N), k = [K, qx, least].join(), v = [least, K];
      if (F.k !== k) { F.k = k; F.v = []; }
      for (var i = at - 1; i <= at + 2; i++) { var n = (i + N) % N, w = F.v[n] || (F.v[n] = view(F, z0, K, tz, qx, 0.92, least, n / N * 2 * Math.PI)); v = [Math.max(v[0], w[0]), Math.max(v[1], w[1])]; }
      return v;
    }
    // a worn model's matrix: its attachment point on the posed body
    function partM(p, G) {
      var A = body.meta.att[p.at], o = A[0] * 12, m = ID4.slice();
      for (var i = 0; i < 3; i++) { m[i] = G[o + i]; m[4 + i] = G[o + 3 + i]; m[8 + i] = G[o + 6 + i]; m[12 + i] = G[o + i] * A[1] + G[o + 3 + i] * A[2] + G[o + 6 + i] * A[3] + G[o + 9 + i]; }
      return m;
    }
    function frame(now) {
      if (st.dead) return;
      requestAnimationFrame(frame);
      var w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h || !body || !look || st.off) return;
      var still = calm.matches && !(LV && LV.now);   // (a clicked emote still plays)
      var dpr = Math.min(2, devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      var meta = body.meta, S = body.S, G = S.G;
      if (!still || st.dirty) {
        var ac = body.pbox ? acts(now) : [null, null];   // (the first frame is the plain pose: the camera is measured on it)
        pose(meta.bones, still ? 0 : (st.at !== undefined ? st.at : (now - st.t0) % meta.anim), G, ac[0], ac[1]); skin(G, S); st.dirty = false;
        gl.bindBuffer(gl.ARRAY_BUFFER, body.M.buf.p); gl.bufferSubData(gl.ARRAY_BUFFER, 0, S.P); gl.bindBuffer(gl.ARRAY_BUFFER, body.M.buf.n); gl.bufferSubData(gl.ARRAY_BUFFER, 0, S.N);
      }
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // camera: whole body in view, a little room above the head (helms) and under the feet
      if (!body.pbox) {   // the box of the standing pose (the stored box is the arms-out bind pose)
        var bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], on0 = new Set(meta.on);
        meta.draws.forEach(function (d) { if (!on0.has(d.geoset)) return; for (var i = d.start; i < d.start + d.count; i++) { var v = body.idx[i] * 3; for (var k = 0; k < 3; k++) { bb[k] = Math.min(bb[k], S.P[v + k]); bb[3 + k] = Math.max(bb[3 + k], S.P[v + k]); } } });
        body.pbox = bb;
      }
      // the view fits the body with a little room above the head and under the feet, then steps back until everything worn is in
      // it too, at any turn (21 Dec: horns were cut off; 23 Dec: a long weapon's tip)
      if (!look.fit) { var F0 = [], T0 = new Float32Array(G.length); for (var n0 = 0; n0 < 8; n0++) { pose(meta.bones, meta.anim * n0 / 8, T0); spots(T0, F0); } look.fit = F0; }
      var b = body.pbox, H = b[5] - b[2], bot = b[2] - H * 0.10, top = b[5] + H * (st.head ? st.head() : 0.16);
      var fov = 0.5, tz = Math.tan(fov / 2), a = w / h, dist = (top - bot) / 2 / tz * 1.02, cz = (top + bot) / 2, K = (b[2] - cz) / (dist * tz);
      // (Home: standing, it keeps to its own column; a move may use the wider canvas)
      var qx = tz * a * 0.97, qs = LV ? Math.min(qx, tz * a * cv.parentNode.clientWidth / w) : qx;
      if (look.vk !== qs + ',' + K) { look.vk = qs + ',' + K; look.view = view(look.fit, b[2], K, tz, qs, 0.95, dist); }
      dist = look.view[0]; K = look.view[1];
      if (LV) {
        if (LV.now && LV.now.fit.look !== look) LV.now.fit = reach(LV.now.list);
        var to = LV.now ? viewMove(LV.now.fit, b[2], K, tz, qx * 0.97, dist) : [dist, K], zd = to[0] / dist, zo = LV.zoom || 1;
        var zk = calm.matches ? 1 : 1 - Math.exp(-Math.min(100, now - (LV.zt || now)) / (zd > zo ? 70 : 140)); LV.zt = now;   // (back quickly, near again slowly)
        LV.zoom = zo + (zd - zo) * zk; dist *= LV.zoom;
        LV.lift = (LV.lift || 0) + (to[1] - K - (LV.lift || 0)) * zk; K += LV.lift;
        if (LV.now) { var F1 = []; spots(G, F1); dist = Math.max(dist, back(F1, b[2], K, tz, qx, 0.97, st.yaw)[0]); }   // (a quick flip never outruns the camera)
      }
      cz = b[2] - K * dist * tz;
      // where the feet and the body's middle land on screen, for the page's ground shadow and glow (site.css --fy, --by)
      var tf = tz, fy = Math.round((0.5 - (b[2] - cz) / (dist * tf) / 2) * 1000) / 10, by = Math.round((0.5 - ((b[2] + b[5]) / 2 - cz) / (dist * tf) / 2) * 1000) / 10;
      if (fy !== st.fy || by !== st.by) { st.fy = fy; st.by = by; cv.style.setProperty('--fy', fy + '%'); cv.style.setProperty('--by', by + '%'); }
      var c = Math.cos(st.yaw), s = Math.sin(st.yaw);
      gl.useProgram(pr); gl.enable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U.tex, 0); gl.uniform3fv(U.rim, st.rim || [0.25, 0.27, 0.35]); gl.uniform1f(U.rx, st.rim ? 0.75 : -0.6);   // Home: lit by the scene's own light, at the right
      gl.uniformMatrix4fv(U.mvp, false, mul(persp(fov, a, 0.1, 100), [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, -cz, -dist, 1]));
      gl.uniformMatrix3fv(U.nm, false, [c, 0, -s, 0, 1, 0, s, 0, c]);
      var on = look.on, bt = function (d) { if (!on.has(d.geoset)) return null; return d.tex === 't1' ? (look.t1 || body.tex.t1) : d.tex === 't2' ? look.t2 : body.tex[d.tex]; };
      [false, true].forEach(function (pass) {
        if (pass) { gl.enable(gl.BLEND); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); }
        gl.uniformMatrix4fv(U.bm, false, ID4); draw(body.M, meta.draws, bt, pass);
        look.parts.forEach(function (p) {
          gl.uniformMatrix4fv(U.bm, false, partM(p, G));
          draw(p.M, p.M.draws, function (d) { return d.tex === 'i' ? p.tex : p.M.fixed[d.tex]; }, pass);
        });
      });
      gl.depthMask(true);
    }
    // nothing to draw while the panel is scrolled out of view (saves battery)
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { st.off = !es[es.length - 1].isIntersecting; }).observe(cv);
    requestAnimationFrame(frame);
    return {
      set: function (want) { st.want = JSON.parse(JSON.stringify(want)); st.dirty = true; pump(); },
      setYaw: function (y) { st.yaw = y; }, setTime: function (ms) { st.at = ms; st.dirty = true; },
      ready: function () { return !!(look && !st.busy); }, live: live, play: play,
      destroy: function () { st.dead = true; }
    };
  }
  window.WFChar3D = { mount: mount };
})();
