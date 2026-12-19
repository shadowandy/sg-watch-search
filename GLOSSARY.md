# sg-watch-search

Searching Singapore grey-market watch listings on Telegram resale channels and WooCommerce and Shopify dealer sites by watch reference or nickname.

## Language

**Listing**:
One watch offered for sale on a **Source**: a single Telegram post or a single store product (WooCommerce or Shopify). Each search result is one Listing.
_Avoid_: Post, product, item, result (except for the JSON field `results`)

**Source**:
One place Listings are read from: a single Telegram channel, a single WooCommerce site or a single Shopify store. Errors, warnings and the `source` field are reported per Source.
_Avoid_: Retailer, dealer, feed, channel (when a site is meant)

**Source type**:
The kind of **Source**, `telegram`, `woocommerce` or `shopify`; it decides how Listings are fetched and which fields they carry.
_Avoid_: Platform, provider, backend

**Reference (ref)**:
A manufacturer's model number such as `126710BLNR`, compared in normalised form (uppercase, no spaces, hyphens or dots) and split into leading digits and an optional suffix.
_Avoid_: Model number, SKU (a **Listing**'s SKU is the dealer's own code), model

**Nickname**:
A collector's name for one or more **References**, such as "Batman" for `126710BLNR` and `116710BLNR`, expanded before searching; a result found through one carries it as `matched_nickname`.
_Avoid_: Alias, name

**Dated**:
The month a **Listing**'s watch was first bought from the manufacturer, as the warranty card states it; reported as `dated` (`YYYY-MM`, or `YYYY` when only the year is given), read only from a labelled date (`Dated:`, `Purchased On`, `Date of Purchase`, `Year :`, `Series / Year:`, `Year / Series:`) or a month and year in a Telegram post's first line.
_Avoid_: Production year, warranty date (that usually means the warranty's end), `date_posted` (when the Listing went up)

**Condition tier**:
The rank a **Listing**'s stated condition gets when results are sorted, from a case-insensitive exact match on the condition text: tier 1 New (`Unworn`, `Brand New`, `New`, `NOS`), tier 2 Mint (`Mint`, `Very Mint`, `Like New`, `Almost New`, `LNIB`), tier 3 Others (any other stated condition), tier 4 unknown (`null`). NOS is New Old Stock, unworn stock from a past production run; LNIB is Like New In Box.
_Avoid_: Grade, rating

**Flag**:
A string on a **Listing** marking something to verify before reporting it (`no_price`, `no_product_link`, `partial_ref_match`, `no_date`); flags never filter results.
_Avoid_: Warning (that is a per-**Source** message), tag, label

**Partial ref match**:
A **Listing** whose text contains a **Reference**'s digits but not its suffix, kept with the `partial_ref_match` **Flag** because the variant is unconfirmed.
_Avoid_: Fuzzy match, near match
