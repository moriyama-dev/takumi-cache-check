// Makes the pictures for the store listings in store/images/:
//
//   en/ and ja/screenshot-1..5.png  1280x800   both stores
//   icon-128.png                     128x128   Chrome Web Store (16 px of padding, as it asks)
//   logo-300.png                     300x300   Edge Add-ons
//   promo-small.png                  440x280   both stores
//   promo-large.png                 1400x560   both stores (Chrome calls it "marquee")
//
// The popup in them is the real one, at work on a made-up site.
// Run "npm run build" first.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEMO_COOKIE, DEMO_HOST, PAGES, startDemoSite } from './lib/demo-site.mjs';
import { check, closePopup, launch, openPopup, pause, settled, until } from './lib/drive.mjs';
import { iconPng } from './make-icons.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'store', 'images');

// As in popup.css.
const POPUP_WIDTH = 360;

const dataUrl = (png) => `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
const ICON = dataUrl(iconPng(512));

const TEXT = {
  en: {
    hit: [
      'See what your visitors get',
      'Signed in, you are always sent past the cache. This asks for the page again the way a new visitor would.',
    ],
    reason: [
      'Not cached? Read why',
      'On WordPress with the Takumi Edge Cache plugin, you get the reason in plain words.',
    ],
    hint: [
      'Know where to look next',
      'When WordPress allows caching and Cloudflare still does not do it, a hint points at the setting.',
    ],
    purge: [
      'Purge the page, and be sure',
      'One click purges the page you are on. Then it is checked again, to see that the old copy is gone.',
    ],
    toolbar: [
      'Status at a glance',
      'Turn it on for the sites you run. The toolbar button does the rest.',
    ],
    badges: {
      hit: 'From the cache',
      stale: 'From the cache, expired copy',
      miss: 'From your server this time',
      reason: 'Not cached',
    },
  },
  ja: {
    hit: [
      '訪問者への届き方が分かる',
      'ログイン中の自分には、いつもキャッシュを通らないページが届きます。初めて来た人と同じ条件で取り直して確かめます。',
    ],
    reason: [
      'キャッシュされない理由が分かる',
      'Takumi Edge Cache プラグインを入れた WordPress なら、理由を言葉で表示します。',
    ],
    hint: [
      '次に見る場所が分かる',
      'WordPress が許可しているのに Cloudflare がキャッシュしないとき、確認する設定を案内します。',
    ],
    purge: [
      'パージして、消えたことまで確認',
      '開いているページをその場でパージ。もう一度取り直して、古いコピーが消えたかを確かめます。',
    ],
    toolbar: ['ひと目で分かる', '自分のサイトでオンにすると、ツールバーのボタンに状態が出ます。'],
    badges: {
      hit: 'キャッシュから',
      stale: 'キャッシュから（期限切れ）',
      miss: '今回はサーバーから',
      reason: 'キャッシュされていない',
    },
  },
};

/** A copy that already has access to the site: a script cannot answer the browser's question. */
function copyWithAccess() {
  const copy = mkdtempSync(join(tmpdir(), 'cache-check-'));
  cpSync(DIST, copy, { recursive: true });
  const path = join(copy, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.host_permissions = [`http://${DEMO_HOST}/*`];
  writeFileSync(path, JSON.stringify(manifest));
  return copy;
}

async function takePictures(language) {
  const site = await startDemoSite(language);
  const copy = copyWithAccess();
  const shots = {};
  const badges = {};
  try {
    const visit = async (session, tab, name, act) => {
      await tab.goto(site.address(name));
      const page = dataUrl(await tab.screenshot());
      const popup = await openPopup(session, tab);
      if (act) await act(popup);
      // The top part is enough: the picture ends before the popup does.
      const height = await popup.evaluate(() => Math.min(document.body.offsetHeight, 480));
      const picture = dataUrl(
        await popup.screenshot({ clip: { x: 0, y: 0, width: POPUP_WIDTH, height } }),
      );
      const address = await popup.$eval('#address', (element) => element.textContent);
      await closePopup(popup);
      return { page, popup: picture, address };
    };
    const withSession = async (folder, work) => {
      const session = await launch(folder, language, [
        ...site.browserArgs,
        '--force-device-scale-factor=2',
      ]);
      try {
        const tab = await session.browser.newPage();
        await tab.setViewport({ width: 900, height: 720, deviceScaleFactor: 2 });
        await work(session, tab);
        check(session.problems.length === 0, session.problems.join('\n'));
      } finally {
        await session.browser.close();
      }
    };

    await withSession(DIST, async (session, tab) => {
      for (const name of ['hit', 'reason', 'hint']) shots[name] = await visit(session, tab, name);
      await session.browser.setCookie(DEMO_COOKIE);
      shots.purge = await visit(session, tab, 'purge', async (popup) => {
        await popup.click('#purge');
        await pause(300);
        await settled(popup);
        await popup.evaluate(() => document.activeElement?.blur());
      });
    });

    await withSession(copy, async (session, tab) => {
      const readBadge = () =>
        session.worker.evaluate(async () => {
          const [{ id: tabId }] = await chrome.tabs.query({ active: true });
          const text = await chrome.action.getBadgeText({ tabId });
          const colour = await chrome.action.getBadgeBackgroundColor({ tabId });
          return text && { text, colour: `rgb(${colour.slice(0, 3)})` };
        });
      for (const name of ['stale', 'miss', 'reason', 'hit']) {
        await tab.goto(site.address(name));
        badges[name] = await until(`the badge on ${PAGES[name]}`, readBadge);
      }
      shots.toolbar = await visit(session, tab, 'hit');
      shots.toolbar.badge = badges.hit;
    });
    return { shots, badges };
  } finally {
    site.close();
    rmSync(copy, { recursive: true, force: true });
  }
}

