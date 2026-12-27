// End-to-end check: load dist/ into a real browser, open pages of a small site
// behind a pretend Cloudflare, click the toolbar button, and read the popup.
//
//   npm run build && npm run e2e                 all groups, side by side
//   npm run e2e -- purge toolbar                 only these (verdicts, purge,
//                                                toolbar, japanese)
//
// The browser comes from CHROME_PATH, or from .cache/browsers (see README).
// Runs entirely offline against pages served from 127.0.0.1.

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
  until,
} from './lib/drive.mjs';
import { ADMIN_COOKIE, startFakeEdge } from './lib/fake-edge.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const words = (language) => {
  const messages = JSON.parse(
    readFileSync(join(DIST, '_locales', language, 'messages.json'), 'utf8'),
  );
  return (key) => messages[key].message;
};
const en = words('en');
const ja = words('ja');

/** Counts what was confirmed, so that a group that checks nothing stands out. */
class Tally {
  passed = 0;
  same = (actual, expected, what) =>
    this.holds(actual === expected, `${what}: expected "${expected}", got "${actual}"`);
  holds = (condition, what) => {
    check(condition, what);
    this.passed += 1;
  };
}

async function signIn(browser) {
  const [name, value] = ADMIN_COOKIE.split('=');
  await browser.setCookie({ name, value, domain: '127.0.0.1', path: '/' });
}

async function look(session, tab, address, picture) {
  await tab.goto(address);
  const popup = await openPopup(session, tab);
  const seen = await readPopup(popup);
  if (picture) await keepPicture(popup, picture);
  return { popup, seen };
}

/** What each kind of answer looks like, without any access to the site. */
async function checkVerdicts(site, { same, holds }) {
  const session = await launch(DIST);
  const { browser, problems } = session;
  try {
    console.log(`browser: ${await browser.version()}`);
    const tab = await browser.newPage();

    // The visit itself put the page into the cache, so the check finds it.
    let { popup, seen } = await look(session, tab, site.base + '/cached/first/', 'hit');
    same(seen.headline, en('outcomeHit'), 'cached page');
    holds(/^HIT · answered in [\d,]+ ms$/.test(seen.facts), `facts: ${seen.facts}`);
    same(seen.plugin, 'Cache this page for 24 hours', 'word of the plugin');
    holds(!('hint' in seen), 'no hint when all is well');
    holds(!('purge' in seen), 'no purge button for a visitor');
    same(seen['purge-help'], en('purgeHelp'), 'how to get the purge button');
    holds(!('own-row' in seen), 'no claim about a page load that was not seen');
    holds(!(await popup.$eval('#toolbar', (box) => box.checked)), 'the switch starts off');
    holds(
      (await popup.$eval('#report', (link) => link.href)).startsWith(
        'https://github.com/moriyama-dev/takumi-cache-check/issues/new?body=',
      ),
      'report link',
    );
    await closePopup(popup);
    // Opening the popup gave access to this tab for the moment. With the switch
    // off, the button must stay blank all the same.
    await tab.goto(`${site.base}/cached/second/`);
    await pause(600);
    same(
      await session.worker.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true });
        const { length } = Object.keys(await chrome.storage.session.get());
        return `"${await chrome.action.getBadgeText({ tabId: tab.id })}", ${length} noted`;
      }),
      '"", 0 noted',
      'nothing on the button while the switch is off',
    );

    const cases = [
      ['/no-rule/', 'outcomeUncovered', 'hintNoRule'],
      ['/overruled/', 'outcomeRefused', 'hintOverruled'],
      ['/no-proxy/', 'outcomeDirect', 'hintNoProxy'],
      ['/vary/', 'outcomeRefused', null],
      ['/plain/', 'outcomeDirect', null],
      ['/challenge/', 'outcomeSilent', null],
      ['/missing/', 'outcomeRefused', null],
      ['/strict/', 'outcomeHit', null],
    ];
    const results = {};
    for (const [path, headline, hint] of cases) {
      ({ popup, seen } = await look(session, tab, site.base + path, path.replaceAll('/', '')));
      same(seen.headline, en(headline), path);
      same(seen.hint, hint ? en(hint) : undefined, `${path} hint`);
      results[path] = seen;
      await closePopup(popup);
    }
    same(results['/vary/'].plugin, `Do not cache: ${en('reasonVary')}`, 'reason');
    same(results['/plain/'].plugin, en('pluginAbsent'), 'site without the plugin');
    holds(!('purge-help' in results['/plain/']), 'no talk of purging on other sites');
    same(results['/challenge/'].detail, en('challenged'), 'security challenge');
    holds(results['/missing/'].facts.endsWith('HTTP status 404'), 'status of a missing page');
    same(results['/strict/'].detail, 'Your server was not asked. This copy is 2 hours old.', 'age');

    ({ popup, seen } = await look(session, tab, site.base + '/new-reason/'));
    same(seen.plugin, 'Do not cache: solar-flare', 'a reason from a later version of the plugin');
    await closePopup(popup);

    // The page's own service worker answers every request; the check must
    // still reach the site.
    await tab.goto(`${site.base}/app/`);
    await until('the service worker of the page', async () => (await tab.title()) === 'ready');
    popup = await openPopup(session, tab);
    seen = await readPopup(popup);
    same(seen.headline, en('outcomeHit'), 'page with a service worker');
    holds(seen.detail.includes('42 seconds'), 'age from the site, not from the worker');
    await closePopup(popup);
    await tab.evaluate(async () => {
      for (const one of await navigator.serviceWorker.getRegistrations()) await one.unregister();
    });

    await tab.goto('chrome://version/');
    popup = await openPopup(session, tab);
    seen = await readPopup(popup);
    same(seen.headline, en('unsupported'), 'browser page');
    holds(!('actions' in seen) && !('toolbar-row' in seen), 'nothing to press on a browser page');
    await closePopup(popup);

    same(problems.join('\n'), '', 'errors in the extension');
  } finally {
    await browser.close();
  }
}

