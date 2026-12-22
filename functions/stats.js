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

const table = (title, head, rows) => `<section><h2>${title}</h2>${rows.length ? `<table>
<thead><tr><th scope="col">${head}</th><th scope="col">Visits</th><th scope="col">Views</th></tr></thead>
<tbody>${rows.map(r => `<tr><th scope="row">${esc(r.name)}</th><td>${r.visits}</td><td>${r.views}</td></tr>`).join('')}</tbody></table>`
  : '<p>Nothing yet.</p>'}</section>`;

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
  const by = (name, where = "kind = 'view'", order = 'visits DESC, views DESC') => env.DB.prepare(
    `SELECT ${name} AS name, SUM(visits) AS visits, SUM(views) AS views FROM hits
     WHERE day >= ?1 AND ${where} GROUP BY 1 ORDER BY ${order} LIMIT 60`).bind(since);

  let results;
  try {
    results = await env.DB.batch([
      by("'all'"),
      by('day', undefined, 'day DESC'),
      by("CASE ref WHEN '' THEN 'Direct or unknown' ELSE ref END", "kind = 'view' AND visits > 0"),
      by('source', "kind = 'view' AND source <> ''"),
      by('page'),
      by("page || ' → ' || target", "kind = 'click'"),
      by("CASE country WHEN '' THEN '?' ELSE country END"),
    ]);
  } catch (error) {
    if (!/no such table/.test(String(error))) throw error;
    results = Array(7).fill({ results: [] });
  }
  const [all, daily, refs, sources, pages, clicks, countries] = results.map(r => r.results);
  const total = all[0] || { visits: 0, views: 0 };

  const clickRows = clicks.length ? `<table><thead><tr><th scope="col">Link</th><th scope="col">Clicks</th></tr></thead><tbody>${
    clicks.map(r => `<tr><th scope="row">${esc(r.name)}</th><td>${r.views}</td></tr>`).join('')}</tbody></table>` : '<p>Nothing yet.</p>';

  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Stats · davidbo.net</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/style.css">
<style>section{display:block;padding:1.75rem 0}section h2{font-size:1.5rem}section h2::before{display:none}table{margin:.8rem 0 0;max-width:46rem}
th[scope=row]{overflow-wrap:anywhere}td:nth-child(n),thead th:nth-child(n+2){font:.9em/1.5 var(--mono);text-align:right;padding-inline:1em 0;width:6rem}
dl{grid-template-columns:repeat(2,1fr)}nav [aria-current]{font-weight:700}</style>
<script>try{localStorage.setItem('nocount','1')}catch{}</script></head><body>
<header><a class="brand" href="/">davidbo.net</a><nav aria-label="Period">${
    [1, 14, 30, 90, 365].map(d => `<a href="/stats?days=${d}"${d === days ? ' aria-current="page"' : ''}>${d === 1 ? 'Today' : `${d} days`}</a>`).join('')}</nav></header>
<main><dl><div><dt>Visits</dt><dd>${total.visits}</dd></div><div><dt>Page views</dt><dd>${total.views}</dd></div></dl>
<p class="metrics-meta">Days are UTC. This browser is no longer counted.</p>
${table('Where they came from', 'Referrer', refs)}${table('Tagged links', '?ref= or utm_source', sources)}
${table('Pages', 'Page', pages)}<section><h2>Clicks</h2>${clickRows}</section>
${table('Countries', 'Country', countries)}${table('Days', 'Day', daily)}</main></body></html>`, {
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
      'x-robots-tag': 'noindex', 'referrer-policy': 'same-origin',
    },
  });
}
