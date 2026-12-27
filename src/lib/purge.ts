// "Purge this page" without a Cloudflare token: the WordPress plugin already
// puts a signed link for exactly that into the admin bar of every page an
// administrator looks at. The extension follows the link and then checks for
// itself what visitors get.

import type { Answer } from './answer.js';

function samePath(a: string, b: string): boolean {
  const plain = (path: string): string => {
    try {
      return decodeURI(path);
    } catch {
      return path;
    }
  };
  return plain(a) === plain(b);
}

/**
 * Whether a link found in a page is the plugin's own purge link for that page.
 *
 * The page wrote the link, and a page can write anything, so nothing else is
 * followed: same origin, WordPress's form handler, the one action, signed, and
 * for the page that is on screen.
 */
export function isPurgeLink(href: string, pageUrl: string): boolean {
  let link: URL;
  let page: URL;
  let target: URL;
  try {
    link = new URL(href);
    page = new URL(pageUrl);
    target = new URL(link.searchParams.get('url') ?? '');
  } catch {
    return false;
  }
  return (
    link.origin === page.origin &&
    link.pathname.endsWith('/wp-admin/admin-post.php') &&
    link.searchParams.get('action') === 'tkedgecache_purge_url' &&
    Boolean(link.searchParams.get('_wpnonce')) &&
    target.host === page.host &&
    samePath(target.pathname, page.pathname)
  );
}

export interface PurgeReply {
  /** HTTP status of the page WordPress sent the browser back to. */
  status: number;
  /** What the plugin's admin bar menu says there, for example "Edge Cache: purged". */
  label: string;
}

export type PurgeResult =
  | 'purged' // the old copy is gone
  | 'failed' // WordPress says Cloudflare refused
  | 'expired' // the signed link is no longer valid
  | 'still-cached' // reported as done, but the old copy is still being served
  | 'unclear'; // nothing confirms it either way

/**
 * @param after         What a visitor got when asked again, or null if that failed.
 * @param secondsSince  Time between the purge and that second look.
 */
export function judgePurge(
  reply: PurgeReply,
  after: Answer | null,
  secondsSince: number,
): PurgeResult {
  if (reply.status === 403) return 'expired';
  if (/purge failed/i.test(reply.label)) return 'failed';

  // A copy older than the purge is the old one, whatever WordPress says. One
  // second of slack, because Age is counted in whole seconds.
  const fromCache = after?.outcome === 'hit' || after?.outcome === 'stale';
  if (fromCache && after.age !== null && after.age > secondsSince + 1) return 'still-cached';

  if (/\bpurged\b/i.test(reply.label)) return 'purged';
  // The label is translated on some sites. A page that had to be fetched from
  // the server again says the same thing in every language.
  if (after?.outcome === 'stored') return 'purged';
  return 'unclear';
}