const FONT = `"Noto Sans CJK JP","Noto Sans",system-ui,sans-serif`;

function frame(width, height, body, language = 'en') {
  return `<!doctype html><html lang="${language}"><meta charset="utf-8"><style>
  *{box-sizing:border-box}
  html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}
  body{position:relative;font-family:${FONT};background:#144d3f;color:#fff}
  :lang(ja){word-break:auto-phrase}
  .copy{position:absolute;left:64px;top:0;width:470px;height:100%;display:flex;flex-direction:column;justify-content:center}
  .copy h1{margin:0;font-size:52px;line-height:1.15;font-weight:700;text-wrap:balance}
  .copy h1:lang(ja){font-size:46px;line-height:1.3}
  .copy p{margin:24px 0 0;font-size:25px;line-height:1.5;color:#d5e6df}
  .window{position:absolute;left:590px;top:52px;width:760px;height:800px;border-radius:14px 0 0 0;overflow:hidden;background:#fffdf9;box-shadow:0 24px 70px rgba(0,0,0,.4)}
  .bar{display:flex;align-items:center;height:62px;padding:0 16px 0 20px;width:690px;background:#e6eae8}
  .address{flex:1;height:36px;padding:0 18px;border-radius:18px;background:#fff;color:#33403b;font-size:17px;line-height:36px}
  .button{position:relative;width:34px;height:34px;margin:0 14px 0 20px}
  .button img{width:34px;height:34px;display:block}
  .badge{position:absolute;right:-9px;bottom:-7px;padding:0 4px;border-radius:4px;font-size:13px;line-height:17px;font-weight:600;color:#fff}
  .page{display:block;width:760px}
  .popup{position:absolute;border-radius:12px 12px 0 0;box-shadow:0 14px 50px rgba(0,0,0,.45);display:block}
  ul{list-style:none;margin:34px 0 0;padding:0;font-size:23px}
  li{display:flex;align-items:center;gap:20px;margin-top:16px}
  li span{flex:none;width:70px;border-radius:7px;text-align:center;font-size:20px;line-height:34px;font-weight:600;outline:1.5px solid rgba(255,255,255,.55)}
  </style>${body}</html>`;
}

function screenshot(language, name, shot, badges) {
  const [title, sentence] = TEXT[language][name];
  // Large, as the stores show these at half size. The switch for the toolbar
  // is further down in the popup, so that one has to be a little smaller.
  const width = Math.round(POPUP_WIDTH * (name === 'toolbar' ? 1.5 : 1.68));
  const badge = shot.badge
    ? `<span class="badge" style="background:${shot.badge.colour}">${shot.badge.text}</span>`
    : '';
  const legend =
    name === 'toolbar'
      ? `<ul>${Object.entries(TEXT[language].badges)
          .map(
            ([key, meaning]) =>
              `<li><span style="background:${badges[key].colour}">${badges[key].text}</span>${meaning}</li>`,
          )
          .join('')}</ul>`
      : '';
  return frame(
    1280,
    800,
    `<div class="copy"><h1>${title}</h1><p>${sentence}</p>${legend}</div>
     <div class="window"><div class="bar"><div class="address">${shot.address}</div>
       <div class="button"><img src="${ICON}">${badge}</div></div>
       <img class="page" src="${shot.page}"></div>
     <img class="popup" src="${shot.popup}" style="width:${width}px;top:122px;left:${1256 - width}px">`,
    language,
  );
}

function promo(width, height, size, gap) {
  return frame(
    width,
    height,
    `<div style="height:100%;background:#bfe3cf;color:#144d3f;display:flex;align-items:center;justify-content:center;gap:${gap}px">
       <img src="${ICON}" style="width:${size}px">
       <div style="font-size:${Math.round(size * 0.36)}px;line-height:1.12;font-weight:700">Takumi<br>Cache Check</div></div>`,
  );
}

const languages = Object.keys(TEXT);
const taken = await Promise.all(languages.map(takePictures));

const { browser } = await launch(DIST);
try {
  const canvas = await browser.newPage();
  const save = async (file, width, height, html, omitBackground = false) => {
    await canvas.setViewport({ width, height, deviceScaleFactor: 1 });
    await canvas.setContent(html, { waitUntil: 'load' });
    mkdirSync(dirname(join(OUT, file)), { recursive: true });
    writeFileSync(join(OUT, file), await canvas.screenshot({ omitBackground }));
    console.log(`store/images/${file}`);
  };
  for (const [index, language] of languages.entries()) {
    const { shots, badges } = taken[index];
    for (const [at, name] of ['hit', 'reason', 'hint', 'purge', 'toolbar'].entries()) {
      const html = screenshot(language, name, shots[name], badges);
      await save(`${language}/screenshot-${at + 1}.png`, 1280, 800, html);
    }
  }
  await save('promo-small.png', 440, 280, promo(440, 280, 104, 20));
  await save('promo-large.png', 1400, 560, promo(1400, 560, 250, 54));
  await save(
    'icon-128.png',
    128,
    128,
    // The drawing itself leaves 3% free on each side; 102 px makes it 96 px wide.
    `<body style="margin:0"><img src="${ICON}" style="position:absolute;left:13px;top:13px;width:102px">`,
    true,
  );
} finally {
  await browser.close();
}
writeFileSync(join(OUT, 'logo-300.png'), iconPng(300));
console.log('store/images/logo-300.png');
