import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSearch } from '../skills/sg-watch-search/scripts/lib/search.mjs';
import { fixture, fakeFetch } from './helpers.mjs';

const SYN = fixture('tg-synthetic.html');
const EMPTY = fixture('tg-timesavenue-126710-empty.html');
const NOW = new Date('2026-12-19T12:00:00+08:00');

test('merges refs, keeps one result per permalink (first ref wins), sorts newest first', async () => {
  const fetch = fakeFetch([['t.me/s/examplechan', { body: SYN }]]);
  const out = await runSearch({ refs: ['126710GRNR', '126710BLNR'], telegram: ['examplechan'], woocommerce: [], fetch, now: NOW });
  assert.deepEqual(
    out.results.map((r) => [r.permalink, r.matched_ref, r.flags.includes('partial_ref_match')]),
    [
      ['https://t.me/examplechan/102', '126710GRNR', false],
      ['https://t.me/examplechan/101', '126710GRNR', true],
    ],
  );
  assert.deepEqual(out.errors, []);
  assert.equal(out.failed, false);
});

test('default Telegram window is the last 30 days; --since applies to all sources', async () => {
  const fetch = fakeFetch([['t.me/s/examplechan', { body: SYN }]]);
  const old = await runSearch({ refs: ['126710BLNR'], telegram: ['examplechan'], woocommerce: [], fetch, now: new Date('2027-02-01T00:00:00+08:00') });
  assert.deepEqual(old.results, []);
  const since = await runSearch({ refs: ['126710BLNR'], since: '2026-12-11', telegram: ['examplechan'], woocommerce: [], fetch, now: NOW });
  assert.deepEqual(since.results.map((r) => r.permalink), ['https://t.me/examplechan/102']);
});

test('null dates sort last', async () => {
  const fetch = fakeFetch([
    ['t.me/s/', { body: SYN }],
    ['/wc/store/', { body: [{ id: 1, name: '126710BLNR', permalink: 'https://w.example/p/1', sku: 'x', short_description: '', prices: null }], headers: { 'X-WP-TotalPages': '1' } }],
    ['/wp/v2/', { body: [] }],
  ]);
  const out = await runSearch({ refs: ['126710BLNR'], telegram: ['examplechan'], woocommerce: ['w.example'], fetch, now: NOW });
  assert.deepEqual(out.results.map((r) => r.source_type), ['telegram', 'telegram', 'woocommerce']);
});

test('a failed source is recorded and the rest continue; all failing marks failed', async () => {
  const fetch = fakeFetch([
    ['t.me/s/good', { body: EMPTY }],
    ['t.me/s/bad', new Error('getaddrinfo ENOTFOUND')],
  ]);
  const some = await runSearch({ refs: ['5711'], telegram: ['good', 'bad'], woocommerce: ['down.example'], fetch, now: NOW });
  assert.deepEqual(some.errors, [
    { source: 'bad', message: 'getaddrinfo ENOTFOUND' },
    { source: 'down.example', message: 'HTTP 404 for https://down.example/wp-json/wc/store/v1/products?search=5711&per_page=100&page=1' },
  ]);
  assert.equal(some.failed, false);
  const all = await runSearch({ refs: ['5711'], telegram: ['bad'], woocommerce: [], fetch, now: NOW });
  assert.equal(all.failed, true);
});

test('runs at most 4 sources concurrently', async () => {
  let inFlight = 0;
  let peak = 0;
  const fetch = async () => {
    peak = Math.max(peak, ++inFlight);
    await new Promise((r) => setTimeout(r, 5));
    inFlight--;
    return new Response(EMPTY);
  };
  await runSearch({ refs: ['5711'], telegram: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], woocommerce: [], fetch, now: NOW });
  assert.equal(peak, 4);
});
