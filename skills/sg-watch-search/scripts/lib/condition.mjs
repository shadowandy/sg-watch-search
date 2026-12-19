// Condition keywords for free-text listings, most specific first.
const KEYWORDS = [
  'nos', 'lnib', 'brand new', 'almost new', 'very mint', 'like new', 'new condition', 'mint',
  'preowned', 'pre-owned', 'pre owned', 'very good', 'good condition', 'fair', 'new',
];
const ACRONYMS = new Set(['nos', 'lnib']);

export function extractCondition(text) {
  const lower = String(text).toLowerCase();
  const kw = KEYWORDS.find((k) => new RegExp(`\\b${k}\\b`).test(lower));
  if (!kw) return null;
  return ACRONYMS.has(kw) ? kw.toUpperCase() : kw.replace(/\b\w/g, (c) => c.toUpperCase());
}
