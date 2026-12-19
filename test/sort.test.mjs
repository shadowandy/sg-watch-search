import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conditionTier, compareResults } from '../skills/sg-watch-search/scripts/lib/sort.mjs';

test('conditionTier: New, Mint, other, unknown; case-insensitive exact match', () => {
  for (const c of ['Unworn', 'brand new', 'NEW', ' New ', 'NOS', 'New Old Stock']) assert.equal(conditionTier(c), 1, c);
  for (const c of ['Mint', 'Very Mint', 'like new', 'Almost New', 'LNIB']) assert.equal(conditionTier(c), 2, c);
  for (const c of ['Pre-owned', 'Preowned', 'Very Good', 'Good Condition', 'Fair', 'Pre-owned in Mint Condition', 'New Condition']) {
    assert.equal(conditionTier(c), 3, c);
  }
  assert.equal(conditionTier(null), 4);
  assert.equal(conditionTier(undefined), 4);
});

const r = (over) => ({
  condition: 'Mint', dated: '2024-01', price: { amount: 20000, currency: 'SGD' },
  date_posted: '2026-12-01T00:00:00Z', permalink: 'https://x/1', ...over,
});
const order = (list) => [...list].sort(compareResults).map((x) => x.id);

test('condition tier comes first', () => {
  assert.deepEqual(order([
    r({ id: 'none', condition: null }), r({ id: 'pre', condition: 'Pre-owned' }),
    r({ id: 'mint', condition: 'Very Mint' }), r({ id: 'new', condition: 'Unworn' }),
  ]), ['new', 'mint', 'pre', 'none']);
});

test('then dated newest first; year-only after its months; null last', () => {
  assert.deepEqual(order([
    r({ id: 'null', dated: null }), r({ id: '2021', dated: '2021' }), r({ id: '2020-12', dated: '2020-12' }),
    r({ id: '2021-03', dated: '2021-03' }), r({ id: '2022-01', dated: '2022-01' }),
  ]), ['2022-01', '2021-03', '2021', '2020-12', 'null']);
});

test('then price lowest first; SGD before other currencies; null last', () => {
  assert.deepEqual(order([
    r({ id: 'null', price: null }), r({ id: 'usd-hi', price: { amount: 30000, currency: 'USD' } }),
    r({ id: 'usd-lo', price: { amount: 100, currency: 'USD' } }), r({ id: 'sgd-hi', price: { amount: 25000, currency: 'SGD' } }),
    r({ id: 'sgd-lo', price: { amount: 19000, currency: 'SGD' } }),
  ]), ['sgd-lo', 'sgd-hi', 'usd-lo', 'usd-hi', 'null']);
});

test('ties break on date_posted newest first (null last), then permalink', () => {
  assert.deepEqual(order([
    r({ id: 'none', date_posted: null }), r({ id: 'b', permalink: 'https://x/b' }),
    r({ id: 'a', permalink: 'https://x/a' }), r({ id: 'newer', date_posted: '2026-12-05T00:00:00Z' }),
  ]), ['newer', 'a', 'b', 'none']);
});
