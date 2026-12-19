import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteBase, siteName, searchWoo } from '../skills/sg-watch-search/scripts/lib/woocommerce.mjs';
import { fixture, fakeFetch } from './helpers.mjs';

const PRODUCTS = JSON.parse(fixture('wc-126710.json'));
const HEADERS = JSON.parse(fixture('wc-126710.headers.json'));
const DATES = JSON.parse(fixture('wp-126710-dates.json'));
const SYN = JSON.parse(fixture('wc-synthetic.json'));
const SITE = 'https://sgwatches.com.sg';

const liveFetch = (dates = { body: DATES }) =>
  fakeFetch([
    ['/wc/store/v1/products', { body: PRODUCTS, headers: HEADERS }],
    ['/wp/v2/product', dates],
  ]);

test('siteBase and siteName accept bare domains or URLs', () => {
  assert.equal(siteBase('sgwatches.com.sg'), 'https://sgwatches.com.sg');
  assert.equal(siteBase('https://sgwatches.com.sg/'), 'https://sgwatches.com.sg');
  assert.equal(siteBase('http://shop.example.com/store/'), 'http://shop.example.com/store');
  assert.equal(siteName('https://sgwatches.com.sg/'), 'sgwatches.com.sg');
});

test('searchWoo queries the Store API by digits and joins dates from WP REST by id', async () => {
  const fetch = liveFetch();
  const { results, warnings } = await searchWoo({ site: SITE, ref: '126710BLNR', fetch });
  assert.deepEqual(warnings, []);
  assert.equal(fetch.calls[0], `${SITE}/wp-json/wc/store/v1/products?search=126710&per_page=100&page=1`);
  assert.equal(
    fetch.calls[1],
    `${SITE}/wp-json/wp/v2/product?include=${PRODUCTS.map((p) => p.id).join(',')}&per_page=100&_fields=id,date`,
  );
  assert.equal(results.length, 9);
  assert.deepEqual(results.find((r) => r.sku === '126710BLNR DEC 2023'), {
    source: 'sgwatches.com.sg',
    source_type: 'woocommerce',
    matched_ref: '126710BLNR',
    condition: 'Pre-owned',
    dated: '2023-12',
    price: { amount: 20300, currency: 'SGD' },
    link: 'https://sgwatches.com.sg/products/gmt-master-ii-batman-returns-126710blnr/',
    permalink: 'https://sgwatches.com.sg/products/gmt-master-ii-batman-returns-126710blnr/',
    date_posted: '2026-12-01T15:32:21+08:00',
    sku: '126710BLNR DEC 2023',
    flags: [],
  });
  const partial = results.filter((r) => r.flags.includes('partial_ref_match')).map((r) => r.sku.slice(0, 10));
  assert.deepEqual(partial.sort(), ['126710BLRO', '126710GRNR', '126710GRNR', '126710GRNR', '126710GRNR']);
});

test('searchWoo with since drops older listings and keeps undated ones flagged no_date', async () => {
  const dates = { body: DATES.filter((d) => d.id !== 28470) };
  const { results } = await searchWoo({
    site: SITE, ref: '126710BLNR', fetch: liveFetch(dates), since: new Date('2026-12-02T00:00:00+08:00'),
  });
  assert.deepEqual(
    results.map((r) => [r.sku, r.date_posted, r.flags]),
    [
      ['126710GRNR JUN 2026 LNIB-1', '2026-12-06T14:21:57+08:00', ['partial_ref_match']],
      ['126710BLRO APR 2023-1', null, ['partial_ref_match', 'no_date']],
    ],
  );
});

test('searchWoo without since keeps every date; failed date lookup is a warning', async () => {
  const { results, warnings } = await searchWoo({ site: SITE, ref: '126710BLNR', fetch: liveFetch({ status: 503 }) });
  assert.equal(results.length, 9);
  assert.ok(results.every((r) => r.date_posted === null && r.flags.includes('no_date')));
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].source, 'sgwatches.com.sg');
  assert.match(warnings[0].message, /^date lookup failed: HTTP 503/);
});

test('searchWoo paginates until X-WP-TotalPages', async () => {
  const fetch = fakeFetch([
    ['&page=1', { body: PRODUCTS.slice(0, 5), headers: { 'X-WP-TotalPages': '2' } }],
    ['&page=2', { body: PRODUCTS.slice(5), headers: { 'X-WP-TotalPages': '2' } }],
    ['/wp/v2/product', { body: DATES }],
  ]);
  const { results } = await searchWoo({ site: SITE, ref: '126710BLNR', fetch });
  assert.equal(results.length, 9);
  assert.equal(fetch.calls.filter((u) => u.includes('/wc/store/')).length, 2);
});

test('searchWoo: all-digit refs, minor units, currencies; sold items dropped; sub-1000 price is no_price', async () => {
  const fetch = fakeFetch([
    ['/wc/store/v1/products', { body: SYN, headers: { 'X-WP-TotalPages': '1' } }],
    ['/wp/v2/product', { body: [{ id: 501, date: '2026-12-01T10:00:00' }, { id: 503, date: '2026-12-02T10:00:00' }] }],
  ]);
  const { results } = await searchWoo({ site: 'shop.example.com', ref: '5711', fetch });
  assert.equal(fetch.calls[0], 'https://shop.example.com/wp-json/wc/store/v1/products?search=5711&per_page=100&page=1');
  assert.deepEqual(
    results.map((r) => [r.permalink.split('/').at(-2), r.condition, r.price, r.flags]),
    [
      ['nautilus-5711', 'Like New', { amount: 1880000, currency: 'HKD' }, []],
      ['nautilus-por', null, null, ['no_price']],
    ],
  );
});

test('searchWoo: empty search falls back to an (empty) catalog scan, no date lookup; errors throw', async () => {
  const fetch = fakeFetch([['/wc/store/', { body: [], headers: { 'X-WP-TotalPages': '0' } }]]);
  assert.deepEqual(await searchWoo({ site: SITE, ref: '5711', fetch }), { results: [], warnings: [] });
  assert.deepEqual(fetch.calls, [
    `${SITE}/wp-json/wc/store/v1/products?search=5711&per_page=100&page=1`,
    `${SITE}/wp-json/wc/store/v1/products?per_page=100&page=1`,
  ]);
  await assert.rejects(searchWoo({ site: SITE, ref: '5711', fetch: fakeFetch([]) }), /HTTP 404/);
  await assert.rejects(
    searchWoo({ site: SITE, ref: '5711', fetch: fakeFetch([['/wc/store/', { body: '<html>blocked' }]]) }),
    /JSON/,
  );
});
