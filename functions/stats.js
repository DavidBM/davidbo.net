// Private numbers page. Closed (404) until STATS_PASSWORD is set in Cloudflare.
const esc = value => String(value).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const digest = value => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));

async function allowed(request, password) {
  const [scheme, code] = (request.headers.get('authorization') || '').split(' ');
  if (scheme !== 'Basic' || !code) return false;
  let given;
  try { given = atob(code).split(':').slice(1).join(':'); } catch { return false; }
  // Hash both sides so the comparison always runs over the same length.
  const [a, b] = await Promise.all([digest(given), digest(password)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

const GROUPS = {
  'ai-answer': 'Someone asked an AI', 'ai-search': 'AI search', 'ai-crawl': 'AI crawler',
  search: 'Search engine', preview: 'Link preview', other: 'Other bot',
};

// columns: [heading, row => value]; the first one is the row's name.
const table = (title, columns, rows) => `<section><h2>${title}</h2>${rows.length ? `<table>
<thead><tr>${columns.map(([name]) => `<th scope="col">${name}</th>`).join('')}</tr></thead>
<tbody>${rows.map(row => `<tr>${columns.map(([, value], i) => (i ? `<td>${esc(value(row))}</td>` : `<th scope="row">${esc(value(row))}</th>`)).join('')}</tr>`).join('')}</tbody></table>`
  : '<p>Nothing yet.</p>'}</section>`;
const people = heading => [[heading, r => r.name], ['Visits', r => r.visits], ['Views', r => r.views]];

export async function onRequestGet({ request, env, next }) {
  if (!env.DB || !env.STATS_PASSWORD) return next();
  if (!await allowed(request, env.STATS_PASSWORD)) {
    return new Response('Password needed.', {
      status: 401,
      headers: { 'www-authenticate': 'Basic realm="stats", charset="UTF-8"', 'cache-control': 'no-store' },
    });
  }

  const asked = Number(new URL(request.url).searchParams.get('days'));
  const days = [1, 14, 30, 90, 365].includes(asked) ? asked : 14;
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const by = (name, where = "kind = 'view'", order = 'visits DESC, views DESC', extra = '') => env.DB.prepare(
    `SELECT ${name} AS name, SUM(visits) AS visits, SUM(views) AS views ${extra} FROM hits
     WHERE day >= ?1 AND ${where} GROUP BY 1 ORDER BY ${order} LIMIT 60`).bind(since);
  const sum = (as, where) => `, SUM(CASE WHEN ${where} THEN views ELSE 0 END) AS ${as}`;
  const AI = "kind = 'bot' AND source LIKE 'ai-%'";
  const split = sum('seen', "kind = 'view'") + sum('ai', AI) + sum('bots', "kind = 'bot' AND source NOT LIKE 'ai-%'");

  let results;
  try {
    results = await env.DB.batch([
      by("'all'", '1', 'views', split),
      by('day', '1', 'day DESC', split),
      by("CASE ref WHEN '' THEN 'Direct or unknown' ELSE ref END", "kind = 'view' AND visits > 0"),
      by('source', "kind = 'view' AND source <> ''"),
      by('page'),
      by("page || ' → ' || target", "kind = 'click'"),
      by("CASE country WHEN '' THEN '?' ELSE country END"),
      by('target', "kind = 'bot'", 'views DESC', ', MIN(source) AS source'),
      by('page', "kind = 'bot'", 'ai DESC, views DESC', sum('answer', "source = 'ai-answer'") + sum('ai', AI)),
    ]);
  } catch (error) {
    if (!/no such table/.test(String(error))) throw error;
    results = Array(9).fill({ results: [] });
  }
  const [all, daily, refs, sources, pages, clicks, countries, bots, botPages] = results.map(r => r.results);
  const total = all[0] || { visits: 0, seen: 0, ai: 0, bots: 0 };

  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Stats · davidbo.net</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/style.css">
<style>section{display:block;padding:1.75rem 0}section h2{font-size:1.5rem}section h2::before{display:none}table{margin:.8rem 0 0;max-width:46rem}
th[scope=row]{overflow-wrap:anywhere}td:nth-child(n),thead th:nth-child(n+2){font:.9em/1.5 var(--mono);text-align:right;padding-inline:1em 0}
nav [aria-current]{font-weight:700}</style>
<script>try{localStorage.setItem('nocount','1')}catch{}</script></head><body>
<header><a class="brand" href="/">davidbo.net</a><nav aria-label="Period">${
    [1, 14, 30, 90, 365].map(d => `<a href="/stats?days=${d}"${d === days ? ' aria-current="page"' : ''}>${d === 1 ? 'Today' : `${d} days`}</a>`).join('')}</nav></header>
<main><dl><div><dt>Visits from people</dt><dd>${total.visits}</dd></div><div><dt>Pages people viewed</dt><dd>${total.seen}</dd></div>
<div><dt>Pages AI bots fetched</dt><dd>${total.ai}</dd></div><div><dt>Pages other bots fetched</dt><dd>${total.bots}</dd></div></dl>
<p class="metrics-meta">Days are UTC. This browser is no longer counted. Bots are never in the people numbers.</p>
${table('Where people came from', people('Referrer'), refs)}
${table('Tagged links', people('?ref= or utm_source'), sources)}
${table('What people read', people('Page'), pages)}
${table('What people clicked', [['Link', r => r.name], ['Clicks', r => r.views]], clicks)}
${table('Countries', people('Country'), countries)}
${table('Bots', [['Name', r => r.name], ['Type', r => GROUPS[r.source] || r.source], ['Requests', r => r.views]], bots)}
${table('What bots read', [['Page', r => r.name], ['Asked an AI', r => r.answer], ['All AI', r => r.ai], ['All bots', r => r.views]], botPages)}
${table('Days', [['Day', r => r.name], ['Visits', r => r.visits], ['Views', r => r.seen], ['AI', r => r.ai], ['Bots', r => r.bots]], daily)}
</main></body></html>`, {
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
      'x-robots-tag': 'noindex', 'referrer-policy': 'same-origin',
    },
  });
}
