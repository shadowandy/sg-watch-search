import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchShopify } from '../skills/sg-watch-search/scripts/lib/shopify.mjs';
import { fixture, fakeFetch } from './helpers.mjs';

const WD = JSON.parse(fixture('shop-watchdistrict-126710.json'));
const SITE = 'https://watchdistrict.store';
const EMPTY = { body: { products: [] } };
const page = (n) => (u) => new URL(u).searchParams.get('page') === String(n);
const noSleep = async () => {};
const sleeper = () => {
  const waits = [];
  const fn = async (ms) => void waits.push(ms);
  fn.waits = waits;
  return fn;
};

// A one-page catalogue of `products`, then an empty page.
const shop = (products, extra = []) => fakeFetch([...extra, [page(1), { body: { products } }], ['/products.json', EMPTY]]);

const body = (fields) => Object.entries(fields).map(([k, v]) => `<p><strong>${k}:</strong> ${v}</p>`).join('\n');
const product = (id, over = {}) => ({
  id,
  title: `Rolex Submariner 124060 #${id}`,
  handle: `sub-124060-${id}`,
  body_html: body({ 'Watch Reference': '41mm Rolex Submariner 124060', 'Series / Year': 'Dec 2026', Condition: 'Brand New' }),
  published_at: '2026-12-10T10:00:00+08:00',
  variants: [{ sku: `FP${id}`, available: true, price: '12888.00' }],
  ...over,
});
const brief = (results) => results.map((r) => [r.link.split('/').at(-1), r.condition, r.dated, r.price?.amount ?? null, r.flags]);

test('watchdistrict.store: crawls products.json until an empty page; sold dropped; partial variants flagged', async () => {
  const fetch = shop(WD.products);
  const sleep = sleeper();
  const { results, warnings } = await searchShopify({ site: SITE, ref: '126710BLNR', fetch, sleep });
  assert.deepEqual(warnings, []);
  assert.deepEqual(fetch.calls, [`${SITE}/products.json?limit=250&page=1`, `${SITE}/products.json?limit=250&page=2`]);
  assert.deepEqual(sleep.waits, [250], 'a short pause between pages');
  assert.deepEqual(brief(results), [
    ['40mm-rolex-gmtmaster-ii-126710blnr-black-dial-30-october-2023-fp12594', 'Lightly Used', '2023-10', 20388, []],
    ['40mm-rolex-gmtmaster-ii-126710blnr-black-dial-3-dec-2026-fpc2373', 'Brand New', '2026-12', 24688, []],
    ['40mm-rolex-gmtmaster-ii-126710blro-black-dial-est-2020s-fpc2126', 'Lightly Used', null, 24588, ['partial_ref_match']],
  ]);
  assert.deepEqual(results[1], {
    source: 'watchdistrict.store',
    source_type: 'shopify',
    matched_ref: '126710BLNR',
    condition: 'Brand New',
    dated: '2026-12',
    price: { amount: 24688, currency: 'SGD' },
    link: `${SITE}/products/40mm-rolex-gmtmaster-ii-126710blnr-black-dial-3-dec-2026-fpc2373`,
    permalink: `${SITE}/products/40mm-rolex-gmtmaster-ii-126710blnr-black-dial-3-dec-2026-fpc2373`,
    date_posted: '2026-12-14T12:11:27+08:00',
    sku: 'FPC2373',
    flags: [],
  });
});

test('watchdistrict.store: parenthetical dropped from Condition, Undated Est. is not dated, sub-1000 prices kept', async () => {
  const { results } = await searchShopify({ site: 'watchdistrict.store', ref: '1512', fetch: shop(WD.products), sleep: noSleep });
  assert.deepEqual(brief(results), [
    ['335mm-omega-constellation-15123000-silver-dial-undated-est-2000s-fp12673', 'Lightly Used', null, 1888, []],
  ]);
  const cheap = await searchShopify({ site: SITE, ref: '124060', sleep: noSleep, fetch: shop([product(1, { variants: [{ sku: 'x', available: true, price: '888.00' }] })]) });
  assert.deepEqual(cheap.results[0].price, { amount: 888, currency: 'SGD' });
});

test('ref matched in the Watch Reference (or Watch Ref.) line when the title lacks it; other body lines are not searched', async () => {
  const products = [
    product(1, { title: 'Rolex Submariner' }),
    product(2, { title: 'Rolex Submariner', body_html: body({ 'Watch Reference': 'Rolex Submariner', Remarks: 'Swapped from a 124060' }) }),
    product(3, { title: 'Rolex Submariner', body_html: '<p class="p1"><strong>Watch Ref.:</strong><span> Rolex <meta charset="utf-8">124060</span><br></p>' }),
  ];
  const { results } = await searchShopify({ site: SITE, ref: '124060', fetch: shop(products), sleep: noSleep });
  assert.deepEqual(results.map((r) => r.sku), ['FP1', 'FP3']);
});

test('sold means every variant unavailable or a 0.00 price; price and sku from the first available variant', async () => {
  const products = [
    product(1, { variants: [{ sku: 'a', available: false, price: '12000.00' }, { sku: 'b', available: false, price: '12000.00' }] }),
    product(2, { variants: [{ sku: 'c', available: true, price: '0.00' }] }),
    product(3, { variants: [{ sku: 'd', available: false, price: '9000.00' }, { sku: 'e', available: true, price: '15888.00' }] }),
    product(4, { variants: [] }),
  ];
  const { results } = await searchShopify({ site: SITE, ref: '124060', fetch: shop(products), sleep: noSleep });
  assert.deepEqual(results.map((r) => [r.sku, r.price]), [['e', { amount: 15888, currency: 'SGD' }]]);
});

