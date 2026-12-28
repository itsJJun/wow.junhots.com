#!/usr/bin/env node
// Whole-site checks that run on EVERY pull request, whatever files changed (Jun 4 Dec: "this cant happen again").
// Several threads edit the site, so each bug Jun reported gets a check here that no later change can quietly undo.
//   node scripts/check-site.cjs            serves public/ itself and checks it
//   BASE=https://wow.junhots.com/ node scripts/check-site.cjs   checks a running site instead
// Checks (each one is a bug Jun hit):
//   address  the site's address is set once, in site.json: jobs, the Worker's route and every built page agree (23 Dec)
//   errors   every page opens with no script errors and no missing file (pictures in its styles too)
//   reload   "Load game files" works again and again without refreshing the page (3 Dec, 4 Dec x2):
//            on EVERY page with the menu: close it, reopen it with the button, Pick WTF folder (3 times, newer files each
//            time) and single-file Load (twice, same file); each page loads site.js once; each page's own Load
//            buttons twice with the same file, a linked WoW folder's Refresh 3 times,
//            and a pick that lands after the menu was redrawn while the file picker was open
//   sweep    data accuracy (board sweep 12 Dec): every chain and item link opens a page, every place has its zone map and
//            every spot sits inside it (quests and NPC cards), every item has its name and icon; a box's page lists what's inside
//   quests   the Quests page (4 Dec): every quest listed, name search, filters kept in the address and after a reload,
//            sorting, and a game file ticks done quests and sets the class; Zones by level: ranges, faction, a zone opens its quests
//   items    item and recipe pages (5 Dec): an item page shows the game's tooltip, where to get it and what it is for;
//            "Upgrade for you?" against what your game file wears; the Items list filters and keeps them in the address;
//            a recipe page counts the cost to craft and ticks a recipe your game file knows; the Recipes list per profession
//   search   the site search (4 Dec): on every page, "/" and the Search button open it, it finds dungeons, quests and items, Enter opens
//   fixed    one check per site bug Jun reported before 4 Dec (Gear upgrades items, duplicates, AH house, blank saves;
//            Profession leveling Silk Cloth, rows add up, trend tile, skill 300 = Done; Felblood Soul Bag; hover cards;
//            account-wide Auctionator; character GearSnapshot; linked folder re-reads), from the 4 Dec audit
//   talents  the Talent planner's build order (4 Dec): a level per point in click order, kept in the shared link
//   tchanges the Talent planner's Classic changes (12 Dec): changed/new dots, Classic text in the tooltip, gone talents, data guards
//   world    the World map (5 Dec): flight routes, boats, zeppelins, the tram; faction and layers kept in the address; a zone opens;
//            flight master and quest giver cards (/way); phone
//   tips     a quest page's Good to know lines (5 Dec): timed, escort, single spawns, best drop, same-monster quests, phone
//   chain    a quest page's chain (4 Dec, Jun saw "The Rise of the Machines › The Rise of the Machines"): numbered steps in
//            order, a repeated name says Part N of M, any-order steps share a number, long chains fold, your file ticks done
//   mine     Your quests (12 Dec): your file's chains sorted into go on / ready / waiting / left behind, the next quest and where
//   gather   the Gathering map (5 Dec): herbs and ores per zone, real ground tiles on zoom, shared spots, picks kept in the
//            address, skill colours from your file
//   profinfo Profession leveling's rank strip, Classic training cost, your trainer on a city map, level warnings, pairs with (5 Dec)
//   updates  the Updates list stays newest first (5 Dec)
//   notes    Home's Blizzard patch notes (22 Dec, instead of our own updates): days, areas, classes and counts read right from a
//            hotfix post, newer days swapped in, your class first, every row opens its day on Blizzard's site, fits a phone
//   matsig   Buy now / Wait also follows the price right now: never "Buy now, at its cheapest" at 10%+ over the usual price (8 Dec)
//   mylevel  your Gear Snapshot file sets My character's level and class: Home's next steps and every tool follow a level 60 file (8 Dec)
//   matsig   Buy now / Wait also follows the price right now: never "Buy now, at its cheapest" at 10%+ over the usual price (8 Dec)
//   oldprice every auction house price is today's: with a feed where all things cost 77s 77c nothing else is shown (22 Dec: Enchants'
//            formulas, Craft finder's recipes and sale speed, "of the Bear" gear stood still for a month); live: the prices are under a day old
//   soldbest a craft is only "best" when its sales are known, and its profit counts from the usual price, not one lone listing above it:
//            Craft finder, recipe pages and the Recipes list; the opened recipe says one thing about its sales (22 Dec, board)
//   selltime  "Time to sell" follows the table tested on 4.7 million sales; sold a day is the lower of TSM's average and our own count (22 Dec)
//   deals     Flips and deals: a deal follows the rule tested on real sales, says cost and possible gain, never on old prices (22 Dec, board)
//   cheapstack  20 cheap pieces of a material save no more than those 20: leveling plans, trends, Craft finder's batch, Mat timing (23 Dec, board)
//   slowprices  prices held back 15 s, or failing once: no November price or ranking on 13 pages, the page says so and fills in (22 Dec, board)
//   phonefit what opens on a phone fits it (Craft finder's recipe, the shopping list), quest, item and recipe pages line up (22 Dec)
//   looks    item links show the game tooltip, an open card stands out from the cards behind, Who's leveling numbers in one strip (8 Dec)
//   home     the home page's All tools cards (5 Dec): one per tool in the side menu, each with its fact, no text cut off
//   wl60     the Warlock guide's level 60 builds (16 Dec): 51 points each on Forever's row rules, a reason per point, same build in the Talent planner
//   crest    every tool page: its icon in the gold ring by the title, the faded zone art behind it and never over it (5 Dec)
//   gearbar  Gear upgrades: every row the same height, the jump bar is solid and never covers what you scroll to (5 Dec)
//   phoneinputs  phone level boxes are 40 px like the controls beside them (22 Dec)
//   bronze   no dark text on a bronze or gold chosen button (3 Dec, Level route part tabs)
//   who      Who plays (5 Dec): the census by faction, class, race and level, filters in the address, your file marks you
//   aibots   AI crawlers kept off the site (16 Dec): robots.txt lists src/aibots.js, the Worker answers them 403 on its own
//            routes; plain pages never run the Worker (16 Dec outage: free plan cap); browsers, search engines, jobs get in
//   cguide   class leveling guides (16 Dec): a talent every level, notes only once you have the spell, no trainer rank of a talent you lack, Keep up card, city teleports and race spells per faction, pet ranks a beast
//            teaches, level and faction in the address, linked in every page's menu, fits a phone
//   sides    every list of trainers and sellers has both sides (Horde, Alliance), or says why not; small places of 23 Dec (names cut, words touching)
//   answerfirst  phones: the first useful row is on the first screen (700 px), settings fold into one line that says what is on, own prices a quiet link
//   lastpick the Level route page shows the last race and class you picked, however slow the earlier one's file is (22 Dec)
//   rares    Rares (5 Dec): numbered pins match the list, a picked rare shows every spot and its own loot and stays after a
//            reload, the New in Forever filter, loot search across zones, a zone with no map yet shows its spots on a grid, fits a phone
//   hands    one hand against two (22 Dec): a one-hander and an off-hand item are weighed together against a two-hander, with
//            the partner in your bags named; the same words and gain on Items, Best gear by level, Dungeons, Rares, Gear upgrades
// Synthetic save files only (the repo is public): nothing of a real player's is used.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', 'public');
// the Guide's people whose real spot is off their zone map (out at sea): may sit past the map's edge; "seaspots" checks them
const SEA = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, 'data/guide-npc-spots.json'), 'utf8'))).filter(k => !k.startsWith('_')));
const fails = [];
const fail = (check, page, msg) => { fails.push(`${check} ${page}: ${msg}`); console.log(`  ✗ ${check} ${page}: ${msg}`); };
const ok = (check, page, msg) => console.log(`  ✓ ${check} ${page}${msg ? ': ' + msg : ''}`);

// ---- a tiny static server for public/ (what the Worker serves, minus its own routes) ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.zip': 'application/zip', '.txt': 'text/plain', '.xml': 'text/xml' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (/^\/quest\/\d+(\/[^/]*)?$/.test(p)) p = '/quest/index.html';   // the Worker's own quest page route
      if (/^\/(item|recipe)\/\d/.test(p)) p = '/' + p.split('/')[1] + '/';   // the Worker serves these from the list page's shell
      let f = path.join(ROOT, p);
      if (!f.startsWith(ROOT)) { rsp.writeHead(403); return rsp.end(); }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) { const pg = !path.extname(p) && !p.startsWith('/api/'); rsp.writeHead(404, pg ? { 'content-type': 'text/html' } : {}); return rsp.end(pg ? fs.readFileSync(path.join(ROOT, '404.html')) : 'not found'); }   // a page: the site's own 404 page, as the Worker does
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

// ---- synthetic save files ----
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'site-check-'));
const WTF = path.join(TMP, 'WTF'), CHAR_SV = path.join(WTF, 'Account', 'TEST', 'Realm', 'Testchar', 'SavedVariables');
fs.mkdirSync(CHAR_SV, { recursive: true });
fs.mkdirSync(path.join(WTF, 'Account', 'TEST', 'SavedVariables'), { recursive: true });
const snapText = t => `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 20,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = ${t},\n` +
  `["quests"] = {\n["done"] = {\n783,\n789,\n},\n["log"] = {\n},\n["inLog"] = 0,\n["logTime"] = ${t},\n["doneTime"] = ${t},\n},\n}\n`;
const guideText = t => `JunhotsGuideCharDB = {\n["name"] = "Testchar",\n["t"] = ${t},\n}\n`;
function writeSaves(round) {
  const t = 1795000000 + round * 3600, when = new Date(Date.now() - (20 - round) * 60000);
  for (const [n, txt] of [['GearSnapshot.lua', snapText(t)], ['JunhotsGuide.lua', guideText(t)]]) {
    const f = path.join(CHAR_SV, n); fs.writeFileSync(f, txt); fs.utimesSync(f, when, when);
  }
}
const SINGLE = path.join(TMP, 'GearSnapshot.lua');
// for the "fixed" checks: a character with a worn item and two professions, and the same file saved during a loading screen
const gearText = (t, blank) => `GearSnapshotDB = {\n["name"] = "Testchar",\n["realm"] = "${blank ? '' : 'Forever'}",\n["level"] = 40,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = ${t},\n` +
  (blank ? `["gear"] = {\n},\n` : `["talents"] = {\n},\n["gear"] = {\n[9] = {\n["id"] = 6550,\n["name"] = "Soldier's Wristguards",\n},\n},\n` +
  `["skills"] = {\n["Tailoring"] = 300,\n["Enchanting"] = 120,\n},\n["recipes"] = {\n["Tailoring"] = {\n["rank"] = 300,\n["max"] = 300,\n["t"] = ${t},\n["known"] = {\n[2385] = "Brown Linen Vest",\n},\n},\n` +
  `["Enchanting"] = {\n["rank"] = 120,\n["max"] = 150,\n["t"] = ${t},\n["known"] = {\n[7418] = "Enchant Bracer - Minor Health",\n},\n},\n},\n`) + `}\n`;
const GEAR = path.join(TMP, 'gear', 'GearSnapshot.lua'), BLANK = path.join(TMP, 'blank', 'GearSnapshot.lua');
fs.mkdirSync(path.dirname(GEAR)); fs.mkdirSync(path.dirname(BLANK));
fs.writeFileSync(GEAR, gearText(1795100000)); fs.writeFileSync(BLANK, gearText(1795200000, true));
// Gear Snapshot 1.16: the spec comes from our own Junhots Gear (a bear druid picked with /jgear spec), not Forever Leveling BiS (drop plan step 6)
const GSPEC = path.join(TMP, 'gspec', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(GSPEC));
fs.writeFileSync(GSPEC, gearText(Math.floor(Date.now() / 1000) - 600).replace('["class"] = "WARLOCK",\n["race"] = "Orc",', '["class"] = "DRUID",\n["race"] = "Tauren",\n["addon"] = "1.16",\n["spec"] = "bear",\n["specFrom"] = "gear-you",'));
// jj Snapshot 1.21 (22 Dec): the last gear piece taken off (["bare"]); Tailoring dropped, its recipe book set aside
// (["recipesOld"]); and NOPROF: the last profession dropped too, so no skills and no recipes at all.
const S121 = (n, edit) => { const f = path.join(TMP, 's121-' + n, 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(f)); fs.writeFileSync(f, edit(gearText(1795300000))); return f; };
const TBOOK = /\["Tailoring"\] = \{[\s\S]*?\n\},\n\},\n/, EBOOK = /\["Enchanting"\] = \{[\s\S]*?\n\},\n\},\n/;
// (the realm is always blank on Forever)
const BARE = S121('bare', t => t.replace('["realm"] = "Forever"', '["realm"] = ""').replace(/\["gear"\] = \{[\s\S]*?\n\},\n\},\n/, '["gear"] = {\n},\n["bare"] = true,\n'));
const DROPPED = S121('dropped', t => t.replace('["Tailoring"] = 300,\n', '').replace(TBOOK, '').replace('["recipes"] = {', '["recipesOld"] = {\n' + TBOOK.exec(t)[0] + '},\n["recipes"] = {'));
const NOPROF = S121('noprof', t => t.replace('["Tailoring"] = 300,\n["Enchanting"] = 120,\n', '').replace('["recipes"] = {', '["recipesOld"] = {').replace(/\}\n$/, '["recipes"] = {\n},\n}\n'));
fs.writeFileSync(SINGLE, snapText(1795000000));
// Dungeons Tier 0: a level 58 Warlock wearing Dreadmist Mask, Bracers and Belt, the Robe in the bags; an alt's bank has
// Dreadmist Wraps (binds when equipped: counts) and Dreadmist Mantle (binds on pickup: an alt can't pass it over, so it doesn't)
const TIER0 = path.join(TMP, 'tier0', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(TIER0));
fs.writeFileSync(TIER0, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 58,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795300000,\n` +
  `["gear"] = {\n[1] = {\n["id"] = 16698,\n},\n[9] = {\n["id"] = 16703,\n},\n[6] = {\n["id"] = 16702,\n},\n},\n` +
  `["bags"] = {\n["chars"] = {\n["Testchar-"] = {\n["name"] = "Testchar",\n["bags"] = {\n[16700] = 1,\n},\n},\n["Altchar-"] = {\n["name"] = "Altchar",\n["bank"] = {\n[16701] = 1,\n[16705] = 1,\n},\n},\n},\n},\n}\n`);
// Jun's character at level 60 (8 Dec: Home still said "Warlock 35, Level 35 to 60" from a level typed once), and the same
// character's blank save from a loading screen, which must not undo it
const L60 = path.join(TMP, 'l60', 'GearSnapshot.lua'), L60B = path.join(TMP, 'l60b', 'GearSnapshot.lua');
fs.mkdirSync(path.dirname(L60)); fs.mkdirSync(path.dirname(L60B));
fs.writeFileSync(L60, gearText(1795600000).replace('["level"] = 40,', '["level"] = 60,'));
fs.writeFileSync(L60B, gearText(1795600100, true).replace('["level"] = 40,', '["level"] = 0,').replace('["class"] = "WARLOCK",\n', ''));
// gathering map: a character with Herbalism 150 and Mining 80
const GATHER = path.join(TMP, 'gather', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(GATHER));
fs.writeFileSync(GATHER, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 30,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795300000,\n["gear"] = {\n},\n["skills"] = {\n["Herbalism"] = 150,\n["Mining"] = 80,\n},\n}\n`);
// a level 15 Orc with Ragefire Chasm quests: one done, one in the log, one ready to hand in (Dungeons "Ready?", 5 Dec)
const DUNQ = path.join(TMP, 'dunq', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(DUNQ));
// wearing a plain Aboriginal Robe and Subterranean Cape (a Ragefire Chasm drop), nothing on the wrists or in the hands
fs.writeFileSync(DUNQ, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 15,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795300000,\n["gear"] = {\n[5] = {\n["id"] = 14120,\n},\n[15] = {\n["id"] = 14149,\n},\n[16] = {\n["id"] = 1928,\n},\n},\n` +
  `["quests"] = {\n["done"] = {\n5723,\n},\n["log"] = {\n{\n["id"] = 5722,\n},\n{\n["id"] = 5728,\n["ready"] = true,\n},\n},\n["inLog"] = 2,\n["logTime"] = 1795300000,\n["doneTime"] = 1795300000,\n},\n` +
  // your loot log (Gear Snapshot 1.9+): Bazzalan looted 4 times, Satyrskin Cloak seen twice, Linen Cloth (white) and a cape off another boss's list
  // bags (Gear Snapshot 1.7+): Robe of Evocation (an upgrade whatever the scores: every stat of a robe with none) and Satyrskin Cloak already in this character's bags, Chasm Walkers and Crystalline
  // Cuffs (soulbound: an upgrade an alt can't pass over, so it stays "for you") in an alt's bank
  `["bags"] = {\n["chars"] = {\n["Testchar-"] = {\n["name"] = "Testchar",\n["bags"] = {\n[273005] = 1,\n[14150] = 1,\n},\n},\n["Altchar-"] = {\n["name"] = "Altchar",\n["bank"] = {\n[273007] = 1,\n[14148] = 1,\n},\n},\n},\n},\n` +
  `["loot"] = {\n["m"] = {\n[11519] = {\n["n"] = 4,\n["c"] = 120,\n["i"] = {\n[273005] = 2,\n[2589] = 3,\n[14149] = 1,\n},\n},\n},\n},\n}\n`);
// a level 40 Warlock with no points in Demonology (Class macros: a talent macro it can't have greys out, 5 Dec)
const TALF = path.join(TMP, 'talf', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(TALF));
fs.writeFileSync(TALF, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 40,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795400000,\n["gear"] = {\n},\n` +
  `["talents"] = {\n{\n["points"] = 31,\n},\n{\n["points"] = 0,\n},\n{\n["points"] = 0,\n},\n},\n}\n`);
// the same level 40 Warlock on Gear Snapshot 1.15, which saves each talent (idea 38, 5 Dec): by spell id on Forever, by name on other clients.
// Affliction 7 (Improved Corruption 5, Suppression 2), Demonology 17 with Fel Domination (needs Master Summoner 2/2 on Forever), Destruction 0
const TALX = path.join(TMP, 'talx', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(TALX));
fs.writeFileSync(TALX, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 40,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795400100,\n["addon"] = "1.15.1",\n["gear"] = {\n},\n` +
  `["talents"] = {\n{\n["points"] = 7,\n["t"] = {\n[17810] = 5,\n[18174] = 2,\n},\n},\n` +
  `{\n["points"] = 17,\n["t"] = {\n[18694] = 3,\n[18697] = 5,\n["Improved Voidwalker"] = 3,\n[18731] = 3,\n["Master Summoner"] = 2,\n[18708] = 1,\n},\n},\n{\n["points"] = 0,\n},\n},\n}\n`);
// the same file with Master Summoner missing: the planner can't place Fel Domination, so "Your build" must say a point didn't fit
const TALY = path.join(TMP, 'taly', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(TALY));
fs.writeFileSync(TALY, fs.readFileSync(TALX, 'utf8').replace('["Master Summoner"] = 2,\n', '').replace('["points"] = 17,', '["points"] = 15,'));
// a level 57 Warlock with Jun's 5 Dec gear spell power (Shadow Bolt check): 166 Shadow + 116 all spells + 7 spell damage = 289 Shadow damage
const SPF = path.join(TMP, 'spf', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(SPF));
fs.writeFileSync(SPF, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 57,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795500000,\n["gear"] = {\n` +
  `[1] = {\n["id"] = 14281,\n["stats"] = {\n["armor"] = 56,\n["shasplpwr"] = 93,\n},\n},\n[5] = {\n["id"] = 1,\n["stats"] = {\n["shasplpwr"] = 73,\n["splpwr"] = 60,\n},\n},\n` +
  `[7] = {\n["id"] = 2,\n["stats"] = {\n["splpwr"] = 56,\n["spldmg"] = 7,\n["firsplpwr"] = 23,\n["splheal"] = 9,\n},\n},\n},\n` +
  `["talents"] = {\n{\n["points"] = 17,\n},\n{\n["points"] = 31,\n},\n{\n["points"] = 0,\n},\n},\n}\n`);
// the same Warlock with Gear Snapshot 1.15's own tooltips: Jun's in-game Shadow Bolt Rank 8 (567 to 596, 2.9 sec cast, 315 Mana)
const SPT = path.join(TMP, 'spt', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(SPT));
fs.writeFileSync(SPT, fs.readFileSync(SPF, 'utf8').replace('["time"] = 1795500000,', '["time"] = 1795500100,\n["addon"] = "1.15",\n["tips"] = {\n[11660] = {\n["d"] = "Sends a shadowy bolt at the enemy, causing 567 to 596 Shadow damage.",\n["c"] = 2900,\n["m"] = 315,\n},\n},'));
// a level 12 Warlock holding Felweaver's Staff and nothing else (Rares: loot that's an upgrade for you, 5 Dec)
const UPF = path.join(TMP, 'upf', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(UPF));
fs.writeFileSync(UPF, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = 12,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795400000,\n["gear"] = {\n[16] = {\n["id"] = 284287,\n["name"] = "Felweaver's Staff",\n},\n},\n}\n`);
// an upgrade you already own (board, 5 Dec): bags on this character and another one, added to a game file
const bagsLua = (own, alt) => `["bags"] = {\n["chars"] = {\n["Testchar-Forever"] = {\n["name"] = "Testchar",\n["realm"] = "Forever",\n["bags"] = {\n${own.map(i => `[${i}] = 1,\n`).join('')}},\n},\n` +
  (alt ? `["Altchar-Forever"] = {\n["name"] = "Altchar",\n["realm"] = "Forever",\n["bags"] = {\n${alt.map(i => `[${i}] = 1,\n`).join('')}},\n},\n` : '') + `},\n},\n`;
const withBags = (text, own, alt) => text.replace(/\}\n$/, bagsLua(own, alt) + '}\n');
const OWNF = n => { const f = path.join(TMP, 'own' + n, 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(f), { recursive: true }); return f; };
// Rares: Shal'ma's Shawl in your bags, Geolord's Mitts (binds when equipped) on Altchar
const UPF2 = OWNF('r'); fs.writeFileSync(UPF2, withBags(fs.readFileSync(UPF, 'utf8'), [286746], [284323]));
// Waylaid Crates: 25 Tin Ore in the bags (fills Apprentice Ore's Tin Ore bundle), 5 Copper Ore in the bank
const CRATES = path.join(TMP, 'crates', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(CRATES));
fs.writeFileSync(CRATES, `GearSnapshotDB = {\n["name"] = "Testchar",\n["realm"] = "Forever",\n["level"] = 30,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = 1795300000,\n["gear"] = {\n},\n` +
  `["bags"] = {\n["chars"] = {\n["Testchar-Forever"] = {\n["name"] = "Testchar",\n["realm"] = "Forever",\n["bags"] = {\n[2771] = 25,\n},\n["bank"] = {\n[2770] = 5,\n},\n},\n},\n},\n}\n`);
{ const d = new Date(Date.now() - 86400e3); fs.utimesSync(SINGLE, d, d); }   // (the older file of the 24 Nov check)

const meta = pg => pg.evaluate(() => { try { return JSON.parse(localStorage.getItem('ws.files') || '{}'); } catch (e) { return {}; } });
const toastText = pg => pg.evaluate(() => { const t = document.querySelector('#wsToast'); return t && !t.hidden ? t.textContent : ''; });
const clearToast = pg => pg.evaluate(() => { const t = document.querySelector('#wsToast'); if (t) { t.textContent = ''; t.hidden = true; } });
const menuOpen = pg => pg.evaluate(() => { const p = document.querySelector('#wsPop'); return !!p && !p.hidden; });
// Like a visitor: close the menu if it is open (Esc), then open it with the "Load game files" button. Never reuse an open
// menu: the 4 Dec bug only showed on the SECOND open (two copies of site.js, one opened the menu and the other shut it).
async function openMenu(pg) {
  if (await menuOpen(pg)) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(150); }
  if (await menuOpen(pg)) { await pg.mouse.click(5, 895); await pg.waitForTimeout(150); }
  const b = pg.locator('[data-ws-files]:visible').first();
  if (!await b.count()) return false;
  await b.click(); await pg.waitForTimeout(250);
  return menuOpen(pg);
}
async function choose(pg, locator, files) {
  // 10 s: a busy machine can take over 4 s to open the picker; a failed click must not leave the wait unhandled
  const w = pg.waitForEvent('filechooser', { timeout: 10000 });
  try { await locator.click(); } catch (e) { w.catch(() => {}); throw e; }
  const ch = await w; await ch.setFiles(files);
}
// a page that redraws when the site's auction prices land (window.wsAhFed, site.js) has had that redraw: wait for it, then
// until nothing is drawn again for `quiet` ms (22 Dec, live: Profession leveling draws again ~0.4 s and ~1.7 s after the prices)
async function settled(pg, quiet = 1500, ms = 15000) {
  await pg.evaluate(([q, t]) => new Promise(done => {
    const end = Date.now() + t; let last = Date.now();
    const mo = new MutationObserver(ms => { if (ms.some(m => m.addedNodes.length)) last = Date.now(); });
    const fin = () => { mo.disconnect(); done(); };
    Promise.race([window.wsAhFed || null, new Promise(r => setTimeout(r, t))]).then(() => {
      last = Date.now(); mo.observe(document.body, { childList: true, subtree: true });
      const iv = setInterval(() => { if (Date.now() - last >= q || Date.now() > end) { clearInterval(iv); fin(); } }, 100);
    });
  }), [quiet, ms]).catch(() => {});
}
// phones and tablets keep the settings in one folded line (check `answerfirst`): open it before a check uses one
const unfold = pg => pg.evaluate(() => { const b = document.querySelector('.ws-fb'); if (b && b.offsetHeight && !document.documentElement.classList.contains('ws-fold-on')) b.click(); });
// Dungeons: pick a race (and class) and wait until the page is drawn for it. It draws once that character's route file is
// here, so a fixed 300 ms read the old faction's quests on a slow line (22 Dec, live: Upper Blackrock Spire's Alliance chain
// for an Orc, then a redraw under the next click)
async function pickChar(pg, race, cls) {
  await unfold(pg);
  if (race) await pg.selectOption('#race', race);
  if (cls) await pg.selectOption('#cls', cls);
  const at = () => pg.evaluate(() => { const v = i => document.getElementById(i).value; return (document.getElementById('rt').dataset.id || '').endsWith('-' + v('race') + '-' + v('cls')); });
  if (!await until(pg, at, 15000)) throw new Error('Dungeons: not drawn for ' + [race, cls].filter(Boolean).join(' ') + ' after 15 s');
}
async function until(pg, fn, ms = 6000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await pg.waitForTimeout(150); } return false; }

function pages() {
  const out = [''];
  for (const d of fs.readdirSync(ROOT)) {
    if (['assets', 'data', 'downloads', 'admin'].includes(d)) continue;
    if (fs.existsSync(path.join(ROOT, d, 'index.html'))) out.push(d + '/');
  }
  return out;
}

(async () => {
  let srv = null, BASE = process.env.BASE;
  if (!BASE) { srv = await serve(); BASE = `http://127.0.0.1:${srv.address().port}/`; }
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  // on the live site too, a check that answers /api with 404 means "there are no prices" (site.js: a page of the live site goes on waiting for them)
  { const make = browser.newContext.bind(browser); browser.newContext = async o => { const c = await make(o); await c.addInitScript(() => { window.wsNoPrices = 1; }); return c; }; }
  const newPage = async o => {   // o: another window, e.g. { viewport: { width: 390, height: 844 } }
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o });
    const pg = await ctx.newPage();
    pg.errs = []; pg.missing = [];
    pg.on('pageerror', e => pg.errs.push(e.message.slice(0, 200)));
    // a page's own file that is not there (Level route's upgrade arrow was a 404 for a week, 27 Nov - 4 Dec)
    pg.on('response', r => { const u = r.url(); if (r.status() === 404 && u.startsWith(BASE) && !/\/api\//.test(u)) pg.missing.push(u.slice(BASE.length - 1)); });
    await pg.addInitScript(() => { window.__chg = {}; document.addEventListener('change', e => { const t = e.target; if (t && t.type === 'file' && t.id) window.__chg[t.id] = (window.__chg[t.id] || 0) + 1; }, true); });
    // the site's own price feeds are not part of these checks
    await pg.route(/\/api\//, r => r.fulfill({ status: 404, body: '' }));
    return pg;
  };
  const list = pages();

  // ---- errors: every page opens cleanly ----
  console.log('errors: every page opens with no script errors');
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    // the style rules' pictures load only when something uses them: ask for every url() in the page's own styles
    const urls = await pg.evaluate(() => { const out = new Set(); for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; }
      for (const r of rules) { const t = r.cssText || ''; for (const m of t.matchAll(/url\(["']?(\/[^"')]+)["']?\)/g)) out.add(m[1]); } } return [...out]; });
    for (const u of urls) { const st = await pg.evaluate(async u => { try { return (await fetch(u, { method: 'HEAD' })).status; } catch (e) { return 0; } }, u); if (st === 404) pg.missing.push(u + ' (style)'); }
    // each shared script once (4 Dec: Level route listed site.js twice, so "Load game files" worked once per refresh)
    const twice = await pg.evaluate(() => ['site.js', 'npc.js', 'search.js'].filter(f => document.querySelectorAll(`script[src$="/assets/${f}"]`).length > 1));
    if (twice.length) pg.errs.push('loads ' + twice.join(', ') + ' more than once');
    pg.errs.length ? fail('errors', '/' + p, pg.errs.join(' | ')) : pg.missing.length ? fail('errors', '/' + p, 'missing files: ' + [...new Set(pg.missing)].slice(0, 5).join(', ')) : ok('errors', '/' + p);
    await pg.context().close();
  }

  // ---- shards: AH history in 100 small files per house (6 Dec, phone speed): the price job splits it, the Worker stores and serves
  // one shard by path, and the shards together are the full history row for row (pages fall back to the full file) ----
  {
    console.log('shards: price job history shards -> Worker -> same rows as the full history');
    const { execFileSync } = require('child_process'), zlib = require('zlib'), os = require('os');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shards-'));
    // synthetic history for two houses (no real data): 300 items, 14 days, some empty fields like the real file
    execFileSync('python3', ['-c', `
import sys, json; sys.path.insert(0, ${JSON.stringify(__dirname)}); import blizzard_prices as B
snap, out = 1796526303, ${JSON.stringify(tmp)}
secs = []
for h in (113, 114):
    hist = {i * 37 + h: {2520 + d: [100 * i + d, (200 * i + d) if d % 3 else None, i % 7, d % 4 or None, 0, None] for d in range(14 if i % 5 else 3)} for i in range(1, 301)}
    last = {5: (2495, 700), 6: (2510, 900), 37 + h: (2520, 1)}
    B.keep_last(last, hist, 2533)   # 5 is 38 days old: gone; 6 stays; 37 + h has a newer price
    secs.append((h, B.history_text(snap, h, hist, None, last)))
open(out + '/full.json', 'w').write(json.dumps(dict((str(h), t) for h, t in secs)))
open(out + '/s.bin', 'wb').write(B.shard_bundle('us', snap, [(h, B.shard_texts(snap, h, t)) for h, t in secs]))
`]);
    const full = JSON.parse(fs.readFileSync(path.join(tmp, 'full.json'), 'utf8')), bin = fs.readFileSync(path.join(tmp, 's.bin'));
    fs.copyFileSync(path.join(__dirname, '..', 'src', 'bliz.js'), path.join(tmp, 'bliz.mjs'));   // as .mjs: no module-type warning
    const W = await import(require('url').pathToFileURL(path.join(tmp, 'bliz.mjs')).href);
    const kv = {}, env = { WOW: {
      getWithMetadata: async (k, o) => { const v = kv[k]; return v ? { value: (o && o.type) === 'arrayBuffer' ? v.buf : { cancel: async () => {} }, metadata: v.meta } : { value: null, metadata: null }; },
      put: async (k, buf, o) => { kv[k] = { buf, meta: o.metadata }; } } };
    const ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
    const st = await W.storeBundle({ arrayBuffer: async () => ab }, env, new URL('https://x/api/admin/bliz?r=us&k=s'));
    const bad = await W.storeBundle({ arrayBuffer: async () => ab.slice(0, 40000) }, env, new URL('https://x/api/admin/bliz?r=us&k=s'));
    const errs = [];
    for (const h of ['113', '114']) {
      const rows = [];
      for (let s = 0; s < 100; s++) {
        const res = await W.shard(env, 'us', h, s);
        if (!res || res.headers.get('x-as-of') !== '1796526303') { errs.push(h + '/' + s + ' missing'); continue; }
        const t = zlib.gunzipSync(Buffer.from(await res.arrayBuffer())).toString(), L = t.split('\n').filter(Boolean);
        if (!/^#1796526303,\d+,\d+$/.test(L[0]) || +L[0].split(',')[2] !== L.length - 1 || L.slice(1).some(l => +l.split(',')[1] % 100 !== s)) errs.push(h + '/' + s + ' wrong rows');
        rows.push(...L.slice(1));
      }
      const all = full[h].split('\n').slice(1).filter(Boolean), want = all.filter(l => l[0] === 'h'), old = all.filter(l => l[0] !== 'h').join('|');
      if (old !== 'o,6,2510:900') errs.push(h + ': last prices up to 30 days: ' + old.slice(0, 80));
      if (rows.slice().sort().join('\n') !== want.slice().sort().join('\n')) errs.push(h + ': shards != full history (' + rows.length + ' vs ' + want.length + ' rows)');
    }
    const none = await W.shard(env, 'us', '999', 3), off = await W.shard(env, 'us', '113', 100);
    st.status === 200 && st.body.houses === 2 && bad.status === 400 && !none && !off && !errs.length
      ? ok('shards', 'price job + /api/blizhs', '2 houses × 100 shards, merged = the full history row for row; an item gone from it keeps its last price 30 days (one row, only in the full file); a cut upload is refused; unknown house or shard 100 = none')
      : fail('shards', 'price job + /api/blizhs', JSON.stringify({ st, bad: bad.status, none: !!none, off: !!off, errs: errs.slice(0, 5) }));
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // ---- sold: the price job's sold count (ground truth from a player's own auctions, 2 + 6 Dec): an item with a random "of the X"
  // that sold is not read as taken down because another "of the X" copy was cheaper or listed again ----
  {
    const { execFileSync } = require('child_process');
    const got = execFileSync('python3', ['-c', `
import sys, json; sys.path.insert(0, ${JSON.stringify(__dirname)}); import blizzard_prices as B
v = lambda prev, cur: [r[4] for r in sorted((lambda L: (B.sold_units(prev, cur, L), L)[1])([]))]
print(json.dumps([
  v({1: (10086, 1, 10799, 3, (7,)), 2: (10086, 1, 9000, 3, (6,))}, {2: (10086, 1, 9000, 3, (6,))}),
  v({1: (10086, 1, 10799, 3, (6,)), 2: (10086, 1, 9000, 3, (6,))}, {2: (10086, 1, 9000, 3, (6,))}),
  v({1: (4088, 1, 22000, 3, (100,))}, {9: (4088, 1, 21000, 3, (200,))}),
  v({1: (4088, 1, 22000, 3, (100,))}, {9: (4088, 1, 21000, 3, (100,))}),
  v({1: (4306, 20, 200, 3)}, {1: (4306, 15, 200, 3)}),
  v({1: (4306, 20, 200, 1)}, {})]))`]).toString().trim();
    const want = JSON.stringify([['sold'], ['cheaper'], ['sold'], ['relist'], ['part'], ['out']]);
    JSON.stringify(JSON.parse(got)) === want ? ok('sold', 'price job sold_units', 'other "of the X" copies never hide a sale; same copy = cheaper / relist; part; out')
      : fail('sold', 'price job sold_units', got + ' (want ' + want + ')');
  }

  // ---- address: the site's address is set once, in site.json (23 Dec), so a move to another address is a small change ----
  // Scripts and jobs read it there; the Worker's route and every address in the built pages must be the same one.
  {
    console.log('address: set once, in site.json');
    const REPO = path.join(ROOT, '..'), read = f => fs.readFileSync(path.join(REPO, f), 'utf8'), bad = [];
    const site = JSON.parse(read('site.json')).url, host = new URL(site).host;
    if (site !== 'https://' + host) bad.push('site.json: want https://<host> and nothing after it, got ' + site);
    if (!read('wrangler.jsonc').includes('{ "pattern": "' + host + '", "custom_domain": true }')) bad.push('wrangler.jsonc: no route for ' + host);
    // code and jobs: no address of ours typed in (whole-line comments may name it)
    const walkA = d => fs.readdirSync(path.join(REPO, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walkA(d + '/' + e.name) : /\.(js|cjs|mjs|py|yml)$/.test(e.name) ? [d + '/' + e.name] : []);
    const typed = new RegExp('https?://' + host.replace(/\./g, '\\.') + '(?![\\w.-])');
    for (const f of [...walkA('src'), ...walkA('scripts'), ...walkA('.github/workflows')])
      read(f).split('\n').forEach((l, i) => { if (typed.test(l) && !/^\s*(#|\/\/|\*)/.test(l)) bad.push(f + ':' + (i + 1) + ': the address is typed in, read site.json instead'); });
    // the built pages: canonical and link preview addresses, the page list, robots.txt
    let n = 0;
    const own = (f, got) => { n++; if (got !== site && !got.startsWith(site + '/')) bad.push(f + ': ' + got + ' is not on ' + site); };
    const pages = fs.readdirSync(ROOT, { withFileTypes: true }).filter(e => e.isDirectory() && fs.existsSync(path.join(ROOT, e.name, 'index.html'))).map(e => e.name + '/index.html').concat('index.html');
    for (const f of pages) for (const m of fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/<link rel="canonical" href="([^"]*)"|<meta property="og:(?:url|image)" content="([^"]*)"/g)) own('public/' + f, m[1] || m[2]);
    for (const m of read('public/sitemap.xml').matchAll(/<loc>([^<]*)</g)) own('public/sitemap.xml', m[1]);
    const sm = /^Sitemap: (.*)$/m.exec(read('public/robots.txt')); own('public/robots.txt', sm ? sm[1] : '(no Sitemap line)');
    if (n < 1000) bad.push('only ' + n + ' addresses found in the pages and the page list');
    bad.length ? fail('address', 'whole site', bad.length + ' wrong: ' + bad.slice(0, 8).join('; ')) : ok('address', 'whole site', n + ' addresses in the pages, all on ' + site);
  }

  // ---- brand: the site is jjWoW and the addons are "jj X" (Jun 21 Dec: "jjWoW", to match jjPoE2 and jjTrader) ----
  // The old names must not come back on any page or script: header/footer/title "junhots", "junhots WoW tools",
  // "Junhots Guide/Gear/Travel/..." and "Gear Snapshot". Old Updates entries keep the names they had then.
  // "junhots" stays only where it means Jun (footer credit, Twitch/YouTube/X) and in the address wow.junhots.com.
  {
    console.log('brand: jjWoW on every page, no old names');
    const OLD = /<b>junhots<\/b>|junhots WoW (Forever )?tools|· junhots(?=[<"'])|\bJunhots (Guide|Travel|Map|Market|Gear|Pets|Recipes|Snapshot)\b|\bGear Snapshot\b/;
    const files = [];
    const walkB = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name);
      if (e.isDirectory()) walkB(f); else if (/\.(html|js)$/.test(e.name)) files.push(f); } };
    walkB(ROOT);
    const bad = [];
    for (const f of files) {
      const rel = path.relative(ROOT, f).split(path.sep).join('/');
      if (rel === 'updates/index.html') continue;   // history: old entries keep their names (chrome checked below)
      const m = fs.readFileSync(f, 'utf8').match(OLD);
      if (m) bad.push(rel + ': "' + m[0] + '"');
    }
    const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), upd = fs.readFileSync(path.join(ROOT, 'updates/index.html'), 'utf8');
    const brand = h => /<meta property="og:site_name" content="jjWoW">/.test(h) && /<span class="t"><svg class="ws-wm"[^>]*>.*?<\/svg><small>WoW Forever tools<\/small>/.test(h) && /· jjWoW<\/title>/.test(h) && !/<b>junhots<\/b>|junhots WoW tools/.test(h);
    // the logo (Jun picked it 22 Dec): one accent token --jj drives the wordmark and must match the tab icon, so a colour
    // switch is one line in site.css plus ACCENT in build_site.py; no page keeps the old shield crest
    const css = fs.readFileSync(path.join(ROOT, 'assets/site.css'), 'utf8'), jj = css.match(/--jj:\s*(#[0-9a-f]{6})/gi) || [];
    const fav = fs.readFileSync(path.join(ROOT, 'favicon.svg'), 'utf8'), acc = jj.length === 1 && jj[0].split(/:\s*/)[1].toLowerCase();
    if (jj.length !== 1) bad.push('assets/site.css: --jj must be set once (the logo accent), found ' + jj.length);
    else if (!fav.toLowerCase().includes(acc)) bad.push('favicon.svg: its colour is not the --jj accent ' + acc + ' (change ACCENT in build_site.py too)');
    for (const f of files) { const t = fs.readFileSync(f, 'utf8');
      if (/class="ws-brand"/.test(t) && !/class="ws-brand"[^>]*><img class="ws-mark"[^>]*><span class="t"><svg class="ws-wm"/.test(t)) { bad.push(path.relative(ROOT, f) + ': side menu has no jjWoW logo'); break; } }
    // every page's tab title ends with the site's name (22 Dec: 19 pages said only "· WoW Forever"), the quest, item and recipe pages'
    // titles too, which the Worker and the page scripts write
    for (const f of files) { const rel = path.relative(ROOT, f).split(path.sep).join('/'), t = fs.readFileSync(f, 'utf8');
      const ti = /\.html$/.test(f) && /class="ws-brand"/.test(t) && (t.match(/<title>([^<]*)<\/title>/) || [])[1];
      if (ti && !/· jjWoW$/.test(ti)) bad.push(rel + ': the tab title "' + ti + '" lacks "· jjWoW"'); }
    for (const f of ['src/quest.js', 'src/dbpage.js', 'public/assets/quest.js', 'public/assets/db.js']) {
      const t = fs.readFileSync(path.join(ROOT, '..', f), 'utf8');
      if (/· WoW Forever'/.test(t) || !/· WoW Forever · jjWoW'/.test(t)) bad.push(f + ': a page title without "· jjWoW"'); }
    if (/linearGradient|#dc9d48/.test(fav)) bad.push('favicon.svg: still the old shield crest');
    bad.length ? fail('brand', bad[0].split(':')[0], bad.length + ' file(s) still show an old name, e.g. ' + bad.slice(0, 3).join('; ') + ' (jjWoW, "jj Guide", "jj Snapshot"...)')
      : !brand(home) || !brand(upd) ? fail('brand', '/', 'home or Updates page lost the jjWoW header, title or link-preview name')
      : ok('brand', '/', files.length + ' pages and scripts say jjWoW and "jj X", none says the old names');
  }

  // ---- lookfix: the designer's four look fixes Jun approved 21 Dec (#7 #12 #14 #15) must not come back undone ----
  // #12 header buttons square-ish (6 px, not a 99 px pill); #15 no eyebrow over the home title and the tool group labels
  // in sentence case; #7 route stop numbers are plain numbers (no circle, no fill); #14 the Dungeons / Far-off switches
  // have no pill wrapper and the route form labels sit in a 52 px column on phones.
  {
    console.log('lookfix: header buttons, home group labels, stop numbers, route form');
    const css = fs.readFileSync(path.join(ROOT, 'assets/site.css'), 'utf8');
    const route = fs.readFileSync(path.join(ROOT, 'level-route/index.html'), 'utf8');
    const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const rules = (txt, sel) => { const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
      while ((m = re.exec(txt))) if (m[1].split(',').some(x => sel.test(x.trim()))) out.push(m[1].trim() + ' { ' + m[2].trim() + ' }'); return out; };
    const bad = [];
    if (!rules(css, /^\.ws-acts \.ws-btn$/).some(r => /border-radius:\s*6px/.test(r))) bad.push('#12 .ws-acts .ws-btn lost its 6 px corners (pill is back)');
    const h3 = rules(css, /\.ws-tgrp h3$/);
    if (!h3.length || h3.some(r => /uppercase|letter-spacing:\s*\.[1-9]/.test(r))) bad.push('#15 .ws-tgrp h3 is uppercase or tracked again');
    if (/class="ws-eb"/.test(home)) bad.push('#15 the eyebrow (.ws-eb) is back over the home title');
    const nums = rules(route, /(^|\s)\.stop[^\s]*(\s.*)?\s\.n$|^\.then li \.n$/);
    const circ = nums.filter(r => /border-radius|background:\s*(?!none)|border:\s*\d/.test(r));
    if (circ.length) bad.push('#7 stop numbers have a circle again: ' + circ[0].slice(0, 90));
    if (rules(route, /^\.optsw$/).some(r => /border:|border-radius/.test(r))) bad.push('#14 the Dungeons / Far-off switch has a pill wrapper again');
    if (!/grid-template-columns:\s*52px 1fr/.test(route)) bad.push('#14 route form labels lost the 52 px column on phones');
    bad.length ? fail('lookfix', bad[0].startsWith('#7') || bad[0].startsWith('#14') ? '/level-route/' : '/', bad.join('; '))
      : ok('lookfix', '/', 'header buttons 6 px, plain group labels, no eyebrow, plain stop numbers, no switch pills');
  }

  // ---- aibots: AI crawlers kept off the site (Jun 16 Dec, "the way Wowhead does", as long as nothing breaks) ----
  // robots.txt names every bot in src/aibots.js; on the Worker's own routes (quest/item/recipe/census pages, /api) it
  // answers them 403, while search engines, link previews, browsers, test browsers and our own jobs still get everything.
  // Plain pages must NOT run the Worker: 16 Dec "/*" hit the Workers Free cap (100k requests a day) and took the site down.
  {
    console.log('aibots: AI crawlers blocked, everyone else allowed');
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'aibots.js'), 'utf8');
    const names = [...src.split('export const AI_BOTS = [')[1].split('];')[0].matchAll(/^  '([^']+)',$/gm)].map(m => m[1]);
    const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
    const want = /^User-agent: \*\nAllow: \/$/m.test(robots) && /Sitemap: https:\/\/wow\.junhots\.com\/sitemap\.xml/.test(robots);
    const head = robots.split('Disallow: /\n')[0], missing = names.filter(n => !head.includes('User-agent: ' + n + '\n'));
    for (const b of ['GPTBot', 'ClaudeBot', 'CCBot', 'Google-Extended', 'Applebot-Extended', 'Bytespider', 'Meta-ExternalAgent', 'ChatGPT-User', 'Claude-User', 'Perplexity-User']) if (!names.includes(b)) missing.push(b + ' (not in src/aibots.js)');
    // search engines, link previews and AI search indexers (Jun 16 Dec: AI search results may list the site, not read it)
    const bad = names.filter(n => /googlebot$|bingbot|facebookexternalhit|discord|slack|twitter|duckduckbot$|yandex|^applebot$|searchbot|^perplexitybot$|^youbot$/i.test(n));
    !names.length || missing.length || bad.length || !want ? fail('aibots', '/robots.txt', !names.length ? 'no AI_BOTS list in src/aibots.js'
      : missing.length ? 'missing ' + missing.join(', ') + ' (run scripts/build_site.py)' : bad.length ? 'search/link-preview bot on the block list: ' + bad.join(', ') : 'lost "User-agent: * Allow: /" or the sitemap')
      : ok('aibots', '/robots.txt', names.length + ' AI bots told to stay out, everyone else allowed');
    // the Worker's own test: who is blocked
    const { aiBot } = await import(path.join(__dirname, '..', 'src', 'aibots.js'));
    const req = ua => ({ headers: { get: k => k === 'user-agent' ? ua : null } });
    const BLOCK = ['Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)', 'CCBot/2.0 (https://commoncrawl.org/faq/)',
      'Mozilla/5.0 (compatible; Google-Extended)', 'Mozilla/5.0 (compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)',
      'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
      'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)', 'Scrapy/2.11.2 (+https://scrapy.org)'];
    const ALLOW = ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.6778.33 Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      'Mozilla/5.0 (compatible; Applebot/0.1; +http://www.apple.com/go/applebot)', 'DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
      'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', 'Twitterbot/1.0', 'curl/8.5.0', 'python-requests/2.32.3', 'Python-urllib/3.12', '',
      // AI search indexers: allowed, so AI search results list the site (Jun 16 Dec)
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +Claude-SearchBot@anthropic.com)', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)'];
    const wrong = [...BLOCK.filter(u => !aiBot(req(u), '/')).map(u => 'let in: ' + u.slice(0, 60)), ...ALLOW.filter(u => aiBot(req(u), '/')).map(u => 'blocked: ' + (u || '(no User-Agent)').slice(0, 60))];
    if (aiBot(req(BLOCK[0]), '/robots.txt')) wrong.push('robots.txt blocked for GPTBot (it must be able to read the rules)');
    wrong.length ? fail('aibots', 'src/aibots.js', wrong.join(' | ')) : ok('aibots', 'src/aibots.js', BLOCK.length + ' AI bots get 403; browsers, test browsers, search engines, AI search indexers, link previews, curl, python get in');
    // wrangler.jsonc: the Worker runs only for its own routes; plain pages and files are served without it (request cap)
    const wr = fs.readFileSync(path.join(__dirname, '..', 'wrangler.jsonc'), 'utf8');
    const m = /"run_worker_first":\s*(\[[^\]]*\])/.exec(wr), pats = m ? JSON.parse(m[1]) : [];
    const glob = (g, p) => new RegExp('^' + g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(p);
    const runs = p => pats.some(g => !g.startsWith('!') && glob(g, p)) && !pats.some(g => g.startsWith('!') && glob(g.slice(1), p));
    const MUST = ['/quest/783/a-threat-within', '/item/4306/silk-cloth', '/recipe/2385/brown-linen-vest', '/mat-timing/', '/api/health', '/api/admin/ah', '/assets/char/char3d.js'];
    const SKIP = ['/', '/level-route/', '/gear-upgrades/', '/admin/', '/robots.txt', '/data/updates.json', '/quest/data/index.json', '/item/data/x.json', '/recipe/data/x.json', '/downloads/JunhotsGuide.zip',
      '/favicon.svg', '/assets/og/home.jpg', '/assets/fonts/x.woff2', '/assets/i/abc', '/assets/site.js', '/assets/site.css'];
    const wr2 = [...MUST.filter(p => !runs(p)).map(p => 'Worker skipped for ' + p),
      ...SKIP.filter(p => runs(p)).map(p => 'Worker runs for ' + p + ' (every page/file through the Worker hits the free plan\'s 100k requests a day: site down, 16 Dec)')];
    if (m && /true/.test(m[1])) wr2.push('run_worker_first: true');
    !m ? fail('aibots', 'wrangler.jsonc', 'no run_worker_first list') : wr2.length ? fail('aibots', 'wrangler.jsonc', wr2.join(' | '))
      : ok('aibots', 'wrangler.jsonc', 'Worker only on its own routes; plain pages and files skip it (request cap)');
    // on a real site (preview or live): the Worker really answers
    if (process.env.BASE) {
      const get = async (p, ua) => { try { const r = await fetch(BASE + p, { headers: { 'user-agent': ua }, redirect: 'manual' }); return [r.status, await r.text()]; } catch (e) { return [0, String(e)]; } };
      const live = [];
      for (const [p, ua, want] of [['quest/783/a-threat-within', BLOCK[0], 403], ['item/4306/silk-cloth', BLOCK[1], 403], ['quest/783/a-threat-within', BLOCK[5], 403], ['api/health', BLOCK[2], 403],
          ['robots.txt', BLOCK[0], 200], ['quest/783/a-threat-within', ALLOW[ALLOW.length - 1], 200], ['quest/783/a-threat-within', ALLOW[3], 200], ['item/4306/silk-cloth', ALLOW[4], 200], ['api/health', ALLOW[12], 200]]) {
        const [st, body] = await get(p, ua);
        if (st !== want) live.push('/' + p + ' as ' + ua.slice(0, 40) + ' gave ' + st + ' (want ' + want + ')');
        else if (p === 'robots.txt' && !body.includes('User-agent: GPTBot')) live.push('live robots.txt has no GPTBot line');
      }
      live.length ? fail('aibots', BASE, live.join(' | ')) : ok('aibots', BASE, 'AI bots get 403 on Worker pages, robots.txt readable, Googlebot/Bingbot/python get 200');
    }
  }

  // ---- worker: pages the Cloudflare Worker makes (only on a real site: BASE=<preview or live URL>) ----
  if (process.env.BASE) {
    console.log('worker: quest, item and recipe pages made by the Worker');
    for (const [p, want] of [['quest/783', /\/quest\/783\/[a-z0-9-]+$/], ['quest/4201/the-love-potion', /\/quest\/4201\/the-love-potion$/],
        ['item/4306', /\/item\/4306\/silk-cloth$/], ['recipe/2385/wrong-name', /\/recipe\/2385\/brown-linen-vest$/]]) {
      const pg = await newPage();
      const r = await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
      const h1 = await pg.evaluate(() => { const h = document.querySelector('h1'); return h ? h.textContent.trim() : ''; });
      const why = !r || r.status() !== 200 ? 'status ' + (r && r.status()) : !want.test(new URL(pg.url()).pathname) ? 'ended at ' + pg.url() : !h1 ? 'no title' : pg.errs.length ? pg.errs.join(' | ') : pg.missing.length ? 'missing files: ' + [...new Set(pg.missing)].slice(0, 5).join(', ') : '';
      why ? fail('worker', '/' + p, why) : ok('worker', '/' + p, h1.slice(0, 40));
      await pg.context().close();
    }
    const pg = await newPage(), r = await pg.goto(BASE + 'quest/99999999/none', { waitUntil: 'load' });
    r && r.status() === 404 ? ok('worker', '/quest/99999999', 'unknown quest gives 404') : fail('worker', '/quest/99999999', 'unknown quest gave ' + (r && r.status()));
    const r2 = await pg.goto(BASE + 'item/99999999/none', { waitUntil: 'load' });
    r2 && r2.status() === 404 ? ok('worker', '/item/99999999', 'unknown item gives 404') : fail('worker', '/item/99999999', 'unknown item gave ' + (r2 && r2.status()));
    await pg.context().close();
  }

  // ---- reload: menu Pick WTF folder, 3 rounds with newer files ----
  console.log('reload: on every page with the menu, close and reopen it and Pick WTF folder 3 times, no page refresh');
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    if (!await pg.locator('[data-ws-files]:visible').count()) { await pg.context().close(); continue; }   // (pages without the button)
    let last = null, good = 0;
    for (let i = 1; i <= 3; i++) {
      writeSaves(i); await clearToast(pg);
      if (!await openMenu(pg)) { fail('reload', '/' + p, i === 1 ? 'the Load game files menu did not open' : `round ${i}: the menu did not open again after it was closed`); break; }
      try { await choose(pg, pg.locator('#wsPop label:has([data-ws-dir])'), WTF); } catch (e) { fail('reload', '/' + p, `round ${i}: the folder picker did not open`); break; }
      const loaded = await until(pg, async () => / loaded/.test(await toastText(pg)) && (await meta(pg)).snap && (await meta(pg)).snap.mod !== last);
      if (!loaded) { fail('reload', '/' + p, `round ${i}: nothing loaded (toast: "${await toastText(pg)}")`); break; }
      last = (await meta(pg)).snap.mod; good++;
    }
    if (good === 3) ok('reload', '/' + p, 'menu closed and reopened, Pick WTF folder x3');
    await pg.context().close();
  }

  // ---- reload: the menu redrawn while the picker was open ----
  {
    const p = 'level-route/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    writeSaves(5); await openMenu(pg);
    const w = pg.waitForEvent('filechooser', { timeout: 10000 });
    await pg.locator('#wsPop label:has([data-ws-dir])').click();
    const ch = await w;
    // the menu closes and opens again (redrawn) before the visitor picks the folder
    const b = pg.locator('[data-ws-files]:visible').first(); await b.click(); await pg.waitForTimeout(150); await b.click(); await pg.waitForTimeout(150);
    await ch.setFiles(WTF);
    (await until(pg, async () => / loaded/.test(await toastText(pg)))) ? ok('reload', '/' + p, 'pick after the menu was redrawn') : fail('reload', '/' + p, 'a pick made while the menu was redrawn loaded nothing');
    await pg.context().close();
  }

  // ---- reload: the menu's single-file Load, same file twice, menu closed in between, every page ----
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    if (!await pg.locator('[data-ws-files]:visible').count()) { await pg.context().close(); continue; }
    let good = 0;
    for (let i = 1; i <= 2; i++) {
      await clearToast(pg);
      if (!await openMenu(pg)) { fail('reload', '/' + p, `single file round ${i}: the menu did not open`); break; }
      await pg.evaluate(() => { const d = document.querySelector('#wsPop details.ws-single'); if (d) d.open = true; });
      try { await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), SINGLE); } catch (e) { fail('reload', '/' + p, `single file round ${i}: no picker`); break; }
      if (await until(pg, async () => /Your character/.test(await toastText(pg)))) good++; else { fail('reload', '/' + p, `single file round ${i}: nothing loaded`); break; }
      // the note's dot says it worked: no tick beside it, and no file name (board 22 Dec)
      const note = await toastText(pg); if (!/^Your character is loaded[.,]/.test(note) || /[✓✗]|\.lua/.test(note)) { fail('reload', '/' + p, 'the note after loading: "' + note + '"'); break; }
    }
    if (good === 2) ok('reload', '/' + p, 'single-file Load x2, same file');
    await pg.context().close();
  }

  // ---- reload: every page's own Load buttons, same file twice ----
  const OWN = ['file', 'gearfile', 'knownFile', 'bagFile', 'questieFile', 'spfFile', 'guideFile', 'snapFile'];
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    const ids = await pg.evaluate(OWN => OWN.filter(id => { const i = document.getElementById(id); return i && i.type === 'file' && document.querySelector(`label[for="${id}"]`); }), OWN);
    for (const id of ids) {
      const lab = pg.locator(`label[for="${id}"]:visible`).first();
      if (!await lab.count()) continue;
      let n = 0;
      for (let i = 1; i <= 2; i++) {
        try { await choose(pg, pg.locator(`label[for="${id}"]:visible`).first(), SINGLE); } catch (e) { break; }
        await pg.waitForTimeout(400);
        n = await pg.evaluate(id => window.__chg[id] || 0, id);
      }
      n >= 2 ? ok('reload', '/' + p, `own Load #${id} x2, same file`) : fail('reload', '/' + p, `own Load #${id}: the same file picked twice loaded ${n} time(s)`);
    }
    await pg.context().close();
  }

  // ---- reload: linked WoW folder (Chrome), Refresh 3 times ----
  {
    const p = 'level-route/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' });
    const put = async (round) => pg.evaluate(async ([s, g]) => {
      const root = await navigator.storage.getDirectory();
      let d = await root.getDirectoryHandle('WTF', { create: true });
      for (const n of ['Account', 'TEST', 'Realm', 'Testchar', 'SavedVariables']) d = await d.getDirectoryHandle(n, { create: true });
      for (const [n, t] of [['GearSnapshot.lua', s], ['JunhotsGuide.lua', g]]) { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(t); await w.close(); }
    }, [snapText(1795000000 + round * 3600) + '-- ' + 'x'.repeat(round), guideText(1795000000 + round * 3600)]);
    let good = 0;
    try {
      await put(0);
      await pg.evaluate(async () => {
        const h = await (await navigator.storage.getDirectory()).getDirectoryHandle('WTF');
        await new Promise((res, rej) => { const r = indexedDB.open('ws-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'key' });
          r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); t.objectStore('files').put({ key: 'dir', handle: h, name: 'WTF' }); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; }; });
        localStorage.setItem('ws.dir', 'WTF');
      });
      await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(1500);
      let last = ((await meta(pg)).snap || {}).size;
      for (let i = 1; i <= 3; i++) {
        await put(i); await clearToast(pg); await openMenu(pg);
        const r = pg.locator('#wsPop [data-ws-refresh]');
        if (!await r.count()) { fail('reload', '/' + p, 'linked folder: no Refresh button'); break; }
        await r.click();
        if (!await until(pg, async () => / loaded/.test(await toastText(pg)) && ((await meta(pg)).snap || {}).size !== last)) { fail('reload', '/' + p, `linked folder Refresh round ${i}: nothing new loaded (toast: "${await toastText(pg)}")`); break; }
        last = (await meta(pg)).snap.size; good++;
      }
    } catch (e) { fail('reload', '/' + p, 'linked folder: ' + e.message.slice(0, 120)); }
    if (good === 3) ok('reload', '/' + p, 'linked folder Refresh x3');
    // 2 Dec: with a linked folder every page visit read and stored the files again (slow pages); a visit stores only
    // files that changed since the last one
    if (good === 3) {
      const at = ((await meta(pg)).snap || {}).at;
      await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(1500);
      const same = ((await meta(pg)).snap || {}).at === at;
      await put(9); await pg.goto(BASE + 'enchants/', { waitUntil: 'load' });
      const newer = await until(pg, async () => ((await meta(pg)).snap || {}).at !== at);
      same && newer ? ok('fixed', '/gear-upgrades/', 'linked folder: a visit re-reads only changed files (2 Dec: every page was slow)') :
        fail('fixed', '/gear-upgrades/', same ? 'linked folder: a changed file was not picked up on the next page' : 'linked folder: unchanged files were read and stored again on a page visit (2 Dec)');
    }
    await pg.context().close();
  }

  // ---- worn: what players really wear, on Enchants (24 Dec): the Worker keeps the last good count, and the page's numbers add up ----
  console.log('worn: the weekly count of worn enchants');
  {
    const os = require('os'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'worn-')); fs.copyFileSync(path.join(__dirname, '..', 'src', 'worn.js'), path.join(tmp, 'worn.mjs'));
    const W = await import(require('url').pathToFileURL(path.join(tmp, 'worn.mjs')).href), kv = {}, env = { WOW: {
      getWithMetadata: async k => kv[k] ? { value: { cancel: async () => {} }, metadata: kv[k].m } : { value: null, metadata: null }, get: async k => kv[k] ? kv[k].v : null, put: async (k, v, o) => { kv[k] = { v, m: o && o.metadata }; } } };
    const K = ['WARRIOR', 'PALADIN', 'HUNTER', 'ROGUE', 'PRIEST', 'SHAMAN', 'MAGE', 'WARLOCK', 'DRUID'], e = {}; for (let i = 0; i < 25; i++) e['Enchant Test - ' + i + '|BACK|' + i] = [0, 1];
    // a made-up count: 50 players in every class and band, all bands alike, all Horde but the paladins; 25 of 50 rogues of 60 wear Crusader, 10 of 50 everybody Minor Stamina on the wrist
    e['Enchant Weapon - Crusader|WEAPON|1900'] = [3 * 6 + 5, 25]; e['Enchant Bracer - Minor Stamina|WRIST|41'] = [...Array(54).keys()].flatMap(i => [i, 10]);
    e['Rugged Armor Kit|CHEST|8490'] = [...Array(54).keys()].flatMap(i => [i, 10]); e['Rugged Armor Kit|LEGS|8490'] = [...Array(54).keys()].flatMap(i => [i, 5]);
    const count = (at, n) => ({ at, days: 14, n, classes: K, bands: [[10, 19], [20, 29], [30, 39], [40, 49], [50, 59], [60, 60]], seen: Array(54).fill(50), weight: Array(54).fill(100), horde: Array(54).fill(100).fill(0, 6, 12), e });
    const put = (j, k = 'e') => W.storeWorn({ text: async () => typeof j === 'string' ? j : JSON.stringify(j) }, env, new URL('https://x/api/admin/worn?k=' + k)).then(r => r.status);
    const got = [await put(count('2026-12-24', 2700)), await put(count('2026-12-31', 900)), await put(count('2026-12-17', 2700)), await put('<html>'), await put(count('2026-12-31', 2700), 'x'), await put({ ...count('2026-12-31', 2700), e: {} })], kept = kv['worn:e'].m.at, next = await put(count('2026-12-31', 2500));
    got.join() === '200,409,409,400,400,400' && kept === '2026-12-24' && next === 200 && kv['worn:e'].m.at === '2026-12-31' && kv['worn:e:2026-12-24'] ? ok('worn', '/api/worn', 'a good count is stored; a much smaller, an older, an empty or a broken one is refused and the last good one stays') : fail('worn', '/api/worn', JSON.stringify([got, kept, next, Object.keys(kv)]));
    fs.rmSync(tmp, { recursive: true, force: true });
    // 26 Dec: 50 failed connections of about 8,000 ended the count, nearly every run. Now each is tried again, and the job never starts on a push
    const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'worn_enchants.py'), '--check'], { encoding: 'utf8' }), yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'worn-enchants.yml'), 'utf8');
    g.status === 0 && !/^  push:/m.test(yml) ? ok('worn', 'worn_enchants.py', 'a gap in the connection is waited out, a dead line and "too many calls" end the count') : fail('worn', 'worn_enchants.py', g.status ? (g.stdout + g.stderr).trim().split('\n').pop() : 'the count starts on every pushed branch');
    const pg = await newPage(); await pg.route('**/api/worn', r => r.fulfill({ json: count(new Date().toISOString().slice(0, 10), 2700) })); await pg.goto(BASE + 'enchants/', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => typeof WORN !== 'undefined' && !!WORN && document.querySelectorAll('#next .card').length > 0), 15000);
    const see = () => pg.evaluate(() => { const c = n => { const x = [...document.querySelectorAll('#next .card')].find(x => x.querySelector('.nm').textContent === n); return x ? x.querySelector('.meter b').textContent : ''; }, z = [...document.querySelectorAll('#rows tr')].find(r => /Beastslayer/.test(r.textContent)); return { cru: c('Weapon - Crusader'), sta: c('Bracer - Minor Stamina'), none: z ? [z.querySelector('.rq').textContent, z.querySelector('.rq').title] : [], src: document.querySelector('.wf-credits').textContent, borrowed: /Leveling BiS|of requests/.test(document.body.innerText) || 'W' in D }; });
    const a = await see(); await pg.evaluate(() => document.querySelector('#who [data-v="60"]').click()); const b = await see();
    // "In a month" is no count and says so; every bar is the same length; Spirit on a Warrior on the way up says why (board and designer, 24 Dec)
    const look = await pg.evaluate(() => { const n = () => document.getElementById('wornNote').textContent, c = v => { document.querySelector('#who [data-v="' + v + '"]').click(); return n(); }, m = c('month'), t = c('today'), W = [...document.querySelectorAll('#next .meter .tr')].map(x => Math.round(x.getBoundingClientRect().width));
      const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event(id === 'bisLvl' ? 'input' : 'change', { bubbles: true })); }; set('bisClass', 'WARRIOR'); set('bisSpec', D.classes.find(x => x.key === 'WARRIOR').specs[0].id); set('bisLvl', 40); const b = [...document.querySelectorAll('#bisOut b')].filter(x => /Spirit/.test(x.parentNode.textContent)); return { m, t, W: [...new Set(W)], tip: document.querySelector('#who [data-v="month"]').title, spi: [...document.querySelectorAll('#bisOut b[title]')].map(x => x.title), b: b.length }; });
    /not counted/.test(look.m) && !/^Counted/.test(look.m) && /^Counted from what Horde players wear/.test(look.t) && /look ahead/.test(look.tip) && look.W.length === 1 && look.W[0] >= 40 && (!look.b || /between fights/.test(look.spi[0] || '')) ? ok('worn', '/enchants/', 'In a month says it is no count, bars ' + look.W[0] + ' px each, Spirit says why') : fail('worn', '/enchants/', JSON.stringify(look));
    await pg.click('#who [data-v="60"]');
    await pg.selectOption('#bisClass', 'ROGUE'); await pg.fill('#bisLvl', '60'); const rog = await pg.evaluate(() => [document.getElementById('bisWho').textContent.replace(/\s/g, ' '), document.getElementById('bisOut').innerText.replace(/\s+/g, ' ')]);
    // Horde: 48 cells of 100 (no paladins), rogues of 60 are one of them, half wear Crusader: 1 of 100; at 60 one class of eight: 6 of 100
    a.cru === '1 of 100' && a.sta === '20 of 100' && b.cru === '6 of 100' && b.sta === '20 of 100' && a.none[0] === '0 of 100' && /None of the 2,700 players/.test(a.none[1]) && /2,700 players in guilds, last 14 days/.test(a.src) && !a.borrowed && /100 Rogues at level 60 wear it$/.test(rog[0]) && /Crusader (skill \d+,? ?(hard to get)? ?50|\(50) of 100/.test(rog[1])
      ? ok('worn', '/enchants/', 'worn by 1 of 100, at level 60 by 6 of 100, by 50 of 100 rogues of 60; what nobody wears says so') : fail('worn', '/enchants/', JSON.stringify([a, b, rog]).slice(0, 1500));
    await pg.goto(BASE + 'tailoring-finder/?p=leatherworking', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rows tr.rec').length > 20), 15000);
    await pg.locator('input[type=search]').first().fill('Rugged Armor Kit'); const row = () => pg.evaluate(() => { const r = [...document.querySelectorAll('#rows tr.rec')].find(r => r.innerText.split('\n').some(l => l.trim() === 'Rugged Armor Kit')); if (r) r.click(); return !!r; }); await until(pg, row, 8000); let kit = ''; await until(pg, async () => !!(kit = await pg.evaluate(() => ((document.querySelector('.mvbox') || {}).innerText || '').split('\n').find(l => /players wear it/.test(l)) || '')), 8000);
    kit === '20 of 100 players wear it on their chest.' ? ok('worn', '/tailoring-finder/', 'an armor kit names the piece that has it most: ' + kit) : fail('worn', '/tailoring-finder/', 'armor kit: "' + kit + '"');
    const rec = {}; for (const id of [20034, 13931]) { await pg.goto(BASE + 'recipe/' + id + '/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => { const e = document.getElementById('hdWorn'); return !!e && !e.hidden; }), 10000); rec[id] = await pg.evaluate(() => (document.getElementById('hdWorn') || {}).innerText || ''); }
    /^1 of 100 players wear it, most are Rogues$/.test(rec[20034].trim()) && /^0 of 100 players wear it$/.test(rec[13931].trim()) ? ok('worn', '/recipe/20034/', 'an enchant page has the same number as Enchants, and who wears it') : fail('worn', '/recipe/20034/', JSON.stringify(rec));
    // our server has no count (an empty answer): the page takes the last good one from the site and says when that was
    { const p2 = await newPage(); await p2.route('**/api/worn', r => r.fulfill({ status: 200, contentType: 'application/json', body: '' })); await p2.goto(BASE + 'enchants/', { waitUntil: 'load' }); await until(p2, () => p2.evaluate(() => document.querySelectorAll('#next .card .meter b').length > 0), 15000);
      const e = await p2.evaluate(async () => { const f = await (await fetch('/enchants/data/worn.json')).json(); return { at: f.at === (WORN || {}).at, day: new Date(f.at + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), age: document.getElementById('dataAge').textContent, src: document.getElementById('wornSrc').textContent, cards: document.querySelectorAll('#next .card').length }; });
      e.at && e.cards > 3 && e.age.includes('counted ' + e.day) && e.src.includes('counted ' + e.day) ? ok('worn', '/enchants/', 'an empty answer: the last good count stays, counted ' + e.day) : fail('worn', '/enchants/', 'empty answer: ' + JSON.stringify(e)); await p2.context().close(); }
    // the file on the site is a real count: every class and band known, no share over 100
    const f = await pg.evaluate(async () => { const j = await (await fetch('/enchants/data/worn.json')).json(); return { n: j.n, sum: j.seen.reduce((x, y) => x + y, 0), len: [j.seen.length, j.weight.length, j.horde.length], over: Object.entries(j.e).filter(([k, v]) => v.some((x, i) => i % 2 && x > j.seen[v[i - 1]])).length, w: j.weight.reduce((x, y) => x + y, 0) }; });
    f.n > 2000 && f.n === f.sum && f.len.join() === '54,54,54' && !f.over && f.w > 9000 ? ok('worn', '/enchants/data/worn.json', f.n + ' players, no more wearers than players') : fail('worn', '/enchants/data/worn.json', JSON.stringify(f));
    pg.errs.length && fail('worn', '/enchants/', pg.errs.join(' | ')); await pg.context().close();
  }

  // ---- light: Sell spare mats on a first visit downloads nothing it cannot show yet ----
  console.log('light: Sell spare mats waits for your bags before the heavy downloads');
  {
    const p = 'sell-spare-mats/', pg = await newPage(), heavy = [];
    pg.on('request', r => { if (/\/api\/blizh?\?|\/profession-leveling\//.test(r.url())) heavy.push(r.url().replace(/^https?:\/\/[^/]+/, '')); });
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(2000);
    const frame0 = await pg.evaluate(() => document.querySelectorAll('iframe[src="/profession-leveling/"]').length);
    if (heavy.length || frame0) fail('light', '/' + p, 'first visit (no files) still loads ' + (heavy.join(', ') || 'the planner frame'));
    else ok('light', '/' + p, 'first visit: no planner frame, no price history');
    writeSaves(7); await openMenu(pg);
    try {
      await choose(pg, pg.locator('#wsPop label:has([data-ws-dir])'), WTF);
      const framed = await until(pg, () => pg.evaluate(() => document.querySelectorAll('iframe[src="/profession-leveling/"]').length === 1));
      framed ? ok('light', '/' + p, 'bags loaded: the planner frame starts, once') : fail('light', '/' + p, 'bags loaded but the planner frame never started');
    } catch (e) { fail('light', '/' + p, 'folder pick: ' + e.message.slice(0, 120)); }
    await pg.context().close();
  }
  // the 14 days of AH history (~900 KB a house) only on pages that use them (6 Dec): the item list, Best gear and Waylaid
  // Crates use the hourly prices alone; an item page's price chart asks for the history, and since 22 Dec recipes (profit from the usual price)
  {
    const bad = [];
    for (const [p, want] of [['recipe/2385', true], ['item/', false], ['item/?v=best', false], ['waylaid-crates/', false], ['item/4306', true]]) {
      const pg = await newPage(), got = { raw: 0, hist: 0 };
      pg.on('request', r => { const u = r.url(); if (/\/api\/bliz\?/.test(u)) got.raw++; if (/\/api\/blizhs?[?/]/.test(u)) got.hist++; });
      await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(2500);
      if (!got.raw || !!got.hist !== want) bad.push(p + ' ' + JSON.stringify(got));
      await pg.context().close();
    }
    bad.length ? fail('light', 'AH history', 'history fetched where unused (or missing): ' + bad.join(' | '))
      : ok('light', 'AH history', 'recipe, item list, Best gear, Waylaid Crates: hourly prices only; item page: prices + history');
    // an item page reads only its own history shard (/api/blizhs/<house>/<id % 100>, ~9 KB, not the ~900 KB file); a shard that is
    // missing or older than the hourly prices falls back to the full file, and the 14-day chart draws either way
    const asOf = Math.floor(Date.now() / 1000) - 600, today = Math.floor((asOf - 1577836800) / 86400);
    const rows = `h,4306,` + Array.from({ length: 10 }, (_, k) => `${today - 9 + k}:${900 + k * 20}:${1000 + k * 25}:${40 + k}::`).join(';') + '\n';
    const res = {};
    for (const [name, shard] of [['shard', `#${asOf},113,1\n` + rows], ['stale', `#${asOf - 3600},113,1\n` + rows], ['missing', null]]) {
      const pg = await newPage(), got = { shard: [], full: 0 };
      await pg.route(/\/api\/bliz\?/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: `#${asOf},113,1\ni,4306,1100,40,4\n` }));
      await pg.route(/\/api\/blizh\?/, r => { got.full++; r.fulfill({ status: 200, contentType: 'text/plain', body: `#${asOf},113,1\n` + rows }); });
      await pg.route(/\/api\/blizhs\//, r => { got.shard.push(r.request().url().replace(/^.*\/api\/blizhs\//, '')); shard ? r.fulfill({ status: 200, contentType: 'text/plain', body: shard }) : r.fulfill({ status: 404, body: '' }); });
      await pg.goto(BASE + 'item/4306', { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => !!document.querySelector('#hdPrice svg')), 8000);
      res[name] = { shard: got.shard, full: got.full, chart: await pg.evaluate(() => !!document.querySelector('#hdPrice svg')), errs: pg.errs.length };
      await pg.context().close();
    }
    const okS = res.shard.shard.join() === 'us-113/6' && !res.shard.full && res.shard.chart, okT = res.stale.full === 1 && res.stale.chart, okM = res.missing.full === 1 && res.missing.chart;
    okS && okT && okM && !res.shard.errs && !res.stale.errs && !res.missing.errs
      ? ok('light', '/item/4306', 'price chart from its one history shard (us-113/6), no full file; a stale or missing shard falls back to the full file, chart drawn')
      : fail('light', '/item/4306', 'history shard: ' + JSON.stringify(res));
  }

  // ---- update: the side panel says when a newer addon is out ----
  console.log('update: addon versions and the side panel Update tag');
  {
    const { execFileSync } = require('child_process');
    const vers = {};
    for (const n of ['GearSnapshot', 'JunhotsGuide', 'JunhotsGear']) {
      try {
        const want = JSON.parse(fs.readFileSync(path.join(ROOT, 'downloads', n + '.json'), 'utf8')).addon;
        const toc = execFileSync('unzip', ['-p', path.join(ROOT, 'downloads', n + '.zip'), `${n}/${n}.toc`]).toString();
        const has = (/^## Version:\s*(\S+)/m.exec(toc) || [])[1];
        vers[n] = has;
        want === has ? ok('update', '/downloads/' + n, `${n}.json says ${want}, same as the zip`) : fail('update', '/downloads/' + n, `${n}.json says ${want} but the zip is ${has}`);
      } catch (e) { fail('update', '/downloads/' + n, e.message.slice(0, 120)); }
    }
    const tagFor = async (extra, kind = 'snap', text = snapText(1795000000).replace('GearSnapshotDB = {\n', 'GearSnapshotDB = {\n' + extra)) => {
      const pg = await newPage();
      await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(600);
      const f = path.join(TMP, 'upd', kind === 'snap' ? 'GearSnapshot.lua' : 'JunhotsGuide.lua'); fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, text);
      await openMenu(pg);
      await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
      await choose(pg, pg.locator(`#wsPop label:has([data-ws-kind="${kind}"])`), f);
      await until(pg, async () => / loaded/.test(await toastText(pg)));
      await pg.keyboard.press('Escape');
      await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-fstat a.ws-upd')), 3000);
      const tag = await pg.evaluate(() => { const a = document.querySelector('.ws-fstat a.ws-upd'); return a ? a.getAttribute('href') : ''; });
      await pg.context().close(); return tag;
    };
    const old = await tagFor('');
    old === '/downloads/GearSnapshot.zip' ? ok('update', '/gear-upgrades/', 'a file from an old Gear Snapshot shows Update') : fail('update', '/gear-upgrades/', `no Update tag for an old Gear Snapshot file (got "${old}")`);
    const cur = await tagFor(`\t["addon"] = "${vers.GearSnapshot}",\n`);
    cur === '' ? ok('update', '/gear-upgrades/', 'the newest Gear Snapshot shows no Update') : fail('update', '/gear-upgrades/', 'Update shown although the file is from the newest Gear Snapshot');
    // Jun 5 Dec: "Update" stayed after the new version was installed. The site only sees the save file, so the tag says
    // both ways out (Get / Have it? /reload, load again), and loading the file the new version wrote clears it at once.
    {
      const pg = await newPage();
      await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(600);
      const load = async (ver) => {
        const f = path.join(TMP, 'upd2', ver, 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, snapText(1795000000).replace('GearSnapshotDB = {\n', `GearSnapshotDB = {\n\t["addon"] = "${ver}",\n`));
        await openMenu(pg);
        await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
        await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), f);
        await until(pg, async () => / loaded/.test(await toastText(pg)));
        await pg.keyboard.press('Escape');
      };
      const side = () => pg.evaluate(() => { const a = document.querySelector('.ws-fstat a.ws-upd'), h = document.querySelector('.ws-fstat .ws-updh');
        return { tag: a ? a.textContent : '', hint: h ? h.textContent : '', tip: h ? h.title : '' }; });
      await load('1.14'); await until(pg, async () => !!(await side()).tag, 3000);
      const a1 = await side();
      a1.tag === `jj Snapshot ${vers.GearSnapshot}Get` && /^Have it\? \/reload, load again$/.test(a1.hint) && /\/reload or log out/.test(a1.tip)
        ? ok('update', '/gear-upgrades/', `old file: "${a1.tag.replace(/Get$/, ' [Get]')}" + "${a1.hint}"`) : fail('update', '/gear-upgrades/', 'old file tag: ' + JSON.stringify(a1));
      await load(vers.GearSnapshot); await until(pg, async () => !(await side()).tag, 3000);
      const a2 = await side();
      !a2.tag && !a2.hint ? ok('update', '/gear-upgrades/', `after /reload the new file (${vers.GearSnapshot}) clears the tag on the same page`) : fail('update', '/gear-upgrades/', 'tag stays after loading the new file: ' + JSON.stringify(a2));
      await pg.context().close();
    }
    const g = await tagFor('', 'guide', 'JunhotsGuideCharDB = {\n\t["name"] = "Testchar",\n\t["site"] = {\n\t\t["addon"] = "0.1.0",\n\t},\n}\n');
    g === '/downloads/JunhotsGuide.zip' ? ok('update', '/gear-upgrades/', 'a file from an old Junhots Guide shows Update') : fail('update', '/gear-upgrades/', `no Update tag for an old Junhots Guide file (got "${g}")`);
  }

  // ---- snapoff: Jun 16 Dec, "after I uploaded the files 'Your character' is still 6th". Gear Snapshot was unticked in
  //      AddOns, so /reload wrote every other file but not it. A file of ours a day+ behind the others says so in place. ----
  console.log('snapoff: an addon of ours that stopped saving says it looks turned off');
  {
    const pane = async (snapAgeDays) => {
      const pg = await newPage();
      await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(600);
      const now = Date.now() / 1000, dir = path.join(TMP, 'snapoff', String(snapAgeDays)); fs.mkdirSync(dir, { recursive: true });
      const gs = path.join(dir, 'GearSnapshot.lua'), jg = path.join(dir, 'JunhotsGuide.lua');
      fs.writeFileSync(gs, snapText(Math.round(now - snapAgeDays * 86400)));
      fs.writeFileSync(jg, 'JunhotsGuideCharDB = {\n\t["name"] = "Testchar",\n}\n');
      fs.utimesSync(gs, now - snapAgeDays * 86400, now - snapAgeDays * 86400); fs.utimesSync(jg, now, now);
      for (const [kind, f] of [['snap', gs], ['guide', jg]]) {
        await openMenu(pg);
        await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
        await choose(pg, pg.locator(`#wsPop label:has([data-ws-kind="${kind}"])`), f);
        await until(pg, async () => / loaded/.test(await toastText(pg)));
        await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
      }
      await pg.waitForTimeout(400);
      const r = await pg.evaluate(() => { const row = [...document.querySelectorAll('.ws-fstat div')].find(d => /Your character/.test(d.textContent)), h = document.querySelector('.ws-fstat .ws-off');
        return { old: !!row && row.classList.contains('old'), hint: h ? h.textContent : '', tip: h ? h.title : '', cut: h ? h.scrollWidth > h.clientWidth + 1 || h.getBoundingClientRect().height > 30 : false }; });
      await pg.context().close(); return r;
    };
    const a = await pane(10);
    a.old && /jj Snapshot/.test(a.hint) && /AddOns/.test(a.hint) && /\/reload/.test(a.hint) && /turned off/.test(a.tip) && !a.cut
      ? ok('snapoff', '/gear-upgrades/', `Gear Snapshot 10 days behind the Guide file: "${a.hint}"`) : fail('snapoff', '/gear-upgrades/', 'no "looks off" line for a Gear Snapshot file behind the others: ' + JSON.stringify(a));
    const b = await pane(0);
    !b.old && !b.hint ? ok('snapoff', '/gear-upgrades/', 'both files fresh: no "looks off" line') : fail('snapoff', '/gear-upgrades/', '"looks off" shown with fresh files: ' + JSON.stringify(b));
  }

  // ---- names: the junk-name filter never drops a real quest (board 5 Dec, after "test" took The Test of Skulls and
  //      "^z+[A-Z]" with ignore-case took every quest starting with Z) ----
  console.log('names: the quest junk filter drops only dev entries');
  {
    // quest_pages.py lists every quest it leaves out that Blizzard's Forever data has; each must carry an explicit dev tag
    // (<NYI>, REUSEME ...): plain words are never enough, since real quests are called "Test of Lore" or "Zombie Juice"
    const DR = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/dropped-quests.json'), 'utf8')).quests;
    const TAG = /<[A-Z]{2,}>|^\[|\bNYI\b|REUSEME|DEPRECATED|^Deprecated\b|\bPlaceholder\b|\bUNUSED\b|\((test|old)\)|^zz|\bPH\b|\bQA\b|\bDEV\b|\bDNT\b|\bTMP\b|^OLD\b/i;
    const bad = (DR || []).filter(r => !TAG.test(r[1] || ''));
    DR && !bad.length ? ok('names', 'scripts/data/dropped-quests.json', `${DR.length} quests left out, every one a dev entry ("<NYI> A Blessing of Light", "REUSEME")`)
      : fail('names', 'scripts/data/dropped-quests.json', 'a real quest is left out: ' + JSON.stringify(bad.slice(0, 8)));
    const Q = {};
    for (let n = 0; n < 100; n++) Object.assign(Q, JSON.parse(fs.readFileSync(path.join(ROOT, 'quest/data/q' + String(n).padStart(2, '0') + '.json'), 'utf8')));
    const want = { 158: 'Zombie Juice', 7003: 'Zapped Giants', 6861: "Zinfizzlex's Portable Shredder Unit", 6582: 'The Test of Skulls, Scryer' };
    const lost = Object.entries(want).filter(([i, n]) => !Q[i] || Q[i].n !== n).map(([, n]) => n);
    !lost.length ? ok('names', 'quest data', 'Zombie Juice, Zapped Giants, Zinfizzlex\'s Portable Shredder Unit and The Test of Skulls have pages')
      : fail('names', 'quest data', 'missing: ' + lost.join(', '));
    // the same outcome for the Level route (and the Guide addon, built from its files): every quest with a page is in its quest list
    const QA = JSON.parse(fs.readFileSync(path.join(ROOT, 'level-route/data/quests-all.json'), 'utf8')).q, noRoute = Object.keys(Q).filter(i => !QA[i]);
    !noRoute.length ? ok('names', 'level-route quests-all.json', `all ${Object.keys(Q).length} quests with a page are in the Level route's quest list`)
      : fail('names', 'level-route quests-all.json', noRoute.length + ' quests with a page missing from the route list: ' + noRoute.slice(0, 8).map(i => Q[i].n).join(', '));
  }

  // ---- sweep: data accuracy on every quest, item, recipe and NPC (board sweep 12 Dec): no link to a page that isn't there,
  //      no map that isn't there, no spot off its map, no item without its icon ----
  console.log('sweep: every link, map, map spot and icon in the quest, item, recipe and NPC data');
  {
    const rd = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
    const shardsOf = (dir, l) => { const o = {}; for (let n = 0; n < 100; n++) Object.assign(o, rd(`${dir}/data/${l}${String(n).padStart(2, '0')}.json`)); return o; };
    const Q = shardsOf('quest', 'q'), I = shardsOf('item', 'i'), R = shardsOf('recipe', 'r');
    const QI = rd('quest/data/index.json').q, II = rd('item/data/index.json').i;
    const MAPS = new Set(fs.readdirSync(path.join(ROOT, 'level-route/data/maps')).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)));
    const MINI = rd('level-route/data/maps/mini.json').um, NPCMAP = new Set(fs.readdirSync(path.join(ROOT, 'assets/npc/map')).map(f => f.slice(0, -5)));
    // 1. a quest's chain links go to quests with a page (Furen's Armor, Khan Shaka, Arena Grandmaster and A Bubbling Cauldron
    //    aren't in Blizzard's Forever data, so 12 quests linked to a 404)
    const deadQ = [];
    for (const [id, q] of Object.entries(Q)) {
      for (const k of ['pa', 'po', 'nx', 'pv']) for (const p of q[k] || []) if (!QI[p[0]]) deadQ.push(`${q.n} ${k} → ${p[1]}`);
      for (const r of q.ch || []) if (!QI[r[0]]) deadQ.push(`${q.n} chain → ${r[1]}`);
    }
    !deadQ.length ? ok('sweep', 'quest data', `every chain link of ${Object.keys(Q).length} quests opens a quest page`)
      : fail('sweep', 'quest data', deadQ.length + ' chain links to quests with no page: ' + deadQ.slice(0, 6).join('; '));
    // 2. every place on a quest page has its zone map (Deadwind Pass had none: the Craftsman's Writ hand-ins showed a black box)
    //    and every spot sits inside its map
    const noMap = [], offMap = [];
    const walk = (x, id) => {
      if (Array.isArray(x)) { x.forEach(v => walk(v, id)); return; }
      if (!x || typeof x !== 'object') return;
      if (x.um && typeof x.x === 'number' && x.x >= 0) {
        if (!MAPS.has(String(x.um)) || !MINI[x.um]) noMap.push(`${Q[id].n}: ${x.z || x.um}`);
        if (!(x.x > 0 && x.x < 100 && x.y > 0 && x.y < 100) && !SEA.has(x.n)) offMap.push(`${Q[id].n}: ${x.n} ${x.x},${x.y}`);
      }
      for (const v of Object.values(x)) walk(v, id);
    };
    for (const id in Q) walk(Q[id], id);
    !noMap.length ? ok('sweep', 'quest data', 'every quest giver, hand-in and objective place has its zone map') : fail('sweep', 'quest data', noMap.length + ' places with no zone map: ' + [...new Set(noMap)].slice(0, 6).join('; '));
    !offMap.length ? ok('sweep', 'quest data', 'every quest spot is inside its map') : fail('sweep', 'quest data', offMap.length + ' spots off the map: ' + offMap.slice(0, 6).join('; '));
    // 3. NPC cards: every spot inside its zone map, and the zone's small map is there
    const N = rd('data/npcs.json'), npcBad = [];
    for (const [id, n] of Object.entries(N.n)) for (const s of n[3]) {
      if (s[1] == null || s[1] < 0) continue;
      const z = N.z[s[0]];
      if (!z) { npcBad.push(`${n[0]}: zone ${s[0]} unknown`); continue; }
      if (!(s[1] > 0 && s[1] < 100 && s[2] > 0 && s[2] < 100) && !SEA.has(n[0])) npcBad.push(`${n[0]}: ${z[0]} ${s[1]},${s[2]}`);
      if (z[1] && !NPCMAP.has(String(z[1]))) npcBad.push(`${n[0]}: ${z[0]} map missing`);
    }
    const dw = Object.values(N.z).find(z => z[0] === 'Deadwind Pass');
    // a quest's giver and taker stand where their own card says, and are not the other side's (24 Dec: Storm, Earth, and Fire, Alliance, was handed in to a Horde shaman; Ansirem's card had his old spot)
    for (const q of Object.values(Q)) for (const w of [q.s, q.t]) {
      const n = w && w.k === 'n' && N.n[w.id]; if (!n) continue;
      if (q.f && n[2] && !n[2].includes(q.f) && !(n[2] === 'H' && w.n === 'Orgrul')) npcBad.push(`${q.n}: ${w.n} is the other side's`);
      const at = n[3].filter(s => (N.z[s[0]] || [])[0] === w.z);
      if (w.x && at.length && !at.some(s => Math.abs(s[1] - w.x) + Math.abs(s[2] - w.y) <= 3)) npcBad.push(`${q.n}: ${w.n} at ${w.x}, ${w.y}, the card says ${at[0].slice(1, 3)}`);
    }
    !npcBad.length && dw && dw[1] ? ok('sweep', 'data/npcs.json', `${Object.keys(N.n).length} NPCs: every spot inside its zone map; Deadwind Pass has its map`)
      : fail('sweep', 'data/npcs.json', JSON.stringify({ bad: npcBad.slice(0, 6), deadwind: dw }));
    // 4. every item link on item and recipe pages opens an item page (1,368 "Comes in" links went to 149 boxes with no page:
    //    Sturdy Junkbox, the Darkmoon prizes...); and no "Item 23567": a recipe with a material the game took out can't be made (recipe_mats.py GONE)
    const deadI = [], isCard = x => Array.isArray(x) && x.length >= 4 && Number.isInteger(x[0]) && typeof x[1] === 'string' && Number.isInteger(x[2]) && x[2] >= 0 && x[2] <= 7 && typeof x[3] === 'string';
    const walkI = (x, from) => {
      if (isCard(x)) { if (!II[x[0]]) deadI.push(`${from} → ${x[1]}`); return; }
      if (Array.isArray(x)) x.forEach(v => walkI(v, from)); else if (x && typeof x === 'object') for (const v of Object.values(x)) walkI(v, from);
    };
    for (const r of Object.values(I)) walkI(r, r.n);
    for (const r of Object.values(R)) walkI(r, r.n);
    const box = I[16884];
    !deadI.length && box && (box.in || []).length ? ok('sweep', 'item + recipe data', `every item link opens an item page; Sturdy Junkbox has its page with ${box.inn || box.in.length} things inside`)
      : fail('sweep', 'item + recipe data', JSON.stringify({ dead: deadI.length, first: deadI.slice(0, 6), junkbox: !!box }));
    // 5. icons and names: every item page and every item on a quest page has its icon (White Bandit Mask, Farholde Keep Tabard had none)
    const noIc = Object.entries(II).filter(([, v]) => !v[0] || !v[2]).map(([i, v]) => v[0] || i);
    for (const q of Object.values(Q)) {
      for (const o of q.o || []) if (o.k === 'i' && !o.ic) noIc.push(`${q.n}: ${o.n}`);
      for (const k of ['rc', 'rg']) for (const c of q[k] || []) if (!c[3]) noIc.push(`${q.n}: ${c[1]}`);
    }
    !noIc.length ? ok('sweep', 'item + quest data', `all ${Object.keys(II).length} items and every quest item have a name and an icon`) : fail('sweep', 'item + quest data', noIc.length + ' with no icon or name: ' + noIc.slice(0, 6).join('; '));
    // 6. the outcome on the page: a Deadwind Pass hand-in draws its map; a box's page lists what's inside, each a link
    const pg = await newPage(), miss = [];
    pg.on('response', r => { if (r.status() === 404) miss.push(r.url()); });
    await pg.goto(BASE + 'quest/94337/', { waitUntil: 'load' });
    const drawn = await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('img, image')].some(e => /maps\/1430\.webp/.test(e.getAttribute('src') || e.getAttribute('href') || ''))), 8000);
    await pg.waitForTimeout(600);
    drawn && !miss.some(u => /1430/.test(u)) ? ok('sweep', '/quest/94337/', 'the Deadwind Pass hand-in shows its zone map') : fail('sweep', '/quest/94337/', JSON.stringify({ drawn, miss }));
    await pg.goto(BASE + 'item/16884/sturdy-junkbox', { waitUntil: 'load' });
    const inside = await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('h2, h3, .hd-bh, b')].some(e => /^What's inside/.test(e.textContent.trim()))), 8000);
    const links = await pg.$$eval('a.hd-il', as => as.length);
    inside && links >= 10 ? ok('sweep', '/item/16884/', `Sturdy Junkbox lists what's inside (${links} item links)`) : fail('sweep', '/item/16884/', JSON.stringify({ inside, links }));
    // 7. Dungeon Set 2 is Forever's own (26 Dec): the piece says who gives it and sells it, and when; a druid's hand-in lets you choose a box; Classic's piece sends you to Forever's
    const textOf = async (p, re) => { await pg.goto(BASE + p, { waitUntil: 'load' }); await until(pg, async () => re.test(await pg.evaluate(() => document.body.innerText)), 8000); return pg.evaluate(() => document.body.innerText); };
    const own2 = await textOf('item/226905/', /Just Compensation/), old2 = await textOf('item/22070/', /This is Classic's piece/), to2 = await pg.$$eval('a[href*="/item/"]', as => as.map(a => a.getAttribute('href')).filter(h => /\/item\/2269(0[5-9]|1[0-2])/.test(h)).length);
    const box2 = await textOf('quest/84163/', /Gloves and Belt Set/), boxes = (box2.match(/[A-Z][a-z']+ Gloves and Belt Set/g) || []).filter((x, k, l) => l.indexOf(x) === k);
    const bad2 = [/Just Compensation/.test(own2) || 'no quest on 226905', /Only after your last Dungeon Set 2 quest/.test(own2) && /\b2\s+vendors sell it/.test(own2) && !/Kor'kron Elite/.test(own2) && /Deathmist Raiment/.test(own2) || 'no seller on 226905', /This is Classic's piece/.test(old2) && !/Upgrade for you/.test(old2) && to2 > 0 || 'no way from 22070', boxes.length === 4 && /Feral DPS/.test(box2) && !!(await pg.$('a.hq-rw[href="/item/227337"]')) || 'boxes: ' + boxes].filter(x => x !== true);
    // (board 26 Dec) a giver counts once, whatever number of quests he has; a quest's box is no "Junk"; Classic's pieces stand in no list beside Forever's of the same name
    const IT = Object.assign({}, ...Array.from({ length: 100 }, (_, n) => JSON.parse(fs.readFileSync(path.join(ROOT, `item/data/i${String(n).padStart(2, '0')}.json`), 'utf8')))), QR = Object.assign({}, ...Array.from({ length: 100 }, (_, n) => JSON.parse(fs.readFileSync(path.join(ROOT, `quest/data/q${String(n).padStart(2, '0')}.json`), 'utf8'))));
    const wrongG = Object.values(IT).filter(x => { const by = {}; ((x.src || {}).q || []).forEach(r => { const s = (QR[r[0]] || {}).s || {}; (by[r[1]] = by[r[1]] || []).push(s.n ? s.n + s.z : r[0]); }); return Object.entries(by).some(([k, l]) => l.length > 1 && ((x.gv || {})[k] || 0) < new Set(l).size); });
    if (!/2 givers/.test(own2) || wrongG.length) bad2.push('givers: ' + (own2.match(/\d+ givers/) || 'none') + ', ' + wrongG.length + ' items wrong, e.g. ' + wrongG.slice(0, 3).map(x => x.n));
    const ibox = await textOf('item/227337/', /Feralheart Girdle/); if (!/Quest box/.test(ibox) || /Junk|What it's for|Open it/.test(ibox) || !/What's inside/.test(ibox)) bad2.push('the box page: ' + ibox.slice(0, 200));
    const twice = Object.values(IT).filter(x => x.fv && !(II[x.id] || [])[12]); if (twice.length || !(II[226905] || [])[8]) bad2.push(twice.length + " of Classic's pieces in the Items list"); const names2 = {}; Object.entries(II).forEach(([i, v]) => { if (!v[12] && /^Deathmist |^Feralheart /.test(v[0])) names2[v[0]] = (names2[v[0]] || 0) + 1; }); if (Object.keys(names2).length !== 40 || Object.values(names2).some(n => n > 1)) bad2.push('Deathmist and Feralheart in the Items list: ' + JSON.stringify(names2));
    // (board 26 Dec) every piece of a box is found by the Items list's "in a box", and its page names the box's quest: "vendor" alone read as "buy it at the end"
    const S2 = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/set2.json'), 'utf8')), inBox = Object.values(S2.v).flat().filter(v => v.box).flatMap(v => v.p.slice(1).flat()), noBit = inBox.filter(i => !(II[i][8] & 16)), noQ = inBox.filter(i => !((IT[i].src.ct || [])[0] || [])[5]);
    const bp = await textOf('item/226803/', /Comes in/); if (noBit.length || noQ.length || !/Guardian's Boots, Legs, and Shoulders Set\s+From Anthion's Parting Words/.test(bp)) bad2.push('pieces of a box: ' + noBit.length + ' not under "in a box", ' + noQ.length + ' without its quest; ' + (bp.match(/Comes in[^]{0,120}/) || ''));
    bad2.length ? fail('sweep', 'Dungeon Set 2', bad2.join('; ')) : ok('sweep', 'Dungeon Set 2', "Forever's piece has its quest and its sellers, a druid chooses one of 4 boxes, Classic's piece leads to Forever's");
    await pg.close();
  }

  // ---- quests: the Quests page lists every quest, its filters work and stay in the address, your game file marks done ----
  console.log('quests: the Quests list, its filters and your done quests');
  // on a phone the class names and zones of the list each stand on one line, and a long name keeps its class under it (23 Dec: 8 px in, "Elwynn / Forest" back under its dot)
  { const ph = await newPage({ viewport: { width: 390, height: 844 } }); await ph.goto(BASE + 'quest/', { waitUntil: 'load' }); await until(ph, () => ph.evaluate(() => document.querySelectorAll('#hqList td.nm em.cl').length > 9), 8000);
    const r = await ph.evaluate(() => { const L = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }, bad = [], z = new Set();
      document.querySelectorAll('#hqList tbody tr').forEach(t => { const a = t.querySelector('td.nm a'), c = t.querySelector('td.nm em'), w = t.querySelector('td.zn');   // the first small word under the name: the class, or during a holiday "Winter Veil" before it (26 Dec: the gift quests of Christmas Day)
        if (!a || !w) return;
        if (c && Math.abs(L(c).left - L(a).left) > 0.6) bad.push(a.textContent + ': ' + c.textContent + ' ' + (L(c).left - L(a).left).toFixed(1) + ' px in'); if (c && L(c).top < L(a).bottom - 4) bad.push(a.textContent + ': class over the name');
        const g = document.createRange(); g.selectNodeContents(w.lastChild); [...g.getClientRects()].forEach(q => z.add(Math.round(q.left))); });
      z.add(Math.round(L(document.querySelector('#hqList th [data-s="w"]')).left)); if (z.size > 1) bad.push('zones start at ' + [...z].join(', ')); const k = [...document.querySelectorAll('#hqList tbody tr')].map(t => t.innerText + (t.querySelector('.hq-fd') || {}).className), tw = k.find((x, i) => k.indexOf(x) < i); if (tw) bad.push('twice: ' + tw); return bad; });
    r.push(...await ph.evaluate(() => [...document.querySelectorAll('#hqList td.nm a')].map(a => { const g = document.createRange(); g.selectNodeContents(a); const t = g.getBoundingClientRect(), c = a.closest('tr').getBoundingClientRect(); return [a.textContent, t.top - c.top, c.bottom - (a.parentNode.lastElementChild === a ? t.bottom : a.parentNode.lastElementChild.getBoundingClientRect().bottom)]; }).filter(x => x[1] < 8 || x[2] < 8).map(x => x[0] + ': its words ' + Math.min(x[1], x[2]).toFixed(1) + ' px from a line')));
    r.length ? fail('quests', '/quest/ phone', r.slice(0, 5).join('; ')) : ok('quests', '/quest/ phone', 'names, classes and zones each on one line, two-line names with free space, no line twice'); await ph.context().close(); }
  // quests that look the same are one line that says how many (23 Dec: "Onu is Meditating" twice), the counts add up, and the quest's page names the others
  { const ph = await newPage(); await ph.goto(BASE + 'quest/?q=onu', { waitUntil: 'load' }); await until(ph, () => ph.evaluate(() => document.querySelectorAll('#hqList tbody tr').length > 1), 8000);
    const at = () => ph.evaluate(() => { const t = [...document.querySelectorAll('#hqList tbody tr')], n = s => +String(s || 0).replace(/\D/g, ''), k = t.map(r => [...r.cells].map(c => c.textContent + ((c.querySelector('.hq-fd') || {}).className || '')).join('|'));
      return { all: n(document.querySelector('.hq-cnt b').textContent), here: t.reduce((s, r) => s + n((r.querySelector('em.nq') || {}).textContent || 1), 0), more: n((document.querySelector('.hq-more i') || {}).textContent), twice: k.filter((x, i) => k.indexOf(x) < i) }; });
    const a = await at(), onu = await ph.evaluate(() => [...document.querySelectorAll('#hqList tbody tr')].filter(r => /^Onu is Meditating/.test(r.querySelector('td.nm').textContent)).map(r => r.querySelector('td.nm').textContent));
    await ph.goto(BASE + 'quest/?', { waitUntil: 'load' }); await ph.evaluate(() => { try { localStorage.removeItem('wf-quests'); } catch (e) {} }); await until(ph, () => ph.evaluate(() => document.querySelectorAll('#hqList tbody tr').length > 90), 8000);
    const b = await at(); await ph.goto(BASE + 'quest/960/', { waitUntil: 'load' }); await until(ph, () => ph.evaluate(() => !!document.querySelector('.hq-twins')), 8000); const w = await ph.evaluate(() => (document.querySelector('.hq-twins') || {}).textContent);
    const bad = []; if (onu.join() !== 'Onu is Meditating2 quests') bad.push('Onu is Meditating: ' + onu.join(', ')); [a, b].forEach(x => { if (x.twice.length) bad.push('twice: ' + x.twice[0]); if (x.here + x.more !== x.all) bad.push(x.here + ' here + ' + x.more + ' more, but ' + x.all + ' quests'); });
    if (!/^There are 2 quests with this name in Darkshore\. The other one: after The Twilight Camp$/.test(w || '')) bad.push('/quest/960/ says ' + w);
    const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_twins.py'), '--check'], { encoding: 'utf8' }); if (g.status) bad.push((g.stdout + g.stderr).trim().split('\n').pop());
    const g2 = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_from.py'), '--check'], { encoding: 'utf8' }); if (g2.status) bad.push((g2.stdout + g2.stderr).trim().split('\n').pop());
    // who starts it, and where a mark comes from (23 Dec: 18 quests said "Not in our data" though the game's item table names the item; Mark of Honor said "0 zones" and "Read what says"; 140 steps "Source not in our data")
    { const g3 = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_starter.py'), '--check'], { encoding: 'utf8' }); if (g3.status) bad.push((g3.stdout + g3.stderr).trim().split('\n').pop());
      const say = async (id, want) => { await ph.goto(BASE + 'quest/' + id + '/', { waitUntil: 'load' }); await until(ph, () => ph.evaluate(() => !!document.querySelector('.hq-steps')), 8000); const s = await ph.evaluate(() => document.querySelector('.hq').innerText.replace(/\s+/g, ' ')); want.forEach(w => { if (!w.test(s)) bad.push('/quest/' + id + '/ does not say ' + w); }); if (/\b0 zones|Read what says|undefined/.test(s)) bad.push('/quest/' + id + '/ says ' + /\b0 zones|Read what says|undefined/.exec(s)[0]); };
      await say(93568, [/Partially Digested Collar Starts the quest/, /Drops from Prowler/, /Quests \/ Shen'dralas/]); const dt = await ph.evaluate(() => document.querySelectorAll('.hq-map circle.hq-d').length); if (dt < 20) bad.push('Partially Digested Collar: ' + dt + ' spots of the Prowlers on its map'); await say(95599, [/Old Key Starts the quest/, /Inside Old Crate/, /Take it to Old Chest/]);
      await say(93609, [/Reward from Not on Squealing Terms/]); await say(8296, [/In Warsong Gulch/, /From winning in Warsong Gulch/, /Read the quest text/]); await say(94245, [/Starts the quest Where to get it/]); await say(8308, [/Drops from Hive'Ashi Stinger, Hive'Ashi Worker, Hive'Ashi Defender and \d+ more/]);
      await say(71, [/Rolf and Malakai's Medallions You get it when you take the quest/, /^(?!.*Kills \d)/, /^(?!.*Murloc Raider)/]);   // (quest_given.py)
      await say(91608, [/^(?!.*Also needs)/]);   // (it asked for the Alliance's Home on the Range, quest_chain.py)
      await say(92516, [/Kills\s*15/]); await say(92422, [/kills\s*1\b/i]);   // (the one boss was left out of the total: 14)
      await say(8124, [/We don’t know who gives it yet/, /In Arathi Basin and Arathi Highlands/, /Deathstalker Mortis Hand it in/, /Arathi Highlands 73, 30/]); await say(94825, [/High Priestess Mims Hand it in Ironforge/]); await say(7401, [/Sergeant Yazra Bloodsnarl Hand it in/, /Kills 1 (?!.*Stand-alone)/]); }   // (who takes it: named in the quest's own words, 55 quests)
    { const g6 = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_chain.py'), '--check'], { encoding: 'utf8' }); if (g6.status) bad.push((g6.stdout + g6.stderr).trim().split('\n').pop()); }
    // what a quest hands you is no hunt (24 Dec: Report to Thomas sent you to kill murlocs for the medallions it gives you)
    { const g5 = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_given.py'), '--check'], { encoding: 'utf8' }); if (g5.status) bad.push((g5.stdout + g5.stderr).trim().split('\n').pop()); }
    // a step names monsters and sellers that fit the quest (23 Dec: A New Plague, level 9, sent you to level 17-19 murlocs in Silverpine Forest; Ice Cold Milk came "from Foreman Silixiz")
    { const g4 = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_drops.py'), '--check'], { encoding: 'utf8' }); if (g4.status) bad.push((g4.stdout + g4.stderr).trim().split('\n').pop());
      for (const [id, want, not] of [[368, /5 Vile Fin Scale from Vile Fin Minor Oracle/, /Silverpine|Tidecaller, |above this quest/], [6962, /Ice Cold Milk sold by .{10,90} and other vendors/, /Silixiz|Orgrimmar 1\b/], [748, /Prairie Wolf Paw .{0,200}40% drop/, /undefined/], [1387, /15 Centaur Ear from Kolkar Scout/, /Necromancer/], [8515, /10 Thick Leather Where to get it/, /Razzashi Cobra/]]) {
        await ph.goto(BASE + 'quest/' + id + '/', { waitUntil: 'load' }); await until(ph, () => ph.evaluate(() => !!document.querySelector('.hq-steps')), 8000); const s = await ph.evaluate(() => ((document.querySelector('.hq-tips') || {}).innerText || '') + ' ' + document.querySelector('.hq-steps').innerText.replace(/\s+/g, ' ')); if (!want.test(s) || not.test(s)) bad.push('/quest/' + id + '/ steps: ' + s.slice(0, 200)); } }
    // a step that is no kill says what to do (23 Dec: "Kills 5" for healing five guards, "Zarrin, Level 13" for a talk, steps called "Credit" and "DNT KILL CREDIT"); "Fly to Cenarion Hold, 0 yd" and "Level 60, needs 1"
    { const g5 = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_words.py'), '--check'], { encoding: 'utf8' }); if (g5.status) bad.push((g5.stdout + g5.stderr).trim().split('\n').pop());
      for (const [id, want, not] of [[90902, /5 Injured Deathguard Heal 5 Injured Deathguard with your Holy Light/, /Kills/], [97045, /Pinto Inspect the riding horses to choose your first mount\./, /mount\..*mount\./], [98095, /Apothecary Vial First of three\. Deathstalker Masoj needs you to place.*Apothecary Vial Third of three Fly/, /credit/i], [96634, /Zarrin Speak with Zarrin in Dolanaar/, /Zarrin Level/], [81786, /This quest may no longer be in the game: Blizzard’s data still lists it, another database says it is gone\./, /undefined/], [9416, /Fly to Cenarion Hold (close by|50 yd)/, /\b0 yd|needs 1\b/]]) {
        await ph.goto(BASE + 'quest/' + id + '/', { waitUntil: 'load' }); await until(ph, () => ph.evaluate(() => !!document.querySelector('.hq-steps')), 8000); const s = await ph.evaluate(() => document.querySelector('.hq').innerText.replace(/\s+/g, ' ')); if (!want.test(s) || not.test(s.replace(/Quest text.*/, ''))) bad.push('/quest/' + id + '/ says: ' + s.slice(0, 300)); } }
    // a step inside a dungeon or raid names it, with its door (23 Dec: "All in Orgrimmar" for a belt from Stratholme, 446 quests), and items from the same monsters are farmed together (12 + 12 + 8 kills on Revenge of Gann: 15)
    { const g7 = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_flight.py'), '--check'], { encoding: 'utf8' }); if (g7.status) bad.push((g7.stdout + g7.stderr).trim().split('\n').pop());
      // the flight point is the nearest on foot (24 Dec: a level 1 dwarf in Coldridge Valley was sent to Thorium Point, over the mountains; a tauren to Camp Mojache in Feralas)
      const far = { 'Dun Morogh': /^(Ironforge|Thelsamar|Menethil Harbor)$/, Mulgore: /^(Thunder Bluff|Camp Taurajo|Crossroads)$/ };
      for (const f of fs.readdirSync(path.join(ROOT, 'quest', 'data')).filter(f => /^q\d+\.json$/.test(f))) for (const q of Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'quest', 'data', f))))) for (const w of [q.s, q.t]) {
        const re = w && w.fly && far[w.z], n = re && (w.fly[w.z === 'Mulgore' ? 0 : 1] || [])[0]; if (n && !re.test(n)) bad.push(`${q.n}: ${w.n} in ${w.z}, "Fly to ${n}"`); } }
    // the Dungeons page and the quest page never say two numbers (board, 24 Dec: Twisted Evils 25 and 15)
    if (!/cmn \|\| 'other classes'\)\.replace\(\/, /.test(fs.readFileSync(path.join(ROOT, 'assets/db.js'), 'utf8'))) bad.push('an item for two classes says "Only for Shamans, Druids.", it must read "Shamans and Druids"');
    if (/title="Straight line/.test(fs.readFileSync(path.join(ROOT, 'assets/quest.js'), 'utf8'))) bad.push('quest.js calls every way from a flight point a straight line');
    { const g9 = require('child_process').spawnSync('python3', [path.join(__dirname, 'dungeon_quest_chains.py'), '--check'], { encoding: 'utf8' }); if (g9.status) bad.push((g9.stdout + g9.stderr).trim().split('\n').pop()); }
    { const g8 = require('child_process').spawnSync('python3', [path.join(__dirname, 'dungeon_counts.py'), '--check'], { encoding: 'utf8' }); if (g8.status) bad.push((g8.stdout + g8.stderr).trim().split('\n').pop()); }
    { const g6 = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_inside.py'), '--check'], { encoding: 'utf8' }); if (g6.status) bad.push((g6.stdout + g6.stderr).trim().split('\n').pop());
      for (const [id, want] of [[92066, /Inside Blackmaw Hold .*Totem of Ursoc .*inside Blackmaw Hold/], [84192, /4 places (?!.*Places 4)/], [79963, /Inside Scarlet Monastery: Cathedral .*Aeonas Inside Scarlet Monastery: Cathedral/], [95483, /Alcaz Prison .*Commander Folkar Inside Alcaz Prison .*Thrall/], [95454, /Quests \/ Alcaz Prison .*Level 53 · needs 48 · Alcaz Prison · Horde only .*Inside Alcaz Prison .*Look for King Varian Wrynn in Alcaz Prison\.(?! · inside)/], [8869, /Lilith the Lithe/],   // (we know who gives it, 24 Dec)
        [8946, /Stratholme and Eastern Plaguelands .*Ysida Harmon Inside Stratholme: Undead Door: Eastern Plaguelands 44, 19/], [5122, /Inside Stratholme: Living and Undead .*Aurius Inside Stratholme: Undead .*Door: Eastern Plaguelands 44, 19 .*Malor.s Strongbox .{0,3}inside Stratholme: Living Door: Eastern Plaguelands 30, 15/],   // (the right gate of two, 24 Dec)
        [8944, /Orgrimmar and Stratholme.*Belt of Valor from .{10,80}inside Stratholme: Undead or Lower Blackrock Spire.*Fly to Light.s Hope Chapel.*inside Stratholme: Undead/], [9108, /Eastern Plaguelands and Naxxramas.*inside Naxxramas/], [1740, /Large Soran.ruk Fragment from .{5,40}inside Shadowfang Keep/], [846, /Kills about 15\b/],
        // the best source first (23 Dec: "Yellow Power Crystal from Mor'vek", level 60; "0% drop, about 20000 kills"; Jaina "Elite 63"; "Red Power Crystal from Red Power Crystal")
        [4284, /Red Power Crystal Pick them up .*Yellow Power Crystal Pick them up/], [410, /All in Tirisfal Glades .*from Crate of Candles/], [93429, /One task, then come back .*What to do Slay 10 Lost Ones in the Fallow Sanctuary\./], [95108, /One task, then on to Elder Mistpaw/], [82662, /Bring them to Ironus Coldsteel .*4 Moonsteel Broadsword Where to get it/], [8554, /Elite kills 1 .*First get 10 Barbecued Buzzard Wing and 5 Junglevine Wine/], [6645, /Bring them to Lokhtos Darkbargainer .*Lokhtos Darkbargainer Inside Blackrock Depths/], [9032, /One task, then on to Blackrock Mountain (?!.*needs ([^·]*?) and \1 )/], [5519, /1·5·6 .*All in Dire Maul .*Knot Thimblejack Inside Dire Maul.*Bolt of Runecloth Where to get it.*Ogre Tannin from Ogre Tannin Basket/], [8602, /Idol of Life from Large Scarab Coffer,/], [558, /given by Lady Jaina Proudmoore (?!.*Elite)/], [8549, /Peacebloom Herb/], [1579, /8 Gaffer Jack Fish for them in the ocean/], [95056, /Not much known yet/], [8166, /Farm Assaulted in Arathi Basin/]]) {
        await ph.goto(BASE + 'quest/' + id + '/', { waitUntil: 'load' }); await until(ph, () => ph.evaluate(() => !!document.querySelector('.hq-steps')), 8000); const s = await ph.evaluate(() => document.querySelector('.hq').innerText.replace(/\s+/g, ' ')); if (!want.test(s)) bad.push('/quest/' + id + '/ says: ' + s.slice(60, 400)); } }
    // a narrow window (1010-1240 px): the words of a step get the room; no name over the edge, no dot alone on a line (24 Dec: "Marshal's Refuge" ran into the next step's map)
    { const cx = await browser.newContext({ viewport: { width: 1100, height: 900 } }), g = await cx.newPage();
      for (const [id, W] of [[95790, 1100], [95483, 1100], [8292, 1100], [3802, 1024], [5122, 1024]]) { await g.setViewportSize({ width: W, height: 900 }); await g.goto(BASE + 'quest/' + id + '/', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('.hq-steps')), 8000); await g.waitForTimeout(400);
        const r = await g.evaluate(() => { const o = document.documentElement.scrollWidth > innerWidth ? ['the page scrolls sideways'] : []; document.querySelectorAll('.hq-steps .hq-sb').forEach(b => { const R = b.getBoundingClientRect().right; b.querySelectorAll('b, .hq-num, .hq-at, .hq-warn, h3').forEach(e => { if (e.getBoundingClientRect().right > R + 1) o.push(e.textContent.slice(0, 30) + ' over the edge'); });
            const m = b.closest('article'), z = m && m.querySelector('.hq-map .hq-zl'), k = m && m.querySelector('.hq-map .hq-pin'); if (z && k) { const t = document.createRange(); t.selectNodeContents(z); const a = t.getBoundingClientRect(), c = k.getBoundingClientRect(); if (c.right > a.left && c.left < a.right && c.bottom > a.top + 3 && c.top < a.bottom) o.push('the mark lies on ' + z.textContent); }
            b.querySelectorAll('p').forEach(p => { if (/^\s*·|·\s*$/m.test(p.innerText)) o.push('a dot alone: ' + p.innerText.replace(/\s+/g, ' ')); }); }); return o; });
        if (r.length) bad.push('/quest/' + id + '/ at ' + W + ' px: ' + r.slice(0, 3).join(', ')); }
      await cx.close(); }
    // as many as the quest's own words ask for (23 Dec: "5 Sigil Fragment" while its text says 11, and Blizzard's own text "eleven pieces": later versions of the game made some quests shorter)
    // 95924 Panic at the Digsite: its own text says 9 Ironhide Ravasaurs, the counter in the game stops at 8 (the Dungeon Journal addon, 24 Dec)
    // open: two sources, two numbers, and Blizzard's file has none. They keep the database's number until the game itself tells (the board's rule, 23 Dec)
    { const open = [504, 275, 532, 1206, 1322, 1177, 95924], D = path.join(__dirname, '../public/quest/data'), esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), out = [];
      for (const f of require('fs').readdirSync(D).filter(f => /^q\d\d\.json$/.test(f))) for (const q of Object.values(JSON.parse(require('fs').readFileSync(path.join(D, f), 'utf8')))) for (const o of q.o) {
        const n = [...(q.ot || '').matchAll(new RegExp('(\\d+) ' + esc(o.n) + '(?:s|es)?\\b', 'g'))].map(m => +m[1]); if (n.length && !o.nk && !n.includes(o.c || 1) && !open.includes(q.id)) out.push(q.id + ' ' + (o.c || 'no number') + ' ' + o.n + ', the quest says ' + n[0]); }
      if (out.length) bad.push(out.length + ' steps with another number than the quest: ' + out.slice(0, 4).join('; ')); }
    // on a phone: no pin of the quest's map under its zoom buttons, off its edge or on another pin, and the line under the name is whole (23 Dec: step 3 at Stratholme was hidden, "Warrior only · Group...")
    { const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), g = await cx.newPage();
      for (const id of [8944, 8425, 4023, 2258, 8968]) { await g.goto(BASE + 'quest/' + id + '/', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('.hq-steps')), 8000); await g.waitForTimeout(500);
        const r = await g.evaluate(() => { const W = document.querySelector('.hq-world'), o = [], z = W.querySelector('.hq-zb').getBoundingClientRect(), f = W.getBoundingClientRect(), d = [...W.querySelectorAll('.hq-wp .hq-disc')].map(e => [e.textContent, e.getBoundingClientRect()]);
          const hit = (a, b) => a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2, m = document.querySelector('.hq-meta');
          d.forEach(([t, q], i) => { if (hit(q, z)) o.push('pin ' + t + ' under the buttons'); if (q.right > f.right + 1 || q.left < f.left - 1) o.push('pin ' + t + ' cut'); d.slice(i + 1).forEach(([u, s]) => { if (hit(q, s)) o.push('pin ' + t + ' on ' + u); }); });
          if (m.scrollHeight > m.clientHeight + 1) o.push('line under the name cut'); const one = { 8944: '1·4 2·3', 8968: '2·4·5' }[document.querySelector('.hq').dataset.id || location.pathname.split('/')[2]], t = d.map(q => q[0]).join(' ');   // (steps at one door: one mark, not 2 and 3 side by side)
          if (one && t !== one) o.push('marks ' + t + ' instead of ' + one); return d.length ? o : ['no pins']; });
        if (r.length) bad.push('/quest/' + id + '/ phone: ' + r.join(', ')); }
      await cx.close(); }
    // the quest's text speaks to you: your class and race, never "{class}" (23 Dec: raw on 508 quests), nor the game's mark "oa" on the writs
    { const kept = await ph.evaluate(() => localStorage.getItem('wf-char')), txt = async (id, ch, want) => { await ph.evaluate(c => c ? localStorage.setItem('wf-char', c) : localStorage.removeItem('wf-char'), ch); await ph.goto(BASE + 'quest/' + id + '/', { waitUntil: 'load' });
        await until(ph, () => ph.evaluate(() => !!document.querySelector('.hq-par')), 8000); const s = await ph.evaluate(() => (document.querySelector('.hq-par') || {}).textContent || ''); if (!want.test(s) || /[{}$]| oa /.test(s)) bad.push('/quest/' + id + '/ text: ' + s.slice(0, 120)); };
      await txt(94911, '{"cls":"Warlock","race":2,"level":40}', /young orc/); await txt(1109, '{"cls":"Warlock","race":2,"level":40}', /warlock/); await txt(54, '', /^\s*Adventurer, you are a hero/); await txt(94245, '', /requesting Barbaric Gloves/); await ph.evaluate(c => c ? localStorage.setItem('wf-char', c) : localStorage.removeItem('wf-char'), kept);
      const mark = new Set(); for (const f of fs.readdirSync(path.join(ROOT, 'quest/data')).filter(f => /^q\d\d\.json$/.test(f))) for (const r of Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'quest/data', f), 'utf8')))) for (const m of ((r.d || '') + (r.ot || '')).match(/\{[^}]*\}|\$\w+/g) || []) mark.add(m);
      // every text with a gap, for every race and class: "an orc", "a night elf", never "a orc", and a capital where a sentence starts
      { const src = fs.readFileSync(path.join(ROOT, 'assets/quest.js'), 'utf8'), fn = src.slice(src.indexOf('  function fill(t) {'), src.indexOf('  function text() {')), wrong = new Set();
        const T = fs.readdirSync(path.join(ROOT, 'quest/data')).filter(f => /^q\d\d\.json$/.test(f)).flatMap(f => Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'quest/data', f), 'utf8'))).flatMap(([id, r]) => [r.d, r.ot].filter(t => /\{|<Name>/.test(t || '')).map(t => [id, t])));
        for (const race of ['', 'Human', 'Orc', 'Dwarf', 'Night Elf', 'Undead', 'Tauren', 'Gnome', 'Troll', 'High Order Skyborne', 'Windshaper Skyborne']) for (const cls of ['', 'WARRIOR', 'PALADIN', 'HUNTER', 'ROGUE', 'PRIEST', 'SHAMAN', 'MAGE', 'WARLOCK', 'DRUID']) {
          const f = new Function('window', 'wsRace', 'siteChar', 'GAME', fn + '; return fill;')({ wsRace: 1 }, () => race ? { name: race } : null, () => ({ cls }), null), w = ['adventurer', 'hero', 'friend', race.replace(/^.* (?=Skyborne)/, ''), cls].filter(Boolean).join('|').toLowerCase();
          for (const [id, t] of T) { const s = f(t), m = new RegExp('\\ba (orc|undead)\\b|\\ban (?!orc|undead|adventurer)(' + w + ')\\b|(^|[.!?]["”]?\\s+)(' + w + ')\\b|[{}]', 'i').exec(s); if (m && (/^an? |[{}]/i.test(m[0]) || /[a-z]/.test(m[4][0]))) wrong.add(id + ' "' + m[0] + '" for ' + (race || cls || 'nobody')); } }
        if (T.length < 400 || wrong.size) bad.push('quest texts with your race and class (' + T.length + '): ' + [...wrong].slice(0, 4).join('; ')); }
      const odd = [...mark].filter(m => !/^\{(name|class|race)\}$/.test(m)); if (odd.length) bad.push('marks in quest texts the page does not know: ' + odd.slice(0, 5)); }
    // a quest at the end of a chain shows and sorts by the level you can take it at (23 Dec: "Onu is Meditating" stood first, as level 1)
    { await ph.goto(BASE + 'quest/?z=Darkshore', { waitUntil: 'load' }); await until(ph, () => ph.evaluate(() => document.querySelectorAll('#hqList tbody tr').length > 20), 8000);
      const o = await ph.evaluate(() => { const t = [...document.querySelectorAll('#hqList tbody tr')], i = t.findIndex(r => /^Onu is Meditating/.test(r.textContent)), n = r => +r.querySelector('td.num').textContent.replace(/\D/g, ''); return { i, lv: i < 0 ? '' : t[i].querySelector('td.num').textContent, before: i > 0 ? n(t[i - 1]) : -1, after: t[i + 1] ? n(t[i + 1]) : 99 }; });
      if (o.lv !== 'from 12' || o.before > 12 || o.after < 12) bad.push('Onu is Meditating in Darkshore: ' + JSON.stringify(o)); }
    bad.length ? fail('quests', 'one line per quest', bad.join('; ')) : ok('quests', 'one line per quest', `${b.here} here + ${b.more} more = ${b.all}; the page of one names the other`); await ph.context().close(); }
  {
    // quest names and stories with the word "test" are real quests (5 Dec: The Test of Skulls had no page, so the Horde Onyxia
    // attunement split in two; 77 quests such as Tiger Mastery lost their story): the data must keep them
    {
      const Q = {};
      for (let n = 0; n < 100; n++) Object.assign(Q, JSON.parse(fs.readFileSync(path.join(ROOT, 'quest/data/q' + String(n).padStart(2, '0') + '.json'), 'utf8')));
      {   // 23 Dec: two Horde quests said "Alliance only", and Horde Shamans were sent to Dun Morogh (scripts/quest_sides.py)
        const bad = [], pins = JSON.parse(fs.readFileSync(path.join(ROOT, 'world-map/data/world.json'), 'utf8')).L.find(l => l[0] === 'quest')[4];
        for (const [id, f, z] of [[1518, 'H', 'Durotar'], [1521, 'H', 'Mulgore'], [94468, 'A', 'Loch Modan'], [8870, 'A', 'Ironforge'], [8828, 'H', 'Durotar'], [99199, 'H', 'Mulgore'], [79362, 'A', ''], [92846, '', 'Desolace'], [92841, '', 'Desolace'], [93044, '', 'Desolace']]) {
          const q = Q[id] || {}, st = q.s || {};
          if (q.f !== f || (z && st.z !== z)) bad.push(`${id} ${q.n}: ${q.f} in ${st.z}, not ${f} in ${z}`);
        }
        // no quest is "Alliance only" when a Horde quest needs it (24 Dec: Orgrul's Outcast Necromancers)
        for (const q of Object.values(Q)) { const foe = p => q.f && (Q[p[0]] || {}).f && Q[p[0]].f !== q.f, one = q.po || []; for (const p of (q.pa || []).filter(foe).concat(one.length && one.every(foe) ? one : [])) bad.push(`${p[1]} is for the other side only, ${q.n} needs it`); }
        if (pins.some(p => p[0] === 1426 && /\|1518\//.test(p[4]))) bad.push('the world map shows the Horde Call of Earth in Dun Morogh');
        if (!pins.some(p => /\|6585\//.test(p[4]))) bad.push('the world map misses The Test of Skulls: run python3 scripts/world_map.py quests');
        bad.length ? fail('quests', '/quest/', bad.join('; ')) : ok('quests', '/quest/', 'a quest names its side, and its giver stands where your side goes');
      }
      {   // 23 Dec: 671 quests of level 60 said 5,227 XP (a stand-in), and 433 lacked rewards Blizzard's data names (scripts/quest_official.py)
        const bad = [], ids = (q, k) => (q[k] || []).map(x => x[0]), same = Object.values(Q).filter(q => q.xp === 5227).length;
        if (same) bad.push(same + ' quests say 5,227 XP, a stand-in for "none"');
        if (Q[8508].xp || Q[608].xp !== 4850) bad.push('XP of Field Duty Papers or The Bloodsail Buccaneers');
        if (ids(Q[608], 'rc').sort().join() !== '270092,270093,4138' || Q[608].rg) bad.push('The Bloodsail Buccaneers: pick one of three');
        if (Q[8108].xp !== 6600 || Q[7604].xp !== 6600) bad.push('level 60 quests pay nine times what Blizzard\'s file says: 6,600, not 725');
        if (!ids(Q[4126], 'rc').includes(12000)) bad.push('Hurley Blackbreath lost Limb Cleaver, which only Questie lists');
        if (!(Q[1036].rn || []).some(r => r[0] === 'Bloodsail Buccaneers' && r[1] === 3000)) bad.push('Avast Ye, Scallywag needs Friendly');
        const it = JSON.parse(fs.readFileSync(path.join(ROOT, 'item/data/i92.json'), 'utf8'))[270092];
        if (!((it.src || {}).q || []).some(e => e[0] === 608)) bad.push('Blackwater Scimitar does not name its quest');
        bad.length ? fail('quests', '/quest/', bad.join('; ')) : ok('quests', '/quest/', 'XP, rewards and reputation as Blizzard\'s data has them, on the quest and on the item');
      }
      const want = { 6582: 'The Test of Skulls, Scryer', 6585: 'The Test of Skulls, Axtroz', 9051: 'Toxic Test', 5528: 'The Gordok Taste Test', 1149: 'Test of Faith', 1653: 'The Test of Righteousness' };
      const lost = Object.entries(want).filter(([i, n]) => !Q[i] || Q[i].n !== n).map(([i, n]) => n);
      const ony = (Q[6602] || {}).ch || [], story = ['185', '186', '1152'].filter(i => !(Q[i] || {}).d);
      !lost.length && ony[0] && ony[0][0] === 4903 && ony.some(r => r[0] === 6585) && !story.length
        ? ok('quests', 'quest data', 'quests named "Test ..." have pages (The Test of Skulls, Toxic Test, Gordok Taste Test); the Horde Onyxia chain runs from Warlord\'s Command to Blood of the Black Dragon Champion; Tiger Mastery keeps its story')
        : fail('quests', 'quest data', 'test names: ' + JSON.stringify({ lost, onyStart: ony[0] && ony[0][0], story }));
    }
    const pg = await newPage(), rows = () => pg.evaluate(() => document.querySelectorAll('#hqList tbody tr').length);
    const count = () => pg.evaluate(() => { const b = [...document.querySelectorAll('.hq-cnt b')].find(b => /^[\d,.\s]+$/.test(b.textContent)); return b ? +b.textContent.replace(/\D/g, '') : 0; });
    await pg.goto(BASE + 'quest/?fac=', { waitUntil: 'load' });
    await until(pg, async () => await count() > 3000, 10000);
    const all = await count();
    all > 3000 && await rows() === 100 ? ok('quests', '/quest/', `${all} quests, first 100 shown`) : fail('quests', '/quest/', `list shows ${all} quests, ${await rows()} rows`);
    await pg.fill('#hqFlt .hq-find input', 'love potion');
    await until(pg, async () => await count() < all);
    const names = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.nm a')].map(a => a.textContent));
    names.includes('The Love Potion') ? ok('quests', '/quest/', 'typing a name finds The Love Potion') : fail('quests', '/quest/', 'typing "love potion" gave ' + names.slice(0, 3).join(', '));
    await pg.fill('#hqFlt .hq-find input', '');
    await pg.click('#hqFlt [data-k="1"]');
    await until(pg, async () => await count() < all);
    const dn = await count(), url = pg.url();
    dn > 100 && dn < all / 3 && /[?&]k=1\b/.test(url) ? ok('quests', '/quest/', `Dungeon filter: ${dn} quests`) : fail('quests', '/quest/', `Dungeon filter gave ${dn} of ${all} (address ${url})`);
    // every kind chip works on its own and after others (8 Dec, Jun: Dungeon / Raid / Class did nothing after the first click,
    // each redraw of the filter row added one more listener, so a click was flipped on and back off)
    const kchip = async (k, want) => { await pg.click(`#hqFlt [data-k="${k}"]`); await pg.waitForTimeout(150);
      return pg.evaluate(() => ({ k: +(new URLSearchParams(location.search).get('k') || 0), on: [...document.querySelectorAll('#hqFlt .hq-kinds .on')].map(b => +b.dataset.k), n: +[...document.querySelectorAll('.hq-cnt b')].find(b => /^[\d,.\s]+$/.test(b.textContent)).textContent.replace(/\D/g, '') })); };
    const kseq = [];
    for (const [k, want] of [[2, 3], [4, 7], [2, 5], [1, 4], [4, 0], [1, 1]]) { const r = await kchip(k, want); kseq.push(r); if (r.k !== want || r.on.reduce((a, b) => a | b, 0) !== want) break; }
    const kbad = kseq.find((r, i) => r.k !== [3, 7, 5, 4, 0, 1][i] || r.on.reduce((a, b) => a | b, 0) !== r.k);
    !kbad && kseq.length === 6 && kseq[4].n === all && kseq[5].n === dn ? ok('quests', '/quest/', `kind chips: Raid, Class, off and on again in any order (${kseq.map(r => r.n).join(' > ')} quests)`)
      : fail('quests', '/quest/', 'kind chips stuck: ' + JSON.stringify(kseq));
    await pg.reload({ waitUntil: 'load' }); await until(pg, async () => await count() > 0, 10000);
    const kept = await pg.evaluate(() => { const b = document.querySelector('#hqFlt [data-k="1"]'); return b && b.classList.contains('on'); });
    kept && await count() === dn ? ok('quests', '/quest/', 'filters stay after a reload') : fail('quests', '/quest/', `after a reload: Dungeon ${kept ? 'on' : 'off'}, ${await count()} quests`);
    await pg.click('#hqList th [data-s="xp"]');
    const xp = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.xp')].slice(0, 5).map(t => +t.textContent.replace(/\D/g, '')));
    xp.length === 5 && xp.every((v, i) => !i || xp[i - 1] >= v) ? ok('quests', '/quest/', 'XP sort puts the most XP first') : fail('quests', '/quest/', 'XP sort gave ' + xp.join(', '));
    // your game file: done quests get a tick, class quests follow your class
    await pg.goto(BASE + 'quest/?fac=&q=threat+within', { waitUntil: 'load' }); await until(pg, async () => await count() > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), SINGLE);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    const done = await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('#hqList tr')].some(r => /A Threat Within/.test(r.textContent) && r.querySelector('.hq-done'))), 5000);
    const who = await pg.evaluate(() => (document.querySelector('.hq-cnt') || {}).textContent || '');
    done && /Warlock/.test(who) ? ok('quests', '/quest/', 'game file: done quest ticked, class from the file') : fail('quests', '/quest/', `game file: tick ${done ? 'shown' : 'missing'}, count line "${who}"`);
    // scan at a glance (Jun 16 Dec): with your level known, the Level is in the game's quest colour for you (a level 1 quest is grey for the test character)
    const qc = await pg.evaluate(() => { const r = [...document.querySelectorAll('#hqList tr')].find(r => /A Threat Within/.test(r.textContent)), td = r && r.querySelectorAll('td.num')[0]; return td ? td.className + ' | ' + td.title : ''; });
    /qc-gry/.test(qc) && /you are \d+/.test(qc) ? ok('quests', '/quest/', 'level in your quest colour: ' + qc) : fail('quests', '/quest/', 'level colour: ' + qc);
    // Zones by level: every leveling zone with its main range, a faction leaves out the other's zones, a zone opens its quests
    const zones = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('.hq-zr')].map(r => [r.dataset.zone, r.querySelector('.rg').textContent])));
    await pg.goto(BASE + 'quest/?v=zones&fac=', { waitUntil: 'load' }); await until(pg, async () => Object.keys(await zones()).length > 0, 10000);
    let zs = await zones(); const zr = n => (zs[n] || '').split('–').map(Number);
    const zok = Object.keys(zs).length >= 35 && zr('Durotar')[0] <= 8 && zr('Durotar')[1] <= 14 && zr('Westfall')[0] >= 8 && zr('Westfall')[1] <= 22 && zr('Felwood')[0] >= 48 && !zs['Orgrimmar'];
    zok ? ok('quests', '/quest/?v=zones', `${Object.keys(zs).length} zones, Durotar ${zs['Durotar']}, Westfall ${zs['Westfall']}, Felwood ${zs['Felwood']}`) : fail('quests', '/quest/?v=zones', 'ranges: ' + JSON.stringify(zs).slice(0, 300));
    // where characters start, a zone begins at 1 (23 Dec: Durotar said 6-12), nowhere else; the numbers are jj Map's
    const START = { 'Durotar': '1–12', 'Mulgore': '1–10', 'Tirisfal Glades': '1–13', 'Elwynn Forest': '1–10', 'Dun Morogh': '1–10', 'Teldrassil': '1–11', 'Zephras Isle': '1–12' }, offS = Object.keys(zs).filter(z => (zr(z)[0] === 1 || START[z]) && zs[z] !== START[z]).concat(Object.keys(START).filter(z => !zs[z]));
    !offS.length ? ok('quests', '/quest/?v=zones', 'the seven starting zones begin at level 1, no other zone does') : fail('quests', '/quest/?v=zones', 'starting zones: ' + offS.map(z => z + ' ' + zs[z]).join(', '));
    await pg.click('#hqFlt [data-fac="H"]'); await until(pg, async () => !(await zones())['Elwynn Forest']);
    zs = await zones();
    !zs['Elwynn Forest'] && !zs['Duskwood'] && zs['The Barrens'] && zs['Stranglethorn Vale'] ? ok('quests', '/quest/?v=zones', 'Horde: Alliance zones left out, shared zones kept') : fail('quests', '/quest/?v=zones', 'Horde shows ' + Object.keys(zs).join(', '));
    await pg.click('.hq-zr[data-zone="The Barrens"]');
    await until(pg, async () => await rows() > 0);
    const zl = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.zn')].map(t => t.textContent.trim()));
    zl.length && zl.every(t => t === 'The Barrens') && /z=The\+Barrens/.test(pg.url()) && !/v=zones/.test(pg.url()) ? ok('quests', '/quest/?v=zones', `a zone opens its ${zl.length}+ quests in the list`) : fail('quests', '/quest/?v=zones', `clicking The Barrens gave ${zl.length} rows (${[...new Set(zl)].slice(0, 3)}) at ${pg.url()}`);
    // the overview map: pins of two nearby zones (Durotar 39,58 and The Barrens 56,20 on Kalimdor) never cover each other or a name,
    // and keep their east/west order (5 Dec: "The Barrens" sat on top of pin 1 and "Durotar")
    await pg.goto(BASE + 'quest/1527', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('.hq-world .hq-wp').length >= 2), 10000);
    const wm = await pg.evaluate(() => {
      const R = e => e.getBoundingClientRect(), over = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const ps = [...document.querySelectorAll('.hq-world .hq-wp')], boxes = [];
      ps.forEach(p => { boxes.push(R(p.querySelector('.hq-disc'))); const em = p.querySelector('em'); if (em && !em.hidden && em.offsetWidth) boxes.push(R(em)); });
      let hits = 0; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (over(boxes[i], boxes[j])) hits++;
      const x = n => { const p = ps.find(q => q.dataset.n === n); return p ? R(p.querySelector('.hq-disc')).left : null; };
      // a pin moved aside keeps a dot at its true spot with a thin line to it (board, 5 Dec): one dot and one line per moved pin
      const dots = [...document.querySelectorAll('.hq-world .hq-wd')].map(d => d.dataset.n), lines = document.querySelectorAll('.hq-world line.hq-co').length;
      return { n: ps.length, hits, west: x('3') < x('1'), dots, lines, labels: ps.map(p => (p.querySelector('em') || {}).textContent || '').join(' | ') };
    });
    !wm.hits && wm.west && wm.dots.join() === '3' && wm.lines === 1 ? ok('quests', '/quest/1527', `overview map: ${wm.n} pins, no pin or name covers another (${wm.labels}); moved pin 3 has its true-spot dot`) : fail('quests', '/quest/1527', 'overview map: ' + JSON.stringify(wm));
    // nobody's picture (Muigin): the ring holds the step's own mark, never an empty ring (designer 23 Dec)
    { await pg.route(/render\.worldofwarcraft\.com/, r => r.abort()); await pg.goto(BASE + 'quest/4142', { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => document.querySelectorAll('.hq-por.sym').length >= 2 && !document.querySelector('img.hq-por')), 10000);
      const rg = await pg.evaluate(() => ({ marks: [...document.querySelectorAll('.hq-s .hq-por')].map(e => { const i = e.querySelector('img'); return i ? i.getAttribute('src').replace(/^.*\/|\.\w+$/g, '') : 'empty'; }), none: document.querySelectorAll('.hq-por.none').length }));
      const dots = await pg.evaluate(() => [...document.querySelectorAll('.hq-fly')].filter(e => /·/.test(e.textContent)).length);   // "· 150 yd" began a line with its dot: the dot is drawn in the gap, never as text
      if (dots) fail('quests', '/quest/4142', dots + ' flight lines can start a line with a dot');
      rg.marks.join() === 'hl-quest,hl-turnin' && !rg.none ? ok('quests', '/quest/4142', 'without their pictures the giver\'s ring holds "!" and the other end\'s "?"') : fail('quests', '/quest/4142', 'a ring without a picture: ' + JSON.stringify(rg)); }
    pg.errs.length ? fail('quests', '/quest/', pg.errs.join(' | ')) : ok('quests', '/quest/', 'no script errors');
    await pg.context().close();
  }

  // ---- mine: Your quests (12 Dec, our answer to Wowhead's Quest Unstuck): every quest chain set against your game file ----
  console.log('mine: Your quests sorts your chains from your game file');
  {
    const rd = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
    const M = rd('quest/data/mine.json'), IX = rd('quest/data/index.json').q;
    const L = i => (IX[i] || [])[1] || 0, RL = i => +((IX[i] || [])[5] || L(i));
    const hw = i => IX[i] && (!IX[i][3] || IX[i][3] === 'H') && (!IX[i][7] || IX[i][7] & (1 << 7));   // a Horde Warlock sees it
    // simple whole chains for a Horde Warlock: every quest visible, the first step one quest, nothing needed from outside
    const simple = M.c.filter(c => c.length >= 3 && c.every(r => hw(r[0])) && c.filter(r => r[1] === 1).length === 1 && c.filter(r => r[1] === 2).length === 1 &&
      c.every(r => r[2].concat(r[3]).every(p => c.some(x => x[0] === p))) && new Set(c.map(r => IX[r[0]][0])).size === c.length);
    const LV = 23;
    const goC = simple.find(c => L(c[0][0]) >= 14 && L(c[0][0]) <= 21 && RL(c[1][0]) <= LV && L(c[1][0]) > LV - 6);   // step 1 done: go on with step 2
    const logC = simple.find(c => c !== goC && L(c[0][0]) >= 18 && L(c[0][0]) <= 24 && RL(c[0][0]) <= LV);            // step 1 in the log, ready to hand in
    const leftC = simple.find(c => c.every(r => L(r[0]) > 0 && L(r[0]) <= LV - 8) && RL(c[0][0]) <= LV);               // all far below: left behind
    const waitC = simple.find(c => RL(c[0][0]) > LV && RL(c[0][0]) <= LV + 3);                                           // first quest needs a level or two more
    const MF = path.join(TMP, 'mine', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(MF), { recursive: true });
    fs.writeFileSync(MF, `GearSnapshotDB = {\n["name"] = "Testchar",\n["level"] = ${LV},\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["faction"] = "Horde",\n["time"] = 1797100000,\n["gear"] = {\n},\n` +
      `["quests"] = {\n["done"] = {\n${goC ? goC[0][0] + ',\n' : ''}},\n["log"] = {\n${logC ? `{\n["id"] = ${logC[0][0]},\n["ready"] = true,\n},\n` : ''}},\n["inLog"] = 1,\n["logTime"] = 1797100000,\n["doneTime"] = 1797100000,\n},\n}\n`);
    const pg = await newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(BASE + 'quest/?v=mine', { waitUntil: 'load' });
    const btn = await until(pg, () => pg.evaluate(() => !!document.querySelector('#hqList [data-loadfiles]')), 10000);
    btn ? ok('mine', '/quest/?v=mine', 'with no game file it says what it does and offers Load game files') : fail('mine', '/quest/?v=mine', 'no Load game files button before a file');
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), MF);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('.hq-ms').length > 0), 10000);
    const card = (g, name) => pg.evaluate(([g, name]) => { const s = document.querySelector(`.hq-ms[data-g="${g}"]`); if (!s) return null;
      const c = [...s.querySelectorAll('.hq-mc')].find(c => c.querySelector('.hq-mt').textContent === name); return c ? { next: c.querySelector('.hq-mn a').textContent, what: c.querySelector('.hq-mw').textContent, n: c.querySelector('.hq-mp .n').textContent } : null; }, [g, name]);
    // (a group shows its first cards: open the rest so a check never depends on the sort)
    for (let i = 0; i < 30; i++) { const b = pg.locator('.hq-ms [data-mmore]').first(); if (!await b.count()) break; await b.click(); await pg.waitForTimeout(60); }
    const nm = i => IX[i][0];
    if (goC) { const c = await card('go', nm(goC[0][0])); c && c.next === nm(goC[1][0]) && /^(Get it from|Starts)/.test(c.what) && /^1 of /.test(c.n) ? ok('mine', '/quest/?v=mine', `step 1 done: "${nm(goC[0][0])}" says go on with "${c.next}", ${c.what}`) : fail('mine', '/quest/?v=mine', 'started chain: ' + JSON.stringify({ want: nm(goC[1][0]), c })); }
    else fail('mine', 'quest/data/mine.json', 'no simple chain to test with');
    { const c = logC && await card('go', nm(logC[0][0])); c && /^Hand in to \S/.test(c.what) ? ok('mine', '/quest/?v=mine', `a quest in the log ready to hand in says where: "${c.what}"`) : fail('mine', '/quest/?v=mine', 'log chain: ' + JSON.stringify(c)); }
    { const c = leftC && await card('left', nm(leftC[0][0])); c ? ok('mine', '/quest/?v=mine', `"${nm(leftC[0][0])}" (level ${L(leftC[0][0])}) is left behind`) : fail('mine', '/quest/?v=mine', 'not in Left behind: ' + nm(leftC[0][0])); }
    { const c = waitC && await card('wait', nm(waitC[0][0])), w = waitC && 'Reach level ' + RL(waitC[0][0]);
      c && c.what.startsWith(w) ? ok('mine', '/quest/?v=mine', `"${nm(waitC[0][0])}" waits: ${w}`) : fail('mine', '/quest/?v=mine', 'waiting chain: ' + JSON.stringify({ w, c })); }
    // board review 12 Dec: each heading's count is its cards; one zone at a time (a zone's heading once per group, its own count
    // right); every card says what to do (no bare "In your quest log"); no "+2" for a count
    const shape = await pg.evaluate(() => [...document.querySelectorAll('.hq-ms')].map(s => ({ g: s.dataset.g, n: +s.querySelector('h2 span').textContent,
      cards: s.querySelectorAll('.hq-mc').length, zones: [...s.querySelectorAll('.hq-mzh')].map(h => [h.firstChild.textContent.trim(), +h.querySelector('span').textContent, h.nextElementSibling.querySelectorAll('.hq-mc').length]),
      bare: [...s.querySelectorAll(".hq-mw")].filter(w => /^(In your quest log|Ready to hand in|To do)$/.test(w.textContent.trim())).length, plus: /\+\d/.test(s.textContent) })));
    const badShape = shape.filter(s => s.n !== s.cards || new Set(s.zones.map(z => z[0])).size !== s.zones.length || s.zones.some(z => z[1] !== z[2]) || s.bare || s.plus);
    shape.length && !badShape.length ? ok('mine', '/quest/?v=mine', 'counts match the cards, one zone heading per zone, every card says what to do: ' + shape.map(s => `${s.g} ${s.n} in ${s.zones.length} places`).join(', '))
      : fail('mine', '/quest/?v=mine', JSON.stringify(badShape.map(s => ({ ...s, zones: s.zones.slice(0, 6) }))).slice(0, 600));
    // the level square: the game's quest colour for your level, and says what it is on hover
    const sq = await pg.evaluate(() => [...document.querySelectorAll('.hq-mn .lv')].map(e => [+e.textContent, e.className.replace('lv', '').trim(), e.title]));
    const gl = p => p <= 5 ? 0 : p <= 39 ? p - 5 - Math.floor(p / 10) : p <= 59 ? p - 1 - Math.floor(p / 5) : p - 9;
    const want = q => q - LV >= 5 ? 'red' : q - LV >= 3 ? 'ora' : q - LV >= -2 ? 'yel' : q > gl(LV) ? 'grn' : 'gry';
    const sqBad = sq.filter(([q, c, t]) => c !== want(q) || !t.startsWith('Quest level ' + q));
    sq.length && !sqBad.length ? ok('mine', '/quest/?v=mine', `${sq.length} level squares in the game's quest colours for level ${LV}, each with "Quest level N" on hover`) : fail('mine', '/quest/?v=mine', 'level squares: ' + JSON.stringify(sqBad.slice(0, 5)));
    // nothing done shows as to do, nothing of the Alliance or another class shows, and the address keeps the view
    const bad = await pg.evaluate(() => [...document.querySelectorAll('.hq-mn a')].map(a => a.getAttribute('href')));
    const wrong = bad.map(h => +h.split('/')[2]).filter(i => (goC && i === goC[0][0]) || !hw(i));
    !wrong.length && !errs.length && /v=mine/.test(pg.url()) ? ok('mine', '/quest/?v=mine', `${bad.length} cards: no done quest offered, nothing for the Alliance or another class, view kept in the address`)
      : fail('mine', '/quest/?v=mine', JSON.stringify({ wrong: wrong.slice(0, 5).map(nm), errs, url: pg.url() }));
    await pg.close();
  }

  // ---- gather: the Gathering map (5 Dec, wowf.io idea #1) ----
  console.log('gather: herbs and ores on the zone map');
  {
    const pg = await newPage();
    const st = () => pg.evaluate(() => ({ rows: document.querySelectorAll('.gm-row').length, on: [...document.querySelectorAll('.gm-row.on .gm-nm')].map(x => x.textContent),
      dots: document.querySelectorAll('.gm-d').length, pies: document.querySelectorAll('.gm-pie').length, ter: document.querySelectorAll('.gm-ter image').length,
      zone: (document.querySelector('.gm-zl b') || {}).textContent, zlOff: !!document.querySelector('.gm-zl') && !document.querySelector('.gm-map .gm-zl'), key: !!document.querySelector('.gm-key'), heads: document.querySelectorAll('.gm-lh span').length, fills: [...new Set([...document.querySelectorAll('.gm-d:not(.gm-pie)')].map(c => c.getAttribute('fill')))], best: document.querySelectorAll('.gm-zb').length, firstCur: !!document.querySelector('.gm-zb.cur') && document.querySelector('.gm-zb').classList.contains('cur'),
      world: new Set([...document.querySelectorAll('.gm-world .gm-wg')].map(g => g.dataset.n)).size, zo: document.querySelectorAll('.gm-world .gm-zo').length, wfills: [...new Set([...document.querySelectorAll('.gm-world .gm-wd')].map(c => c.getAttribute('stroke')))], you: (document.querySelector('.gm-you') || {}).textContent,
      sk: Object.fromEntries([...document.querySelectorAll('.gm-row')].map(r => [r.querySelector('.gm-nm').textContent, r.querySelector('.gm-sk').className.replace('gm-sk', '').trim()])) }));
    await pg.goto(BASE + 'gathering-map/?z=1411', { waitUntil: 'load' }); await until(pg, async () => (await st()).dots > 0, 10000);
    let s = await st();
    s.rows >= 28 && s.dots > 100 && s.zone === 'Durotar' && s.zlOff && !s.key && s.heads === 4 && s.best >= 5 && s.on.length ? ok('gather', '/gathering-map/', `Durotar: ${s.rows} herbs, ${s.dots} dots, ${s.on.join(', ')} on`) : fail('gather', '/gathering-map/', JSON.stringify(s).slice(0, 300));
    // zoom in: the game's own minimap pictures (real ground) come in, and every one of them exists
    const m = await pg.$('.gm-map'), bx = await m.boundingBox();
    for (let i = 0; i < 6; i++) { await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await pg.mouse.wheel(0, -200); await pg.waitForTimeout(100); }
    await until(pg, async () => (await st()).ter > 0); await pg.waitForTimeout(800); s = await st();
    s.ter > 0 && !pg.missing.length ? ok('gather', '/gathering-map/', `zoomed in: ${s.ter} ground pictures`) : fail('gather', '/gathering-map/', `zoomed in: ${s.ter} ground pictures, missing ${pg.missing.slice(0, 3)}`);
    // a herb you click stays picked in the address and after a reload
    await pg.click('.gm-row:has(.gm-nm:text-is("Mageroyal")) .gm-tog');
    await until(pg, async () => (await st()).on.includes('Mageroyal'));
    const url = pg.url(); await pg.reload({ waitUntil: 'load' }); await until(pg, async () => (await st()).dots > 0, 10000); s = await st();
    /[?&]n=[^&]*mageroyal/.test(url) && s.on.includes('Mageroyal') ? ok('gather', '/gathering-map/', 'a picked herb stays after a reload') : fail('gather', '/gathering-map/', `after a reload: ${s.on.join(', ')} (${url})`);
    // Mining: one spot can grow several ores, shown as a split dot
    await pg.goto(BASE + 'gathering-map/?p=ore&z=1417&n=silver-vein,gold-vein,mithril-deposit,truesilver-deposit', { waitUntil: 'load' }); await until(pg, async () => (await st()).pies > 0, 10000); s = await st();
    s.zone === 'Arathi Highlands' && s.pies > 20 ? ok('gather', '/gathering-map/?p=ore', `Arathi Highlands: ${s.pies} spots shared by several ores`) : fail('gather', '/gathering-map/?p=ore', JSON.stringify(s).slice(0, 300));
    // (24 Dec) a zone's number is the dots on its map: Burning Steppes said 1,441 ore spots for 225 places, each counted once per kind of vein
    await pg.goto(BASE + 'gathering-map/?p=ore&z=1428', { waitUntil: 'load' }); await until(pg, async () => (await st()).dots > 0, 10000);
    { const said = await pg.evaluate(() => [document.querySelector('.gm-zl span').textContent, document.querySelector('.gm-zb.cur .gm-zc').textContent].map(t => +t.replace(/\D/g, ''))), d = (await st()).dots;
      said[0] === d && said[1] === d ? ok('gather', '/gathering-map/?p=ore', 'Burning Steppes: ' + d + ' spots in the head, in Best zones and on the map') : fail('gather', '/gathering-map/?p=ore', JSON.stringify([said, d])); }
    // (board, 24 Dec) what stands at one time: well under the spots of a zone, one Black Lotus in each of its four zones, no kind more often than it has spots
    { const u = await pg.evaluate(async () => { const D = await fetch('/gathering-map/data/nodes.json').then(r => r.json()), bad = [], lotus = [];
        for (const um in D.z) { let up = 0, n = 0; for (const i in D.z[um][2]) { const c = D.z[um][2][i], v = (D.u[um] || {})[i]; if (v == null || v > c || v < 0) bad.push([um, D.n[i][1], c, v]); up += v; n += c; if (D.n[i][1] === 'Black Lotus') lotus.push(v); } if (n > 50 && up > n / 2) bad.push([D.z[um][0], n, up]); }
        // a rare vein stands in a common one's place: never more of them in a zone than common ones (24 Dec: 21 gold veins in Tanaris, and its iron was missing)
        const rare = Object.keys(D.z).filter(um => { let r = 0, c = 0; for (const i in D.z[um][2]) if (D.n[i][2] === 'ore') /Silver|Gold|Truesilver/.test(D.n[i][1]) ? r += D.u[um][i] : c += D.u[um][i]; return r > 1 && r > c / 4; }).map(um => D.z[um][0]);
        if (rare.length) bad.push(['more than one rare vein to four common ones', rare.join(', ')]); const iron = D.n.findIndex(n => n[1] === 'Iron Deposit'); if (!((D.d['1446'] || {})[iron] || []).length) bad.push(['no iron in Tanaris']);
        return { bad: bad.slice(0, 5), lotus }; });
      !u.bad.length && u.lotus.length >= 4 && u.lotus.every(v => v === 1) ? ok('gather', '/gathering-map/', 'what stands at one time: under half of every zone, one Black Lotus in ' + u.lotus.length + ' zones') : fail('gather', '/gathering-map/', JSON.stringify(u)); }
    // your file: Herbalism 150 colours each herb like the game and starts with herbs that still give points
    await pg.goto(BASE + 'gathering-map/', { waitUntil: 'load' }); await until(pg, async () => (await st()).dots > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), GATHER);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => /150/.test((await st()).you), 6000); s = await st();
    const good = s.on.every(n => ['or', 'ye', 'gr'].includes(s.sk[n]));
    /Herbalism 150/.test(s.you) && /next: Fadeleaf at 160/.test(s.you) && s.key && s.zlOff && s.wfills.length && s.wfills.every(f => ['#ff9a3d', '#ffd23f', '#5fd16a', '#a39d92'].includes(f)) && s.sk['Liferoot'] === 'or' && s.sk['Kingsblood'] === 'ye' && s.sk['Bruiseweed'] === 'gr' && s.sk['Peacebloom'] === 'gy' && s.sk['Fadeleaf'] === 'no' && good && s.on.length && s.world && /Kalimdor/.test(s.zone)
      ? ok('gather', '/gathering-map/', `game file: Herbalism 150, opens ${s.zone} with ${s.on.join(', ')}`) : fail('gather', '/gathering-map/', `game file: "${s.you}", ${s.zone} (first best zone ${s.firstCur ? '' : 'NOT '}current), on ${s.on}, Liferoot ${s.sk['Liferoot']}, Kingsblood ${s.sk['Kingsblood']}, Bruiseweed ${s.sk['Bruiseweed']}, Peacebloom ${s.sk['Peacebloom']}, Fadeleaf ${s.sk['Fadeleaf']}`);
    // both continents (Jun, 5 Dec: "should it not show both continents"): no zone in the address opens Kalimdor and the Eastern Kingdoms with
    // every spot; each dot lands inside its own zone's shape; a zone shows its count on hover and opens on a click; Both continents goes back
    await pg.goto(BASE + 'gathering-map/?n=peacebloom,silverleaf,earthroot', { waitUntil: 'load' }); await until(pg, async () => (await st()).world > 0, 10000); s = await st();
    const dotsIn = await pg.evaluate(async () => {
      const [d, mini] = await Promise.all([fetch('/gathering-map/data/nodes.json').then(r => r.json()), fetch('/level-route/data/maps/mini.json').then(r => r.json())]);
      const C = { 1: [36799.81, 24533.2, 17066.6, 12799.9], 0: [35199.9, 23466.6, 16000, 7466.6] }, res = {};
      for (const um of ['1413', '1429', '1426', '1412']) {
        const zo = document.querySelector('.gm-zo[data-z="' + um + '"]'), b = mini.um[um], c = C[d.z[um][1]], pts = d.d[um]['0'] || d.d[um]['1'] || [];
        let n = 0, inn = 0; const pt = zo.ownerSVGElement.createSVGPoint();
        for (let j = 0; j + 1 < pts.length; j += 6) { const Y = b[4] - pts[j] / 100 * (b[4] - b[2]), X = b[3] - pts[j + 1] / 100 * (b[3] - b[1]); pt.x = (c[2] - Y) / c[0] * 1002; pt.y = (c[3] - X) / c[1] * 668; n++; if (zo.isPointInFill(pt)) inn++; }
        res[d.z[um][0]] = n ? Math.round(inn / n * 100) : -1;
      } return res; });
    const allIn = Object.values(dotsIn).every(v => v >= 80);   // the outlines are drawn a little inside the zone edge
    s.world === 3 && s.zo >= 38 && /^Kalimdor & Eastern Kingdoms/.test(s.zone) && !/[?&]z=/.test(pg.url()) && allIn
      ? ok('gather', '/gathering-map/', `opens on both continents: ${s.zo} zones, dots inside their own zone (${Object.entries(dotsIn).map(([k, v]) => k + ' ' + v + '%').join(', ')})`)
      : fail('gather', '/gathering-map/', 'both continents: ' + JSON.stringify({ world: s.world, zo: s.zo, zone: s.zone, url: pg.url(), dotsIn }));
    const bar = pg.locator('.gm-zo[data-z="1413"]'), bb = await bar.boundingBox();
    await pg.mouse.move(bb.x + bb.width * .55, bb.y + bb.height * .45); await until(pg, () => pg.evaluate(() => !document.querySelector('.gm-tip').hidden), 2000);
    const tipTx = await pg.evaluate(() => document.querySelector('.gm-tip').textContent);
    // a drag that ends on a zone does not open it; a click does
    await pg.mouse.down(); await pg.mouse.move(bb.x + bb.width * .55 + 40, bb.y + bb.height * .45 + 10, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(250);
    const afterDrag = await st();
    await pg.mouse.move(1, 1); await pg.waitForTimeout(100);
    const bb2 = await bar.boundingBox(); await pg.mouse.click(bb2.x + bb2.width * .55, bb2.y + bb2.height * .45);
    await until(pg, async () => (await st()).zone === 'The Barrens', 3000); s = await st();
    /^The Barrens/.test(tipTx) && /Click to open the zone/.test(tipTx) && afterDrag.world && s.zone === 'The Barrens' && s.dots > 50 && /[?&]z=1413/.test(pg.url())
      ? ok('gather', '/gathering-map/', `a zone says "${tipTx.slice(0, 40)}…" on hover, a drag doesn't open it, a click opens The Barrens`) : fail('gather', '/gathering-map/', JSON.stringify({ tipTx, afterDrag: afterDrag.world, zone: s.zone, url: pg.url() }));
    await pg.click('.gm-back'); await until(pg, async () => (await st()).world > 0, 3000); s = await st();
    s.world === 3 && !/[?&]z=/.test(pg.url()) ? ok('gather', '/gathering-map/', '"Both continents" goes back, same herbs on') : fail('gather', '/gathering-map/', 'back: ' + JSON.stringify({ world: s.world, url: pg.url() }));
    // zooming in on both continents (Jun, 5 Dec: "what happened to the real 3d image map", "the zoom in is very bad", "full highest resolution"):
    // at every wheel step to 16x the game's real ground is there and sharper than the screen (at least one picture pixel per screen pixel),
    // the painted map is gone from the first steps on, only the pictures in view load, and every one of them exists
    const zs = []; await pg.mouse.move(1, 1);
    const fig = await pg.locator('.gm-mv').boundingBox();
    for (let i = 0; i < 14; i++) {
      await pg.mouse.move(fig.x + fig.width * .28, fig.y + fig.height * .36); await pg.mouse.wheel(0, -300); await pg.waitForTimeout(220);
      await until(pg, () => pg.evaluate(() => +getComputedStyle(document.querySelector('.gm-world .gm-pic')).opacity <= .05), 1000);   // the painted map's .35 s fade
      zs.push(await pg.evaluate(() => {
        const svg = document.querySelector('.gm-world'), vb = svg.getAttribute('viewBox').split(' ').map(Number), ims = [...svg.querySelectorAll('.gm-gr image')];
        const sharp = Math.max(0, ...ims.map(im => 512 / Math.max(1e-6, im.getBoundingClientRect().width)));   // every ground picture is 512 px across
        return { s: +(100 / vb[2]).toFixed(2), n: ims.length, pic: +getComputedStyle(svg.querySelector('.gm-pic')).opacity, sharp: +sharp.toFixed(2), full: ims.filter(im => /\/t\//.test(im.getAttribute('href'))).length };
      }));
    }
    await pg.waitForTimeout(800);
    const zBad = zs.filter(z => z.n < 1 || z.pic > .05 || z.sharp < 1 || z.n > 110);
    const zTop = zs[zs.length - 1];
    !zBad.length && zTop.s >= 15.9 && zTop.full > 0 && !pg.missing.length
      ? ok('gather', '/gathering-map/', `zooming in to ${zTop.s}x: real ground at every step, ${Math.min(...zs.map(z => z.sharp))}+ picture pixels per screen pixel, at most ${Math.max(...zs.map(z => z.n))} pictures`)
      : fail('gather', '/gathering-map/', 'zoom in: ' + JSON.stringify({ zBad: zBad.slice(0, 3), top: zTop, missing: pg.missing.slice(0, 3) }));
    // both looks (Jun, 5 Dec: "is there option to have both?"): Painted map swaps the ground for the game's painted map, stops at 4x
    // (past that it only blurs), and is kept after a reload; Real ground brings the ground back (kept hidden under the painted map: no flash)
    await pg.click('[data-look="paint"]'); await until(pg, () => pg.evaluate(() => document.querySelector('.gm-world').getAnimations({ subtree: true }).length === 0 && [...document.querySelectorAll('.gm-world .gm-gr')].every(g => +getComputedStyle(g).opacity === 0)), 5000);   // (the .35 s fade takes longer on a busy machine)
    const paint = await pg.evaluate(() => { const svg = document.querySelector('.gm-world'); return { n: [...svg.querySelectorAll('.gm-gr')].filter(g => +getComputedStyle(g).opacity > 0).reduce((n, g) => n + g.querySelectorAll('image').length, 0), pic: +getComputedStyle(svg.querySelector('.gm-pic')).opacity, s: +(100 / +svg.getAttribute('viewBox').split(' ')[2]).toFixed(2), inOff: document.querySelector('[data-zoom="1"]').disabled }; });
    await pg.reload({ waitUntil: 'load' }); await until(pg, async () => (await st()).world > 0, 10000);
    const kept = await pg.evaluate(() => document.querySelector('[data-look="paint"]').getAttribute('aria-pressed'));
    await pg.click('[data-look="ground"]'); await pg.waitForTimeout(500);
    const back = await pg.evaluate(() => document.querySelectorAll('.gm-world .gm-gr image').length);
    !paint.n && paint.pic > .95 && paint.s <= 4 && paint.inOff && kept === 'true' && back > 0
      ? ok('gather', '/gathering-map/', `Painted map: painted only, stops at ${paint.s}x, kept after a reload; Real ground: ${back} ground pictures back`)
      : fail('gather', '/gathering-map/', 'looks: ' + JSON.stringify({ paint, kept, back }));
    // names (board review 5 Dec, wowf.io's last edge): at 1x the two continents and the big zones, every zone from 1.3x; never two names
    // on top of each other, never one cut by the map's edge
    const names = async () => pg.evaluate(() => {
      const R = document.querySelector('.gm-world').getBoundingClientRect(), v = [...document.querySelectorAll('.gm-lb text')].filter(t => t.getAttribute('visibility') === 'visible').map(t => [t.textContent, t.getBoundingClientRect()]);
      const out = v.filter(([, r]) => r.left < R.left - .5 || r.right > R.right + .5 || r.top < R.top - .5 || r.bottom > R.bottom + .5).map(x => x[0]);
      const over = []; v.forEach(([a, r], i) => v.slice(i + 1).forEach(([b, q]) => { if (r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top) over.push(a + '/' + b); }));
      return { n: v.length, cont: v.filter(([t]) => /^(Kalimdor|Eastern Kingdoms)$/.test(t)).length, out, over };
    });
    await pg.goto(BASE + 'gathering-map/', { waitUntil: 'load' }); await until(pg, async () => (await st()).world > 0, 10000); await pg.waitForTimeout(400);
    // the two continent pictures are the biggest thing on a phone's first screen (LCP) and the map script finds them late: the page
    // preloads exactly the ones the first view draws (speed, 6 Dec)
    const pre = await pg.evaluate(() => { const want = [...document.querySelectorAll('.gm-mv image')].map(i => i.getAttribute('href')).filter(h => /\/maps\/\d+\.webp$/.test(h));
      const got = [...document.querySelectorAll('link[rel=preload][as=image]')].map(l => l.getAttribute('href')); return { want: [...new Set(want)].sort(), got: got.sort() }; });
    pre.want.length === 2 && JSON.stringify(pre.want) === JSON.stringify(pre.got) ? ok('gather', '/gathering-map/', 'both continent pictures preloaded, nothing else: ' + pre.got.join(', '))
      : fail('gather', '/gathering-map/', 'continent preloads ' + JSON.stringify(pre));
    const n1 = await names();
    const fb = await pg.locator('.gm-mv').boundingBox();
    for (let i = 0; i < 3; i++) { await pg.mouse.move(fb.x + fb.width * .1, fb.y + fb.height * .5); await pg.mouse.wheel(0, -300); await pg.waitForTimeout(220); }
    await pg.mouse.move(1, 1); await pg.waitForTimeout(300); const n2 = await names();
    n1.cont === 2 && n1.n >= 10 && n2.n >= 6 && !n2.cont && ![...n1.out, ...n2.out, ...n1.over, ...n2.over].length
      ? ok('gather', '/gathering-map/', `names: ${n1.n} at 1x (both continents, big zones), ${n2.n} zoomed in, none covering another or cut by the edge`)
      : fail('gather', '/gathering-map/', 'names: ' + JSON.stringify({ n1, n2 }));
    // an open zone (board review 5 Dec): the rest dimmed, its own border, a dimmed neighbour opens on a click
    await pg.goto(BASE + 'gathering-map/?z=1413', { waitUntil: 'load' }); await until(pg, async () => (await st()).dots > 0, 10000);
    const fr = await pg.evaluate(() => ({ out: !!document.querySelector('.gm-mv .gm-out'), own: !!document.querySelector('.gm-mv .gm-own'), nb: document.querySelectorAll('.gm-mv .gm-zo').length }));
    const du = await pg.locator('.gm-mv .gm-zo[data-z="1411"]').boundingBox(); await pg.mouse.click(du.x + du.width * .5, du.y + du.height * .6);
    await until(pg, async () => (await st()).zone === 'Durotar', 3000); const fz = (await st()).zone;
    fr.out && fr.own && fr.nb >= 4 && fz === 'Durotar' ? ok('gather', '/gathering-map/?z=1413', `The Barrens open: the rest dimmed, ${fr.nb} neighbours to click, a click on Durotar opens it`)
      : fail('gather', '/gathering-map/?z=1413', 'zone frame: ' + JSON.stringify({ fr, fz }));
    // every dot reads on any ground (board review 5 Dec: yellow and red dots melted into the Barrens): zoomed in on 3 zones, each lone dot's
    // colour stands out 3:1 from the dark ring around it, so no ground colour can swallow it
    const zname = n1.n;
    const contrast = [];
    for (const [um, name] of [['1413', 'The Barrens'], ['1434', 'Stranglethorn Vale'], ['1446', 'Tanaris']]) {
      await pg.goto(BASE + 'gathering-map/?p=herb', { waitUntil: 'load' }); await until(pg, async () => (await st()).world > 0, 10000); await pg.mouse.move(1, 1);
      const zb = await pg.locator('.gm-zo[data-z="' + um + '"]').boundingBox();
      for (let i = 0; i < 9; i++) { await pg.mouse.move(zb.x + zb.width / 2, zb.y + zb.height / 2); await pg.mouse.wheel(0, -300); await pg.waitForTimeout(200); }
      await pg.mouse.move(1, 1); await pg.waitForTimeout(1500);
      const mv = await pg.locator('.gm-mv').boundingBox(), png = (await pg.screenshot({ clip: mv })).toString('base64');
      contrast.push(await pg.evaluate(async ([png, mv, name]) => {
        const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
        const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data, sx = cv.width / mv.width;
        const L = (x, y) => { const i = (Math.round(y * sx) * cv.width + Math.round(x * sx)) * 4, f = v => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); return .2126 * f(px[i]) + .7152 * f(px[i + 1]) + .0722 * f(px[i + 2]); };
        const dw = parseFloat(getComputedStyle(document.querySelector('.gm-world')).getPropertyValue('--dw')), pts = [];
        document.querySelectorAll('.gm-world .gm-wd').forEach(p => { const m = p.getScreenCTM(), n = p.getAttribute('d').match(/-?[\d.]+/g).map(Number);
          for (let j = 0; j + 1 < n.length; j += 2) { const x = m.a * n[j] + m.c * n[j + 1] + m.e - mv.x, y = m.b * n[j] + m.d * n[j + 1] + m.f - mv.y; if (x > 30 && y > 30 && x < mv.width - 30 && y < mv.height - 30) pts.push([x, y]); } });
        const lab = [...document.querySelectorAll('.gm-lb text')].filter(t => t.getAttribute('visibility') === 'visible').map(t => t.getBoundingClientRect());   // names sit on top: skip dots under one
        const lone = pts.filter(([x, y]) => pts.filter(([u, v]) => Math.hypot(u - x, v - y) < dw + 6).length === 1 && !lab.some(r => x + mv.x > r.left - dw && x + mv.x < r.right + dw && y + mv.y > r.top - dw && y + mv.y < r.bottom + dw)).slice(0, 60);
        let good = 0; const bad = [];
        for (const [x, y] of lone) {
          const rs = []; for (let a = 0; a < 12; a++) rs.push(L(x + Math.cos(a * Math.PI / 6) * (dw / 2 + .7), y + Math.sin(a * Math.PI / 6) * (dw / 2 + .7)));
          const ring = rs.sort((u, v) => u - v)[6];   // the ring all round the dot (the median, so one bright neighbour doesn't count)
          if ((L(x, y) + .05) / (ring + .05) >= 3) good++; else if (bad.length < 3) { const i = (Math.round(y * sx) * cv.width + Math.round(x * sx)) * 4; bad.push([Math.round(x), Math.round(y), px[i], px[i + 1], px[i + 2], +ring.toFixed(3)]); }
        }
        return { name, dots: lone.length, good, bad };
      }, [png, mv, name]));
    }
    const tipGone = await pg.evaluate(() => document.querySelector('.gm-tip').hidden);   // the zone card left the map with the mouse
    const cOk = contrast.every(c => c.dots >= 8 && c.good / c.dots >= .9) && tipGone;
    cOk && zname >= 10 ? ok('gather', '/gathering-map/', 'dots stand out 3:1 from their ring on any ground: ' + contrast.map(c => `${c.name} ${c.good}/${c.dots}`).join(', '))
      : fail('gather', '/gathering-map/', 'dot contrast: ' + JSON.stringify({ contrast, zname, tipGone }));
    // zone names read on snow and sand (board review 5 Dec: Winterspring, Dun Morogh, Tanaris washed out): at 1x the letters' colour stands 6:1
    // above the middle of the name's box, which the dark halo keeps dark on any ground (without it: Tanaris 3.2:1, Winterspring 3.9:1)
    {
      await pg.goto(BASE + 'gathering-map/', { waitUntil: 'load' }); await until(pg, async () => (await st()).world > 0, 10000); await pg.mouse.move(1, 1); await pg.waitForTimeout(1200);
      const lc = [];
      for (const name of ['Winterspring', 'Dun Morogh', 'Tanaris']) {
        const r = await pg.evaluate(n => { const t = [...document.querySelectorAll('.gm-lb text')].find(x => x.textContent === n && x.getAttribute('visibility') === 'visible'); return t && t.getBoundingClientRect().toJSON(); }, name);
        if (!r) { lc.push({ name, shown: false }); continue; }
        const png = (await pg.screenshot({ clip: { x: r.x, y: r.y, width: r.width, height: r.height } })).toString('base64');
        lc.push(await pg.evaluate(async ([png, name]) => {
          const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
          const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data, f = v => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4), L = [];
          for (let i = 0; i < px.length; i += 4) L.push(.2126 * f(px[i]) + .7152 * f(px[i + 1]) + .0722 * f(px[i + 2]));
          const c = getComputedStyle(document.querySelector('.gm-lb text:not(.gm-cn)')).fill.match(/[\d.]+/g).map(Number), hi = .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]);
          L.sort((a, b) => a - b); const mid = L[Math.floor(L.length / 2)];
          return { name, ratio: +((hi + .05) / (mid + .05)).toFixed(2) };
        }, [png, name]));
      }
      lc.every(c => c.ratio >= 6) ? ok('gather', '/gathering-map/', 'zone names read on snow and sand at 1x: ' + lc.map(c => `${c.name} ${c.ratio}:1`).join(', '))
        : fail('gather', '/gathering-map/', 'name contrast: ' + JSON.stringify(lc));
    }
    pg.errs.length ? fail('gather', '/gathering-map/', pg.errs.join(' | ')) : ok('gather', '/gathering-map/', 'no script errors');
    await pg.context().close();
  }

  // ---- phoneinputs: on a phone a box to type in is as tall as the buttons and selects beside it (22 Dec, designer: Home's
  //      Level box was 52 px beside a 40 px class box, the padding was added to the height; the lists' level boxes too) ----
  console.log('phoneinputs: level boxes as tall as the controls beside them');
  for (const [p, sel, want] of [['', '.ws-pgo :is(input, .ws-fbtn)', 44], ['quest/', '.hq-lvr input'], ['item/', '.hq-lvr input'], ['recipe/', '.hq-lvr input']]) {
    const pg = await newPage();
    await pg.setViewportSize({ width: 390, height: 844 });
    await pg.goto(BASE + p, { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(s => !!document.querySelector(s), sel), 10000); await unfold(pg);
    await until(pg, () => pg.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetHeight > 0; }, sel), 10000);
    const hs = await pg.evaluate(s => [...document.querySelectorAll(s)].map(e => Math.round(e.getBoundingClientRect().height)), sel);
    hs.length && hs.every(h => h === (want || 40)) ? ok('phoneinputs', '/' + p, `level box ${want || 40}px tall`) : fail('phoneinputs', '/' + p, 'level boxes ' + JSON.stringify(hs) + ' px tall, want ' + (want || 40));
    await pg.context().close();
  }

  // ---- phonectl: on a touch phone a control the 40 px tap rule makes taller keeps its words in the middle (22 Dec). The Level
  //      route's switches, tabs and fold arrows join it with that page's own look fixes. ----
  console.log('phonectl: words in the middle of tall buttons');
  {
    const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), pg = await cx.newPage();
    for (const [p, sel] of [['auction-house/', '.ah-cats > summary'], ['profession-leveling/', 'button.rkp']]) {
      await pg.goto(BASE + p, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetHeight > 0; }, sel), 15000);
      const m = await pg.evaluate(s => { const e = [...document.querySelectorAll(s)].find(x => x.offsetHeight > 0); if (!e) return null; const b = e.getBoundingClientRect();
        const g = document.createRange(); g.selectNodeContents(e); const rs = [...g.getClientRects(), ...(e.querySelector('img, .ico') ? [e.querySelector('img, .ico').getBoundingClientRect()] : [])].filter(x => x.width > 1 && x.height > 3 && x.height < b.height - 1);
        const t = Math.min(...rs.map(x => x.top)), z = Math.max(...rs.map(x => x.bottom)); return { h: Math.round(b.height), off: Math.round(Math.abs((t - b.top) - (b.bottom - z))) }; }, sel);
      m && m.h <= 44 && m.off <= 4 ? ok('phonectl', '/' + p, `${sel} ${m.h}px, content in the middle`) : fail('phonectl', '/' + p, sel + ' ' + JSON.stringify(m));
    }
    await cx.close();
  }

  // ---- midbox: on a phone, every page: what is in a button, summary, switch or label sits in the middle of its box (2 px), a
  //      switch's parts are equal and run the width of the page, and controls side by side have one height (22 Dec, Jun:
  //      "everything to align"; the 40 px tap rule made boxes taller and left the words at the top left) ----
  console.log('midbox: words in the middle of their boxes, controls in a row one height, every page');
  {
    const q = pages(), res = [];
    await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const p = q.shift();
      const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), pg = await cx.newPage();
      if (srv) await pg.route(/\/api\//, r => r.fulfill({ status: 404, body: '' }));
      await pg.goto(BASE + p, { waitUntil: 'load' }); await settled(pg);
      res.push([p, await pg.evaluate(() => {
        const bad = new Set(), n = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : e.classList[0] ? '.' + e.classList[0] : '') + ' "' + e.textContent.trim().slice(0, 20) + '"';
        const ink = e => { let t = 1e9, m = -1e9, l = 1e9, r = -1e9; const add = k => { if (k.width < 2 || k.height < 4 && !(k.height >= 2 && k.width > 40)) return;   /* (a bar under the words is one with them) */  t = Math.min(t, k.top); m = Math.max(m, k.bottom); l = Math.min(l, k.left); r = Math.max(r, k.right); };
          const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let x; (x = w.nextNode());) { const c = getComputedStyle(x.parentElement); if (!x.data.trim() || c.visibility === 'hidden' || c.position === 'absolute') continue; const g = document.createRange(); g.selectNodeContents(x); [...g.getClientRects()].forEach(add); }
          e.querySelectorAll('img, svg, i, input').forEach(x => { if (getComputedStyle(x).position !== 'absolute') add(x.getBoundingClientRect()); }); return m < 0 ? null : { t, m, l, r }; };
        document.querySelectorAll('button, [role=button], .btn, summary, .ws-utabs > label').forEach(e => { if (!e.offsetParent) return; const b = e.getBoundingClientRect(); if (b.height < 30 || b.height > 60) return;
          const k = ink(e); if (!k) return; const v = ((k.t - b.top) - (b.bottom - k.m)) / 2; if (Math.abs(v) > 2) bad.add(n(e) + ' ' + v.toFixed(1) + ' px off the middle');
          if (/-(seg|tabs)\b/.test(e.parentElement.className) && !e.querySelector('img, .gm-ic')) { const h = ((k.l - b.left) - (b.right - k.r)) / 2; if (Math.abs(h) > 2) bad.add(n(e) + ' ' + h.toFixed(1) + ' px off centre'); } });
        document.querySelectorAll('.ah-seg, .wh-seg, .cs-seg, .rr-seg, .gm-tabs').forEach(s => { if (!s.offsetParent) return; const w = [...s.children].map(x => x.getBoundingClientRect().width), r = s.getBoundingClientRect(), pr = document.querySelector('main').getBoundingClientRect();
          if (Math.max(...w) - Math.min(...w) > 1.5) bad.add('switch parts ' + w.map(Math.round).join('/')); if (r.width < 330) bad.add('switch only ' + Math.round(r.width) + ' px wide'); if (s.scrollWidth > s.clientWidth + 1) bad.add('switch runs over'); });
        const C = [...document.querySelectorAll('button, select, summary, input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=hidden])')].filter(e => e.offsetParent && !e.closest('.minibar, #toTop')).map(e => ({ e, r: e.getBoundingClientRect() })).filter(x => x.r.height >= 30 && x.r.height < 70 && x.r.width > 24);
        for (let i = 1; i < C.length; i++) { const a = C[i - 1], z = C[i]; if (a.e.id === 'toTop' || z.e.classList.contains('topb')) continue; const ov = Math.min(a.r.bottom, z.r.bottom) - Math.max(a.r.top, z.r.top); if (ov > 20 && (Math.abs(a.r.height - z.r.height) > 1.5)) bad.add(n(a.e) + ' ' + Math.round(a.r.height) + ' beside ' + n(z.e) + ' ' + Math.round(z.r.height) + ' px'); }
        return [...bad]; })]);
      await cx.close(); } }));
    const off = res.filter(r => r[1].length);
    off.length ? off.forEach(r => fail('midbox', '/' + r[0], r[1].slice(0, 4).join('; '))) : ok('midbox', 'all', res.length + ' pages: words in the middle, rows one height, switches full width');
  }

  // ---- frame: one page frame (22 Dec, Jun: "everything to align and organized"; design-lead/line-up-1222/SPEC.md): on every
  //      page the icon, title, line and first row sit on the same spot, on a phone the logo too, and nothing scrolls sideways.
  //      lineup: scripts/align.cjs finds nothing that is off by a little (edges, gaps, heights, icon and text not level). ----
  console.log('frame + lineup: every page starts on the same spot, and what is in it lines up');
  {
    const align = require('./align.cjs'), q = [], res = [];
    // (the Level route has the same spots with its own parts, .wf-head; what is in its page joins the lineup part with its own look set)
    for (const w of [1440, 390, 1100, 820]) for (const p of [...pages().filter(p => p), 'item/2140', 'item/?v=best', 'quest/783', 'recipe/2329']) q.push([p, w]);
    await Promise.all([0, 1, 2, 3, 4].map(async () => { while (q.length) { const [p, w] = q.shift(), ph = w < 900;   // (820 px: a tablet, the top bar; 1100 px: a small laptop, the side panel beside a narrow page)
      const cx = await browser.newContext({ viewport: { width: w, height: ph ? 844 : 1000 }, isMobile: w < 600, hasTouch: ph }), pg = await cx.newPage();
      if (srv) await pg.route(/\/api\//, r => r.fulfill({ status: 404, body: '' }));
      await pg.goto(BASE + p, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-ph, .wf-head > .ws-h1c')), 15000); await settled(pg);
      const m = await pg.evaluate(() => { const R = e => e.getBoundingClientRect(), lr = document.querySelector('.wf-head > .ws-h1c'), h = lr ? lr.parentElement : document.querySelector('.ws-ph'); if (!h) return null;
        const t = h.querySelector('h1'), i = h.querySelector('.ws-crest, .hd-sq'), l = h.querySelector('.ws-pl, .wf-lead'), lh = parseFloat(getComputedStyle(t).lineHeight), g = document.createRange(); g.selectNodeContents(lr ? t.lastChild : t);
        const hb = lr ? Math.max(R(l).bottom, R(i).bottom, R(h).top + (innerWidth < 900 ? 0 : 58)) : R(h).bottom;
        let n = lr ? h.querySelector('.wf-start') : h.nextElementSibling; while (n && !(n.offsetParent && R(n).height > 1)) n = n.nextElementSibling;
        const lg = document.querySelector('.ws-head .ws-wm'), gr = lg && R(lg);
        return { ti: [g.getBoundingClientRect().left, R(t).top, parseFloat(getComputedStyle(t).fontSize)], ic: [R(i).left, R(i).top, R(i).width], ln: [R(l).left + parseFloat(getComputedStyle(l).paddingLeft), Math.round((R(l).top - R(t).top) / lh)],
          gap: n ? R(n).top - hb : 0, fy: n ? R(n).top : 0, fx: n ? R(n).left : R(h).left, cut: l.scrollWidth > l.clientWidth + 1 || l.scrollHeight > l.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1,
          lines: Math.round(R(l).height / 20), holes: (() => {   // empty stretches: everything drawn between the head and the footer, as rows of pixels
            const I = [], root = document.querySelector('main') || document.querySelector('.wrap'), put = r => { if (r.width > 1 && r.height > 0) I.push([r.top, r.bottom]); }, end = document.querySelector('.ws-foot');
            const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
            while (w.nextNode()) { const n = w.currentNode; if (n.nodeType === 3) { if (n.textContent.trim() && n.parentElement.checkVisibility()) { g.selectNodeContents(n); [...g.getClientRects()].forEach(put); } continue; }
              if (!n.checkVisibility() || /^(SCRIPT|STYLE)$/.test(n.tagName)) continue; const s = getComputedStyle(n);
              if (/^(IMG|CANVAS|svg|INPUT|SELECT|BUTTON|IFRAME|TEXTAREA)$/.test(n.tagName) || !/, 0\)$|^transparent$/.test(s.backgroundColor) || s.backgroundImage !== 'none' || parseFloat(s.borderLeftWidth)) put(R(n)); else { if (parseFloat(s.borderBottomWidth)) put({ width: 9, height: 1, top: R(n).bottom - 1, bottom: R(n).bottom }); if (parseFloat(s.borderTopWidth)) put({ width: 9, height: 1, top: R(n).top, bottom: R(n).top + 1 }); } }
            if (end && root.getBoundingClientRect().height > parseFloat(getComputedStyle(root).minHeight || 0) + 1) I.push([R(end).top, R(end).top + 1]);   // (a short page's footer stands at the bottom of the screen)
            I.sort((a, b) => a[0] - b[0]); const out = []; let y = hb;
            for (const [a, b] of I) { if (a - y > 48) out.push(Math.round(a - y) + ' px at y ' + Math.round(y)); y = Math.max(y, b); }
            return out; })(),
          caps: [...document.querySelectorAll('main *, .wrap *')].filter(e => !e.childElementCount && e.offsetParent && e.textContent.trim().length > 1 && getComputedStyle(e).textTransform === 'uppercase').map(e => e.textContent.trim().slice(0, 20)).slice(0, 3),
          // a row of buttons that wraps: every row starts at the same left, and none wraps with over half the page free beside it (board, 22 Dec)
          wraps: (() => { const root = document.querySelector('main') || document.querySelector('.wrap'), W = R(h), out = [], T = [...root.querySelectorAll('*')].filter(e => (!e.childElementCount || /^(BUTTON|SELECT|IMG|svg|CANVAS)$/.test(e.tagName)) && e.checkVisibility()).map(R).filter(r => r.width > 4 && r.height > 4);
            for (const p of new Set([...root.querySelectorAll('button')].map(b => b.parentElement))) { const B = [...p.children].filter(e => e.tagName === 'BUTTON' && e.checkVisibility()).map(R).filter(r => r.height < 60); const ps = getComputedStyle(p), f1 = [...p.children].find(e => e.checkVisibility()); if (B.length < 4 || p.closest('.gm-map') || !/flex/.test(ps.display) || ps.flexWrap === 'nowrap' || f1.tagName !== 'BUTTON') continue;
              const rows = []; B.forEach(r => { const l = rows[rows.length - 1]; l && Math.abs(l.t - r.top) < 6 ? (l.r = Math.max(l.r, r.right)) : rows.push({ t: r.top, b: r.bottom, l: r.left, r: r.right }); }); if (rows.length < 2) continue;
              const n = p.className.split(' ')[0] || p.id || p.tagName; if (rows.some(x => Math.abs(x.l - rows[0].l) > 1)) out.push(n + ' rows start at ' + rows.map(x => Math.round(x.l)));
              if (rows.slice(0, -1).some(x => Math.min(W.right, ...T.filter(r => r.left >= x.r - 1 && r.top < x.b && r.bottom > x.t).map(r => r.left)) - x.r > W.width / 2)) out.push(n + ' wraps with half the page free'); } return out.slice(0, 3); })(),
          // names in tiles, tabs and lists are whole (Jun's board, 22 Dec: 'Journeyman', 'Alchemy' and trainer names were cut at in-between widths)
          names: [...document.querySelectorAll('.pnm, .rks b, .gm-nm, .wm-chip span, .wc-st b, .wc-bn, .hd-bpn, .hd-bmore, .hd-bsl, .gm-zl b, .hq-seg > button, .hd-cats > button, .ws-utabs > label')].filter(e => { if (!e.checkVisibility()) return false; g.selectNodeContents(e); const k = g.getBoundingClientRect(), a = e.parentElement.getBoundingClientRect(); return e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || (a.width > 0 && k.right > a.right + 1); }).map(e => e.textContent.trim().slice(0, 24)).slice(0, 3),
          // fields and buttons side by side are one height (a switch counts as one, at its own height)
          rows: (() => { const C = [...new Set([...document.querySelectorAll('main :is(button, select, input), .wrap :is(button, select, input)')].filter(e => !/^(checkbox|radio|range|file|hidden|color)$/.test(e.type) && e.checkVisibility()).map(e => e.closest('.cg-step, .hq-seg, [class*="-seg"], .seg, .gm-tabs, .cs-cls, .cg-fac, .stepper, .ws-utabs') || e))].filter(e => !e.querySelector(':scope > img:only-child') && !e.matches('.gs')).map(e => ({ e, r: R(e) })).filter(x => x.r.height >= 24 && x.r.height < 60 && x.r.width > 24), out = [];
            for (let i = 1; i < C.length; i++) { const a = C[i - 1], z = C[i]; if (Math.min(a.r.bottom, z.r.bottom) - Math.max(a.r.top, z.r.top) > 16 && Math.abs(a.r.height - z.r.height) > 2.5 && z.r.left - a.r.right >= 0 && z.r.left - a.r.right < 100) out.push([a, z].map(x => (x.e.id || x.e.className || x.e.tagName).split(' ')[0] + ' ' + Math.round(x.r.height)).join(' beside ')); } return out.slice(0, 3); })(),
          foot: (f => { if (!f) return null; const r = document.createRange(); r.selectNodeContents(f); return r.getBoundingClientRect().left; })(document.querySelector('.ws-foot span')), logo: gr && gr.width ? [gr.left, gr.top + gr.height / 2] : null, over: document.documentElement.scrollWidth > innerWidth + 1 }; });
      const bad = [], near = (a, b) => Math.abs(a - b) <= 1;
      if (!m) bad.push('no page head (.ws-ph)');
      else { const X = ph ? { t: [74, 154, 26], i: [16, 154, 44], x: 16, g: 20 } : { t: [330, 42, 32], i: [260, 44, 54], x: 260, g: 24 };
        { const b = await pg.evaluate(() => document.getElementById('jjbar').offsetHeight); m.ti[1] -= b; m.ic[1] -= b; if (m.fy) m.fy -= b; if (m.logo) m.logo[1] -= b; }   // (counted from under the line with Jun's sites, 27 Dec)
        if (!m.ti.every((v, k) => near(v, X.t[k]))) bad.push('title at ' + m.ti.map(Math.round) + ', not ' + X.t); if (!m.ic.every((v, k) => near(v, X.i[k]))) bad.push('icon at ' + m.ic.map(Math.round) + ', not ' + X.i);
        if (!near(m.ln[0], X.t[0])) bad.push('line at x ' + Math.round(m.ln[0])); if (m.cut) bad.push('the title or its line is cut'); if (m.lines > (ph ? 2 : 1)) bad.push('line takes ' + m.lines + ' lines');
        if (m.fy && !near(m.gap, X.g)) bad.push('first row ' + Math.round(m.gap) + ' px under the head, not ' + X.g); if (m.fy && !ph && !near(m.fy, 124)) bad.push('first row at ' + Math.round(m.fy) + ', not 124'); if (!near(m.fx, X.x)) bad.push('first row at x ' + Math.round(m.fx));
        if (m.foot !== null && !near(m.foot, X.x)) bad.push('footer at x ' + Math.round(m.foot)); if (m.holes.length) bad.push('empty: ' + m.holes.slice(0, 3).join(', ')); if (m.caps.length) bad.push('small capitals: ' + m.caps.join(', '));
        if (ph && !(m.logo && near(m.logo[0], 16) && near(m.logo[1], 38))) bad.push('logo at ' + m.logo); if (m.over) bad.push('scrolls sideways'); if (m.wraps.length) bad.push(m.wraps.join(', ')); if (m.names.length) bad.push('cut: ' + m.names.join(', ')); if (!ph && m.rows.length) bad.push('one row, two heights: ' + m.rows.join(', ')); }
      const al = await align.audit(pg, await pg.evaluate(() => document.querySelector('main') ? 'main' : '.wrap'));
      res.push([p, w, bad, al.map(o => `[${o.k}] ${o.p} y=${o.y} ${o.m}`)]);
      await cx.close(); } }));
    for (const [k, name, good] of [[2, 'frame', 'icon, title, line and first row on the same spot'], [3, 'lineup', 'nothing off by a little']]) {
      const off = res.filter(r => r[k].length);
      off.length ? off.forEach(r => fail(name, '/' + r[0] + ' @' + r[1], r[k].slice(0, 4).join('; '))) : ok(name, 'all', res.length / 4 + ' pages at 1440, 1100, 820 and 390 px: ' + good); }
  }

  // ---- farmpick: Farm finder's numbers are ones you can really get (22 Dec, coordinator: a level 8 monster was the best pick at
  //      4g 76s a kill, from one Small Pumpkin listed at 5g): what only a few sellers list counts at the price of all realms, or
  //      at the vendor's when none is known, and a monster that stands in one place is never the pick, and listed with Rares only. A
  //      monster whose gold is mostly drops under 5% comes after the steady ones and says so. The line above the table always names
  //      the table's first row, with Rares on too (22 Dec, board: "two different bests and no reason") ----
  console.log('farmpick: no wish prices, no monster you wait for');
  {
    const now = Math.floor(Date.now() / 1000), day = Math.floor((now - 1577836800) / 86400), D = JSON.parse(fs.readFileSync(path.join(ROOT, 'farm-finder/data/mobs.json'), 'utf8'));
    const open = D.m.filter(m => !(m[9] & 4) && !D.z[m[4]][2] && m[6] === 0), many = open.find(m => m[5] > 9 && m[7].some(d => d[0] === 2589)), one = open.find(m => m[1] === 'Ruklar the Trapper');
    const hist = (id, up, p, reg, sold = 5) => 'h,' + id + ',' + [5, 4, 3, 2, 1, 0].map(k => [day - k, p, p, up, 0, 0, sold].concat(k || !reg ? [] : [reg, reg]).join(':')).join(';');
    const run = async reg => {
      const pg = await newPage();
      await pg.route(/\/api\/bliz\?/, r => r.fulfill({ status: 200, body: ['#' + now + ',113,5', 'i,3335,36100,20,20', 'i,2589,20,25000,400', 'i,4656,50100,1,1', 'i,2592,60,9000,200', 'i,16252,4000000,20,20'].join('\n') }));
      await pg.route(/\/api\/blizhs?[?/]/, r => r.fulfill({ status: 200, body: ['#' + now + ',113,4', hist(3335, 20, 36100, 36100, 1), hist(2589, 25000, 20, 24), hist(4656, 1, 50100, reg), hist(2592, 9000, 60, 70), hist(16252, 20, 4000000, 4000000)].join('\n') }));
      await pg.goto(BASE + 'farm-finder/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => /Prices:/.test(document.getElementById('src').textContent)), 15000);
      const look = () => pg.evaluate(() => { const R = [...document.querySelectorAll('#rows tr.mob')], b = document.querySelector('#answer b'); return { ans: document.getElementById('answer').textContent.trim(), pick: b && b.textContent, first: R[0] && R[0].querySelector('.mn').textContent, pk: R[0] && R[0].querySelector('td.pk .coin').textContent.replace(/\s+/g, ' '), line: document.getElementById('answer').getBoundingClientRect().height < 30, luck: R.slice(0, 20).filter(e => e.querySelector('.luck')).length }; });
      const a0 = await look();
      await pg.fill('#q', 'Scarlet Spellbinder'); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rows tr.mob').length === 1), 4000);
      const note = await pg.evaluate(() => { const e = document.querySelector('#rows .luck'); return e ? e.textContent + ': ' + e.title : ''; });
      await pg.fill('#q', 'Tirisfal Farmhand'); await until(pg, () => pg.evaluate(() => /Farmhand/.test(document.querySelector('#rows tr.mob').textContent)), 4000);
      const few = await pg.evaluate(() => { const e = document.querySelector('#rows .luck'); return e ? e.textContent + ': ' + e.title : ''; });   // a thing one person a day buys is no steady gold
      await pg.fill('#q', 'Ruklar'); await until(pg, () => pg.evaluate(() => !!document.querySelector('#rows .empty')), 4000); const off = await pg.evaluate(() => document.querySelectorAll('#rows tr.mob').length);
      await pg.click('#chips [data-c="rare"]'); await until(pg, () => pg.evaluate(() => !!document.querySelector('#rows tr.mob')), 4000);
      const tag = await pg.evaluate(() => (document.querySelector('#rows tr.mob .tag') || {}).textContent || ''); await pg.click('#rows tr.mob');
      const how = await pg.evaluate(() => [...document.querySelectorAll('tr.det .yt tbody tr')].filter(t => /Small Pumpkin/.test(t.textContent)).map(t => t.cells[1].innerText.replace(/\s+/g, ' '))[0] || '');
      await pg.fill('#q', ''); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rows tr.mob').length > 20), 4000); const a1 = await look();
      await pg.context().close(); return { a0, a1, note, few, off, tag, how };
    };
    const [a, b] = await Promise.all([run(14), run(0)]);
    const same = o => !!o.pick && o.pick === o.first && o.ans.replace(/\s+/g, ' ').includes(o.pk);
    many && one && one[5] === 1 && [a, b].every(x => same(x.a0) && same(x.a1) && /^Best steady gold at level /.test(x.a0.ans) && /^Most gold at level .*rares included/.test(x.a1.ans) && !x.a0.luck && !/Ruklar|Spellbinder/.test(x.a0.ans)) && /^mostly one rare drop: .*Crusader.*0\.75%, about 1 in 133 kills/.test(a.note) && /^mostly one thing few buy: Farmer's Broom: about [\d.]+ sold a day, you loot about 5 an hour/.test(a.few) && a.a0.line && !a.off && a.tag === 'one spot' && /^13c? c? ?price on all realms|^13 ?c price on all realms/.test(a.how) && /too few on the AH/.test(b.how)
      ? ok('farmpick', '/farm-finder/', `one pumpkin at 5g counts "${a.how}", with no other price "${b.how}"; Ruklar only with Rares; "${a.a0.ans}" is the first row, and with Rares "${a.a1.ans}"; Scarlet Spellbinder says "${a.note.split(':')[0]}"`) : fail('farmpick', '/farm-finder/', JSON.stringify([a, b]).slice(0, 900));
  }

  // ---- farmeko: Winterspring's E'ko (scripts/farm_eko.py): only with the Cache of Mau'ari, so a button of its own from level 53 up (28 Dec) ----
  console.log("farmeko: E'ko count only when you carry the cache");
  {
    const pg = await newPage(); await pg.addInitScript(() => localStorage.setItem('wf-farm', JSON.stringify({ a: 52, b: 60, elite: 1 }))); await pg.goto(BASE + 'farm-finder/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => /Prices:/.test(document.getElementById('src').textContent) && document.querySelectorAll('#rows tr.mob').length > 5), 15000);
    await pg.fill('#q', "winterfall e'ko"); await until(pg, () => pg.evaluate(() => { const r = document.querySelector('#rows tr.mob'); return !!r && /Winterfall/.test(r.textContent); }), 5000); await pg.click('#rows tr.mob');
    const see = () => pg.evaluate(() => ({ rows: document.querySelectorAll('#rows tr.mob').length, drop: [...document.querySelectorAll('tr.det .yt tbody tr')].filter(r => /Winterfall E'ko/.test(r.textContent)).length, note: /Cache of Mau'ari in your bags/.test((document.querySelector('tr.det') || document.body).textContent), link: !!document.querySelector('tr.det a[href^="/quest/975"]') }));
    const off = await see(); await pg.click('#chips [data-c="eko"]'); await until(pg, async () => (await see()).drop > 0, 5000); if (!await pg.evaluate(() => !!document.querySelector('tr.det'))) await pg.click('#rows tr.mob');
    const on = await see(); await pg.fill('#lvA', '20'); await pg.fill('#lvB', '30'); await pg.keyboard.press('Tab'); await until(pg, () => pg.evaluate(() => !document.querySelector('#chips [data-c="eko"]')), 5000);
    const low = await pg.evaluate(() => !document.querySelector('#chips [data-c="eko"]')); await pg.context().close();
    off.rows > 2 && !off.drop && off.note && off.link && on.drop === 1 && !on.note && low ? ok('farmeko', '/farm-finder/', off.rows + " monsters for \"winterfall e'ko\"; the drop counts only with the button on, which goes away below level 53") : fail('farmeko', '/farm-finder/', JSON.stringify({ off, on, low }));
  }

  // ---- farmloot: jj Snapshot's record of your loot. Until 1.23 every corpse of a loot window got the whole window's coins, and one opened
  //      again counted what was left in it as a skinning: an old record's coins and skinnings stay out, its drops stay, and
  //      the line says what a new jj Snapshot adds. A record of 1.24 (v = 2) counts coins over the corpses they are from (23 Dec) ----
  console.log('farmloot: no farm richer than it is from an old record');
  {
    const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'farm-finder/data/mobs.json'), 'utf8')), m = D.m.find(x => !(x[9] & 4) && !D.z[x[4]][2] && x[6] === 0 && x[5] > 9 && x[8].length && x[7].length), hide = m[8][0][0];
    const file = v => Buffer.from('GearSnapshotDB = {\n["name"] = "Jun",\n["loot"] = {\n' + (v ? '["v"] = ' + v + ',\n' : '') + '["m"] = {\n[' + m[0] + '] = {\n["n"] = 40,\n["c"] = 40000,\n' + (v ? '["cn"] = 20,\n' : '') + '["i"] = {\n[' + m[7][0][0] + '] = 9,\n},\n["s"] = {\n[' + hide + '] = 900,\n},\n["sn"] = 30,\n},\n},\n["pace"] = {\n[' + m[0] + '] = {\n["t"] = 400,\n["n"] = 40,\n},\n},\n},\n}\n');
    const pg = await newPage(); await pg.goto(BASE + 'farm-finder/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rows tr.mob').length > 5), 15000);
    if (!await pg.evaluate(() => document.querySelector('#chips [data-c="skin"]').classList.contains('on'))) await pg.click('#chips [data-c="skin"]');
    await pg.fill('#lvA', '1'); await pg.fill('#lvB', '63'); await pg.fill('#q', m[1]); await until(pg, () => pg.evaluate(n => [...document.querySelectorAll('#rows tr.mob')].some(r => +r.dataset.m === n), m[0]), 5000);
    const see = async v => {
      const was = await pg.evaluate(() => document.getElementById('lootSrc').innerHTML);
      await pg.setInputFiles('#snapFile', { name: 'GearSnapshot.lua', mimeType: 'text/plain', buffer: file(v) });
      await until(pg, () => pg.evaluate(w => document.getElementById('lootSrc').innerHTML !== w, was), 5000);
      if (!await pg.evaluate(() => !!document.querySelector('tr.det'))) await pg.click('#rows tr.mob[data-m="' + m[0] + '"]');
      return pg.evaluate(() => ({ line: document.getElementById('lootSrc').textContent, coin: ([...document.querySelectorAll('tr.det .yt tbody tr')].find(r => /^Coin/.test(r.textContent.trim())) || { innerText: '' }).innerText.replace(/\s+/g, ' '), skins: [...document.querySelectorAll('tr.det .yt tbody tr')].filter(r => /skinning/.test(r.textContent)).map(r => r.textContent).join('|'), drops: [...document.querySelectorAll('tr.det .yt tbody tr')].filter(r => /yours 9 in 40/.test(r.textContent)).length }));
    };
    const a = await see(0), b = await see(2); await pg.context().close();
    !a.coin && a.skins && !/yours/.test(a.skins) && a.drops === 1 && /jj Snapshot 1\.24 counts your coins and skinning too\.$/.test(a.line) && /average of 20 loots/.test(b.coin) && /20/.test(b.coin.replace('of 20 loots', '')) && /yours 900 in 30/.test(b.skins) && b.drops === 1 && !/1\.24/.test(b.line)
      ? ok('farmloot', '/farm-finder/', `${m[1]}: an old record shows its drops, no coins and no skinnings of yours; a new one "${b.coin}"`) : fail('farmloot', '/farm-finder/', JSON.stringify([m[1], a, b]).slice(0, 900));
  }

  // ---- edges: names on the World map stay inside it, the two Updates tabs share the width, "Load my recipes" and "Copy file path"
  //      have one text size, and "For" stands over its two full-width buttons (22 Dec, designer's look) ----
  console.log('edges: map names inside the map, tabs and switches full width');
  await Promise.all([1100, 820, 390].map(async w => {
    const cx = await browser.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600, hasTouch: w < 900 }), pg = await cx.newPage();
    if (srv) await pg.route(/\/api\//, r => r.fulfill({ status: 404, body: '' }));
    await pg.goto(BASE + 'world-map/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('.wm-port').length > 1), 15000);
    const m = await pg.evaluate(() => { const f = document.querySelector('figure.gm-map').getBoundingClientRect(), t = [...document.querySelectorAll('.wm-port')]; return { n: t.length, out: t.filter(e => { const r = e.getBoundingClientRect(); return r.right > f.right + 1 || r.left < f.left - 1; }).map(e => e.textContent) }; });
    m.n && !m.out.length ? ok('edges', '/world-map/ @' + w, m.n + ' dock names inside the map') : fail('edges', '/world-map/ @' + w, 'over the edge: ' + m.out.join(', '));
    await pg.goto(BASE + 'enchant-macros/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('.kn-btn').length > 1), 15000);
    const k = await pg.evaluate(() => [...document.querySelectorAll('.kn .kn-btn')].map(e => { const r = e.getBoundingClientRect(); return getComputedStyle(e).fontSize + ' ' + Math.round(r.height); }));
    new Set(k).size === 1 ? ok('edges', '/enchant-macros/ @' + w, 'the two file buttons: ' + k[0]) : fail('edges', '/enchant-macros/ @' + w, 'file buttons: ' + k.join(' | '));
    // Level route: a dungeon stop's notes stand on the steps' columns, minutes end where the XP ends (a stop as the page writes it, put in its list)
    if (w !== 820) { await pg.goto(BASE + 'level-route/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('.side .stop')].some(e => e.offsetHeight)), 30000);
      const s = await pg.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<div class="stop isdun"><div class="hd"><span class="n">90</span><b>Cave</b></div><p class="dglk"><a href="#"><i class="wi wi-skull"></i>Map</a></p><p class="bgear"><i class="wi wi-skull"></i> Upgrades</p><ul><li><input type="checkbox"><span><i class="wi wi-do"></i>Do <b>It</b></span><span class="xp">5 xp</span></li></ul></div><div class="leg"><i class="wi wi-walk bare"></i><span>Run</span><span class="mn">1 min</span></div>';
        const at = [...document.querySelectorAll('.side .stop')].find(e => e.offsetHeight); at.before(d); const x = (q, side) => { const n = d.querySelector(q), k = document.createRange(); k.selectNodeContents(n.lastChild.nodeType === 3 ? n.lastChild : n); return k.getBoundingClientRect()[side]; }, bx = q => d.querySelector(q).getBoundingClientRect();
        const r = { words: [x('.dglk a', 'left'), x('.bgear', 'left')].map(v => v - bx('li > span').left), xp: bx('.mn').right - bx('.xp').right }; d.remove(); return r; });
      s.words.every(v => Math.abs(v) <= 1.5 || (v > 0 && v < 5)) && Math.abs(s.xp) <= 1 ? ok('edges', '/level-route/ @' + w, 'dungeon notes on the steps\' columns, minutes under the XP') : fail('edges', '/level-route/ @' + w, JSON.stringify(s)); }
    // a long list fades where more is hidden and never at its real start or end (designer's list-edge rule)
    if (w === 1100) { await pg.goto(BASE + 'gathering-map/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => { const l = document.querySelector('.gm-list'); return !!l && l.scrollHeight > l.clientHeight + 100; }), 15000);
      const e = []; for (const [y, want] of [[0, '01'], [200, '11'], [1e6, '10']]) { let got = ''; await until(pg, async () => (got = await pg.evaluate(y => { const l = document.querySelector('.gm-list'); l.scrollTop = y; return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(['::before', '::after'].map(p => Math.round(+getComputedStyle(l, p).opacity)).join(''))))); }, y)) === want, 4000);   // (the list is drawn again when prices land)
        e.push(got); }
      e.join() === '01,11,10' ? ok('edges', '/gathering-map/ @' + w, 'the herb list fades only where more is hidden') : fail('edges', '/gathering-map/ @' + w, 'fade top/bottom at start, middle, end: ' + e.join());
      // whole names with the price column in too (only the live site has prices, so its room is made here)
      const cut = await pg.evaluate(() => { document.querySelector('.gm-side').classList.add('has-pr'); return [...document.querySelectorAll('.gm-nm')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent); });
      !cut.length ? ok('edges', '/gathering-map/ @' + w, 'every herb name whole beside its price') : fail('edges', '/gathering-map/ @' + w, 'cut: ' + cut.join(', ')); }
    if (w === 1100) for (const [p, s] of [['enchants/', '.tablebox'], ['level-route/', '#side'], ['world-map/', '.wm-side']]) { await pg.goto(BASE + p, { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(s => { const l = document.querySelector(s); return !!l && l.scrollHeight > l.clientHeight + 60; }, s), 30000); const e = [];
      for (const [y, want] of [[0, 1], [1e6, 0]]) { let got; await until(pg, async () => { await pg.evaluate(([s, y]) => { document.querySelector(s).scrollTop = y; }, [s, y]); await pg.waitForTimeout(250); return (got = await pg.evaluate(s => Math.round(+getComputedStyle(document.querySelector(s), '::after').opacity), s)) === want; }, 5000); e.push(got); }   // (the list may still grow after its first draw)
      e.join() === '1,0' ? ok('edges', '/' + p + ' @' + w, 'its long list fades at the end where more is hidden') : fail('edges', '/' + p + ' @' + w, 'end fade at start, end: ' + e.join()); }
    // both continents: nothing of the map's own buttons stands on a continent's name
    for (const p of ['gathering-map/', 'world-map/']) { await pg.goto(BASE + p, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => { const t = document.querySelector('.gm-map .gm-cn'); return !!t && t.getBoundingClientRect().width > 20; }), 20000); await pg.waitForTimeout(500);
      const o = await pg.evaluate(() => { const R = e => e.getBoundingClientRect(), B = [...document.querySelectorAll('.gm-map button')].filter(b => R(b).width && getComputedStyle(b).visibility !== 'hidden' && +getComputedStyle(b).opacity > .05);
        return [...document.querySelectorAll('.gm-map .gm-cn')].filter(t => R(t).width && +getComputedStyle(t).opacity > .05 && t.getAttribute('visibility') !== 'hidden').flatMap(t => B.filter(b => R(b).left < R(t).right && R(b).right > R(t).left && R(b).top < R(t).bottom && R(b).bottom > R(t).top).map(b => t.textContent + ' under ' + (b.textContent || b.className))); });
      !o.length ? ok('edges', '/' + p + ' @' + w, 'continent names clear of the buttons') : fail('edges', '/' + p + ' @' + w, o.join(', ')); }
    // a step's number stays on one line on a phone ("11" broke into 1 over 1)
    if (w === 390) { await pg.goto(BASE + 'level-route/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('.side .stop .hd .n')].filter(e => e.offsetHeight).length > 10), 30000);
      const n = await pg.evaluate(() => [...document.querySelectorAll('.side .stop .hd .n')].filter(e => e.offsetHeight > 26).map(e => e.textContent));
      !n.length ? ok('edges', '/level-route/ @' + w, 'step numbers on one line') : fail('edges', '/level-route/ @' + w, 'two lines: ' + n.slice(0, 5).join(', ')); }
    // Enchants: every enchant drawn as a card, no name, price or seller cut, the skill level with the formula beside it (22 Dec, board: "Merchant's Favor (amoun...")
    { await pg.goto(BASE + 'enchants/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#next .card').length > 6), 15000); await settled(pg);
      const c = await pg.evaluate(() => { const L = Object.values(R).map(r => [byId[r.id], r]), col = document.querySelector('#next .list'), bad = []; col.innerHTML = L.map(([e, r], i) => card(e, r, i + 1)).join('');
        for (const k of col.querySelectorAll('.card')) { const kr = k.getBoundingClientRect(), nm = k.querySelector('.nm').textContent;
          for (const e of k.querySelectorAll('.nm, .el, .ell, .ell *')) { if (!e.checkVisibility() || e.matches('.u')) continue; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (((s.overflowX !== 'visible' || e.matches('.meter')) && e.scrollWidth > e.clientWidth + 1) || r.right > kr.right - 4) { bad.push(nm + ': ' + e.textContent.trim().slice(0, 40)); break; } }
          const a = k.querySelector('.facts .chip').getBoundingClientRect(), b = k.querySelector('.facts .ell').getBoundingClientRect(); if (b.top < a.bottom && b.height < 25 && Math.abs(a.top + a.height / 2 - b.top - b.height / 2) > 1.5) bad.push(nm + ': skill and formula not level'); }
        const R1 = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().right; };   // one right edge: "I have it", "New in Forever", "Copy macro"
        for (const k of col.querySelectorAll('.card')) { const x = [...k.querySelectorAll('label, .chip.new, button')].filter(e => e.checkVisibility()).map(R1); if (Math.max(...x) - Math.min(...x) > 1) bad.push(k.querySelector('.nm').textContent + ': right edges ' + x.map(Math.round)); }
        if (![...col.querySelectorAll('.meter')].every(m => /^(under 1|\d+) of 100 ?players wear it/.test(m.textContent))) bad.push("a share without \"of 100 players wear it\"");
        return { n: L.length, bad }; });
      c.n > 20 && !c.bad.length ? ok('edges', '/enchants/ @' + w, c.n + ' cards: no name, price or seller cut') : fail('edges', '/enchants/ @' + w, c.n + ' cards, cut: ' + c.bad.slice(0, 4).join(' | ')); }
    // phones: the Stat and Slot filters are one row each that you swipe, with a fade while more is hidden (they were ten ragged rows)
    if (w === 390) for (const p of ['enchants/', 'enchant-macros/']) { await pg.goto(BASE + p, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#stats button').length > 8), 15000); await unfold(pg);
      const read = () => pg.evaluate(() => ['#stats', '#cats'].map(q => { const e = document.querySelector(q); return [new Set([...e.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().top))).size, e.scrollWidth > e.clientWidth + 40, Math.round(+getComputedStyle(e, '::before').opacity), Math.round(+getComputedStyle(e, '::after').opacity)].join(); }).join(' '));
      const a = await until(pg, async () => await read() === '1,true,0,1 1,true,0,1', 5000) || await read(); await pg.evaluate(() => ['#stats', '#cats'].forEach(q => { document.querySelector(q).scrollLeft = 1e5; }));
      const b = await until(pg, async () => await read() === '1,true,1,0 1,true,1,0', 5000) || await read(), wide = await pg.evaluate(() => document.documentElement.scrollWidth);
      a === true && b === true && wide <= 391 ? ok('edges', '/' + p + ' @' + w, 'Stat and Slot: one row each to swipe') : fail('edges', '/' + p + ' @' + w, `Stat, Slot (rows, swipes, fade left, right) at the start ${a}, at the end ${b}, page ${wide} px`); }
    // phones, tablets and small windows: every formula in the big Enchants list is a short card (two in a row on a tablet), nothing past the edge or
    // cut, no tall card with nothing in it; the class bars under it start on one line
    { await pg.goto(BASE + 'enchants/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rows tr').length > 100), 15000); await settled(pg);
      const r = await pg.evaluate(() => { const box = document.querySelector('.tablebox:has(#rows)'), rows = [...document.querySelectorAll('#rows tr:not(.grp)')], bad = [];
        for (const t of rows) { const q = t.getBoundingClientRect(), nm = t.querySelector('.en b').textContent; let end = 0;
          for (const e of t.querySelectorAll('td')) { if (!e.checkVisibility()) continue; const s = e.getBoundingClientRect(); end = Math.max(end, s.bottom); if (s.right > q.right - 4 || (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible')) bad.push(nm + ' ' + e.className); }
          if (q.bottom - end > 14 && ![...t.parentElement.children].some(o => o !== t && Math.abs(o.getBoundingClientRect().top - q.top) < 1 && o.querySelectorAll('.wh').length && o.querySelector('.wh').offsetHeight > (t.querySelector('.wh').offsetHeight || 0))) bad.push(nm + ' ' + Math.round(q.bottom - end) + ' px of nothing'); if (!['sk', 'fc', 'mt'].every(k => t.querySelector('.' + k).checkVisibility())) bad.push(nm + ' no skill, formula or mats'); }
        const at = new Set([...document.querySelectorAll('#pop .tr')].map(e => Math.round(e.getBoundingClientRect().left - e.parentElement.getBoundingClientRect().left))), hi = new Set([...document.querySelectorAll('#pop > div')].map(e => Math.round(e.getBoundingClientRect().height)));
        if (at.size !== 1 || hi.size !== 1) bad.push('class bars start at ' + [...at].join(', ') + ' px, rows ' + [...hi].join(', ') + ' px high');
        const across = new Set(rows.slice(0, 12).map(t => Math.round(t.getBoundingClientRect().left))).size; if (across !== (innerWidth < 700 ? 1 : 2)) bad.push(across + ' in a row');
        return { n: rows.length, side: box.scrollWidth - box.clientWidth, bad }; });
      r.n > 100 && r.side <= 1 && !r.bad.length ? ok('edges', '/enchants/ @' + w, r.n + ' formulas as short cards, nothing cut') : fail('edges', '/enchants/ @' + w, r.n + ' formulas, ' + r.side + ' px past the edge, ' + r.bad.length + ' off: ' + r.bad.slice(0, 4).join(' | ')); }
    // the player count behind "of requests" says its day; on the live site it is the daily one, 4 days old at most (Mat timing uses the same)
    if (w === 390) { const d = await pg.evaluate(() => ({ day: D.census, note: document.querySelector('#popnote').textContent })), age = (Date.now() - Date.parse(d.day)) / 864e5;
      const at = new Date(d.day + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      d.note.includes('counted ' + at) && (srv || !/wow\.junhots\.com/.test(BASE) || age < 4) ? ok('edges', '/enchants/ @' + w, 'player count of ' + d.day + ', the day is on the page') : fail('edges', '/enchants/ @' + w, 'player count of ' + d.day + ': ' + d.note.slice(0, 60)); }
    // Enchants: a formula's AH price is today's cheapest one, and none listed says so (they stood still from 15 Nov to 22 Dec)
    if (w === 390) { await pg.goto(BASE + 'enchants/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rows tr').length > 100), 15000); await settled(pg);
      const r = await pg.evaluate(() => { const p = {}; for (let i = 0; i < 2100; i++) p[9e6 + i] = [1, 1]; const L = D.ench.filter(e => e.f.kind === 'drop' && e.f.pid).slice(0, 2); p[L[0].f.pid] = [123456, 3]; applyAH({ p, at: 1 }); all();
        return L.map(e => [...document.querySelectorAll('#rows tr')].find(t => { const b = t.querySelector('.en b'); return b && b.textContent === e.n; }).querySelector('.fc').textContent.replace(/\s+/g, ' ').trim()); });
      r[0] === 'AH 12g' && r[1] === 'not on AH' ? ok('edges', '/enchants/ @' + w, 'formula prices follow the auction house') : fail('edges', '/enchants/ @' + w, 'formula prices do not follow the auction house: ' + r.join(' | '));
      // (board, 24 Dec) the best enchant per slot goes by our own stat weights; a slot is never missing without a word, and haste says that it has no number yet
      const bq = await (async () => { await until(pg, () => pg.evaluate(() => typeof OWNW !== 'undefined' && !!OWNW), 15000); return pg.evaluate(() => { const bad = []; let n = 0, haste = 0;
        const none = (c, s, L) => ownW(c, s).find(b => b[0] >= L)[1].haste == null;   // healers and a Frost mage at 60
        for (const c of D.classes) for (const s of c.specs) for (const L of [20, 45, 60]) { $('#bisClass').value = c.key; $('#bisClass').onchange(); $('#bisSpec').value = s.id; $('#bisLvl').value = L; renderBis(); const B = [...document.querySelectorAll('#bisOut > div')], x = B.map(e => e.innerText.replace(/\s+/g, ' ').trim());
          n++; if (B.length < 7 || x.some(v => v.split(' ').length < 2) || !ownW(c.key, s.id)) bad.push(c.key + ' ' + s.id + ' ' + L + ': ' + x.join('; ')); const not = /Minor Haste: not scored/.test(x.join()); if (not) haste++; if (not && !none(c.key, s.id, L)) bad.push(c.key + ' ' + s.id + ' ' + L + ': haste has a number'); }
        return { n, haste, bad, words: document.querySelector('#bisOut').closest('section').querySelector('.shead').innerText }; }); })();
      bq.n > 60 && bq.haste > 3 && !bq.bad.length && /our own stat weights/.test(bq.words) && !/Leveling BiS/.test(bq.words) ? ok('edges', '/enchants/ @' + w, 'best enchant per slot by our own weights: ' + bq.n + ' characters, every slot with a word') : fail('edges', '/enchants/ @' + w, JSON.stringify(bq).slice(0, 500)); }
    // the key under the World map in the light theme: every line shows on its bit of sea (the white boat dashes were white on white)
    { await pg.evaluate(() => localStorage.setItem('wf-theme', 'light')); await pg.goto(BASE + 'world-map/?l=fm,fp,boat,zeppelin,tram', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('.wm-k').length > 3), 15000);
      const k = await pg.evaluate(() => { const L = s => { const x = document.createElement('i'); x.style.color = s; document.body.append(x); const v = getComputedStyle(x).color.match(/[\d.]+/g).slice(0, 3).map(n => { n /= 255; return n <= .03928 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); x.remove(); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, cr = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        return [...document.querySelectorAll('.wm-k')].map(e => [e.parentElement.textContent.trim(), cr(L(getComputedStyle(e).getPropertyValue('--c')), getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)' ? L('#f3f1ec') : L(getComputedStyle(e).backgroundColor))]); });
      await pg.evaluate(() => localStorage.removeItem('wf-theme'));
      k.length > 4 && k.every(x => x[1] >= 2) ? ok('edges', '/world-map/ @' + w, k.length + ' lines in the key show in the light theme') : fail('edges', '/world-map/ @' + w, 'key lines too pale: ' + k.filter(x => x[1] < 2).map(x => x[0] + ' ' + x[1].toFixed(2)).join(', ') + ' of ' + k.length); }
    // the Top button never stands on the numbers of a list you read down: away on the way down, a solid strip on the way up
    if (w !== 820) { const top = async y => { await pg.evaluate(y => scrollBy(0, y), y); await pg.waitForTimeout(250); return pg.evaluate(() => { const b = document.querySelector('.wf-top'); return !!b && b.offsetHeight > 0; }); };
      await pg.goto(BASE + 'enchants/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.wf-top') && document.documentElement.scrollHeight > 3000), 15000);
      const side = () => pg.evaluate(() => { const e = document.querySelector('.ws-main, .wrap').getBoundingClientRect(); return [e.left, e.width, document.documentElement.scrollWidth].join(); }), s0 = await side(), t = [await top(1500), await top(200), await top(-300), await top(100), await top(1e6)], s1 = await side(), up = await top(-300), strip = up && await pg.evaluate(() => { const r = document.querySelector('.wf-top').getBoundingClientRect(), m = document.querySelector('.ws-main, .wrap').getBoundingClientRect(); return r.left <= m.left && r.right >= m.right && Math.abs(r.bottom - innerHeight) <= 1; });   // (and the page never moves sideways for it)
      t.join() === 'false,false,true,false,false' && s0 === s1 && strip ? ok('edges', '/enchants/ @' + w, 'Top button: away on the way down, a full strip under the rows on the way up') : fail('edges', '/enchants/ @' + w, 'Top button shown (down, down, up, down, end): ' + t.join() + '; page ' + s0 + ' then ' + s1 + '; strip ' + strip); }
    if (w < 900) { await pg.goto(BASE + 'updates/', { waitUntil: 'load' });
      const u = await pg.evaluate(() => { const L = [...document.querySelectorAll('.ws-utabs > label')].map(e => e.getBoundingClientRect()), b = document.querySelector('.ws-utabs').getBoundingClientRect(); return { w: L.map(r => Math.round(r.width)), l: Math.round(L[0].left - b.left), r: Math.round(b.right - L[1].right) }; });
      Math.abs(u.w[0] - u.w[1]) <= 1 && !u.l && !u.r ? ok('edges', '/updates/ @' + w, 'two tabs, half each') : fail('edges', '/updates/ @' + w, JSON.stringify(u)); }
    await cx.close();
  }));

  // ---- picked: a picked row keeps its tint and a thin border, never a bright bar at its left edge, and the theme button in the side
  //      panel is no pill (22 Dec, designer's rule for every addon and the site). Reads the style rules, so rows only seen after a click count ----
  console.log('picked: no bright bar on picked rows, no pill in the side panel');
  {
    const bad = [], seen = new Set(), pg = await newPage(); await pg.route(/\/api\//, r => r.fulfill({ status: 404, body: '' }));
    let n = 0;
    for (const p of ['', 'farm-finder', 'gear-upgrades', 'demon-trainer', 'gathering-map', 'rares', 'census', 'waylaid-crates', 'quest/783', 'item/2589', 'hunter-pets', 'dungeons', 'talent-planner', 'class-spells', 'auction-house', 'warlock-guide']) {
      await pg.goto(BASE + p + (p && !/\//.test(p) ? '/' : ''), { waitUntil: 'load' });
      const r = await pg.evaluate(() => { const o = [], walk = L => { for (const x of L) { if (x.cssRules && !x.selectorText) { walk(x.cssRules); continue; } if (!x.selectorText || !/\.(on|cur|me|now|hl|pick|sel|hp-cur)(?![\w-])|\[aria-(current|selected|pressed)/.test(x.selectorText)) continue;
          const s = x.style, bar = s.boxShadow.split(/,(?![^(]*\))/).some(q => { const l = (q.replace(/(rgba?|color|color-mix|var|hsla?)\(.*\)/g, '').match(/-?[\d.]+(px)?(?=\s|$)/g) || []).map(parseFloat); return /inset/.test(q) && l[0] >= 2 && !l[1]; });
          o.push([x.selectorText, bar || (parseFloat(s.borderLeftWidth) >= 2 && !(parseFloat(s.borderRightWidth) >= 2))]); } };
        for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) {} }
        const b = document.querySelector('.ws-side .wf-toggle'), i = document.querySelector('.ws-ind'); return { o, pill: b && parseFloat(getComputedStyle(b).borderTopLeftRadius) >= b.offsetHeight / 2 - 2, tick: i && i.offsetWidth < 20, oval: [...document.querySelectorAll('.hq-disc')].filter(e => /^\d$/.test(e.textContent.trim()) && e.offsetWidth > e.offsetHeight + 2).length }; });
      n += r.o.length; r.o.filter(x => x[1]).forEach(x => { if (!seen.has(x[0])) { seen.add(x[0]); bad.push('/' + p + ' ' + x[0]); } });
      if (r.pill) bad.push('/' + p + ' theme button is a pill'); if (r.tick) bad.push('/' + p + ' side panel: bright bar'); if (r.oval) bad.push('/' + p + ' ' + r.oval + ' step numbers stretched to ovals');
    }
    await pg.context().close();
    n > 40 && !bad.length ? ok('picked', '16 pages', n + ' style rules for picked rows, none draws a bar') : fail('picked', '16 pages', n + ' rules; ' + bad.slice(0, 12).join(' | '));
  }

  // ---- paleink: every page in the light theme, desktop and phone: no words under 3:1 on what they stand on (22 Dec, designer: "Common" was
  //      white on white, the picked class pale tan). Not read: words on pictures (maps, the gear window, seal tags).
  //      No bright bar at the left edge of any card, row or note either (22 Dec, designer) ----
  console.log('paleink: light theme, no pale words on any page');
  {
    // no pills (22 Dec): a box with words in it never has fully round ends. The Level route's Top button shows only after scrolling, so it is made here.
    const pills = () => { const top = document.createElement('button'); top.className = 'wf-top'; top.textContent = '↑ Top'; top.style.display = 'block'; const was = document.documentElement.classList.contains('ws-gotop'); document.documentElement.classList.add('ws-gotop'); if (document.querySelector('.stop')) document.body.append(top);
      const o = [...document.querySelectorAll('body *')].filter(e => { if (!e.offsetHeight || !e.textContent.trim()) return false; const c = getComputedStyle(e), r = e.getBoundingClientRect(), off = q => /, 0\)$/.test(q);
        const box = (parseFloat(c.borderTopWidth) > 0 && !off(c.borderTopColor)) || !off(c.backgroundColor) || /inset/.test(c.boxShadow);
        return box && r.height >= 12 && r.width > r.height * 1.3 && parseFloat(c.borderTopLeftRadius) >= r.height / 2 - 1; }).map(e => e.tagName.toLowerCase() + '.' + String(e.className).trim().split(/\s+/)[0] + ' "' + e.textContent.trim().slice(0, 16) + '"');
      top.remove(); if (!was) document.documentElement.classList.remove('ws-gotop'); return [...new Set(o)]; };
    const leftBar = () => [...new Set([...document.querySelectorAll('body *')].filter(e => { const c = getComputedStyle(e), L = parseFloat(c.borderLeftWidth), R = parseFloat(c.borderRightWidth);
      if (e.offsetHeight > 8 && e.offsetWidth > 12 && L >= 2 && R < L && c.borderImageSource === 'none' && c.borderLeftStyle !== 'dashed' && !/, 0\)$|transparent/.test(c.borderLeftColor)) return true;
      return /inset/.test(c.boxShadow) && c.boxShadow.split(/,(?![^(]*\))/).some(q => { const l = (q.replace(/(rgba?|color)\([^)]*\)/g, '').match(/-?[\d.]+px/g) || []).map(parseFloat); return /inset/.test(q) && l[0] >= 2 && !l[1]; }); }).map(e => e.tagName.toLowerCase() + '.' + String(e.className.baseVal === undefined ? e.className : e.className.baseVal).split(' ').slice(0, 2).join('.')))];
    const q = [], off = []; for (const w of [1440, 390]) for (const p of [...pages(), 'item/2140', 'item/?v=best', 'quest/783', 'recipe/2329', 'hunter-guide/?l=42&f=H#gear', 'hunter-guide/?l=42&f=H#pets', 'mage-guide/?l=42&f=H#rotation', 'warlock-guide/#gear', 'quest/960', 'quest/9016', 'quest/5051']) q.push([p, w]);   // (the last two: reward tiles, dark in both looks; board 26 Dec)
    for (const w of [1440, 390]) for (const p of ['item/?v=best', 'recipe/18560', 'rares/?z=1413', 'hunter-pets/', 'dungeons/', 'gear-upgrades/']) q.push([p, w, 1]); const n = q.length;   // the last six with a gear file loaded (23 Dec: "big upgrade" was light green on white)
      // (guide tabs, 23 Dec: "Best now" had no colour of its own)
    const probe = () => {
    const P = c => { const m = (c.match(/[\d.]+%?/g) || []).map(x => parseFloat(x)); if (/^color\(srgb/.test(c)) return [m[0]*255, m[1]*255, m[2]*255, m[3] === undefined ? 1 : m[3]]; return [m[0], m[1], m[2], m[3] === undefined ? 1 : m[3]]; };
    const over = (a, b) => [0,1,2].map(i => a[i]*a[3] + b[i]*(1-a[3])).concat(1);
    const L = c => { const v = c.slice(0,3).map(x => { x /= 255; return x <= .03928 ? x/12.92 : ((x+.055)/1.055)**2.4; }); return .2126*v[0]+.7152*v[1]+.0722*v[2]; };
    const bgOf = e => { const st = []; for (let a = e; a; a = a.parentElement) { const s = getComputedStyle(a); if (a.matches('.gm-map, .mapbox, canvas, .gp, .hq-world, .hl-tag, .ws-it')) return null; const im = s.backgroundImage; if (/url\(/.test(im) && a !== document.body && !a.matches('main, .wrap, html')) return null;
    if (/gradient/.test(im) && !/url\(/.test(im)) { const g = im.match(/(rgba?\([^)]*\)|color\(srgb [^)]*\))/g); if (g) st.push(g.map(P).reduce((x, y) => x[3] < .05 ? y : y[3] < .05 ? x : x)); }
    const c = P(s.backgroundColor); if (c[3] > 0) { st.push(c); if (c[3] > .98) break; } } let b = [245, 240, 230, 1]; const last = st[st.length-1]; if (last && last[3] > .98) b = last; for (let i = st.length - 1; i >= 0; i--) b = over(st[i], b); return b; };
    const out = {}, root = document.querySelector('main') || document.querySelector('.wrap');
    for (const e of root.querySelectorAll('*')) { if (!e.checkVisibility() || e.closest('svg, .coin, .ribbon .now')) continue; const t = [...e.childNodes].filter(n => n.nodeType === 3 && n.data.trim()).map(n => n.data.trim()).join(' '); if (!t || t.length < 2 && !/[+−]/.test(t)) continue;   // (+ and − on a quest's map were black on black)
    const s = getComputedStyle(e); if (parseFloat(s.fontSize) < 6) continue; let op = 1; for (let a = e; a; a = a.parentElement) op *= +getComputedStyle(a).opacity; if (op < .6 || e.closest('[disabled]')) continue; const b = bgOf(e); if (!b) continue; const k0 = P(s.color); k0[3] *= op; const c = over(k0, b), r = (Math.max(L(c), L(b)) + .05) / (Math.min(L(c), L(b)) + .05);
    if (r < 3) { const k = (e.className && typeof e.className === 'string' ? e.className.split(' ').slice(0,2).join('.') : e.tagName) + '|' + (e.parentElement.className || e.parentElement.tagName).toString().split(' ')[0]; (out[k] = out[k] || [t.slice(0, 18), r.toFixed(2), s.color, 0])[3]++; } }
    return out; };
    // small marks with no words (dots, bars, key boxes, lines): their strongest colour is 1.6:1 or better on what they stand on
    const marks = () => { const P = s => { const m = (s || '').match(/[\d.]+/g); if (!m || !/^(rgb|color)/.test(s)) return null; const v = m.map(Number), a = v[3] === undefined ? 1 : v[3]; return /^color/.test(s) ? [v[0] * 255, v[1] * 255, v[2] * 255, a] : [v[0], v[1], v[2], a]; };
      const mix = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])), L = c => { const f = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, cr = (a, b) => { a = L(a); b = L(b); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
      const bgOf = e => { const st = []; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x), k = P(c.backgroundColor); if (/url\(/.test(c.backgroundImage)) return null; const m = c.backgroundImage.match(/(rgba?|color)\([^)]*\)/); if (m) st.push(P(m[0])); if (k && k[3] > 0) st.push(k); if (k && k[3] >= 1) break; } let b = [255, 255, 255]; for (const k of st.reverse()) if (k) b = mix(k, b); return b; };
      const seen = {}; for (const e of (document.querySelector('main') || document.querySelector('.wrap')).querySelectorAll('*')) { const r = e.getBoundingClientRect(), c = getComputedStyle(e);
        if (r.width < 1 || r.height < 1 || r.width > 44 || r.height > 44 || c.visibility === 'hidden' || !+c.opacity || (e.textContent || '').trim() || c.backgroundImage !== 'none' || e.closest('svg, .gm-map, figure, canvas') || e.matches('.meter > .tr') || /^(IMG|OPTION|INPUT|BR|SCRIPT|STYLE|CANVAS|TD|TH)$/.test(e.tagName)) continue;
        const bg = bgOf(e.parentElement); if (!bg) continue; const ink = [c.backgroundColor, ...['Top', 'Bottom', 'Left', 'Right'].filter(s => parseFloat(c['border' + s + 'Width']) > 0).map(s => c['border' + s + 'Color']), ...(c.boxShadow.match(/(rgba?|color)\([^)]*\)/g) || [])].map(P).filter(k => k && k[3] > .05).map(k => cr(mix(k, bg), bg));
        if (ink.length && Math.max(...ink) < 1.6) seen[e.tagName.toLowerCase() + '.' + e.className + ' in ' + (e.parentElement.className || e.parentElement.tagName)] = Math.max(...ink).toFixed(2) + ' "' + (e.closest('span, button, a, li, p, div').textContent || '').trim().slice(0, 18) + '"'; }
      return Object.entries(seen).map(x => x.join(' ')); };
    await Promise.all([0, 1, 2, 3, 4].map(async () => { while (q.length) { const [p, w, me] = q.shift();
      const cx = await browser.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600, hasTouch: w < 600 }), pg = await cx.newPage();
      await pg.addInitScript(() => { try { localStorage.setItem('wf-theme', 'light'); } catch (e) {} });
      if (srv) await pg.route(/\/api\//, r => r.fulfill({ status: 404, body: '' }));
      if (me) { await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.setInputFiles('#gearfile', GEAR); await pg.waitForTimeout(1500); }
      await pg.goto(BASE + p, { waitUntil: 'load' }); await settled(pg);
      const r = await pg.evaluate(probe), k = Object.keys(r), th = await pg.evaluate(() => document.documentElement.dataset.theme);
      const bars = await pg.evaluate(leftBar); if (bars.length) off.push('/' + p + ' @' + w + ' left bar: ' + bars.slice(0, 4).join(', '));
      const mk = await pg.evaluate(marks); if (mk.length) off.push('/' + p + ' @' + w + ' mark too pale: ' + mk.slice(0, 4).join(', '));
      const pl = await pg.evaluate(pills); if (pl.length) off.push('/' + p + ' @' + w + ' pill: ' + pl.slice(0, 4).join(', '));
      if (th !== 'light') off.push('/' + p + ': not in the light theme'); if (k.length) off.push('/' + p + ' @' + w + ': ' + k.slice(0, 4).map(x => x + ' "' + r[x][0] + '" ' + r[x][1]).join(', '));
      await cx.close(); } }));
    off.length ? off.forEach(x => fail('paleink', x.split(' ')[0].replace(/:$/, ''), x)) : ok('paleink', 'all', n / 2 + ' pages and guide tabs at 1440 and 390 px: every word 3:1 or better');
  }

  // ---- stepring: Tab onto a class guide's level number draws the focus ring round the whole minus/number/plus control (22 Dec) ----
  {
    const pg = await newPage();
    await pg.setViewportSize({ width: 390, height: 844 });
    await pg.goto(BASE + 'mage-guide/', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => !!document.getElementById('cgLv')), 10000);
    await pg.focus('#cgLv');
    const rg = await pg.evaluate(() => { const o = e => { const s = getComputedStyle(e); return s.outlineStyle + ' ' + s.outlineWidth; }; const i = document.getElementById('cgLv'); return { box: o(i.closest('.cg-step')), num: o(i) }; });
    rg.box === 'solid 2px' && /^none/.test(rg.num) ? ok('stepring', '/mage-guide/', 'the ring goes round the whole level control') : fail('stepring', '/mage-guide/', JSON.stringify(rg));
    await pg.context().close();
  }

  // ---- readfix: easier to read (16 Dec, design review): no text under 11px on tags and badges, search placeholders and the
  //      owner's Log in at 4.5:1 or better, the route's step ticks keep a visible focus ring, and the route's hidden file
  //      inputs are out of the tab order with the quest search named ----
  console.log('readfix: 11px floor, placeholder contrast, focus ring, labels');
  {
    const lum = c => { const m = c.match(/[\d.]+/g).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const pg = await newPage();
    await pg.goto(BASE, { waitUntil: 'load' });
    // (19 Dec) the New tags leave the home page by themselves two weeks after launch (build_site NEW_UNTIL): with none left,
    // a tag is put on the first card here, so the check still measures the badge style
    const nw = await pg.evaluate(() => { let e = [...document.querySelectorAll('.ws-tc .new')];
      if (!e.length && document.querySelector('.ws-tc')) { const t = document.createElement('span'); t.className = 'new'; t.textContent = 'New'; document.querySelector('.ws-tc').appendChild(t); e = [t]; }
      return e.map(x => parseFloat(getComputedStyle(x).fontSize)); });
    nw.length && nw.every(v => v >= 11) ? ok('readfix', '/', `${nw.length} "New" badges at ${nw[0]}px`) : fail('readfix', '/', '"New" badges: ' + JSON.stringify(nw));
    const lg = await pg.evaluate(() => { document.documentElement.classList.add('ws-owner'); const a = document.querySelector('.ws-foot .ws-login'); if (!a) return null; const s = getComputedStyle(a); return { c: s.color, o: +s.opacity }; });
    if (lg) { const m = lg.c.match(/[\d.]+/g).map(Number), bg = [17, 14, 11], mix = m.slice(0, 3).map((v, i) => Math.round(v * lg.o + bg[i] * (1 - lg.o)));
      const r = ratio('rgb(' + mix.join(',') + ')', 'rgb(17,14,11)'); r >= 4.5 ? ok('readfix', '/', `Log in reads ${r.toFixed(1)}:1`) : fail('readfix', '/', `Log in ${r.toFixed(2)}:1`); }
    await pg.goto(BASE + 'level-route/', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => !!document.querySelector('#nextCard input[type=checkbox]')), 15000);
    const lr = await pg.evaluate(() => {
      const q = document.getElementById('qs'), bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return b; } return 'rgb(17,14,11)'; };
      const small = [...document.querySelectorAll('.herebadge, .tag, .cu-m')].map(e => parseFloat(getComputedStyle(e).fontSize)).filter(v => v < 11);
      return { ph: getComputedStyle(q, '::placeholder').color, bg: bgOf(q), name: q.getAttribute('aria-label') || (q.labels[0] || {}).textContent || '',
        files: ['questieFile', 'spfFile', 'guideFile'].map(id => { const f = document.getElementById(id); return f ? id + ':' + f.tabIndex : id + ':none'; }), small };
    });
    const pr = ratio(lr.ph, lr.bg);
    pr >= 4.5 && /quest/i.test(lr.name) ? ok('readfix', '/level-route/', `quest search named "${lr.name}", placeholder ${pr.toFixed(1)}:1`) : fail('readfix', '/level-route/', `search name "${lr.name}", placeholder ${lr.ph} on ${lr.bg} = ${pr.toFixed(2)}:1`);
    lr.files.every(f => /:-1$|:none$/.test(f)) && lr.files.some(f => /:-1$/.test(f)) ? ok('readfix', '/level-route/', 'hidden file inputs out of the tab order: ' + lr.files.join(' ')) : fail('readfix', '/level-route/', 'file inputs: ' + lr.files.join(' '));
    !lr.small.length ? ok('readfix', '/level-route/', 'badges and tags at 11px or more') : fail('readfix', '/level-route/', 'tags under 11px: ' + lr.small.join(','));
    // phone: the step ticks are drawn by site.css; Tab onto one shows a solid ring
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(300);
    const tick = pg.locator('#nextCard li > input[type=checkbox]:is([data-r], [data-rh])').first();
    await tick.focus(); await pg.keyboard.press('Shift+Tab'); await pg.keyboard.press('Tab');
    const ring = await pg.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return { tag: a.tagName + (a.type ? ':' + a.type : ''), st: s.outlineStyle, w: s.outlineWidth }; });
    ring.tag === 'INPUT:checkbox' && ring.st === 'solid' && parseFloat(ring.w) >= 2 ? ok('readfix', '/level-route/ (phone)', `a step tick shows a ${ring.w} ${ring.st} ring on Tab`) : fail('readfix', '/level-route/ (phone)', 'focus ring: ' + JSON.stringify(ring));
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    // (a sub-row's .tg is drawn as a star icon with its words at 0px: not text)
    const gt = await pg.evaluate(() => [...document.querySelectorAll('.trow .tg, #topSub .tg, .wn, .sr .role')].map(e => parseFloat(getComputedStyle(e).fontSize)).filter(v => v > 0));
    gt.every(v => v >= 11) ? ok('readfix', '/gear-upgrades/', `${gt.length} tags at 11px or more`) : fail('readfix', '/gear-upgrades/', 'tags under 11px: ' + gt.filter(v => v < 11).length);
    if (pg.errs.length) fail('readfix', '/', 'page errors: ' + pg.errs.join(' | '));
    await pg.context().close();
  }

  // ---- lastpick: the Level route page shows the last race and class you picked (22 Dec): a slower route file of an earlier
  //      pick never lands on top, and a switch flipped while a new race loads takes no ticks over from the old race ----
  console.log('lastpick: Level route, two quick picks');
  {
    const pg = await newPage();
    const at = () => pg.evaluate(() => document.getElementById('side').dataset.id || '');
    const cls = 'Warrior', slow = async r => { await new Promise(x => setTimeout(x, 1500)); await r.continue().catch(() => {}); };
    await pg.goto(BASE + 'level-route/', { waitUntil: 'load' }); await until(pg, async () => !!await pg.$('#nextCard'), 15000);
    await unfold(pg); await pg.selectOption('#race', 'Orc'); await until( pg, async () => /-Orc-/.test(await at()), 15000);
    await pg.selectOption('#cls', cls); await until(pg, async () => (await at()).startsWith('durotar-Orc-' + cls), 15000);
    await pg.route(/\/routes\/[^/]*-Human-[^/]*\.json/, slow);
    let late = 0; const done = pg.waitForResponse(r => /-Human-/.test(r.url()), { timeout: 20000 }).then(r => r.finished()).then(() => { late = 1; }).catch(() => {});
    await pg.selectOption('#race', 'Human'); await pg.selectOption('#race', 'Orc');
    await until(pg, async () => /-Orc-/.test(await at()), 15000);
    const early = !late, a0 = await pg.evaluate(() => [document.getElementById('side').dataset.id, document.getElementById('side').innerHTML]);
    await done; await pg.waitForTimeout(700);
    const a1 = await pg.evaluate(() => [document.getElementById('side').dataset.id, document.getElementById('side').innerHTML, document.getElementById('race').value]);
    early && late && a0[0] === 'durotar-Orc-' + cls && a1[0] === a0[0] && a1[1] === a0[1] && a1[2] === 'Orc' ? ok('lastpick', '/level-route/', 'Human then Orc at once, Human file later: the page stays on ' + a1[0])
      : fail('lastpick', '/level-route/', 'two quick picks: ' + JSON.stringify([early, late, a0[0], a1[0], a1[2], a0[1] === a1[1]]));
    // Orc with a ticked line, then Human and the Optional quests switch before Human is here: Human keeps its own ticks
    await pg.evaluate(id => localStorage.setItem('lr.ticks.' + id, '{"q999999:turnin":1}'), a1[0]);
    await pg.reload({ waitUntil: 'load' }); await until(pg, async () => /-Orc-/.test(await at()), 15000);
    await pg.evaluate(() => { const r = document.getElementById('race'), o = document.getElementById('optSw'); r.value = 'Human'; r.onchange(); o.checked = !o.checked; o.onchange(); });
    const came = await until(pg, async () => /-Human-/.test(await at()), 20000);
    const t = await pg.evaluate(() => Object.keys(localStorage).filter(k => /^lr\.ticks\..*-Human-/.test(k) && /999999/.test(localStorage.getItem(k))));
    came && !t.length ? ok('lastpick', '/level-route/', 'a switch flipped while Human loads: no Orc ticks on Human') : fail('lastpick', '/level-route/', 'ticks of another race: ' + JSON.stringify([came, t]));
    if (pg.errs.length) fail('lastpick', '/level-route/', 'page errors: ' + pg.errs.join(' | '));
    await pg.context().close();
  }

  // ---- dungeon: the Dungeons page reads your game file: "Ready?" strip, in-log tags (5 Dec, wowf.io idea #8) ----
  console.log('dungeon: Ready? from your game file');
  {
    const pg = await newPage();
    const st = () => pg.evaluate(() => { const r = document.getElementById('ready'); return { shown: !!r && !r.hidden, txt: r ? r.textContent : '',
      tags: Object.fromEntries([...document.querySelectorAll('#quests > *')].map(q => [(q.querySelector('.qn') || q).textContent.trim().slice(0, 40), [...q.querySelectorAll('.tg')].map(t => t.textContent).join('|')])) }; });
    await pg.goto(BASE + 'dungeons/#ragefire-chasm', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#quests .tg, #quests .qh')).length > 0, 10000);
    let s = await st();
    !s.shown ? ok('dungeon', '/dungeons/', 'no game file: no Ready? strip') : fail('dungeon', '/dungeons/', 'Ready? strip shows without a game file: ' + s.txt);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), DUNQ);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => (await st()).shown, 6000); s = await st();
    const t = Object.entries(s.tags), tagOf = n => (t.find(([k]) => k.includes(n)) || [, ''])[1];
    /Level 15/.test(s.txt) && /2 of 4 quests in your log · 1 done/.test(s.txt) && /Pick up first: Slaying the Beast \(Orgrimmar\), The Power to Destroy\.\.\. \(Undercity\)$/.test(s.txt) && !/Returning the Lost Satchel/.test(s.txt)
      ? ok('dungeon', '/dungeons/#ragefire-chasm', s.txt.replace(/\s+/g, ' ')) : fail('dungeon', '/dungeons/#ragefire-chasm', 'Ready? strip: ' + s.txt);
    // "Pick up first" on every dungeon, for a Horde warlock, a Horde mage and an Alliance paladin: never a lead marked OPTIONAL, never a
    // quest that starts inside the dungeon or from a dropped item, never a place cut in half like "Twilight Mementos (49.0))" (board 6 Dec: the Gear thread found
    // all three in the data the Ready? strip uses)
    const pku = await pg.evaluate(async () => {
      const J = await (await fetch('/dungeons/data/dungeons.json')).json(), bad = [], wait = ms => new Promise(r => setTimeout(r, ms)), cur = location.hash,
        r0 = document.getElementById('race').value, c0 = document.getElementById('cls').value;
      const drop = q => /^(item start:|use (an?|the) )/i.test(q.p || '') || /\b(dropped|looted) (by|from)\b/i.test(q.p || '');
      const inside = q => !!q.in || /\binside\b/i.test(q.p || ''), optional = q => /^OPTIONAL\b/i.test(q.warn || '');
      let n = 0;
      for (const [race, cls] of [['Orc', 'Warlock'], ['Troll', 'Mage'], ['Human', 'Paladin']]) {
        const r = document.getElementById('race'), c = document.getElementById('cls');
        r.value = race; r.dispatchEvent(new Event('change')); c.value = cls; c.dispatchEvent(new Event('change'));
        for (const d of J.d) {
          location.hash = d.s; await wait(20);
          const pk = document.querySelector('#ready:not([hidden]) .pk'); if (!pk) continue;
          const t = pk.textContent + ' ' + ((pk.querySelector('.pkm') || {}).title || ''); if ((t.match(/\(/g) || []).length !== (t.match(/\)/g) || []).length) bad.push(d.s + ' ' + cls + ': brackets "' + t.slice(0, 120) + '"');
          pk.querySelectorAll('b').forEach(b => {
            n++; const qs = d.q.filter(q => q.n === b.textContent);
            if (qs.length && qs.every(q => optional(q) || inside(q) || drop(q))) bad.push(d.s + ' ' + cls + ': ' + b.textContent + (qs.some(optional) ? ' is optional' : qs.some(drop) ? ' starts from a dropped item' : ' starts inside'));
          });
        }
      }
      const r = document.getElementById('race'), c = document.getElementById('cls');
      r.value = r0; r.dispatchEvent(new Event('change')); c.value = c0; c.dispatchEvent(new Event('change'));
      location.hash = cur; await wait(300); return { n, bad };
    });
    !pku.bad.length && pku.n > 30 ? ok('dungeon', '/dungeons/', `Pick up first on all ${pku.n} pick-ups (3 characters, every dungeon): no optional lead, nothing that starts inside or from a drop, whole places`)
      : fail('dungeon', '/dungeons/', `Pick up first (${pku.n} checked): ` + pku.bad.slice(0, 5).join(' | '));
    /ready to hand in/.test(tagOf('Hidden Enemies')) && /in your log/.test(tagOf('Searching for the Lost Satchel')) && /done/i.test(tagOf('Testing an Enemy'))
      ? ok('dungeon', '/dungeons/#ragefire-chasm', 'quests tagged done / in your log / ready to hand in') : fail('dungeon', '/dungeons/#ragefire-chasm', 'tags: ' + JSON.stringify(s.tags).slice(0, 400));
    // a quest's levels read in words: "level 15 · from 9", not "9+" (board review 5 Dec)
    const ql = await pg.$$eval('.qh .ql', e => e.map(x => x.textContent.trim()).filter(Boolean));
    ql.length && ql.every(t => /^level \d+( · from \d+)?$/.test(t)) && ql.some(t => /from/.test(t))
      ? ok('dungeon', '/dungeons/#ragefire-chasm', 'quest levels: "' + ql.find(t => /from/.test(t)) + '"') : fail('dungeon', '/dungeons/#ragefire-chasm', 'quest levels: ' + ql.slice(0, 5).join(' | '));
    // drops that beat what you wear now (wowf.io idea #8): the same verdict as the Items pages, never on what you can't use
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('.loot .tg.wu').length > 0), 10000);
    // the marks settle once the whole file is read (the weapons come last): wait for the full verdict before reading them
    await until(pg, () => pg.evaluate(() => /By level \d+/.test((document.getElementById('dans') || {}).textContent || '')), 8000);
    const wu = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('.loot li:not(.lh)')].map(li => [li.querySelector('.nm').textContent, (li.querySelector('.tg.wu') || {}).textContent || ''])));
    const line = await pg.evaluate(() => (document.getElementById('dans') || {}).textContent || '');
    const cls = await pg.evaluate(() => (document.getElementById('cls') || {}).value);
    const pc = await pg.evaluate(() => [...document.querySelectorAll('.loot .pc')].every(e => e.title === 'Drop chance (Dungeon Journal)'));
    console.log('    worn marks: ' + JSON.stringify(wu));
    // the file wears a two-hand staff: one-handers are scored against it (weapons are one slot), never as an "empty slot" (board, 5 Dec)
    !wu['Subterranean Cape'] && !wu['Cavedweller Bracers'] && !wu['Chasm Walkers'] && !wu['Trogg Scepter'] && /empty slot/.test(wu['Crystalline Cuffs']) && !/empty slot/.test(wu['Searing Dagger'] + wu['Chanting Blade']) && wu['Robe of Evocation'] === '▲ equip it' && cls === 'Warlock' && pc &&
      /^Worth a run now: Crystalline Cuffs empty slot\. By level \d+(?: your route's gear is better|, Robe of Evocation still beats your route's gear)\.$/.test(line) && !/wear now|leave empty/.test(line)
      ? ok('dungeon', '/dungeons/#ragefire-chasm', 'drops that beat what you wear marked, none on worn, mail, leather, maces or one-handers vs a staff; one verdict: ' + line.slice(0, 120)) : fail('dungeon', '/dungeons/#ragefire-chasm', 'worn marks: ' + JSON.stringify(wu) + ' class: ' + cls + ' drop % hover: ' + pc + ' line: ' + line);
    // one count tag per boss head and per drop (board 5 Dec): never the route's green "upgrade" beside the gold "▲ for you"
    {
      const two = await pg.evaluate(() => [...document.querySelectorAll('.boss .bh, .loot li:not(.lh)')].filter(e => e.querySelectorAll(':scope > .tg.up, :scope > .tg.wu, .tgs > .tg.up, .tgs > .tg.wu').length > 1).map(e => e.textContent.trim().slice(0, 50)));
      const heads = await pg.evaluate(() => [...document.querySelectorAll('.boss .bh .tg.wu')].map(t => t.textContent + ' | ' + t.title));
      !two.length && heads.length ? ok('dungeon', '/dungeons/#ragefire-chasm', `one count tag per boss and drop (${heads[0]})`) : fail('dungeon', '/dungeons/#ragefire-chasm', 'two count tags side by side: ' + JSON.stringify({ two, heads }));
    }
    // your own kills (board 5 Dec): bosses matched to your loot log by creature id; a count ("2 of 4 kills"), never a guessed %
    const yo = await pg.evaluate(() => [...document.querySelectorAll('#bosses .boss')].map(b => ({ n: b.querySelector('.bname').textContent, k: (b.querySelector('.bh .tg.yo') || {}).textContent || '',
      rows: Object.fromEntries([...b.querySelectorAll('.loot li:not(.lh)')].map(li => [li.querySelector('.nm').textContent, (li.querySelector('.yo') || {}).textContent || ''])), x: (b.querySelector('.yo-x') || {}).textContent || '', up: (b.querySelector('.bh .tg.wu') || {}).textContent || '' })));
    const bz = yo.find(b => b.n === 'Bazzalan') || {};
    bz.k === '4 kills by you' && bz.rows['Satyrskin Cloak'] === '2/4' && bz.rows['Searing Dagger'] === '0/4' && bz.x === 'Also dropped for you: Subterranean Cape (1 in 4)' &&
      yo.filter(b => b.n !== 'Bazzalan').every(b => !b.k && !b.x && Object.values(b.rows).every(v => !v))
      ? ok('dungeon', '/dungeons/#ragefire-chasm', 'your kills from the loot log: Bazzalan "4 kills by you", cloak 2/4, dagger 0/4, the cape off another list, nothing on other bosses')
      : fail('dungeon', '/dungeons/#ragefire-chasm', 'your kills: ' + JSON.stringify(yo).slice(0, 500));
    // what you already have, one quiet word on the slot line (FDJ "you have it", board 5 Dec): worn, your bags, an alt
    const hv = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('.loot li:not(.lh)')].map(li => [li.querySelector('.nm').textContent, (li.querySelector('.sl .hv') || {}).textContent || ''])));
    hv['Robe of Evocation'] === '✓ in your bags' && hv['Subterranean Cape'] === '✓ you wear it' && hv['Satyrskin Cloak'] === '✓ in your bags' && hv['Chasm Walkers'] === '✓ on Altchar' && hv['Crystalline Cuffs'] === '✓ on Altchar' &&
      Object.entries(hv).filter(([, v]) => v).length === 5
      && !yo.find(b => b.n === 'Bazzalan').up && yo.find(b => b.n === 'Taragaman the Hungerer').up === '▲ 1 for you'
      ? ok('dungeon', '/dungeons/#ragefire-chasm', 'loot you have: worn, in your bags, on an alt; an upgrade in your bags says "equip it" and isn\'t counted on the boss') : fail('dungeon', '/dungeons/#ragefire-chasm', 'you have it: ' + JSON.stringify(hv));
    // every boss the page can match by creature id has one (scripts/dungeon_boss_ids.py)
    const ids = await pg.evaluate(() => fetch('/dungeons/data/dungeons.json').then(r => r.json()).then(j => { let n = 0, w = 0; j.d.forEach(d => d.b.forEach(b => { if (!b.tr && !b.ch) { n++; if (b.id && b.id.length) w++; } })); return [w, n]; }));
    ids[0] >= 280 && ids[0] / ids[1] > 0.9 ? ok('dungeon', '/dungeons/', ids[0] + ' of ' + ids[1] + ' bosses have creature ids') : fail('dungeon', '/dungeons/', 'bosses with creature ids: ' + ids.join(' of ') + ' (run scripts/dungeon_boss_ids.py)');
    // an off-hand item next to a two-hander: not an empty slot, it needs a one-hander
    // every verdict the box ever shows is kept: a slow answer must never flash (or leave) "Fills an empty slot" next to the staff (live check, 5 Dec)
    await pg.addInitScript(() => { window.__verd = []; new MutationObserver(() => document.querySelectorAll('.hd-up .hd-verdict').forEach(v => { if (window.__verd[window.__verd.length - 1] !== v.textContent) window.__verd.push(v.textContent); })).observe(document, { childList: true, subtree: true, characterData: true }); });
    await pg.goto(BASE + 'item/15926', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => /Goes beside|slot|better/i.test((document.querySelector('.hd-up .hd-verdict') || {}).textContent || '')), 10000); await pg.waitForTimeout(1500);
    const oh = await pg.evaluate(() => (document.querySelector('.hd-up .hd-verdict') || {}).textContent || ''), seen = await pg.evaluate(() => window.__verd || []);
    /^Goes beside a one-hander\. You hold a two-hander, Defias Mage Staff\.$/.test(oh) && seen.every(v => !/empty slot/.test(v)) ? ok('dungeon', '/item/15926', 'off-hand vs a staff: ' + oh) : fail('dungeon', '/item/15926', 'off-hand vs a staff: ' + oh + ' (shown on the way: ' + seen.join(' / ') + ')');
    pg.errs.length ? fail('dungeon', '/dungeons/', pg.errs.join(' | ')) : ok('dungeon', '/dungeons/', 'no script errors');
    await pg.context().close();
  }

  // the loot filter (board 5 Dec, the Dungeon Journal addon's filter inventoried from its code): armour and weapon type, stats
  // (any or all), resistances, level, what your class can use, upgrades for you; quest rewards it leaves out fade; the address keeps it
  {
    const pg = await newPage(), D = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons', 'data', 'dungeons.json'), 'utf8'));
    const cuffs = D.f && D.f['14148'];   // Crystalline Cuffs: cloth wrist, Stamina + Spirit
    const nf = D.f ? Object.keys(D.f).length : 0;
    nf >= 1800 && cuffs && cuffs.join() === '4,1,9,' + ((1 << 2) | (1 << 4)) ? ok('dungeon', '/dungeons/data/dungeons.json', `loot filter data for ${nf} items (Crystalline Cuffs: cloth, wrist, Stamina + Spirit)`) : fail('dungeon', '/dungeons/data/dungeons.json', `filter data: ${nf} items, cuffs ${cuffs}`);
    const lib = D.d.find(d => d.s === 'scarlet-monastery-library'), INT = 1 << 3;
    const want = id => { const f = D.f[id]; return !!f && f[0] === 4 && f[1] === 1 && f[2] !== 16 && ![2, 11, 12, 23].includes(f[2]) && !!(f[3] & INT); };
    const nWant = lib.b.reduce((n, b) => n + b.l.filter(x => want(x[0])).length, 0), nAll = lib.b.reduce((n, b) => n + b.l.length, 0);
    await pg.goto(BASE + 'dungeons/#scarlet-monastery-library', { waitUntil: 'load' }); await until(pg, async () => !!await pg.$('#lf [data-lfo]'), 10000);
    await pg.click('#lf [data-lfo]'); await pg.click('#lf [data-lft="cloth"]'); await pg.click('#lf [data-lfs="3"]');
    const seen = () => pg.evaluate(() => { const out = []; document.querySelectorAll('.boss').forEach(b => { const o = b.classList.contains('open'); if (!o) b.querySelector('.bh').click(); b.querySelectorAll('.loot li:not(.lh) .nm').forEach(n => out.push(+n.dataset.item)); if (!o) b.querySelector('.bh').click(); }); return out; });
    let ids = await seen(), sum = await pg.evaluate(() => (document.querySelector('#lf .lf-bar') || {}).textContent || '');
    const rw = await pg.evaluate(() => [...document.querySelectorAll('#quests .qrw [data-item], #quests .rwi[data-item]')].map(e => [+e.dataset.item, e.classList.contains('lf-out')]));
    const rwOk = rw.every(([id, out]) => out === !want(id));
    // "1 match" / "2 matches" on the boss heads (board), and Ring, Trinket, Off-hand under Slot, not Armour
    const heads = await pg.evaluate(() => [...document.querySelectorAll('.boss .tg.lfm')].map(t => t.textContent));
    const grp = await pg.evaluate(() => { const g = {}; let cur = ''; document.querySelectorAll('#lfPanel > *').forEach(e => { if (e.tagName === 'B') cur = e.textContent; else e.querySelectorAll('[data-lft]').forEach(c => { g[c.dataset.lft] = cur; }); }); return g; });
    const headsOk = heads.length > 0 && heads.every(t => /^1 match$|^([02-9]|\d\d+) matches$/.test(t)), grpOk = grp.cloth === 'Armor' && grp.ring === 'Slot' && grp.trinket === 'Slot' && grp.held === 'Slot';
    headsOk && grpOk ? ok('dungeon', '/dungeons/', `boss heads say ${heads.join(', ')}; Ring, Trinket, Off-hand under Slot`) : fail('dungeon', '/dungeons/', JSON.stringify({ heads, grp }));
    ids.length === nWant && ids.every(want) && new RegExp('Cloth · Intellect: ' + nWant + ' of ' + nAll + ' items').test(sum) && /[?&]lf=-cloth-8\b/.test(pg.url()) && rwOk
      ? ok('dungeon', '/dungeons/?lf=-cloth-8', `Library, Cloth + Intellect: ${nWant} of ${nAll} drops, the address keeps it, ${rw.filter(r => r[1]).length} of ${rw.length} quest rewards fade`) : fail('dungeon', '/dungeons/', JSON.stringify({ ids, nWant, sum, url: pg.url(), rw }));
    // kept after a reload; another dungeon uses the same filter; "Must have every stat picked" narrows; Clear empties it
    await pg.reload({ waitUntil: 'load' }); await until(pg, async () => /Cloth · Intellect/.test(await pg.evaluate(() => (document.querySelector('#lf .lf-bar') || {}).textContent || '')), 8000);
    const kept = (await seen()).length;
    if (!await pg.$('#lfPanel')) await pg.click('#lf [data-lfo]'); await pg.click('#lf [data-lfs="4"]'); const any2 = (await seen()).length;
    await pg.check('#lf [data-lfa]'); const all2 = (await seen()).length;
    const both = lib.b.reduce((n, b) => n + b.l.filter(x => want(x[0]) || (D.f[x[0]] && D.f[x[0]][0] === 4 && D.f[x[0]][1] === 1 && (D.f[x[0]][3] & 16) && ![2, 11, 12, 16, 23].includes(D.f[x[0]][2]))).length, 0);
    await pg.click('#lf .lf-end [data-lfx]'); const cleared = (await seen()).length;
    kept === nWant && any2 === both && all2 <= nWant && cleared === nAll && !/[?&]lf=/.test(pg.url())
      ? ok('dungeon', '/dungeons/', `filter kept after a reload (${kept}); Intellect or Spirit ${any2}, both ${all2}; Clear shows all ${cleared}`) : fail('dungeon', '/dungeons/', JSON.stringify({ kept, nWant, any2, both, all2, cleared, url: pg.url() }));
    // what your class can use: a Warlock sees no leather, mail, shields, axes or maces in Ragefire Chasm
    await pg.goto(BASE + 'dungeons/#ragefire-chasm', { waitUntil: 'load' }); await until(pg, async () => !!await pg.$('#lf [data-lfo]'), 10000);
    await pickChar(pg, 'Orc', 'Warlock');
    if (!await pg.$('#lfPanel')) await pg.click('#lf [data-lfo]'); await pg.click('#lf [data-lfw="use"]');
    const wl = await seen(), bad = wl.filter(id => { const f = D.f[id]; return !f || (f[0] === 4 && f[1] >= 2 && f[1] <= 6 && f[2] !== 16) || (f[0] === 2 && ![7, 10, 15, 19].includes(f[1])); });
    const lab = await pg.evaluate(() => (document.querySelector('#lf [data-lfw="use"]') || {}).textContent);
    // the counts follow Show (board): with "Warlock can use", no leather, mail or shield choices, and no count above what's shown
    const ch = await pg.evaluate(() => [...document.querySelectorAll('#lf [data-lft]')].map(c => [c.dataset.lft, +((c.querySelector('i') || {}).textContent || 0)]));
    const chOk = !ch.some(([t]) => ['leather', 'mail', 'plate', 'shield', 'ax1', 'ax2', 'mc1', 'mc2'].includes(t)) && ch.reduce((n, c) => n + c[1], 0) <= wl.length;
    chOk ? ok('dungeon', '/dungeons/#ragefire-chasm', `choices follow Show: ${ch.map(c => c.join(' ')).join(', ')}`) : fail('dungeon', '/dungeons/#ragefire-chasm', 'choices with "Warlock can use": ' + JSON.stringify(ch));
    wl.length > 0 && !bad.length && lab === 'Warlock can use' ? ok('dungeon', '/dungeons/#ragefire-chasm', `"Warlock can use": ${wl.length} drops, no leather, mail, shields, axes or maces`) : fail('dungeon', '/dungeons/#ragefire-chasm', JSON.stringify({ lab, wl, bad }));
    await pg.click('#lf .lf-end [data-lfx]').catch(() => {});
    pg.errs.length ? fail('dungeon', '/dungeons/', pg.errs.join(' | ')) : 0;
    await pg.context().close();
    // a 390px phone: nothing fixed (the Top button) sits on the open panel
    const ph = await newPage(); await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(BASE + 'dungeons/#scarlet-monastery-library', { waitUntil: 'load' }); await until(ph, async () => !!await ph.$('#lf [data-lfo]'), 10000);
    await ph.mouse.wheel(0, 2500); await ph.waitForTimeout(400); await ph.click('#lf [data-lfo]'); await ph.waitForTimeout(300);
    await ph.evaluate(() => document.getElementById('lfPanel').scrollIntoView({ block: 'end' })); await ph.waitForTimeout(300);
    const ov = await ph.evaluate(() => { const p = document.getElementById('lfPanel').getBoundingClientRect(); return [...document.querySelectorAll('body *')].filter(e => getComputedStyle(e).position === 'fixed' && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => [e.className, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.height && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top).map(([c]) => String(c)); });
    const wide = await ph.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    !ov.length && !wide ? ok('dungeon', '/dungeons/ (phone)', 'open loot filter fits 390px, nothing fixed on top of it') : fail('dungeon', '/dungeons/ (phone)', JSON.stringify({ ov, wide }));
    await ph.context().close();
  }
  // ---- dungeon: quest chains (5 Dec, the Journal's "Show quest chain"): each dungeon quest shows the same whole chain as its quest page ----
  console.log('dungeon: quest chains');
  {
    // the chains' junk rule may only take explicit dev tags (board 5 Dec): with ignore-case or plain words it hid real quests
    // (Zombie Juice, The Test of Skulls) from the "N quests not shown" gap notes
    {
      const src = fs.readFileSync(path.join(__dirname, 'dungeon_quest_chains.py'), 'utf8'), line = (src.match(/^JUNK = re\.compile\(.*$/m) || [''])[0];
      const loose = /re\.I\b|IGNORECASE|\\b\((test|unused|deprecated|nyi|placeholder)/i.test(line) || /\^z\+\[A-Z\]/.test(line);
      const DD = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/data/dungeons.json'), 'utf8')), gaps = JSON.stringify(DD.cg || {});
      // (named in a gap note while the quest pages lack them, or a step of the chain once they have pages)
      const shown = (n, id) => new RegExp(n).test(gaps) || (DD.cs || []).some(c => c.some(r => r[0] === id));
      line && !loose && shown('The Test of Skulls ×4', 6585) && shown('Toxic Test', 9051)
        ? ok('dungeon', 'scripts/dungeon_quest_chains.py', 'junk rule takes only dev tags (<NYI>, REUSEME); The Test of Skulls and Toxic Test are never hidden from the chains')
        : fail('dungeon', 'scripts/dungeon_quest_chains.py', 'junk rule: ' + JSON.stringify({ line, loose }));
    }
    // data: every chain is the quest page's chain; a step we have no quest page for is named, not linked
    const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/data/dungeons.json'), 'utf8')), sh = {};
    const qrec = i => (sh[i % 100] = sh[i % 100] || JSON.parse(fs.readFileSync(path.join(ROOT, 'quest/data', 'q' + String(i % 100).padStart(2, '0') + '.json'), 'utf8')))[i];
    const ids = Object.keys(D.cq || {}), off = ids.filter(i => { const r = qrec(+i); return !r || !r.ch || r.ch.map(c => c[0]).join() !== D.cs[D.cq[i]].map(c => c[0]).join(); });
    const asc = (D.cs[D.cq[6602]] || []).find(r => r[0] === 6601) || [], noPage = D.cs.flat().filter(r => r[7].some(p => !p[2] && qrec(p[0])));
    const QA = JSON.parse(fs.readFileSync(path.join(ROOT, 'level-route/data/quests-all.json'), 'utf8')).q, JK = /<[A-Z]{2,}>|^\[|\bNYI\b|REUSE ?ME|DEPRECATED|^Deprecated\b|\bPlaceholder\b|\bUNUSED\b|^Unused\b|\((test|old)\)|^zz|^ZZ|\bPH\b|\bDNT\b|\bTMP\b|^OLD\b/;   // same rule as dungeon_quest_chains.py JUNK (dev tags only)
    const nextOf = {}; Object.entries(QA).forEach(([k, v]) => { [...(v[10] || []), ...(v[11] || [])].forEach(p => (nextOf[p] = nextOf[p] || []).push(+k)); if (v[12]) (nextOf[k] = nextOf[k] || []).push(v[12]); });
    const silent = D.cs.map((c, i) => [i, c]).filter(([i, c]) => c.some(r => (nextOf[r[0]] || []).some(y => QA[y] && !qrec(y) && !JK.test(QA[y][0]) && (!r[8] || !QA[y][3] || QA[y][3] === r[8]))) && !(D.cg[i] || []).some(g => g[0] === 'e')).map(([i, c]) => c[0][1]);
    // the Horde Onyxia chain is whole since the quest pages have The Test of Skulls (6 Dec): 4 linked steps, then Ascension...
    const och = D.cs[D.cq[6602]] || [], tos = och.filter(r => /^The Test of Skulls/.test(r[1])), ogap = D.cg[D.cq[6602]] || [];
    silent.length && fail('dungeon', 'dungeons.json', 'chains that stop without a gap line: ' + silent.join(', '));
    tos.length === 4 && tos.every(r => r[2]) && !ogap.length && och[0] && och[0][0] === 4903 && och.findIndex(r => r[0] === 6601) > och.indexOf(tos[3])
      ? ok('dungeon', 'dungeons.json', `no chain stops silently (${Object.keys(D.cg).length} gap lines); Blood of the Black Dragon Champion's chain is whole: Warlord's Command ... The Test of Skulls ×4 (linked), then Ascension...`)
      : fail('dungeon', 'dungeons.json', 'Onyxia (Horde) chain: ' + JSON.stringify({ tos, ogap }));
    ids.length > 200 && !off.length && asc.length && !(asc[7] || []).some(p => !p[2]) && !noPage.length
      ? ok('dungeon', 'dungeons.json', `${ids.length} dungeon quests have their quest page's chain; a step with no quest page is named, not linked`)
      : fail('dungeon', 'dungeons.json', `chains: ${ids.length}, differ from quest pages: ${off.slice(0, 5)}, Ascension needs ${JSON.stringify(asc[7])}, unlinked with a page: ${noPage.length}`);
    // page: Wailing Caverns with the Ragefire file (Orc Warlock 15, none of this chain done)
    const pg = await newPage();
    await pg.goto(BASE + 'dungeons/#wailing-caverns', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#quests .qh')).length > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), DUNQ);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, () => pg.evaluate(() => !document.getElementById('ready').hidden), 6000);
    const rd = await pg.evaluate(() => { const r = document.getElementById('ready'), m = r.querySelector('.pkm'); return r.textContent + (m ? ' [' + m.title + ']' : ''); });   // "and 3 more" names the rest on hover
    // "Pick up first" names the chain's first step (The Barrens Oases), not Leaders of the Fang, which needs 6 quests first
    /The Barrens Oases \(Thunder Bluff\)/.test(rd) && !/Leaders of the Fang/.test(rd) ? ok('dungeon', '/dungeons/#wailing-caverns', 'Pick up first: the chain\'s first step, The Barrens Oases (Thunder Bluff)')
      : fail('dungeon', '/dungeons/#wailing-caverns', 'Ready?: ' + rd);
    const chainOf1 = n => pg.evaluate(n => {
      const q = [...document.querySelectorAll('#quests .qrow')].find(x => x.querySelector('.qn').textContent.includes(n)); if (!q) return null;
      if (!q.classList.contains('open')) q.querySelector('.qh').click();
      const c = q.querySelector('.qc');
      return c && { h: c.querySelector('.qc-h').textContent, all: !!c.querySelector('.qc-all'),
        btn: c.querySelector('.qc-all') ? c.querySelector('.qc-all').textContent : '', gaps: [...c.querySelectorAll('li.qc-gap')].map(li => li.textContent),
        rows: [...c.querySelectorAll('li:not(.qc-gap)')].map(li => ({ d: li.querySelector('.qc-d').textContent, t: li.querySelector('.qc-t').textContent, href: li.querySelector('a.qc-n') ? li.querySelector('a.qc-n').getAttribute('href') : '', shown: li.offsetParent !== null })) };
    }, n);
    // (19 Dec) on a busy CI machine the quest row or its opened chain can come a moment late (BRD read null once): wait for it
    const chainOf = async n => { let r = null; await until(pg, async () => !!(r = await chainOf1(n)), 8000); return r; };
    const lf = await chainOf('Leaders of the Fang'), lr = lf ? lf.rows : [];
    lf && lf.h === 'Quest chain · step 7 of 7 · 0 done' && lr.length === 7 && lr[0].href === '/quest/886/the-barrens-oases' && /^The Barrens Oasesnext for you/.test(lr[0].t) &&
      lr[6].t === 'Leaders of the Fangthis questThunder Bluff · in this dungeon' && lr[6].d === '7' && !lr[6].href && lr.every(r => r.shown) && !lf.all
      ? ok('dungeon', '/dungeons/#wailing-caverns', `Leaders of the Fang: "${lf.h}", 1 The Barrens Oases (next for you) ... 7 this quest, in this dungeon`) : fail('dungeon', '/dungeons/#wailing-caverns', 'chain: ' + JSON.stringify(lf).slice(0, 600));
    // Ragefire: same-name steps say which part they are
    await pg.goto(BASE + 'dungeons/#ragefire-chasm', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#quests .tg.log')).length > 0, 10000);
    const he = await chainOf('Hidden Enemies'), hr = he ? he.rows : [];
    he && he.h === 'Quest chain · step 3 of 5 · 0 done' && hr.length === 5 && hr[0].t === 'Hidden Enemiesnext for youpart 1 of 5 · Orgrimmar' && hr[2].t === 'Hidden Enemiesthis questpart 3 of 5 · Orgrimmar · in this dungeon'
      ? ok('dungeon', '/dungeons/#ragefire-chasm', 'Hidden Enemies: 5 steps, "part 1 of 5" ... "part 3 of 5", this quest') : fail('dungeon', '/dungeons/#ragefire-chasm', 'chain: ' + JSON.stringify(he).slice(0, 600));
    // a long chain shows the steps around this quest and "Show all"
    await pg.goto(BASE + 'dungeons/#blackrock-depths', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#quests .qh')).length > 0, 10000);
    await pickChar(pg, 'Human');
    const jb = await chainOf('Jail Break'), shown = jb ? jb.rows.filter(r => r.shown).map(r => r.d) : [];
    jb && jb.all && shown.join() === '10,11,12,13,14a' && jb.rows.length === 20 && jb.btn === 'Show all 19 steps' && /step 12 of 19/.test(jb.h) ? ok('dungeon', '/dungeons/#blackrock-depths', 'Jail Break!: "' + jb.h + '", shows steps ' + shown.join(', ') + ', then "' + jb.btn + '" (one count everywhere)')
      : fail('dungeon', '/dungeons/#blackrock-depths', 'long chain: ' + JSON.stringify(jb).slice(0, 400));
    if (jb && jb.all) {
      await pg.click('#quests .qrow.open .qc-all');
      const all = await pg.evaluate(() => [...document.querySelectorAll('#quests .qrow.open .qc li')].filter(li => li.offsetParent !== null).length);
      all === 20 ? ok('dungeon', '/dungeons/#blackrock-depths', 'Show all: all 20 quests of the 19 steps') : fail('dungeon', '/dungeons/#blackrock-depths', 'after Show all: ' + all);
    }
    // every chain on the page: the header's total is the button's total, and every step has a place line (zone, or how it starts)
    const sweep = await pg.evaluate(() => { const bad = [], noPlace = [];
      document.querySelectorAll('#quests .qrow').forEach(q => { if (!q.classList.contains('open')) q.querySelector('.qh').click(); });
      document.querySelectorAll('#quests .qc').forEach(c => { const h = (c.querySelector('.qc-h').textContent.match(/of (\d+)/) || [])[1], b = c.querySelector('.qc-all'); if (b && b.textContent !== 'Show all ' + h + ' steps') bad.push(h + ' vs ' + b.textContent);
        c.querySelectorAll('li:not(.qc-gap)').forEach(li => { if (!li.querySelector('.qc-w').textContent.trim()) noPlace.push(li.querySelector('.qc-n').textContent); }); });
      const note = [...document.querySelectorAll('#quests .qc li')].find(li => /A Crumpled Up Note/.test(li.textContent));
      return { n: document.querySelectorAll('#quests .qc').length, bad, noPlace, note: note ? note.querySelector('.qc-w').textContent : '' }; });
    sweep.n > 3 && !sweep.bad.length && !sweep.noPlace.length && sweep.note === 'starts from a drop: Anvilrage Overseer and 2 more'
      ? ok('dungeon', '/dungeons/#blackrock-depths', `${sweep.n} chains: header total = button total, every step has a place line ("${sweep.note}")`) : fail('dungeon', '/dungeons/#blackrock-depths', 'chain sweep: ' + JSON.stringify(sweep));
    // the Horde Onyxia chain is whole (The Test of Skulls has quest pages since 6 Dec): no gap, and the next step is the chain's first
    await pg.goto(BASE + 'dungeons/#upper-blackrock-spire', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#quests .qh')).length > 0, 10000);
    await pickChar(pg, 'Orc');
    const bl = await chainOf('Blood of the Black Dragon'), urd = await pg.evaluate(() => document.getElementById('ready').textContent);
    const blT = bl ? bl.rows.filter(r => /^The Test of Skulls/.test(r.t)) : [];
    bl && !bl.gaps.length && blT.length === 4 && blT.every(r => /^\/quest\/658[2-5]\//.test(r.href)) && /^Warlord's Command/.test(bl.rows[0].t) && /next for you/.test(bl.rows[0].t) && !/Ascension/.test(urd)
      ? ok('dungeon', '/dungeons/#upper-blackrock-spire', `Blood of the Black Dragon Champion: whole chain (${bl.btn}), The Test of Skulls ×4 linked, next for you = Warlord's Command, Ascension not in Pick up first`)
      : fail('dungeon', '/dungeons/#upper-blackrock-spire', 'start gap: ' + JSON.stringify([bl, urd]).slice(0, 600));
    await pg.goto(BASE + 'dungeons/#lower-blackrock-spire', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#quests .qh')).length > 0, 10000);
    await pickChar(pg, 'Orc');
    const wc = await chainOf("Warlord's Command");
    if (wc && wc.all) await pg.click('#quests .qrow.open .qc-all');
    const wg = await pg.evaluate(() => { const g = document.querySelector('#quests .qrow.open .qc li.qc-gap'); return g && g.offsetParent !== null ? [g.querySelector('.qc-t').textContent, g.querySelector('a').getAttribute('href'), g.previousElementSibling.textContent] : null; });
    !wg && wc && wc.btn === 'Show all ' + ((qrec(4903) || {}).ch || []).length + ' steps'
      ? ok('dungeon', '/dungeons/#lower-blackrock-spire', "Warlord's Command: the whole chain, " + wc.btn + ', no gap line') : fail('dungeon', '/dungeons/#lower-blackrock-spire', 'Onyxia gap line: ' + JSON.stringify([wg, wc && wc.btn]));
    // two picks in a row, the first one's route file slower: the last pick stays (22 Dec: the late file put its route on top)
    {
      let late = 0;
      await pg.route(/\/routes\/[^/]*-Human-[^/]*\.json/, async r => { await new Promise(x => setTimeout(x, 1500)); await r.continue().catch(() => {}); });
      const shot = () => pg.evaluate(() => [document.getElementById('rt').dataset.id, document.getElementById('dhead').innerHTML, document.getElementById('bosses').innerHTML, document.getElementById('quests').innerHTML]);
      const slow = pg.waitForResponse(r => /-Human-/.test(r.url()), { timeout: 20000 }).then(r => r.finished()).then(() => { late = 1; });
      await pg.selectOption('#race', 'Human'); await pickChar(pg, 'Orc');
      await pg.evaluate(() => { window.__draws = 0; new MutationObserver(() => window.__draws++).observe(document.getElementById('quests'), { childList: true }); });
      const early = !late, s0 = await shot(); await slow; await pg.waitForTimeout(500);
      const s1 = await shot(), draws = await pg.evaluate(() => window.__draws);
      early && /-Orc-/.test(s1[0]) && s0.join() === s1.join() && !draws ? ok('dungeon', '/dungeons/', 'Human then Orc, the Human route file 1.5 s late: the page stays the Orc\'s')
        : fail('dungeon', '/dungeons/', 'a late route file of an earlier pick was drawn on top: ' + JSON.stringify({ early, id: s1[0], draws, same: s0.map((x, i) => x === s1[i]) }));
      await pg.unroute(/\/routes\/[^/]*-Human-[^/]*\.json/);
    }
    // a route file that does not come: asked for again, and only then the page says so, never "Not on your route" (24 Dec)
    { let n = 0, stop = 99; const re = /\/routes\/[^/]*-Orc-[^/]*\.json/, ans = () => pg.evaluate(() => document.getElementById('dans').innerText.replace(/\s+/g, ' ')); await pg.route(re, r => ++n <= stop ? r.abort() : r.continue());
      await pg.goto(BASE + 'dungeons/#ragefire-chasm', { waitUntil: 'load' }); await pg.evaluate(() => location.reload()).catch(() => {}); await until(pg, async () => /did not load/.test(await ans().catch(() => '')), 15000); await pg.waitForTimeout(1500); await pg.evaluate(() => { const d = document.getElementById('dans'); d.innerHTML = d.innerHTML; }); const a = await ans(), asked = n; stop = 0;   /* (the line is written again when your gear's upgrades are in: the click still works) */
      await pg.evaluate(() => { const b = document.getElementById('rtAgain'); if (b) b.click(); }); await until(pg, async () => !/did not load/.test(await ans()), 8000); const b = await ans(); await pg.unroute(re);
      /(^|\. )Your route did not load\. Try again$/.test(a) && asked >= 3 && !/did not load|Not on your route/.test(b) ? ok('dungeon', '/dungeons/', 'a route that does not load says so and is there after Try again') : fail('dungeon', '/dungeons/', 'route file missing: ' + JSON.stringify([a, asked, b])); pg.errs = pg.errs.filter(e => !/ERR_FAILED/.test(e)); }
    pg.errs.length ? fail('dungeon', '/dungeons/', pg.errs.join(' | ')) : 0;
    await pg.context().close();
    const ph = await newPage(); await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(BASE + 'dungeons/#blackrock-depths', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('#quests .qh')).length > 0, 10000);
    await pickChar(ph, 'Human');   // Jail Break! is an Alliance quest
    const tg = await ph.evaluate(() => { const q = [...document.querySelectorAll('#quests .qrow')].find(x => /Jail Break/.test(x.querySelector('.qn').textContent)); if (!q) return null; q.querySelector('.qh').click();
      const t = [...q.querySelectorAll('.tg')].filter(e => e.offsetParent !== null), p = q.querySelector('.qb p');
      return { tags: t.map(e => e.textContent), below: t.every(e => e.getBoundingClientRect().bottom <= p.getBoundingClientRect().top + 1), wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
    tg && tg.tags.includes('starts inside') && new Set(tg.tags).size === tg.tags.length && tg.below && !tg.wide
      ? ok('dungeon', '/dungeons/#blackrock-depths (phone)', 'open quest: ' + tg.tags.join(', ') + ' under the title, above the quest text, once') : fail('dungeon', '/dungeons/#blackrock-depths (phone)', 'tags: ' + JSON.stringify(tg));
    await ph.context().close();
  }

  // ---- dungeon: boss pictures (5 Dec, the Journal's boss portraits): the game's own Dungeon Journal pictures, never a wrong face ----
  console.log('dungeon: boss pictures');
  {
    const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/data/dungeons.json'), 'utf8'));
    const FJ = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/boss/files.json'), 'utf8')), F = FJ.f, nm = t => t.toLowerCase().replace(/[^a-z0-9]/g, '');
    const ALIAS = { "Shadowpriest Sezz'ziz": 'shadowpriest sezzizz', 'Emperor Dagran Thaurissan': 'emperor thaurissan' };
    const FOREVER = ['hall-of-thanes', 'ruins-of-lordaeron', 'excavation-site-wetlands', 'city-of-dalaran', 'the-drowned-city', 'kroldok-stronghold', 'alcaz-prison', 'blackmaw-hold', 'shapers-terrace'];
    const pts = D.d.flatMap(d => d.b.filter(b => b.pt).map(b => [d.s, b.n, b.pt]));
    // a picture only when the game's file has the boss's own name; never in the dungeons Forever added (their names are new)
    const wrong = pts.filter(([s, n, f]) => !F[f] || nm(F[f]) !== nm(ALIAS[n] || n) || FOREVER.includes(s) || !fs.existsSync(path.join(ROOT, 'dungeons/boss', f + '.webp')));
    // pictures that look alike (board 5 Dec: "same face twice" in Lower Spire): each pair is a different game file drawn from the same
    // model, reviewed by eye; a new lookalike after a data rebuild fails here until someone looks at it
    const SEEN = ['captain kromcrush|guard fengus', 'captain kromcrush|guard moldar', 'captain kromcrush|guard slipkik', 'fineous darkvire|hurley blackbreath', 'guard fengus|guard moldar',
      'guard fengus|guard slipkik', 'guard moldar|guard slipkik', 'highlord omokk|urok doomhowl', 'lord incendius|pyroguard emberseer', 'noxxion|viscous fallout'];
    const newAlike = FJ.alike.map(p => p.join('|')).filter(p => !SEEN.includes(p)), twice = pts.map(p => p[2]).filter((f, i, a) => a.indexOf(f) !== i);
    newAlike.length || twice.length ? fail('dungeon', 'dungeons/boss/files.json', 'boss pictures not reviewed: look alike ' + JSON.stringify(newAlike) + ', same file twice ' + JSON.stringify(twice))
      : ok('dungeon', 'dungeons/boss/files.json', `boss pictures: every boss its own game file; the ${FJ.alike.length} pairs that look alike (one model, e.g. Highlord Omokk and Urok Doomhowl) are the reviewed ones`);
    pts.length >= 150 && !wrong.length ? ok('dungeon', 'dungeons.json', `boss pictures: ${pts.length} bosses, each the game file of its own name, none in Forever's new dungeons`)
      : fail('dungeon', 'dungeons.json', 'boss pictures: ' + pts.length + ', wrong: ' + JSON.stringify(wrong.slice(0, 8)));
    const pg = await newPage();
    const rows = async h => { await pg.goto(BASE + 'dungeons/#' + h, { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#bosses .boss')).length > 0, 10000);
      await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('#bosses img.bp')].every(i => i.complete)), 8000).catch(() => {});
      return pg.evaluate(() => { const r = [...document.querySelectorAll('#bosses .boss')]; return { img: r.filter(x => x.querySelector('img.bp')).length, ok: [...document.querySelectorAll('#bosses img.bp')].filter(i => i.naturalWidth === 128).length,
        bp: document.querySelectorAll('#bosses .bp').length, rows: r.length, left: new Set(r.map(x => Math.round(x.querySelector('.bname').getBoundingClientRect().left))).size }; }); };
    const sc = await rows('scholomance');
    // light theme: the pictures sit on a dark bed (made for a dark page)
    const bed = await pg.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); const i = document.querySelector('#bosses img.bp'), c = getComputedStyle(i); return c.backgroundColor + ' ' + c.borderTopLeftRadius; });
    const st = await rows('the-stockade');
    // Scholomance: 14 of 15 bosses have the game's picture (Death Knight Darkreaver has none), every name starts at the same place
    sc.img === 14 && sc.ok === 14 && sc.bp === sc.rows && sc.left === 1 && st.bp === 0 && bed === 'rgb(29, 26, 22) 6px'
      ? ok('dungeon', '/dungeons/#scholomance', 'boss pictures: 14 of 15 bosses, all loaded at 128x64, names line up, a dark bed in the light theme; The Stockade (none in the game) shows no picture column')
      : fail('dungeon', '/dungeons/#scholomance', 'boss pictures: ' + JSON.stringify({ sc, st, bed }));
    pg.errs.length ? fail('dungeon', '/dungeons/ pictures', pg.errs.join(' | ')) : 0;
    await pg.context().close();
    // phone: the one-line note moves inside the open boss ("K..." beside the picture was cut to nothing)
    const ph = await newPage(); await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(BASE + 'dungeons/#lower-blackrock-spire', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('#bosses .boss')).length > 0, 10000);
    const pp = await ph.evaluate(() => { const b = [...document.querySelectorAll('#bosses .boss')].find(x => /Bannok Grimaxe/.test(x.textContent)); b.querySelector('.bh').click();
      const w = b.querySelector('.phw'); return { note: w && w.offsetParent !== null ? w.textContent : '', rowNote: getComputedStyle(b.querySelector('.bw')).visibility, wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
    pp.note === 'Rare, not always there' && pp.rowNote === 'hidden' && !pp.wide ? ok('dungeon', '/dungeons/#lower-blackrock-spire (phone)', 'boss pictures: the row note moves into the open boss ("Rare, not always there"), nothing wider than the screen')
      : fail('dungeon', '/dungeons/#lower-blackrock-spire (phone)', 'boss pictures phone: ' + JSON.stringify(pp));
    await ph.context().close();
  }

  // ---- dungeon: shared loot (board 5 Dec): a dungeon-wide table (Instructor Malicia opened to 28 drops) folds into one line ----
  console.log('dungeon: shared loot');
  {
    const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/data/dungeons.json'), 'utf8')), SL = D.sl || {};
    const bad = Object.entries(SL).filter(([k, v]) => { const d = D.d.find(x => x.s === k); return !d || v.ids.some(i => d.b.filter(b => !b.tr && !b.ch && b.l.some(x => x[0] === i)).length < 3); });
    (SL.scholomance || {}).ids && SL.scholomance.ids.length === 27 && SL.scholomance.n === 6 && (SL['dire-maul-north'] || {}).n === 3 && !bad.length
      ? ok('dungeon', 'dungeons.json', 'shared loot: Scholomance 27 drops on 6 bosses, Dire Maul North 13 on 3 guards; every one listed by 3 or more bosses')
      : fail('dungeon', 'dungeons.json', 'shared loot: ' + JSON.stringify({ keys: Object.keys(SL), bad: bad.map(b => b[0]) }));
    const pg = await newPage();
    const boss = n => pg.evaluate(n => { const b = [...document.querySelectorAll('#bosses .boss')].find(x => x.querySelector('.bname').textContent === n); if (!b.classList.contains('open')) b.querySelector('.bh').click();
      const f = b.querySelector('.shl'); return { main: b.querySelectorAll(':scope .bbody > .loot li:not(.lh)').length, sum: f ? f.querySelector('summary').textContent : '', open: f ? f.open : null,
        inF: f ? f.querySelectorAll('li').length : 0, upIn: f ? f.querySelectorAll('.tg.wu, .tg.up, li.isup').length : 0, upOut: b.querySelectorAll(':scope .bbody > .loot li.isup').length }; }, n);
    await pg.goto(BASE + 'dungeons/#scholomance', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#bosses .boss')).length > 0, 10000);
    const m = await boss('Instructor Malicia');
    await pg.evaluate(() => { const s = [...document.querySelectorAll('#bosses .boss.open .shl summary')][0]; s.click(); });
    const m2 = await boss('Instructor Malicia'), il = await boss('Lady Illucia Barov');
    // folded: her own drop shows, the 27 shared ones are one line; opened once, it stays open on the next boss (Lady Illucia has no own drop, so no "+")
    // (a drop your route marks as an upgrade stays in the list: m.upOut)
    m.main === 1 + m.upOut && new RegExp('^\\+ ' + (27 - m.upOut) + ' drops shared with 5 other bosses here: Bloodmail, Cadaverous, Deathbone and Necropile sets and \\d+ more$').test(m.sum)
      && m.open === false && m2.open === true && m2.inF === 27 - m2.upOut && il.main === il.upOut && il.open === true && new RegExp('^' + (il.upOut ? '\\+ ' : '') + (27 - il.upOut) + ' drops shared with 5 other bosses here').test(il.sum)
      ? ok('dungeon', '/dungeons/#scholomance', 'shared loot: Instructor Malicia shows her own drop' + (m.upOut ? ' and ' + m.upOut + ' route upgrade' : '') + ', then "' + m.sum + '"; opened, it stays open on Lady Illucia')
      : fail('dungeon', '/dungeons/#scholomance', 'shared loot: ' + JSON.stringify({ m, m2, il }));
    // with your game file, a shared drop that's an upgrade for you is never hidden in the fold (Warlock 58 with empty cloth slots)
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), TIER0);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('#bosses .tg.wu').length > 0), 10000).catch(() => {});
    const w = await boss('Instructor Malicia');
    w.upOut > 0 && w.upIn === 0 && w.inF + w.upOut === 27 ? ok('dungeon', '/dungeons/#scholomance', `shared loot with your file: ${w.upOut} upgrades for you stay in the list, ${w.inF} fold`)
      : fail('dungeon', '/dungeons/#scholomance', 'shared loot with your file: ' + JSON.stringify(w));
    // the loot filter on: nothing folds (the filter already narrows the list)
    await pg.goto(BASE + 'dungeons/?lf=-cloth#scholomance', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#bosses .boss')).length > 0, 10000);
    const lf = await boss('Instructor Malicia');
    lf.sum === '' ? ok('dungeon', '/dungeons/?lf=-cloth#scholomance', 'shared loot: no fold while the loot filter is on') : fail('dungeon', '/dungeons/?lf=-cloth#scholomance', 'shared loot with filter: ' + JSON.stringify(lf));
    pg.errs.length ? fail('dungeon', '/dungeons/ shared loot', pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }

  // ---- dungeon: Tier 0 sets (5 Dec, the Journal's Tier Sets page): your class's set on every dungeon that drops a piece ----
  console.log('dungeon: tier 0');
  {
    // data: nine sets, one class each, one piece per slot, every piece dropped by a boss on this page, bonuses filled in
    const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/data/dungeons.json'), 'utf8')), ts = D.ts || [];
    const loot = new Set(D.d.flatMap(d => d.b.flatMap(b => b.l.map(x => x[0]))));
    const bad = ts.filter(t => t[3].length !== 8 || new Set(t[3]).size !== 8 || t[3].some(i => !loot.has(i) || !D.it[i]) || t[4].length < 5 || t[4].some(b => /\$|\{/.test(b[1])));
    const dm = (ts.find(t => t[0] === 'Warlock') || [])[4] || [];
    ts.length === 9 && new Set(ts.map(t => t[0])).size === 9 && !bad.length && dm[0] && dm[0][1] === '+8 All Resistances.' && /by up to 18\.$/.test(dm[1][1])
      ? ok('dungeon', 'dungeons.json', `Tier 0: 9 sets, 72 pieces, all dropped by a boss here; Dreadmist bonuses as the game has them ("${dm[0][1]}")`)
      : fail('dungeon', 'dungeons.json', 'Tier 0 data: ' + JSON.stringify({ n: ts.length, bad: bad.map(t => t[2]), dm }).slice(0, 500));
    const pg = await newPage();
    await pg.goto(BASE + 'dungeons/#ragefire-chasm', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#quests .qh')).length > 0, 10000);
    const rfc = await pg.evaluate(() => document.getElementById('tsSec').hidden);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), TIER0);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await pg.evaluate(() => { location.hash = '#scholomance'; });
    await until(pg, () => pg.evaluate(() => !document.getElementById('tsSec').hidden && /Scholomance/.test(document.title)), 8000);
    await until(pg, () => pg.evaluate(() => /on Altchar/.test(document.getElementById('ts').textContent)), 6000);   // the alt's bind types load after
    const read = () => pg.evaluate(() => ({ sum: document.getElementById('tsSum').textContent, rows: [...document.querySelectorAll('#ts li')].map(li => ({ n: li.querySelector('.nm').textContent, here: li.classList.contains('here'),
      w: li.querySelector('.w').textContent, y: li.querySelector('.y').textContent, tip: [...li.querySelectorAll('.src')].map(e => e.title).join('|') })), on: document.querySelectorAll('.ts-bon li.on').length,
      bon: document.querySelector('.ts-bon summary').textContent, nx: [...document.querySelectorAll('.ts-bon li')].map(li => (li.querySelector('.nx') || {}).textContent || '') }));
    const a = await read(), row = n => a.rows.find(r => r.n === n) || {};
    // 4 of 8 here: Mask (Gandling), Mantle (Jandice), Wraps (Polkelt), Belt (trash); you have 5, wear 3, so the 2- and 3-piece bonuses are on
    // board 5 Dec: what you have but don't wear says what to do, and the bonus it reaches says which pieces; trash is one calm word with the
    // monsters in the hover; a drop with no % says so in the hover
    a.sum === 'Dreadmist Raiment (Warlock) · 4 of 8 drop here · you have 5' && a.rows.length === 8 && a.rows.filter(r => r.here).length === 4 && a.rows.every(r => r.w)
      && row('Dreadmist Wraps').y === '✓ on Altchar · mail it over' && row('Dreadmist Mantle').y === '' && row('Dreadmist Robe').y === '✓ in your bags · equip it' && /^Upper Spire: General Drakkisath \d+%$/.test(row('Dreadmist Robe').w)
      && a.on === 2 && /you wear 3 of 8, your own pieces reach 5/.test(a.bon) && a.nx[2] === 'Equip your Dreadmist Robe' && a.nx[3] === 'Equip your Dreadmist Robe and Dreadmist Wraps (on Altchar)' && !a.nx[4]
      && row('Dreadmist Belt').w === 'Scholomance trash · Stratholme: Living trash · Stratholme: Undead trash'.replace(/ · /g, '') && /^Monsters: Scholomance Necromancer/.test(row('Dreadmist Belt').tip)
      && /Drop chance not in our data/.test(row('Dreadmist Wraps').tip) && rfc
      ? ok('dungeon', '/dungeons/#scholomance', 'Tier 0: "' + a.sum + '"; Robe "in your bags · equip it", Wraps "on Altchar · mail it over", soulbound Mantle not counted; 4 pieces: "Equip your Dreadmist Robe"; Belt: "Scholomance trash" (monsters in the hover); hidden on Ragefire')
      : fail('dungeon', '/dungeons/#scholomance', 'Tier 0: ' + JSON.stringify({ a, rfc }).slice(0, 900));
    // a boss here opens in Bosses; another dungeon's name goes there, and the rows follow
    await pg.locator('#ts button[data-tb]', { hasText: 'Jandice Barov' }).click(); await pg.waitForTimeout(200);
    const op = await pg.evaluate(() => [...document.querySelectorAll('#bosses .boss.open .bname')].map(e => e.textContent).join());
    await pg.locator('#ts button[data-d="stratholme-undead"]').first().click();
    await until(pg, () => pg.evaluate(() => /Stratholme: Undead/.test(document.title)), 6000);
    const b = await read();
    await pickChar(pg, '', 'Mage');
    const mg = await pg.evaluate(() => document.getElementById('tsSum').textContent);
    op === 'Jandice Barov' && /3 of 8 drop here/.test(b.sum) && (b.rows.find(r => r.n === 'Dreadmist Leggings') || {}).here && /^Magister's Regalia \(Mage\)/.test(mg)
      ? ok('dungeon', '/dungeons/#stratholme-undead', 'Tier 0: Jandice Barov opens her boss row; "Stratholme: Undead" goes there (3 of 8 here); Mage shows Magister\'s Regalia')
      : fail('dungeon', '/dungeons/#stratholme-undead', 'Tier 0 clicks: ' + JSON.stringify({ op, sum: b.sum, mg }));
    pg.errs.length ? fail('dungeon', '/dungeons/ tier 0', pg.errs.join(' | ')) : 0;
    await pg.context().close();
    // phone: every place it drops stays on screen, one per line
    const ph = await newPage(); await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(BASE + 'dungeons/#scholomance', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('#quests .qh')).length > 0, 10000);
    await pickChar(ph, 'Orc', 'Warlock');
    // and the counts sit on their own line under the set's name; the heading's 0 is a digit, not the display font's O-like zero
    const pw = await ph.evaluate(() => { const s = [...document.querySelectorAll('#ts .src')], n = document.querySelector('#tsSum .tsn'), z = document.querySelector('#tsSec h2 .num'), r = document.createRange();
      r.selectNodeContents(document.getElementById('tsSum').lastChild); const cnt = r.getBoundingClientRect();
      return { n: s.length, out: s.filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.textContent), wide: document.documentElement.scrollWidth > innerWidth + 1,
        own: n && cnt.top >= n.getBoundingClientRect().bottom - 1 && /^4 of 8 drop here/.test(r.toString().trim()), zero: z && !/Marcellus/.test(getComputedStyle(z).fontFamily) }; });
    pw.n >= 8 && !pw.out.length && !pw.wide && pw.own && pw.zero ? ok('dungeon', '/dungeons/#scholomance (phone)', `Tier 0: all ${pw.n} drop places fit on a 390 px screen; counts on their own line; the 0 is a digit`)
      : fail('dungeon', '/dungeons/#scholomance (phone)', 'Tier 0 phone: ' + JSON.stringify(pw));
    await ph.context().close();
  }

  // ---- spells: Class spells (5 Dec, wowf.io idea #13): every class, Forever vs Classic, your class and level from your file ----
  console.log('spells: Class spells');
  {
    const pg = await newPage();
    const st = () => pg.evaluate(() => ({ h1: (document.querySelector('.ws-ph h1') || {}).textContent, rows: document.querySelectorAll('.cs-sp').length,
      lv: document.querySelectorAll('.cs-lv').length, tags: [...document.querySelectorAll('.cs-sp .cs-tag')].map(t => t.textContent),
      open: [...document.querySelectorAll('.cs-sp.open')].map(o => ({ n: o.querySelector('.cs-nm b').textContent, tx: (o.querySelector('.cs-tx') || {}).textContent || '',
        cl: (o.querySelector('.cs-cl p') || {}).textContent || '', marks: o.querySelectorAll('.cs-tx mark').length, rk: o.querySelectorAll('.cs-rks button').length })),
      totals: document.querySelectorAll('.cs-lv h2 em').length, you: (document.querySelector('.cs-you') || {}).textContent || '',
      sel: (document.querySelector('.cs-cls [aria-selected="true"]') || {}).title, wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    await pg.goto(BASE + 'class-spells/?c=warlock&s=shadow-bolt', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    let s = await st(), sb = s.open[0] || {};
    s.h1 === 'Warlock spells' && s.rows >= 40 && s.lv >= 20 && sb.n === 'Shadow Bolt' && /Sends a shadowy bolt at the enemy, causing \d+ to \d+ Shadow damage/.test(sb.tx) && sb.marks > 0 && /\d+ to \d+/.test(sb.cl) && sb.rk >= 9
      ? ok('spells', '/class-spells/', `Warlock: ${s.rows} spells, Shadow Bolt opens with ${sb.rk} ranks, changed words marked`) : fail('spells', '/class-spells/', JSON.stringify(s).slice(0, 400));
    // every rank chip says which rank it is, and Changed compares the same rank (board review 5 Dec: Shadow Bolt showed "60" twice)
    const chipTx = await pg.$$eval('.cs-sp.open .cs-rks button', bs => bs.map(b => b.textContent));
    new Set(chipTx).size === chipTx.length && chipTx.slice(-2).join(',') === '60R9,60R10'
      ? ok('spells', '/class-spells/', 'two ranks at level 60 say R9 and R10') : fail('spells', '/class-spells/', 'Shadow Bolt chips: ' + chipTx.join(','));
    {
      const dir = path.join(ROOT, 'class-spells', 'data'), bad = [];
      for (const f of fs.readdirSync(dir).filter(f => f !== 'index.json' && f !== 'macros.json')) {
        for (const sp of JSON.parse(fs.readFileSync(path.join(dir, f))).s) {
          const keys = sp[4].map(r => r[1] + '|' + r[9]);
          if (new Set(keys).size !== keys.length) bad.push(`${f} ${sp[0]}: the same rank twice (${keys.join(', ')})`);
          for (const r of sp[4]) for (const t of [r[3], r[4]]) if (/\$|\[|\]|—\d/.test(t || '')) bad.push(`${f} ${sp[0]}: the game's own marks in the text (${t.slice(0, 90)})`);
          for (const r of sp[4]) if (r[10] != null && /^Rank \d+$/.test(r[9]) && /^Rank \d+$/.test(r[10]) && r[9] !== r[10]) bad.push(`${f} ${sp[0]} ${r[9]} compared with Classic ${r[10]}`);
        }
      }
      for (const g of fs.readdirSync(ROOT).filter(d => /-guide$/.test(d))) { const f = path.join(ROOT, g, 'data', 'guide.json'), t = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '', m = /.{60}(\$[{/*@?z]|\$[a-zA-Z]\d|—\d| — (damage|Health)).{20}/.exec(t); if (m) bad.push(`${g}: the game's own marks in a text (${m[0]})`); }
      // "What changed" (24 Dec): each number against its own (Demoralizing Shout added attack power and seconds into one "+41 to +43%"), a changed spell always says what, one that is the same is not "Changed", a renamed one says its old name
      {
        const all = {}; for (const f of fs.readdirSync(dir).filter(f => f !== 'index.json' && f !== 'macros.json')) for (const sp of JSON.parse(fs.readFileSync(path.join(dir, f))).s) {
          all[f.replace('.json', '') + ' ' + sp[0]] = sp;
          if (sp[3] === 'c' && !sp[5]) bad.push(`${f} ${sp[0]}: "Changed" without a word on what`);
          if (/undefined|NaN|numbers|→ *$|^,|,$/.test(sp[5] || '') || (sp[5] || '').length > 80) bad.push(`${f} ${sp[0]}: what changed reads "${sp[5]}"`);
        }
        const w = n => (all[n] || [])[5];
        if (!/^attack power \+\d+%, lasts 30 sec → 45 sec$/.test(w('warrior Demoralizing Shout'))) bad.push('Demoralizing Shout: ' + w('warrior Demoralizing Shout'));
        if (['Execute', 'Challenging Shout'].some(n => (all['warrior ' + n] || [])[3] === 'c')) bad.push('Execute, Challenging Shout: the same as in Classic, not "Changed"');
        // a talent stands at the level its first point can be spent, not "Free" at level 1 (Bane of Havoc, Mana Tide Totem)
        { const f = fs.readdirSync(path.join(ROOT, 'data')).find(f => /^talent-planner-DATA-.*\.js$/.test(f)), t = fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'), plan = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
          for (const c of plan.classes) for (const n of c.tabs.flatMap(x => x.nodes)) { const sp = all[c.name.toLowerCase() + ' ' + n.n]; if (sp && sp[4][0][2] == null && sp[4][0][1] < 10 + n.need) bad.push(`${n.n}: level ${sp[4][0][1]}, but its talent needs level ${10 + n.need}`); }
          // the game's files have them, but not where to learn them: listed, and it says so; never "Free" (board, 24 Dec). When a source is found, spell_source.py names it by itself
          for (const [c, id] of [['hunter', 415423], ['hunter', 409580], ['hunter', 1221404], ['hunter', 469145], ['hunter', 3674], ['rogue', 438040], ['priest', 401977], ['warlock', 437169], ['mage', 24530], ['mage', 28270]]) {
            const d = JSON.parse(fs.readFileSync(path.join(dir, c + '.json'))), r = d.s.flatMap(x => x[4]).find(r => r[0] === id); if (!r || r[2] == null && !d.w[id]) bad.push(`${c} spell ${id}: ${r ? 'nothing says where it comes from' : 'is not listed'}`); }
          for (const [c, n] of [['druid', 'Cat Form'], ['druid', 'Teleport: Moonglade'], ['warlock', 'Summon Incubus'], ['warlock', 'Summon Imp'], ['priest', 'Chastise']]) { const w = JSON.parse(fs.readFileSync(path.join(dir, c + '.json'))).w[all[c + ' ' + n][4][0][0]]; if (!w || w[0] !== 'q') bad.push(n + ': a quest teaches it, the page doesn\'t say so'); } }
        if (!/^was Curse of Agony, /.test(w('warlock Bane of Agony'))) bad.push('Bane of Agony: ' + w('warlock Bane of Agony'));
      }
      !bad.length ? ok('spells', '/class-spells/data/', 'no rank twice in a spell, Changed always compares the same rank, no text with the game\'s own marks (guides too)') : fail('spells', '/class-spells/data/', bad.slice(0, 4).join(' | '));
    }
    // what changed is never cut and never runs out of its row, on a phone it takes a second line
    {
      const p2 = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true }).then(c => c.newPage()), cut = [];
      for (const c of ['warlock', 'druid']) {
        await p2.goto(BASE + 'class-spells/?c=' + c); await until(p2, () => p2.evaluate(() => document.querySelectorAll('.cs-hint').length > 20), 8000);
        cut.push(...await p2.evaluate(() => [...document.querySelectorAll('.cs-hint')].filter(e => e.textContent && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > e.closest('.cs-sp').getBoundingClientRect().right)).map(e => e.textContent)));
      }
      await p2.context().close();
      !cut.length ? ok('spells', '/class-spells/ @390', 'what changed is whole on a phone') : fail('spells', '/class-spells/ @390', 'cut: ' + cut.slice(0, 3).join(' | '));
    }
    // a closed row says what changed most, the cost says what it is, a header names the columns (board review 5 Dec)
    {
      const r = await pg.evaluate(() => { const row = n => [...document.querySelectorAll('.cs-sp')].find(x => x.querySelector('.cs-nm b').textContent === n);
        return { imm: (row('Immolate').querySelector('.cs-hint') || {}).textContent, coe: (row('Curse of the Elements').querySelector('.cs-hint') || {}).textContent,
          cost: (row('Corruption').querySelector('.cs-co') || {}).title, head: [...document.querySelectorAll('.cs-colh span')].map(x => x.textContent).join(','), url: location.search,
          free: (row('Demon Skin').querySelector('.cs-co') || {}).textContent, sbOpen: (row('Shadow Bolt').querySelector('.cs-co') || {}).textContent, vague: [...document.querySelectorAll('.cs-hint')].filter(x => /tooltip/.test(x.textContent)).length }; });
      /^base damage −\d+% to \+\d+%, damage over time −\d+ to −\d+%$/.test(r.imm) && /^learn \d+ levels sooner, damage 10% → 8%$/.test(r.coe) && /trainer charges/.test(r.cost) && r.head === 'Spell,What changed,Train cost' && /c=warlock/.test(r.url) && r.free === 'Free' && !/Free/.test(r.sbOpen) && !r.vague
        ? ok('spells', '/class-spells/', `closed rows say what changed ("Immolate: ${r.imm}"), never just "tooltip changed", level 1 spells say Free, open Shadow Bolt (top rank) not`) : fail('spells', '/class-spells/', JSON.stringify(r));
    }
    // rank chip: rank 1 text
    await pg.click('.cs-sp.open .cs-rks button:first-child'); await pg.waitForTimeout(150); s = await st();
    /causing \d+ to \d+ Shadow damage/.test(s.open[0].tx) && s.open[0].tx !== sb.tx ? ok('spells', '/class-spells/', 'a rank chip shows that rank') : fail('spells', '/class-spells/', 'rank 1: ' + s.open[0].tx);
    // filters, view, class switch, all in the address
    await pg.click('[data-f="c"]'); await pg.waitForTimeout(150); s = await st();
    s.tags.length === s.rows && s.tags.every(t => t === 'Changed') && /f=c/.test(pg.url()) ? ok('spells', '/class-spells/?f=c', `Changed filter: ${s.rows} spells`) : fail('spells', '/class-spells/?f=c', `${s.rows} rows, tags ${[...new Set(s.tags)]}, ${pg.url()}`);
    await pg.click('[data-f=""]'); await pg.click('[data-v="ranks"]'); await pg.waitForTimeout(150); s = await st();
    s.totals >= 10 && /v=ranks/.test(pg.url()) ? ok('spells', '/class-spells/?v=ranks', `Every rank: ${s.rows} ranks, a cost per level`) : fail('spells', '/class-spells/?v=ranks', JSON.stringify(s).slice(0, 300));
    await pg.click('.cs-cls [data-c="MAGE"]'); await until(pg, async () => (await st()).h1 === 'Mage spells'); s = await st();
    s.h1 === 'Mage spells' && /c=mage/.test(pg.url()) && s.sel === 'Mage' ? ok('spells', '/class-spells/?c=mage', `Mage: ${s.rows} rows`) : fail('spells', '/class-spells/?c=mage', JSON.stringify(s).slice(0, 300));
    // your file (a level 15 Warlock): no class in the address -> your class and level
    await pg.goto(BASE + 'class-spells/', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), DUNQ);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => /Level 15/.test((await st()).you), 6000); s = await st();
    s.h1 === 'Warlock spells' && /Level 15/.test(s.you) ? ok('spells', '/class-spells/', 'game file: Warlock, level 15') : fail('spells', '/class-spells/', `game file: ${s.h1}, "${s.you}"`);
    // macros: a talent macro shows a Talent chip; a level 40 file with 0 points in Demonology greys out Fast demon swap (Fel Domination), not the others
    // a spell no trainer sells says where it comes from (23 Dec: 133 empty costs), and the open spell links it
    { let empty = 0, unk = 0, n = 0; for (const c of ['warrior', 'paladin', 'hunter', 'rogue', 'priest', 'shaman', 'mage', 'warlock', 'druid']) { await pg.goto(BASE + 'class-spells/?c=' + c + '&v=ranks', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
        const r = await pg.evaluate(() => [...document.querySelectorAll('.cs-co')].map(e => e.textContent.trim())); n += r.length; empty += r.filter(x => !x).length; unk += r.filter(x => x === 'Unknown').length; }
      const line = async (c, s) => { await pg.goto(BASE + 'class-spells/?c=' + c + '&s=' + s, { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('.cs-from')).length > 0, 6000); return pg.evaluate(() => { const e = document.querySelector('.cs-from'); return e ? e.textContent + ' ' + [...e.querySelectorAll('a')].map(a => a.getAttribute('href')).join(' ') : ''; }); };
      const q = await line('warrior', 'defensive-stance'), b = await line('warlock', 'immolate'), tl = await line('hunter', 'strider-kick');
      await line('warlock', 'summon-voidwalker'); const two = await pg.evaluate(() => { const l = [...document.querySelectorAll('.cs-from a')].map(a => Math.round(a.getBoundingClientRect().top)); return l.length === 2 && l[1] > l[0] + 8; });   // one line for each side
      two && !empty && unk <= 26 && /\/quest\/1498\//.test(q) && /\/item\/21282\//.test(b) && /talent/.test(tl) ? ok('spells', '/class-spells/?v=ranks', `${n} ranks: a cost, or talent, quest or book (${unk} not known)`) : fail('spells', '/class-spells/', JSON.stringify({ empty, unk, q, b, tl, two })); }
    await pg.goto(BASE + 'class-spells/?c=warlock&v=macros', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('.cs-mc')).length > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), TALF);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => /Level 40/.test((await st()).you), 6000);
    const mt = await pg.evaluate(() => { const c = [...document.querySelectorAll('.cs-mc')], f = c.find(x => /Fast demon swap/.test(x.querySelector('b').textContent));
      return { chip: f && (f.querySelector('.cs-tag.t') || {}).title, off: f && f.classList.contains('later'), others: c.filter(x => x !== f && !x.querySelector('.cs-tag.t') && x.classList.contains('later') && +x.querySelector('.cs-mlv').textContent.replace(/\D/g, '') <= 40).map(x => x.querySelector('b').textContent),
        chips: document.querySelectorAll('.cs-mc .cs-tag.t').length }; });
    mt.chips === 1 && /Fel Domination \(Demonology talent/.test(mt.chip || '') && /0 in Demonology/.test(mt.chip || '') && mt.off && !mt.others.length
      ? ok('spells', '/class-spells/?v=macros', 'Fast demon swap: Talent chip, greyed with 0 points in Demonology') : fail('spells', '/class-spells/?v=macros', JSON.stringify(mt));
    // (idea 38) a Gear Snapshot 1.15 file saves each talent: Fel Domination learned -> the chip says so and the macro is on
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), TALX);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => !!(await pg.$('.cs-mc .cs-tag.t.have')), 8000);
    const mx = await pg.evaluate(() => { const f = [...document.querySelectorAll('.cs-mc')].find(x => /Fast demon swap/.test(x.querySelector('b').textContent)), t = f && f.querySelector('.cs-tag.t');
      return { have: t && t.classList.contains('have'), title: t && t.title, text: t && t.textContent, off: f && f.classList.contains('later') }; });
    mx.have && /You have Fel Domination/.test(mx.title) && /Talent/.test(mx.text) && !mx.off
      ? ok('spells', '/class-spells/?v=macros', 'exact talents (Gear Snapshot 1.15): Fast demon swap says "You have Fel Domination", macro on') : fail('spells', '/class-spells/?v=macros', 'exact talents: ' + JSON.stringify(mx));
    // (idea 38) the talent planner's "Your build" opens the file's talents: 7 / 17 / 0 at level 40, by spell id and by name
    {
      await pg.goto(BASE + 'talent-planner/', { waitUntil: 'load' });
      await until(pg, async () => await pg.$eval('#mine', b => !b.hidden).catch(() => false), 8000);
      await pg.click('#mine'); await until(pg, async () => /^#warlock-/.test(await pg.evaluate(() => location.hash)), 4000);
      await pg.waitForTimeout(400);
      const yb = await pg.evaluate(() => ({ left: document.getElementById('left').textContent, msg: document.getElementById('msg').textContent,
        fd: (document.querySelector('.t[data-n="105895"] .rk') || {}).textContent }));
      yb.fd === '1/1' && /·\s*7\/17\/0\b/.test(yb.left) && /Your build: 24 points, level 40/.test(yb.msg)
        ? ok('talents', '/talent-planner/', '"Your build" shows the game file\'s talents: 7/17/0 at level 40, Fel Domination 1/1, "' + yb.msg + '"') : fail('talents', '/talent-planner/', 'Your build: ' + JSON.stringify(yb));
      // a saved point the planner's trees can't place is reported, not dropped without a word
      await openMenu(pg);
      await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
      await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), TALY);
      await until(pg, async () => / loaded/.test(await toastText(pg)));
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
      await pg.click('#mine'); await pg.waitForTimeout(600);
      const yb2 = await pg.evaluate(() => document.getElementById('msg').textContent);
      /21 of your 22 points fit/.test(yb2) ? ok('talents', '/talent-planner/', 'a saved talent the trees can\'t place is reported: "' + yb2 + '"') : fail('talents', '/talent-planner/', 'misfit build: "' + yb2 + '"');
    }
    // Jun's in-game Shadow Bolt Rank 8 (5 Dec, level 57 Demonology): 315 Mana, 2.9 sec cast, 567 to 596 Shadow damage. The tooltip adds his gear's
    // 289 Shadow damage x 0.857 and his talents (one multiplier), so the files' base 188-210 must explain both ends with the same multiplier.
    {
      const wl = await (await fetch(BASE + 'class-spells/data/warlock.json')).json(), sbr = wl.s.find(x => x[0] === 'Shadow Bolt')[4].find(r => r[0] === 11660) || [];
      const p = sbr[11] || [], mLo = 567 / (p[3] + p[0] * 289), mHi = 596 / (p[4] + p[0] * 289);
      sbr[1] === 52 && sbr[5][0] === '315 Mana' && p[0] === 0.857 && p[1] === 32 && p[3] === 188 && p[4] === 210 && Math.abs(mLo - mHi) < 0.01 && mLo > 1 && mLo < 1.5
        ? ok('spells', '/class-spells/data/warlock.json', `Shadow Bolt R8 = the game's: base 188-210 + 0.857 x spell power, talents x${mLo.toFixed(2)} at both ends gives Jun's 567-596; 315 Mana`)
        : fail('spells', '/class-spells/data/warlock.json', 'Shadow Bolt R8 ' + JSON.stringify([sbr[1], sbr[5], p, mLo, mHi]));
    }
    // the open spell says what spell power adds; with a file it does the sum for your gear (Shadow: all-spell + spell damage + Shadow, not Fire or healing)
    const pw = () => pg.evaluate(() => { const o = document.querySelector('.cs-sp.open'); return { pow: ((o && o.querySelector('.cs-pow')) || {}).textContent || '', tx: ((o && o.querySelector('.cs-tx')) || {}).textContent || '',
      hint: ((document.querySelector('.cs-sp[data-i] .cs-hint, .cs-sp .cs-hint') || {}).textContent || '') }; });
    await pg.goto(BASE + 'class-spells/?c=warlock&s=shadow-bolt', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    await pg.locator('.cs-sp.open .cs-rks button[title^="Rank 8,"]').click(); await until(pg, async () => /188 to 210/.test((await pw()).tx), 3000);
    let spw = await pw();
    // the open row's cost is the rank you are looking at, not rank 1's "Free" (board review 5 Dec)
    const sbCo = await pg.evaluate(() => { const c = document.querySelector('.cs-sp.open .cs-co'); return c ? [c.title, c.textContent.trim()] : []; });
    sbCo[0] === 'What the trainer charges for rank 8' && !/Free/.test(sbCo[1]) && /2.*30/.test(sbCo[1]) ? ok('spells', '/class-spells/?s=shadow-bolt', 'row cost follows the picked rank: R8 ' + sbCo[1]) : fail('spells', '/class-spells/?s=shadow-bolt', 'row cost with R8 open: ' + JSON.stringify(sbCo));
    /^\+86%of your gear's Shadow damage is added in game, then talents and buffs$/.test(spw.pow) ? ok('spells', '/class-spells/?s=shadow-bolt', 'Shadow Bolt R8: "' + spw.pow.replace('%', '% ') + '"') : fail('spells', '/class-spells/?s=shadow-bolt', JSON.stringify(spw));
    const sbHint = await pg.evaluate(() => { const r = [...document.querySelectorAll('.cs-sp')].find(x => /Shadow Bolt/.test(x.querySelector('.cs-nm b').textContent)); return ((r && r.querySelector('.cs-hint')) || {}).textContent || ''; });
    /^base damage /.test(sbHint) ? ok('spells', '/class-spells/', 'Shadow Bolt row: "' + sbHint + '" (the base, before spell power)') : fail('spells', '/class-spells/', 'Shadow Bolt row hint: ' + sbHint);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), SPF);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => /^436 to 458/.test((await pw()).pow), 6000); spw = await pw();
    /^436 to 458with your gear's 289 Shadow damage \(\+86% of it\), before talents and buffs$/.test(spw.pow) ? ok('spells', '/class-spells/?s=shadow-bolt', 'your gear: "' + spw.pow.replace('458', '458 ') + '"') : fail('spells', '/class-spells/?s=shadow-bolt', 'with a file: ' + JSON.stringify(spw));
    // Gear Snapshot 1.15: the rank you know shows your own tooltip (gear, talents and buffs in it), and your cast time when it differs
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), SPT);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => /In your game, with your gear and talents/.test((await pw()).pow), 6000); spw = await pw();
    const em = await pg.evaluate(() => [...document.querySelectorAll('.cs-sp.open .cs-pow.you em')].map(e => e.textContent).join(','));
    /^In your game, with your gear and talentsSends a shadowy bolt at the enemy, causing 567 to 596 Shadow damage\. 2\.9 sec cast$/.test(spw.pow) && em === '567,596'
      ? ok('spells', '/class-spells/?s=shadow-bolt', 'Gear Snapshot 1.15 file: Shadow Bolt R8 "' + spw.pow.replace('game', 'game: ') + '" (Jun\'s tooltip)') : fail('spells', '/class-spells/?s=shadow-bolt', 'tooltip file: ' + JSON.stringify({ spw, em }));
    pg.errs.length ? fail('spells', '/class-spells/', pg.errs.join(' | ')) : ok('spells', '/class-spells/', 'no script errors');
    await pg.context().close();
    const ph = await newPage(); await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(BASE + 'class-spells/?c=druid&s=moonfire', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('.cs-sp')).length > 0, 10000);
    const w = await ph.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    !w ? ok('spells', '/class-spells/ (phone)', 'fits a 390px phone') : fail('spells', '/class-spells/ (phone)', 'wider than the phone');
    // the last class you picked opens next time (board review 5 Dec), and the class is always in the address
    await ph.goto(BASE + 'class-spells/?c=warlock', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('.cs-sp')).length > 0, 10000);
    await ph.click('.cs-cls [data-c="MAGE"]'); await until(ph, async () => /Mage spells/.test(await ph.textContent('.ws-ph h1')), 8000);
    await ph.goto(BASE + 'class-spells/', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('.cs-sp')).length > 0, 10000);
    const rem = await ph.evaluate(() => ({ h1: document.querySelector('.ws-ph h1').textContent, url: location.search }));
    rem.h1 === 'Mage spells' && /c=mage/.test(rem.url) ? ok('spells', '/class-spells/', 'opens on the last class picked, class in the address') : fail('spells', '/class-spells/', JSON.stringify(rem));
    // macros (5 Dec, idea #12): every class has some, each fits the game's 255 characters and names its spells
    {
      const mac = JSON.parse(fs.readFileSync(path.join(ROOT, 'class-spells', 'data', 'macros.json'), 'utf8')), bad = [];
      for (const [c, list] of Object.entries(mac)) {
        if (list.length < 6) bad.push(c + ': only ' + list.length);
        for (const m of list) {
          if (m[4].length > 255) bad.push(`${c} "${m[0]}": ${m[4].length} characters`);
          if (!(m[2] >= 1 && m[2] <= 60)) bad.push(`${c} "${m[0]}": level ${m[2]}`);
          for (const n of (m[5].match(/\{[^}]+\}/g) || []).map(x => x.slice(1, -1))) if (!m[6][n]) bad.push(`${c} "${m[0]}": no icon for ${n}`);
        }
      }
      Object.keys(mac).length === 9 && !bad.length ? ok('spells', '/class-spells/data/macros.json', `${Object.values(mac).flat().length} macros, all under 255 characters`) : fail('spells', '/class-spells/data/macros.json', bad.slice(0, 4).join(' | ') || 'not 9 classes');
    }
    await ph.goto(BASE + 'class-spells/?c=warlock&v=macros', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('.cs-mc')).length > 0, 10000);
    await ph.click('.cs-mc .cs-copy'); await ph.waitForTimeout(250);
    const mc = await ph.evaluate(() => ({ n: document.querySelectorAll('.cs-mc').length, btn: document.querySelector('.cs-mc .cs-copy').textContent,
      wide: document.documentElement.scrollWidth > innerWidth + 1, icons: document.querySelectorAll('.cs-mw .cs-msp img').length }));
    mc.n >= 6 && /^(Copied|Press Ctrl\+C)$/.test(mc.btn) && !mc.wide && mc.icons > 0
      ? ok('spells', '/class-spells/?v=macros', `Warlock macros: ${mc.n}, Copy works ("${mc.btn}"), fits a phone`) : fail('spells', '/class-spells/?v=macros', JSON.stringify(mc));
    ph.errs.length ? fail('spells', '/class-spells/?v=macros', ph.errs.join(' | ')) : 0;
    await ph.context().close();
  }

  // ---- lighttext: the own pages drawn for the dark look stay readable in the light theme (5 Dec: Gathering map words were cream on cream) ----
  console.log('lighttext: own pages in the light theme');
  for (const [p, sel] of [['gathering-map/?z=1411', ['.ws-ph h1', '.gm-row .gm-nm', '.gm-zn', '.gm-zl b']], ['class-spells/?c=warlock', ['.ws-ph h1', '.cs-nm b', '.cs-lv h2 span']], ['census/', ['.ws-ph h1', '.wh-nm', '.wh-pc', '.wh-grid td:not(.no)']], ['waylaid-crates/', ['.ws-ph h1', '.wc-t td.cr .hd-il span', '.wc-hh b', '.wc-bn']], ['auction-house/', ['.ws-ph h1', '.ah-cat span', '.ah-seg button[aria-selected="true"]', '.ah-empty b']], ['rares/?z=1411', ['.ws-ph h1', '.rr-r .rr-tx b', '.rr-zl b', '.rr-seg button[aria-pressed="true"]']], ['hunter-pets/?l=34&fam=2', ['.ws-ph h1', '.hp-abh b', '.hp-rt', '.hp-f[aria-pressed="true"]', '.hp-tb b']], ['world-map/?z=1454', ['.ws-ph h1', '.gm-row .gm-nm', '.wm-zl b', '.wm-g', '.wm-chip span']]]) {
    const pg = await newPage();
    await pg.addInitScript(() => { try { localStorage.setItem('wf-theme', 'light'); } catch (e) {} });
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    if (await pg.evaluate(() => document.documentElement.dataset.theme !== 'light')) { await pg.click('[data-wf-toggle]:visible'); await pg.waitForTimeout(300); }
    const bad = await pg.evaluate(sels => {
      const rgb = c => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number).map(x => /^color\(srgb/.test(c) ? x * 255 : x);   // color-mix() comes back as color(srgb 0-1)
      const lum = c => { const v = rgb(c).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b) && !/rgba\([^)]*, 0\.[0-4]\d*\)/.test(b)) return b; } return 'rgb(255,255,255)'; };
      const out = [];
      for (const s of sels) { const el = document.querySelector(s); if (!el) { out.push(s + ' missing'); continue; }
        const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        if (r < 4.5) out.push(s + ' contrast ' + r.toFixed(1)); }
      return out;
    }, sel);
    const light = await pg.evaluate(() => document.documentElement.dataset.theme === 'light');
    light && !bad.length ? ok('lighttext', '/' + p, 'readable in the light theme') : fail('lighttext', '/' + p, light ? bad.join(', ') : 'could not switch to the light theme');
    await pg.context().close();
  }

  // ---- jumps: pages don't jump while they load (site speed, 6 Dec: the footer showed on the first screen and then jumped away on most pages,
  // CLS 0.24; the item, recipe and quest lists drew their filters above the "Loading…" line, CLS up to 0.64). Phone size, 4x slower CPU, fast 4G. ----
  console.log('jumps: layout shift while each page loads');
  {
    const JUMPS = ['class-spells/', 'rares/', 'hunter-pets/', 'census/', 'world-map/', 'gathering-map/', 'item/', 'recipe/', 'quest/', 'item/?v=best', 'waylaid-crates/', 'auction-house/', 'item/19971', 'quest/6582', 'enchants/', 'talent-planner/',
      'level-route/', 'farm-finder/', 'gear-upgrades/', 'vendor-flips/', 'profession-leveling/'];   // dungeons/ jumps too (0.42): fixed after its open PRs merge
    // and on a desktop screen for the pages whose layout differs most there
    const RUNS = JUMPS.map(p => [p, 'phone']).concat(['class-spells/', 'recipe/', 'quest/', 'level-route/', 'gear-upgrades/', 'vendor-flips/', 'profession-leveling/'].map(p => [p, 'desktop']));
    for (const [p, dev] of RUNS) {
      const ctx = await browser.newContext(dev === 'phone' ? { viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage();
      await pg.route(/\/api\//, r => r.fulfill({ status: 404, body: '' }));
      const cdp = await ctx.newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 });   // fast 4G
      await pg.addInitScript(() => { window.__sh = []; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__sh.push([e.value, (e.sources || []).map(x => x.node && x.node.nodeType === 1 ? x.node.tagName.toLowerCase() + (x.node.id ? '#' + x.node.id : '') + (typeof x.node.className === 'string' && x.node.className ? '.' + x.node.className.trim().split(/\s+/)[0] : '') : '?').join(' ')]); }).observe({ type: 'layout-shift', buffered: true }); });
      await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(2500);
      // a page still waiting for its first draw (ws-wait, Profession leveling plans its route first) is measured once it has drawn
      if (await pg.$('.ws-wait')) { await pg.waitForFunction(() => !document.querySelector('.ws-wait'), null, { timeout: 30000 }).catch(() => {}); await pg.waitForTimeout(1500); }
      const sh = await pg.evaluate(() => window.__sh), cls = sh.reduce((a, b) => a + b[0], 0);
      cls < 0.1 ? ok('jumps', '/' + p, dev + ': layout shift ' + cls.toFixed(3)) : fail('jumps', '/' + p, dev + ': layout shift ' + cls.toFixed(3) + ' (0.1 at most): ' + sh.filter(x => x[0] > 0.01).map(x => x[0].toFixed(3) + ' ' + x[1]).join('; ').slice(0, 300));
      await ctx.close();
    }
    // Profession leveling and Gear upgrades (22 Dec): the page's own prices are weeks old, so a first visit showed Nov 15 numbers and
    // moved every one of them seconds later. Now nothing is drawn before today's prices are read; while they can't be reached it draws only what needs no price (23 Dec, slowprices)
    {
      const B = '#' + Math.floor(Date.now() / 1000 - 600) + ',113,1200\n' + Array.from({ length: 1200 }, (_, i) => 'i,' + (2300 + i) + ',' + (100 + i) + ',90,90').join('\n') + '\n';
      await Promise.all(['profession-leveling/', 'gear-upgrades/'].flatMap(p => [2000, 0].map(async late => {
        const pg = await newPage(); let at = 0;
        await pg.route(/\/api\//, async r => { if (!/\/api\/bliz\?/.test(r.request().url())) return r.fulfill({ status: 404, body: '' }); await new Promise(f => setTimeout(f, late || 300)); at = at || Date.now(); return r.fulfill(late ? { status: 200, contentType: 'text/plain', body: B } : { status: 503, body: '' }); });
        await pg.addInitScript(() => { const t = setInterval(() => { const m = document.querySelector('main'); if (m && document.readyState !== 'loading' && !m.classList.contains('ws-wait')) { window.__drawn = Date.now(); clearInterval(t); } }, 20); });
        await pg.goto(BASE + p, { waitUntil: 'load' });
        if (late) await until(pg, () => pg.evaluate(() => window.__drawn), 14000); else await pg.waitForTimeout(9000);
        const r = await pg.evaluate(() => ({ drawn: window.__drawn || 0, old: /Nov 15|15 Nov|days old/.test((document.getElementById('srcWhen') || document.getElementById('notes') || document.body).textContent),
          part: document.documentElement.classList.contains('ws-px-part'), px: [...document.querySelectorAll('[data-px], .pchip .coin, #srcInfo')].filter(e => e.getClientRects().length && (!/srcInfo/.test(e.id) || /Prices:/.test(e.textContent))).map(e => e.id || e.className) }));
        at && (late ? r.drawn >= at && !(p[0] === 'p' && r.old) : r.drawn >= at && r.part && !r.px.length && !(p[0] === 'p' && r.old)) && !pg.errs.filter(e => !/503|404/.test(e)).length
          ? ok('jumps', '/' + p, late ? 'prices 2 s late: nothing is drawn with the built-in old ones first' : 'no prices: the page shows what needs none, nothing with the built-in old ones')
          : fail('jumps', '/' + p, 'first prices: ' + JSON.stringify({ late, at, after: r.drawn - at, old: r.old, part: r.part, px: r.px, errs: pg.errs.slice(0, 2) }));
        await pg.context().close();
      })));
    }
    // Flips and deals: its prices come last (live: about 5 s on a phone) and change the answer, the deals and the craft cards near the top.
    // The lists stay out of view until those prices are in (or failed), so nothing jumps (6 Dec: 0.17 on a slow load)
    {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 839 }, isMobile: true, hasTouch: true }), pg = await ctx.newPage();
      await pg.route(/\/api\//, async r => { await new Promise(res => setTimeout(res, 3000)); await r.fulfill({ status: 404, body: '' }).catch(() => {}); });
      await pg.goto(BASE + 'vendor-flips/', { waitUntil: 'load' }); await pg.waitForTimeout(1500);
      const early = await pg.evaluate(() => !!document.querySelector('.ws-wait'));
      await pg.waitForFunction(() => !document.querySelector('.ws-wait'), null, { timeout: 12000 }).catch(() => {});
      const late = await pg.evaluate(() => ({ shown: !document.querySelector('.ws-wait'), cards: document.querySelectorAll('#craftGrid > *').length, ans: document.getElementById('answer').textContent.trim() }));
      early && late.shown && late.cards && late.ans ? ok('jumps', '/vendor-flips/', 'prices 3 s late: the lists wait for them, then show once (' + late.cards + ' craft cards)')
        : fail('jumps', '/vendor-flips/', 'prices 3 s late: ' + JSON.stringify({ hiddenAt1500ms: early, ...late }));
      await ctx.close();
    }
  }

  // ---- profspeed: Profession leveling's route math stays fast enough for a phone (site speed, 6 Dec: the page took 30 s to show a route on a
  // Pixel 7 because every plan built new key strings millions of times; the same plans now take a quarter of the time) ----
  console.log('profspeed: the route math for every profession, with patterns');
  {
    const p = 'profession-leveling/', html = fs.readFileSync(path.join(ROOT, p, 'index.html'), 'utf8');
    const eng = html.match(/^const ENGINE = \(function \(\) \{[\s\S]*?^\}\)\(\);$/m), dsrc = (html.match(/src="\/(data\/profession-leveling-DATA-[0-9a-f]+\.js)"/) || [])[1];
    if (!eng || !dsrc) fail('profspeed', '/' + p, 'could not find the route math or its data file in the page');
    else {
      const { ENGINE, DATA } = new Function(fs.readFileSync(path.join(ROOT, dsrc), 'utf8') + '\n' + eng[0] + '\nreturn { ENGINE, DATA };')();
      const price = id => ({ c: id * 7919 % 5000 + 100, src: 'ah' });   // made-up prices: the same work every run
      const per = []; let all = 0;
      for (const prof of Object.keys(DATA.profs)) {
        if (!DATA.profs[prof].recipes || !DATA.profs[prof].parts) continue;
        const opts = { price, sell: true, de: prof === 'tailoring', deFactor: 1, patterns: true, profit: false, perCraft: 0, ownedRods: new Set(), known: new Set(), banned: new Set(), deFull: new Set() };
        const t = Date.now(), pl = ENGINE.make(DATA, prof, opts).plan(1, 300), ms = Date.now() - t; all += ms; per.push(prof + ' ' + ms);
        if (!pl.res.steps.length || pl.res.total <= 0) fail('profspeed', '/' + p, prof + ': no route');
      }
      // 6 Dec on the build machine: 5.5 s before, 1.3 s after; 3.5 s leaves room for a slow runner and still catches the old cost
      all < 3500 ? ok('profspeed', '/' + p, `every profession's route with patterns in ${all} ms (${per.join(', ')})`)
        : fail('profspeed', '/' + p, `route math took ${all} ms, over 3.5 s (${per.join(', ')}): something made the planner slow again`);
      // (24 Dec) what a route makes for points and counts as free, it uses; and no plan gets cheaper by leaving out a pattern it buys
      const bad = [], cost = b => b.pl.res.total + b.pl.unlocks.reduce((c, u) => c + u.cost, 0);
      for (const seed of [3571, 611, 2887]) for (const prof of ['engineering', 'leatherworking', 'alchemy']) {
        const pr = id => { const c = id * seed % 5000 + 100; return { c, src: 'ah', cv: Object.assign([[c * 0.6, 20], [c, 300], [c * 1.5, Infinity]], { mid: c }) }; };
        const run = ban => ENGINE.best(DATA, prof, { price: pr, sell: true, de: false, deFactor: 1, patterns: true, profit: false, perCraft: 20, ownedRods: new Set(), known: new Set(), banned: new Set(ban), deFull: new Set() }, 1, 300);
        const b = run([]), made = {}, used = {}; let waste = 0;
        for (const st of b.pl.res.steps) if (!st.none) { if (st.free) made[st.x.bolt] = (made[st.x.bolt] || 0) + (st.x.r.cnt || 1) / st.p * (st.part || 1); st.x.r.r.forEach(([id, n]) => { used[id] = (used[id] || 0) + n / st.p; }); }
        for (const id in made) waste += Math.max(0, made[id] - (used[id] || 0) - 0.6) * b.m.unit(id).c;
        if (waste > cost(b) * 0.005) bad.push(`${prof}: ${(waste / 1e4).toFixed(2)}g of parts count as free, but no step uses them`);
        for (const u of b.pl.unlocks.filter(u => !u.rod && u.rec.src === 'recipe').sort((a, c) => c.cost - a.cost).slice(0, 4)) { const z = cost(run([u.rec.id])); if (z < cost(b) * 0.988) bad.push(`${prof}: ${((1 - z / cost(b)) * 100).toFixed(1)}% cheaper without ${u.rec.n}`); }
      }
      bad.length ? fail('profspeed', '/' + p, 'the plan misses a cheaper one: ' + bad.slice(0, 5).join('; ')) : ok('profspeed', '/' + p, 'nine plans use all they make, and none is cheaper with a pattern less');
    }
  }

  // ---- recipeskill: the skill a recipe needs is the one its own item asks for, on every page (22 Dec: Guardian Cloak said 125, its
  // pattern asks for 160, and Smelt Thorium said skill 1). The numbers: scripts/data/pattern_skill.csv, the game's item table.
  // Wrong ones: python3 scripts/recipe_skill.py puts them right everywhere; the rule is explained there ----
  console.log('recipeskill: a recipe needs the skill its item asks for, on every page');
  {
    const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')), dir = (d, re) => fs.readdirSync(path.join(ROOT, d)).filter(f => re.test(f)).map(f => d + '/' + f);
    const item = {}, of = {};
    fs.readFileSync(path.join(__dirname, 'data/pattern_skill.csv'), 'utf8').trim().split('\n').slice(1).forEach(l => { const f = l.split(','); item[f[0]] = [f[1], +f[3]]; if (!/^"?Deprecated| OLD"?$/.test(f[4])) (of[f[1]] = of[f[1]] || []).push(+f[3]); });
    const say = (name, where, n, bad) => n > 0 && !bad.length ? ok('recipeskill', where, `${name}: ${n} recipes, all right`) : fail('recipeskill', where, `${name}: ${bad.length} of ${n} wrong, such as ${bad.slice(0, 4).join('; ')}`);
    // recipe pages: from an item = the item's number; from a trainer or anywhere else, never "skill 1" for what a beginner can't make
    const page = {}; let bad = [], n = 0, one = [], smelt = 0;
    dir('recipe/data', /^r\d\d\.json$/).forEach(f => Object.assign(page, rd(f)));
    for (const [id, x] of Object.entries(page)) {
      const h = x.how || {}, it = h.it && item[h.it[0]];
      if (it && it[0] === id) { n++; if (it[1] !== x.l) bad.push(`${x.n} says ${x.l}, its item asks for ${it[1]}`); }
      if (x.p === 'mining') smelt++;
      if (x.l <= 1 && h.t !== 'start' && (x.p === 'mining' || (x.sk || [0])[0] > 60)) one.push(x.n);
    }
    const two = Object.entries(page).filter(([i, x]) => x.how && x.how.rq && x.how.rq !== x.l && !(of[i] || []).includes(x.l));
    say('one number on a page (its trainer line too)', '/recipe/', Object.keys(page).length, two.map(([, x]) => `${x.n}: skill ${x.l}, trainer from ${x.how.rq}`));
    say('learned from an item', '/recipe/', n > 1500 ? n : 0, bad); say('nothing hard at skill 1 (smelting too)', '/recipe/', smelt > 10 ? smelt : 0, one);
    // a number no source names is the skill the game's colours turn yellow at: every page says "about" with it (le), and only with those
    const guess = x => x.l > 1 && (x.sk || [])[0] === x.l && !of[x.id] && (x.how || {}).t !== 'start' && !(x.how || {}).rq && !((x.how || {}).need || []).some(k => k[0] === 's');
    const about = Object.values(page).filter(x => x.le), noted = new Set(about.map(x => +x.id));
    say('an estimated skill says so', '/recipe/', about.length, about.filter(x => !guess(x)).map(x => x.n + ' is no estimate').concat(Object.values(page).filter(x => x.p === 'mining' && guess(x) && !x.le).map(x => x.n + ' lacks it')));
    const le = [];
    // everything else says what the recipe page says
    const same = (name, where, rows) => { const b = rows.filter(r => page[r[0]] && page[r[0]].l !== r[2]).map(r => `${r[1]} says ${r[2]}, its page ${page[r[0]].l}`); say(name, where, rows.length, b); };
    same('the Recipes list', '/recipe/', Object.entries(rd('recipe/data/index.json').r).map(([i, v]) => (le.push([+i, v[0] + ' in the list', !!v[13]]), [i, v[0], v[2]])));
    const it = []; dir('item/data', /^i\d\d\.json$/).forEach(f => Object.values(rd(f)).forEach(x => [].concat((x.src || {}).c || [], (x.use || {}).r || [], (x.use || {}).t ? [x.use.t] : []).forEach(c => (le.push([c[0], c[1] + ' on ' + x.n, (c.length > 7 ? c[7] : c.length < 7 && c[5]) === 1]), it.push([c[0], x.n + ' (' + c[1] + ')', c[3]])))));
    same('item pages, "Made with" and "Used in"', '/item/', it);
    const js = (pg, re) => { const m = fs.readFileSync(path.join(ROOT, pg, 'index.html'), 'utf8').match(re), t = m ? fs.readFileSync(path.join(ROOT, m[1]), 'utf8') : '{}'; return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); };
    const L = js('profession-leveling', /src="\/(data\/profession-leveling-DATA-[0-9a-f]+\.js)"/), F = js('tailoring-finder', /src="\/(data\/tailoring-finder-BUILTIN-[0-9a-f]+\.js)"/), lev = [];
    for (const [p, q] of Object.entries(L.profs || {})) for (const r of q.recipes) {
      // (Goblin Rocket Boots and a few more: a trainer and an item both teach them. Here a pattern is a pattern)
      const pid = item[(r.how || {}).pid], k = r.src === 'recipe' && (pid && +pid[0] === r.id ? pid[1] : of[r.id] && Math.min(...of[r.id])); lev.push([r.id, `${r.n} (${p})`, r.l, k]); if (page[r.id]) le.push([r.id, r.n + ' on Profession leveling', !!r.le]);
    }
    say('Profession leveling', '/profession-leveling/', lev.length, lev.filter(r => r[3] ? r[3] !== r[2] : page[r[0]] && page[r[0]].l !== r[2]).map(r => `${r[1]} says ${r[2]}`));
    say('"about" on every page that shows an estimate', '/item/', le.length, le.filter(r => r[2] !== noted.has(r[0])).map(r => r[1]));
    same('Craft finder', '/tailoring-finder/', (F.recipes || []).filter(r => r.sp && r.l).map(r => [r.sp, r.n, r.l]));
    const bin = fs.readFileSync(path.join(ROOT, 'gear-upgrades/index.html'), 'utf8').match(/data\/gear-[0-9a-f]+\.bin/)[0], G = JSON.parse(require('zlib').gunzipSync(fs.readFileSync(path.join(ROOT, bin)))), gc = [], sk = {};
    G.items.forEach(x => x.src.forEach(c => { if (c.t === 'c') { gc.push([c.sp, x.n, c.sk]); (sk[x.i] = sk[x.i] || []).push(c.sk); } }));
    same('Gear upgrades', '/gear-upgrades/', gc);
    const tip = []; Object.entries(rd('data/items.json').i).forEach(([i, v]) => (Array.isArray(v[8]) ? v[8] : []).forEach(c => { if (c[0] === 'c' && sk[i]) tip.push([i, v[0], c[2]]); }));
    say('item tooltips', '/data/items.json', tip.length, tip.filter(r => !sk[r[0]].includes(r[2])).map(r => `${r[1]} says ${r[2]}`));
    const best = []; Object.entries(rd('item/data/g.json').i).forEach(([i, v]) => v[4].forEach(w => { if (w[0] === 'c' && sk[i]) best.push([i, w[5]]); }));
    say('Best gear by level', '/item/?v=best', best.length, best.filter(r => !sk[r[0]].includes(r[1])).map(r => `item ${r[0]} says ${r[1]}`));
    // where you learn it: Profession leveling and the Craft finder say what the recipe page says (22 Dec: "isn't known yet" for five
    // potions their pages called a trainer's). Wrong ones: python3 scripts/recipe_source.py
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'recipe_source.py'), '--check'], { encoding: 'utf8' });
      const few = String(g.stdout || g.stderr).trim().split('\n'), lost = Object.values(L.profs || {}).flatMap(q => q.recipes).filter(r => (r.how || {}).u && page[r.id] && (page[r.id].how || {}).t === 'trainer').map(r => r.n);
      g.status === 0 && !lost.length ? ok('recipeskill', '/profession-leveling/', 'where to learn: the same answer as the recipe page, Craft finder too') : fail('recipeskill', '/profession-leveling/', `where to learn: ${few[few.length - 1]}, such as ${few[0]}${lost.length ? '; no source: ' + lost.slice(0, 4).join(', ') : ''}`); }
    // sold on both sides: a seller of each is named (23 Dec: six patterns named Alliance vendors only, so the planner sent the Horde to the auction house)
    { const F1 = JSON.parse((fs.readFileSync(path.join(ROOT, 'profession-leveling/index.html'), 'utf8').match(/const VFAC = (\{[^}]*\})/) || [, '{}'])[1]), bad = []; let n = 0;
      Object.values(L.profs || {}).flatMap(q => q.recipes).forEach(r => { const v = ((page[r.id] || {}).how || {}).v, o = (r.how || {}).v; if (!v || !o) return; n++;
        const at = {}; v.forEach(x => { at[x[1]] = x[5]; });
        if (o.some(x => /^[AH]$/.test(at[x] || '') && F1[x] !== at[x]) || ['A', 'H'].some(s => v.some(x => x[5] === s) && o.every(x => (F1[x] || s) !== s))) bad.push(r.n + ': ' + o.join(', ')); });
      n > 50 && !bad.length ? ok('recipeskill', '/profession-leveling/', `patterns vendors sell: each of ${n} names a seller on every side that has one`) : fail('recipeskill', '/profession-leveling/', `${n} patterns, a side left out: ${bad.slice(0, 4).join(' | ')}`); }
    // what a vendor pays: Blizzard changes it (22 Dec: Flips said to buy Bottled Screams at 50s for a vendor's 2g 50s, which had become 50s). Old ones: python3 scripts/vendor_changes.py
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'vendor_changes.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n');
      g.status === 0 ? ok('recipeskill', '/vendor-flips/', 'what vendors pay: every page has the price since Blizzard\'s last change') : fail('recipeskill', '/vendor-flips/', `${few[few.length - 1]}, such as ${few[0]}`); }
    // what a vendor asks for ONE: 18 prices were 10% low (read with a reputation discount) and vials, sold by the 5, cost five times too much on recipe pages (22 Dec)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'vendor_buy.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n');
      g.status === 0 ? ok('recipeskill', '/recipe/', 'what vendors ask: the same price for one on every page, no discount in it, and item pages say when it is sold by the 5') : fail('recipeskill', '/recipe/', `${few[few.length - 1]}, such as ${few[0]}`); }
    // a dungeon boss's loot has one chance on the Dungeons page and the item pages (24 Dec: Mantle of Doan 47% there, 25% here)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'boss_chance.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n');
      g.status === 0 ? ok('recipeskill', '/item/', 'a boss drop has the Dungeons page\'s chance') : fail('recipeskill', '/item/', `${few[few.length - 1]}, such as ${few[0]}`); }
    // loot a boss rolls two or three times: the chance to see it in one kill counts every roll, on the item page and in Farm finder (24 Dec: Hammer of Bestial Fury 7% from Emeriss, really 14%)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'loot_rolls.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n');
      g.status === 0 ? ok('recipeskill', '/item/', 'a boss that rolls its loot more than once has every roll in its drop chance') : fail('recipeskill', '/item/', `${few[few.length - 1]}, such as ${few[0]}`); }
    // a drop with a condition says it (24 Dec: Minion's Scourgestone "47 monsters drop it, 50%" and nothing of the trinket you must wear; Winter Hats 100%, all year)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'drop_needs.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n'), p = await newPage(), said = [];
      for (const [u, sel, want] of [['item/12840', '.hd-need', 'Drops only while you wear the Argent Dawn Commission, the Seal of the Dawn or the Rune of the Dawn.'], ['item/16305', '.hd-need', 'Drops only after the quest The Ashenvale Hunt.'], ['quest/5402', '.hq-nd', 'Drops only while you wear the Argent Dawn Commission, the Seal of the Dawn or the Rune of the Dawn']]) {
        await p.goto(BASE + u, { waitUntil: 'load' }); const t = await p.locator(sel).first().textContent({ timeout: 8000 }).catch(() => ''); if (t.trim() !== want) said.push(u + ' says "' + t + '"');
        if (await p.locator(sel).first().evaluate(e => e.getBoundingClientRect().right > (e.closest('.hq-step, .hd-intro') || e.parentElement.parentElement).getBoundingClientRect().right + 1 || document.documentElement.scrollWidth > innerWidth).catch(() => true)) said.push(u + ': the line runs over the edge');
      }
      await p.close();
      g.status === 0 && !said.length ? ok('recipeskill', '/item/', 'a drop that asks for something says so: what to wear or carry, a quest first, a profession, a side, a holiday') : fail('recipeskill', '/item/', g.status ? `${few[few.length - 1]}, such as ${few[0]}` : said.join('; ')); }
    // a holiday's quest says so, with the dates of the game's own calendar (24 Dec: Great-father Winter's quests looked the same in July)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_when.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n'), p = await newPage(), said = [];
      await p.goto(BASE + 'quest/6962', { waitUntil: 'load' }); const wh = await p.locator('.hq-wh').textContent({ timeout: 8000 }).catch(() => '');
      if (!/^Feast of Winter Veil(now, until January 2|December 15 to January 2)$/.test(wh)) said.push('quest/6962 says "' + wh + '"');
      const D = await p.evaluate(() => [['wv', '2026-12-24'], ['wv', '2027-01-01'], ['wv', '2027-01-03'], ['wg', '2026-12-24'], ['wg', '2026-12-26'], ['df', '2026-12-24'], ['df', '2027-02-10'], ['dfE', '2027-02-10'], ['he', '2027-10-31'], ['cw', '2027-05-01']].map(x => window.wsWhen(x[0], +new Date(x[1] + 'T12:00')).when)).catch(e => [String(e)]);
      const W = ['now, until January 2', 'now, until January 2', 'December 15 to January 2', 'December 25 to January 2', 'now, until January 2', 'in Elwynn Forest, January 4 to 11', 'now in Mulgore, until February 15', 'in Elwynn Forest, March 8 to 15', 'now, until November 2', ''];
      W.forEach((w, i) => { if (D[i] !== w) said.push('"' + D[i] + '" instead of "' + w + '"'); });
      // the page works it out from the visitor's own clock: before, during and after, and at midnight on both ends of the world
      for (const [zone, at, want] of [['America/Chicago', '2026-12-14T12:00:00Z', 'December 15 to January 2'], ['Pacific/Auckland', '2026-12-31T11:30:00Z', 'now, until January 2'], ['America/Los_Angeles', '2027-01-01T08:30:00Z', 'now, until January 2'], ['Asia/Seoul', '2027-01-03T03:00:00Z', 'December 15 to January 2']]) {
        const cx = await browser.newContext({ timezoneId: zone, viewport: { width: 1280, height: 900 } }), g2 = await cx.newPage();
        await g2.addInitScript(t => { const D = Date, off = t - D.now(); window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } }; }, +new Date(at));
        await g2.goto(BASE + 'quest/6962', { waitUntil: 'load' }); const s = await g2.locator('.hq-wh span').textContent({ timeout: 8000 }).catch(() => '');
        if (s !== want) said.push(zone + ' ' + at + ' says "' + s + '" instead of "' + want + '"'); await cx.close();
      }
      await p.goto(BASE + 'item/21524', { waitUntil: 'load' }); const it = await p.locator('.hd-need').textContent({ timeout: 8000 }).catch(() => '');
      if (!/^Drops only during the Feast of Winter Veil: (now, until|December 15 to) January 2\.$/.test(it)) said.push('item/21524 says "' + it + '"');
      await p.close();
      g.status === 0 && !said.length ? ok('recipeskill', '/quest/', 'holiday quests and drops say when, by the game\'s own calendar') : fail('recipeskill', '/quest/', g.status ? `${few[few.length - 1]}, such as ${few[0]}` : said.join('; ')); }
    // a holiday's quests are found by its name: in the list, by a button, and in search (24 Dec: "winter veil" found two of 32)
    { const cx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await cx.newPage(), said = [], H = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/quest/data/index.json'), 'utf8')).hol, n = H.wv.length + H.wg.length;
      await p.goto(BASE + 'quest/?k=64&q=winter%20veil', { waitUntil: 'load' }); const c = await p.locator('.hq-cnt b').first().textContent({ timeout: 8000 }).catch(() => ''), m = await p.locator('.hq-hol').textContent({ timeout: 5000 }).catch(() => ''), rows = await p.locator('.hq-tbl em.hol').allTextContents(), day = new Date(), xmas = day.getMonth() === 11 && day.getDate() < 25 && day.getDate() > 15;
      if (+c !== n || !/^Winter Veil, (now until January 2|December 15 to January 2)$/.test(m) || rows.some(x => x !== 'from December 25') || xmas && !rows.length) said.push(`the list shows ${c} of ${n}, says "${m}", rows "${rows[0]}"`);
      await p.keyboard.press('Escape'); await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press('/'); await p.fill('.ws-search input', 'winter veil', { timeout: 5000 }).catch(() => said.push('no search')); await p.waitForTimeout(300);
      const a = await p.locator('.ws-sres a').first().getAttribute('href').catch(() => ''); if (!/^\/quest\/\?k=64&q=/.test(a || '')) said.push('search opens ' + a); await cx.close();
      said.length ? fail('recipeskill', '/quest/', 'holiday quests: ' + said.join('; ')) : ok('recipeskill', '/quest/', `the ${n} quests of Winter Veil are found by its name, in the list and in search`); }
    // sellers: the capitals first, one in each of your side's (24 Dec: Coarse Thread's 20 of 122 were picked by the alphabet)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'seller_order.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n');
      const cx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await cx.newPage(); await p.addInitScript(() => localStorage.setItem('wf-char', JSON.stringify({ cls: 'WARRIOR', spec: 'arms', race: 2, level: 40 })));
      await p.goto(BASE + 'item/2320', { waitUntil: 'load' }); await p.waitForSelector('.hd-vend .hd-rt', { timeout: 8000 }).catch(() => 0);
      const z = (await p.locator('.hd-vend .hd-rt').allTextContents()).slice(0, 3).join(', ');
      // the holiday goblins of Stormwind belong to no side, a Horde character can't shop there all the same; what is true of all of them stands once, in the head
      await p.goto(BASE + 'item/17407', { waitUntil: 'load' }); await p.waitForSelector('.hd-vend .hd-rt', { timeout: 8000 }).catch(() => 0);
      const g5 = (await p.locator('.hd-vend .hd-rt').allTextContents()).join(', '), hd = await p.locator('.hd-vend h3').textContent({ timeout: 5000 }).catch(() => ''); await cx.close();
      /^(Orgrimmar|Undercity|Thunder Bluff), (Orgrimmar|Undercity|Thunder Bluff), (Orgrimmar|Undercity|Thunder Bluff), (Stormwind City, Ironforge|Ironforge, Stormwind City)$/.test(g5) && /^Sold by vendors 5 · (until January 2|only for the Feast of Winter Veil)/.test(hd) ? ok('recipeskill', '/item/', 'sellers in the other side\'s cities stand last') : fail('recipeskill', '/item/', `Graccu's Homemade Meat Pie for an Orc: "${hd}", ${g5}`);
      g.status === 0 && z === 'Orgrimmar, Undercity, Thunder Bluff' ? ok('recipeskill', '/item/', 'sellers: your own capitals first') : fail('recipeskill', '/item/', g.status ? `${few[few.length - 1]}, such as ${few[0]}` : 'Coarse Thread, an Orc reads first: ' + z); }
    // a vendor who asks less than the auction house is named beside its price, never one who is away, has only a few or is the other side's; holiday sellers say when (24 Dec)
    { const pv = await newPage(); await pv.goto(BASE + 'item/2320', { waitUntil: 'load' }); await pv.waitForFunction(() => window.wsSellers, null, { timeout: 8000 }).catch(() => 0);
      const v = await pv.evaluate(() => { const T = r => ({ buy: 50, bs: 5, stk: 20, src: { v: [r] } }), r = (id, f, few) => [id, 'X', '1', 0, 'Orgrimmar', f, 1, few], c = wsSellers.cheaper, txt = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };
        const real = Date.now, at = (d, f) => { Date.now = () => +new Date(d); try { return f(); } finally { Date.now = real; } };
        return [c(T(r(1, 'AH', 0)), 12), c(T(r(1, 'AH', 0)), 11), c(T(r(1, 'AH', 0)), 9), c(T(r(1, 'AH', 2)), 12), at('2026-12-24T12:00', () => c(T(r(13418, 'AH', 0)), 12)), at('2027-03-01T12:00', () => c(T(r(13418, 'AH', 0)), 12)),
          at('2026-12-24T12:00', () => txt(wsSellers.place(r(13418, 'AH', 0)))), at('2027-03-01T12:00', () => txt(wsSellers.place(r(13418, 'AH', 0))))].join('|'); }).catch(e => e.message);
      await pv.close(); const want = '10|0|0|0|10|0|Orgrimmar · until January 2|Orgrimmar · only for the Feast of Winter Veil';
      v === want ? ok('recipeskill', '/item/', 'a cheaper vendor is named beside the auction price; holiday sellers say when') : fail('recipeskill', '/item/', `cheaper vendor and holiday sellers: ${v}, not ${want}`); }
    // your own route's level on quest and item pages and in the Quests list (24 Dec: "On the route at level 45" was the middle of 56 routes, the Orc Warlock's takes that quest at 60)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_route_own.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n'), said = [], D = JSON.parse(fs.readFileSync(path.join(ROOT, 'quest/data/route/Orc-Warlock.json'), 'utf8'));
      const cx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await cx.newPage(); await p.addInitScript(() => localStorage.setItem('wf-char', JSON.stringify({ cls: 'WARLOCK', spec: 'demonology', race: 2, level: 40 })));
      const line = async q => { await p.goto(BASE + 'quest/' + q, { waitUntil: 'load' }); return (await p.locator('.hq-you').innerText({ timeout: 8000 }).catch(() => '')).replace(/[\s\u00a0]+/g, ' '); };
      const m = v => Object.keys(D.m).find(q => v(D.m[q])), on = Object.keys(D.q).find(q => !D.q[q].pop), off = m(v => v > 1), long = m(v => v === -1), no = m(v => v === 0), two = m(v => v.pop && v[0] > 0 && v[3]), x = f => Object.keys(D.x).find(q => f(D.t[D.x[q]])), first = x(v => v.pop), prof = x(v => /professions$/.test(v)), F = D.t[D.x[first]];
      for (const [q, want] of [[on, 'On your route at level ' + D.q[on] + ' Open'], [off, 'Not on your route It would make the way to 60 about ' + D.m[off] + ' min longer'], [long, 'Not on your route'], [no, 'Not on your route It would not get you to 60 sooner'],
        [two, `Not on your route Together with ${D.m[two][1]} and the quests before it, it would make the way to 60 about ${D.m[two][0]} min longer`], [first, 'Not on your route ' + F[0] + F[1] + F[3]], [prof, 'Not on your route ' + D.t[D.x[prof]]]]) { const s = await line(q); if (!s.startsWith(want) || q === long && /60/.test(s)) said.push('quest/' + q + ': "' + s + '", not "' + want + '"'); }
      await p.goto(BASE + 'quest/?k=32', { waitUntil: 'load' }); const n = await p.locator('.hq-cnt b').first().textContent({ timeout: 8000 }).catch(() => ''), b = await p.locator('[data-k="32"]').textContent().catch(() => '');
      if (+n.replace(/,/g, '') !== Object.keys(D.q).length || b !== 'On your route') said.push('the list: "' + b + '" shows ' + n + ' of ' + Object.keys(D.q).length); await cx.close();
      g.status === 0 && !said.length ? ok('recipeskill', '/quest/', 'your own route: the level it takes a quest at, or why it leaves it out') : fail('recipeskill', '/quest/', g.status ? `${few[few.length - 1]}, such as ${few[0]}` : said.join('; ')); }
    // the round picture is that person's or monster's own (24 Dec: 195 on 103 quests showed another creature)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_faces.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n');
      g.status === 0 ? ok('recipeskill', '/quest/', 'people and monsters have their own picture') : fail('recipeskill', '/quest/', `${few[few.length - 1]}, such as ${few[0]}`); }
    // the same person or thing in both sides' lands: your side's place, both without a character, the fair's where the fair is (24 Dec: the Winter Veil presents sent the Horde to Ironforge)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_lands.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n'), said = [];
      for (const [q, who, day, want] of [[8744, 0, '2026-12-24', /Alliance: Ironforge 34, 66 ?Horde: Orgrimmar 52, 70.*Ironforge \(Alliance\) or Orgrimmar \(Horde\)/], [8744, 2, '2026-12-24', /^(?!.*Ironforge).*Orgrimmar 52, 70/], [8744, 1, '2026-12-24', /^(?!.*Orgrimmar).*Ironforge 34, 66/], [1718, 2, '2026-12-24', /^Sorek (?!.*Stormwind).*Orgrimmar 80, 32.*Also Torm Ragetotem in Thunder Bluff and Baltus Fowler in Undercity/], [1718, 1, '2026-12-24', /^Wu Shen .*Stormwind City 81, 60.*Also Kelv Sternhammer in Ironforge/], [84402, 0, '2026-12-24', /^Jennea Cannon or Oran Snakewrithe .*Alliance: Stormwind \d+, \d+ ?Horde: Undercity/], [8388, 2, '2026-12-24', /Orgrimmar 81, 31.*Also in Thunder Bluff and Undercity/], [7893, 2, '2027-01-02', /Elwynn Forest 41, 70/], [7893, 1, '2027-02-01', /Mulgore 39, 46/]]) {
        const cx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await cx.newPage();
        await p.addInitScript(([t, r]) => { if (r) localStorage.setItem('wf-char', JSON.stringify({ cls: 'WARRIOR', spec: 'arms', race: r, level: 60 })); const D = Date, off = t - D.now(); window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } }; }, [+new Date(day + 'T18:00:00Z'), who]);
        await p.goto(BASE + 'quest/' + q, { waitUntil: 'load' }); await p.waitForSelector('.hq-at', { timeout: 8000 }).catch(() => 0); await p.waitForTimeout(400);
        const s = await p.evaluate(() => { const e = document.querySelector('.hq-at'), c = e && (e.closest('.hq-step') || e.closest('div').parentElement.parentElement); return c ? c.innerText.replace(/[\s\u00a0]+/g, ' ') : ''; });
        if (!want.test(s)) said.push('quest/' + q + ' for ' + ['nobody', 'the Alliance', 'the Horde'][who] + ' on ' + day + ': "' + s.slice(0, 160) + '"'); await cx.close();
      }
      { const p = await browser.newPage(); await p.goto(BASE + 'quest/84402', { waitUntil: 'load' }); const a = await p.locator('.hq-ans').textContent({ timeout: 8000 }).catch(() => ''); if (a !== 'Your city and Western Plaguelands') said.push('quest/84402 for nobody is headed "' + a + '"'); await p.close(); }
      for (const [r, want] of [[2, 'Orgrimmar'], [1, 'Stormwind City']]) {   // (the list names your side's zone too)
        const cx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await cx.newPage(); await p.addInitScript(r => localStorage.setItem('wf-char', JSON.stringify({ cls: 'WARRIOR', spec: 'arms', race: r, level: 60 })), r);
        await p.goto(BASE + 'quest/?q=The%20Islander', { waitUntil: 'load' }); const z = await p.locator('td.zn').first().textContent({ timeout: 8000 }).catch(() => ''); if (z.trim() !== want) said.push('the list has The Islander in "' + z + '", not ' + want); await cx.close();
      }
      g.status === 0 && !said.length ? ok('recipeskill', '/quest/', 'somebody in both sides\' lands stands in yours, the fair\'s people where the fair is') : fail('recipeskill', '/quest/', g.status ? `${few[few.length - 1]}, such as ${few[0]}` : said.join('; ')); }
    // what a vendor asks for gear: the game's own rule, checked with prices players saw at vendors; Pix Xizzix takes no gold (24 Dec: "Costs 25g", he takes 100 Reals)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'vendor_ask.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n'), x = JSON.parse(fs.readFileSync(path.join(ROOT, 'item/data/i40.json'), 'utf8'))[272440] || {};
      g.status === 0 && !x.buy && (x.cu || [])[0] === 125 ? ok('recipeskill', '/item/', 'what vendors ask for gear follows the game\'s own rule, Pix Xizzix asks for Reals and the trade hubs for Merchant\'s Favor') : fail('recipeskill', '/item/', `${few[few.length - 1]}, such as ${few[0]}; Defender's Grip Stabilizer ${JSON.stringify([x.buy, x.cu])}`); }
    // a cooldown is the game's own on every page (23 Dec: the Alchemy route said to make Transmute: Iron to Gold 187 times; it works once an hour)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'recipe_cd.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n'), cds = Object.values(L.profs || {}).flatMap(q => q.recipes).filter(r => r.cd).length;
      g.status === 0 && cds > 10 ? ok('recipeskill', '/profession-leveling/', `cooldowns: the game's own on every page, and the planner leaves those ${cds} crafts out`) : fail('recipeskill', '/profession-leveling/', `cooldowns: ${few[few.length - 1]}, such as ${few[0]} (${cds} in the planner's data)`); }
    // items after a Blizzard update (numbers, what binds, what potions heal) and the things quests give or dungeons drop ("Item 219927" on 50 quests,
    // green drops in blue). Put right: python3 scripts/item_changes.py, python3 scripts/quest_items.py
    for (const [f, say] of [['item_changes.py', 'item pages have the newest game build\'s numbers'], ['quest_items.py', 'quests and Dungeons name their items as the item pages do']]) {
      const g = require('child_process').spawnSync('python3', [path.join(__dirname, f), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n');
      g.status === 0 ? ok('recipeskill', '/item/', say) : fail('recipeskill', '/item/', few.slice(-1)[0] + ': ' + few.slice(0, 3).join('; ').slice(0, 300)); }
    // what a craft needs is the game's own on every page (23 Dec: Blizzard made 217 recipes cheaper in December, every page still counted the old
    // materials: Flask of the Titans said 30 Gromsblood, it takes 20; Smelt Bronze makes 2 bars, not 1). Wrong ones: python3 scripts/recipe_mats.py
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'recipe_mats.py'), '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n');
      const T = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/recipe-mats.json'), 'utf8')), n = Object.keys(T.mats).length, flask = Object.fromEntries(T.mats[17635] || []);
      g.status === 0 && n > 2100 && flask[8846] === 20 && T.made[2659] === 2 ? ok('recipeskill', '/recipe/', `materials: the game's own numbers on every page, for ${n} recipes`) : fail('recipeskill', '/recipe/', `materials: ${few[few.length - 1]}, such as ${few[0]}`); }
    // and the route never crafts what you can't learn yet: a beginner who has the recipe is not told to make a skill 175 potion
    const eng = fs.readFileSync(path.join(ROOT, 'profession-leveling/index.html'), 'utf8').match(/^const ENGINE = \(function \(\) \{[\s\S]*?^\}\)\(\);$/m);
    if (!eng) fail('recipeskill', '/profession-leveling/', 'could not find the route math in the page');
    else {
      const E = new Function(eng[0] + '\nreturn ENGINE;')(), al = L.profs.alchemy, pot = al.recipes.filter(r => /^(Lesser |Greater |Superior )?Discolored Healing Potion$/.test(r.n));
      const res = E.make(L, 'alchemy', { price: id => ({ c: pot.some(r => r.r.some(a => a[0] === +id)) ? 1 : 5000, src: 'ah' }), sell: true, de: false, deFactor: 1, patterns: true, profit: false, perCraft: 0, ownedRods: new Set(), known: new Set(al.recipes.map(r => r.id)), banned: new Set(), deFull: new Set() }).plan(1, 300).res;
      const early = res.steps.filter(s => s.x && (pot.includes(s.x.r) ? s.x.r.s[0] : page[s.x.r.id].l) > s.s)   // (the game turns these yellow at the skill you learn them)
       .map(s => `${s.x.r.n} at ${s.s}`);
      res.steps.length > 50 && !early.length ? ok('recipeskill', '/profession-leveling/#alchemy', 'cheap potions, all recipes known: nothing is crafted before its skill') : fail('recipeskill', '/profession-leveling/#alchemy', `${res.steps.length} steps, crafted too early: ${early.slice(0, 4).join(', ')}`);
      // the trainer's fee counts (22 Dec: First Aid said 3g and left out 38g of lessons): the route's own list holds every lesson once, a
      // known recipe is free, and the route is never dearer than the one you get without looking at the fees
      const free = JSON.parse(JSON.stringify(L)); for (const p in free.profs) for (const r of free.profs[p].recipes || []) delete r.tp;
      const bad = []; let n = 0;
      for (const p in L.profs) { const P = L.profs[p]; if (!P.recipes || !P.parts) continue;
        const fee = new Map(P.recipes.filter(r => r.src === 'trainer').map(r => [r.id, r.tp || 0]));
        for (const seed of [1, 3]) { const go = (D, known) => E.make(D, p, { price: id => ({ c: (id * 7919 * seed + seed * 31) % 5000 + 20, src: 'ah' }), sell: true, de: false, deFactor: 1, patterns: true, profit: false, perCraft: 0, ownedRods: new Set(), known: new Set(known), banned: new Set(), deFull: new Set() }).plan(1, 300);
          const used = pl => [...new Set(pl.res.steps.filter(s => s.x).map(s => s.x.r.id))].filter(id => fee.get(id)), lessons = pl => pl.unlocks.filter(u => !u.rod && u.rec.src === 'trainer');
          const cost = pl => pl.res.total + pl.unlocks.filter(u => !lessons(pl).includes(u)).reduce((a, u) => a + u.cost, 0) + used(pl).reduce((a, id) => a + fee.get(id), 0);
          const a = go(L, []), b = go(free, []); n++;
          if (lessons(a).map(u => u.rec.id + ':' + u.cost).sort().join() !== used(a).map(id => id + ':' + fee.get(id)).sort().join()) bad.push(`${p}: ${lessons(a).length} lessons listed, ${used(a).length} used`);
          if (cost(a) > cost(b) + 1) bad.push(`${p}: ${Math.round(cost(a))}c with fees looked at, ${Math.round(cost(b))}c without`);
          if (lessons(go(L, P.recipes.map(r => r.id))).length) bad.push(`${p}: a known recipe is paid for`); } }
      n > 10 && !bad.length ? ok('recipeskill', '/profession-leveling/', `trainer fees: counted once in ${n} routes, never dearer than without them`) : fail('recipeskill', '/profession-leveling/', `trainer fees: ${bad.length} wrong, such as ${bad.slice(0, 3).join('; ')}`);
    }
  }

  // ---- profkeep: Profession leveling shows the route first and keeps it for the next visit (site speed, 6 Dec). A kept route must be
  // exactly what the planner works out (same steps, shopping list, money and cards), and "Cheapest to level" fills in after the route ----
  console.log('profkeep: the route kept between visits is the same route');
  {
    const p = 'profession-leveling/', pg = await newPage();
    const grab = () => pg.evaluate(() => ['steps', 'profs', 'tiles', 'shop', 'budget', 'syn'].map(id => { const e = document.getElementById(id); if (!e) return '-';
      const c = e.cloneNode(true); c.querySelectorAll('[data-skip]').forEach(x => { x.textContent = ''; }); return c.textContent.replace(/\s+/g, ' '); }));   // (the skip badges fill in later, on their own clock)
    const settle = () => until(pg, () => pg.evaluate(() => !!document.querySelector('#steps .step') && !document.querySelector('.prank[aria-busy]') && !!document.querySelector('.prank .pchip b:not(.pwait)')), 30000);
    for (const prof of ['tailoring', 'leatherworking']) {
      await pg.goto(BASE + 'about/'); await pg.evaluate(() => localStorage.removeItem('pl-kept'));   // a first visit: nothing kept yet
      await pg.goto(BASE + p + '#' + prof, { waitUntil: 'load' }); const s1 = await settle(); await pg.waitForTimeout(1500);
      const a = await grab(), k1 = await pg.evaluate(() => window.__plKept || 0);
      await pg.reload({ waitUntil: 'load' }); const s2 = await settle(); await pg.waitForTimeout(1500);
      const b = await grab(), k2 = await pg.evaluate(() => window.__plKept || 0);
      const names = ['steps', 'profs', 'tiles', 'shop', 'budget', 'syn'], diff = a.map((x, i) => x === b[i] ? null : names[i]).filter(Boolean);
      diff.forEach(n => { const i = names.indexOf(n); let j = 0; while (a[i][j] === b[i][j]) j++; console.log('    ' + n + ' first: …' + a[i].slice(Math.max(0, j - 60), j + 80) + '\n    ' + n + ' again: …' + b[i].slice(Math.max(0, j - 60), j + 80)); });
      s1 && s2 && k1 === 0 && k2 > 0 && !diff.length ? ok('profkeep', '/' + p + '#' + prof, `reload used ${k2} kept routes and shows the same page (route, cards, money, shopping list)`)
        : fail('profkeep', '/' + p + '#' + prof, `settled ${s1}/${s2}, kept routes used ${k1} then ${k2}, different: ${diff.join(', ') || 'none'}`);
    }
    pg.errs.length ? fail('profkeep', '/' + p, 'script errors: ' + pg.errs.join(' | ')) : ok('profkeep', '/' + p, 'no script errors');
  }

  // ---- ownfee: a price your own trainer showed you (saved by jj Recipes) wins over the listed one, and stays for the next visit (board 22 Dec) ----
  console.log('ownfee: the price at your own trainer counts');
  {
    const p = 'profession-leveling/', pg = await newPage(), f = path.join(TMP, 'fee', 'JunhotsRecipes.lua'); fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, '\nJunhotsRecipesDB = {\n["price"] = {\n[18629] = 700,\n[18630] = 900,\n[10841] = 500,\n},\n["hidden"] = {\n[3275] = 5,\n},\n}\n');
    const look = () => pg.evaluate(() => ({ steps: document.getElementById('steps').textContent.replace(/\s+/g, ' '), tile: (document.querySelector('#tiles .tile') || {}).textContent || 'not drawn', fees: JSON.parse(localStorage.getItem('prof-leveling-v1') || '{}').fees || {} }));
    const drawn = () => until(pg, () => pg.evaluate(() => !!document.querySelector('#steps .step')), 30000);
    await pg.goto(BASE + p + '#firstaid', { waitUntil: 'load' }); await drawn(); const a = await look();
    // jj Snapshot 1.23 saves them too; where both files have a recipe, jj Recipes wins
    const g = path.join(TMP, 'fee', 'GearSnapshot.lua'); fs.writeFileSync(g, '\nGearSnapshotDB = {\n["name"] = "Test",\n["trainPrice"] = {\n[18629] = 800,\n},\n}\n');
    await pg.setInputFiles('#bagFile', g); const snap = await until(pg, async () => /Learn it\s*8s/.test((await look()).steps), 10000);
    await pg.setInputFiles('#feeFile', f); await until(pg, async () => /Learn it\s*[79]s/.test((await look()).steps), 10000); const b = await look();
    await pg.reload({ waitUntil: 'load' }); await drawn(); const c = await look();
    const classic = x => /Classic/.test(x.tile) || /Classic price/.test(x.steps), has = x => /Runecloth Bandage.*?Learn it\s*[79]s/.test(x.steps) && !classic(x);
    snap && classic(a) && has(b) && has(c) && !('3275' in b.fees) ? ok('ownfee', '/' + p + '#firstaid', 'Classic price first; with your trainer at 7s and 9s that is what the Runecloth steps cost, after a reload too')
      : fail('ownfee', '/' + p + '#firstaid', JSON.stringify([snap, classic(a), has(b), has(c), b.fees, b.tile, (b.steps.match(/Learn it.{0,40}/g) || []).join(' | ')]));
    pg.errs.length ? fail('ownfee', '/' + p, 'script errors: ' + pg.errs.join(' | ')) : ok('ownfee', '/' + p, 'no script errors');
    await pg.context().close();
  }

  // ---- levelcost: what a profession costs to level is one number: Gear upgrades (crafting picks, the skill table, the plan) and
  // "Cheapest to level" say what Profession leveling's Real cost says (22 Dec: Gear upgrades had its own table from 26 Nov) ----
  console.log('levelcost: one leveling cost on every page');
  {
    const plain = x => /g/.test(x || '') ? x.replace(/ \d+c$/, '').replace(/ 0s$/, '') : x || '';   // Gear upgrades leaves the copper out from 1g up
    const pg = await newPage(), set = (id, v) => pg.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
    const real = () => pg.evaluate(() => { const t = [...document.querySelectorAll('#tiles .tile')].find(x => /^Real cost/.test(x.textContent.trim())); return t ? t.querySelector('.v').textContent.replace(/\s+/g, ' ').trim() : ''; });
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#toplist .trow').length > 3), 15000);
    await pg.evaluate(() => document.querySelector('[data-c="MAGE"]').click()); await set('level', 40); await set('sk-tailoring', 150);
    const asked = await until(pg, () => pg.evaluate(() => window.__lvAsked > 3), 40000);
    const g = await pg.evaluate(() => [...document.querySelectorAll('#ms tr[data-t]')].filter(r => +r.dataset.t).map(r => { const m = /([\dgsc, ]+?) of it to level/.exec(r.lastElementChild.querySelector('.small').textContent.replace(/\s+/g, ' ')); return [+r.dataset.t, m ? m[1].trim() : r.lastElementChild.textContent]; }));
    await pg.evaluate(() => { const r = [...document.querySelectorAll('#ms tr[data-t]')]; r[r.length - 1].click(); });
    const last = g[g.length - 1] || [0], plan = await until(pg, () => pg.evaluate(c => { const t = document.getElementById('tiles').textContent.replace(/\s+/g, ' '); return t.includes('costs ' + c); }, last[1]), 15000);
    const link = await pg.evaluate(() => (document.querySelector('.step.lvl a[href*="/profession-leveling/?go="]') || {}).search || '');
    const pick = g.filter((x, i) => i === 0 || i === (g.length >> 1) || i === g.length - 1), off = [];
    for (const [t, c] of pick) {
      await pg.goto(BASE + 'profession-leveling/?go=150-' + t + '#tailoring', { waitUntil: 'load' }); await until(pg, async () => !!(await real()), 30000);
      const r = await real(); if (plain(r) !== plain(c)) off.push(`${t}: ${c} on Gear upgrades, ${r} on Profession leveling`);
    }
    asked && plan && pick.length === 3 && link === '?go=150-' + last[0] && !off.length ? ok('levelcost', '/gear-upgrades/', 'Tailoring 150 to ' + pick.map(x => x.join(': ')).join(', ') + ', the same on Profession leveling')
      : fail('levelcost', '/gear-upgrades/', JSON.stringify({ asked, plan, link, g, off }));
    // bags full of cloth: the crafts earn more than they cost, and both pages say how much
    await pg.evaluate(() => { const o = JSON.parse(localStorage.getItem('prof-leveling-v1') || '{}'); o.have = { 4306: 9000, 4338: 9000, 4305: 900, 4339: 900, 14047: 900 }; o.useHave = true; localStorage.setItem('prof-leveling-v1', JSON.stringify(o)); });
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => window.__lvAsked > 3), 40000);
    const win = await pg.evaluate(() => { const r = [...document.querySelectorAll('#ms tr[data-t]')].pop(), m = /leveling earns about ([\dgsc, ]+?), about/.exec(r.lastElementChild.textContent.replace(/\s+/g, ' ')); r.click(); return [r.dataset.t, m ? m[1].trim() : r.lastElementChild.textContent, [...document.querySelectorAll('.step.lvl')].filter(e => /Counts are the expected crafts/.test(e.textContent)).length]; });
    await pg.goto(BASE + 'profession-leveling/?go=150-' + win[0] + '#tailoring', { waitUntil: 'load' }); await until(pg, async () => !!(await real()), 30000);
    const gain = await real();
    /^\+/.test(gain) && plain(gain.slice(1)) === plain(win[1]) && win[2] === 1 ? ok('levelcost', '/gear-upgrades/', 'with cloth in your bags the leveling earns ' + win[1] + ' on both pages') : fail('levelcost', '/gear-upgrades/', 'crafts that earn: ' + JSON.stringify([win, gain]));
    await pg.goto(BASE + 'profession-leveling/#alchemy', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('.prank .pchip[title]').length > 5), 60000); await pg.waitForTimeout(3000);
    const chips = await pg.evaluate(() => [...document.querySelectorAll('.prank .pchip[title]')].map(b => [b.dataset.p, (/: (.+?) after money back/.exec(b.title) || [])[1]])), bad = [];
    for (const [k, c] of chips.slice(0, 3)) {
      await pg.evaluate(p => document.querySelector('.prank [data-p="' + p + '"]').click(), k); await pg.waitForTimeout(1200); await until(pg, () => pg.evaluate(() => !document.querySelector('main').classList.contains('busy')), 20000);
      const r = await real(); if (plain(r) !== plain((c || '').replace('earns ', '+'))) bad.push(`${k}: ${c} in the list, ${r} on the page`);
    }
    chips.length > 5 && !bad.length ? ok('levelcost', '/profession-leveling/', 'Cheapest to level says the Real cost: ' + chips.slice(0, 3).map(x => x.join(' ')).join(', ')) : fail('levelcost', '/profession-leveling/', JSON.stringify({ chips, bad }));
    pg.errs.length ? fail('levelcost', '/gear-upgrades/', 'script errors: ' + pg.errs.join(' | ')) : ok('levelcost', '/gear-upgrades/', 'no script errors');
    await pg.context().close();
  }

  // ---- cheapstack: what an amount costs is what that many cost (23 Dec, board: 20 Runecloth at 1s 33c, with thousands standing at 4s 78c, took
  // Tailoring 1 to 300 from 234g to 86g and said "69% cheaper than a week ago, can wait"). 20 cheap pieces of a material save what those 20
  // save, on every page that counts an amount ----
  console.log('cheapstack: 20 cheap pieces of anything save no more than those 20');
  {
    const html = fs.readFileSync(path.join(ROOT, 'profession-leveling', 'index.html'), 'utf8'), D = new Function(fs.readFileSync(path.join(ROOT, /src="\/(data\/profession-leveling-DATA-[0-9a-f]+\.js)"/.exec(html)[1]), 'utf8') + '; return DATA;')();
    const now = Math.floor(Date.now() / 1000), day = Math.floor((now - 1577836800) / 86400), P = {};
    for (const id in D.items) if (D.items[id].a > 0) P[id] = Math.max(3, Math.round(D.items[id].a));
    const ids = Object.keys(P), cheap = id => Math.max(1, Math.round(P[id] * 0.28));
    // 5,000 of each at three prices close together (the cheapest 500 or so are known one by one), the same usual price for ten days
    const bz = low => '#' + now + ',113,' + ids.length + '\n' + ids.map(i => 'i,' + i + ',' + (low ? cheap(i) : P[i]) + ',5000,90,' + P[i]).join('\n') + '\n' + ids.map(i => 'l,' + i + ',' + (low ? cheap(i) + 'x20,' : '') + P[i] + 'x120,' + Math.ceil(P[i] * 1.02) + 'x500').join('\n') + '\n';
    const bh = low => '#' + now + ',113,' + ids.length + '\n' + ids.map(i => 'h,' + i + ',' + Array.from({ length: 10 }, (_, k) => k === 9 ? day + ':' + (low ? cheap(i) + ':' + cheap(i) : P[i] + ':' + P[i]) + ':5000:::' : (day - 9 + k) + ':' + P[i] + ':' + P[i] + ':5000:::').join(';')).join('\n') + '\n';
    const open = async low => { const pg = await newPage();
      await pg.route(/\/api\/bliz\?/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: bz(low) })); await pg.route(/\/api\/blizh\?/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: bh(low) })); return pg; };
    // the planner, one material after the other: every one of a route's own materials gets 20 cheap pieces
    const pg = await open(false); await pg.goto(BASE + 'about/', { waitUntil: 'load' });
    await pg.evaluate(u => { const f = document.createElement('iframe'); f.src = u; document.body.appendChild(f); }, BASE + 'profession-leveling/?costs');
    let F = null; await until(pg, async () => { F = pg.frames().find(f => /costs/.test(f.url())); return !!F && await F.evaluate(() => !!(window.plCost && window.wsBook && wsBook())).catch(() => false); }, 30000);
    for (const [prof, n] of [['tailoring', 9], ['alchemy', 40], ['engineering', 14]]) {
      const r = await F.evaluate(async ([prof, n]) => {
        const K = wsBook(), cost = async () => { K.asOf++; return plCost(prof, 1, 300); }, a = await cost(), used = new Set(a.segs.map(g => g[2])), out = [];
        const mats = [...new Set(DATA.profs[prof].recipes.filter(x => used.has(x.id)).flatMap(x => x.r.map(y => String(y[0]))))].filter(i => K.items[i] && !(DATA.items[i].v <= K.items[i][0])).slice(0, n);
        for (const id of mats) { const it = K.items[id], l = K.ladder[id], c = Math.max(1, Math.round(it[0] * 0.28));
          K.items[id] = [c, it[1] + 20]; K.ladder[id] = [[c, 20]].concat(l); const b = await cost(); K.items[id] = it; K.ladder[id] = l;
          out.push([DATA.items[id].n, Math.round(a.cost - b.cost), 20 * (l[l.length - 1][0] - c)]); }
        return { cost: Math.round(a.cost), out }; }, [prof, n]);
      const bad = r.out.filter(x => x[1] > x[2] + r.cost / 1000 || x[1] < -r.cost / 500), some = r.out.filter(x => x[1] > 0).length;
      r.out.length > 3 && some && !bad.length ? ok('cheapstack', '/profession-leveling/', `${prof} 1 to 300: 20 cheap pieces of each of its ${r.out.length} materials save at most those 20 (${r.out.slice(0, 2).map(x => x[0] + ' ' + x[1] + 'c of ' + x[2] + 'c').join(', ')})`)
        : fail('cheapstack', '/profession-leveling/', JSON.stringify({ prof, cost: r.cost, n: r.out.length, some, bad: bad.slice(0, 6) }));
    }
    pg.errs.length ? fail('cheapstack', '/profession-leveling/', 'script errors: ' + pg.errs.join(' | ')) : 0; await pg.context().close();
    // 20 cheap pieces of everything at once: no fall of the price on any page, and Craft finder's batch buys the rest at the real price
    const see = {};
    for (const low of [false, true]) {
      const p2 = await open(low), o = see[low] = {};
      await p2.goto(BASE + 'profession-leveling/#tailoring', { waitUntil: 'load' }); await until(p2, () => p2.evaluate(() => !!document.querySelector('#tiles .ctr')), 30000);
      Object.assign(o, await p2.evaluate(() => ({ trend: document.querySelector('#tiles .ctr').textContent.replace(/\s+/g, ' '), tags: Object.fromEntries([...document.querySelectorAll('#shop tr')].filter(x => x.querySelector('.mkt')).map(x => [x.querySelector('.matl').textContent, x.querySelector('.mkt').textContent])) })));
      await p2.goto(BASE + 'tailoring-finder/', { waitUntil: 'load' }); await until(p2, () => p2.evaluate(() => document.querySelectorAll('#rows tr.rec').length > 3), 30000);
      o.batch = await p2.evaluate(async () => { const el = document.querySelector('#rows tr.rec[data-id="14046"]') || document.querySelector('#rows tr.rec'); const id = el.dataset.id; el.click(); await new Promise(r => setTimeout(r, 400));
        const q = document.querySelector('[data-plan="' + id + '"] [data-qty]'); q.value = 100; q.dispatchEvent(new Event('input')); const t = document.querySelector('[data-plan="' + id + '"] .planout .sum b').textContent, n = u => +((new RegExp('([\\d,]+)\\s*' + u).exec(t) || [])[1] || '0').replace(/,/g, '');
        return { id, spend: n('g') * 10000 + n('s') * 100 + n('c'), kinds: document.querySelectorAll('[data-plan="' + id + '"] .buy .src').length }; });
      await p2.goto(BASE + 'mat-timing/', { waitUntil: 'load' }); await until(p2, () => p2.evaluate(() => !!(window.WSTREND && window.wsHist && window.wsRaw)), 20000);
      o.vs = await p2.evaluate(async () => { const [raw, h] = await Promise.all([wsRaw(), wsHist()]); return { mat: Math.round(WSTREND.of(raw, h, 14047, 0, true).vs), one: Math.round(WSTREND.of(raw, h, 14047).vs), shown: [...document.querySelectorAll('.wst-ch')].filter(x => /[−+]([5-9]|\d\d)/.test(x.textContent)).length }; });
      // the item page and the Auction house (24 Dec: 30 of 5,954 Sungrass at 1s stood there as "91% cheaper than usual")
      await p2.goto(BASE + 'item/14047', { waitUntil: 'load' }); await until(p2, () => p2.evaluate(() => !!document.querySelector('.hd-big')), 20000); await p2.waitForTimeout(400);
      o.item = await p2.evaluate(() => { const b = document.querySelector('.hd-big'); return b ? b.closest('section, div:not(.hd-big)').textContent.replace(/\s+/g, ' ') : ''; });
      await p2.goto(BASE + 'auction-house/?q=Runecloth&i=14047', { waitUntil: 'load' }); await until(p2, () => p2.evaluate(() => !!document.querySelector('.ah-t tr[data-id="14047"] .ah-vs')), 20000);
      o.ah = await p2.evaluate(() => document.querySelector('.ah-t tr[data-id="14047"] .ah-vs').textContent + ' | ' + (document.querySelector('.ah-st') || {}).textContent);
      o.price = await p2.evaluate(() => document.querySelector('.ah-t tr[data-id="14047"] .w-p').textContent);
      // (board, 24 Dec: the price you see is the one the % is counted from)
      o.sums = await p2.evaluate(async () => { const [R, H, x] = await Promise.all([wsRaw(), wsHist(), fetch('/item/data/index.json').then(r => r.json())]), bad = [];
        for (const id in R.items) { const r = x.i[id]; if (!r) continue; const at = WSTREND.price(R, id, r[5]), t = WSTREND.of(R, H, id, 0, false, at); if (t.vs !== null && Math.abs((at - t.u7) / t.u7 * 100 - t.vs) > .01 || t.pts[t.pts.length - 1] !== at) bad.push(id); } return bad.slice(0, 5); });
      // the Gathering map (24 Dec: its list said Sungrass 1s, and a zone's worth counted every spot at that)
      await p2.goto(BASE + 'gathering-map/', { waitUntil: 'load' }); await until(p2, () => p2.evaluate(() => [...document.querySelectorAll('.gm-list .gm-pr')].some(x => x.textContent.trim())), 20000);
      o.gather = await p2.evaluate(() => [[...document.querySelectorAll('.gm-list .gm-pr')].map(x => x.textContent.trim()).filter(Boolean), [...document.querySelectorAll('.gm-zg')].map(x => x.textContent)]);
      // (designer, 24 Dec) "Spots" and "Worth" stand over their numbers in every column of zones; all herbs go by worth, one herb by spots, a click sorts
      if (low) o.zones = await p2.evaluate(() => { const see = () => { const Z = [...document.querySelectorAll('.gm-zb')], n = s => Z.map(z => { const t = z.querySelector(s).textContent; return s === '.gm-zc' ? +t.replace(/\D/g, '') : t; }), H = [...document.querySelectorAll('.gm-bh > div')].filter(d => d.getBoundingClientRect().height > 5), x = e => Math.round(e.getBoundingClientRect().right);
            return { spots: n('.gm-zc'), worth: n('.gm-zg'), bars: Z.map(z => parseFloat(z.querySelector('.gm-bar i').style.width)), tips: Z.map(z => z.title), by: document.querySelector('.gm-bh .gm-by').textContent, off: H.filter((h, i) => ['.gm-zc', '.gm-zg'].some((s, k) => Math.abs(x(h.querySelectorAll('button')[k]) - x(Z[i].querySelector(s))) > 1)).length, cols: H.length }; };
          const a = see(); document.querySelector('.gm-bh [data-by="n"]').click(); const b = see(); return [a, b]; });
      p2.errs.length && fail('cheapstack', '/', 'script errors: ' + p2.errs.join(' | ')); await p2.context().close();
    }
    const a = see[false], b = see[true], drop = 1 - b.batch.spend / a.batch.spend;
    /same price/.test(b.trend) && Object.keys(a.tags).length > 2 && Object.keys(a.tags).every(k => !(k in b.tags) || a.tags[k] === b.tags[k]) ? ok('cheapstack', '/profession-leveling/', 'the price trend compares usual with usual: "' + b.trend.trim() + '", and Buy now / Wait stay') : fail('cheapstack', '/profession-leveling/', JSON.stringify([a.trend, b.trend, a.tags, b.tags]));
    a.batch.spend > 0 && a.batch.id === b.batch.id && drop > 0 && drop < 0.12 ? ok('cheapstack', '/tailoring-finder/', `a batch of 100 costs ${(drop * 100).toFixed(1)}% less with 20 cheap pieces of each material, not 72%`) : fail('cheapstack', '/tailoring-finder/', JSON.stringify([a.batch, b.batch, drop]));
    /each, 20 at \d/.test(b.item) && !/cheaper than usual/.test(b.item) && !/ at /.test(a.item) && a.price && a.price === b.price && /^usual \| .* 20 at /.test(b.ah) && !/ at /.test(a.ah) && !b.sums.length ? ok('cheapstack', '/item/', 'item page and Auction house: 20 cheap pieces are named as 20, price and "usual" stay, and price against usual gives the % shown') : fail('cheapstack', '/item/', JSON.stringify([a.item, b.item, a.ah, b.ah, a.price, b.price, b.sums]).slice(0, 700));
    a.gather[0].length > 5 && a.gather[1].length > 3 && JSON.stringify(a.gather) === JSON.stringify(b.gather) ? ok('cheapstack', '/gathering-map/', '20 cheap pieces change no price in the list (' + a.gather[0].length + ') and no zone (' + a.gather[1].length + ')') : fail('cheapstack', '/gathering-map/', JSON.stringify([a.gather, b.gather]).slice(0, 600));
    { const [w, s] = b.zones, down = l => l.every((v, i) => !i || v <= l[i - 1]); w.by === 'Worth' && s.by === 'Spots' && down(w.bars) && down(s.bars) && down(s.spots) && w.bars[0] === 100 && !w.off && !s.off && w.cols > 0 && w.tips.every(t => /^About [\d,]+ of [\d,]+ spots (is|are) up at a time/.test(t)) ? ok('cheapstack', '/gathering-map/', 'best zones by worth, a click on Spots sorts by spots, both heads over their numbers in ' + w.cols + ' column(s)') : fail('cheapstack', '/gathering-map/', JSON.stringify(b.zones).slice(0, 700)); }
    Math.abs(b.vs.mat) <= 3 && b.vs.one < -60 && !b.vs.shown ? ok('cheapstack', '/mat-timing/', 'vs usual goes by where the price stands (' + b.vs.mat + '%), not by the cheapest listing (' + b.vs.one + '%)') : fail('cheapstack', '/mat-timing/', JSON.stringify([a.vs, b.vs]));
  }

  // ---- profinfo: Profession leveling's ranks, training cost, your trainer on a map, level warnings, pairs with (5 Dec, wowf.io idea 6) ----
  console.log('profinfo: ranks, training cost, trainer map, level warning, pairs with');
  {
    const p = 'profession-leveling/', pg = await newPage();
    await pg.addInitScript(() => localStorage.setItem('wf-char', JSON.stringify({ race: 2, level: 18 })));   // a level 18 Orc (synthetic)
    await pg.goto(BASE + p + '#tailoring', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rkBar .rks li').length === 4), 8000);
    const set100 = () => pg.evaluate(() => { const i = document.getElementById('skill'); if (+i.value === 100) return; i.value = 100; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
    const st = () => pg.evaluate(() => { const b = document.getElementById('rkBar') || {}, tr = [...document.querySelectorAll('#steps .step.train')].find(a => /Train Expert/.test(a.textContent));
      return { segs: (b.querySelectorAll ? b.querySelectorAll('.rks li') : []).length, on: ((b.querySelector && b.querySelector('.rks li.on b')) || {}).textContent, done: b.querySelectorAll ? b.querySelectorAll('.rks li.done').length : 0,
        next: ((b.querySelector && b.querySelector('.rkn')) || {}).textContent || '', pairs: b.querySelectorAll ? [...b.querySelectorAll('.rkp')].map(x => x.dataset.p + ':' + x.title) : [],
        best: b.querySelectorAll ? [...b.querySelectorAll('.rkc')].map(x => x.alt) : [], step: tr ? tr.querySelector('.shead').textContent : '',
        map: tr ? !!tr.querySelector('.tmap .ws-npc-map svg image') && !!tr.querySelector('.tmap .ws-npc-map > i') : false, cap: tr && tr.querySelector('.tmcap') ? tr.querySelector('.tmcap').textContent : '' }; });
    // (the page can still be starting up and put its own skill back: set 100 again until the strip follows)
    await until(pg, async () => { await set100(); const x = await st(); return x.map && x.on === 'Journeyman'; }, 10000); let s = await st();
    s.segs === 4 && s.on === 'Journeyman' && s.done === 1 ? ok('profinfo', '/' + p, 'skill 100: Journeyman lit, Apprentice done') : fail('profinfo', '/' + p, `rank strip: ${JSON.stringify(s).slice(0, 300)}`);
    /Next: Expert at skill 125/.test(s.next) && /Costs 50\s*s/.test(s.next) && !/Classic/.test(s.next) && /You need level 20/.test(s.next) && /Josef Gregorian, Undercity/.test(s.next)
      ? ok('profinfo', '/' + p, 'next rank: Expert at 125, Forever cost 50s (What\'s Training data), "You need level 20" for a level 18, the Horde trainer') : fail('profinfo', '/' + p, 'next rank line: ' + s.next.slice(0, 200));
    /You need level 20/.test(s.step) && /Costs 50\s*s/.test(s.step) && !/Classic price/.test(s.step) && s.map && /Josef Gregorian · Undercity/.test(s.cap)
      ? ok('profinfo', '/' + p, 'the Train Expert step: cost, level warning, and Josef Gregorian on the Undercity map') : fail('profinfo', '/' + p, `train step: "${s.step}" map ${s.map} "${s.cap}"`);
    s.pairs.length === 1 && /^enchanting:.*disenchant/i.test(s.pairs[0]) && s.best.join() === 'Mage,Priest,Warlock'
      ? ok('profinfo', '/' + p, 'pairs with Enchanting and best for Mage, Priest, Warlock, with reasons on hover') : fail('profinfo', '/' + p, `pairs ${s.pairs} best ${s.best}`);
    await pg.click('#steps .tmap .ws-npc-map'); await until(pg, () => pg.evaluate(() => !!document.querySelector('.tmbig .ws-npc-map svg image')));
    const big = await pg.evaluate(() => { const m = document.querySelector('.tmbig .ws-npc-map'); return m ? Math.round(m.getBoundingClientRect().width) : 0; });
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
    const gone = await pg.evaluate(() => !document.querySelector('.tmbig'));
    big > 500 && gone ? ok('profinfo', '/' + p, `clicking the trainer map opens it ${big}px wide, Esc closes it`) : fail('profinfo', '/' + p, `big map ${big}px, closed ${gone}`);
    const rings = await pg.evaluate(() => [...document.querySelectorAll('#rkBar .rkc')].map(x => x.style.getPropertyValue('--cc')));
    rings.length && rings.every(Boolean) ? ok('profinfo', '/' + p, 'class icons carry their class colour ring') : fail('profinfo', '/' + p, 'class rings: ' + rings);
    const costTip = await pg.evaluate(() => [...document.querySelectorAll('#rkBar .pill, #steps .step.train .pill')].filter(x => /Costs/.test(x.textContent)).every(x => /Classic/.test(x.title) ? /Classic price/.test(x.textContent) : /on Forever/.test(x.title) && !/Classic/.test(x.textContent)));
    costTip ? ok('profinfo', '/' + p, 'every training cost says where it comes from on hover (Forever, or Classic with a tag)') : fail('profinfo', '/' + p, 'a training cost without its source note');
    await pg.click('#rkBar .rkp[data-p="enchanting"]');
    await until(pg, () => pg.evaluate(() => /Tailoring/.test((document.querySelector('#rkBar .rkp') || {}).title || '')));
    const ench = await pg.evaluate(() => ((document.querySelector('#rkBar .rkp') || {}).title || ''));
    /^Tailoring/.test(ench) ? ok('profinfo', '/' + p, 'clicking Enchanting opens it (it pairs back with Tailoring)') : fail('profinfo', '/' + p, 'pairs click: ' + ench);
    // your game file: Tailoring trained to Artisan (cap 300) lights Artisan, whatever the skill box says
    await pg.click('.prof[data-p="tailoring"], .pchip[data-p="tailoring"]').catch(() => pg.evaluate(() => { location.hash = '#tailoring'; }));
    await pg.setInputFiles('#knownFile', GEAR);
    await until(pg, () => pg.evaluate(() => ((document.querySelector('#rkBar .rks li.on b') || {}).textContent) === 'Artisan'), 8000);
    s = await st();
    s.on === 'Artisan' && s.done === 3 && /top rank/.test(s.next) ? ok('profinfo', '/' + p, 'your game file (Tailoring cap 300) lights Artisan') : fail('profinfo', '/' + p, `game file: on ${s.on}, done ${s.done}, "${s.next.slice(0, 120)}"`);
    pg.errs.length ? fail('profinfo', '/' + p, pg.errs.join(' | ')) : ok('profinfo', '/' + p, 'no script errors');
    await pg.context().close();
  }

  // ---- who: Who plays (5 Dec, wowf.io idea #18): the census by faction, class, race and level; your file finds you ----
  console.log('who: Who plays');
  {
    const pg = await newPage();
    const st = () => pg.evaluate(() => ({ h1: (document.querySelector('.ws-ph h1') || {}).textContent, sub: (document.querySelector('.ws-pl') || {}).textContent || '',
      cls: document.querySelectorAll('.wh-two .wh-sec:first-child .wh-row').length, races: [...document.querySelectorAll('.wh-two .wh-sec:last-child .wh-nm')].map(e => e.firstChild.textContent),
      bars: document.querySelectorAll('.wh-chart g[data-l]').length, grid: document.querySelectorAll('.wh-grid tr').length, you: (document.querySelector('.wh-you') || {}).textContent || '',
      me: [...document.querySelectorAll('.wh-row.me .wh-nm')].map(e => e.firstChild.textContent), cell: !!document.querySelector('.wh-grid td.me'),
      ro: (document.querySelector('.wh-ro') || {}).textContent || '' }));
    const total = x => +((x.sub.match(/^([\d,]+)/) || [0, '0'])[1].replace(/,/g, ''));
    await pg.goto(BASE + 'census/', { waitUntil: 'load' }); await until(pg, async () => (await st()).bars > 0, 10000);
    let s = await st(); const all = total(s);
    s.h1 === 'Who plays WoW Forever' && all > 100000 && s.cls === 9 && s.races.length >= 8 && s.bars === 51 && s.grid >= 9
      ? ok('who', '/census/', `${all.toLocaleString('en-US')} characters, 9 classes, ${s.races.length} races, levels 10-60`) : fail('who', '/census/', JSON.stringify(s).slice(0, 300));
    const g = await pg.$('.wh-chart g[data-l="25"]'), bb = g && await g.boundingBox();
    if (bb) { await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height - 4); await pg.waitForTimeout(150); }
    s = await st();
    /^Level 25: [\d,]+ characters/.test(s.ro) ? ok('who', '/census/', 'pointing at a bar tells its level') : fail('who', '/census/', 'hover: ' + s.ro);
    await pg.click('[data-f="horde"]'); await pg.click('[data-r="pvp"]'); await pg.waitForTimeout(150); s = await st();
    s.races.every(r => /^(Orc|Undead|Tauren|Troll|Skyborne)$/.test(r)) && total(s) < all && /f=horde/.test(pg.url()) && /r=pvp/.test(pg.url())
      ? ok('who', '/census/?f=horde&r=pvp', `Horde on PvP: ${total(s).toLocaleString('en-US')}, races ${s.races.join(', ')}`) : fail('who', '/census/?f=horde&r=pvp', JSON.stringify(s).slice(0, 300) + ' ' + pg.url());
    // your file (a level 15 Orc Warlock): marked in the classes, races and the grid
    await pg.goto(BASE + 'census/', { waitUntil: 'load' }); await until(pg, async () => (await st()).bars > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), DUNQ);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => /Level 15/.test((await st()).you), 6000); s = await st();
    /Level 15/.test(s.you) && /Orc Warlocks/.test(s.you) && s.me.includes('Warlock') && s.me.includes('Orc') && s.cell
      ? ok('who', '/census/', 'game file: ' + s.you.trim()) : fail('who', '/census/', `game file: "${s.you}", marked ${s.me}, cell ${s.cell}`);
    pg.errs.length ? fail('who', '/census/', pg.errs.join(' | ')) : ok('who', '/census/', 'no script errors');
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(200);
    const w = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.wh-gw')].some(e => e.scrollWidth > e.clientWidth + 1));
    !w ? ok('who', '/census/ (phone)', 'fits a 390px phone, the race and class grid too') : fail('who', '/census/ (phone)', 'wider than the phone');
    await pg.context().close();
  }

  // ---- ah: Auction house (5 Dec, wowf.io idea #7): everything listed, in the game's categories, usual price, 14 day chart ----
  console.log('ah: Auction house');
  {
    const asOf = Math.floor(Date.now() / 1000) - 600, today = Math.floor((asOf - 1577836800) / 86400);
    // test prices: [id, cheapest now, units, listings, usual of each past day]
    const IT = [[2589, 30, 900, 40, 30], [2592, 140, 500, 30, 120], [2447, 125, 9444, 183, 163], [765, 69, 8881, 150, 63], [2318, 55, 300, 20, 56],
      [4310, 9500, 3, 3, 12000], [15248, 48000, 1, 1, 50000]];
    const bliz = h => `#${asOf},${h},${IT.length}\n` + IT.map(x => `i,${x[0]},${x[1]},${x[2]},${x[3]}`).join('\n') + '\n' +
      IT.map(x => `l,${x[0]},${x[1]}x${Math.ceil(x[2] / 3)},${x[1] + 2}x${Math.floor(x[2] / 3)},${x[1] + 5}x${x[2] - Math.ceil(x[2] / 3) - Math.floor(x[2] / 3)}`).join('\n') + '\n';
    const blizh = h => `#${asOf},${h}\n` + IT.map(x => 'h,' + x[0] + ',' + Array.from({ length: 10 }, (_, k) => {
      const d = today - 9 + k; return d === today ? `${d}:${x[1]}:${x[1]}:${x[2]}:::12.5` : `${d}:${Math.round(x[4] * .9)}:${x[4]}:${x[2] + k}::`; }).join(';')).join('\n') + '\n';
    const pg = await newPage();
    await pg.route(/\/api\/blizh\?/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: blizh(new URL(r.request().url()).searchParams.get('h').split('-')[1]) }));
    await pg.route(/\/api\/bliz\?/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: bliz(new URL(r.request().url()).searchParams.get('h').split('-')[1]) }));
    const st = () => pg.evaluate(() => ({ lead: (document.querySelector('.ah-lead') || {}).textContent || '', h1: (document.querySelector('.ws-ph h1') || {}).textContent,
      ids: [...document.querySelectorAll('.ah-t tbody tr[data-id]')].map(t => t.dataset.id), skel: !!document.querySelector('.ah-t .ah-skel'),
      vs: Object.fromEntries([...document.querySelectorAll('.ah-t tbody tr[data-id]')].map(t => [t.dataset.id, (t.querySelector('.ah-vs') || {}).textContent || ''])),
      price: [...document.querySelectorAll('.ah-t tbody tr[data-id] .w-p')].map(e => e.textContent), cats: [...document.querySelectorAll('.ah-cat span:last-of-type')].map(e => e.textContent),
      pan: (document.querySelector('.ah-pan .ah-tt b') || {}).textContent || '', chart: document.querySelectorAll('.ah-pan .ah-ch rect').length, lad: document.querySelectorAll('.ah-pan .ah-lad tbody tr').length,
      ro: (document.querySelector('.ah-pan .ah-ro') || {}).textContent || '', ptx: (document.querySelector('.ah-pan') || {}).textContent || '', go: (document.querySelector('.ah-pan .ah-go') || {}).getAttribute?.('href') || '' }));
    await pg.goto(BASE + 'auction-house/', { waitUntil: 'load' }); await until(pg, async () => { const x = await st(); return x.ids.length > 0 && !x.skel; }, 10000);
    let s = await st();
    s.h1 === 'Auction house' && s.ids.length === IT.length && /^7 items on the Horde auction house \(PvP\)/.test(s.lead) && s.vs['2447'] === '−23%' && s.vs['2589'] === 'usual'
      ? ok('ah', '/auction-house/', `${s.ids.length} items, Peacebloom ${s.vs['2447']} vs usual, most traded first: ${s.ids.slice(0, 3).join(', ')}`) : fail('ah', '/auction-house/', JSON.stringify(s).slice(0, 400));
    s.ids[0] === '2447' && s.ids[1] === '765' ? ok('ah', '/auction-house/', 'most listings first') : fail('ah', '/auction-house/', 'order ' + s.ids.join(','));
    // categories: Trade goods, then Herbs
    await pg.click('.ah-cat[data-c="t"]'); await pg.click('.ah-sub[data-c="herb"]'); await pg.waitForTimeout(150); s = await st();
    s.ids.join(',') === '2447,765' && /c=herb/.test(pg.url()) ? ok('ah', '/auction-house/?c=herb', 'Trade goods > Herbs shows only the herbs') : fail('ah', '/auction-house/?c=herb', s.ids.join(',') + ' ' + pg.url());
    await pg.click('.ah-cat[data-c=""]'); await pg.click('th button[data-s="price"]'); await pg.waitForTimeout(150); s = await st();
    const want = IT.map(x => x).sort((a, b) => a[1] - b[1]).map(x => String(x[0])).join(',');
    s.ids.join(',') === want && /s=price/.test(pg.url()) ? ok('ah', '/auction-house/?s=price', 'sorts by price, cheapest first') : fail('ah', '/auction-house/?s=price', s.ids.join(',') + ' want ' + want);
    await pg.fill('.ah-search input', 'linen'); await pg.waitForTimeout(400); s = await st();
    s.ids.join(',') === '2589' && /q=linen/.test(pg.url()) ? ok('ah', '/auction-house/?q=linen', 'search finds Linen Cloth') : fail('ah', '/auction-house/?q=linen', s.ids.join(','));
    await pg.fill('.ah-search input', ''); await pg.waitForTimeout(400); await pg.click('[data-cheap]'); await pg.waitForTimeout(150); s = await st();
    s.ids.length && s.ids.every(id => /^−\d+%$/.test(s.vs[id]) && +s.vs[id].slice(1, -1) >= 10) ? ok('ah', '/auction-house/?cheap=1', `Cheaper than usual: ${s.ids.length} items`) : fail('ah', '/auction-house/?cheap=1', JSON.stringify(s.vs));
    await pg.click('[data-cheap]');
    // an item: tooltip, 14 day chart with a readout, cheapest listings, item page link
    await pg.click('.ah-t tbody tr[data-id="2447"]'); await until(pg, async () => (await st()).pan === 'Peacebloom', 5000);
    const r = await pg.$('.ah-pan .ah-ch rect:nth-child(5)'), rb = r && await r.boundingBox();
    if (rb) { await pg.mouse.move(rb.x + rb.width / 2, rb.y + 30); await pg.waitForTimeout(150); }
    s = await st();
    s.pan === 'Peacebloom' && s.chart === 10 && s.lad === 3 && /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+ \w{3} typical/.test(s.ro) && s.go === '/item/2447/peacebloom' && /i=2447/.test(pg.url())
      ? ok('ah', '/auction-house/?i=2447', 'item: tooltip, 14 day chart (' + s.ro.slice(0, 40) + '…), 3 listing prices, item page') : fail('ah', '/auction-house/?i=2447', JSON.stringify(s).slice(0, 400));
    // board review 5 Dec: the vendor price never reads like an AH price, and "region" says which realms
    !/Sell Price|region/.test(s.ptx) && /Vendor pays/.test(s.ptx) && (!/Sold a day/.test(s.ptx) || /all US realms/.test(s.ptx))
      ? ok('ah', '/auction-house/?i=2447', '"Vendor pays", sold a day on "all US realms"') : fail('ah', '/auction-house/?i=2447', s.ptx.slice(0, 300));
    // designer, 22 Dec: every small text reads at 4.5:1 or better in both themes
    for (const th of ['dark', 'light']) {
      await pg.mouse.move(0, 0);
      const lk = await pg.evaluate(async th => {
        const de = document.documentElement, was = de.dataset.theme; de.dataset.theme = th; await new Promise(r => setTimeout(r, 300));
        const P = c => { const m = c.match(/[\d.]+/g).map(Number), k = /^color\(srgb/.test(c) ? 255 : 1; return [m[0] * k, m[1] * k, m[2] * k, m[3] ?? 1]; };
        const L = c => { const f = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
        const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3]));
        const bg = e => { const st = []; for (let x = e; x; x = x.parentElement) st.push(P(getComputedStyle(x).backgroundColor)); return st.reverse().reduce((c, x) => over(x, c), th === 'light' ? [244, 242, 237] : [17, 14, 11]); };
        const low = [];
        for (const q of ['.ah-hint', '.ah-cat em', '.ah-sub.on em', '.ah-cat.on em', '.ah-count span', '.ah-cax > span', '.ah-t .ah-vs', '.ah-t tr.sel .ah-vs', '.ah-t tr.sel .ah-nm'])
          for (const e of [...document.querySelectorAll(q)].slice(0, 8)) { const b = bg(e), a = L(over(P(getComputedStyle(e).color), b)), z = L(b), r = (Math.max(a, z) + .05) / (Math.min(a, z) + .05); if (r < 4.5) low.push(q + ' ' + r.toFixed(1)); }
        const bars = ['.ah-cat.on', '.ah-t tr.sel'].filter(q => { const e = document.querySelector(q); return !e || getComputedStyle(e).boxShadow !== 'none' || P(getComputedStyle(e).backgroundColor)[3] === 0; });   // picked = a bronze tint, no side bar
        const out = { low: [...new Set(low)], bars }; if (was) de.dataset.theme = was; else delete de.dataset.theme; return out;
      }, th);
      !lk.low.length && !lk.bars.length ? ok('ah', '/auction-house/ (' + th + ')', 'small text at 4.5:1 or better, picked rows tinted with no side bar') : fail('ah', '/auction-house/ (' + th + ')', JSON.stringify(lk));
    }
    // another auction house: the whole site follows it
    await pg.click('.ah-seg[data-g="f"] button[data-v="A"]'); await until(pg, async () => /Alliance/.test((await st()).lead), 5000); s = await st();
    const hs = await pg.evaluate(() => localStorage.getItem('ws.house'));
    hs === 'us-110' && /Alliance auction house \(PvP\)/.test(s.lead) ? ok('ah', '/auction-house/', 'Alliance picked: the site uses us-110') : fail('ah', '/auction-house/', `house ${hs}, "${s.lead}"`);
    pg.errs.length ? fail('ah', '/auction-house/', pg.errs.join(' | ')) : ok('ah', '/auction-house/', 'no script errors');
    { const cut = [];   // (23 Dec, designer) "14 days" stood half behind the table's right edge at 1280, and all of it was gone at 1180
      for (const x of [1100, 1180, 1280, 1340, 1366]) { await pg.setViewportSize({ width: x, height: 900 }); await pg.waitForTimeout(300);
        const c = await pg.evaluate(() => { const t = document.querySelector('.ah-t'), v = document.querySelector('.ah-t .w-sp svg'); return t && v ? Math.round(Math.max(t.offsetWidth - t.parentElement.clientWidth, v.getBoundingClientRect().right - t.parentElement.getBoundingClientRect().right)) : 999; }); if (c > 1) cut.push(x + ' px: ' + c + ' px cut'); }
      cut.length ? fail('ah', '/auction-house/', cut.join(', ')) : ok('ah', '/auction-house/', 'the whole table fits, 1100 to 1366 px'); }
    // phone: fits, and an item opens as a drawer inside the screen
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(250);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(350);   // the item picked above was open as a drawer
    await pg.click('.ah-t tbody tr[data-id="765"]'); await pg.waitForTimeout(450);
    const ph = await pg.evaluate(() => { const b = document.querySelector('.ah-pan').getBoundingClientRect(), tw = document.querySelector('.ah-tw');
      return { wide: document.documentElement.scrollWidth > innerWidth + 1 || tw.scrollWidth > tw.clientWidth + 1, l: b.left, r: b.right, w: document.documentElement.clientWidth }; });
    !ph.wide && ph.l >= 0 && ph.r <= ph.w + 1 ? ok('ah', '/auction-house/ (phone)', 'fits a 390px phone, the item opens inside the screen') : fail('ah', '/auction-house/ (phone)', JSON.stringify(ph));
    await pg.context().close();
  }

  // ---- updates: the Updates list is newest first (5 Dec: two new entries were added at the bottom and never showed on Home) ----
  console.log('updates: newest first');
  {
    const u = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'updates.json'), 'utf8'));
    const bad = u.findIndex((x, i) => i && x.date > u[i - 1].date);
    bad < 0 ? ok('updates', '/updates/', `${u.length} entries, newest first`) : fail('updates', '/updates/', `"${u[bad].title}" (${u[bad].date}) sits below an older entry`);
  }

  // ---- notes: Home's Blizzard patch notes (Jun 22 Dec: Blizzard's official notes instead of our own updates) ----
  console.log('notes: Blizzard patch notes on Home');
  {
    const N = await import(path.join(__dirname, '..', 'src', 'notes.js')), U = 'https://worldofwarcraft.blizzard.com/en-us/news/24315281';
    // a made-up post in the shape Blizzard's has: a developers' note is no change, a change with sub-points is one,
    // a bold name with a list is a name (bosses inside a raid too), <> and & are shown as text
    const li = (t, kids) => `<li>${t}${kids ? '\n<ul>' + kids.join('\n') + '</ul>\n' : ''}</li>`, B = t => `<strong>${t}</strong>`;
    const day = d => `<hr />\n<p><strong><span style="color: #daa520;">${d}</span></strong></p>`, area = (n, items) => `<p><strong>${n}</strong></p>\n<ul>${items.join('\n')}</ul>`;
    const post = (...parts) => `<html><h1>WoW: Forever Hotfixes</h1><article><div class="detail"><p>Test list.</p><h2><strong>Hotfixes</strong></h2>${parts.join('\n')}</article></html>`;
    const D2 = [day('January 2, 2027'), area('Classes', [li(B('Mage'), [li('Test one.'), li('Test two, a change so long that only its first fourteen words are shown on Home here.', [li('<em>Developers’ notes: test.</em>')])]), li(B('Warlock'), [li(B('Affliction'), [li('Test.')])])]),
      area('Dungeons and Raids', [li(B('Test &amp; <em>Hold</em>'), [li('Test.'), li(B('Boss One'), [li('Test.'), li('Test.')])])]), area('Items', [li('Test item.', [li('First place'), li('Second place')])])];
    const D1 = [day('December 31, 2026'), area('Classes', [li(B('Hunter'), [li('Fixed a bug where Test.')])]), area('Quests', [li('Test.')])];
    const bad = [], days = N.parsePost(post(...D2, ...D1), U), eq = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };
    eq('days', days.map(x => [x.d, x.n]), [['2027-01-02', 7], ['2026-12-31', 2]]);
    eq('newest', days[0].s, [['Classes', 3, [['Mage', 2, 'Test one.'], ['Warlock', 1, 'Test.']], [['Mage', 'Test one.'], ['Mage', 'Test two, a change so long that only its first fourteen words are shown…'], ['Warlock', 'Test.']]],
      ['Dungeons and Raids', 3, [['Test & Hold', 3, 'Test.']], [['Test & Hold', 'Test.'], ['Test & Hold', 'Test.'], ['Test & Hold', 'Test.']]], ['Items', 1, [], [['', 'Test item.']]]]);
    for (const [w, h] of [['an empty page', '<html></html>'], ['a post with no days', post('<p>Test</p>')], ['days out of order', post(...D1, ...D2)]]) { let t = false; try { N.parsePost(h, U); } catch (e) { t = true; } if (!t) bad.push(w + ' was taken as good'); }
    // a new post that starts over keeps the days of the old one, and a class keeps its last change
    const v = N.makeNotes(N.parsePost(post(...D2), U + '9'), N.makeNotes(N.parsePost(post(...D1), U), null));
    eq('new post', [v.days.map(x => x.d), v.cls.Hunter[0], v.cls.Warlock[0]], [['2027-01-02', '2026-12-31'], '2026-12-31', '2027-01-02']);
    eq('news list', N.findPost('<a href="/news/30/hotfixes-january-2-2027"><a href="/news/20/wow-forever-hotfixes-january-2-2027"><a href="/news/40/wow-forever-raids-now-live"><a href="/en-us/news/10/wow-forever-hotfixes-december-1-2026">'), 'https://worldofwarcraft.blizzard.com/en-us/news/20');
    bad.length ? fail('notes', 'src/notes.js', bad.join(' | ')) : ok('notes', 'src/notes.js', 'days, areas, names and counts right; a page that looks wrong is refused; a new post keeps the days before it');
    // a picture for every name (23 Dec, Jun: "can we have icon indicator there as well"): all areas Blizzard used so far have their own, a new one gets the note
    { const A = ['Quests', 'Items', 'Dungeons', 'Dungeons and Raids', 'Professions', 'Enemies and NPCs', 'Player versus Player', 'Races', 'Camping', 'World', 'User Interface', 'Items and Spells', 'Enemies', 'Stranglethorn Fishing Extravaganza', 'Spells', 'Mounts', 'Holidays', 'Riding', 'Rewards', 'Races and Reputations', 'NPCs', 'Legacy System', 'Customer Support'];
      const all = A.concat(N.CLASSES), none = N.iconOf('Something new'), gone = all.concat('Something new').filter(a => !fs.existsSync(path.join(ROOT, N.iconOf(a)))), plain = all.filter(a => N.iconOf(a) === none);
      gone.length || plain.length ? fail('notes', 'src/notes.js', `no picture for ${gone.concat(plain).join(', ')}`) : ok('notes', 'src/notes.js', `${all.length} names have their own icon, a new one gets the note`); }
    const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), kept = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'notes.json'), 'utf8'));
    !/ws-latest|Latest updates/.test(home) && home.includes(kept.html) && kept.html === N.renderNotes(kept.notes) ? ok('notes', '/', 'built with the newest saved notes, no website updates on Home')
      : fail('notes', '/', 'Home does not carry public/data/notes.json as src/notes.js draws it (run scripts/notes_snapshot.mjs, then build_site.py), or our own updates are back');
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const pg = await newPage(); await pg.setViewportSize({ width: w, height: h });
      let read = v.read;
      await pg.route('**/api/notes', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sig: N.sigOf(v), read, html: N.renderNotes({ ...v, read }) }) }));
      await pg.goto(BASE, { waitUntil: 'load' }); await pg.evaluate(() => { localStorage.setItem('wf-char', '{"level":60,"cls":"WARLOCK"}'); }); await pg.reload({ waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => /newest 2 Jan/.test((document.querySelector('.ws-pnh') || {}).textContent)), 8000);
      const see = () => pg.evaluate(() => { const box = document.querySelector('.ws-pn'), q = x => [...box.querySelectorAll(x)], on = e => e.getClientRects().length > 0;
        return { head: q('.ws-pnh span')[0].textContent, rows: q('.ws-pnr').filter(on).map(e => e.querySelector('.nm').textContent.trim() + ': ' + e.querySelector('.tx').textContent), old: q('.ws-pne a').map(e => e.textContent).join(),
          links: q('a').map(a => a.href), out: q('a').every(a => a.target === '_blank'), tall: Math.max(...q('.ws-pnr').filter(on).map(e => e.offsetHeight)),
          wide: document.documentElement.scrollWidth > innerWidth + 1 || q('*').some(e => e.getBoundingClientRect().right > box.getBoundingClientRect().right + 1), pics: q('img').filter(on).every(i => !i.complete || i.naturalWidth) }; });
      const s = await see();
      const rest = ['Dungeons 2 Jan: Test & Hold: Test.', 'Items 2 Jan: Test item.', 'Mage 2 Jan: Test one.'];
      const right = s.head === 'newest 2 Jan, 7 changes' && s.rows[0] === 'Warlock 2 Jan: Test.' && s.rows.length === 5 && s.rows.filter(t => /^Warlock/.test(t)).length === 1 && rest.every(t => s.rows.includes(t)) && s.old === '31 Dec, 2 changes'
        && s.out && s.pics && !s.wide && s.tall <= (w > 600 ? 42 : 90) && s.links.every(l => /^https:\/\/worldofwarcraft\.blizzard\.com\/en-us\/news\/\d+(#:~:text=(January|December)%20\d+%2C%20202\d)?$/.test(l)) && !pg.errs.length;
      // another class: its last change comes first even from an older day, with the newest day under it; no class: the newest day only
      await pg.evaluate(() => { localStorage.setItem('wf-char', '{"level":60,"cls":"HUNTER"}'); dispatchEvent(new StorageEvent('storage', { key: 'wf-char' })); }); const hu = await see();
      await pg.evaluate(() => { localStorage.setItem('wf-char', '{}'); dispatchEvent(new StorageEvent('storage', { key: 'wf-char' })); }); const no = await see();
      const cls = hu.rows[0] === 'Hunter 31 Dec: Fixed: Test.' && hu.rows.length === 5 && hu.rows[1] === 'Mage 2 Jan: Test one.' && no.rows.length === 5 && no.rows[0] === 'Mage 2 Jan: Test one.' && no.rows[1] === 'Warlock 2 Jan: Test.';
      // everything lines up: every name at one edge, every date at one (desktop), every text at one, "Earlier" in the name column; a text cut on a phone ends at a word
      const line = await pg.evaluate(() => { const L = q => [...new Set([...document.querySelectorAll('.ws-pn ' + q)].filter(e => e.getClientRects().length).map(e => Math.round(e.getBoundingClientRect().left)))];
        return { ic: L('.ws-pnr img'), no: [...document.querySelectorAll('.ws-pnr')].filter(e => !e.querySelector('img')).length, nm: L('.nm'), h: L('.ws-pnh h2'), day: L('.nm time'), tx: L('.tx'), e: L('.ws-pne > span'), a: L('.ws-pne a')[0], cut: [...document.querySelectorAll('.ws-pn .tx')].filter(e => e.getClientRects().length && e.scrollHeight > e.clientHeight + 2).length }; });
      const lined = line.nm.length === 1 && line.tx.length === 1 && (w < 600 || line.day.length === 1) && line.e[0] === line.nm[0] && line.ic.length === 1 && !line.no && line.h[0] === line.ic[0] && line.nm[0] === line.ic[0] + 40 && (w < 600 || line.a === line.tx[0]) && !line.cut;
      // not read for days: Home says when it was
      const hh = () => pg.evaluate(() => document.querySelector('.ws-pn .ws-pnh').offsetHeight), fresh = await hh();
      read = '2026-01-05'; await pg.reload({ waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => /last read 5 Jan$/.test(document.querySelector('.ws-pnh span').textContent)), 5000);
      const stale = (await see()).head;
      if (!lined || !/last read 5 Jan$/.test(stale)) fail('notes', '/', `${w}px: ${JSON.stringify(line)} | ${stale}`);
      if (await hh() > fresh) fail('notes', '/', `${w}px: "last read" breaks the heading: ${fresh} to ${await hh()} px`);   // (26 Dec: the built-in copy turned 3 days old and every PR went red)
      right && cls ? ok('notes', '/', `${w}px: newer days swapped in, your class first, every row opens its day on Blizzard's site`) : fail('notes', '/', `${w}px: ${JSON.stringify(s).slice(0, 700)} | hunter ${JSON.stringify(hu.rows)} | no class ${JSON.stringify(no.rows)} ${pg.errs.join(' | ')}`);
      await pg.context().close();
    }
  }

  // ---- home: the All tools cards (5 Dec, idea #2): every tool in the side menu has a card, with its fact, nothing cut off ----
  console.log('home: All tools cards');
  for (const [w, h] of [[1920, 1000], [1366, 800], [390, 844]]) {
    const pg = await newPage(); await pg.setViewportSize({ width: w, height: h });
    await pg.goto(BASE, { waitUntil: 'load' }); await pg.evaluate(() => document.querySelector('.ws-tools').scrollIntoView()); await pg.waitForTimeout(300);
    const s = await pg.evaluate(() => {
      const cards = [...document.querySelectorAll('.ws-tools .ws-tc')], hrefs = cards.map(a => a.getAttribute('href'));
      const menu = [...document.querySelectorAll('.ws-side a[href^="/"]')].map(a => a.getAttribute('href')).filter(u => u !== '/' && !/^\/(updates|setup|feedback)\//.test(u));
      return { n: cards.length, missing: menu.filter(u => !hrefs.includes(u)), dup: hrefs.filter((u, i) => hrefs.indexOf(u) !== i),
        noFact: cards.filter(a => !(a.querySelector('em') || {}).textContent).map(a => a.getAttribute('href')),
        cut: cards.flatMap(a => [...a.querySelectorAll('b, small, em')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)),
        art: [...document.querySelectorAll('.ws-tgrp')].every(g => /art-[a-z]+\.webp/.test(getComputedStyle(g).getPropertyValue('--art'))) };
    });
    s.n >= 16 && !s.missing.length && !s.dup.length && !s.noFact.length && !s.cut.length && s.art && !pg.missing.length
      ? ok('home', '/', `${w}px: ${s.n} tool cards, each with its fact, nothing cut off`) : fail('home', '/', `${w}px: ${JSON.stringify(s).slice(0, 300)} missing files ${pg.missing.slice(0, 3)}`);
    await pg.context().close();
  }

  // ---- rares: Rares (5 Dec, wowf.io idea #14): every rare on the zone map, every spot it can be at, its own loot ----
  console.log('rares: rare monsters on the zone map');
  {   // (23 Dec) with your level known the page opens where rares are worth it (it was always the Barrens: at 40 every row faded); a zone in the link still wins, no level = the Barrens
    const bad = [], open = async (l, u) => { const g = await newPage(); await g.addInitScript(l => { if (l) localStorage.setItem('wf-char', JSON.stringify({ level: l, race: 2 })); }, l); await g.goto(BASE + u, { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('.rr-r')), 9000);
      const r = await g.evaluate(() => ({ z: document.querySelector('.rr-zl b').textContent, n: document.querySelectorAll('.rr-r').length, lo: document.querySelectorAll('.rr-r.lo').length })); await g.context().close(); return r; };
    for (const l of [12, 25, 40, 60]) { const r = await open(l, 'rares/'); if (!r.n || r.lo > r.n / 2) bad.push('level ' + l + ': ' + JSON.stringify(r)); }
    const a = await open(0, 'rares/'), b = await open(40, 'rares/?z=1411'); if (a.z !== 'The Barrens') bad.push('no level: ' + a.z); if (b.z !== 'Durotar') bad.push('a link to Durotar opened ' + b.z);
    bad.length ? fail('rares', '/rares/', bad.join(', ')) : ok('rares', '/rares/', 'opens at a zone for your level'); }
  {
    const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'rares', 'data', 'rares.json'), 'utf8')), bad = [];
    for (const r of R.r) {
      if (!R.z[r[6]]) bad.push(r[1] + ': zone ' + r[6]);
      if (!r[7].length || r[7].some(v => !(v >= 0 && v <= 100))) bad.push(r[1] + ': spots');
      if (!(r[2] >= 1 && r[2] <= 63 && r[3] >= r[2])) bad.push(r[1] + ': level ' + r[2]);
      for (const i of r[8]) if (!R.i[i]) bad.push(r[1] + ': loot ' + i);
      if (r[9] && !R.d[r[9]]) bad.push(r[1] + ': dungeon ' + r[9]);
    }
    for (const [k, z] of Object.entries(R.z)) if (z[4] && !fs.existsSync(path.join(ROOT, 'level-route', 'data', 'maps', k + '.webp'))) bad.push(z[0] + ': no map picture');
    // zones sit under their own continent (12 Dec: Elwynn and Stormwind were under "Kalimdor"), and every zone shows real levels
    {
      const pz = await newPage(); await pz.goto(BASE + 'rares/?z=1429', { waitUntil: 'load' }); await until(pz, async () => pz.evaluate(() => document.querySelectorAll('.rr-zsel optgroup').length > 1), 10000);
      const g = await pz.evaluate(() => Object.fromEntries([...document.querySelectorAll('.rr-zsel optgroup')].map(o => [o.label, [...o.querySelectorAll('option')].map(x => x.textContent)])));
      const ek = (g['Eastern Kingdoms'] || []).join('|'), ka = (g['Kalimdor'] || []).join('|'), nul = Object.values(g).flat().filter(t => /null|undefined/.test(t));
      /Elwynn Forest/.test(ek) && /Stormwind City/.test(ek) && /Durotar/.test(ka) && !/Elwynn/.test(ka) && !nul.length ? ok('rares', '/rares/ zones', 'zones under their own continent, every one with levels')
        : fail('rares', '/rares/ zones', `EK: ${ek.slice(0, 80)} | Kalimdor: ${ka.slice(0, 80)} | ${nul.slice(0, 2)}`);
      await pz.close();
    }
    // the words "New" and "Changed" have one color each on every page, site.css --ws-new and --ws-chg (24 Dec: purple on Rares, green on recipes, "Changed" blue on Hunter pets)
    for (const [f, re] of [['rares.css', /\.rr-new \{[^}]*var\(--ws-new\)/], ['db.css', /\.hd-new \{[^}]*var\(--ws-new\)/], ['spells.css', /--chg: var\(--ws-chg\); --new: var\(--ws-new\)/], ['gather.css', /\.gm-sk\.new \{ color: var\(--ws-new\)/], ['who.css', /--nw: var\(--ws-new\)/], ['hunter-pets.css', /\.hp-chg \{[^}]*var\(--ws-chg\)/]]) if (!re.test(fs.readFileSync(path.join(ROOT, 'assets', f), 'utf8'))) bad.push(f + ': "New" or "Changed" has a color of its own');
    // a rare our list takes for friendly to both sides is a hunt all the same when it drops gear of its own (26 Dec: 11 were left out)
    for (const [id, nm] of [[5831, 'Swiftmane'], [5827, 'Brontus'], [8213, 'Ironback'], [1920, 'Dalaran Spellscribe']]) if (!R.r.some(r => r[0] === id && r[8].length)) bad.push(nm + ' is missing');
    // a rare's loot is what the item pages say (24 Dec: 70 rares "No loot of its own", Mazzranache drops the Sleek Feathered Tunic)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'rares.py'), '--loot', '--check'], { encoding: 'utf8' }); if (g.status) bad.push((g.stdout + g.stderr).trim().split('\n').pop()); }
    R.r.length > 300 && !bad.length ? ok('rares', '/rares/data/rares.json', `${R.r.length} rares in ${Object.keys(R.z).length} zones, every spot on its map`) : fail('rares', '/rares/data/rares.json', bad.slice(0, 4).join(' | ') || R.r.length + ' rares');
    const pg = await newPage();
    const st = () => pg.evaluate(() => ({ zone: (document.querySelector('.rr-zl b') || {}).textContent, rows: document.querySelectorAll('.rr-r').length,
      nums: [...document.querySelectorAll('.rr-r .rr-no')].map(x => x.textContent).join(','), pins: (() => { const n = {}; document.querySelectorAll('.rr-r').forEach(li => { n[li.dataset.id] = (li.querySelector('.rr-no') || {}).textContent; });
        return [...document.querySelectorAll('.rr-pin text')].map(x => x.textContent).concat([...document.querySelectorAll('.rr-cl')].flatMap(c => c.dataset.ids.split(',').map(i => n[i]))).sort((a, b) => a - b).join(','); })(),
      on: (document.querySelector('.rr-r.on .rr-tx b') || {}).textContent || '', rings: document.querySelectorAll('.rr-sp circle').length, loot: document.querySelectorAll('.rr-r.on .rr-loot a').length,
      where: (document.querySelector('.rr-r.on .rr-where') || {}).textContent || '', news: document.querySelectorAll('.rr-r .rr-new').length, nomap: !!document.querySelector('.rr-map.grid .rr-nomap'),
      ter: document.querySelectorAll('.rr-ter image').length, wide: document.documentElement.scrollWidth > innerWidth + 1, names: [...document.querySelectorAll('.rr-r .rr-tx b')].map(x => x.textContent) }));
    await pg.goto(BASE + 'rares/?z=1411', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    let s = await st();
    s.zone === 'Durotar' && s.rows >= 8 && s.nums === s.pins && s.names.includes("Shal'ma") ? ok('rares', '/rares/?z=1411', `Durotar: ${s.rows} rares, pins numbered like the list`) : fail('rares', '/rares/?z=1411', JSON.stringify(s).slice(0, 300));
    // pick one: every spot it can be at, its own loot, kept in the address and after a reload
    await pg.click('.rr-r:has(.rr-tx b:text-is("Shal\'ma")) .rr-rb'); await until(pg, async () => (await st()).on === "Shal'ma");
    s = await st();
    const sp = R.r.find(r => r[1] === "Shal'ma")[7].length / 2;
    s.rings === sp && s.loot >= 1 && new RegExp('any of ' + sp + ' spots').test(s.where) && /[?&]r=276198/.test(pg.url()) ? ok('rares', '/rares/?z=1411', `Shal'ma: ${s.rings} spots on the map, ${s.loot} loot`) : fail('rares', '/rares/?z=1411', `picked: ${JSON.stringify(s).slice(0, 300)}`);
    await pg.reload({ waitUntil: 'load' }); await until(pg, async () => (await st()).on !== '', 10000);
    // (the mouse stays where the row button was; after the reload the picked row scrolls into view, so another row can sit
    // under it, and hovering a row shows that rare's spots: move the mouse off the page, as a person would)
    await pg.mouse.move(1, 1); await until(pg, async () => (await st()).rings === sp, 3000); s = await st();
    s.on === "Shal'ma" && s.rings === sp ? ok('rares', '/rares/', 'a picked rare stays after a reload') : fail('rares', '/rares/', `after a reload: "${s.on}", ${s.rings} spots`);
    // a pin on the map picks its rare too
    await pg.click('.rr-pin:not(.on)', { force: true }); await pg.waitForTimeout(250); s = await st();
    s.on && s.on !== "Shal'ma" && s.rings > 0 ? ok('rares', '/rares/', `a pin picks its rare (${s.on})`) : fail('rares', '/rares/', 'clicking a pin did not pick its rare');
    // zoom in: the real ground comes in, every picture exists
    const m = await pg.$('.rr-map'), bx = await m.boundingBox();
    for (let i = 0; i < 6; i++) { await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await pg.mouse.wheel(0, -200); await pg.waitForTimeout(100); }
    await until(pg, async () => (await st()).ter > 0); await pg.waitForTimeout(600); s = await st();
    s.ter > 0 && !pg.missing.length ? ok('rares', '/rares/', `zoomed in: ${s.ter} ground pictures`) : fail('rares', '/rares/', `zoomed in: ${s.ter} ground pictures, missing ${pg.missing.slice(0, 3)}`);
    // New in Forever: only the new ones
    await pg.click('.rr-seg [data-f="new"]'); await pg.waitForTimeout(200); s = await st();
    s.rows >= 2 && s.news === s.rows && /[?&]f=new/.test(pg.url()) ? ok('rares', '/rares/?f=new', `Durotar new in Forever: ${s.names.join(', ')}`) : fail('rares', '/rares/?f=new', JSON.stringify(s).slice(0, 300));
    await pg.click('.rr-seg [data-f=""]');
    // search by loot finds the rare in another zone; picking it opens that zone
    await pg.fill('.rr-q', "ghostfang's steps"); await pg.waitForTimeout(200); s = await st();
    const one = s.names.length === 1 && s.names[0] === 'Ghostfang';
    await pg.click('.rr-r .rr-rb'); await pg.waitForTimeout(250); s = await st();
    one && s.zone === 'Dun Morogh' && s.on === 'Ghostfang' && s.rings > 0 ? ok('rares', '/rares/', 'loot search finds Ghostfang and opens Dun Morogh') : fail('rares', '/rares/', `loot search: ${one ? 'found' : 'not found'}, then ${s.zone} / "${s.on}"`);
    // a new zone with no map yet: says so, and still shows the spots on a grid by map position
    await pg.goto(BASE + 'rares/?z=a16593', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    await pg.click('.rr-r .rr-rb'); await pg.waitForTimeout(200); s = await st();
    s.zone === 'Zephras Isle' && s.nomap && s.rings > 0 && /any of \d+ spots/.test(s.where) ? ok('rares', '/rares/?z=a16593', `Zephras Isle (no map yet): ${s.rows} rares, ${s.rings} spots on a grid`) : fail('rares', '/rares/?z=a16593', JSON.stringify(s).slice(0, 300));
    // a rare by a dungeon's door says so and links the dungeon (board review 2: Ambassador Bloodrage, Razorfen Downs)
    await pg.goto(BASE + 'rares/?z=1413&r=7895', { waitUntil: 'load' }); await until(pg, async () => (await st()).on !== '', 10000);
    const dg = await pg.evaluate(() => { const a = document.querySelector('.rr-r.on .rr-dg'); return a ? [a.textContent, a.getAttribute('href')] : null; });
    dg && dg[0] === 'By the Razorfen Downs entrance' && dg[1] === '/dungeons/#razorfen-downs' && Object.keys(R.d).length >= 5
      ? ok('rares', '/rares/?r=7895', `Ambassador Bloodrage: "${dg[0]}", links its dungeon (${R.r.filter(r => r[9]).length} rares by a dungeon door)`) : fail('rares', '/rares/?r=7895', JSON.stringify(dg));
    // The Barrens (board review 2): no two markers cover each other, close ones are a bubble with a count, a key says what the colours mean
    await pg.goto(BASE + 'rares/?z=1413', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000); await pg.waitForTimeout(200);
    const ov = () => pg.evaluate(() => { const b = [...document.querySelectorAll('.rr-pin circle, .rr-cl rect')].map(c => c.getBoundingClientRect()); let n = 0;
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const dx = (b[i].x + b[i].width / 2) - (b[j].x + b[j].width / 2), dy = (b[i].y + b[i].height / 2) - (b[j].y + b[j].height / 2);
        if (Math.abs(dx) < (b[i].width + b[j].width) / 2 - 3 && Math.abs(dy) < (b[i].height + b[j].height) / 2 - 3) n++; }
      return { n, pins: document.querySelectorAll('.rr-pin').length, cl: [...document.querySelectorAll('.rr-cl')].map(c => c.dataset.ids.split(',').length), key: (document.querySelector('.rr-key') || {}).textContent || '' }; });
    let o = await ov(); s = await st();
    o.n === 0 && o.cl.length > 0 && s.nums === s.pins && /Rare elite/.test(o.key) && /Close together/.test(o.key)
      ? ok('rares', '/rares/?z=1413', `The Barrens: no markers cover each other, ${o.cl.length} bubbles (${o.cl.join(', ')}), key under the map`) : fail('rares', '/rares/?z=1413', JSON.stringify({ o, nums: s.nums, pins: s.pins }).slice(0, 300));
    // hover a bubble: who is in it; click it: zoom in and its rares get their own pins
    const big = await pg.$$eval('.rr-cl', cs => { let i = 0; cs.forEach((c, k) => { if (c.dataset.ids.split(',').length > cs[i].dataset.ids.split(',').length) i = k; }); return i; });
    // (a locator, not an element: leaving a hovered list row redraws the map, so a held element can be gone)
    const ids0 = (await pg.$$eval('.rr-cl', (cs, i) => cs[i].dataset.ids, big)).split(','), cl0 = pg.locator('.rr-cl[data-ids="' + ids0.join(',') + '"]');
    await pg.mouse.move(1, 1); await cl0.hover({ force: true }); await pg.waitForTimeout(120);
    const tip = await pg.$eval('.rr-tip', t => ({ hid: t.hidden, n: t.querySelectorAll('.rr-tl li').length }));
    await cl0.click({ force: true }); await pg.waitForTimeout(250); o = await ov();
    const own = await pg.$$eval('.rr-pin', (ps, ids) => ps.filter(p => ids.includes(p.dataset.id)).length, ids0);
    !tip.hid && tip.n === ids0.length && own >= 2 && o.n === 0 ? ok('rares', '/rares/?z=1413', `a bubble of ${ids0.length} lists them on hover; a click zooms in (${own} own pins)`) : fail('rares', '/rares/?z=1413', JSON.stringify({ tip, own, o }).slice(0, 300));
    pg.errs.length ? fail('rares', '/rares/', pg.errs.join(' | ')) : ok('rares', '/rares/', 'no script errors');
    // your level (My character 57): Durotar's rares give no XP, so they fade, and the key says why
    await pg.evaluate(() => localStorage.setItem('wf-char', JSON.stringify({ cls: 'MAGE', level: 57 })));
    await pg.goto(BASE + 'rares/?z=1411', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    const lo = await pg.evaluate(() => ({ rows: document.querySelectorAll('.rr-r').length, lo: document.querySelectorAll('.rr-r.lo').length, pins: document.querySelectorAll('.rr-pin.lo, .rr-cl.lo').length, key: (document.querySelector('.rr-key') || {}).textContent }));
    await pg.goto(BASE + 'rares/?z=1452', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    const hi = await pg.evaluate(() => document.querySelectorAll('.rr-r.lo').length);
    await pg.evaluate(() => localStorage.removeItem('wf-char'));
    lo.rows > 0 && lo.lo === lo.rows && lo.pins > 0 && /no XP for you at level 57/.test(lo.key) && hi === 0
      ? ok('rares', '/rares/', `level 57: Durotar's ${lo.rows} rares fade (no XP), Winterspring's don't`) : fail('rares', '/rares/', JSON.stringify({ lo, hi }));
    // a level 12 Warlock's game file: loot that beats what they wear is marked (cloth, cloak, ring), not what they can't use
    // (axe, shield, leather) nor the staff they already hold
    await pg.goto(BASE + 'rares/?z=1411', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000);
    await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), UPF);
    await until(pg, async () => / loaded/.test(await toastText(pg))); await pg.keyboard.press('Escape');
    await until(pg, async () => (await pg.$$('.rr-upm')).length > 0, 8000);
    const up = await pg.evaluate(() => [...document.querySelectorAll('.rr-r')].filter(li => li.querySelector('.rr-upm')).map(li => li.querySelector('.rr-tx b').textContent).sort().join(','));
    await pg.click('.rr-r:has(.rr-tx b:text-is("Shal\'ma")) .rr-rb'); await pg.waitForTimeout(200);
    const tag = await pg.evaluate(() => (document.querySelector('.rr-r.on .rr-up') || {}).textContent || '');
    // and every page's upgrade label (WSGEAR.upgradeLabel): a real gain, an empty slot, and jj Gear's line (board 22 Dec):
    // 1% better is an upgrade, under 1% is about the same (+0.09 over 10), a loss is nothing; twice as good is a "big upgrade"; all in
    // percent, as jj Gear says it (designer 22 Dec)
    // and a score gap as the item page's "Worse than X (−0.04)" writes it (reviewer 22 Dec: never "(0.0)")
    const lab = await pg.evaluate(() => [WSGEAR.upgradeLabel(12, 10), WSGEAR.upgradeLabel(3, 0), WSGEAR.upgradeLabel(10.1, 10), WSGEAR.upgradeLabel(10.09, 10), WSGEAR.upgradeLabel(9, 10), WSGEAR.upgradeLabel(20, 10), WSGEAR.fmtLoss(-24.4),
      WSGEAR.fmtGap(-0.7), WSGEAR.fmtGap(-0.04), WSGEAR.fmtGap(0.05), WSGEAR.fmtGap(-0.095), WSGEAR.scorePair(7.94, 7.98), WSGEAR.scorePair(11, 9.9)]);
    up === "Dustwind Eggtender,Geolord Mottle,Shal'ma" && tag === '▲ fills an empty slot' && lab.join('|') === '+20%|fills an empty slot|+1%|||big upgrade|−24%|−0.7|−0.04|+0.05|−0.1|7.94 against 7.98|11.0 against 9.9'
      ? ok('rares', '/rares/', `game file (Warlock 12): ${up.split(',').length} rares drop something for you ("${tag}"); labels: +20%, empty slot, +1% marked, +0.9% not`) : fail('rares', '/rares/', JSON.stringify({ up, tag, lab }));
    // an upgrade you already own says where it is and doesn't mark its rare (board, 5 Dec); another character's soulbound item isn't yours
    {
      await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
      await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), UPF2);
      await until(pg, async () => / loaded/.test(await toastText(pg))); await pg.keyboard.press('Escape');
      const marks = () => pg.evaluate(() => [...document.querySelectorAll('.rr-r')].filter(li => li.querySelector('.rr-upm')).map(li => li.querySelector('.rr-tx b').textContent).sort().join(','));
      await until(pg, async () => await marks() === 'Dustwind Eggtender', 8000);
      const up2 = await marks(), tagOf = async n => { if (!await pg.$(`.rr-r.on:has(.rr-tx b:text-is("${n}"))`)) { await pg.click(`.rr-r:has(.rr-tx b:text-is("${n}")) .rr-rb`); await pg.waitForTimeout(200); } return pg.evaluate(() => (document.querySelector('.rr-r.on .rr-up') || {}).textContent || ''); };
      const t1 = await tagOf("Shal'ma"), t2 = await tagOf('Geolord Mottle');
      const bop = await pg.evaluate(() => WSGEAR.ownedUsable({ 273005: { w: 'on Altchar', alt: 1, who: 'Altchar' }, 286745: { w: 'on Altchar', alt: 1, who: 'Altchar' }, 2589: { w: 'in your bank' } }, ['273005', '286745', '2589']).then(o => Object.keys(o).sort().join(',')));
      up2 === 'Dustwind Eggtender' && t1 === '▲ equip it' && t2 === '▲ get it from Altchar' && bop === '2589,286745'
        ? ok('rares', '/rares/', `owned upgrades: "${t1}" (bags), "${t2}" (Altchar), their rares unmarked; Altchar's soulbound Satyrskin Cloak isn't yours`) : fail('rares', '/rares/', JSON.stringify({ up2, t1, t2, bop }));
      await pg.goto(BASE + 'item/286746', { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => !!document.querySelector('#hdUp .hd-ownup')), 8000);
      const sv = await pg.evaluate(() => (document.querySelector('#hdUp .hd-ownup') || {}).textContent || '');
      sv === 'You have one in your bags. Equip it.' ? ok('rares', '/item/286746', `same file, Shal'ma's Shawl's item page: "${sv}"`) : fail('rares', '/item/286746', 'owned line: ' + sv);
    }
    await pg.context().close();
    const ph = await newPage(); await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(BASE + 'rares/?z=1413', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('.rr-r')).length > 0, 10000);
    const w = await ph.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1, map: (document.querySelector('.rr-map') || {}).clientWidth || 0 }));
    !w.wide && w.map > 300 ? ok('rares', '/rares/ (phone)', 'fits a 390px phone, map first') : fail('rares', '/rares/ (phone)', JSON.stringify(w));
    await ph.context().close();
  }

  // ---- pets: Hunter pets (12 Dec, Wowhead gap list): the best rank for your level and who teaches it, beasts on the zone map, Forever changes ----
  console.log('pets: hunter pets, next ranks and where to tame');
  {
    const H = JSON.parse(fs.readFileSync(path.join(ROOT, 'hunter-pets', 'data', 'pets.json'), 'utf8')), bad = [], F = {};
    for (const f of H.f) { F[f[0]] = f; for (const k of f[4]) if (!H.a[k]) bad.push(f[1] + ': ability ' + k); }
    if (H.f.some(f => /^(Imp|Voidwalker|Succubus|Felhunter|Felguard|Doomguard|Infernal)$/.test(f[1]))) bad.push('a warlock demon family');
    for (const [k, a] of Object.entries(H.a)) {
      if (a[0] === 'Summoning' || a[4].some(r => !(r[1] >= 1 && r[1] <= 60))) bad.push(a[0] + ': a helper spell or a rank without a pet level');
      if (new Set(a[4].map(r => r[1])).size !== a[4].length) bad.push(a[0] + ': two ranks at one pet level');
      if (/Firebolt|Blood Pact|Phase Shift|Fire Shield/.test(a[0])) bad.push(a[0] + ': a demon spell');
    }
    for (const b of H.b) {
      if (!H.z[b[6]] || !F[b[4]]) bad.push(b[1] + ': zone or family');
      if (!b[7].length || b[7].some(v => !(v >= 0 && v <= 100))) bad.push(b[1] + ': spots');
      if (!(b[2] >= 1 && b[2] <= 63 && b[3] >= b[2])) bad.push(b[1] + ': level');
      for (const [k, i] of b[8]) if (!H.a[k] || !H.a[k][4][i]) bad.push(b[1] + ': teaches ' + k + ' ' + i);
    }
    // a teacher below the rank's pet level is rare (board 12 Dec: Spot, 20, teaches Dash at 30); the page says when your pet can learn it
    const under = H.b.flatMap(b => b[8].filter(([k, i]) => H.a[k] && H.a[k][4][i] && b[3] < H.a[k][4][i][1]).map(([k]) => b[1] + ' ' + k));
    if (under.length > 5) bad.push(under.length + ' teachers below the rank\'s pet level: ' + under.slice(0, 3).join(', '));
    H.b.length > 450 && H.f.length >= 18 && !bad.length ? ok('pets', '/hunter-pets/data/pets.json', `${H.b.length} beasts, ${H.f.length} families, ${Object.keys(H.a).length} abilities, no demons or helper spells`) : fail('pets', '/hunter-pets/data/pets.json', bad.slice(0, 4).join(' | ') || H.b.length + ' beasts');
    const pg = await newPage(); await pg.setViewportSize({ width: 1440, height: 1000 });
    const st = () => pg.evaluate(() => ({ abs: document.querySelectorAll('.hp-ab').length, fam: (document.querySelector('.hp-fh b') || {}).textContent || '',
      best: Object.fromEntries([...document.querySelectorAll('.hp-ab')].map(li => [li.dataset.k, (li.querySelector('.hp-rk.best') || {}).textContent || ''])),
      tl: [...document.querySelectorAll('.hp-ab[data-k="bite"] .hp-tb:not(.hi) small')].map(x => +x.textContent.split(/[–·]/)[0]),
      zone: (document.querySelector('.rr-zl b') || {}).textContent || '', on: (document.querySelector('.rr-r.on .rr-tx b') || {}).textContent || '',
      rows: document.querySelectorAll('.rr-r').length, rings: document.querySelectorAll('.rr-sp circle').length, bar: !!document.querySelector('.hp-bar'),
      nums: [...document.querySelectorAll('.rr-r .rr-no')].map(x => x.textContent).join(','), pins: (() => { const n = {}; document.querySelectorAll('.rr-r').forEach(li => { n[li.dataset.id] = (li.querySelector('.rr-no') || {}).textContent; });
        return [...document.querySelectorAll('.rr-pin text')].map(x => x.textContent).concat([...document.querySelectorAll('.rr-cl')].flatMap(c => c.dataset.ids.split(',').map(i => n[i]))).sort((a, b) => a - b).join(','); })(),
      h2: [...document.querySelectorAll('.hp-chs h2')].map(x => x.textContent), news: document.querySelectorAll('.hp-new li').length, chg: document.querySelectorAll('.hp-cr').length,
      ren: (document.querySelector('.hp-chs') || {}).textContent || '', wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    // a cat at level 34: Bite's best rank is the one at pet level 32, and every beast offered can be tamed at 34
    await pg.goto(BASE + 'hunter-pets/?l=34&fam=2', { waitUntil: 'load' }); await until(pg, async () => (await st()).abs > 0, 10000);
    let s = await st();
    s.fam === 'Cat' && s.best.bite === '32' && s.best.prowl === '30' && s.tl.length && s.tl.every(l => l <= 34) ? ok('pets', '/hunter-pets/?fam=2', `Cat at 34: Bite best at pet level 32, ${s.abs} abilities, teachers all tameable`) : fail('pets', '/hunter-pets/?fam=2', JSON.stringify(s).slice(0, 300));
    // tameable teachers first; the ones too high come after, faded and saying so; "and N more", not "+N"
    const ord = await pg.evaluate(() => [...document.querySelectorAll('.hp-tl')].map(t => [...t.querySelectorAll('.hp-tb')].map(b => b.classList.contains('hi') ? (/too high to tame yet/.test(b.textContent) ? 'H' : 'x') : 'o').join('')));
    const more = await pg.evaluate(() => [...document.querySelectorAll('.hp-more')].map(b => b.textContent));
    ord.every(o => /^o*H*$/.test(o)) && more.every(t => /^and \d+ more$/.test(t)) ? ok('pets', '/hunter-pets/?fam=2', 'teachers you can tame first, too-high ones faded after, "and N more"') : fail('pets', '/hunter-pets/?fam=2', JSON.stringify({ ord, more }));
    // beasts inside dungeons teach too, after the ones outside, each a link to its dungeon (23 Dec: Bite's best rank said "No beast in our data")
    await pg.goto(BASE + 'hunter-pets/?l=60', { waitUntil: 'load' }); await until(pg, async () => (await st()).abs > 0, 10000);
    { const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/data/dungeons.json'), 'utf8')).d.map(d => d.s), H2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'hunter-pets/data/pets.json'), 'utf8')), lost = (H2.d || []).filter(b => !D.includes(b[6]) || !b[8].length).map(b => b[1]);
      const bw = await pg.evaluate(() => { const e = document.querySelector('.hp-ab[data-k="bite"] .hp-tb'); return [e && e.querySelector('b').textContent, e && e.getAttribute('href'), e && e.textContent].join(' | '); });
      /^Bloodaxe Worg \| \/dungeons\/#lower-blackrock-spire \| .*Lower Blackrock Spire/.test(bw) && (H2.d || []).length > 20 && !lost.length ? ok('pets', '/hunter-pets/?l=60', `Bite's best rank: ${bw.split(' | ')[0]} in a dungeon; ${H2.d.length} dungeon beasts, each with its dungeon's page`) : fail('pets', '/hunter-pets/?l=60', JSON.stringify([bw, lost.slice(0, 4)])); }
    // a lower level moves the gold rank down, kept in the address
    await pg.fill('.hp-lv input', '10'); await pg.press('.hp-lv input', 'Enter'); await until(pg, async () => (await st()).best.bite === '8'); s = await st();
    s.best.bite === '8' && !s.best.prowl && /[?&]l=10/.test(pg.url()) ? ok('pets', '/hunter-pets/?l=10', 'level 10: Bite best at 8, Prowl not yet') : fail('pets', '/hunter-pets/?l=10', JSON.stringify(s.best));
    // a teacher opens its spots on the zone map
    await pg.fill('.hp-lv input', '34'); await pg.press('.hp-lv input', 'Enter'); await until(pg, async () => (await st()).best.bite === '32');
    const tname = await pg.textContent('.hp-ab[data-k="bite"] .hp-tb b');
    await pg.click('.hp-ab[data-k="bite"] .hp-tb'); await until(pg, async () => (await st()).on !== ''); s = await st();
    s.on === tname && s.rings > 0 && /[?&]v=beasts/.test(pg.url()) && /[?&]b=\d+/.test(pg.url()) ? ok('pets', '/hunter-pets/', `a teacher opens on the map: ${tname} in ${s.zone}`) : fail('pets', '/hunter-pets/', `teacher ${tname}: ${JSON.stringify(s).slice(0, 200)}`);
    // Spot (level 20) teaches Dash at pet level 30: tameable at 20, and the page says your pet learns it at 30
    // "Tame to learn it": two equal columns on every card, names whole, "and N more" on the same edge (23 Dec: the boxes were as wide as their names and lined up nowhere)
    for (const w of [1440, 390]) {
      await pg.setViewportSize({ width: w, height: 900 }); await pg.goto(BASE + 'hunter-pets/?l=60', { waitUntil: 'load' }); await until(pg, async () => (await st()).abs > 0, 10000);
      const off = await pg.evaluate(() => { const b = []; let n = 0; document.querySelectorAll('.hp-tl').forEach(l => { const L = l.getBoundingClientRect(), c = [...l.querySelectorAll('.hp-tb')]; n += c.length;
        c.forEach((x, i) => { const r = x.getBoundingClientRect(), left = i % 2 ? L.right - r.width : L.left; if (Math.abs(r.left - left) > 1 || Math.abs(r.width - (L.width - 5) / 2) > 1 || [...x.querySelectorAll('b, small')].some(y => y.scrollWidth > y.clientWidth + 1)) b.push(x.textContent.slice(0, 40)); });
        const m = l.querySelector('.hp-more'); if (m && Math.abs(m.getBoundingClientRect().left - L.left) > 1) b.push(m.textContent); }); return { n, b }; });
      off.n > 8 && !off.b.length ? ok('pets', '/hunter-pets/ @' + w, off.n + ' beasts to tame in two equal columns') : fail('pets', '/hunter-pets/ @' + w, JSON.stringify(off).slice(0, 300));
    }
    await pg.setViewportSize({ width: 1440, height: 900 });
    await pg.goto(BASE + 'hunter-pets/?l=20&fam=2', { waitUntil: 'load' }); await until(pg, async () => (await st()).abs > 0, 10000);
    const spot = await pg.evaluate(() => [...document.querySelectorAll('.hp-ab[data-k="dash"] .hp-tb')].map(b => b.textContent).find(t => /^Spot/.test(t)) || '');
    /your pet learns it at 30/.test(spot) ? ok('pets', '/hunter-pets/?l=20', 'Spot teaches Dash: your pet learns it at 30') : fail('pets', '/hunter-pets/?l=20', 'Spot: "' + spot + '"');
    // the zone map: pins numbered like the list
    await pg.goto(BASE + 'hunter-pets/?v=beasts&z=1441&l=34', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000); s = await st();
    const touch = await pg.evaluate(() => { const c = [...document.querySelectorAll('.rr-pin > circle:first-child, .rr-cl rect')].map(e => e.getBoundingClientRect()), o = [];
      for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) { const A = c[a], B = c[b]; if (A.left < B.right + 3 && B.left < A.right + 3 && A.top < B.bottom + 3 && B.top < A.bottom + 3) o.push(a + '/' + b); } return o; });
    const touchAll = touch.slice(); await pg.click('.rr-r:nth-child(2) .rr-rb'); await pg.waitForTimeout(300);   // and zoomed in on a picked beast
    touchAll.push(...(await pg.evaluate(() => { const c = [...document.querySelectorAll('.rr-pin > circle:first-child, .rr-cl rect')].map(e => e.getBoundingClientRect()), o = [];
      for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) { const A = c[a], B = c[b]; if (A.left < B.right + 3 && B.left < A.right + 3 && A.top < B.bottom + 3 && B.top < A.bottom + 3) o.push('picked ' + a + '/' + b); } return o; })));
    touchAll.length ? fail('pets', '/hunter-pets/?v=beasts', 'pins touching: ' + touchAll.slice(0, 4)) : ok('pets', '/hunter-pets/?v=beasts', 'no two pins touch (3 px gap at least), zoomed in too');
    await pg.goto(BASE + 'hunter-pets/?v=beasts&z=1441&l=34', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows > 0, 10000); s = await st();
    s.zone === 'Thousand Needles' && s.rows >= 10 && s.nums === s.pins ? ok('pets', '/hunter-pets/?v=beasts', `Thousand Needles: ${s.rows} beasts, pins numbered like the list`) : fail('pets', '/hunter-pets/?v=beasts', JSON.stringify(s).slice(0, 300));
    // Forever changes: the new abilities, renames and changed numbers, no level box
    await pg.goto(BASE + 'hunter-pets/?v=changes', { waitUntil: 'load' }); await until(pg, async () => (await st()).h2.length > 0, 10000); s = await st();
    s.news >= 10 && s.chg >= 5 && !s.bar && /Owl.*is now.*Bird of Prey/.test(s.ren) && /Cobra Reflexes/.test(s.ren) ? ok('pets', '/hunter-pets/?v=changes', `${s.news} new abilities, ${s.chg} changed, Owl is Bird of Prey`) : fail('pets', '/hunter-pets/?v=changes', JSON.stringify(s).slice(0, 300));
    // phone: fits 390 px, every button and box at least 40 px tall
    await pg.setViewportSize({ width: 390, height: 844 });
    for (const u of ['hunter-pets/?l=34&fam=1', 'hunter-pets/?v=beasts&l=34&fam=1']) {
      await pg.goto(BASE + u, { waitUntil: 'load' }); await until(pg, async () => (await st()).abs > 0 || (await st()).rows > 0, 10000);
      const p = await pg.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1,
        small: [...document.querySelectorAll('#hp button, #hp input, #hp select')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 39.5; }).map(e => e.className || e.tagName).slice(0, 4) }));
      !p.wide && !p.small.length ? ok('pets', '/' + u + ' (phone)', 'fits a 390px phone, tap targets 40px') : fail('pets', '/' + u + ' (phone)', JSON.stringify(p));
    }
    await pg.close();
  }

  // ---- cguide: class leveling guides (16 Dec board item, Hunter first): one talent a level, notes only once you have the spell,
  //      the pet's best rank is one a beast can teach, the address keeps level and faction, every page links it, fits a phone,
  //      each talent tree on its game art with its prerequisite arrows (19 Dec) ----
  console.log('cguide: class leveling guides');
  // (23 Dec, Gear thread) the guides keep a copy of the gear scores: new scores went live and the eight guides still said the old ones
    {   // (23 Dec, board) scores under review: a quiet line for Hunters and Warlocks where their gear is ranked. It hangs on the scores themselves: another w.json and it is gone, no other class ever shows it
      const w = JSON.parse(fs.readFileSync(path.join(ROOT, 'item/data/w.json'), 'utf8')), bad = [], sum = o => { const t = JSON.stringify(o); let v = 5381; for (let i = 0; i < t.length; i++) v = (v * 33 ^ t.charCodeAt(i)) >>> 0; return v; };
      const of = Object.fromEntries([...fs.readFileSync(path.join(ROOT, 'assets/site.js'), 'utf8').match(/OF = \{([^}]*)\}/)[1].matchAll(/(\w+): (\d+)/g)].map(m => [m[1], +m[2]]));
      for (const old of [1, 0]) { const g = await newPage(); if (!old) await g.route('**/item/data/w.json', r => { const n = JSON.parse(JSON.stringify(w)); for (const c in of) Object.values(n.W[c])[0].b[0][1].sta = 9.87; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(n) }); });
        for (const [u, c] of [['hunter-guide/?l=40#gear', 'HUNTER'], ['warlock-guide/?l=40#gear', 'WARLOCK'], ['item/?v=best&cl=warlock&lv=40', 'WARLOCK'], ['item/?v=best&cl=mage&lv=40', 'MAGE'], ['mage-guide/?l=40#gear', 'MAGE']]) {
          const want = !!old && !!of[c] && sum(w.W[c]) === of[c], n = () => g.evaluate(() => [...document.querySelectorAll('.ws-rem')].filter(e => e.checkVisibility()).length); await g.goto('about:blank'); await g.goto(BASE + u, { waitUntil: 'load' });
          if (want) await until(g, async () => await n() === 1, 8000); else await g.waitForTimeout(2000); if (await n() !== +want) bad.push(u + (old ? '' : ' with new scores') + ': ' + await n() + ' lines, want ' + +want); }
        await g.context().close(); }
      bad.length ? fail('cguide', 'measured again', bad.join(', ')) : ok('cguide', 'measured again', 'the line follows the scores'); }
  { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'class_guides.py'), '--gear', '--check'], { encoding: 'utf8' }), few = String(g.stdout || g.stderr).trim().split('\n');
    !g.status ? ok('cguide', 'class_guides.py', 'stats and weapon lists are the ones the gear scores give') : fail('cguide', 'class_guides.py', few.slice(-1)[0] + ': ' + few.slice(0, 2).join(' | ')); }
  for (const cls of fs.readdirSync(ROOT).filter(d => /^[a-z]+-guide$/.test(d) && fs.existsSync(path.join(ROOT, d, 'data', 'guide.json')))) {
    const G = JSON.parse(fs.readFileSync(path.join(ROOT, cls, 'data', 'guide.json'), 'utf8')), bad = [], lv = {};
    for (const p of G.plan) for (let l = p[0]; l <= p[1]; l++) { if (lv[l]) bad.push('two talents at ' + l); lv[l] = p[2]; }
    for (let l = 10; l <= 60; l++) if (!lv[l]) bad.push('no talent at ' + l);
    for (const f of ['H', 'A']) { const r = (G.road || {})[f] || []; if (G.roadName && !r.length) bad.push('no weapons for ' + f); r.forEach((x, i) => { if (i && x[0] <= r[i - 1][0]) bad.push(f + ' weapons out of order at ' + x[0]); }); }
    for (const b of G.bands) for (const n of b.notes) for (const m of n.matchAll(/\{([^}]+)\}/g)) if (!(m[1] in G.known)) bad.push('unknown spell ' + m[1]);
    // (19 Dec) the trainer never sells a rank of a talent you don't have yet: Counterattack and Sniper Shot ranks showed for Beast Mastery
    const talName = new Set(G.trees.flatMap(t => t.nodes.map(n => n[0]))), first = {};
    for (const p of G.plan) if (!(p[2] in first)) first[p[2]] = p[0];
    for (const [l, rows] of Object.entries(G.train)) for (const r of rows) if (talName.has(r[0]) && !(first[r[0]] <= +l)) bad.push(`trainer sells ${r[0]} ${r[2]} at ${l}, talent ${first[r[0]] ? 'taken at ' + first[r[0]] : 'never taken'}`);
    !bad.length ? ok('cguide', `/${cls}/data/guide.json`, `${G.name}: a talent every level 10 to 60, ${Object.keys(G.train).length} trainer visits, weapons in order for both factions`) : fail('cguide', `/${cls}/data/guide.json`, bad.slice(0, 4).join(' | '));
    const menu = fs.readdirSync(ROOT, { recursive: true }).filter(f => f.endsWith('.html') && /href="\/class-spells\/"/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    const noLink = menu.filter(f => !fs.readFileSync(path.join(ROOT, f), 'utf8').includes(`href="/${cls}/"`));
    !noLink.length ? ok('cguide', `/${cls}/`, `in the side menu of all ${menu.length} pages`) : fail('cguide', `/${cls}/`, 'no menu link on ' + noLink.slice(0, 4).join(', '));
    const pg = await newPage();
    const st = () => pg.evaluate(() => { const q = s => [...document.querySelectorAll(s)];
      return { tal: (document.querySelector('#cg-now .cg-card h3') || {}).textContent || '', steps: q('#cg-now .cg-rs b').map(b => b.textContent),
        rules: q('#cg-now .cg-rules li').map(l => l.textContent), raw: /\{[A-Z][^}]*\}|\(\d+\)/.test((document.getElementById('cg') || {}).textContent || ''),
        pets: q('#cg-now .cg-pr').map(p => [(p.querySelector('b') || {}).textContent, !!p.querySelector('small')]), wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
    const open = async (u) => { await pg.goto(BASE + u, { waitUntil: 'load' }); await until(pg, async () => (await st()).tal.length > 0, 10000); return st(); };
    // level 25: the talent of that level, the hawk fight, the Rapid Fire note (26) not yet; at 26 it shows
    let s = await open(`${cls}/?l=25&f=H`), s26 = await open(`${cls}/?l=26&f=H`);
    const r25 = s.rules.join(' '), want = lv[25];
    s.tal === want && s.steps.length >= 3 && !s.raw && !/Rapid Fire/.test(r25) && (G.cls !== 'HUNTER' || s26.rules.some(r => /Rapid Fire/.test(r))) && !pg.errs.length && !pg.missing.length
      ? ok('cguide', `/${cls}/?l=25`, `${want}, ${s.steps.length} fight steps, a note shows only once you have its spell`) : fail('cguide', `/${cls}/?l=25`, JSON.stringify({ s, r26: s26.rules, errs: pg.errs, missing: pg.missing }).slice(0, 300));
    if (!G.pets && (G.keep || []).length) {   // (19 Dec, Paladin) the Keep up card in the pet's place: what you have at that level, nothing past its last level
      const want = l => G.keep.filter(x => x[1] <= l && !(x[3] < l)).map(x => x[0] + '|' + x[2]);
      const got = [];
      for (const l of [10, 22, 23, 60]) { s = await open(`${cls}/?l=${l}&f=A`); const g = await pg.evaluate(() => [...document.querySelectorAll('#cg-now .cg-pr')].map(p => p.querySelector('b').textContent + '|' + (p.querySelector('small') || {}).textContent)); got.push([l, g.join(','), want(l).join(',')]); }
      const off = got.filter(x => x[1] !== x[2] || !x[1]);
      !off.length ? ok('cguide', `/${cls}/ (keep up)`, `Keep up card right at 10/22/23/60: ${got[3][1].split(',').length} at 60`) : fail('cguide', `/${cls}/ (keep up)`, JSON.stringify(off).slice(0, 300));
    }
    const sided = Object.entries(G.train).filter(([, rows]) => rows.some(r => r[4]));
    if (sided.length) {   // (19 Dec, Mage, Priest) a city teleport, portal or race's priest spell shows only to its own faction, a race spell tagged with its race
      const bad = [];
      for (const [l] of sided) for (const f of ['H', 'A']) {
        await open(`${cls}/?l=${l}&f=${f}`);
        const rows = await pg.evaluate(() => [...document.querySelectorAll('#cg-now .cg-card')].filter(c => /Trainer/.test((c.querySelector('.k') || {}).textContent)).flatMap(c => [...c.querySelectorAll('.cg-list > div')].map(d => [d.querySelector('b').textContent, d.textContent])));
        const names = rows.map(r => r[0]), want = G.train[l].filter(r => !r[4] || r[4] === f).map(r => r[0]);
        const tag = G.train[l].filter(r => r[5] && (!r[4] || r[4] === f) && !rows.some(x => x[0] === r[0] && x[1].includes(r[5] + ' only')));   // a race's own spell says whose
        if (names.some(n => G.train[l].some(r => r[0] === n && r[4] && r[4] !== f)) || want.some(n => !names.includes(n)) || tag.length) bad.push(`${l}${f}: ${names.join(', ')}`);
      }
      !bad.length ? ok('cguide', `/${cls}/ (trainer side)`, `city teleports, portals and race spells only for their own faction (race spells tagged) at ${sided.length} trainer levels`) : fail('cguide', `/${cls}/ (trainer side)`, bad.slice(0, 3).join(' | '));
    }
    if (G.pets) {   // every pet rank offered can be taught by a beast of your side (Bite 8 has none on Forever: Bite 7 at 60)
      const all = [];
      for (const l of [10, 25, 42, 60]) for (const f of ['H', 'A']) { s = await open(`${cls}/?l=${l}&f=${f}`); all.push(...s.pets.map(p => [l + f, ...p])); }
      const noT = all.filter(p => !p[2]);
      all.length && !noT.length ? ok('cguide', `/${cls}/ (pet)`, `${all.length} best ranks at 10/25/42/60, both factions, each with a beast that teaches it`) : fail('cguide', `/${cls}/ (pet)`, JSON.stringify(noT.length ? noT : all).slice(0, 300));
    }
    // (19 Dec, Jun: "the talent calculator have each of the in-game backgrounds") each tree on its own art from the game's
    // talent window, and an arrow for every prerequisite, gold exactly when the talent it comes from is full at that level
    {
      await pg.goto(BASE + `${cls}/?l=40&f=H#talents`, { waitUntil: 'load' });
      await until(pg, async () => (await pg.$$('#cg-talents .cg-tree')).length === 3, 10000);
      const tv = await pg.evaluate(() => [...document.querySelectorAll('#cg-talents .cg-tree')].map(t => ({ bg: getComputedStyle(t).backgroundImage,
        ar: t.querySelectorAll('.cg-ar').length, on: t.querySelectorAll('.cg-ar.on').length })));
      const lvl = {}; for (const p of G.plan) for (let l = p[0]; l <= Math.min(p[1], 40); l++) lvl[p[2]] = (lvl[p[2]] || 0) + 1;
      const bad = [];
      for (const [i, t] of G.trees.entries()) {
        const got = tv[i] || {}, max = Object.fromEntries(t.nodes.map(n => [n[0], n[3]])), edges = t.nodes.flatMap(n => n[8] || []);
        if (!t.bg || !String(got.bg).includes(`/assets/talent-bg/${t.bg}.webp`) || !fs.existsSync(path.join(ROOT, 'assets', 'talent-bg', t.bg + '.webp'))) bad.push(t.name + ' art ' + got.bg);
        if (got.ar !== edges.length || got.on !== edges.filter(e => (lvl[e] || 0) >= max[e]).length) bad.push(`${t.name} arrows ${got.ar}/${edges.length} gold ${got.on}`);
      }
      !bad.length && !pg.missing.length ? ok('cguide', `/${cls}/#talents (art)`, `each tree on its game art, ${G.trees.reduce((a, t) => a + t.nodes.flatMap(n => n[8] || []).length, 0)} prerequisite arrows, gold where the talent above is full at 40`)
        : fail('cguide', `/${cls}/#talents (art)`, JSON.stringify({ bad, missing: pg.missing }).slice(0, 400));
    }
    // the + button moves the level and the address keeps it
    await open(`${cls}/?l=30&f=A`); await pg.click('.cg-step button[data-d="1"]'); await pg.waitForTimeout(200);
    const u = new URL(pg.url()), lvNow = await pg.inputValue('#cgLv');
    u.searchParams.get('l') === '31' && u.searchParams.get('f') === 'A' && lvNow === '31' ? ok('cguide', `/${cls}/?l=30`, '+ goes to 31, the address keeps level and faction') : fail('cguide', `/${cls}/?l=30`, pg.url() + ' level ' + lvNow);
    // phone: every tab fits 390 px
    await pg.setViewportSize({ width: 390, height: 844 });
    const wide = [];
    for (const t of ['now', 'rotation', 'talents', 'pets', 'gear', 'dungeons', 'macros', 'race']) { await pg.goto(BASE + `${cls}/?l=60&f=H#${t}`, { waitUntil: 'load' }); await until(pg, async () => (await st()).tal.length > 0, 10000); if ((await st()).wide) wide.push(t); }
    // (23 Dec) rows below your level were too faint to read (45%), and on a phone a weapon's numbers stood under its level, not under its name
    await pg.goto(BASE + `${cls}/?l=60&f=H#gear`, { waitUntil: 'load' }); await until(pg, async () => (await st()).tal.length > 0, 10000);
    // (23 Dec, designer) at level 60 both lists opened with level 2: the row for your level stands first, the ones below it fold into one line
    const firsts = []; for (const t of ['gear', 'talents']) { await pg.evaluate(t => document.querySelector('[data-tab=' + t + ']').click(), t); firsts.push(await pg.evaluate(t => { const v = [...document.querySelectorAll('#cg-' + t + ' :is(.cg-r, .cg-st)')].find(e => e.checkVisibility()), d = document.querySelector('#cg-' + t + ' details'); return !!v && v.classList.contains('cur') && !!d && /^[0-9]+ earlier/.test(d.textContent); }, t)); }
    await pg.evaluate(() => { document.querySelector('[data-tab=gear]').click(); document.querySelectorAll('#cg-gear details').forEach(d => { d.open = true; }); });
    const one = await pg.evaluate(() => { const X = (s, q) => { const r = [...document.querySelectorAll('#cg-gear ' + s)].find(e => e.checkVisibility()); return Math.round(r.querySelector(q).getBoundingClientRect().left); }, h = [...document.querySelectorAll('#cg-gear .cg-ph')].pop(), c = document.querySelector('#cg-gear .cur');
      return { cols: ['img', 'h3'].every(q => X('.cg-r', q) === X('.cg-stat', q)), gap: h.getBoundingClientRect().top - h.previousElementSibling.getBoundingClientRect().bottom > 30, box: getComputedStyle(c).borderImageSource === 'none' }; });
    Object.values(one).every(Boolean) ? ok('cguide', `/${cls}/#gear`, 'weapons and stats share their columns, one box around your row, the second title stands clear') : fail('cguide', `/${cls}/#gear`, JSON.stringify(one));
    firsts.every(Boolean) ? ok('cguide', `/${cls}/?l=60`, 'weapons and talents open at your level, the earlier ones one tap away') : fail('cguide', `/${cls}/?l=60`, 'first row is not yours: ' + JSON.stringify(firsts));
    const past = await pg.evaluate(() => { const r = [...document.querySelectorAll('#cg-gear .cg-r')], X = e => Math.round(e.getBoundingClientRect().left);
      return { n: r.length, faint: [...document.querySelectorAll('.past, .done')].filter(e => +getComputedStyle(e).opacity < .7).length, off: r.filter(e => X(e.querySelector('.x')) !== X(e.querySelector('h3'))).length }; });
    past.n && !past.faint && !past.off ? ok('cguide', `/${cls}/#gear (phone)`, `${past.n} weapons, the earlier ones easy to read, numbers under the name`) : fail('cguide', `/${cls}/#gear (phone)`, JSON.stringify(past));
    // (23 Dec) the 51 steps of the level strip stand side by side: on touch each was 40 px wide and lay over the next five; words 10 px from a row's icon
    const strip = await pg.context().browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }).then(c => c.newPage());
    await strip.goto(BASE + `${cls}/?l=42&f=H#talents`, { waitUntil: 'load' }); await strip.waitForSelector('.cg-road button', { timeout: 10000 });
    const sr = await strip.evaluate(() => { const B = [...document.querySelectorAll('.cg-road button')].map(e => e.getBoundingClientRect()), r = [...document.querySelectorAll('.cg-st')].find(e => !e.closest('details:not([open])'));   // a step you can see, not one of the folded earlier ones
      return { n: B.length, over: B.filter((b, i) => i && b.left < B[i - 1].right - .5).length, gap: Math.round(r.querySelector('h3').getBoundingClientRect().left - r.querySelector('img').getBoundingClientRect().right) }; });
    await strip.context().close();
    sr.n === 51 && !sr.over && sr.gap >= 9 ? ok('cguide', `/${cls}/#talents (phone)`, '51 level steps side by side, words 10 px from the icon') : fail('cguide', `/${cls}/#talents (phone)`, JSON.stringify(sr));
    !wide.length ? ok('cguide', `/${cls}/ (phone)`, 'every tab fits a 390px phone') : fail('cguide', `/${cls}/ (phone)`, 'too wide: ' + wide.join(', '));
    await pg.context().close();
  }
  {   // (19 Dec) the Warlock guide's two tree views on the game's art too, with its 8 prerequisite arrows each
    const pg = await newPage();
    await pg.goto(BASE + 'warlock-guide/', { waitUntil: 'load' });
    await until(pg, async () => (await pg.$$('#treeWrap .tree')).length === 3 && (await pg.$$('#e60Trees .tree')).length === 3, 10000);
    const wv = await pg.evaluate(() => ['treeWrap', 'e60Trees'].map(id => [...document.querySelectorAll('#' + id + ' .tree')].map(t => [/talent-bg.warlock[a-z]+[.]webp/.test(getComputedStyle(t).backgroundImage), t.querySelectorAll('.cg-ar').length])));
    const okW = wv.every(v => v.length === 3 && v.every(t => t[0]) && v.reduce((a, t) => a + t[1], 0) === 8);
    // (23 Dec) a shared link opens at its level, as on the other eight guides: the Warlock's forgot it
    await pg.goto(BASE + 'warlock-guide/?l=42#talents', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => (document.getElementById('lvlNum') || {}).value === '42'), 6000);
    const wl = await pg.evaluate(() => { const v = document.getElementById('lvlNum').value; document.getElementById('plus').click(); return [v, location.search + location.hash, ([...document.querySelectorAll('#steps .step')].find(e => e.checkVisibility()) || { className: '' }).className.includes('current')]; });
    wl[0] === '42' && wl[1] === '?l=43#talents' && wl[2] ? ok('cguide', '/warlock-guide/?l=42', 'opens at 42 with that step first, the address keeps the level') : fail('cguide', '/warlock-guide/?l=42', JSON.stringify(wl));
    okW && !pg.missing.length ? ok('cguide', '/warlock-guide/ (talent art)', 'both tree views on the game art, 8 prerequisite arrows each') : fail('cguide', '/warlock-guide/ (talent art)', JSON.stringify({ wv, missing: pg.missing }));
    await pg.context().close();
  }

  // ---- world: the World map (5 Dec, Wowhead idea #5; Jun: "the wowhead one has a full path of the zep boat"): every layer, boats and zeppelins drawn ----
  console.log('world: the World map: flights, boats, zeppelins, trainers, services');
  {
    const W = JSON.parse(fs.readFileSync(path.join(ROOT, 'world-map', 'data', 'world.json'), 'utf8')), bad = [];
    for (const l of W.L) for (const q of l[4]) { if (!W.z[q[0]]) bad.push(l[0] + ': zone ' + q[0]); if (!(q[1] >= 0 && q[1] <= 100 && q[2] >= 0 && q[2] <= 100) && !SEA.has(q[3])) bad.push(l[0] + ': spot ' + q[3]); }
    for (const e of W.F.e) if (!W.F.n[e[0]] || !W.F.n[e[1]]) bad.push('flight route ' + e);
    const kinds = k => W.T.filter(t => t[0] === k).length, keys = W.L.map(l => l[0]);
    for (const k of ['inn', 'bank', 'ah', 'dun', 'quest', 'rare', 'c-warlock', 'c-druid', 'p-tailoring', 'p-firstaid']) if (!keys.includes(k)) bad.push('no layer ' + k);
    W.F.n.length >= 60 && W.F.e.length >= 140 && kinds('boat') >= 6 && kinds('zeppelin') >= 4 && kinds('tram') >= 1 && !bad.length
      ? ok('world', '/world-map/data/world.json', `${W.L.length} layers, ${W.F.n.length} flight masters, ${W.F.e.length} routes, ${kinds('boat')} boats, ${kinds('zeppelin')} zeppelins, every spot on a map`)
      : fail('world', '/world-map/data/world.json', bad.slice(0, 4).join(' | ') || `${W.F.n.length} fm, ${W.F.e.length} routes, ${kinds('boat')} boats, ${kinds('zeppelin')} zeppelins`);
    const pg = await newPage();
    const st = () => pg.evaluate(() => ({ boat: document.querySelectorAll('.wm-tr.boat').length, zep: document.querySelectorAll('.wm-tr.zeppelin').length, tram: document.querySelectorAll('.wm-tr.tram').length,
      zdock: document.querySelectorAll('.wm-p[data-p^="t:"]').length, fp: document.querySelectorAll('.wm-fp').length, blue: document.querySelectorAll('.wm-fp[stroke="#4a8cff"]').length, red: document.querySelectorAll('.wm-fp[stroke="#e0554a"]').length,
      zone: (document.querySelector('.wm-zl b') || {}).textContent || '', q: location.search }));
    await pg.goto(BASE + 'world-map/?f=all', { waitUntil: 'load' }); await until(pg, async () => (await st()).boat > 0, 10000);
    let s = await st();
    s.boat >= 6 && s.zep >= 3 && s.tram === 1 && s.zdock === 2 && s.fp === 0 ? ok('world', '/world-map/', `opens with ${s.boat} boat and ${s.zep} zeppelin lines, the tram, the 2 Zephras Isle zeppelin docks, no flight-route spaghetti`) : fail('world', '/world-map/', JSON.stringify(s));
    // zoomed all the way out with the usual layers (flight masters, dungeons): most zones are named, no name on a pin or on another
    // name (8 Dec, Jun: "fully zoomed out shows only a few locations": 3 of 41 zone names, the rest hid under the pins)
    await pg.goto(BASE + 'world-map/', { waitUntil: 'load' }); await until(pg, async () => (await st()).boat > 0, 10000);
    await pg.evaluate(() => document.fonts && document.fonts.ready); await pg.waitForTimeout(500);   // names are placed again once the fonts are in
    const znm = await pg.evaluate(() => {
      const R = e => e.getBoundingClientRect(), over = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const t = [...document.querySelectorAll('.gm-lb text:not(.gm-cn)')], vis = t.filter(x => x.getAttribute('visibility') === 'visible'), bx = vis.map(R);
      const pins = [...document.querySelectorAll('.wm-p, .wm-off')].map(R);
      let hits = 0; bx.forEach((b, i) => { for (let j = i + 1; j < bx.length; j++) if (over(b, bx[j])) hits++; if (pins.some(p => over(b, p))) hits++; });
      return { n: t.length, vis: vis.length, hits, pins: pins.length, names: vis.map(x => x.textContent) };
    });
    // (12 Dec board review: 12 Eastern Kingdoms levelling zones were still blank) all but at most 4 zones named zoomed all the way out (38 of 41 at 1440 px; the margin is for font rendering),
    // and every one named from the first zoom step, still none on a pin or on another name
    znm.vis >= znm.n - 4 && znm.n >= 40 && !znm.hits && znm.pins > 60 && znm.names.includes('Durotar') && znm.names.includes('Elwynn Forest')
      ? ok('world', '/world-map/', `zoomed out: ${znm.vis} of ${znm.n} zones named over ${znm.pins} pins, none covered`) : fail('world', '/world-map/', 'zoomed out zone names: ' + JSON.stringify(znm).slice(0, 300));
    {
      const wb = await pg.locator('#wm').boundingBox(); await pg.mouse.move(wb.x + wb.width * .78, wb.y + wb.height * .45); await pg.mouse.wheel(0, -300); await pg.waitForTimeout(900);
      const z1 = await pg.evaluate(() => {
        const R = e => e.getBoundingClientRect(), over = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const t = [...document.querySelectorAll('.gm-lb text:not(.gm-cn)')], vis = t.filter(x => x.getAttribute('visibility') === 'visible'), bx = vis.map(R), pins = [...document.querySelectorAll('.wm-p, .wm-off')].map(R);
        let hits = 0; bx.forEach((b, i) => { for (let j = i + 1; j < bx.length; j++) if (over(b, bx[j])) hits++; if (pins.some(p => over(b, p))) hits++; });
        return { n: t.length, hid: t.filter(x => x.getAttribute('visibility') !== 'visible').map(x => x.textContent), hits, q: location.search };
      });
      !z1.hid.length && !z1.hits ? ok('world', '/world-map/', `one zoom step in: all ${z1.n} zones named, none covered`) : fail('world', '/world-map/', 'one step in: ' + JSON.stringify(z1));
    }
    // a flight master under the mouse shows its own routes; the Flight routes tick shows all of them
    await pg.evaluate(() => { const p = [...document.querySelectorAll('.wm-p[data-p^="fm:"]')].find(e => { const b = e.getBoundingClientRect(); return b.width > 0; }); p.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 700, clientY: 400 })); });
    const one = (await st()).fp;
    await pg.mouse.move(5, 5); await pg.evaluate(() => document.getElementById('wm').dispatchEvent(new PointerEvent('pointerleave'))); const gone = (await st()).fp;
    await pg.click('.gm-tog[data-l="fp"]'); await pg.waitForTimeout(200); s = await st();
    one > 0 && one < 20 && gone === 0 && s.fp >= 140 && s.blue && s.red ? ok('world', '/world-map/', `a flight master under the mouse shows its ${one} routes; ticking Flight routes shows all ${s.fp}`) : fail('world', '/world-map/', JSON.stringify({ one, gone, s }));
    // a boat line says where it goes
    await pg.evaluate(() => { const g = document.querySelector('.wm-ln.tr .wm-tr.boat'); g.closest('.wm-ln').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 900, clientY: 400 })); });
    const lc = await pg.evaluate(() => (document.querySelector('.wm-tip') || {}).innerText || '');
    /↔[\s\S]*Boat · /.test(lc) ? ok('world', '/world-map/', 'a boat line\'s card: "' + lc.split('\n')[0] + '"') : fail('world', '/world-map/', 'boat line card: ' + lc.slice(0, 120));
    // Horde only: no Alliance routes, kept in the address and after a reload; a layer ticked stays too
    await pg.click('.wm-fac button[data-f="H"]'); await pg.click('.gm-tog[data-l="inn"]'); await pg.waitForTimeout(200);
    s = await st();
    const h1 = s.blue === 0 && s.red > 0 && /f=H/.test(s.q) && /l=[^&]*inn/.test(s.q);
    await pg.reload({ waitUntil: 'load' }); await until(pg, async () => (await st()).fp > 0, 10000); const s2 = await st();
    const kept = await pg.evaluate(() => (document.querySelector('.gm-tog[data-l="inn"]') || { getAttribute: () => '' }).getAttribute('aria-pressed') === 'true');
    h1 && s2.blue === 0 && s2.red > 0 && kept ? ok('world', '/world-map/?f=H', `Horde only: ${s2.red} red routes, no Alliance ones, Innkeepers ticked, both kept after a reload`) : fail('world', '/world-map/?f=H', JSON.stringify({ s, s2, kept }));
    await pg.context().close();
    // a zone opens on click; in a zone, a flight master says where it flies; a quest giver's card links its quests and copies /way
    const zp = await newPage();
    await zp.goto(BASE + 'world-map/?l=dun&f=all', { waitUntil: 'load' }); await until(zp, async () => (await zp.$$('.gm-zo[data-z="1411"]')).length > 0, 10000);
    const zb = await (await zp.$('.gm-zo[data-z="1411"]')).boundingBox();
    await zp.mouse.click(zb.x + zb.width * .45, zb.y + zb.height * .55); await zp.waitForTimeout(300);
    const zn = await zp.evaluate(() => [(document.querySelector('.wm-zl b') || {}).textContent, location.search]);
    zn[0] === 'Durotar' && /z=1411/.test(zn[1]) ? ok('world', '/world-map/', 'clicking Durotar opens its map, kept in the address') : fail('world', '/world-map/', 'zone click: ' + zn);
    await zp.goto(BASE + 'world-map/?z=1454&l=fm,fp,quest&f=H', { waitUntil: 'load' }); await until(zp, async () => (await zp.$$('.wm-p[data-p^="fm:"]')).length > 0, 10000);
    const pinCard = async sel => { const b = await (await zp.$(sel)).boundingBox(); await zp.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await zp.waitForTimeout(250);
      return zp.evaluate(() => { const t = document.querySelector('.wm-tip'); return { txt: t && !t.hidden ? t.innerText : '', pinned: !!(t && t.classList.contains('pinned')), links: t ? t.querySelectorAll('a.wm-q').length : 0, way: ((t && t.querySelector('.wm-way')) || { dataset: {} }).dataset.way || '' }; }); };
    const fm = await pinCard('.wm-p[data-p^="fm:"]');
    const fmN = await zp.evaluate(() => document.querySelectorAll('.wm-p[data-p^="fm:"]').length);
    fmN === 1 && /Orgrimmar/.test(fm.txt) && /Flies to [^]*Thunder Bluff/.test(fm.txt) && fm.pinned ? ok('world', '/world-map/?z=1454', 'Orgrimmar: one flight master, its card lists where it flies (Thunder Bluff ...)') : fail('world', '/world-map/?z=1454', `${fmN} flight masters, card: ${fm.txt.slice(0, 150)}`);
    await zp.keyboard.press('Escape');
    const qg = await pinCard('.wm-p[data-p^="quest:"]');
    qg.links > 0 && /^\/way Orgrimmar \d+\.\d \d+\.\d$/.test(qg.way) ? ok('world', '/world-map/?z=1454', `a quest giver's card: ${qg.links} quest links, "${qg.way}"`) : fail('world', '/world-map/?z=1454', JSON.stringify(qg).slice(0, 200));
    zp.errs.length ? fail('world', '/world-map/', zp.errs.join(' | ')) : ok('world', '/world-map/', 'no script errors');
    await zp.context().close();
    const ph = await newPage(); await ph.setViewportSize({ width: 390, height: 844 });
    await ph.goto(BASE + 'world-map/', { waitUntil: 'load' }); await until(ph, async () => (await ph.$$('.wm-fp')).length > 0, 10000);
    const w = await ph.evaluate(() => { const t = document.querySelector('.wm-zl b'); return { wide: document.documentElement.scrollWidth > innerWidth + 1, map: (document.querySelector('.wm-map') || {}).clientWidth || 0, title: t ? t.getBoundingClientRect().height : 99 }; });
    !w.wide && w.map > 300 && w.title < 30 ? ok('world', '/world-map/ (phone)', 'fits a 390px phone, map first, title on one line') : fail('world', '/world-map/ (phone)', JSON.stringify(w));
    await ph.context().close();
  }

  // ---- mapbase: the Gathering map and the World map draw on one shared map (mapbase.js); ticking a layer never flashes (Jun 5 Dec video) ----
  console.log('mapbase: one shared map, no flash, lines over the ground, free zoom in a zone, line spotlight');
  {
    const own = ['gather.js', 'world.js'].filter(f => /function (ground|labels|zoneFrame)\(|t16\//.test(fs.readFileSync(path.join(ROOT, 'assets', f), 'utf8')));
    const html = ['gathering-map', 'world-map'].filter(d => !/assets\/mapbase\.js[^]*assets\/(gather|world)\.js/.test(fs.readFileSync(path.join(ROOT, d, 'index.html'), 'utf8')));
    !own.length && !html.length ? ok('mapbase', '/assets/mapbase.js', 'both maps load the shared map first and keep no copy of their own') : fail('mapbase', '/assets/mapbase.js', `own copy in ${own.join(', ') || '-'}; mapbase not loaded first on ${html.join(', ') || '-'}`);
    const pg = await newPage(); await pg.setViewportSize({ width: 1400, height: 1000 });
    const tag = () => pg.evaluate(() => document.querySelectorAll('.gm-mv svg image').forEach(e => { e.__k = 1; }));
    const fresh = () => pg.evaluate(() => { let n = 0, t = 0; document.querySelectorAll('.gm-mv svg image').forEach(e => { t++; if (!e.__k) n++; }); return [n, t]; });
    const look = async v => { await pg.click('[data-look="' + v + '"]'); await pg.waitForTimeout(150); };
    const bad = [];
    for (const [u, tick] of [['world-map/?f=all', '.gm-tog[data-l="inn"]'], ['world-map/?z=1444&f=all', '.gm-tog[data-l="inn"]'], ['gathering-map/', '.gm-row:nth-child(6) .gm-tog'], ['gathering-map/?z=1444', '.gm-row:nth-child(2) .gm-tog']]) {
      await pg.goto(BASE + u, { waitUntil: 'load' }); await until(pg, async () => (await fresh())[1] > 0, 10000); await pg.waitForTimeout(400); await tag();
      await pg.click(tick); await pg.waitForTimeout(200); const a = await fresh(); await tag();
      const bx = await (await pg.$('.gm-map')).boundingBox(); await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await pg.mouse.wheel(0, -200); await pg.waitForTimeout(200);
      const z = await fresh(); await tag();
      let lk = [0, 0]; if (!/z=/.test(u)) { await look('paint'); await look('ground'); lk = await fresh(); await tag(); }
      const zin = /world-map\/\?z/.test(u);   // a zone of the World map: the newly ticked pins are new pictures, nothing else
      if (a[0] && !zin) bad.push(u + ' tick remade ' + a[0] + ' of ' + a[1] + ' pictures');
      if (zin && a[0] > 40) bad.push(u + ' tick remade ' + a[0] + ' pictures (only the new pins may be new)');
      if (z[0]) bad.push(u + ' zoom remade ' + z[0] + ' of ' + z[1] + ' pictures');
      if (lk[0]) bad.push(u + ' Painted and back remade ' + lk[0] + ' ground pictures');
      const sh = await pg.evaluate(() => ({ cn: document.querySelectorAll('.gm-mv .gm-cn').length, halo: !!document.querySelector('.gm-mv filter[id^="gmH"]'), out: document.querySelectorAll('.gm-mv .gm-out').length, own: document.querySelectorAll('.gm-mv .gm-own').length, nb: document.querySelectorAll('.gm-mv .gm-zo').length }));
      if (/z=/.test(u) ? !(sh.out === 1 && sh.own === 1 && sh.nb > 3) : !(sh.cn === 2 && sh.halo && sh.nb >= 30)) bad.push(u + ' map parts ' + JSON.stringify(sh));
    }
    !bad.length ? ok('mapbase', '/world-map/ + /gathering-map/', 'ticking a layer, zooming or switching the look keeps every picture already shown (no flash); continent names, name halo and the open-zone frame on both') : fail('mapbase', '/world-map/ + /gathering-map/', bad.slice(0, 4).join(' | '));
    // lines over the ground and under the pins; each boat, zeppelin and tram line ends in dock dots (a line stopping in the water looked cut off)
    await pg.goto(BASE + 'world-map/?f=all', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('.wm-tr')).length > 0, 10000);
    const ln = await pg.evaluate(() => { const k = [...document.querySelector('.gm-mv svg').children].map(e => e.getAttribute('class') || e.tagName); const ord = ['wm-base', 'wm-lines', 'wm-pins'].map(c => k.indexOf(c));
      return { ord, lines: document.querySelectorAll('.wm-ln.tr').length, ends: document.querySelectorAll('.wm-ln.tr .wm-endc').length, dots: [...document.querySelectorAll('.wm-ln.tr .wm-endc')].reduce((n, e) => n + (e.getAttribute('d').match(/M/g) || []).length, 0) }; });
    ln.ord[0] >= 0 && ln.ord[0] < ln.ord[1] && ln.ord[1] < ln.ord[2] && ln.lines > 10 && ln.ends === ln.lines && ln.dots >= 2 * ln.lines - 2 ? ok('mapbase', '/world-map/', `lines drawn over the ground and under the pins; all ${ln.lines} boat, zeppelin and tram lines end in dock dots`) : fail('mapbase', '/world-map/', JSON.stringify(ln));
    // an opened zone is a closer look, not a locked frame (Jun 5 Dec video): at 1x it drags past its edge, "−" works, and zooming out
    // far goes back to both continents showing the same place
    const zbad = [];
    for (const base of ['world-map', 'gathering-map']) {
      await pg.goto(BASE + base + '/?z=1417', { waitUntil: 'load' }); await until(pg, async () => (await fresh())[1] > 0, 10000);
      const vb = () => pg.evaluate(() => document.querySelector('.gm-mv svg').getAttribute('viewBox').split(' ').map(Number));
      const v0 = await vb(), outOn = await pg.evaluate(() => !document.querySelector('[data-zoom="-1"]').disabled);
      const bx = await (await pg.$('.gm-map')).boundingBox(), cx = bx.x + bx.width / 2, cy = bx.y + bx.height / 2;
      await pg.mouse.move(cx, cy); await pg.mouse.down(); await pg.mouse.move(cx + 160, cy + 80, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(150);
      const v1 = await vb();
      if (!outOn) zbad.push(base + ': zoom-out button off in a zone');
      if (!(v1[0] < v0[0] - 5 && v1[1] < v0[1] - 2)) zbad.push(base + ': drag at 1x did not move ' + v0.slice(0, 2) + ' -> ' + v1.slice(0, 2));
      await pg.mouse.move(cx, cy); for (let i = 0; i < 4; i++) { await pg.mouse.wheel(0, 200); await pg.waitForTimeout(250); }
      const o = await pg.evaluate(() => { const t = (document.querySelector('.gm-zl b') || {}).textContent || '', z = document.querySelector('.gm-zo[data-z="1417"]'), r = z && z.getBoundingClientRect(), m = document.querySelector('.gm-map').getBoundingClientRect(), s = document.querySelector('.gm-mv svg').getAttribute('viewBox').split(' ').map(Number);
        return { t, near: !!r && m.left + m.width / 2 > r.left - m.width / 4 && m.left + m.width / 2 < r.right + m.width / 4 && m.top + m.height / 2 > r.top - m.height / 4 && m.top + m.height / 2 < r.bottom + m.height / 4, zoomed: s[2] < 60 }; });
      if (!/Kalimdor/.test(o.t) || !o.near || !o.zoomed) zbad.push(base + ': zooming out of Arathi ' + JSON.stringify(o));
    }
    !zbad.length ? ok('mapbase', '/world-map/ + /gathering-map/', 'an opened zone drags past its edge at 1x, "−" works, and zooming out goes back to both continents at Arathi') : fail('mapbase', '/world-map/ + /gathering-map/', zbad.join(' | '));
    // spotlight (Jun's pick): the line under the mouse stands out, the rest fade, its ports are named at its ends, the card keeps clear of them
    await pg.goto(BASE + 'world-map/?f=all', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('.wm-tr.boat')).length > 0, 10000);
    const at = await pg.evaluate(() => { const e = document.querySelector('.wm-ln.tr .wm-tr.boat'), L = e.getTotalLength(), q = e.getPointAtLength(L * .45), m = e.getScreenCTM(); return [q.x * m.a + m.e, q.y * m.d + m.f, e.closest('.wm-ln').dataset.t]; });
    await pg.mouse.move(at[0], at[1]);
    await until(pg, () => pg.evaluate(() => { const o = document.querySelector('.wm-lines.focus .wm-ln:not(.hot)'); return !!o && +getComputedStyle(o).opacity < .5; }), 2000);
    const sp = await pg.evaluate(t => { const tp = document.querySelector('.wm-tip'), tr = tp && !tp.hidden ? tp.getBoundingClientRect() : null, ps = [...document.querySelectorAll('.wm-port:not(.wm-off)')];
      return { focus: document.querySelector('.wm-lines').classList.contains('focus'), hot: [...document.querySelectorAll('.wm-ln.hot')].map(g => g.dataset.t), names: ps.map(p => p.textContent),
        card: (tp && tp.innerText || '').split('\n')[0], clear: !!tr && ps.every(p => { const r = p.getBoundingClientRect(); return r.right < tr.left || r.left > tr.right || r.bottom < tr.top || r.top > tr.bottom; }),
        faded: +getComputedStyle(document.querySelector('.wm-ln:not(.hot)')).opacity }; }, at[2]);
    await pg.mouse.move(2, 2); await pg.evaluate(() => document.getElementById('wm').dispatchEvent(new PointerEvent('pointerleave'))); await pg.waitForTimeout(250);
    const off = await pg.evaluate(() => ({ focus: document.querySelector('.wm-lines').classList.contains('focus'), names: document.querySelectorAll('.wm-port:not(.wm-off)').length }));
    const want = sp.card.split(' ↔ ');
    sp.focus && sp.hot.length === 1 && sp.hot[0] === at[2] && sp.names.length >= 2 && want.every(n => sp.names.includes(n)) && sp.clear && sp.faded < .5 && !off.focus && !off.names
      ? ok('mapbase', '/world-map/', `spotlight: "${sp.card}" stands out, the rest fade, its ports named (${sp.names.join(', ')}), card clear of them; all back on leaving`)
      : fail('mapbase', '/world-map/', JSON.stringify({ sp, off }));
    // Alliance has one zeppelin too (Forever's Alterac Mountains to Zephras Isle): its dock shows its icon and where it goes, never a bare dot
    // (Jun 6 Dec: "does alliance not have zep?"); a short line (the Feathermoon ferry) carries a boat badge so it reads as a boat
    await pg.goto(BASE + 'world-map/?f=A', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('.wm-tr')).length > 0, 10000);
    const al = await pg.evaluate(() => ({ n: (document.querySelector('.gm-tog[data-l="zeppelin"]') || { closest: () => null }).closest('.gm-row').querySelector('.gm-n').textContent,
      off: [...document.querySelectorAll('.wm-off')].map(t => t.textContent), ring: document.querySelectorAll('g.wm-p[data-p^="t:"] image').length,
      ferry: [...document.querySelectorAll('.wm-ln.tr')].filter(g => g.querySelector('.wm-bdg')).length }));
    al.n === '1' && al.off.length === 1 && /^Zeppelin to Zephras Isle$/.test(al.off[0]) && al.ring === 1 && al.ferry >= 1
      ? ok('mapbase', '/world-map/?f=A', `Alliance: its 1 zeppelin shows as "${al.off[0]}" with its icon; ${al.ferry} short boat lines carry a boat badge`)
      : fail('mapbase', '/world-map/?f=A', JSON.stringify(al));
    pg.errs.length ? fail('mapbase', '/world-map/ + /gathering-map/', pg.errs.join(' | ')) : ok('mapbase', '/world-map/ + /gathering-map/', 'no script errors');
    await pg.context().close();
  }

  // ---- headdigits: the heading font's digits are Inter's (board 5 Dec: Marcellus draws 0 like the letter O, "Tier O set", "Level 1-6O") ----
  console.log('headdigits: heading digits');
  for (const u of ['', 'class-spells/', 'level-route/', 'warlock-guide/', 'dungeons/']) {
    const pg = await newPage();
    await pg.goto(BASE + u, { waitUntil: 'load' });
    const r = await pg.evaluate(async () => {
      await document.fonts.ready;
      const m = (f, t) => { const s = document.createElement('span'); s.style.cssText = 'position:absolute;visibility:hidden;font-size:40px;white-space:nowrap;font-family:' + f; s.textContent = t; document.body.appendChild(s); const w = s.getBoundingClientRect().width; s.remove(); return w; };
      await document.fonts.load('40px Marcellus', 'O'); await document.fonts.load('40px "Head Digits"', '0'); await document.fonts.load('300 40px Inter', '0');
      // Inter's digits at weight 300 and 95% size (board: match Marcellus's thin strokes)
      return { d: m('var(--head)', '0123456789'), i: m('Inter;font-weight:300', '0123456789') * 0.95, o: m('var(--head)', 'OOOO'), oi: m('Inter', 'OOOO') };
    });
    Math.abs(r.d - r.i) < 0.5 && Math.abs(r.o - r.oi) > 1 ? ok('headdigits', '/' + u, 'heading digits are Inter 300 at 95%, letters stay Marcellus')
      : fail('headdigits', '/' + u, 'heading font: ' + JSON.stringify(r));
    await pg.context().close();
  }

  // ---- wl60: Warlock guide level 60 builds (16 Dec, board item): 51 points each, Forever's row and prerequisite rules hold,
  // every point says why, and the Talent planner link opens the same build ----
  console.log('wl60: Warlock level 60 builds');
  {
    const p = 'warlock-guide/', pg = await newPage();
    await pg.goto(BASE + p + '#talents', { waitUntil: 'load' }); await until(pg, async () => (await pg.$$('#e60Trees .tile')).length > 0, 10000);
    for (const b of ['raid', 'dungeon']) {
      await pg.click(`[data-e60="${b}"]`); await pg.waitForTimeout(100);
      const r = await pg.evaluate(() => {
        const rk = {}, bad = [];
        document.querySelectorAll('#e60Trees .tile').forEach(t => { const m = t.getAttribute('aria-label').match(/^(.*) (\d+) of (\d+)$/); const n = +m[2]; if (n) { rk[m[1]] = n; if (!t.dataset.te || t.dataset.te === 'Not in this build') bad.push('no reason: ' + m[1]); } });
        const tp = {}; Object.entries(rk).forEach(([n, v]) => { const t = TAL[n]; tp[t.tree] = (tp[t.tree] || 0) + v; });
        Object.entries(rk).forEach(([n, v]) => { const t = TAL[n]; const below = Object.entries(rk).filter(([k]) => TAL[k].tree === t.tree && TAL[k].row < t.row).reduce((a, [, x]) => a + x, 0);
          if (below < t.req) bad.push(`${n} needs ${t.req} points above, has ${below}`); if (v > t.max) bad.push(n + ' over max'); });
        if (rk['Soul Link'] && rk['Demonic Sacrifice'] !== 1) bad.push('Soul Link without Demonic Sacrifice');
        if (rk['Demonic Pact'] && rk['Soul Link'] !== 1) bad.push('Demonic Pact without Soul Link');
        const sum = Object.values(rk).reduce((a, x) => a + x, 0), link = document.querySelector('#e60Top a').getAttribute('href');
        return { sum, bad, pts: ['Affliction', 'Demonology', 'Destruction'].map(t => tp[t] || 0).join('/'), head: document.querySelector('#e60Top .pts').firstChild.textContent.replace(/\s/g, ''), link, rot: document.querySelectorAll('#e60Rot .rot-step img[src=""]').length };
      });
      r.sum === 51 && !r.bad.length && r.pts === r.head && !r.rot ? ok('wl60', '/' + p, `${b}: ${r.pts}, 51 points, rows and prerequisites hold, every point has a reason, rotation icons drawn`)
        : fail('wl60', '/' + p, b + ' ' + JSON.stringify(r));
      const pl = await newPage();
      await pl.goto(BASE + r.link.replace(/^\//, ''), { waitUntil: 'load' }); await pl.waitForTimeout(800);
      const tpts = await pl.evaluate(() => [...document.querySelectorAll('#trees .tree h3 > span')].map(x => x.textContent).join('/'));
      tpts === r.pts ? ok('wl60', r.link, `${b}: the Talent planner opens the same ${tpts}`) : fail('wl60', r.link, `${b}: planner shows ${tpts}, guide ${r.pts}`);
      await pl.context().close();
    }
    pg.errs.length ? fail('wl60', '/' + p, pg.errs.join(' | ')) : ok('wl60', '/' + p, 'no script errors');
    await pg.context().close();
  }

  // ---- crest: every tool page has its icon in the gold ring by the title and faded art behind, never over the page (5 Dec, idea #2) ----
  console.log('crest: tool page titles');
  {
    const pg = await newPage(); await pg.goto(BASE, { waitUntil: 'load' });
    const tools = await pg.evaluate(() => [...document.querySelectorAll('.ws-tools .ws-tc')].map(a => a.getAttribute('href')).filter(u => !/^\/(quest|gathering-map|world-map|item|recipe|waylaid-crates|rares|hunter-pets)\//.test(u)));
    const bad = [];
    for (const u of tools) {
      await pg.goto(BASE + u.slice(1), { waitUntil: 'load' });
      await pg.waitForSelector('main h1', { timeout: 6000 }).catch(() => {});   // Class spells draws its title after its data loads
      const r = await pg.evaluate(() => {
        const h1 = document.querySelector('h1'), im = document.querySelector('.ws-crest img'), art = document.querySelector('.ws-headart');
        const b = h1 && h1.getBoundingClientRect(), top = b && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return { crest: !!im && im.complete && im.naturalWidth > 0, own: /-guide\/|demon-trainer|class-spells|census|auction-house/.test(location.pathname), art: !!art && getComputedStyle(art).zIndex === '-1',
          artOk: !!art && /art-[a-z]+\.webp/.test(art.style.getPropertyValue('--art')), above: !!top && !!top.closest('h1, header, .wrap, main'),
          // the art is the biggest thing on a phone's first screen on most pages (LCP), and CSS finds it late: the page preloads it (speed, 6 Dec)
          pre: !art || [...document.querySelectorAll('link[rel=preload][as=image]')].some(l => l.getAttribute('fetchpriority') === 'high' && art.style.getPropertyValue('--art').includes(l.getAttribute('href'))) };
      });
      if (!((r.crest || r.own) && r.art && r.artOk && r.above && r.pre)) bad.push(u + ' ' + JSON.stringify(r));
    }
    !bad.length && tools.length >= 14 ? ok('crest', '/', `${tools.length} tool pages: ring icon by the title, art behind the page, art preloaded`) : fail('crest', '/', bad.slice(0, 3).join(' | ') || `only ${tools.length} tool pages`);
    pg.missing.length ? fail('crest', '/', 'missing ' + pg.missing.slice(0, 3)) : 0;
    await pg.context().close();
  }

  // ---- gearbar: Gear upgrades rows line up and the jump bar never covers what you scroll to (board review 5 Dec) ----
  console.log('gearbar: Gear upgrades rows and jump bar');
  for (const w of [1440, 1366, 390]) {
    const pg = await newPage(); await pg.setViewportSize({ width: w, height: 900 });
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('.trow').length > 3), 10000);
    const hs = await pg.evaluate(() => [...new Set([...document.querySelectorAll('.trow')].map(x => Math.round(x.getBoundingClientRect().height)))]);
    await pg.evaluate(() => scrollTo(0, 1400)); await pg.waitForTimeout(500);
    await pg.evaluate(() => document.getElementById('planH').scrollIntoView({ block: 'start' })); await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => { const m = document.getElementById('minibar'), mb = m.getBoundingClientRect(), h = document.getElementById('planH').getBoundingClientRect();
      return { show: m.classList.contains('show'), under: Math.round(h.top - mb.bottom), solid: getComputedStyle(m).backgroundColor.replace(/\s/g, '').match(/rgba?\((\d+,){2}\d+(,1)?\)$/) !== null, tops: [...document.querySelectorAll('.wf-top, #toTop')].filter(e => e.offsetParent && getComputedStyle(e).display !== 'none').length }; });
    hs.length === 1 && r.show && r.under >= 0 && r.solid && r.tops <= 1
      ? ok('gearbar', '/gear-upgrades/', `${w}px: every row ${hs[0]}px, Your plan stops ${r.under}px under the solid jump bar, one Top button`)
      : fail('gearbar', '/gear-upgrades/', `${w}px: row heights ${hs}, ${JSON.stringify(r)}`);
    await pg.context().close();
  }

  // ---- spirit: a warrior's Spirit-led upgrade says why (board review 5 Dec); casters never get the note ----
  console.log('spirit: Spirit note on Gear upgrades');
  for (const [cls, want] of [['WARRIOR', true], ['MAGE', false]]) {
    // (which level has a Spirit-led pick moves with the scores: the first of these that has one)
    let pg, r, at; for (at of want ? [32, 30, 24, 50, 36] : [36]) { if (pg) await pg.context().close();
    pg = await newPage(); await pg.setViewportSize({ width: 1100, height: 900 });
    // the settings go in before the page's own scripts run (set after load, the live site's late price answer saved the defaults over them)
    await pg.addInitScript(v => { if (!sessionStorage.getItem('ck-set')) { localStorage.setItem('crafted-upgrades-v1', v); sessionStorage.setItem('ck-set', '1'); } }, JSON.stringify({ cls, race: 2, spec: cls === 'WARRIOR' ? 'fury' : 'frost', level: at, got: { chest: 6773 } }));
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#toplist .trow').length > 3), 10000);
    r = await pg.evaluate(() => { const t = document.querySelector('#toplist .trow .tg.spi'); if (!t) return { n: 0 };
      const row = t.closest('.trow'), sub = row.querySelector('.sub'), tb = t.getBoundingClientRect(), sb = sub.getBoundingClientRect();
      return { n: document.querySelectorAll('#toplist .trow .tg.spi').length, name: row.querySelector('.nm').textContent, title: t.title, mark: getComputedStyle(t, '::before').content,
        seen: tb.width > 0 && tb.right <= sb.right + 1, line: (row.querySelector('.more .spn') || {}).textContent || '', legend: !!document.querySelector('#topSub .tg.spi') }; }); if (r.n) break; }
    const NOTE = "Spirit: health back between fights (Forever's regen is 1.5x)";
    if (want) r.n >= 1 && r.title === NOTE && r.line === NOTE && r.seen && /\u2665|♥/.test(r.mark) && r.legend
      ? ok('spirit', '/gear-upgrades/', `Fury L${at}: ${r.n} Spirit-led pick (${r.name}) shows the heart mark, the hover line and the legend`)
      : fail('spirit', '/gear-upgrades/', 'Fury Spirit note: ' + JSON.stringify(r));
    else r.n === 0 ? ok('spirit', '/gear-upgrades/', 'Frost Mage L36: no Spirit note (mana users get Spirit from the weights alone)') : fail('spirit', '/gear-upgrades/', 'Spirit note shown for a Mage: ' + JSON.stringify(r));
    await pg.context().close();
  }
  // ---- level 60: boss-fight scoring (5 Dec): the notes say so, Stamina is marked an estimate, warriors get no Spirit there ----
  for (const L of [60, 36]) {
    const pg = await newPage(); await pg.setViewportSize({ width: 1100, height: 900 });
    await pg.addInitScript(v => { if (!sessionStorage.getItem('ck-set')) { localStorage.setItem('crafted-upgrades-v1', v); sessionStorage.setItem('ck-set', '1'); } }, JSON.stringify({ cls: 'WARRIOR', race: 2, spec: 'fury', level: L, got: {} }));
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#toplist .trow').length > 3 && (document.getElementById('notes') || {}).textContent), 10000);
    const r = await pg.evaluate(() => { const t = document.getElementById('notes').textContent, v = document.getElementById('lv60');
      return { boss: t.includes('At level 60 there is no XP') && !!v && v.getBoundingClientRect().height > 0, sta: /Stamina [0-9.]+ \(estimate\)/.test(t), staAny: /Stamina [0-9.]+/.test(t), spi: document.querySelectorAll('#toplist .tg.spi').length }; });
    if (L === 60) r.boss && (r.sta || !r.staAny) && r.spi === 0
      ? ok('level60', '/gear-upgrades/', 'Fury L60: the data line and notes explain boss-fight scoring, Stamina marked estimate' + (r.sta ? '' : ' (not in top 6)') + ', no Spirit picks')
      : fail('level60', '/gear-upgrades/', 'Fury L60: ' + JSON.stringify(r));
    else !r.boss && !r.sta ? ok('level60', '/gear-upgrades/', 'Fury L36: leveling notes only') : fail('level60', '/gear-upgrades/', 'Fury L36 shows level 60 notes: ' + JSON.stringify(r));
    await pg.context().close();
  }

  // ---- percent: every gain on Gear upgrades reads as jj Gear says it ("+34%", "big upgrade", "empty slot": designer 22 Dec), the item's
  // own page says the same number, "later" is light parchment and "now" green; and no words run out of their card or off a phone
  // ("over Encarmine Boots" was cut at the screen's edge, 22 Dec; "Assassination" broke in the middle of the word) ----
  {
    console.log('percent: gains in percent, the same on every page, nothing cut on a phone');
    const f = OWNF('pct'), worn = { 1: 275028, 2: 281302, 3: 7712, 5: 5739, 7: 9624, 8: 10700, 10: 270089, 11: 279845, 12: 277208, 13: 272062, 15: 4326, 16: 11856, 17: 7749, 18: 275052 };
    fs.writeFileSync(f, 'GearSnapshotDB = {\n["name"] = "Testchar",\n["realm"] = "Forever",\n["level"] = 34,\n["class"] = "ROGUE",\n["race"] = "Orc",\n["spec"] = "assassination",\n["time"] = 1795400000,\n["gear"] = {\n' + Object.entries(worn).map(([k, v]) => `[${k}] = {\n["id"] = ${v},\n},\n`).join('') + '},\n}\n');
    const pg = await newPage(); await pg.setViewportSize({ width: 1440, height: 900 });
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(800); await pg.setInputFiles('#gearfile', f);
    await until(pg, () => pg.evaluate(() => /Orc Bone Bow/.test((document.getElementById('steps') || document.querySelector('.steps') || {}).textContent || '') && document.querySelectorAll('.sitem .gain').length > 5), 10000);
    const g = await pg.evaluate(() => { const probe = c => { const e = document.createElement('i'); e.style.color = c; document.querySelector('main').append(e); const v = getComputedStyle(e).color; e.remove(); return v; }, now = probe('var(--good)'), later = probe('var(--ink)');
      return [...document.querySelectorAll('.trow, .sitem')].map(c => { const n = c.querySelector('.gain'), i = c.querySelector('[data-item]'), lv = /From level/.test((c.querySelector('.wn') || {}).textContent || ''); return n && [i ? i.dataset.item : '', n.textContent, lv, getComputedStyle(n).color === (lv ? later : now)]; }).filter(Boolean); });
    const wrong = g.filter(x => !/^(\+\d+%|big upgrade|empty slot)$/.test(x[1])), tint = g.filter(x => !x[3]), doll = await pg.evaluate(() => [...document.querySelectorAll('.gic .un')].map(e => e.textContent).filter(t => !/^(\+\d+%|big)$/.test(t)));
    g.length > 12 && g.some(x => /%/.test(x[1])) && g.some(x => x[1] === 'big upgrade') && g.some(x => x[2]) && !wrong.length && !tint.length && !doll.length
      ? ok('percent', '/gear-upgrades/', `${g.length} gains in percent, green now, parchment later`) : fail('percent', '/gear-upgrades/', JSON.stringify({ n: g.length, wrong: wrong.slice(0, 4), tint: tint.slice(0, 4), doll }));
    const pages = [...new Map(g.filter(x => /^\d+$/.test(x[0])).map(x => [x[0], x[1]]))], some = pages.filter(x => /%/.test(x[1])).slice(0, 3).concat(pages.filter(x => x[1] === 'big upgrade').slice(0, 1), pages.filter(x => x[1] === 'empty slot').slice(0, 1)), off = [];
    let saved = 0;
    for (const [id, t] of some) {
      await pg.goto(BASE + 'item/' + id, { waitUntil: 'load' });
      if (!saved) { saved = 1; await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; }); await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), f); await until(pg, async () => / loaded/.test(await toastText(pg))); await pg.keyboard.press('Escape'); }
      const said = () => pg.evaluate(() => ((document.querySelector('.hd-up .hd-verdict') || {}).textContent || '').trim());
      const want = v => /%/.test(t) ? v.startsWith('▲' + t + ' better than ') : t === 'empty slot' ? /^▲Fills an empty slot/.test(v) : /^▲Big upgrade over /.test(v);
      await until(pg, async () => want(await said()), 8000); const v = await said(); if (!want(v)) off.push([id, t, v]);
    }
    some.length === 5 && !off.length ? ok('percent', '/item/', `${some.length} items say the same on their own page: ${some.map(x => x[1]).join(', ')}`) : fail('percent', '/item/', 'Gear upgrades and the item page differ: ' + JSON.stringify([some.length, off]));
    const cut = [];
    for (const w of [360, 390, 430, 600, 820, 1440]) {
      await pg.setViewportSize({ width: w, height: 900 }); await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => document.querySelectorAll('.sitem .gain').length > 5), 10000); await pg.waitForTimeout(300);
      const r = await pg.evaluate(() => { const o = [];
        for (const c of document.querySelectorAll('.sitem, .trow, #specPick .chip')) { const R = c.getBoundingClientRect(); if (!R.width) continue;
          for (const e of c.matches('.chip') ? [c] : c.querySelectorAll('.gain, .small, .nm')) { const q = document.createRange(); q.selectNodeContents(e); const b = q.getBoundingClientRect(), own = getComputedStyle(e).textOverflow === 'ellipsis' ? e.getBoundingClientRect().right : 1e9; if (b.width && (Math.min(b.right, own) > R.right - 1 || b.left < R.left || (e === c && b.height > 28))) o.push(e.textContent.trim().slice(0, 40)); } }
        // (a card's level is never the word that is cut, designer 22 Dec: the source goes first, then the slot)
        for (const e of document.querySelectorAll('.trow .sub > .wn, .trow .sub > .tg')) if (e.getBoundingClientRect().right > e.parentElement.getBoundingClientRect().right + 1) o.push('cut: ' + e.textContent);
        for (const e of document.querySelectorAll('.trow .sub > .srw')) if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1) o.push('half a source word: ' + e.textContent);
        // (a pair of weapons: each name whole on its own line, and a card names only the ones you don't wear: board 22 Dec)
        const wear = [...document.querySelectorAll('.gs[data-k="twohand"] .pn')].map(e => e.textContent), two = [...document.querySelectorAll('.trow .pn')];
        if (wear.length !== 2 || !two.length) o.push('no pair of weapons to look at');
        for (const e of [...document.querySelectorAll('.gs[data-k="twohand"] .pn'), ...two]) if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1) o.push('half a weapon name: ' + e.textContent);
        for (const e of two) if (wear.includes(e.textContent)) o.push('you wear it already: ' + e.textContent);
        return [document.documentElement.scrollWidth > innerWidth ? 'the page scrolls sideways' : '', ...o].filter(Boolean); });
      if (r.length) cut.push([w, r.length, ...r.slice(0, 3)]);
    }
    !cut.length ? ok('percent', '/gear-upgrades/', 'every gain and name inside its card at 360 to 1440 px, spec names in one piece') : fail('percent', '/gear-upgrades/', 'words run out of their card: ' + JSON.stringify(cut));
    // (Best gear's "Gear by source": every item's picture inside its place's box, "Excavation Site: Wetlands" lost half of one on a phone)
    const half = [];
    for (const w of [360, 390, 820, 1440]) {
      await pg.setViewportSize({ width: w, height: 900 }); await pg.goto(BASE + 'item/?v=best&cl=warrior&sp=fury&lv=30&fa=H', { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => document.querySelectorAll('.hd-bp').length > 2), 10000);
      if (await pg.evaluate(() => { const b = document.querySelector('.hd-bmore'); if (b && innerWidth < 1180) b.click(); return !!b; })) await pg.waitForTimeout(200);
      half.push(...await pg.evaluate(() => [...document.querySelectorAll('.hd-bp')].filter(b => { const R = b.getBoundingClientRect(); return R.width && innerWidth < 1180 && (R.right > innerWidth || [...b.querySelectorAll('.hd-bpi > *')].some(i => i.getBoundingClientRect().right > R.right)); }).map(b => innerWidth + ': ' + b.textContent)));
    }
    !half.length ? ok('percent', '/item/?v=best', 'Gear by source: every picture inside its box, phone and tablet') : fail('percent', '/item/?v=best', 'cut at the edge: ' + half.slice(0, 4).join(', '));
    pg.errs.length ? fail('percent', '/gear-upgrades/', pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }

  // ---- vendors: reputation and gold vendor gear is a source (5 Dec, Junhots Gear replacing Forever Leveling BiS, which lists it) ----
  console.log('vendors: vendor gear on Gear upgrades and Best gear by level');
  for (const [race, side] of [[2, 'Horde'], [1, 'Alliance']]) {
    const pg = await newPage(); await pg.setViewportSize({ width: 1100, height: 900 });
    await pg.context().addInitScript(r => localStorage.setItem('crafted-upgrades-v1', JSON.stringify({ cls: 'ROGUE', race: r, spec: 'combat', level: 44, got: {} })), race);
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#toplist .trow').length > 3), 10000);
    await pg.click('#srcChips [data-cat="vendor"]'); await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => { const rows = [...document.querySelectorAll('#toplist .trow')];
      return { n: +((document.querySelector('#srcChips [data-cat="vendor"] .n') || {}).textContent || 0), rows: rows.length, names: rows.map(t => t.querySelector('.nm').textContent),
        rep: rows.some(t => /needs (Friendly|Honored|Revered|Exalted) with \w/.test(t.textContent)) || null }; });
    if (r.rep === null) { await pg.click('#toplist .trow'); await pg.waitForTimeout(300); r.rep = await pg.evaluate(() => /needs (Friendly|Honored|Revered|Exalted) with \w/.test(document.querySelector('#toplist .trow').textContent)); }
    const darkspear = r.names.some(x => /Insurgent's Band|Relentless Raider's Seal/.test(x));
    r.n > 0 && r.rows > 0 && r.rep && (side === 'Horde' ? darkspear : !darkspear)
      ? ok('vendors', '/gear-upgrades/', `Combat Rogue 44 ${side}: Vendors chip ${r.n}, rows say which reputation they need` + (side === 'Horde' ? ', Darkspear Raiders gear listed' : ', no Horde-only Darkspear gear'))
      : fail('vendors', '/gear-upgrades/', `Combat Rogue 44 ${side}: ` + JSON.stringify({ ...r, names: r.names.slice(0, 6), darkspear }));
    await pg.context().close();
  }
  {
    const pg = await newPage();
    await pg.goto(BASE + 'item/?v=best&cl=rogue&sp=combat&lv=44&fa=H', { waitUntil: 'load' });
    const got = await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('#hqList tbody tr')].some(t => /Vendor/.test((t.querySelector('.hd-bk.v') || {}).textContent || ''))), 15000);
    const r = await pg.evaluate(() => { const t = [...document.querySelectorAll('#hqList tbody tr')].find(t => t.querySelector('.hd-bk.v'));
      return { chip: [...document.querySelectorAll('button, label')].some(b => b.textContent.trim() === 'Vendors'), row: t ? t.querySelector('.hd-bk.v').parentElement.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : '' }; });
    got && r.chip && /(Friendly|Honored|Revered|Exalted) with \w/.test(r.row)
      ? ok('vendors', '/item/?v=best', 'Combat Rogue 44 Horde: a Vendors chip and a vendor pick with its reputation (' + r.row.replace(/^.*?Vendor/, 'Vendor').slice(0, 70) + ')')
      : fail('vendors', '/item/?v=best', JSON.stringify(r));
    await pg.context().close();
  }
  // what Pix Xizzix sells costs Tarnished Undermine Reals, never "0c" or "price ?"; Alterac Valley's sellers are in the lists (26 Dec)
  for (const [u, sel] of [['item/?v=best&cl=rogue&sp=combat&lv=60&fa=H', '#hqList tbody tr'], ['gear-upgrades/', '#toplist .trow']]) {
    const pg = await newPage(); const up = u === 'gear-upgrades/'; if (up) await pg.context().addInitScript(() => localStorage.setItem('crafted-upgrades-v1', JSON.stringify({ cls: 'ROGUE', race: 2, spec: 'combat', level: 60, got: {} })));
    await pg.goto(BASE + u, { waitUntil: 'load' }); if (up) { await until(pg, () => pg.evaluate(() => document.querySelectorAll('#toplist .trow').length > 3), 10000); await pg.click('#srcChips [data-cat="vendor"]'); }
    const rows = () => pg.evaluate(s => [...document.querySelectorAll(s)].map(t => t.textContent.replace(/\s+/g, ' ')).filter(t => /Pix Xizzix|Jekyll Flandring/.test(t)), sel);
    await until(pg, async () => (await rows()).length > 1, 15000); const r = await rows(), pix = r.filter(t => /Pix Xizzix/.test(t));
    pix.length && pix.every(t => /(50|75|100|125) (Undermine )?Reals/.test(t)) && r.length > pix.length ? ok('vendors', '/' + u.split('?')[0], `Combat Rogue 60: ${pix.length} pieces for Undermine Reals with their price, ${r.length - pix.length} from Alterac Valley`) : fail('vendors', '/' + u.split('?')[0], 'Undermine Reals: ' + JSON.stringify(r.slice(0, 4)));
    await pg.context().close();
  }

  // ---- gearrares: world rares' own gear is in the gear data and shows as a Rare source (board 13 Dec: 67 BoP pieces 61 rares drop had no stats) ----
  console.log('gearrares: rare drops in the gear data, Gear upgrades, Best gear and the Rares page');
  {
    const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'rares/data/rares.json'), 'utf8'));
    const gb = /data-src="\/data\/(gear-[0-9a-f]+\.bin)"/.exec(fs.readFileSync(path.join(ROOT, 'gear-upgrades/index.html'), 'utf8'))[1];
    const G = JSON.parse(require('zlib').gunzipSync(fs.readFileSync(path.join(ROOT, 'data', gb))).toString()), GI = {};
    G.items.forEach(x => { GI[x.i] = x; });
    const miss = [], nosrc = [], nostat = []; let n = 0;
    for (const r of R.r) for (const i of r[8]) {
      const x = R.i[i]; if (!x[5]) continue; n++;
      const g = GI[i];
      if (!g) { miss.push(i + ' ' + x[0]); continue; }
      if (!g.src.some(s => s.t === 'r' && s.id === r[0])) nosrc.push(i + ' ' + r[1]);
      if (g.st && Object.keys(g.st).length && !Object.keys(x[5][0]).length) nostat.push(i + ' ' + x[0]);
    }
    !miss.length && !nosrc.length && !nostat.length
      ? ok('gearrares', '/rares/', `all ${n} gear drops of the Rares page are in the gear data (${gb}), each with its rare as a source and the same stats on the Rares page`)
      : fail('gearrares', '/rares/', JSON.stringify({ miss: miss.slice(0, 5), nmiss: miss.length, nosrc: nosrc.slice(0, 5), nnosrc: nosrc.length, nostat: nostat.slice(0, 5) }));
  }
  {
    const pg = await newPage(); await pg.setViewportSize({ width: 1100, height: 900 });
    await pg.context().addInitScript(() => localStorage.setItem('crafted-upgrades-v1', JSON.stringify({ cls: 'MAGE', race: 2, spec: 'frost', level: 15, got: {} })));
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#toplist .trow').length > 3), 10000);
    await pg.click('#srcChips [data-cat="rare"]'); await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => { const rows = [...document.querySelectorAll('#toplist .trow')], a = document.querySelector('#toplist a[href^="/rares/?z="]');
      return { n: +((document.querySelector('#srcChips [data-cat="rare"] .n') || {}).textContent || 0), rows: rows.length, names: rows.map(t => t.querySelector('.nm').textContent),
        pill: [...document.querySelectorAll('#toplist .pill.rare')].length, icon: !!document.querySelector('#toplist .pill.rare .wf-i-rare'), link: a ? a.getAttribute('href') : '', inBtn: !!(a && a.closest('button')),
        line: (document.querySelector('#toplist .pill.rare') || { parentElement: {} }).parentElement.textContent || '' }; });
    r.n > 0 && r.rows > 0 && r.pill > 0 && r.icon && /^\/rares\/\?z=\w+&r=\d+$/.test(r.link) && !r.inBtn && r.names.includes("Adept's Gloves") && /level\s\d+ rare( elite)?/.test(r.line)
      ? ok('gearrares', '/gear-upgrades/', `Frost Mage 15: Rares chip ${r.n}, Adept's Gloves among them, Rare tag + "${r.line.replace(/\s+/g, ' ').trim().slice(0, 80)}"`)
      : fail('gearrares', '/gear-upgrades/', 'Frost Mage 15: ' + JSON.stringify({ ...r, names: r.names.slice(0, 6) }));
    await pg.context().close();
  }
  {
    const pg = await newPage();
    // (level 25: Frost's list at 15 has no rare's piece)
    await pg.goto(BASE + 'item/?v=best&cl=mage&sp=frost&lv=25&fa=H', { waitUntil: 'load' });
    const got = await until(pg, () => pg.evaluate(() => !!document.querySelector('#hqList tbody tr a[href^="/rares/?z="]')), 15000);
    const r = await pg.evaluate(() => { const a = document.querySelector('#hqList tbody tr a[href^="/rares/?z="]');
      return a ? { tag: a.previousElementSibling.textContent, row: a.closest('tr').textContent.replace(/\s+/g, ' ').trim().slice(0, 120), href: a.getAttribute('href') } : null; });
    got && r && r.tag === 'Rare'
      ? ok('gearrares', '/item/?v=best', 'Frost Mage 25 Horde: a pick from a rare, linked to its spot on the Rares page (' + r.row.slice(0, 70) + ')')
      : fail('gearrares', '/item/?v=best', 'no rare pick for Frost Mage 25: ' + JSON.stringify(r));
    if (got) {
      await pg.click('#hqList tbody tr a[href^="/rares/?z="]');
      const on = await until(pg, () => pg.evaluate(() => /^\/rares\//.test(location.pathname) && !!document.querySelector('.rr-q')), 15000);
      const sel = on && await pg.evaluate(() => new URLSearchParams(location.search).get('r'));
      on && sel && r.href.endsWith('r=' + sel) ? ok('gearrares', '/rares/', 'the link opens the Rares page on that rare') : fail('gearrares', '/rares/', 'link did not open the rare: ' + JSON.stringify({ on, sel, href: r && r.href }));
    }
    await pg.context().close();
  }

  // ---- panel: click an item in a list, its card opens beside the list (board 13 Dec, as on wowf.io) ----
  console.log('panel: item side panel on the Items list, desktop and phone');
  for (const [w, h, tag] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
    const pg = await newPage();
    await pg.setViewportSize({ width: w, height: h });
    await pg.goto(BASE + 'item/?c=4', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('#hqList a.hd-la').length > 12), 15000);
    await pg.evaluate(() => { window.scrollTo(0, 500); addEventListener('click', e => { if (e.ctrlKey) { window.__ctrl = e.defaultPrevented; e.preventDefault(); } }); });
    await pg.waitForTimeout(200);
    const links = pg.locator('#hqList a.hd-la'), name = (await links.nth(6).textContent()).trim(), url0 = pg.url(), y0 = await pg.evaluate(() => scrollY);
    const rt0 = await links.nth(6).evaluate(a => a.closest('tr').getBoundingClientRect().top);   // the row's place on screen
    await links.nth(6).click();
    await until(pg, () => pg.evaluate(() => { const p = document.querySelector('.hp.on h2'); return p && p.textContent.length > 0; }), 8000);
    await pg.waitForTimeout(350);
    const r = await pg.evaluate(() => { const p = document.querySelector('.hp'), b = p.getBoundingClientRect(), s = document.querySelector('.hp-scrim');
      return { name: p.querySelector('h2').textContent, tt: !!p.querySelector('.hd-tt'), full: (p.querySelector('.hp-full') || {}).getAttribute ? p.querySelector('.hp-full').getAttribute('href') : '',
        y: scrollY, cur: !!document.querySelector('#hqList .hp-cur'), rt: document.querySelector('#hqList .hp-cur') ? document.querySelector('#hqList .hp-cur').getBoundingClientRect().top : -1, l: b.left, r: b.right, t: b.top, bt: b.bottom, scrim: s && !s.hidden, iw: innerWidth, ih: innerHeight,
        // board 13 Dec: the name once (header, not the tooltip's own title too); no empty "prices can't be reached" box
        once: !p.querySelector('.hd-tt .hd-tn') && p.querySelectorAll('h2').length === 1, nobox: !/can.t be reached/i.test(p.textContent),
        // wide screens: the list narrows beside the panel, Type / Item level / Price now stay in sight
        side: document.documentElement.classList.contains('hp-side'),
        cols: [2, 3, 5].every(i => { const th = document.querySelector('#hqList thead th:nth-child(' + i + ')'), q = th && th.getBoundingClientRect(); return q && q.width > 0 && q.right <= b.left + 1; }) }; });
    const place = w > 600 ? r.r >= r.iw - 20 && r.l > r.iw / 2 && r.t === 0 && !r.scrim : Math.abs(r.bt - r.ih) < 2 && r.t > 40 && r.l === 0 && r.scrim;
    r.name === name && r.tt && /^\/item\/\d+\//.test(r.full) && pg.url() === url0 && (w > 600 ? Math.abs(r.rt - rt0) <= 2 : r.y === y0) && r.cur && place && r.once && r.nobox && (w > 600 ? r.side && r.cols : !r.side)
      ? ok('panel', '/item/?c=4', `${tag}: clicking ${name} opens its card ${w > 600 ? 'on the right, the list narrowed beside it with Type, Item level and Price in sight' : 'as a bottom sheet'}, the list stays (same address, ${w > 600 ? 'the row in the same place on screen' : 'scroll ' + r.y}); the name once, no empty price box`)
      : fail('panel', '/item/?c=4', tag + ': ' + JSON.stringify({ ...r, want: name, url: pg.url() !== url0, y0, rt0 }));
    // another item swaps the card; Esc closes and gives the focus back to the row
    if (w > 600) {
      const n2 = (await links.nth(8).textContent()).trim(); await links.nth(8).click();
      await until(pg, () => pg.evaluate(n => (document.querySelector('.hp.on h2') || {}).textContent === n, n2), 8000);
    }
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(450);
    const e1 = await pg.evaluate(() => ({ hid: document.querySelector('.hp').hidden, y: scrollY, foc: !!(document.activeElement && document.activeElement.closest('#hqList')), lock: document.documentElement.classList.contains('hp-lock') || document.documentElement.classList.contains('hp-side') }));
    // a click outside closes it; the browser's Back closes it and stays on the list
    await links.nth(9).click(); await until(pg, () => pg.evaluate(() => !!document.querySelector('.hp.on h2')), 8000); await pg.waitForTimeout(300);
    if (w > 600) await pg.click('h1', { force: true }); else await pg.click('.hp-scrim', { position: { x: 30, y: 20 } });
    await pg.waitForTimeout(450);
    const e2 = await pg.evaluate(() => document.querySelector('.hp').hidden);
    await links.nth(10).click(); await until(pg, () => pg.evaluate(() => !!document.querySelector('.hp.on h2')), 8000); await pg.waitForTimeout(200);
    await pg.goBack(); await pg.waitForTimeout(500);
    const e3 = await pg.evaluate(() => ({ hid: document.querySelector('.hp').hidden, list: !!document.querySelector('#hqList') }));
    const url3 = pg.url();
    // Ctrl/Cmd click still opens the full page (the panel leaves it alone)
    await links.nth(11).click({ modifiers: ['Control'] }); await pg.waitForTimeout(200);
    const e4 = await pg.evaluate(() => ({ ctrl: window.__ctrl, hid: document.querySelector('.hp').hidden }));
    e1.hid && e1.y === y0 && e1.foc && !e1.lock && e2 && e3.hid && e3.list && url3 === url0 && e4.ctrl === false && e4.hid
      ? ok('panel', '/item/?c=4', `${tag}: Esc, a click outside and Back close it (focus back on the row, scroll kept); Ctrl+click still opens the page`)
      : fail('panel', '/item/?c=4', tag + ': ' + JSON.stringify({ e1, e2, e3, url3: url3 !== url0, e4 }));
    pg.errs && pg.errs.length ? fail('panel', '/item/?c=4', pg.errs.join(' | ')) : ok('panel', '/item/?c=4', tag + ': no script errors');
    await pg.context().close();
  }
  { // below 1280 px the panel lies over the list instead
    const pg = await newPage(); await pg.setViewportSize({ width: 1200, height: 860 });
    await pg.goto(BASE + 'item/?c=4', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('#hqList a.hd-la').length > 3), 15000);
    await pg.locator('#hqList a.hd-la').nth(2).click(); await until(pg, () => pg.evaluate(() => !!document.querySelector('.hp.on h2')), 8000);
    const side = await pg.evaluate(() => document.documentElement.classList.contains('hp-side'));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
    const after = await pg.evaluate(() => document.documentElement.classList.contains('hp-side'));
    !side && !after ? ok('panel', '/item/?c=4', '1200 px: the panel lies over the list (it narrows only from 1280 px)') : fail('panel', '/item/?c=4', '1200 px: ' + JSON.stringify({ side, after }));
    await pg.context().close();
  }
  { // Best gear: a pick's name opens the panel too
    const pg = await newPage();
    await pg.goto(BASE + 'item/?v=best&cl=mage&sp=frost&lv=30&fa=H', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => !!document.querySelector('.hd-bnm a.hd-la')), 15000);
    const a = pg.locator('.hd-bnm a.hd-la').first(), n = (await a.textContent()).trim(), u0 = pg.url();
    await a.click(); await until(pg, () => pg.evaluate(() => !!document.querySelector('.hp.on h2')), 8000);
    const got = await pg.evaluate(() => (document.querySelector('.hp h2') || {}).textContent);
    got === n && pg.url() === u0 ? ok('panel', '/item/?v=best', 'Best gear: ' + n + ' opens in the panel, the list stays') : fail('panel', '/item/?v=best', JSON.stringify({ got, n, moved: pg.url() !== u0 }));
    await pg.context().close();
  }

  // ---- routelook: designer, 22 Dec: the route map has no "+N" text, two stops on one spot show a second pin behind; "You are
  //      here" is words; the list's small lines are 12 px or more; every on/off switch is wider than tall with its knob inside (the shared 20 px tick
  //      box squashed them), the fold arrows share one right edge, and a step's XP stands level with its words ----
  console.log('routelook: map pins, small lines');
  {
    const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), pg = await cx.newPage();
    await pg.goto(BASE + 'level-route/', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => !!document.querySelector('.stop.here') && !!document.querySelector('.pin')), 15000);
    const l = await pg.evaluate(() => {
      return {
        plus: [...document.querySelectorAll('.pin text')].map(e => e.textContent).filter(t => /^\+/.test(t)), two: document.querySelectorAll('.pin.later circle.two').length, bigTwo: document.querySelectorAll('.pin:not(.later) circle.two').length,
        here: document.querySelector('.stop.here .herebadge').textContent, hbg: getComputedStyle(document.querySelector('.stop.here .herebadge')).backgroundColor,
        small: [...document.querySelectorAll('.stop .where, .stop li small, .stop li.npch')].map(e => parseFloat(getComputedStyle(e).fontSize)).filter(v => v < 12).length }; });
    // (no two pins that close on the first map of this route: look on the maps of its other parts)
    for (let k = 1; !l.two && k < 40; k++) { const m = await pg.evaluate(k => { const t = [...document.querySelectorAll('#tabs [data-ch]')], b = [...document.querySelectorAll('[data-band]')]; if (k < t.length) t[k].click(); else if (k - t.length + 1 < b.length) b[k - t.length + 1].click(); else return null;
      return { plus: [...document.querySelectorAll('.pin text')].map(e => e.textContent).filter(t => /^\+/.test(t)), two: document.querySelectorAll('.pin.later circle.two').length, bigTwo: document.querySelectorAll('.pin:not(.later) circle.two').length }; }, k); if (!m) break; l.two = m.two; l.bigTwo += m.bigTwo; l.plus.push(...m.plus); }
    !l.plus.length && l.two && !l.bigTwo ? ok('routelook', '/level-route/', `no "+N" on the map, ${l.two} pins with a second one behind`) : fail('routelook', '/level-route/', 'map: ' + JSON.stringify([l.plus, l.two, l.bigTwo]));
    l.here === 'You are here' && /rgba\(0, 0, 0, 0\)|transparent/.test(l.hbg) && !l.small ? ok('routelook', '/level-route/', '"You are here" in words, small lines 12 px or more') : fail('routelook', '/level-route/', JSON.stringify([l.here, l.hbg, l.small]));
    const c = await pg.evaluate(() => {
      const wrap = document.getElementById('optWrap'); if (wrap) wrap.classList.remove('hidden');   // (the far-off switch too, shown only on some routes)
      const mid = e => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getClientRects()[0]; return b ? (b.top + b.bottom) / 2 : null; };
      return { sw: [...document.querySelectorAll('.optsw input')].map(e => { const k = getComputedStyle(e, '::after'); return { w: e.offsetWidth, h: e.offsetHeight, in: parseFloat(k.left) + parseFloat(k.width) <= e.offsetWidth && parseFloat(k.top) + parseFloat(k.height) <= e.offsetHeight }; }),
        ar: ['dunSec', 'routeSec'].map(id => Math.round(document.querySelector('#' + id + ' h2 .wf-fold').getBoundingClientRect().right)),
        xp: [...document.querySelectorAll('.stop li')].filter(l => l.offsetParent && l.querySelector('.xp') && mid(l.querySelector('.xp'))).map(l => Math.abs(mid(l.querySelector('.xp')) - mid(l.querySelector(':scope > span')))) }; });
    c.sw.length && c.sw.every(x => x.w > x.h && x.in) && c.ar[0] === c.ar[1] ? ok('routelook', '/level-route/', `switches ${c.sw[0].w}x${c.sw[0].h}, knob inside; fold arrows on one edge`) : fail('routelook', '/level-route/', 'switches and arrows: ' + JSON.stringify([c.sw, c.ar]));
    c.xp.length && Math.max(...c.xp) < 2 ? ok('routelook', '/level-route/', `the XP stands level with the words on ${c.xp.length} steps`) : fail('routelook', '/level-route/', 'XP off by ' + Math.max(0, ...c.xp).toFixed(1) + ' px on ' + c.xp.length + ' steps');
    // a new visitor on every part: a stop's number on one line, one left edge for the titles, a line in every stop, nothing
    // called done (designer, 22 Dec: "Stops 23-24 done" on a fresh Orc Warrior were two quests that start from a random drop)
    await pg.evaluate(() => { localStorage.setItem('lr.race', 'Orc'); localStorage.setItem('lr.cls', 'Warrior'); }); await pg.reload({ waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => !!document.querySelector('.stop.here') && document.querySelectorAll('[data-band]').length > 5), 15000);
    const f = await pg.evaluate(() => { const o = { stops: 0, drop: 0, run: [], empty: [], tall: [], edge: 0 };
      for (let b = 0; b < document.querySelectorAll('[data-band]').length; b++) { document.querySelectorAll('[data-band]')[b].click();
        for (let t = 0; t < document.querySelectorAll('#tabs [data-ch]').length; t++) { document.querySelectorAll('#tabs [data-ch]')[t].click(); const x = new Set(), sd = document.getElementById('side');
          sd.querySelectorAll('.run').forEach(e => o.run.push(e.textContent));
          sd.querySelectorAll('.stop').forEach(e => { const n = e.querySelector('.n'); o.stops++; if (e.classList.contains('rdoff')) o.drop++; x.add(Math.round(e.querySelector('.hd b').getBoundingClientRect().left));
            if (!e.querySelector('ul li')) o.empty.push(n.textContent); if (n.offsetHeight > 24 || n.scrollWidth > n.clientWidth) o.tall.push(n.textContent); });
          if (x.size > 1) o.edge++; } }
      return o; });
    f.stops > 500 && f.drop && !f.run.length && !f.empty.length && !f.tall.length && !f.edge ? ok('routelook', '/level-route/', `new visitor, ${f.stops} stops: every number on one line, titles on one edge, none called done (${f.drop} wait for a drop)`) : fail('routelook', '/level-route/', 'new visitor: ' + JSON.stringify(f).slice(0, 400));
    await cx.close();
    // a step's second line and small lines hang under its words, and on a phone "Coming up" stands on the stop's own columns (23 Dec)
    for (const w of [390, 1440]) {
      const c3 = await browser.newContext({ viewport: { width: w, height: 850 }, isMobile: w < 900, hasTouch: w < 900 }), p3 = await c3.newPage(); await p3.goto(BASE + 'level-route/', { waitUntil: 'load' });
      await until(p3, () => p3.evaluate(() => !!document.querySelector('#nbody .stop li > input + span') && !!document.querySelector('#nbody .then li')), 15000);
      const g = await p3.evaluate(() => { const o = { n: 0, two: 0, off: [], col: [], line: 0 };
        document.querySelectorAll('.stop li > input + span').forEach(s => { if (!s.offsetParent) return; o.n++;
          const tw = document.createTreeWalker(s, NodeFilter.SHOW_TEXT), ls = []; let t;
          while ((t = tw.nextNode())) { if (!t.data.trim()) continue; const r = document.createRange(); r.selectNodeContents(t); const sm = t.parentElement.closest('small'); for (const c of r.getClientRects()) { const b = { top: c.top, width: c.width, left: sm && s.contains(sm) ? Math.min(c.left, sm.getBoundingClientRect().left) : c.left }, l = b.width > 0 && ls.find(x => Math.abs(x.y - b.top) < 8); if (l) l.x = Math.min(l.x, b.left); else if (b.width) ls.push({ y: b.top, x: b.left }); } }
          if (ls.length > 1) { o.two++; if (Math.max(...ls.map(l => l.x)) - Math.min(...ls.map(l => l.x)) > 1.5) o.off.push(s.textContent.slice(0, 40)); } });
        const x = q => { const e = document.querySelector('#nbody ' + q), r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().left); };
        o.col = [x('.hd b'), x('.then > .muted'), x('.then li b')]; o.line = parseFloat(getComputedStyle(document.querySelector('.then')).borderLeftWidth); return o; });
      g.two && !g.off.length && (w > 760 || (new Set(g.col).size === 1 && !g.line)) ? ok('routelook', '/level-route/', `${w} px: ${g.two} of ${g.n} steps have a second line, all under their words`) : fail('routelook', '/level-route/', w + ' px, step lines: ' + JSON.stringify(g).slice(0, 400));
      await c3.close();
    }
    // on a phone the 40 px buttons don't pull a stop apart: name and place stand together (in Next and in the catch-up list), a tick stands level with
    // its words, and everything at the head of Next starts on one edge (board, 23 Dec)
    for (const w of [360, 390]) {
      const id = 'durotar-Orc-Warlock', st = (await (await fetch(BASE + 'level-route/data/routes/' + id + '.json')).json()).steps, a = st.findIndex(s => s.lv >= 12), e = st.findIndex(s => s.lv >= 18),
        done = a => [...new Set(st.slice(0, e).filter((s, i) => s.t === 'turnin' && (i < a || i >= a + 45)).map(s => s.q))];   // (played to level 18, 45 lines jumped over at 12 or later: a catch-up list)
      const c4 = await browser.newContext({ viewport: { width: w, height: 850 }, isMobile: true, hasTouch: true }), p4 = await c4.newPage();
      const html = (await (await fetch(BASE + 'level-route/')).text()).split('  function loadSPF(text) {').join(`  window.__phT = { ready: function () { return !!QA && !!R && rows.length > 0; }, set: function (done, level, at) { var s = R.steps[at];
        logQ = new Map(); snap = { name: 'T', level: level, where: s && s.w ? { cont: s.w[0], wx: s.w[1], wy: s.w[2], zone: zn(s.z), x: 50, y: 50, map: 0, time: 0 } : null, hearth: '', cls: R.cls, done: done, n: 0, folded: false, at: '' };
        ticks = {}; SYNC = null; saveTicks(); if (typeof pmClear === 'function') pmClear(); $('char').innerHTML = '<option>T</option>'; applyQuests(); } };\n  function loadSPF(text) {`);
      await c4.route('**/level-route/', rt => rt.fulfill({ status: 200, contentType: 'text/html', body: html }));   // (a character's game file, set by hand)
      await p4.addInitScript(() => { localStorage.setItem('lr.race', 'Orc'); localStorage.setItem('lr.cls', 'Warlock'); });
      await p4.goto(BASE + 'level-route/', { waitUntil: 'load' }); await until(p4, () => p4.evaluate(() => !!window.__phT && window.__phT.ready() && !!document.querySelector('.stop')), 15000);
      // (which 45 lines leave a list with "Leave out" on a line depends on the route: the first ones from level 12 on that do; none = the check below fails)
      for (let i = a; i < e - 45; i += 15) {
        await p4.evaluate(([d, at]) => window.__phT.set(d, 18, at), [done(i), e]); await until(p4, () => p4.evaluate(() => !!document.querySelector('#nbody .stop .where') && !!document.querySelector('.cu-m')), i === a ? 15000 : 4000);
        if (await p4.evaluate(() => [...document.querySelectorAll('.stop li > input + span button')].some(b => b.getClientRects().length))) break;
      }
      const g = await p4.evaluate(() => { const o = { stops: 0, chips: document.querySelectorAll('.cu-m').length, gap: [], ticks: 0, btns: 0, lvl: [], edge: [], start: [], tap: [], arrow: [] }, seen = e => e && e.getClientRects().length;
        const box = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getClientRects(); };
        document.querySelectorAll('.stop').forEach(s => { const b = s.querySelector('.hd b'), p = s.querySelector('.where'); if (!seen(b) || !seen(p) || !p.textContent.trim()) return; o.stops++;
          const t = [...box(b)].pop(), q = box(p)[0], d = q.top - t.bottom; if (d > 6 || d < -6) o.gap.push(b.textContent.slice(0, 20) + ' ' + d.toFixed(1)); });
        document.querySelectorAll('.stop li > input + span').forEach(s => { if (!seen(s)) return; const tw = document.createTreeWalker(s, NodeFilter.SHOW_TEXT); let t; while ((t = tw.nextNode()) && !t.data.trim()); if (!t) return; o.ticks++; if (s.querySelector('button')) o.btns++;
          const r = document.createRange(); r.selectNodeContents(t); const c = r.getClientRects()[0], i = s.previousElementSibling.getBoundingClientRect(), d = i.top + i.height / 2 - c.top - c.height / 2; if (Math.abs(d) > 2.5) o.lvl.push(s.textContent.trim().slice(0, 24) + ' ' + d.toFixed(1)); });
        const n = document.querySelector('#nextCard .nhd'); o.edge = ['#nlab', '.pbar', '#backBtn'].map(q => n.querySelector(q)).filter(seen).map(e => e.getBoundingClientRect()).filter((r, i, l) => i !== 1 || r.top > l[0].bottom && ![...box(n.querySelector('#nwhere').firstChild)].some(q => q.top < r.bottom && q.bottom > r.top && q.right <= r.left + 1)).map(r => Math.round(r.left));   // (the bar can stand beside "Next" too, or behind the last word of a long zone name)
        // "Your start"'s buttons are one stack, both fold arrows and "Skip" end on one edge, and "Skip" and "Leave out" look the same, 44 px to tap (lead designer, 23 Dec)
        o.start = [...new Set([...document.querySelectorAll('#gCopyBtn, #startSec .ys-go-btn, #startSec .ys-skip, #startSec .ys-then')].filter(seen).map(e => { const r = e.getBoundingClientRect(); return Math.round(r.left) + '-' + Math.round(r.right); }))];
        o.tap = [...new Set([...document.querySelectorAll('.st-skip, .ys-lt')].filter(seen).map(e => { const c = getComputedStyle(e); return [Math.round(e.offsetHeight), c.fontSize, c.fontWeight, c.borderRadius].join(' '); }))];
        o.arrow = [...document.querySelectorAll('#startSec .wf-fold path, #nextCard .nhd .wf-fold path')].filter(seen).concat(document.querySelector('#nbody .st-skip')).map(e => Math.round(e.getBoundingClientRect().right));
        // the longest zone name in the place under the stop's name: none of its words lies under "Skip" (board, 28 Dec: "level 36" did)
        o.under = [...document.querySelectorAll('.stop .st-skip')].filter(seen).map(b => { const p = b.closest('.stop').querySelector('.where'), old = p.textContent; p.textContent = 'Stranglethorn Vale 48.6, 55.6 · level\u00a036'; const k = b.getBoundingClientRect(),
          hit = [...box(p)].some(c => c.right > k.left && c.left < k.right && c.bottom > k.top && c.top < k.bottom); p.textContent = old; return hit; });
        return o; });
      g.under.length && !g.under.includes(true) && g.stops > 1 && g.chips && g.btns && g.edge.length > 1 && !g.gap.length && !g.lvl.length && Math.max(...g.edge) - Math.min(...g.edge) <= 1 && g.start.length === 1 && g.tap.length === 1 && parseInt(g.tap[0]) >= 44 && g.arrow.length === 3 && Math.max(...g.arrow) - Math.min(...g.arrow) <= 2 ? ok('routelook', '/level-route/', `${w} px touch: name and place together on ${g.stops} stops, ${g.ticks} ticks level with their words, one edge in Next`) : fail('routelook', '/level-route/', w + ' px touch: ' + JSON.stringify(g).slice(0, 500));
      await c4.close();
    }
    // My character keeps the race as the game's number: a Night Elf Hunter opened the route as an Orc (gear thread, 23 Dec)
    for (const [n, want] of [[4, 'NightElf'], [95, 'SkyborneA']]) {
      const c6 = await browser.newContext({ viewport: { width: 390, height: 844 } }), p6 = await c6.newPage(); await p6.addInitScript(r => localStorage.setItem('wf-char', JSON.stringify({ race: r, cls: 'HUNTER' })), n);
      await p6.goto(BASE + 'level-route/', { waitUntil: 'load' }); await until(p6, () => p6.evaluate(() => !!document.querySelector('#race option')), 15000);
      const r = await p6.evaluate(() => document.querySelector('#race').value + ' ' + document.querySelector('#cls').value);
      r === want + ' Hunter' ? ok('routelook', '/level-route/', 'My character with race ' + n + ' opens the ' + r + ' route') : fail('routelook', '/level-route/', 'My character with race ' + n + ' opens the ' + r + ' route');
      await c6.close(); }
    // zone tiles are all one width: the last of ten over the whole row read as something special (board, 23 Dec)
    for (const w of [390, 820, 1100, 1200, 1440]) {
      const c5 = await browser.newContext({ viewport: { width: w, height: 850 } }), p5 = await c5.newPage(); await p5.addInitScript(() => { localStorage.setItem('lr.race', 'Orc'); localStorage.setItem('lr.cls', 'Warlock'); }); await p5.goto(BASE + 'level-route/', { waitUntil: 'load' }); await until(p5, () => p5.evaluate(() => document.querySelectorAll('[data-band]').length > 5), 15000);
      const g = await p5.evaluate(() => { const o = { n: [], bad: [] }; for (let b = 0; b < document.querySelectorAll('[data-band]').length; b++) { document.querySelectorAll('[data-band]')[b].click();
        const ws = [...document.querySelectorAll('#tabs .tab')].map(e => Math.round(e.getBoundingClientRect().width)); o.n.push(ws.length); if (ws.length > 1 && Math.max(...ws) - Math.min(...ws) > 1) o.bad.push(ws.join(' ')); } return o; });
      Math.max(...g.n) > 4 && !g.bad.length ? ok('routelook', '/level-route/', `${w} px: zone tiles one width in every part (${g.n})`) : fail('routelook', '/level-route/', w + ' px, zone tiles: ' + JSON.stringify(g).slice(0, 400));
      await c5.close();
    }
    // the map's own buttons, zone list and zone name never lie on each other (1100 px: "+" was under the zone list)
    // (and on a narrow map or a phone the name is left out where the list says it: it lay on pin 26 in Durotar, board 22 Dec)
    for (const w of [1440, 1100, 980, 820, 390]) {
      const c2 = await browser.newContext({ viewport: { width: w, height: 850 } }), p2 = await c2.newPage(); await p2.goto(BASE + 'level-route/', { waitUntil: 'load' });
      await until(p2, () => p2.evaluate(() => !!document.querySelector('#mapbox .zbar') && !!document.querySelector('.stop.here')), 15000);
      const hit = await p2.evaluate(() => { const r = [...document.querySelectorAll('#mapbox .ztitle, #mapbox .zsel, #mapbox .zbar button')].map(e => [e.className || e.textContent, e.getBoundingClientRect()]).filter(e => e[1].width), m = document.querySelector('#mapbox .map').getBoundingClientRect(), o = [];
        r.forEach((a, i) => { if (a[1].left < m.left || a[1].right > m.right) o.push(a[0] + ' off the map'); r.slice(i + 1).forEach(b => { if (a[1].left < b[1].right - .5 && b[1].left < a[1].right - .5 && a[1].top < b[1].bottom - .5 && b[1].top < a[1].bottom - .5) o.push(a[0] + ' on ' + b[0]); }); });
        if (m.width < 700 && r.some(e => e[0] === 'zsel') && r.some(e => e[0] === 'ztitle')) o.push('the zone name twice'); return o; });
      hit.length ? fail('routelook', '/level-route/', w + ' px, map: ' + hit.join(', ')) : ok('routelook', '/level-route/', w + ' px: map buttons, zone list and zone name clear of each other');
      await c2.close();
    }
  }

  // ---- seaspots: quest people off the zone map stand at their real spot, the Guide's (board 13 Dec: Sebastian Jurgens' oil rig) ----
  console.log('seaspots: NPC cards, quest pages and the world map agree with the Guide on people off the zone map');
  {
    // data: scripts/data/guide-npc-spots.json (the Guide's, world yards) = public/data/npcs.json = quest pages = world map
    const SP = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'scripts/data/guide-npc-spots.json'), 'utf8'));
    const WH = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'scripts/data/guide-npc-where.json'), 'utf8'));
    const MI = JSON.parse(fs.readFileSync(path.join(ROOT, 'level-route/data/maps/mini.json'), 'utf8')).um;
    const NP = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/npcs.json'), 'utf8'));
    const WM = JSON.parse(fs.readFileSync(path.join(ROOT, 'world-map/data/world.json'), 'utf8'));
    const QS = fs.readdirSync(path.join(ROOT, 'quest/data')).filter(n => /^q\d\d\.json$/.test(n)).map(n => JSON.parse(fs.readFileSync(path.join(ROOT, 'quest/data', n), 'utf8')));
    const CONT = { 0: [-16000, 7466.6, -19199.9, 16000], 1: [-11733.3, 12799.9, -19733.2, 17066.6] };
    const ppl = Object.entries(SP).filter(([k]) => !k.startsWith('_')).map(([n, v]) => ({ n, ...v })), byId = {}, byName = {};
    ppl.forEach(p => { byId[p.id] = p; byName[p.n] = p; });
    const zxy = (um, p) => { const b = MI[um]; return b && b[0] === p.c ? [(b[4] - p.wy) / (b[4] - b[2]) * 100, (b[3] - p.wx) / (b[3] - b[1]) * 100] : null; };
    const near = (a, b, d = 0.15) => a && b && Math.abs(a[0] - b[0]) <= d && Math.abs(a[1] - b[1]) <= d;
    const offm = (x, y) => x < 0 || x > 100 || y < 0 || y > 100;
    const bad = [], stray = [], seen = { card: 0, quest: 0, world: 0 };
    for (const p of ppl) {   // NPC card
      const e = NP.n[p.id];
      if (!e || e[0] !== p.n) { bad.push('card: no ' + p.n + ' ' + p.id); continue; }
      const s = e[3][0], z = NP.z[s[0]] || [], want = zxy(z[1], p);
      if (!want || !near([s[1], s[2]], want)) bad.push('card ' + p.n + ': ' + s.slice(1, 3) + ' want ' + (want || []).map(v => v.toFixed(1))); else seen.card++;
    }
    for (const sh of QS) for (const [id, q] of Object.entries(sh)) for (const key of ['s', 't']) {   // quest pages: spot, continent pin, Guide's words
      const w = q[key]; if (!w || w.k !== 'n' || w.x == null || !w.um) continue;
      const p = byId[w.id] && byId[w.id].n === w.n ? byId[w.id] : null;
      if (!p) { if (offm(w.x, w.y)) stray.push(id + ' ' + w.n + ' ' + w.x + ',' + w.y); continue; }
      const want = zxy(w.um, p), k = CONT[p.c], cp = [(k[3] - p.wy) / (k[3] - k[2]) * 100, (k[1] - p.wx) / (k[1] - k[0]) * 100];
      const words = offm(w.x, w.y) && WH[p.n] ? w.sea === WH[p.n].where : !offm(w.x, w.y) || !WH[p.n];
      if (!near([w.x, w.y], want) || !w.pin || !near([w.pin[3], w.pin[4]], cp, 0.05) || !words) bad.push('quest ' + id + ' ' + key + ' ' + p.n + ': ' + [w.x, w.y] + ' pin ' + (w.pin || []).slice(3) + ' sea ' + !!w.sea);
      else seen.quest++;
    }
    for (const l of WM.L) for (const pt of (Array.isArray(l[4]) ? l[4] : [])) {   // world map (by name)
      const p = byName[pt[3]]; if (!p) continue;
      const want = zxy(pt[0], p); if (!want) continue;
      if (!near([pt[1], pt[2]], want)) bad.push('world ' + p.n + ': ' + pt.slice(1, 3)); else seen.world++;
    }
    const offAll = ppl.filter(p => { const e = NP.n[p.id], z = e && NP.z[e[3][0][0]]; const xy = z && zxy(z[1], p); return xy && offm(xy[0], xy[1]); });
    const notSea = offAll.filter(p => !/\bsea\b/i.test(p.src || ''));
    !bad.length && !stray.length && !notSea.length && seen.card === ppl.length && seen.quest >= 5 && offAll.some(p => p.n === 'Sebastian Jurgens')
      ? ok('seaspots', '/quest/', `${ppl.length} of the Guide's people at their real spot: ${seen.card} NPC cards, ${seen.quest} quest givers / hand-ins, ${seen.world} world map pins; ${offAll.length} off the zone map (${offAll.map(p => p.n).join(', ')})`)
      : fail('seaspots', '/quest/', JSON.stringify({ bad: bad.slice(0, 6), stray: stray.slice(0, 6), notSea: notSea.map(p => p.n), seen }));
    // the look: Mechanical Romance's hand-in pin sits on the map's edge with an arrow out to sea, the step says where he is
    const pg = await newPage();
    await pg.goto(BASE + 'quest/84137', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => !!document.querySelector('.hq-off')), 10000);
    const r = await pg.evaluate(() => {
      const off = document.querySelector('.hq-off'), st = off && off.closest('.hq-s'), m = st && st.querySelector('.hq-map'), pin = m && m.querySelector('.hq-pin.end');
      if (!pin) return { off: !!off };
      const mr = m.getBoundingClientRect(), pr = pin.getBoundingClientRect(), ar = off.getBoundingClientRect();
      const inside = b => b.left >= mr.left - 1 && b.right <= mr.right + 1 && b.top >= mr.top - 1 && b.bottom <= mr.bottom + 1;
      return { off: true, pin: inside(pr), arrow: ar.top >= mr.top && ar.top <= mr.bottom - 20, rot: off.style.transform, sub: st.querySelector('.hq-st p').textContent,
        fact: (st.querySelector('.hq-sea') || {}).textContent || '', no125: !/\b125\b/.test(st.querySelector('.hq-st').textContent) };
    });
    r.off && r.pin && r.arrow && /rotate\(90/.test(r.rot) && /out at sea/.test(r.sub) && /oil rig out at sea/.test(r.fact) && r.no125
      ? ok('seaspots', '/quest/84137', 'Mechanical Romance: Sebastian Jurgens\' pin on the Tanaris map edge, arrow pointing south, "' + r.fact.slice(0, 60) + '…"')
      : fail('seaspots', '/quest/84137', JSON.stringify(r));
    await pg.hover('.hq-s:has(.hq-off) .hq-hn[data-npc]');
    await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-npc-map .ws-npc-off')), 8000);
    const c = await pg.evaluate(() => { const m = document.querySelector('.ws-npc-map'); return m ? { cap: (m.querySelector('span.s') || {}).textContent || '', arrow: !!m.querySelector('.ws-npc-off') } : null; });
    c && c.arrow && /^Out at sea · 1,1\d0 yd south$/.test(c.cap)
      ? ok('seaspots', '/quest/84137', 'his NPC card: marker on the edge, arrow out, "' + c.cap + '"') : fail('seaspots', '/quest/84137', 'NPC card: ' + JSON.stringify(c));
    await pg.context().close();
  }

  // ---- chain: a quest page lists its whole chain as numbered steps (4 Dec, the doubled name Jun saw) ----
  console.log('chain: quest pages list the chain in order');
  {
    const pg = await newPage();
    const rows = () => pg.evaluate(() => [...document.querySelectorAll('#hqChain .hq-crow')].map(li => ({
      step: li.querySelector('.hq-disc').textContent.trim(), name: li.querySelector('.hq-cn').textContent.trim(),
      part: (li.querySelector('.hq-cpt') || {}).textContent || '', cur: li.classList.contains('cur'), done: li.classList.contains('dn'),
      next: !!li.querySelector('.hq-cnext'), meta: li.querySelector('.hq-cm').textContent, far: li.classList.contains('far'), shown: li.offsetParent !== null })));
    const open = async id => { await pg.goto(BASE + 'quest/' + id, { waitUntil: 'load' }); await until(pg, async () => (await rows()).length > 0, 10000); return rows(); };
    // the bug: The Rise of the Machines listed twice with no order
    let r = await open(4062);
    const rotm = r.length === 3 && r.map(x => x.step).join() === '1,2,3' && r.map(x => x.part).join() === 'Part 1 of 3,Part 2 of 3,Part 3 of 3' && r[1].cur;
    rotm ? ok('chain', '/quest/4062', 'The Rise of the Machines: steps 1, 2, 3, each "Part N of 3", this quest marked') : fail('chain', '/quest/4062', 'rows ' + JSON.stringify(r));
    // never the same name twice without a part number, on a few chains
    for (const id of [4062, 783, 8994, 4061]) {
      r = id === 4062 ? r : await open(id);
      const seen = {}, dup = r.filter(x => !x.part && (seen[x.name] = (seen[x.name] || 0) + 1) > 1);
      !dup.length && r.some(x => x.cur) ? ok('chain', '/quest/' + id, `${r.length} steps, no name twice without a part number`) : fail('chain', '/quest/' + id, `doubled: ${dup.map(x => x.name)}, this quest ${r.some(x => x.cur) ? '' : 'not '}marked`);
    }
    // any order: Elwynn's 5a and 5b; numbers in order with no gaps
    r = await open(783);
    const nums = r.map(x => parseInt(x.step, 10)), gap = nums.some((n, i) => i && (n < nums[i - 1] || n > nums[i - 1] + 1));
    r.some(x => /^\d+a$/.test(x.step)) && r.some(x => /^\d+b$/.test(x.step)) && nums[0] === 1 && !gap ? ok('chain', '/quest/783', 'any-order steps share a number (' + r.map(x => x.step).join(' ') + ')') : fail('chain', '/quest/783', 'steps ' + r.map(x => x.step).join(' '));
    // a long chain folds around this quest, Show all opens it and closes it
    r = await open(8994);
    const vis = r.filter(x => x.shown).length;
    if (r.length > 10 && vis <= 9 && r.find(x => x.cur).shown) {
      await pg.click('.hq-call'); const all = (await rows()).filter(x => x.shown).length;
      await pg.click('.hq-call'); const back = (await rows()).filter(x => x.shown).length;
      all === r.length && back === vis ? ok('chain', '/quest/8994', `long chain shows ${vis} of ${r.length}, Show all opens and closes it`) : fail('chain', '/quest/8994', `Show all gave ${all} of ${r.length}, then ${back}`);
    } else fail('chain', '/quest/8994', `long chain shows ${vis} of ${r.length} rows`);
    // your game file: a done quest gets a tick, the first one not done says Next for you; an Alliance chain stays whole for a Horde file
    await pg.goto(BASE + 'quest/783', { waitUntil: 'load' }); await until(pg, async () => (await rows()).length > 0, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), SINGLE);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => (await rows()).some(x => x.done), 5000); r = await rows();
    r.length === 7 && r[0].done && r[0].step === '' && r[1] && r[1].next ? ok('chain', '/quest/783', 'game file: done quest ticked, the next one says Next for you') : fail('chain', '/quest/783', 'with the game file: ' + JSON.stringify(r.slice(0, 3)));
    // class versions: the file says WARLOCK, so of the 8 class versions of Just Compensation only the Warlock one is left
    await pg.goto(BASE + 'quest/8994', { waitUntil: 'load' });
    await until(pg, async () => (await rows()).filter(x => x.name === 'Just Compensation').length === 1, 8000);
    const jc = (await rows()).filter(x => x.name === 'Just Compensation');
    jc.length === 1 && /Warlock/.test(jc[0].meta) ? ok('chain', '/quest/8994', 'game file: only your class\'s version of a class quest') : fail('chain', '/quest/8994', 'class versions shown: ' + jc.map(x => x.meta).join(' | '));
    pg.errs.length ? fail('chain', '/quest/', pg.errs.join(' | ')) : ok('chain', '/quest/', 'no script errors');
    await pg.context().close();
  }

  // ---- tips: "Good to know" on quest pages (5 Dec, Wowhead idea #1; scripts/quest_tips.py) ----
  console.log('tips: Good to know on quest pages');
  {
    const pg = await newPage();
    const tips = () => pg.evaluate(() => [...document.querySelectorAll('.hq-tips li')].map(li => ({ t: li.textContent.replace(/\s+/g, ' ').trim(),
      cl: [...li.querySelectorAll('.hq-tipcl')].map(e => [e.textContent, e.title, getComputedStyle(e).display]), a: [...li.querySelectorAll('a')].map(a => a.getAttribute('href')), src: li.title })));
    const open = async id => { await pg.goto(BASE + 'quest/' + id, { waitUntil: 'load' }); await until(pg, async () => await pg.evaluate(() => !!document.querySelector('.hq-head')), 10000); return tips(); };
    let r = await open(938);   // Mist: timed and an escort
    r.length === 2 && /^Timed\. You have 9 min after you take it/.test(r[0].t) && r[0].cl.length === 1 && /Classic/.test(r[0].cl[0][1]) && r[0].cl[0][2] === 'inline' && /^Lead Mist safely .* the quest fails/.test(r[1].t)
      ? ok('tips', '/quest/938', 'Mist: timed (9 min, says Classic on hover) and escort lines') : fail('tips', '/quest/938', JSON.stringify(r).slice(0, 400));
    r = await open(1012);      // three named druids: one line, "and" before the last name
    r.length === 1 && /^Only one each of Taneel Darkwood, Uthil Mooncall and Mavoris Cloudsbreak\. If someone just killed one, it comes back in about 5 min\.$/.test(r[0].t)
      ? ok('tips', '/quest/1012', 'Insane Druids: one line for the three single spawns') : fail('tips', '/quest/1012', JSON.stringify(r).slice(0, 400));
    r = await open(568);       // same raptors as Raptor Mastery: a working link
    const link = r.flatMap(x => x.a).find(h => /^\/quest\/195\//.test(h || ''));
    link ? ok('tips', '/quest/568', 'The Defense of Grom\'gol links Raptor Mastery (same monsters)') : fail('tips', '/quest/568', JSON.stringify(r).slice(0, 400));
    if (link) { await pg.click('.hq-tips a[href^="/quest/195/"]'); await until(pg, async () => /Raptor Mastery/.test(await pg.title()), 10000);
      /Raptor Mastery/.test(await pg.title()) ? ok('tips', '/quest/195', 'the link opens that quest') : fail('tips', '/quest/195', 'opened ' + await pg.title()); }
    r = await open(783);       // nothing to add: no empty box
    !r.length && !(await pg.$('.hq-tips')) ? ok('tips', '/quest/783', 'no Good to know box when there is nothing to say') : fail('tips', '/quest/783', 'box shown: ' + JSON.stringify(r).slice(0, 200));
    const bad = [];   // (843, not 1116: Dream Dust in the Swamp names whelps of its own level since 23 Dec, so its "5 above this quest" is gone on purpose)
    for (const id of [7903, 843, 553, 1221, 309, 5321]) { r = await open(id); if (!r.length || r.some(x => /NaN|undefined|null|\[object/.test(x.t) || !/^(From |Checked by hand)/.test(x.src))) bad.push(id + ': ' + JSON.stringify(r).slice(0, 160)); }
    !bad.length ? ok('tips', '/quest/', 'drop, level, Use and escort lines read cleanly on 6 quests, each says its source on hover') : fail('tips', '/quest/', bad.join(' | '));
    await pg.setViewportSize({ width: 390, height: 844 }); await open(843);
    const ov = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ov <= 0 ? ok('tips', '/quest/843', 'fits a phone') : fail('tips', '/quest/843', 'page is ' + ov + ' px too wide on a phone');
    pg.errs.length ? fail('tips', '/quest/', pg.errs.join(' | ')) : ok('tips', '/quest/', 'no script errors');
    await pg.context().close();
  }

  // ---- items: item and recipe pages (5 Dec, wowf.io ideas 4 and 5) ----
  console.log('items: item and recipe pages, their lists, upgrade and known recipe from your game file');
  {
    // item names (board 5 Dec, after "test" took High Test Eternium Fishing Line): db_pages.py lists every item it leaves out that
    // Blizzard's Forever item data or the auction house has; each must carry a dev marker, never just a plain word
    {
      const DR = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/dropped-items.json'), 'utf8')).items;
      const DEV = /<[A-Z]{2,}>|^\[|\bNYI\b|REUSEME|DEPRECATED|^Deprecated\b|\bPlaceholder\b|\bUNUSED\b|^Unused\b|\((test|old)\)|^zz|\bPH\b|\bQA\b|\bDEV\b|\bDNT\b|\bTMP\b|^OLD\b|^Monster - |\btest\b|^\d+ (Green|Blue|Epic|Purple)\b|^Template Item$/i;
      const bad = (DR || []).filter(r => !DEV.test(r[1] || '') || /^High Test\b/i.test(r[1]));
      const I71 = JSON.parse(fs.readFileSync(path.join(ROOT, 'item/data/i71.json'), 'utf8'));
      DR && !bad.length && I71[19971] ? ok('items', 'scripts/data/dropped-items.json', `${DR.length} items left out, every one a dev entry ("Test Fire Sword", "Monster - Torch", "DEPRECATED ITEM"); High Test Eternium Fishing Line has its page`)
        : fail('items', 'scripts/data/dropped-items.json', 'a real item is left out: ' + JSON.stringify({ bad: bad.slice(0, 8), fishingLine: !!I71[19971] }));
    }
    const pg = await newPage(), txt = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, sel);
    {   // 23 Dec: "Found in 3" stood over two rows, and the two side dots changed places from row to row
      const bad = [];
      for (const p of ['item/14047/runecloth/', 'item/2776/gold-ore/', 'item/2589/linen-cloth/']) {
        await pg.goto(BASE + p, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('.hd-box').length > 1), 10000);
        bad.push(...(await pg.evaluate(() => {
          const o = []; let dots = '';
          for (const b of document.querySelectorAll('.hd-box')) {
            const h = b.querySelector('h3'), n = +((h.querySelector(':scope > span:not(.hd-hr)') || {}).textContent || '').replace(/,/g, ''), li = b.querySelectorAll('.hd-rows > li').length;
            if (n && li && n !== li && !/listed|highest chances/.test(b.textContent + (/^Dropped by/.test(h.textContent) ? (document.querySelector('.hd-intro') || {}).textContent : ''))) o.push(h.textContent.trim() + ' over ' + li + ' rows');
            for (const d of b.querySelectorAll('.hd-fds')) if (d.children.length === 2) { const k = [...d.children].map(x => x.className + getComputedStyle(x).backgroundColor).join(); if (dots && k !== dots) o.push('the side dots change places in "' + h.textContent.trim() + '"'); dots = k; }
          }
          return document.querySelector('.hd-box .hd-rows') ? o : ['no lists on the page'];
        })).map(x => p + ': ' + x));
      }
      bad.length ? fail('items', '/item/14047/', bad.join('; ')) : ok('items', '/item/14047/', 'the number over a list is its rows, and Horde stands before Alliance in every row');
    }
    const count = () => pg.evaluate(() => { const b = [...document.querySelectorAll('.hq-cnt b')].find(b => /^[\d,.\s]+$/.test(b.textContent)); return b ? +b.textContent.replace(/\D/g, '') : 0; });
    // an item page: tooltip, sources and uses, the address gets its name
    await pg.goto(BASE + 'item/4306', { waitUntil: 'load' }); await until(pg, async () => !!await txt('.hd-tt'), 10000);
    const tt = await txt('.hd-tt'), h2 = await pg.evaluate(() => [...document.querySelectorAll('.hd-box h3')].map(h => h.firstChild.textContent.trim()));
    /^Silk Cloth/.test(tt) && /Sell Price/.test(tt) && h2.includes('Dropped by') && h2.includes('Used to make') && /\/item\/4306\/silk-cloth$/.test(pg.url())
      ? ok('items', '/item/4306', `Silk Cloth: tooltip, ${h2.length} sections, address named`) : fail('items', '/item/4306', `tooltip "${tt.slice(0, 40)}", sections ${h2.join(', ')}, address ${pg.url()}`);
    // tooltips match the game's own (5 Dec): weapon damage range, durability, "+X" green stats, "Attack Power Vs" stats, ranged hit
    for (const [id, want] of [[273033, [/28 - 43 Damage/, /\+8 Attack Power(?! Vs)/, /\+9 Attack Power Vs Humanoids/]],
                              [18388, [/73 - 111 Damage/, /Equip: Improves your chance to hit with ranged weapons by 1\.0%/]],
                              [1200, [/Durability 35 \/ 35/]]]) {
      await pg.goto(BASE + 'item/' + id, { waitUntil: 'load' }); await until(pg, async () => !!await txt('.hd-tt'), 10000);
      const t = await txt('.hd-tt'), miss = want.filter(r => !r.test(t));
      !miss.length ? ok('items', '/item/' + id, `tooltip matches the game (${want.length} line${want.length > 1 ? "s" : ""} checked)`) : fail('items', '/item/' + id, `missing ${miss.join(', ')} in "${t.slice(0, 160)}"`);
    }
    // trainer recipes show Forever's own trainer price (What's Training data, board order 5 Dec), not a Classic guess
    await pg.goto(BASE + 'recipe/10001', { waitUntil: 'load' }); await until(pg, async () => !!await txt('b[title^="Trainer price"]'), 10000);
    { const m = await txt('b[title^="Trainer price on Forever"]'), cl = await txt('b[title^="Trainer price from Classic"]');
      /^1\s*g?\s*50\s*s?$/.test(m) && !cl ? ok('items', '/recipe/10001', 'Big Black Mace: Forever trainer price 1g 50s, no Classic tag') : fail('items', '/recipe/10001', `Forever "${m}", Classic "${cl}"`); }
    // recipe page polish (board 5 Dec, wowf.io gaps): the game's profession art behind the title, a "Learn it" line, Tradeable,
    // the dropper's own map card on the page, and Common item names readable in the light theme
    await pg.goto(BASE + 'recipe/1250793', { waitUntil: 'load' }); await until(pg, async () => !!await pg.$('.hd-mapbox .ws-npc-map'), 10000);
    { const r = await pg.evaluate(() => { const h = document.querySelector('.hd-rec .hq-head'), bg = getComputedStyle(h, '::before').backgroundImage;
        document.documentElement.setAttribute('data-theme', 'light'); const c = getComputedStyle(document.querySelector('.hd-makes .hd-il')).color; document.documentElement.removeAttribute('data-theme');
        return { art: /prof-art\/alchemy\.webp/.test(bg), learn: (document.querySelector('.hd-learn') || {}).textContent || '', map: !!document.querySelector('.hd-mapbox .ws-npc-map'), lightName: c }; });
      r.art && /Recipe drops from 2 monsters in Teldrassil and Durotar/.test(r.learn) && /Tradeable/.test(r.learn) && r.map && r.lightName !== 'rgb(255, 255, 255)'
        ? ok('items', '/recipe/1250793', 'Elixir of Minor Spirit: Alchemy art, "Learn it" line, Tradeable, the dropper\'s map on the page, names readable in light') : fail('items', '/recipe/1250793', JSON.stringify(r)); }
    // any drop row switches the map card, and the picked row is marked (board 5 Dec)
    { const rows = await pg.$$('.hd-pair .hd-pk'); if (rows.length > 1) { await rows[0].click(); await pg.waitForTimeout(150); }
      const sw = await pg.evaluate(() => ({ on: (document.querySelector('.hd-pk.on .hd-np, .hd-pk.on .hd-np0') || {}).textContent, h: document.querySelector('.hd-mapbox h3').textContent }));
      sw.on && sw.h === 'Where to find ' + sw.on ? ok('items', '/recipe/1250793', `clicking a drop row shows its card ("${sw.h}")`) : fail('items', '/recipe/1250793', JSON.stringify(sw)); }
    // starter recipes say so from the game's own data (SkillLineAbility AcquireMethod 1)
    await pg.goto(BASE + 'recipe/3275', { waitUntil: 'load' }); await until(pg, async () => !!await txt('.hd-learn'), 10000);
    { const l = await txt('.hd-learn'); /Comes with Apprentice First Aid/.test(l) ? ok('items', '/recipe/3275', 'Linen Bandage: "Comes with Apprentice First Aid"') : fail('items', '/recipe/3275', l); }
    // a recipe page says where its recipe item comes from (23 Dec: 243 said nothing of the world drop, 34 of them named no source at all: "Recipe item")
    for (const [i, line, body, no] of [['16725', /drops from any of \d+ monsters, mostly level 5\d–6[0-3]/, /World drop: any of \d+ monsters, mostly level 5\d–6[0-3]/, /don't know/], ['3500', /any of \d+ monsters/, /World drop[^]*Comes in/, /don't know/],
      ['11454', /is made with Engineering 200/, /The recipe item is crafted\s*Inlaid Mithril Cylinder Plans/, /don't know/], ['1266943', /we don't know where it comes from yet/, /We don't know where the recipe item comes from yet/, /World drop/]]) {
      await pg.goto(BASE + 'recipe/' + i, { waitUntil: 'load' }); await until(pg, async () => !!await txt('.hd-learn') && !!await txt('#hd-learn + .hd-grid'), 10000);
      const l = await txt('.hd-learn'), b = await txt('#hd-learn + .hd-grid');
      line.test(l) && body.test(b) && !no.test(l + b) ? ok('items', '/recipe/' + i, 'where its recipe comes from: ' + l.replace(/^Learn it\s*/, '').trim().slice(0, 90)) : fail('items', '/recipe/' + i, [l, b.slice(0, 200)].join(' | ')); }
    // a world drop's levels are those of nearly all its monsters (23 Dec, board: one level 10 row made it "level 10-63"; 38 pages said "level 41-9999"); its small print is readable on dark
    { const far = [], top = x => x[2] > 63 || x[1] > x[2]; for (const k of ['item/data', 'recipe/data']) for (const f of fs.readdirSync(path.join(__dirname, '../public', k)).filter(f => /^[ir]\d\d\.json$/.test(f))) for (const [id, x] of Object.entries(JSON.parse(fs.readFileSync(path.join(__dirname, '../public', k, f), 'utf8')))) { const w = (x.src || x.how || {}).wd; if (w && top(w)) far.push(x.n + ' ' + w.join(',')); }
      await pg.goto(BASE + 'recipe/1266943', { waitUntil: 'load' }); await until(pg, async () => !!await pg.$('.hd-foot'), 10000);
      const c = await pg.evaluate(() => { const L = s => { const v = s.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }; return (L(getComputedStyle(document.querySelector('.hd-foot')).color) + .05) / (L('17,14,11') + .05); });
      if (c < 4.5) far.push('the small print under a list is ' + c.toFixed(1) + ':1 on dark'); far.length ? fail('items', '/item/', far.length + ' world drops with a level nobody has: ' + far.slice(0, 5).join('; ')) : ok('items', '/item/', 'world drops name the levels of nearly all their monsters, small print ' + c.toFixed(1) + ':1'); }
    // recipes with no recipe item: a quest or an NPC you talk to, from Classic data (board 5 Dec: Smelt Dark Iron = Gloom'rel)
    await pg.goto(BASE + 'recipe/14891', { waitUntil: 'load' }); await until(pg, async () => !!await txt('.hd-learn'), 10000);
    await until(pg, async () => /Blackrock Depths dungeon/.test(await txt('.hd-mapbox')), 8000);
    { const l = await txt('.hd-learn'), b = await txt('.hd-grid'), m = await txt('.hd-mapbox'), sk = await txt('.hd-skill'), tot = await pg.evaluate(() => [...document.querySelectorAll('.hd-ctot')].map(e => e.textContent).join('|'));
      /Talk to Gloom'rel in Blackrock Depths after the quest The Spectral Chalice, Mining 230/.test(l) && /Taught when you talk to/.test(b) && /Inside the Blackrock Depths dungeon/.test(m)
        && /230 · no skill-up colors known/.test(sk) && !/230.*230/.test(sk) && !/0\s*c?$/.test(tot.split('|')[0]) && /—/.test(tot)
        ? ok('items', '/recipe/14891', "Smelt Dark Iron: talk to Gloom'rel after the quest and Mining 230, his card, one skill number, no 0c total") : fail('items', '/recipe/14891', [l, m.slice(0, 60), sk, tot].join(' | ')); }
    await pg.goto(BASE + 'recipe/9972', { waitUntil: 'load' }); await until(pg, async () => !!await txt('.hd-learn'), 10000);
    { const l = await txt('.hd-learn'); /Reward from the quest The Mithril Kid/.test(l) && await pg.$('.hd-grid a.hd-ql') ? ok('items', '/recipe/9972', 'Ornate Mithril Breastplate: quest reward, linked') : fail('items', '/recipe/9972', l); }
    // a mob that drops a recipe has a map card (mob cards file), and rows with no spot are not clickable
    await pg.goto(BASE + 'recipe/1255134', { waitUntil: 'load' }); await until(pg, async () => /Inside the/.test(await txt('.hd-mapbox')), 10000);
    { const r = await pg.evaluate(() => ({ map: /Inside the .* dungeon/.test(document.querySelector('.hd-mapbox').textContent), bad: [...document.querySelectorAll('.hd-pk')].filter(li => !li.querySelector('.hd-np')).length, ns: document.querySelectorAll('.hd-nospot').length }));
      r.map && !r.bad ? ok('items', '/recipe/1255134', `dungeon dropper's card says which dungeon, ${r.ns} row(s) marked "no spot known", none of them clickable`) : fail('items', '/recipe/1255134', JSON.stringify(r)); }
    // no "trainer" label without evidence (Forever trainer list or Classic trainer data), across every recipe (board 5 Dec)
    { const bad = [], dir = path.join(ROOT, 'recipe', 'data');
      for (const f of fs.readdirSync(dir).filter(f => /^r\d+\.json$/.test(f))) for (const [id, r] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))) if (r.how && r.how.t === 'trainer' && !r.how.ev) bad.push(id + ' ' + r.n);
      !bad.length ? ok('items', '/recipe/', 'every "trainer" recipe has trainer evidence') : fail('items', '/recipe/', `${bad.length} unproven trainer labels: ${bad.slice(0, 5).join(', ')}`); }
    // columns of "Where to get it" never overlap or spill (board review 5 Dec: Dropped by ran over Found in), at 1280 and 1440
    for (const w of [1280, 1440]) {
      await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(200);
      const bad = await pg.evaluate(() => {
        const out = [];
        document.querySelectorAll('.hd-grid').forEach(g => {
          const bs = [...g.children].map(b => [b, b.getBoundingClientRect()]);
          bs.forEach(([b, r], i) => {
            bs.slice(i + 1).forEach(([b2, r2]) => { if (r.left < r2.right - 1 && r2.left < r.right - 1 && r.top < r2.bottom - 1 && r2.top < r.bottom - 1) out.push(b.querySelector('h3').textContent + ' over ' + b2.querySelector('h3').textContent); });
            b.querySelectorAll('li, p').forEach(li => { const lr = li.getBoundingClientRect(); if (lr.right > r.right + 1) out.push(b.querySelector('h3').textContent + ' spills'); });
            b.querySelectorAll('.hd-pc').forEach(pc => { const pr = pc.getBoundingClientRect(), lr = pc.parentNode.getBoundingClientRect(); if (pr.right > lr.right + 1 || pr.left < lr.left - 1) out.push(b.querySelector('h3').textContent + ' chance cut off'); });
          });
        });
        return [...new Set(out)];
      });
      bad.length ? fail('items', '/item/4306', `at ${w}px: ${bad.slice(0, 3).join(', ')}`) : ok('items', '/item/4306', `at ${w}px the source columns don't overlap`);
    }
    await pg.setViewportSize({ width: 1440, height: 900 });
    const dup = await pg.evaluate(() => { const n = [...document.querySelectorAll('.hd-box .hd-ql')].map(a => a.textContent); return n.length - new Set(n).size; });
    dup === 0 ? ok('items', '/item/4306', 'the same quest at several givers shows once') : fail('items', '/item/4306', dup + ' repeated quest rows');
    // five small look fixes (designer 23 Dec): a round dot on the price chart, the order of a drop list said, whole lists, a profession in the middle of its icons
    { const src = fs.readFileSync(path.join(__dirname, '../public/assets/db.js'), 'utf8'), bad = [];
      if (/preserveAspectRatio="none"[^;]*<circle/.test(src)) bad.push('a circle inside a stretched drawing');
      for (const w of [1440, 390]) {
        await pg.setViewportSize({ width: w, height: 900 }); await pg.goto(BASE + 'item/4304', { waitUntil: 'load' }); await until(pg, () => pg.$('.hd-rgs .hd-ri'), 10000);
        const r = await pg.evaluate(() => { const R = e => e.getBoundingClientRect(), mid = e => (R(e).top + R(e).bottom) / 2, out = [];
          document.querySelectorAll('.hd-cpt i').forEach(i => { if (Math.abs(R(i).width - R(i).height) > 0.6) out.push('a dot of ' + R(i).width + ' x ' + R(i).height); });
          const o = document.querySelector('.hd-drop .hd-ord'); if (!o || !/^Elites count half/.test(o.title)) out.push('Dropped by does not say its order');
          const fr = document.querySelector('.hd-vend .hd-fair'); if (!fr || !/Elwynn Forest|Mulgore|while the fair/.test(fr.title) || [...document.querySelectorAll('.hd-gl')].some(a => /vendor/.test(a.textContent))) out.push('Lhara is only there while the Darkmoon Faire is: ' + (fr ? fr.title : 'not said'));
          if (innerWidth > 900) document.querySelectorAll('.hd-rg').forEach(g => { const d = mid(g.querySelector('.hd-rgh b')) - mid(g.querySelector('.hd-ri')); if (Math.abs(d) > 1) out.push(g.querySelector('b').textContent + ' stands ' + d.toFixed(1) + ' px beside its icons'); });
          const n = +(document.querySelector('.hd-rgs').closest('.hd-box').querySelector('h3 span') || {}).textContent, all = [...document.querySelectorAll('.hd-rgh i')].reduce((a, i) => a + +i.textContent, 0), ic = document.querySelectorAll('.hd-rgs .hd-ri').length;
          if (n !== all || n !== ic) out.push(`Used to make ${n}, its professions ${all}, its icons ${ic}`);
          const pc = [...document.querySelectorAll('.hd-rows .hd-il ~ .hd-pc')].filter(e => e.offsetWidth).map(e => Math.round(R(e).right)); if (new Set(pc).size > 1) out.push('Comes in: chances not in one column: ' + pc.join());
          document.querySelectorAll('.hd-ql ~ .hd-rt').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) out.push('cut: ' + e.textContent); });
          return out; });
        r.forEach(t => bad.push(w + ' px: ' + t));
      }
      await pg.setViewportSize({ width: 1440, height: 900 });
      // "25 of 26 listed": a list with only a few more rows is whole
      let few = 0; for (const f of fs.readdirSync(path.join(__dirname, '../public/item/data')).filter(f => /^i\d\d\.json$/.test(f))) for (const x of Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '../public/item/data', f), 'utf8')))) { const c = x.src || {}; for (const [k, n] of [['d', 'dn'], ['sk', 'skn'], ['v', 'vn']]) if (c[k] && c[k].length >= 15 && c[n] > c[k].length && c[n] - c[k].length < 6) few++; const u = x.use || {}; if (u.r && u.rn !== u.r.length) few++; }
      if (few) bad.push(few + ' lists leave out only a few rows');
      bad.length ? fail('items', '/item/4304', bad.slice(0, 6).join('; ')) : ok('items', '/item/4304', 'round chart dot, "best first", whole lists, professions beside their first row of icons, chances in one column'); }
    // the Items list: filters in the address, kept after a reload, a name finds the item
    await pg.goto(BASE + 'item/', { waitUntil: 'load' }); await until(pg, async () => await count() > 15000, 15000);
    const all = await count();
    all > 15000 ? ok('items', '/item/', `${all} items listed`) : fail('items', '/item/', `list shows ${all} items`);
    await pg.click('#hqFlt [data-c="2"]'); await until(pg, async () => await count() < all);
    const wp = await count(), wty = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.ty')].slice(0, 20).map(t => t.textContent));
    wp > 500 && wp < all / 3 && /[?&]c=2\b/.test(pg.url()) && wty.length === 20 && wty.every(t => /Hand|Ranged|Thrown/.test(t)) ? ok('items', '/item/', `Weapons: ${wp} items`) : fail('items', '/item/', `Weapons gave ${wp} (${wty.slice(0, 3)}) at ${pg.url()}`);
    await pg.reload({ waitUntil: 'load' }); await until(pg, async () => await count() > 0, 15000);
    await count() === wp ? ok('items', '/item/', 'filters stay after a reload') : fail('items', '/item/', `after a reload ${await count()} items`);
    await pg.goto(BASE + 'item/', { waitUntil: 'load' }); await until(pg, async () => await count() > 15000, 15000);
    await pg.fill('#hqFlt .hq-find input', 'linen cloth'); await until(pg, async () => await count() < 50);
    const ln = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.nm a')].map(a => a.textContent));
    ln.includes('Linen Cloth') ? ok('items', '/item/', 'typing a name finds Linen Cloth') : fail('items', '/item/', 'typing "linen cloth" gave ' + ln.slice(0, 3).join(', '));
    // stat and dungeon filters (5 Dec, after wowf.io): Armor + Intellect + Spell Power from Scarlet Monastery: Library
    await pg.goto(BASE + 'item/?c=4&dg=' + encodeURIComponent('Scarlet Monastery: Library'), { waitUntil: 'load' }); await until(pg, async () => await count() > 0, 15000);
    const lib = await count();
    await pg.click('#hqFlt [data-stt]'); await pg.click('#hqFlt [data-st="2"]'); await pg.click('#hqFlt [data-st="32"]');
    await until(pg, async () => await count() < lib);
    const stn = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.nm a')].map(a => a.textContent)), sum = await txt('#hqFlt .hd-stf');
    lib > 5 && stn.includes('Beguiler Robes') && stn.length < lib && /[?&]st=34\b/.test(pg.url()) && /Has Intellect, Spell Power/.test(sum)
      ? ok('items', '/item/', `Dungeon Scarlet Monastery: Library ${lib} armor, with Intellect + Spell Power ${stn.length}: ${stn.join(', ')}`) : fail('items', '/item/', `dungeon ${lib}, stats gave ${stn.slice(0, 4)} "${sum}" at ${pg.url()}`);
    { const cover = await pg.evaluate(() => { const r = document.querySelector('#hdStRow').getBoundingClientRect(), h = document.querySelector('#hqList thead').getBoundingClientRect(), o = document.querySelector('#hqFlt [data-dg] option:checked'); return { gap: h.top - r.bottom, short: o.textContent }; });
      cover.gap > 0 && cover.short === 'SM: Library' ? ok('items', '/item/', `stats row sits above the list header (${Math.round(cover.gap)}px), dungeon shows "SM: Library"`) : fail('items', '/item/', `stats row ${JSON.stringify(cover)}`); }
    // your game file: known recipe ticked, skill marked, upgrade against what you wear (Soldier's Wristguards on the wrist)
    await pg.goto(BASE + 'recipe/2385', { waitUntil: 'load' }); await until(pg, async () => !!await txt('.hd-cost'), 10000);
    const cost = await pg.evaluate(() => document.querySelectorAll('.hd-crows li').length);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), GEAR);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    const known = await until(pg, async () => /You know this recipe/.test(await txt('#hdKnown')), 6000), skw = await txt('#hdSkill');
    cost === 2 && known && /Your skill 300: gray/.test(skw) && await pg.evaluate(() => !!document.querySelector('.hd-me'))
      ? ok('items', '/recipe/2385', 'Brown Linen Vest: 2 reagents, known recipe ticked, your skill on the bar') : fail('items', '/recipe/2385', `reagents ${cost}, known ${known}, skill "${skw}"`);
    await pg.goto(BASE + 'item/4045', { waitUntil: 'load' });
    const up = await until(pg, async () => /(better than|big upgrade over) Soldier's Wristguards/i.test(await txt('#hdUp')), 8000);
    up ? ok('items', '/item/4045', 'Upgrade for you: better than the worn wrist item') : fail('items', '/item/4045', 'upgrade panel says "' + await txt('#hdUp') + '"');
    // (designer 22 Dec: the verdict is the first card at the right on every item page, also over an auction house price; it
    // stood alone under the tooltip of the Ranger Bow, a bow no Warlock can use)
    await pg.goto(BASE + 'item/3021', { waitUntil: 'load' });
    await until(pg, async () => /Upgrade for you/.test(await txt('#hdUp')) && /Auction|price/i.test(await txt('#hdPrice')), 10000);
    const col = await pg.evaluate(() => { const q = s => { const e = document.querySelector(s); return e && e.getBoundingClientRect(); }, u = q('#hdUp .hd-up'), p = q('#hdPrice'), t = q('.hd-tcol'); return u && p && t ? { u: [u.left, u.top, u.bottom], p: [p.left, p.top], t: [t.right, t.top] } : null; });
    col && Math.abs(col.u[0] - col.p[0]) < 2 && col.u[2] <= col.p[1] && (col.u[0] < col.t[0] || Math.abs(col.u[1] - col.t[1]) < 2)
      ? ok('items', '/item/3021', '"Upgrade for you?" is the first card at the right, over the price') : fail('items', '/item/3021', `the verdict's place: ${JSON.stringify(col)}`);
    await pg.goto(BASE + 'item/6550', { waitUntil: 'load' });
    const mail = await until(pg, async () => /can't wear Mail/.test(await txt('#hdUp')), 8000);
    mail ? ok('items', '/item/6550', 'a Warlock is told Mail is not for them') : fail('items', '/item/6550', 'upgrade panel says "' + await txt('#hdUp') + '"');
    // shields too (5 Dec, seen by the website thread: a Warlock was offered Invading Marine's Shield as "better than an empty slot")
    await pg.goto(BASE + 'item/284322', { waitUntil: 'load' });
    const shield = await until(pg, async () => /can't use shields/.test(await txt('#hdUp')), 8000);
    shield ? ok('items', '/item/284322', 'a Warlock is told shields are not for them') : fail('items', '/item/284322', 'upgrade panel says "' + await txt('#hdUp') + '"');
    // Best gear by level (wowf.io idea 11): your class, level and faction from the game file, only gear you can wear and get
    // by then, "you wear" against your worn item, other classes and levels, Gear by source lights its pieces, back to the list
    {
      const brows = () => pg.evaluate(() => [...document.querySelectorAll('#hqList tbody tr:not(.none)')].map(t => ({ id: +((t.querySelector('td.nm a') || {}).href || '').replace(/.*\/item\/(\d+).*/, '$1'),
        slot: t.querySelector('td.sl').textContent, lv: +t.querySelector('td.lv').textContent, you: (t.querySelector('td.you') || {}).textContent || '', yt: (t.querySelector('td.you a') || {}).title || '', dim: t.classList.contains('dim') })));
      const idx = await pg.evaluate(() => fetch('/item/data/index.json').then(r => r.json()).then(d => d.i));
      await pg.goto(BASE + 'item/?v=best', { waitUntil: 'load' }); await until(pg, async () => (await brows()).length > 10 && !!await txt('#hqList td.you'), 15000);
      let r = await brows(), who = await txt('#hqList .hq-cnt b');
      const armorOk = (rows, maxS) => rows.every(x => { const v = idx[x.id]; return v && !(v[5] === 4 && v[6] >= 1 && v[6] <= 4 && v[6] > maxS); });   // [.., class, subclass, ..]
      const wrist = r.find(x => x.slot === 'Wrist');
      /Warlock, level 40, Horde/.test(who) && r.length >= 16 && r.every(x => x.lv <= 40) && armorOk(r, 1) && wrist && /Soldier's Wristguards/.test(wrist.yt)
        ? ok('items', '/item/?v=best', `${who}: ${r.length} slots, all cloth and level 40 or lower, wrist set against Soldier's Wristguards (${wrist.you})`)
        : fail('items', '/item/?v=best', `"${who}" ${r.length} rows, levels ${r.map(x => x.lv)}, wrist ${JSON.stringify(wrist)}`);
      // the item page prints the same upgrade as Best gear for the same item and file (board, 5 Dec; in percent from 22 Dec)
      if (wrist && /^(\+\d+%|big upgrade)$/.test(wrist.you.trim())) {
        const p3 = await pg.context().newPage();
        await p3.goto(BASE + 'item/' + wrist.id, { waitUntil: 'load' });
        await until(p3, () => p3.evaluate(() => !!document.querySelector('#hdUp .hd-upl')), 8000);
        const lab = await p3.evaluate(() => (document.querySelector('#hdUp .hd-upl') || {}).textContent || '');
        lab.toLowerCase() === wrist.you.trim() ? ok('items', '/item/' + wrist.id, `item page and Best gear print the same upgrade (${lab})`) : fail('items', '/item/' + wrist.id, `item page "${lab}", Best gear "${wrist.you.trim()}"`);
        await p3.close();
      } else fail('items', '/item/?v=best', `wrist "you wear" is not a gain in percent: ${wrist && wrist.you}`);
      const yw = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.you')].map(t => t.textContent.trim()));
      const chips = await pg.evaluate(() => document.querySelectorAll('#hdBsrc .hd-bp').length), more = await txt('#hdBsrc [data-more]');
      yw.every(t => /^(Best|empty slot|big upgrade|\+\d+%)$/.test(t)) && chips <= 5 && (!more || /^and \d+ more$/.test(more)) ? ok('items', '/item/?v=best', `"you wear" shows only Best, +percent or empty slot (${[...new Set(yw)].slice(0, 4).join(', ')}); Gear by source ${chips} chips ${more}`)
        : fail('items', '/item/?v=best', `you wear ${yw.slice(0, 6)}, ${chips} source chips, "${more}" (a count reads "and N more", never "+N")`);
      // the best wrist piece in your bags: Best gear says "▲ equip it", and its item page says where it is (board, 5 Dec)
      if (wrist) {
        const f = OWNF('b'); fs.writeFileSync(f, withBags(gearText(1795000100), [wrist.id]));
        await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
        await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), f);
        await until(pg, async () => / loaded/.test(await toastText(pg))); await pg.keyboard.press('Escape');
        const wy = async () => ((await brows()).find(x => x.slot === 'Wrist') || {}).you || '';
        await until(pg, async () => /equip it/.test(await wy()), 8000);
        const wv = (await wy()).trim(), p3 = await pg.context().newPage();
        await p3.goto(BASE + 'item/' + wrist.id, { waitUntil: 'load' });
        await until(p3, () => p3.evaluate(() => !!document.querySelector('#hdUp .hd-ownup')), 8000);
        const iv = await p3.evaluate(() => (document.querySelector('#hdUp .hd-ownup') || {}).textContent || '');
        await p3.close();
        const p4 = await pg.context().newPage(); let gv = '';
        try {
          await p4.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await p4.waitForTimeout(1500); await p4.setInputFiles('#gearfile', f);
          const gopt = () => p4.evaluate(id => { const o = document.querySelector('#slot-wrist .opt[data-cid="' + id + '"]'); return o ? o.textContent.replace(/\s+/g, ' ') : ''; }, String(wrist.id));
          await until(p4, async () => /equip it/.test(await gopt()), 8000); gv = await gopt();
        } catch (e) { gv = 'error ' + e.message.slice(0, 80); }
        await p4.close();
        wv === '▲ equip it' && iv === 'You have one in your bags. Equip it.' && /In your bags/.test(gv) && /equip it/.test(gv) && /I equipped it/.test(gv)
          ? ok('items', '/item/?v=best', `one file, one item in your bags, three pages: Best gear "${wv}", item page "${iv}", Gear upgrades wrist list "In your bags … equip it"`) : fail('items', '/item/?v=best', JSON.stringify({ wv, iv, gv: gv.slice(0, 160) }));
      }
      await pg.locator('#hqFlt [data-lv]').fill('20'); await until(pg, async () => /level 20/.test(await txt('#hqList .hq-cnt b')));
      r = await brows();
      r.every(x => x.lv <= 20) && /[?&]lv=20\b/.test(pg.url()) ? ok('items', '/item/?v=best', `level 20: every piece by level 20, address keeps it`) : fail('items', '/item/?v=best', `level 20 gave ${r.map(x => x.lv)} at ${pg.url()}`);
      await pg.click('#hqFlt [data-cl="WARRIOR"]'); await until(pg, async () => /Warrior/.test(await txt('#hqList .hq-cnt b')));
      r = await brows();
      const specs = await pg.evaluate(() => [...document.querySelectorAll('#hqFlt [data-sp]')].map(b => b.textContent).join(','));
      specs === 'Arms,Fury,Protection' && armorOk(r, 3) && !await pg.evaluate(() => !!document.querySelector('#hqList td.you')) && r.some(x => x.slot === 'Main hand' || x.slot === 'Two-hand')
        ? ok('items', '/item/?v=best', `Warrior at 20: ${specs}, mail but no plate before 40, no "you wear" for another class`) : fail('items', '/item/?v=best', `warrior specs ${specs}, armor ok ${armorOk(r, 3)}, slots ${r.map(x => x.slot)}`);
      await pg.locator('#hqFlt [data-lv]').fill('45'); await until(pg, async () => /level 45/.test(await txt('#hqList .hq-cnt b')));
      r = await brows();
      r.some(x => idx[x.id] && idx[x.id][5] === 4 && idx[x.id][6] === 4) ? ok('items', '/item/?v=best', 'Warrior at 45 wears plate') : fail('items', '/item/?v=best', 'no plate at 45');
      const pl = await pg.evaluate(() => { const b = document.querySelector('#hdBsrc .hd-bp'); b.click(); return b.dataset.pl; });
      await pg.waitForTimeout(200); r = await brows();
      const lit = r.filter(x => !x.dim).length, nIc = await pg.evaluate(() => document.querySelector('#hdBsrc .hd-bp.sel .hd-bpi').children.length);
      lit === nIc && lit < r.length ? ok('items', '/item/?v=best', `Gear by source: "${pl}" lights its ${lit} pieces`) : fail('items', '/item/?v=best', `source ${pl}: ${lit} lit, chip shows ${nIc}`);
      await pg.click('#hqFlt [data-v=""]'); await until(pg, async () => await count() > 15000, 15000);
      await pg.click('#hqFlt [data-v="best"]'); await until(pg, async () => (await brows()).length > 10, 10000);
      /\/item\/\?v=best/.test(pg.url()) ? ok('items', '/item/?v=best', 'All items and Best gear switch both ways') : fail('items', '/item/?v=best', 'view switch ended at ' + pg.url());
      const xl = await pg.evaluate(() => !!document.querySelector('.ws-pl a[href="/gear-upgrades/"]')), gu = await pg.evaluate(() => fetch('/gear-upgrades/').then(r => r.text()).then(t => t.includes('href="/item/?v=best"')));
      xl && gu ? ok('items', '/item/?v=best', 'Best gear by level and Gear upgrades link to each other') : fail('items', '/item/?v=best', `cross-links: best page ${xl}, gear upgrades ${gu}`);
      // one score for both pages (board 5 Dec): Gear upgrades and the Items pages share /assets/gear-score.js, and score the
      // same items the same, here a staff (stats + weapon DPS) for a Human Holy Priest (racial spirit) and an Arms Warrior
      const cases = [[2042, 'PRIEST', 'holy', 25, 'Human'], [2042, 'WARRIOR', 'arms', 25, 'Orc'], [6550, 'WARLOCK', 'affliction', 40, 'Orc']];
      const mine = await pg.evaluate(cs => Promise.all(cs.map(a => wsScoreOf.apply(null, a))), cases);
      await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => { try { return typeof wsScoreOf === 'function' && wsScoreOf(2042, 'PRIEST', 'holy', 25, 'Human') != null; } catch (e) { return false; } }), 15000);
      const theirs = await pg.evaluate(cs => cs.map(a => wsScoreOf.apply(null, a)), cases);
      mine.every((v, i) => v > 0 && Math.abs(v - theirs[i]) < 0.01) ? ok('items', '/item/', `same score as Gear upgrades: ${mine.map(v => v.toFixed(2)).join(', ')}`) : fail('items', '/item/', `Items ${mine} vs Gear upgrades ${theirs}`);
    }
    // cost to craft takes the cheapest way to each reagent: Bolt of Woolen Cloth made from Wool Cloth when that beats the
    // auction house (board review 5 Dec), and the profit follows (synthetic prices)
    {
      const p2 = await newPage(), t2 = sel => p2.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, sel);
      const asOf = Math.floor(Date.now() / 1000) - 600;
      await p2.route(/\/api\/bliz\?/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: `#${asOf},113,3\ni,2592,500,40,4\ni,2997,9000,5,1\ni,4330,20000,3,1\n` }));
      await p2.goto(BASE + 'recipe/3866', { waitUntil: 'load' });
      await until(p2, async () => /make it/.test(await t2('.hd-cost')), 10000);
      const c = await t2('.hd-cost');
      /Bolt of Woolen Cloth\s*×3\s*make it/.test(c) && /instead of/.test(c) && /Profit per craft/.test(c) ? ok('items', '/recipe/3866', 'cost to craft makes the bolts from Wool Cloth when cheaper, profit shown')
        : fail('items', '/recipe/3866', 'cost card: ' + c.slice(0, 200));
      p2.errs.length ? fail('items', '/recipe/3866', p2.errs.join(' | ')) : 0;
      // never "make it" from a cooldown recipe: Arcanite Bar and Essence of Earth are transmutes, one per cast (board review 5 Dec)
      await p2.unroute(/\/api\/bliz\?/);
      await p2.route(/\/api\/bliz\?/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: `#${asOf},113,6\ni,12359,10,40,4\ni,12363,10,40,4\ni,12360,50000,9,2\ni,7076,9000,9,2\ni,7078,10,9,2\ni,12655,30000,9,2\ni,12799,5000,9,2\ni,12800,5000,9,2\n` }));
      await p2.goto(BASE + 'recipe/16742', { waitUntil: 'load' });
      await until(p2, async () => /Arcanite Bar/.test(await t2('.hd-cost')), 10000);
      const c2 = await t2('.hd-cost');
      /Arcanite Bar\s*×6/.test(c2) && !/Arcanite Bar\s*×6\s*make it/.test(c2) && !/Essence of Earth\s*×6\s*make it/.test(c2) ? ok('items', '/recipe/16742', 'cost to craft never makes Arcanite Bar or Essence of Earth by transmute (cooldown)')
        : fail('items', '/recipe/16742', 'cost card: ' + c2.slice(0, 300));
      // cooldown crafts are in the data with their cooldown (Mooncloth was missing: board review 5 Dec), and the page says it
      const RXI = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipe', 'data', 'index.json'), 'utf8')).r;
      const cdMiss = [[18560, 345600, 'Mooncloth'], [17187, 172800, 'Transmute: Arcanite'], [11479, 3600, 'Transmute: Iron to Gold']].filter(([id, t, n]) => !RXI[id] || RXI[id][0] !== n || RXI[id][11] !== t);
      await p2.goto(BASE + 'recipe/18560', { waitUntil: 'load' }); await until(p2, async () => /once every/.test(await t2('.hd-cd')), 10000);
      const cdt = await t2('.hd-cd');
      // and no vendor price from a seller who only stocks a few (Vi'el sells 2 Felcloth at a time)
      const moon = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipe', 'data', 'r60.json'), 'utf8'))['18560'] || { r: [] };
      const felV = (moon.r.find(a => a[0] === 14256) || [])[5];
      !cdMiss.length && felV === 0 && moon.l === 230 && moon.lc === 250 && /You can make it once every 4 days/.test(cdt) ? ok('items', '/recipe/18560', 'cooldown crafts in the data; Mooncloth: skill ' + moon.l + ', Felcloth not a vendor price, "' + cdt + '"') : fail('items', '/recipe/18560', 'missing or wrong: ' + JSON.stringify(cdMiss) + ' Felcloth vendor ' + felV + ' skill ' + moon.l + ' page: ' + cdt);
      await p2.context().close();
    }
    // the Recipes list: one profession, known recipes ticked
    await pg.goto(BASE + 'recipe/?p=tailoring', { waitUntil: 'load' }); await until(pg, async () => await count() > 0, 10000);
    const tl = await count(), tick = await pg.evaluate(() => [...document.querySelectorAll('#hqList tr.kn td.nm')].map(t => t.textContent.trim()));
    tl > 300 && tl < 600 && tick.includes('Brown Linen Vest') ? ok('items', '/recipe/', `Tailoring: ${tl} recipes, known one ticked`) : fail('items', '/recipe/', `Tailoring gave ${tl}, ticked ${tick.join(', ')}`);
    // scan at a glance (Jun 16 Dec: "too flat, hard to tell apart"): the Skill cell shows the trainer's colours, the one for you lit
    // (Tailoring 300 in the test file: Brown Linen Vest is grey, your mark on its colour bar, a key above the list), and each way to learn has its own icon and colour
    {
      const RXC = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipe', 'data', 'index.json'), 'utf8')).r;
      const noDc = Object.keys(RXC).filter(k => !(Array.isArray(RXC[k][12]) && RXC[k][12].length === 3));
      const sk = await pg.evaluate(() => {
        const row = [...document.querySelectorAll('#hqList tr')].find(r => /Brown Linen Vest/.test(r.textContent)), dk = row && row.querySelector('td.sk .dk');
        return { lit: dk ? [...dk.querySelectorAll('.dkn')].map(e => e.className + ':' + e.textContent) : [], tip: dk ? dk.title : '', bar: dk ? dk.querySelectorAll('.dkb i').length + (dk.querySelector('.dkb em') ? '+you' : '') : '',
          key: (document.querySelector('#hqList .dkey') || {}).textContent || '',
          cols: document.querySelectorAll('#hqList td.sk .dk').length, hw: [...new Set([...document.querySelectorAll('#hqList td.hw span')].map(e => e.className + (e.querySelector('.wf-i') ? '+i' : '')))] };
      });
      !noDc.length && sk.lit.length === 1 && /qc-gry/.test(sk.lit[0]) && /you: 300$/.test(sk.tip) && /gray \d+\+: never/.test(sk.tip) && /^[2-4]\+you$/.test(sk.bar) && /always.*never.*your skill/.test(sk.key) && sk.cols >= 90 && sk.hw.includes('hb1+i') && sk.hw.every(c => /^hb\d\+i$|^hb0$/.test(c))
        ? ok('items', '/recipe/', `skill colours on ${sk.cols} rows, yours lit (${sk.tip}); Learn from icons ${sk.hw.join(' ')}`)
        : fail('items', '/recipe/', 'skill colours: ' + JSON.stringify(sk) + ' index rows without colours: ' + noDc.length);
    }
    pg.errs.length ? fail('items', '/item/', pg.errs.join(' | ')) : pg.missing.length ? fail('items', '/item/', 'missing files: ' + [...new Set(pg.missing)].slice(0, 5).join(', ')) : ok('items', '/item/', 'no script errors, no missing files');
    await pg.context().close();
  }

  // ---- crates: Waylaid Crates (5 Dec, wowf.io idea #10): every crate's bundles, cost today, cheapest, what you have ----
  console.log('crates: Waylaid Crates bundles, prices, your bags, your trade hub');
  {
    const pg = await newPage(), asOf = Math.floor(Date.now() / 1000) - 600;
    // synthetic prices: Copper Ore 30c, Tin Ore 20c, Copper Bar 5s (so making the bar from ore is cheaper)
    await pg.route(/\/api\/bliz\?/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: `#${asOf},113,3\ni,2770,30,40,4\ni,2771,20,40,4\ni,2840,500,10,1\ni,3575,10,40,4\ni,2776,1000,40,4\ni,3577,1300,40,4\n` }));
    const st = () => pg.evaluate(() => {
      const row = id => document.getElementById('wc' + id), tiles = r => r ? [...r.querySelectorAll('.wc-b')].map(b => ({ n: b.querySelector('.wc-bn').textContent, best: b.classList.contains('best'), ready: b.classList.contains('ready'),
        mk: (b.querySelector('.wc-mk') || {}).textContent || '', hv: (b.querySelector('.wc-hv span') || {}).textContent || '' })) : [];
      return { rows: document.querySelectorAll('.wc-t tbody tr').length, ore: tiles(row(248683)), ing: tiles(row(248703)), orePr: ((row(248683) || {}).querySelector && row(248683).querySelector('td.pr') || {}).textContent || '',
        best: [...document.querySelectorAll('.wc-bk')].map(b => b.textContent.replace(/\s+/g, ' ').trim()), steps: document.querySelectorAll('.wc-st').length,
        org: (document.querySelector('.wc-hh b') || {}).textContent || '', map: !!document.querySelector('#wcMap .ws-npc-map'), mine: !!document.querySelector('[data-mine]'),
        tys: [...new Set([...document.querySelectorAll('.wc-t td.cr i')].map(i => i.textContent.split(' · ')[0]))], lvs: [...document.querySelectorAll('.wc-t td.cr i')].map(i => i.textContent.split(' · ')[1]),
        vend: [...document.querySelectorAll('.wc-b')].filter(b => b.querySelector('.wc-mk.v')).map(b => ({ id: +((b.querySelector('a.hq-hn') || {}).pathname || '').replace(/^\/item\/(\d+).*/, '$1'), card: b.querySelector('.hq-card').textContent })), over: document.documentElement.scrollWidth - innerWidth };
    });
    await pg.goto(BASE + 'waylaid-crates/', { waitUntil: 'load' }); await until(pg, async () => (await st()).best.length > 0, 10000);
    let s = await st();
    const tin = s.ore.find(t => t.n === 'Tin Ore') || {}, bar = s.ing.find(t => t.n === 'Copper Bar') || {};
    s.rows === 30 && s.steps === 6 && tin.best && s.ore.filter(t => t.best).length === 1 && /4/.test(s.orePr) && bar.mk === 'make' && /Durotar Supply/.test(s.org) && !s.mine
      ? ok('crates', '/waylaid-crates/', `30 crates; Apprentice Ore cheapest = Tin Ore (${s.orePr.trim()}); Copper Bar made from ore`) : fail('crates', '/waylaid-crates/', JSON.stringify(s).slice(0, 400));
    // vendor prices only from a named seller with unlimited stock; the 1-5 at a time herb sellers never count as "vendor"; levels from the game files
    const CJ = JSON.parse(fs.readFileSync(path.join(ROOT, 'waylaid-crates', 'data', 'crates.json'), 'utf8'));
    const badV = s.vend.filter(v => !CJ.vend[v.id] || !CJ.sold[v.id] || CJ.sold[v.id].lim || !CJ.sold[v.id].w.some(w => v.card.includes('Sold by ' + w[0])));
    const pb = await pg.evaluate(() => { const b = [...document.querySelectorAll('#wc248682 .wc-b')].find(x => x.querySelector('.wc-bn').textContent === 'Peacebloom'); return b ? { v: !!b.querySelector('.wc-mk.v'), card: b.querySelector('.hq-card').textContent } : null; });
    !badV.length && pb && !pb.v && /Vendors sell only a few at a time: Maria Lumere \(Stormwind City\)/.test(pb.card)
      ? ok('crates', '/waylaid-crates/', `vendor price only from a named seller with steady stock (${s.vend.length} tiles); Peacebloom's 1-at-a-time sellers named, not priced`) : fail('crates', '/waylaid-crates/', `bad vendor tiles: ${JSON.stringify(badV).slice(0, 300)} Peacebloom: ${JSON.stringify(pb)}`);
    // a bundle of 10 can't come from a cooldown recipe: Gold Bar is smelted from Gold Ore, not transmuted from Iron Bar
    const gb = await pg.evaluate(() => { const b = [...document.querySelectorAll('.wc-b')].find(x => x.querySelector('.wc-bn').textContent === 'Gold Bar'); return b ? b.querySelector('.hq-card').textContent : ''; });
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'crates_data.py'), '--check'], { encoding: 'utf8' }); g.status ? fail('crates', '/waylaid-crates/', (g.stdout + g.stderr).trim().split('\n').slice(-2).join('; ')) : ok('crates', '/waylaid-crates/', 'who sells a material is what its item page says'); }   // (24 Dec: Copper Tube 2 sellers, its page 23)
    /Make it yourself \(Mining\): 1 Gold Ore each/.test(gb) && !/Iron Bar/.test(gb) ? ok('crates', '/waylaid-crates/', 'Gold Bar made from Gold Ore, never a cooldown transmute') : fail('crates', '/waylaid-crates/', 'Gold Bar card: ' + gb);
    const lvOk = CJ.crates.every((c, i) => s.lvs[i] === 'level ' + c.rl) && s.lvs.includes('level 35');
    lvOk ? ok('crates', '/waylaid-crates/', 'each crate shows its own level from the game files (10 to 35)') : fail('crates', '/waylaid-crates/', 'levels ' + s.lvs.join());
    await until(pg, async () => (await st()).map, 8000); s = await st();
    s.map ? ok('crates', '/waylaid-crates/', 'your trade hub on a map') : fail('crates', '/waylaid-crates/', 'no hub map');
    // phone speed (6 Dec): the data the first screen needs (crates, NPC spots, map list) is preloaded with the page, and each preload is
    // the very file the scripts ask for: one download each, no "preloaded but not used" (a wrong URL or mode would fetch it twice)
    {
      const pre = await pg.evaluate(() => [...document.querySelectorAll('link[rel=preload][as=fetch]')].map(l => ({ u: l.href, co: l.hasAttribute('crossorigin') })));
      const res = await pg.evaluate(() => performance.getEntriesByType('resource').map(e => [e.name, e.initiatorType]));
      const need = ['/waylaid-crates/data/crates.json', '/data/npcs.json', '/level-route/data/maps/mini.json'];
      const bad = need.filter(u => { const p = pre.find(x => x.u.endsWith(u)), r = res.filter(e => e[0].endsWith(u)); return !p || !p.co || r.length !== 1 || r[0][1] !== 'link'; });
      bad.length ? fail('crates', '/waylaid-crates/', 'preloads: ' + JSON.stringify({ bad, pre, res: res.filter(e => /json/.test(e[0])) }).slice(0, 500))
        : ok('crates', '/waylaid-crates/', `first-screen data preloaded and used, one download each (${need.length} files)`);
    }
    // a type and the other faction's hub stay in the address
    await pg.click('[data-ty="5"]'); await pg.click('[data-f="A"]'); await pg.waitForTimeout(300); s = await st();
    s.rows === 4 && s.tys.join() === 'Ingots' && /Azeroth Commerce/.test(s.org) && /[?&]ty=5/.test(pg.url()) && /[?&]f=A/.test(pg.url())
      ? ok('crates', '/waylaid-crates/', 'Ingots only, Alliance hub, kept in the address') : fail('crates', '/waylaid-crates/', `${s.rows} rows ${s.tys} ${s.org} ${pg.url()}`);
    // your game file: bags and bank count, the bundle you can fill is ticked, "Ready to fill" keeps only those crates
    await pg.goto(BASE + 'waylaid-crates/', { waitUntil: 'load' }); await until(pg, async () => (await st()).rows === 30, 10000);
    await openMenu(pg);
    await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), CRATES);
    await until(pg, async () => / loaded/.test(await toastText(pg)));
    await pg.keyboard.press('Escape');
    await until(pg, async () => (await st()).mine, 6000); s = await st();
    const tin2 = s.ore.find(t => t.n === 'Tin Ore') || {}, cu = s.ore.find(t => t.n === 'Copper Ore') || {};
    tin2.ready && tin2.hv === '25/20' && !cu.ready && cu.hv === '5/20' ? ok('crates', '/waylaid-crates/', 'game file: 25/20 Tin Ore ticked, 5/20 Copper Ore from the bank') : fail('crates', '/waylaid-crates/', `Tin ${JSON.stringify(tin2)} Copper ${JSON.stringify(cu)}`);
    await pg.click('[data-mine]'); await pg.waitForTimeout(200); s = await st();
    s.rows === 1 && s.ore.length ? ok('crates', '/waylaid-crates/', 'Ready to fill: only Apprentice Ore') : fail('crates', '/waylaid-crates/', `Ready to fill gave ${s.rows} rows`);
    // phones: nothing wider than the screen
    await pg.click('[data-mine]'); await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(300); s = await st();
    s.over <= 0 ? ok('crates', '/waylaid-crates/', 'phone: nothing wider than the screen') : fail('crates', '/waylaid-crates/', `phone: ${s.over}px too wide`);
    pg.errs.length ? fail('crates', '/waylaid-crates/', pg.errs.join(' | ')) : pg.missing.length ? fail('crates', '/waylaid-crates/', 'missing ' + pg.missing.slice(0, 3)) : ok('crates', '/waylaid-crates/', 'no script errors, no missing files');
    await pg.context().close();
  }

  // ---- craft: Craft finder + Profession leveling: the 9 missing crafts, Mooncloth's cooldown, vendor prices only from unlimited stock (board review 5 Dec) ----
  {
    // 5 Dec (board review): the 9 crafts the data left out are in both tools (scripts/craft_extra.py). Mooncloth says
    // "once every 4 days" and never makes a leveling step; a vendor price counts only where a vendor has unlimited stock
    // (Auctionator remembers limited ones too: Strange Dust), on prices from the page and from your own file.
    const NINE = [18560, 1294289, 1230117, 4508, 1244645, 1244646, 1244647, 1244648, 1231583];
    let p = 'tailoring-finder/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    const f = await pg.evaluate(n => ({ nine: BUILTIN.recipes.filter(r => n.includes(r.sp)).length, lim: BUILTIN.vlim.includes('10940') && !('10940' in BUILTIN.vendor) }), NINE);
    await pg.fill('#q', 'mooncloth'); await pg.waitForTimeout(800);
    const row = await pg.evaluate(() => { const r = [...document.querySelectorAll('#rows tr')].find(tr => { const n = tr.querySelector('.rname span[data-item]'); return n && n.textContent === 'Mooncloth'; }); return r ? r.innerText.replace(/\s+/g, ' ') : ''; });
    f.nine === 9 && f.lim && /once every 4 days/.test(row) && /from Qia \(Everlook/.test(row)
      ? ok('craft', '/' + p, 'the 9 missing crafts are in; Mooncloth: "once every 4 days", pattern from Qia; Strange Dust has no vendor price')
      : fail('craft', '/' + p, JSON.stringify({ f, row: row.slice(0, 160) }));
    pg.errs.length ? fail('craft', '/' + p, pg.errs.join(' | ')) : 0;
    await pg.context().close();
    p = 'profession-leveling/'; pg = await newPage();
    await pg.goto(BASE + p + '#tailoring', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#steps .shead').length > 0), 8000);
    const nine = await pg.evaluate(n => Object.values(DATA.profs).flatMap(x => x.recipes).filter(r => n.includes(r.id)).length, NINE);
    const steps = await pg.evaluate(() => [...document.querySelectorAll('#steps .shead .nm')].map(e => (e.childNodes[0] || {}).textContent || '').map(t => t.trim()));
    // your own Auctionator file says a vendor sold Strange Dust (limited stock), Copper Rod and Simple Wood (unlimited)
    await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('prof-leveling-v1') || '{}'); s.market = { prices: {}, vendor: { '10940': 1, '6217': 1, '4470': 1 }, scan: DATA.scan + 1, items: 3, name: 'Auctionator.lua' }; localStorage.setItem('prof-leveling-v1', JSON.stringify(s)); });
    await pg.goto(BASE + p + '#enchanting', { waitUntil: 'load' }); await pg.reload({ waitUntil: 'load' });   // (a new #hash alone doesn't reload)
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('#shop tr').length > 3), 8000);
    const shop = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#shop tr')].map(tr => [...tr.cells].map(c => c.textContent.trim())).filter(c => c.length > 2).map(c => [c[0], c.join(' ')])));
    const vend = n => /Vendor/.test(Object.entries(shop).find(([k]) => k.startsWith(n))?.[1] || '');
    const has = n => Object.keys(shop).some(k => k.startsWith(n));
    nine === 9 && steps.length && !steps.includes('Mooncloth') && has('Strange Dust') && !vend('Strange Dust') && vend('Copper Rod')
      ? ok('craft', '/' + p, `the 9 crafts are in; no Mooncloth step in ${steps.length} Tailoring steps; your file's vendor price counts for Copper Rod, not for Strange Dust (limited stock)`)
      : fail('craft', '/' + p, JSON.stringify({ nine, moon: steps.includes('Mooncloth'), dust: shop['Strange Dust'], rod: Object.keys(shop).filter(k => /Rod|Dust/.test(k)) }));
    pg.errs.length ? fail('craft', '/' + p, pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }
  // ---- dunmaps: the nine new Forever dungeons show their ground from above (23 Dec: "no map yet"): the picture is there, names of places keep off each other, and the page says boss spots are not known ----
  console.log('dunmaps: the new Forever dungeons have a map');
  { const J = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/data/dungeons.json'), 'utf8')).d, N = J.filter(d => !d.fl.length), bad = N.filter(d => !d.ov).map(d => d.n + ': no map'); let names = 0;
    for (const w of [390, 1280]) { const pg = await newPage(w < 500 ? { viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: 900 } });
      for (const d of N.filter(d => d.ov)) { await pg.goto('about:blank'); await pg.goto(BASE + 'dungeons/#' + d.s, { waitUntil: 'load' }); try { await pg.waitForFunction(() => { const i = document.querySelector('.dgm-map img'); if (i) i.scrollIntoView(); return i && i.complete && i.naturalWidth; }, null, { timeout: 8000 }); } catch (e) {}
        const r = await pg.evaluate(() => { const i = document.querySelector('.dgm-map img'), M = document.querySelector('.dgm-map').getBoundingClientRect(), L = [...document.querySelectorAll('.dgm-pl')], S = [...L.filter(e => e.style.visibility !== 'hidden'), ...document.querySelectorAll('.dgm-in')].map(e => e.getBoundingClientRect()); let hit = 0;
          S.forEach((a, k) => { if (a.left < M.left || a.right > M.right || a.top < M.top || a.bottom > M.bottom) hit++; S.slice(k + 1).forEach(b => { if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hit++; }); });
          return { nw: i && i.naturalWidth, all: L.length, seen: L.filter(e => e.style.visibility !== 'hidden').length, way: document.querySelectorAll('.dgm-in').length, hit, say: document.getElementById('bossSum').textContent, pins: document.querySelectorAll('.dgm-pin').length }; });
        const second = await pg.$('.dgm-fl [data-fl="1"]'); if (!!second !== [].concat(d.ov).length > 1) bad.push(d.n + ' @' + w + ': floors');
        if (second) { await second.click(); const s2 = await pg.waitForFunction(() => { const i = document.querySelector('.dgm-map img'); return i && document.querySelector('.dgm-fl [data-fl="1"].on') && i.naturalWidth === 1002 && !document.querySelector('.dgm-in') && document.querySelectorAll('.dgm-pin').length === 4; }, null, { timeout: 8000 }).catch(() => 0); if (!s2) bad.push(d.n + ' @' + w + ': second floor'); 
          // a place's name never lies on a boss number or on the picked boss's name (23 Dec: "The Dalaran Charter" over number 6)
          for (const n of ['', '3', '7']) { if (n) await pg.evaluate(n => [...document.querySelectorAll('.dgm-pin')].find(p => p.textContent.trim() === n).click(), n); await pg.waitForTimeout(250);
            const c = await pg.evaluate(() => { const P = [...document.querySelectorAll('.dgm-pin')], R = P.map(p => p.getBoundingClientRect()), s = document.querySelector('.dgm-pin.sel'), L = [...document.querySelectorAll('.dgm-pl')].filter(e => e.style.visibility !== 'hidden'), t = R.map(r => [r.left, r.top, r.right, r.bottom, 0]), out = [];
              if (s) { const r = s.getBoundingClientRect(), a = getComputedStyle(s, '::after'), wd = parseFloat(a.width) + 14, h = parseFloat(a.height) + 6, x = (r.left + r.right) / 2 + parseFloat(s.style.getPropertyValue('--dx') || 0), y = s.classList.contains('lb') ? r.bottom + 5 : r.top - 5 - h; t.push([x - wd / 2, y, x + wd / 2, y + h, 1]); }
              const hit = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
              L.forEach(e => { const r = e.getBoundingClientRect(); if (t.some(b => hit([r.left, r.top, r.right, r.bottom], b))) out.push(e.textContent); }); const S = t.find(b => b[4]); if (S && t.some(b => b !== S && hit(b, S))) out.push('the picked name on a number'); return [L.length, out.join(', ')]; });
            if (c[0] < (w < 500 ? 4 : 5) - (n ? 1 : 0) || c[1]) bad.push(d.n + ' @' + w + ' names' + (n && ', boss ' + n) + ': ' + JSON.stringify(c)); } }
        names += r.seen; if (r.nw !== 1002 || r.hit || r.all !== ([].concat(d.ov)[0].pl || []).length || r.way !== (d.me || []).filter(e => e[0] === 1).length || r.seen < r.all - (w < 500 ? 1 : 0) || !(d.b.some(b => b.p) ? /^[1-9] of \d+ marked on the map$/ : /^not marked on the map yet$/).test(r.say) || r.pins !== d.b.filter(b => b.p && b.p[0] === 1).length) bad.push(d.n + ' @' + w + ' ' + JSON.stringify(r)); }
      await pg.context().close(); }
    // two fights the game counts were not on the list, and a quest calls a boss by another name (23 Dec, jj Map's thread)
    for (const [d, b, w] of [['excavation-site-wetlands', 'Highland Horror', /Horrors in the Highland/], ['shapers-terrace', 'King Op', /Rare/], ['city-of-dalaran', 'Arcanic Enigma', /Mana Elemental/]]) if (!N.some(x => x.s === d && x.b.some(y => y.n === b && w.test(y.w)))) bad.push(d + ': ' + b);
    bad.length || N.length < 9 ? fail('dunmaps', '/dungeons/', N.length + ' dungeons, ' + bad.slice(0, 5).join(' | ')) : ok('dunmaps', '/dungeons/', N.length + ' new dungeons with a map, ' + names + ' names of places clear of each other at 390 and 1280 px'); }

  // ---- dunstart: a first visit to Dungeons opens on a dungeon of your route, for both sides (23 Dec: an Orc saw Hall of Thanes under Ironforge, "Not on your route", no map) ----
  { const got = {};
    for (const [race, cls] of [['', ''], ['human', 'mage'], ['troll', 'priest']]) { const pg = await newPage(); if (race) await pg.addInitScript(([race, cls]) => localStorage.setItem('wf-char', JSON.stringify({ race, cls })), [race, cls]);
      await pg.goto(BASE + 'dungeons/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => (document.getElementById('dans') || {}).textContent), 12000); await pg.waitForTimeout(400);
      got[race || 'nobody'] = await pg.evaluate(() => (/On your route/.test(document.getElementById('dhead').textContent) ? '' : 'NOT ON ROUTE ') + location.hash); await pg.context().close(); }
    // on phones every dungeon's name keeps its room beside the icon, also with "On your route at level 12" (one letter a line until 23 Dec)
    for (const w of [320, 390, 430, 820]) { const pg = await newPage({ viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true }); await pg.goto(BASE + 'dungeons/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => (document.getElementById('dans') || {}).textContent), 12000);
      const r = await pg.evaluate(async () => { const out = [], s = [...document.querySelectorAll('select')].find(x => x.options.length > 20 && x.offsetWidth); if (!s) return ['no list of dungeons'];
        for (const o of [...s.options]) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(f => requestAnimationFrame(f)); const n = document.querySelector('.dhead .dname'); if (n.offsetWidth < 180 || n.offsetHeight > 62) out.push(n.textContent + ' ' + n.offsetWidth + 'x' + n.offsetHeight); } return out; });
      r.push(...await pg.evaluate(() => { const P = [...document.querySelectorAll('.dgm-pin')].map(e => e.getBoundingClientRect()); return P.some((a, i) => P.some((b, j) => j > i && Math.min(a.right, b.right) - Math.max(a.left, b.left) > a.width * .55 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > a.height * .55)) ? ['one boss pin covers another'] : []; }));
      if (r.length) got[w + ' px'] = 'NOT ROOM: ' + r.slice(0, 4).join(', '); await pg.context().close(); }
    /NOT|:""/.test(JSON.stringify(got)) ? fail('dunstart', '/dungeons/', JSON.stringify(got)) : ok('dunstart', '/dungeons/', 'opens on your route: ' + JSON.stringify(got)); }

  // ---- dots: a dot between two facts never starts or ends a line, on any page (23 Dec, designer: "Level 13-18 · Cleft of Shadow, Orgrimmar ·"). site.js "ws-sep" hides those ----
  { const bad = [], P = ['', 'gear-upgrades/', 'dungeons/', 'quest/', 'quest/960/', 'item/', 'item/2589/', 'rares/', 'world-map/', 'profession-leveling/', 'enchants/', 'recipe/', 'recipe/18560/', 'recipe/2385/', 'recipe/3939/', 'gathering-map/', 'waylaid-crates/', 'auction-house/', 'tailoring-finder/', 'mat-timing/', 'vendor-flips/', 'farm-finder/', 'warlock-guide/', 'hunter-guide/', 'class-spells/', 'hunter-pets/', 'census/', 'setup/'];
    const lone = ()=>{const o={},T=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;const blk=e=>{while(e&&/^inline/.test(getComputedStyle(e).display)&&getComputedStyle(e).display!=='inline-block'||e&&getComputedStyle(e).display==='contents')e=e.parentElement;while(e&&e.parentElement&&/flex/.test(getComputedStyle(e.parentElement).display))e=e.parentElement;return e}; while(n=T.nextNode()){const s=n.data;let i=-1;while((i=s.indexOf('·',i+1))>=0){if(!n.parentElement.offsetParent&&getComputedStyle(n.parentElement).position!=='fixed')continue;const g=document.createRange();g.setStart(n,i);g.setEnd(n,i+1);const d=g.getBoundingClientRect();if(!d.width||n.parentElement.className==='ws-sep')continue;const B=blk(n.parentElement);if(!B||B.innerText.trim().length<2)continue; const X=document.createTreeWalker(B,NodeFilter.SHOW_TEXT);let m,L=0,R=0,any=0;while(m=X.nextNode()){if(!m.data.trim())continue;const q=document.createRange();q.selectNodeContents(m);for(const z of q.getClientRects()){if(z.width<2)continue;if(Math.min(z.bottom,d.bottom)-Math.max(z.top,d.top)>d.height*.5){if(z.left<d.left-2)L=1;if(z.right>d.right+5)R=1}}} for(const im of B.querySelectorAll('img,svg,button,input')){const z=im.getBoundingClientRect();if(z.width&&Math.min(z.bottom,d.bottom)-Math.max(z.top,d.top)>4){if(z.left<d.left)L=1;if(z.right>d.right)R=1}} if(!L||!R){const k=(B.className||B.tagName)+'';(o[k]=o[k]||[0,(L?'end ':'start ')+B.innerText.replace(/\s+/g,' ').slice(0,110)])[0]++}}}return o};
    for (const w of [320, 390, 1280]) await Promise.all([0, 1, 2, 3].map(async k => { for (const u of P.filter((x, i) => i % 4 === k)) { const pg = await newPage({ viewport: { width: w, height: 844 }, isMobile: w < 900, hasTouch: w < 900 }); await pg.goto(BASE + u, { waitUntil: 'load' }); let r = {};
      for (let t = 0; t < 4; t++) { await pg.waitForTimeout(t ? 1500 : 2000); r = await pg.evaluate(lone); if (!Object.keys(r).length) break; }
      const nb = await pg.evaluate(() => { const T = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), o = []; let t; while (t = T.nextNode()) { if (/SCRIPT|STYLE|TEXTAREA/.test(t.parentElement.tagName) || t.parentElement.closest('footer, #updates') || !t.parentElement.checkVisibility()) continue;   // (23 Dec) "Skill" at the end of a line, "10" at the start of the next
        const re = /\b(skill|levels?|rank) (\d)/gi; let m; while (m = re.exec(t.data)) { const at = i => { const d = document.createRange(); d.setStart(t, i); d.setEnd(t, i + 1); return d.getBoundingClientRect(); }, a = at(m.index), b = at(m.index + m[1].length + 1); if (a.height && b.top > a.top + 5) o.push(t.data.slice(Math.max(0, m.index - 15), m.index + 20)); } } return o; });
      if (nb.length && u !== 'updates/') bad.push(w + ' px /' + u + ' a number on the next line: ' + nb[0]);
      Object.keys(r).forEach(c => bad.push(w + ' px /' + u + ' ' + c + ': ' + r[c][1])); if (pg.errs && pg.errs.length) bad.push(w + ' px /' + u + ' error: ' + pg.errs[0]); await pg.context().close(); } }));
    {   // (23 Dec) "Hands Auction house": the dot between two parts of one row was taken for the start of a line; and the last word of a name ("of the Boar") was cut on a phone
      const g = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }).then(c => c.newPage()); await g.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => document.querySelectorAll('.trow .srw').length > 3), 10000); await g.waitForTimeout(600);
      const q = await g.evaluate(() => { const R = [...document.querySelectorAll('.trow')].filter(e => e.checkVisibility()); return { n: R.length, gone: R.filter(e => { const a = e.querySelector('.slw'), b = e.querySelector('.srw'); return a && b && b.checkVisibility() && Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 4 && b.querySelector('.ws-sep'); }).length, cut: R.filter(e => { const m = e.querySelector('.nm'); return m.scrollWidth > m.clientWidth + 1; }).length }; });
      if (!q.n || q.gone || q.cut) bad.push('gear-upgrades @390 ' + JSON.stringify(q)); await g.context().close(); }
    for (const u of ['item/16249', 'item/215816', 'recipe/20008', 'recipe/19833', 'recipe/3939']) {   // (23 Dec) "Formula: Enchant Bracer - Greate…", "Enchantin…": a phone never cuts a name or a skill
      const g = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }).then(c => c.newPage()); await g.goto(BASE + u, { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('.hd-rows li, .hd-grid .hd-il')), 10000); await g.waitForTimeout(500);
      const cut = await g.evaluate(() => [...document.querySelectorAll('.hd-grid :is(.hd-np, .hd-np0, .hd-ql, .hd-rl, .hd-rt, .hd-il span), .hd-crows .hd-il span')].filter(e => e.checkVisibility() && getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 40)));
      if (cut.length) bad.push('/' + u + ' @390 cut: ' + cut.slice(0, 2).join(', ')); await g.context().close(); }
    for (const w of [390, 1280]) {   // (23 Dec) Best gear by level: "Scarlet Monastery: Ca…"; a place takes its own line, every name starts in one column, "Boss" is a word and no box
      const g = await browser.newContext({ viewport: { width: w, height: 844 }, isMobile: w < 900, hasTouch: w < 900 }).then(c => c.newPage()); await g.goto(BASE + 'item/?v=best', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => document.querySelectorAll('.hd-bs').length > 5), 10000); await g.waitForTimeout(500);
      const q = await g.evaluate(() => { const R = [...document.querySelectorAll('.hd-bs')].filter(e => e.checkVisibility()); return { n: R.length, cut: R.filter(r => [r, ...r.children].some(e => getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > r.parentElement.getBoundingClientRect().right + 1)).length, cols: new Set(R.map(r => Math.round(r.children[1].getClientRects()[0].left))).size, box: R.filter(r => getComputedStyle(r.children[0]).boxShadow !== 'none').length }; });
      if (w > 900) { const f = await g.evaluate(() => { const top = (e, el) => { const T = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let t; while (t = T.nextNode()) { if (!t.data.trim() || !t.parentElement.checkVisibility()) continue; const d = document.createRange(); d.selectNodeContents(t); const r = d.getClientRects()[0]; if (r && r.width) return r.top + r.height / 2; } return null; };
        return [...document.querySelectorAll('.hd-bt tbody tr')].filter(r => r.checkVisibility() && r.querySelector('.hd-la span')).map(r => { const y = [r.querySelector('.hd-la'), r.querySelector('.sl'), r.querySelector('.lv'), r.querySelector('.hd-bs')].filter(Boolean).map(e => top(e)).filter(Boolean); return [Math.max(...y) - Math.min(...y), r.textContent.trim().slice(0, 40)]; }).filter(x => x[0] > 3); }); if (f.length) bad.push('item/?v=best first lines apart: ' + JSON.stringify(f.slice(0, 2))); }
      if (q.n < 6 || q.cut || q.cols > 1 || q.box) bad.push('item/?v=best @' + w + ' ' + JSON.stringify(q)); await g.context().close(); }
    for (const u of ['item/16249', 'item/?q=enchant%20bracer', 'recipe/3939', 'enchants/']) for (const w of [390, 1280]) {   // (23 Dec, designer) no line starts with the "-" of a name; "×2" stands right behind the name's last word
      const g = await browser.newContext({ viewport: { width: w, height: 844 }, isMobile: w < 900, hasTouch: w < 900 }).then(c => c.newPage()); await g.goto(BASE + u, { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('.hd-il, .hd-la, #rows > *')), 10000); await g.waitForTimeout(700);
      const q = await g.evaluate(() => { const out = [], T = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t; while (t = T.nextNode()) { const re = /[ \u00a0]- /g; let m; while (m = re.exec(t.data)) { if (!m.index || !t.parentElement.checkVisibility()) continue; const at = i => { const d = document.createRange(); d.setStart(t, i); d.setEnd(t, i + 1); return d.getBoundingClientRect(); }; if (at(m.index + 1).top > at(m.index - 1).top + 5) out.push(t.data.trim().slice(0, 50)); } }
        document.querySelectorAll('.hd-il em').forEach(e => { if (!e.checkVisibility()) return; const s = e.previousSibling; if (!s || s.nodeType !== 3) { out.push('count away from its name: ' + e.parentElement.textContent); return; } const d = document.createRange(); d.setStart(s, s.data.trimEnd().length - 1); d.setEnd(s, s.data.trimEnd().length); const a = d.getBoundingClientRect(), b = e.getBoundingClientRect(); if (Math.abs(a.bottom - b.bottom) > 5 || b.left - a.right > 12) out.push('count away from its name: ' + e.parentElement.textContent); }); return out; });
      if (q.length) bad.push('/' + u + ' @' + w + ' ' + q.slice(0, 2).join(', ')); await g.context().close(); }
    bad.length ? fail('dots', 'lines', bad.slice(0, 6).join('; ')) : ok('dots', 'lines', 'no line of ' + P.length + ' pages starts or ends with a dot, phone and computer'); }

  // ---- craftcols: Craft finder's coins stand under each other and the recipes keep room for their names (23 Dec: one row's "no price: Core Leather, Bloodvine" took 67 px from every name) ----
  { const pg = await newPage(); await pg.goto(BASE + 'tailoring-finder/', { waitUntil: 'load' });
    const px = await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rows > tr.rec .mg').length > 20), 10000), bad = [];
    for (const w of px ? [1280, 1440] : []) { await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(200);
      bad.push(...await pg.evaluate(w => { const e = {}, out = [], col = [...document.querySelectorAll('#rows > tr.rec')].slice(0, 60); col.forEach(r => { const m = r.querySelector('.rmeta'); if (m && /\d [A-Z]/.test(m.textContent) && !out.length) out.push('a count can stand on another line than its material: ' + m.textContent.slice(0, 40)); });
        col.forEach(r => [2, 3, 4].forEach(i => { const m = r.cells[i] && r.cells[i].querySelector('.mg'); if (m && m.offsetWidth) (e[i] = e[i] || new Set()).add(Math.round(m.getBoundingClientRect().right)); }));
        Object.keys(e).forEach(i => { if (Math.max(...e[i]) - Math.min(...e[i]) > 1) out.push(w + ' px: column ' + i + ' ends at ' + [...e[i]].join(', ')); });
        document.querySelectorAll('#rows .rfact').forEach(f => { if (/^\s*·/.test(f.textContent) || [...f.querySelectorAll('span')].some(x => x.getClientRects().length > 1)) out.push(w + ' px: "' + f.textContent + '" breaks'); });
        document.querySelectorAll('#rows > tr.rec').forEach(r => { if (!r.querySelector('img.ricon')) out.push('no icon: ' + r.querySelector('.rname').textContent); });
        if (col[0].cells[1].offsetWidth < 200) out.push(w + ' px: names have ' + col[0].cells[1].offsetWidth + ' px'); return out; }, w)); }
    bad.length ? fail('craftcols', '/tailoring-finder/', bad.join('; ')) : ok('craftcols', '/tailoring-finder/', px ? 'coins stand under each other, names have room' : 'no prices here, nothing to line up'); await pg.context().close(); }

  // ---- profstart: Profession leveling opens on the profession that suits your class until you pick one (23 Dec: always Tailoring, also for a Warrior) ----
  { const got = {};
    for (const [c, k] of [['warrior', 'blacksmithing'], ['rogue', 'leatherworking'], ['warlock', 'tailoring'], ['', 'tailoring']]) {
      const pg = await newPage(); await pg.addInitScript(c => { if (c && !localStorage.getItem('wf-char')) localStorage.setItem('wf-char', JSON.stringify({ cls: c, level: 20 })); }, c);
      await pg.goto(BASE + 'profession-leveling/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('#profs [aria-pressed="true"]')), 8000);
      got[c || 'none'] = (await pg.evaluate(() => (document.querySelector('#profs [aria-pressed="true"]') || { dataset: {} }).dataset.p)) === k; await pg.context().close(); }
    Object.values(got).every(Boolean) ? ok('profstart', '/profession-leveling/', 'opens on the profession that suits your class until you pick one') : fail('profstart', '/profession-leveling/', 'opens on another profession: ' + JSON.stringify(got)); }
  // ---- share: what a link shows when it is shared (23 Dec: 36 days old screenshots, one of an empty page, and words about how the pages worked in November) ----
  console.log('share: every page has its own link picture, 1200 by 630, and words that fit');
  { const { CARDS } = require('./og.cjs'), jpg = f => { const b = fs.readFileSync(f); for (let i = 2; i < b.length;) { const m = b[i + 1], n = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return b.readUInt16BE(i + 7) + 'x' + b.readUInt16BE(i + 5); i += 2 + n; } return ''; };
    const none = ['about', 'admin'];   // (site pages: the logo)
    const pages = fs.readdirSync(ROOT).filter(d => fs.existsSync(path.join(ROOT, d, 'index.html'))), bad = [];
    for (const d of pages) { const h = fs.readFileSync(path.join(ROOT, d, 'index.html'), 'utf8'), g = r => (h.match(r) || [])[1] || '', im = g(/property="og:image" content="https:\/\/wow\.junhots\.com([^"?]*)/), ds = g(/name="description" content="([^"]*)/);
      if (!im || !fs.existsSync(path.join(ROOT, im)) || jpg(path.join(ROOT, im)) !== '1200x630' || fs.statSync(path.join(ROOT, im)).size > 3e5) bad.push(d + ': no picture, not 1200 by 630, or over 300 KB (WhatsApp drops it) ' + im);
      else if (!none.includes(d) && (im !== `/assets/og/${d}.jpg` || !CARDS[d])) bad.push(d + ': shows ' + im + ' (add it to scripts/og.cjs)');
      if (ds.length < 10 || /…|Auctionator|Horde players/.test(ds) || ds !== g(/property="og:description" content="([^"]*)/)) bad.push(d + ': words "' + ds.slice(0, 90) + '"'); }
    bad.length ? bad.forEach(b => fail('share', '/' + b.split(':')[0] + '/', b)) : ok('share', '/', pages.length + ' pages'); }

  // ---- search: the site search on every page ("/", Ctrl+K or the Search button) ----
  console.log('search: one box finds tools, dungeons, zones, quests and items from any page');
  {
    const dj = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons', 'data', 'dungeons.json'), 'utf8')).d.map(x => x.s).join();
    const sj = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'search.json'), 'utf8')).d.map(x => x[1]).join();
    dj === sj ? ok('search', '/data/search.json', 'same dungeons as the Dungeons page') : fail('search', '/data/search.json', 'out of date: run python3 scripts/search_index.py');
    const noBtn = list.filter(p => !/data-ws-search/.test(fs.readFileSync(path.join(ROOT, p, 'index.html'), 'utf8')));
    noBtn.length ? fail('search', '/', 'no Search button on ' + noBtn.join(', ')) : ok('search', '/', 'Search button on every page');
    const pg = await newPage(), shown = () => pg.evaluate(() => { const b = document.querySelector('.ws-search'); return !!b && !b.hidden; });
    const first = () => pg.evaluate(() => { const a = document.querySelector('.ws-sres a.on'); return a ? a.getAttribute('href') : ''; });
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(600);
    await pg.keyboard.press('/');
    (await until(pg, shown, 5000)) ? ok('search', '/gear-upgrades/', '"/" opens the search') : fail('search', '/gear-upgrades/', '"/" did not open the search');
    await pg.keyboard.type('deadmines');
    await until(pg, async () => (await first()) === '/dungeons/#the-deadmines', 8000);
    (await first()) === '/dungeons/#the-deadmines' ? ok('search', '/gear-upgrades/', 'finds The Deadmines first') : fail('search', '/gear-upgrades/', 'top result for "deadmines": ' + await first());
    await pg.keyboard.press('Escape');
    !(await shown()) ? ok('search', '/gear-upgrades/', 'Esc closes it') : fail('search', '/gear-upgrades/', 'Esc did not close it');
    await pg.click('.ws-side [data-ws-search]'); await until(pg, shown, 3000); await pg.fill('.ws-search input', 'arcanite bar');   // items too (5 Dec)
    await until(pg, async () => /^\/item\/12360\//.test(await first()), 10000);
    /^\/item\/12360\//.test(await first()) ? ok('search', '/gear-upgrades/', 'finds the item Arcanite Bar first') : fail('search', '/gear-upgrades/', 'top result for "arcanite bar": ' + await first());
    // a word for a material finds the material first, not the quests and gear named after it; ten quests of one name are one line (23 Dec: "runecloth" gave six lines of "Additional Runecloth")
    for (const [q, want] of [['copper', /^\/item\/(2770|2840)\//], ['linen', /^\/item\/2589\//], ['runecl', /^\/item\/14047\//]]) { await pg.fill('.ws-search input', q); await until(pg, async () => want.test(await first()), 6000);
      const n = await pg.evaluate(() => { const c = {}; document.querySelectorAll('.ws-sres a[href^="/quest/"] b').forEach(b => { c[b.textContent] = (c[b.textContent] || 0) + 1; }); return Math.max(0, ...Object.values(c)); }), f = await first();
      want.test(f) && n < 3 ? ok('search', '/gear-upgrades/', '"' + q + '" finds the material first') : fail('search', '/gear-upgrades/', `"${q}": first ${f}, ${n} quests of one name`); }
    // what people type for a page or a dungeon with another name (23 Dec: "enchanting", "price" and "ubrs" found no page)
    for (const [q, want] of [['enchanting', '/profession-leveling/#enchanting'], ['price', '/auction-house/'], ['ubrs', '/dungeons/#upper-blackrock-spire'], ['dm', '/dungeons/#the-deadmines'], ['addon', '/setup/']]) {
      await pg.fill('.ws-search input', q); await until(pg, async () => (await first()) === want, 6000); const f = await first();
      f === want ? ok('search', '/gear-upgrades/', `"${q}" finds ${want}`) : fail('search', '/gear-upgrades/', `top result for "${q}": ${f}, not ${want}`); }
    // fish say where to fish for them (23 Dec: 13 of them, Raw Nightfin Snapper too, said "We don't know a source for this item yet")
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'fish_source.py'), '--check'], { encoding: 'utf8' }), P = {};
      for (const [i, want] of [[13759, /Fished in 15\s*mostly midnight to 6 AM, server time\s*Needs Fishing 205 \(from 300 no fish gets away\) unless the row says otherwise.*Azshara\s*Felwood.*Maraudon(?!.*Moonglade).*Stratholme\s*needs 330/], [13760, /mostly noon to 6 PM, server time/], [13755, /Catch chances come.*Fished in 5\s*fall and winter only.*Needs Fishing 205\. From 300 no fish gets away.*Azshara\s*10%/], [13889, /Fished in 8.*Needs Fishing 330.*Burning Steppes.*31%/], [6358, /Needs Fishing 55 .*Ashenvale\s*The Zoram Strand\s*25%.*The Barrens\s*any skill\s*15%/]]) {
        await pg.goto(BASE + 'item/' + i + '/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('#hd-get')), 8000);
        P[i] = want.test(await pg.evaluate(() => { const t = document.body.textContent.replace(/\s+/g, ' '), a = t.lastIndexOf('Where to get it'); return a < 0 ? '' : t.slice(a); })); }
      g.status === 0 && Object.values(P).every(Boolean) ? ok('search', '/item/', 'fish say where, the Fishing it takes, the season and the time of day') : fail('search', '/item/', 'where fish are: ' + (g.stdout || g.stderr).trim().split('\n').pop() + ' ' + JSON.stringify(P)); }
    // green gear any monster of its level drops says so (23 Dec: 893 of it, most of the green armor on the auction house, had no source)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'world_drops.py'), '--check'], { encoding: 'utf8' });
      await pg.goto(BASE + 'item/14123/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('.hq.hd .hq-srcs')), 8000);
      const t = await pg.evaluate(() => (document.querySelector('.hd-intro') || { textContent: '' }).textContent);
      g.status === 0 && /^Which monsters drop it comes from Classic[^.]*\.12 data; on Forever it may differ\. *World drop: any of \d+ monsters, (?:mostly )?level \d+–\d+, with a small chance each\.$/.test(t) ? ok('search', '/item/14123/', t.slice(0, 70)) : fail('search', '/item/14123/', 'a world drop: ' + g.stdout.trim().split('\n').pop() + ' ' + t); }
    // writs, crates, camping things and conjured food say where they come from (23 Dec: the most listed things without a source)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'made_source.py'), '--check'], { encoding: 'utf8' }), P = {};
      for (const [i, want] of [[279967, /Made from\s*Fishing 20.*Raw Brilliant Smallfish\s*×1.*Camping 101: Fishing/], [279966, /Made from\s*Fishing 300.*Simple Wood\s*×5/], [264132, /Comes in\s*Sealed Artisan's Writ\s*What it's for\s*Starts a quest/], [248713, /Waylaid Crate.*Fill it with one of these.*Thorium Tube\s*×2/], [8078, /Conjured by a mage\s*Conjure Water\s*from mage level 50/], [262890, /^$/]]) {
        await pg.goto(BASE + 'item/' + i + '/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('#hd-get, #hd-use')), 8000);
        P[i] = want.test(await pg.evaluate(() => { const t = document.querySelector('.hq.hd').textContent.replace(/\s+/g, ' '), a = t.lastIndexOf('Where to get it'); return a < 0 ? '' : t.slice(a); })); }
      const open = await pg.evaluate(() => document.querySelectorAll('.hd-rows a[href*="craftsmans-writ"]').length);
      await pg.goto(BASE + 'item/8078/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('.hd-rl[href*="class-spells"]')), 8000); await pg.evaluate(() => document.querySelector('.hd-rl[href*="class-spells"]').click()); P.mage = await until(pg, () => pg.evaluate(() => /class-spells/.test(location.pathname) && /^Mage spells/.test((document.querySelector('h1') || {}).textContent) && /Conjures 20 bottles of mountain spring water/.test(document.body.innerText)).catch(() => false), 8000);
      g.status === 0 && open === 45 && Object.values(P).every(Boolean) ? ok('search', '/item/', 'writs, crates, camping things and conjured food say where they come from') : fail('search', '/item/', 'where made things come from: ' + (g.stdout || g.stderr).trim().split('\n').pop() + ' ' + open + ' ' + JSON.stringify(P)); }
    // dusts, essences and shards say what you disenchant for them (23 Dec: 21 of them said "We don't know a source for this item yet")
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'disenchant_source.py'), '--check'], { encoding: 'utf8' }), P = {};
      for (const [i, want] of [[11175, /Green weapons.*item level 46–50.*75%.*Made from.*Lesser Nether Essence.*3 give 1/], [20725, /Purple gear.*item level 61 and up.*100%/], [274030, /Hyjal Summit or Barrow Deeps.*What it's for/], [15409, /Made from.*Deeprock Salt.*with a Salt Shaker/]]) {
        await pg.goto(BASE + 'item/' + i + '/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('#hd-get')), 8000);
        P[i] = want.test(await pg.evaluate(() => { const t = document.body.textContent.replace(/\s+/g, ' '), a = t.lastIndexOf('Where to get it'); return a < 0 ? '' : t.slice(a); })); }
      g.status || Object.values(P).includes(false) ? fail('search', '/item/', 'disenchanting: ' + JSON.stringify(P) + ' ' + (g.stdout + g.stderr).trim().slice(0, 200)) : ok('search', '/item/', 'dusts, essences and shards: what you disenchant for them, as Profession leveling counts it'); }
    // places end at one line, a chance known or not (23 Dec: "Mulgore —" stood 70 px right of the others)
    { await pg.goto(BASE + 'item/2589/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('.hd-pc.none')), 8000);
      const e = await pg.evaluate(() => { document.querySelectorAll('[data-more]').forEach(x => x.click()); return [...document.querySelectorAll('.hd-pc.none')].map(n => { const ul = n.closest('ul'); return [...new Set([...ul.querySelectorAll('.hd-pc')].map(c => Math.round(c.getBoundingClientRect().left)))].length; }); });
      e.length && e.every(n => n === 1) ? ok('search', '/item/2589/', 'places end at one line, a chance known or not') : fail('search', '/item/2589/', 'places end at different lines: ' + e.join()); }
    // starting gear, Darkmoon decks and what you put together by hand (23 Dec: Sulfuras, Benediction and 50 more had no source; the starting clothes neither)
    { const P = {};
      for (const [i, want] of [[9372, /Made from\s*(Jang'thraze the Protector|Sang'thraze the Deflector)\s*(Jang'thraze the Protector|Sang'thraze the Deflector)\s*Carry both, then right-click Jang'thraze/], [17182, /Made from\s*Eye of Sulfuras\s*Sulfuron Hammer\s*Carry both, then right-click Eye of Sulfuras/], [19228, /Ace of Beasts.*Eight of Beasts\s*Carry all eight, then right-click Ace of Beasts/], [17204, /Part of\s*Sulfuras, Hand of Ragnaros/], [49, /New characters start with it\s*Rogue\s*Dwarf, Gnome, Human, Night Elf/], [2361, /Paladin\s*every race\s*Warrior\s*Tauren/], [21228, /Floating Wreckage\s*Several zones/]]) {
        await pg.goto(BASE + 'item/' + i + '/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('#hd-get, #hd-use')), 8000);
        P[i] = want.test(await pg.evaluate(() => { const t = document.querySelector('.hq.hd').textContent.replace(/\s+/g, ' '), a = t.lastIndexOf('Where to get it'); return a < 0 ? '' : t.slice(a); })); }
      Object.values(P).every(Boolean) ? ok('search', '/item/', 'starting gear, decks and what you put together say so') : fail('search', '/item/', 'put together or started with: ' + JSON.stringify(P)); }
    // Season of Discovery's runes: nobody can get them on Forever, so no vendor, no list, no search; an old link still says why (23 Dec, board)
    // (26 Dec) things only the players who wear them tell us about (scripts/data/new-items.json): every one has its page, a raid's loot names the raid
    { const bad = []; let n = 0; for (let k = 0; k < 100; k++) for (const x of Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '../public/item/data/i' + String(k).padStart(2, '0') + '.json'), 'utf8')))) for (const t of x.tt) {   // 26 Dec: "Durability 21 / 50" beside "50 / 50", "2153 Armor" beside "2,468 Armor"
        const d = /^Durability (\d+) \/ (\d+)$/.exec(t[0]); if (d) n++; if (d && d[1] !== d[2] || /^\d{4,} Armor$/.test(t[0])) bad.push(x.n + ': ' + t[0]); }
      n > 3000 && !bad.length ? ok('search', 'item pages', n + ' durabilities, each whole; armor from 1,000 with its comma') : fail('search', 'item pages', n + ' ' + bad.length + ': ' + bad.slice(0, 4).join(' | ')); }
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'new_items.py'), '--check'], { encoding: 'utf8' }), T = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/new-items.json'), 'utf8')), pg = await newPage(), bad = [];
      const ids = [Object.keys(T.items).find(i => T.src[i] && T.src[i][1]), Object.keys(T.items).find(i => T.src[i] && !T.src[i][1]), Object.keys(T.items).find(i => !T.src[i] && T.items[i].c === 2)];
      for (const i of ids) { await pg.goto(BASE + 'item/' + i, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(n => document.querySelector('h1') && document.querySelector('h1').textContent === n && !!document.querySelector('.hd') && !document.querySelector('.hq-loading'), T.items[i].n), 15000);   // (live, the Worker's page has the name before the page is drawn)
        const t = await pg.evaluate(() => (document.querySelector('.hd') || document.body).innerText.replace(/\s+/g, ' ')), src = T.src[i]; if (!t.includes(T.items[i].n) || !T.items[i].tt.every(l => t.includes(l[0].replace(/\s+/g, ' '))) || src && !t.includes(src[0]) || src && src[1] && !t.includes(src[1]) || src && !src[1] && !/don't know which boss/.test(t)) bad.push(i + ' ' + t.slice(0, 300)); }
      g.status === 0 && !bad.length ? ok('search', '/item/', g.stdout.trim() + ', ' + Object.keys(T.items).length + ' items from what players wear') : fail('search', '/item/', (g.stdout + g.stderr).slice(-300) + bad.join(' | ')); await pg.context().close(); }
    // (28 Dec) raid tokens, Onyxia, a mage's scrolls and swords (scripts/data/item-sources.json): 64 of the new pages said "We don't know a source"; on a phone the boss was cut off ("Kathris the H")
    { const P = {}, pg = await newPage(); await pg.setViewportSize({ width: 360, height: 800 });
      for (const [i, want] of [[280903, /Raid token\s*Corrupted Pauldrons of the Harbinger\s*Kathris the Haunted, Hyjal Summit\s*The Weight of the World\s*Stratholme: Living and Stratholme: Undead\s*Give the token to Loren Ravenlock/], [280455, /Corrupted Helm of the Warden\s*Onyxia, Onyxia's Lair\s*The Eyes of the Spire\s*Upper Blackrock Spire/], [228162, /Dropped by\s*Onyxia/], [276632, /Made from\s*Scroll of Wit\s*rare\s*Witchblade.*Comprehension 175/], [277496, /A mage reads it from these\s*Comprehension 50\s*Scroll: UPDOG/], [211784, /What it's for\s*A mage turns it into one of these.*Scroll of Cryoblast.*Or, rarely, the Scroll of the Saber, which turns a Blade of Silverlaine into Coldflame Saber/], [260308, /Quest reward\s*Top of the Post/]]) {
        await pg.goto(BASE + 'item/' + i + '/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('#hd-get, #hd-use')), 8000);
        P[i] = await pg.evaluate(() => { const t = document.querySelector('.hq.hd').textContent.replace(/\s+/g, ' '), a = t.lastIndexOf('Where to get it'), out = [...document.querySelectorAll('.hd-rows .hd-rt span')].some(e => e.getBoundingClientRect().right > e.closest('li').getBoundingClientRect().right + 1); return (out ? 'cut off: ' : '') + (a < 0 ? '' : t.slice(a)); }); if (want.test(P[i]) && !/^cut off/.test(P[i])) delete P[i]; }
      Object.keys(P).length ? fail('search', '/item/', 'raid tokens and scrolls: ' + JSON.stringify(P).slice(0, 600)) : ok('search', '/item/', 'raid tokens, Onyxia, mage swords and scrolls say where they come from'); await pg.context().close(); }
    // (28 Dec) Forever's PvP gear, its sellers for a standing, and what a quest says about its thing: about 700 pages said "We don't know a source", and Classic's rank gear, which nobody can get, led nowhere
    { const P = {}, pg = await newPage(); await pg.setViewportSize({ width: 360, height: 800 });
      for (const s of ['pvp_gear', 'rep_sellers', 'quest_item_source', 'farm_eko', 'page_stats']) { const r = require('child_process').spawnSync('python3', [path.join(__dirname, s + '.py'), '--check'], { encoding: 'utf8' }); if (r.status) P[s] = (r.stdout + r.stderr).trim().split('\n').pop().slice(0, 200); }
      for (const [i, want] of [[272739, /Captain Dirgehammer.*9,350.*15 .*Arathi Basin/], [272761, /Made with a seal.*Premier Beasthide Tunic\s*9,350 Honor, 15 marks.*Premier Emboldened Chest Seal/], [272604, /PvP\srank\s14/], [16476, /Premier /], [18437, /Premier /], [276939, /Vayn Moongaze/], [275983, /Nelanna Keeneye/], [6718, /The quest says how\s*.*[Ff]ish/]]) {
        await pg.goto(BASE + 'item/' + i + '/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('.hq.hd') && !document.querySelector('.hq-loading')), 8000);
        P[i] = await pg.evaluate(() => (document.documentElement.scrollWidth > innerWidth + 1 ? 'too wide: ' : '') + document.querySelector('.hq.hd').textContent.replace(/[ \n]+/g, ' ')); if (want.test(P[i]) && !/^too wide|We don't know/.test(P[i])) delete P[i]; else P[i] = P[i].slice(-300); }
      Object.keys(P).length ? fail('search', '/item/', 'PvP gear and sellers: ' + JSON.stringify(P).slice(0, 1200)) : ok('search', '/item/', "PvP gear, faction sellers and quest things say where they come from; Classic's rank gear leads to Forever's"); await pg.context().close(); }
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'season_items.py'), '--check'], { encoding: 'utf8' }), I = JSON.parse(fs.readFileSync(path.join(ROOT, 'item/data/index.json'), 'utf8')).i;
      const drawn = () => until(pg, async () => pg.evaluate(() => /From Season of Discovery/.test(document.querySelector('.hq').textContent)), 8000);   // (the page has a line of its own before it is drawn)
      await pg.goto(BASE + 'item/221499/', { waitUntil: 'load' }); await drawn();
      const t = await pg.evaluate(() => document.querySelector('.hq').textContent.replace(/\s+/g, ' ')), good = /From Season of Discovery\. WoW Forever has no runes, so you can't get this one\./.test(t) && !/Rune Broker|Where to get it/.test(t);
      const seen = Object.keys(I).filter(k => /^(Rune of (the Felguard|Chaos Bolt|Deadly Brew)$|Waylaid Supplies: )/.test(I[k][0]) && I[k][8]);
      await pg.goto(BASE + 'item/211316/', { waitUntil: 'load' }); await drawn();
      const w = await pg.evaluate(() => { const a = document.querySelector('.hq .hq-q a'); return a ? a.getAttribute('href') + ' ' + a.parentNode.textContent : ''; }), waylaid = w === "/waylaid-crates/ From Season of Discovery. WoW Forever has Waylaid Crates instead, so you can't get this one.";
      if (!waylaid) fail('search', '/item/211316/', 'Waylaid Supplies: ' + w);
      if (!/Item\u00a0level\u00a0\d/.test(await pg.evaluate(() => document.querySelector('.hq').textContent))) fail('search', '/item/211316/', 'the item level can stand on another line than its words');
      await pg.goto(BASE + 'item/?q=waylaid&ns=1', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => document.querySelectorAll('.hd-la').length > 3), 8000);   // (23 Dec: typed by name, all 99 were still in the list as "No known source")
      const left = await pg.evaluate(() => [...document.querySelectorAll('.hd-la')].map(e => e.textContent)); left.length > 3 && !left.some(n => /Supplies/.test(n)) ? ok('search', '/item/?q=waylaid', left.length + ' crates, no Waylaid Supplies') : fail('search', '/item/?q=waylaid', left.length + ' rows: ' + left.slice(0, 3));
      const officers = JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, 'world-map/data/world.json'), 'utf8')).L).match(/"(Jornah|Rune Broker|Elaine Compton)"/g); if (officers) fail('worldmap', '/world-map/', 'people of Season of Discovery: ' + officers);
      g.status === 0 && good && !seen.length ? ok('search', '/item/221499/', g.stdout.trim()) : fail('search', '/item/221499/', 'runes: ' + (g.stdout + g.stderr).trim().slice(0, 200) + ' ' + seen + ' ' + t.slice(-200)); }
    // no row of a list says a side: names start at the edge; the dot between "Sources" and "Something wrong?" has the same space on both sides (designer, 24 Dec)
    { await pg.goto(BASE + 'item/279944', { waitUntil: 'load' }); const was = await pg.evaluate(() => { const w = localStorage.getItem('wf-char'); localStorage.setItem('wf-char', JSON.stringify({ cls: 'WARLOCK', spec: 'demonology', race: 2, level: 40 })); return w; });
      await pg.reload({ waitUntil: 'load' }); await pg.waitForSelector('.hd-by'); const d = await pg.evaluate(w => { w ? localStorage.setItem('wf-char', w) : localStorage.removeItem('wf-char'); return [document.querySelector('.hd-tt').innerText.includes('nearby 20 increased Strength'), [...document.querySelectorAll('.hd-by .on')].map(e => e.innerText.replace(/\s+/g, ' ')).join('|')]; }, was);
      d[0] && d[1] === '38 to 51 +20 Strength' ? ok('search', '/item/279944', 'a camping thing says what it gives at your own level') : fail('search', '/item/279944', JSON.stringify(d)); }
    { await pg.goto(BASE + 'item/18370', { waitUntil: 'load' }); await pg.waitForSelector('.hd-sell .g'); const c = await pg.evaluate(() => ['.hd-sell .g', '.hd-sell .s', '.hd-tl.g'].map(q => getComputedStyle(document.querySelector(q)).color));
      c[0] === c[1] && c[2] === 'rgb(30, 255, 0)' ? ok('search', '/item/18370', "the gold of a sell price is not green like a stat line") : fail('search', '/item/18370', 'colours: ' + c.join(' / ')); }
    { await pg.goto(BASE + 'item/19204', { waitUntil: 'load' }); await pg.waitForSelector('.hd-vend .hd-np'); const d = await pg.evaluate(() => { const L = e => e.getBoundingClientRect(), v = document.querySelector('.hd-vend'), p = document.querySelector('.hq-srcs'), t = document.createTreeWalker(p, 4), r = document.createRange(); let n; while ((n = t.nextNode()) && !n.data.includes('·')); r.setStart(n, n.data.indexOf('·')); r.setEnd(n, n.data.indexOf('·') + 1); const m = r.getBoundingClientRect();
        return [L(v.querySelector('.hd-np')).left - L(v).left, m.left - L(p.querySelector('a')).right - (L(p.querySelector('button')).left - m.right)]; });
      Math.abs(d[0]) < 2 && Math.abs(d[1]) < 1 ? ok('search', '/item/19204', 'a list without sides starts at the edge, the dot at the foot stands in the middle') : fail('search', '/item/19204', 'edge and dot are off by ' + d.map(n => n.toFixed(1))); }
    // a row under "Dropped by" and "Found in" says where, and no stand-in level (23 Dec: "Hukku, Elite 9999" twice; "Alliance Strongbox" without a place on 550 pages)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'source_tidy.py'), '--check'], { encoding: 'utf8' }), P = {};
      // the bosses of a dungeon in parts say which part, with its link (228117: plain "Stratholme" next to a linked Scholomance); the list in db.js is the Dungeons page's own
      { const r = require('child_process').spawnSync('python3', [path.join(__dirname, 'dungeon_parts.py'), '--check'], { encoding: 'utf8' }); if (r.status) P['db.js MOBS: python3 scripts/dungeon_parts.py'] = false; }   // ("Crypt Crawler, Stratholme": which gate?)
      { const w = JSON.parse(/var WING = (\{.*?\})/.exec(fs.readFileSync(path.join(ROOT, 'assets/db.js'), 'utf8'))[1]), d = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/data/dungeons.json'), 'utf8')).d;
        for (const n in w) { const l = [...new Set((d.find(x => x.n === n) || { b: [] }).b.flatMap(b => b.id || []))].sort((a, b) => a - b); if (l.join() !== w[n].join()) P['db.js WING ' + n] = false; } }
      for (const [i, want, no] of [['item/249694', /Found in\s*Totem of Ursoc/, /Drop chances/], ['item/19204', /Requires Timbermaw Hold - Revered.*Needs Revered with Timbermaw Hold/, /know a source/], ['item/17567', /Requires Knight-Captain \(PvP rank 8\).*This is Classic's piece\. WoW Forever has its own: Premier Dreadweave Legguards\./, /know a source/], ['item/12696', /Requires Blacksmithing \(260\)\s*Requires Armorsmith/, /know a source/], ['item/3605', /12 Slot Quiver/, /\bBag\b/], ['item/18776', /Alliance only.*Requires Horse Riding/, /know a source/], ['item/275586', /who sells it yet\. It needs \w+ with Cenarion Circle\./, /know a source/], ['item/271955', /Costs.*Bryanna Embreeze.*The Barrens.*Needs Exalted with Theramore Expeditionary Force/, /know/], ['item/260214', /\+19 Spirit\s*\+52 Spell Power.*Quest reward\s*Claws That Rend, Tusks that Gore/, /know/], ['item/280076', /Binds when picked up\s*Head\s*Leather\s*141 Armor\s*\+18 Stamina/, /x{9}/], ['item/13934', /Use: Restores 2,688 health over 30 sec\..*well fed and gain 40 Attack Power for 15 min\./, /x{9}/], ['item/8079', /Use: Restores 5,250 mana over 30 sec/, /x{9}/], ['item/250350', /Lasts for 1 hour/, /Lasts for 30 min/], ['item/279944', /nearby 34 increased Strength.*Requires a Campfire nearby.*What it gives, by level\s*1 to 23\s*\+6 Strength.*52 to 60\s*\+34 Strength/, /x{9}/], ['recipe/6414', /Makes 2\s*Roasted Kodo Meat.*Restores 76 health over 18 sec.*1 Stamina for 15 min/, /x{9}/], ['item/18370', /Dodge by 20% for 20 sec or until you Dodge 3 attacks\. \(6 Min Cooldown\)/, /\$/], ['item/13249', /\+45 Spell Damage\s*\+135 Healing/, /x{9}/], ['quest/92069', /pick 1 of 3.*Great Bear Claw.*Staff of Wild Beasts.*Wild Malleus/, /x{9}/], ['quest/4132', /pick one\s*Conqueror's Medallion.*Conqueror's Pendant/, /You also get/], ['item/228117', /Baron Rivendare.*Stratholme: Undead.*General Drakkisath.*Upper Blackrock Spire/, /Stratholme(?!:)/], ['item/280026', /Dungeon boss\s*3\s*Snowtalon.*King Op.*Vitrix/, /Dropped by|9999/], ['item/1076', /Dropped by\s*5/, /Trash|Dungeon boss/], ['item/10788', /Dungeon boss\s*6\s*Gasher\s*51/, /Dropped by|Altar/], ['item/20607', /Dropped by\s*2\s*Hukku.*52.*Sunken Temple.*Mijan.*52/, /9999/], ['item/2589', /Found in/, /Alliance Strongbox|Large Solid Chest/], ['quest/81870', /Alondrius/, /9999/]]) {
        await pg.goto(BASE + i + '/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('.hq .hq-srcs, .hq-obj, .hq h1')), 8000); await pg.waitForTimeout(400);
        const t = await pg.evaluate(() => document.querySelector('.hq').textContent.replace(/\s+/g, ' ')); P[i] = want.test(t) && !no.test(t); }
      g.status === 0 && Object.values(P).every(Boolean) ? ok('search', '/item/', 'who drops it: a place wherever one is known, no stand-in level, no chest that stands nowhere, no chance of 0') : fail('search', '/item/', 'who drops it: ' + (g.stdout + g.stderr).trim().split('\n').pop() + ' ' + JSON.stringify(P)); }
    // no marks of the game's own in a tooltip (23 Dec: "|cnEPIC_PURPLE_COLOR:Slippers ...|r" on 51 set boxes, "Sell Price: 2|TInterface..." on 55 items)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'tip_marks.py'), '--check'], { encoding: 'utf8' }); g.status === 0 ? ok('search', '/item/data/', g.stdout.trim()) : fail('search', '/item/data/', (g.stdout + g.stderr).trim().slice(0, 300)); }
    // what the game asks for before you can buy, learn or use it (24 Dec: "Requires Timbermaw Hold - Revered", a PvP rank, "Requires Armorsmith", a holiday, the time it lasts, a quiver's slots: 1,295 items)
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'item_data.py'), '--check'], { encoding: 'utf8' }); g.status === 0 ? ok('search', '/data/items.json', g.stdout.trim()) : fail('search', '/data/items.json', (g.stdout + g.stderr).trim().slice(0, 300)); }
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'effect_text.py'), '--check'], { encoding: 'utf8' }); g.status === 0 ? ok('search', '/item/data/', g.stdout.trim()) : fail('search', '/item/data/', (g.stdout + g.stderr).trim().slice(0, 300)); }
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'tip_stats.py'), '--check'], { encoding: 'utf8' }); g.status === 0 ? ok('search', '/item/data/', g.stdout.trim()) : fail('search', '/item/data/', (g.stdout + g.stderr).trim().slice(0, 300)); }
    // the scores are our own since 26 Nov (12 pages still named another addon on 24 Dec), and Set up once says how big each download is
    { const bad = []; for (const d of fs.readdirSync(ROOT)) { const f = path.join(ROOT, d, 'index.html'); if (d !== 'level-route' && fs.existsSync(f) && /'Gear score', '[^']*Leveling BiS/.test(fs.readFileSync(f, 'utf8'))) bad.push(d); }
      for (const m of fs.readFileSync(path.join(ROOT, 'setup', 'index.html'), 'utf8').matchAll(/href="\/(downloads\/[^"]+\.zip)" download>.*?<small>([\d.]+) (KB|MB)<\/small>/g)) { const kb = fs.statSync(path.join(ROOT, m[1])).size / 1024; if (Math.abs(kb / (+m[2] * (m[3] === 'MB' ? 1024 : 1)) - 1) > .15) bad.push(m[1] + ' is ' + Math.round(kb) + ' KB, not ' + m[2] + ' ' + m[3]); }
      bad.length ? fail('search', '/setup/', bad.join(', ')) : ok('search', '/setup/', 'gear scores named as our own on every page, download sizes right'); }
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'gear_source.py'), '--check'], { encoding: 'utf8' }); g.status === 0 ? ok('search', '/quest/data/', g.stdout.trim()) : fail('search', '/quest/data/', (g.stdout + g.stderr).trim().slice(0, 300)); }
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'new_recipes.py'), '--check'], { encoding: 'utf8' }); g.status === 0 ? ok('search', '/recipe/data/', g.stdout.trim()) : fail('search', '/recipe/data/', (g.stdout + g.stderr).trim().slice(0, 300)); }
    {   // a boss of a dungeon that comes in parts stands in the part the Dungeons page has him in (Mor Grayhoof was in the wrong one)
      const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'item/data/g.json'), 'utf8')), D = JSON.parse(fs.readFileSync(path.join(ROOT, 'dungeons/data/dungeons.json'), 'utf8')).d, W = {}, bad = new Set();
      for (const d of D) if (/^(Scarlet Monastery|Dire Maul|Stratholme|(Lower|Upper) Blackrock Spire)/.test(d.n)) for (const b of d.b || []) if (b.n !== 'Trash Drops') W[b.n] = d.n;
      for (const x of Object.values(g.i)) for (const w of x[4]) if (w[0] === 'd' && W[w[4]] && g.p[w[5]] !== W[w[4]]) bad.add(w[4] + ': ' + g.p[w[5]] + ', not ' + W[w[4]]);
      const G = fs.readFileSync(path.join(ROOT, 'gear-upgrades/index.html'), 'utf8');   // Gear upgrades has its own list of the same bosses
      for (const m of G.matchAll(/add\(\d+, "([^"]+)", [^\[]*(?:\[[\d, ]+\], )?\[([^\]]+)\]\)/g)) for (const n of JSON.parse('[' + m[2] + ']')) if (W[n] && m[1].replace(/ \(.*/, '') !== W[n]) bad.add('Gear upgrades, ' + n + ': ' + m[1]);
      for (const n of Object.keys(W)) if (Object.values(g.i).some(x => x[4].some(w => w[0] === 'd' && w[4] === n)) && !G.includes(JSON.stringify(n))) bad.add('Gear upgrades lacks ' + n);
      Object.keys(W).length > 60 && !bad.size ? ok('search', '/item/?v=best', 'Best gear, Gear upgrades: every boss in his part of the dungeon') : fail('search', '/item/?v=best', 'the part of the dungeon: ' + [...bad].slice(0, 4).join('; '));
    }
    { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'item_needs.py'), '--check'], { encoding: 'utf8' }); g.status === 0 ? ok('search', '/item/data/', g.stdout.trim()) : fail('search', '/item/data/', (g.stdout + g.stderr).trim().slice(0, 300)); }
    // Outland's chests are not in this world (23 Dec: Fel Iron Chest on 429 items' pages), and a quest links the item page that knows the source
    { const bad = []; for (const d of ['item', 'recipe', 'quest']) for (const f of fs.readdirSync(path.join(ROOT, d, 'data')).filter(f => f.endsWith('.json'))) if (/(Fel Iron|Felsteel|Adamantite Bound) Chest/.test(fs.readFileSync(path.join(ROOT, d, 'data', f), 'utf8'))) bad.push(d + '/' + f);
      const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'quest_item_source.py'), '--check'], { encoding: 'utf8' });
      bad.length || g.status ? fail('search', '/item/data/', 'Outland chests: ' + bad.slice(0, 4).join(', ') + ' · ' + (g.stdout + g.stderr).trim().slice(0, 200)) : ok('search', '/item/data/', 'no chests from Outland; ' + g.stdout.trim()); }
    { const bad = Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'quest/data/index.json'), 'utf8')).q).filter(([, v]) => /^\d+$/.test(v[2]));
      bad.length ? fail('search', '/quest/', 'quests with a number for a zone: ' + bad.slice(0, 5).map(b => b[1][0] + ' ' + b[1][2]).join(', ')) : ok('search', '/quest/', 'every quest zone has a name'); }
    await pg.keyboard.press('Escape'); await until(pg, async () => !await shown(), 3000);
    await pg.click('.ws-side [data-ws-search]'); await until(pg, shown, 3000);
    await pg.keyboard.type('love potion');
    await until(pg, async () => /^\/quest\/4201\//.test(await first()), 8000);
    await pg.keyboard.press('Enter');
    await until(pg, async () => /\/quest\/4201\//.test(pg.url()), 5000);
    /\/quest\/4201\//.test(pg.url()) ? ok('search', '/gear-upgrades/', 'Search button, then Enter opens The Love Potion') : fail('search', '/gear-upgrades/', 'Enter on "love potion" went to ' + pg.url());
    const errs = pg.errs.filter(e => !/Transition was aborted/.test(e));   // (Chrome's page-change animation cut short by the navigation itself)
    errs.length ? fail('search', '/gear-upgrades/', errs.join(' | ')) : ok('search', '/gear-upgrades/', 'no script errors');
    await pg.context().close();
    {   // a phone: whole names in the results, on two lines when they need it (24 Dec: "Formula: Frozen Heart of the M...")
      const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p2 = await c.newPage();
      await p2.goto(BASE + 'about/', { waitUntil: 'load' });
      await p2.evaluate(() => [...document.querySelectorAll('[data-ws-search]')].find(e => e.offsetParent).click());
      await p2.waitForSelector('.ws-search input', { state: 'visible', timeout: 8000 }); await p2.fill('.ws-search input', 'heart of the mountain');
      await p2.waitForFunction(() => document.querySelectorAll('.ws-search .ws-sr').length > 5, null, { timeout: 15000 }).catch(() => {});
      const r = await p2.evaluate(() => { const l = [...document.querySelectorAll('.ws-search .ws-sr b')]; return { n: l.length, cut: l.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) }; });
      r.n > 5 && !r.cut.length ? ok('search', '/about/', `phone: ${r.n} results, every name whole`) : fail('search', '/about/', `phone: ${r.n} results, cut: ${r.cut.slice(0, 4).join(', ')}`);
      // the smallest phones (360 wide): the line under a page's title was cut after two lines on ten pages, a macro's name after one
      await p2.setViewportSize({ width: 360, height: 780 }); const bad = [];
      for (const u of ['gear-upgrades/', 'dungeons/', 'quest/', 'item/', 'rares/', 'recipe/', 'enchants/', 'enchant-macros/', 'waylaid-crates/', 'auction-house/', 'mat-timing/', 'sell-spare-mats/', 'vendor-flips/', 'farm-finder/', 'class-spells/', 'hunter-pets/', 'updates/']) {
        await p2.goto(BASE + u, { waitUntil: 'load' }); await until(p2, () => p2.evaluate(() => !!document.querySelector('.ws-ph .ws-pl')), 6000);
        const l = await p2.evaluate(() => [...document.querySelectorAll('.ws-ph .ws-pl, .m .nm, .m > div, .trow .slw, .qh .qn')].filter(e => e.offsetParent && (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 1)).map(e => e.textContent.trim().slice(0, 50)));
        if (l.length) bad.push('/' + u + ': ' + l[0]);
      }
      bad.length ? fail('search', '360 px', 'cut: ' + bad.slice(0, 4).join(' | ')) : ok('search', '360 px', 'the line under the title and the macro names are whole on 17 pages');
      await c.close();
    }
  }

  // ---- mylevel: a newly loaded Gear Snapshot file sets My character's level and class (8 Dec, Jun at level 60) ----
  console.log('mylevel: your game file sets your level everywhere');
  {
    const pg = await newPage();
    await pg.goto(BASE, { waitUntil: 'load' });
    { const off = await pg.evaluate(() => [...document.querySelectorAll('.ws-start .ws-steps .ws-card')].map(c => { const m = e => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; }; return +(m(c.querySelector('span')) - m(c.querySelector('img'))).toFixed(1); }));
      off.length === 3 && off.every(d => Math.abs(d) <= 1) ? ok('mylevel', '/', 'Start here: words stand in the middle of their icons') : fail('mylevel', '/', 'Start here: words beside the middle of their icons by ' + off.join(', ') + ' px'); }
    await pg.evaluate(() => localStorage.setItem('wf-char', JSON.stringify({ cls: 'WARLOCK', level: 35 })));
    await pg.reload({ waitUntil: 'load' });
    const st = () => pg.evaluate(() => ({ h: ((document.querySelector('.ws-top .ws-h') || {}).textContent || '').trim()   /* the class and level are the title (22 Dec) */, cards: [...document.querySelectorAll('.ws-start .ws-steps .ws-card b')].map(b => b.textContent),
      top: document.querySelector('.ws-top.has-char .ws-h') ? document.querySelector('.ws-top .ws-h').textContent.trim() : '', c: JSON.parse(localStorage.getItem('wf-char') || '{}') }));
    const before = await st();
    const load = async f => { await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
      await clearToast(pg); await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), f); await until(pg, async () => /Loaded|blank|empty/i.test(await toastText(pg))); await pg.keyboard.press('Escape'); };
    await load(L60);
    await until(pg, async () => /^Level 60 /.test((await st()).h));
    let a = await st();
    before.h === 'Level 35 Warlock' && /^Level 60 (\w+ )?Warlock$/.test(a.h) && a.c.level === 60 && !a.cards.some(t => /to 60|Continue your route/.test(t)) && /Gear for your level 60/.test(a.cards.join('|')) && (!a.top || /Level 60/.test(a.top))
      ? ok('mylevel', '/', `level 60 file: "${before.h}" became "${a.h}" (${a.cards.join(' | ')})`) : fail('mylevel', '/', 'after a level 60 file: ' + JSON.stringify({ before: before.h, a }));
    // the same page on another tool reads the new level (Rares reads My character)
    const pr = await (await pg.context().newPage());
    await pr.goto(BASE + 'rares/', { waitUntil: 'load' });
    const lv = await pr.evaluate(() => window.WFCHAR && WFCHAR.get().level);
    lv === 60 ? ok('mylevel', '/rares/', 'another tool reads level 60') : fail('mylevel', '/rares/', 'My character level is ' + lv);
    await pr.close();
    // a blank save (loading screen) changes nothing; a level typed by hand stays until the next file
    await load(L60B); await pg.waitForTimeout(600);
    a = await st();
    a.c.level === 60 && a.c.cls === 'WARLOCK' ? ok('mylevel', '/', 'a blank save keeps level 60') : fail('mylevel', '/', 'blank save changed My character: ' + JSON.stringify(a.c));
    pg.errs.length ? fail('mylevel', '/', pg.errs.join(' | ')) : ok('mylevel', '/', 'no script errors');
    await pg.context().close();
    // the class guides follow your character: a Human Warrior got the Horde side, and a level looked at once beat your own level for
    // good; looking ahead on the Warlock guide or the Demon trainer (or a link to level 25) changed My character for every page (23 Dec)
    const g = await newPage(), bad = [], C = (o, ls) => g.evaluate(([o, ls]) => { localStorage.setItem('wf-char', JSON.stringify(o)); for (const k in ls || {}) localStorage.setItem(k, ls[k]); }, [o, ls]);
    const HW = { cls: 'WARRIOR', spec: 'arms', race: 1, level: 60 }, lvAt = '#cgLv, #lvlNum, #lv';
    const at = async u => { await g.goto(BASE + u, { waitUntil: 'load' }); await until(g, () => g.evaluate(q => !!(document.querySelector(q) || {}).value, lvAt)); return g.evaluate(q => (((document.querySelector('[data-fac][aria-pressed="true"]') || {}).textContent || '') + ' ' + document.querySelector(q).value).trim(), lvAt); };
    const is = async (what, u, want) => { const got = await at(u); if (got !== want) bad.push(what + ': ' + got + ', not ' + want); };
    await g.goto(BASE + 'about/', { waitUntil: 'load' }); await C(HW, { 'cg.fac': 'H', 'cg.warrior.lv': '20' });
    await is('Human Warrior 60', 'warrior-guide/', 'Alliance 60');
    await g.locator('[data-fac="H"]').click(); await g.fill('#cgLv', '30'); await g.press('#cgLv', 'Tab');
    await is('the side and level picked by hand', 'warrior-guide/', 'Horde 30');
    await C({ ...HW, level: 58 }); await is('a new level', 'warrior-guide/', 'Horde 58');
    await C(HW); await is('a link to level 25', 'warlock-guide/?l=25', '25');
    if (await g.evaluate(() => WFCHAR.get().level) !== 60) bad.push('the Warlock guide changed My character');
    await C({ cls: 'WARLOCK', race: 2, level: 42 }); await is('Warlock 42', 'warlock-guide/', '42'); await g.locator('#plus').click(); await is('the slider moved to 43', 'warlock-guide/', '43');
    await is('Warlock 42', 'demon-trainer/', '42'); await g.locator('#up').click(); await is('43 picked', 'demon-trainer/', '43');
    if (await g.evaluate(() => WFCHAR.get().level) !== 42) bad.push('the Demon trainer changed My character');
    // Dungeons opens on the one that fits your level best (level 60 got Sunken Temple, 50-60)
    await g.evaluate(() => localStorage.removeItem('dg.last')); await C(HW); await g.goto(BASE + 'dungeons/', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!localStorage.getItem('dg.last')));
    const dl = await g.evaluate(async () => { const d = (await (await fetch('/dungeons/data/dungeons.json')).json()).d.find(x => x.s === localStorage.getItem('dg.last')); return d && [d.n, d.lv[0], d.lv[1]]; });
    if (!dl || dl[1] < 55) bad.push('level 60 opens on ' + JSON.stringify(dl));
    // Rares never opens on the other side's own lands (a level 11 Night Elf got Tirisfal Glades); the census says "top level", not "0.0% are higher"
    for (const [race, off] of [[4, /Tirisfal|Durotar|Mulgore|Barrens|Silverpine/], [2, /Elwynn|Dun Morogh|Teldrassil|Darkshore|Westfall|Loch Modan/]]) for (const lv of [6, 11, 16]) {
      await C({ cls: 'HUNTER', race, level: lv }); await g.goto(BASE + 'rares/', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('.rr-zsel select option:checked')));
      const z = await g.evaluate(() => document.querySelector('.rr-zsel select option:checked').textContent); if (off.test(z) || (lv === 11 && !(race === 4 ? /^Teldrassil/ : /^Durotar/).test(z)) || (lv === 16 && !(race === 4 ? /^Darkshore/ : /^The Barrens/).test(z))) bad.push((race === 4 ? 'Night Elf ' : 'Orc ') + lv + ' opens on ' + z);
    }
    // Hunter pets: beasts on the land you can walk first, the other side's last (a Night Elf of 11 was sent to Durotar for a boar)
    for (const [race, off, home] of [[4, /Tirisfal|Durotar|Mulgore|Barrens|Silverpine/, /Teldrassil|Darkshore/], [2, /Elwynn|Dun Morogh|Teldrassil|Darkshore|Westfall|Loch Modan/, /Durotar|Mulgore|Barrens/]]) {
      await C({ cls: 'HUNTER', race, level: 11 }); await g.goto(BASE + 'hunter-pets/', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => document.querySelectorAll('.hp-tb').length > 8));
      const l = await g.evaluate(() => [...document.querySelectorAll('.hp-tl')].map(b => [...b.querySelectorAll('.hp-tb:not(.hi) small')].map(x => x.textContent))).then(x => x.filter(y => y.length));
      const away = l.filter(x => off.test(x[0]) && !x.every(y => off.test(y))), first = l.filter(x => home.test(x[0])).length;
      await g.goto(BASE + 'hunter-pets/?v=beasts', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('.rr-zsel select option:checked')));
      const z = await g.evaluate(() => document.querySelector('.rr-zsel select option:checked').textContent);
      if (l.length < 3 || away.length || !first || !home.test(z)) bad.push('Hunter pets, race ' + race + ': ' + JSON.stringify({ away: away.slice(0, 2), first, z })); }
    // whose prices: a page that asks for a house itself said "Horde auction house" above Alliance prices (Waylaid Crates, Recipes, Flips)
    for (const [race, h, want] of [[1, '', /^Alliance auction house/], [2, '', /^Horde auction house/], [1, 'us-116', /^neutral auction house/]]) for (const u of ['waylaid-crates/', 'recipe/16729', 'vendor-flips/']) {
      await C({ cls: 'WARRIOR', race, level: 60 }, { 'ws.house': h, 'ws.houseBy': h ? 'pick' : '', 'ws.site': '' }); await g.goto(BASE + u, { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!window.wsSiteName));
      const n = await g.evaluate(() => wsSiteName()); if (!want.test(n)) bad.push('/' + u + ' names the ' + n + ' for race ' + race + ' ' + h);
    }
    await C(HW, { 'ws.house': '', 'ws.houseBy': '', 'ws.site': '' });
    // a tool is for every class (Mining Pick: "Hunters can't use Miscellaneous"), a wand still isn't a Warrior's
    for (const [id, want] of [[2901, /a tool, every class/], [6256, /a tool, every class/], [5069, /can't use Wands/]]) {
      await g.goto(BASE + 'item/' + id, { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('.hd-up'))); const t = await g.evaluate(() => (document.querySelector('.hd-up') || {}).textContent || ''); if (!want.test(t)) bad.push('item ' + id + ' for a Warrior: ' + t);
    }
    // a list of vendors too long for the page keeps some of each side (Mining Pick, 138 vendors: all 20 on the page were the Alliance's)
    { const D = path.join(ROOT, 'item', 'data'), one = []; let n = 0;
      for (const f of fs.readdirSync(D).filter(f => /^i\d\d\.json$/.test(f))) for (const [id, x] of Object.entries(JSON.parse(fs.readFileSync(path.join(D, f))))) { const s = x.src || {}; if (!s.v || !(s.vn > s.v.length)) continue; n++; if (!['A', 'H'].every(k => s.v.filter(r => r[5] === k).length >= 3)) one.push(x.n); }
      if (n < 100 || one.length) bad.push(n + ' long vendor lists, one side only: ' + one.slice(0, 5).join(', ')); }
    // Priest spells never asks a Warrior with a file or class picked to load one
    await g.goto(BASE + 'class-spells/?c=priest', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('.cs-you')));
    if (await g.evaluate(() => /Load/.test(document.querySelector('.cs-you').textContent))) bad.push('Priest spells asks a Warrior for the game files');
    // a mistyped tab in a link opened an empty guide, and a link to another tab of the same guide did nothing
    await g.goto(BASE + 'warrior-guide/#foo', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('[data-tab]')));
    const tab = () => g.evaluate(() => (document.querySelector('[data-tab][aria-selected="true"]') || { dataset: {} }).dataset.tab), t1 = await tab(); await g.evaluate(() => { location.hash = 'gear'; }); await until(g, async () => (await tab()) === 'gear', 3000);
    if (t1 !== 'now' || (await tab()) !== 'gear') bad.push('guide tabs: ' + t1 + ', then ' + (await tab()));
    // Gear upgrades: two one-handers are one card, whichever hand each is in (pairs come up once prices are in: 'Site is live' sees them)
    await g.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => document.querySelectorAll('#toplist .trow').length > 3), 15000);
    const two = await g.evaluate(() => [...document.querySelectorAll('#toplist .trow')].map(e => [...e.querySelectorAll('.nm:first-child .pn')].map(x => x.textContent.trim()).sort().join('+') || e.querySelector('.nm').textContent));
    if (new Set(two).size !== two.length) bad.push('top cards: ' + two.join(' | '));
    bad.length ? fail('mylevel', 'class guides', bad.join('; ')) : ok('mylevel', 'class guides', `your side and level, a hand pick stays until you level, My character never changes; level 60 opens ${dl[0]}; one card a weapon pair`);
    g.errs.length ? fail('mylevel', 'class guides', g.errs.join(' | ')) : 0;
    await g.context().close();
  }

  // ---- transmog: Home's 3D character wears the transmog jj Snapshot 1.19 saves (21 Dec, Jun: "follow the transmog") ----
  console.log('transmog: Home character draws your transmog');
  {
    const TM = path.join(TMP, 'tm', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(TM));
    // Soldier's Wristguards worn, shown as Felheart Bracers (ItemAppearance 68122, a look only the transmog export has: lp/ pack)
    // (22 Dec, jj Snapshot 1.20) the save's body type (sex 3 = female) picks the body: Jun's character is a woman
    fs.writeFileSync(TM, gearText(Math.floor(Date.now() / 1000) - 300).replace('["level"] = 40,', '["level"] = 60,\n["raceId"] = 2,\n["sex"] = 3,')
      .replace('GearSnapshotDB = {\n', 'GearSnapshotDB = {\n["look"] = {\n[9] = {\n["s"] = 163073,\n["v"] = 68122,\n},\n},\n'));
    const pg = await newPage(), got = [];
    pg.on('response', r => { if (/\/assets\/char\/(looks\.json|lp\/\d+\.bin|b\/\d+-\d\.json)$/.test(r.url())) got.push(r.status() + ' ' + r.url().replace(/^.*\/assets\/char\//, '')); });
    await pg.goto(BASE, { waitUntil: 'load' });
    await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await clearToast(pg); await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), TM); await until(pg, async () => /Loaded|blank|empty/i.test(await toastText(pg))); await pg.keyboard.press('Escape');
    await until(pg, async () => got.some(g => /lp\//.test(g)), 15000);
    const lead = await pg.evaluate(() => (document.querySelector('.ws-top.has-char .ws-lead') || {}).textContent || '');
    const okNet = got.some(g => /^200 looks\.json/.test(g)) && got.some(g => /^200 lp\//.test(g)) && !got.some(g => !/^200 /.test(g));
    okNet && /your transmog, /.test(lead) && !/from your game files/.test(lead) ? ok('transmog', '/', `transmog look drawn from its pack (${got.join(', ')}); "${lead}"`) :
      fail('transmog', '/', 'transmog not drawn: ' + JSON.stringify({ got, lead }));
    got.some(g => /^200 b\/2-1\.json/.test(g)) && !got.some(g => /b\/2-0\.json/.test(g)) ? ok('transmog', '/', 'the save\'s body type (sex 3) draws the female body') :
      fail('transmog', '/', 'body type from the save not used: ' + JSON.stringify(got.filter(g => /b\//.test(g))));
    pg.errs.length ? fail('transmog', '/', pg.errs.join(' | ')) : ok('transmog', '/', 'no script errors');
    await pg.context().close();
    // 22 Dec: Jun's Soul Harvester never showed on his back. A worn model's own pictures are parts 1, 2... of its file (part 0 is
    // the mesh) while its draws count them from 0: every numbered picture must be a picture, in m/ files and in the lp/ packs.
    const CH = path.join(ROOT, 'assets', 'char'), bad = []; let nm = 0;
    const head = b => { const n = b.readUInt32LE(0); return { meta: JSON.parse(b.subarray(4, 4 + n).toString('utf8')), at: 4 + n }; };
    const model = (b, name) => {
      const { meta, at } = head(b); nm++;
      for (const d of meta.draws || []) if (typeof d.tex === 'number') {
        const s = meta.b[d.tex + 1], pic = s && b.subarray(at + s[0], at + s[0] + s[1]);
        if (!pic || pic.toString('latin1', 0, 4) !== 'RIFF' || pic.toString('latin1', 8, 12) !== 'WEBP') bad.push(name + ' picture ' + d.tex);
      }
    };
    for (const f of fs.readdirSync(path.join(CH, 'm'))) if (f.endsWith('.bin')) model(fs.readFileSync(path.join(CH, 'm', f)), 'm/' + f);
    for (const f of fs.readdirSync(path.join(CH, 'lp'))) if (f.endsWith('.bin')) {
      const b = fs.readFileSync(path.join(CH, 'lp', f)), { meta, at } = head(b);
      for (const [k, i] of Object.entries(meta.f || {})) if (k[0] === 'm') { const s = meta.b[i]; model(b.subarray(at + s[0], at + s[0] + s[1]), 'lp/' + f + ' ' + k); }
    }
    bad.length ? fail('transmog', '/', 'model pictures not where the draws point: ' + bad.slice(0, 5).join(', ') + (bad.length > 5 ? ` (+${bad.length - 5})` : '')) :
      ok('transmog', '/', `every model's own pictures sit where its draws point (${nm} models)`);
  }

  // ---- alive: Home's living top and its "now" band (22 Dec, Jun: "make the main home page more alive", "everything to align") ----
  console.log('alive: Home: scene, character moves, prices on the move, one grid');
  {
    // every body has its moves, every spec its scene
    const CH = path.join(ROOT, 'assets', 'char'), body = fs.readdirSync(path.join(CH, 'b')).filter(f => /^\d+-\d\.json$/.test(f)).map(f => f.slice(0, -5)), gone = [];
    for (const b of body) for (const k of ['idle', 'emote']) if (!fs.existsSync(path.join(CH, 'b', `${b}.${k}.bin`))) gone.push(`${b}.${k}.bin`);
    const SP = fs.readFileSync(path.join(ROOT, 'assets', 'site.js'), 'utf8').match(/var SCENE = \{[\s\S]*?\};/)[0].match(/'[a-z]+-[a-z]+'(?=: \[)/g).map(x => x.slice(1, -1));
    for (const s of SP) if (!fs.existsSync(path.join(CH, 'scene', s + '.webp'))) gone.push(s + '.webp');
    !gone.length && body.length === 18 && SP.length === 28 ? ok('alive', '/', '18 bodies have their moves, 28 specs their scene') : fail('alive', '/', `${body.length} bodies, ${SP.length} scenes, missing ${gone.join(', ')}`);
    // the hourly price job's materials list: only what trades, usual = the middle of the last 7 days, most coin first
    const py = JSON.parse(require('child_process').execFileSync('python3', ['-c', `
import sys, json; sys.path.insert(0, ${JSON.stringify(__dirname)}); import blizzard_prices as B
snap = 1796526303; day = B.day_of(snap)
H = lambda *p: {day - len(p) + i: [v, v, 1, None, 0, None] for i, v in enumerate(p)}
names = {1: ('Test Cloth', 1, 'x'), 2: ('Test Bar', 1, 'x'), 3: ('Test Rare', 1, 'x'), 4: ('Test New', 1, 'x')}
items = {1: [80, 500, 9], 2: [900, 40, 5], 3: [50, 2, 1], 4: [50, 90, 9]}
hist = {1: H(100, 100, 90, 110, 100, 300), 2: H(500, 500, 500, 500, 500), 3: H(1, 1, 1, 1, 1, 1), 4: H(5, 5)}
cur = {1: (1, 30, 5, 3, ()), 2: (1, 470, 80, 3, ()), 3: (2, 10, 900, 3, ()), 4: (2, 30, 950, 3, ())}
if B.depths(cur) != {1: 80, 2: 950}: names[1] = ('depths ' + str(B.depths(cur)), 1, 'x')
items[1][0] = 5   # 30 cheap pieces are no fall of a price
print(B.mats_text(snap, items, hist, {1: [900], 2: [60], 3: [900], 4: [900]}, names, {1: 80}))
`]).toString());
    const got = JSON.stringify(py.i);
    got === JSON.stringify([[1, 'Test Cloth', 1, 'x', 80, 100, 500, 900, [100, 100, 90, 110, 100, 300, 80]], [2, 'Test Bar', 1, 'x', 900, 500, 40, 60, [500, 500, 500, 500, 500, 900]]])
      ? ok('alive', 'blizzard_prices.py', 'materials: what trades, with its usual price and 14 day line') : fail('alive', 'blizzard_prices.py', got);

    // the Worker stores that list and serves one house's part
    { const os = require('os'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'mats-')), kv = {};
      require('child_process').execFileSync('python3', ['-c', `import sys; sys.path.insert(0, ${JSON.stringify(__dirname)}); import blizzard_prices as B
open(${JSON.stringify(d)} + '/m.bin', 'wb').write(B.bundle('us', 'm', 1796526303, [(113, '{"t":113}' + ' ' * 3000), (114, '{"t":114}')], {}))`]);
      fs.copyFileSync(path.join(__dirname, '..', 'src', 'bliz.js'), path.join(d, 'bliz.mjs')); const W = await import(require('url').pathToFileURL(path.join(d, 'bliz.mjs')).href), b = fs.readFileSync(path.join(d, 'm.bin'));
      const env = { WOW: { getWithMetadata: async k => kv[k] || { value: null, metadata: null }, put: async (k, value, o) => { kv[k] = { value, metadata: o.metadata }; } } };
      const st = await W.storeBundle({ arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }, env, new URL('https://x/api/admin/bliz?r=us&k=m'));
      const r = await W.section(env, 'm', 'us', '114'), t = r && require('zlib').gunzipSync(Buffer.from(await r.arrayBuffer())).toString(), none = await W.section(env, 'm', 'us', '999');
      st.status === 200 && t === '{"t":114}' && none === null ? ok('alive', '/api/blizm', 'the Worker keeps the list and serves your house\'s part') : fail('alive', '/api/blizm', JSON.stringify({ st: st.status, t, none }));
      fs.rmSync(d, { recursive: true, force: true }); }

    const mats = (age, f) => JSON.stringify({ asOf: Math.floor(Date.now() / 1000) - age, i: Array.from({ length: 12 }, (_, i) => { const now = Math.round(1000 * (1 + f(i) / 100)); return [2589 + i, 'Test ' + i, 1, 'inv_fabric_linen_01', now, 1000, 90, 200, [1000, 990, 1010, 1000, 1000, 1000, now]]; }) });
    const feed = { v: mats(600, i => [5, -40, 25, 12, -11, 60, 2, 30, -15, 11, 3, 1][i]) };
    const open = async (w, h) => { const pg = await newPage(); await pg.setViewportSize({ width: w, height: h });
      await pg.route('**/api/blizm*', r => r.fulfill({ contentType: 'application/json', body: feed.v })); return pg; };
    const rows = pg => pg.evaluate(() => ({ hid: (document.querySelector('.ws-now') || { hidden: true }).hidden, h: (document.querySelector('.ws-now h2') || {}).textContent, old: !!document.querySelector('.ws-nage.old'),
      r: [...document.querySelectorAll('.ws-nr')].map(e => e.querySelector('b').textContent + ' ' + e.querySelector('.ws-nvs').textContent + (e.querySelector('small') ? ' ' + e.querySelector('small').textContent : '')) }));

    // no feed: no empty section, and no made-up character for a new visitor
    let pg = await newPage(); await pg.goto(BASE, { waitUntil: 'load' }); await pg.waitForTimeout(500);
    await until(pg, async () => (await rows(pg)).hid) && !(await pg.$('.ws-top.has-char')) ? ok('alive', '/', 'no prices: the section stays away; a new visitor gets no made-up character') : fail('alive', '/', 'new visitor: ' + JSON.stringify(await rows(pg)));
    await pg.context().close();
    // a new visitor's top: the nine classes take turns, one round, 8 seconds each; pointing previews, a click picks, the button changes the words in place
    { const top = p => p.evaluate(() => { const q = x => document.querySelector(x), y = x => Math.round(q(x).getBoundingClientRect().top), all = x => [...document.querySelectorAll(x)].map(e => e.dataset.c), sc = q('.ws-scene:not(.out) .ws-scene-art');
        return { lit: all('.ws-pcs .lit').join(), on: all('.ws-pcs .on').join(), art: sc ? (sc.style.backgroundImage.match(/scene\/([a-z]+)-/) || [])[1].toUpperCase() : '', word: (q('.ws-pcn') || {}).textContent, gold: !!q('.ws-pgo .main'), act: document.activeElement.matches('[data-l]'), h: y('.ws-h'), start: y('.ws-start'), title: q('.ws-h').textContent, picker: !q('.ws-pick').hidden, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
      const art = async (p, c) => { await until(p, async () => (await top(p)).art === c, 4000); return top(p); };   // (its picture has to arrive)
      const nv = async (w, h, o) => { const p = await newPage(); await p.setViewportSize({ width: w, height: h }); if (o && o.calm) await p.emulateMedia({ reducedMotion: 'reduce' }); await p.clock.install(); await p.goto(BASE, { waitUntil: 'load' });
        if (o && o.char) { await p.evaluate(c => localStorage.setItem('wf-char', c), o.char); await p.reload({ waitUntil: 'load' }); } await until(p, async () => !!(await top(p)).art, 8000); return p; };
      for (const [w, h] of [[1440, 900], [390, 844]]) {
        pg = await nv(w, h); const a = [await top(pg)]; for (let i = 0; i < 10; i++) { await pg.clock.runFor(8100); a.push(await art(pg, (await top(pg)).lit)); }
        const seen = new Set(a.map(x => x.lit)), tidy = a.every(x => x.lit && x.lit === x.art && !x.on && !x.gold && x.wide <= 0 && x.word === 'Pick your class');
        const same = () => a.slice(1).filter((x, i) => x.lit === a[i].lit).length;
        seen.size === 9 && tidy && same() === 2 ? ok('alive', '/', `${w}px: a new visitor sees the nine classes take turns once, each icon lit with its scene`) : fail('alive', '/', `${w}px, the round: ` + JSON.stringify([seen.size, tidy, same(), a[0], a[10]]));
        await pg.context().close();
        pg = await nv(w, h); const f = await top(pg), c = f.lit === 'MAGE' ? 'DRUID' : 'MAGE', nm = c[0] + c.slice(1).toLowerCase(), b = `[data-c="${c}"]`; let p1 = null, p2 = null;
        if (w > 640) { await pg.hover(b); p1 = await art(pg, c); await pg.mouse.move(5, 5); p2 = await top(pg); }
        await pg.click(b); await pg.mouse.move(5, 5); const p3 = await art(pg, c); await pg.clock.runFor(30000); const p4 = await top(pg);
        await pg.fill('[data-l]', '24'); await pg.click('[data-go]'); await pg.clock.runFor(1000); const p5 = await top(pg);
        const okp = (!p1 || (p1.lit === c && p1.art === c && p1.word === nm && !p1.on && !p1.gold && p2.word === 'Pick your class' && !p2.on)) && p3.on === c && p3.art === c && p3.word === nm && p3.gold && p3.act && p4.art === c && p4.on === c
          && p5.title === `Level 24 ${nm}` && !p5.picker && p5.art === c && p5.h === f.h && p5.start === f.start;
        okp ? ok('alive', '/', `${w}px: ${p1 ? 'pointing shows a class, ' : ''}a click picks it and ends the round, the button changes the title in place`) : fail('alive', '/', `${w}px, picking ${c}: ` + JSON.stringify({ f, p1, p2, p3, p4, p5 }));
        await pg.context().close();
      }
      // on a phone no title runs across a face (22 Dec, Paladin). FACE: where the faces are in each class's picture, as parts of its width and height
      { const FACE = { WARRIOR: [.83, .1, .9, .25], PALADIN: [.84, .14, .905, .3], HUNTER: [.84, .065, .99, .41], ROGUE: [.85, .05, .935, .31], PRIEST: [.9, .09, .94, .17], SHAMAN: [.78, .09, .845, .245], MAGE: [.895, .05, .965, .28], WARLOCK: [.9, .11, .98, .27], DRUID: [.83, .22, .92, .42] }, hit = [];
        for (const w of [320, 390, 430, 641, 768]) { pg = await nv(w, 844);
          for (const c of Object.keys(FACE)) { await pg.click(`[data-c="${c}"]`); await art(pg, c); const o = await pg.evaluate(f => { const a = document.querySelector('.ws-scene:not(.out) .ws-scene-art').getBoundingClientRect(), W = Math.max(a.width, a.height * 1612 / 774), H = W * 774 / 1612, k = innerWidth > 640 ? 1 : a.height / H, x = a.right - W * k, r = document.createRange(); r.selectNodeContents(document.querySelector('.ws-h'));
              const F = [x + f[0] * W * k, a.top + f[1] * H * k, x + f[2] * W * k, a.top + f[3] * H * k]; return [...r.getClientRects()].some(t => t.right > F[0] && t.left < F[2] && t.bottom - 6 > F[1] && t.top + 6 < F[3]); }, FACE[c]); if (o) hit.push(c + ' ' + w); }
          await pg.context().close(); }
        !hit.length ? ok('alive', '/', 'no title runs across a face, nine classes from 320 to 768px') : fail('alive', '/', 'title across a face: ' + hit.join(', ')); }
      // coming back with a class picked: no empty room where the picker was
      for (const [w, h] of [[1440, 900], [768, 900], [390, 844]]) { pg = await nv(w, h, { char: '{"level":24,"cls":"PALADIN"}' }); const g = await pg.evaluate(() => Math.round(document.querySelector('.ws-start h2').getBoundingClientRect().top - document.querySelector('.ws-lead').getBoundingClientRect().bottom));
        await pg.click('.ws-chg'); const fits = await pg.evaluate(() => document.querySelector('.ws-start').getBoundingClientRect().top - document.querySelector('.ws-pgo').getBoundingClientRect().bottom); await pg.context().close();
        g > 10 && g < 90 && fits > 10 ? ok('alive', '/', `${w}px: back with a class picked, the steps start ${g}px under the title; Change makes room again`) : fail('alive', '/', `${w}px: ${g}px between the title and the steps, ${fits}px under the picker`); }
      // the keyboard: arrows move, Enter picks, Enter in the Level box is the button
      pg = await nv(1440, 900); await pg.focus('[data-c="WARRIOR"]'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); const k1 = await art(pg, 'HUNTER');
      await pg.keyboard.press('Enter'); const k2 = await top(pg); await pg.keyboard.type('31'); await pg.keyboard.press('Enter'); await pg.clock.runFor(500); const k3 = await top(pg); await pg.context().close();
      k1.word === 'Hunter' && k1.art === 'HUNTER' && !k1.on && k2.on === 'HUNTER' && k2.act && k3.title === 'Level 31 Hunter' ? ok('alive', '/', 'the class picker works from the keyboard') : fail('alive', '/', 'keyboard: ' + JSON.stringify([k1, k2, k3]));
      // reduced motion: one scene, it changes only with a pick. Someone who picked before never sees the round
      pg = await nv(1440, 900, { calm: true }); const r1 = await top(pg); await pg.clock.runFor(20000); const r2 = await top(pg), rc = r1.art === 'MAGE' ? 'DRUID' : 'MAGE'; await pg.hover(`[data-c="${rc}"]`); await pg.waitForTimeout(400); const r3 = await top(pg);
      await pg.click(`[data-c="${rc}"]`); const r4 = await art(pg, rc); await pg.clock.runFor(1500); const rn = await pg.evaluate(() => document.querySelectorAll('.ws-scene').length); await pg.context().close();
      r1.art && r2.art === r1.art && r3.art === r1.art && r4.art === rc && rn === 1 ? ok('alive', '/', 'reduced motion: one scene, it changes only with a pick') : fail('alive', '/', 'reduced motion: ' + JSON.stringify([r1, r2, r3, r4, rn]));
      pg = await nv(1440, 900, { char: '{"level":30,"cls":"ROGUE"}' }); const o1 = await top(pg); await pg.clock.runFor(20000); const o2 = await top(pg); await pg.context().close();
      o1.art === 'ROGUE' && o2.art === 'ROGUE' && !o1.picker && !o2.picker ? ok('alive', '/', 'a class picked before keeps its own scene') : fail('alive', '/', 'picked before: ' + JSON.stringify([o1, o2])); }
    for (const [w, h] of [[1905, 1000], [1440, 900], [1280, 900], [1001, 900], [390, 844]]) {
      pg = await open(w, h); await pg.goto(BASE, { waitUntil: 'load' }); await pg.evaluate(() => localStorage.setItem('wf-char', '{"level":30,"cls":"PALADIN"}')); await pg.reload({ waitUntil: 'load' });
      await until(pg, async () => (await rows(pg)).r.length === 6 && !!(await pg.$('.ws-scene.in')), 8000);
      const s = await rows(pg), a = await pg.evaluate(() => {
        const q = x => document.querySelector(x), L = e => Math.round(e.getBoundingClientRect().left), R = e => Math.round(e.getBoundingClientRect().right), B = e => Math.round(e.getBoundingClientRect().bottom), T = [...document.querySelectorAll('.ws-tcs')];
        const last = T.map(t => { const c = [...t.children], y = c[c.length - 1].getBoundingClientRect().top; return c.filter(e => e.getBoundingClientRect().top === y).length; });
        return { scene: q('.ws-scene-art').style.backgroundImage, motes: document.querySelectorAll('.ws-motes i').length, wide: document.documentElement.scrollWidth > innerWidth + 1,
          left: ['.ws-pn', '.ws-tools', '.ws-start'].map(x => L(q(x))), top: L(q('.ws-h')), right: ['.ws-now', '.ws-tools'].map(x => R(q(x))), two: [L(q('.ws-now')), L(T[0].children[1])], three: [L(T[1].children[1]), L(document.querySelectorAll('.ws-start .ws-card')[1]) + 12], ends: [B(q('.ws-pn')), B(q('.ws-now'))], last,
          names: ['.ws-pn', '.ws-now'].map(x => L([...q(x).querySelectorAll('.ws-pnr b, .ws-nr b')].find(e => e.offsetWidth)) - L(q(x))),   // (both lists' names start equally far in, on phones too)
          beside: L(q('.ws-now')) > L(q('.ws-pn')) + 9, heads: ['.ws-pn', '.ws-now'].map(x => Math.round(q(x + ' .ws-pnh').getBoundingClientRect().height)), rows: T.map(t => { const y = {}; for (const e of t.children) { const k = Math.round(e.getBoundingClientRect().top); y[k] = (y[k] || 0) + 1; } return new Set(Object.values(y)).size; }),
          cut: [...document.querySelectorAll('.ws-tc b, .ws-tc small, .ws-tc em, .ws-pnr b')].filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent), title: q('.ws-h').textContent, chg: !!q('.ws-lead .ws-chg') }; });
      const same = v => v.every(x => Math.abs(x - v[0]) <= 1);
      s.h === 'Prices on the move' && !s.old && s.r.join('|') === 'Test 5 +60%|Test 1 −40%|Test 7 +30%|Test 2 +25%|Test 8 −15%|Test 3 +12%' && /paladin-retribution/.test(a.scene) && a.motes <= 14 && !a.wide
        ? ok('alive', '/', `${w}px: picked class's scene, the six that moved most (${s.r.join(', ')})`) : fail('alive', '/', `${w}px: ${JSON.stringify({ s, a })}`);
      // beside each other: both lists start and end together, on the cards' lines; ten cards are five a row only where the words fit
      same([a.top, ...a.left]) && same(a.right) && same(a.names) && same(a.heads) && a.rows.every(n => n === 1) && !a.cut.length && a.beside === (w >= 1280) && (!a.beside || (same(a.two) && same(a.ends))) && (w < 1440 || same(a.three))
        ? ok('alive', '/', `${w}px: title, columns and cards share their edges, both headings one height, full rows, no cut words`) : fail('alive', '/', `${w}px, not aligned: ${JSON.stringify(a)}`);
      if (w === 1280) {
        await pg.click('.ws-lead .ws-chg'); const b = await pg.evaluate(() => [document.querySelector('.ws-h').textContent, (document.querySelector('.ws-pick:not([hidden]) [data-l]') || {}).value, !!document.querySelector('.ws-chg')]);
        a.title === 'Level 30 Paladin' && a.chg && /^Know what to do next/.test(b[0]) && b[1] === '30' && !b[2] ? ok('alive', '/', 'a picked class is the title; Change opens the picker again') : fail('alive', '/', 'picked class: ' + JSON.stringify([a.title, a.chg, b]));
      }
      await pg.context().close();
    }
    // the cards are never blank (22 Dec: they waited for a scroll at nothing): untouched below the fold, printed, after a jump to the end, with reduced motion, without the site's script
    { const dim = p => p.evaluate(() => [...document.querySelectorAll('.ws-tgrp, .ws-tc')].filter(e => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x); if (+c.opacity < 1 || c.visibility !== 'visible' || c.display === 'none') return true; } return false; }).length), n = {};
      pg = await open(1280, 800); await pg.goto(BASE, { waitUntil: 'load' }); await pg.waitForTimeout(400); n.first = await dim(pg);
      await pg.emulateMedia({ media: 'print' }); n.print = await dim(pg); await pg.emulateMedia({ media: 'screen' });
      await pg.evaluate(() => scrollTo(0, 1e6)); await pg.waitForTimeout(900); n.jump = await dim(pg); n.cards = await pg.evaluate(() => document.querySelectorAll('.ws-tc').length);
      await pg.emulateMedia({ reducedMotion: 'reduce' }); await pg.reload({ waitUntil: 'load' }); n.calm = await dim(pg);
      await pg.route('**/assets/site.js*', r => r.fulfill({ contentType: 'text/javascript', body: '' })); await pg.reload({ waitUntil: 'load' }); n.noscript = await dim(pg); await pg.context().close();
      n.cards > 30 && !(n.first + n.print + n.jump + n.calm + n.noscript) ? ok('alive', '/', `all ${n.cards} tool cards show without a scroll, printed, after a jump to the end, with reduced motion and without the script`) : fail('alive', '/', 'blank tool cards: ' + JSON.stringify(n)); }
    // calm prices say so; old prices are marked
    feed.v = mats(4 * 3600, i => i % 4); pg = await open(1440, 900); await pg.goto(BASE, { waitUntil: 'load' }); await until(pg, async () => (await rows(pg)).r.length === 6);
    const calm = await rows(pg);
    calm.h === 'Prices are calm today' && calm.old && calm.r.length === 6 ? ok('alive', '/', 'calm prices say so, prices of 4 hours ago are marked old') : fail('alive', '/', JSON.stringify(calm));
    await pg.context().close();

    // a price row's hover is the game's own tooltip, as on every item link (22 Dec: "No details", with the price run into the name)
    feed.v = mats(600, i => 45 - i * 3);
    pg = await open(1440, 900); await pg.goto(BASE, { waitUntil: 'load' }); await until(pg, async () => (await rows(pg)).r.length === 6); await pg.hover('.ws-nr[href="/item/2592"]');
    const tip = () => pg.evaluate(() => (document.querySelector('.ws-it') || {}).innerText || '');
    await until(pg, async () => /^Wool Cloth\n[\s\S]*Sell Price/.test(await tip()), 6000) ? ok('alive', '/', 'a price row shows the game\'s own item tooltip') : fail('alive', '/', 'price row hover: ' + JSON.stringify(await tip()));
    await pg.context().close();

    // your own character: stands in the scene, waves once a visit, a click plays the next move and the hint goes, a drag doesn't; your bags come first
    const AL = path.join(TMP, 'alive', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(AL));
    fs.writeFileSync(AL, gearText(Math.floor(Date.now() / 1000) - 300).replace('["level"] = 40,', '["level"] = 60,\n["raceId"] = 2,\n["sex"] = 3,\n["spec"] = "destruction",\n["bags"] = {\n["chars"] = {\n["k"] = {\n["name"] = "Testchar",\n["bags"] = {\n[2593] = 14,\n},\n["bank"] = {\n[2593] = 6,\n},\n},\n},\n},'));
    feed.v = mats(600, i => [5, -40, 25, 12, -11, 60, 2, 30, -15, 11, 3, 1][i]);
    pg = await open(1905, 1000); const net = []; pg.on('request', r => { const m = /\/assets\/char\/(b\/[\w.-]+\.bin|scene\/.+)$/.exec(r.url()); if (m) net.push(m[1]); });
    await pg.goto(BASE, { waitUntil: 'load' }); await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
    await clearToast(pg); await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), AL); await until(pg, async () => /Loaded|blank|empty/i.test(await toastText(pg))); await pg.keyboard.press('Escape');
    const hi = await until(pg, () => pg.evaluate(() => sessionStorage.getItem('ws.hi') === '1'), 20000);
    const at = () => pg.evaluate(() => { const c = document.querySelector('.ws-top-char canvas').getBoundingClientRect(), L = x => Math.round(document.querySelector(x).getBoundingClientRect().left), card = document.querySelector('.ws-tcs.c3').children[1];
      return { x: c.left + c.width / 2, y: c.top + c.height * .6, hint: +getComputedStyle(document.querySelector('.ws-tag')).opacity, h: L('.ws-h'), card: Math.round(card.getBoundingClientRect().left), first: (document.querySelector('.ws-nr') || {}).textContent }; });
    let p = await at(); const hint0 = p.hint;
    await pg.mouse.move(p.x, p.y); await pg.mouse.down(); await pg.mouse.move(p.x + 60, p.y, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(400); const hint1 = (await at()).hint;
    await pg.mouse.click(p.x, p.y); await until(pg, async () => (await at()).hint === 0, 5000); p = await at();
    hi && hint0 === 1 && hint1 === 1 && p.hint === 0 && net.includes('b/2-1.emote.bin') && net.includes('scene/warlock-destruction.webp')
      ? ok('alive', '/', 'your character stands in its spec\'s scene, waves once, a click plays a move, a drag only turns') : fail('alive', '/', JSON.stringify({ hi, hint0, hint1, p, net }));
    /^Test 4you have 20/.test(p.first || '') && Math.abs(p.h - p.card) <= 1 ? ok('alive', '/', 'what is in your bags comes first; the title starts on the cards\' line') : fail('alive', '/', JSON.stringify(p));
    // the next page view: title and scene are there at once (from the last visit, even before the file is read), nothing jumps, no second wave
    net.length = 0; await pg.addInitScript(() => { window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await pg.reload({ waitUntil: 'load' }); const top0 = await pg.evaluate(() => (document.querySelector('.ws-top.has-char .ws-h') || {}).textContent);
    await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-top-char.on')), 15000); await pg.waitForTimeout(1500); p = await at(); const cls = await pg.evaluate(() => window.__cls);
    p.hint === 0 && top0 === 'Level 60 Orc Warlock' && cls < 0.02 && !net.includes('b/2-1.emote.bin') ? ok('alive', '/', `next view: your title at once, layout shift ${cls.toFixed(3)}, no second wave, no hint`)
      : fail('alive', '/', 'next view: ' + JSON.stringify({ hint: p.hint, top0, cls, net }));
    // reduced motion: nothing on the page moves by itself, with the character standing there
    await pg.emulateMedia({ reducedMotion: 'reduce' }); await pg.reload({ waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-top-char.on')), 15000); await pg.waitForTimeout(1500);
    const s1 = await pg.screenshot(); await pg.waitForTimeout(2500); const s2 = await pg.screenshot();
    s1.equals(s2) ? ok('alive', '/', 'reduced motion: the page and the character stand still') : fail('alive', '/', 'reduced motion: something still moves');
    pg.errs.length || pg.missing.length ? fail('alive', '/', pg.errs.concat(pg.missing).join(' | ')) : ok('alive', '/', 'no script errors, no missing files');
    await pg.context().close();

    // nothing of the character is ever cut off (23 Dec, Jun: "the model kinda cuts off", a male orc's scythe): every body with the
    // two longest weapons turned all the way round, and through every emote; read from the drawn picture, on a clock of our own
    {
      const run = async (rs, item, moves, [w, h, col]) => { const q = await newPage(); await q.setViewportSize({ width: 700, height: 600 });
        await q.addInitScript(() => { let T = 1000, k = []; performance.now = () => T; window.requestAnimationFrame = f => k.push(f); window.__step = ms => { T += ms; const x = k; k = []; x.forEach(f => f(T)); }; });
        await q.route('**/blank-c3', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><script src="/assets/char/char3d.js"></script>' }));
        await q.goto(BASE + 'blank-c3', { waitUntil: 'load' });
        const r = await q.evaluate(async ([rs, item, moves, w, h, col]) => {
          const box = document.createElement('div'), cv = document.createElement('canvas'); box.style.cssText = `width:${col / 2}px;height:${h / 2}px;margin-left:100px`; cv.style.cssText = `display:block;width:${w / 2}px;height:${h / 2}px;margin-left:${(col - w) / 4}px`; box.append(cv); document.body.append(box);
          const c = window.WFChar3D.mount(cv, '/assets/char/'); if (!c) return { no: 1 };
          c.set({ race: +rs.split('-')[0], sex: +rs.split('-')[1], gear: [{ item: 9850 }, { item, slot: 'main' }] }); c.live({ head: () => 0.045 });
          for (let i = 0; i < 400 && !c.ready(); i++) await new Promise(r => setTimeout(r, 25));
          const t = document.createElement('canvas'), x = t.getContext('2d', { willReadFrequently: true }), out = { cut: {}, col: 0, body: 0 };
          const look = (tag, side) => { const W = t.width = cv.width, H = t.height = cv.height; x.drawImage(cv, 0, 0); const d = x.getImageData(0, 0, W, H).data; let l = W, r = 0, a = H, b = 0;
            for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 40) { const X = n % W, Y = (n / W) | 0; if (X < l) l = X; if (X > r) r = X; if (Y < a) a = Y; if (Y > b) b = Y; }
            if (!l || !a || r >= W - 1 || b >= H - 1 || b < a) out.cut[tag] = (out.cut[tag] || 0) + 1; if (side && (l < (w - col) / 4 - 2 || r > (w + col) / 4 + 2)) out.col++; };
          __step(16); __step(16); const v = n => parseFloat(cv.style.getPropertyValue(n)); out.body = Math.round(2 * (v('--fy') - v('--by')));
          for (let i = 0; i < 12; i++) { c.setYaw(i * Math.PI / 6); __step(100); look('turned', true); } c.setYaw(0.25);
          for (const e of moves) { const p = c.play(e); if (!await p) { out.cut[e + ' did not play'] = 1; continue; } __step(16); for (let i = 0; i < 45; i++) { __step(90); look(e); } }
          return out;
        }, [rs, item, moves, w, h, col]).catch(e => ({ err: e.message.slice(0, 80) }));
        await q.context().close(); return r; };
      const bodies = fs.readdirSync(path.join(ROOT, 'assets', 'char', 'b')).filter(f => /^\d+-\d\.json$/.test(f)).map(f => f.slice(0, -5)), jobs = [], bad = [], small = [];
      for (const b of bodies) { jobs.push([b, 20536, [], [597, 522, 397]], [b, 11809, [], [359, 522, 311]]); }   // (a big window, a small one)
      for (const b of ['2-0', '7-0', '6-0', '4-0']) jobs.push([b, 20536, ['wave', 'cheer', 'flex', 'laugh', 'roar', 'salute', 'dance'], [597, 522, 397]]);
      jobs.push(['4-1', 20536, ['cheer'], [271, 522, 223]], ['2-0', 11809, ['cheer', 'dance'], [597, 522, 397]], ['2-0', 20536, ['cheer', 'dance'], [390, 350, 390]]);
      const n = jobs.length;
      await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) { const j = jobs.shift(), r = await run(...j); if (r.no || r.err || r.col || Object.keys(r.cut).length) bad.push(j[0] + ' with ' + j[1] + ', ' + j[3][0] + 'px: ' + JSON.stringify(r)); else if (r.body < 35) small.push(j[0] + ' ' + r.body + '%'); } }));
      !bad.length && !small.length ? ok('alive', 'char3d.js', `${n} looks: the longest weapons stay in the picture on all ${bodies.length} bodies, turned all the way round and through every emote`)
        : fail('alive', 'char3d.js', 'the character is cut off or too small: ' + bad.slice(0, 4).concat(small).join(' | '));
      // and the picture itself lies on the page: not above its top edge, not under the side panel, and the character clear of the title
      const M0 = path.join(TMP, 'alive0', 'GearSnapshot.lua'); fs.mkdirSync(path.dirname(M0)); fs.writeFileSync(M0, fs.readFileSync(AL, 'utf8').replace('["sex"] = 3,\n', ''));
      pg = await open(1905, 1000); await pg.goto(BASE, { waitUntil: 'load' }); await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; });
      await clearToast(pg); await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), M0); await until(pg, async () => /Loaded|blank|empty/i.test(await toastText(pg))); await pg.keyboard.press('Escape');
      const off = [];
      for (const w of [2560, 1905, 1440, 1280, 1001, 1000, 390, 320]) { await pg.setViewportSize({ width: w, height: 900 }); await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(200);
        const g = await pg.evaluate(() => { const R = q => document.querySelector(q).getBoundingClientRect(), c = R('.ws-top-char canvas'), b = R('.ws-top-char'), s = document.querySelector('.ws-side'), side = s && s.getClientRects().length && getComputedStyle(s).visibility !== 'hidden' ? R('.ws-side').right : 0; return { top: c.top, l: c.left - Math.max(0, side), r: innerWidth - c.right, col: b.right - R('.ws-h').left }; });
        if (g.top < -0.5 || g.l < -0.5 || g.r < -0.5 || (w > 1000 && g.col > 0)) off.push(w + 'px ' + JSON.stringify(g)); }
      off.length ? fail('alive', '/', 'the character\'s picture is partly off the page: ' + off.join(' | ')) : ok('alive', '/', 'the character\'s picture lies whole on the page, 320 to 2560 px');
      // a file from before jj Snapshot 1.20 doesn't say which body you have (23 Dec, Jun saw a male orc): the page says so and helps; a newer file takes that away
      const tag = () => pg.evaluate(() => document.querySelector('.ws-tag').innerText);
      await until(pg, async () => /^Not how you look/.test(await tag())); const t0 = await tag(); await pg.locator('.ws-tag a').click(); const pop = await pg.evaluate(() => !document.querySelector('#wsPop').hidden);
      await pg.keyboard.press('Escape'); await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; }); await clearToast(pg); await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), AL);
      await until(pg, async () => /^Drag to turn/.test(await tag())); const t1 = await tag();
      /^Not how you look\? Load your game files again$/.test(t0) && pop && /^Drag to turn/.test(t1) ? ok('alive', '/', 'an old file without your body type says so, one click to load again') : fail('alive', '/', 'old file: ' + JSON.stringify({ t0, pop, t1 }));
      await pg.context().close();
      // a linked folder with a newer file: the wrong character of the old file is never drawn
      pg = await newPage(); await pg.goto(BASE, { waitUntil: 'load' }); await pg.waitForTimeout(1000); const drawn = []; pg.on('request', r => { const m = /\/char\/b\/(\d+-\d)\.json/.exec(r.url()); if (m) drawn.push(m[1]); });
      await pg.evaluate(async ([o, n]) => { const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('WTF', { create: true }); let d = root; for (const x of ['Account', 'TEST', 'Realm', 'Testchar', 'SavedVariables']) d = await d.getDirectoryHandle(x, { create: true });
        const w = await (await d.getFileHandle('GearSnapshot.lua', { create: true })).createWritable(); await w.write(n); await w.close();
        await new Promise((res, rej) => { const r = indexedDB.open('ws-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'key' }); r.onsuccess = () => { const u = new TextEncoder().encode(o), t = r.result.transaction('files', 'readwrite'), f = t.objectStore('files');
          f.put({ key: 'dir', handle: root, name: 'WTF' }); f.put({ key: 'snap', name: 'GearSnapshot.lua', at: 1, mod: 1, size: u.length, data: u.buffer }); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; }; });
        localStorage.setItem('ws.dir', 'WTF'); localStorage.setItem('ws.files', JSON.stringify({ snap: { name: 'GearSnapshot.lua', at: 1, mod: 1, size: o.length } })); }, [fs.readFileSync(M0, 'utf8'), fs.readFileSync(AL, 'utf8')]);
      await pg.reload({ waitUntil: 'load' }); await until(pg, async () => drawn.length > 0, 12000); await pg.waitForTimeout(800);
      drawn.join() === '2-1' ? ok('alive', '/', 'a linked folder with a newer file: only the right character shows') : fail('alive', '/', 'linked folder: bodies drawn ' + (drawn.join() || 'none') + ', not only 2-1');
      await pg.context().close();
    }
  }

  // ---- looks: item links show the game tooltip, an open card stands out from the cards behind, Who's leveling tiles in one strip (8 Dec, Jun) ----
  console.log('looks: item tooltips, open cards, Who\'s levelling tiles');
  {
    const pg = await newPage();
    await pg.goto(BASE + 'item/?q=thunderfury', { waitUntil: 'load' });
    const link = pg.locator('a[href^="/item/"]:not([data-item])', { hasText: 'Thunderfury' }).first();
    await link.waitFor({ timeout: 8000 }); await link.hover();
    await until(pg, () => pg.evaluate(() => /Sell Price/.test((document.querySelector('.ws-npc.ws-it') || {}).textContent || '')), 6000);
    const tt = await pg.evaluate(() => (document.querySelector('.ws-npc.ws-it') || {}).textContent || '');
    /Thunderfury/.test(tt) && /One-Hand/.test(tt) && /Sell Price/.test(tt) ? ok('looks', '/item/', 'hovering an item link shows its game tooltip') : fail('looks', '/item/', 'item link tooltip: ' + tt.slice(0, 120));
    // an open card has its own face and edge, not the same frame as the cards behind it
    await pg.goto(BASE + 'mat-timing/', { waitUntil: 'load' });
    const mc = pg.locator('.mc', { hasText: 'Wool Cloth' }).first(); await mc.waitFor({ timeout: 8000 }); await mc.click(); await pg.waitForTimeout(300);
    const cs = await pg.evaluate(() => { const o = document.querySelector('.mc.wf-open'), n = document.querySelector('.mc:not(.wf-open)'); if (!o || !n) return null;
      const a = getComputedStyle(o), b = getComputedStyle(n); return { bi: a.borderImageSource, bg: a.backgroundColor, nbg: b.backgroundColor, bc: a.borderTopColor, nbc: b.borderTopColor }; });
    cs && cs.bi === 'none' && cs.bg !== cs.nbg && cs.bc !== cs.nbc ? ok('looks', '/mat-timing/', 'an open card has its own face and edge') : fail('looks', '/mat-timing/', 'open card blends in: ' + JSON.stringify(cs));
    // Who's leveling (board review 12 Dec): one strip of 7 on a wide screen, every band from 10 to 60 so the shares add up to 100%
    const tl = await pg.evaluate(() => [...document.querySelectorAll('#tiles .tile')].map((t, i) => ({ top: Math.round(t.getBoundingClientRect().top), k: t.querySelector('.k').textContent, t: (t.querySelector(i === 6 ? '.d' : '.v') || {}).textContent || '' })));
    const pcs = tl.slice(1).map(t => parseFloat(t.t) || 0), sum = Math.round(pcs.reduce((a, b) => a + b, 0));
    tl.length === 7 && new Set(tl.map(t => t.top)).size === 1 && /10.19/.test(tl[1].k) && /60/.test(tl[6].k) && Math.abs(sum - 100) <= 3
      ? ok('looks', '/mat-timing/', `7 numbers in one strip, the level bands add up to ${sum}%`) : fail('looks', '/mat-timing/', 'tiles: ' + JSON.stringify({ tl, sum }));
    // a hover preview never leaves a half-covered card's text showing below it (board review 12 Dec, Compare every slot)
    await pg.setViewportSize({ width: 1400, height: 1000 });
    await pg.goto(BASE, { waitUntil: 'load' });
    await pg.evaluate(() => localStorage.setItem('crafted-upgrades-v1', JSON.stringify({ cls: 'WARLOCK', spec: 'demonology', race: '2', level: 58 })));
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' });
    await pg.locator('#slotH').click({ timeout: 15000 });
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('#slots .opt').length > 4), 15000);
    // a card with a shorter visible card under it, so the preview is sure to grow past that one
    await pg.evaluate(() => { const vis = e => e && e.offsetParent !== null; for (const o of document.querySelectorAll('#slots .opt')) { const n = o.nextElementSibling;
      if (vis(o) && !o.matches('.best') && n && n.matches('.opt') && vis(n)) { o.dataset.t = '1'; break; }   // (the pick's own card keeps its gold edge)
      } });
    const tgt = pg.locator('#slots .opt[data-t="1"]'); await tgt.scrollIntoViewIfNeeded(); await pg.evaluate(() => scrollBy(0, 60)); await tgt.hover(); await pg.waitForTimeout(700);
    const pv = await pg.evaluate(() => { const c = document.querySelector('.wf-peek'); if (!c) return null; const b = c.getBoundingClientRect(), bad = [];
      for (const s of c.parentElement.children) { if (s === c) continue; const r = s.getBoundingClientRect(); if (r.top < b.bottom - 1 && r.bottom > b.bottom + 1 && r.top > b.top && +getComputedStyle(s).opacity > 0.05) bad.push(s.textContent.trim().slice(0, 40)); }
      return { bad, edge: getComputedStyle(c).borderTopColor, best: getComputedStyle(document.querySelector('#slots .opt.best')).borderTopColor }; });
    pv && !pv.bad.length && pv.edge !== pv.best ? ok('looks', '/gear-upgrades/', 'a hover preview hides the card it half covers; its edge is not the gold "pick" edge')
      : fail('looks', '/gear-upgrades/', 'hover preview: ' + JSON.stringify(pv));
    pg.errs.length ? fail('looks', '/', pg.errs.join(' | ')) : ok('looks', '/', 'no script errors');
    await pg.context().close();
  }

  // ---- fixed: one check for each site bug Jun reported before 4 Dec that a page test can see (4 Dec audit:
  // Jun, "if that issue comes back, other issues might come back"). The rest run in check-vendor-prices.cjs,
  // check-routes.cjs and check_gear_snapshot.py (same workflow) or in the route checks. ----
  console.log('fixed: site bugs Jun reported before stay fixed');
  {
    const p = 'gear-upgrades/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    const r = await pg.evaluate(() => {
      let n = 0; const dup = [];
      for (const s of document.querySelectorAll('article.slot')) { const seen = {}; for (const o of s.querySelectorAll('.opt[data-cid]')) { n++; if (seen[o.dataset.cid]) dup.push(s.id + ' ' + o.dataset.cid); seen[o.dataset.cid] = 1; } }
      const ah = [...document.querySelectorAll('.opt .sn')].map(e => e.textContent).filter(t => /auction house/i.test(t));
      return { n, dup, ah: ah.length, bad: ah.filter(t => !/(Horde|Alliance) auction house/.test(t)).length };
    });
    r.n >= 100 ? ok('fixed', '/' + p, `${r.n} upgrade options listed (18 Nov: the page lost all its items)`) : fail('fixed', '/' + p, `only ${r.n} upgrade options (18 Nov: the page lost its items)`);
    !r.dup.length ? ok('fixed', '/' + p, 'no item listed twice in a slot (25 Nov: same weapon pair twice)') : fail('fixed', '/' + p, 'listed twice: ' + r.dup.slice(0, 3).join(', '));
    r.ah && !r.bad ? ok('fixed', '/' + p, 'auction house rows name the Horde or Alliance house (22 Nov: Band of the Unicorn at Booty Bay)') : fail('fixed', '/' + p, `auction house rows that don't say which house: ${r.bad} of ${r.ah}`);
    // 28 Nov: a save from a loading screen (no gear, blank realm) wiped the gear; it must be skipped, keeping the gear
    const worn = () => pg.evaluate(() => { const w = document.querySelector('#slot-wrist .worn'); return w ? w.textContent : ''; });
    try {
      await pg.setInputFiles('#gearfile', GEAR); await until(pg, async () => /Soldier's Wristguards/.test(await worn()));
      const w1 = await worn();
      {   // (23 Dec) on a phone the name of what you wear was cut: "Soldier's Wris…"
        const v = pg.viewportSize(); await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(300);
        const cut = await pg.evaluate(() => [...document.querySelectorAll('.gs .dt .nm')].filter(e => e.checkVisibility()).map(e => [e.textContent.trim(), e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2])); await pg.setViewportSize(v);
        cut.length && !cut.some(x => x[1]) ? ok('fixed', '/' + p, 'the name of what you wear is whole on a phone') : fail('fixed', '/' + p, 'names of what you wear on a phone: ' + JSON.stringify(cut.slice(0, 4))); }
      {   // (23 Dec) the plan's groups add up to its number, no blank boxes, a step's price stays at the right on a phone, and the Tailoring answer agrees with the plan above it
        const v = pg.viewportSize(); await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(400);
        const r = await pg.evaluate(() => { document.querySelectorAll('.wf-folded .wf-fold').forEach(b => b.click()); const bad = [], d = document.querySelector('#tiles .d').textContent, m = /^(\d+) upgrades?(?:: ([^.]*))?/.exec(d.replace(/\([^)]*\)/g, '')), sum = m && m[2] ? (m[2].replace(/Tailoring to \d+/, '').match(/\d+/g) || []).reduce((a, x) => a + +x, 0) : 0; if (!m || +m[1] !== sum) bad.push('groups add up to ' + sum + ': ' + d);
          const blank = [...document.querySelectorAll('#minibar .mb')].filter(b => !b.querySelector('img')).length + [...document.querySelectorAll('#slots .worn')].filter(w => !w.querySelector('img')).length; if (blank) bad.push(blank + ' blank boxes');
          document.querySelectorAll('.step > .shead').forEach(h => { const a = h.querySelector('.t'), b = h.querySelector('.right'); if (a && b && b.offsetWidth && (b.getBoundingClientRect().top > a.getBoundingClientRect().bottom - 4 || Math.abs(b.getBoundingClientRect().right - h.getBoundingClientRect().right) > 3)) bad.push('price under the title: ' + h.textContent.slice(0, 40)); });
          const val = t => { let v = 0; t.replace(/([\d,]+)\s*([gsc])/g, (_, n, u) => { v += +n.replace(/,/g, '') * { g: 1e4, s: 100, c: 1 }[u]; }); return v; }, big = document.querySelector('#tiles .tile.main .v'), parts = [...document.querySelectorAll('.step > .shead .right .num')].map(e => val(e.textContent)), add = parts.reduce((x, y) => x + y, 0); if (big && add && /\d/.test(big.textContent) && val(big.textContent) !== add) bad.push('total ' + big.textContent + ', the steps make ' + add);
          document.querySelectorAll('.mats').forEach(m => { const R = [...m.querySelectorAll('.mat > .muted')].map(e => e.getBoundingClientRect().right); if (m.checkVisibility() && Math.max(...R) - Math.min(...R) > 1.5) bad.push('prices of a craft on several edges'); });
          const n = document.querySelector('#msNote').textContent, craft = document.querySelector('.step.craft'); if (craft && /No Tailoring craft beats/.test(n)) bad.push('Tailoring answer: ' + n); return bad; });
        await pg.setViewportSize(v); r.length ? fail('fixed', '/' + p, r.slice(0, 4).join(' | ')) : ok('fixed', '/' + p, 'the plan adds up, no blank boxes, prices at the right on a phone'); }
      await pg.setInputFiles('#gearfile', BLANK); await pg.waitForTimeout(1200);
      const w2 = await worn(), msg = await pg.evaluate(() => (document.querySelector('#gearmsg') || {}).textContent || '');
      !/Soldier's Wristguards/.test(w1) ? fail('fixed', '/' + p, 'a gear file did not show its wrist item') :
        /Soldier's Wristguards/.test(w2) && /still loading/.test(msg) ? ok('fixed', '/' + p, 'a blank loading-screen save keeps your gear (28 Nov)') :
        fail('fixed', '/' + p, `a blank loading-screen save replaced the gear (wrist: "${w2.trim().slice(0, 60)}", note: "${msg.slice(0, 60)}")`);
    } catch (e) { fail('fixed', '/' + p, 'gear file: ' + e.message.slice(0, 120)); }
    // (Gear Snapshot 1.16) the spec Junhots Gear saved opens directly with the site's own key, and the page says where it came from
    try {
      await pg.setInputFiles('#gearfile', GSPEC);
      await until(pg, async () => /jj Gear/.test(await pg.evaluate(() => document.getElementById('charNote').textContent)), 6000);
      const g = await pg.evaluate(() => ({ spec: (document.querySelector('#specPick [aria-pressed="true"]') || {}).dataset, note: document.getElementById('charNote').textContent }));
      g.spec && g.spec.s === 'bear' && /spec: your pick in jj Gear/.test(g.note) ? ok('fixed', '/' + p, 'Gear Snapshot 1.16: a Bear spec picked in Junhots Gear opens as Bear, "spec: your pick in Junhots Gear"')
        : fail('fixed', '/' + p, 'Junhots Gear spec: ' + JSON.stringify({ spec: g.spec && g.spec.s, note: g.note.slice(0, 120) }));
      await pg.setInputFiles('#gearfile', GEAR); await until(pg, async () => /Soldier's Wristguards/.test(await worn()));
    } catch (e) { fail('fixed', '/' + p, 'Junhots Gear spec: ' + e.message.slice(0, 120)); }
    // an upgrade you already own is listed as yours, "equip it", not as a drop or a price, and isn't counted in the source chips (board, 5 Dec)
    try {
      const top = () => pg.evaluate(() => [...document.querySelectorAll('#toplist .trow')].map(r => { const n = r.querySelector('.nm'); return { id: n.dataset.item, n: n.textContent, cost: (r.querySelector('.cost') || {}).textContent || '' }; }));
      const all = () => pg.evaluate(() => +((document.querySelector('#srcChips [data-cat="all"] .n') || {}).textContent || 0));
      const pick = (await top()).find(r => /^\d+$/.test(r.id) && !/ \+ | of /.test(r.n)), n0 = await all();
      if (!pick) throw new Error('no plain item in the top list');
      const f = OWNF('g');
      fs.writeFileSync(f, withBags(gearText(1795000200), [+pick.id]));
      await pg.setInputFiles('#gearfile', f);
      const row = async () => (await top()).find(r => r.id === pick.id) || {};
      await until(pg, async () => (await row()).cost === 'equip it', 8000);
      // says it once (board, 5 Dec): "Chest · In your bags" and "equip it" under the gain; no "Upgrade now", no where-to-get block
      const r1 = await row(), n1 = await all(), card = await pg.evaluate(id => { const r = [...document.querySelectorAll('#toplist .trow')].find(t => t.querySelector('.nm').dataset.item === id); return r ? { t: r.textContent, b: (r.querySelector('[data-got]') || {}).textContent } : {}; }, pick.id);
      const times = w => (card.t || '').split(w).length - 1;
      r1.cost === 'equip it' && times('equip it') === 1 && times('In your bags') === 1 && !/Upgrade now/.test(card.t) && card.b === 'I equipped it' && n1 < n0
        ? ok('fixed', '/' + p, `${pick.n} in your bags: one "In your bags", one "equip it", button "I equipped it", Everything ${n0} -> ${n1}`) : fail('fixed', '/' + p, 'owned upgrade: ' + JSON.stringify({ pick, r1, card, n0, n1 }));
      await pg.setInputFiles('#gearfile', GEAR); await until(pg, async () => (await row()).cost !== 'equip it', 8000);
    } catch (e) { fail('fixed', '/' + p, 'owned upgrade: ' + e.message.slice(0, 120)); }
    // 20 Nov: the character's hover card offered Living Cowl as "Upgrade now", but the Head list didn't have it.
    // Every upgrade a slot's hover card offers must be in that slot's list.
    {
      const ks = await pg.evaluate(() => [...document.querySelectorAll('#doll [data-k]')].filter(e => e.offsetParent).map(e => e.dataset.k));
      const miss = []; let n = 0;
      for (const k of ks) {
        await pg.locator(`#doll [data-k="${k}"]`).first().hover(); await pg.waitForTimeout(120);
        const got = await pg.evaluate(() => [...document.querySelectorAll('#dtip:not([hidden]) .up-sec')].map(e => [e.dataset.slot, e.dataset.cid]));
        for (const [sl, cid] of got) { n++; if (!(await pg.evaluate(([sl, cid]) => !!document.querySelector(`#slot-${sl} .opt[data-cid="${cid}"], #slot-${sl.replace(/\d$/, '')} .opt[data-cid="${cid}"]`), [sl, cid]))) miss.push(k + ': ' + cid); }
      }
      await pg.mouse.move(5, 5);
      n && !miss.length ? ok('fixed', '/' + p, `all ${n} upgrades on the character's hover cards are in their slot's list (20 Nov: Living Cowl)`) :
        fail('fixed', '/' + p, n ? 'hover card upgrades missing from the slot list: ' + miss.slice(0, 4).join(', ') : 'no upgrades on the character\'s hover cards');
    }
    pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }
  {
    // 24 Nov: a crafted item with a random suffix (Wild Leather Cloak of ...) showed the base item's price, not its suffix's.
    // The site's suffix prices (mocked here) must price each suffix version, crafted or not, and a suffix that the
    // full scan didn't see says None listed (not another suffix's price).
    const p = 'gear-upgrades/', pg = await newPage(), t = Math.floor(Date.now() / 1000) - 600;
    await pg.route('**/api/sfx', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ full: t, items: {
      'Wild Leather Cloak of Shadow Wrath': { p: 23456, n: 3, t }, 'Lunar Coronet of Shadow Wrath': { p: 34567, n: 2, t } } }) }));
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    try {
      await pg.setInputFiles('#gearfile', GEAR);
      const opt = n => pg.evaluate(n => { const o = [...document.querySelectorAll('.opt')].find(o => (o.querySelector('.nm') || {}).textContent === n); return o ? o.textContent.replace(/\s+/g, ' ') : ''; }, n);
      await until(pg, async () => /listed with/.test(await opt('Wild Leather Cloak of Shadow Wrath')), 8000);
      const cloak = await opt('Wild Leather Cloak of Shadow Wrath'), lunar = await opt('Lunar Coronet of Shadow Wrath'), royal = await opt('Royal Headband of Shadow Wrath');
      /Buy 2g 34s/.test(cloak) && /3 listed with “of Shadow Wrath”/.test(cloak) ? ok('fixed', '/' + p, 'a crafted item with a random suffix uses that suffix\'s price (24 Nov: Wild Leather Cloak)') : fail('fixed', '/' + p, 'crafted suffix price: ' + (cloak.slice(0, 160) || 'Wild Leather Cloak of Shadow Wrath not listed'));
      /3g 45s/.test(lunar) && /2 listed with/.test(lunar) && /None listed/.test(royal) ? ok('fixed', '/' + p, 'suffix prices for dropped greens too, and None listed for a suffix the scan did not see') : fail('fixed', '/' + p, `suffix prices: Lunar "${lunar.slice(0, 120)}", Royal "${royal.slice(0, 120)}"`);
    } catch (e) { fail('fixed', '/' + p, 'suffix prices: ' + e.message.slice(0, 120)); }
    pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }
  {
    const p = 'profession-leveling/', pg = await newPage();
    await pg.goto(BASE + p + '#tailoring', { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    const rows = await pg.evaluate(() => [...document.querySelectorAll('#shop tr')].map(tr => [...tr.cells].map(c => c.textContent.trim())));
    const num = t => +String(t || '').replace(/[^\d]/g, '') || 0;
    const silk = rows.find(c => /^Silk Cloth/.test(c[0] || ''));
    silk && num(silk[1]) > 0 ? ok('fixed', '/' + p, `Tailoring needs ${silk[1]} Silk Cloth (28 Nov: shopping list said 0)`) : fail('fixed', '/' + p, 'Tailoring shopping list: no Silk Cloth needed (28 Nov: it said 0)');
    // 28 Nov: "buy 211 but materials 304": Buy = Need - I have + spare on every row
    const off = rows.filter(c => c.length >= 4 && /\+\s*[\d,]+ spare/.test(c[3]) && !/^make/.test(c[3])).filter(c => {
      const m = /^([\d,]+)\s*\+\s*([\d,]+) spare/.exec(c[3]); return m && num(m[1]) !== num(c[1]) - num(c[2]) + num(m[2]);
    });
    rows.length > 3 && !off.length ? ok('fixed', '/' + p, 'every shopping row adds up: buy = need - have + spare (28 Nov)') : fail('fixed', '/' + p, off.length ? 'rows that don\'t add up: ' + off.slice(0, 3).map(c => c[0] + ' ' + c[1] + '/' + c[3]).join('; ') : 'no shopping list');
    const trend = await pg.evaluate(() => { const t = document.querySelector('#tiles .trt'); return t ? t.textContent.replace(/Price trend/, '').trim() : null; });
    trend ? ok('fixed', '/' + p, 'the Price trend tile shows (28 Nov: it was empty)') : fail('fixed', '/' + p, trend === null ? 'no Price trend tile (28 Nov)' : 'the Price trend tile is empty (28 Nov)');
    // 27 Nov: a profession at 300 in your game file said "299 → 300"
    try {
      await pg.setInputFiles('#knownFile', GEAR);
      const done = await until(pg, () => pg.evaluate(() => { const t = (document.querySelector('#profs') || {}).innerText || ''; return /Tailoring\s*300\s*✓?\s*Done/.test(t) && /Enchanting[\s▲▼]*(can wait\s*)?120 → 300/.test(t); }));
      const t = await pg.evaluate(() => ((document.querySelector('#profs') || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 160));
      done && !/299 → 300/.test(t) ? ok('fixed', '/' + p, 'Tailoring 300 from your file shows Done, Enchanting 120 starts at 120 (27 Nov)') : fail('fixed', '/' + p, 'skills from the file: ' + t);
      // 24 Nov: an older file kept by the site overwrote the newer one loaded on the page ("still 544 Silk after every
      // update"). Keep an older file in the menu, load the newer one with the page's own button, reload: the newer stays.
      await clearToast(pg); await openMenu(pg);
      await pg.evaluate(() => { const d = document.querySelector('#wsPop details.ws-single'); if (d) d.open = true; });
      await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), SINGLE); await pg.waitForTimeout(800);
      await pg.keyboard.press('Escape');
      await pg.setInputFiles('#knownFile', GEAR); await pg.waitForTimeout(800);
      await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(1500);
      const kept = await pg.evaluate(() => /Tailoring\s*300\s*✓?\s*Done/.test((document.querySelector('#profs') || {}).innerText || ''));
      const m = await meta(pg);
      kept && m.snap && m.snap.size === fs.statSync(GEAR).size ? ok('fixed', '/' + p, 'the newer file loaded on the page stays after a reload, over an older one (24 Nov)') :
        fail('fixed', '/' + p, `after a reload the page went back to the older file (kept: ${kept}, stored: ${m.snap && m.snap.size} bytes) (24 Nov)`);
    } catch (e) { fail('fixed', '/' + p, 'recipes file: ' + e.message.slice(0, 120)); }
    pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }
  {
    // 15 Nov: "Most gold you need at once" did not match the BUY lines. Gold to bring's "All at once" = every step's BUY
    // line added up (each line is shown rounded, so up to 1s a line), on every profession.
    const p = 'profession-leveling/', bad = []; let n = 0;
    for (const prof of ['tailoring', 'enchanting', 'alchemy', 'blacksmithing', 'engineering', 'leatherworking', 'cooking', 'firstaid']) {
      const pg = await newPage();
      await pg.goto(BASE + p + '#' + prof, { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => document.querySelectorAll('#steps .buyrow').length > 0), 8000);
      const r = await pg.evaluate(() => {
        const cp = el => { let v = 0; el.querySelectorAll('.g,.s,.c').forEach(x => { if (x.classList.contains('u')) return; const k = +x.textContent.replace(/[^\d]/g, ''); v += x.classList.contains('g') ? k * 1e4 : x.classList.contains('s') ? k * 100 : k; }); return v; };
        const rows = [...document.querySelectorAll('#steps .buyrow .btot .coin')];
        const tile = [...document.querySelectorAll('#tiles .tile')].find(t => /Gold to bring/.test(t.textContent)), cs = tile ? tile.querySelectorAll('.d .coin') : [];
        const val = k => { const t = [...document.querySelectorAll('#tiles .tile')].find(t => t.querySelector('.k').textContent.trim() === k), e = t && t.querySelector('.v .coin'); return e ? cp(e) : null; };
        const line = document.querySelector('.tl-answer'), seen = line ? [...line.querySelectorAll('.coin')].map(cp) : [];
        return { sum: rows.reduce((a, e) => a + cp(e), 0), rows: rows.length, all: cs.length ? cp(cs[cs.length - 1]) : null, says: line ? line.textContent : '', seen, back: val('Money back'), cost: val('Real cost') };
      });
      if (r.all === null || !r.rows) bad.push(prof + ': no Gold to bring or BUY lines');
      else if (Math.abs(r.all - r.sum) > 100 * (r.rows + 1)) bad.push(`${prof}: all at once ${r.all}c, BUY lines ${r.sum}c`);
      // 23 Dec (board): "have 290g, get 319g back, so it costs 114g" left out what you spend. Spent = back + cost, as shown (copper isn't shown from 10g on)
      else if (/ back by selling/.test(r.says) && !/you earn/.test(r.says) && (Math.abs(r.seen[0] - r.back - r.cost) >= 100 || r.seen[1] !== r.back || r.seen[2] !== r.cost)) bad.push(`${prof}: the first line does not add up: ${r.seen.join(' ')} (money back ${r.back}, real cost ${r.cost})`);
      else if (!r.says) bad.push(prof + ': no first line');
      else n++;
      await pg.context().close();
    }
    !bad.length ? ok('fixed', '/' + p, `"All at once" = the BUY lines added up, and the first line adds up too (spent = back + cost), on ${n} professions (15 Nov, 23 Dec)`) : fail('fixed', '/' + p, bad.join('; '));
  }
  {
    // 22 Dec: the addon's version was only found in files with Windows line ends (the game writes no tab in front since 12.x),
    // so a file from a Mac always read as "older version: get the new one"
    const src = fs.readFileSync(path.join(ROOT, 'assets/site.js'), 'utf8'), fn = /function addonVer\(data\) \{[\s\S]*?\n  \}/.exec(src);
    const ver = fn ? new Function(fn[0] + '; return addonVer;')() : () => 'no addonVer in site.js', enc = t => new TextEncoder().encode(t);
    const got = ['GearSnapshotDB = {\n["addon"] = "1.21",\n}', 'GearSnapshotDB = {\r\n["addon"] = "1.21",\r\n}', 'GearSnapshotDB = {\n\t["addon"] = "1.21",\n}', 'X = {\n\t["site"] = {\n\t\t["addon"] = "1.21",\n\t},\n}'].map(t => ver(enc(t)));
    got.every(v => v === '1.21') ? ok('fixed', '/assets/site.js', 'the addon version is read with and without a tab, Mac and Windows line ends') : fail('fixed', '/assets/site.js', 'addon version read as ' + JSON.stringify(got));
  }
  // 22 Dec, jj Snapshot 1.21: taking off your last piece and dropping a profession are saved now, so the site must follow:
  // a really bare character shows no gear (a loading-screen save still keeps it, above), a dropped profession's skill and recipes go
  await Promise.all([
    (async () => {
      const p = 'gear-upgrades/', pg = await newPage();
      await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
      const st = () => pg.evaluate(() => ({ worn: /Soldier's Wristguards/.test((document.querySelector('#slot-wrist .worn') || {}).textContent || ''), msg: ((document.querySelector('#gearmsg') || {}).textContent || '').slice(0, 90),
        tail: +(JSON.parse(localStorage.getItem('wf-char') || '{}').tailoring || 0), ench: +(JSON.parse(localStorage.getItem('wf-char') || '{}').enchanting || 0) }));
      const load = async (f, worn, tail, ench) => {
        await pg.setInputFiles('#gearfile', f);
        const good = x => x.worn === worn && x.tail === tail && x.ench === ench && !/still loading/.test(x.msg);
        await until(pg, async () => good(await st()), 8000); const x = await st(); return good(x) ? '' : JSON.stringify(x);
      };
      for (const [f, worn, tail, ench, what] of [[GEAR, true, 300, 120, 'a normal save shows its wrist item, Tailoring 300 and Enchanting 120'], [BARE, false, 300, 120, 'your last piece taken off empties the wrist, professions stay'],
        [DROPPED, true, 0, 120, 'dropped Tailoring no longer counts, Enchanting stays'], [NOPROF, true, 0, 0, 'no professions left reads as none'], [GEAR, true, 300, 120, 'learned again: both professions are back']]) {
        const bad = await load(f, worn, tail, ench);
        bad ? fail('fixed', '/' + p, 'jj Snapshot 1.21: ' + what + ': got ' + bad) : ok('fixed', '/' + p, 'jj Snapshot 1.21: ' + what);
      }
      pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
      await pg.context().close();
    })(),
    (async () => {
      const p = 'profession-leveling/', pg = await newPage();
      await pg.goto(BASE + p + '#tailoring', { waitUntil: 'load' }); await pg.waitForTimeout(1500);
      const t = () => pg.evaluate(() => ((document.querySelector('#profs') || {}).innerText || '').replace(/\s+/g, ' '));
      const msg = () => pg.evaluate(() => (document.querySelector('.kn-msg') || {}).textContent || '');
      await pg.setInputFiles('#knownFile', GEAR); await until(pg, async () => /Tailoring 300/.test(await t()), 8000);
      const a = await t();
      await pg.setInputFiles('#knownFile', DROPPED); await until(pg, async () => !/Tailoring 300/.test(await t()), 8000);
      const b = await t(), bm = await msg();
      await pg.setInputFiles('#knownFile', NOPROF); await until(pg, async () => !/Enchanting/.test(await msg()), 4000);
      const nm = await msg();
      /Tailoring 300/.test(a) && !/Tailoring 300/.test(b) && /120 → 300/.test(b) && /Enchanting/.test(bm) && !/Tailoring/.test(bm) && !/Could not read|Enchanting/.test(nm)
        ? ok('fixed', '/' + p, 'jj Snapshot 1.21: dropped Tailoring starts over, a save with no professions still loads') : fail('fixed', '/' + p, 'dropped Tailoring: ' + JSON.stringify({ a: a.slice(0, 120), b: b.slice(0, 120), bm, nm }));
      pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
      await pg.context().close();
    })(),
    (async () => {
      const p = 'tailoring-finder/', pg = await newPage();
      await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
      const known = () => pg.evaluate(() => (JSON.parse(localStorage.getItem('tailor-finder-v1') || '{}').known || []).length);
      await pg.setInputFiles('#knownFile', GEAR); await until(pg, async () => await known() > 0, 8000);
      const a = await known();
      await pg.setInputFiles('#knownFile', DROPPED); await until(pg, async () => await known() < a, 8000);
      const b = await known();
      a > 0 && b === a - 1 ? ok('fixed', '/' + p, `jj Snapshot 1.21: a dropped profession's recipe loses its star (${a} -> ${b})`) : fail('fixed', '/' + p, `dropped Tailoring: starred ${a} -> ${b}`);
      pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
      await pg.context().close();
    })(),
    ...['enchants/', 'enchant-macros/'].map(async p => {   // (the review found Enchant macros throwing on such a save)
      const pg = await newPage();
      await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
      const msg = () => pg.evaluate(() => (document.querySelector('.kn-msg') || {}).textContent || ''), seen = [];
      for (const [f, want] of [[GEAR, /^Known: .*Tailoring 1.*Enchanting 1|^Known: .*Enchanting 1.*Tailoring 1/], [DROPPED, /^Known: Enchanting 1[^,]*$/], [NOPROF, /^Marks recipes/], [GEAR, /^Known: .*Tailoring 1/]]) {
        await pg.setInputFiles('#knownFile', f); await until(pg, async () => want.test(await msg()), 6000);
        const m = await msg(); if (!want.test(m)) seen.push(path.basename(path.dirname(f)) + ': ' + m.slice(0, 120));
      }
      seen.length ? fail('fixed', '/' + p, 'jj Snapshot 1.21: ' + seen.join(' | ')) : ok('fixed', '/' + p, 'jj Snapshot 1.21: reads a save with a dropped profession, and one with none left');
      pg.errs.length ? fail('fixed', '/' + p, pg.errs.join(' | ')) : 0;
      await pg.context().close();
    }),
  ]);
  {
    // 21 Nov: Felblood Soul Bag missing when searching "bag" (the finder had only part of Tailoring)
    const p = 'tailoring-finder/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    await pg.fill('#q', 'bag'); await pg.waitForTimeout(800);
    (await pg.evaluate(() => document.body.innerText.includes('Felblood Soul Bag'))) ? ok('fixed', '/' + p, 'searching "bag" finds Felblood Soul Bag (21 Nov)') : fail('fixed', '/' + p, 'searching "bag" does not find Felblood Soul Bag (21 Nov)');
    await pg.context().close();
  }
  {
    // 28 Nov: an item's hover card covered the items under it (Theka's Last Breath on Dungeons)
    const p = 'dungeons/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    const items = pg.locator('li [data-item]:visible');
    if (await items.count() < 2) fail('fixed', '/' + p, 'no item list to hover');
    else {
      await items.nth(0).hover(); await pg.waitForTimeout(900);
      const hit = await pg.evaluate(() => {
        if (!document.querySelector('.ws-npc.ws-it')) return 'no card';
        const a = [...document.querySelectorAll('li [data-item]')].filter(e => e.offsetParent), r = a[1].getBoundingClientRect();
        const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return h && h.closest('.ws-npc') ? 'covers' : 'ok';
      });
      hit === 'ok' ? ok('fixed', '/' + p, 'an item\'s hover card leaves the next item free (28 Nov)') : fail('fixed', '/' + p, hit === 'no card' ? 'hovering an item shows no card' : 'the hover card covers the next item (28 Nov)');
    }
    await pg.context().close();
  }
  {
    // 20 Nov: tools read the tiny per-character Auctionator.lua (no prices) instead of the account-wide one;
    // 24 Nov: the account-wide GearSnapshot.lua (bags of every character) must not stand in for your character's file
    const dir = path.join(TMP, 'acct'), W = path.join(dir, 'WTF'), A = path.join(W, 'Account', 'TEST', 'SavedVariables'), C = path.join(W, 'Account', 'TEST', 'Realm', 'Testchar', 'SavedVariables');
    fs.mkdirSync(A, { recursive: true }); fs.mkdirSync(C, { recursive: true });
    const old = new Date(Date.now() - 3600e3), now = new Date();
    const big = 'AUCTIONATOR_PRICE_DATABASE = {\n["__dbversion"] = 8,\n["Forever Horde"] = "' + 'x'.repeat(4000) + '",\n}\n';
    for (const [f, t, when] of [[path.join(A, 'Auctionator.lua'), big, old], [path.join(C, 'Auctionator.lua'), 'AUCTIONATOR_SAVEDVARS = {\n}\n', now],
      [path.join(A, 'GearSnapshot.lua'), 'GearSnapshotBags = {\n}\n', now], [path.join(C, 'GearSnapshot.lua'), snapText(1795300000), old]]) { fs.writeFileSync(f, t); fs.utimesSync(f, when, when); }
    const p = 'gear-upgrades/', pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    try {
      await openMenu(pg); await choose(pg, pg.locator('#wsPop label:has([data-ws-dir])'), W);
      await until(pg, async () => { const m = await meta(pg); return m.ah && m.snap; });
      const m = await meta(pg);
      m.ah && m.ah.size === Buffer.byteLength(big) ? ok('fixed', '/' + p, 'AH prices come from the account-wide Auctionator.lua, not the empty one (20 Nov)') : fail('fixed', '/' + p, `AH prices file: ${m.ah ? m.ah.size + ' bytes' : 'none'} (20 Nov: the empty per-character file won)`);
      m.snap && m.snap.size === Buffer.byteLength(snapText(1795300000)) ? ok('fixed', '/' + p, 'your character\'s GearSnapshot.lua wins over the account-wide one (24 Nov)') : fail('fixed', '/' + p, 'the account-wide GearSnapshot.lua was used as your character (24 Nov)');
    } catch (e) { fail('fixed', '/' + p, 'folder pick: ' + e.message.slice(0, 120)); }
    await pg.context().close();
  }

  {
    // 25 Nov: the side panel's AH prices said "2 days old" even after new prices came in. It follows the hourly
    // prices for your auction house: fresh = a time, no warning; nothing new for 3+ hours = marked old.
    const p = 'mat-timing/', res = {};
    for (const [label, agoMin] of [['fresh', 30], ['late', 300]]) {
      const pg = await newPage(), t = Math.floor(Date.now() / 1000) - agoMin * 60;
      await pg.route(/\/api\/bliz\/houses/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ us: { asOf: t, patch: ['1.15.8'], h: { 113: [40000, 'H', t], 110: [40000, 'A', t] } } }) }));
      await pg.goto(BASE + p, { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('.ws-fstat div')].some(d => /AH prices/.test(d.textContent) && d.classList.contains('ok'))), 5000);
      res[label] = await pg.evaluate(() => { const d = [...document.querySelectorAll('.ws-fstat div')].find(d => /AH prices/.test(d.textContent)); return d ? { ok: d.classList.contains('ok'), old: d.classList.contains('old'), txt: d.textContent } : null; });
      await pg.context().close();
    }
    const f = res.fresh, l = res.late;
    f && f.ok && !f.old && !/not loaded/.test(f.txt) && l && l.old ? ok('fixed', '/' + p, 'AH prices in the side panel follow the hourly prices: fresh shows the time, 3+ hours behind is marked (25 Nov)')
      : fail('fixed', '/' + p, `AH prices badge: fresh ${JSON.stringify(f)}, 5 hours behind ${JSON.stringify(l)} (25 Nov: stuck "2 days old")`);
  }

  // ---- matsig: Buy now / Wait follows the price right now too (8 Dec, Jun: Mageweave +11% vs usual said "Buy now") ----
  console.log('matsig: Buy now / Wait and the price right now');
  {
    const pg = await newPage();
    await pg.goto(BASE + 'mat-timing/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => typeof MKT !== 'undefined'), 8000);
    const r = await pg.evaluate(() => {
      const ids = Object.keys(MKT.data.mats).filter(id => !MKT.data.mats[id].of), base = {};
      MKT.live(() => null); ids.forEach(id => { base[id] = MKT.mat(id).k; });
      const out = [];
      for (const vs of [11, -15, 3]) {
        MKT.live(() => vs);
        ids.forEach(id => { const m = MKT.mat(id), b = base[id];
          const want = vs >= 10 && (b === 'low' || b === 'steady') ? 'wait' : vs <= -10 && (b === 'wait' || b === 'dear' || b === 'steady') ? 'low' : b;
          if (m.k !== want) out.push([m.m.n, vs, b, m.k]);
          if (vs >= 10 && m.label === 'Buy now' && /cheapest/i.test(m.why)) out.push([m.m.n, vs, 'says cheapest']);
          if (want !== b && !new RegExp(Math.abs(vs) + '% (over|under) its usual').test(m.why)) out.push([m.m.n, vs, 'why: ' + m.why.slice(0, 60)]); });
      }
      MKT.live(() => null);
      return { n: ids.length, lows: ids.filter(id => base[id] === 'low').length, out: out.slice(0, 5) };
    });
    !r.out.length && r.n > 30 ? ok('matsig', '/mat-timing/', `${r.n} materials: 11% over usual never says "Buy now, at its cheapest", 15% under turns Wait into Buy now, 3% changes nothing`)
      : fail('matsig', '/mat-timing/', JSON.stringify(r));
    // the same rule on every page that carries the Buy now / Wait tags
    for (const p of ['profession-leveling/', 'tailoring-finder/', 'sell-spare-mats/']) {
      const src = fs.readFileSync(path.join(ROOT, p, 'index.html'), 'utf8');
      /const live = fn =>/.test(src) && /function priceVs\(id\)/.test(src) ? ok('matsig', '/' + p, 'same price rule') : fail('matsig', '/' + p, 'Buy now / Wait without the price rule');
    }
    pg.errs.length ? fail('matsig', '/mat-timing/', pg.errs.join(' | ')) : ok('matsig', '/mat-timing/', 'no script errors');
    await pg.context().close();
    // colours for a buyer (22 Dec, board): cheaper than usual green, dearer amber, the real minus sign; selling the other way round.
    // "Buy now" on a dear material says it is rising. The cloth bands are tags with small corners, and a phone shows levels 10 to 60.
    for (const mob of [false, true]) {
      const c = await browser.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } }), g = await c.newPage(), errs = [];
      g.on('pageerror', e => errs.push(e.message));
      await g.goto(BASE + 'mat-timing/', { waitUntil: 'load' }); await until(g, () => g.evaluate(() => !!document.querySelector('#chart .bl') && typeof WSTREND !== 'undefined'), 8000);
      const q = await g.evaluate(() => {
        const box = document.createElement('div'); document.querySelector('main, body').append(box);
        const col = h => { box.innerHTML = h; const e = box.querySelector('.wst-ch'); return [getComputedStyle(e).color, e.textContent.trim()]; };
        const v = { buyLess: col(WSTREND.chg(-16, 'vs usual', true)), buyMore: col(WSTREND.chg(21, 'vs usual', true)), sellMore: col(WSTREND.chg(21, 'vs usual')), sellLess: col(WSTREND.chg(-16, 'vs usual')), calm: col(WSTREND.chg(1, 'vs usual', true)) };
        box.remove();
        MKT.live(() => 21);
        const dear = Object.keys(MKT.data.mats).filter(id => !MKT.data.mats[id].of).map(id => MKT.mat(id)).filter(m => m.k === 'buy').map(m => m.why); MKT.live(() => null);
        const ch = document.querySelector('#chart').getBoundingClientRect(), T = [...document.querySelectorAll('#chart text')], R = T.map(e => e.getBoundingClientRect());
        const hit = []; T.forEach((e, i) => { for (let j = i + 1; j < T.length; j++) { const a = R[i], b = R[j]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 3 && b.top < a.bottom - 3) hit.push(e.textContent + '/' + T[j].textContent); } });
        return { v, dear, dated: document.querySelector('.legend').textContent.includes('Characters per level, ' + MKT.when.replace(' ', '\u00a0')), rx: Math.max(...[...document.querySelectorAll('#chart rect')].map(r => +r.getAttribute('rx') || 0)), sixty: T.some(e => e.textContent === '60'),
          out: T.filter((e, i) => R[i].right > ch.right + 1 || R[i].left < ch.left - 1).map(e => e.textContent), hit, scroll: document.querySelector('#chart').scrollWidth - document.querySelector('#chart').clientWidth };
      });
      const v = q.v, at = '/mat-timing/ @' + (mob ? 390 : 1280);
      const good = v.buyLess[0] === v.sellMore[0] && v.buyMore[0] === v.sellLess[0] && v.buyLess[0] !== v.buyMore[0] && v.calm[0] !== v.buyLess[0] && v.calm[0] !== v.buyMore[0] && v.buyLess[1].includes('−16%') && v.buyMore[1].includes('+21%');
      good && q.dated && (q.dear.length || process.env.BASE) && q.dear.every(w => /^Rising soon\. It is 21% over/.test(w)) && q.rx <= 4 && q.sixty && !q.out.length && !q.hit.length && q.scroll <= 1 && !errs.length
        ? ok('matsig', at, `cheaper is green for a buyer, dearer amber; ${q.dear.length} dear "Buy now" say they are rising; bands are tags; levels 10 to 60 in view`)
        : fail('matsig', at, JSON.stringify({ q, errs }));
      await c.close();
    }
  }

  // ---- oldprice: a price shown is today's (22 Dec, Jun: fix the whole kind of bug). In a made-up feed EVERY item costs 77s 77c, so any
  // other auction house price on a page comes from somewhere older: Fiery Weapon's formula said 41g (it was 50s), Pattern: Mooncloth Bag
  // 99g (3g), "of the Bear" gear and TSM's sold per day stood still for a month. Things left out of the feed are not for sale now. ----
  console.log('oldprice: every auction house price on a page is today\'s');
  {
    const m11 = [0, 8].some(b => new Date(Date.now() - b * 864e5).getUTCMonth() === 10);   // (in November its days are fine)
    const P1 = 7777, now = Math.floor(Date.now() / 1000), day = Math.floor((now - 1577836800) / 86400);
    const IX = JSON.parse(fs.readFileSync(path.join(ROOT, 'item', 'data', 'index.json'), 'utf8')).i, html = p => fs.readFileSync(path.join(ROOT, p, 'index.html'), 'utf8');
    const gdb = JSON.parse(require('zlib').gunzipSync(fs.readFileSync(path.join(ROOT, /id="gdb"[^>]*data-src="\/([^"]+)"/.exec(html('gear-upgrades'))[1]))).toString());
    const idOf = n => +Object.keys(IX).find(k => IX[k][0] === n), gone = new Set([idOf('Birchwood Maul'), idOf('Pattern: Mooncloth Bag')]);
    const ids = [...new Set(Object.keys(IX).map(Number).concat(gdb.items.map(x => x.i)))].filter(i => !gone.has(i)), sfxOf = ['the Bear', 'the Boar', 'the Monkey', 'the Eagle', 'the Owl', 'the Whale', 'the Tiger', 'the Wolf', 'the Falcon', 'the Gorilla', 'Strength', 'Stamina', 'Agility'];
    const bz = '#' + now + ',113,' + ids.length + '\n' + ids.map(i => 'i,' + i + ',' + P1 + ',50,9').join('\n') + '\n' + gdb.items.filter(x => !gone.has(x.i)).flatMap(x => sfxOf.map(s => 's,' + x.i + ',' + s + ',' + P1 + ',3')).join('\n') + '\n';
    const mats = [2589, 2592, 4306, 4338, 14047, 10940, 11083, 2770, 2840, 14155, 4500];
    const bh = '#' + now + ',113,' + ids.length + '\n' + ids.map(i => 'h,' + i + ',' + [6, 5, 4, 3, 2, 1, 0].map(b => (day - b) + ':' + P1 + ':' + P1 + ':50:::12.5' + (b ? '' : ':' + P1 + ':' + P1 + ':432:' + P1)).join(';')).join('\n') + '\n';
    const old = JSON.stringify({ at: 1795632601733, full: 1795632028, items: Object.fromEntries(gdb.items.flatMap(x => sfxOf.slice(0, 5).map(s => [x.n + ' of ' + s, { p: 11111, n: 2, t: 1795632028 }]))) });
    const open = async (p, prep) => {
      const pg = await newPage(); if (prep) await pg.addInitScript(prep);
      await pg.route(/\/api\/(bliz|blizh|sfx)(\?|$)/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: /blizh/.test(r.request().url()) ? bh : /sfx/.test(r.request().url()) ? old : bz }));
      await pg.goto(BASE + p, { waitUntil: 'load' });
      // the made-up feed is big (every item): on a busy machine a page may draw without it after its 8 s, so wait until it has read it
      if (p !== 'sell-spare-mats/') await until(pg, () => pg.evaluate(() => !!(JSON.parse(localStorage.getItem('ws.site') || 'null') || {}).scan), 40000);
      if (/^(tail|prof)/.test(p)) await until(pg, () => pg.evaluate(() => { const e = document.querySelector('#srcInfo, #srcWhen') || {}; return !document.querySelector('.ws-wait') && !/Nov/.test((e.title || '') + ' ' + (e.textContent || '')) && !/Nov/.test(MKT.mat('2770').why); }), 40000);
      return pg;
    };
    const tags = {}, tagsOf = async (p, pg) => { tags[p] = await pg.evaluate(() => Object.fromEntries(Object.keys(MKT.data.mats).filter(i => !MKT.data.mats[i].of).map(i => [MKT.data.mats[i].n, MKT.mat(i).label + (/\bNov\b/.test(MKT.mat(i).why) ? ' (Nov)' : '')]))); };
    const said = (p, good, r, what) => good ? ok('oldprice', '/' + p, what) : fail('oldprice', '/' + p, JSON.stringify(r).slice(0, 600));
    await Promise.all([
      (async () => {   // the plan's auction house rows, random-suffix gear too; gear not for sale now is not offered
        const p = 'gear-upgrades/', pg = await open(p); await until(pg, () => pg.evaluate(() => !document.querySelector('.ws-wait') && document.querySelectorAll('#toplist .trow').length > 5 && !/1g\s*11s/.test(document.querySelector('#toplist').innerText)), 40000); await pg.waitForTimeout(800);
        const r = await pg.evaluate(() => { const R = [...document.querySelectorAll('#toplist .trow')].map(e => e.innerText.replace(/\s+/g, ' ')), A = R.filter(t => /Auction house/.test(t)); return { n: A.length, sfx: A.filter(t => / of the /.test(t)).length, bad: A.filter(t => !/ 77s( 77c)?( |$)/.test(t)), gone: R.filter(t => /Birchwood Maul/.test(t)) }; });
        said(p, r.n >= 3 && r.sfx >= 1 && !r.bad.length && !r.gone.length, r, `${r.n} rows to buy, ${r.sfx} of them "of the …" gear: all at today's price; an item not for sale now is not offered`); await pg.context().close();
      })(),
      (async () => {   // the recipes you still need, and how fast crafts sell
        const p = 'tailoring-finder/', pg = await open(p, () => { try { localStorage.setItem('tailor-finder-v1', JSON.stringify({ prof: 'tailoring', affordOnly: false, hideLoss: false })); } catch (e) {} });
        await until(pg, () => pg.evaluate(() => !document.querySelector('.ws-wait') && document.querySelectorAll('tbody tr[data-id]').length > 5), 15000); await pg.fill('#q', 'bag'); await pg.waitForTimeout(700);
        await pg.click('tbody tr[data-id]'); await pg.waitForTimeout(300);
        const r = await pg.evaluate(() => { const G = [...document.querySelectorAll('.rget')].map(e => e.innerText.replace(/\s+/g, ' ')), A = G.filter(t => /Auction house \d/.test(t)); return { n: A.length, bad: A.filter(t => !/Auction house 77s 77c, 50 listed/.test(t)), none: G.filter(t => /none on the auction house now/.test(t)).length, spd: (document.querySelector('.stats') || {}).innerText || '', src: document.querySelector('#srcInfo').title + (document.querySelector('main footer').textContent.match(/20\d\d-\d\d/) || ['']).join() }; });
        said(p, r.n >= 3 && !r.bad.length && r.none === 1 && /13|12\.5/.test(r.spd) && /43%/.test(r.spd) && !/Nov|20\d\d-/.test(r.src), r, `${r.n} recipes to buy at today's price, the one not for sale says so; sold per day and share sold are TSM's of the day`); await tagsOf(p, pg); await pg.context().close();
      })(),
      (async () => {
        const p = 'enchants/', pg = await open(p); await until(pg, () => pg.evaluate(() => typeof AHREC !== 'undefined' && !!AHREC), 15000); await pg.waitForTimeout(500);
        const r = await pg.evaluate(P1 => ({ n: D.ench.filter(e => e.f.ah).length, bad: D.ench.filter(e => e.f.ah && e.f.ah !== P1).map(e => e.n), mats: D.ench.flatMap(e => e.mats).filter(m => m[3] && m[3] !== P1).map(m => m[1]),
          // (24 Dec) "3g", never "3g 0s"; and the dotted line of a seller ends before "· AH 18s"
          coin: [30000, 30500, 7700].map(c => { const s = document.createElement('i'); s.innerHTML = money(c); return s.textContent; }).join(), both: D.ench.filter(e => e.f.kind === 'vendor' && e.f.ah && sellerTag(e, fcost(e).html).includes('data-npc')).length,
          line: D.ench.filter(e => { const s = document.createElement('i'); s.innerHTML = sellerTag(e, fcost(e).html); return [...s.querySelectorAll('[data-npc]')].some(x => /AH/.test(x.textContent)) || e.f.kind === 'vendor' && e.f.ah && !/AH/.test(s.textContent); }).map(e => e.n) }), P1);
        said(p, r.n > 40 && !r.bad.length && !r.mats.length && r.coin === '3g,3g5s,77s' && r.both > 3 && !r.line.length, r, `${r.n} formulas and every material at today's price, ${r.both} with a seller and an auction price side by side`); await pg.context().close();
      })(),
      (async () => {
        const p = 'mat-timing/', pg = await open(p); await until(pg, () => pg.evaluate(() => /77/.test((document.querySelector('#grid .pr') || {}).innerText || '') && !!document.querySelector('#grid .tr24')), 15000);
        const r = await pg.evaluate(() => { const C = [...document.querySelectorAll('#grid .mc')]; return { n: C.length, bad: C.filter(c => !/77s\s*77c/.test((c.querySelector('.pr') || {}).innerText || '')).map(c => c.querySelector('.nm').innerText), rows: C[0].querySelectorAll('tbody tr').length, old: C.filter(c => /Nov/.test(c.querySelector('.det').textContent)).length }; });
        said(p, r.n > 30 && !r.bad.length && r.rows === 5 && (m11 || !r.old), r, `${r.n} materials at today's price; their tables show the last 5 days, none from November`); await tagsOf(p, pg); await pg.context().close();
      })(),
      (async () => {   // amounts Profession leveling worked out on an earlier visit follow today's prices
        const p = 'sell-spare-mats/', pg = await open(p, () => { try { localStorage.setItem('wf-sell-mats', JSON.stringify({ at: Date.now() - 9e8, src: 'x', hasHave: true, route: [], rows: [{ id: '4306', n: 'Silk Cloth', ic: '', h: 20, nd: 0, spare: 20, vs: 150, ah: 900, where: 'ah', each: 900, tot: 18000 }] })); } catch (e) {} });
        const good = await until(pg, () => pg.evaluate(() => /73s\s*88c each/.test(document.querySelector('#ahGrid').innerText)), 15000);
        said(p, good, await pg.evaluate(() => document.querySelector('#ahGrid').innerText), 'amounts from an earlier visit follow today\'s prices'); await tagsOf(p, pg); await pg.context().close();
      })(),
      (async () => {
        const p = 'profession-leveling/', pg = await open(p); await until(pg, () => pg.evaluate(() => !document.querySelector('.ws-wait')), 20000); await pg.waitForTimeout(500);
        const r = await pg.evaluate(() => { const T = document.querySelector('main').innerText.replace((document.querySelector('main footer') || {}).innerText || '\0', '').replace(/\s+/g, ' '), A = T.match(/on the auction house for (about )?[\dgsc ,]+/g) || []; return { A: A.filter(x => !/for 77s 77c/.test(x)), n: A.length, nov: (T.match(/.{30}\b(Nov \d+|\d+ Nov).{10}/) || [])[0] }; });
        said(p, !r.A.length && !r.nov, r, `recipes to buy at today's price (${r.n}), no November date`); await tagsOf(p, pg); await pg.context().close();
      })()
    ]);
    { // one material, one tag: Copper Ore said "Wait" on Mat timing and "Buy now" on Craft finder and Profession leveling, which never read today's prices for it
      const M = tags['mat-timing/'] || {}, off = Object.keys(tags).flatMap(p => Object.keys(tags[p]).filter(n => tags[p][n] !== M[n] || (!m11 && /Nov/.test(tags[p][n]))).map(n => p + ' ' + n + ': ' + tags[p][n] + ', Mat timing ' + M[n]));
      said('mat-timing/', Object.keys(tags).length === 4 && !off.length, { pages: Object.keys(tags), off: off.slice(0, 8) }, `${Object.keys(M).length} materials say the same (Buy now / Wait) on Mat timing, Craft finder, Profession leveling and Sell spare mats`);
    }
    // the live site itself: its prices are under a day old, and the page says today's or yesterday's date
    if (process.env.BASE) {
      const age = async (u, m) => { const t = await (await fetch(BASE + u)).text(); return (Date.now() / 1000 - +(/^#(\d+)/.exec(t) || [0, 0])[1]) / 3600; };
      const a = await age('api/bliz?h=us-113'), b = await age('api/blizh?h=us-113');
      a < 24 && b < 24 ? ok('oldprice', '/api/bliz', `the hourly prices are ${a.toFixed(1)} h old, the daily ones ${b.toFixed(1)} h`) : fail('oldprice', '/api/bliz', `the hourly prices are ${a.toFixed(1)} h old, the daily ones ${b.toFixed(1)} h: the price job has stopped`);
    }
  }

  // ---- soldbest: no craft is praised on one lone listing (22 Dec, board: Demonheart Spaulders stood first with +415g, "No data, 1 listed").
  // A made-up feed: one craft at 900g that TradeSkillMaster never saw sold (our own count: 2 to 4 gone a day), one at 800g nobody ever saw
  // go, one that hardly sells, and one that sells 5 a day at 10g while its only listing now asks 50g. ----
  console.log('soldbest: a best craft is known to sell, at its usual price');
  {
    const G = 10000, now = Math.floor(Date.now() / 1000), day = Math.floor((now - 1577836800) / 86400), UN = 273942, STUCK = 14342, GOOD = 277035;
    const RI = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipe', 'data', 'index.json'), 'utf8')).r, rec = i => Object.keys(RI).find(k => RI[k][8] === i), nm = i => RI[rec(i)][0];
    const zero = RI[Object.keys(RI).find(k => RI[k][0] === 'Manaflare Boots')][8];
    const ids = [...new Set(Object.values(RI).flatMap(v => [v[8]].concat((v[10] || []).map(a => a[0]))))].filter(i => i > 0), sp = { [UN]: 900 * G, [zero]: 800 * G, [STUCK]: 60 * G, [GOOD]: 50 * G };
    const bz = '#' + now + ',113,' + ids.length + '\n' + ids.map(i => 'i,' + i + ',' + (sp[i] || 500) + ',' + (sp[i] ? '2,2' : '50,9')).join('\n') + '\n';
    const row = (i, b) => { const u = i === GOOD ? 10 * G : sp[i] || 500, t = i === UN ? 0 : i === STUCK ? 0.1 : 5;
      return (day - b) + ':' + u + ':' + u + ':8:' + (b ? i === UN ? 2 + b % 3 : i === STUCK ? 1 : 5 : 0) + ':1:' + t + (b ? '' : ':' + u + ':' + u + ':' + (i === UN ? '' : i === STUCK ? 90 : 430) + ':' + u); };
    const hr = ids.filter(i => i !== zero).map(i => 'h,' + i + ',' + [6, 5, 4, 3, 2, 1, 0].map(b => row(i, b)).join(';')), bh = '#' + now + ',113,' + hr.length + '\n' + hr.join('\n') + '\n';
    const open = async p => {
      const pg = await newPage(); await pg.addInitScript(() => { try { localStorage.setItem('tailor-finder-v1', JSON.stringify({ prof: 'tailoring' })); } catch (e) {} });
      await pg.route(/\/api\/(bliz|blizh|sfx)(\?|$)/, r => { const u = r.request().url(); return r.fulfill({ status: 200, contentType: 'text/plain', body: /blizh/.test(u) ? bh : /sfx/.test(u) ? '{}' : bz }); });
      await pg.route(/\/api\/blizhs\//, r => { const n = +/(\d+)$/.exec(new URL(r.request().url()).pathname)[1]; return r.fulfill({ status: 200, contentType: 'text/plain', body: '#' + now + ',113,1\n' + hr.filter(l => +l.split(',')[1] % 100 === n).join('\n') + '\n' }); });
      await pg.goto(BASE + p, { waitUntil: 'load' }); return pg;
    };
    const said = (p, good, r, what) => good ? ok('soldbest', '/' + p, what) : fail('soldbest', '/' + p, JSON.stringify(r).slice(0, 700));
    const txt = `(e => e ? e.innerText.replace(/\\s+/g, ' ').trim() : '')`;
    {
      const p = 'tailoring-finder/', pg = await open(p);
      await until(pg, () => pg.evaluate(id => { const B = document.getElementById('moreRows'); let k = 0; while (B && !B.hidden && k++ < 60) B.click(); return !document.querySelector('.ws-wait') && !!(JSON.parse(localStorage.getItem('ws.site') || 'null') || {}).scan && !!document.querySelector('#rows tr[data-id="' + id + '"]') && !!document.querySelector('#rows tr.grp'); }, GOOD), 40000); await pg.waitForTimeout(600);
      const r = await pg.evaluate(([UN, zero, STUCK, GOOD, f]) => {
        const T = eval(f), R = [...document.querySelectorAll('#rows > tr')], at = id => R.findIndex(e => e.dataset.id === String(id)), g = R.findIndex(e => e.classList.contains('grp') && /May not sell/.test(e.innerText));
        const cell = id => T(document.querySelector('#rows tr[data-id="' + id + '"]')); (document.querySelector('#rows tr[data-id="' + UN + '"]') || document.body).click();
        return { picks: [...document.querySelectorAll('#picks .pick')].map(e => [T(e.querySelector('.name')), T(e.querySelector('.big')), T(e.querySelector('.cs')), (e.querySelector('.cs [title]') || {}).title || '', e.querySelector('.cs') ? e.querySelector('.cs').getClientRects().length && e.offsetHeight : 0]), g, at: [UN, zero, STUCK].map(at), good: at(GOOD), row: cell(GOOD), un: cell(UN), zero: cell(zero), box: T(document.querySelector('#rows .mvbox')), limits: T(document.querySelector('#rows .alarmrow')) };
      }, [UN, zero, STUCK, GOOD, txt]);
      const bad = [];
      if (!r.picks.length || r.picks[0][0] !== nm(GOOD)) bad.push('first best craft'); if (r.picks.some(x => [UN, zero, STUCK].some(i => x[0] === nm(i)))) bad.push('a craft with no known sales is "best"');
      if (!/^\+9g/.test(r.picks[0] && r.picks[0][1].replace(/ /g, '')) || !/usually 10g/.test(r.row.replace(/ (?=g)/g, ''))) bad.push('profit not from the usual price');
      if (!/^Costs .*about 5 sold a day$/.test(r.picks[0] && r.picks[0][2]) || !/average for one auction house in your region/.test(r.picks[0][3]) || r.picks.some(x => !/^Costs \d/.test(x[2])) || new Set(r.picks.map(x => x[4])).size > 1) bad.push('cost and sold a day on every card');
      if (r.g < 0 || r.good > r.g || r.at.some(i => i < r.g)) bad.push('May not sell group'); if (!/Unsure/.test(r.un) || !/No sales/.test(r.zero)) bad.push('tags');
      if (/nothing to judge by/.test(r.box) || !/TSM recorded no sales/.test(r.box) || !/Most listed Gone/.test(r.box) || !/2 listed now/.test(r.un)) bad.push('the opened recipe'); if (!/may not sell/.test(r.limits)) bad.push('list on AH praised');
      said(p, !bad.length, { bad, r }, `best is ${nm(GOOD)} at its usual price; ${nm(UN)}, ${nm(zero)} and ${nm(STUCK)} stand under "May not sell"; the opened recipe says one thing`);
      pg.errs.length ? fail('soldbest', '/' + p, pg.errs.join(' | ')) : ok('soldbest', '/' + p, 'no script errors'); await pg.context().close();
    }
    for (const [i, may] of [[UN, true], [GOOD, false]]) {
      const p = 'recipe/' + rec(i) + '/' + RI[rec(i)][7], pg = await open(p); await until(pg, () => pg.evaluate(() => !!document.querySelector('#hdCost .hd-profit')), 20000);
      const r = await pg.evaluate(f => ({ c: document.querySelector('#hdCost .hd-profit').className, t: eval(f)(document.querySelector('#hdCost')) }), txt);
      said(p, may ? /\bmay\b/.test(r.c) && /may not sell/.test(r.t) : /\bup\b/.test(r.c) && /usual price, 10/.test(r.t) && !/may not sell/.test(r.t), r, may ? 'its profit says it may not sell' : 'its profit counts from the usual price'); await pg.context().close();
    }
    {
      const p = 'recipe/', pg = await open(p + '?p=tailoring'); await until(pg, () => pg.evaluate(() => !!document.querySelector('#hqList [data-s="pf"]')), 20000);
      await pg.click('#hqList [data-s="pf"]'); await until(pg, () => pg.evaluate(() => !!document.querySelector('#hqList td.pf.may')), 20000);
      const r = await pg.evaluate(() => { const R = [...document.querySelectorAll('#hqList tbody tr')].map(e => [e.querySelector('.hd-la span').firstChild.textContent, e.querySelector('.pf').className.replace('num pf ', '')]); return { first: R.slice(0, 5), may: R.filter(x => x[1] === 'may').map(x => x[0]), up: R.findIndex(x => x[1] === 'may') > R.map(x => x[1]).lastIndexOf('up') }; });
      said(p, r.first[0] && r.first[0][0] === nm(GOOD) && r.up && [UN, zero, STUCK].every(i => r.may.includes(nm(i))), r, 'highest profit first starts with a craft that sells; the unsure ones are grey and stand after them'); await pg.context().close();
    }
  }

  // ---- selltime: "Time to sell" and "sold a day" are as true as our 4.7 million recorded sales allow (22 Dec, Market thread; jj Market says the same).
  // The lower of TradeSkillMaster's average and our own count counts; the time follows from it, the price against the usual one, and the kind of item. ----
  console.log('selltime: how fast it sells, in words that hold');
  {
    const pg = await newPage(); await pg.goto(BASE + 'tailoring-finder/', { waitUntil: 'load' });
    const r = await pg.evaluate(() => {
      const T = [[.5, 1.2, '', '< 1 h'], [.5, 1.3, '', '< 1 day'], [2.9, 1.6, '', '< 1 day'], [2.9, 1.7, '', 'Not sure'], [15, 1, '', '< 1 day'], [15, 1.1, '', '< 5 days'], [15, null, '', '< 5 days'], [16, 1, '', 'Not sure'],
        [.5, 1, 'g', '< 1 day'], [15, 1.2, 'g', '< 5 days'], [47, 1, 'g', '< 7 days'], [47, 1.1, 'g', 'Not sure'], [48, 1, 'g', 'Not sure'], [.5, 1, 'o', '< 5 days'], [47, 1, 'o', '< 7 days'], [2, 1.2, 'o', '< 7 days'], [4, 1.2, 'o', 'Not sure'], [Infinity, 1, '', 'Not sure']];
      const day = (d, own, tsm) => [d, 5, 5, 9, own, 0, tsm === undefined ? null : tsm, null, null, null, null], run = (own, tsm) => [94, 95, 96, 97, 98, 99, 100].map(d => day(d, own, d === 100 ? tsm : undefined));
      const H = { today: 100, items: { 1: run(2, 8), 2: run(20, 8), 3: run(0, 8), 4: run(2, 0), 5: [99, 100].map(d => day(d, null, 8)) } }, N = { today: 100, items: { 1: run(null, 8) } }, q = (h, i) => { const t = wsTsm(h, i); return t && [t.spd, !!t.own]; };
      return { bad: T.filter(t => wsSellTime(t[0], t[1], t[2]) !== t[3]).map(t => t.join('/') + ' = ' + wsSellTime(t[0], t[1], t[2])), sold: [q(H, 1), q(H, 2), q(H, 3), q(H, 4), q(N, 1)] };
    });
    r.bad.length || JSON.stringify(r.sold) !== '[[2,true],[8,false],[0.05,true],[0,false],[8,false]]' ? fail('selltime', '/tailoring-finder/', JSON.stringify(r)) : ok('selltime', '/tailoring-finder/', 'the time to sell follows the tested table; sold a day is the lower of the two counts');
    await pg.context().close();
    if (!process.env.BASE) { const c = require('child_process').spawnSync('python3', [path.join(__dirname, 'craft_class.py'), '--check'], { cwd: path.join(ROOT, '..'), encoding: 'utf8' }); c.status ? fail('selltime', 'scripts/craft_class.py', (c.stdout + c.stderr).slice(-200)) : ok('selltime', 'scripts/craft_class.py', 'the kind of each craft is up to date'); }
  }

  // ---- deals: Flips and deals only calls something a deal by the rule that was tested on real sales (22 Dec, board: 84 of 96 made gold):
  // 40% or more under the usual price, under every one of the last days, sells once a day by the lower count, never on one lone listing, never
  // while the price is falling, never on old prices, never what a vendor of your side sells for less, nor under 1s a piece. It says what it costs and may
  // gain; the line on top leads to it. The price job's daily score sets the words; under 7 in 10 the list hides. scripts/deals.py picks the same. ----
  console.log('deals: a deal is far under its usual price, sells, and is still there');
  for (const [old, score, odds] of [[0, '', 'about 8 in 10'], [5, 'd,home,88,120\nd,bb,30,40\n', 'about 7 in 10'], [0, 'd,home,60,100\nd,bb,99,100\n', null]]) {
    const pg = await newPage({ viewport: { width: 390, height: 844 } });
    const now = Math.floor(Date.now() / 1000) - old * 3600, today = Math.floor((now - 1577836800) / 86400), head = '#' + now + ',113,1\n';
    const h = (id, us, listed, own, tsm) => 'h,' + id + ',' + us.map((u, i) => [today - us.length + i, u, u, listed, own, 0, tsm].join(':')).join(';') + ';' + [today, 1, us[0], listed, 0, 0, tsm].join(':');
    const flat = Array(7).fill(1000), IDS = { good: 2592, near: 4306, slow: 4338, lone: 14047, fall: 2589, lowday: 2447, cheap: 765, vendor: 2376, small: 2770 };
    const hist = head + [h(IDS.good, flat, 9, 4, 8), h(IDS.near, flat, 9, 4, 8), h(IDS.slow, flat, 9, .5, 8), h(IDS.lone, flat, 1, 4, 8), h(IDS.fall, [1000, 1000, 1000, 1000, 1000, 1000, 700], 9, 4, 8),
      h(IDS.lowday, [1000, 1000, 600, 1000, 1000, 1000, 1000], 9, 4, 8), h(IDS.cheap, Array(7).fill(20), 9, 4, 8), h(IDS.vendor, Array(7).fill(60000), 9, 4, 8), h(IDS.small, Array(7).fill(190), 9, 4, 8)].join('\n') + '\n' + score;
    const MINE = { good: 500, near: 650, slow: 400, lone: 400, fall: 400, lowday: 500, cheap: 5, vendor: 20000, small: 90 }, AWAY = { good: 290, near: 500 };
    const bz = p => head + Object.entries(p).map(([k, v]) => 'i,' + IDS[k] + ',' + v + ',10,3').join('\n') + '\n';
    await pg.route(/\/api\/bliz\?/, r => r.fulfill({ contentType: 'text/plain', body: /h=us-113/.test(r.request().url()) ? bz(MINE) : bz(AWAY) }));
    await pg.route(/\/api\/blizhs?[/?]/, r => /blizh\?/.test(r.request().url()) ? r.fulfill({ contentType: 'text/plain', body: hist }) : r.fulfill({ status: 404, body: '' }));
    await pg.addInitScript(() => localStorage.setItem('ws.house', 'us-113'));
    await pg.goto(BASE + 'vendor-flips/', { waitUntil: 'load' }); await pg.waitForSelector('.ws-wait', { state: 'detached', timeout: 20000 }).catch(() => {});
    await pg.evaluate(() => document.querySelector('#dealSec').scrollIntoView());
    await pg.waitForFunction(() => !document.querySelector('#dealGrid .ws-load, #bbGrid .ws-load'), null, { timeout: 20000 }).catch(() => {});
    const r = await pg.evaluate(() => { const T = s => [...document.querySelectorAll(s)].map(c => ['.nm', '.rt', '.meta'].map(q => c.querySelector(q).textContent).join(' | ').replace(/\s+/g, ' ')); return { deal: T('#dealGrid .sc'), bb: T('#bbGrid .sc'), none: document.querySelector('#dealGrid').textContent, age: document.querySelector('#dealSum').textContent, best: document.querySelector('#answer').textContent, odds: document.querySelector('#odds').textContent, ways: document.querySelector('#ways').innerText.replace(/\s+/g, ' ').trim(), dead: [...document.querySelectorAll('#ways a')].filter(a => { const s = document.querySelector(a.hash); return !s || s.hidden; }).length, steps: document.querySelector('.wf-start').textContent, hid: [dealSec.hidden, bbSec.hidden].join(), wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
    const good = !odds ? r.hid === 'true,false' : r.hid === 'false,false' && r.odds.startsWith(odds) && (old ? !r.deal.length && !r.bb.length && /too old/.test(r.none) && r.age === 'prices 5 h old'
      : r.deal.join() === 'Wool Cloth | 50% undermay gain 9s | 2 for 10susual price 20s' && r.bb.join() === 'Wool Cloth | 42% undermay gain 3s 70c | 2 for 5s 80cusual price 10s' && /^prices \d+ min old$/.test(r.age) && !/deal/i.test(r.best));
    const line = !odds ? /Bigger, not sure: 1 from Booty Bay$/ : old ? /^Sure: \d+ vendor flips?$/ : /^Sure: \d+ vendor flips? Bigger, not sure: 1 deal · 1 from Booty Bay$/;
    good && line.test(r.ways) && !r.dead && !/scan|reload/i.test(r.steps) && !r.wide ? ok('deals', '/vendor-flips/', !odds ? 'the score is 60 of 100: the list is hidden, From Booty Bay (99 of 100) stays' : old ? 'prices 5 h old: no deals, and it says why; the words follow the score (88 of 120)' : 'one deal of nine, one from Booty Bay; the line on top counts and links them') : fail('deals', '/vendor-flips/', JSON.stringify({ old, score, ...r }));
    if (!old && odds) {   // the price job's score is about the same deals as the page's
      const d = fs.mkdtempSync(path.join(os.tmpdir(), 'deals-')), f = [hist, bz(MINE), bz(AWAY)].map((t, k) => { const x = path.join(d, k + '.txt'); fs.writeFileSync(x, t); return x; });
      const py = a => require('child_process').spawnSync('python3', [path.join(__dirname, 'deals.py'), '--pick', ...a], { encoding: 'utf8' }).stdout.trim(), got = py(f.slice(0, 2)) + py(f);
      got === '[["2592", 2, 1000, 1000]][["2592", 2, 580, 500]]' ? ok('deals', 'scripts/deals.py', 'picks what the page picks') : fail('deals', 'scripts/deals.py', got);
      if (!process.env.BASE) { const c = require('child_process').spawnSync('python3', [path.join(__dirname, 'vendor_sold.py'), '--check'], { encoding: 'utf8' }); c.status ? fail('deals', 'scripts/vendor_sold.py', c.stdout + c.stderr) : ok('deals', 'scripts/vendor_sold.py', 'what vendors sell is up to date'); }
    }
    await pg.context().close();
  }

  // What a sale really brings (24 Dec, board): where people pay clearly less than the usual price, Craft finder, Flips and deals, Farm finder and Profession
  // leveling's selling side count what they pay. site.js wsPaid / wsWorth, the price job's paid() / worth_of() and jj Market say the same number.
  console.log('worth: what a sale brings, the same on every page and in the price job');
  {
    const now = Math.floor(Date.now() / 1000), today = Math.floor((now - 1577836800) / 86400), h = (id, us, low, n, own) => 'h,' + id + ',' + Array.from({ length: n + 1 }, (_, i) => [today - n + i, low, us, 9, own, 0, 5].join(':')).join(';');
    // 4245 Small Silk Pack: usual 10s, the cheapest 5s -> 79%; 2580: the cheapest 8s -> 93% = the usual price; 4304: 2,500 go a day; 2589: two days only; 2592: 1c of 60c -> half at least
    const rows = [h(4245, 1000, 500, 8, 4), h(2580, 1000, 800, 8, 4), h(4304, 1000, 500, 8, 2500), h(2589, 1000, 500, 2, 4), h(2592, 60, 1, 8, 4),
      'h,4305,' + [100, 200, 301, 400].map((u, i) => [today - 4 + i, u, u, 9, 4, 0, 5].join(':')).join(';'),
      'h,4306,' + [900, 900, 900, 900, 900, 100, 200, 300].map((u, i) => [today - (i < 5 ? 13 : 8) + i, u, u, 9, i < 5 ? '' : 4, 0, 5].join(':')).join(';')], want =   // 4305: four days, so the usual price is the average of the two in the middle, 2s 50c. 4306: only the last 7 days count, not last week's 9s
      { 4245: 790, 2580: 1000, 4304: 1000, 2589: null, 2592: 30 };
    const pg = await newPage(), hist = k => '#' + now + ',' + k + ',5\n' + rows.join('\n') + '\n';
    await pg.route(/\/api\/bliz\?/, r => r.fulfill({ contentType: 'text/plain', body: '#' + now + ',113,2\ni,4245,2000,10,3,1000,790\ni,2580,2000,10,3,1000\n' }));
    await pg.route(/\/api\/blizhs?[/?]/, r => /blizh\?/.test(r.request().url()) ? r.fulfill({ contentType: 'text/plain', body: hist(/us-116/.test(r.request().url()) ? 116 : 113) }) : r.fulfill({ status: 404, body: '' }));
    await pg.addInitScript(() => localStorage.setItem('ws.house', 'us-113'));
    await pg.goto(BASE + 'tailoring-finder/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('#rows [title*="people pay"]')), 15000);
    const grid = []; for (const us of [7, 60, 1000, 1294, 48000]) for (const f of [.02, .2, .45, .7, .72, .73, .9, 1]) for (const d of [null, 0, 4.2, 1999.9, 2000]) for (const n of [2, 3, 4]) grid.push([us, Array.from({ length: n }, (_, i) => Math.max(1, Math.round(us * f) + i)), d]);
    const r = await pg.evaluate(async ([ids, grid]) => { const H = await wsHist('us-113'), N = await wsHist('us-116'), B = await wsRaw('us-113'), t = [...document.querySelectorAll('#rows .ma')].find(e => /people pay about/.test(e.title));
      return { w: Object.fromEntries(ids.map(i => [i, wsWorth(H, i)])), neutral: wsWorth(N, 4245), mid: [wsUsual(H, 4305), wsUsual(H, 4306)].join(), at: [wsSellsAt(4245, 2000, B), wsSellsAt(2580, 2000, B)], say: wsWorthSay(1294, 1074), row: t && t.title, grid: grid.map(g => wsPaid(...g)) }; }, [Object.keys(want), grid]);
    const py = JSON.parse(require('child_process').execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(__dirname)}); import blizzard_prices as B, deals
t, rows = deals.read_hist(sys.argv[1]); H = {i: {d[0]: [d[1], d[2], d[3], d[4], [], d[5]] for d in l} for i, l in rows.items()}
print(json.dumps([[B.paid(*g) for g in json.loads(sys.argv[2])], B.worth_of(H, t, B.usual_of(H, t)), [B.usual_of(H, t).get(i) or B.usual_of(H, t).get(str(i)) for i in (4305, 4306)]]))`, hist(113), JSON.stringify(grid)], { encoding: 'utf8' }));
    const two = JSON.stringify(r.w) === JSON.stringify(want) && py[1][4245] === 790 && py[1][2592] === 30 && Object.keys(py[1]).length === 2, same = JSON.stringify(r.grid) === JSON.stringify(py[0]);
    two && same && r.mid === '250,200' && py[2].join() === '250,200' && r.neutral === 1000 && r.at.join() === '790,1000' && r.say === 'Usual price 12s 94c, people pay about 10s 74c' && /Usual price 10s, people pay about 7s 90c/.test(r.row || '')
      ? ok('worth', '/tailoring-finder/', `what people pay counts, never under half, never at Booty Bay; ${grid.length} cases the same in the price job`) : fail('worth', '/tailoring-finder/', JSON.stringify({ ...r, grid: r.grid.findIndex((v, i) => v !== py[0][i]), py: py[1] }));
    await pg.context().close();
  }

  // Craft and sell (23 Dec, board): the lowest price is only for the first few, so a card says how many are worth it before the cheap mats are
  // gone and the gold in all, cheapest listings first; a cooldown craft says how often; what each mat costs adds up to "Mats"; the most gold in all first.
  {
    const pg = await newPage(), now = Math.floor(Date.now() / 1000) - 600;
    const B = '#' + now + ',113,1\ni,4304,400,142,9\ni,4461,100,1000,9\ni,4234,100,1000,9\ni,3860,1000,50,9\nl,4304,400x28,450x14,600x100\nl,4461,100x100\nl,4234,100x1000\nl,3860,1000x50\n';
    await pg.route(/\/api\//, r => /\/api\/bliz\?/.test(r.request().url()) ? r.fulfill({ contentType: 'text/plain', body: B }) : r.fulfill({ status: 404, body: '' }));
    await pg.addInitScript(() => localStorage.setItem('ws.house', 'us-113'));
    await pg.goto(BASE + 'vendor-flips/', { waitUntil: 'load' }); await pg.waitForSelector('.ws-wait', { state: 'detached', timeout: 20000 }).catch(() => {}); await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => { const T = e => e.textContent.replace(/\s+/g, ' ').trim(), C = {}; document.querySelectorAll('#craftGrid > .sc').forEach(c => { C[T(c.querySelector('.nm'))] = [...c.querySelectorAll('.meta > span')].map(l => T(l.lastElementChild)).concat([...c.querySelectorAll('.det > span')].map(T).slice(0, -1)).join(' | '); }); return { C, first: T(document.querySelector('#craftGrid .nm')), none: document.querySelector('#buySec').offsetHeight + '|' + T(document.querySelector('#noBuy')), ans: T(document.querySelector('#answer')) }; });
    const W = { 'Nightscape Pants': /^\+11s 8c \| up to 3, \+26s 24c in all \| 14× Thick Leather 56s \| 4× Silken Thread 20s.* \| Mats 76s · vendor pays 87s 8c \| For 3: 2g 35s in mats, \+26s 24c\.$/,
      'Raptor Hide Harness': /^\+18s 96c \| 16 or more, \+3g 3s in all \| .*For 16: 1g 92s in mats/, 'Transmute: Mithril to Truesilver': /^\+2s 50c \| once an hour \|/ };
    const no = Object.keys(W).filter(k => !W[k].test(r.C[k] || ''));
    no.length || r.none !== '0|Nothing is listed 1s or more under its vendor price.' || r.first !== 'Green Leather Armor' || !/Green Leather Armor: craft up to 111 for \+9g 61s in all \(\+8s 66c on the first\)/.test(r.ans) ? fail('deals', '/vendor-flips/', 'craft and sell: ' + JSON.stringify({ no: no.map(k => k + ': ' + r.C[k]), first: r.first, none: r.none, ans: r.ans }))
      : ok('deals', '/vendor-flips/', 'craft and sell: how many are worth it and the gold in all, cheapest listings first; the most gold in all on top');
    await pg.context().close();
  }

  // ---- links: every link on every page leads somewhere (23 Dec: all dungeon links of the class guides gave "not found", and a recipe's
  // "Trainers and ranks" opened Profession leveling on another profession) ----
  console.log('links: every link leads to its page, dungeon and profession');
  {
    const G = ['druid', 'hunter', 'mage', 'paladin', 'priest', 'rogue', 'shaman', 'warlock', 'warrior'].map(c => c + '-guide/'), P = G.concat(['', 'about/', 'auction-house/', 'census/', 'class-spells/', 'demon-trainer/', 'dungeons/', 'enchant-macros/', 'enchants/', 'farm-finder/', 'gathering-map/', 'gear-upgrades/', 'hunter-pets/', 'item/', 'item/2589', 'item/13468', 'level-route/', 'mat-timing/', 'profession-leveling/', 'quest/', 'quest/783', 'rares/', 'recipe/', 'recipe/2385', 'sell-spare-mats/', 'setup/', 'tailoring-finder/', 'talent-planner/', 'updates/', 'vendor-flips/', 'waylaid-crates/', 'world-map/']), q = P.slice(), L = new Map(), bad = [];
    await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const p = q.shift();
      const pg = await newPage({ viewport: { width: 1440, height: 900 } }); await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(2000);
      const take = async () => { for (const h of await pg.evaluate(() => [...document.querySelectorAll('a[href]')].filter(a => a.origin === location.origin).map(a => a.pathname + a.search + a.hash))) if (!L.has(h)) L.set(h, p); };
      await take();
      if (/-guide/.test(p)) { await pg.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(e => e.textContent.trim() === 'Alliance'); if (b) b.click(); }); await pg.waitForTimeout(300); await take(); }
      await pg.context().close(); } }));
    // of the thousands of item, recipe and quest links eight each are opened: `errors` and the page checks hold their numbers against the data
    const paths = new Map(), n = {}; for (const [h, p] of L) { const u = h.split(/[?#]/)[0], k = (/^\/(item|recipe|quest)\/\d/.exec(u) || [])[1]; if (paths.has(u) || (k && (n[k] = (n[k] || 0) + 1) > 8)) continue; paths.set(u, p); }
    const all = [...paths]; await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { while (all.length) { const [u, p] = all.shift(), r = await fetch(BASE.replace(/\/$/, '') + u).catch(() => null); if (r) await r.arrayBuffer(); if (!r || r.status !== 200) bad.push(u + ' on /' + p + ' gives ' + (r ? r.status : 'no answer')); } }));
    const pg = await newPage({ viewport: { width: 1440, height: 900 } }), ds = [...L.keys()].filter(h => h.startsWith('/dungeons/#'));
    await pg.goto(BASE + 'dungeons/#maraudon', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('#dsel option')), 10000);
    const has = await pg.evaluate(() => [document.querySelector('#dsel').value, [...document.querySelectorAll('#dsel option')].map(o => o.value)]);
    if (has[0] !== 'maraudon') bad.push('/dungeons/#maraudon opens ' + has[0]); if (ds.length < 30) bad.push('only ' + ds.length + ' dungeon links found');
    for (const h of ds) if (!has[1].includes(h.split('#')[1])) bad.push(h + ' on /' + L.get(h) + ': no such dungeon');
    const pr = [...L.keys()].filter(h => /^\/profession-leveling\/./.test(h) && L.get(h) === 'recipe/2385')[0] || '';
    await pg.goto(BASE + 'about/'); await pg.goto(BASE + pr.slice(1), { waitUntil: 'load' }); await pg.waitForTimeout(2500);
    const on = await pg.evaluate(() => [...document.querySelectorAll('main .on, main [aria-pressed=true]')].map(e => e.textContent.trim()).join(' | ')); if (!pr || !/Tailoring/.test(on)) bad.push('a tailoring recipe\'s "Trainers and ranks" (' + pr + ') opens: ' + on.slice(0, 80));
    await pg.context().close();
    bad.length ? fail('links', 'all', bad.length + ': ' + bad.slice(0, 8).join('; ')) : ok('links', 'all', L.size + ' links on ' + P.length + ' pages, ' + ds.length + ' dungeons');
  }

  // ---- topbar: the thin line with Jun's sites on top of every page (27 Dec) ----
  console.log("topbar: the line with Jun's sites, on every page");
  { const g = require('child_process').spawnSync('python3', [path.join(__dirname, 'top_bar.py'), '--check'], { encoding: 'utf8' }); g.status === 0 ? ok('topbar', 'all', g.stdout.trim()) : fail('topbar', 'all', (g.stdout + g.stderr).trim().slice(-300));
    const old = fs.readdirSync(ROOT).filter(d => fs.existsSync(path.join(ROOT, d, 'index.html')) && /HotS site ↗|>Heroes of the Storm site</.test(fs.readFileSync(path.join(ROOT, d, 'index.html'), 'utf8'))); if (old.length) fail('topbar', 'all', 'the old link to the HotS site beside the line: ' + old.slice(0, 5));
    // edge to edge at every width, the panel under it, both up as you scroll; the marks where they stand on Jun's other sites
    for (const w of [1920, 1280, 1024, 768, 390, 360]) { const pg = await newPage({ viewport: { width: w, height: 800 } }), bad = []; let live = false;
      await pg.route('https://junhots.com/api/live', r => live ? r.fulfill({ json: { live: true }, headers: { 'access-control-allow-origin': '*' } }) : r.abort()); await pg.route('https://itsjjun.com/**', r => r.abort());
      const H = w <= 600 ? 44 : 40, see = () => pg.evaluate(() => { const R = q => { const e = document.querySelector(q); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
        return { bar: R('#jjbar'), side: R('.ws-side'), head: R('.ws-head'), logo: R('.jjb-logo')[0], first: R('.jjb-list a')[0], tw: R('.jjb-twitch')[2], body: Math.round(document.body.getBoundingClientRect().right), wide: document.documentElement.scrollWidth > innerWidth, here: [...document.querySelectorAll('#jjbar [aria-current]')].map(e => e.textContent).join(), t: document.querySelector('.jjb-twitch b').textContent }; });
      for (const u of ['', 'enchants/', 'item/13468', 'world-map/']) { await pg.goto(BASE + u, { waitUntil: 'load' }); await pg.waitForTimeout(400); const a = await see();
        if (a.bar.join() !== [0, 0, a.body, H].join() || a.wide || a.here !== 'WoW' || a.logo !== 16 || w > 600 && a.first !== 84 || a.tw > a.body || a.t !== 'Twitch' || (w >= 900 ? !a.side || a.side[1] !== H || a.side[3] !== 800 : !a.head || a.head[1] !== H)) bad.push('/' + u + ' ' + JSON.stringify(a)); }
      if (w >= 900) { await pg.goto(BASE + 'enchants/', { waitUntil: 'load' }); await pg.waitForTimeout(600); for (const [y, top] of [[15, H - 15], [600, 0], [0, H]]) { await pg.evaluate(y => scrollTo(0, y), y); await pg.waitForTimeout(150); const s = (await see()).side; if (s[1] !== top || s[3] !== 800) bad.push('scrolled ' + y + ': the side panel ' + s); }
        await pg.click('.ws-min'); await pg.waitForTimeout(400); const m = await see(); if (m.bar[0] !== 0 || m.bar[2] !== m.body || m.first !== 84) bad.push('small panel: ' + JSON.stringify(m)); await pg.click('.ws-min'); }
      live = true; await pg.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('jjbar:')).forEach(k => localStorage.removeItem(k))); await pg.reload({ waitUntil: 'load' }); await until(pg, async () => (await see()).t === 'Live', 5000); const l = await see(); if (l.t !== 'Live' || l.wide || l.tw > l.body) bad.push('streaming: ' + JSON.stringify(l));
      !bad.length && !pg.errs.length ? ok('topbar', '/', w + 'px: edge to edge, nothing wider, the side panel starts under it and rises with it') : fail('topbar', '/', w + 'px: ' + [...bad.slice(0, 3), ...pg.errs].join(' | ')); await pg.context().close(); }
  }

  // ---- narrow: beside the open side menu on a small laptop or a tablet on its side nothing passes the edge (23 Dec, board: Talent planner
  // 41 px too wide at 900; Recipes lost its profit at 1024) ----
  console.log('narrow: every page fits at 900, 960 and 1024 px, beside the open menu, and on the smallest phone (320 px)');
  { const p = await newPage(), bad = []; await p.goto(BASE + 'quest/', { waitUntil: 'load' });   // the footer: Twitch, YouTube and Twitter never stand on a row of their own (23 Dec, 1280 px)
    for (const w of [1024, 1200, 1260, 1280, 1300, 1345, 1366, 1440]) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(80);
      const t = await p.evaluate(() => [...document.querySelectorAll('.ws-foot a[href="https://junhots.com"], .ws-foot .ws-social')].map(e => Math.round(e.getBoundingClientRect().top))); if (t.length !== 2 || Math.abs(t[0] - t[1]) > 1) bad.push(w + ' px: ' + t); }
    bad.length ? fail('narrow', 'footer', bad.join('; ')) : ok('narrow', 'footer', 'its links stand together at 8 widths'); await p.context().close(); }
  {
    const P = ['', 'auction-house/', 'census/', 'class-spells/', 'demon-trainer/', 'dungeons/', 'enchant-macros/', 'enchants/', 'farm-finder/', 'gathering-map/', 'gear-upgrades/', 'hunter-pets/', 'item/', 'item/?v=best', 'item/13468', 'level-route/', 'mat-timing/', 'profession-leveling/', 'quest/', 'rares/', 'recipe/', 'recipe/2385', 'sell-spare-mats/', 'tailoring-finder/', 'talent-planner/', 'vendor-flips/', 'waylaid-crates/', 'world-map/', 'warlock-guide/', 'updates/', 'setup/', 'about/', 'downloads/'], q = P.slice(), bad = [];
    await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const p = q.shift();
      const pg = await newPage({ viewport: { width: 900, height: 900 } }); await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(2500);
      for (const w of [320, 900, 960, 1024]) { await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(250);
        const r = await pg.evaluate(() => { const W = document.documentElement.clientWidth, s = document.documentElement.scrollWidth - W, m = document.querySelector('.ws-side');
          const cut = [...document.querySelectorAll('#hqList table, #trees .tree .grid, #trees .tree')].filter(e => { const r = e.getBoundingClientRect(), t = e.classList.contains('grid') && e.closest('.tree').getBoundingClientRect(); return r.width && (r.right > W - 8 || (t && r.right > t.right)); }).length; return { s, cut, menu: !!m && m.getBoundingClientRect().width > 150 }; });
        if (r.s > 0 || r.cut) bad.push('/' + p + ' at ' + w + ': ' + (r.s > 0 ? r.s + ' px too wide' : r.cut + ' parts cut')); }
      await pg.context().close(); } }));
    bad.length ? fail('narrow', 'all', bad.join('; ')) : ok('narrow', 'all', P.length + ' pages at 320, 900, 960 and 1024 px');
  }

  // ---- slowprices: on slow internet a page waits for today's prices (22 Dec, board: Craft finder gave up after 8 s and ranked with the
  // prices of 23 Nov, "Mooncloth first"). The answer is held back 15 s, or fails once: no page may show a price, a ranking or a November
  // date meanwhile; it says when prices can't be reached, and fills in by itself or with Try again. After 6 s, or once they fail, six pages show all
  // that needs no price (23 Dec, board: Items showed soft shapes for ever, Enchants nothing); prices that come then wait for "Show them", so no list moves. Only the days behind the prices late:
  // prices show, a craft's sales are "Loading", never "May not sell". (With no price server at all, a plain copy of the site, pages keep their own.) ----
  console.log('slowprices: slow or failed prices never bring old ones back');
  {   // the shapes stand in as many columns as the cards that take their place (22 Dec, board: two, then three on a wide screen)
    const cols = (g, sel) => g.evaluate(sel => { const E = [...document.querySelectorAll(sel)].filter(e => e.offsetWidth), t = E.length && E[0].getBoundingClientRect().top; return E.filter(e => Math.abs(e.getBoundingClientRect().top - t) < 3).length; }, sel), bad = [];
    for (const [p, sel] of [['vendor-flips/', '#craftGrid > .sc'], ['mat-timing/', '.grid > .mat, .grid > *'], ['enchants/', '#next > *'], ['tailoring-finder/', '.picks > *']]) for (const w of [1440, 1100, 820]) {
      const n = [];
      for (const hold of [true, false]) {
        const pg = await newPage({ viewport: { width: w, height: 900 } }); if (hold) await pg.route(/\/api\/blizh?(\?|$)/, () => new Promise(() => {}));
        await pg.goto(BASE + p, { waitUntil: 'load' });
        if (!hold) await pg.waitForSelector('.ws-wait', { state: 'detached', timeout: 20000 }).catch(() => {});
        await pg.waitForFunction(q => [...document.querySelectorAll(q)].some(e => e.offsetWidth), hold ? '.ws-sk-g > i' : sel, { timeout: 15000 }).catch(() => {}); n.push(await cols(pg, hold ? '.ws-sk-g > i' : sel)); await pg.context().close();
      }
      if (n[0] !== n[1] || !n[0]) bad.push(p + ' @' + w + ': ' + n.join(' shapes across, then '));
    }
    bad.length ? fail('slowprices', 'card shapes', bad.join('; ')) : ok('slowprices', 'card shapes', 'as many across as the cards after them, on 4 pages at 3 widths');
  }
  {
    const P1 = 7777, now = Math.floor(Date.now() / 1000), day = Math.floor((now - 1577836800) / 86400);
    const RI = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipe', 'data', 'index.json'), 'utf8')).r;
    const ids = [...new Set(Object.values(RI).flatMap(v => [v[8]].concat((v[10] || []).map(a => a[0]))))].filter(i => i > 0);
    const bz = '#' + now + ',113,' + ids.length + '\n' + ids.map(i => 'i,' + i + ',' + P1 + ',50,9').join('\n') + '\n';
    const hr = ids.map(i => 'h,' + i + ',' + [6, 5, 4, 3, 2, 1, 0].map(b => (day - b) + ':' + P1 + ':' + P1 + ':50:::12.5' + (b ? '' : ':' + P1 + ':' + P1 + ':432:' + P1)).join(';')), bh = '#' + now + ',113,' + hr.length + '\n' + hr.join('\n') + '\n';
    const ALLP = ['tailoring-finder/', 'gear-upgrades/', 'profession-leveling/', 'mat-timing/', 'enchants/', 'vendor-flips/', 'farm-finder/', 'sell-spare-mats/', 'auction-house/', 'item/2589', 'recipe/2385', 'recipe/', 'gathering-map/', 'item/'];
    // what must stand on these pages without a price, and what may not
    const PART = { 'tailoring-finder/': ['#rows tr.rec', 30, '#picks .pick, #rows .mg, #rows .mv'], 'gear-upgrades/': ['#topSec .upc, #doll [data-slot], #doll .slot, #doll button', 10, '#msSec, #favSec'], 'profession-leveling/': ['.pchip', 6, '#steps, #shopSec, #ribbon, .pchip .coin'], 'enchants/': ['#rows tr:not(.grp)', 60, '.mt .coin'], 'farm-finder/': ['#rows tr.mob', 30, '.nope'], 'item/': ['#hqList tbody tr', 60, '#hqList .coin'] };
    const parts = (p, pg) => PART[p] ? pg.evaluate(([all, n, not]) => { const on = q => [...document.querySelectorAll(q)].filter(e => e.getClientRects().length).length, a = on(all), b = on(not), sk = on('.ws-sk i, .ws-sk-g i');
      return (a < n ? ['only ' + a + ' rows without prices'] : []).concat(b ? [b + ' things that need prices'] : [], sk ? [sk + ' soft shapes'] : []); }, PART[p]) : [];
    const firsts = (p, pg) => PART[p] ? pg.evaluate(q => [...document.querySelectorAll(q)].filter(e => e.getClientRects().length).slice(0, 12).map(e => e.innerText.slice(0, 40)).join('|'), PART[p][0]) : '';
    const TOOL = p => ALLP.indexOf(p) < 8, NOTE = 'Today\'s prices can\'t be reached right now.';
    // open(page, how): how.p / how.h (prices / the days behind them) = 'hold' until free(), or 'fail' until free()
    const open = async (p, how) => {
      const pg = await newPage(); let free; const freed = new Promise(r => { free = r; }); let isFree = false; freed.then(() => { isFree = true; });
      await pg.addInitScript(() => { try { localStorage.setItem('wf-sell-mats', JSON.stringify({ at: Date.now() - 9e8, src: 'x', hasHave: true, route: [], rows: [{ id: '4306', n: 'Silk Cloth', ic: '', h: 20, nd: 0, spare: 20, vs: 150, ah: 900, where: 'ah', each: 900, tot: 18000 }] })); localStorage.setItem('tailor-finder-v1', JSON.stringify({ prof: 'tailoring', affordOnly: false, hideLoss: false })); } catch (e) {} });
      await pg.route(/\/api\/(bliz|blizh|blizhs|fah|ah|sfx)(\/|\?|$)/, async r => {
        const u = new URL(r.request().url()).pathname; if (/^\/api\/(fah|ah|sfx|bliz\/)/.test(u)) return r.fulfill({ status: 404, body: '' });
        const m = u === '/api/bliz' ? how.p : how.h;
        if (m === 'fail' && !isFree) return r.fulfill({ status: 503, body: 'busy' });
        if (m === 'hold') await freed;
        const n = (/^\/api\/blizhs\/[^/]+\/(\d+)$/.exec(u) || [])[1];
        return r.fulfill({ status: 200, contentType: 'text/plain', body: u === '/api/bliz' ? bz : n !== undefined ? '#' + now + ',113,1\n' + hr.filter(l => +l.split(',')[1] % 100 === +n).join('\n') + '\n' : bh }).catch(() => {});
      });
      await pg.goto(BASE + p, { waitUntil: 'load' }); return { pg, free: () => free() };
    };
    // what stands on the page: coins (a tool page has none before its prices), 77s 77c, November (the census has its own date), the notice
    const see = pg => pg.evaluate(() => {
      const m = document.querySelector('main:not(.ws-shell), .wrap, .ah, .gm') || document.body, t = m.innerText.replace(/\s+/g, ' ');
      const nov = t.replace(/(census|since|on|per level,|characters,|counted) (Nov \d+|\d+ Nov)/g, '').replace(/\d+ Nov, the others \d+ Nov 2026/g, '').match(/.{0,24}\b(Nov \d+|\d+ Nov)\b.{0,12}/), b = document.querySelector('.ws-nopx');
      return { coins: [...m.querySelectorAll('.coin')].filter(e => e.getClientRects().length && !e.closest('[data-npc]')).length, p77: (t.match(/77s ?77c/g) || []).length, nov: nov && nov[0], note: b && b.innerText.replace(/\s+/g, ' '), words: t.slice(0, 200) };
    });
    const m11 = [0, 8].some(b => new Date(Date.now() - b * 864e5).getUTCMonth() === 10);
    const bare = (p, r) => (TOOL(p) && !PART[p] && r.coins ? [r.coins + ' prices stand on the page'] : []).concat(!m11 && r.nov ? ['"' + r.nov + '"'] : [], r.p77 ? ['prices before they came'] : []);
    const filled = (p, pg) => until(pg, () => pg.evaluate(tool => { const m = document.querySelector('main:not(.ws-shell), .wrap, .ah, .gm') || document.body; return !document.querySelector('.ws-wait, .ws-nopx') && (tool ? [...m.querySelectorAll('.coin')].some(e => e.getClientRects().length) : /77\s*s?\s*77/.test(m.innerText)); }, TOOL(p)), 40000);
    const said = (p, bad, pg, what) => { bad = bad.concat(pg.errs || []); return bad.length ? fail('slowprices', '/' + p, bad.join(' | ').slice(0, 500)) : ok('slowprices', '/' + p, what); };
    const four = async (L, f) => { const q = L.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) await f(q.shift()); })); };
    // while they are on their way soft shapes stand where the cards will be (22 Dec, board: one grey line on an empty page looked broken); none once the
    // prices can't be reached. Mat timing's player chart needs no prices: it always shows, without Buy now or Wait. Farm finder counts no monsters yet.
    const shape = (p, pg, off) => TOOL(p) && !/^sell/.test(p) ? pg.evaluate(([p, off]) => {
      const on = e => !!e && e.getClientRects().length > 0, o = [], n = [...document.querySelectorAll('.ws-sk i')].filter(on).length, w = document.querySelector('.wrap').innerText;
      if (off ? n : n < 2 || !/Getting today's prices/.test(w)) o.push(n + ' card shapes' + (off ? ' though the prices failed' : ' while it waits'));
      if (/^mat/.test(p) && (document.querySelectorAll('#chart rect').length < 50 || !on(document.querySelector('#chart svg')) || /Buy now\b(?! or)|\bWait\b/.test(document.querySelector('#chart').textContent))) o.push('the player chart is missing, or gives advice without prices');
      if (/^farm/.test(p) && !off && (/\d/.test(document.getElementById('sum').textContent) || !on(document.getElementById('lvA')))) o.push('monsters counted over an empty list, or no level to set: ' + document.getElementById('sum').textContent);
      if (/^gear/.test(p) && on(document.querySelector('.cb-sum'))) o.push('"Level ?" while it waits');
      return o; }, [p, off]) : [];
    // Gear upgrades and Profession leveling ('!' = the visitor pressed something first): untouched, late prices just come in (board, 23 Dec)
    const CALM = ['gear-upgrades/', 'profession-leveling/'];
    await four(ALLP.concat(CALM.map(p => p + '!')), async q => {   // held back 15 s
      const p = q.replace('!', ''), calm = CALM.includes(q);
      const { pg, free } = await open(p, { p: 'hold', h: 'hold' }), bad = [];
      for (const s of [3, 9, 15]) { await pg.waitForTimeout(s === 3 ? 3000 : 6000); const r = await see(pg), b = bare(p, r); if (s === 3) b.push(...await shape(p, pg)); if (b.length) { bad.push('after ' + s + ' s: ' + b.join(', ')); break; } if (PART[p] && s > 6) { if (!/still on their way/.test(r.note || '')) b.push('says ' + r.note); b.push(...await parts(p, pg)); if (b.length) { bad.push('after ' + s + ' s: ' + b.join(', ')); break; } } else if (r.note) { bad.push('gave up after ' + s + ' s'); break; } }
      if (q !== p) await pg.keyboard.press('Shift');
      const was = await firsts(p, pg); free();
      if (PART[p] && !calm) {   // they are in: the list stays where it is until you ask
        if (!await until(pg, () => pg.evaluate(() => /are in\./.test((document.querySelector('.ws-nopx') || {}).innerText || '')), 15000)) bad.push('does not say that the prices are in');
        await pg.waitForTimeout(1200); if (await firsts(p, pg) !== was) bad.push('the list moved by itself'); await pg.click('.ws-nopx button').catch(() => bad.push('no Show them'));
      } if (!await filled(p, pg)) bad.push('did not fill in when the prices came: ' + (await see(pg)).words);
      said(p, bad, pg, calm ? 'held back 15 s: all that needs no price stands, then the prices come in' : PART[p] ? 'held back 15 s: all that needs no price stands, nothing moves until "Show them"' : 'held back 15 s: no old price meanwhile, then today\'s'); await pg.context().close();
    });
    await four(ALLP, async p => {   // fails once
      const { pg, free } = await open(p, { p: 'fail', h: 'fail' }), bad = [];
      await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-nopx')), 15000); await pg.waitForTimeout(900);
      const r = await see(pg); if (!r.note || !r.note.startsWith(NOTE) || !/Try again/.test(r.note)) bad.push('does not say that prices can\'t be reached: ' + r.note);
      bad.push(...bare(p, r), ...await shape(p, pg, true), ...await parts(p, pg)); free(); await pg.click('.ws-nopx button').catch(() => bad.push('no Try again'));
      if (!await filled(p, pg)) bad.push('Try again did not fill it in: ' + (await see(pg)).words);
      said(p, bad, pg, 'fails once: says so, no old price, Try again brings today\'s'); await pg.context().close();
    });
    {   // only the days behind the prices are late
      const p = 'tailoring-finder/', { pg, free } = await open(p, { h: 'hold' }), bad = [];
      if (!await until(pg, () => pg.evaluate(() => !document.querySelector('.ws-wait') && document.querySelectorAll('#rows tr[data-id]').length > 5), 15000)) bad.push('waits for more than the prices');
      const look = () => pg.evaluate(() => ({ tags: [...new Set([...document.querySelectorAll('#rows .mv')].map(e => e.innerText))], grp: [...document.querySelectorAll('#rows tr.grp')].map(e => e.innerText).join(' '), picks: document.querySelectorAll('#picks .pick').length, said: document.querySelector('#picks').innerText, prof: !!document.querySelector('#rows .coin') }));
      const a = await look(); if (a.tags.join() !== 'Loading' || /May not sell/.test(a.grp) || a.picks || !/Loading/.test(a.said) || !a.prof) bad.push(JSON.stringify(a));
      free(); await until(pg, () => pg.evaluate(() => !/Loading/.test(document.querySelector('#rows').innerText + document.querySelector('#picks').innerText)), 20000);
      const b = await look(); if (b.tags.includes('Loading') || /Loading/.test(b.said)) bad.push('still ' + JSON.stringify(b));
      said(p, bad, pg, 'sales late: today\'s prices show, sales say Loading, and fill in'); await pg.context().close();
    }
    {   // Items: only the sold a day is late. By item level after 4 s, and that list stays until you ask for the other one
      const p = 'item/', { pg, free } = await open(p, { h: 'hold' }), bad = [], head = () => pg.evaluate(() => (document.querySelector('.hq-cnt b') || {}).innerText);
      if (!await until(pg, () => pg.evaluate(() => document.querySelectorAll('#hqList tbody tr').length > 60), 15000)) bad.push('no list without the sold a day');
      if (await head() !== 'Highest item level') bad.push('says ' + await head()); const was = await firsts(p, pg); free();
      if (!await until(pg, () => pg.evaluate(() => !!document.querySelector('[data-late]')), 20000)) bad.push('no way to the most traded'); if (await firsts(p, pg) !== was) bad.push('the list moved by itself');
      await pg.click('[data-late]').catch(() => {}); if (!await until(pg, async () => await head() === 'Most traded now', 5000)) bad.push('the button does not show the most traded');
      said(p, bad, pg, 'sold a day late: by item level, then the most traded when you ask'); await pg.context().close();
    }
  }

  // ---- phonefit: what opens on a phone fits the phone, and quest, item and recipe pages line up (22 Dec, designer's list line-up-1222/NEXT.md
  // and the coordinator: Craft finder's opened recipe was cut at the right edge, its cost showed only the gold; a recipe's auction house price
  // lost its coins; "Where to find" stuck out over the edge; a quest step's facts were squeezed into half the width) ----
  console.log('phonefit: opened rows fit a phone; quest, item and recipe pages line up');
  {
    const said = (p, bad, what) => bad.length ? fail('phonefit', '/' + p, bad.slice(0, 5).join(' | ')) : ok('phonefit', '/' + p, what);
    const at = async (p, w, prep) => { const c = await browser.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 900, hasTouch: w < 900 }); if (prep) await c.addInitScript(prep); const pg = await c.newPage(); await pg.goto(BASE + p, { waitUntil: 'load' }); return pg; };
    {   // Profession leveling: the cheapest one keeps its whole name beside its tag (22 Dec: "A" and the tag at 1280 wide)
      const p = 'profession-leveling/', bad = [];
      for (const w of [1280, 1024, 390]) { const pg = await at(p, w); if (!await until(pg, () => pg.evaluate(() => !!document.querySelector('.pchip.best')), 30000)) { bad.push('no cheapest profession at ' + w); await pg.context().close(); continue; }
        bad.push(...(await pg.evaluate(() => [...document.querySelectorAll('.pchip .pnm')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent))).map(n => '"' + n + '" is cut at ' + w)); await pg.context().close(); }
      said(p, bad, 'every profession shows its whole name');
    }
    // nothing with words, no box and no table passes the page's 16 px side padding (frames may draw 2 px outside); rows to swipe are left out
    const past = pg => pg.evaluate(() => { const W = document.documentElement.clientWidth, o = [];
      for (const e of document.querySelectorAll('main *, body > .wrap *')) {
        const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.width >= W - 1) continue;
        if (e.closest('svg, .ws-tabs, .ws-head, nav, .hq-world, .hq-map, .ws-npc-map, .ws-npc-pic, .hq-card, [hidden], [aria-hidden=true]') || getComputedStyle(e).visibility === 'hidden') continue;
        if (r.right > W - 13.5) o.push(e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0] + ' ends at ' + Math.round(r.right) + ' of ' + W + ' "' + (e.innerText || '').slice(0, 24).replace(/\s+/g, ' ') + '"'); }
      for (const e of document.querySelectorAll('.tbl-wrap, .tblwrap')) if (e.scrollWidth > e.clientWidth + 1) o.push('a table ' + e.scrollWidth + ' px wide in ' + e.clientWidth);
      return o; });
    const cutCoins = pg => pg.evaluate(() => [...document.querySelectorAll('main .coin, body > .wrap .coin')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width) return false; let q = e.parentElement; while (q && q !== document.body) { if (getComputedStyle(q).overflowX !== 'visible' && r.right > q.getBoundingClientRect().right + 1) return true; q = q.parentElement; } return false; }).map(e => 'coins cut: ' + e.closest('tr, li, div').innerText.slice(0, 40).replace(/\s+/g, ' ')));
    await Promise.all([
      ...[390, 820, 1100].map(async w => {   // Craft finder: the list, then a recipe opened
        const p = 'tailoring-finder/', pg = await at(p, w, () => { try { localStorage.setItem('tailor-finder-v1', JSON.stringify({ prof: 'tailoring', affordOnly: false, hideLoss: false })); } catch (e) {} });
        await pg.waitForFunction(() => !document.querySelector('.ws-wait') && document.querySelectorAll('#rows tr[data-id]').length > 3, null, { timeout: 25000 }).catch(() => 0); await pg.waitForTimeout(800);
        await pg.locator('#rows tr[data-id] .rmeta').nth(1).click(); await pg.waitForTimeout(900);
        const n = await pg.locator('#rows tr.detail').count(), bad = (n ? [] : ['no recipe opened']).concat(await past(pg), await cutCoins(pg));
        if (w === 390) { const f = await pg.evaluate(() => { const s = document.querySelector('#rows svg.mini'); if (!s) return null; const v = s.getBoundingClientRect(), t = [...s.querySelectorAll('text')].filter(e => { const r = e.getBoundingClientRect(); return r.left < v.left - 1 || r.right > v.right + 1; }).map(e => e.textContent); return { px: v.width / s.viewBox.baseVal.width * 11, t }; });
          if (f && f.px < 9.5) bad.push('the chart\'s words are ' + f.px.toFixed(1) + ' px'); if (f && f.t.length) bad.push('the chart cuts "' + f.t[0] + '"'); }
        bad.push(...await pg.evaluate(() => { const o = [], lines = e => { const R = document.createRange(); R.selectNodeContents(e); return [...R.getClientRects()].filter(x => x.width); };
          if (innerWidth < 900) for (const tr of [...document.querySelectorAll('#rows tr[data-id]')].slice(0, 40)) { const k = tr.querySelector('.star').getBoundingClientRect(); if (lines(tr.children[1]).some(x => x.right > k.left && x.left < k.right && x.bottom > k.top && x.top < k.bottom)) { o.push('the tick box lies on the words of ' + tr.querySelector('.rname').innerText); break; } }
          const e = [...document.querySelectorAll('.erow input')].find(i => i.scrollWidth > i.clientWidth + 1); if (e) o.push('a price box cuts its number ' + e.value);
          const m = document.querySelector('#rows .mats'), h = m && [...m.querySelectorAll('.mat')].map(x => [...x.children].slice(1).map(c => c.innerText.trim())); if (h) h[0].forEach((t, i) => { if (h.slice(1).every(x => /^—?$/.test(x[i]))) o.push('the column "' + t + '" is empty'); });
          return o; }));
        said(p, bad, `an opened recipe fits at ${w} px`); await pg.context().close();
      }),
      (async () => {   // Profession leveling's shopping list: cost and Buy now / Wait are on the screen
        const p = 'profession-leveling/', pg = await at(p, 390); await pg.waitForFunction(() => document.querySelectorAll('#shop tbody tr').length > 3, null, { timeout: 40000 }).catch(() => 0);
        await pg.evaluate(() => { if (!document.querySelector('#shop').offsetHeight) document.querySelector('#shopH').click(); }); await pg.waitForTimeout(900);
        const n = await pg.evaluate(() => [...document.querySelectorAll('#shop tbody tr:not(.partrow) td:nth-child(7)')].filter(e => e.offsetWidth && e.getBoundingClientRect().right <= innerWidth - 14).length);
        const one = await pg.evaluate(() => { const h = document.querySelector('#shopH'), R = document.createRange(); R.selectNodeContents(h); const t = [...R.getClientRects()].filter(x => x.width).map(x => x.top); return Math.max(...t) - Math.min(...t); });
        said(p, (one < 20 ? [] : ['its title breaks over two lines']).concat(n > 3 ? [] : ['the cost of a material is not on the screen (' + n + ' rows)']).concat(await past(pg), await cutCoins(pg)), 'the shopping list fits at 390 px, ' + n + ' costs in view, the title on one line'); await pg.context().close();
      })(),
      ...['quest/6569', 'quest/8767', 'recipe/7751', 'item/16309', 'item/2589'].map(async p => {
        const pg = await at(p, 390); await pg.waitForSelector('.hq-s, .hd-box', { timeout: 20000 }).catch(() => 0); await pg.waitForTimeout(3500); const bad = (await past(pg)).concat(await cutCoins(pg));
        bad.push(...await pg.evaluate(() => { const o = [], b = e => e.getBoundingClientRect(), W = innerWidth;
          document.querySelectorAll('.hq-s').forEach(s => { const m = s.querySelector('.hq-map'), h = s.querySelector('h3'), u = s.querySelector('ul'); if (m && (b(m).width < W - 34 || b(m).bottom > b(h).top)) o.push('a step\'s map is not on top at full width'); if (u && u.children.length && b(u).width < W * .7) o.push('a step\'s facts are only ' + Math.round(b(u).width) + ' px wide'); });
          document.querySelectorAll('.hq-pin').forEach(i => { const c = getComputedStyle(i), d = b(i); if (Math.abs(d.width - d.height) > 1 || (d.height > 30 && (c.backgroundColor !== 'rgba(0, 0, 0, 0)' || (c.backgroundImage !== 'none' && !/^2\dpx/.test(c.backgroundSize))))) o.push('a map pin is drawn ' + d.width + ' x ' + d.height + ' px'); });
          const m = document.querySelector('.ws-npc-inl'), l = document.querySelector('.hd-vend .hd-rows'); if (m && l && (Math.abs(b(m).left - b(l).left) > 1 || Math.abs(b(m).right - b(l).right) > 1)) o.push('the "Where to find" frame is not on the list\'s edges');
          return o; }));
        const mo = pg.locator('.hq-mo').first(); if (p === 'quest/6569') { if (!await mo.count()) bad.push('no "and 3 more"'); else { await mo.tap(); await pg.waitForTimeout(400); const r = await pg.evaluate(() => { const c = document.querySelector('.hq-mo').parentNode.querySelector('.hq-card').getBoundingClientRect(); return [c.width, c.left, c.right, innerWidth]; }); if (!(r[0] > 50 && r[1] >= 0 && r[2] <= r[3])) bad.push('"and 3 more" opens at ' + r.map(Math.round).join(', ')); } }
        said(p, bad, 'everything inside the side padding at 390 px'); await pg.context().close();
      }),
      ...['quest/6569', 'quest/8767', 'recipe/7751', 'item/16309', 'item/2589'].map(async p => {   // desktop: shared edges
        const pg = await at(p, 1440); await pg.waitForSelector('.hq-s, .hd-box', { timeout: 20000 }).catch(() => 0); await pg.waitForTimeout(2500);
        const bad = await pg.evaluate(() => { const o = [], b = e => e.getBoundingClientRect(), $ = q => document.querySelector(q), near = (x, y, t) => Math.abs(x - y) <= t;
          for (const e of document.querySelectorAll('.hq-num')) if (e.getClientRects().length > 1) o.push('the map spot ' + e.textContent + ' breaks over two lines');
          if (/\s\+\d+\b(?! ?(Stamina|Intellect|Spirit|Strength|Agility|\w))/.test([...document.querySelectorAll('.hq-st p')].map(e => e.innerText).join(' '))) o.push('a "+N" count');
          const w = $('.hq-world'), a = $('.hq-ans'); if (w && a && !w.classList.contains('empty') && !near(b(w).top, b(a).top, 6)) o.push('the words start ' + Math.round(b(a).top - b(w).top) + ' px under the map\'s top');
          document.querySelectorAll('.hq-s').forEach(s => { const h = s.querySelector('h3'), u = s.querySelector('ul'); if (u && u.children.length && !near(b(h).left, b(u).left, 1)) o.push('facts start ' + Math.round(b(u).left - b(h).left) + ' px off the name'); });
          const rw = document.querySelectorAll('.hq-rw'); if (rw.length === 1 && !near(b(rw[0]).width, 272, 1)) o.push('one reward is ' + b(rw[0]).width + ' px wide, not 272');
          document.querySelectorAll('.hd-grid').forEach(g => { const k = [...g.children]; if (k.length === 1 && !k[0].matches('.hd-wide, .hd-pair') && b(k[0]).width < b(g).width * .6) o.push('one list takes ' + Math.round(b(k[0]).width / b(g).width * 100) + '% of the row');
            if (k.length > 1) { const row = k.filter(e => near(b(e).top, b(k[0]).top, 2) && !e.matches('.hd-wide, .hd-pair')); if (row.length > 1 && row.some(e => !near(b(e).width, b(row[0]).width, 1))) o.push('columns of unequal width'); } });
          const hs = [...document.querySelectorAll('.hd-box h3')].filter(e => b(e).width).map(e => getComputedStyle(e).fontSize); if (new Set(hs).size > 1) o.push('second heads in ' + [...new Set(hs)].join(' and '));
          if ([...document.querySelectorAll('.hd-vend .hd-foot')].some(e => /Costs/.test(e.innerText))) o.push('the vendors\' price stands under the list'); const c = $('.hd-hr'); if (c && !near(b(c).right, b(c.parentNode).right, 1)) o.push('the price is not at the right end of its head');
          return o; });
        said(p, bad, 'heads, facts and lists share their edges at 1440 px'); await pg.context().close();
      }),
    ]);
  }

  // ---- talents: the build order (4 Dec, after wowf.io): each point's level, in click order, kept in the link ----
  console.log('talents: build order with a level for each point');
  {
    const p = 'talent-planner/', pg = await newPage();
    await pg.goto(BASE + p + '#warlock-0-60-0', { waitUntil: 'load' }); await pg.waitForTimeout(800);
    // every talent of every class can be taken: enough points above it, and what it needs can be taken before it (24 Dec: two pairs waited for each other)
    const shut = await pg.evaluate(() => { const bad = []; let n = 0; for (const c of DATA.classes) { const all = c.tabs.flatMap(t => t.nodes), got = new Set(); let more = true;
      while (more) { more = false; for (const t of c.tabs) for (const x of t.nodes) if (!got.has(x.id) && t.nodes.reduce((a, y) => a + (y.r < x.r && got.has(y.id) ? y.max : 0), 0) >= x.need && x.pre.every(q => got.has(q) || !all.some(y => y.id === q))) { got.add(x.id); more = true; } }
      n += all.length; all.forEach(x => got.has(x.id) || bad.push(c.name + ' ' + x.n)); } return { n, bad }; });
    shut.n > 400 && !shut.bad.length ? ok('talents', '/' + p, 'all ' + shut.n + ' talents can be taken') : fail('talents', '/' + p, 'can never be taken: ' + shut.bad.join(', '));
    { const p3 = await newPage(); await p3.goto(BASE + p + '#druid-50002-60-0-o0000044', { waitUntil: 'load' }); await p3.waitForTimeout(800); const l = await p3.evaluate(() => document.getElementById('order').innerText.replace(/\s+/g, ' '));
      /Starlight Wrath 1.5\/5/.test(l) && /Nature's Majesty 1.2\/2/.test(l) ? ok('talents', '/' + p, 'a link with a talent that waited for one below it keeps its points') : fail('talents', '/' + p, 'the link lost points: ' + l.slice(0, 200)); await p3.context().close(); }
    const can = () => pg.$$eval('.t.can', a => a.map(x => x.dataset.n));
    const c1 = await can(); for (const id of [c1[1], c1[0], c1[1]]) if (id) await pg.click(`.t[data-n="${id}"]`);
    const ord = () => pg.evaluate(() => [...document.querySelectorAll('#order li')].map(li => li.querySelector('.lv').textContent + ' ' + li.querySelector('b').textContent));
    const a = await ord(), h = await pg.evaluate(() => location.hash);
    a.length === 3 && /^10 /.test(a[0]) && /^12 /.test(a[2]) && a[0].slice(3) === a[2].slice(3) && /-o\w+$/.test(h) ? ok('talents', '/' + p, 'three clicks: levels 10, 11, 12 in click order, order in the link') : fail('talents', '/' + p, `order ${JSON.stringify(a)}, link ${h}`);
    const pg2 = await newPage();
    await pg2.goto(BASE + p + h, { waitUntil: 'load' }); await pg2.waitForTimeout(800);
    JSON.stringify(await pg2.evaluate(() => [...document.querySelectorAll('#order li')].map(li => li.querySelector('.lv').textContent + ' ' + li.querySelector('b').textContent))) === JSON.stringify(a) ?
      ok('talents', '/' + p, 'the shared link opens the same build order') : fail('talents', '/' + p, 'the shared link opened another order');
    // a link from before the order existed: points go in row by row
    await pg2.goto(BASE + p + '#warlock-05-60-0', { waitUntil: 'load' }); await pg2.reload({ waitUntil: 'load' }); await pg2.waitForTimeout(800);
    const old = await pg2.evaluate(() => [...document.querySelectorAll('#order li .lv')].map(x => x.textContent));
    old.length === 1 && old[0] === '10–14' ? ok('talents', '/' + p, 'an older link without an order still lists levels 10–14') : fail('talents', '/' + p, 'older link: ' + JSON.stringify(old));
    // taking a point back removes it from the order
    await pg.click(`.t[data-n="${c1[1]}"]`, { button: 'right' });
    (await ord()).length === 2 ? ok('talents', '/' + p, 'taking a point back takes its level off the order') : fail('talents', '/' + p, 'after a right-click: ' + JSON.stringify(await ord()));
    pg.errs.length || pg2.errs.length ? fail('talents', '/' + p, pg.errs.concat(pg2.errs).join(' | ')) : 0;
    await pg.context().close(); await pg2.context().close();
  }

  // ---- alliance: an Alliance visitor gets the Alliance census (16 Dec, board: "Alliance census and enchant demand"). The Worker
  //      adds `alliance` to the pages' MKT_DATA and alliance + aclasses to Enchants' WF_CENSUS (src/census.js); here both are
  //      put in by hand: a Human's Mat timing and Enchants count and name the Alliance, an Orc's stay Horde. On a real site
  //      (BASE) the Worker has already put today's census in, and a page keeps the last one it reads (a second "alliance" key,
  //      a later WF_CENSUS script), so the check swaps the Worker's out for its own and asserts the Worker's were there ----
  console.log('alliance: Alliance census on Mat timing and Enchants');
  {
    const al = Array.from({ length: 60 }, (_, i) => (i < 20 ? 3000 : 500)), hd = Array.from({ length: 60 }, () => 1000);
    const cls = n => ({ Warrior: n, Paladin: n, Hunter: n, Rogue: n, Priest: n, Shaman: n, Mage: n, Warlock: n, Druid: n });
    for (const [race, fac] of [[1, 'Alliance'], [2, 'Horde']]) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage();
      await ctx.addInitScript(([r, al, hd, a, h]) => { localStorage.setItem('wf-char', JSON.stringify({ level: 30, race: r, cls: 'MAGE' }));
        window.WF_CENSUS = { snapshot: '2099-01-01', horde: hd, classes: h, alliance: al, aclasses: a }; }, [race, al, hd, cls(50000), cls(40000)]);
      const worker = {};   // what the Worker put in the page, on a real site
      await ctx.route(/\/mat-timing\/$/, async r => { const res = await r.fetch(); let b = await res.text();
        const w = /const MKT_DATA = \{"snapshot":"[^"]*","horde":\[[\d,]*\],("alliance":\[[\d,]*\],)?/.exec(b); worker.mt = !!(w && w[1]);
        if (w && w[1]) b = b.replace(w[1], '');
        b = b.replace(/("horde":\[[\d,]*\],)/, '$1"alliance":' + JSON.stringify(al) + ','); r.fulfill({ response: res, body: b }); });
      await ctx.route(/\/enchants\/$/, async r => { const res = await r.fetch(); let b = await res.text();
        const w = /<script>window\.WF_CENSUS=(\{[^<]*\})<\/script>/.exec(b);
        if (w) { try { const c = JSON.parse(w[1]); worker.en = !!(c.alliance && c.aclasses && c.horde && c.classes); } catch (e) { worker.en = false; } b = b.replace(w[0], ''); }
        r.fulfill({ response: res, body: b }); });
      await pg.goto(BASE + 'mat-timing/', { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => !!(window.MKT && document.getElementById('src').title)), 10000);
      const mt = await pg.evaluate(() => ({ src: document.getElementById('src').title, h2: document.getElementById('wlFac').textContent, tot: MKT.total }));
      const wantTot = (fac === 'Alliance' ? al : null);
      const mOk = mt.src.includes('Census of ' + fac) && mt.h2.startsWith(fac) && (fac === 'Horde' ? !/Alliance/.test(mt.src) : mt.tot === wantTot.reduce((a, b) => a + b, 0));
      mOk ? ok('alliance', '/mat-timing/', `${fac} visitor: "${mt.src.slice(0, 46)}…", ${mt.tot.toLocaleString('en-US')} characters`) : fail('alliance', '/mat-timing/', fac + ': ' + JSON.stringify(mt));
      await pg.goto(BASE + 'enchants/', { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => /characters counted/.test(document.getElementById('popnote').textContent)), 10000);
      const en = await pg.evaluate(() => ({ lead: document.querySelector('.wf-lead').textContent, pop: document.getElementById('popnote').textContent, h2: [...document.querySelectorAll('.shead h2')].map(h => h.textContent).join('|') }));
      const eOk = en.lead.includes('enchants ' + fac + ' players') && en.pop.includes(fac + ' characters') && en.h2.includes(fac + ' players on PvP realms') && (fac === 'Alliance' ? en.pop.startsWith('450,000') : en.pop.startsWith('360,000'));
      eOk ? ok('alliance', '/enchants/', `${fac} visitor: "${en.pop.slice(0, 40)}…", lead and headings say ${fac}`) : fail('alliance', '/enchants/', fac + ': ' + JSON.stringify(en));
      if (process.env.BASE && fac === 'Alliance') {   // the Worker's own census has the Alliance in it on both pages
        worker.mt && worker.en ? ok('alliance', BASE, 'the Worker puts the Alliance census in Mat timing (MKT_DATA) and Enchants (WF_CENSUS)')
          : fail('alliance', BASE, 'the Worker\'s census has no Alliance part: ' + JSON.stringify(worker));
      }
      await ctx.close();
    }
  }

  // ---- matcards: hover cards on crafting mats and Enchants sellers (16 Dec, board ask from 25 Nov). Profession leveling's
  //      mat names link to their item page (its game tooltip on hover); on Enchants a formula's price and the seller and
  //      trainer names carry the NPC card (picture, town, map), and the card names what the NPC sells ----
  console.log('matcards: Profession leveling mats + Enchants sellers');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage();
    await pg.goto(BASE + 'profession-leveling/', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('a.matl[href^="/item/"]').length > 5), 12000);
    const n = await pg.evaluate(() => document.querySelectorAll('a.matl[href^="/item/"]').length);
    await until(pg, () => pg.evaluate(() => !!window.WSNPC), 8000);   // npc.js (deferred) listens for the hover
    await settled(pg);
    const a = pg.locator('a.matl:visible').first(); await a.scrollIntoViewIfNeeded(); await pg.waitForTimeout(600); let b;   // a scroll closes the card
    const nm = await a.textContent();
    // a late scroll or redraw closes a card already open, and the card only opens when the pointer comes onto the name
    // (mouseover): every so often move off the name and back on until its card shows. diag says what was under the pointer.
    let k = 0, diag = '', seen = '';
    await until(pg, async () => {
      if (k++ % 4 === 0) { b = await pg.locator('a.matl:visible').first().boundingBox(); if (b) { await pg.mouse.move(2, 2); await pg.mouse.move(b.x + 30, b.y + b.height / 2, { steps: 3 });
        diag = await pg.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return (e ? e.tagName + '.' + e.className : 'none') + ' npc:' + !!window.WSNPC + ' y:' + Math.round(scrollY); }, [b.x + 30, b.y + b.height / 2]); } }
      const t = await pg.evaluate(() => (document.querySelector('.ws-npc') || {}).innerText || '');
      if (t.includes(nm.trim())) seen = t;
      return !!seen;
    }, 12000);
    const tt = seen;   // (19 Dec) the text as the card showed it: a late scroll can close the card right after (CI read it empty a moment later)
    n > 5 && tt.includes(nm.trim()) ? ok('matcards', '/profession-leveling/', `${n} mat names link to their item page; "${nm.trim()}" shows its tooltip`)
      : fail('matcards', '/profession-leveling/', `mat links ${n}, tooltip "${tt.slice(0, 80)}" for "${nm}"; under the pointer: ${diag}`);
    await pg.goto(BASE + 'enchants/', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => document.querySelectorAll('.card .facts [data-npc]').length > 0), 12000);
    const cnt = await pg.evaluate(() => [document.querySelectorAll('.card .facts [data-npc]').length, document.querySelectorAll('td.wh [data-npc]').length]);
    await until(pg, () => pg.evaluate(() => !!window.WSNPC), 8000);
    await settled(pg);
    // (22 Dec) live, the cards are drawn again when Blizzard's hourly prices land (~1.5 s after the first draw, the header
    // grows a line): a box read from the first draw was null. Read the box fresh and come back onto the name until the card shows.
    const s = pg.locator('.card .facts [data-npc]').first(); await s.scrollIntoViewIfNeeded(); await pg.waitForTimeout(600);
    let card = '', k2 = 0, why2 = '';
    await until(pg, async () => {
      if (k2++ % 4 === 0) { b = await s.boundingBox(); if (b) { await pg.mouse.move(2, 2); await pg.mouse.move(b.x + 5, b.y + b.height / 2); await pg.mouse.move(b.x + 8, b.y + b.height / 2); } else why2 = 'seller name has no box'; }
      const t = await pg.evaluate(() => (document.querySelector('.ws-npc') || {}).innerText || '');
      if (/Sells /.test(t)) card = t;
      return !!card;
    }, 12000);
    cnt[0] > 0 && cnt[1] > 20 && /Sells Formula/.test(card) && /Map spot/.test(card)
      ? ok('matcards', '/enchants/', `${cnt[0]} card prices + ${cnt[1]} table names with the NPC card ("${card.split('\n')[0]}", sells it, map)`)
      : fail('matcards', '/enchants/', `npc tags ${cnt}, card "${card.slice(0, 120)}"${why2 ? ' (' + why2 + ')' : ''}`);
    await ctx.close();
  }

  // ---- lvcol: levels in the game's colours for you (16 Dec, Jun: "hard to distinguish at a glance", round 2): monsters on
  //      Rares, Farm finder, Hunter pets and quest pages; "Requires Level" red above you in tooltips and the item header ----
  console.log('lvcol: monster and quest levels in the game colours for a level 30');
  {
    const pg = await newPage();
    await pg.addInitScript(() => localStorage.setItem('wf-char', JSON.stringify({ level: 30, cls: 'HUNTER' })));
    const at = async (u, sel) => { await pg.goto(BASE + u, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(s => !!document.querySelector(s), sel), 15000); await pg.waitForTimeout(500); };
    await at('rares/?z=1441', '.rr-r');
    const ra = await pg.evaluate(() => [...document.querySelectorAll('.rr-r .rr-tx small > span[class^="qc-"]')].map(e => e.textContent + ':' + e.className));
    ra.includes('Level 27:qc-grn') && ra.includes('Level 37:qc-red') && ra.includes('Level 31:qc-yel')
      ? ok('lvcol', '/rares/?z=1441', `Thousand Needles rares at level 30: ${ra.slice(0, 4).join(', ')}`) : fail('lvcol', '/rares/?z=1441', 'rare levels not in your colours: ' + JSON.stringify(ra));
    await at('farm-finder/', '#rows .zn');
    const ff = await pg.evaluate(() => { const e = [...document.querySelectorAll('#rows .zn > span[class^="qc-"]')]; return { n: e.length, rows: document.querySelectorAll('#rows .zn').length, tip: e[0] ? e[0].title : '' }; });
    ff.n && ff.n === ff.rows && /you are 30/.test(ff.tip) ? ok('lvcol', '/farm-finder/', `${ff.n} monster levels coloured ("${ff.tip}")`) : fail('lvcol', '/farm-finder/', 'farm finder levels: ' + JSON.stringify(ff));
    await at('hunter-pets/', '.hp-tb');
    const hp = await pg.evaluate(() => document.querySelectorAll('.hp-tb small > span[class^="qc-"]').length);
    hp > 5 ? ok('lvcol', '/hunter-pets/', `${hp} beast levels coloured in Tame to learn it`) : fail('lvcol', '/hunter-pets/', 'beast levels not coloured: ' + hp);
    await at('quest/189/bloodscalp-ears', 'h1');
    const qh = await pg.evaluate(() => { const e = [...document.querySelectorAll('main span.qc-red')].find(x => /^Level 35$/.test(x.textContent)); return e ? e.title : ''; });
    /orange|red/.test(qh) && /you are 30/.test(qh) ? ok('lvcol', '/quest/189', `quest level 35: "${qh}"`) : fail('lvcol', '/quest/189', 'quest header level not red for a 30: ' + qh);
    await at('item/10019/dreamweave-gloves', '.hd-tt');
    const it = await pg.evaluate(() => ({ head: !!document.querySelector('.hq-head span.qc-red'), tip: [...document.querySelectorAll('.hd-tt .hd-tl')].some(l => /^Requires Level 40$/.test(l.textContent) && l.classList.contains('r')) }));
    it.head && it.tip ? ok('lvcol', '/item/10019', '"Needs level 40" and the tooltip\'s "Requires Level 40" red for a 30') : fail('lvcol', '/item/10019', 'item level 40 not red: ' + JSON.stringify(it));
    await pg.context().close();
  }

  // ---- rcard: Recipes list ingredients card (16 Dec, Jun: "a simple window showing the ingredient to make that thing").
  //      Point at a row: the recipe page's Cost to craft beside the names (no name under it covered); a phone: tap the cost,
  //      a sheet inside the screen; tap elsewhere closes it ----
  console.log('rcard: ingredients card on the Recipes list');
  {
    const RI = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipe/data/index.json'), 'utf8')).r, ids = new Set();
    Object.values(RI).forEach(v => { if (v[8]) ids.add(v[8]); (v[10] || []).forEach(a => ids.add(a[0])); });
    const bliz = '#' + Math.round(Date.now() / 1000 - 600) + ',113,' + ids.size + '\n' + [...ids].map(i => `i,${i},1200,5,5`).join('\n') + '\n';
    for (const dev of ['desk', 'phone']) {
      const ctx = await browser.newContext(dev === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage();
      await pg.route(/\/api\/bliz/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: bliz }));
      await pg.goto(BASE + 'recipe/?p=tailoring', { waitUntil: 'load' });
      await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('#hqList td.pr')].some(t => t.textContent.trim())), 12000);
      const row = pg.locator('#hqList tbody tr[data-r]').nth(3);
      if (dev === 'desk') { const b = await row.locator('td.hw').boundingBox(); await pg.mouse.move(b.x + 10, b.y + b.height / 2); await pg.mouse.move(b.x + 20, b.y + b.height / 2); }
      else await row.locator('td.pr').tap();
      await until(pg, () => pg.evaluate(() => { const c = document.querySelector('.hd-rcard'); return c && c.querySelectorAll('.hd-crows li').length > 0; }), 8000);
      const r = await pg.evaluate(() => {
        const c = document.querySelector('.hd-rcard'); if (!c) return null;
        const tr = document.querySelector('#hqList tr.rc-on'), cb = c.getBoundingClientRect(), nm = [...document.querySelectorAll('#hqList tbody td.nm')].map(t => t.getBoundingClientRect());
        return { name: c.querySelector('.hd-rch b').textContent, row: tr ? tr.querySelector('td.nm span').firstChild.textContent : '', reag: c.querySelectorAll('.hd-crows li').length, total: /Total/.test(c.textContent),
          sheet: c.classList.contains('sheet'), inView: cb.left >= 0 && cb.right <= 391 && cb.bottom <= 845, coversName: nm.some(n => n.right > cb.left + 1 && n.left < cb.right && n.bottom > cb.top && n.top < cb.bottom) };
      });
      const good = r && r.name === r.row && r.reag && r.total && (dev === 'desk' ? !r.sheet && !r.coversName : r.sheet && r.inView);
      good ? ok('rcard', '/recipe/?p=tailoring', `${dev}: "${r.name}" card, ${r.reag} reagents + total` + (dev === 'desk' ? ', beside the names' : ', sheet inside the screen'))
        : fail('rcard', '/recipe/?p=tailoring', dev + ' card: ' + JSON.stringify(r));
      if (dev === 'phone') {
        await pg.locator('main h1').tap();
        const gone = await until(pg, () => pg.evaluate(() => !document.querySelector('.hd-rcard')), 3000);
        gone ? ok('rcard', '/recipe/?p=tailoring', 'phone: a tap elsewhere closes it') : fail('rcard', '/recipe/?p=tailoring', 'phone card stays after a tap elsewhere');
      }
      if (pg.errs && pg.errs.length) fail('rcard', '/recipe/?p=tailoring', 'page errors: ' + pg.errs.join(' | '));
      await ctx.close();
    }
  }

  // ---- recfit: the Recipes list fits a 390 px phone WITH prices (16 Dec: the learn-from icons beside the name, PR 377,
  //      widened the name column; with gold+silver costs the page scrolled sideways by 25 px). Every reagent and product
  //      priced at 14g 53s 99c, the widest coin text. ----
  console.log('recfit: Recipes list on a 390 px phone with prices');
  {
    const RI = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipe/data/index.json'), 'utf8')).r, ids = new Set();
    Object.values(RI).forEach(v => { if (v[8]) ids.add(v[8]); (v[10] || []).forEach(a => ids.add(a[0])); });
    const bliz = '#' + Math.round(Date.now() / 1000 - 600) + ',113,' + ids.size + '\n' + [...ids].map(i => `i,${i},145399,5,5`).join('\n') + '\n';
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), pg = await ctx.newPage();
    await pg.route(/\/api\/bliz/, r => r.fulfill({ status: 200, contentType: 'text/plain', body: bliz }));
    await pg.goto(BASE + 'recipe/?p=tailoring', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('#hqList td.pr')].some(t => t.textContent.trim())), 12000);
    const r = await pg.evaluate(() => ({ page: document.documentElement.scrollWidth, vw: innerWidth, priced: [...document.querySelectorAll('#hqList td.pr')].filter(t => t.textContent.trim()).length }));
    r.priced && r.page <= 391 ? ok('recfit', '/recipe/?p=tailoring', `${r.priced} rows priced, page ${r.page} px wide on a 390 px phone (a phone browser widens innerWidth to the page, so the 390 is fixed)`)
      : fail('recfit', '/recipe/?p=tailoring', 'Recipes list wider than the phone with prices: ' + JSON.stringify(r));
    // where you learn it: one column of marks beside the skill, touching neither the name nor the skill (23 Dec: they hung behind names of every length)
    const m = await pg.evaluate(() => { const R = e => e.getBoundingClientRect(), x = new Set(), bad = []; let n = 0; document.querySelectorAll('#hqList tbody tr').forEach(t => { const h = t.querySelector('.hw-ph'); if (!h) return; n++; x.add(Math.round(R(h).left)); const ab = h.parentElement.querySelector('.hd-ab'); if (ab && R(ab).height > 24) bad.push('two lines: ' + ab.textContent); const k = h.parentElement.querySelector('.dk, .hd-ab'), nm = t.querySelector('td.nm a span');
      if ((k && R(h).right > R(k).left + 1) || R(nm).right > R(h).left || t.querySelector('td.nm .wf-i')) bad.push(nm.textContent); }); return { n, x: [...x], bad: bad.slice(0, 4) }; });
    // the profit's green and red can be read in the light theme too (23 Dec: 1.4:1; the light theme's own check runs without prices)
    const lc = await pg.evaluate(() => { document.documentElement.dataset.theme = 'light'; const cv = document.createElement('canvas').getContext('2d'), P = s => { cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); return cv.getImageData(0, 0, 1, 1).data; }, L = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const bg = L(P(getComputedStyle(document.body).backgroundColor)), o = {}; for (const k of ['up', 'dn']) { const e = document.querySelector('#hqList td.pf.' + k) || document.querySelector('#hqList td.pf'); e.classList.remove('up', 'dn', 'may'); e.classList.add(k); const l = L(P(getComputedStyle(e).color)); o[k] = +((Math.max(l, bg) + .05) / (Math.min(l, bg) + .05)).toFixed(2); } return o; });
    lc.up >= 3 && lc.dn >= 3 ? ok('recfit', '/recipe/?p=tailoring', 'light theme: profit ' + lc.up + ':1, loss ' + lc.dn + ':1') : fail('recfit', '/recipe/?p=tailoring', 'light theme, profit too pale: ' + JSON.stringify(lc));
    m.n > 50 && m.x.length === 1 && !m.bad.length ? ok('recfit', '/recipe/?p=tailoring', m.n + ' rows, where you learn it in one column') : fail('recfit', '/recipe/?p=tailoring', 'where you learn it: ' + JSON.stringify(m));
    await ctx.close();
  }

  // ---- stick: the level bar that stays at the top lets nothing show through (23 Dec: on Warlock leveling and Demon trainer the page ran through it) ----
  console.log('stick: the level bar is solid while you scroll');
  for (const p of ['warlock-guide/', 'demon-trainer/', 'druid-guide/', 'hunter-guide/']) for (const w of [390, 1440]) {
    const pg = await newPage({ viewport: { width: w, height: 844 } }); await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500); await pg.evaluate(() => scrollTo(0, 800)); await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => { const b = [...document.querySelectorAll('.cg-bar, .wrap > .bar')].find(e => getComputedStyle(e).position === 'sticky'); if (!b) return { none: 1 }; const c = getComputedStyle(b, '::before'), q = b.getBoundingClientRect();
      return { top: Math.round(q.top), h: Math.round(q.height), op: +c.opacity, ov: Math.round(parseFloat(c.height) - q.height), bg: /gradient/.test(c.backgroundImage) }; });
    r.top === 0 && r.op === 1 && r.ov >= 0 && r.bg && r.h <= 130 ? ok('stick', '/' + p + ' @' + w, 'solid, ' + r.h + ' px') : fail('stick', '/' + p + ' @' + w, JSON.stringify(r)); await pg.context().close();
  }

  // ---- back: "Back" from an item lands on the row you left (23 Dec: the lists are drawn after the load, so it dropped you near the top) ----
  console.log('back: from an item back to the row you left');
  for (const [p, w, more] of [['item/', 1200, 1], ['quest/', 390, 0], ['recipe/', 1200, 0], ['dungeons/', 390, 0], ['updates/', 1200, 0]]) {
    const pg = await newPage(w < 500 ? { viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: 800 } }); await pg.goto(BASE + p, { waitUntil: 'load' });
    try { await pg.waitForFunction(() => document.documentElement.scrollHeight > 2600, null, { timeout: 12000 }); } catch (e) {} if (more) { await pg.evaluate(() => { const b = document.querySelector('.hq-more[data-more]'); if (b) b.click(); }); await pg.waitForTimeout(300); }
    await pg.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), more ? 5200 : 1300); await pg.waitForTimeout(300);
    // no link on that screen (Dungeons opens on your route's first dungeon, whose drops carry none): on to the next screen that has one
    for (let k = 0; k < 6 && !(await pg.evaluate(() => [...document.querySelectorAll('a[href^="/"]')].some(x => { const r = x.getBoundingClientRect(); return r.top > 150 && r.top < 650 && r.width && r.left >= 0 && !x.closest('nav, .ws-side') && x.pathname !== location.pathname; }))); k++) { await pg.evaluate(() => scrollBy({ top: 400, behavior: 'instant' })); await pg.waitForTimeout(200); }
    const q = await pg.evaluate(() => { const e = [...document.querySelectorAll('a[href^="/"]')].find(x => { const r = x.getBoundingClientRect(); return r.top > 150 && r.top < 650 && r.width && r.left >= 0 && !x.closest('nav, .ws-side') && x.pathname !== location.pathname; }); if (!e) return null;
      const o = { h: e.getAttribute('href'), t: Math.round(e.getBoundingClientRect().top), y: Math.round(scrollY) }; document.addEventListener('click', v => { v.preventDefault(); setTimeout(() => { location.href = e.href; }, 60); }, { once: true, capture: true }); addEventListener('click', v => v.stopPropagation(), { capture: false }); e.click(); return o; });
    if (!q) { fail('back', '/' + p, 'no link in view to follow'); await pg.context().close(); continue; }
    try { await pg.waitForURL(u => u.pathname !== '/' + p, { timeout: 10000 }); await pg.waitForLoadState('load'); } catch (e) {} await pg.goBack({ waitUntil: 'load' }); let y = -1;
    try { await pg.waitForFunction(v => Math.abs(scrollY - v) < 60, q.y, { timeout: 9000 }); await pg.waitForTimeout(700); } catch (e) {} y = await pg.evaluate(() => Math.round(scrollY));
    Math.abs(y - q.y) < 60 ? ok('back', '/' + p + ' @' + w, 'to ' + q.h.slice(0, 40) + ' and back: ' + q.y + ' px down, as before') : fail('back', '/' + p + ' @' + w, 'left at ' + q.y + ' px, came back at ' + y); await pg.context().close();
  }

  // ---- lost: a wrong address isn't a dead end (23 Dec: "Page not found" and nothing else; old dungeon addresses open the dungeon) ----
  console.log('lost: the page that was not found helps on');
  { const pg = await newPage(); const near = () => pg.evaluate(() => { const s = document.getElementById('nf'); return s && !s.hidden ? [...s.querySelectorAll('a')].map(a => a.querySelector('b').textContent + ' > ' + a.getAttribute('href')) : []; });
    for (const [p, want] of [['item/arcanite-reaper', /^Arcanite Reaper > \/item\/\d+\//], ['craft-finder', /^Craft finder > \/tailoring-finder\/$/], ['quest/the-defias-brotherhood', /^The Defias Brotherhood > \/quest\/\?q=the%20defias%20brotherhood$/]]) {
      const r = await pg.goto(BASE + p, { waitUntil: 'load' }); await until(pg, async () => (await near()).length > 0, 10000); const l = await near();
      r.status() === 404 && l.length && l.length <= 8 && l.some(x => want.test(x)) && want.test(l[0]) ? ok('lost', '/' + p, 'did you mean ' + l.slice(0, 2).join(', ')) : fail('lost', '/' + p, r.status() + ' ' + JSON.stringify(l.slice(0, 4)));
    }
    await pg.goto(BASE + 'dungeons/ragefire-chasm/', { waitUntil: 'commit' }); try { await pg.waitForURL(/#ragefire-chasm$/, { timeout: 10000 }); await pg.waitForLoadState('load'); await pg.waitForFunction(() => /Ragefire/.test(document.body.innerText), null, { timeout: 8000 }); } catch (e) {}
    const u = pg.url().replace(/^https?:\/\/[^/]+/, ''); u === '/dungeons/#ragefire-chasm' ? ok('lost', '/dungeons/ragefire-chasm/', 'opens the dungeon') : fail('lost', '/dungeons/ragefire-chasm/', 'ended at ' + u); await pg.context().close(); }

  // ---- taptip: what a hover explains, a tap explains on a phone, in one card at a time (23 Dec: 40 kinds of explanations no phone could reach) ----
  console.log('taptip: a tap shows what a hover says');
  for (const [p, s] of [['recipe/', 'td .dk[title]'], ['quest/783', 'main i[title], .hq i[title]'], ['recipe/2385', '.ye[title]'], ['item/13468', '.hd-pc[title]'], ['mat-timing/', '.mkt[title]'], ['dungeons/', '.pc[title]']]) {
    const pg = await newPage({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true }); await pg.goto(BASE + p, { waitUntil: 'load' });
    const has = await until(pg, () => pg.evaluate(s => [...document.querySelectorAll(s)].some(e => e.checkVisibility()), s), 9000); if (!has) { p === 'mat-timing/' ? ok('taptip', '/' + p, 'no prices here, no tag to tap') : fail('taptip', '/' + p, 'nothing to tap: ' + s); await pg.context().close(); continue; }
    await pg.waitForTimeout(400); const e = (await pg.evaluateHandle(s => [...document.querySelectorAll(s)].find(e => e.checkVisibility()), s)).asElement(), u = pg.url(); await e.scrollIntoViewIfNeeded(); await pg.waitForTimeout(200); await e.tap(); await pg.waitForTimeout(300);
    const r = await pg.evaluate(e => { const l = [...document.querySelectorAll('.ws-tt, .wf-tapTip')].filter(x => x.checkVisibility()), b = l[0] && l[0].getBoundingClientRect(); return { n: l.length, same: !!l[0] && l[0].textContent === e.title.trim(), fit: !!b && b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight + 1, w: l[0] && l[0].textContent.slice(0, 50), open: !!(window.WF_MORE && e.closest(WF_MORE) && e.closest(WF_MORE).innerText.replace(/\s+/g, ' ').includes(e.title.replace(/\s+/g, ' ').trim())) }; }, e);
    // (a card that opened and says the words itself: no tip over it)
    (r.open ? r.n === 0 && (r.w = 'the card says it, no tip over it') : r.n === 1 && r.same && r.fit) && pg.url() === u ? ok('taptip', '/' + p, r.w) : fail('taptip', '/' + p, JSON.stringify(r)); await pg.context().close();
  }

  // ---- boxes: what opens over a page fits the screen and speaks to a finger (23 Dec: the files box stood at the phone's left edge, "Esc" to a finger, a WTF folder on a phone) ----
  console.log('boxes: the files box and the search on a phone and a small window');
  { const pg = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await pg.goto(BASE + 'about/', { waitUntil: 'load' });
    await pg.locator('.ws-head [data-ws-files]').tap(); await pg.waitForTimeout(300); await pg.evaluate(() => { document.querySelector('#wsPop details').open = true; });
    const f = await pg.evaluate(() => { const p = document.querySelector('#wsPop'), r = p.getBoundingClientRect(), k = [...p.children].map(x => x.className); return { l: r.left, rt: innerWidth - r.right, b: innerHeight - r.bottom, first: k[0], pc: /gaming PC/.test(p.textContent), pick: !!p.querySelector('details [data-ws-dir]'), name: document.querySelector('.ws-head [data-ws-files]').getAttribute('aria-label') }; });
    Math.abs(f.l - f.rt) < 1 && f.l > 7 && f.b >= 0 && f.first === 'ws-house' && f.pc && f.pick && f.name ? ok('boxes', '/about/', 'phone: ' + Math.round(f.l) + ' px at both sides, your auction house first') : fail('boxes', '/about/', JSON.stringify(f));
    await pg.keyboard.press('Escape'); await pg.locator('.ws-head .ws-findm').tap(); await pg.locator('.ws-search .ws-sx').waitFor({ timeout: 4000 }).catch(() => {});
    const s = await pg.evaluate(() => { const b = document.querySelector('.ws-search'), x = b && b.querySelector('.ws-sx'), i = b && b.querySelector('input'); return { esc: !!b && /Esc/.test(b.textContent), h: x ? x.getBoundingClientRect().height : 0, w: !!i && i.scrollWidth <= i.clientWidth + 1 }; }); if (s.h) await pg.locator('.ws-search .ws-sx').tap();
    !s.esc && s.h >= 44 && await pg.evaluate(() => document.querySelector('.ws-search').hidden) ? ok('boxes', '/about/', 'phone: the search closes with a tap on Close') : fail('boxes', '/about/', JSON.stringify(s)); await pg.context().close(); }
  { const pg = await newPage({ viewport: { width: 1280, height: 700 } }); await pg.goto(BASE + 'about/', { waitUntil: 'load' }); await openMenu(pg);
    const f = await pg.evaluate(() => { const p = document.querySelector('#wsPop'); p.querySelector('details').open = true; const r = p.getBoundingClientRect(), h = [...p.querySelectorAll('.ws-acts2 > *')].map(x => x.getBoundingClientRect().height); return { t: r.top, b: innerHeight - r.bottom, h: [...new Set(h)], first: p.firstElementChild.className }; });
    f.t >= 0 && f.b >= 0 && f.h.length === 1 && f.first === 'ws-fold' ? ok('boxes', '/about/', 'a 700 px high window holds the box with all files open') : fail('boxes', '/about/', JSON.stringify(f)); await pg.context().close(); }

  { const pg = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), cut = [];
    for (const p of ['', 'quest/', 'item/', 'recipe/', 'tailoring-finder/', 'auction-house/', 'enchants/', 'farm-finder/', 'dungeons/', 'rares/']) { await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(500);
      cut.push(...await pg.evaluate(p => { const c = document.createElement('canvas').getContext('2d'); return [...document.querySelectorAll('input[placeholder]')].filter(i => { if (!i.checkVisibility()) return false; const s = getComputedStyle(i); c.font = s.font; return c.measureText(i.placeholder).width > i.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1; }).map(i => '/' + p + ' ' + i.placeholder); }, p)); }
    cut.length ? fail('boxes', cut[0].split(' ')[0], 'the words in a search box are cut on a phone: ' + cut.join(' · ')) : ok('boxes', '/', 'phone: no search box cuts its words'); await pg.context().close(); }

  // ---- tags: a word that says what something is stands plain in its colour; a box is for things you press (23 Dec: "Boss", "New", "Make", "AH", "Binds when picked up" in small boxes) ----
  console.log('tags: no boxed words that are not buttons');
  { const pg = await newPage({ viewport: { width: 1280, height: 900 } }), bad = [];
    for (const p of ['gear-upgrades/', 'quest/960/', 'item/', 'item/?v=best', 'item/13468', 'recipe/', 'recipe/18560/', 'enchants/', 'gathering-map/', 'waylaid-crates/', 'auction-house/', 'tailoring-finder/', 'mat-timing/', 'vendor-flips/', 'farm-finder/', 'warlock-guide/', 'hunter-guide/', 'class-spells/', 'hunter-pets/']) { await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(2200);
      bad.push(...(await pg.evaluate(() => [...document.querySelectorAll('main :is(span, b, i, em, small)')].filter(e => { const P = e.closest('button, select, label, summary, a, [role=button]'); if (!e.checkVisibility() || P && P.offsetWidth < 300 || e.closest('[data-tip-map]') || e.querySelector('img, svg, canvas, button')) return false;
        const t = e.textContent.trim(), r = e.getBoundingClientRect(), c = getComputedStyle(e); if (!/[a-z]{2}/i.test(t) || t.length > 28 || r.height > 30 || r.height < 10 || r.width > 200 || /^Map spot/.test(t)) return false;
        const clear = x => /, 0\)$/.test(x); return parseFloat(c.borderTopWidth) > 0 && parseFloat(c.borderLeftWidth) > 0 && c.borderTopStyle !== 'none' && !clear(c.borderTopColor) || /inset/.test(c.boxShadow) || !clear(c.backgroundColor); }).map(e => (e.className || e.tagName) + ' "' + e.textContent.trim() + '"').slice(0, 2))).map(x => '/' + p + ' ' + x)); }
    bad.length ? fail('tags', bad[0].split(' ')[0], 'boxed words: ' + bad.slice(0, 6).join('; ')) : ok('tags', '/', 'no boxed words on 19 pages'); await pg.context().close(); }

  // ---- hometop: Home with a game file its 3D character can't be made from (an older jj Snapshot, no 3D in the browser) shows the class's picture (23 Dec: 250 px of nothing) ----
  console.log('hometop: Home with an older game file, and on a phone');
  {   // Holidays on Home (Jun's yes, 24 Dec): what is on or starts within 30 days, by the game's dates, and a click opens that holiday's quests
    const bad = [], look = p => p.evaluate(() => ({ hid: document.querySelector('.ws-hols').offsetParent === null, wide: document.documentElement.scrollWidth - innerWidth, l: [...document.querySelectorAll('.ws-hl > a')].map(a => [a.innerText.replace(/\s+/g, ' ').trim(), a.getAttribute('href')]) }));
    for (const [day, w, want] of [['2026-12-24T18:00:00', 1280, ['Feast of Winter Veil Now until January 2 presents from December 25', 'Darkmoon Faire January 4 to 11 in Elwynn Forest']], ['2026-12-27T18:00:00', 390, ['Feast of Winter Veil until January 2', 'Darkmoon Faire January 4 to 11 in Elwynn Forest']], ['2027-11-20T18:00:00', 320, ['Darkmoon Faire']], ['2027-08-20T18:00:00', 1280, ['Darkmoon Faire', 'Harvest Festival']]]) {
      const pg = await newPage({ viewport: { width: w, height: 900 } }); await pg.clock.setFixedTime(new Date(day)); await pg.goto(BASE, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-hl > a')), 5000);
      const g = await look(pg), t = g.l.map(x => x[0].replace(/,/g, '')); if (g.hid || g.wide > 0 || (day < '2027' ? want.some((x, i) => !want[i].split(' ').every(q => (t[i] || '').includes(q))) : !want.every(x => t.some(y => y.startsWith(x))))) bad.push(day.slice(0, 10) + ' @' + w + ': ' + JSON.stringify([t, g.hid, g.wide]));
      if (day < '2026-12-25') { await pg.goto(BASE.replace(/\/$/, '') + g.l[0][1], { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('.hq-tbl tbody tr').length > 3), 9000); const n = await pg.evaluate(() => document.querySelectorAll('.hq-tbl tbody tr').length); if (n < 4) bad.push('Winter Veil opens a list of ' + n + ' quests'); }
      await pg.context().close(); }
    !bad.length ? ok('hometop', '/', 'Holidays: on now or within 30 days, on four days of the year; a click opens the quests') : fail('hometop', '/', 'Holidays: ' + bad.join(' | ')); }
  {   // (23 Dec) two lines under each other between the top part and the first section (light theme); "Known" before a name pushed it out of its column; a search mark of its own on Craft finder; a dot with no place beside it
    const bad = [], pg = await newPage({ viewport: { width: 1280, height: 900 } });
    for (const u of ['farm-finder/', 'vendor-flips/']) { await pg.goto(BASE + u, { waitUntil: 'load' }); await pg.waitForTimeout(1500); const n = await pg.evaluate(() => { document.documentElement.dataset.theme = 'light'; const t = getComputedStyle(document.querySelector('#topSec')), s = [...document.querySelectorAll('section.card.wf-sec')].find(e => e.checkVisibility()); return (parseFloat(t.borderBottomWidth) > 0) + (s && parseFloat(getComputedStyle(s).borderTopWidth) > 0); }); if (n !== 1) bad.push(u + ' ' + n + ' lines'); }
    await pg.goto(BASE + 'enchant-macros/', { waitUntil: 'load' }); if (/kn-chip[^`]*class="nm"/.test(await pg.evaluate(() => String(card)))) bad.push('enchant-macros/: "Known" stands before the name');
    await pg.goto(BASE + 'tailoring-finder/', { waitUntil: 'load' }); if (!await pg.evaluate(() => !!document.querySelector('#q + span svg'))) bad.push('tailoring-finder/: search mark');
    await pg.goto(BASE + 'quest/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.hq-tbl td.zn')), 9000); const z = await pg.evaluate(() => [...document.querySelectorAll('.hq-tbl td.zn')].filter(e => !e.textContent.trim()).length); if (z) bad.push('quest/: ' + z + ' rows without a word for the place');
    await pg.goto(BASE + 'quest/960/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.hq-zb button')), 9000);   // + and − on a quest's map were black on black in the light theme
    if (await pg.evaluate(() => { document.documentElement.dataset.theme = 'light'; const b = document.querySelector('.hq-zb button'); return !b || +getComputedStyle(b).color.match(/\d+/)[0] < 200; })) bad.push('quest/960/: the map\'s + and − cannot be read in the light theme');
    const qp = await pg.evaluate(() => { const r = e => e && e.getBoundingClientRect(), m = r(document.querySelector('.hq-world')), l = document.querySelector('.hq-wl'), g = document.createRange(); g.selectNodeContents(l); const n = r(g), a = r(document.querySelector('.hq-ans'));
      return { foot: Math.round(m.bottom - n.bottom), gap: Math.round(a.top - m.bottom), beside: a.left > m.right, broken: [...document.querySelectorAll('.hq-at')].filter(e => { const t = document.createRange(); t.selectNodeContents(e); return new Set([...t.getClientRects()].map(q => Math.round(q.top / 9))).size > 1; }).map(e => e.textContent) }; });
    if (qp.foot > 12 || !(qp.beside || qp.gap >= 18) || qp.broken.length) bad.push('quest/960/: the zone name at the foot of the big map, room under it, a place on one line: ' + JSON.stringify(qp));
    for (const [u, want] of [['quest/960/', 'From level 12'], ['quest/1472/', 'From level 20'], ['quest/13/', 'Level 14 · needs 9']]) { await pg.goto(BASE + u, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.hq-one .hq-meta')), 9000);   // "Level 1 · needs 12", "Level -1 · needs 20"
      const t = await pg.evaluate(() => [document.querySelector('.hq-meta').textContent, (document.querySelector('.hq-crow.cur .hq-cm') || {}).textContent || '', document.querySelector('.hq').textContent].map(x => x.replace(/\s+/g, ' '))); if (!t[0].replace(/\u00a0/g, ' ').startsWith(want) || /Level -1/.test(t[2]) || u !== 'quest/13/' && !t[1].startsWith(want)) bad.push(`${u}: ${t.slice(0, 2).join(' | ')}, not ${want}`); }
    for (const w of [820, 1280]) { await pg.setViewportSize({ width: w, height: 900 }); await pg.goto(BASE + 'item/?v=best', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.hd-from')), 9000);   // "om" for "From" on a tablet, and the first buttons cut
      const f = await pg.evaluate(() => { const g = document.createRange(); g.selectNodeContents(document.querySelector('.hd-from')); return Math.round(g.getBoundingClientRect().left - document.querySelector('.hq-flt').getBoundingClientRect().left); }); if (f < 0) bad.push(`item/?v=best @${w}: "From" cut by ${-f} px`);
      await pg.goto(BASE + 'item/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#hqList tbody tr').length > 50), 15000);   // the name stood 2.5 px over its row
      const m = await pg.evaluate(() => { const mid = e => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return (r.top + r.bottom) / 2; }, r = document.querySelector('#hqList tbody tr'); return +(mid(r.querySelector('.hd-la span')) - mid(r.cells[2])).toFixed(1); }); if (Math.abs(m) > 1.5) bad.push(`item/ @${w}: the name ${m} px off its row`); }
    for (const w of [390, 820]) { await pg.setViewportSize({ width: w, height: 900 }); await pg.goto(BASE + 'recipe/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#hqList tbody tr').length > 50), 15000);   // a recipe you know stood in a row of its own making (the look of Enchant macros' buttons), and the list was wider than a phone
      const k = await pg.evaluate(() => { const r = document.querySelector('#hqList tbody tr'); document.querySelectorAll('#hqList tbody tr').forEach(e => e.classList.add('kn')); return [getComputedStyle(r).display, document.documentElement.scrollWidth - innerWidth]; }); if (k[0] !== 'table-row' || k[1] > 0) bad.push(`recipe/ @${w}: a known recipe's row is ${k[0]}, the list ${k[1]} px too wide`); }
    for (const w of [1024, 1200]) { await pg.setViewportSize({ width: w, height: 900 }); await pg.goto(BASE + 'census/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.wh-two .wh-row')), 9000);   // the classes' trend ran under the races
      const k = await pg.evaluate(() => [...document.querySelectorAll('.wh-two .wh-sec')].filter(e => e.scrollWidth > e.clientWidth + 1).length); if (k) bad.push(`census/ @${w}: a list wider than its place`); }
    for (const w of [820, 920, 1024, 1280]) { await pg.setViewportSize({ width: w, height: 900 }); for (const u of ['item/17182/', 'item/220088/', 'quest/8/', 'recipe/18560/']) { await pg.goto(BASE + u, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.hq-one h1')), 9000);
      const c = await pg.evaluate(() => [...document.querySelectorAll('.hq-one h1, .hq-one .ws-pl, .hq-one .hq-share')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)); if (c.length) bad.push(`${u} @${w}: cut "${c[0]}"`); } }   // "Sulfuras, Hand of ..." on a small window
    await pg.goto(BASE + 'dungeons/#scarlet-monastery-library', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('.bw > span').length > 1), 9000);   // words beside a boss: whole, or not there
    const hb = await pg.evaluate(() => { const E = [...document.querySelectorAll('.bw')]; E.forEach(e => { e.style.flex = '0 0 60px'; }); return E.map(e => [e.getBoundingClientRect(), e.firstElementChild]).filter(([p, x]) => { const r = x.getBoundingClientRect(); return x.textContent && r.top < p.bottom - 4 && r.right > p.right + 1; }).map(q => q[1].textContent); }); if (hb.length) bad.push('dungeons/: cut beside a boss: ' + hb[0]);
    for (const w of [390, 1280]) { await pg.setViewportSize({ width: w, height: 900 }); await pg.goto(BASE + 'profession-leveling/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('#ribbon .rank b')), 9000);   // "Expert" lost its top edge on the route's bar, "120" stood left of it
      const r = await pg.evaluate(() => { const R = document.getElementById('ribbon').getBoundingClientRect(); return [...document.querySelectorAll('#ribbon .rank b')].filter(b => b.getBoundingClientRect().top < R.top).map(b => b.textContent + ' cut').concat([...document.querySelectorAll('#axis span')].filter(b => b.getBoundingClientRect().left < R.left - 1).map(b => b.textContent + ' left of the bar')); }); if (r.length || !await pg.evaluate(() => !!document.querySelector('#ribbon .rank b'))) bad.push('profession-leveling/ @' + w + ': ' + (r.join(', ') || 'no route')); }
    await pg.context().close(); bad.length ? fail('hometop', 'lines and names', bad.join(', ')) : ok('hometop', 'lines and names', 'one line, names in one column, one search mark'); }
  { const pg = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), old = path.join(TMP, 'hometop'); fs.mkdirSync(old, { recursive: true });
    fs.writeFileSync(path.join(old, 'GearSnapshot.lua'), 'GearSnapshotDB = {\n["name"] = "Testchar",\n["realm"] = "Forever",\n["level"] = 40,\n["class"] = "WARLOCK",\n["race"] = "Orc",\n["time"] = ' + Math.floor(Date.now() / 1000) + ',\n["gear"] = {\n[9] = {\n["id"] = 6550,\n["name"] = "Soldier\'s Wristguards",\n},\n},\n}\n');
    await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await pg.waitForTimeout(800); await pg.setInputFiles('#gearfile', path.join(old, 'GearSnapshot.lua')); await pg.waitForTimeout(1500);
    await pg.goto(BASE, { waitUntil: 'load' }); const art = await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-top .ws-scene-art') || !!document.querySelector('.ws-top-char.on')), 10000);
    const wrap = await pg.evaluate(() => { const n = document.querySelector('.ws-nvs'); if (!n) return 0; n.textContent = '+105%'; return n.offsetHeight > 24 || n.scrollWidth > n.clientWidth + 1 ? 1 : 0; });
    // (23 Dec) Dungeons looked for your file before site.js was there, then never again: "No drop here beats the gear your route gives you", without a mark on any drop
    await pg.route(/assets\/site\.js/, async r => { await new Promise(f => setTimeout(f, 900)); await r.continue(); }); await pg.goto(BASE + 'dungeons/#scarlet-monastery-library', { waitUntil: 'load' });
    await until(pg, () => pg.evaluate(() => /Worth a run now/.test((document.getElementById('dans') || {}).textContent)), 9000) ? ok('hometop', '/dungeons/', 'your gear counts also when the site\'s own script comes late') : fail('hometop', '/dungeons/', 'slow internet: your game file is not looked at: ' + await pg.evaluate(() => document.getElementById('dans').textContent.slice(0, 80)));
    art && !wrap ? ok('hometop', '/', 'your class is behind the title; +105% stays on one line') : fail('hometop', '/', (art ? '' : 'nothing at the top ') + (wrap ? '+105% breaks in two' : '')); await pg.context().close(); }

  // ---- columns: in a list whose rows have the same parts, every part shares its left or its right edge with the rows around it (23 Dec: the bars of "Best zones"
  //      and of the drop chances moved with the width of the number behind them). A level or note right behind a name may follow it: .hd-lvt, em ----
  console.log('columns: the parts of a list stand in columns');
  for (const w of [390, 1280]) { const pg = await newPage({ viewport: { width: w, height: 900 }, ...(w < 900 ? { isMobile: true, hasTouch: true } : {}) });
    for (const p of ['item/14047', 'item/13468', 'recipe/2385', 'quest/783', 'gathering-map/', 'rares/', 'census/', 'hunter-pets/', 'waylaid-crates/', 'dungeons/', 'profession-leveling/']) { await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(1500);
      if (p === 'gathering-map/') await pg.evaluate(() => document.querySelectorAll('.gm-zb').forEach((b, i) => { const g = b.querySelector('.gm-zg') || b.appendChild(Object.assign(document.createElement('span'), { className: 'gm-zg' })); g.textContent = ['9g 93s', '117g 26s', '1s'][i % 3]; }));   // (no prices on the test server)
      const r = await pg.evaluate(() => { const out = [];
        for (const par of document.querySelectorAll('main *')) { const by = {};
          for (let e of par.children) { if (!e.checkVisibility()) continue; while (e.children.length === 1 && e.firstElementChild.children.length > 1) e = e.firstElementChild;
            if (e.children.length < 2 || !/grid|flex/.test(getComputedStyle(e).display)) continue; const s = e.tagName + [...e.children].map(x => x.tagName + '.' + (x.classList[0] || '')) + Math.round(e.getBoundingClientRect().left); (by[s] = by[s] || []).push(e); }
          for (const L of Object.values(by)) for (let k = 1; L.length > 2 && k < L[0].children.length; k++) { const c = L[0].children[k]; if (c.matches('.hd-lvt, em')) continue;
            const R = L.map(e => e.children[k].getBoundingClientRect()).filter(r => r.width), sp = f => Math.max(...R.map(f)) - Math.min(...R.map(f)); if (R.length > 2 && sp(r => r.left) > 1.5 && sp(r => r.right) > 1.5) out.push((c.className || c.tagName) + ' "' + c.textContent.trim().slice(0, 20) + '" moves ' + Math.round(Math.min(sp(r => r.left), sp(r => r.right))) + ' px'); } }
        return out; });
      r.length ? fail('columns', '/' + p, w + ': ' + r.slice(0, 4).join(' · ')) : ok('columns', '/' + p, w + ' px'); }
    // and a column's title starts or ends where the things under it do (23 Dec: "Price" ended 12 px before the prices, room kept for a sort arrow)
    const title = ()=>{const box=e=>{let L=1e9,R=-1e9;const T=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;while(n=T.nextNode()){if(!n.data.trim()||!n.parentElement.checkVisibility()||[n.parentElement,n.parentElement.parentElement].some(q=>{const c=getComputedStyle(q);return c.fontSize==='0px'||c.color==='rgba(0, 0, 0, 0)'||c.clipPath!=='none'||c.clip!=='auto'||parseFloat(c.textIndent)}))continue;const g=document.createRange();g.selectNodeContents(n);for(const r of g.getClientRects()){if(r.width<1)continue;L=Math.min(L,r.left);R=Math.max(R,r.right)}}for(const i of e.querySelectorAll('img,svg,.coin,i')){if(!i.checkVisibility()||+getComputedStyle(i).opacity===0)continue;const r=i.getBoundingClientRect();if(r.width>9&&e.tagName==='TD'){L=Math.min(L,r.left);R=Math.max(R,r.right)}}return [L,R]};const o=[];for(const t of document.querySelectorAll('main table')){if(!t.checkVisibility())continue;const H=[...t.querySelectorAll('thead tr:last-child th')];if(!H.length||!H[0].checkVisibility()||t.querySelector('thead').offsetHeight<5)continue;const R=[...t.querySelectorAll('tbody tr')].filter(r=>r.checkVisibility()&&r.children.length===H.length).slice(0,12);if(R.length<2)continue;H.forEach((h,i)=>{const hb=box(h);if(hb[1]<0)return;const c=R.map(r=>box(r.children[i])).filter(x=>x[1]>0);if(c.length<2)return;const dl=Math.min(...c.map(x=>x[0]))-hb[0],dr=Math.max(...c.map(x=>x[1]))-hb[1],mid=(Math.min(...c.map(x=>x[0]))+Math.max(...c.map(x=>x[1]))-hb[0]-hb[1])/2;if(Math.abs(dl)>3&&Math.abs(dr)>3&&Math.abs(mid)>3)o.push(h.textContent.trim().slice(0,20)+' left '+Math.round(dl)+' right '+Math.round(dr))})}return o};
    for (const p of ['auction-house/', 'quest/', 'recipe/', 'item/', 'item/?v=best', 'waylaid-crates/', 'rares/', 'enchants/']) { await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(2500);
      const r = (await pg.evaluate(title)).filter(x => !/^Fill it with/.test(x)); r.length ? fail('columns', '/' + p, w + ', titles: ' + r.slice(0, 4).join(' · ')) : ok('columns', '/' + p, w + ' px, titles over their columns'); }
    await pg.context().close(); }

  // ---- none: a list with nothing in it says why and offers the way back (23 Dec: "Nothing matches these filters" to a visitor who had only typed a name) ----
  console.log('none: a search that finds nothing helps on');
  for (const [p, q, want, after] of [['item/?c=2&qa=16&hi=5', 'sword', /^Your filters hide [\d,]+ items named like “sword”\. Show them$/, /q=sword$/], ['item/', 'zzqx', /^No item named like “zzqx”\. Show everything$/, /^$/],
    ['quest/?lo=60&k=2', 'worg', /^Your filters hide \d+ quests named like “worg”\. Show them$/, /q=worg/], ['recipe/?p=cooking', 'runecloth bag', /^Your filters hide \d+ recipes? named like “runecloth bag”\. Show (them|it)$/, /q=runecloth/],
    ['tailoring-finder/', 'bomb', /^Nothing in Tailoring matches “bomb”\. Look in Engineering \(\d+\)$/, /p=engineering/]]) {
    const pg = await newPage({ viewport: { width: 1100, height: 800 } }), sel = p.startsWith('tail') ? '#q' : '#hqFlt .hq-find input', rows = p.startsWith('tail') ? '#rows tr' : '#hqList tbody tr'; await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForSelector(sel);
    try { await pg.waitForFunction(r => document.querySelector(r) || document.querySelector('.ws-none'), rows, { timeout: 15000 }); } catch (e) {} await pg.fill(sel, q);
    let t = '', u = '', n = 0; try { await pg.waitForSelector('.ws-none button', { timeout: 8000 }); t = (await pg.textContent('.ws-none')).trim(); await pg.click('.ws-none button'); await pg.waitForTimeout(500); u = await pg.evaluate(() => location.search); n = await pg.locator(rows).count(); } catch (e) {}
    want.test(t) && after.test(u) && n && !(await pg.locator('.ws-none').count()) ? ok('none', '/' + p, '"' + t + '", then ' + n + ' rows') : fail('none', '/' + p, JSON.stringify([t, u, n])); await pg.context().close();
  }

  // ---- focus: every kind of button, link and field shows a mark when the Tab key reaches it (23 Dec: "all: unset" took it off nine kinds) ----
  console.log('focus: the keyboard shows where it is, every page');
  const fcQ = list.concat(['quest/783', 'item/13468', 'recipe/2385']); let fcBad = 0, fcN = 0;
  await Promise.all([0, 1, 2].map(async () => { while (fcQ.length) { const p = fcQ.shift(), pg = await newPage({ viewport: { width: 1440, height: 900 } });
    try { await pg.goto(BASE + p, { waitUntil: 'load', timeout: 20000 }); } catch (e) { fcBad++; fail('focus', '/' + p, 'did not load'); await pg.context().close(); continue; }
    await pg.waitForTimeout(1200); await pg.keyboard.press('Tab');
    const r = await pg.evaluate(() => { document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation: none !important; }' }));
      const look = x => { const s = getComputedStyle(x); return [s.outlineStyle === 'none' || s.outlineWidth === '0px' ? '' : s.outlineWidth + s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor, s.textDecorationLine, s.color, s.display, s.opacity, s.transform].join('|'); };
      const cls = e => String(e.className.baseVal ?? e.className).split(' ')[0], seen = new Set(), bad = [];
      for (const e of document.querySelectorAll('a[href], button, summary, select, input, textarea, [tabindex="0"], [role=button]')) {
        if (e.disabled || e.tabIndex < 0 || !e.checkVisibility({ visibilityProperty: true }) || e.matches('.on, .cur')) continue;
        const u = e.parentElement, k = e.tagName + '.' + cls(e) + '<' + cls(u) + '<' + u.tagName; if (seen.has(k)) continue; seen.add(k);
        const near = [e, u, u.parentElement, u.parentElement && u.parentElement.parentElement, e.nextElementSibling, u.nextElementSibling, ...[...e.children].slice(0, 5)].filter(Boolean);
        e.focus({ focusVisible: true, preventScroll: true }); if (document.activeElement !== e) continue; const a = near.map(look); e.blur(); const z = near.map(look);
        if (a.every((v, i) => v === z[i])) bad.push(k + ' "' + (e.textContent || e.ariaLabel || e.placeholder || e.id || '').trim().slice(0, 24) + '"'); }
      return { n: seen.size, bad }; });
    fcN += r.n; if (r.bad.length) { fcBad++; fail('focus', '/' + p, 'no mark on: ' + r.bad.slice(0, 5).join(', ')); } await pg.context().close(); } }));
  if (!fcBad) ok('focus', 'all', fcN + ' kinds of buttons, links and fields: each shows where you are');

  // ---- taps: every page fits a 390 px phone, and every control is at least 40 px to tap (12 Dec, board's phone check) ----
  // Inline text links (and buttons drawn as one) are exempt, as are hidden file inputs. A link may reach 40 px with an
  // invisible tap area above and below it. The Level route's step ticks keep their short rows; there the whole row is the tap.
  console.log('taps: 390 px phone and 820 px tablet, 40 px taps');
  let tapBad = 0;
  const tapQ = [390, 820].flatMap(w => list.concat(['quest/166', 'item/19971', 'recipe/2385']).map(p => [p, w]));   // (820: a tablet held upright, 23 Dec)
  await Promise.all([0, 1, 2].map(async () => { while (tapQ.length) { const [p, w] = tapQ.shift();
    const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true }), pg = await ctx.newPage();
    try { await pg.goto(BASE + p, { waitUntil: 'load', timeout: 20000 }); } catch (e) { fail('taps', '/' + p, 'did not load'); await ctx.close(); continue; }
    await pg.waitForTimeout(1200);
    const r = await pg.evaluate(() => {
      const wide = document.documentElement.scrollWidth > innerWidth + 1, small = {};
      for (const e of document.querySelectorAll('button, input:not([type=hidden]), select, [role=button], summary, a')) {
        const b = e.getBoundingClientRect(), cs = getComputedStyle(e);
        if (!b.width || !b.height || b.height >= 39.5 || cs.visibility === 'hidden' || e.closest('[hidden]')) continue;
        if (cs.display === 'inline' && (e.tagName === 'BUTTON' || (e.tagName === 'A' && !e.querySelector('img')))) continue;   // text link in a sentence
        if ((b.width <= 2 && b.height <= 2) || (cs.opacity === '0' && cs.pointerEvents === 'none')) continue;   // hidden file input, tab radio
        if (e.type === 'checkbox' && e.matches('li > input[data-r]')) {   // route step ticks: short rows, the whole row is the tap
          e.scrollIntoView({ block: 'center' }); const l = e.closest('li').getBoundingClientRect(), t = document.elementFromPoint(l.right - 6, l.top + l.height / 2);
          if (t === e) continue;
        }
        if ((e.type === 'checkbox' || e.type === 'radio') && e.closest('label') && e.closest('label').getBoundingClientRect().height >= 39.5) continue;
        e.scrollIntoView({ block: 'center' });
        const c = e.getBoundingClientRect(), d = (40 - c.height) / 2 - .5, x = c.left + c.width / 2, hit = y => { const t = document.elementFromPoint(x, y); return t && (t === e || e.contains(t)); };
        if (hit(c.top - d) && hit(c.bottom + d)) continue;   // taller invisible tap area
        const k = (e.closest('[id]') ? '#' + e.closest('[id]').id + ' ' : '') + e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : '');
        small[k] = Math.min(small[k] || 99, Math.round(c.height));
      }
      return { wide, small: Object.entries(small).slice(0, 5).map(([k, v]) => k + '=' + v) };
    });
    if (r.wide) { tapBad++; fail('taps', '/' + p, 'wider than a ' + w + ' px screen'); }
    if (r.small.length) { tapBad++; fail('taps', '/' + p + ' @' + w, 'taps under 40 px: ' + r.small.join(', ')); }
    await ctx.close();
  } }));
  if (!tapBad) ok('taps', 'every page', 'fits a 390 px phone and an 820 px tablet with 40 px taps');

  // ---- sweep26: the designer's look round of 26 Dec: Home's numbers are the pages' own, long lists start short, one row for each best enchant,
  //      whole words instead of Mats, Req and mobs, sources behind one word, no text under 11 px, square map marks ----
  console.log('sweep26: the look round of 26 December');
  {
    const pg = await newPage(), J = async p => (await (await fetch(BASE + p)).json()), at = async (p, w) => { await pg.setViewportSize({ width: w, height: 900 }); await pg.goto(BASE + p, { waitUntil: 'load' }); };
    await at('', 1440);
    const D = { quest: Object.keys((await J('quest/data/index.json')).q).length,    /* (its page counts what is on the auction house now too, so a round number) */ item: Object.values((await J('item/data/index.json')).i).filter(v => v[8] & 383 && !v[12]).length, rares: Object.keys((await J('rares/data/rares.json')).r).length, recipe: Object.keys((await J('recipe/data/index.json')).r).length };
    const h = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ws-tc')].map(a => [a.getAttribute('href').replace(/\//g, ''), a.innerText.replace(/\s+/g, ' ')])));
    const off = Object.entries(D).filter(([k, n]) => !(h[k] || '').includes(' ' + (k === 'item' ? Math.round(n / 1000) * 1000 : n).toLocaleString('en-US') + ' ')).map(([k, n]) => k + ' ' + n + ': ' + h[k]);
    !off.length && /Counted every day/.test(h.census) && /What players wear/.test(h.enchants) ? ok('sweep26', '/', 'the numbers on the tiles are the pages\' own') : fail('sweep26', '/', JSON.stringify([off, h.census, h.enchants]));
    for (const w of [390, 1440]) {
      await at('tailoring-finder/', w); await settled(pg); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rows tr.rec').length >= 30), 15000);
      const c = await pg.evaluate(async () => { const n = () => document.querySelectorAll('#rows tr.rec').length, B = document.getElementById('moreRows'), q = document.getElementById('q'), type = v => { q.value = v; q.dispatchEvent(new Event('input', { bubbles: true })); }, r = { a: n(), t: B.textContent, h: document.documentElement.scrollHeight, m: document.querySelectorAll('#matTbl tbody tr').length };
        const names = () => [...document.querySelectorAll('#rows .rname [data-item]')].map(e => e.textContent), last = () => { let k = 0; while (!B.hidden && k++ < 60) B.click(); return names(); };
        B.click(); r.b = n(); document.querySelector('#rows [data-star]').click(); r.star = n(); document.querySelector('#rows [data-star]').click(); const L = last(); r.all = L.length; r.twice = L.length - new Set([...document.querySelectorAll('#rows tr.rec')].map(e => e.dataset.id)).size;
        type(L[L.length - 1]); r.hit = names().includes(L[L.length - 1]); r.hid = B.hidden || n() === 30; type(''); r.back = n(); return r; });
      c.a === 30 && c.b === 60 && c.star === 60 && c.all > 60 && !c.twice && c.hit && c.hid && c.back === 30 && c.m <= 30 && /^Show 30 more$/.test(c.t) && c.h < (w < 500 ? 20000 : 9000) ? ok('sweep26', '/tailoring-finder/ @' + w, '30 of ' + c.all + ' recipes first, a search looks through all') : fail('sweep26', '/tailoring-finder/ @' + w, JSON.stringify(c));
      await at('updates/', w); const u = await pg.evaluate(() => { const v = s => [...document.querySelectorAll(s)].filter(e => e.offsetHeight).length, o = { n: v('.ws-ut-new > .ws-up'), m: v('.ws-ut-new > .ws-umon'), h: document.documentElement.scrollHeight, all: document.querySelectorAll('.ws-ut-new .ws-up').length }; document.getElementById('ws-ut-fix').click(); o.f = v('.ws-ut-fix > section'); o.fm = v('.ws-ut-fix > .ws-umon'); o.fh = document.documentElement.scrollHeight;
        o.cnt = [...document.querySelectorAll('.ws-umon')].every(d => +d.querySelector('summary span').textContent === d.querySelectorAll('.ws-up, li').length); return o; });
      u.n === 10 && u.m >= 1 && u.all > 60 && u.f >= 1 && u.fm >= 1 && u.cnt && u.h < 5000 && u.fh < 8000 ? ok('sweep26', '/updates/ @' + w, 'the newest 10, ' + u.m + ' months folded') : fail('sweep26', '/updates/ @' + w, JSON.stringify(u));
      await at('enchants/', w); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#bisOut li').length > 3 && !!WORN), 15000);
      const e = await pg.evaluate(() => { const bad = []; let n = 0; for (const c of D.classes) for (const s of c.specs) for (const L of [20, 40, 60]) { $('#bisClass').value = c.key; $('#bisClass').onchange(); $('#bisSpec').value = s.id; $('#bisLvl').value = L; renderBis();
          const B = document.getElementById('bisOut'), k = B.children.length, cols = getComputedStyle(B).gridTemplateColumns.split(' ').length; if (cols > 2 && k % cols === 1) bad.push(c.key + s.id + L + ' one card alone, ' + k + ' in ' + cols); if (k === 8 && innerWidth > 1300 && cols !== 4) bad.push('8 cards in ' + cols);
          for (const l of B.querySelectorAll('li')) { n++; const i = l.querySelector('i').getBoundingClientRect(), d = l.parentNode.getBoundingClientRect(); if (!/skill\s\d+/.test(l.textContent) || !/ of 100$/.test(l.textContent) || Math.abs(i.right - d.right) > 1) bad.push(c.key + s.id + L + ' ' + l.textContent); }
          if (/Worn by/.test(B.textContent)) bad.push('Worn by'); }
        const p = document.querySelector('#pop .tr i'), g = document.querySelector('.meter .tr i'); return { n, bad: bad.slice(0, 5), mats: /\bMats\b/.test(document.querySelector('main, .wrap, body').innerText.replace(/Mat timing/g, '').replace(/Sell spare mats/gi, '')), bar: [p, g].map(x => x && getComputedStyle(x).backgroundColor).join(' and ') }; });
      e.n > 200 && !e.bad.length && !e.mats && (([a, b]) => a === b)(e.bar.split(' and ')) ? ok('sweep26', '/enchants/ @' + w, e.n + ' picks, a row each, the count at the right edge') : fail('sweep26', '/enchants/ @' + w, JSON.stringify(e));
      const small = []; for (const p of ['profession-leveling/', 'census/']) { await at(p, w); if (p[0] === 'p') await settled(pg); else await until(pg, () => pg.evaluate(() => !!document.querySelector('.wh-grid td')), 15000);
        small.push(...await pg.evaluate(() => { const o = new Set(), t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (t.nextNode()) { const e = t.currentNode.parentElement; if (!t.currentNode.data.trim() || !e.offsetParent || e.closest('svg, script, style')) continue; const f = parseFloat(getComputedStyle(e).fontSize); if (f > 0 && f < 11) o.add(location.pathname + ' ' + (e.className || e.tagName) + ' ' + f); } return [...o]; })); }
      small.length ? fail('sweep26', 'text @' + w, small.slice(0, 8).join('; ')) : ok('sweep26', 'text @' + w, 'nothing under 11 px on Profession leveling and Who plays');
    }
    await at('warlock-guide/', 1440); const g = await pg.evaluate(() => ({ mob: (document.body.textContent.match(/\bmobs?\b/g) || []).length, d: document.querySelector('footer details summary').textContent, open: document.querySelector('footer details').open, txt: [...document.querySelectorAll('footer > :not(details)')].length }));
    !g.mob && g.d === 'Sources' && !g.open && !g.txt ? ok('sweep26', '/warlock-guide/', 'monsters, and the sources behind one word') : fail('sweep26', '/warlock-guide/', JSON.stringify(g));
    await at('gear-upgrades/', 1440); await until(pg, () => pg.evaluate(() => !!document.querySelector('.ring-empty')), 15000); const no = await pg.evaluate(() => (document.body.innerText.match(/No gear loaded/g) || []).length);
    no === 1 ? ok('sweep26', '/gear-upgrades/', '"No gear loaded" once') : fail('sweep26', '/gear-upgrades/', '"No gear loaded" ' + no + ' times');
    await at('rares/', 1440); await until(pg, () => pg.evaluate(() => !!document.querySelector('.rr-cl rect')), 15000); const rr = await pg.evaluate(() => { const r = document.querySelector('.rr-cl rect'); return [+r.getAttribute('rx'), +r.getAttribute('height')]; });
    rr[0] < rr[1] * .2 ? ok('sweep26', '/rares/', 'square marks for rares close together') : fail('sweep26', '/rares/', rr.join(' of '));
    for (const w of [830, 960, 1100, 1240, 1300]) { await at('tailoring-finder/', w); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#picks .pick').length === 3), 20000);   // the live check, 26 Dec: "about 1 sold every 2 days" broke in one card of three
      const p = await pg.evaluate(() => { const P = [...document.querySelectorAll('#picks .pick')]; P[0].querySelector('.cs > span').textContent = 'about 1 sold every 2 days'; dispatchEvent(new Event('resize')); return P.map(e => Math.round(e.offsetHeight)); });
      Math.max(...p) - Math.min(...p) <= 2 ? ok('sweep26', '/tailoring-finder/ @' + w, 'the best three have one height') : fail('sweep26', '/tailoring-finder/ @' + w, 'the best three: ' + p.join('/') + ' px high'); }
    await pg.context().close();
  }

  // ---- mostwear: Best gear by level, "Most worn" (Jun, 26 Dec): only at level 60, the last column; every number is of the players the head names, never an item the
  //      chosen side can't have, the pick itself is "the same"; nothing cut, nothing sideways; a line under the item on a phone; an empty answer keeps the page's own count ----
  console.log('mostwear: what others at level 60 wear beside the best gear');
  {
    const own = await (await fetch(BASE + 'item/data/wear.json')).json(), seen = [];
    const go = async (q, w, body) => { const pg = await newPage(); await pg.setViewportSize({ width: w, height: 900 }); await pg.route('**/api/worn/wear', r => r.fulfill({ status: 200, contentType: 'application/json', body: body || '' }));
      await pg.goto(BASE + 'item/?v=best&' + q, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('.hd-bt tbody tr').length > 10 && !document.querySelector('.hq-loading') && (!/lv=60/.test(location.search) || !!document.querySelector('.mw-n'))), 20000); return pg; };
    const read = pg => pg.evaluate(() => ({ n: (document.querySelector('.mw-n') || {}).textContent, head: (document.querySelector('th.mw') || {}).textContent, over: document.documentElement.scrollWidth - innerWidth,
      rows: [...document.querySelectorAll('.hd-bt tbody tr')].map(r => { const c = r.querySelector('td.mw'), a = c && c.querySelector('a'), id = e => e ? +e.getAttribute('href').match(/item\/(\d+)/)[1] : 0; return { slot: r.querySelector('.sl').textContent, mine: id(r.querySelector('td.nm .hd-la')), id: id(a), no: c && c.classList.contains('mw-no') ? c.textContent : '', same: !!(c && c.querySelector('.mw-s')), k: c && c.querySelector('b') ? parseInt(c.querySelector('b').textContent) : 0, of: c && c.querySelector('b i') ? +c.querySelector('b i').textContent.match(/^of (\d+)$/)[1] : 0, tip: c && c.querySelector('b') ? c.querySelector('b').title : '', line: c && c.querySelector('.mw-p') ? c.querySelector('.mw-p').textContent : '' }; }),
      cut: [...document.querySelectorAll('.hd-bt .mw a span, .hd-bt .src .hd-ql, .hd-bt .nm .hd-la span')].filter(e => e.offsetWidth && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'hidden' || e.getBoundingClientRect().right > e.closest('td').getBoundingClientRect().right + 1)).map(e => e.textContent) }));
    { const pg = await go('cl=WARLOCK&sp=affliction&lv=60&fa=H', 1440), bad = []; let n = 0, cells = 0, one = 0;
      const S = await pg.evaluate(() => [...document.querySelectorAll('#hqFlt [data-cl]')].map(b => b.dataset.cl));
      for (const cl of S) { await pg.click('#hqFlt [data-cl="' + cl + '"]'); for (const sp of await pg.evaluate(() => [...document.querySelectorAll('#hqFlt [data-sp]')].map(b => b.dataset.sp))) for (const fa of ['H', 'A']) {
        await pg.evaluate(([sp, fa]) => { document.querySelector('#hqFlt [data-sp="' + sp + '"]').click(); const f = document.querySelector('#hqFlt [data-fa="' + fa + '"]'); if (f) f.click(); }, [sp, fa]); const r = await read(pg), at = cl + ' ' + sp + ' ' + fa, of = +(/^Most worn by (\d+) /.exec(r.n) || [])[1], T = own.c[cl].find(t => t[1][0] + t[1][1] === of && (t[0] === '' ? !own.c[cl].some(x => x[0] && x[0].split(' ')[0].toLowerCase() === sp) : r.n.includes(t[0]))); n++;
        if (!T || !/ at level 60, counted [A-Z][a-z]+ \d+$/.test(r.n) || r.head !== 'Most wornof ' + of) { bad.push(at + ' ' + r.n + ' ' + r.head); continue; }
        if (r.cut.length || r.over > 0) bad.push(at + ' cut: ' + r.cut[0] + ' over ' + r.over);
        for (const x of r.rows) { cells++; if (x.no) { if (!/^(none: two-handed weapon|no clear favorite)$/.test(x.no)) bad.push(at + x.no); continue; } const id = x.same ? x.mine : x.id, e = Object.values(T[2]).flat().find(v => v[0] === id && v[1] + v[2] === x.k); if (!e || !(e[fa === 'H' ? 1 : 2] > 0) || x.k < 3 || !x.same && x.id === x.mine) bad.push(at + ' ' + JSON.stringify(x));
          else { const me = T[1][fa === 'H' ? 0 : 1], w = fa === 'H' ? 'Horde' : 'Alliance'; if (e[3]) one++; if (e[3] ? e[3] !== fa || x.k > me || me !== of && (x.of !== me || x.tip !== x.k + ' of ' + me + ' ' + w + ' wear it. Only the ' + w + ' can have it.') : x.of) bad.push(at + ' side ' + JSON.stringify(x)); } }
        const tr = r.rows.filter(x => /Trinket/.test(x.slot) && !x.no && !x.same).map(x => x.k / (x.of || of)); if (tr.length === 2 && tr[0] < tr[1]) bad.push(at + ' trinkets: the smaller share first');
        const R = r.rows.filter(x => /Finger|Trinket/.test(x.slot) && !x.no).map(x => x.same ? x.mine : x.id); if (new Set(R).size !== R.length) bad.push(at + ' the same ring twice'); } }
      n >= 40 && cells > 600 && one > 20 && !bad.length ? ok('mostwear', '/item/?v=best', n + ' mixes of class, spec and side, ' + cells + ' cells, ' + one + ' items only one side can have, of the players of that side') : fail('mostwear', '/item/?v=best', n + ' ' + cells + ' ' + bad.length + ': ' + bad.slice(0, 4).join(' | '));
      await pg.context().close(); }
    { const pg = await go('cl=SHAMAN&sp=elemental&lv=60&fa=H', 1440); await pg.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await pg.waitForTimeout(400);   // in the light look too a colour is one colour in both columns
      const c = await pg.evaluate(() => { const m = {}; for (const a of document.querySelectorAll('.hd-bt td.nm .hd-la, .hd-bt td.mw a')) { const q = a.className.match(/q\dt/)[0]; (m[q] = m[q] || new Set()).add(getComputedStyle(a.querySelector('span')).color); } return Object.entries(m).map(([k, v]) => k + ' ' + [...v].join(' and ')); });
      c.length && !c.some(x => / and /.test(x)) ? ok('mostwear', '/item/?v=best (light)', c.length + ' quality colors, the same in both columns') : fail('mostwear', '/item/?v=best (light)', c.join('; ')); await pg.context().close(); }
    { const pg = await go('cl=WARLOCK&sp=affliction&lv=55&fa=H', 1440), r = await read(pg); r.rows.length > 10 && !r.n && !r.head ? ok('mostwear', '/item/?v=best level 55', 'no column below 60') : fail('mostwear', '/item/?v=best level 55', String(r.n)); await pg.context().close(); }
    { const c = JSON.parse(JSON.stringify(own)); c.at = '2026-12-31'; for (const t of c.c.WARLOCK) t[1] = [40, 37]; const pg = await go('cl=WARLOCK&sp=affliction&lv=60&fa=H', 390, JSON.stringify(c)), r = await read(pg), v = r.rows.filter(x => !x.no);
      const h = await pg.evaluate(() => [...document.querySelectorAll('.mw-c')].filter(e => e.offsetHeight).map(e => Math.round(e.getBoundingClientRect().height)));
      /^Most worn by 77 Affliction Warlocks at level 60, counted Dec 31$/.test(r.n) && r.over <= 0 && !r.cut.length && v.length > 8 && v.every(x => x.line === x.k + ' of ' + (x.of ? '40 Horde' : 77) + ' wear' + (x.same ? ' it too' : '')) && h.length === v.length && Math.max(...h) - Math.min(...h) <= 1 ? ok('mostwear', '/item/?v=best (phone)', 'the site\'s newest count, a line under each item, ' + h[0] + ' px') : fail('mostwear', '/item/?v=best (phone)', JSON.stringify([r.n, r.over, r.cut, h, v.slice(0, 2)])); await pg.context().close(); }
  }

  // ---- tmost: Talent planner, "What other Warlocks play" (26 Dec): every build a button opens spends exactly its points and is then "exactly this build"
  //      or "what most take", never with arrows; arrows only with all points spent; the shares make 100; an empty or broken answer keeps the page's own count ----
  console.log('tmost: what other players of your class play');
  {
    const pg = await newPage(); await pg.setViewportSize({ width: 1440, height: 900 });
    await pg.route('**/api/worn/most', r => r.fulfill({ status: 200, contentType: 'application/json', body: '' }));
    await pg.goto(BASE + 'talent-planner/#warlock-0-60-0', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!document.querySelector('#most .mp-c')), 8000);
    const all = await pg.evaluate(async () => { const bad = [], tick = () => new Promise(r => setTimeout(r, 0)), Q = s => document.querySelector(s), line = () => Q('.mp-d').textContent; let n = 0, exact = 0;
      for (const c of DATA.classes) for (const l of [10, 14, 24, 35, 47, 60]) {
        location.hash = '#' + c.id.toLowerCase() + '-0-' + l + '-0'; await tick(); await tick(); const at = c.name + ' ' + l + ' ';
        if (document.getElementById('most').hidden) { bad.push(at + 'nothing shown'); continue; }
        const pc = [...document.querySelectorAll('.mp-c b')].reduce((a, b) => a + parseInt(b.textContent), 0); if (pc !== 100) bad.push(at + pc + '%'); if (line()) bad.push(at + 'a line without points');
        for (let i = 0; i < 3; i++) { const b = Q('.mp-c[data-i="' + i + '"]'); if (b.disabled) { if (!/too few/.test(b.textContent)) bad.push(at + i + ' off'); continue; }
          const say = b.querySelector('u').textContent; b.click(); await tick(); await tick(); n++; const p = wsTal(), got = [...document.querySelectorAll('.tree h3 > span')].map(x => +x.textContent), s = got.reduce((a, x) => a + x, 0);
          if (got.join('/') !== say || s !== p.total || got[i] !== Math.max(...got)) bad.push(at + say + ' opened ' + got.join('/') + ' of ' + p.total);
          if (!/play exactly this build\.$|take, talent by talent\.$/.test(line()) || Q('.grid .mpk') || !Q('.mp-c[data-i="' + i + '"].on')) bad.push(at + say + ': ' + line()); exact += /exactly/.test(line()); } }
      return { bad, n, exact }; });
    !all.bad.length && all.n > 100 && all.exact > 5 ? ok('tmost', '/talent-planner/', all.n + ' builds of 9 classes at 6 levels open whole, ' + all.exact + ' of them played exactly like that; shares make 100') : fail('tmost', '/talent-planner/', JSON.stringify(all).slice(0, 600));
    // the build of 24 Dec's count, then one point moved: arrows both ways, the same numbers in the line, gone again while a point is missing
    const one = await pg.evaluate(async () => { const tick = () => new Promise(r => setTimeout(r, 0)), o = {}, L = () => document.querySelector('.mp-d').textContent, marks = k => document.querySelectorAll('.grid .mpk.' + k).length;
      location.hash = '#warlock-0-60-0'; await tick(); await tick(); document.querySelector('.mp-c[data-i="0"]').click(); await tick(); await tick(); const c = wsTal().c, R = wsTal().R;
      const full = c.tabs[2].nodes.find(n => R[n.id] === n.max && n.r === 1), other = c.tabs[2].nodes.find(n => !R[n.id] && n.r === 1), el = n => document.querySelector('.t[data-n="' + n.id + '"]');
      for (let i = 0; i < full.max; i++) el(full).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await tick(); o.missing = [L(), marks('u') + marks('d')];
      for (let i = 0; i < other.max; i++) el(other).click(); const more = c.tabs[1].nodes.find(n => R[n.id] && R[n.id] < n.max) || c.tabs[2].nodes.find(n => n !== full && n !== other && n.r === 1);
      while (wsTal().total > [...document.querySelectorAll('.tree h3 > span')].reduce((a, x) => a + +x.textContent, 0)) { const before = JSON.stringify(wsTal().R); el(more).click(); if (JSON.stringify(wsTal().R) === before) break; }
      await tick(); o.line = L(); o.u = marks('u'); o.d = marks('d'); o.name = el(full).nextElementSibling.className; return o; });
    const say = /they take/.exec(one.line) && [...one.line.matchAll(/(\d+) (talents? they take|you take)/g)].map(m => +m[1]);
    one.missing[0] === '' && one.missing[1] === 0 && /^Compared with /.test(one.line) && one.u >= 1 && one.d >= 1 && say && say.join() === [one.u, one.d].join() && one.name === 'mpk u' ? ok('tmost', '/talent-planner/', 'one talent swapped: ' + one.line) : fail('tmost', '/talent-planner/ (arrows)', JSON.stringify(one));
    await pg.hover('#trees .tree:nth-child(1) .t.max'); await pg.waitForTimeout(150); const tp = await pg.evaluate(() => (document.querySelector('#tip .mp-t') || {}).textContent || '');
    /^(\d+ of \d+|\d+% of) Affliction Warlocks take it/.test(tp) ? ok('tmost', '/talent-planner/', 'the tooltip: ' + tp) : fail('tmost', '/talent-planner/ (tooltip)', tp);
    const ed = await pg.evaluate(() => { const l = s => [...document.querySelectorAll(s)].map(e => Math.round(e.getBoundingClientRect().left)); return { c: l('.mp-c'), t: l('#trees > .tree') }; });
    ed.c.length === 3 && ed.c.every((x, i) => Math.abs(x - ed.t[i]) <= 1) ? ok('tmost', '/talent-planner/', 'the three shares stand on the trees\' edges') : fail('tmost', '/talent-planner/ (edges)', JSON.stringify(ed));
    const thin = [];   // board, 26 Dec: "Open 4/15/32" broke onto a second line at 1001, so its bar stood lower: every class and level, one line each, the bars level
    for (const w of [861, 899, 900, 961, 1001, 1040, 1060, 1100, 1160, 1280]) { await pg.setViewportSize({ width: w, height: 900 }); thin.push(...await pg.evaluate(async w => { const bad = [], x = (e, t) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
      for (const c of DATA.classes) for (const l of [14, 35, 60]) { location.hash = '#' + c.id.toLowerCase() + '-0-' + l + '-0'; for (let i = 0; i < 2; i++) await new Promise(r => setTimeout(r, 0));
        const L = [...document.querySelectorAll('.mp-c')].map(e => ({ e, n: x(e.querySelector('.mp-n')), o: x(e.querySelector('.mp-o')), b: Math.round(e.querySelector('.mp-b').getBoundingClientRect().top), say: e.textContent }));
        for (const k of L) if (k.n.height > 22 || k.o.height > 22 || k.o.right > k.e.getBoundingClientRect().right - 11 || k.o.top < k.n.bottom - 4 && k.o.left < k.n.right + 7 || k.b !== L[0].b) bad.push(w + ' ' + c.name + ' ' + l + ' ' + k.say); }
      return bad; }, w)); }
    !thin.length ? ok('tmost', '/talent-planner/', 'name and points on one line each, the bars level, 10 widths from 861 to 1280') : fail('tmost', '/talent-planner/ (narrow)', thin.length + ': ' + thin.slice(0, 4).join(' | '));
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(200);
    const ph = await pg.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1, low: [...document.querySelectorAll('.mp-c')].filter(e => e.offsetHeight < 43.5).length }));
    !ph.wide && !ph.low ? ok('tmost', '/talent-planner/ (phone)', 'under each other, 44 px taps') : fail('tmost', '/talent-planner/ (phone)', JSON.stringify(ph));
    pg.errs.length && fail('tmost', '/talent-planner/', pg.errs.join(' | ')); await pg.context().close();
  }

  // ---- tlook: Talent planner polish (12 Dec, wowf.io look check): class icons on the class chips, tree titles in the heading font, 40px taps on a phone ----
  console.log('tlook: talent planner look');
  {
    const pg = await newPage(); await pg.setViewportSize({ width: 1440, height: 900 });
    await pg.goto(BASE + 'talent-planner/', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => document.querySelectorAll('#trees .tree h3').length === 3), 10000);
    const s = await pg.evaluate(() => { const ch = [...document.querySelectorAll('#classes .chip')], h3 = document.querySelector('#trees .tree h3'), sp = h3.querySelector('span');
      return { chips: ch.length, icons: ch.filter(c => /classicon_/.test(getComputedStyle(c, '::before').backgroundImage)).length, font: getComputedStyle(h3).fontFamily,
        pts: getComputedStyle(sp).fontFamily, wrap: document.querySelector('#classes').getBoundingClientRect().height }; });
    s.chips === 9 && s.icons === 9 && /Marcellus/.test(s.font) && !/Marcellus/.test(s.pts) && s.wrap < 60 ? ok('tlook', '/talent-planner/', '9 class chips with their icons on one row, tree titles in the heading font, points in plain digits')
      : fail('tlook', '/talent-planner/', JSON.stringify(s));
    // board's extras: spec icon + tree reset on each title, arrowheads (gold when lit), level bar, saved builds, click hint in the tooltip
    const H = '#warlock-255222.23552332312-60-0-ohhiiijjjjjkkkkkllmmmnnnoopppqrr001111122222334455';
    await pg.evaluate(h => { location.hash = h; }, H);
    await until(pg, async () => pg.evaluate(() => /^18\/31\/0$/.test([...document.querySelectorAll('#trees .tree h3 > span')].map(x => x.textContent).join('/'))), 5000);
    const x = await pg.evaluate(() => { const ps = [...document.querySelectorAll('#trees svg.arrows > path')], segs = [...document.querySelectorAll('.tl-lvt i')];
      return { si: [...document.querySelectorAll('#trees .tree h3 .tl-si')].map(i => i.src.split('/').pop()).join(' '), rs: document.querySelectorAll('#trees .tree h3 .tl-rs').length,
        rsOff: [...document.querySelectorAll('.tl-rs')].map(b => b.disabled).join(), heads: ps.length && ps.every(p => /^url\(#tlA\d(on)?\)$/.test(p.getAttribute('marker-end')) && /on\)$/.test(p.getAttribute('marker-end')) === p.classList.contains('on')),
        lit: ps.some(p => p.classList.contains('on')), bar: document.querySelector('.tl-lvh') && document.querySelector('.tl-lvh').textContent, segs: segs.map(i => parseFloat(i.style.width).toFixed(1)).join(),
        left: getComputedStyle(document.getElementById('left')).display }; });
    x.si === 'spell_shadow_deathcoil.jpg spell_shadow_metamorphosis.jpg spell_shadow_rainoffire.jpg' && x.rs === 3 && x.rsOff === 'false,false,true' && x.heads && x.lit
      && /Needs level 58/.test(x.bar) && /2 of 51 points left at level 60/.test(x.bar) && x.segs === '35.3,60.8' && x.left === 'none'
      ? ok('tlook', '/talent-planner/', 'spec icons and resets on the tree titles, arrowheads gold when lit, level bar "Needs level 58 · 2 of 51 points left"')
      : fail('tlook', '/talent-planner/ (extras)', JSON.stringify(x));
    const tipHint = async sel => { await pg.hover(sel); await pg.waitForTimeout(150); return pg.evaluate(() => (document.querySelector('#tip .tl-hint') || {}).textContent || ''); };
    const hint = [await tipHint('#trees .tree:nth-child(2) .t.max'), await tipHint('#trees .tree:nth-child(3) .t.can')];   // a full talent, then an empty one
    hint[0] === 'Right-click: take one back' && hint[1] === 'Click: add a point' ? ok('tlook', '/talent-planner/', 'the tooltip says what a click does, for the talent under the mouse')
      : fail('tlook', '/talent-planner/ (tooltip hint)', JSON.stringify(hint));
    if (await pg.$('#chg')) {   // with Classic changes on, the counts sit on their own line and every tree name stays whole
      await pg.click('#chg'); await until(pg, async () => pg.evaluate(() => [...document.querySelectorAll('.tc-h')].some(e => e.offsetWidth)), 6000);
      const cut = await pg.evaluate(() => [...document.querySelectorAll('#trees .tl-nm')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
      !cut.length ? ok('tlook', '/talent-planner/', 'Classic changes on: tree names whole, counts on their own line') : fail('tlook', '/talent-planner/ (Classic changes)', 'names cut: ' + cut.join(', '));
      await pg.click('#chg');
    }
    await pg.fill('.tl-svf input', 'Demo 18/31'); await pg.click('.tl-svf button'); await pg.waitForTimeout(100);
    await pg.click('#trees .tree:nth-child(1) .tl-rs');
    await until(pg, async () => pg.evaluate(() => /^0\/31\/0$/.test([...document.querySelectorAll('#trees .tree h3 > span')].map(x => x.textContent).join('/'))), 5000);
    const r = await pg.evaluate(() => ({ h: location.hash, order: [...document.querySelectorAll('#order .tb')].map(t => t.textContent).filter(Boolean).join() }));
    await pg.click('.tl-sbo'); await until(pg, async () => pg.evaluate(() => !!document.querySelector('.tl-sb.on') && /^18\//.test(document.querySelector('#trees .tree h3 > span').textContent)), 5000);
    const back = await pg.evaluate(() => ({ h: location.hash, pts: [...document.querySelectorAll('#trees .tree h3 > span')].map(x => x.textContent).join('/'),
      on: (document.querySelector('.tl-sb.on') || {}).textContent, kept: JSON.parse(localStorage.getItem('wf-talent-builds') || '[]').length }));
    /^#warlock-\.23552332312-60-0-o[h-r]+$/.test(r.h) && r.order === 'Demonology' && back.h === H && back.pts === '18/31/0' && /Demo 18\/31/.test(back.on) && back.kept === 1
      ? ok('tlook', '/talent-planner/', 'one tree resets on its own (points and build order), a saved build opens again')
      : fail('tlook', '/talent-planner/ (reset/saved)', JSON.stringify({ r, back }));
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(300);
    const p = await pg.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1,
      small: [...document.querySelectorAll('#classes .chip, #topSec .btn:not([hidden]), #topSec select, .tl-svf input, .tl-sb button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 39.5; }).map(e => e.id || e.textContent).slice(0, 4) }));
    !p.wide && !p.small.length ? ok('tlook', '/talent-planner/ (phone)', 'fits a 390px phone, chips and buttons 40px') : fail('tlook', '/talent-planner/ (phone)', JSON.stringify(p));
    await pg.close();
  }

  // ---- tchanges: the Talent planner's Classic changes (12 Dec board sweep, Wowhead Forever's talent-changes tool; scripts/talent_changes.py) ----
  console.log('tchanges: Classic changes on the Talent planner');
  {
    const p = 'talent-planner/', pg = await newPage(), T = 'tchanges';
    // the trees are the newest game update's (23 Dec: they were a month old, 47 talents had changed; put right with scripts/talent_update.py), and a
    // link from before a talent went still opens the right build: its place stays empty (Hunter: Improved Serpent Sting)
    { await pg.goto(BASE + p + '#hunter-.355350000005-40-0', { waitUntil: 'load' }); await until(pg, async () => pg.evaluate(() => !!window.wsTalSlots && document.querySelectorAll('#trees .t').length > 40), 8000);
      const v = await pg.evaluate(async () => { const by = {}, bad = []; DATA.classes.forEach(c => c.tabs.forEach(t => t.nodes.forEach(n => { by[c.id + n.n] = n; if (n.d.length !== n.max || n.d.some(x => !x || /by -\d|\$|\bup to 0\b|\b0% chance/.test(x))) bad.push(n.n); })));
        const ids = Object.values(await (await fetch('/data/talent-spells.json')).json()), mm = window.wsTalSlots(DATA.classes.find(c => c.id === 'HUNTER').tabs[1]);
        return { bad, lost: Object.values(by).filter(n => !ids.includes(n.n)).map(n => n.n), iron: by['WARRIORIron Will'].max, star: by['DRUIDImproved Starfire'].max, dream: !!by.DRUIDDreamstate, at: mm.length === 17 && mm[11] === null && mm[12].n === 'Rapid Recuperation', left: document.getElementById('left').textContent, says: document.getElementById('msg').textContent, hash: location.hash }; });
      !v.bad.length && !v.lost.length && v.iron === 3 && v.star === 2 && v.dream && v.at && v.says === 'A game update took back these points: Improved Serpent Sting 5.' && /^#hunter-\.35535-40-0/.test(v.hash)
        ? ok(T, '/' + p, 'the newest trees: Iron Will 3 ranks, Improved Starfire 2, Dreamstate; an old link says what it lost: ' + v.says + ' ' + v.left) : fail(T, '/' + p, 'trees: ' + JSON.stringify(v).slice(0, 400)); }
    await pg.goto(BASE + p + '#warlock-0-60-0', { waitUntil: 'load' }); await pg.waitForTimeout(800);
    // the data: every class, every entry a planner talent, counts add up, a "changed" talent shows what changed, no unread game tokens
    const dc = await pg.evaluate(async () => {
      const J = await (await fetch('/data/talent-changes.json')).json(), bad = [];
      DATA.classes.forEach(c => {
        const names = new Set(c.tabs.flatMap(t => t.nodes.map(n => n.n))), rows = J.c[c.id] || {}, n = J.n[c.id] || [];
        if (!J.c[c.id] || !J.g[c.id]) bad.push(c.id + ' missing');
        Object.keys(rows).forEach(k => { if (!names.has(k)) bad.push(c.id + ' ' + k + ' not a planner talent'); });
        const ch = Object.values(rows).filter(r => r[0] === 'c').length, nw = Object.values(rows).filter(r => r[0] === 'n').length;
        if (n[1] !== ch || n[2] !== nw || n[0] + n[1] + n[2] !== names.size || n[3] !== J.g[c.id].length) bad.push(c.id + ' counts ' + JSON.stringify(n));
        Object.entries(rows).forEach(([k, r]) => {
          if (r[0] === 'c' && r[2] === c.tabs.flatMap(t => t.nodes).find(x => x.n === k).max && !r[4].some(q => /\u0001/.test(q[0] + q[1]))) bad.push(c.id + ' ' + k + ' changed but nothing marked');
          (r[4] || []).forEach(q => { if (/\$|\{|\}|%%/.test(q[0])) bad.push(c.id + ' ' + k + ' token: ' + q[0].slice(0, 60)); });
        });
        J.g[c.id].forEach(g => { if (names.has(g[1])) bad.push(c.id + ' ' + g[1] + ' gone but in Forever'); });
      });
      return { bad, war: J.n.WARLOCK, mage: J.n.MAGE, sup: (J.c.WARLOCK['Suppression'] || [])[0], bane: (J.c.WARLOCK['Improved Bane of Agony'] || [])[1] };
    });
    !dc.bad.length ? ok(T, '/data/talent-changes.json', `all 9 classes: entries are planner talents, counts add up, every change marked (Warlock ${dc.war.join('/')})`) : fail(T, '/data/talent-changes.json', dc.bad.slice(0, 6).join(' | '));
    dc.sup === 'c' && dc.bane === 'Improved Curse of Agony' ? ok(T, '/data/talent-changes.json', 'Suppression is changed; Improved Bane of Agony was Improved Curse of Agony (matched by its Classic spell)') : fail(T, '/data/talent-changes.json', JSON.stringify(dc));
    const st = () => pg.evaluate(() => ({ on: document.getElementById('chg').getAttribute('aria-pressed'), sum: document.getElementById('tcSum').hidden ? '' : document.getElementById('tcSum').textContent,
      dots: [...document.querySelectorAll('.tc-d')].filter(d => getComputedStyle(d).display !== 'none').length, gone: [...document.querySelectorAll('.tc-gone')].filter(g => getComputedStyle(g).display !== 'none').length,
      chips: document.querySelectorAll('.tc-gone .tc-g').length, c: document.querySelectorAll('.t.tc-c').length, n: document.querySelectorAll('.t.tc-n').length }));
    let s0 = await st();
    s0.on === 'false' && !s0.sum && !s0.dots && !s0.gone ? ok(T, '/' + p, 'off at first: no dots, no Gone list, no summary') : fail(T, '/' + p, 'first visit: ' + JSON.stringify(s0));
    const tipOf = async name => {
      const id = await pg.evaluate(nm => { const c = document.querySelector('#classes .chip.on').dataset.c; for (const x of DATA.classes) if (x.id === c) for (const t of x.tabs) for (const n of t.nodes) if (n.n === nm) return n.id; }, name);
      await pg.mouse.move(0, 0); await pg.hover(`.t[data-n="${id}"]`); await pg.waitForTimeout(150);
      return pg.evaluate(() => { const t = document.getElementById('tip'), r = t.getBoundingClientRect();
        return { txt: t.innerText.replace(/\s+/g, ' '), fm: t.querySelectorAll(':scope > p mark').length, cm: t.querySelectorAll('.tc-cl p mark').length, inView: r.top >= 0 && r.bottom <= innerHeight, x: !!t.querySelector('.tc-x') }; });
    };
    let t0 = await tipOf('Suppression');
    !t0.x && !/In Classic/.test(t0.txt) ? ok(T, '/' + p, 'off: the tooltip is the planner\'s own') : fail(T, '/' + p, 'off tooltip: ' + t0.txt);
    await pg.click('#chg'); await pg.waitForTimeout(700);
    s0 = await st();
    s0.on === 'true' && s0.sum.startsWith(dc.war[1] + ' changed' + dc.war[2] + ' new' + dc.war[3] + ' gone' + dc.war[0] + ' the same') && s0.c === dc.war[1] && s0.n === dc.war[2] && s0.dots === dc.war[1] + dc.war[2] && s0.gone === 3 && s0.chips === dc.war[3]
      ? ok(T, '/' + p, `on: ${dc.war[1]} changed, ${dc.war[2]} new, ${dc.war[3]} gone, ${dc.war[0]} the same in the summary, a dot on each of the ${s0.dots} changed or new talents, ${s0.chips} gone talents under 3 trees`) : fail(T, '/' + p, 'on: ' + JSON.stringify(s0) + ' want ' + dc.war);
    // board review 12 Dec: a dot keeps its colour on a locked (greyed) talent, the same talents get none, each tree counts its own, Gone chips read plainly
    const lk = await pg.evaluate(() => {
      const d = [...document.querySelectorAll('.tc-d')], locked = d.filter(x => { const t = x.parentNode.querySelector(`.t[data-n="${x.dataset.n}"]`); return t && t.classList.contains('off'); });
      const heads = [...document.querySelectorAll('.tree h3 .tc-h')].map(h => h.textContent), sum = re => heads.reduce((a, h) => a + (+((re.exec(h) || [])[1] || 0)), 0);
      return { inside: document.querySelectorAll('.t .tc-d').length, locked: locked.length, grey: locked.filter(x => getComputedStyle(x).filter !== 'none' || !/rgb\((232, 193, 112|124, 196, 255)\)/.test(getComputedStyle(x).backgroundColor)).length,
        heads, c: sum(/(\d+) changed/), n: sum(/(\d+) new/), strike: [...document.querySelectorAll('.tc-g')].filter(g => /line-through/.test(getComputedStyle(g).textDecorationLine)).length };
    });
    !lk.inside && lk.locked > 0 && !lk.grey ? ok(T, '/' + p, `dots sit beside the talents: ${lk.locked} locked talents keep a gold or blue dot`) : fail(T, '/' + p, 'locked dots: ' + JSON.stringify(lk));
    lk.heads.length === 3 && lk.c === dc.war[1] && lk.n === dc.war[2] && !lk.strike ? ok(T, '/' + p, 'each tree counts its own: ' + lk.heads.join(' | ') + '; Gone chips without strike-through') : fail(T, '/' + p, 'tree counts: ' + JSON.stringify(lk) + ' want ' + dc.war);
    t0 = await tipOf('Suppression');
    /Changed/.test(t0.txt) && /In Classic Reduces the chance for enemies to resist your Affliction spells by 2%/.test(t0.txt) && t0.fm > 0 && t0.cm > 0 && t0.inView
      ? ok(T, '/' + p, 'Suppression: Changed, Classic\'s text with the changed words marked in both texts, tooltip on screen') : fail(T, '/' + p, 'Suppression tip: ' + JSON.stringify(t0));
    t0 = await tipOf('Improved Bane of Agony');
    /Was Improved Curse of Agony/.test(t0.txt) && /In Classic · 3 ranks/.test(t0.txt) && /At 2\/2 in Forever: .*10%/.test(t0.txt) && t0.inView
      ? ok(T, '/' + p, 'a renamed talent with fewer ranks: "Was Improved Curse of Agony", Classic\'s 3 ranks, what Forever\'s 2/2 changed') : fail(T, '/' + p, 'Bane tip: ' + JSON.stringify(t0));
    t0 = await tipOf('Pandemic');
    /New in Forever/.test(t0.txt) && !/In Classic/.test(t0.txt) ? ok(T, '/' + p, 'a Forever-only talent says New in Forever') : fail(T, '/' + p, 'Pandemic tip: ' + JSON.stringify(t0));
    await pg.hover('.tc-gone .tc-g'); await pg.waitForTimeout(150);
    const g0 = await pg.evaluate(() => { const t = document.getElementById('tip'); return t.hidden ? '' : t.innerText.replace(/\s+/g, ' '); });
    /^Improved Curse of Weakness 3 ranks in Classic Gone in Forever Increases the effect of your Curse of Weakness by \d+%/.test(g0) ? ok(T, '/' + p, 'a gone talent shows its Classic text: "' + g0.slice(0, 70) + '…"') : fail(T, '/' + p, 'gone tip: ' + g0);
    // another class: the marks follow; a reload keeps the switch on
    await pg.click('#classes [data-c="MAGE"]'); await pg.waitForTimeout(300);
    s0 = await st();
    s0.c === dc.mage[1] && s0.n === dc.mage[2] && s0.chips === dc.mage[3] && s0.sum.startsWith(dc.mage[1] + ' changed') ? ok(T, '/' + p, `Mage: ${s0.c} changed, ${s0.n} new, ${s0.chips} gone`) : fail(T, '/' + p, 'Mage: ' + JSON.stringify(s0) + ' want ' + dc.mage);
    await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(900);
    s0 = await st();
    s0.on === 'true' && s0.dots > 0 ? ok(T, '/' + p, 'a reload keeps Classic changes on') : fail(T, '/' + p, 'after reload: ' + JSON.stringify(s0));
    pg.errs.length ? fail(T, '/' + p, pg.errs.join(' | ')) : 0;
    await pg.context().close();
  }

  {   // hovering a talent while the Classic data is still loading throws nothing (13 Dec: J was the pending fetch, J.c undefined)
    const pg = await newPage();
    await pg.route('**/data/talent-changes.json', async r => { await new Promise(f => setTimeout(f, 1500)); await r.continue(); });
    await pg.goto(BASE + 'talent-planner/', { waitUntil: 'load' }); await pg.waitForTimeout(300);
    await pg.click('#chg'); await pg.hover('#trees .t'); await pg.waitForTimeout(200); await pg.hover('#trees .tree:nth-child(2) .t'); await pg.waitForTimeout(1800);
    pg.errs.length ? fail('tchanges', '/talent-planner/ (loading)', pg.errs.join(' | ')) : ok('tchanges', '/talent-planner/', 'a hover while Classic changes load throws nothing');
    await pg.context().close();
  }

  // ---- bronze: no dark text on a chosen (bronze or gold) control ----
  console.log('bronze: chosen buttons and tabs keep light text');
  const lum = c => { let m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(c), k = 255; if (!m) { m = /color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)/.exec(c); k = 1; } if (!m) return null; const f = v => { v /= k; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3]); };
  for (const p of list) {
    const pg = await newPage();
    await pg.goto(BASE + p, { waitUntil: 'load' }); await pg.waitForTimeout(800);
    const bad = await pg.evaluate(() => {
      const out = [];
      const solid = el => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none') return null; const b = cs.backgroundColor; const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(b) || /color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?/.exec(b); if (m && (m[4] === undefined || +m[4] > 0.5)) return b; } return 'rgb(17,14,11)'; };
      document.querySelectorAll('[aria-pressed="true"], [aria-selected="true"], .on, .tab.on, button.on').forEach(el => {
        if (!el.offsetParent) return;
        const text = c => { const cs = getComputedStyle(c); return !/rgba\([^)]*,\s*0\)/.test(cs.color) && cs.visibility !== 'hidden'; };
        el.querySelectorAll('*').forEach(c => { if (text(c) && c.childNodes.length && [...c.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) out.push([c.tagName + '.' + c.className, getComputedStyle(c).color, solid(c)]); });
        if (text(el) && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) out.push([el.tagName + '.' + el.className, getComputedStyle(el).color, solid(el)]);
      });
      return out;
    });
    let n = 0;
    for (const [what, fg, bg] of bad) {
      if (!bg) continue;   // (on art or a gradient: not measured)
      const a = lum(fg), b = lum(bg); if (a == null || b == null) continue;
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 3) { n++; if (n <= 3) fail('bronze', '/' + p, `${what} text ${fg} on ${bg} (contrast ${ratio.toFixed(1)})`); }
    }
    if (!n) ok('bronze', '/' + p);
    await pg.context().close();
  }

  // ---- hands: one hand against two (board 22 Dec): a red "-24%" stood on the one-hander Best gear itself recommends, because
  // its off hand wasn't counted. A one-hander and an off-hand item are weighed together against the two-hander you hold,
  // with the partner in your bags named; without one the words say "On its own". Same rule as jj Gear (ns.Compare) ----
  {
    console.log('hands: a pair of weapons against a two-hander, the same on every page');
    const SOUL = [9527, 'Spellshifter Rod']   /* (between the dagger alone and dagger with orb, wide of both) */, DAG = [273053, 'Tendonscraper Dagger'], GAZE = [273027, "Raptor's Gaze"], CLAY = [2877, 'Combatant Claymore'], REAV = [6692, 'Pronged Reaver'], FIST = [7687, "Ironspine's Fist"], SWI = [6691, 'Swinetusk Shank'];
    const file = (n, cls, spec, gear, own, rolled) => {
      const f = OWNF('h' + n); let t = `GearSnapshotDB = {\n["name"] = "Testchar",\n["realm"] = "Forever",\n["level"] = 30,\n["class"] = "${cls}",\n["race"] = "${cls === 'PALADIN' ? 'Human' : 'Orc'}",\n["spec"] = "${spec}",\n["time"] = 1795400000,\n["gear"] = {\n` +
        Object.entries(gear).map(([k, v]) => `[${k}] = {\n["id"] = ${v[0]},\n["name"] = "${v[1]}",\n},\n`).join('') + `},\n}\n`;
      if (own) t = withBags(t, own.map(x => x[0]));
      if (rolled) t = t.replace(/\["bags"\] = \{\n(?=\[\d)/, '["hands"] = {\n{\n["id"] = ' + rolled[0] + ',\n["name"] = "' + rolled[1] + '",\n["stats"] = {\n["int"] = 30,\n["sta"] = 30,\n},\n},\n},\n["bags"] = {\n');
      fs.writeFileSync(f, t); return f;
    };
    const load = async (pg, f) => { await openMenu(pg); await pg.locator('#wsPop details.ws-single').evaluate(d => { d.open = true; }); await choose(pg, pg.locator('#wsPop label:has([data-ws-kind="snap"])'), f); await until(pg, async () => / loaded/.test(await toastText(pg))); await pg.keyboard.press('Escape'); };
    const verd = pg => pg.evaluate(() => (document.querySelector('.hd-up .hd-verdict') || {}).textContent || '');
    const NONE = file('none', 'WARLOCK', 'demonology', { 16: SOUL }), BOTH = file('both', 'WARLOCK', 'demonology', { 16: SOUL }, [DAG, GAZE]), HALF = file('half', 'WARLOCK', 'demonology', { 16: DAG }, [GAZE, SOUL]),
      DUAL = file('dual', 'WARRIOR', 'fury', { 16: CLAY }, [REAV, FIST]), RET = file('ret', 'PALADIN', 'retribution', { 16: CLAY }, [REAV, FIST]), PAIR = file('pair', 'WARLOCK', 'demonology', { 16: DAG, 17: GAZE }, [SOUL]), OFFON = file('offon', 'WARLOCK', 'demonology', { 17: GAZE }, [DAG, SOUL]), ONE = file('one', 'WARRIOR', 'fury', { 16: [2941, 'Prison Shank'] }), TRI = file('tri', 'WARLOCK', 'demonology', { 13: [12930, 'Briarwood Reed'], 14: [13968, 'Eye of the Beast'] });
    const cases = [
      ['no partner in the bags', NONE, DAG, /^On its own: worse than Spellshifter Rod \(−\d+%\)$/], ['no one-hander in the bags', NONE, GAZE, /^Goes beside a one-hander\. You hold a two-hander, Spellshifter Rod\.$/],
      ['both in the bags', BOTH, DAG, /^▲With your Raptor's Gaze: (\+\d+% better than|big upgrade over) Spellshifter Rod$/], ['both in the bags', BOTH, GAZE, /^▲With your Tendonscraper Dagger: (\+\d+% better than|big upgrade over) Spellshifter Rod$/],
      ['one hand swapped already', HALF, GAZE, /^▲Fills an empty slot$/], ['one hand swapped already', HALF, SOUL, /^Worse than Tendonscraper Dagger and Raptor's Gaze \(−\d+%\)$/],
      ['only the off hand on, its main hand in the bags', OFFON, SOUL, /^Worse than Tendonscraper Dagger and Raptor's Gaze \(−\d+%\)$/],
      ['the pair worn', PAIR, SOUL, /^Worse than Tendonscraper Dagger and Raptor's Gaze \(−\d+%\)$/],
      ['two weapons', DUAL, REAV, /^▲With your Ironspine's Fist: (\+\d+% better than|big upgrade over) Combatant Claymore$/], ['two weapons', DUAL, FIST, /^▲With your Pronged Reaver: (\+\d+% better than|big upgrade over) Combatant Claymore$/],
      ['yours goes over to the off hand', ONE, [790, "Forester's Axe"], /^▲With your Prison Shank in the off hand: \+\d+% better than Prison Shank alone$/],
      ['a spec that only fights with a two-hander', RET, REAV, /^Worse than Combatant Claymore \(−\d+%\)$/],
      ['a page the gear file does not have, with a chance on hit (26 Dec)', TRI, [278304, 'Prism of Duality'], /^Effect not counted\. By its stats alone, \d+% less than Briarwood Reed/],
      ["Forever's own PvP gear, which the gear file doesn't have (28 Dec: \"Not rated\")", ONE, [272604, "Premier High Warlord's Greatsword"], /^▲(\+\d+% better than|Big upgrade over) Prison Shank/i], ["a ring of The Watchers (28 Dec: \"Not rated\")", TRI, [275977, "Watcher's Signet of Brilliance"], /^▲Fills an empty slot/]];
    const pg = await newPage(); let last = null, pairGain = 0;
    for (const [what, f, it, re] of cases) {
      await pg.goto(BASE + 'item/' + it[0], { waitUntil: 'load' });
      if (f !== last) { await load(pg, f); last = f; }
      await until(pg, async () => re.test((await verd(pg)).trim()), 8000); const v = (await verd(pg)).trim();
      const own = await pg.evaluate(() => (document.querySelector('.hd-ownup') || {}).textContent || ''), both = f === BOTH || f === DUAL;
      re.test(v) && both === /Both are in your bags\. Equip both\./.test(own) ? ok('hands', '/item/' + it[0], what + ': ' + v + (own ? ' / ' + own : '')) : fail('hands', '/item/' + it[0], what + ', ' + it[1] + ': "' + v + '" / "' + own + '"');
    }
    // a rolled partner counts with its own stats once the game file has them (["hands"]): here +30 Intellect and Stamina
    {
      const plain = pairGain = +(/\+(\d+)%/.exec(await (async () => { await pg.goto(BASE + 'item/' + DAG[0], { waitUntil: 'load' }); await load(pg, BOTH); await until(pg, async () => /With your/.test(await verd(pg)), 8000); return verd(pg); })()) || [])[1];
      await load(pg, file('roll', 'WARLOCK', 'demonology', { 16: SOUL }, [DAG, GAZE], [GAZE[0], "Raptor's Gaze of the Test"])); await until(pg, async () => /of the Test/.test(await verd(pg)), 8000);
      const v = await verd(pg), roll = +(/With your Raptor's Gaze of the Test: \+(\d+)% better/.exec(v) || [])[1];
      plain > 0 && roll > 0 && roll !== plain ? ok('hands', '/item/' + DAG[0], `a rolled off hand is weighed on its own stats (+${roll}%, the plain one +${plain}%)`) : fail('hands', '/item/' + DAG[0], `rolled off hand: "${v}", plain +${plain}`);
    }
    // Best gear by level: the pair's one number on the main hand's row, "with the off hand" under it, nothing about an empty
    // off hand; one hand swapped already: each row on its own again; the words fit the column
    const rows = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#hqList tr')].map(r => [r.querySelector('td.sl'), r.querySelector('td.you')]).filter(x => x[0] && /^(Main|Off) hand$/i.test(x[0].textContent)).map(([s, y]) => {
      const t = y.closest('table').getBoundingClientRect(); let wide = false; y.querySelectorAll('*').forEach(e => { if (e.getBoundingClientRect().right > t.right + 1) wide = true; }); return [s.textContent.toLowerCase(), y.textContent.replace(/\s+/g, ' ').trim() + (wide ? ' (too wide)' : '')]; })));
    for (const [what, f, m, o] of [['holding a staff', NONE, /^(\+\d+%|big upgrade) ?with the off hand$/, /^with the main hand$/], ['one hand swapped already', HALF, /^(\+\d+%|big upgrade)$/, /^▲ equip it$/], ['a Warrior with a two-hander, no weapons in the bags', file('claymore', 'WARRIOR', 'fury', { 16: CLAY }), /^(\+\d+%|big upgrade) ?with the off hand$/, /^with the main hand$/], ['holding a staff, both picks in the bags', file('b2', 'WARLOCK', 'demonology', { 16: SOUL }, [SWI, GAZE]), /^▲ equip both$/, /^▲ equip both$/]]) {
      await pg.goto(BASE + 'item/?v=best', { waitUntil: 'load' }); await load(pg, f); let r = {};
      await until(pg, async () => { r = await rows(); return m.test(r['main hand'] || '') && o.test(r['off hand'] || ''); }, 8000);
      m.test(r['main hand'] || '') && o.test(r['off hand'] || '') ? ok('hands', '/item/?v=best', `${what}: main hand "${r['main hand']}", off hand "${r['off hand']}"`) : fail('hands', '/item/?v=best', what + ': ' + JSON.stringify(r));
    }
    // "The best" only where nothing you allow is better (board 22 Dec): wearing the best of every slot without dungeons, a row
    // a dungeon beats says "Best of these" and a line above names what is off, never "The best"; and a drop that may roll better stands in the
    // row with "with luck", the row then says "Wearing it"
    {
      const words = p => p.evaluate(() => [...document.querySelectorAll('#hqList .hd-bt tbody tr:not(.none)')].map(r => { const q = s => r.querySelector(s), a = q('.hd-la'); return { slot: q('td.sl').textContent, id: +/item\/(\d+)/.exec(a.getAttribute('href'))[1], name: a.textContent, you: q('td.you') ? q('td.you').innerText.trim() : '', tip: (q('td.you [title]') || {}).title || '', beside: (q('.hd-bsw') || {}).textContent || '' }; }));
      const GS = { Head: 1, Neck: 2, Shoulder: 3, Back: 15, Chest: 5, Wrist: 9, Hands: 10, Waist: 6, Legs: 7, Feet: 8, Finger: 11, Trinket: 13, 'Main hand': 16, 'Two-hand': 16, 'Off hand': 17, Ranged: 18, Wand: 18, 'Ranged weapon': 18 };
      const at = async (p, q, ok2) => { let l = []; await p.goto(BASE + 'item/?v=best&' + q, { waitUntil: 'load' }); await until(p, async () => { l = await words(p); return l.length > 8 && (!ok2 || ok2(l)); }, 10000); return l; };
      const bw = await newPage(); let from = 0, best = 0, roll = 0; const bad = [];
      for (const [cls, spec] of [['WARRIOR', 'fury'], ['WARLOCK', 'demonology'], ['PALADIN', 'retribution']]) {
        const q = `cl=${cls.toLowerCase()}&sp=${spec}&lv=30&fa=${cls === 'PALADIN' ? 'A' : 'H'}`, nw = await newPage();   // (nobody's files: the plain lists)
        const all = await at(nw, q + '&src=63'), less = await at(nw, q + '&src=53');
        // (a lucky drop is a second line: its name starts where the pick's does, slot, level and place stay on the pick's line; what is off is said once: designer 23 Dec)
        await at(nw, q + '&src=47');
        for (const w of cls === 'WARRIOR' ? [1440, 390] : []) {
          await nw.setViewportSize({ width: w, height: 900 }); await nw.waitForTimeout(400);
          const o = await nw.evaluate(() => { const out = [], mid = e => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(); return b.top + b.height / 2; }; let n = 0;
            document.querySelectorAll('#hqList .hd-bt tbody tr').forEach(r => { const b = [...r.querySelectorAll('.hd-bsd')].find(e => e.offsetParent); if (!b) return; n++; const nm = r.querySelector('.hd-la span'), a = b.querySelector('a'), big = r.querySelector('.hd-la .hd-ic').getBoundingClientRect(), sm = b.querySelector('.hd-ic').getBoundingClientRect();
              if (Math.abs(nm.getBoundingClientRect().left - a.getBoundingClientRect().left) > 1) out.push('names start ' + Math.round(a.getBoundingClientRect().left - nm.getBoundingClientRect().left) + ' px apart');
              if (Math.abs(big.left + big.width / 2 - sm.left - sm.width / 2) > 1.2) out.push('icons not centred: ' + (sm.left + sm.width / 2 - big.left - big.width / 2).toFixed(1));
              if (getComputedStyle(r).display === 'table-row') for (const k of ['.sl', '.lv', '.src > .hd-bs > :last-child']) { const d = mid(r.querySelector(k)) - mid(nm); if (Math.abs(d) > 2) out.push(k + ' stands ' + d.toFixed(1) + ' px off the name'); } });
            return n ? out : ['no lucky drop on the page']; });
          if (o.length) bad.push([w + ' px', o]);
        }
        await nw.context().close();
        const gear = {}; for (const r of less) { let g = GS[r.slot]; if (gear[g]) g++; if (g) gear[g] = [r.id, r.name.replace(/"/g, '')]; }
        await bw.goto(BASE + 'item/?v=best', { waitUntil: 'load' }); await load(bw, file('bw' + cls, cls, spec, gear));
        const l = await at(bw, q + '&src=53', l => l.some(r => /Best of these|The best|Wearing it/.test(r.you)));
        const off = await bw.evaluate(() => (document.querySelector('.hd-off') || {}).textContent || ''); if (off !== 'Dungeons and World drops are off, a better piece may be there.') bad.push([spec, 'what is off: "' + off + '"']);
        // (its words stand inside its own column, the table is as wide as the page, and every name is whole: 23 Dec, the words ran past the row and cut names on a phone)
        if (cls === 'WARRIOR') for (const w of [1440, 1200, 1024, 820, 390]) {
          await bw.setViewportSize({ width: w, height: 900 }); await bw.waitForTimeout(400);
          const o = await bw.evaluate(() => { const t = document.querySelector('#hqList .hd-bt'), W = document.getElementById('hqList').getBoundingClientRect(), out = [];
            t.querySelectorAll('tbody tr:not(.none)').forEach(r => { const y = r.querySelector('td.you'), k = y.querySelector('.hd-yok'), n = r.querySelector('.hd-la span'), box = y.getBoundingClientRect();
              if (k && (k.getBoundingClientRect().right > box.right + 1 || [...k.children].some(c => c.getBoundingClientRect().right > box.right + 1))) out.push('past its column: ' + n.textContent);
              if (n.scrollWidth > n.clientWidth + 1) out.push('cut: ' + n.textContent); if (box.right > W.right + 1 || box.right < W.right - 90 && getComputedStyle(t).display === 'table') out.push('row ends at ' + Math.round(box.right) + ' of ' + Math.round(W.right)); });
            return out; });
          if (o.length) bad.push([w + ' px', o.slice(0, 4)]);
        }
        await bw.setViewportSize({ width: 1440, height: 900 });
        for (const r of l) {
          const same = all.filter(x => x.slot === r.slot), top = same.map(x => x.id).includes(r.id);
          // (your one trinket where the other row stays empty without dungeons: it is right to name the dungeon's better one, the empty row can't)
          const lone = l.filter(x => x.slot === r.slot).length < same.length && same.some(x => x.id !== r.id && r.tip.includes(x.name + ' is better, from a source you switched off'));
          if (r.you === 'Best of these') { from++; if (top && !lone && !/ with luck, from a source you switched off$/.test(r.tip)) bad.push([spec, 'it is the best', r]); }
          if (r.you === 'The best') { best++; if (!top || r.beside) bad.push([spec, 'not the best', r]); }
          if (/with luck/.test(r.beside)) roll++;
        }
      }
      await bw.context().close();
      !bad.length && from > 5 && best > 5 && roll > 0 ? ok('hands', '/item/?v=best', `dungeons off: ${from} rows say "Best of these", ${best} "The best", ${roll} with a drop beside, "with luck"`) : fail('hands', '/item/?v=best', 'the words for the best: ' + JSON.stringify({ from, best, roll, bad: bad.slice(0, 6) }));
    }
    // on a phone every row has the same spacing, its level on the name's line (designer 22 Dec: rows without other picks were
    // 10 px taller, and the others' level sat 5 px high)
    {
      await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(500);
      const g = await pg.evaluate(() => [...document.querySelectorAll('#hqList .hd-bt tbody tr')].map(r => { const q = s => r.querySelector(s).getBoundingClientRect(), n = q('td.nm .hd-la span'), l = q('td.lv'), b = q('td.src'); return [Math.round(b.top - n.bottom), Math.abs(n.top + n.height / 2 - l.top - l.height / 2)]; }));
      await pg.setViewportSize({ width: 1440, height: 900 });
      g.length > 10 && new Set(g.map(x => x[0])).size === 1 && g.every(x => x[1] <= 1.5) ? ok('hands', '/item/?v=best', `phone: ${g.length} rows, ${g[0][0]} px from name to source in each, level on the name's line`) : fail('hands', '/item/?v=best', 'phone rows, [name to source, level off by]: ' + JSON.stringify(g));
    }
    // the item's name is never cut, at any width, with game files and without (board 22 Dec: on a tablet it read "Barb..."); and
    // no list of items or recipes runs off the page beside the menu (Recipes did at 900 px: cost and profit were out of sight)
    {
      const W = [390, 768, 820, 900, 1001, 1100, 1180, 1280, 1440], cut = [], sums = {};
      const look = async (pg, what, sel) => { for (const w of W) { await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(250);
        const r = await pg.evaluate(sel => { const n = [...document.querySelectorAll(sel)].filter(e => e.offsetWidth); return { n: n.length, cut: n.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').map(e => e.textContent.slice(0, 24)), wide: document.documentElement.scrollWidth > innerWidth }; }, sel);
        sums[what] = Math.min(sums[what] || 99, r.n); if (r.cut.length || r.wide) cut.push([what, w, r.wide ? 'the page scrolls sideways' : '', ...r.cut.slice(0, 3)]); } };
      await look(pg, 'Best gear, game files', '#hqList .hd-bt .hd-la span');
      const nf = await newPage();
      for (const q of ['cl=warrior&sp=fury&lv=30&fa=H', 'cl=hunter&sp=marksmanship&lv=44&fa=A', 'cl=priest&sp=shadow&lv=60&fa=H']) { await nf.goto(BASE + 'item/?v=best&' + q, { waitUntil: 'load' }); await until(nf, () => nf.evaluate(() => document.querySelectorAll('#hqList .hd-bt .hd-la span').length > 10), 8000); await look(nf, 'Best gear, ' + q, '#hqList .hd-bt .hd-la span'); }
      for (const u of ['item/', 'recipe/']) { await nf.goto(BASE + u, { waitUntil: 'load' }); await until(nf, () => nf.evaluate(() => document.querySelectorAll('#hqList td.nm a').length > 10), 8000); await look(nf, '/' + u, '#hqList td.nm a span'); }
      await nf.context().close(); await pg.setViewportSize({ width: 1440, height: 900 });
      !cut.length && Object.values(sums).every(n => n > 10) ? ok('hands', '/item/?v=best', `every item name whole at ${W.join(', ')} px, no list off the page (${Object.keys(sums).join('; ')})`) : fail('hands', '/item/?v=best', 'names cut or lists off the page: ' + JSON.stringify(cut.slice(0, 8)) + ' ' + JSON.stringify(sums));
    }
    // a whole set's row names the best piece on its own too (24 Dec): in the "or" icons where they have room, else as a line of its
    // own under the set's name, in the item name's colour. At every width exactly one of the two, never off the page
    {
      const sp = await newPage(), out = []; let rows = 0;
      for (const q of ['cl=shaman&sp=restoration&lv=20&fa=H', 'cl=priest&sp=shadow&lv=60&fa=H']) {
        await sp.setViewportSize({ width: 1440, height: 900 }); await sp.goto(BASE + 'item/?v=best&' + q, { waitUntil: 'load' }); await until(sp, () => sp.evaluate(() => document.querySelectorAll('#hqList .hd-bt .hd-bset').length > 1), 8000);
        for (const w of [1440, 1300, 1100, 960, 820, 390, 360]) {
          await sp.setViewportSize({ width: w, height: 900 }); await sp.waitForTimeout(150);
          const r = await sp.evaluate(() => [...document.querySelectorAll('#hqList .hd-bt tbody tr')].filter(t => t.querySelector('.hd-bset')).map(t => {
            const seen = e => !!e && e.getBoundingClientRect().height > 0, c = e => getComputedStyle(e).color, a = t.querySelector('.hd-bor a'), i = [...t.querySelectorAll('.hd-balt .hq-hv')].find(e => /Best on its own/.test(e.textContent)), set = t.querySelector('.hd-bset');
            const probe = a && [...document.querySelectorAll('#hqList .hd-la')].find(l => l.classList.contains(a.className));
            return { slot: t.cells[0].textContent, alone: i ? i.querySelector('a').getAttribute('aria-label') : '', line: a ? a.textContent : '', icons: seen(i), shown: seen(a), off: seen(a) && a.getBoundingClientRect().right > document.documentElement.clientWidth, tint: !!probe && c(probe) !== c(a), dot: seen(a) && getComputedStyle(set, '::before').display !== 'none' };
          }));
          rows += r.filter(x => x.alone).length; for (const x of r) if (x.alone !== x.line || x.alone && x.icons === x.shown || x.off || x.tint || x.dot) out.push([q, w, x]);
        }
      }
      await sp.context().close();
      rows >= 28 && !out.length ? ok('hands', '/item/?v=best', `a set's row names the best piece on its own at every width (${rows} rows)`) : fail('hands', '/item/?v=best', `a set's row and the best piece on its own, ${rows} rows: ` + JSON.stringify(out.slice(0, 4)));
    }
    // what you wear beats the pick (board 22 Dec: a row never names an item you should not get): the row is your own item with
    // one tick, "The best", the pick is the first of its other choices and says so; a two-hander that beats the pair is one row,
    // a pair that beats a two-hander keeps its two rows; a level behind you shows what was best then
    {
      const PH = [275021, 'Prisoner Handwraps']   /* (a level 44 quest's reward, far over any level 30 pick) */, BOM = [17045, 'Blood of the Martyr'], WS = [20556, 'Wildstaff'], GF = [281587, 'Greatflank Flayer'], CIC = [279908, 'Crystal-Infused Cleaver'], TR = [273800, "Thomas's Ring"];
      const list = () => pg.evaluate(() => [...document.querySelectorAll('#hqList .hd-bt tbody tr')].map(r => { const q = s => r.querySelector(s), t = q('td.you [title]'), a = q('.hd-balt a'); return { slot: q('td.sl').textContent, name: (q('.hd-la span') || {}).textContent || '', you: q('td.you') ? q('td.you').innerText.trim() : '', ticks: r.querySelectorAll('.hq-tick').length, tip: t ? t.title : '', pick: ((/better for you than the list's pick, (.*) \(\d+% as good\)/.exec(t ? t.title : '') || [])[1]) || '', alt: a ? a.getAttribute('aria-label') : '', said: a ? (q('.hd-balt .hq-card small') || {}).textContent : '', lv: +(q('td.lv') || {}).textContent || 0 }; }));
      for (const [what, f, want, gone] of [['a two-hander, a ring and gloves', file('k1', 'WARLOCK', 'demonology', { 10: PH, 11: BOM, 16: WS }), [['Hands', PH], ['Finger', BOM], ['Two-hand', WS]], /^(Main|Off) hand$/], ['two weapons and a ring', file('k2', 'WARRIOR', 'fury', { 16: GF, 17: CIC, 12: TR }), [['Main hand', GF], ['Off hand', CIC], ['Finger', TR]], /^Two-hand$/]]) {
        await pg.goto(BASE + 'item/?v=best', { waitUntil: 'load' }); await load(pg, f); let l = [];
        // (with a pick the simulator chose for more than its points the hover and the first choice name it, else the next best stands there: under 100% of yours)
        // (two weapons of yours stand in the hands they do most in)
        const good = ([slot, it]) => { const r = l.find(x => (x.slot === slot || / hand$/.test(slot) && / hand$/.test(x.slot)) && x.name === it[1]); return r && r.ticks === 1 && (r.you === 'The best' || r.you === 'Best of these' && / from a source you switched off$/.test(r.tip)) && r.lv <= 30 && r.alt && r.alt !== it[1] && +(/(\d+)% as good/.exec(r.said) || [])[1] < 100 && (!r.pick || r.alt === r.pick && /% as good.* · the list's pick$/.test(r.said)); };
        await until(pg, async () => { l = await list(); return want.every(good); }, 8000);
        const bad = want.filter(w => !good(w)).map(w => w[1][1]), other = l.filter(x => gone.test(x.slot)).map(x => x.slot), twice = l.map(x => x.name).filter((n, i, a) => a.indexOf(n) !== i);
        !bad.length && !other.length && !twice.length ? ok('hands', '/item/?v=best', `yours beats the pick, ${what}: ${want.map(w => w[1][1]).join(', ')} in the row, the next best first among its choices`) : fail('hands', '/item/?v=best', `yours beats the pick, ${what}: ` + JSON.stringify({ bad, other, twice, rows: l.filter(x => want.some(w => w[0] === x.slot)) }));
      }
      // (an item you wear that is worth nothing to you: "big upgrade", never "fills an empty slot", and it fits the table)
      await pg.goto(BASE + 'item/?v=best', { waitUntil: 'load' }); await load(pg, file('k3', 'WARRIOR', 'fury', { 11: [270081, 'Purified Ring'], 12: TR })); let big = '';
      await until(pg, async () => { big = await pg.evaluate(() => [...document.querySelectorAll('#hqList td.you')].map(e => { const w = Math.max(...[...e.querySelectorAll('*')].map(x => x.getBoundingClientRect().right)) - e.closest('table').getBoundingClientRect().right; return e.textContent.trim() + (w > 1 ? ' (too wide)' : ''); }).filter(t => /big|fills|wide/.test(t)).join(', ')); return big; }, 8000);
      big === 'big upgrade' ? ok('hands', '/item/?v=best', 'over a ring worth nothing to you: "big upgrade"') : fail('hands', '/item/?v=best', 'over a ring worth nothing to you: "' + big + '"');
      const mid = await pg.evaluate(() => { const at = e => { const g = document.createRange(); g.selectNodeContents(e); const b = e.tagName === 'IMG' ? e.getBoundingClientRect() : g.getBoundingClientRect(); return (b.top + b.bottom) / 2; }; return [...document.querySelectorAll('#hqList .hd-bt tbody tr')].flatMap(r => [...r.querySelectorAll('td.sl, td.lv:not(:empty), td.src > .hd-bs:not(.two) > :first-child, td.you > :only-child, .hd-balt img')].map(e => [r.cells[0].textContent, e.className || e.tagName, +(at(e) - at(r.querySelector('.hd-la span'))).toFixed(1)])).filter(x => Math.abs(x[2]) > 1.2); });
      mid.length ? fail('hands', '/item/?v=best', 'not level with the item name (px): ' + JSON.stringify(mid.slice(0, 6))) : ok('hands', '/item/?v=best', 'slot, level, source, choices and "You wear" stand level with the item name in every row');
      await pg.evaluate(() => { const r = document.querySelector('[data-lv]'); r.value = 20; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }); let b = [];
      await until(pg, async () => { b = await list(); return b.length && !b.some(x => x.pick || x.lv > 20); }, 6000);
      b.length > 8 && !b.some(x => x.pick || x.lv > 20) ? ok('hands', '/item/?v=best', 'a level behind you shows what was best then') : fail('hands', '/item/?v=best', 'level 20 of a level 30: ' + JSON.stringify(b.filter(x => x.pick || x.lv > 20)));
    }
    // Dungeons, Rares: a one-hander is marked only when its partner is in your bags, and the hover names it
    const dun = () => pg.evaluate(() => [...document.querySelectorAll('.loot li')].filter(l => /Pronged Reaver/.test(l.textContent)).map(l => (l.querySelector('.tg.wu') || {}).title || '')[0]);
    const other = () => pg.evaluate(() => [...document.querySelectorAll('.loot li')].filter(l => /Corpsemaker/.test(l.textContent) && l.querySelector('.tg.wu')).length);
    for (const [what, f, re] of [['no second weapon', file('d0', 'WARRIOR', 'fury', { 16: CLAY }), /^$/], ['a second weapon in the bags', file('d1', 'WARRIOR', 'fury', { 16: CLAY }, [FIST]), /^With your Ironspine's Fist: score \d+\.\d+ against \d+\.\d+ for Combatant Claymore, what you wear now \((\+\d+%|big upgrade)\)/]]) {
      await pg.goto(BASE + 'dungeons/#razorfen-kraul', { waitUntil: 'load' }); await load(pg, f); await until(pg, async () => await other() > 0 && re.test(await dun()), 10000); await settled(pg);
      const n = await other(), t = await dun(); n > 0 && re.test(t) ? ok('hands', '/dungeons/#razorfen-kraul', `Pronged Reaver, ${what}: "${t}"`) : fail('hands', '/dungeons/#razorfen-kraul', `Pronged Reaver, ${what}: "${t}", Corpsemaker marked: ${n}`);
    }
    // half on: the hover names both, the one you wear and the one in your bags (it read "for undefined and Swinetusk Shank")
    const corp = () => pg.evaluate(() => [...document.querySelectorAll('.loot li')].filter(l => /Corpsemaker/.test(l.textContent)).map(l => (l.querySelector('.tg.wu') || {}).title || '')[0] || '');
    for (const [what, f, re] of [['off hand on, main hand in the bags', file('c1', 'WARRIOR', 'fury', { 17: SWI }, [DAG]), /for Tendonscraper Dagger and Swinetusk Shank, /], ['main hand on, off hand in the bags', file('c2', 'WARRIOR', 'fury', { 16: SWI }, [FIST]), /for Swinetusk Shank and Ironspine's Fist, /]]) {
      await pg.goto(BASE + 'dungeons/#razorfen-kraul', { waitUntil: 'load' }); await load(pg, f); await until(pg, async () => re.test(await corp()), 10000); await settled(pg);
      const t = await corp(); re.test(t) ? ok('hands', '/dungeons/#razorfen-kraul', `Corpsemaker, ${what}: "${t}"`) : fail('hands', '/dungeons/#razorfen-kraul', `Corpsemaker, ${what}: "${t}"`);
    }
    const rare = () => pg.evaluate(() => { const l = [...document.querySelectorAll('.rr-r.on .rr-loot a')].find(a => /Kobold Firestarter/.test(a.textContent)), u = l && l.closest('li, .rr-loot > *').querySelector('.rr-up'); return [document.querySelectorAll('.rr-upm').length, l ? (u ? u.textContent + ' | ' + u.title : '') : 'no such loot']; });
    for (const [what, f, re] of [['no one-hander', NONE, /^$/], ['a one-hander in the bags', file('r1', 'WARLOCK', 'demonology', { 16: [249393, 'Soulstaff'] }, [SWI]), /^▲ (\+\d+%|big upgrade) \| With your Swinetusk Shank: how much better the two are than the two-hander you hold$/]]) {
      await pg.goto(BASE + 'rares/?z=1441&r=14427', { waitUntil: 'load' }); await load(pg, f); await until(pg, async () => { const r = await rare(); return r[0] > 0 && re.test(r[1]); }, 10000);
      const r = await rare(); r[0] > 0 && re.test(r[1]) ? ok('hands', '/rares/?r=14427', `Kobold Firestarter, ${what}: "${r[1]}"`) : fail('hands', '/rares/?r=14427', `Kobold Firestarter, ${what}: ${JSON.stringify(r)}`);
    }
    // Gear upgrades: the two are one card against the two-hander, the same gain as the item page
    {
      await pg.goto(BASE + 'gear-upgrades/', { waitUntil: 'load' }); await load(pg, BOTH);
      const card = () => pg.evaluate(() => (/Tendonscraper Dagger \+ Raptor's Gaze.*?\+(\d+)%free/.exec(((document.querySelector('#slot-twohand') || {}).innerText || '').replace(/\s+/g, ' ').replace(/ free/g, 'free')) || [])[1]);
      await until(pg, async () => (await card()) === String(pairGain), 10000); const c = await card();   // (the item page's number, so new scoring numbers change both)
      pairGain > 0 && c === String(pairGain) ? ok('hands', '/gear-upgrades/', `Tendonscraper Dagger + Raptor's Gaze: one card, +${c}% over Spellshifter Rod, as on the item page`) : fail('hands', '/gear-upgrades/', `pair card gain: ${c}, item page +${pairGain}`);
    }
    pg.errs.length ? fail('hands', '/item/', pg.errs.join(' | ')) : ok('hands', '/item/', 'no script errors');
    await pg.context().close();
  }

  // ---- answerfirst: phones show the answer before the settings (board, 23 Dec): at most 700 px down to the first useful row on every page, one
  // "Filters" line (or "You") that opens, closes and says what is on, steps behind "How it works", the same quiet link for your own prices ----
  console.log('answerfirst: the first useful row is on a phone\'s first screen; settings fold into one line');
  {
    const ROW = { '': '.ws-steps .ws-card', 'gear-upgrades/': '#doll', 'talent-planner/': '.mp-c', 'level-route/': '#nextCard', 'dungeons/': '#map > *, .boss', 'quest/': '#hqList tbody tr', 'item/': '#hqList tbody tr', 'recipe/': '#hqList tbody tr', 'rares/': '.rr-map', 'world-map/': '.gm-world', 'gathering-map/': '.gm-world',
      'profession-leveling/': '.pchip', 'enchants/': '#next .card', 'enchant-macros/': '#list .m', 'waylaid-crates/': '.wc-bk, #wcList tbody tr', 'auction-house/': '.ah-t tbody tr, .ah-empty', 'tailoring-finder/': '#picks > *, #rows tr', 'mat-timing/': '#tiles', 'sell-spare-mats/': '#status', 'vendor-flips/': '#craftGrid > *', 'farm-finder/': '#rows tr',
      'warlock-guide/': '.now', 'hunter-guide/': '#cg-now', 'demon-trainer/': '#core > *', 'class-spells/': '.cs-list > *', 'hunter-pets/': '.hp-ab', 'census/': 'main svg:not(.ws-wm)' };
    const pg = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await pg.addInitScript(() => localStorage.setItem('wf-char', JSON.stringify({ cls: 'Warrior', level: 24, race: 2, spec: 'Arms' })));
    const far = [], top = {}, links = new Set();
    for (const p in ROW) {
      await pg.goto(BASE + p, { waitUntil: 'load' }); let y = null;
      await until(pg, async () => (y = await pg.evaluate(q => { const e = [...document.querySelectorAll(q)].find(x => x.getBoundingClientRect().height > 0); return e ? Math.round(e.getBoundingClientRect().top + scrollY - document.getElementById('jjbar').offsetHeight) : null; }, ROW[p])) !== null, 20000);
      top[p || 'home'] = y; if (y === null || y > 720) far.push((p || 'home') + ' ' + y);
      (await pg.evaluate(() => [...document.querySelectorAll('.ws-own')].map(e => e.textContent.trim().replace(/ and bags$/, '')))).forEach(t => links.add(t));
      const old = await pg.evaluate(() => [...document.querySelectorAll('label[for="file"]')].filter(e => !e.classList.contains('ws-own') && e.offsetHeight).map(e => e.textContent.trim())); if (old.length && p !== 'gear-upgrades/') far.push(p + ' has another button: ' + old[0]);
    }
    await pg.goto(BASE + 'talent-planner/', { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.mp-c') && !!document.querySelector('.tree'))); const tr = await pg.evaluate(() => Math.round(document.querySelector('.tree').getBoundingClientRect().top + scrollY - document.getElementById('jjbar').offsetHeight));   // (both from under the line with Jun's sites, 27 Dec)
    if (tr > 844) far.push('talent-planner/: the first tree ' + tr);   // (since 26 Dec the first row is what other players of your class play, a build each; the trees still begin on the first screen)
    !far.length ? ok('answerfirst', BASE, Object.keys(ROW).length + ' pages at 390: the first useful row at most ' + Math.max(...Object.values(top)) + ' px down') : fail('answerfirst', BASE, far.join(', '));
    [...links].join() === 'Load my own prices' ? ok('answerfirst', BASE, 'your own prices: the same words everywhere') : fail('answerfirst', BASE, 'words: ' + [...links].join(', '));
    // the line opens and closes, and says what is on
    const T = [['tailoring-finder/', '#hideStuck', /stuck hidden/], ['enchants/', '#who [data-v="60"]', /level 60s/i], ['enchant-macros/', '#stats [data-stat="sta"], #stats button:nth-child(2)', /\w/], ['farm-finder/', '#chips button:nth-child(2)', /elites/i], ['item/', '[data-c="2"]', /Weapons/], ['recipe/', '[data-hb="2"]', /Vendor/], ['dungeons/', '', /Warrior/], ['level-route/', '', /Warrior/]], bad = [];
    for (const [p, sel, want] of T) {
      await pg.goto(BASE + p, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(() => !!document.querySelector('.ws-fb span') && document.querySelector('.ws-fb').offsetHeight >= 40 && document.querySelector('.ws-fb span').textContent.length > 2), 15000);
      const st = () => pg.evaluate(() => { const b = document.querySelector('.ws-fb'), rows = [...document.querySelectorAll('.ws-fb ~ *, .hq-frow:has(> .ws-fb) ~ .hq-frow')].filter(e => e.offsetHeight > 0).length; return { t: b.querySelector('span').textContent, x: b.getAttribute('aria-expanded'), rows }; });
      const a = await st(); await pg.click('.ws-fb'); const o = await st(); let t = o.t;
      if (sel) { await pg.evaluate(q => document.querySelector(q).click(), sel); await until(pg, async () => want.test(t = (await st()).t) && t !== a.t, 4000); }
      await pg.click('.ws-fb'); const c = await st();
      if (a.rows || !o.rows || c.rows || o.x !== 'true' || c.x !== 'false' || !want.test(t) || (sel && t === a.t)) bad.push(p + ' ' + JSON.stringify([a, o, t, c]));
    }
    !bad.length ? ok('answerfirst', BASE, T.length + ' pages: the settings line opens, closes and says what is on') : fail('answerfirst', BASE, bad.slice(0, 3).join(' | ')); await pg.context().close();
    // what you opened is open on your next visit (the line and the steps), and closed again once you closed it
    { const pm = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), see = [], cls = () => pm.evaluate(() => ['ws-fold-on', 'ws-how-on'].map(c => +document.documentElement.classList.contains(c)).join('')), go = async () => { await pm.goto(BASE + 'enchants/', { waitUntil: 'load' }); await until(pm, () => pm.evaluate(() => !!document.querySelector('.ws-how') && document.querySelector('.ws-how').offsetHeight > 0), 10000); see.push(await cls()); };
      await go(); await pm.click('.ws-fb'); await pm.click('.ws-how'); await go(); await pm.click('.ws-fb'); await pm.click('.ws-how'); await go(); await pm.context().close();
      see.join() === '00,11,00' ? ok('answerfirst', '/enchants/', 'opened Filters and How it works are open on the next visit') : fail('answerfirst', '/enchants/', 'next visit: ' + see.join()); }
    // Items: with nothing picked, what sells most a day (a made-up feed: bolts 90, a sword 7, arrows 900 stand last); a kind picked = highest item
    // level, and what only a vendor in our data has above every known drop comes last; a column head sorts by it
    { const now = Math.floor(Date.now() / 1000), day = Math.floor((now - 1577836800) / 86400), I = JSON.parse(fs.readFileSync(path.join(ROOT, 'item', 'data', 'index.json'), 'utf8')).i, SW = 2024, BO = 2996, AR = 2515, f = { [SW]: 7, [BO]: 90, [AR]: 900 }, ids = Object.keys(f);
      const bz = '#' + now + ',113,3\n' + ids.map(i => 'i,' + i + ',500,50,9').join('\n') + '\n', hr = ids.map(i => 'h,' + i + ',' + [6, 5, 4, 3, 2, 1, 0].map(b => (day - b) + ':500:500:50:1000:1:' + f[i] + (b ? '' : ':500:500:430:500')).join(';')), bh = '#' + now + ',113,3\n' + hr.join('\n') + '\n';
      const pi = await newPage(); await pi.route(/\/api\/(bliz|blizh|sfx)(\?|$)/, r => { const u = r.request().url(); return r.fulfill({ status: 200, contentType: 'text/plain', body: /blizh/.test(u) ? bh : /sfx/.test(u) ? '{}' : bz }); }); await pi.addInitScript(() => { Object.defineProperty(window, 'wsNoPrices', { get: () => false, set: () => {} }); });
      await pi.goto(BASE + 'item/', { waitUntil: 'load' }); const rd = () => pi.evaluate(() => ({ t: (document.querySelector('.hq-cnt') || {}).textContent || '', r: [...document.querySelectorAll('#hqList tbody tr')].filter(r => r.querySelector('a')).slice(0, 3).map(r => [r.querySelector('a').getAttribute('href').split('/')[2], (r.querySelector('td.so') || {}).textContent].join(':')), so: (document.querySelector('#hqList th[aria-sort="descending"] button') || {}).textContent }));
      let a; await until(pi, async () => /^Most traded now/.test((a = await rd()).t) && a.r.length > 1, 20000); const b2 = []; if (!/^Most traded now/.test(a.t) || a.r[0] !== BO + ':90' || a.r[1] !== SW + ':7' || a.r[2] !== AR + ':900') b2.push('opens with ' + JSON.stringify(a));
      await pi.click('[data-c="4"]'); await pi.waitForTimeout(300); const k = await rd(), top = Math.max(...Object.values(I).filter(v => v[8] & 35).map(v => v[3])); if (/Most traded/.test(k.t) || !/^Item level/.test(k.so) || I[k.r[0].split(':')[0]][3] > top) b2.push('Armor: ' + JSON.stringify(k));
      await pi.click('[data-c=""]'); await pi.click('#hqList th [data-s="pr"]'); await pi.waitForTimeout(300); const c2 = await rd(); if (!/^Price now/.test(c2.so)) b2.push('Price head: ' + JSON.stringify(c2)); await pi.context().close();
      !b2.length ? ok('answerfirst', '/item/', 'opens with what sells most a day; a kind picked: highest item level, doubtful ones last; a column head sorts by it') : fail('answerfirst', '/item/', b2.join(' | ')); }
    // a wide window shows every setting, no line and no "How it works"
    const wd = await newPage({ viewport: { width: 1440, height: 900 } }), wb = []; for (const p of ['tailoring-finder/', 'enchants/', 'item/', 'dungeons/', 'waylaid-crates/', 'level-route/']) { await wd.goto(BASE + p, { waitUntil: 'load' }); await wd.waitForTimeout(1500); if (await wd.evaluate(() => [...document.querySelectorAll('.ws-fb, .ws-how, .wc-go')].some(e => e.offsetHeight))) wb.push(p); }
    !wb.length ? ok('answerfirst', BASE, 'at 1440 all settings stay in sight') : fail('answerfirst', BASE, 'folded at 1440: ' + wb.join(', ')); await wd.context().close();
  }

  // ---- sides: every list of trainers and sellers has both sides, or says which side it is for; and the small places of 23 Dec (names cut on
  // the World map, words touching, a list wider than the phone, "Learn from" empty) ----
  console.log('sides: trainers and sellers for Horde and Alliance; the small places of 23 Dec');
  {
    const N = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/data/npcs.json'), 'utf8')).n, say = (p, bad, what) => bad.length ? fail('sides', '/' + p, bad.slice(0, 5).join(' | ')) : ok('sides', '/' + p, what);
    const open = async (p, o) => { const pg = await newPage(o && o.w ? { viewport: { width: o.w, height: 844 }, isMobile: o.w < 900, hasTouch: o.w < 900 } : {}); if (o && o.race) await pg.addInitScript(r => localStorage.setItem('wf-char', JSON.stringify({ race: r })), o.race); await pg.goto(BASE + p, { waitUntil: 'load' }); return pg; };
    {   // Demon trainer: every demon trainer of the game, by side (the Tremor Totem of that name has no picture: not a person)
      const pg = await open('demon-trainer/'), got = await pg.evaluate(() => [...document.querySelectorAll('#where [data-side] [data-npc]')].map(b => [b.dataset.npc, b.closest('[data-side]').dataset.side, b.textContent]));
      const want = Object.keys(N).filter(k => N[k][1] === 'Demon Trainer' && N[k][4]), bad = want.filter(k => !got.some(g => g[0] === k && g[1] === N[k][2])).map(k => 'missing: ' + N[k][0]).concat(got.filter(g => !N[g[0]] || N[g[0]][0] !== g[2]).map(g => 'not a trainer: ' + g[2]));
      if (!want.some(k => N[k][2] === 'A') || !want.some(k => N[k][2] === 'H')) bad.push('one side only'); await pg.context().close();
      for (const [r, s] of [[2, 'H'], [1, 'A']]) { const p2 = await open('demon-trainer/', { race: r }); const v = async () => (await p2.evaluate(() => [...document.querySelectorAll('#where > [data-side]')].filter(d => d.offsetHeight).map(d => d.dataset.side).join())); if (!await until(p2, async () => (await v()) === s, 5000)) bad.push('race ' + r + ' sees ' + await v()); await p2.context().close(); }
      say('demon-trainer/', bad, want.length + ' demon trainers, both sides; your side only once the site knows it');
    }
    {   // who the visitor is (23 Dec): the Orc Warrior that Dungeons, Level route and Gear upgrades open on is not you, a race you pick is
      const pg = await open('dungeons/'), bad = [], fac = () => pg.evaluate(() => window.WSNPC && WSNPC.fac()), go = async (p, sel) => { await pg.goto(BASE + p, { waitUntil: 'load' }); await until(pg, () => pg.evaluate(s => document.querySelectorAll(s).length > 0, sel), 15000); await pg.waitForTimeout(400); };
      for (const [p, sel] of [['dungeons/', '#race option'], ['gear-upgrades/', '#race option'], ['level-route/', '.stop']]) { await go(p, sel); await go('quest/783', '.hq-fly'); if (await fac()) bad.push('only opened ' + p + ' and is taken for ' + await fac()); }
      await pg.evaluate(() => localStorage.setItem('wf-char', '{"cls":"WARRIOR","spec":"arms","race":2,"level":10,"tailoring":0,"enchanting":0,"at":1}')); await go('quest/783', '.hq-fly'); if (await fac()) bad.push('the first pick an earlier visit kept still counts');
      const fly = await pg.evaluate(() => [...document.querySelectorAll('.hq-fly')].map(x => x.innerText.replace(/\s+/g, ' ')).join()); if (!/Stormwind/.test(fly) || /Flame Crest|\(H\)/.test(fly)) bad.push('an Alliance quest says ' + fly);
      await go('dungeons/', '#race option'); await pg.evaluate(() => { document.querySelectorAll('details').forEach(d => { d.open = true; }); }); await pg.selectOption('#race', 'Troll', { force: true }); await pg.selectOption('#race', 'Human', { force: true }); await go('quest/783', '.hq-fly'); if (await fac() !== 'A') bad.push('picked Human on Dungeons, taken for ' + await fac());
      await go('gear-upgrades/', '#race option'); await pg.selectOption('#race', '4', { force: true }); await go('quest/783', '.hq-fly'); if ((await pg.evaluate(() => (wsRace() || {}).name)) !== 'Night Elf') bad.push('picked Night Elf on Gear upgrades: ' + await pg.evaluate(() => localStorage.getItem('wf-char')));
      for (const p of ['dungeons/', 'gear-upgrades/']) {   // an Orc Warrior opens the list, finds the right race and leaves it
        await pg.evaluate(() => localStorage.clear()); await go(p, '#race option'); await pg.evaluate(() => { document.querySelectorAll('details').forEach(d => { d.open = true; }); }); await pg.focus('#race'); await pg.keyboard.press('Tab'); const no = await fac();
        await pg.focus('#race'); await pg.keyboard.press('Enter'); await pg.keyboard.press('Escape'); await pg.evaluate(() => document.activeElement.blur()); if (no || await fac() !== 'H') bad.push(p + ' the list opened and left on Orc: ' + no + ', then ' + await fac()); }
      for (const [id, f] of [[95, 'A'], [96, 'H'], [5, 'H'], [7, 'A']]) { await pg.evaluate(i => localStorage.setItem('wf-char', JSON.stringify({ race: i })), id); if (await fac() !== f) bad.push('race ' + id + ' is ' + await fac()); }
      say('dungeons/', bad.concat(pg.errs), 'only a race you picked counts as yours; High Order Skyborne are Alliance, Windshaper Skyborne Horde'); await pg.context().close();
      const c = await open('census/'); await until(c, () => c.evaluate(() => /Skyborne/.test(document.body.innerText)), 10000);
      const sk = await c.evaluate(() => [...document.querySelectorAll('.wh-gr')].map(e => [e.closest('th').title, e.className.replace('wh-gr ', '')]).filter(x => /Skyborne/.test(x[0]))); say('census/', sk.length === 2 && sk.every(([n, s]) => /^High Order/.test(n) === (s === 'a')) ? [] : [JSON.stringify(sk)], 'High Order Skyborne with the Alliance, Windshaper with the Horde'); await c.context().close();
      const pr = await newPage(); await pr.addInitScript(() => localStorage.setItem('wf-char', '{"race":8,"cls":"PRIEST","level":20}')); await pr.goto(BASE + 'priest-guide/', { waitUntil: 'load' }); await until(pr, () => pr.evaluate(() => /Trainer/.test((document.querySelector('.cg-now') || {}).innerText || '')), 10000);
      const tx = await pr.evaluate(() => document.querySelector('.cg-now').innerText); say('priest-guide/', /Hex of Weakness/.test(tx) && !/Touch of Weakness/.test(tx) ? [] : ['a level 20 Troll Priest does not see Hex of Weakness alone'], 'a Troll Priest sees the Troll spells'); await pr.context().close();
    }
    for (const race of [0, 2, 1]) {   // Enchants to learn: who teaches and sells each formula
      const pg = await open('enchants/', { race }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#rows td.wh').length > 100), 15000);
      const r = await pg.evaluate(() => [...document.querySelectorAll('#rows td.wh')].map(t => [t.innerText.replace(/\s+/g, ' '), [...t.querySelectorAll('[data-npc]')].map(n => n.dataset.npc)])), bad = [];
      const me = { 2: 'H', 1: 'A' }[race]; let n = 0;
      for (const [t, ids] of r) { if (!ids.length) continue; n++; const f = ids.map(i => (N[i] || [])[2] || 'AH'), only = /^(Horde|Alliance) only: /.exec(t);
        if (me && !only && f.some(x => !x.includes(me))) bad.push('the other side: ' + t); if (!me && !only && !(f.some(x => x.includes('H')) && f.some(x => x.includes('A')))) bad.push('one side: ' + t); if (/undefined|\bnull\b/.test(t)) bad.push(t); }
      const hint = await pg.evaluate(() => [...document.querySelectorAll('#rankHint [data-npc]')].map(x => x.dataset.npc)); if (!hint.length || hint.some(i => me && !N[i][2].includes(me)) || (!me && hint.length < 2)) bad.push('the next rank\'s trainer: ' + hint.map(i => N[i][0]).join(', '));
      if (n < 60) bad.push('only ' + n + ' formulas with a name'); say('enchants/', bad.concat(pg.errs), `${n} formulas, trainers and sellers for ${me === 'H' ? 'a Horde player' : me ? 'an Alliance player' : 'both sides'}`); await pg.context().close();
    }
    {   // Profession leveling: each rank's trainers
      const f = fs.readdirSync(path.join(__dirname, '../public/data')).find(x => /^profession-leveling-DATA-/.test(x)), t = fs.readFileSync(path.join(__dirname, '../public/data', f), 'utf8'), D = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); let n = 0; const bad = [];
      for (const k in D.profs) for (const s of D.profs[k].sections || []) if (s.trainers) { n++; if (!(s.trainers.horde || []).length || !(s.trainers.alliance || []).length) bad.push(k + ' ' + s.rank); }
      say('profession-leveling/', n < 20 ? ['only ' + n + ' ranks with trainers'] : bad, n + ' ranks, each with a trainer for both sides');
    }
    for (const w of [390, 1440]) {   // names on the World map reach past their continent into the sea: never cut there
      const pg = await open('world-map/', { w }); await until(pg, () => pg.evaluate(() => [...document.querySelectorAll('.gm-lb text')].filter(t => t.getAttribute('visibility') === 'visible').length > 8), 15000);
      const bad = await pg.evaluate(() => { const out = []; document.querySelectorAll('.gm-lb text').forEach(t => { if (t.getAttribute('visibility') !== 'visible') return; const r = t.getBoundingClientRect(); for (let s = t.ownerSVGElement; s && s.ownerSVGElement; s = s.ownerSVGElement) { const b = s.getBoundingClientRect(); if (getComputedStyle(s).overflow !== 'visible' && (r.right > b.right + 1 || r.left < b.left - 1 || r.bottom > b.bottom + 1)) out.push(t.textContent + ' cut'); } const m = t.closest('.wm-world, .gm-world').getBoundingClientRect(); if (r.left < m.left - 1 || r.right > m.right + 1) out.push(t.textContent + ' past the map'); }); return out; });
      say('world-map/ @' + w, bad, 'every zone name is whole'); await pg.context().close();
    }
    {   // words never touch the tag or picture before them
      const gap = async (p, w, a, b, wait) => { const pg = await open(p, { w }); await until(pg, () => pg.evaluate(q => document.querySelectorAll(q).length > 0, wait || a), 15000); const r = await pg.evaluate(([a, b]) => [...document.querySelectorAll(a)].map(e => { const li = e.closest('li'), n = li && li.querySelector(b); if (!n) return null; const g = document.createRange(); g.selectNodeContents(n); return Math.round([...g.getClientRects()].reduce((m, q) => Math.min(m, q.left), 1e4) - e.getBoundingClientRect().right); }).filter(x => x !== null), [a, b]); await pg.context().close(); return r; };
      for (const [p, w, a, b, what] of [['waylaid-crates/', 390, '.wc-hl .hd-bk', '.wc-npc', 'tags'], ['dungeons/', 390, '.loot li:not(.lh) > img', '.it', 'loot icons'], ['dungeons/', 1440, '.loot li:not(.lh) > img', '.it', 'loot icons']]) { const g = await gap(p, w, a, b); say(p + ' @' + w, !g.length ? ['no ' + what] : g.filter(x => x < 6).map(x => x + 'px'), g.length + ' ' + what + ' with room before the words'); }
    }
    for (const w of [360, 390]) {   // Recipes on a phone: four columns, no wider than the page
      const pg = await open('recipe/', { w }); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#hqList tbody tr').length > 50), 15000);
      const r = await pg.evaluate(() => { document.querySelectorAll('#hqList td.pr, #hqList td.pf').forEach(t => { t.innerHTML = '<span class="coin">−10<i class="g"></i> 83<i class="s"></i></span>'; }); return [document.querySelector('#hqList table').getBoundingClientRect().right, document.querySelector('#hqList').getBoundingClientRect().right].map(Math.round); });
      say('recipe/ @' + w, r[0] > r[1] ? [`the list ends at ${r[0]}, the page at ${r[1]}`] : [], 'the list fits'); await pg.context().close();
    }
    {   // Recipes: "Learn from" always says something, and trainer recipes say Trainer
      const pg = await open('recipe/'); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#hqList tbody tr').length > 50), 15000);
      const e = await pg.evaluate(() => [...document.querySelectorAll('#hqList tbody tr')].filter(t => !t.querySelector('td.hw').innerText.trim()).map(t => t.querySelector('td.nm').innerText)); say('recipe/', e.map(x => x + ': empty'), '"Learn from" is never empty'); await pg.context().close();
    }
    {   // Items: opens with what a player can get; the switch and the search show the rest and say so
      const pg = await open('item/'), S = () => pg.evaluate(() => ({ n: +[...document.querySelectorAll('.hq-cnt b')].find(b => /^[\d,.\s]+$/.test(b.textContent)).textContent.replace(/\D/g, ''), t: document.querySelector('.hq-cnt').innerText, no: document.querySelectorAll('#hqList .hd-ns').length })); await until(pg, () => pg.evaluate(() => document.querySelectorAll('#hqList tbody tr').length > 50), 15000);
      const I = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/item/data/index.json'), 'utf8')).i, all = Object.values(I).filter(v => !v[12]).length, src = Object.values(I).filter(v => v[8] & ~128 && !v[12]).length, a = await S(); await pg.click('[data-ns]'); const b = await S(); await pg.click('[data-ns]');
      await pg.fill('#hqFlt .hq-find input', 'Warglaive of Azzinoth'); await until(pg, async () => (await S()).n < 5, 5000); const c = await S(), bad = [];
      if (a.n !== src || a.no || !/items with a known source/.test(a.t)) bad.push(`opens with ${a.n} (${src} have a source), ${a.no} without: ${a.t}`); if (b.n !== all || !/Hide items with no known source/.test(b.t)) bad.push(`the switch shows ${b.n} of ${all}`); if (!c.n || c.no !== c.n) bad.push(`search: ${c.n} found, ${c.no} say "No known source"`);
      say('item/', bad, `${a.n} items with a source, all ${b.n} with the switch; the search finds every one`); await pg.context().close();
    }
    {   // Sell spare mats without bags: its button opens the files panel
      const pg = await open('sell-spare-mats/'); const got = await until(pg, () => pg.evaluate(() => { const b = document.querySelector('.smload'); return !!b && b.offsetHeight >= 28; }), 10000); if (got) await pg.click('.smload'); await pg.waitForTimeout(300);
      say('sell-spare-mats/', got && await pg.evaluate(() => { const p = document.getElementById('wsPop'); return !!p && !p.hidden; }) ? [] : ['no button that opens the files panel'], 'Load game files opens the files panel'); await pg.context().close();
    }
  }

  await browser.close(); if (srv) srv.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails.length ? `\n${fails.length} problem(s):\n` + fails.join('\n') : '\nAll site checks passed.');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
