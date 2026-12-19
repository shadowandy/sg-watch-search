import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadConfig, userConfigPath } from '../skills/sg-watch-search/scripts/lib/config.mjs';

const BUNDLED = JSON.parse(readFileSync(new URL('../skills/sg-watch-search/config.json', import.meta.url)));
const NICKS = JSON.parse(readFileSync(new URL('../skills/sg-watch-search/nicknames.json', import.meta.url)));

const reader = (files) => (path) => {
  if (path in files) return files[path];
  throw Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' });
};

test('userConfigPath: env var wins, else ~/.config/sg-watch-search/config.json', () => {
  assert.equal(userConfigPath({ SG_WATCH_SEARCH_CONFIG: '/etc/x.json' }, '/home/u'), '/etc/x.json');
  assert.equal(userConfigPath({}, '/home/u'), '/home/u/.config/sg-watch-search/config.json');
});

test('missing user config falls back to the bundled lists and nicknames', () => {
  const cfg = loadConfig({ env: {}, home: '/home/u', readFile: reader({}) });
  assert.deepEqual(cfg, { telegram: BUNDLED.telegram, woocommerce: BUNDLED.woocommerce, shopify: BUNDLED.shopify, userAgent: BUNDLED.userAgent, nicknames: NICKS });
});

test('user lists replace bundled lists wholesale; absent keys fall back', () => {
  const files = { '/c.json': JSON.stringify({ telegram: ['onlythis'] }) };
  const cfg = loadConfig({ env: { SG_WATCH_SEARCH_CONFIG: '/c.json' }, home: '/home/u', readFile: reader(files) });
  assert.deepEqual(cfg.telegram, ['onlythis']);
  assert.deepEqual(cfg.woocommerce, BUNDLED.woocommerce);
  const empty = loadConfig({
    env: {}, home: '/h', readFile: reader({ '/h/.config/sg-watch-search/config.json': '{"woocommerce": []}' }),
  });
  assert.deepEqual(empty.woocommerce, []);
  const shop = loadConfig({
    env: {}, home: '/h', readFile: reader({ '/h/.config/sg-watch-search/config.json': '{"shopify": ["mine.example"]}' }),
  });
  assert.deepEqual(shop.shopify, ['mine.example']);
  assert.deepEqual(shop.woocommerce, BUNDLED.woocommerce);
  assert.deepEqual(cfg.shopify, BUNDLED.shopify);
});

test('user nicknames merge over bundled ones, user wins', () => {
  const files = { '/c.json': JSON.stringify({ nicknames: { Pepsi: ['126710BLRO'], 'My Grail': ['5711'] } }) };
  const cfg = loadConfig({ env: { SG_WATCH_SEARCH_CONFIG: '/c.json' }, home: '/h', readFile: reader(files) });
  assert.deepEqual(cfg.nicknames.Pepsi, ['126710BLRO']);
  assert.deepEqual(cfg.nicknames['My Grail'], ['5711']);
  assert.deepEqual(cfg.nicknames.Batman, NICKS.Batman);
});

test('invalid user config throws a clear error', () => {
  const load = (body) => () =>
    loadConfig({ env: { SG_WATCH_SEARCH_CONFIG: '/c.json' }, home: '/h', readFile: reader({ '/c.json': body }) });
  assert.throws(load('{not json'), /Invalid config \/c\.json: .*JSON/);
  assert.throws(load('[]'), /Invalid config \/c\.json: must be a JSON object/);
  assert.throws(load('{"telegram": "timesavenue"}'), /"telegram" must be an array of strings/);
  assert.throws(load('{"woocommerce": [1]}'), /"woocommerce" must be an array of strings/);
  assert.throws(load('{"shopify": "watchdistrict.store"}'), /"shopify" must be an array of strings/);
  assert.throws(load('{"nicknames": {"Pepsi": "126710BLRO"}}'), /"nicknames" must map names to arrays of strings/);
  assert.throws(load('{"userAgent": ["x"]}'), /"userAgent" must be a non-empty string/);
  assert.throws(load('{"userAgent": ""}'), /"userAgent" must be a non-empty string/);
});

test('user userAgent replaces the bundled one', () => {
  const files = { '/c.json': JSON.stringify({ userAgent: 'MyAgent/2.0' }) };
  const cfg = loadConfig({ env: { SG_WATCH_SEARCH_CONFIG: '/c.json' }, home: '/h', readFile: reader(files) });
  assert.equal(cfg.userAgent, 'MyAgent/2.0');
  assert.deepEqual(cfg.telegram, BUNDLED.telegram);
});

test('bundled config matches the agreed source lists and User-Agent, in key order', () => {
  assert.deepEqual(Object.keys(BUNDLED), ['telegram', 'woocommerce', 'shopify', 'userAgent']);
  assert.deepEqual(BUNDLED, {
    telegram: ['houseofwatches_sg', 'watchbooksg', 'Brightime', 'HengWatch', 'timesavenue', 'ChuanwatchSG', 'watchplayboypteltd'],
    woocommerce: ['https://sgwatches.com.sg', 'https://houseofwatches.sg', 'https://chuanwatch.com', 'https://horologymaison.com', 'https://watchexchange.sg', 'https://www.brightime.sg'],
    shopify: ['https://watchdistrict.store'],
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',
  });
});
