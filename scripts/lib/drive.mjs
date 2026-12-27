// Starts a browser with the extension and works its popup, for the tests.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

import { findChrome } from '../chrome-path.mjs';

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function check(condition, message) {
  if (!condition) throw new Error(message);
}

export async function until(what, probe, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await probe();
    if (value) return value;
    await pause(100);
  }
  throw new Error(`timed out waiting for ${what}`);
}

export async function launch(folder, language = 'en', moreArgs = []) {
  const browser = await puppeteer.launch({
    executablePath: findChrome(),
    // E2E_HEADFUL=1 runs with a window, for example under xvfb-run on Linux.
    headless: process.env.E2E_HEADFUL !== '1',
    pipe: true,
    enableExtensions: true,
    defaultViewport: null,
    env: { ...process.env, LANGUAGE: language },
    args: [
      '--window-size=1100,800',
      `--lang=${language}`,
      // macOS: Chrome ignores the two settings above and follows the language
      // of the system, which can be overridden for one process like this.
      ...(process.platform === 'darwin' ? ['-AppleLanguages', `(${language})`] : []),
      // Ubuntu 23.10+ blocks Chrome's sandbox via AppArmor. Only local test
      // pages are ever opened, so it is acceptable to opt out explicitly.
      ...(process.env.E2E_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
      ...moreArgs,
    ],
  });
  const id = await browser.installExtension(folder);
  const extension = (await browser.extensions()).get(id);
  check(extension, 'the extension did not load');
  const worker = await until('the service worker', async () => (await extension.workers())[0]);
  const problems = [];
  worker.on('console', (message) => {
    if (message.type() === 'error') problems.push(`worker: ${message.text()}`);
  });
  return { browser, extension, worker, problems };
}

/** Clicks the toolbar button on a tab and returns the popup once it has settled. */
export async function openPopup({ browser, extension, problems }, tab) {
  await tab.bringToFront();
  await tab.triggerExtensionAction(extension);
  const target = await browser.waitForTarget((t) => t.url().endsWith('/popup/popup.html'), {
    timeout: 15_000,
  });
  const popup = await target.asPage();
  popup.on('pageerror', (error) => problems.push(`popup: ${error}`));
  popup.on('console', (message) => {
    if (message.type() === 'error') problems.push(`popup: ${message.text()}`);
  });
  await settled(popup);
  return popup;
}

export async function settled(popup) {
  await until('the check to finish', () =>
    popup.evaluate(
      () =>
        document.getElementById('verdict').dataset.tone !== 'busy' &&
        !document.getElementById('again').disabled,
    ),
  );
}

/** The text of everything visible in the popup, by element id. */
export async function readPopup(popup) {
  return popup.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('[id]')]
        .filter((element) => element.checkVisibility())
        .map((element) => [element.id, element.textContent.trim().replace(/\s+/g, ' ')]),
    ),
  );
}

export async function closePopup(popup) {
  await popup.close().catch(() => {});
  await pause(150);
}

/** E2E_KEEP=<folder> keeps pictures of the popup for a look at the real thing. */
export async function keepPicture(popup, name) {
  if (!process.env.E2E_KEEP) return;
  mkdirSync(process.env.E2E_KEEP, { recursive: true });
  const body = await popup.$('body');
  await body.screenshot({ path: join(process.env.E2E_KEEP, `${name}.png`) });
}
