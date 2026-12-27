import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { OUTCOME_KEYS, REASON_KEYS } from '../src/lib/explain.ts';

interface Entry {
  message: string;
  placeholders?: Record<string, { content: string }>;
}

const root = join(import.meta.dirname, '..');
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const locale = (name: string): Record<string, Entry> =>
  JSON.parse(read(`public/_locales/${name}/messages.json`)) as Record<string, Entry>;

const en = locale('en');
const ja = locale('ja');

function usedKeys(): Set<string> {
  const sources = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts'))
    .map((name) => read(join('src', name)))
    .join('\n');
  const keys = [
    ...sources.matchAll(/\bt\(\s*'(\w+)'/g),
    ...sources.matchAll(/getMessage\('(\w+)'/g),
    ...sources.matchAll(/'((?:hint|purge)[A-Z]\w+)'/g),
    ...read('public/popup/popup.html').matchAll(/data-i18n="(\w+)"/g),
    ...read('public/manifest.json').matchAll(/__MSG_(\w+)__/g),
  ].map((match) => match[1] ?? '');
  const outcomes = Object.values(OUTCOME_KEYS).flatMap(({ headline, detail }) => [
    headline,
    detail,
  ]);
  return new Set([...keys, ...outcomes, ...Object.values(REASON_KEYS)]);
}

test('both languages have the same messages with the same placeholders', () => {
  assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());
  for (const [key, entry] of Object.entries(en)) {
    assert.deepEqual(ja[key]?.placeholders, entry.placeholders, key);
    for (const name of Object.keys(entry.placeholders ?? {})) {
      const token = `$${name.toUpperCase()}$`;
      assert.ok(entry.message.includes(token), `${key} (en) does not use ${token}`);
      assert.ok(ja[key]?.message.includes(token), `${key} (ja) does not use ${token}`);
    }
  }
});

test('every message in use exists, and none is left over', () => {
  assert.deepEqual([...usedKeys()].sort(), Object.keys(en).sort());
});

test('the store takes a description of at most 132 characters', () => {
  for (const messages of [en, ja]) {
    assert.ok([...(messages['extDescription']?.message ?? '')].length <= 132);
  }
});
