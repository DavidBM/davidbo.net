// Counts page views without cookies or IDs. The other half is functions/hit.js.
(() => {
  try { if (localStorage.getItem('nocount')) return; } catch {}
  if (navigator.webdriver) return;
  const page = location.pathname.replace(/\.html$/, '').replace(/^\/index$/, '/').toLowerCase();
  const send = hit => navigator.sendBeacon?.('/hit', JSON.stringify({ page, ...hit }));

  // A reload or the back button is not a new view.
  if (performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
    const query = new URLSearchParams(location.search);
    send({ kind: 'view', ref: document.referrer, source: query.get('ref') || query.get('utm_source') || '' });
  }

  // Emails and links that leave the site.
  addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.protocol === 'mailto:') {
      send({ kind: 'click', target: `email: ${url.searchParams.get('subject') || 'no subject'}` });
    } else if (/^https?:$/.test(url.protocol) && url.host !== location.host) {
      send({ kind: 'click', target: url.host + url.pathname });
    }
  });
})();
