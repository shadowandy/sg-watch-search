// Text rendering of a search: one group per searched ref, then a Coverage section.
import { formatPrice } from './price.mjs';
import { sgDate } from './http.mjs';

const PARTIAL_HEADING = 'Possible matches (variant not stated)';

export function formatRow(r) {
  const parts = [
    `[${r.source}] ${r.date_posted ? sgDate(r.date_posted) : '?'}`,
    r.condition ?? '?',
    `dated ${r.dated ?? '?'}`,
    formatPrice(r.price),
    r.link,
  ];
  return `- ${parts.join(' | ')}`;
}

function formatGroup(ref, results) {
  const nickname = results.find((r) => r.matched_nickname)?.matched_nickname;
  const partial = results.filter((r) => r.flags.includes('partial_ref_match'));
  const full = results.filter((r) => !r.flags.includes('partial_ref_match'));
  const lines = [nickname ? `${ref} / ${nickname}` : ref, ...full.map(formatRow)];
  if (partial.length) lines.push(PARTIAL_HEADING, ...partial.map(formatRow));
  return lines.join('\n');
}

// `results` are expected already sorted; groups follow `refs` order and empty groups are omitted.
export function formatReport({ refs, results, warnings, errors }) {
  const sections = refs
    .map((ref) => [ref, results.filter((r) => r.matched_ref === ref)])
    .filter(([, rs]) => rs.length)
    .map(([ref, rs]) => formatGroup(ref, rs));
  const coverage = [...warnings, ...errors];
  if (coverage.length) sections.push(['Coverage', ...coverage.map((x) => `- [${x.source}] ${x.message}`)].join('\n'));
  return sections.length ? `${sections.join('\n\n')}\n` : '';
}
