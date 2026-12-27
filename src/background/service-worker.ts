// Shows the cache status of each page load on the toolbar button, on the sites
// where the user turned that on in the popup.
//
// The listener names every http and https address, but the browser only reports
// requests to sites the extension has access to. The switch in the popup gives
// that access for one site.

import { badgeFor, pickHeaders, readAnswer } from '../lib/answer.js';
import { OUTCOME_KEYS, REASON_KEYS } from '../lib/explain.js';
import {
  accessTo,
  findLoad,
  forgetLoad,
  saveLoad,
  withoutHash,
  type PageLoad,
} from '../lib/last-load.js';

function titleFor({ answer, fromBrowser }: PageLoad): string {
  const lines = [chrome.i18n.getMessage('actionTitle')];
  const status = answer.cacheStatus ? `${answer.cacheStatus}: ` : '';
  lines.push(status + chrome.i18n.getMessage(OUTCOME_KEYS[answer.outcome].headline));
  if (answer.plugin?.decision === 'bypass') {
    const key = REASON_KEYS[answer.plugin.reason];
    lines.push(key ? chrome.i18n.getMessage(key) : answer.plugin.reason);
  }
  if (fromBrowser) lines.push(chrome.i18n.getMessage('ownFromBrowser'));
  return lines.join('\n');
}

async function showBadge(tabId: number, url: string | undefined): Promise<void> {
  const load = await findLoad(tabId, url);
  try {
    if (!load) {
      await chrome.action.setBadgeText({ tabId, text: '' });
      await chrome.action.setTitle({ tabId, title: chrome.i18n.getMessage('actionTitle') });
      return;
    }
    const { text, color } = badgeFor(load.answer);
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' });
    await chrome.action.setBadgeText({ tabId, text });
    await chrome.action.setTitle({ tabId, title: titleFor(load) });
  } catch {
    // The tab was closed in the meantime.
  }
}

async function remember(tabId: number, load: PageLoad): Promise<void> {
  // Opening the popup also gives access, to that one tab for as long as it
  // stays on the site. That is for the check in the popup, not for this.
  if (!(await chrome.permissions.contains(accessTo(load.url)))) return;
  await saveLoad(tabId, load);
  // A small page can be complete before the lines above are.
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (tab?.status === 'complete') await showBadge(tabId, tab.url);
}

chrome.webRequest.onResponseStarted.addListener(
  (details) => {
    if (details.tabId < 0) return;
    void remember(details.tabId, {
      url: withoutHash(details.url),
      answer: readAnswer(details.statusCode, pickHeaders(details.responseHeaders ?? [])),
      fromBrowser: details.fromCache,
    });
  },
  { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] },
  ['responseHeaders'],
);

// The browser clears a tab's badge when the new page takes over, which is
// after the headers have arrived. So the badge is set from here, not above.
// The address is only filled in for sites the extension has access to.
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.status === undefined && change.url === undefined) return;
  void showBadge(tabId, tab.url);
});

chrome.tabs.onRemoved.addListener((tabId) => void forgetLoad(tabId));
