import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandModels } from '../skills/sg-watch-search/scripts/lib/nicknames.mjs';

const NICKS = { Batman: ['126710BLNR', '116710BLNR'], 'Bruce Wayne': ['126710GRNR'], Rootbeer: ['126711CHNR'] };

test('nicknames expand case- and whitespace-insensitively', () => {
  assert.deepEqual(expandModels('batman', NICKS), {
    refs: ['126710BLNR', '116710BLNR'], nicknameOf: { '126710BLNR': 'batman', '116710BLNR': 'batman' }, warnings: [],
  });
  assert.deepEqual(expandModels('BRUCEWAYNE', NICKS).refs, ['126710GRNR']);
  assert.deepEqual(expandModels(' bruce  wayne ', NICKS).refs, ['126710GRNR']);
});

test('comma lists mix refs and nicknames; refs are normalised and deduped in order', () => {
  assert.deepEqual(expandModels('126710 blnr, Rootbeer,Batman', NICKS).refs, ['126710BLNR', '126711CHNR', '116710BLNR']);
});

test('unknown word without digits is searched as typed, with a warning', () => {
  assert.deepEqual(expandModels('Daytona,5711', NICKS), {
    refs: ['Daytona', '5711'],
    nicknameOf: {},
    warnings: [{ source: 'model', message: '"Daytona" is not a known nickname or reference; searching it as typed' }],
  });
});

test('nicknameOf keeps the nickname as typed; a nickname beats a directly typed ref', () => {
  assert.deepEqual(expandModels('126710blnr, Rootbeer , Batman', NICKS).nicknameOf, {
    '126710BLNR': 'Batman', '126711CHNR': 'Rootbeer', '116710BLNR': 'Batman',
  });
  assert.deepEqual(expandModels('Batman,126710BLNR', NICKS).nicknameOf, { '126710BLNR': 'Batman', '116710BLNR': 'Batman' });
  assert.deepEqual(expandModels('126710BLNR', NICKS).nicknameOf, {});
});
