// Text rendering of results.
import { formatPrice } from './price.mjs';
import { sgDate } from './http.mjs';

export function formatLine(r) {
  const parts = [
    `[${r.source}] ${r.date_posted ? sgDate(r.date_posted) : '?'}`,
    r.matched_ref,
    r.condition ?? '?',
    formatPrice(r.price),
    r.link,
  ];
  if (r.flags.length) parts.push(`flags: ${r.flags.join(',')}`);
  return parts.join(' | ');
}
