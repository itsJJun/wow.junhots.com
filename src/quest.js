// Quest pages (3 Dec): /quest/<id>/<slug> for every quest on Forever. One static page (public/quest/index.html,
// drawn in the browser by /assets/quest.js from /quest/data/); this puts the quest's own title, description and
// link preview into it, so search engines and chat link previews see the quest, not "Quests".
// Wrong or missing slug -> 301 to the right address; unknown quest -> the site's 404 page.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ESC[c]);
const FAC = { H: 'Horde only', A: 'Alliance only' };

export function questDesc(q) {
  const where = q.dn ? q.dn.n : (q.s && q.s.z) || '';
  const from = q.fr ? q.fr[0] : q.rl || 0;   // "Level -1", "Level 1" of a quest you can take from 20
  const bits = [(q.lv < from ? 'From level ' + from : 'Level ' + q.lv) + (where ? ', ' + where : '') + (q.f ? ', ' + FAC[q.f] : '') + '.'];
  if (q.ot) bits.push(q.ot.replace(/,? ?<Name>/g, '').replace(/\s+/g, ' ').trim());
  else if (q.t && q.t.n) bits.push('Talk to ' + q.t.n + (q.t.z ? ' in ' + q.t.z : '') + '.');
  bits.push('Every step on a map, drops and rewards.');
  const t = bits.join(' ');
  return t.length > 300 ? t.slice(0, 299).replace(/[\s,;:.]+\S*$/, '') + '…' : t;   // (never in the middle of a word)
}

export async function questPage(request, env) {
  const url = new URL(request.url), p = url.pathname;
  const m = /^\/quest\/(\d+)(?:\/([^/]*))?\/?$/.exec(p);
  if (!m || request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);
  const id = +m[1], n = id % 100;
  const sh = await env.ASSETS.fetch(new Request(new URL('/quest/data/q' + (n < 10 ? '0' : '') + n + '.json', url)));
  const q = sh.ok ? (await sh.json())[id] : null;
  if (!q) {
    const nf = await env.ASSETS.fetch(new Request(new URL('/404.html', url)));
    return new Response(nf.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  const want = '/quest/' + id + '/' + q.sl;
  if (p !== want) return Response.redirect(url.origin + want + url.search, 301);
  const page = await env.ASSETS.fetch(new Request(new URL('/quest/', url)));
  const title = q.n + ' · Quest · WoW Forever · jjWoW', desc = questDesc(q), full = url.origin + want;
  let h = await page.text();
  h = h.replace(/<title>[^<]*<\/title>/, '<title>' + esc(title) + '</title>')
    .replace(/(<link rel="canonical" href=")[^"]*/, '$1' + esc(full))
    .replace(/(<meta name="description" content=")[^"]*/, '$1' + esc(desc))
    .replace(/(<meta property="og:title" content=")[^"]*/, '$1' + esc(q.n))
    .replace(/(<meta property="og:description" content=")[^"]*/, '$1' + esc(desc))
    .replace(/(<meta property="og:url" content=")[^"]*/, '$1' + esc(full))
    // what shows before the script draws the page (and for anything that doesn't run it)
    .replace(/<div id="qp"([^>]*)>[\s\S]*?<\/div><\/div>/, '<div id="qp"$1><div class="hq"><h1 class="hq-pre">' + esc(q.n) + '</h1><p class="hq-q">' + esc(desc) + '</p></div></div>');
  return new Response(h, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