/** Purging as a signed-in administrator. */
async function checkPurge(site, { same, holds }) {
  const session = await launch(DIST);
  const { browser, problems } = session;
  try {
    await signIn(browser);
    const tab = await browser.newPage();
    const path = '/cached/post/';
    const purge = async (popup) => {
      await popup.click('#purge');
      await pause(300);
      await settled(popup);
      return readPopup(popup);
    };

    site.requests.length = 0;
    let { popup, seen } = await look(session, tab, site.base + path);
    same(seen.headline, en('outcomeStored'), 'first visitor after signing in');
    holds(
      site.requests.some(({ mode, cookie }) => mode === 'cors' && cookie === ''),
      'the check was made without cookies',
    );
    holds(
      !site.requests.some(({ mode, cookie }) => mode === 'cors' && cookie !== ''),
      'no request was repeated as the administrator',
    );

    await popup.click('#again');
    await pause(100);
    await settled(popup);
    seen = await readPopup(popup);
    same(seen.headline, en('outcomeHit'), 'second look');
    await keepPicture(popup, 'admin');

    site.ageBy(path, 3600);
    seen = await purge(popup);
    same(seen['purge-result'], en('purgeDone'), 'purge');
    same(seen.headline, en('outcomeStored'), 'what visitors get after the purge');
    await keepPicture(popup, 'purged');

    site.setPurgeMode('failed');
    same((await purge(popup))['purge-result'], en('purgeFailed'), 'Cloudflare refuses');
    await keepPicture(popup, 'purge-failed');

    site.setPurgeMode('ignored');
    site.ageBy(path, 3600);
    same((await purge(popup))['purge-result'], en('purgeStillCached'), 'purge without effect');

    site.setPurgeMode('expired');
    same((await purge(popup))['purge-result'], en('purgeExpired'), 'expired link');
    site.setPurgeMode('ok');
    await closePopup(popup);

    ({ popup, seen } = await look(session, tab, site.base + '/forged/'));
    holds(!('purge' in seen), 'a forged link gets no button');
    await closePopup(popup);

    ({ popup, seen } = await look(session, tab, site.base + '/members/'));
    same(seen.redirected, `Visitors are sent on to ${site.base}/plain/`, 'redirect for visitors');
    await closePopup(popup);

    same(problems.join('\n'), '', 'errors in the extension');
  } finally {
    await browser.close();
  }
}

/**
 * The toolbar button on a site the user has granted access to. The question
 * the browser asks cannot be answered from a script, so this copy of the
 * extension has the access from the start.
 */
