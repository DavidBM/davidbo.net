// Who is asking for the page: a known bot, an unknown bot, or a person (null).
// It goes by what the visitor says about itself, so a bot can lie.
const GROUPS = {
  'ai-answer': ['ChatGPT-User', 'Claude-User', 'Perplexity-User', 'MistralAI-User', 'Google-Agent', 'Gemini-Deep-Research',
    'Amzn-User', 'cohere-ai', 'Diffbot-User', 'ExaUser', 'Kimi-User', 'kagi-fetcher', 'DuckAssistBot', 'meta-externalfetcher'],
  'ai-search': ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'MistralAI-Index', 'Amzn-SearchBot', 'ExaSearchBot', 'GrokBot', 'YouBot'],
  'ai-crawl': ['GPTBot', 'ClaudeBot', 'anthropic-ai', 'meta-externalagent', 'FacebookBot', 'Amazonbot', 'CCBot', 'Bytespider',
    'TikTokSpider', 'DoubaoBot', 'GoogleOther', 'Google-CloudVertexBot', 'cohere-training-data-crawler', 'MistralAI-Training',
    'DeepSeekBot', 'QwenBot', 'TongyiBot', 'Hunyuan', 'ERNIEBot', 'KimiBot', 'PanguBot', 'AI2Bot', 'Diffbot', 'ICC-Crawler'],
  search: ['Googlebot', 'Google-InspectionTool', 'bingbot', 'BingPreview', 'DuckDuckBot', 'Applebot', 'YandexBot', 'Baiduspider',
    'Bravebot', 'Qwantbot', 'SeznamBot', 'PetalBot', 'Sogou', 'archive.org_bot'],
  preview: ['TelegramBot', 'Twitterbot', 'facebookexternalhit', 'LinkedInBot', 'Slackbot', 'Slack-ImgProxy', 'Discordbot', 'WhatsApp',
    'redditbot', 'Pinterestbot', 'Mastodon', 'Bluesky', 'SkypeUriPreview', 'Iframely', 'Embedly'],
};
const KNOWN = Object.entries(GROUPS).flatMap(([group, names]) => names.map(name => [name.toLowerCase(), name, group]));

export function bot(request, isPage = true) {
  const agent = request.headers.get('user-agent') || '';
  const lower = agent.toLowerCase();
  const known = KNOWN.find(([key]) => lower.includes(key));
  if (known) return { name: known[1], group: known[2] };

  // Unknown, but it says bot. Cubot is a phone brand.
  const named = agent.match(/[\w.-]*(?:bot|crawl|spider|scrap|headless|monitor|preview)[\w.-]*/i);
  if (named && !/^cubot/i.test(named[0])) return { name: named[0].slice(0, 40), group: 'other' };

  // Scripts and libraries: curl, python-requests, Go-http-client, feed readers.
  if (!/^(mozilla|opera)\//i.test(agent)) return { name: agent.match(/^[\w.-]+/)?.[0].slice(0, 40) || 'No name', group: 'other' };

  // Every current browser sends Sec-Fetch-Mode over HTTPS. Most scripts dressed as Chrome do not.
  if (isPage && !request.headers.has('sec-fetch-mode')) return { name: 'Pretends to be a browser', group: 'other' };
  return null;
}
