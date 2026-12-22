// Page views and clicks from people, sent by count.js.
// No cookies, no IP address, no browser fingerprint. Bots are counted in _middleware.js.
// A visit is a view that did not come from another page of this site.
import { bot } from './_bots.js';
import { count } from './_hits.js';

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

export async function onRequestPost({ request, env, waitUntil }) {
  const done = new Response(null, { status: 204 });
  const here = new URL(request.url);
  if (!env.DB || request.headers.get('origin') !== here.origin || bot(request)) return done;

  let hit;
  try {
    hit = JSON.parse((await request.text()).slice(0, 2000));
  } catch {
    return done;
  }
  if (!hit || !['view', 'click'].includes(hit.kind) || !/^\/[a-z0-9/-]{0,79}$/.test(hit.page)) return done;

  // Where they came from: the site and page, never the query string.
  let ref = '';
  let inside = false;
  try {
    const from = new URL(hit.ref);
    inside = from.host === here.host;
    if (!inside && /^https?:$/.test(from.protocol)) {
      ref = (from.host.replace(/^www\./, '') + from.pathname.replace(/\/$/, '')).slice(0, 160);
    }
  } catch {}

  waitUntil(count(env.DB, {
    kind: hit.kind,
    page: hit.page,
    target: text(hit.target, 120),
    ref,
    source: text(hit.source, 40).toLowerCase().replace(/[^a-z0-9._-]/g, ''),
    country: text(request.cf?.country, 2),
    visit: hit.kind === 'view' && !inside ? 1 : 0,
  }));
  return done;
}
