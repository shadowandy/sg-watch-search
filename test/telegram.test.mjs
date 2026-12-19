import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channelName, parseTelegramPage, searchTelegram } from '../skills/sg-watch-search/scripts/lib/telegram.mjs';
import { fixture, fakeFetch } from './helpers.mjs';

const P1 = fixture('tg-timesavenue-126710BLNR-p1.html');
const P2 = fixture('tg-timesavenue-126710BLNR-p2.html');
const EMPTY = fixture('tg-timesavenue-126710-empty.html');
const PROMO = fixture('tg-houseofwatches_sg-126710.html');
const SYN = fixture('tg-synthetic.html');

test('channelName accepts bare names, @names and t.me URLs', () => {
  assert.equal(channelName('timesavenue'), 'timesavenue');
  assert.equal(channelName('@timesavenue'), 'timesavenue');
  assert.equal(channelName('https://t.me/s/timesavenue'), 'timesavenue');
  assert.equal(channelName('https://t.me/timesavenue/'), 'timesavenue');
  assert.equal(channelName(' t.me/s/Brightime?q=1 '), 'Brightime');
});

test('parseTelegramPage extracts messages from a live page', () => {
  const msgs = parseTelegramPage(P1);
  assert.equal(msgs.length, 20);
  const m = msgs.find((x) => x.id === 3080);
  assert.equal(m.datetime, '2026-08-02T09:34:37+00:00');
  assert.equal(m.permalink, 'https://t.me/timesavenue/3080');
  assert.equal(m.productLink, 'https://horologymaison.com/collection/');
  assert.match(m.text, /^Preowned 2021 Feb Rolex GMT Master 2 Stainless Steel 126710BLNR Jubilee"Batgirl"\n/);
  assert.match(m.text, /Price: S\$21,600/);
  assert.equal(msgs.find((x) => x.id === 3053).productLink, null, 'bit.ly is not a product link');
});

test('parseTelegramPage: empty search page, generic links, decoded hrefs, photo-only posts', () => {
  assert.deepEqual(parseTelegramPage(EMPTY), []);
  const msgs = parseTelegramPage(SYN);
  assert.deepEqual(msgs.map((m) => m.id), [101, 102, 103], 'photo-only post skipped');
  assert.equal(msgs[0].productLink, 'https://dealer.example.com/product/gmt-batman?ref=tg&id=7');
  assert.equal(msgs[1].productLink, null, 't.me and linktr.ee excluded');
  assert.equal(msgs[2].productLink, null, 'tiktok excluded');
});

const pagedFetch = () =>
  fakeFetch([
    [(u) => u.includes('q=126710BLNR') && !u.includes('before='), { body: P1 }],
    [(u) => u.includes('q=126710BLNR') && u.includes('before=3053'), { body: P2 }],
    [(u) => u.includes('q=126710BLNR') && u.includes('before=2989'), { body: EMPTY }],
    ['q=126710', { body: EMPTY }],
  ]);

test('searchTelegram stops at the first page older than since', async () => {
  const fetch = pagedFetch();
  const { results, warnings } = await searchTelegram({
    channel: 'timesavenue', ref: '126710BLNR', since: new Date('2026-11-01T00:00:00+08:00'), fetch,
  });
  assert.deepEqual(fetch.calls, [
    'https://t.me/s/timesavenue?q=126710BLNR',
    'https://t.me/s/timesavenue?q=126710',
  ]);
  assert.deepEqual(warnings, []);
  assert.deepEqual(results.map((r) => r.permalink.split('/').pop()), ['3280', '3299', '3300', '3315', '3316']);
  const r = results.find((x) => x.permalink.endsWith('/3316'));
  assert.deepEqual(r, {
    source: 'timesavenue',
    source_type: 'telegram',
    matched_ref: '126710BLNR',
    condition: 'Brand New',
    dated: '2026-08',
    price: { amount: 22850, currency: 'SGD' },
    link: 'https://horologymaison.com/collection/',
    permalink: 'https://t.me/timesavenue/3316',
    date_posted: '2026-11-27T07:22:36+00:00',
    text: r.text,
    flags: [],
  });
  assert.deepEqual(results.map((x) => x.dated), ['2024-12', '2026-06', '2026-08', '2026-06', '2026-08']);
  const sold = results.find((x) => x.permalink.endsWith('/3280'));
  assert.equal(sold.link, 'https://t.me/timesavenue/3280');
  assert.deepEqual(sold.flags, ['no_price', 'no_product_link']);
});

