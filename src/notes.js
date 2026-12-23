// Home's "Patch notes": what Blizzard changed in WoW Forever, day by day, from Blizzard's own hotfix post.
//
// Source: worldofwarcraft.blizzard.com. Blizzard keeps one long "WoW: Forever Hotfixes" post and adds each day on top
// (now and then a new post starts; findPost() reads the news list for the newest one). The post's body is regular:
//   <p><strong><span>December 18, 2026</span></strong></p>, then per area <p><strong>Classes</strong></p> and a <ul>;
//   a first-level <li> that is only a bold name with its own <ul> is a class, dungeon or profession.
// Home shows a teaser of it: dates, areas, how many changes, and the start of a few lines (at most 14 words each, marked as
// Blizzard's and linked to that day in their post). The full notes are read on Blizzard's site.
//
// The cron in wrangler.jsonc checks every 3 hours; a visit to /api/notes also starts a check when the last one is over an
// hour old. KV key `notes`: {days: [{d, u, n, s: [[area, changes, [[name, changes, line]], [[name, line], ...3]]]}],
// cls: {Warlock: [day, changes, u, line]}, read: day} (newest
// first, 5 days; read = the last day Blizzard's page was read, shown on Home when that is over 3 days ago); `notes:try` = time of the last check. Anything that looks off is thrown away and the last good one stays.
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
const WORDS = 14;
// "Fixed an issue where X" -> "Fixed: X": the words that matter fit on the line. Every other sentence stays as Blizzard wrote it
const start = s => { const w = s.trim().replace(/^Fixed an? (?:issue|bug) where /, 'Fixed: ').split(' '); return w.length > WORDS ? w.slice(0, WORDS).join(' ').replace(/[,;:.]$/, '') + '…' : w.join(' '); };
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// The post's page -> [{d, n, s, u}], newest first. Throws when it does not look like the hotfix post.
// Reads the newest `max` days only: older days don't change, and the Worker's free plan has little CPU time.
export function parsePost(html, url, max = READ_DAYS) {
  let i = html.indexOf('<div class="detail">');
  if (i < 0) throw new Error('notes: no post body');
  const end = html.indexOf('</article>', i), body = html.slice(i, end < 0 ? undefined : end);
  const days = [];
  let day = null, area = null, para = null, li = [];
  // a first-level or deeper <li> that is a bold name with a list of its own is a name (class, dungeon, boss)
  const own = x => x.own.trim();
  const isName = x => x.kids && own(x) && x.bold.trim() === own(x) && own(x).length <= 48 && !/[.!?]$/.test(own(x));
  // an <li> is closed: any other one is a change (lists inside it explain it, developers' notes are no change)
  const close = x => {
    if (!area) return;
    if (isName(x)) { if (!li.length && x.count) area[2].push([TYPOS[own(x)] || own(x), x.count, x.line]); return; }
    if (!own(x) || /^Developers?[’']? ?notes?/i.test(own(x)) || !li.every(isName)) return;
    const line = start(own(x)), top = li[0];
    for (const y of li) { y.count++; y.line = y.line || line; }
    area[1]++; day.n++; area[3].push([top ? TYPOS[own(top)] || own(top) : '', line]);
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
      if (open) li.push({ own: '', bold: '', kids: false, count: 0, line: '' });
      else if (li.length) close(li.pop());
    } else if (!li.length) {   // a paragraph or heading between the lists: a date or an area
      if (open) { para = { t: '', b: '' }; continue; }
      const t = para ? para.t.trim() : '', b = para ? para.b.trim() : ''; para = null;
      const d = DATE.exec(t);
      if (d) {
        if (days.length === max) break;
        day = { d: d[3] + '-' + String(MONTHS.indexOf(d[1]) + 1).padStart(2, '0') + '-' + d[2].padStart(2, '0'), u: url, n: 0, s: [] };
        area = null; days.push(day);
      } else if (day && t && t === b && t.length <= 48) { area = [t, 0, [], []]; day.s.push(area); }
    }
  }
  for (const x of days) { x.s = x.s.filter(a => a[1]); for (const a of x.s) a[3] = a[3].slice(0, 3); }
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
      if (hit) { cls[c] = [x.d, hit[1], x.u, hit[2]]; break; }
    }
    const o = old && old.cls && old.cls[c];
    if (o && (!cls[c] || o[0] > cls[c][0]) && !have.has(o[0])) cls[c] = o;
  }
  return { days: all.slice(0, KEEP_DAYS), cls, read: new Date().toISOString().slice(0, 10) };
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
  // (ASSETS only looks at the path, so the host is a stand-in and does not follow the site's address)
  const old = had || await env.ASSETS.fetch(new Request('https://assets.local/data/notes.json')).then(r => r.json()).then(j => j.notes).catch(() => null);
  const v = await fetchNotes(old), s = JSON.stringify(v);
  if (s !== JSON.stringify(had)) await env.WOW.put('notes', s);
  return v.days[0].d;
}

// /api/notes: {sig, html} for Home (site.js patchNotes), or null when nothing is stored yet
export async function notesAnswer(env, ctx) {
  if (!env.WOW) return answer(await fetchNotes(null));   // a PR's preview address has no storage: read Blizzard's page there and then
  const [v, t] = await Promise.all([env.WOW.get('notes', { type: 'json', cacheTtl: 300 }), env.WOW.get('notes:try', { cacheTtl: 60 })]);
  if (Date.now() - (+t || 0) > RETRY_MS) ctx.waitUntil(refreshNotes(env).catch(e => console.error(e)));
  return v && v.days && v.days.length ? answer(v) : null;
}
const answer = v => ({ sig: sigOf(v), read: v.read, html: renderNotes(v) });

