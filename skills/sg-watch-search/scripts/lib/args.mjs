// Command-line parsing. Throws an Error with a user-facing message on bad usage.
export const USAGE =
  'Usage: node sg-watch-search.mjs --model <ref|nickname>[,<...>] [--since YYYY-MM-DD] ' +
  '[--source telegram|woocommerce|shopify|all] [--channels c1,c2] [--sites s1,s2] [--shopify-sites s1,s2] [--json]';

const list = (v) => v.split(',').map((s) => s.trim()).filter(Boolean);

function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

export function parseArgs(argv) {
  const args = { model: undefined, since: undefined, source: 'all', channels: undefined, sites: undefined, shopifySites: undefined, json: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--json') {
      args.json = true;
      continue;
    }
    const name = {
      '--model': 'model', '--since': 'since', '--source': 'source', '--channels': 'channels', '--sites': 'sites', '--shopify-sites': 'shopifySites',
    }[flag];
    if (!name) throw new Error(`Unknown option ${flag}`);
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`${flag} needs a value`);
    args[name] = ['channels', 'sites', 'shopifySites'].includes(name) ? list(value) : value;
  }
  if (!args.model) throw new Error('--model is required');
  if (args.since !== undefined && !validDate(args.since)) throw new Error('--since must be YYYY-MM-DD');
  if (!['telegram', 'woocommerce', 'shopify', 'all'].includes(args.source)) {
    throw new Error('--source must be telegram, woocommerce, shopify or all');
  }
  return args;
}
