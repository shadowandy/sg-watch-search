// WooCommerce source: public Store API for products, WP REST API for listing dates.
import { get, decodeHtml, htmlToText } from './http.mjs';
import { splitRef, matchRef } from './ref.mjs';
import { extractCondition } from './condition.mjs';
import { extractDated } from './dated.mjs';

const PER_PAGE = 100; // Store API maximum
const CATALOG_PAGE_CAP = 20;
const MIN_PRICE = 1000; // below this a price is a placeholder, not an asking price
// Sites whose dated appears only on the product page, not in the Store API text.
const DATED_ON_PAGE = new Set(['watchexchange.sg']);

export function siteBase(input) {
  const s = String(input).trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

export function siteName(input) {
  return new URL(siteBase(input)).host;
}

async function getJson(fetch, url, userAgent) {
  const res = await get(fetch, url, userAgent);
  const body = await res.text();
  try {
    return { data: JSON.parse(body), res };
  } catch {
    throw new Error(`bad JSON from ${url}`);
  }
}

// All pages of a Store API listing, up to `cap` pages. Returns {products, capped}.
async function fetchProducts(fetch, url, userAgent, cap = Infinity) {
  const products = [];
  let total = 1;
  let page = 1;
  for (; page <= total && page <= cap; page++) {
    const { data, res } = await getJson(fetch, `${url}&page=${page}`, userAgent);
    products.push(...data);
    total = Number(res.headers.get('X-WP-TotalPages')) || 1;
  }
  return { products, capped: total > cap };
}

// WordPress `date` is site-local time with no offset; SG dealer sites run on +08:00.
async function fetchDates(fetch, base, ids, userAgent) {
  const dates = new Map();
  for (let i = 0; i < ids.length; i += PER_PAGE) {
    const chunk = ids.slice(i, i + PER_PAGE).join(',');
    const { data } = await getJson(fetch, `${base}/wp-json/wp/v2/product?include=${chunk}&per_page=${PER_PAGE}&_fields=id,date`, userAgent);
    for (const p of data) if (p.date) dates.set(p.id, `${p.date}+08:00`);
  }
  return dates;
}

// Sold: zero or empty price, a "Sold" tag, or explicitly out of stock.
function isSold(p) {
  return (
    (p.prices && (p.prices.price === '0' || p.prices.price === '')) ||
    (p.tags ?? []).some((t) => /^sold$/i.test(t.name?.trim())) ||
    p.is_in_stock === false
  );
}

function priceOf(prices) {
  if (!prices || prices.price == null) return null;
  const amount = Number(prices.price) / 10 ** Number(prices.currency_minor_unit ?? 2);
  return Number.isFinite(amount) && amount >= MIN_PRICE ? { amount, currency: prices.currency_code || 'SGD' } : null;
}

// First hit wins: <li class="new">, a "Condition" attribute, then keywords in description, then name.
function conditionOf(p, name) {
  const li = p.short_description?.match(/<li class="new">([^<]+)<\/li>/)?.[1].trim();
  if (li) return li;
  const attr = (p.attributes ?? []).find((a) => /^condition$/i.test(a.name?.trim()));
  if (attr?.terms?.[0]?.name) return decodeHtml(attr.terms[0].name).trim();
  return extractCondition(htmlToText(p.short_description ?? '')) ?? extractCondition(name);
}

// Dated from the short description, else the long one (houseofwatches.sg, horologymaison.com).
function datedOf(p) {
  for (const html of [p.short_description, p.description]) {
    const d = extractDated(htmlToText(html ?? ''), { title: false });
    if (d) return d;
  }
  return null;
}

const slugOf = (permalink) => String(permalink ?? '').split('/').filter(Boolean).pop() ?? '';

// Search one site for one ref. Returns {results, warnings}; throws on Store API failure.
// `cache` (a Map shared across one run) holds catalog scans so each site is scanned once.
export async function searchWoo({ site, ref, since, fetch, userAgent, cache = new Map() }) {
  const base = siteBase(site);
  const source = siteName(site);
  const { full, digits } = splitRef(ref);
  const endpoint = `${base}/wp-json/wc/store/v1/products?`;
  const warnings = [];

  let { products } = await fetchProducts(fetch, `${endpoint}search=${encodeURIComponent(digits ?? full)}&per_page=${PER_PAGE}`, userAgent);
  if (products.length === 0) {
    // Some sites' search finds nothing (refs live only in the slug): scan the whole catalog.
    if (!cache.has(base)) cache.set(base, fetchProducts(fetch, `${endpoint}per_page=${PER_PAGE}`, userAgent, CATALOG_PAGE_CAP));
    const scan = await cache.get(base);
    products = scan.products;
    if (scan.capped) warnings.push({ source, message: `catalog scan capped at ${CATALOG_PAGE_CAP} pages; remaining products not searched` });
  }

  const matched = [];
  for (const p of products) {
    if (isSold(p)) continue;
    const name = htmlToText(p.name ?? '');
    const match = matchRef(`${name} ${p.sku ?? ''} ${htmlToText(p.short_description ?? '')} ${slugOf(p.permalink)}`, ref);
    if (match) matched.push({ p, name, match });
  }
  if (matched.length === 0) return { results: [], warnings };

  let dates = new Map();
  try {
    dates = await fetchDates(fetch, base, matched.map((x) => x.p.id), userAgent);
  } catch (err) {
    warnings.push({ source, message: `date lookup failed: ${err.message}` });
  }

  const kept = matched.filter(({ p }) => {
    const date = dates.get(p.id);
    return !(since && date && new Date(date) < since);
  });

  // One page fetch per kept listing, only on sites that publish dated there.
  const pageDated = new Map();
  if (DATED_ON_PAGE.has(source)) {
    await Promise.all(kept.map(async ({ p }) => {
      try {
        const html = await (await get(fetch, p.permalink, userAgent)).text();
        pageDated.set(p.id, extractDated(htmlToText(html), { title: false }));
      } catch (err) {
        warnings.push({ source, message: `dated lookup failed: ${err.message}` });
      }
    }));
  }

  const results = [];
  for (const { p, name, match } of kept) {
    const date = dates.get(p.id) ?? null;
    const price = priceOf(p.prices);
    const flags = [];
    if (!price) flags.push('no_price');
    if (match === 'partial') flags.push('partial_ref_match');
    if (!date) flags.push('no_date');
    results.push({
      source,
      source_type: 'woocommerce',
      matched_ref: ref,
      condition: conditionOf(p, name),
      dated: pageDated.get(p.id) ?? datedOf(p),
      price,
      link: p.permalink,
      permalink: p.permalink,
      date_posted: date,
      sku: p.sku,
      flags,
    });
  }
  return { results, warnings };
}
