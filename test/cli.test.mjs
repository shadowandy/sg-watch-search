import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main } from '../skills/sg-watch-search/scripts/sg-watch-search.mjs';
import { fixture, fakeFetch } from './helpers.mjs';

const P1 = fixture('tg-timesavenue-126710BLNR-p1.html');
const EMPTY = fixture('tg-timesavenue-126710-empty.html');
const PRODUCTS = JSON.parse(fixture('wc-126710.json'));
const DATES = JSON.parse(fixture('wp-126710-dates.json'));
const SHOP = JSON.parse(fixture('shop-watchdistrict-126710.json'));

function run(argv, { fetch = fakeFetch([]), files = {} } = {}) {
  let stdout = '';
  let stderr = '';
  const readFile = (p) => {
    if (p in files) return files[p];
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
  };
  return main(argv, {
    fetch, env: {}, home: '/h', readFile, now: new Date('2026-12-19T12:00:00+08:00'), sleep: async () => {},
    stdout: (s) => (stdout += s), stderr: (s) => (stderr += s),
  }).then((code) => ({ code, stdout, stderr }));
}

const liveFetch = () =>
  fakeFetch([
    [(u) => u.includes('t.me/s/timesavenue?q=126710BLNR') && !u.includes('before'), { body: P1 }],
    ['t.me/s/', { body: EMPTY }],
    ['/wc/store/', { body: PRODUCTS, headers: { 'X-WP-TotalPages': '1' } }],
    ['/wp/v2/', { body: DATES }],
    ['/products/', { body: '<html></html>' }], // product pages, fetched for dated on watchexchange.sg
    ['/products.json', { body: { products: [] } }],
  ]);

test('text output: grouped by ref, sorted by condition, dated and price; partial matches last', async () => {
  const { code, stdout, stderr } = await run(['--model', 'Batman', '--since', '2026-11-20', '--channels', 'timesavenue'], { fetch: liveFetch() });
  assert.equal(code, 0);
  assert.equal(stderr, '');
  assert.deepEqual(stdout.trim().split('\n'), [
    '126710BLNR / Batman',
    '- [timesavenue] 2026-11-27 | Brand New | dated 2026-08 | S$22,850 | https://horologymaison.com/collection/',
    '- [timesavenue] 2026-11-26 | Brand New | dated 2026-06 | S$24,300 | https://horologymaison.com/collection/',
    '- [sgwatches.com.sg] 2026-12-01 | Pre-owned | dated 2024-07 | S$22,500 | https://sgwatches.com.sg/products/gmt-master-ii-batgirl-126710blnr/',
    '- [sgwatches.com.sg] 2026-12-01 | Pre-owned | dated 2024-01 | S$22,300 | https://sgwatches.com.sg/products/gmt-master-ii-batgirl-126710blnr-4/',
    '- [sgwatches.com.sg] 2026-12-01 | Pre-owned | dated 2023-12 | S$20,300 | https://sgwatches.com.sg/products/gmt-master-ii-batman-returns-126710blnr/',
    '- [sgwatches.com.sg] 2026-12-01 | Pre-owned | dated 2022-01 | S$21,300 | https://sgwatches.com.sg/products/gmt-master-ii-batgirl-126710blnr-2/',
    'Possible matches (variant not stated)',
    '- [sgwatches.com.sg] 2026-12-06 | Brand New | dated 2026-11 | S$23,900 | https://sgwatches.com.sg/products/gmt-master-ii-bruce-wayne-126710grnr-4/',
    '- [sgwatches.com.sg] 2026-12-01 | Unworn | dated 2026-08 | S$26,200 | https://sgwatches.com.sg/products/gmt-master-ii-bruce-wayne-126710grnr/',
    '- [sgwatches.com.sg] 2026-12-01 | Pre-owned | dated 2026-06 | S$22,500 | https://sgwatches.com.sg/products/gmt-master-ii-bruce-wayne-126710grnr-3/',
    '- [sgwatches.com.sg] 2026-12-01 | Pre-owned | dated 2025-07 | S$25,200 | https://sgwatches.com.sg/products/gmt-master-ii-bruce-wayne-126710grnr-2/',
  ]);
});

test('--json output carries results, warnings and errors', async () => {
  const { code, stdout } = await run(
    ['--model', '126710BLNR,Daytona', '--source', 'telegram', '--channels', 'timesavenue', '--since', '2026-11-25', '--json'],
    { fetch: liveFetch() },
  );
  assert.equal(code, 0);
  const out = JSON.parse(stdout);
  assert.deepEqual(Object.keys(out), ['results', 'warnings', 'errors']);
  assert.deepEqual(out.results.map((r) => r.permalink), ['https://t.me/timesavenue/3316', 'https://t.me/timesavenue/3315']);
  assert.equal(out.results[0].text.split('\n')[0], 'Brand New 2026 Aug Rolex GMT Master 2 Stainless Steel 126710BLNR  Oyster "Batman"');
  assert.deepEqual(out.results.map((r) => r.matched_nickname), [null, null]);
  assert.deepEqual(out.warnings, [{ source: 'model', message: '"Daytona" is not a known nickname or reference; searching it as typed' }]);
  assert.deepEqual(out.errors, []);
});

test('--source woocommerce with --sites override skips Telegram', async () => {
  const fetch = liveFetch();
  const { code } = await run(['--model', '126710BLNR', '--source', 'woocommerce', '--sites', 'https://shop.example.com/'], { fetch });
  assert.equal(code, 0);
  assert.ok(fetch.calls.every((u) => u.startsWith('https://shop.example.com/wp-json/')));
});

