// Per-site behaviour of the WooCommerce source, against trimmed live fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchWoo } from '../skills/sg-watch-search/scripts/lib/woocommerce.mjs';
import { fixture, fakeFetch } from './helpers.mjs';

const json = (name) => JSON.parse(fixture(name));
const site = (products, dates, extra = []) =>
  fakeFetch([
    ...extra,
    ['/wc/store/v1/products', { body: products, headers: { 'X-WP-TotalPages': '1' } }],
    ['/wp/v2/product', { body: dates }],
  ]);
const brief = (results) => results.map((r) => [r.permalink.split('/').at(-2), r.condition, r.price?.amount ?? null, r.flags]);

test('houseofwatches.sg: plain short_description condition; price 0 is sold', async () => {
  const fetch = site(json('wc-houseofwatches-126710.json'), json('wp-houseofwatches-dates.json'));
  const { results } = await searchWoo({ site: 'houseofwatches.sg', ref: '126710BLNR', fetch });
  assert.deepEqual(brief(results), [
    ['rolex-gmt-master-ii-batman-oyster-126710blnr-87', 'Almost New', 21250, []],
    ['rolex-gmt-master-ii-batman-oyster-126710blnr-86', 'Brand New', 22800, []],
    ['rolex-gmt-master-ii-bruce-wayne-oyster-126710grnr-2', 'Brand New', 23250, ['partial_ref_match']],
  ]);
  assert.equal(results[0].date_posted, '2026-11-19T11:09:36+08:00');
});

test('chuanwatch.com: price 0 is sold; HTML entities in names decoded before matching', async () => {
  const fetch = site(json('wc-chuanwatch-126710.json'), json('wp-chuanwatch-dates.json'));
  const { results } = await searchWoo({ site: 'chuanwatch.com', ref: '126710BLNR', fetch });
  assert.deepEqual(brief(results), [['rolex-gmt-master-ii-126710blnr-batgirl-jubilee-9', null, 21650, []]]);
  // &#8216; would otherwise put the digits 8216 into the match text
  const none = await searchWoo({ site: 'chuanwatch.com', ref: '8216', fetch });
  assert.deepEqual(none.results, []);
});

test('horologymaison.com: "Sold" tag drops items; condition from the name', async () => {
  const fetch = site(json('wc-horologymaison-126710.json'), json('wp-horologymaison-dates.json'));
  const { results } = await searchWoo({ site: 'horologymaison.com', ref: '126710BLNR', fetch });
  assert.deepEqual(brief(results), [
    ['new-rolex-gmt-master-2-126710blnr-oyster-batman-2', 'New', 22850, []],
    ['new-rolex-gmt-master-2-126710grnr-oyster-bruce-wayne', 'New', 23550, ['partial_ref_match']],
  ]);
});

test('watchexchange.sg: zero search results trigger a catalog scan; ref matched in the slug; Condition attribute', async () => {
  const fetch = site(json('wc-watchexchange-catalog.json'), json('wp-watchexchange-dates.json'), [
    ['search=', { body: json('wc-watchexchange-search-empty.json'), headers: { 'X-WP-TotalPages': '0' } }],
    ['/watches/', { body: '<html></html>' }],
  ]);
  const { results, warnings } = await searchWoo({ site: 'watchexchange.sg', ref: '116710BLNR', fetch });
  assert.deepEqual(warnings, []);
  assert.deepEqual(fetch.calls.slice(0, 2), [
    'https://watchexchange.sg/wp-json/wc/store/v1/products?search=116710&per_page=100&page=1',
    'https://watchexchange.sg/wp-json/wc/store/v1/products?per_page=100&page=1',
  ]);
  assert.deepEqual(brief(results), [
    ['gmt-master-ii-oyster-116710blnr-z31505', 'NOS', 18900, []],
    ['gmt-master-ii-oyster-116710blnr-z30576', 'Mint', 17700, []],
    ['gmt-master-ii-oyster-116710ln-z31060', 'Mint', 16500, ['partial_ref_match']],
  ]);
  assert.equal(results[0].sku, 'Z31505');
});

