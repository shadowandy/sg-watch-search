// Run a search across sources: one task per ref x source, at most 4 at a time.
import { channelName, searchTelegram } from './telegram.mjs';
import { siteName, searchWoo } from './woocommerce.mjs';
import { searchShopify } from './shopify.mjs';
import { compareResults } from './sort.mjs';

const CONCURRENCY = 4;
const DEFAULT_TELEGRAM_DAYS = 30;

async function pool(tasks, limit) {
  const out = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      out[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return out;
}

// Insert matched_nickname right after matched_ref.
function withNickname(r, nickname) {
  const out = {};
  for (const [k, v] of Object.entries(r)) {
    out[k] = v;
    if (k === 'matched_ref') out.matched_nickname = nickname;
  }
  return out;
}

// Returns {results, warnings, errors, failed}; `failed` is true when every task failed.
// `sleep` paces Shopify catalogue crawls; tests pass a no-op.
export async function runSearch({
  refs, nicknameOf = {}, since, telegram, woocommerce, shopify = [], fetch, userAgent, now = new Date(), maxPages, sleep,
}) {
  const sinceDate = since ? new Date(`${since}T00:00:00+08:00`) : undefined;
  const telegramSince = sinceDate ?? new Date(now.getTime() - DEFAULT_TELEGRAM_DAYS * 864e5);

  const catalogCache = new Map();
  const shopifyCache = new Map();
  const jobs = [];
  for (const ref of refs) {
    for (const c of telegram) {
      const channel = channelName(c);
      jobs.push({ source: channel, run: () => searchTelegram({ channel, ref, since: telegramSince, fetch, userAgent, maxPages }) });
    }
    for (const site of woocommerce) {
      jobs.push({ source: siteName(site), run: () => searchWoo({ site, ref, since: sinceDate, fetch, userAgent, cache: catalogCache }) });
    }
    for (const site of shopify) {
      jobs.push({ source: siteName(site), run: () => searchShopify({ site, ref, since: sinceDate, fetch, userAgent, cache: shopifyCache, sleep }) });
    }
  }

  const outcomes = await pool(
    jobs.map((job) => () => job.run().then((value) => ({ value }), (err) => ({ error: { source: job.source, message: err.message } }))),
    CONCURRENCY,
  );

  const seen = new Set();
  const results = [];
  const warnings = [];
  const errors = [];
  for (const o of outcomes) {
    if (o.error) {
      errors.push(o.error);
      continue;
    }
    warnings.push(...o.value.warnings);
    for (const r of o.value.results) {
      if (seen.has(r.permalink)) continue;
      seen.add(r.permalink);
      results.push(withNickname(r, nicknameOf[r.matched_ref] ?? null));
    }
  }
  results.sort(compareResults);
  return { results, warnings, errors, failed: jobs.length > 0 && errors.length === jobs.length };
}
