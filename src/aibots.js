// AI TRAINING crawlers and scrapers kept off the site (Jun 16 Dec: "the way Wowhead does"). AI search and
// user-asked reading stay allowed (ChatGPT-User, OAI-SearchBot, Claude-User, Claude-SearchBot, PerplexityBot,
// Perplexity-User, DuckAssistBot, MistralAI-User, YouBot, Meta-ExternalFetcher), so AI answers can still read a page
// when someone asks and link to it. Cloudflare's zone setting matches: Search Allow, Training Block, Agents Allow.
// One list for both places:
//   public/robots.txt asks them to stay out (scripts/build_site.py reads the names below), and on the routes the Worker
//   runs for (quest, item, recipe, census pages, /api) it answers 403 to any request whose User-Agent has one of the
//   names in it (src/index.js). Plain static pages skip the Worker (free plan request cap), so there robots.txt is it.
//   Search engines (Googlebot, Bingbot...) and link previews (Discord, Slack, X, facebookexternalhit) are not on it. Google-Extended and Applebot-Extended only exist in robots.txt (Google and Apple read pages with their
//   normal search bots and check robots.txt to see if the page may train AI); the rest also show in the User-Agent.
// One quoted name per line: build_site.py reads this list with a plain pattern.
export const AI_BOTS = [
  'GPTBot',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
  'Bytespider',
  'Amazonbot',
  'Meta-ExternalAgent',
  'FacebookBot',
  'cohere-ai',
  'cohere-training-data-crawler',
  'Diffbot',
  'AI2Bot',
  'Ai2Bot-Dolma',
  'PanguBot',
  'Timpibot',
  'omgili',
  'omgilibot',
  'ImagesiftBot',
  'img2dataset',
  'Kangaroo Bot',
  'Webzio-Extended',
  'Scrapy',
  'iaskspider/2.0',
  'ICC-Crawler',
  'Sidetrade indexer bot',
  'VelenPublicWebCrawler',
  'FriendlyCrawler',
  'ISSCyberRiskCrawler',
];

const TOKENS = AI_BOTS.map(b => b.toLowerCase().split('/')[0]);

// true = this request comes from one of the AI bots above. /robots.txt is always answered, so they can read the rules.
export function aiBot(request, pathname) {
  if (pathname === '/robots.txt') return false;
  const ua = (request.headers.get('user-agent') || '').toLowerCase();
  return !!ua && TOKENS.some(t => ua.includes(t));
}

export function aiBotAnswer() {
  return new Response('AI crawlers and scrapers are not allowed on this site. See /robots.txt.\n', {
    status: 403,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}
