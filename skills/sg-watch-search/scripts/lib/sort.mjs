// Result ordering: condition tier, then dated (newest first), then price (SGD lowest first),
// then date_posted (newest first) and permalink so the order is deterministic.
const NEW = new Set(['unworn', 'brand new', 'new', 'nos', 'new old stock']);
const MINT = new Set(['mint', 'very mint', 'like new', 'almost new', 'lnib']);

// 1 = New, 2 = Mint, 3 = any other stated condition, 4 = unknown.
export function conditionTier(condition) {
  if (condition == null) return 4;
  const c = String(condition).trim().toLowerCase();
  if (NEW.has(c)) return 1;
  if (MINT.has(c)) return 2;
  return 3;
}

// "YYYY" sorts after every "YYYY-MM" of the same year; null after everything.
const datedKey = (d) => (d == null ? '' : d.length === 4 ? `${d}-00` : d);
const desc = (a, b) => (a < b ? 1 : a > b ? -1 : 0);
const asc = (a, b) => -desc(a, b);

const priceKey = (p) => (p == null ? [2, 0] : [p.currency === 'SGD' ? 0 : 1, p.amount]);
const time = (iso) => (iso ? new Date(iso).getTime() : -Infinity);

export function compareResults(a, b) {
  const [pa, pb] = [priceKey(a.price), priceKey(b.price)];
  return (
    conditionTier(a.condition) - conditionTier(b.condition) ||
    desc(datedKey(a.dated), datedKey(b.dated)) ||
    pa[0] - pb[0] ||
    pa[1] - pb[1] ||
    desc(time(a.date_posted), time(b.date_posted)) ||
    asc(a.permalink ?? '', b.permalink ?? '')
  );
}