test('watchexchange.sg: dated read from each matched product page, after since', async () => {
  const page = fixture('wx-page-z31375.html');
  const fetch = site(json('wc-watchexchange-catalog.json'), json('wp-watchexchange-dates.json'), [
    ['search=', { body: [], headers: { 'X-WP-TotalPages': '0' } }],
    ['-z31505/', { body: page }],
    ['-z30576/', { body: '<html><p>Condition</p><p>Mint</p></html>' }],
    ['-z31060/', { status: 503, body: '' }],
  ]);
  const { results, warnings } = await searchWoo({ site: 'watchexchange.sg', ref: '116710BLNR', fetch });
  assert.deepEqual(results.map((r) => r.dated), ['2026-12', null, null]);
  assert.deepEqual(warnings, [{
    source: 'watchexchange.sg',
    message: 'dated lookup failed: HTTP 503 for https://watchexchange.sg/watches/rolex/gmt-master-ii/gmt-master-ii-oyster-116710ln-z31060/',
  }]);
  const pages = fetch.calls.filter((u) => u.includes('/watches/'));
  assert.equal(pages.length, 3, 'only matched listings are fetched');
  const later = site(json('wc-watchexchange-catalog.json'), json('wp-watchexchange-dates.json'), [
    ['search=', { body: [], headers: { 'X-WP-TotalPages': '0' } }],
    ['/watches/', { body: page }],
  ]);
  await searchWoo({ site: 'watchexchange.sg', ref: '116710BLNR', fetch: later, since: new Date('2026-12-18T00:00:00+08:00') });
  assert.deepEqual(later.calls.filter((u) => u.includes('/watches/')).map((u) => u.split('/').at(-2)),
    ['gmt-master-ii-oyster-116710ln-z31060'], 'listings dropped by since are not fetched');
});

test('other sites read dated from short_description and never fetch product pages', async () => {
  const fetch = site(json('wc-houseofwatches-126710.json'), json('wp-houseofwatches-dates.json'));
  await searchWoo({ site: 'houseofwatches.sg', ref: '126710BLNR', fetch });
  assert.equal(fetch.calls.filter((u) => !u.includes('/wp-json/')).length, 0);
});

test('catalog scan reuses one fetch per site via a shared cache', async () => {
  const fetch = site(json('wc-watchexchange-catalog.json'), json('wp-watchexchange-dates.json'), [
    ['search=', { body: [], headers: { 'X-WP-TotalPages': '0' } }],
    ['/watches/', { body: '<html></html>' }],
  ]);
  const cache = new Map();
  await searchWoo({ site: 'watchexchange.sg', ref: '116710BLNR', fetch, cache });
  await searchWoo({ site: 'watchexchange.sg', ref: '126710BLNR', fetch, cache });
  assert.equal(fetch.calls.filter((u) => u.includes('/wc/store/') && !u.includes('search=')).length, 1);
});

test('catalog scan stops at 20 pages with a warning', async () => {
  const fetch = fakeFetch([
    ['search=', { body: [], headers: { 'X-WP-TotalPages': '0' } }],
    ['/wc/store/', { body: [], headers: { 'X-WP-TotalPages': '25' } }],
  ]);
  const { results, warnings } = await searchWoo({ site: 'watchexchange.sg', ref: '116710BLNR', fetch });
  assert.deepEqual(results, []);
  assert.equal(fetch.calls.filter((u) => !u.includes('search=')).length, 20);
  assert.deepEqual(warnings, [
    { source: 'watchexchange.sg', message: 'catalog scan capped at 20 pages; remaining products not searched' },
  ]);
});

