import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSearch } from '../skills/sg-watch-search/scripts/lib/search.mjs';
import { fixture, fakeFetch } from './helpers.mjs';

const SYN = fixture('tg-synthetic.html');
const EMPTY = fixture('tg-timesavenue-126710-empty.html');
const NOW = new Date('2026-12-19T12:00:00+08:00');

test('merges refs, keeps one result per permalink (first ref wins), sorts by condition tier', async () => {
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

test('results are sorted by condition tier, dated, then price', async () => {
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

test('each result carries matched_nickname right after matched_ref (null when the ref was typed)', async () => {
  const fetch = fakeFetch([['t.me/s/examplechan', { body: SYN }]]);
  const out = await runSearch({
    refs: ['126710GRNR', '126710BLNR'], nicknameOf: { '126710GRNR': 'Bruce Wayne' }, telegram: ['examplechan'], woocommerce: [], fetch, now: NOW,
  });
  assert.deepEqual(out.results.map((r) => r.matched_nickname), ['Bruce Wayne', 'Bruce Wayne']);
  assert.deepEqual(Object.keys(out.results[0]).slice(2, 4), ['matched_ref', 'matched_nickname']);
  const typed = await runSearch({ refs: ['126710BLNR'], telegram: ['examplechan'], woocommerce: [], fetch, now: NOW });
  assert.ok(typed.results.length > 0 && typed.results.every((r) => r.matched_nickname === null));
});

test('Shopify sites are crawled once per run across refs; a failed site is a per-Source error', async () => {
  const WD = JSON.parse(fixture('shop-watchdistrict-126710.json'));
  const fetch = fakeFetch([
    [(u) => u.startsWith('https://watchdistrict.store/products.json') && u.endsWith('page=1'), { body: WD }],
    ['watchdistrict.store/products.json', { body: { products: [] } }],
    ['down.store', { status: 503, body: '' }],
  ]);
  const waits = [];
  const out = await runSearch({
    refs: ['126710BLNR', '126710GRNR'], telegram: [], woocommerce: [], shopify: ['watchdistrict.store', 'down.store'],
    fetch, now: NOW, sleep: async (ms) => void waits.push(ms),
  });
  assert.equal(fetch.calls.filter((u) => u.includes('watchdistrict.store')).length, 2, 'page 1 and the empty page 2, once');
  assert.deepEqual(waits, [250]);
  assert.deepEqual(out.results.map((r) => [r.source_type, r.matched_ref, r.condition]), [
    ['shopify', '126710BLNR', 'Brand New'],
    ['shopify', '126710BLNR', 'Lightly Used'],
    ['shopify', '126710BLNR', 'Lightly Used'],
  ]);
  assert.deepEqual(out.errors, [
    { source: 'down.store', message: 'HTTP 503 for https://down.store/products.json?limit=250&page=1' },
    { source: 'down.store', message: 'HTTP 503 for https://down.store/products.json?limit=250&page=1' },
  ]);
  assert.equal(out.failed, false);
});
