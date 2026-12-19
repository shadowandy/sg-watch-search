// Watch reference normalisation and matching.

export function normaliseRef(s) {
  return String(s).toUpperCase().replace(/[\s.\-]/g, '');
}

export function splitRef(ref) {
  const full = normaliseRef(ref);
  const m = full.match(/^(\d+)(.*)$/);
  return m ? { full, digits: m[1], suffix: m[2] } : { full, digits: null, suffix: full };
}

export function looksLikeRef(token) {
  return /\d/.test(token);
}

// Terms to send to a source's search box. Telegram's `q=` matches whole tokens,
// so "126710" alone misses "126710BLNR": search the full ref, and the digits to
// catch posts that write the ref with a space or without its suffix.
export function queryTerms(ref) {
  const { full, digits, suffix } = splitRef(ref);
  return digits && suffix ? [full, digits] : [full];
}

// 'full' when the whole ref appears, 'partial' when only its leading digits do, else null.
export function matchRef(text, ref) {
  const { full, digits, suffix } = splitRef(ref);
  if (digits && !suffix) {
    return new RegExp(`(?<!\\d)${digits}(?!\\d)`).test(String(text)) ? 'full' : null;
  }
  const norm = normaliseRef(text);
  if (norm.includes(full)) return 'full';
  if (digits && norm.includes(digits)) return 'partial';
  return null;
}
