# sg-watch-search

An agent skill (and plain Node CLI) that searches Singapore grey-market watch listings by reference number or nickname, across three kinds of source:

- **Telegram resale channels**, through the public `t.me/s/<channel>` web preview (no login, no bot token).
- **WooCommerce dealer sites**, through the public Store API (`/wp-json/wc/store/v1/products`) and WP REST API (`/wp-json/wp/v2/product`).
- **Shopify dealer stores**, through the public `/products.json` catalogue (currently `watchdistrict.store`).

Ask your agent "is anyone in SG selling a Batman?" and it runs the script, checks the results, and reports source, date posted, condition, dated, price and link for each listing. Terms used here are defined in [GLOSSARY.md](GLOSSARY.md).

## Requirements

- Node.js 18 or later (uses built-in `fetch`).
- No dependencies, no build step.

## Install

The skill is the folder `skills/sg-watch-search/`. Install it into your agent's skills directory in one of these ways:

```sh
# With the skills CLI
npx skills add shadowandy/sg-watch-search

# Or download the latest release zip (unpacks to sg-watch-search/)
curl -sLO https://github.com/shadowandy/sg-watch-search/releases/latest/download/sg-watch-search.zip
unzip sg-watch-search.zip -d ~/.claude/skills/

# Or copy it from a clone
cp -R skills/sg-watch-search ~/.claude/skills/

# Or symlink it, to pick up updates from a clone
ln -s "$PWD/skills/sg-watch-search" ~/.claude/skills/sg-watch-search
```

Replace `~/.claude/skills/` with wherever your agent loads skills from. Only the skill folder is needed at runtime; `test/` and `package.json` are for development.

## CLI usage

```
node skills/sg-watch-search/scripts/sg-watch-search.mjs --model <ref|nickname>[,<...>] [--since YYYY-MM-DD] [--source telegram|woocommerce|shopify|all] [--channels c1,c2] [--sites s1,s2] [--shopify-sites s1,s2] [--json]
```

| Flag | Meaning |
| --- | --- |
| `--model` | Required. Comma-separated references and/or nicknames. Nicknames expand to one or more references; each is searched and results are merged. |
| `--since` | Optional. `YYYY-MM-DD`, Singapore time (+08:00), inclusive. Default: Telegram searches the last 30 days; WooCommerce and Shopify have no date filter (all current stock). With `--since`, WooCommerce and Shopify listings older than the date are dropped and undated ones are kept with the `no_date` flag. |
| `--source` | `telegram`, `woocommerce`, `shopify` or `all` (default; includes Shopify). |
| `--channels` | Telegram channels for this run, replacing the configured list. Bare names, `@name`, or `https://t.me/s/name`. |
| `--sites` | WooCommerce sites for this run, replacing the configured list. Bare domains or URLs. |
| `--shopify-sites` | Shopify sites for this run, replacing the configured list. Bare domains or URLs. |
| `--json` | Print JSON instead of text. |

Examples:

```sh
# Everything for one reference, default date window
node skills/sg-watch-search/scripts/sg-watch-search.mjs --model 126710BLNR

# A nickname plus a reference, Telegram only, since 1 Nov
node skills/sg-watch-search/scripts/sg-watch-search.mjs --model "Batman,126711CHNR" --source telegram --since 2026-11-01

# Two specific channels, JSON output
node skills/sg-watch-search/scripts/sg-watch-search.mjs --model 5711 --channels timesavenue,@HengWatch --json

# One dealer site
node skills/sg-watch-search/scripts/sg-watch-search.mjs --model Pepsi --source woocommerce --sites sgwatches.com.sg

# Shopify only
node skills/sg-watch-search/scripts/sg-watch-search.mjs --model 126610LN --source shopify
```

### Text output

Results grouped per reference, headed `REF / Nickname` (or `REF` when no nickname was used), one row per listing:

```
- [<source>] <YYYY-MM-DD|?> | <condition|?> | dated <YYYY-MM|YYYY|?> | <price|?> | <link>
```

Within a group, rows are sorted by condition tier (New: Unworn, Brand New, New, NOS; Mint: Mint, Very Mint, Like New, Almost New, LNIB; then other stated conditions; then unknown), then `dated` newest first, then price lowest first (SGD before other currencies). Listings flagged `partial_ref_match` go under `Possible matches (variant not stated)` at the end of their group. Prices are formatted as `S$22,800`, `US$1,234` or `HK$…`; `?` means unknown. For example (real output, `--model Rootbeer --since 2026-12-16`, trimmed):

