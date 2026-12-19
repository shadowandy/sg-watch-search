import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractCondition } from '../skills/sg-watch-search/scripts/lib/condition.mjs';

test('picks the most specific keyword first', () => {
  assert.equal(extractCondition('Brand New 2026 Jun Rolex GMT'), 'Brand New');
  assert.equal(extractCondition('Very Mint condition'), 'Very Mint');
  assert.equal(extractCondition('Mint 2022 Mar Rolex'), 'Mint');
  assert.equal(extractCondition('Preowned 2025 Oct Rolex'), 'Preowned');
  assert.equal(extractCondition('pre-owned, full set'), 'Pre-Owned');
});

test('whole words only, null when absent', () => {
  assert.equal(extractCondition('Renewed bracelet, unpolished'), null);
  assert.equal(extractCondition('Rolex GMT 126710BLNR'), null);
});

test('NOS and LNIB are whole-word, uppercase', () => {
  assert.equal(extractCondition('NOS 2023 Jul Discontinued Rolex'), 'NOS');
  assert.equal(extractCondition('lnib full set'), 'LNIB');
  assert.equal(extractCondition('Nosy Parker'), null);
});