test('condition fallback order: li.new, then Condition attribute, then keywords in description, then name', async () => {
  const base = { permalink: 'https://s.example/p/x-5711/', sku: '', prices: { price: '5000000', currency_code: 'SGD', currency_minor_unit: 2 } };
  const products = [
    { ...base, id: 1, name: 'Mint 5711', short_description: '<li class="new">Pre-owned</li>', attributes: [{ name: 'Condition', terms: [{ name: 'LNIB' }] }] },
    { ...base, id: 2, name: 'Mint 5711', short_description: '<p>Brand New</p>', attributes: [{ name: 'condition', terms: [{ name: 'LNIB' }] }] },
    { ...base, id: 3, name: 'Mint 5711', short_description: '<p>Brand New / Almost New</p>' },
    { ...base, id: 4, name: 'NOS 2023 Patek 5711', short_description: '' },
    { ...base, id: 5, name: 'Patek 5711', short_description: '' },
  ].map((p) => ({ ...p, permalink: `https://s.example/p/x-5711-${p.id}/` }));
  const { results } = await searchWoo({ site: 's.example', ref: '5711', fetch: site(products, []) });
  assert.deepEqual(results.map((r) => r.condition), ['Pre-owned', 'LNIB', 'Brand New', 'NOS', null]);
});

test('requests carry the given User-Agent', async () => {
  const seen = [];
  const fetch = async (url, init) => {
    seen.push(init.headers['User-Agent']);
    return new Response('[]', { headers: { 'X-WP-TotalPages': '0' } });
  };
  await searchWoo({ site: 's.example', ref: '5711', fetch, userAgent: 'TestAgent/1.0' });
  assert.ok(seen.length > 0 && seen.every((ua) => ua === 'TestAgent/1.0'));
});

test('dated falls back to the long description (houseofwatches.sg, horologymaison.com wording)', async () => {
  const base = { sku: '', short_description: '<p>Brand New</p>', prices: { price: '2815000', currency_code: 'SGD', currency_minor_unit: 2 } };
  const products = [
    { ...base, id: 1, name: 'Rolex Gmt Master II Rootbeer Oyster 126711CHNR',
      description: '<p><strong>Condition:</strong> Brand New<br /><strong>Dated:</strong> November 2026<br /><strong>Warranty Coverage:</strong> Rolex International 5 Years Warranty valid till November 2031</p>' },
    { ...base, id: 2, name: 'New Rolex 126711CHNR', description: '<p>Box w Warranty Card &amp; Booklets</p>\n<p>Dated:</p>\n<p>2026 Aug</p>' },
    { ...base, id: 3, name: 'Rolex 126711CHNR', short_description: '<p>Originally Purchased On JAN 2022</p>', description: '<p>Dated: May 2020</p>' },
    { ...base, id: 4, name: 'Rolex 126711CHNR', description: '' },
  ].map((p) => ({ ...p, permalink: `https://s.example/p/x-126711chnr-${p.id}/` }));
  const { results } = await searchWoo({ site: 's.example', ref: '126711CHNR', fetch: site(products, []) });
  assert.deepEqual(results.map((r) => r.dated), ['2026-11', '2026-08', '2022-01', null], 'short_description wins over description');
});

test('www.brightime.sg: Condition attribute, Dated: in short_description, ref in name despite a 116710 slug', async () => {
  const fetch = site(json('wc-brightime-126710.json'), json('wp-brightime-dates.json'));
  const { results, warnings } = await searchWoo({ site: 'https://www.brightime.sg', ref: '126710BLNR', fetch });
  assert.deepEqual(warnings, []);
  assert.deepEqual(
    results.map((r) => [r.source, r.permalink.split('/').at(-2), r.condition, r.dated, r.price.amount, r.flags]),
    [
      ['www.brightime.sg', 'rolex-gmt-master-ii-126710blnr-batman-5', 'Brand New', '2026-12', 22750, []],
      ['www.brightime.sg', 'rolex-gmt-master-ii-126710blnr-batman-3', 'Pre-owned', '2023-12', 20350, []],
      ['www.brightime.sg', 'gmt-master-ii-batman-116710blnr-3-3', 'Brand New', '2026-11', 22650, []],
    ],
  );
  assert.equal(fetch.calls.filter((u) => !u.includes('/wp-json/')).length, 0, 'no product page fetches');
});
