// A small site behind a pretend Cloudflare, in one server.
//
// The "edge" keeps pages, counts their age, lets signed-in people through to
// the server and forgets a page when it is purged, and reports all that in
// cf-cache-status the way Cloudflare was seen to do it. The "server" behaves
// like WordPress with the Takumi Edge Cache plugin.

import { createServer } from 'node:http';

export const ADMIN_COOKIE = 'wordpress_logged_in_test=admin';
const NONCE = 'a1b2c3d4e5';

const ALLOW = 'cache; type=singular; ttl=86400';

export async function startFakeEdge() {
  const cache = new Map();
  const requests = [];
  let base = '';
  let notice = '';
  // How the next purge goes: ok, failed (Cloudflare refuses), ignored
  // (reported as done, but nothing happens) or expired (the nonce is too old).
  let purgeMode = 'ok';

  const adminBar = (path, href = purgeHref(path)) => {
    const said = notice;
    notice = '';
    return `<div id="wpadminbar"><ul><li id="wp-admin-bar-tkedgecache">
      <a class="ab-item" href="#">Edge Cache${said ? `: ${said}` : ''}</a><ul>
      <li id="wp-admin-bar-tkedgecache-purge-url"><a class="ab-item" href="${href.replaceAll('&', '&amp;')}">Purge this page</a></li>
      </ul></li></ul></div>`;
  };
  const purgeHref = (path, origin = base) =>
    `${origin}/wp-admin/admin-post.php?action=tkedgecache_purge_url&url=${encodeURIComponent(base + path)}&_wpnonce=${NONCE}`;

  const html = (title, extra = '') =>
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title>
<style>body{font:18px/1.6 system-ui,sans-serif;max-width:40em;margin:3em auto}</style>
<h1>${title}</h1><p>Rendered at ${Date.now()}</p>${extra}</html>`;

  const server = createServer((req, res) => {
    const url = new URL(req.url, base);
    const cookie = req.headers.cookie ?? '';
    const admin = cookie.includes(ADMIN_COOKIE);
    requests.push({ path: url.pathname, cookie, mode: req.headers['sec-fetch-mode'] ?? '' });

    const send = (status, headers, body) => {
      res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', ...headers });
      res.end(body);
    };
    const edge = (status, more = {}) => ({
      server: 'cloudflare',
      'cf-ray': 'a701a9502dffff1d-YYZ',
      ...(status ? { 'cf-cache-status': status } : {}),
      ...more,
    });
    const plugin = (word) => ({ 'x-takumi-edge-cache': word, 'cache-control': 'max-age=0' });

    if (url.pathname === '/wp-admin/admin-post.php') {
      const path = new URL(url.searchParams.get('url')).pathname;
      if (!admin || url.searchParams.get('_wpnonce') !== NONCE || purgeMode === 'expired') {
        send(403, edge('DYNAMIC'), html('The link you followed has expired.'));
        return;
      }
      if (purgeMode === 'ok') cache.delete(path);
      notice = purgeMode === 'failed' ? 'purge failed' : 'purged';
      res.writeHead(302, { location: base + path, ...edge('DYNAMIC') });
      res.end();
      return;
    }

    // Signed-in people never touch the cache.
    if (admin && url.pathname.startsWith('/cached/')) {
      send(
        200,
        edge('DYNAMIC', plugin('bypass; reason=logged-in')),
        html('Hello world', adminBar(url.pathname)),
      );
      return;
    }

    if (url.pathname.startsWith('/cached/')) {
      const kept = cache.get(url.pathname);
      if (kept) {
        const age = Math.floor((Date.now() - kept.at) / 1000);
        send(200, edge('HIT', { age: String(age), ...plugin(ALLOW) }), kept.body);
        return;
      }
      const body = html('Hello world');
      cache.set(url.pathname, { at: Date.now(), body });
      send(200, edge('MISS', plugin(ALLOW)), body);
      return;
    }

    const answers = {
      '/no-rule/': [200, edge('DYNAMIC', plugin(ALLOW))],
      '/overruled/': [200, edge('BYPASS', plugin(ALLOW))],
      '/no-proxy/': [200, { server: 'Apache', ...plugin(ALLOW) }],
      '/vary/': [200, edge('BYPASS', { ...plugin('bypass; reason=vary'), vary: 'Cookie' })],
      '/new-reason/': [200, edge('BYPASS', plugin('bypass; reason=solar-flare'))],
      '/plain/': [200, { server: 'Apache' }],
      '/challenge/': [403, edge('', { 'cf-mitigated': 'challenge' })],
      '/missing/': [404, edge('BYPASS', plugin('bypass; reason=not-found'))],
      // A page may not get a script of its own past this, but the check must work.
      '/strict/': [
        200,
        edge('HIT', { age: '7200', 'content-security-policy': "default-src 'none'" }),
      ],
    };
    if (url.pathname in answers) {
      send(...answers[url.pathname], html(url.pathname));
      return;
    }
    if (url.pathname === '/members/' && !admin) {
      res.writeHead(302, { location: `${base}/plain/`, ...edge('') });
      res.end();
      return;
    }
    if (url.pathname === '/members/') {
      send(200, edge('DYNAMIC'), html('Members'));
      return;
    }
    if (url.pathname === '/forged/') {
      // A page that tries to have the extension open an address of its choice.
      const forged = `${base}/wp-admin/admin-post.php?action=delete_everything&url=${encodeURIComponent(`${base}/forged/`)}&_wpnonce=1`;
      send(200, edge('HIT', { age: '5' }), html('Forged', adminBar('/forged/', forged)));
      return;
    }
    if (url.pathname === '/app/') {
      // A page with a service worker that answers everything by itself.
      send(
        200,
        edge('HIT', { age: '42' }),
        html(
          'App',
          `<script>navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(() => { document.title = 'ready'; });</script>`,
        ),
      );
      return;
    }
    if (url.pathname === '/sw.js') {
      send(
        200,
        { 'content-type': 'text/javascript' },
        `self.addEventListener('install', () => self.skipWaiting());
         self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));
         self.addEventListener('fetch', (event) => event.respondWith(new Response('<title>from the worker</title>', { headers: { 'content-type': 'text/html' } })));`,
      );
      return;
    }
    send(404, {}, 'not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;

  return {
    base,
    requests,
    setPurgeMode: (mode) => (purgeMode = mode),
    /** Makes a kept copy look older than it is. */
    ageBy: (path, seconds) => (cache.get(path).at -= seconds * 1000),
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
