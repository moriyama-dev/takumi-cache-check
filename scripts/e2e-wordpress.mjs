// The purge button against the real thing: WordPress with the Takumi Edge
// Cache plugin, instead of a page that imitates its admin bar.
//
// Needs a throwaway site made by bin/dev-site.sh of that plugin, which answers
// the plugin's calls to the Cloudflare API locally and writes them to a log.
// This script puts a pretend Cloudflare in front of it: it keeps what the
// plugin allows, and drops what the log says was purged.
//
//   WP_CONTAINER=<container> WP_PORT=<port> WP_PASSWORD=<password of admin> \
//     node scripts/e2e-wordpress.mjs
//
// The site must use http://127.0.0.1:<EDGE_PORT> as its address (default 18095).

import { execFileSync } from 'node:child_process';
import { createServer, request } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  check,
  closePopup,
  keepPicture,
  launch,
  openPopup,
  pause,
  readPopup,
  settled,
} from './lib/drive.mjs';

const { WP_CONTAINER, WP_PORT, WP_PASSWORD, EDGE_PORT = '18095' } = process.env;
check(WP_CONTAINER && WP_PORT && WP_PASSWORD, 'set WP_CONTAINER, WP_PORT and WP_PASSWORD');

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const base = `http://127.0.0.1:${EDGE_PORT}`;
const LOG = '/var/www/html/wp-content/tec-api.log';

const kept = new Map();
let linesRead = 0;

function applyPurges() {
  let log = '';
  try {
    log = execFileSync('docker', ['exec', WP_CONTAINER, 'cat', LOG], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    // Nothing was purged yet.
  }
  const lines = log.split('\n').filter(Boolean);
  for (const line of lines.slice(linesRead)) {
    const { path, mode, body } = JSON.parse(line);
    if (mode !== 'ok' || !path.endsWith('/purge_cache')) continue;
    if (body?.files) for (const url of body.files) kept.delete(new URL(url).pathname);
    else kept.clear();
  }
  linesRead = lines.length;
}

// The same conditions as the Cache Rule on the plugin's settings screen.
const covered = (path, cookie) =>
  !/\.\w+$/.test(path) &&
  !path.startsWith('/wp-admin/') &&
  !path.startsWith('/wp-json/') &&
  !/wordpress_logged_in_|wp-postpass_|comment_author_/.test(cookie);

const edge = createServer((req, res) => {
  const url = new URL(req.url, base);
  const eligible = req.method === 'GET' && covered(url.pathname, req.headers.cookie ?? '');
  if (eligible) applyPurges();
  const copy = eligible && !url.search ? kept.get(url.pathname) : undefined;
  if (copy) {
    const age = Math.floor((Date.now() - copy.at) / 1000);
    res.writeHead(200, { ...copy.headers, 'cf-cache-status': 'HIT', age: String(age) });
    res.end(copy.body);
    return;
  }
  const onward = request(
    { host: '127.0.0.1', port: WP_PORT, path: req.url, method: req.method, headers: req.headers },
    (answer) => {
      const chunks = [];
      answer.on('data', (chunk) => chunks.push(chunk));
      answer.on('end', () => {
        const body = Buffer.concat(chunks);
        const { 'cloudflare-cdn-cache-control': order = '', ...headers } = answer.headers;
        delete headers['transfer-encoding'];
        Object.assign(headers, { server: 'cloudflare', 'cf-ray': 'a701a9502dffff1d-YYZ' });
        let status = 'DYNAMIC';
        if (eligible) {
          status = /max-age=[1-9]/.test(order) ? 'MISS' : 'BYPASS';
          if (status === 'MISS') kept.set(url.pathname, { at: Date.now(), headers, body });
        }
        res.writeHead(answer.statusCode, { ...headers, 'cf-cache-status': status });
        res.end(body);
      });
    },
  );
  onward.on('error', () => res.writeHead(502).end());
  req.pipe(onward);
});
await new Promise((resolve) => edge.listen(Number(EDGE_PORT), '127.0.0.1', resolve));

let passed = 0;
function same(actual, expected, what) {
  check(actual === expected, `${what}: expected "${expected}", got "${actual}"`);
  passed += 1;
  console.log(`  ok  ${what}`);
}

const session = await launch(DIST);
try {
  const { browser, problems } = session;
  const tab = await browser.newPage();
  const press = async (popup, id) => {
    await popup.click(id);
    await pause(300);
    await settled(popup);
    return readPopup(popup);
  };

  await tab.goto(`${base}/hello-world/`);
  let popup = await openPopup(session, tab);
  let seen = await readPopup(popup);
  same(seen.headline, "Comes from Cloudflare's cache", 'a post, seen by a visitor');
  same(/^Cache this page for /.test(seen.plugin), true, `the plugin says: ${seen.plugin}`);
  same('purge' in seen, false, 'no purge button for a visitor');
  await closePopup(popup);

  await tab.goto(`${base}/?s=hello`);
  popup = await openPopup(session, tab);
  seen = await readPopup(popup);
  same(seen.plugin, 'Do not cache: the address contains a "?"', 'a search');
  await closePopup(popup);

  await tab.goto(`${base}/wp-login.php`);
  await tab.$eval('#user_login', (input) => (input.value = 'admin'));
  await tab.$eval('#user_pass', (input, value) => (input.value = value), WP_PASSWORD);
  await Promise.all([tab.waitForNavigation(), tab.click('#wp-submit')]);
  same(new URL(tab.url()).pathname, '/wp-admin/', 'signed in');

  await tab.goto(`${base}/hello-world/`);
  popup = await openPopup(session, tab);
  seen = await readPopup(popup);
  same('purge' in seen, true, 'the button found the link in the real admin bar');
  same(seen.headline, "Comes from Cloudflare's cache", 'visitors still get the cached copy');

  kept.get('/hello-world/').at -= 3_600_000;
  seen = await press(popup, '#purge');
  same(seen['purge-result'], 'Purged. Visitors get the new version from now on.', 'purge');
  same(seen.headline, 'Came from your server this time', 'visitors get a new copy');
  await keepPicture(popup, 'wordpress-purged');
  seen = await press(popup, '#again');
  same(seen.headline, "Comes from Cloudflare's cache", 'and the next one is cached');
  await closePopup(popup);

  same(problems.join('\n'), '', 'no errors in the extension');
  console.log(`all ${passed} checks passed`);
} catch (error) {
  console.error(`FAILED after ${passed} checks: ${error.stack ?? error}`);
  process.exitCode = 1;
} finally {
  await session.browser.close();
  edge.closeAllConnections();
  edge.close();
}
