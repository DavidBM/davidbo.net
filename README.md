# davidbo.net

Personal site for David Bonet (Basel, Switzerland).

Static HTML, CSS and raw WebGL2 with zero build step and zero external libraries. The hero stage lazily loads one of 11 interactive WebGL2 figures on load (relativity, minimal surfaces, optical caustics and dispersion, spacetime geometry, dynamical systems, 10,000-node GPU Paxos sync and GPU graph routing).

## Local preview

```sh
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080` (use `?fig=paxos-gpu` or `?fig=1..11` to open a specific figure directly).

## Page counter

No cookies, no IP addresses, no visitor IDs. `count.js` sends the page and the referrer, `functions/hit.js` adds one to a daily counter in Cloudflare D1, and `/stats` shows the numbers behind a password. A visit is a page view that did not come from another page of this site.

Bots mostly do not run JavaScript, so `functions/_middleware.js` counts them on the server and `functions/_bots.js` sorts them: someone asked an AI, AI search, AI crawlers, search engines, link previews and the rest. They are never in the people numbers. It trusts the name a bot gives, so a bot that copies a real browser perfectly still counts as a person.

It does nothing until the Pages project has a D1 binding called `DB` and a secret called `STATS_PASSWORD`. The table creates itself on the first view. Opening `/stats` stops that browser from being counted.

Tag a link with `?ref=hn` to see it on its own line.

```sh
npx wrangler pages dev . --d1 DB --binding STATS_PASSWORD=test
```
