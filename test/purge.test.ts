import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readAnswer } from '../src/lib/answer.ts';
import { isPurgeLink, judgePurge } from '../src/lib/purge.ts';

const PAGE = 'https://example.com/hello/';

function link(changes: Record<string, string | null> = {}, base = 'https://example.com'): string {
  const url = new URL('/wp-admin/admin-post.php', base);
  const query = { action: 'tkedgecache_purge_url', url: PAGE, _wpnonce: 'abc123', ...changes };
  for (const [name, value] of Object.entries(query)) {
    if (value !== null) url.searchParams.set(name, value);
  }
  return url.href;
}

test('the plugin’s own link for this page is followed', () => {
  assert.equal(isPurgeLink(link(), PAGE), true);
  assert.equal(isPurgeLink(link(), `${PAGE}?utm_source=x#top`), true, 'the plugin drops the query');
  assert.equal(
    isPurgeLink(
      'https://example.com/blog/wp-admin/admin-post.php?action=tkedgecache_purge_url' +
        `&url=${encodeURIComponent(PAGE)}&_wpnonce=1`,
      PAGE,
    ),
    true,
    'WordPress in a folder',
  );
});

test('an address with Japanese letters matches in either spelling', () => {
  const encoded = 'https://example.com/%E6%97%A5%E8%A8%98/';
  assert.equal(isPurgeLink(link({ url: encoded }), encoded), true);
  assert.equal(isPurgeLink(link({ url: encoded.toLowerCase() }), encoded), true);
});

test('any other link in the page is left alone', () => {
  assert.equal(isPurgeLink('', PAGE), false);
  assert.equal(isPurgeLink('javascript:alert(1)', PAGE), false);
  assert.equal(isPurgeLink(link({}, 'https://evil.example'), PAGE), false, 'another site');
  assert.equal(isPurgeLink(link({}, 'http://example.com'), PAGE), false, 'without encryption');
  assert.equal(isPurgeLink(link({ action: 'delete_everything' }), PAGE), false, 'another action');
  assert.equal(isPurgeLink(link({ action: 'tkedgecache_purge_site' }), PAGE), false, 'whole site');
  assert.equal(isPurgeLink(link({ _wpnonce: null }), PAGE), false, 'unsigned');
  assert.equal(isPurgeLink(link({ url: 'https://example.com/other/' }), PAGE), false, 'other page');
  assert.equal(isPurgeLink(link({ url: 'https://evil.example/hello/' }), PAGE), false);
  assert.equal(isPurgeLink(link().replace('admin-post.php', 'options.php'), PAGE), false);
});

const done = { status: 200, label: 'Edge Cache: purged' };
const miss = readAnswer(200, { 'cf-cache-status': 'MISS' });
const hit = (age: number): ReturnType<typeof readAnswer> =>
  readAnswer(200, { 'cf-cache-status': 'HIT', age: String(age) });

test('a purge counts when WordPress says so and no old copy turns up', () => {
  assert.equal(judgePurge(done, miss, 1.5), 'purged');
  assert.equal(judgePurge(done, hit(1), 1.5), 'purged', 'another visitor was faster');
  assert.equal(judgePurge(done, null, 1.5), 'purged');
});

test('a copy older than the purge outweighs what WordPress says', () => {
  assert.equal(judgePurge(done, hit(3600), 1.5), 'still-cached');
});

test('a refused purge is not reported as done', () => {
  assert.equal(judgePurge({ status: 200, label: 'Edge Cache: purge failed' }, miss, 1.5), 'failed');
  assert.equal(judgePurge({ status: 403, label: '' }, miss, 1.5), 'expired');
});

test('a translated admin bar is judged by what visitors get', () => {
  const label = 'Edge Cache: パージしました';
  assert.equal(judgePurge({ status: 200, label }, miss, 1.5), 'purged');
  assert.equal(judgePurge({ status: 200, label }, hit(1), 1.5), 'unclear');
  assert.equal(judgePurge({ status: 200, label }, null, 1.5), 'unclear');
});
