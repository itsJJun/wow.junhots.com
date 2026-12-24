// junhots-wow Worker. Pages are static files in public/ (served by Cloudflare before this code runs).
// This code handles /api/*, the census pages, quest/item/recipe pages, /assets/char/* (see run_worker_first in
// wrangler.jsonc) and the crons; AI crawlers get a 403 on those (src/aibots.js). Never route every page through it
// (Workers Free: 100k requests a day; 16 Dec outage).
//
// Storage: one KV namespace, binding WOW (this Worker's own; never the junhots.com one).
//   ah:latest            the newest Auctionator.lua uploaded on /admin/ (raw bytes), metadata {at, size, name}
//   ah:day:YYYY-MM-DD    one upload per day, kept 120 days (price history for later)
//   sfx:latest           auction prices per random suffix ("Darkmist Wizard Hat of Shadow Wrath"), JSON
//                        {at, full, items: {name: {p, n, t}}}, merged from the Gear Snapshot files uploaded on /admin/
//   fb:<time>-<id>       one feedback report (JSON), kept 180 days; /api/fb/new counts the ones after a time
//   rl:<kind>:<hour>:<ip hash>  rate-limit counters (expire by themselves)
//   census, census:try   the daily level census from classicplus.io (src/census.js)
//   bliz:p:<region>      hourly prices for every auction house in the region (us, eu) from Blizzard's Battle.net API,
//   bliz:h:<region>      and 14 days of history: bundles posted by the GitHub job scripts/blizzard_prices.py (src/bliz.js)
//   bliz:s:<region>      the same history in 100 shards per house (item id % 100), read one at a time by /api/blizhs
//   bliz:latest          (old) the first version's prices for US house 113 only, until the bundles arrive
//   notes, notes:try     Home's Patch notes: which days, areas and classes Blizzard's hotfix post lists (src/notes.js)
//   fah:<house>:<slot>   hourly prices from Forever AH (Blizzard's auction data), one slot of the market table each (src/fah.js)
// Secrets (set in the Cloudflare dashboard, never in the repo): ADMIN_PASSWORD, TURNSTILE_SECRET.
// Variable: TURNSTILE_SITEKEY (public, shown to the browser).

import { CENSUS_PAGES, censusPage, refreshCensus, fullCensus } from './census.js';
import { aiBot, aiBotAnswer } from './aibots.js';
import { questPage } from './quest.js';
import { dbPage } from './dbpage.js';
import { refreshFah, fahPrices } from './fah.js';
import { storeBundle, section, shard, houses, parseHouse, kickPriceJob } from './bliz.js';
import { kickOwnWeights } from './ownweights.js';
import { storeWorn, worn, kickWorn } from './worn.js';
import { notesAnswer, refreshNotes } from './notes.js';
import { travelCode } from './travelreport.js';

const MAX_AH = 8 * 1024 * 1024;
const FAH_CRON = '*/5 * * * *';   // must match wrangler.jsonc
const MAX_SFX = 2 * 1024 * 1024;
const MAX_BLIZ = 4 * 1024 * 1024;
const SFX_KEEP_DAYS = 30;

// Merge newly uploaded suffix prices into the stored ones. A full scan replaces everything older than it;
// otherwise the newer entry per name wins. Entries older than SFX_KEEP_DAYS are dropped.
function mergeSfx(old, add) {
  const items = {}, cut = Date.now() / 1000 - SFX_KEEP_DAYS * 86400;
  const full = Math.max(+old.full || 0, +add.full || 0) || null;
  for (const [k, e] of Object.entries(old.items || {})) if (e.t > cut && !(add.full && e.t < add.full)) items[k] = e;
  for (const [k, e] of Object.entries(add.items || {})) {
    if (typeof k !== 'string' || k.length > 120 || !k.includes(' of ')) continue;
    const v = { p: Math.round(+e.p) || 0, n: Math.round(+e.n) || 0, t: Math.round(+e.t) || 0 };
    if (v.p <= 0 || v.t <= cut) continue;
    if (!items[k] || v.t >= items[k].t) items[k] = v;
  }
  return { at: Date.now(), full, items };
}
const FB_PER_HOUR = 5;
const ADMIN_FAILS_PER_HOUR = 10;

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });

