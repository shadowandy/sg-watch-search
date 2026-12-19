// Expand a --model value (comma-separated refs and/or nicknames) into refs.
import { normaliseRef, looksLikeRef } from './ref.mjs';

const key = (s) => s.toLowerCase().replace(/\s+/g, '');

export function expandModels(input, nicknames) {
  const lookup = new Map(Object.entries(nicknames).map(([name, refs]) => [key(name), refs]));
  const refs = [];
  const warnings = [];
  const add = (ref) => {
    if (!refs.some((r) => normaliseRef(r) === normaliseRef(ref))) refs.push(ref);
  };
  for (const token of String(input).split(',').map((t) => t.trim()).filter(Boolean)) {
    const hit = lookup.get(key(token));
    if (hit) hit.forEach((r) => add(normaliseRef(r)));
    else if (looksLikeRef(token)) add(normaliseRef(token));
    else {
      warnings.push({ source: 'model', message: `"${token}" is not a known nickname or reference; searching it as typed` });
      add(token);
    }
  }
  return { refs, warnings };
}
