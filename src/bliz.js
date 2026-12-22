// Hourly auction data from Blizzard's Battle.net API, built by the GitHub job scripts/blizzard_prices.py.
// The job posts one bundle per region and kind: a 900-byte JSON line {v, region, k, asOf, h: {house: [start, end, ...]}}
// then gzip sections. KV: bliz:<k>:<region> (k = p prices, h history), metadata = that JSON line.
// Pages ask for one house (/api/bliz?h=us-113, /api/blizh?h=us-113, /api/blizfp?r=us): the Worker only slices bytes
// and sends the gzip section as is, so it stays far under the free plan's CPU limit.
// History shards (6 Dec): the same history split into 100 files per house by item id % 100 (k = s, KV bliz:s:<region>),
// so a page about a few items reads ~9 KB each instead of the whole ~900 KB: /api/blizhs/us-113/42. The full history
// stays as it was; pages fall back to it when a shard is missing or older (site.js wsHist).

const REGIONS = ['us', 'eu'];
const KINDS = ['p', 'h', 'm'];
const MAX = 24 * 1024 * 1024;
const HEAD = 900;

export async function storeBundle(request, env, url) {
  const r = url.searchParams.get('r'), k = url.searchParams.get('k');
  if (k === 's') return storeShards(request, env, r);
  if (!REGIONS.includes(r) || !KINDS.includes(k)) return { status: 400, body: { error: 'Bad region or kind.' } };
  const buf = await request.arrayBuffer();
  if (buf.byteLength <= HEAD || buf.byteLength > MAX) return { status: 400, body: { error: 'Bad size.' } };
  let head;
  try { head = JSON.parse(new TextDecoder().decode(buf.slice(0, HEAD)).trim()); } catch (e) { return { status: 400, body: { error: 'Bad header.' } }; }
  if (head.v !== 1 || head.region !== r || head.k !== k || !(head.asOf > 0) || !head.h || typeof head.h !== 'object') return { status: 400, body: { error: 'Bad header.' } };
  for (const v of Object.values(head.h)) if (!Array.isArray(v) || !(v[0] >= HEAD) || !(v[1] > v[0]) || v[1] > buf.byteLength) return { status: 400, body: { error: 'Bad offsets.' } };
  const key = 'bliz:' + k + ':' + r, old = await env.WOW.getWithMetadata(key, 'stream');
  if (old.value) await old.value.cancel();
  if (old.metadata && old.metadata.asOf >= head.asOf) return { status: 200, body: { ok: true, unchanged: true, asOf: old.metadata.asOf } };
  head.at = Date.now();
  await env.WOW.put(key, buf, { metadata: head, expirationTtl: 3 * 86400 });
  return { status: 200, body: { ok: true, region: r, k, asOf: head.asOf, sections: Object.keys(head.h).length } };
}

// The shard bundle: a JSON line padded to SPAD bytes {v, region, k: 's', asOf, n: 100, h: {house: [101 byte offsets]}},
// then the gzip shards. Too big for KV metadata (1 KB), so the header stays in the value; metadata keeps the rest.
const SPAD = 32768, SHARDS = 100;
const sheads = {};   // parsed headers, per region and upload time
function shardHead(buf) {
  let head;
  try { head = JSON.parse(new TextDecoder().decode(buf.slice(0, SPAD)).trim()); } catch (e) { return null; }
  if (!head || head.v !== 1 || head.k !== 's' || head.n !== SHARDS || !(head.asOf > 0) || !head.h || typeof head.h !== 'object') return null;
  for (const o of Object.values(head.h)) {
    if (!Array.isArray(o) || o.length !== SHARDS + 1 || !(o[0] >= SPAD) || o[SHARDS] > buf.byteLength) return null;
    for (let i = 0; i < SHARDS; i++) if (!(o[i + 1] >= o[i])) return null;
  }
  return head;
}
async function storeShards(request, env, r) {
  if (!REGIONS.includes(r)) return { status: 400, body: { error: 'Bad region or kind.' } };
  const buf = await request.arrayBuffer();
  if (buf.byteLength <= SPAD || buf.byteLength > MAX) return { status: 400, body: { error: 'Bad size.' } };
  const head = shardHead(buf);
  if (!head || head.region !== r) return { status: 400, body: { error: 'Bad header.' } };
  const key = 'bliz:s:' + r, old = await env.WOW.getWithMetadata(key, 'stream');
  if (old.value) await old.value.cancel();
  if (old.metadata && old.metadata.asOf >= head.asOf) return { status: 200, body: { ok: true, unchanged: true, asOf: old.metadata.asOf } };
  const meta = { v: 1, region: r, k: 's', asOf: head.asOf, n: SHARDS, houses: Object.keys(head.h).length, at: Date.now() };
  await env.WOW.put(key, buf, { metadata: meta, expirationTtl: 3 * 86400 });
  return { status: 200, body: { ok: true, region: r, k: 's', asOf: head.asOf, houses: meta.houses } };
}

