// The picture a link shows when it is shared (Discord, X, WhatsApp): public/assets/og/<page>.jpg, one card per page.
//   python3 -m http.server -d public 8787   (or any server of public/)
//   BASE=http://127.0.0.1:8787 node scripts/og.cjs [page ...]
// Name and icon come from the page's own head, so a renamed page only needs a new run. No prices or counts on a card: a
// shared link stays for years. Until 23 Dec these were screenshots: 36 days old prices, and an empty page for Sell spare mats.
// A page takes its card by <meta property="og:image">: check-site's `share` block looks that both are there and fit.
const path = require('path');
const CARDS = {   // page: [art, what you get in one line, name when it should differ from the page's own, icon when the page's head has none]
  'gear-upgrades': ['warrior-fury', 'Every upgrade, and how to get it'],
  'talent-planner': ['mage-arcane', 'Plan your points, share the build'],
  'level-route': ['shaman-enhancement', 'Every quest in order, for your class', 0, '/assets/icons/inv_misc_map_01.webp'],
  dungeons: ['warlock-destruction', 'Maps, bosses, drops and quests'],
  quest: ['priest-holy', 'Every quest, each step on a map'],
  item: ['paladin-protection', 'Where it drops, what it costs today'],
  camping: ['cooking', 'The best buffs for your class and level'],
  rares: ['hunter-marksmanship', 'Every spot, and what only they drop'],
  'world-map': ['map', 'Flights, boats, trainers and quests'],
  'profession-leveling': ['engineering', 'The cheapest way from 1 to 300'],
  enchants: ['enchanting', 'Which formulas to get first', 'Enchants'],
  'enchant-macros': ['enchanting', 'Copy a macro, enchant with one click'],
  recipe: ['alchemy', 'Cost, profit and how to learn it'],
  'gathering-map': ['herbalism', 'Every herb and ore, zone by zone'],
  'waylaid-crates': ['cooking', 'The cheapest crate to fill today'],
  'auction-house': ['rogue-combat', 'Every price, new every hour'],
  'tailoring-finder': ['blacksmithing', 'The crafts that make gold today'],
  'mat-timing': ['tailoring', 'Buy materials now, or wait'],
  'sell-spare-mats': ['leatherworking', 'What your bags can sell, and where'],
  'vendor-flips': ['rogue-subtlety', 'Buy cheap, sell for more'],
  'farm-finder': ['druid-bear', 'The best gold per kill for you'],
  'warlock-guide': ['warlock-demonology', 'What to do at every level, as an Orc', 'Warlock leveling guide'],
  'demon-trainer': ['warlock-affliction', 'Which grimoires to buy, and when', 'Warlock demons'],
  'hunter-guide': ['hunter-survival', 'What to do at every level'], 'paladin-guide': ['paladin-retribution', 'What to do at every level'],
  'druid-guide': ['druid-feral', 'What to do at every level'], 'warrior-guide': ['warrior-protection', 'What to do at every level'],
  'mage-guide': ['mage-frost', 'What to do at every level'], 'rogue-guide': ['rogue-assassination', 'What to do at every level'],
  'shaman-guide': ['shaman-elemental', 'What to do at every level'], 'priest-guide': ['priest-shadow', 'What to do at every level'],
  'class-spells': ['priest-discipline', 'What each rank does and costs', 'Class spells'],
  'hunter-pets': ['hunter-beastmastery', 'Every beast, and what it can learn'],
  census: ['paladin-holy', 'Every class and race, level by level', 'Who plays Forever'],
  setup: ['shaman-restoration', 'Load your character into every tool'],
  updates: ['druid-balance', 'What is new on jjWoW'],
};
module.exports = { CARDS };
if (require.main === module) (async () => {
  const { chromium } = require('playwright');
  const BASE = (process.env.BASE || 'http://127.0.0.1:8787').replace(/\/$/, ''), pick = process.argv.slice(2), out = path.join(__dirname, '..', 'public/assets/og');
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1200, height: 630 } });
  let map = '';
  for (const p of Object.keys(CARDS).filter(p => !pick.length || pick.includes(p))) {
    const [art, line, name, icon] = CARDS[p];
    if (art === 'map' && !map) {   // the World map itself, without its buttons
      const m = await b.newPage({ viewport: { width: 1600, height: 900 } }); await m.goto(BASE + '/world-map/', { waitUntil: 'load' }); await m.waitForTimeout(4000);
      await m.addStyleTag({ content: '.wm-world text, .gm-zbtn, .wm-map button { display: none !important; }' }); await m.waitForTimeout(300);   // (names are too small for a chat)
      const c = await m.locator('.wm-map, #wmMap, canvas').first().screenshot({ type: 'png' }); map = 'data:image/png;base64,' + c.toString('base64'); await m.close();
    }
    await pg.goto(BASE + '/' + p + '/', { waitUntil: 'load' }); await pg.waitForTimeout(400);
    const h = await pg.evaluate(() => { const r = document.querySelector('.ws-ph') || document, i = r.querySelector('img'); return { t: r.querySelector('h1').textContent.trim(), i: i ? i.getAttribute('src') : '', logo: (document.querySelector('.ws-brand .ws-word, .ws-brand svg') || {}).outerHTML || '' }; });
    const prof = !/-/.test(art) && art !== 'map', bg = art === 'map' ? map : `/assets/${prof ? 'prof-art' : 'char/scene'}/${art}.webp`;
    await pg.goto(BASE + '/404.html'); await pg.setContent(`<!doctype html><base href="${BASE}/"><style>
      @font-face { font-family: M; src: url(/assets/fonts/marcellus.woff2); } @font-face { font-family: I; src: url(/assets/fonts/inter.woff2); font-weight: 100 900; }
      body { --jj: #4fa8e2; margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #0f0c0a; color: #f3e6c8; position: relative; font-family: I, sans-serif; }
      .a { position: absolute; background: url("${bg}") ${prof ? 'right -10px top 40px / 760px auto' : art === 'map' ? '0% 45% / 1260px auto' : 'right top / auto 118%'} no-repeat; inset: 0; filter: ${prof ? 'brightness(2.35) contrast(1.28) saturate(1.15)' : art === 'map' ? 'brightness(1.15)' : 'brightness(1.12)'}; }
      .s { position: absolute; inset: 0; background: linear-gradient(90deg, #0f0c0a ${prof ? '30%' : art === 'map' ? '34%' : '8%'}, #0f0c0acc ${art === 'map' ? '56%' : '42%'}, #0f0c0a00 ${art === 'map' ? '72%' : '78%'}), linear-gradient(0deg, #0f0c0a 0, #0f0c0a00 34%)${prof ? ', radial-gradient(520px 420px at 108% 38%, #ff9a3a70, #ff9a3a00)' : ''}; }
      .l { position: absolute; left: 72px; top: 62px; height: 54px; } .l svg { height: 54px; width: auto; display: block; }
      .m { position: absolute; left: 72px; bottom: 74px; width: 860px; }
      .m img { width: 104px; height: 104px; border-radius: 50%; display: block; box-shadow: 0 0 0 3px #0f0c0a, 0 0 0 6px #b8894d; margin: 0 0 34px 6px; background: #1a1510; }
      h1 { font: 400 84px/1.04 M, serif; margin: 0 0 20px; white-space: nowrap; text-shadow: 0 2px 14px #000a; }
      p { margin: 0; white-space: nowrap; font-size: 40px; line-height: 1.3; color: #d9c9a6; text-shadow: 0 1px 10px #000; }</style>
      <div class="a"></div><div class="s"></div><div class="l">${h.logo}</div><div class="m">${icon || h.i ? `<img src="${(icon || h.i).replace('/medium/', '/large/')}">` : ''}<h1>${name || h.t}</h1><p>${line}</p></div>`, { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(250);
    await pg.screenshot({ path: path.join(out, p + '.jpg'), type: 'jpeg', quality: 80 }); console.log(p);
  }
  await b.close();
})();
