// Shopify source: the public /products.json catalogue, crawled once per site per run.
// /search/suggest.json caps at 10 fuzzy hits and /collections/* is rate limited, so neither is used.
import { get, htmlToText } from './http.mjs';
import { matchRef } from './ref.mjs';
import { extractDated } from './dated.mjs';
import { siteBase, siteName } from './woocommerce.mjs';

const PER_PAGE = 250; // products.json maximum
const PAGE_CAP = 40;
const PAGE_DELAY_MS = 250;
const MAX_RETRY_WAIT_MS = 10_000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One catalogue page. On 429 waits Retry-After (capped) and retries once; null if still limited.
async function fetchPage(fetch, url, userAgent, sleep) {
  for (let attempt = 0; ; attempt++) {
    try {
      const body = await (await get(fetch, url, userAgent)).text();
      try {
        return JSON.parse(body).products ?? [];
      } catch {
        throw new Error(`bad JSON from ${url}`);
      }
    } catch (err) {
      if (err.res?.status !== 429) throw err;
      if (attempt > 0) return null;
      const seconds = Number.parseFloat(err.res.headers.get('Retry-After'));
      await sleep(Number.isFinite(seconds) ? Math.min(seconds * 1000, MAX_RETRY_WAIT_MS) : MAX_RETRY_WAIT_MS);
    }
  }
}

// Every page, one at a time, until an empty page. Returns {products, warnings}; throws on failure.
async function fetchCatalog(fetch, base, source, userAgent, sleep) {
  const products = [];
  for (let page = 1; page <= PAGE_CAP; page++) {
    if (page > 1) await sleep(PAGE_DELAY_MS);
    const batch = await fetchPage(fetch, `${base}/products.json?limit=${PER_PAGE}&page=${page}`, userAgent, sleep);
    if (batch === null) {
      return { products, warnings: [{ source, message: `rate limited after page ${page - 1}, results may be incomplete` }] };
    }
    if (batch.length === 0) return { products, warnings: [] };
    products.push(...batch);
  }
  return { products, warnings: [{ source, message: `catalog scan capped at ${PAGE_CAP} pages; remaining products not searched` }] };
}

// body_html as text, one paragraph per line.
const bodyText = (html) => htmlToText(String(html ?? '').replace(/<\/p>/gi, '\n'));

// "Label: value" lines of the body text, keyed by lowercased label; first occurrence wins.
function fieldsOf(text) {
  const fields = new Map();
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([^:]{1,40}?)\s*:\s*(.*)$/);
    if (m && !fields.has(m[1].toLowerCase())) fields.set(m[1].toLowerCase(), m[2].trim());
  }
  return fields;
}

const watchRefOf = (fields) => fields.get('watch reference') ?? fields.get('watch ref.') ?? fields.get('watch ref') ?? '';

// "Lightly Used (Unpolished)" -> "Lightly Used".
function conditionOf(fields) {
  const c = (fields.get('condition') ?? '').replace(/\s*\(.*$/, '').trim();
  return c || null;
}

// Search one site for one ref. Returns {results, warnings}; throws on a failed catalogue fetch.
// `cache` (a Map shared across one run) holds each site's crawl so it runs once.
export async function searchShopify({ site, ref, since, fetch, userAgent, cache = new Map(), sleep = wait }) {
  const base = siteBase(site);
  const source = siteName(site);
  if (!cache.has(base)) cache.set(base, fetchCatalog(fetch, base, source, userAgent, sleep));
  const catalog = await cache.get(base);

  const results = [];
  for (const p of catalog.products) {
    const variant = (p.variants ?? []).find((v) => v.available);
    const amount = Number(variant?.price);
    if (!variant || amount === 0) continue; // sold
    const date = p.published_at ?? null;
    if (since && date && new Date(date) < since) continue;
    const text = bodyText(p.body_html);
    const fields = fieldsOf(text);
    const match = matchRef(`${htmlToText(p.title ?? '')} ${watchRefOf(fields)}`, ref);
    if (!match) continue;

    const price = Number.isFinite(amount) && amount > 0 ? { amount, currency: 'SGD' } : null;
    const link = `${base}/products/${p.handle}`;
    const flags = [];
    if (!price) flags.push('no_price');
    if (match === 'partial') flags.push('partial_ref_match');
    if (!date) flags.push('no_date');
    results.push({
      source,
      source_type: 'shopify',
      matched_ref: ref,
      condition: conditionOf(fields),
      dated: extractDated(text, { title: false }),
      price,
      link,
      permalink: link,
      date_posted: date,
      sku: variant.sku ?? null,
      flags,
    });
  }
  return { results, warnings: [...catalog.warnings] };
}