async function rlKey(request, kind) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(kind + '|' + ip));
  const h = [...new Uint8Array(buf).slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
  return 'rl:' + kind + ':' + Math.floor(Date.now() / 3600e3) + ':' + h;
}
// Hits per IP this hour. KV is eventually consistent, so this is a soft limit (Turnstile is the hard one).
async function hits(env, key) { return +(await env.WOW.get(key)) || 0; }
async function hit(env, key, n) { await env.WOW.put(key, String(n + 1), { expirationTtl: 3700 }); }

async function isAdmin(request, env) {
  const want = env.ADMIN_PASSWORD;
  const got = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!want || !got) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(want)), crypto.subtle.digest('SHA-256', enc.encode(got))]);
  return crypto.subtle.timingSafeEqual(a, b);
}

async function admin(request, env, url) {
  const fk = await rlKey(request, 'adminfail'), fails = await hits(env, fk);
  if (fails >= ADMIN_FAILS_PER_HOUR) return json({ error: 'Too many wrong passwords. Try again in an hour.' }, 429);
  if (!(await isAdmin(request, env))) {
    if (!env.ADMIN_PASSWORD) return json({ error: 'ADMIN_PASSWORD is not set on the Worker yet.' }, 503);
    await hit(env, fk, fails);
    return json({ error: 'Wrong password.' }, 401);
  }
  const p = url.pathname;
  if (p === '/api/admin/check') return json({ ok: true });
  // upload a new Auctionator.lua: the raw file is the request body
  if (p === '/api/admin/ah' && request.method === 'POST') {
    const buf = await request.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > MAX_AH) return json({ error: 'The file must be under 8 MB.' }, 400);
    const head = new TextDecoder().decode(buf.slice(0, 4096));
    if (!/AUCTIONATOR_/.test(head)) return json({ error: 'That is not an Auctionator.lua file.' }, 400);
    const meta = { at: Date.now(), scan: +request.headers.get('x-scan') || 0, size: buf.byteLength, name: (request.headers.get('x-file-name') || 'Auctionator.lua').slice(0, 80) };
    const day = new Date(meta.at).toISOString().slice(0, 10);
    await Promise.all([
      env.WOW.put('ah:latest', buf, { metadata: meta }),
      env.WOW.put('ah:day:' + day, buf, { metadata: meta, expirationTtl: 120 * 86400 }),
    ]);
    return json({ ok: true, ...meta });
  }
  // suffix prices from a Gear Snapshot file, read in the browser: {items: {name: {p, n, t}}, full}
  if (p === '/api/admin/sfx' && request.method === 'POST') {
    const text = await request.text();
    if (!text || text.length > MAX_SFX) return json({ error: 'Suffix prices must be under 2 MB.' }, 400);
    let add; try { add = JSON.parse(text); } catch (e) { return json({ error: 'Bad suffix prices.' }, 400); }
    if (!add || typeof add.items !== 'object') return json({ error: 'Bad suffix prices.' }, 400);
    const merged = mergeSfx((await env.WOW.get('sfx:latest', 'json')) || {}, add);
    await env.WOW.put('sfx:latest', JSON.stringify(merged));
    return json({ ok: true, at: merged.at, count: Object.keys(merged.items).length, full: merged.full });
  }
  // hourly Blizzard bundles from the GitHub job (scripts/blizzard_prices.py, src/bliz.js): ?r=us|eu&k=p|h|s
  if (p === '/api/admin/worn' && request.method === 'POST') { const res = await storeWorn(request, env, url); return json(res.body, res.status); }   // the weekly count of what players wear
  if (p === '/api/admin/bliz' && request.method === 'POST' && url.searchParams.get('r')) {
    const res = await storeBundle(request, env, url);
    return json(res.body, res.status);
  }
  // (old) the first version of the job: one text summary for US house 113
  if (p === '/api/admin/bliz' && request.method === 'POST') {
    const text = await request.text();
    if (!text || text.length > MAX_BLIZ) return json({ error: 'The summary must be under 4 MB.' }, 400);
    const m = /^#(\d+),(\d+),(\d+)\n/.exec(text.slice(0, 80));
    if (!m || +m[3] < 1000) return json({ error: 'Not a price summary.' }, 400);
    const old = await env.WOW.getWithMetadata('bliz:latest', 'stream');
    if (old.value) await old.value.cancel();
    if (old.metadata && old.metadata.asOf >= +m[1]) return json({ ok: true, unchanged: true, asOf: old.metadata.asOf });
    const meta = { asOf: +m[1], house: +m[2], items: +m[3], at: Date.now() };
    await env.WOW.put('bliz:latest', text, { metadata: meta, expirationTtl: 3 * 86400 });
    return json({ ok: true, ...meta });
  }
  if (p === '/api/admin/feedback' && request.method === 'GET') {
    const list = await env.WOW.list({ prefix: 'fb:', limit: 200 });
    const items = await Promise.all(list.keys.map(async k => ({ key: k.name, ...(await env.WOW.get(k.name, 'json')) })));
    items.sort((a, b) => (b.at || 0) - (a.at || 0));
    return json({ items });
  }
  // a report's status, for keeping track: new, looking, fixed, wont (won't fix)
  if (p.startsWith('/api/admin/feedback/') && request.method === 'PATCH') {
    const key = decodeURIComponent(p.slice('/api/admin/feedback/'.length));
    if (!key.startsWith('fb:')) return json({ error: 'Bad key.' }, 400);
    let body; try { body = await request.json(); } catch (e) { return json({ error: 'Bad request.' }, 400); }
    const status = String(body.status || '');
    if (!['new', 'looking', 'fixed', 'wont'].includes(status)) return json({ error: 'Bad status.' }, 400);
    const item = await env.WOW.get(key, 'json');
    if (!item) return json({ error: 'Not found.' }, 404);
    item.status = status;
    const left = Math.max(86400, Math.round(((item.at || Date.now()) + 180 * 86400 * 1000 - Date.now()) / 1000));
    await env.WOW.put(key, JSON.stringify(item), { expirationTtl: left });
    return json({ ok: true });
  }
  if (p.startsWith('/api/admin/feedback/') && request.method === 'DELETE') {
    const key = decodeURIComponent(p.slice('/api/admin/feedback/'.length));
    if (!key.startsWith('fb:')) return json({ error: 'Bad key.' }, 400);
    await env.WOW.delete(key);
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

async function feedback(request, env) {
  if (!env.TURNSTILE_SECRET) return json({ error: 'Feedback is not set up yet.' }, 503);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Bad request.' }, 400); }
  const text = String(body.text || '').trim().slice(0, 2000);
  if (text.length < 5) return json({ error: 'Please say a bit more about what is wrong.' }, 400);
  const rk = await rlKey(request, 'fb'), n = await hits(env, rk);
  if (n >= FB_PER_HOUR) return json({ error: 'Thanks! You have sent a few already. Please try again in an hour.' }, 429);
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', String(body.token || ''));
  const ip = request.headers.get('cf-connecting-ip'); if (ip) form.append('remoteip', ip);
  const tv = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form }).then(r => r.json()).catch(() => ({}));
  if (!tv.success) return json({ error: 'The robot check did not pass. Please try again.' }, 403);
  await hit(env, rk, n);
  const at = Date.now();
  const item = {
    at, text,
    kind: String(body.kind || 'wrong').slice(0, 20),
    page: String(body.page || '').slice(0, 200),
    contact: String(body.contact || '').trim().slice(0, 120),
    ua: (request.headers.get('user-agent') || '').slice(0, 160),
    country: (request.cf && request.cf.country) || '',
  };
  // a Junhots Travel "/jt report" code in the text: its spot, goal and arrow, read here so the list shows them
  const jt = travelCode(text);
  if (jt) { item.jt = jt; item.kind = 'travel'; }
  await env.WOW.put('fb:' + String(at).padStart(14, '0') + '-' + crypto.randomUUID().slice(0, 8), JSON.stringify(item), { expirationTtl: 180 * 86400 });
  return json({ ok: true });
}

