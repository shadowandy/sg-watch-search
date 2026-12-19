// Price extraction from free-text listings, and display formatting.

const AMOUNT = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{4,}(?:\.\d{1,2})?)(?![\d,]*\d)`;
const PRE = String.raw`(US\$|USD|HK\$|HKD|SGD|S{1,2}\$|\$)?\s*`;
const POST = String.raw`(?:\s*(USD|HKD|SGD)\b)?`;
const SEP = String.raw`\s*[:\-–]?\s*`;

const PATTERNS = [
  new RegExp(String.raw`(?:Our|Asking|Selling|Nett|Offer)\s*Price${SEP}${PRE}${AMOUNT}${POST}`, 'i'),
  new RegExp(String.raw`(?<!(?:Retail|RRP)\s*)\bPrice(?:d at)?${SEP}${PRE}${AMOUNT}${POST}`, 'i'),
  new RegExp(String.raw`((?:US|HK|S{1,2})?\$)\s*${AMOUNT}${POST}`, 'i'),
  new RegExp(String.raw`(USD|HKD|SGD)\s*${AMOUNT}()`, 'i'),
  new RegExp(String.raw`()${AMOUNT}\s*(USD|HKD|SGD)\b`, 'i'),
];

function currencyOf(...tokens) {
  const t = tokens.filter(Boolean).join(' ').toUpperCase();
  if (t.includes('US')) return 'USD';
  if (t.includes('HK')) return 'HKD';
  return 'SGD';
}

export function extractPrice(text) {
  for (const re of PATTERNS) {
    const m = String(text).replace(/💲/gu, '$').match(re);
    if (m) return { amount: Number(m[2].replace(/,/g, '')), currency: currencyOf(m[1], m[3]) };
  }
  return null;
}

const SYMBOL = { SGD: 'S$', USD: 'US$', HKD: 'HK$' };

export function formatPrice(price) {
  if (!price) return '?';
  const symbol = SYMBOL[price.currency] ?? `${price.currency} `;
  return symbol + price.amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
