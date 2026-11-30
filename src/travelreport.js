// Junhots Travel's in-game "/jt report" code (Report.lua in the addon): JT1.<base64url of "k=v;k=v...">.<4 hex check>.
// The check is the addon's own (an Adler-like sum over the base64 text): a code cut short or mistyped is not read.
// Fields: v version, r what happened (wall/way/stuck/other), n note, m continent, x y world spot, gz game height,
// fz floor, in indoors, ui map id, z zone, sub subzone, px py zone map numbers, gm gx gy gn gs goal, nm nx ny arrow spot,
// w why, f faction, t server time, b blocked-action lines.
const RE = /JT1\.([A-Za-z0-9_-]{8,1600})\.([0-9a-f]{4})/;

export function travelCheck(s) {
  let a = 1, b = 0;
  for (let i = 0; i < s.length; i++) { a = (a + s.charCodeAt(i)) % 65521; b = (b + a) % 65521; }
  return ((b * 7 + a) % 65536).toString(16).padStart(4, '0');
}

// the code in a report's text -> its fields, or null (none there, or the check fails)
export function travelCode(text) {
  const m = RE.exec(String(text || ''));
  if (!m || travelCheck(m[1]) !== m[2]) return null;
  let raw;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    raw = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  } catch (e) { return null; }
  const out = {};
  for (const kv of raw.split(';')) {
    const i = kv.indexOf('=');
    if (i < 1) continue;
    const k = kv.slice(0, i);
    if (/^[a-z]{1,3}$/.test(k)) out[k] = kv.slice(i + 1).slice(0, 200);
  }
  return out.v !== undefined || out.m !== undefined ? out : null;
}