// ---- drawing (one renderer for the page's built-in copy and for /api/notes). Shape: design-lead/home-alive/layout.jpg
export const sigOf = v => v.days.map(x => x.d + ':' + x.n).join(' ');
const ROWS = 5;
const mon = d => MONTHS[+d.slice(5, 7) - 1];
const short = d => +d.slice(8) + ' ' + mon(d).slice(0, 3);
const n1 = n => n + ' change' + (n === 1 ? '' : 's');
const link = (u, d) => esc(u + (d ? '#:~:text=' + encodeURIComponent(mon(d) + ' ' + +d.slice(8) + ', ' + d.slice(0, 4)) : ''));   // the browser scrolls to that day
const out = ' target="_blank" rel="noopener"';
const NICK = [[/^Dungeons/, 'Dungeons'], [/^Enemies/, 'Enemies'], [/^Player versus/, 'PvP'], [/^Items/, 'Items'], [/Interface$/, 'Interface'], [/Fishing/, 'Fishing'], [/^Legacy/, 'Legacy'], [/^Races/, 'Races'], [/^Customer/, 'Support']];
const nick = a => (NICK.find(n => n[0].test(a)) || [0, a])[1];
// a picture in front of every name (23 Dec, Jun: "can we have icon indicator there as well"), the same one as in the menu where
// the site has a page about it. Class rows have the class icon; an area Blizzard never used before gets the note
const ICON = [[/^Dungeons/, 'inv_misc_bone_humanskull_01'], [/^Quests/, ''], [/^Items/, 'inv_misc_bag_10'], [/^Professions/, 'trade_engraving'], [/Fishing/, 'trade_fishing'], [/^Enemies|^NPCs/, 'inv_misc_head_murloc_01'],
  [/^Player versus|^PvP/, 'inv_bannerpvp_01'], [/^Camping/, 'spell_fire_fire'], [/Holiday/, 'inv_holiday_christmas_present_01'], [/^Mounts|^Riding/, 'ability_mount_ridinghorse'], [/^Races/, 'achievement_character_orc_male'],
  [/Reputation/, 'achievement_reputation_01'], [/^World|^Zones/, 'inv_misc_map08'], [/Interface/, 'inv_misc_gear_01'], [/^Classes/, 'inv_misc_book_11'], [/^Spells/, 'spell_arcane_blast'], [/^Rewards/, 'inv_misc_coin_01'],
  [/^Legacy/, 'inv_misc_ribbon_01'], [/^Customer/, 'inv_letter_15'], [/./, 'inv_misc_note_01']];
export const iconOf = a => { const k = CLASSES.includes(a) ? 'classicon_' + a.toLowerCase() : ICON.find(i => i[0].test(a))[1]; return k ? '/assets/icons/' + k + '.webp' : '/assets/ui/hl-quest.png'; };
// the words past the first 76 letters are left out on phones, so two lines never end in half a word
const words = s => { if (s.length <= 76) return esc(s); const i = s.slice(0, s.lastIndexOf(' ', 76)).replace(/[,;:]$/, '').length; return esc(s.slice(0, i)) + '<span class="far">' + esc(s.slice(i)) + '</span>'; };
const row = (attr, area, d, u, line) => '<a class="ws-pnr"' + attr + ' href="' + link(u, d) + '"' + out + ' title="' + esc(line) + '">'
  + '<img src="' + iconOf(area) + '" alt="" width="28" height="28"><span class="nm"><b>' + esc(nick(area)) + '</b> <time datetime="' + d + '">' + short(d) + '</time></span><span class="tx">' + words(line) + '</span></a>';

export function renderNotes(v) {
  const [top, ...rest] = v.days, first = [], more = [];
  const isC = a => a[0] === 'Classes', by = l => l[0] ? l[0] + ': ' + l[1] : l[1];
  // the newest day: two classes, then dungeons, then the other areas; after that the other classes and second lines.
  // Two more than fit are drawn, so site.js (patchMark) can put your own class on top and still fill the list
  const cl = top.s.filter(isC).flatMap(a => a[2].filter(n => CLASSES.includes(n[0]))).map(n => [n[0], n[0], n[2]]);
  first.push(...cl.slice(0, 2)); more.push(...cl.slice(2));
  const other = top.s.filter(a => !isC(a) || !cl.length).sort((a, b) => /^Dungeons/.test(b[0]) - /^Dungeons/.test(a[0]));
  for (const a of other) { if (a[3][0]) first.push(['', a[0], by(a[3][0])]); more.push(...a[3].slice(1).map(l => ['', a[0], by(l)])); }
  const rows = first.concat(more).slice(0, ROWS + 2);
  return '<div class="ws-pnh"><h2>Blizzard patch notes</h2><span data-read="' + v.read + '">newest ' + short(top.d) + ', ' + n1(top.n) + '</span><a href="' + link(top.u) + '"' + out + '>All on Blizzard’s site</a></div>'
    + Object.entries(v.cls).map(([c, [d, , u, line]]) => row(' data-me="' + c + '" hidden', c, d, u, line)).join('')
    + rows.map((x, i) => row((x[0] ? ' data-c="' + x[0] + '"' : '') + (i >= ROWS ? ' hidden' : ''), x[1], top.d, top.u, x[2])).join('')
    + (rest.length ? '<div class="ws-pne"><span>Earlier</span>' + rest.slice(0, 3).map(x => '<a href="' + link(x.u, x.d) + '"' + out + '>' + short(x.d) + ', ' + n1(x.n) + '</a>').join('') + '</div>' : '');
}
