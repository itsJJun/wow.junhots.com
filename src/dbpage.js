// Item and recipe pages (5 Dec): /item/<id>/<slug> and /recipe/<spell id>/<slug>. One static page each (public/item/index.html,
// public/recipe/index.html, drawn by /assets/db.js from /item/data/ and /recipe/data/, scripts/db_pages.py); this puts the
// item's or recipe's own title, description and link preview into it. Wrong or missing slug -> 301; unknown -> the 404 page.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ESC[c]);
const KIND = {
  item: { dir: '/item/', data: '/item/data/i', label: 'Item' },
  recipe: { dir: '/recipe/', data: '/recipe/data/r', label: 'Recipe' },
};
const PROF = { blacksmithing: 'Blacksmithing', leatherworking: 'Leatherworking', alchemy: 'Alchemy', cooking: 'Cooking', mining: 'Mining', tailoring: 'Tailoring',
  engineering: 'Engineering', enchanting: 'Enchanting', firstaid: 'First Aid' };

export function itemDesc(x) {
  const bits = [[x.ty !== x.cn ? x.ty : '', x.cn].filter(Boolean).join(', ') + (x.il ? ', item level ' + x.il : '') + (x.rl > 1 ? ', needs level ' + x.rl : '') + '.'];
  const s = x.src || {}, how = [];
  if (s.d || s.wd || s.b) how.push('drops'); if (s.v) how.push('vendors'); if (s.q) how.push('quests'); if (s.c) how.push('crafting');
  if (how.length) bits.push('Where to get it: ' + how.join(', ') + '.');
  bits.push('Live auction price, what it is used for, and if it is an upgrade for you.');
  return bits.join(' ').slice(0, 300);
}
export function recipeDesc(r) {
  const bits = [(PROF[r.p] || 'Profession') + ' recipe, skill ' + (r.le ? 'about ' : '') + r.l + '.'];
  if (r.r && r.r.length) bits.push('Needs ' + r.r.map(x => x[4] + ' ' + x[1]).join(', ') + '.');
  bits.push('Cost to craft at today\'s prices, profit, and how to learn it.');
  return bits.join(' ').slice(0, 300);
}

export async function dbPage(request, env, kind) {
  const K = KIND[kind], url = new URL(request.url), p = url.pathname;
  const m = new RegExp('^' + K.dir + '(\\d+)(?:/([^/]*))?/?$').exec(p);
  if (!m || request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);
  const id = +m[1], n = id % 100;
  const sh = await env.ASSETS.fetch(new Request(new URL(K.data + (n < 10 ? '0' : '') + n + '.json', url)));
  const x = sh.ok ? (await sh.json())[id] : null;
  if (!x) {
    const nf = await env.ASSETS.fetch(new Request(new URL('/404.html', url)));
    return new Response(nf.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  const want = K.dir + id + '/' + x.sl;
  if (p !== want) return Response.redirect(url.origin + want + url.search, 301);
  const page = await env.ASSETS.fetch(new Request(new URL(K.dir, url)));
  const title = x.n + ' · ' + (kind === 'recipe' ? (PROF[x.p] || '') + ' recipe' : 'Item') + ' · WoW Forever · jjWoW';
  const desc = kind === 'recipe' ? recipeDesc(x) : itemDesc(x), full = url.origin + want;
  let h = await page.text();
  h = h.replace(/<title>[^<]*<\/title>/, '<title>' + esc(title) + '</title>')
    .replace(/(<link rel="canonical" href=")[^"]*/, '$1' + esc(full))
    .replace(/(<meta name="description" content=")[^"]*/, '$1' + esc(desc))
    .replace(/(<meta property="og:title" content=")[^"]*/, '$1' + esc(x.n))
    .replace(/(<meta property="og:description" content=")[^"]*/, '$1' + esc(desc))
    .replace(/(<meta property="og:url" content=")[^"]*/, '$1' + esc(full))
    .replace(/<div id="dbp"([^>]*)>[\s\S]*?<\/div><\/div>/, '<div id="dbp"$1><div class="hq"><h1 class="hq-pre">' + esc(x.n) + '</h1><p class="hq-q">' + esc(desc) + '</p></div></div>');
  return new Response(h, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