```
126711CHNR / Rootbeer
- [houseofwatches_sg] 2026-12-19 | Brand New | dated 2026-11 | S$28,150 | https://t.me/houseofwatches_sg/32376
- [houseofwatches.sg] 2026-12-16 | Brand New | dated 2026-11 | S$28,250 | https://houseofwatches.sg/product/rolex-gmt-master-ii-rootbeer-oyster-126711chnr-3/
- [houseofwatches_sg] 2026-12-18 | Almost New | dated 2024-08 | S$24,250 | https://t.me/houseofwatches_sg/32301
- [Brightime] 2026-12-16 | Pre-Owned | dated 2025-04 | S$24,650 | https://www.brightime.sg/collections/men/rolex-sport-models-pre-owned/rolex-gmt-master-ii-126711chnr-rootbeer-7/
```

Warnings and errors follow in a `Coverage` section as `- [source] message`. `No listings found.` goes to stderr when nothing matched. In `--json` mode warnings appear only in the JSON; errors are in the JSON and also echoed to stderr.

### JSON output

```json
{
  "results": [
    {
      "source": "timesavenue",
      "source_type": "telegram",
      "matched_ref": "126710BLNR",
      "matched_nickname": "Batman",
      "condition": "Mint",
      "dated": "2026-06",
      "price": { "amount": 22800, "currency": "SGD" },
      "link": "<product link or permalink>",
      "permalink": "<t.me post or product permalink>",
      "date_posted": "<ISO 8601>",
      "text": "<raw post text>",
      "flags": []
    }
  ],
  "warnings": [ { "source": "...", "message": "..." } ],
  "errors":   [ { "source": "...", "message": "..." } ]
}
```

- `results` are sorted as in the text output (condition tier, then `dated`, then price).
- `source_type` is `telegram`, `woocommerce` or `shopify`. `condition`, `dated`, `price` and `date_posted` may be `null`.
- `matched_nickname` is the nickname you typed that expanded to `matched_ref`, else `null`.
- `dated` is the month the watch was bought from the manufacturer (the warranty-card date), `YYYY-MM` or `YYYY`; `date_posted` is when the listing went up. See SKILL.md for where `dated` is read from.
- `price.currency` is `SGD`, `USD` or `HKD`. Amounts are never converted.
- `text` is the raw post text for Telegram results (omitted for WooCommerce and Shopify). `sku` is present on WooCommerce results only.
- `link` is the external product link when the post has one, else the permalink.
- `flags` is an array of strings, informational only (results are never filtered on them; the only filter is that WooCommerce and Shopify items that look sold are dropped, see Behaviour):

| Flag | Meaning |
| --- | --- |
| `no_price` | No price found (on WooCommerce, also a placeholder price under 1,000). |
| `no_product_link` | Telegram post with no external product link. |
| `partial_ref_match` | Only the reference's digits matched; the suffix is unconfirmed. |
| `no_date` | WooCommerce or Shopify listing without a date (always kept, with or without `--since`). |

### Behaviour

