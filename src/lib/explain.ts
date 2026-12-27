// Turns an answer into message keys. The words themselves live in
// public/_locales; keeping the choice here lets the tests check that every key
// exists in every language.

import type { Answer, Outcome } from './answer.js';

export const OUTCOME_KEYS: Record<Outcome, { headline: string; detail: string }> = {
  hit: { headline: 'outcomeHit', detail: 'outcomeHitDetail' },
  stale: { headline: 'outcomeStale', detail: 'outcomeStaleDetail' },
  stored: { headline: 'outcomeStored', detail: 'outcomeStoredDetail' },
  refused: { headline: 'outcomeRefused', detail: 'outcomeRefusedDetail' },
  uncovered: { headline: 'outcomeUncovered', detail: 'outcomeUncoveredDetail' },
  silent: { headline: 'outcomeSilent', detail: 'outcomeSilentDetail' },
  direct: { headline: 'outcomeDirect', detail: 'outcomeDirectDetail' },
};

/** The reasons Takumi Edge Cache 0.1 gives, in the order it checks them. */
export const REASON_KEYS: Record<string, string> = {
  disabled: 'reasonDisabled',
  'not-connected': 'reasonNotConnected',
  'purge-failing': 'reasonPurgeFailing',
  method: 'reasonMethod',
  'query-string': 'reasonQueryString',
  authorization: 'reasonAuthorization',
  'logged-in': 'reasonLoggedIn',
  cookie: 'reasonCookie',
  'excluded-path': 'reasonExcludedPath',
  'not-found': 'reasonNotFound',
  search: 'reasonSearch',
  preview: 'reasonPreview',
  special: 'reasonSpecial',
  'password-protected': 'reasonPasswordProtected',
  'store-page': 'reasonStorePage',
  status: 'reasonStatus',
  donotcachepage: 'reasonDonotcachepage',
  'set-cookie': 'reasonSetCookie',
  'no-cache-header': 'reasonNoCacheHeader',
  vary: 'reasonVary',
  'ttl-off': 'reasonTtlOff',
  filter: 'reasonFilter',
};

/**
 * What to look at next, when WordPress and Cloudflare disagree: the plugin
 * allowed the page to be cached, and it was not.
 */
export function hintKey(answer: Answer): string | null {
  if (answer.plugin?.decision !== 'cache') return null;
  switch (answer.outcome) {
    case 'uncovered':
      return 'hintNoRule';
    case 'refused':
      return 'hintOverruled';
    case 'direct':
      return 'hintNoProxy';
    default:
      return null;
  }
}

/** Seconds as "45 seconds", "3 minutes", "2 hours" or "5 days". */
export function formatDuration(seconds: number, locale: string): string {
  const steps: [number, string][] = [
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
  ];
  // Two of a unit before switching to it: "90 minutes" says more than "1 hour".
  const [size, unit] = steps.find(([length]) => seconds >= length * 2) ?? [1, 'second'];
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(
    Math.floor(seconds / size),
  );
}
