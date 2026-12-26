// What players really wear, counted once a week by the GitHub job .github/workflows/worn-enchants.yml (scripts/worn_enchants.py): numbers
// only, never a name. KV: worn:<kind> (kind = e enchants, gear, talents, most = what the Talent planner shows, wear = Best gear's "Most worn") = the newest good count, worn:<kind>:<date> = one a week for a year.
//   GET  /api/worn            enchants (the Enchants page)          GET /api/worn/gear, /api/worn/talents, /api/worn/most, /api/worn/wear
//   POST /api/admin/worn?k=e  (the job, Bearer ADMIN_PASSWORD)
// The last good count stays when a run fails or comes back much smaller (board, 24 Dec): under 60% of the players of the one we have is refused.
const KINDS = ['e', 'gear', 'talents', 'most', 'wear'], MAX = 8 * 1024 * 1024;
const DAY = /^20\d\d-\d\d-\d\d$/;

export async function storeWorn(request, env, url) {
  const k = url.searchParams.get('k');
  if (!KINDS.includes(k)) return { status: 400, body: { error: 'Bad kind.' } };
  const text = await request.text();
  if (!text || text.length > MAX) return { status: 400, body: { error: 'Bad size.' } };
  let j; try { j = JSON.parse(text); } catch (e) { return { status: 400, body: { error: 'Not JSON.' } }; }
  if (!DAY.test(j.at || '') || !(j.n > 0) || (k === 'e' ? !j.e || Object.keys(j.e).length < 20 : k === 'most' || k === 'wear' ? !j.c || Object.keys(j.c).length < 9 : !Array.isArray(j.rows) || !j.rows.length)) return { status: 400, body: { error: 'Not a count.' } };
  const old = await env.WOW.getWithMetadata('worn:' + k, 'stream'), was = old.metadata;
  if (old.value) await old.value.cancel();
  if (was && was.at > j.at) return { status: 409, body: { error: 'Older than the count of ' + was.at + '.' } };
  if (was && j.n < was.n * .6) return { status: 409, body: { error: 'Only ' + j.n + ' players, the count of ' + was.at + ' has ' + was.n + ': kept that one.' } };
  const metadata = { at: j.at, n: j.n };
  await env.WOW.put('worn:' + k + ':' + j.at, text, { metadata, expirationTtl: 370 * 86400 });
  await env.WOW.put('worn:' + k, text, { metadata });
  return { status: 200, body: { ok: true, k, at: j.at, n: j.n } };
}

export async function worn(env, k) {
  if (!KINDS.includes(k)) return null;
  const v = await env.WOW.get('worn:' + k, { type: 'stream', cacheTtl: 3600 });
  return v && new Response(v, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}

// Starts the weekly count from the Worker's 5-minute cron (GitHub's own schedule never fired for the price job, see bliz.js): when the newest
// count is a week old, right after the price job's minutes. A run that failed is tried again the next day.
const URL_ = 'https://api.github.com/repos/itsJJun/wow.junhots.com/actions/workflows/worn-enchants.yml/dispatches';
export async function kickWorn(env, now) {
  if (!env.GH_TOKEN) return 'no GH_TOKEN';
  const m = new Date(now).getUTCMinutes(); if (m < 50 && m > 5) return 'not now';
  const last = +(await env.WOW.get('worn:kick')) || 0;
  if (now - last < 23 * 3600e3) return 'started ' + Math.round((now - last) / 3600e3) + ' h ago';
  const got = await env.WOW.getWithMetadata('worn:e', 'stream'); if (got.value) await got.value.cancel();
  const at = got.metadata && Date.parse(got.metadata.at + 'T00:00:00Z');
  if (at && now - at < 7 * 86400e3) return 'counted ' + got.metadata.at;
  await env.WOW.put('worn:kick', String(now));
  const r = await fetch(URL_, { method: 'POST', body: JSON.stringify({ ref: 'main' }), headers: {
    authorization: 'Bearer ' + env.GH_TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'junhots-wow-worker', 'x-github-api-version': '2022-11-28' } });
  return 'start ' + r.status;
}