test('--source shopify crawls the configured Shopify sites only', async () => {
  const fetch = fakeFetch([
    [(u) => u.endsWith('page=1'), { body: SHOP }],
    ['/products.json', { body: { products: [] } }],
  ]);
  const { code, stdout } = await run(['--model', '126710BLNR', '--source', 'shopify'], { fetch });
  assert.equal(code, 0);
  assert.deepEqual(fetch.calls, [
    'https://watchdistrict.store/products.json?limit=250&page=1',
    'https://watchdistrict.store/products.json?limit=250&page=2',
  ]);
  assert.deepEqual(stdout.trim().split('\n'), [
    '126710BLNR',
    '- [watchdistrict.store] 2026-12-14 | Brand New | dated 2026-12 | S$24,688 | https://watchdistrict.store/products/40mm-rolex-gmtmaster-ii-126710blnr-black-dial-3-dec-2026-fpc2373',
    '- [watchdistrict.store] 2026-12-16 | Lightly Used | dated 2023-10 | S$20,388 | https://watchdistrict.store/products/40mm-rolex-gmtmaster-ii-126710blnr-black-dial-30-october-2023-fp12594',
    'Possible matches (variant not stated)',
    '- [watchdistrict.store] 2026-10-22 | Lightly Used | dated ? | S$24,588 | https://watchdistrict.store/products/40mm-rolex-gmtmaster-ii-126710blro-black-dial-est-2020s-fpc2126',
  ]);
});

test('--shopify-sites replaces the Shopify list; the default source all includes Shopify; --sites stays WooCommerce-only', async () => {
  const fetch = fakeFetch([['/products.json', { body: { products: [] } }], ['/wc/store/', { body: [], headers: { 'X-WP-TotalPages': '0' } }]]);
  await run(['--model', '5711', '--channels', 'a', '--sites', 'w.example', '--shopify-sites', 'a.store,https://b.store/'], { fetch });
  assert.deepEqual(fetch.calls.filter((u) => u.includes('/products.json')), [
    'https://a.store/products.json?limit=250&page=1',
    'https://b.store/products.json?limit=250&page=1',
  ]);
  assert.ok(!fetch.calls.some((u) => u.includes('w.example/products.json') || u.includes('a.store/wp-json')));
  const woo = fakeFetch([['/wc/store/', { body: [], headers: { 'X-WP-TotalPages': '0' } }]]);
  await run(['--model', '5711', '--source', 'woocommerce', '--sites', 'w.example', '--shopify-sites', 'a.store'], { fetch: woo });
  assert.ok(woo.calls.every((u) => u.startsWith('https://w.example/wp-json/')));
});

test('user config replaces the Shopify site list', async () => {
  const fetch = fakeFetch([['/products.json', { body: { products: [] } }]]);
  await run(['--model', '5711', '--source', 'shopify'], { fetch, files: { '/h/.config/sg-watch-search/config.json': '{"shopify": ["mine.store"]}' } });
  assert.deepEqual(fetch.calls, ['https://mine.store/products.json?limit=250&page=1']);
});

test('text mode lists warnings and errors under Coverage on stdout; empty results note on stderr; all failing exits 1', async () => {
  const fetch = fakeFetch([['t.me/s/', { status: 502 }]]);
  const { code, stdout, stderr } = await run(['--model', '5711,Daytona', '--source', 'telegram', '--channels', 'a,b'], { fetch });
  assert.equal(code, 1);
  assert.equal(stdout, [
    'Coverage',
    '- [model] "Daytona" is not a known nickname or reference; searching it as typed',
    '- [a] HTTP 502 for https://t.me/s/a?q=5711',
    '- [b] HTTP 502 for https://t.me/s/b?q=5711',
    '- [a] HTTP 502 for https://t.me/s/a?q=DAYTONA',
    '- [b] HTTP 502 for https://t.me/s/b?q=DAYTONA',
    '',
  ].join('\n'));
  assert.equal(stderr, 'No listings found.\n');
});

test('--json mode still echoes errors (not warnings) to stderr', async () => {
  const fetch = fakeFetch([['t.me/s/', { status: 502 }]]);
  const { code, stderr } = await run(['--model', '5711,Daytona', '--source', 'telegram', '--channels', 'a', '--json'], { fetch });
  assert.equal(code, 1);
  assert.equal(stderr, '[a] HTTP 502 for https://t.me/s/a?q=5711\n[a] HTTP 502 for https://t.me/s/a?q=DAYTONA\n');
});

test('usage errors and invalid config exit 1 with a message', async () => {
  const usage = await run(['--since', '2026-01-01']);
  assert.equal(usage.code, 1);
  assert.match(usage.stderr, /--model is required\nUsage: node sg-watch-search\.mjs --model/);
  const bad = await run(['--model', '5711'], { files: { '/h/.config/sg-watch-search/config.json': '{oops' } });
  assert.equal(bad.code, 1);
  assert.match(bad.stderr, /^Invalid config \/h\/\.config\/sg-watch-search\/config\.json: /);
});

test('user config replaces the channel list', async () => {
  const fetch = fakeFetch([['t.me/s/', { body: EMPTY }]]);
  await run(['--model', '5711', '--source', 'telegram'], { fetch, files: { '/h/.config/sg-watch-search/config.json': '{"telegram": ["@mine"]}' } });
  assert.deepEqual(fetch.calls, ['https://t.me/s/mine?q=5711']);
});

test('every request uses the User-Agent from the resolved config', async () => {
  const agents = new Set();
  const fetch = async (url, init) => {
    agents.add(init.headers['User-Agent']);
    return new Response(url.includes('t.me') ? EMPTY : '[]');
  };
  await run(['--model', '5711', '--channels', 'a', '--sites', 'b.example'], {
    fetch, files: { '/h/.config/sg-watch-search/config.json': '{"userAgent": "CustomAgent/3"}' },
  });
  assert.deepEqual([...agents], ['CustomAgent/3']);
});
