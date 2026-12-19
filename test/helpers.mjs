import { readFileSync } from 'node:fs';

export const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

// A fake fetch: `routes` maps a predicate (substring or function of URL) to a response
// spec {body, status, headers} or a function returning one. Records every URL requested.
export function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push(String(url));
    for (const [match, spec] of routes) {
      const hit = typeof match === 'function' ? match(String(url)) : String(url).includes(match);
      if (!hit) continue;
      const r = typeof spec === 'function' ? spec(String(url), init) : spec;
      if (r instanceof Error) throw r;
      const body = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
      return new Response(body, { status: r.status ?? 200, headers: r.headers ?? {} });
    }
    return new Response('not found', { status: 404 });
  };
  fn.calls = calls;
  return fn;
}
