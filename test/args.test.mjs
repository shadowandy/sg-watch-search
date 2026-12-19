import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../skills/sg-watch-search/scripts/lib/args.mjs';

test('parses all flags', () => {
  assert.deepEqual(
    parseArgs(['--model', 'Batman,5711', '--since', '2026-11-01', '--source', 'telegram', '--channels', '@a, https://t.me/s/b', '--sites', 'x.com', '--shopify-sites', 'a.store, https://b.store/', '--json']),
    { model: 'Batman,5711', since: '2026-11-01', source: 'telegram', channels: ['@a', 'https://t.me/s/b'], sites: ['x.com'], shopifySites: ['a.store', 'https://b.store/'], json: true },
  );
  assert.deepEqual(parseArgs(['--model', '5711']), { model: '5711', since: undefined, source: 'all', channels: undefined, sites: undefined, shopifySites: undefined, json: false });
  assert.equal(parseArgs(['--model', '5711', '--source', 'shopify']).source, 'shopify');
});

test('usage errors', () => {
  assert.throws(() => parseArgs([]), /--model is required/);
  assert.throws(() => parseArgs(['--model', '5711', '--since', '1/11/2026']), /--since must be YYYY-MM-DD/);
  assert.throws(() => parseArgs(['--model', '5711', '--since', '2026-02-30']), /--since must be YYYY-MM-DD/);
  assert.throws(() => parseArgs(['--model', '5711', '--source', 'ebay']), /--source must be telegram, woocommerce, shopify or all/);
  assert.throws(() => parseArgs(['--model']), /--model needs a value/);
  assert.throws(() => parseArgs(['--model', '5711', '--bogus']), /Unknown option --bogus/);
  assert.throws(() => parseArgs(['--model', '5711', '--shopify-sites']), /--shopify-sites needs a value/);
});
