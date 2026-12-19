---
name: sg-watch-search
description: Search Singapore grey-market watch listings — Telegram resale channels and WooCommerce and Shopify dealer sites — by reference number or nickname (e.g. 126710BLNR, "Batman"), optionally since a date. Use when the user asks whether a watch is listed, what it's going for, or to check SG dealers/Telegram channels for a model.
---

# SG watch search

Finds listings for a watch reference across three source types: Telegram resale channels (read through the public `t.me/s/<channel>` web preview), WooCommerce dealer sites (public Store API + WP REST API) and Shopify dealer stores (public `/products.json`). One script covers all three.

## Steps

1. **Build `--model`** from what the user said, comma-separated: references (`126710BLNR`) and/or nicknames (`Batman`) exactly as given. The script expands nicknames itself from `nicknames.json` plus the user config, and a nickname can expand to several refs (Batman → 126710BLNR and 116710BLNR); each is searched and the results merged. Pass the user's words through rather than resolving them yourself. If the script warns `not a known nickname or reference`, the token was searched as typed: tell the user and ask for the reference.
2. **Choose `--since`** (`YYYY-MM-DD`, Singapore time, inclusive) when the user gives a time frame. Without it, Telegram searches the last 30 days and WooCommerce and Shopify return all current stock. With it, WooCommerce and Shopify listings older than the date are dropped.
3. **Choose sources.** Default `--source all`. Use `--source telegram`, `woocommerce` or `shopify` when the user names one kind, and `--channels` / `--sites` (WooCommerce) / `--shopify-sites` when they name specific ones (see Config).
4. **Run** with `--json`:
   ```
   node <skill-dir>/scripts/sg-watch-search.mjs --model <ref|nickname>[,...] [--since YYYY-MM-DD] [--source telegram|woocommerce|shopify|all] [--channels c1,c2] [--sites s1,s2] [--shopify-sites s1,s2] --json
   ```
   Output is `{results, warnings, errors}` on stdout. Results come sorted by condition tier (New, then Mint, then other stated conditions, then unknown; see **Condition tier** in the glossary), then `dated` newest first (a year-only value after that year's months, `null` last), then price lowest first (SGD before other currencies, never converted, `null` last). Each result's `matched_nickname` is the nickname the user typed that expanded to `matched_ref`, else `null`. Each source error is also echoed to stderr as `[source] message`. Exit 0 means at least one source answered; exit 1 means every source failed, or a usage or config error (message on stderr). A ref that a WooCommerce site's search can't find triggers a full catalog scan of that site, so expect such runs to take tens of seconds. Each Shopify site's whole catalogue is crawled once per run (a few seconds).
5. **Check each result's `flags`** before reporting. Flags never filter results; they mark what to verify. (The one filter: store items that look sold are dropped before you see them: on WooCommerce zero/empty price, a `Sold` tag, or out of stock; on Shopify every variant unavailable or priced 0.00.)
   - `no_price` or `no_product_link`: on WooCommerce, `no_price` means a placeholder price under 1,000 (treat as price on request). On Telegram, read the post's `text`. A promo post (a TikTok plug, a "similar alternatives" roundup) can mention the ref without being a listing. Report it as a listing only if the text reads like one.
   - `partial_ref_match`: only the digits matched; the suffix (dial/bezel variant) is unconfirmed. Report it as a possible match, e.g. "126710, variant not stated".
   - `no_date`: a WooCommerce or Shopify listing with no date, kept despite `--since`. Say the date is unknown.
6. **Report** each kept listing in the script's order, one group per ref. Never re-sort or regroup. Head each group `REF / Nickname` (`matched_ref` / `matched_nickname`), or `REF` when `matched_nickname` is `null`. Pick the layout by platform:
   - **List** for messaging platforms (WhatsApp, Telegram, Signal, SMS, Slack; Slack doesn't render Markdown tables), and whenever unsure. One row per listing:
     ```
     126710BLNR / Batman
     - [watchbooksg] 2026-12-02 | Mint | dated 2022-05 | S$23,200 | https://t.me/watchbooksg/76758
     ```
     The script's text output (run without `--json`) is already this layout; for messaging platforms you can relay it as-is once the flag rules below are applied.
   - **Markdown table** for terminals, claude.ai and other Markdown renderers: the group heading on its own line, then a table with columns `source | date_posted | condition | dated | price | link`. Cells hold just the value (no `dated` prefix); put the raw URL in the link cell.

   In both layouts:
   - An unknown (`null`) value shows as `?`, never a guessed value. `date_posted` shows as the Singapore date `YYYY-MM-DD`. Price keeps the currency as given.
   - Put `partial_ref_match` listings under a `Possible matches (variant not stated)` sub-heading at the end of their group.
   - Flags still govern, per step 5: leave out promo posts; show a WooCommerce `no_price` as `price on request`; show a `no_date` listing's date as `?`.
   - `dated` (`YYYY-MM` or `YYYY`) is when the watch was bought from the manufacturer, the warranty-card date; `date_posted` is when the listing went up. For WooCommerce, `date_posted` is when the listing was created; for Shopify, when it was published; neither is a sale date.

   End with a short **Coverage** note: every warning (e.g. `page cap reached at <date>; older listings not searched` means that channel was only searched back to that date; `<site>: rate limited after page N, results may be incomplete` means that Shopify store was only partly searched, so a missing ref there is not proof it isn't listed) and every error, naming each source that failed so the user knows coverage was incomplete. Done when every result, warning and error has been accounted for.

## Config

- **Bundled config** in `<skill-dir>/config.json`: `telegram` (channel names), `woocommerce` and `shopify` (site URLs) and `userAgent` (the User-Agent sent on every request; some dealer sites reject outdated browser strings).
- **User config**: `$SG_WATCH_SEARCH_CONFIG` if set, else `~/.config/sg-watch-search/config.json`; optional. A `telegram`, `woocommerce` or `shopify` key there **replaces** the bundled list wholesale (no add/remove), so to add one channel, copy the bundled list and append to it. A `userAgent` string replaces the bundled one. Absent keys keep the bundled value.
- **Nicknames**: an optional `nicknames` key (`{"Pepsi": ["126710BLRO"]}`) merges over bundled `nicknames.json` per key; the user's entry wins. Lookup ignores case and whitespace.
- **Per-run override**: `--channels` takes bare names, `@name`, or `https://t.me/s/name`; `--sites` (WooCommerce only) and `--shopify-sites` take bare domains or URLs. Each replaces the resolved list for that run only.
- Invalid user config (bad JSON, wrong types, a non-string `userAgent`) fails with exit 1 and a message. Fix the file; don't work around it.

## Caveats

- **Condition and price on Telegram are best-effort regex** over free text. Price assumes SGD unless `USD`/`US$`/`HKD`/`HK$` sits next to the number, and takes the first labelled price (`Price:`, `Our Price`, `Asking Price`), else the first `$` amount of 4+ digits. Check `text` when a value looks off.
- **Dated is best-effort regex** too. It is read only from a labelled date (`Dated:`, `Purchased On`, `Date of Purchase`, `Warranty Dated On`, `Year :`, `Series / Year:`, `Year / Series:`), in word or numeric form (`October 2026`, `2026 Jun`, `2026/11`), anywhere in a Telegram post or a WooCommerce short description (else its long description, where `houseofwatches.sg` and `horologymaison.com` put it); failing that, a month and year in a Telegram post's first line. Warranty end dates (`valid till`, `ending on`) are never used, and nothing is worked back from them. On `watchexchange.sg` the date is only on the product page, so the script fetches one page per listing that survives `--since`; a failed fetch gives a `dated lookup failed` warning and `dated: null`. A site that states no date in either description (e.g. `chuanwatch.com`) yields `null`.
- **WooCommerce condition** is taken from the first of: `<li class="new">…</li>` in `short_description`; a product attribute named `Condition`; condition keywords (including `NOS`, `LNIB`) in the short description, then in the product name. The source's wording is kept. A site that states it nowhere yields `null`.
- **WooCommerce matching** looks at the product name, SKU, short description and the permalink slug (some sites put the ref only in the slug). When a site's search returns nothing for a ref, the script scans the site's whole catalog (up to 20 pages of 100; a warning says if it stopped there). That is slower but finds refs the site's search misses.
- **Shopify** (`watchdistrict.store`) is matched on the product title and the description's reference line (`Watch Reference:`, `Watch Ref.:` or `Watch Ref:`), with the same `partial_ref_match` rule. `dated` comes from `Series / Year:` or `Year / Series:` (`Undated` or `Est.` values give `null`); `condition` is the `Condition:` line minus any parenthetical, so `Lightly Used (Unpolished)` reports as `Lightly Used` (an Others-tier condition). Before adding a store, test `https://<site>/products.json?limit=1` returns JSON.
- **WooCommerce dates can be re-post dates.** Some sites (seen on `watchexchange.sg`) update a product's date when they re-post it, so an old listing can show today's date and pass `--since`. Treat `date_posted` there as "last re-posted", not "first listed".
- **Sold items are excluded** on WooCommerce (zero or empty price, a `Sold` tag, or out of stock) and Shopify (every variant unavailable or priced 0.00). Telegram posts marked sold are not filtered; read `text`.
- **WooCommerce coverage**: six bundled sites (`sgwatches.com.sg`, `houseofwatches.sg`, `chuanwatch.com`, `horologymaison.com`, `watchexchange.sg`, `www.brightime.sg`). Out of reach: `worthytime.com` (neither WordPress nor Shopify). Before adding a site, test `https://<site>/wp-json/wc/store/v1/products?per_page=1` returns JSON.
- **Sites occasionally block or error.** That source lands in `errors` and the run continues. Report it as a failed source; there is no browser fallback.
- **Brightime links can be wrong.** Brightime's Telegram posts sometimes link to a URL whose slug belongs to a different product (WordPress resolves by slug and ignores the category path), and some of its slugs name the wrong ref (a 126710BLNR at `…-116710blnr-3-3`). Prefer the `www.brightime.sg` result, which carries the product's own permalink; a slug-only ref match there can be a false hit.
- **No cross-source dedupe**: the same watch listed on two channels appears twice. Within one source, a listing matching several refs appears once.
