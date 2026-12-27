import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

// The service worker runs here against a stand-in for the browser. Opening the
// popup lends the extension access to the tab, and the browser may then report
// page loads there although the switch is off. It does so only now and then,
// which no test in a real browser can wait for.

type Listener = (...args: never[]) => void;

let granted: string[] = [];
let stored: Record<string, unknown> = {};
let badges: string[] = [];
let tab = { status: 'complete', url: 'https://example.com/a/' };
const listeners: Record<string, Listener> = {};
const event = (name: string): { addListener: (listener: Listener) => void } => ({
  addListener: (listener) => {
    listeners[name] = listener;
  },
});

Object.assign(globalThis, {
  chrome: {
    i18n: { getMessage: (key: string) => key },
    permissions: {
      contains: async ({ origins }: { origins: string[] }) =>
        origins.every((origin) => granted.includes(origin)),
    },
    storage: {
      session: {
        set: async (items: Record<string, unknown>) => void Object.assign(stored, items),
        get: async (key: string) => ({ [key]: stored[key] }),
        remove: async (key: string) => void delete stored[key],
      },
    },
    action: {
      setBadgeText: async ({ text }: { text: string }) => void badges.push(text),
      setBadgeBackgroundColor: async () => {},
      setBadgeTextColor: async () => {},
      setTitle: async () => {},
    },
    tabs: {
      get: async () => tab,
      onUpdated: event('updated'),
      onRemoved: event('removed'),
    },
    webRequest: { onResponseStarted: event('response') },
  },
});
await import('../src/background/service-worker.ts');

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));
async function fire(name: string, ...args: unknown[]): Promise<void> {
  listeners[name]?.(...(args as never[]));
  await settle();
}
const pageLoad = (url: string, status = 'HIT'): object => ({
  tabId: 7,
  url,
  statusCode: 200,
  fromCache: false,
  responseHeaders: [{ name: 'CF-Cache-Status', value: status }],
});

beforeEach(() => {
  granted = [];
  stored = {};
  badges = [];
  tab = { status: 'complete', url: 'https://example.com/a/' };
});

test('a page load is ignored where the switch is off, even if the browser reports it', async () => {
  granted = ['https://other.example/*'];
  await fire('response', pageLoad('https://example.com/a/'));
  await fire('updated', 7, { status: 'complete' }, tab);
  assert.deepEqual(stored, {});
  assert.deepEqual(badges, ['']);
});

test('where the switch is on, the button shows the page load', async () => {
  granted = ['https://example.com/*'];
  await fire('response', pageLoad('https://example.com/a/#part'));
  await fire('updated', 7, { status: 'complete' }, tab);
  assert.deepEqual(Object.keys(stored), ['tab:7']);
  assert.equal(badges.at(-1), 'HIT');
});

test('a page that was complete before its headers were noted still gets its badge', async () => {
  granted = ['https://example.com/*'];
  await fire('updated', 7, { status: 'complete' }, tab);
  await fire('response', pageLoad('https://example.com/a/', 'MISS'));
  assert.deepEqual(badges, ['', 'MISS']);
});

test('the badge of one page is not left on another', async () => {
  granted = ['https://example.com/*'];
  await fire('response', pageLoad('https://example.com/a/'));
  await fire('updated', 7, { url: 'x' }, { status: 'complete', url: 'https://example.com/b/' });
  assert.equal(badges.at(-1), '');
});

test('a closed tab leaves nothing behind', async () => {
  granted = ['https://example.com/*'];
  await fire('response', pageLoad('https://example.com/a/'));
  await fire('removed', 7);
  assert.deepEqual(stored, {});
});
