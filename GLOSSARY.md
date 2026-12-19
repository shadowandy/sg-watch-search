# sg-watch-search

Searching Singapore grey-market watch listings on Telegram resale channels and WooCommerce dealer sites by watch reference or nickname.

## Language

**Listing**:
One watch offered for sale on a **Source**: a single Telegram post or a single WooCommerce product. Each search result is one Listing.
_Avoid_: Post, product, item, result (except for the JSON field `results`)

**Source**:
One place Listings are read from: a single Telegram channel or a single WooCommerce site. Errors, warnings and the `source` field are reported per Source.
_Avoid_: Retailer, dealer, feed, channel (when a site is meant)

**Source type**:
The kind of **Source**, either `telegram` or `woocommerce`; it decides how Listings are fetched and which fields they carry.
_Avoid_: Platform, provider, backend

**Reference (ref)**:
A manufacturer's model number such as `126710BLNR`, compared in normalised form (uppercase, no spaces, hyphens or dots) and split into leading digits and an optional suffix.
_Avoid_: Model number, SKU (a **Listing**'s SKU is the dealer's own code), model

**Nickname**:
A collector's name for one or more **References**, such as "Batman" for `126710BLNR` and `116710BLNR`, expanded before searching.
_Avoid_: Alias, name

**Flag**:
A string on a **Listing** marking something to verify before reporting it (`no_price`, `no_product_link`, `partial_ref_match`, `no_date`); flags never filter results.
_Avoid_: Warning (that is a per-**Source** message), tag, label

**Partial ref match**:
A **Listing** whose text contains a **Reference**'s digits but not its suffix, kept with the `partial_ref_match` **Flag** because the variant is unconfirmed.
_Avoid_: Fuzzy match, near match
