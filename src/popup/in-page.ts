// Functions that run inside the page, through chrome.scripting.executeScript.
//
// They are sent there as source text. Nothing outside a function's own body
// exists on the other side: no imports, no constants from this file.

export interface VisitorProbe {
  ok: boolean;
  /** Where the answer came from, after any redirects. */
  url: string;
  status: number;
  /** Milliseconds until the headers arrived. */
  waited: number;
  headers: Record<string, string>;
}

/**
 * Asks for the page again the way a first-time visitor would: no cookies, no
 * sign-in, and not out of this browser's own cache.
 *
 * Only without cookies. Repeating a request as the signed-in user could repeat
 * whatever the address does, such as putting something into a cart.
 */
export async function probeAsVisitor(names: string[]): Promise<VisitorProbe> {
  const url = location.href.split('#', 1)[0] ?? location.href;
  const started = performance.now();
  try {
    const response = await fetch(url, {
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    });
    const waited = Math.round(performance.now() - started);
    const headers: Record<string, string> = {};
    for (const name of names) {
      const value = response.headers.get(name);
      if (value !== null) headers[name] = value;
    }
    // Take the whole page: a visitor who hangs up half way may leave nothing
    // behind in the cache.
    await response.arrayBuffer();
    return { ok: true, url: response.url, status: response.status, waited, headers };
  } catch {
    return { ok: false, url, status: 0, waited: 0, headers: {} };
  }
}

export interface AdminBar {
  url: string;
  /** The page shows the plugin's menu in the WordPress admin bar. */
  menu: boolean;
  /** Address of "Purge this page", empty when there is none. */
  purgeHref: string;
}

export function readAdminBar(): AdminBar {
  const link = document.querySelector<HTMLAnchorElement>(
    '#wpadminbar #wp-admin-bar-tkedgecache-purge-url > a',
  );
  return {
    url: location.href,
    menu: document.querySelector('#wpadminbar #wp-admin-bar-tkedgecache') !== null,
    purgeHref: link?.href ?? '',
  };
}

/** Follows the purge link as the signed-in administrator. */
export async function followPurgeLink(
  href: string,
): Promise<{ ok: boolean; status: number; label: string }> {
  try {
    const response = await fetch(href, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(40000),
    });
    // WordPress goes back to the page, and its admin bar says how it went.
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    const item = page.querySelector('#wp-admin-bar-tkedgecache > .ab-item');
    return { ok: true, status: response.status, label: item?.textContent?.trim() ?? '' };
  } catch {
    return { ok: false, status: 0, label: '' };
  }
}
