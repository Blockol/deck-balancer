// Vermittler für die Live-Decksuche. Leitet nur an drei feste Adressen weiter und speichert keine gefundenen Decks dauerhaft.
// Unter /account/ liegen die Accounts mit den gespeicherten Decks (account.js).
const ORIGINS = [/^https:\/\/blockol\.github\.io$/, /^http:\/\/localhost(:\d+)?$/];
import { account } from './account.js';
const FORMATS = ['Tournament Meta Decks', 'Non-Meta Decks', 'Fun/Casual Decks', 'Structure Decks', 'Anime Decks', 'Goat Format Decks', 'Edison Format Decks', 'Genesys Decks'];
const TTL = 600; // gleiche Suchen 10 Minuten zwischenspeichern, das schont die Quellen

function target(url) {
  const p = url.searchParams, page = Math.min(Math.max(parseInt(p.get('page')) || 0, 0), 50);
  if (url.pathname === '/ygopro') {
    const o = [`offset=${page * 20}`, 'limit=20'], q = (p.get('q') || '').trim().slice(0, 60), f = FORMATS[p.get('fmt')];
    if (q) o.push('name=' + encodeURIComponent(q));
    if (f) o.push('format=' + encodeURIComponent(f));
    if (p.get('sort') === 'views') o.push('sort=Deck%20Views');
    return 'https://ygoprodeck.com/api/decks/getDecks.php?' + o.join('&');
  }
  const host = { '/mdm': 'www.masterduelmeta.com', '/tcg': 'www.yugiohmeta.com' }[url.pathname], type = p.get('type') || '';
  if (!host || (type && !/^[0-9a-f]{24}$/.test(type)) || (host.includes('yugiohmeta') && !type)) return null;
  return `https://${host}/api/v1/top-decks?limit=30&sort=-created&page=${page + 1}${type ? '&deckType=' + type : ''}`;
}

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('Origin') || '', ok = ORIGINS.some(r => r.test(origin));
    const head = { 'Access-Control-Allow-Origin': ok ? origin : 'https://blockol.github.io', 'Access-Control-Expose-Headers': 'Retry-After', Vary: 'Origin' };
    const fail = (status, error, extra = {}) => Response.json({ error }, { status, headers: { ...head, ...extra } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...head, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (!ok) return fail(403, 'Nur für die Website Deck Balancer');
    const url = new URL(req.url);
    if (req.method === 'POST' && url.pathname.startsWith('/account/')) { const r = await account(req, env, url.pathname.slice(9)); return Response.json(r.body, { status: r.status, headers: { ...head, 'Cache-Control': 'no-store' } }); }
    if (req.method !== 'GET') return fail(405, 'Nur GET');
    const to = target(url);
    if (!to) return fail(404, 'Unbekannte Suche');
    const key = new Request(to), cache = caches.default;
    let res = await cache.match(key);
    if (!res) {
      try {
        res = await fetch(to, { headers: { 'User-Agent': 'Mozilla/5.0 (fair-duell)', Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
      } catch { return fail(504, 'Quelle antwortet nicht'); }
      if (!res.ok) return fail(res.status === 429 ? 429 : 502, 'Quelle meldet ' + res.status, { 'Retry-After': res.headers.get('Retry-After') || '60' });
      if (!(res.headers.get('Content-Type') || '').includes('json')) return fail(502, 'Quelle liefert keine Decks');
      res = new Response(res.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${TTL}` } });
      ctx.waitUntil(cache.put(key, res.clone()));
    }
    res = new Response(res.body, res);
    for (const k in head) res.headers.set(k, head[k]);
    return res;
  },
};