async function checkToolbar(site, { same, holds }) {
  const copy = mkdtempSync(join(tmpdir(), 'cache-check-'));
  cpSync(DIST, copy, { recursive: true });
  const manifestPath = join(copy, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.host_permissions = ['http://127.0.0.1/*'];
  writeFileSync(manifestPath, JSON.stringify(manifest));

  const session = await launch(copy);
  const { browser, worker, problems } = session;
  try {
    const tab = await browser.newPage();
    const badge = () =>
      worker.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true });
        return {
          text: await chrome.action.getBadgeText({ tabId: tab.id }),
          title: await chrome.action.getTitle({ tabId: tab.id }),
        };
      });
    const expectBadge = async (text, what) => {
      let last;
      await until(`badge ${text || '(none)'} for ${what}`, async () => {
        last = await badge();
        return last.text === text;
      }).catch((error) => {
        throw new Error(`${error.message}; it says "${last?.text}"`);
      });
      // It has to stay, too: the browser clears it when a page takes over.
      await pause(400);
      last = await badge();
      same(last.text, text, what);
      return last.title;
    };

    await tab.goto(`${site.base}/cached/badge/`);
    await expectBadge('MISS', 'first visit');
    await tab.reload();
    const title = await expectBadge('HIT', 'second visit');
    holds(title.includes(`HIT: ${en('outcomeHit')}`), `tooltip: ${title}`);

    const popup = await openPopup(session, tab);
    const seen = await readPopup(popup);
    same(seen.own, `HIT · ${en('outcomeHit')}`, 'own page load');
    holds(await popup.$eval('#toolbar', (box) => box.checked), 'the switch shows the access');
    await keepPicture(popup, 'toolbar-on');
    await closePopup(popup);

    // An address that changes without a page load: nothing is known about it.
    await tab.evaluate(() => history.pushState({}, '', '/cached/elsewhere/'));
    await expectBadge('', 'address changed by a script');

    await tab.goto(`${site.base}/no-rule/`);
    await expectBadge('NO', 'page without a rule');
    await signIn(browser);
    await tab.goto(`${site.base}/cached/badge/`);
    const own = await expectBadge('NO', 'signed in');
    holds(own.includes(en('reasonLoggedIn')), `tooltip: ${own}`);

    // Another host, to which there is no access.
    await tab.goto(`${site.base.replace('127.0.0.1', 'localhost')}/plain/`);
    await expectBadge('', 'site without access');

    same(problems.join('\n'), '', 'errors in the extension');
  } finally {
    await browser.close();
    rmSync(copy, { recursive: true, force: true });
  }
}

async function checkJapanese(site, { same, holds }) {
  const session = await launch(DIST, 'ja');
  try {
    const tab = await session.browser.newPage();
    const { popup, seen } = await look(session, tab, site.base + '/strict/', 'ja-hit');
    same(seen.headline, ja('outcomeHit'), 'Japanese');
    holds(/^サーバーは使われていません。2 ?時間前に/.test(seen.detail), `age: ${seen.detail}`);
    same(await popup.evaluate(() => document.documentElement.lang), 'ja', 'language of the popup');
    await closePopup(popup);
    await closePopup((await look(session, tab, site.base + '/no-rule/', 'ja-no-rule')).popup);
  } finally {
    await session.browser.close();
  }
}

const GROUPS = {
  verdicts: checkVerdicts,
  purge: checkPurge,
  toolbar: checkToolbar,
  japanese: checkJapanese,
};

async function runGroup(name) {
  const tally = new Tally();
  const site = await startFakeEdge();
  try {
    await GROUPS[name](site, tally);
    console.log(`${name}: ${tally.passed} checks passed`);
  } catch (error) {
    console.error(`${name}: FAILED after ${tally.passed} checks: ${error.stack ?? error}`);
    process.exitCode = 1;
  } finally {
    site.close();
  }
}

const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !(name in GROUPS));
check(unknown.length === 0, `unknown group: ${unknown} (${Object.keys(GROUPS).join(', ')})`);
const names = wanted.length > 0 ? wanted : Object.keys(GROUPS);

// Each group has a browser and a site of its own, so they can run side by
// side. Not with windows on one screen, though: a popup closes as soon as
// another window takes the focus.
if (process.env.E2E_HEADFUL === '1') {
  for (const name of names) await runGroup(name);
} else {
  await Promise.all(names.map(runGroup));
}
