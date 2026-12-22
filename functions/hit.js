// Page counter. No cookies, no IP address, no browser fingerprint, no row per visitor.
// One row per day, page and referrer, with two numbers in it: views and visits.
// A visit is a view that did not come from another page of this site.
const KINDS = new Set(['view', 'click']);
const TABLE = `CREATE TABLE IF NOT EXISTS hits (
  day TEXT NOT NULL, kind TEXT NOT NULL, page TEXT NOT NULL, target TEXT NOT NULL,
  ref TEXT NOT NULL, source TEXT NOT NULL, country TEXT NOT NULL,
  views INTEGER NOT NULL, visits INTEGER NOT NULL,
  PRIMARY KEY (day, kind, page, target, ref, source, country)
) WITHOUT ROWID`;
const ADD = `INSERT INTO hits VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8)
  ON CONFLICT DO UPDATE SET views = views + 1, visits = visits + ?8`;

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

export async function onRequestPost({ request, env, waitUntil }) {
  const done = new Response(null, { status: 204 });
  const here = new URL(request.url);
  if (!env.DB || request.headers.get('origin') !== here.origin) return done;

  let hit;
  try {
    hit = JSON.parse((await request.text()).slice(0, 2000));
  } catch {
    return done;
  }
  if (!hit || !KINDS.has(hit.kind) || !/^\/[a-z0-9/-]{0,79}$/.test(hit.page)) return done;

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

  const isVisit = hit.kind === 'view' && !inside ? 1 : 0;
  const source = text(hit.source, 40).toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const add = () => env.DB.prepare(ADD).bind(
    new Date().toISOString().slice(0, 10), hit.kind, hit.page, text(hit.target, 120),
    ref, source, text(request.cf?.country, 2), isVisit,
  ).run();

  waitUntil(add().catch(async error => {
    if (!/no such table/.test(String(error))) throw error;
    await env.DB.prepare(TABLE).run();
    await add();
  }).catch(error => console.error('hit not counted', String(error))));
  return done;
}
