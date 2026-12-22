// Counts bots. Most of them never run JavaScript, so count.js cannot see them.
// People go straight through and are counted by count.js. _routes.json lists where this runs.
import { bot } from './_bots.js';
import { count } from './_hits.js';

export async function onRequest({ request, env, next, waitUntil }) {
  const response = await next();
  const page = new URL(request.url).pathname;
  if (env.DB && request.method === 'GET' && page !== '/stats' && (response.status === 200 || response.status === 304)) {
    const who = bot(request, !/\.\w+$/.test(page));
    if (who) waitUntil(count(env.DB, { kind: 'bot', page: page.slice(0, 80), target: who.name, source: who.group }));
  }
  return response;
}
