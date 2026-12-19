// Source lists and nicknames: bundled defaults, optionally overridden by a user file.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const bundled = (name) => JSON.parse(readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8'));

export function userConfigPath(env = process.env, home = homedir()) {
  return env.SG_WATCH_SEARCH_CONFIG || join(home, '.config', 'sg-watch-search', 'config.json');
}

const isStrings = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string');

function validate(cfg) {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return 'must be a JSON object';
  for (const key of ['telegram', 'woocommerce', 'shopify']) {
    if (key in cfg && !isStrings(cfg[key])) return `"${key}" must be an array of strings`;
  }
  if ('userAgent' in cfg && (typeof cfg.userAgent !== 'string' || !cfg.userAgent)) {
    return '"userAgent" must be a non-empty string';
  }
  if ('nicknames' in cfg) {
    const n = cfg.nicknames;
    if (!n || typeof n !== 'object' || Array.isArray(n) || !Object.values(n).every(isStrings)) {
      return '"nicknames" must map names to arrays of strings';
    }
  }
  return null;
}

// Returns {telegram, woocommerce, shopify, userAgent, nicknames}. Throws on an unreadable or invalid user file.
export function loadConfig({ env = process.env, home = homedir(), readFile = readFileSync } = {}) {
  const base = bundled('config.json');
  const path = userConfigPath(env, home);
  let user = {};
  let raw;
  try {
    raw = readFile(path, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw new Error(`Invalid config ${path}: ${err.message}`);
  }
  if (raw !== undefined) {
    try {
      user = JSON.parse(raw);
    } catch (err) {
      throw new Error(`Invalid config ${path}: bad JSON (${err.message})`);
    }
    const problem = validate(user);
    if (problem) throw new Error(`Invalid config ${path}: ${problem}`);
  }
  return {
    telegram: user.telegram ?? base.telegram,
    woocommerce: user.woocommerce ?? base.woocommerce,
    shopify: user.shopify ?? base.shopify,
    userAgent: user.userAgent ?? base.userAgent,
    nicknames: { ...bundled('nicknames.json'), ...user.nicknames },
  };
}