test('missing Condition and Series / Year are null; missing published_at is flagged no_date and survives since', async () => {
  const products = [
    product(1, { body_html: body({ 'Watch Reference': 'Rolex 124060' }), published_at: null }),
    product(2, { published_at: '2026-11-30T23:59:59+08:00' }),
    product(3, { body_html: body({ 'Series / Year': 'Undated Est. 2010s', Condition: 'Like New (Full Stickers)' }) }),
  ];
  const { results } = await searchShopify({
    site: SITE, ref: '124060', fetch: shop(products), sleep: noSleep, since: new Date('2026-12-01T00:00:00+08:00'),
  });
  assert.deepEqual(brief(results), [
    ['sub-124060-1', null, null, 12888, ['no_date']],
    ['sub-124060-3', 'Like New', null, 12888, []],
  ]);
});

test('the catalogue is crawled once per site and reused across refs via a shared cache', async () => {
  const fetch = shop(WD.products);
  const cache = new Map();
  await searchShopify({ site: SITE, ref: '126710BLNR', fetch, cache, sleep: noSleep });
  const { results } = await searchShopify({ site: 'watchdistrict.store', ref: '1512', fetch, cache, sleep: noSleep });
  assert.equal(results.length, 1);
  assert.equal(fetch.calls.length, 2);
});

test('multi-page catalogue: pages are fetched one at a time with a pause between', async () => {
  let inFlight = 0;
  let peak = 0;
  const inner = fakeFetch([
    [page(1), { body: { products: [product(1)] } }],
    [page(2), { body: { products: [product(2)] } }],
    ['/products.json', EMPTY],
  ]);
  const fetch = async (url, init) => {
    peak = Math.max(peak, ++inFlight);
    try {
      return await inner(url, init);
    } finally {
      inFlight--;
    }
  };
  const sleep = sleeper();
  const { results } = await searchShopify({ site: SITE, ref: '124060', fetch, sleep });
  assert.deepEqual(results.map((r) => r.sku), ['FP1', 'FP2']);
  assert.deepEqual(inner.calls.map((u) => new URL(u).searchParams.get('page')), ['1', '2', '3']);
  assert.deepEqual(sleep.waits, [250, 250]);
  assert.equal(peak, 1);
});

test('429 waits Retry-After (at most 10s) and retries once', async () => {
  for (const [retryAfter, wait] of [['3', 3000], ['60', 10000], [undefined, 10000]]) {
    let hits = 0;
    const fetch = fakeFetch([
      [page(1), () => (hits++ ? { body: { products: [product(1)] } } : { status: 429, body: '', headers: retryAfter ? { 'Retry-After': retryAfter } : {} })],
      ['/products.json', EMPTY],
    ]);
    const sleep = sleeper();
    const { results, warnings } = await searchShopify({ site: SITE, ref: '124060', fetch, sleep });
    assert.deepEqual(warnings, []);
    assert.equal(results.length, 1);
    assert.deepEqual(sleep.waits, [wait, 250], `Retry-After ${retryAfter}`);
  }
});

test('429 twice stops the crawl with a warning and keeps products already fetched', async () => {
  const fetch = fakeFetch([
    [page(1), { body: { products: [product(1)] } }],
    [page(2), { status: 429, body: '', headers: { 'Retry-After': '1' } }],
  ]);
  const { results, warnings } = await searchShopify({ site: SITE, ref: '124060', fetch, sleep: noSleep });
  assert.deepEqual(results.map((r) => r.sku), ['FP1']);
  assert.deepEqual(warnings, [{ source: 'watchdistrict.store', message: 'rate limited after page 1, results may be incomplete' }]);
  assert.equal(fetch.calls.length, 3, 'page 1, page 2, one retry of page 2');
});

test('crawl stops at 40 pages with a warning', async () => {
  const fetch = fakeFetch([['/products.json', { body: { products: [product(1)] } }]]);
  const { warnings } = await searchShopify({ site: SITE, ref: '5711', fetch, sleep: noSleep });
  assert.equal(fetch.calls.length, 40);
  assert.deepEqual(warnings, [
    { source: 'watchdistrict.store', message: 'catalog scan capped at 40 pages; remaining products not searched' },
  ]);
});

test('other HTTP failures and bad JSON throw; requests carry the User-Agent', async () => {
  await assert.rejects(searchShopify({ site: SITE, ref: '5711', fetch: fakeFetch([['/products.json', { status: 503, body: '' }]]), sleep: noSleep }), /HTTP 503/);
  await assert.rejects(searchShopify({ site: SITE, ref: '5711', fetch: fakeFetch([['/products.json', { body: '<html>' }]]), sleep: noSleep }), /JSON/);
  const seen = [];
  const fetch = async (url, init) => {
    seen.push(init.headers['User-Agent']);
    return new Response('{"products":[]}');
  };
  await searchShopify({ site: SITE, ref: '5711', fetch, userAgent: 'TestAgent/1.0', sleep: noSleep });
  assert.deepEqual(seen, ['TestAgent/1.0']);
});
