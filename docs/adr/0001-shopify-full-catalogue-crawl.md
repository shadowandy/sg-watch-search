# Shopify Sources crawl the full catalogue

A `shopify` **Source** (first: `watchdistrict.store`) fetches the store's whole public `/products.json` once per run and matches **References** locally, rather than asking the store to search. Shopify's `search/suggest.json` caps at 10 results, matches fuzzily (a query for `5711` returned Submariners) and lets sold products crowd out stock (`126610LN` returned 10 sold items). The per-collection `/collections/*/products.json` returned 429 `local_rate_limited` with `retry-after: 60` even on single requests, while the site-wide `/products.json` served every page without complaint. The catalogue is about 6,700 products over 27 pages, of which only about 550 are in stock.

So each Shopify site is crawled sequentially (`/products.json?limit=250&page=N`), at most 40 pages, and the result is reused for every reference and nickname in the run. On a 429 the crawl waits `min(Retry-After, 10s)` and retries once; if still limited it stops that site with a warning and keeps the pages already fetched.

## Consequences

- About 27 requests per Shopify site per run (around 10 seconds), slower than a search call, regardless of how many references are asked for.
- Results are complete (no 10-result cap, no fuzzy misses) unless a warning says otherwise: `<site>: rate limited after page N, results may be incomplete`, or the 40-page cap was hit.
- If the store starts rate-limiting `/products.json` too, coverage shrinks to whatever pages arrived first, and the rate-limit warning is the only sign of it.
