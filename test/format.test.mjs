import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLine } from '../skills/sg-watch-search/scripts/lib/format.mjs';

test('formatLine renders the agreed one-line layout in Singapore dates', () => {
  assert.equal(
    formatLine({
      source: 'timesavenue', matched_ref: '126710BLNR', condition: 'Mint', price: { amount: 22800, currency: 'SGD' },
      link: 'https://example.com/p', date_posted: '2026-11-27T17:22:36+00:00', flags: [],
    }),
    '[timesavenue] 2026-11-28 | 126710BLNR | Mint | S$22,800 | https://example.com/p',
  );
  assert.equal(
    formatLine({
      source: 'sgwatches.com.sg', matched_ref: '5711', condition: null, price: null,
      link: 'https://example.com/q', date_posted: null, flags: ['no_price', 'no_date'],
    }),
    '[sgwatches.com.sg] ? | 5711 | ? | ? | https://example.com/q | flags: no_price,no_date',
  );
});
