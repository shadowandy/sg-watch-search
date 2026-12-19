#!/usr/bin/env node
// Search Singapore grey-market watch listings on Telegram channels and WooCommerce and
// Shopify dealer sites by reference number or nickname. See ../SKILL.md.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs, USAGE } from './lib/args.mjs';
import { loadConfig } from './lib/config.mjs';
import { expandModels } from './lib/nicknames.mjs';
import { runSearch } from './lib/search.mjs';
import { formatReport } from './lib/format.mjs';

export async function main(argv, io = {}) {
  const {
    fetch = globalThis.fetch,
    env = process.env,
    home,
    readFile,
    now = new Date(),
    sleep,
    stdout = (s) => process.stdout.write(s),
    stderr = (s) => process.stderr.write(s),
  } = io;

  let args;
  let config;
  try {
    args = parseArgs(argv);
    config = loadConfig({ env, home, readFile });
  } catch (err) {
    stderr(`${err.message}\n${err.message.startsWith('Invalid config') ? '' : `${USAGE}\n`}`);
    return 1;
  }

  const { refs, nicknameOf, warnings: modelWarnings } = expandModels(args.model, config.nicknames);
  const wanted = (type) => args.source === 'all' || args.source === type;
  const telegram = wanted('telegram') ? args.channels ?? config.telegram : [];
  const woocommerce = wanted('woocommerce') ? args.sites ?? config.woocommerce : [];
  const shopify = wanted('shopify') ? args.shopifySites ?? config.shopify : [];
  const out = await runSearch({
    refs, nicknameOf, since: args.since, telegram, woocommerce, shopify, fetch, userAgent: config.userAgent, now, sleep,
  });
  const warnings = [...modelWarnings, ...out.warnings];

  if (args.json) {
    stdout(`${JSON.stringify({ results: out.results, warnings, errors: out.errors }, null, 2)}\n`);
    out.errors.forEach((e) => stderr(`[${e.source}] ${e.message}\n`));
  } else {
    // Warnings and errors are listed in the report's Coverage section on stdout.
    stdout(formatReport({ refs, results: out.results, warnings, errors: out.errors }));
    if (out.results.length === 0) stderr('No listings found.\n');
  }
  return out.failed ? 1 : 0;
}

const invoked = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (invoked) process.exitCode = await main(process.argv.slice(2));
