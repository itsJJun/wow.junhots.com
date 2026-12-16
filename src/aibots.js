// AI crawlers kept off the site (Jun 16 Dec: "AI search results may show my website, just not read it, like you can't
// read Wowhead"). Blocked: AI TRAINING crawlers and USER-ASKED readers (ChatGPT-User, Claude-User, Perplexity-User,
// MistralAI-User, DuckAssistBot, Meta-ExternalFetcher: an AI reading a page for someone). Allowed: AI SEARCH indexers
// (OAI-SearchBot, Claude-SearchBot, PerplexityBot, YouBot), so AI search results still list and link the site.
// Cloudflare's zone setting matches: Search Allow, Training "Disallow AI Training", Agent Block.
// One list for both places:
//   public/robots.txt asks them to stay out (scripts/build_site.py reads the names below), and on the routes the Worker
//   runs for (quest, item, recipe, census pages, /api) it answers 403 to any request whose User-Agent has one of the
//   names in it (src/index.js). Plain static pages skip the Worker (free plan request cap), so there robots.txt is it.
//   Search engines (Googlebot, Bingbot...) and link previews (Discord, Slack, X, facebookexternalhit) are not on it. Google-Extended and Applebot-Extended only exist in robots.txt (Google and Apple read pages with their
//   normal search bots and check robots.txt to see if the page may train AI); the rest also show in the User-Agent.
// One quoted name per line: build_site.py reads this list with a plain pattern.
export const AI_BOTS = [
  'GPTBot',
  'ChatGPT-User',
  'Claude-User',
  'Perplexity-User',
  'MistralAI-User',
  'DuckAssistBot',
  'Meta-ExternalFetcher',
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
