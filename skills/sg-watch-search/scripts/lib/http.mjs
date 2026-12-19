// Shared HTTP helpers. `fetch` is always injected so tests never touch the network;
// the User-Agent comes from the resolved config. A failure carries the response as `res`.
export async function get(fetch, url, userAgent) {
  const res = await fetch(url, { headers: userAgent ? { 'User-Agent': userAgent } : {} });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} for ${url}`), { res });
  return res;
}

export function decodeHtml(str) {
  return String(str)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

export function htmlToText(html) {
  return decodeHtml(String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
}

// Singapore calendar date (YYYY-MM-DD) of an ISO timestamp.
export function sgDate(iso) {
  return new Date(new Date(iso).getTime() + 8 * 3600e3).toISOString().slice(0, 10);
}
