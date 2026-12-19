import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractPrice, formatPrice } from '../skills/sg-watch-search/scripts/lib/price.mjs';

const sgd = (amount) => ({ amount, currency: 'SGD' });

test('labelled SGD prices in the formats channels actually use', () => {
  assert.deepEqual(extractPrice('Price: S$21,600'), sgd(21600));
  assert.deepEqual(extractPrice('Price:S$22,850\nWooden Card'), sgd(22850));
  assert.deepEqual(extractPrice('Price:S$3550'), sgd(3550));
  assert.deepEqual(extractPrice('Price: SS$12,150'), sgd(12150));
  assert.deepEqual(extractPrice('Our Price: $18,350 SGD'), sgd(18350));
  assert.deepEqual(extractPrice('Asking Price - 44900'), sgd(44900));
});

test('USD and HKD only when the currency is adjacent to the number', () => {
  assert.deepEqual(extractPrice('Price: US$12,345'), { amount: 12345, currency: 'USD' });
  assert.deepEqual(extractPrice('Price: USD 12,345'), { amount: 12345, currency: 'USD' });
  assert.deepEqual(extractPrice('Price: 12,345 USD'), { amount: 12345, currency: 'USD' });
  assert.deepEqual(extractPrice('Price: HK$188,000'), { amount: 188000, currency: 'HKD' });
  assert.deepEqual(extractPrice('Price: HKD188000'), { amount: 188000, currency: 'HKD' });
  assert.deepEqual(extractPrice('Ships from USA. Price: $22,000'), sgd(22000));
});

test('several prices: a selling-price label beats retail and bare $ amounts', () => {
  assert.deepEqual(extractPrice('Retail Price: S$30,000\nOur Price: S$25,000'), sgd(25000));
  assert.deepEqual(extractPrice('Was $30,000 now $25,000'), sgd(30000));
  assert.deepEqual(extractPrice('Deposit $500. Price: S$25,000'), sgd(25000));
});

test('falls back to first $ amount, then to an amount next to a currency code', () => {
  assert.deepEqual(extractPrice('Batman full set $21,500 nett'), sgd(21500));
  assert.deepEqual(extractPrice('Batman full set 21500 SGD'), sgd(21500));
});

test('needs at least 4 digits; otherwise null', () => {
  assert.equal(extractPrice('Rolex under $10K, between $10-20K'), null);
  assert.equal(extractPrice('Mint 2024 Dec 41mm *Sold!*'), null);
  assert.equal(extractPrice('Price: $950'), null);
});

test('formatPrice', () => {
  assert.equal(formatPrice(sgd(22800)), 'S$22,800');
  assert.equal(formatPrice({ amount: 1234, currency: 'USD' }), 'US$1,234');
  assert.equal(formatPrice({ amount: 188000.5, currency: 'HKD' }), 'HK$188,000.5');
  assert.equal(formatPrice(null), '?');
});

test('"Priced at" label and the 💲 emoji dollar sign (seen on live channels)', () => {
  assert.deepEqual(extractPrice('Comes with : Box , Cert\n\nPriced at 💲22850\n\n💵 Payment Mode 💵'), sgd(22850));
  assert.deepEqual(extractPrice('Batman full set 💲21,500'), sgd(21500));
});