// -> Response with one house's history shard (item ids with id % 100 = sh), or null
export async function shard(env, r, house, sh) {
  if (!REGIONS.includes(r) || !(sh >= 0 && sh < SHARDS)) return null;
  const got = await env.WOW.getWithMetadata('bliz:s:' + r, { type: 'arrayBuffer', cacheTtl: 300 });
  if (!got.value || !got.metadata) return null;
  const ck = r + ':' + got.metadata.at;
  if (!sheads[ck]) { for (const k in sheads) if (k.startsWith(r + ':')) delete sheads[k]; sheads[ck] = shardHead(got.value) || 'bad'; }
  const head = sheads[ck], o = head !== 'bad' && head.h[house];
  if (!o) return null;
  return new Response(got.value.slice(o[sh], o[sh + 1]), {
    encodeBody: 'manual',
    headers: { 'content-type': 'text/plain; charset=utf-8', 'content-encoding': 'gzip', 'cache-control': 'public, max-age=300',
               'x-as-of': String(head.asOf) },
  });
}

// -> Response with one gzip section, or null
export async function section(env, k, r, sec) {
  if (!REGIONS.includes(r) || !KINDS.includes(k)) return null;
  const got = await env.WOW.getWithMetadata('bliz:' + k + ':' + r, { type: 'arrayBuffer', cacheTtl: 300 });
  const at = got.metadata && got.metadata.h && got.metadata.h[sec];
  if (!got.value || !at) return null;
  return new Response(got.value.slice(at[0], at[1]), {
    encodeBody: 'manual',
    headers: { 'content-type': 'text/plain; charset=utf-8', 'content-encoding': 'gzip', 'cache-control': 'public, max-age=300',
               'x-as-of': String(got.metadata.asOf) },
  });
}

// the houses with listings per region: {us: {asOf, at (when the job sent it), patch: ["1.60.1", 70399], h: {"113": [items, "H", snapshot time]}}, ...}
export async function houses(env) {
  const out = {};
  for (const r of REGIONS) {
    const got = await env.WOW.getWithMetadata('bliz:p:' + r, 'stream');
    if (got.value) await got.value.cancel();
    if (!got.metadata) continue;
    const h = {};
    for (const [k, v] of Object.entries(got.metadata.h || {})) if (k !== 'fp') h[k] = v.slice(2);   // [items, faction, snapshot time]
    out[r] = { asOf: got.metadata.asOf, at: got.metadata.at, patch: got.metadata.patch || null, h };
  }
  return out;
}

// "us-113" -> ["us", "113"]
export function parseHouse(s) {
  const m = /^(us|eu)-(\d{3})$/.exec(s || '');
  return m ? [m[1], m[2]] : null;
}

// Starts the hourly price job (25 Nov). GitHub's own schedule (cron '40 * * * *') never fired, so the Worker's
// 5-minute cron starts it instead (workflow_dispatch). Blizzard takes a new snapshot once an hour (about :22 EU,
// :26 US), so running more often gains nothing: the job is started as soon as the newest snapshot we hold
// (oldest of the two regions) is over 66 minutes old, i.e. a new one should be out (about :30). If Blizzard is late
// (maintenance, servers down) it tries again every 15 minutes; such a run finds nothing new and stops early.
// Free: public repo Actions minutes, at most ~4 runs an hour. Needs the Worker secret GH_TOKEN: a fine-grained
// GitHub token for this repository with "Actions: Read and write".
const KICK_URL = 'https://api.github.com/repos/itsJJun/wow.junhots.com/actions/workflows/blizzard-prices.yml/dispatches';
export async function kickPriceJob(env, now) {
  if (!env.GH_TOKEN) return 'no GH_TOKEN';
  let snap = Infinity, sent = 0;
  for (const r of REGIONS) {
    const got = await env.WOW.getWithMetadata('bliz:p:' + r, 'stream');
    if (got.value) await got.value.cancel();
    const m = got.metadata || {};
    snap = Math.min(snap, (m.asOf || 0) * 1000); sent = Math.max(sent, m.at || 0);
  }
  if (now - snap < 66 * 60e3) return 'fresh (snapshot ' + Math.round((now - snap) / 60e3) + ' min old)';
  if (now - sent < 5 * 60e3) return 'job just sent';
  const last = +(await env.WOW.get('bliz:kick')) || 0;
  if (now - last < 15 * 60e3) return 'started ' + Math.round((now - last) / 60e3) + ' min ago';
  await env.WOW.put('bliz:kick', String(now));
  const r = await fetch(KICK_URL, { method: 'POST', body: JSON.stringify({ ref: 'main' }), headers: {
    authorization: 'Bearer ' + env.GH_TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'junhots-wow-worker', 'x-github-api-version': '2022-11-28' } });
  return 'start ' + r.status;
}