// Other websites may not use our files (hotlinking). Browsers say where a request comes from: Sec-Fetch-Site,
// or Origin/Referer in older ones. Typed-in URLs, our own pages and link previews (no such headers) still work.
function foreign(request, url) {
  const sfs = request.headers.get('sec-fetch-site');
  if (sfs) return sfs === 'cross-site';
  const from = request.headers.get('origin') || request.headers.get('referer');
  if (!from) return false;
  try { return new URL(from).host !== url.host; } catch (e) { return true; }
}

// Every answer carries Cross-Origin-Resource-Policy: same-origin, so other websites can't use our files and data in
// a visitor's browser (public/_headers does the same for plain files). Link previews fetch from servers: unaffected.
const worker = {
  async fetch(request, env, ctx) {
    const r = await worker.route(request, env, ctx);
    if (r.headers.has('cross-origin-resource-policy')) return r;
    const out = new Response(r.body, r);
    out.headers.set('cross-origin-resource-policy', 'same-origin');
    return out;
  },
  async route(request, env, ctx) {
    const url = new URL(request.url), p = url.pathname;
    if (aiBot(request, p)) return aiBotAnswer();   // AI crawlers get nothing but robots.txt (src/aibots.js)
    try {
      if (p.startsWith('/assets/char/') && foreign(request, url)) return new Response('Not allowed.', { status: 403 });   // 3D character files
      if (CENSUS_PAGES.includes(p)) return await censusPage(request, env, ctx);
      if (p.startsWith('/quest/') && /^\/quest\/\d/.test(p)) return await questPage(request, env);   // one page per quest (src/quest.js)
      if (/^\/item\/\d/.test(p)) return await dbPage(request, env, 'item');       // one page per item (src/dbpage.js)
      if (/^\/recipe\/\d/.test(p)) return await dbPage(request, env, 'recipe');   // one page per recipe
      // which census day the pages use now
      if (p === '/api/census' && request.method === 'GET') {
        const c = await env.WOW.get('census', 'json');
        return json(c ? { snapshot: c.snapshot, fetched: c.fetched } : { none: true }, 200, { 'cache-control': 'public, max-age=300' });
      }
      // the whole census for Who plays (/census/)
      if (p === '/api/census/full' && request.method === 'GET') {
        const t = await fullCensus(env, ctx);
        if (!t) return json({ none: true }, 404, { 'cache-control': 'no-store' });
        return new Response(t, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=900' } });
      }
      // Home's Patch notes: the newest days in Blizzard's hotfix post (src/notes.js)
      if (p === '/api/notes' && request.method === 'GET') {
        const v = await notesAnswer(env, ctx);
        return v ? json(v, 200, { 'cache-control': 'public, max-age=900' }) : json({ none: true }, 404);
      }
      if (p === '/api/health') return json({ ok: true });
      if (p === '/api/config') return json({ turnstile: env.TURNSTILE_SITEKEY || '' }, 200, { 'cache-control': 'public, max-age=300' });
      // the newest Auctionator scan uploaded on /admin/; pages use it when the visitor has not loaded their own
      if (p === '/api/ah/meta' && request.method === 'GET') {
        const r = await env.WOW.getWithMetadata('ah:latest', 'stream');
        if (r.value) await r.value.cancel();
        return json(r.metadata || { none: true }, 200, { 'cache-control': 'public, max-age=300' });
      }
      if (p === '/api/ah' && request.method === 'GET') {
        const r = await env.WOW.getWithMetadata('ah:latest', 'arrayBuffer');
        if (!r.value) return json({ error: 'No scan yet.' }, 404);
        return new Response(r.value, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=300', etag: '"' + r.metadata.at + '"' } });
      }
      // suffix prices shared by the site owner's uploads; Gear upgrades merges them with the visitor's own
      if (p === '/api/sfx' && request.method === 'GET') {
        const v = await env.WOW.get('sfx:latest', 'text');
        return new Response(v || '{"items":{}}', { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' } });
      }
      // what players wear, counted once a week (src/worn.js)
      if ((p === '/api/worn' || p.startsWith('/api/worn/')) && request.method === 'GET') return (await worn(env, p.slice(10) || 'e')) || json({ error: 'No count yet.' }, 404);
      // hourly Blizzard data (src/bliz.js): one house's prices (?h=us-113; no h = us-113), its history, the
      // fingerprints that tell which house a visitor's own scan came from, and the list of houses
      if ((p === '/api/bliz' || p === '/api/blizh') && request.method === 'GET') {
        const hs = parseHouse(url.searchParams.get('h') || 'us-113');
        if (!hs) return json({ error: 'Bad house.' }, 400);
        const res = await section(env, p === '/api/bliz' ? 'p' : 'h', hs[0], hs[1]);
        if (res) return res;
        if (p === '/api/bliz' && hs[0] === 'us' && hs[1] === '113') {   // until the first bundle arrives
          const v = await env.WOW.get('bliz:latest', { type: 'text', cacheTtl: 300 });
          if (v) return new Response(v, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=300' } });
        }
        return json({ error: 'No prices yet.' }, 404);
      }
      // Home's "right now" list: a house's most traded materials with their price now, usual price and 14 day line (JSON, ~3 KB)
      if (p === '/api/blizm' && request.method === 'GET') {
        const hs = parseHouse(url.searchParams.get('h') || 'us-113');
        return (hs && await section(env, 'm', hs[0], hs[1])) || json({ error: 'No prices yet.' }, 404, { 'cache-control': 'public, max-age=60' });
      }
      // one shard of a house's history: /api/blizhs/us-113/42 = items with id % 100 = 42 (the shard in the path, 6 Dec)
      if (p.startsWith('/api/blizhs/') && request.method === 'GET') {
        const m = /^\/api\/blizhs\/((?:us|eu)-\d{3})\/(\d{1,2})$/.exec(p), hs = m && parseHouse(m[1]);
        if (!hs) return json({ error: 'Bad house or shard.' }, 400);
        return (await shard(env, hs[0], hs[1], +m[2])) || json({ error: 'No shard.' }, 404, { 'cache-control': 'public, max-age=60' });
      }
      if (p === '/api/blizfp' && request.method === 'GET') {
        const res = await section(env, 'p', url.searchParams.get('r') || 'us', 'fp');
        return res || json({ error: 'No prices yet.' }, 404);
      }
      if (p === '/api/bliz/houses' && request.method === 'GET') return json(await houses(env), 200, { 'cache-control': 'public, max-age=300' });
      // hourly Forever AH prices for the Horde house (src/fah.js): "#asOf,oldest" then "id,price,units,auctions" lines
      if (p === '/api/fah' && request.method === 'GET') {
        const f = await fahPrices(env);
        if (!f) return json({ error: 'No prices yet.' }, 404);
        return new Response(f.text, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=300' } });
      }
      if (p === '/api/feedback' && request.method === 'POST') return await feedback(request, env);
      // how many reports came in after ?since= (ms): only a count, for the owner's reminder bar (site.js ownerNudge)
      if (p === '/api/fb/new' && request.method === 'GET') {
        const since = 'fb:' + String(Math.max(0, Math.floor(+url.searchParams.get('since') || 0))).padStart(14, '0');
        const list = await env.WOW.list({ prefix: 'fb:', limit: 1000 });
        return json({ n: list.keys.filter(k => k.name > since).length }, 200, { 'cache-control': 'private, max-age=60' });
      }
      if (p.startsWith('/api/admin/')) return await admin(request, env, url);
      if (p.startsWith('/api/')) return json({ error: 'not found' }, 404);
      return env.ASSETS.fetch(request);
    } catch (e) {
      console.error(e);
      if (CENSUS_PAGES.includes(p)) return env.ASSETS.fetch(request);   // census trouble never breaks the page
      return json({ error: 'Something went wrong on the server.' }, 500);
    }
  },
  // cron (wrangler.jsonc triggers): every 3 hours the level census and Blizzard's patch notes, every 5 minutes one slot of Forever AH prices,
  // and a check that the hourly Blizzard price job still runs (kickPriceJob)
  async scheduled(event, env, ctx) {
    if (event.cron === FAH_CRON) ctx.waitUntil(refreshFah(env, event.scheduledTime).then(r => console.log('fah', r)));
    if (event.cron === FAH_CRON) ctx.waitUntil(kickOwnWeights(env, event.scheduledTime).then(r => console.log('own weights job', r), e => console.error('own weights job', e)));
    if (event.cron === FAH_CRON) ctx.waitUntil(kickWorn(env, event.scheduledTime).then(r => console.log('worn job', r), e => console.error('worn job', e)));
    if (event.cron === FAH_CRON) ctx.waitUntil(kickPriceJob(env, event.scheduledTime).then(r => console.log('price job', r), e => console.error('price job', e)));
    else {
      ctx.waitUntil(refreshCensus(env));
      ctx.waitUntil(refreshNotes(env).then(r => console.log('patch notes', r), e => console.error('patch notes', e)));
    }
  },
};
export default worker;
