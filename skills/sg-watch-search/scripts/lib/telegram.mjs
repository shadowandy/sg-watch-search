// Telegram source: the public web preview at t.me/s/<channel>?q=<term>.
import { get, decodeHtml, htmlToText, sgDate } from './http.mjs';
import { queryTerms, matchRef } from './ref.mjs';
import { extractPrice } from './price.mjs';
import { extractCondition } from './condition.mjs';
import { extractDated } from './dated.mjs';

const GENERIC_LINK = /bit\.ly|linktr\.ee|tiktok\.com|wa\.me|wa\.link|whatsapp\.com|facebook\.com|fb\.com|instagram\.com/i;
export const MAX_PAGES = 15;

export function channelName(input) {
  const s = String(input).trim();
  const m = s.match(/t\.me\/(?:s\/)?([A-Za-z0-9_]+)/);
  return m ? m[1] : s.replace(/^@/, '');
}

export function parseTelegramPage(html) {
  const starts = [...html.matchAll(/data-post="([^"]+)"/g)];
  const messages = [];
  starts.forEach((m, i) => {
    const chunk = html.slice(m.index, starts[i + 1]?.index ?? html.length);
    const time = chunk.match(/<time datetime="([^"]+)"/);
    const body = chunk.match(/tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    if (!time || !body) return;
    const date = chunk.match(/class="tgme_widget_message_date" href="([^"]+)"/);
    const links = [...body[1].matchAll(/<a href="(https?:\/\/(?!t\.me)[^"]+)"/g)].map((l) => decodeHtml(l[1]));
    messages.push({
      id: Number(m[1].split('/').pop()),
      datetime: time[1],
      permalink: date ? date[1] : `https://t.me/${m[1]}`,
      productLink: links.find((l) => !GENERIC_LINK.test(l)) ?? null,
      text: htmlToText(body[1]),
    });
  });
  return messages;
}

function toResult(channel, ref, match, msg) {
  const price = extractPrice(msg.text);
  const flags = [];
  if (!price) flags.push('no_price');
  if (!msg.productLink) flags.push('no_product_link');
  if (match === 'partial') flags.push('partial_ref_match');
  return {
    source: channel,
    source_type: 'telegram',
    matched_ref: ref,
    condition: extractCondition(msg.text),
    dated: extractDated(msg.text),
    price,
    link: msg.productLink ?? msg.permalink,
    permalink: msg.permalink,
    date_posted: msg.datetime,
    text: msg.text,
    flags,
  };
}

// Search one channel for one ref. Returns {results, warnings}; throws on fetch failure.
export async function searchTelegram({ channel, ref, since, fetch, userAgent, maxPages = MAX_PAGES }) {
  const seen = new Map();
  const warnings = [];
  for (const term of queryTerms(ref)) {
    let before;
    let page = 0;
    let oldest = null;
    for (; page < maxPages; page++) {
      let url = `https://t.me/s/${channel}?q=${encodeURIComponent(term)}`;
      if (before) url += `&before=${before}`;
      const msgs = parseTelegramPage(await (await get(fetch, url, userAgent)).text());
      if (msgs.length === 0) break;
      for (const msg of msgs) {
        const d = new Date(msg.datetime);
        if (!oldest || d < oldest) oldest = d;
        if (d >= since && !seen.has(msg.id)) seen.set(msg.id, msg);
      }
      const minId = Math.min(...msgs.map((m) => m.id));
      if (oldest < since || minId === before) break;
      before = minId;
    }
    if (page === maxPages && warnings.length === 0) {
      warnings.push({ source: channel, message: `page cap reached at ${sgDate(oldest)}; older listings not searched` });
    }
  }
  const results = [];
  for (const msg of [...seen.values()].sort((a, b) => a.id - b.id)) {
    const match = matchRef(msg.text, ref);
    if (match) results.push(toResult(channel, ref, match, msg));
  }
  return { results, warnings };
}