test('searchTelegram pages backwards with before=<min id> until a page is empty', async () => {
  const fetch = pagedFetch();
  const { results, warnings } = await searchTelegram({
    channel: 'timesavenue', ref: '126710BLNR', since: new Date('2026-01-01T00:00:00+08:00'), fetch,
  });
  assert.deepEqual(fetch.calls.slice(0, 3), [
    'https://t.me/s/timesavenue?q=126710BLNR',
    'https://t.me/s/timesavenue?q=126710BLNR&before=3053',
    'https://t.me/s/timesavenue?q=126710BLNR&before=2989',
  ]);
  assert.equal(results.length, 22);
  assert.deepEqual(warnings, []);
});

test('searchTelegram warns when the page cap is hit before since', async () => {
  const { results, warnings } = await searchTelegram({
    channel: 'timesavenue', ref: '126710BLNR', since: new Date('2026-01-01T00:00:00+08:00'),
    fetch: pagedFetch(), maxPages: 1,
  });
  assert.equal(results.length, 20);
  assert.deepEqual(warnings, [
    { source: 'timesavenue', message: 'page cap reached at 2026-07-19; older listings not searched' },
  ]);
});

test('searchTelegram drops posts Telegram returned that do not mention the ref', async () => {
  const fetch = fakeFetch([['q=', { body: PROMO }]]);
  const { results } = await searchTelegram({
    channel: 'houseofwatches_sg', ref: '126710BLNR', since: new Date('2026-01-01T00:00:00+08:00'), fetch,
  });
  assert.deepEqual(results, []);
});

test('searchTelegram flags partial ref matches and dedupes posts across query terms', async () => {
  const fetch = fakeFetch([['q=', { body: SYN }]]);
  const { results } = await searchTelegram({
    channel: 'examplechan', ref: '126710BLNR', since: new Date('2026-12-01T00:00:00+08:00'), fetch,
  });
  assert.deepEqual(
    results.map((r) => [r.permalink, r.price, r.flags]),
    [
      ['https://t.me/examplechan/101', { amount: 14500, currency: 'USD' }, []],
      ['https://t.me/examplechan/102', { amount: 95000, currency: 'HKD' }, ['no_product_link', 'partial_ref_match']],
    ],
  );
  assert.equal(results[0].link, 'https://dealer.example.com/product/gmt-batman?ref=tg&id=7');
});

test('searchTelegram throws on HTTP errors', async () => {
  const fetch = fakeFetch([['q=', { status: 500, body: 'oops' }]]);
  await assert.rejects(
    searchTelegram({ channel: 'x', ref: '5711', since: new Date('2026-12-01'), fetch }),
    /HTTP 500/,
  );
});

test('social profile links are not product links', () => {
  const html = `<div class="tgme_widget_message" data-post="HengWatch/1"><div class="tgme_widget_message_text js-message_text" dir="auto">126711CHNR Priced at 💲21200 <a href="https://www.facebook.com/profile.php?id=1&amp;amp;x=y">FB</a></div><a class="tgme_widget_message_date" href="https://t.me/HengWatch/1"><time datetime="2026-12-19T10:00:00+00:00"></time></a></div>`;
  const [msg] = parseTelegramPage(html, 'HengWatch');
  assert.equal(msg.productLink, null);
});
