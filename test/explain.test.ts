import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readAnswer } from '../src/lib/answer.ts';
import { formatDuration, hintKey } from '../src/lib/explain.ts';

const allowed = { 'x-takumi-edge-cache': 'cache; type=home; ttl=3600' };

test('a hint appears only when WordPress said yes and Cloudflare did not keep the page', () => {
  const hint = (headers: Record<string, string>): string | null =>
    hintKey(readAnswer(200, headers));
  assert.equal(hint({ ...allowed, 'cf-cache-status': 'DYNAMIC' }), 'hintNoRule');
  assert.equal(hint({ ...allowed, 'cf-cache-status': 'BYPASS' }), 'hintOverruled');
  assert.equal(hint(allowed), 'hintNoProxy');
  assert.equal(hint({ ...allowed, 'cf-cache-status': 'HIT' }), null);
  assert.equal(hint({ ...allowed, 'cf-cache-status': 'MISS' }), null);
  assert.equal(
    hint({ 'x-takumi-edge-cache': 'bypass; reason=vary', 'cf-cache-status': 'BYPASS' }),
    null,
  );
  assert.equal(hint({ 'cf-cache-status': 'DYNAMIC' }), null);
});

test('durations use the largest unit that still says something', () => {
  assert.equal(formatDuration(1, 'en'), '1 second');
  assert.equal(formatDuration(119, 'en'), '119 seconds');
  assert.equal(formatDuration(150, 'en'), '2 minutes');
  assert.equal(formatDuration(3600, 'en'), '60 minutes');
  assert.equal(formatDuration(86400, 'en'), '24 hours');
  assert.equal(formatDuration(604800, 'en'), '7 days');
  assert.match(formatDuration(604800, 'ja'), /^7\s?日$/);
});
