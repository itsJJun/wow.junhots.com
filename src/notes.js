// Home's "Patch notes": what Blizzard changed in WoW Forever, day by day, from Blizzard's own hotfix post.
//
// Source: worldofwarcraft.blizzard.com. Blizzard keeps one long "WoW: Forever Hotfixes" post and adds each day on top
// (now and then a new post starts; findPost() reads the news list for the newest one). The post's body is regular:
//   <p><strong><span>December 18, 2026</span></strong></p>, then per area <p><strong>Classes</strong></p> and a <ul>;
//   a first-level <li> that is only a bold name with its own <ul> is a class, dungeon or profession.
// We keep dates, areas, names and how many changes there are, never Blizzard's sentences: those are read on Blizzard's
// page, and every row links to its own day there.
//
// The cron in wrangler.jsonc checks every 3 hours; a visit to /api/notes also starts a check when the last one is over an
// hour old. KV key `notes`: {days: [{d, u, n, s: [[area, changes, [names]]]}], cls: {Warlock: [day, changes, u]}} (newest
// first, 5 days); `notes:try` = time of the last check. Anything that looks off is thrown away and the last good one stays.
// public/data/notes.json is the copy the page is built with (scripts/notes_snapshot.mjs), drawn by the same renderNotes().

const SITE = 'https://worldofwarcraft.blizzard.com/en-us/news';
const FIRST_POST = SITE + '/24315281';
const KEEP_DAYS = 5, READ_DAYS = 9, RETRY_MS = 3600e3;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE = new RegExp('^(' + MONTHS.join('|') + ') (\\d{1,2}), (20\\d\\d)$');
export const CLASSES = ['Druid', 'Hunter', 'Mage', 'Paladin', 'Priest', 'Rogue', 'Shaman', 'Warlock', 'Warrior'];
const TYPOS = { Mauraudon: 'Maraudon' };   // names Blizzard misspelled in the post

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };
const text = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e.toLowerCase()] || m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
}).replace(/\s+/g, ' ');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// The post's page -> [{d, n, s, u}], newest first. Throws when it does not look like the hotfix post.
// Reads the newest `max` days only: older days don't change, and the Worker's free plan has little CPU time.
export function parsePost(html, url, max = READ_DAYS) {
  let i = html.indexOf('<div class="detail">');
  if (i < 0) throw new Error('notes: no post body');
  const end = html.indexOf('</article>', i), body = html.slice(i, end < 0 ? undefined : end);
  const days = [];
  let day = null, area = null, para = null, li = [];
  const add = n => { if (area) { area[1] += n; day.n += n; } };
  // an <li> is closed: a bold name with a list of its own is a name, any other one is a change (lists inside it explain it)
  const close = x => {
    const own = x.own.trim(), name = x.kids && own && x.bold.trim() === own && own.length <= 48 && !/[.!?]$/.test(own);
    if (name) { if (x.depth === 1 && area && x.count) area[2].push([TYPOS[own] || own, x.count]); }
    else if (own && !/^Developers?[’']? ?notes?/i.test(own)) x.count = 1;
    const up = li[li.length - 1];
    if (up) up.count += x.count; else add(x.count);
  };
  let bold = 0, m;
  const re = /<(\/?)(p|strong|b|ul|ol|li|h[1-6])\b[^>]*>|<[^>]*>|([^<]+)/gi;
  while ((m = re.exec(body))) {
    if (m[3]) {
      const t = text(m[3]), x = li[li.length - 1];
      if (x) { if (!x.kids) { x.own += t; if (bold) x.bold += t; } } else if (para) { para.t += t; if (bold) para.b += t; }
      continue;
    }
    if (!m[2]) continue;
    const open = !m[1], tag = m[2].toLowerCase();
    if (tag === 'strong' || tag === 'b') bold = Math.max(0, bold + (open ? 1 : -1));
    else if (tag === 'ul' || tag === 'ol') { if (open && li.length) li[li.length - 1].kids = true; }
    else if (tag === 'li') {
      if (open) li.push({ own: '', bold: '', kids: false, count: 0, depth: li.length + 1 });
      else if (li.length) close(li.pop());
    } else if (!li.length) {   // a paragraph or heading between the lists: a date or an area
      if (open) { para = { t: '', b: '' }; continue; }
      const t = para ? para.t.trim() : '', b = para ? para.b.trim() : ''; para = null;
      const d = DATE.exec(t);
      if (d) {
        if (days.length === max) break;
        day = { d: d[3] + '-' + String(MONTHS.indexOf(d[1]) + 1).padStart(2, '0') + '-' + d[2].padStart(2, '0'), u: url, n: 0, s: [] };
        area = null; days.push(day);
      } else if (day && t && t === b && t.length <= 48) { area = [t, 0, []]; day.s.push(area); }
    }
  }
  for (const x of days) x.s = x.s.filter(a => a[1]);
  const good = days.filter(x => x.n);
  if (!good.length || good.length < days.length / 2) throw new Error('notes: no changes found');
  if (good.some((x, k) => k && x.d >= good[k - 1].d)) throw new Error('notes: days out of order');
  return good;
}

// The newest "WoW: Forever Hotfixes" (or patch / update notes) post in Blizzard's news list, or null
export function findPost(html) {
  const ids = [...html.matchAll(/href="(?:\/en-us)?\/news\/(\d+)\/([a-z0-9-]+)"/g)]
    .filter(m => /forever/.test(m[2]) && /hotfix|patch-notes|update-notes/.test(m[2])).map(m => +m[1]);
  return ids.length ? SITE + '/' + Math.max(...ids) : null;
}

// New days on top of the stored ones (a new post starts with one day; the days before it stay from the old post)
export function makeNotes(days, old) {
  const have = new Set(days.map(x => x.d)), first = days[days.length - 1].d;
  const all = days.concat((old && old.days || []).filter(x => !have.has(x.d) && x.d < first)).sort((a, b) => a.d < b.d ? 1 : -1);
  const cls = {};
  for (const c of CLASSES) {
    for (const x of all) {
      const hit = x.s.filter(a => a[0] === 'Classes').flatMap(a => a[2]).find(n => n[0] === c);
      if (hit) { cls[c] = [x.d, hit[1], x.u]; break; }
    }
    const o = old && old.cls && old.cls[c];
    if (o && (!cls[c] || o[0] > cls[c][0]) && !have.has(o[0])) cls[c] = o;
  }
  return { days: all.slice(0, KEEP_DAYS), cls };
}

async function page(url) {
  const r = await fetch(url, { headers: { accept: 'text/html', 'accept-language': 'en-US', 'user-agent': 'Mozilla/5.0 (compatible; patch notes check, a few times a day)' } });
  if (!r.ok) throw new Error('notes: ' + url + ' HTTP ' + r.status);
  return r.text();
}
export async function fetchNotes(old) {
  let post = null;
  try { post = findPost(await page(SITE)); } catch (e) { console.error(e); }   // the list is only needed to notice a new post
  const last = old && old.days && old.days[0] && old.days[0].u || FIRST_POST;
  const id = u => +(/(\d+)$/.exec(u) || [])[1] || 0;
  if (post && id(post) > id(last)) {
    try { return makeNotes(parsePost(await page(post), post), old); } catch (e) { console.error(e); }   // not a day by day post: stay on the last one
  }
  return makeNotes(parsePost(await page(last), last), old);
}

export async function refreshNotes(env) {
  await env.WOW.put('notes:try', String(Date.now()), { expirationTtl: 7200 });
  const had = await env.WOW.get('notes', 'json');
  // nothing stored yet: start from the page's built-in copy, which knows when each class last changed further back
  const old = had || await env.ASSETS.fetch(new Request('https://wow.junhots.com/data/notes.json')).then(r => r.json()).then(j => j.notes).catch(() => null);
  const v = await fetchNotes(old), s = JSON.stringify(v);
  if (s !== JSON.stringify(had)) await env.WOW.put('notes', s);
  return v.days[0].d;
}

// /api/notes: {sig, html} for Home (site.js patchNotes), or null when nothing is stored yet
export async function notesAnswer(env, ctx) {
  const [v, t] = await Promise.all([env.WOW.get('notes', { type: 'json', cacheTtl: 300 }), env.WOW.get('notes:try', { cacheTtl: 60 })]);
  if (Date.now() - (+t || 0) > RETRY_MS) ctx.waitUntil(refreshNotes(env).catch(e => console.error(e)));
  return v && v.days && v.days.length ? { sig: sigOf(v), html: renderNotes(v) } : null;
}

// ---- drawing (one renderer for the page's built-in copy and for /api/notes)
export const sigOf = v => v.days.map(x => x.d + ':' + x.n).join(' ');
const nice = d => { const [y, m, n] = d.split('-').map(Number); return [MONTHS[m - 1] + ' ' + n, MONTHS[m - 1].slice(0, 3) + ' ' + n, y]; };
const n1 = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const link = (u, d) => { const [l, , y] = nice(d); return esc(u + '#:~:text=' + encodeURIComponent(l + ', ' + y)); };   // the browser scrolls to that day
const list = (a, max) => a.length > max + 1 ? a.slice(0, max).join(', ') + ' and ' + (a.length - max) + ' more' : a.join(', ');
const keep = s => s.replace(/^The /, 'The\u00a0');   // no line break after "The"
const icon = (c, s) => '<img src="/assets/icons/classicon_' + c.toLowerCase() + '.webp" alt="" width="' + s + '" height="' + s + '" loading="lazy">';
const out = ' target="_blank" rel="noopener"';

export function renderNotes(v) {
  const isCls = a => a[0] === 'Classes';
  const names = a => a[2].map(n => keep(n[0]));
  const classesOf = x => x.s.filter(isCls).flatMap(names).filter(c => CLASSES.includes(c));
  const [top, ...rest] = v.days, rows = [], also = [];
  for (const a of top.s) {
    if (isCls(a) && classesOf(top).length) {
      rows.push([a[0], '<span class="ws-pnc">' + classesOf(top).map(c => '<span data-c="' + c + '">' + icon(c, 20) + c + '</span>').join('') + '</span>']);
    } else if (a[2].length) rows.push([a[0], esc(list(names(a), 4))]);
    else also.push(a[0]);
  }
  if (also.length) rows.push([rows.length ? 'Also' : 'Changed', esc(list(also, 6))]);
  const old = rest.map(x => {
    // dungeons by name rather than "Dungeons and Raids"; the most changed first
    const cl = classesOf(x), other = x.s.filter(a => !(isCls(a) && cl.length)).flatMap(a => /^Dungeons/.test(a[0]) && a[2].length ? a[2] : [a])
      .sort((a, b) => b[1] - a[1]).map(a => keep(a[0]));
    return '<li><a href="' + link(x.u, x.d) + '"' + out + '><time datetime="' + x.d + '">' + nice(x.d)[1] + '</time>'
      + '<span class="ws-pnw">' + (cl.length ? '<span class="ws-pni">' + cl.map(c => '<span data-c="' + c + '" title="' + c + '">' + icon(c, 20) + '<span class="vh">' + c + '</span></span>').join('') + '</span>' : '')
      + '<span>' + esc(list(other, 2)) + '</span></span><span class="n">' + n1(x.n, 'change') + '</span></a></li>';
  }).join('');
  const mine = Object.entries(v.cls).map(([c, [d, n, u]]) => '<a class="ws-pnme" data-me="' + c + '" hidden href="' + link(u, d) + '"' + out + '>'
    + icon(c, 24) + '<span><b>' + c + '</b> last changed ' + nice(d)[0] + '</span><span class="n">' + n1(n, 'change') + '</span></a>').join('');
  return mine + '<div class="ws-pnt"><h3><time datetime="' + top.d + '">' + nice(top.d).filter((_, i) => i !== 1).join(', ') + '</time><span class="n">' + n1(top.n, 'change') + '</span></h3><dl>'
    + rows.map(r => '<div><dt>' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd></div>').join('') + '</dl>'
    + '<a class="ws-pngo" href="' + link(top.u, top.d) + '"' + out + '>Read them on Blizzard’s site</a></div>'
    + (old ? '<div class="ws-pno"><h3>Earlier</h3><ul>' + old + '</ul></div>' : '');
}
