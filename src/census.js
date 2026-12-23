// Level census (who is levelling where), kept fresh without rebuilding the site.
//
// Source: classicplus.io public JSON (no key; the data behind realmsforever.com's level chart). It updates once a day
// (around 17:00 UTC). The cron in wrangler.jsonc checks it every 3 hours; a page view also starts a check when the
// stored day is over a day behind (at most one try an hour), so it heals itself if cron runs fail.
//
// KV key `census`: {snapshot, fetched, horde[60], trend[days][60], trendDays[days], classes{Warrior: n, ...}}
//   horde = Horde characters on PvP realms per level (index = level - 1), trend = both factions per day (no faction split),
//   classes = Horde characters on PvP realms per class. alliance / aclasses = the same for the Alliance (16 Dec, board:
//   "Alliance census and enchant demand": an Alliance visitor's Mat timing, Sell spare mats, Profession leveling, Tailoring
//   finder and Enchants use these).
//   Same numbers as level-census/fetch.py in the WoW Forever project.
//
// The census pages (CENSUS_PAGES) carry the census from build time inside `const MKT_DATA = {"snapshot":...,"horde":[...],
// "trend":[...],"trendDays":[...],` (level-census/build.py writes these keys first, in this order). When the stored census is
// newer, the Worker swaps that part of the page for the fresh numbers as the page streams out. Nothing else on the page
// changes, and if the pattern is not found the page is served as it is.
// Enchants (/enchants/) instead gets `window.WF_CENSUS = {snapshot, horde, classes}` in its <head>; its page code applies it.

const API = 'https://classicplus.io/api/';
export const CENSUS_PAGES = ['/mat-timing/', '/sell-spare-mats/', '/profession-leveling/', '/tailoring-finder/', '/enchants/'];
const HEAD_PAGES = ['/enchants/'];
const RETRY_MS = 3600e3, STALE_MS = 26 * 3600e3;
const DAY = /^\d{4}-\d\d-\d\d$/;
const enc = new TextEncoder(), dec = new TextDecoder();

async function get(path) {
  const r = await fetch(API + path, { headers: { accept: 'application/json', 'user-agent': 'wow.junhots.com level census (a few checks a day)' } });
  if (!r.ok) throw new Error('classicplus.io ' + path + ': HTTP ' + r.status);
  return r.json();
}

const counts = a => Array.isArray(a) && a.length === 60 && a.every(x => Number.isInteger(x) && x >= 0);

// classicplus.io JSON -> our census, or throws if anything looks off (nothing bad is ever stored)
export function makeCensus(meta, lv) {
  const pvp = lv && lv.datasets && lv.datasets.pvp;
  if (!pvp || !DAY.test(lv.snapshotDate) || !Array.isArray(meta.combos) || !Array.isArray(meta.races)) throw new Error('census: unexpected shape');
  const horde = new Array(60).fill(0), alliance = new Array(60).fill(0), classes = {}, aclasses = {}, byClass = meta.datasets && meta.datasets.pvp && meta.datasets.pvp.counts;
  meta.combos.forEach((cb, i) => {
    const race = meta.races[cb.race], row = pvp.counts[i] || [], cls = meta.classes && meta.classes[cb.class];
    if (!race || (race.faction !== 'Horde' && race.faction !== 'Alliance')) return;
    const H = race.faction === 'Horde', lvA = H ? horde : alliance, clA = H ? classes : aclasses;
    for (let l = 0; l < 60; l++) lvA[l] += +row[l] || 0;
    if (cls && /^[A-Za-z ]{2,20}$/.test(cls.name) && Array.isArray(byClass)) clA[cls.name] = (clA[cls.name] || 0) + (Math.round(+byClass[i]) || 0);
  });
  const badCl = o => Object.keys(o).length < 5 || Object.values(o).some(n => !Number.isInteger(n) || n < 0);
  if (badCl(classes) || badCl(aclasses)) throw new Error('census: bad class counts');
  const days = pvp.trend.days, trend = pvp.trend.classLevels.map(cl => {
    const a = new Array(60).fill(0);
    for (const c of cl) for (let l = 0; l < 60; l++) a[l] += +c[l] || 0;
    return a;
  });
  if (!counts(horde) || horde.reduce((a, b) => a + b, 0) < 1000 || !counts(alliance) || alliance.reduce((a, b) => a + b, 0) < 1000) throw new Error('census: too few characters');
  if (!Array.isArray(days) || days.length !== trend.length || !days.every(d => DAY.test(d)) || !trend.every(counts)) throw new Error('census: bad trend');
  return { snapshot: lv.snapshotDate, fetched: new Date().toISOString(), horde, alliance, trend, trendDays: days, classes, aclasses };
}

