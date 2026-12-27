// The made-up site in the store pictures: a bakery on example.com, behind a
// pretend Cloudflare. The extension runs for real; only the site is invented.

import { createServer } from 'node:http';

export const DEMO_HOST = 'example.com';
export const DEMO_COOKIE = { name: 'demo', value: 'admin', domain: DEMO_HOST, path: '/' };

const ORIGIN = `http://${DEMO_HOST}`;
const PURGE = '/wp-admin/admin-post.php';
const ALLOW = 'cache; type=singular; ttl=86400';

export const PAGES = {
  hit: '/blog/rye-bread/',
  reason: '/contact/',
  hint: '/about/',
  purge: '/opening-hours/',
  miss: '/menu/',
  stale: '/map/',
};

const WORDS = {
  en: { site: 'Harbour Bakery', title: 'Fresh bread, every morning', bar: 'Harbour Bakery' },
  ja: { site: 'みなとベーカリー', title: '毎朝、焼きたてのパンを', bar: 'みなとベーカリー' },
};

function render(language, adminBar) {
  const { site, title, bar } = WORDS[language];
  const cards = ['#f3d9b1', '#e8c9a0', '#d9e4d3']
    .map((colour) => `<div><i style="background:${colour}"></i><b></b><b class="short"></b></div>`)
    .join('');
  return `<!doctype html><html lang="${language}"><meta charset="utf-8"><title>${site}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;font:18px/1.6 system-ui,"Noto Sans CJK JP",sans-serif;color:#33291f;background:#fffdf9}
  #wpadminbar{display:flex;gap:26px;padding:7px 20px;background:#1d2327;color:#f0f0f1;font-size:14px}
  #wpadminbar a{color:inherit;text-decoration:none} #wpadminbar ul{display:none}
  header{padding:20px 40px;font-size:22px;font-weight:700;border-bottom:1px solid #eee3d3}
  main{padding:34px 40px} h1{margin:0 0 22px;font-size:38px;line-height:1.25}
  .hero{height:210px;border-radius:14px;background:linear-gradient(120deg,#e9c691,#c98f55)}
  .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin-top:28px}
  i{display:block;height:130px;border-radius:12px} b{display:block;height:12px;margin-top:14px;border-radius:6px;background:#ece3d6}
  .short{width:60%}
</style>${adminBar ? `<div id="wpadminbar"><span>${bar}</span>${adminBar}</div>` : ''}
<header>${site}</header><main><h1>${title}</h1><div class="hero"></div><div class="cards">${cards}</div></main></html>`;
}

export async function startDemoSite(language) {
  let purged = false;
  let justPurged = false;

  const cloudflare = (status, word, more = {}) => ({
    server: 'cloudflare',
    'cf-ray': 'a701a9502dffff1d-YYZ',
    'cf-cache-status': status,
    'x-takumi-edge-cache': word,
    ...more,
  });
  const answers = {
    [PAGES.hit]: [28, cloudflare('HIT', ALLOW, { age: '7200' })],
    [PAGES.reason]: [410, cloudflare('BYPASS', 'bypass; reason=set-cookie')],
    [PAGES.hint]: [380, cloudflare('DYNAMIC', ALLOW)],
    [PAGES.miss]: [390, cloudflare('MISS', ALLOW)],
    [PAGES.stale]: [31, cloudflare('UPDATING', ALLOW, { age: '90000' })],
  };

  const server = createServer((req, res) => {
    const url = new URL(req.url, ORIGIN);
    const admin = (req.headers.cookie ?? '').includes(`${DEMO_COOKIE.name}=${DEMO_COOKIE.value}`);
    const reply = (wait, headers, adminBar) =>
      setTimeout(() => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...headers });
        res.end(render(language, adminBar));
      }, wait);

    if (url.pathname === PURGE && admin) {
      purged = true;
      justPurged = true;
      res.writeHead(302, { location: `${ORIGIN}${PAGES.purge}` });
      res.end();
    } else if (url.pathname === PAGES.purge && admin) {
      const href = `${ORIGIN}${PURGE}?action=tkedgecache_purge_url&amp;url=${encodeURIComponent(ORIGIN + PAGES.purge)}&amp;_wpnonce=a1b2c3d4e5`;
      const said = justPurged ? ': purged' : '';
      justPurged = false;
      reply(
        120,
        cloudflare('DYNAMIC', 'bypass; reason=logged-in'),
        `<div id="wp-admin-bar-tkedgecache"><a class="ab-item" href="#">Edge Cache${said}</a>
         <ul><li id="wp-admin-bar-tkedgecache-purge-url"><a class="ab-item" href="${href}">Purge this page</a></li></ul></div>`,
      );
    } else if (url.pathname === PAGES.purge) {
      if (purged) reply(400, cloudflare('MISS', ALLOW));
      else reply(28, cloudflare('HIT', ALLOW, { age: '10800' }));
    } else if (url.pathname in answers) {
      reply(...answers[url.pathname]);
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    address: (name) => ORIGIN + PAGES[name],
    /** Has the browser find example.com here, and accept that it has no certificate. */
    browserArgs: [
      `--host-resolver-rules=MAP ${DEMO_HOST} 127.0.0.1:${server.address().port}`,
      '--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable',
    ],
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
