import { HEADER_NAMES, readAnswer, type Answer, type Outcome } from '../lib/answer.js';
import { readEnvironment } from '../lib/environment.js';
import { formatDuration, hintKey, OUTCOME_KEYS, REASON_KEYS } from '../lib/explain.js';
import { buildReportUrl, buildRequestUrl, REPOSITORY_URL } from '../lib/feedback.js';
import { accessTo, findLoad, withoutHash, type PageLoad } from '../lib/last-load.js';
import { isPurgeLink, judgePurge, type PurgeResult } from '../lib/purge.js';
import { followPurgeLink, probeAsVisitor, readAdminBar, type VisitorProbe } from './in-page.js';

const t = (key: string, ...values: string[]): string => chrome.i18n.getMessage(key, values) || key;
// The language of the messages, which is not always that of the browser.
const LOCALE = t('localeTag');

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`#${id} is missing`);
  return element as T;
}

function setText(id: string, text: string): void {
  const element = byId(id);
  element.textContent = text;
  element.hidden = text === '';
}

const TONES: Record<Outcome, 'good' | 'wait' | 'off'> = {
  hit: 'good',
  stale: 'good',
  stored: 'wait',
  refused: 'off',
  uncovered: 'off',
  silent: 'off',
  direct: 'off',
};

const PURGE_KEYS: Record<PurgeResult, string> = {
  purged: 'purgeDone',
  failed: 'purgeFailed',
  expired: 'purgeExpired',
  'still-cached': 'purgeStillCached',
  unclear: 'purgeUnclear',
};

interface Target {
  tabId: number;
  url: URL;
  purgeHref: string;
  menu: boolean;
}

function reasonText(reason: string): string {
  const key = REASON_KEYS[reason];
  return key ? t(key) : reason || t('reasonUnknown');
}

function pluginText(answer: Answer): string {
  const word = answer.plugin;
  if (!word) return t('pluginAbsent');
  if (word.decision === 'bypass') return t('pluginRefuses', reasonText(word.reason));
  return word.ttl === null
    ? t('pluginAllows')
    : t('pluginAllowsFor', formatDuration(word.ttl, LOCALE));
}

function outcomeDetail(answer: Answer): string {
  if (answer.challenged) return t('challenged');
  const { detail } = OUTCOME_KEYS[answer.outcome];
  if (answer.outcome !== 'hit') return t(detail);
  if (answer.age === null) return '';
  return answer.age < 2 ? t('outcomeHitFresh') : t(detail, formatDuration(answer.age, LOCALE));
}

function showVerdict(tone: 'good' | 'wait' | 'off' | 'busy', headline: string, detail = ''): void {
  byId('verdict').dataset['tone'] = tone;
  setText('headline', headline);
  setText('detail', detail);
}

function showHeaders(answer: Answer | null): void {
  const list = byId('headers');
  list.replaceChildren();
  byId('raw').hidden = answer === null;
  if (!answer) return;
  for (const name of HEADER_NAMES) {
    const value = answer.headers[name];
    if (value === undefined) continue;
    const term = document.createElement('dt');
    term.textContent = name;
    const description = document.createElement('dd');
    description.textContent = value;
    list.append(term, description);
  }
  byId('raw').hidden = list.childElementCount === 0;
}

function showProbe(target: Target, probe: VisitorProbe): Answer | null {
  if (!probe.ok) {
    showVerdict('off', t('probeFailed'), t('probeFailedDetail'));
    for (const id of ['facts', 'redirected', 'plugin', 'hint']) setText(id, '');
    byId('plugin-row').hidden = true;
    showHeaders(null);
    return null;
  }

  const answer = readAnswer(probe.status, probe.headers);
  showVerdict(
    TONES[answer.outcome],
    t(OUTCOME_KEYS[answer.outcome].headline),
    outcomeDetail(answer),
  );
  setText(
    'facts',
    [
      answer.cacheStatus,
      t('waited', new Intl.NumberFormat(LOCALE).format(probe.waited)),
      probe.status === 200 ? '' : t('httpStatus', String(probe.status)),
    ]
      .filter(Boolean)
      .join(' · '),
  );
  setText(
    'redirected',
    withoutHash(probe.url) === withoutHash(target.url.href) ? '' : t('redirected', probe.url),
  );
  byId('plugin-row').hidden = false;
  setText('plugin', pluginText(answer));
  const hint = hintKey(answer);
  setText('hint', hint ? t(hint) : '');
  showHeaders(answer);
  return answer;
}

