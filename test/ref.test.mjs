import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseRef, splitRef, queryTerms, matchRef, looksLikeRef } from '../skills/sg-watch-search/scripts/lib/ref.mjs';

test('normaliseRef uppercases and strips spaces, hyphens and dots', () => {
  assert.equal(normaliseRef(' 126710 blnr '), '126710BLNR');
  assert.equal(normaliseRef('5711/1A-010'), '5711/1A010');
  assert.equal(normaliseRef('03.9400.670'), '039400670');
});

test('splitRef separates leading digits from suffix', () => {
  assert.deepEqual(splitRef('126710BLNR'), { full: '126710BLNR', digits: '126710', suffix: 'BLNR' });
  assert.deepEqual(splitRef('5711'), { full: '5711', digits: '5711', suffix: '' });
  assert.deepEqual(splitRef('M79230N'), { full: 'M79230N', digits: null, suffix: 'M79230N' });
});

test('queryTerms: full ref then digits when a suffix exists, else just the ref', () => {
  assert.deepEqual(queryTerms('126710BLNR'), ['126710BLNR', '126710']);
  assert.deepEqual(queryTerms('5711'), ['5711']);
  assert.deepEqual(queryTerms('daytona'), ['DAYTONA']);
});

test('matchRef: full, partial or null', () => {
  assert.equal(matchRef('Rolex GMT 126710BLNR Batman', '126710BLNR'), 'full');
  assert.equal(matchRef('Rolex GMT 126710 BLNR Batman', '126710BLNR'), 'full');
  assert.equal(matchRef('Ref m126710blnr-0001', '126710BLNR'), 'full');
  assert.equal(matchRef('Rolex GMT 126710GRNR Bruce Wayne', '126710BLNR'), 'partial');
  assert.equal(matchRef('Rolex GMT 126711CHNR Rootbeer', '126710BLNR'), null);
});

test('matchRef: all-digit refs must not be embedded in a longer digit run', () => {
  assert.equal(matchRef('Patek 5711/1A Nautilus', '5711'), 'full');
  assert.equal(matchRef('Patek 5711', '5711'), 'full');
  assert.equal(matchRef('Ref 57110 something', '5711'), null);
  assert.equal(matchRef('Ref 15711 something', '5711'), null);
  assert.equal(matchRef('Ref 5711-1A', '5711'), 'full');
});

test('matchRef: ref without leading digits only matches in full', () => {
  assert.equal(matchRef('Tudor M79230N-0009', 'M79230N'), 'full');
  assert.equal(matchRef('Tudor 79230N', 'M79230N'), null);
});

test('looksLikeRef: needs a digit', () => {
  assert.equal(looksLikeRef('126710BLNR'), true);
  assert.equal(looksLikeRef('5711'), true);
  assert.equal(looksLikeRef('Daytona'), false);
});
