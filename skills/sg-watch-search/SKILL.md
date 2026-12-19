---
name: sg-watch-search
description: Search Singapore grey-market watch listings — Telegram resale channels and WooCommerce dealer sites — by reference number or nickname (e.g. 126710BLNR, "Batman"), optionally since a date. Use when the user asks whether a watch is listed, what it's going for, or to check SG dealers/Telegram channels for a model.
---

# SG watch search

Finds listings for a watch reference across two source types: Telegram resale channels (read through the public `t.me/s/<channel>` web preview) and WooCommerce dealer sites (public Store API + WP REST API). One script covers both.

## Steps

1. **Build `--model`** from what the user said, comma-separated: references (`126710BLNR`) and/or nicknames (`Batman`) exactly as given. The script expands nicknames itself from `nicknames.json` plus the user config, and a nickname can expand to several refs (Batman → 126710BLNR and 116710BLNR); each is searched and the results merged. Pass the user's words through rather than resolving them yourself. If the script warns `not a known nickname or reference`, the token was searched as typed: tell the user and ask for the reference.
2. **Choose `--since`** (`YYYY-MM-DD`, Singapore time, inclusive) when the user gives a time frame. Without it, Telegram searches the last 30 days and WooCommerce returns all current stock. With it, WooCommerce listings older than the date are dropped.
3. **Choose sources.** Default `--source all`. Use `--source telegram` or `--source woocommerce` when the user names one kind, and `--channels` / `--sites` when they name specific ones (see Config).
4. **Run** with `--json`:
   ```
   node <skill-dir>/scripts/sg-watch-search.mjs --model <ref|nickname>[,...] [--since YYYY-MM-DD] [--source telegram|woocommerce|all] [--channels c1,c2] [--sites s1,s2] --json
   ```
   Output is `{results, warnings, errors}` on stdout, results already sorted newest first; each source error is also echoed to stderr as `[source] message`. Exit 0 means at least one source answered; exit 1 means every source failed, or a usage or config error (message on stderr). A ref that a WooCommerce site's search can't find triggers a full catalog scan of that site, so expect such runs to take tens of seconds.
5. **Check each result's `flags`** before reporting. Flags never filter results; they mark what to verify. (The one filter: WooCommerce items that look sold, meaning zero/empty price, a `Sold` tag, or out of stock, are dropped before you see them.)
   - `no_price` or `no_product_link`: on WooCommerce, `no_price` means a placeholder price under 1,000 (treat as price on request). On Telegram, read the post's `text`. A promo post (a TikTok plug, a "similar alternatives" roundup) can mention the ref without being a listing. Report it as a listing only if the text reads like one.
   - `partial_ref_match`: only the digits matched; the suffix (dial/bezel variant) is unconfirmed. Report it as a possible match, e.g. "126710, variant not stated".
   - `no_date`: a WooCommerce listing with no date, kept despite `--since`. Say the date is unknown.
6. **Report** each kept listing, newest first: source, condition, price (with currency as given; the script never converts), link, date. A `null` condition or price is unknown: say so and give the link, never a guessed value. For WooCommerce, `date_posted` is when the listing was created, not a sale date. Then relay every warning (e.g. `page cap reached at <date>; older listings not searched` means that channel was only searched back to that date) and every error, naming the sources that failed so the user knows coverage was incomplete. Done when every result, warning and error has been accounted for.

## Config

- **Bundled config** in `<skill-dir>/config.json`: `telegram` (channel names), `woocommerce` (site URLs) and `userAgent` (the User-Agent sent on every request; some dealer sites reject outdated browser strings).
- **User config**: `$SG_WATCH_SEARCH_CONFIG` if set, else `~/.config/sg-watch-search/config.json`; optional. A `telegram` or `woocommerce` key there **replaces** the bundled list wholesale (no add/remove), so to add one channel, copy the bundled list and append to it. A `userAgent` string replaces the bundled one. Absent keys keep the bundled value.
- **Nicknames**: an optional `nicknames` key (`{"Pepsi": ["126710BLRO"]}`) merges over bundled `nicknames.json` per key; the user's entry wins. Lookup ignores case and whitespace.
- **Per-run override**: `--channels` takes bare names, `@name`, or `https://t.me/s/name`; `--sites` takes bare domains or URLs. Both replace the resolved list for that run only.
- Invalid user config (bad JSON, wrong types, a non-string `userAgent`) fails with exit 1 and a message. Fix the file; don't work around it.

## Caveats

- **Condition and price on Telegram are best-effort regex** over free text. Price assumes SGD unless `USD`/`US$`/`HKD`/`HK$` sits next to the number, and takes the first labelled price (`Price:`, `Our Price`, `Asking Price`), else the first `$` amount of 4+ digits. Check `text` when a value looks off.
- **WooCommerce condition** is taken from the first of: `<li class="new">…</li>` in `short_description`; a product attribute named `Condition`; condition keywords (including `NOS`, `LNIB`) in the short description, then in the product name. The source's wording is kept. A site that states it nowhere yields `null`.
- **WooCommerce matching** looks at the product name, SKU, short description and the permalink slug (some sites put the ref only in the slug). When a site's search returns nothing for a ref, the script scans the site's whole catalog (up to 20 pages of 100; a warning says if it stopped there). That is slower but finds refs the site's search misses.
- **WooCommerce dates can be re-post dates.** Some sites (seen on `watchexchange.sg`) update a product's date when they re-post it, so an old listing can show today's date and pass `--since`. Treat `date_posted` there as "last re-posted", not "first listed".
- **Sold items are excluded** on WooCommerce: zero or empty price, a `Sold` tag, or out of stock. Telegram posts marked sold are not filtered; read `text`.
- **WooCommerce coverage**: five bundled sites (`sgwatches.com.sg`, `houseofwatches.sg`, `chuanwatch.com`, `horologymaison.com`, `watchexchange.sg`). Out of reach: `worthytime.com` (not WordPress). Before adding a site, test `https://<site>/wp-json/wc/store/v1/products?per_page=1` returns JSON.
- **Sites occasionally block or error.** That source lands in `errors` and the run continues. Report it as a failed source; there is no browser fallback.
- **No cross-source dedupe**: the same watch listed on two channels appears twice. Within one source, a listing matching several refs appears once.