function showOwnLoad(load: PageLoad | null): void {
  byId('own-row').hidden = load === null;
  if (!load) return;
  const { answer, fromBrowser } = load;
  const parts = [answer.cacheStatus, t(OUTCOME_KEYS[answer.outcome].headline)];
  if (answer.plugin?.decision === 'bypass') parts.push(reasonText(answer.plugin.reason));
  if (fromBrowser) parts.push(t('ownFromBrowser'));
  setText('own', parts.filter(Boolean).join(' · '));
}

async function runInPage<Args extends unknown[], Result>(
  tabId: number,
  func: (...args: Args) => Result,
  ...args: Args
): Promise<Awaited<Result>> {
  const [injection] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  if (!injection) throw new Error('the page did not answer');
  return injection.result as Awaited<Result>;
}

function setBusy(busy: boolean): void {
  byId<HTMLButtonElement>('again').disabled = busy;
  byId<HTMLButtonElement>('purge').disabled = busy;
}

async function check(target: Target): Promise<Answer | null> {
  showVerdict('busy', t('checking'));
  const probe = await runInPage(target.tabId, probeAsVisitor, [...HEADER_NAMES]);
  const answer = showProbe(target, probe);
  // The purge button needs the admin bar. Say so where the plugin is at work
  // and the button is missing, and stay quiet on every other site.
  const usesPlugin = target.menu || Boolean(answer?.plugin);
  byId('purge').hidden = target.purgeHref === '';
  setText('purge-help', usesPlugin && target.purgeHref === '' ? t('purgeHelp') : '');
  return answer;
}

async function purge(target: Target): Promise<void> {
  setText('purge-result', t('purging'));
  const reply = await runInPage(target.tabId, followPurgeLink, target.purgeHref);
  if (!reply.ok) {
    setText('purge-result', t('purgeNoAnswer'));
    return;
  }
  const purgedAt = Date.now();
  // Cloudflare needs a moment to forget the page everywhere.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const seconds = (Date.now() - purgedAt) / 1000;
  const after = await check(target);
  setText('purge-result', t(PURGE_KEYS[judgePurge(reply, after, seconds)]));
}

/** Runs one of the two buttons, and says so if the page went away meanwhile. */
function onClick(id: string, action: () => Promise<unknown>): void {
  byId(id).addEventListener('click', () => {
    setBusy(true);
    action()
      .catch(() => showVerdict('off', t('pageGone'), t('pageGoneDetail')))
      .finally(() => setBusy(false));
  });
}

async function setUpToolbarSwitch(url: URL): Promise<void> {
  const box = byId<HTMLInputElement>('toolbar');
  const access = accessTo(url.href);
  const refresh = async (): Promise<void> => {
    box.checked = await chrome.permissions.contains(access);
  };
  await refresh();
  byId('toolbar-row').hidden = false;
  box.addEventListener('change', () => {
    const change = box.checked
      ? chrome.permissions.request(access)
      : chrome.permissions.remove(access);
    change
      .then((done) => setText('toolbar-note', done && box.checked ? t('toolbarNext') : ''))
      .catch(() => setText('toolbar-note', t('toolbarKept')))
      .finally(() => void refresh());
  });
}

async function setUpFeedback(): Promise<void> {
  const environment = await readEnvironment();
  byId<HTMLAnchorElement>('report').href = buildReportUrl(environment);
  byId<HTMLAnchorElement>('request').href = buildRequestUrl(environment);
  byId<HTMLAnchorElement>('github').href = REPOSITORY_URL;
}

function translatePage(): void {
  document.documentElement.lang = LOCALE;
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    element.textContent = t(element.dataset['i18n'] ?? '');
  }
}

async function start(): Promise<void> {
  translatePage();
  await setUpFeedback();

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url ? new URL(tab.url) : null;
  if (tab?.id === undefined || !url || !/^https?:$/.test(url.protocol)) {
    showVerdict('off', t('unsupported'), t('unsupportedDetail'));
    return;
  }
  setText('address', url.host + url.pathname + url.search);

  let target: Target;
  try {
    const bar = await runInPage(tab.id, readAdminBar);
    target = {
      tabId: tab.id,
      url,
      menu: bar.menu,
      purgeHref: isPurgeLink(bar.purgeHref, bar.url) ? bar.purgeHref : '',
    };
  } catch {
    // The extension stores and a few other pages are closed to extensions.
    showVerdict('off', t('unsupported'), t('unsupportedDetail'));
    return;
  }

  onClick('again', async () => {
    setText('purge-result', '');
    await check(target);
  });
  onClick('purge', () => purge(target));

  await setUpToolbarSwitch(url);
  showOwnLoad(await findLoad(tab.id, tab.url));
  byId('actions').hidden = false;
  setBusy(true);
  try {
    await check(target);
  } catch {
    showVerdict('off', t('pageGone'), t('pageGoneDetail'));
  } finally {
    setBusy(false);
  }
}

void start();
