import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractDated } from '../skills/sg-watch-search/scripts/lib/dated.mjs';

test('labelled dates in the wordings dealers use', () => {
  assert.equal(extractDated('Condition: Brand New\nDated: October 2026\nDial: Black'), '2026-10'); // houseofwatches_sg
  assert.equal(extractDated('Booklets Dated: 2026 Jun Check out'), '2026-06'); // timesavenue, year first
  assert.equal(extractDated('Certificate Available\nOriginally Purchased On JAN 2022\n5-Years'), '2022-01'); // sgwatches
  assert.equal(extractDated('Date of Purchase\nDec 2026'), '2026-12'); // watchexchange page
  assert.equal(extractDated('Warranty Dated On (AUG 2026)'), '2026-08');
  assert.equal(extractDated('Card dated Sept 2025'), '2025-09');
  assert.equal(extractDated('Dated: 2021'), '2021', 'year only');
  assert.equal(extractDated('Original box: Yes\nDated: 2026/11\nWarranty'), '2026-11'); // watchplayboypteltd
  assert.equal(extractDated('Dated: 05/2021'), '2021-05');
  assert.equal(extractDated('• Condition : Very Mint (Like New)\n• Year : 2023 Oct\n• Case size : 40mm'), '2023-10'); // HengWatch
  assert.equal(extractDated('• Year : 2020 Aug (NFC Cert)'), '2020-08');
});

test('unlabelled Month YYYY counts only on the first line', () => {
  assert.equal(extractDated('[Mint] Rolex GMT Master II 126711CHNR Black Dial | May 2022\nPrice: $23,200'), '2022-05'); // watchbooksg
  assert.equal(extractDated('Preowned 2021 Feb Rolex GMT Master 2 126710BLNR\nPrice: S$21,600'), '2021-02');
  assert.equal(extractDated('Rolex 126710BLNR\nFull set May 2022'), null, 'unlabelled below the first line');
  assert.equal(extractDated('NOS 2023 Patek 5711\nPrice: $100,000'), null, 'year alone in a title is not enough');
});

test('labelled beats the first line, and warranty end dates are never used', () => {
  assert.equal(extractDated('Brand New October 2026 Rolex 126711CHNR\nDated: September 2026'), '2026-09');
  assert.equal(extractDated('Rolex 126711CHNR\nWarranty: Manufacturer\'s Warranty ending on May 2027'), null);
  assert.equal(extractDated('Rolex 126711CHNR\nRolex International 5 Years Warranty valid till October 2031'), null);
  assert.equal(extractDated('Rolex 126711CHNR\n5 Year Warranty 2031'), null, '"Year" needs a colon to be a label');
});

test('no date, and words that only contain "dated"', () => {
  assert.equal(extractDated(''), null);
  assert.equal(extractDated('Rolex GMT 126710BLNR\nPrice: $21,000'), null);
  assert.equal(extractDated('Rolex 126710BLNR\nUpdated: 2026 Jun'), null);
  assert.equal(extractDated('Rolex 126710BLNR\nDated: soon'), null);
});