- **Matching.** References are normalised (uppercase; spaces, hyphens and dots removed) and searched on Telegram by the full reference and then its leading digits (Telegram search matches whole words), on WooCommerce by the leading digits. A listing whose text (Telegram) or name/SKU/short description/permalink slug (WooCommerce; names are HTML-decoded first) contains the full reference is kept; one containing only the digits is kept with `partial_ref_match`; anything else is dropped. All-digit references (e.g. `5711`) must not sit inside a longer run of digits. Shopify products are matched the same way against the title and the description's reference line (`Watch Reference:`, `Watch Ref.:` or `Watch Ref:`).
- **WooCommerce catalog scan.** When a site's search returns no products for a reference, the whole catalog is fetched (100 per page, up to 20 pages, then a warning `catalog scan capped at 20 pages; remaining products not searched`) and matched the same way. Each site is scanned at most once per run. This is slower: a ~1,300-product site takes around 15 seconds.
- **Shopify catalogue crawl.** Shopify's own search caps at 10 fuzzy results, so each Shopify site's whole `/products.json` is fetched (250 per page, one page at a time, up to 40 pages) once per run and reused for every reference; watchdistrict.store is about 27 pages (around 6,700 products), roughly 10 seconds per run. On HTTP 429 the script waits up to 10 seconds and retries once; if still limited it stops that site with a warning `<site>: rate limited after page N, results may be incomplete` and keeps what it fetched. Hitting the page cap gives `catalog scan capped at 40 pages; remaining products not searched`. See [ADR 0001](docs/adr/0001-shopify-full-catalogue-crawl.md).
- **Shopify fields.** `link` is `<site>/products/<handle>`, `price` the variant price in SGD, `date_posted` the product's publish date, `dated` from `Series / Year:` or `Year / Series:` (a leading serial such as `AN Series /` is skipped; values with `Undated` or `Est.` give `null`), and `condition` the `Condition:` line without its parenthetical (`Lightly Used (Unpolished)` → `Lightly Used`).
- **Sold items.** WooCommerce products with a zero or empty price, a `Sold` tag (any case) or `is_in_stock: false` are dropped, as are Shopify products whose variants are all unavailable or priced 0.00. On WooCommerce, prices under 1,000 are treated as placeholders: `price` is `null` with `no_price`. Shopify has no such floor, because watchdistrict.store lists real watches under S$1,000.
- **WooCommerce condition.** First hit wins: `<li class="new">…</li>` in the short description; a product attribute named `Condition` (first term); condition keywords (e.g. `Brand New`, `Mint`, `Preowned`, `NOS`, `LNIB`) in the short description, then the product name.
- **Telegram paging.** Each channel is paged backwards up to 15 pages per reference. If the cap is hit before `--since`, a warning `page cap reached at <date>; older listings not searched` is emitted.
- **Errors.** Each channel or site is fetched independently (up to 4 at a time). A failing source is reported in `errors` and on stderr; the rest continue. Exit code is 0 if at least one source succeeded, 1 if all failed or on a usage/config error.
- **Duplicates.** A listing matching several references appears once (first reference wins). There is no dedupe across sources.

## Config

Bundled defaults live in `skills/sg-watch-search/config.json` (Telegram channels, WooCommerce sites, Shopify sites, and the `userAgent` sent on every request) and `skills/sg-watch-search/nicknames.json` (nickname to references).

A user config file is optional. It is read from `$SG_WATCH_SEARCH_CONFIG` if set, else `~/.config/sg-watch-search/config.json`:

```json
{
  "telegram": ["timesavenue", "HengWatch"],
  "woocommerce": ["https://sgwatches.com.sg"],
  "shopify": ["https://watchdistrict.store"],
  "userAgent": "Mozilla/5.0 (...) Chrome/157.0.0.0 Safari/537.36",
  "nicknames": { "Pepsi": ["126710BLRO"] }
}
```

- `telegram`, `woocommerce` and `shopify`, when present, **replace** the bundled list entirely. To add one channel, copy the bundled list and append. Omitted keys fall back to the bundled list.
- `userAgent`, when present, replaces the bundled User-Agent (it must be a non-empty string). Some dealer sites reject outdated browser strings, so update it here rather than in code.
- `nicknames` **merges** over the bundled map per key; your entry wins on a clash. Lookup ignores case and whitespace.
- A missing file is fine. An invalid file (bad JSON, wrong types) is an error (exit 1).
- `--channels`, `--sites` and `--shopify-sites` override the resolved lists for a single run.

Adding a WooCommerce site: check that `https://<site>/wp-json/wc/store/v1/products?per_page=1` returns JSON first. For a Shopify site, check `https://<site>/products.json?limit=1` instead. Some dealers are on neither (e.g. worthytime.com); see the caveats in [SKILL.md](skills/sg-watch-search/SKILL.md).

## Development

```sh
npm test   # node --test test/*.test.mjs
```

- Tests use `node:test` and live in `test/` at the repo root (not shipped in the skill).
- Fixtures in `test/fixtures/` are captured once from live endpoints (`t.me/s` HTML pages, Store API JSON, WP REST JSON). Tests never touch the network: source modules take an injected `fetch`.
- Code is plain ESM (`.mjs`), zero dependencies; the entry point is `skills/sg-watch-search/scripts/sg-watch-search.mjs` with modules under `scripts/lib/`.

## License

[MIT](LICENSE)
