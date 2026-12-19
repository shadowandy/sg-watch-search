// Expand a --model value (comma-separated refs and/or nicknames) into refs.
// `nicknameOf` maps a ref to the first nickname (as typed) that expanded to it.
import { normaliseRef, looksLikeRef } from './ref.mjs';

const key = (s) => s.toLowerCase().replace(/\s+/g, '');

export function expandModels(input, nicknames) {
  const lookup = new Map(Object.entries(nicknames).map(([name, refs]) => [key(name), refs]));
  const refs = [];
  const nicknameOf = {};
  const warnings = [];
  // Adds `ref` unless already present; returns the ref as stored.
  const add = (ref) => {
    const kept = refs.find((r) => normaliseRef(r) === normaliseRef(ref));
    if (kept) return kept;
    refs.push(ref);
    return ref;
  };
  for (const token of String(input).split(',').map((t) => t.trim()).filter(Boolean)) {
    const hit = lookup.get(key(token));
    if (hit) hit.forEach((r) => (nicknameOf[add(normaliseRef(r))] ??= token));
    else if (looksLikeRef(token)) add(normaliseRef(token));
    else {
      warnings.push({ source: 'model', message: `"${token}" is not a known nickname or reference; searching it as typed` });
      add(token);
    }
  }
  return { refs, nicknameOf, warnings };
}
