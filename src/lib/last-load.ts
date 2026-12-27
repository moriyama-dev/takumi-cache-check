// The last page load of each tab, for sites where the user turned on the
// toolbar display. Kept in memory by the browser (storage.session) and gone
// when it closes.

import type { Answer } from './answer.js';

export interface PageLoad {
  url: string;
  answer: Answer;
  /** The page came out of this browser's own cache; no server was asked. */
  fromBrowser: boolean;
}

const keyOf = (tabId: number): string => `tab:${tabId}`;

export function withoutHash(url: string): string {
  return url.split('#', 1)[0] ?? url;
}

/** The access the switch in the popup asks for: one host, on any port. */
export function accessTo(url: string): { origins: string[] } {
  const { protocol, hostname } = new URL(url);
  return { origins: [`${protocol}//${hostname}/*`] };
}

export async function saveLoad(tabId: number, load: PageLoad): Promise<void> {
  await chrome.storage.session.set({ [keyOf(tabId)]: load });
}

/** The load that produced the page at `url`, or null if it was not seen. */
export async function findLoad(tabId: number, url: string | undefined): Promise<PageLoad | null> {
  const key = keyOf(tabId);
  const load = (await chrome.storage.session.get(key))[key] as PageLoad | undefined;
  return load && url !== undefined && withoutHash(load.url) === withoutHash(url) ? load : null;
}

export async function forgetLoad(tabId: number): Promise<void> {
  await chrome.storage.session.remove(keyOf(tabId));
}