// Who plays (/census/, 5 Dec, wowf.io idea #18): the whole census, both factions, every race and class, per level.
// KV key `census:full`: {snapshot, launch, classes:[[name, colour]], races:[[name, faction, fullName]], combos:[[race, class, isNew]],
//   lv:{all, pve, pvp}: per combo, characters per level (index = level - 1; the census counts level 10 and up),
//   share:{days, all, pve, pvp}: per class, its share in % per day}
// Race full names come from the game files (ChrRaces): the two Skyborne races are told apart by faction.
const SKYBORNE = { Alliance: 'High Order Skyborne', Horde: 'Windshaper Skyborne' };   // ChrRaces 95 and 96
export function makeFull(meta, lv) {
  const ds = ['all', 'pve', 'pvp'];
  if (!DAY.test(lv.snapshotDate) || !Array.isArray(meta.combos) || !ds.every(k => lv.datasets[k] && Array.isArray(lv.datasets[k].counts))) throw new Error('census full: unexpected shape');
  const classes = meta.classes.map(c => [String(c.name), /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#c8b89a']);
  const races = meta.races.map(r => [String(r.name), r.faction === 'Alliance' ? 'Alliance' : 'Horde', r.name === 'Skyborne' ? SKYBORNE[r.faction] || r.name : r.name]);
  const combos = meta.combos.map(c => [c.race, c.class, !!c.isNew]);
  if (!combos.every(c => races[c[0]] && classes[c[1]])) throw new Error('census full: bad combos');
  const lvl = {}, share = { days: [] };
  for (const k of ds) {
    lvl[k] = combos.map((_, i) => { const r = lv.datasets[k].counts[i] || []; return Array.from({ length: 60 }, (_, l) => Math.max(0, Math.round(+r[l] || 0))); });
    const t = meta.datasets && meta.datasets[k] && meta.datasets[k].trend;
    if (t && Array.isArray(t.days) && Array.isArray(t.classShare)) { share.days = t.days; share[k] = t.classShare.map(a => a.map(x => Math.round(+x * 1000) / 1000)); }
  }
  if (lvl.all.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0) < 1000) throw new Error('census full: too few characters');
  return { snapshot: lv.snapshotDate, launch: meta.launch && meta.launch.at || '', classes, races, combos, lv: lvl, share };
}

// Fetch from classicplus.io and store when it has a newer day. Returns the census now in KV.
export async function refreshCensus(env) {
  await env.WOW.put('census:try', String(Date.now()), { expirationTtl: 7200 });
  const old = await env.WOW.get('census', 'json');
  const lv = await get('census/levels');
  const full = await env.WOW.get('census:full', 'json');
  if (old && old.alliance && old.snapshot >= lv.snapshotDate && full && full.snapshot >= lv.snapshotDate) return old;
  const meta = await get('census');
  try { await env.WOW.put('census:full', JSON.stringify(makeFull(meta, lv))); } catch (e) { console.error(e); }   // never in the way of the pages' census
  if (old && old.alliance && old.snapshot >= lv.snapshotDate) return old;
  const c = makeCensus(meta, lv);
  await env.WOW.put('census', JSON.stringify(c));
  console.log('census', c.snapshot, c.horde.reduce((a, b) => a + b, 0));
  return c;
}

// The whole census for /census/ (null when none is stored yet; the page then uses its built-in copy)
export async function fullCensus(env, ctx) {
  await storedCensus(env, ctx).catch(() => null);   // starts a refresh when the day is old
  const t = await env.WOW.get('census:full', { type: 'text', cacheTtl: 300 });
  if (!t) {   // first day after this was added: fetch it now rather than at the next cron
    const tried = +(await env.WOW.get('census:try')) || 0;
    if (Date.now() - tried > 600e3) ctx.waitUntil(refreshCensus(env).catch(e => console.error(e)));
  }
  return t;
}

export async function storedCensus(env, ctx) {
  const c = await env.WOW.get('census', { type: 'json', cacheTtl: 300 });
  if (!c || !c.alliance || Date.now() - Date.parse(c.snapshot + 'T17:00:00Z') > STALE_MS) {
    const t = +(await env.WOW.get('census:try', { cacheTtl: 60 })) || 0;
    if (Date.now() - t > RETRY_MS) ctx.waitUntil(refreshCensus(env).catch(e => console.error(e)));
  }
  return c;
}

// ---- splice the stored census into a page
function find(buf, pat, from) {
  const n = buf.length - pat.length, p0 = pat[0];
  outer: for (let i = from; i <= n; i++) {
    if (buf[i] !== p0) continue;
    for (let k = 1; k < pat.length; k++) if (buf[i + k] !== pat[k]) continue outer;
    return i;
  }
  return -1;
}
const START = enc.encode('const MKT_DATA = {"snapshot":"'), END = enc.encode('"trendDays":[');
const OLD = /^const MKT_DATA = \{"snapshot":"(\d{4}-\d\d-\d\d)","horde":\[[\d,]*\],"trend":\[[\d,[\]]*\],"trendDays":\[[^\]]*\],$/;
const MAX_SCAN = 1 << 20;

// Returns the page body with the census swapped in (a stream), or null to serve it unchanged.
async function splice(body, c) {
  const reader = body.getReader(), parts = [];
  let buf = new Uint8Array(0), done = false;
  while (buf.length < MAX_SCAN) {
    const r = await reader.read();
    if (r.done) { done = true; break; }
    const nb = new Uint8Array(buf.length + r.value.length); nb.set(buf); nb.set(r.value, buf.length); buf = nb;
    const i = find(buf, START, 0); if (i < 0) continue;
    const e = find(buf, END, i); if (e < 0) continue;
    const j = buf.indexOf(0x5d, e + END.length); if (j < 0 || buf[j + 1] !== 0x2c) continue;   // "]," ends trendDays
    const m = OLD.exec(dec.decode(buf.subarray(i, j + 2)));
    if (!m || m[1] >= c.snapshot) break;   // not the expected shape, or the page is already as new
    const fresh = enc.encode('const MKT_DATA = ' + JSON.stringify(c.alliance ? { snapshot: c.snapshot, horde: c.horde, alliance: c.alliance, trend: c.trend, trendDays: c.trendDays } : { snapshot: c.snapshot, horde: c.horde, trend: c.trend, trendDays: c.trendDays }).slice(0, -1) + ',');
    parts.push(buf.subarray(0, i), fresh, buf.subarray(j + 2));
    return new ReadableStream({
      async pull(ctl) {
        if (parts.length) return ctl.enqueue(parts.shift());
        const r = await reader.read();
        if (r.done) ctl.close(); else ctl.enqueue(r.value);
      },
      cancel(why) { return reader.cancel(why); },
    });
  }
  // no swap: hand back what was read plus the rest
  return { unchanged: true, stream: new ReadableStream({
    start(ctl) { if (buf.length) ctl.enqueue(buf); if (done) ctl.close(); },
    async pull(ctl) { const r = await reader.read(); if (r.done) ctl.close(); else ctl.enqueue(r.value); },
    cancel(why) { return reader.cancel(why); },
  }) };
}

// A census page: the static file with today's census in it. The ETag includes the census day, so browsers
// revalidate cheaply and still get the new numbers the day they change.
export async function censusPage(request, env, ctx) {
  const c = await storedCensus(env, ctx).catch(() => null);
  if (!c || request.method !== 'GET') return env.ASSETS.fetch(request);
  const h = new Headers(request.headers); h.delete('if-none-match'); h.delete('if-modified-since');
  const res = await env.ASSETS.fetch(new Request(request, { headers: h }));
  if (res.status !== 200 || !/text\/html/.test(res.headers.get('content-type') || '')) return res;
  const tag = 'W/"' + (res.headers.get('etag') || '').replace(/^W\//, '').replace(/"/g, '') + '-c' + c.snapshot + '"';
  const out = new Headers(res.headers); out.set('etag', tag); out.delete('content-length'); out.delete('last-modified');
  if ((request.headers.get('if-none-match') || '').split(',').some(t => t.trim() === tag)) {
    await res.body.cancel();
    return new Response(null, { status: 304, headers: out });
  }
  if (HEAD_PAGES.includes(new URL(request.url).pathname)) {
    if (!c.classes) return new Response(res.body, { status: 200, headers: out });
    const js = '<script>window.WF_CENSUS=' + JSON.stringify({ snapshot: c.snapshot, horde: c.horde, classes: c.classes, alliance: c.alliance, aclasses: c.aclasses }) + '</script>';
    return new HTMLRewriter().on('head', { element(e) { e.append(js, { html: true }); } }).transform(new Response(res.body, { status: 200, headers: out }));
  }
  const b = await splice(res.body, c);
  return new Response(b.unchanged ? b.stream : b, { status: 200, headers: out });
}
