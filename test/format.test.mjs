import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatRow, formatReport } from '../skills/sg-watch-search/scripts/lib/format.mjs';

const res = (over) => ({
  source: 'timesavenue', matched_ref: '126710BLNR', matched_nickname: null, condition: 'Mint', dated: '2026-06',
  price: { amount: 22800, currency: 'SGD' }, link: 'https://example.com/p', permalink: 'https://example.com/p',
  date_posted: '2026-11-27T17:22:36+00:00', flags: [], ...over,
});

test('formatRow renders one listing in Singapore dates, without flags or ref', () => {
  assert.equal(formatRow(res()), '- [timesavenue] 2026-11-28 | Mint | dated 2026-06 | S$22,800 | https://example.com/p');
  assert.equal(
    formatRow(res({ source: 'sgwatches.com.sg', condition: null, dated: null, price: null, date_posted: null, flags: ['no_price', 'no_date'] })),
    '- [sgwatches.com.sg] ? | ? | dated ? | ? | https://example.com/p',
  );
});

test('formatReport groups by ref in search order, partial matches last, then Coverage', () => {
  const results = [
    res({ matched_ref: '126711CHNR', link: 'https://e/rb' }),
    res({ matched_nickname: 'Batman', link: 'https://e/partial', flags: ['partial_ref_match'] }),
    res({ matched_nickname: 'Batman', link: 'https://e/full1' }),
    res({ matched_nickname: 'Batman', link: 'https://e/full2' }),
  ];
  const text = formatReport({
    refs: ['126710BLNR', '116710BLNR', '126711CHNR'], results,
    warnings: [{ source: 'model', message: 'w1' }], errors: [{ source: 'bad', message: 'e1' }],
  });
  assert.equal(text, [
    '126710BLNR / Batman',
    '- [timesavenue] 2026-11-28 | Mint | dated 2026-06 | S$22,800 | https://e/full1',
    '- [timesavenue] 2026-11-28 | Mint | dated 2026-06 | S$22,800 | https://e/full2',
    'Possible matches (variant not stated)',
    '- [timesavenue] 2026-11-28 | Mint | dated 2026-06 | S$22,800 | https://e/partial',
    '',
    '126711CHNR',
    '- [timesavenue] 2026-11-28 | Mint | dated 2026-06 | S$22,800 | https://e/rb',
    '',
    'Coverage',
    '- [model] w1',
    '- [bad] e1',
    '',
  ].join('\n'));
});

test('formatReport omits the sub-heading and Coverage when there is nothing for them', () => {
  assert.equal(formatReport({ refs: ['5711'], results: [res({ matched_ref: '5711' })], warnings: [], errors: [] }),
    '5711\n- [timesavenue] 2026-11-28 | Mint | dated 2026-06 | S$22,800 | https://example.com/p\n');
  assert.equal(formatReport({ refs: ['5711'], results: [], warnings: [], errors: [{ source: 'a', message: 'x' }] }), 'Coverage\n- [a] x\n');
  assert.equal(formatReport({ refs: ['5711'], results: [], warnings: [], errors: [] }), '');
});
