import assert from 'node:assert/strict';
import { test } from 'node:test';

import { badgeFor, parsePluginWord, pickHeaders, readAnswer } from '../src/lib/answer.ts';

test('every cache status Cloudflare documents has an outcome', () => {
  const outcomes = {
    HIT: 'hit',
    REVALIDATED: 'hit',
    STALE: 'stale',
    UPDATING: 'stale',
    MISS: 'stored',
    EXPIRED: 'stored',
    BYPASS: 'refused',
    DYNAMIC: 'uncovered',
    'NONE/UNKNOWN': 'silent',
  };
  for (const [status, outcome] of Object.entries(outcomes)) {
    assert.equal(readAnswer(200, { 'cf-cache-status': status }).outcome, outcome, status);
  }
});

test('Cloudflare is recognised without a cache status, and only then', () => {
  assert.equal(readAnswer(302, { 'cf-ray': 'a701a9502dffff1d-YYZ' }).outcome, 'silent');
  assert.equal(readAnswer(200, { server: 'cloudflare' }).outcome, 'silent');
  assert.equal(readAnswer(200, { server: 'Apache' }).outcome, 'direct');
  assert.equal(readAnswer(200, { server: 'not-cloudflare' }).outcome, 'direct');
  assert.equal(readAnswer(200, {}).outcome, 'direct');
});

test('the age is a whole number of seconds or nothing', () => {
  assert.equal(readAnswer(200, { age: '225' }).age, 225);
  assert.equal(readAnswer(200, { age: '0' }).age, 0);
  assert.equal(readAnswer(200, { age: 'soon' }).age, null);
  assert.equal(readAnswer(200, {}).age, null);
});

test('a security challenge is not mistaken for the page', () => {
  assert.equal(readAnswer(403, { 'cf-mitigated': 'challenge', 'cf-ray': 'x' }).challenged, true);
  assert.equal(readAnswer(403, { 'cf-ray': 'x' }).challenged, false);
});

test('the word of the plugin is read as it is sent', () => {
  assert.deepEqual(parsePluginWord('cache; type=singular; ttl=86400'), {
    decision: 'cache',
    type: 'singular',
    ttl: 86400,
  });
  assert.deepEqual(parsePluginWord('bypass; reason=logged-in'), {
    decision: 'bypass',
    reason: 'logged-in',
  });
  assert.deepEqual(parsePluginWord('cache'), { decision: 'cache', type: '', ttl: null });
  assert.deepEqual(parsePluginWord('bypass'), { decision: 'bypass', reason: '' });
  assert.equal(parsePluginWord('something else'), null);
  assert.equal(parsePluginWord(undefined), null);
});

test('only the headers of interest are kept, whatever their case', () => {
  assert.deepEqual(
    pickHeaders([
      { name: 'CF-Cache-Status', value: 'HIT' },
      { name: 'Set-Cookie', value: 'secret=1' },
      { name: 'Vary', value: 'Accept-Encoding' },
      { name: 'vary', value: 'Cookie' },
      { name: 'age' },
    ]),
    { 'cf-cache-status': 'HIT', vary: 'Accept-Encoding, Cookie' },
  );
});

test('the badge fits on the button', () => {
  for (const status of ['HIT', 'STALE', 'MISS', 'BYPASS', 'DYNAMIC', 'OTHER', '']) {
    const { text } = badgeFor(readAnswer(200, { 'cf-cache-status': status }));
    assert.ok(text.length >= 1 && text.length <= 4, `${status}: "${text}"`);
  }
});
