#!/usr/bin/env node
// Search Singapore grey-market watch listings on Telegram channels and WooCommerce
// dealer sites by reference number or nickname. See ../SKILL.md.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs, USAGE } from './lib/args.mjs';
import { loadConfig } from './lib/config.mjs';
import { expandModels } from './lib/nicknames.mjs';
import { runSearch } from './lib/search.mjs';
import { formatLine } from './lib/format.mjs';

export async function main(argv, io = {}) {
  const {
    fetch = globalThis.fetch,
    env = process.env,
    home,
    readFile,
    now = new Date(),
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

  const { refs, warnings: modelWarnings } = expandModels(args.model, config.nicknames);
  const telegram = args.source === 'woocommerce' ? [] : args.channels ?? config.telegram;
  const woocommerce = args.source === 'telegram' ? [] : args.sites ?? config.woocommerce;
  const out = await runSearch({ refs, since: args.since, telegram, woocommerce, fetch, userAgent: config.userAgent, now });
  const warnings = [...modelWarnings, ...out.warnings];
  const line = (x) => `[${x.source}] ${x.message}\n`;

  if (args.json) {
    stdout(`${JSON.stringify({ results: out.results, warnings, errors: out.errors }, null, 2)}\n`);
    out.errors.forEach((e) => stderr(line(e)));
  } else {
    out.results.forEach((r) => stdout(`${formatLine(r)}\n`));
    [...warnings, ...out.errors].forEach((x) => stderr(line(x)));
    if (out.results.length === 0) stderr('No listings found.\n');
  }
  return out.failed ? 1 : 0;
}

const invoked = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (invoked) process.exitCode = await main(process.argv.slice(2));
