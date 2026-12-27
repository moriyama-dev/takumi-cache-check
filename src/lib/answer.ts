// What one answer from a site says about caching: the headers that matter,
// and what they add up to.
//
// Cloudflare reports what it did in cf-cache-status. The Takumi Edge Cache
// plugin for WordPress reports what it asked for, and why, in
// X-Takumi-Edge-Cache. Either one alone leaves the interesting question open;
// together they say who decided that a page is not cached.

export const HEADER_NAMES = [
  'cf-cache-status',
  'age',
  'cf-ray',
  'cf-mitigated',
  'server',
  'cache-control',
  'vary',
  'x-takumi-edge-cache',
] as const;

export type HeaderName = (typeof HEADER_NAMES)[number];
export type HeaderValues = Partial<Record<HeaderName, string>>;

export type PluginWord =
  { decision: 'cache'; type: string; ttl: number | null } | { decision: 'bypass'; reason: string };

export type Outcome =
  | 'hit' // from Cloudflare's cache
  | 'stale' // from the cache, although the copy had expired
  | 'stored' // from the server this time; Cloudflare may keep it now
  | 'refused' // a rule covers the page, but the answer said not to store it
  | 'uncovered' // Cloudflare did not even consider caching it
  | 'silent' // through Cloudflare, which said nothing about its cache
  | 'direct'; // not through Cloudflare at all

export interface Answer {
  status: number;
  outcome: Outcome;
  /** cf-cache-status as sent, in capitals; empty when there was none. */
  cacheStatus: string;
  /** Age of the cached copy in seconds. */
  age: number | null;
  /** The word of the WordPress plugin, if it sent one. */
  plugin: PluginWord | null;
  /** Cloudflare stopped the request with a challenge or a block page. */
  challenged: boolean;
  headers: HeaderValues;
}

const OUTCOMES: Record<string, Outcome> = {
  HIT: 'hit',
  REVALIDATED: 'hit',
  STALE: 'stale',
  UPDATING: 'stale',
  MISS: 'stored',
  EXPIRED: 'stored',
  BYPASS: 'refused',
  DYNAMIC: 'uncovered',
};

/** Reads "cache; type=singular; ttl=86400" or "bypass; reason=logged-in". */
export function parsePluginWord(value: string | undefined): PluginWord | null {
  if (!value) return null;
  const [decision = '', ...rest] = value.split(';').map((part) => part.trim());
  const fields = new Map(
    rest.map((part) => {
      const at = part.indexOf('=');
      return at < 0 ? [part, ''] : [part.slice(0, at).trim(), part.slice(at + 1).trim()];
    }),
  );
  if (decision === 'cache') {
    const ttl = fields.get('ttl') ?? '';
    return {
      decision,
      type: fields.get('type') ?? '',
      ttl: /^\d+$/.test(ttl) ? Number(ttl) : null,
    };
  }
  if (decision === 'bypass') return { decision, reason: fields.get('reason') ?? '' };
  return null;
}

export function readAnswer(status: number, headers: HeaderValues): Answer {
  const cacheStatus = (headers['cf-cache-status'] ?? '').trim().toUpperCase();
  const throughCloudflare =
    cacheStatus !== '' ||
    Boolean(headers['cf-ray']) ||
    /^cloudflare\b/i.test(headers['server'] ?? '');
  const age = (headers['age'] ?? '').trim();
  return {
    status,
    outcome: throughCloudflare ? (OUTCOMES[cacheStatus] ?? 'silent') : 'direct',
    cacheStatus,
    age: /^\d+$/.test(age) ? Number(age) : null,
    plugin: parsePluginWord(headers['x-takumi-edge-cache']),
    challenged: Boolean(headers['cf-mitigated']),
    headers,
  };
}

/** Picks the headers of interest out of what chrome.webRequest hands over. */
export function pickHeaders(
  list: readonly { name: string; value?: string | undefined }[],
): HeaderValues {
  const picked: HeaderValues = {};
  for (const { name, value } of list) {
    const known = HEADER_NAMES.find((candidate) => candidate === name.toLowerCase());
    if (!known || value === undefined) continue;
    // A header sent twice means the same as one with both values.
    const before = picked[known];
    picked[known] = before === undefined ? value : `${before}, ${value}`;
  }
  return picked;
}

/** What the toolbar button shows: at most four letters fit. */
export function badgeFor(answer: Answer): { text: string; color: string } {
  switch (answer.outcome) {
    case 'hit':
      return { text: 'HIT', color: '#15803d' };
    case 'stale':
      return { text: 'OLD', color: '#15803d' };
    case 'stored':
      return { text: 'MISS', color: '#b45309' };
    case 'refused':
    case 'uncovered':
      return { text: 'NO', color: '#52606d' };
    case 'silent':
    case 'direct':
      return { text: '-', color: '#52606d' };
  }
}
