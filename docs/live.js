// Live-Suche: fragt den Vermittler (worker/) ab und bewertet jedes Deck sofort im Browser.
import * as E from './engine.js';
const { DB } = E;
const LOCAL = new URLSearchParams(location.search).get('worker');
export const WORKER = (/^http:\/\/localhost(:\d+)?$/.test(LOCAL || '') ? LOCAL : '') || 'https://fair-duell.blocknews7.workers.dev';
export const SOURCES = { ygopro: 'YGOPRODeck', mdm: 'MasterDuelMeta', tcg: 'YugiohMeta' };
const blocked = {}, memo = new Map(); let types = null;

async function get(src, q) {
  if (blocked[src] > Date.now()) throw new Error('pause');
  const u = `${WORKER}/${src}?${new URLSearchParams(q)}`;
  if (memo.has(u)) return memo.get(u);
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) { if (r.status === 429) blocked[src] = Date.now() + 1000 * (+r.headers.get('Retry-After') || 60); throw new Error('status ' + r.status); }
  const j = await r.json(); if (!Array.isArray(j)) throw new Error('format');
  memo.set(u, j); return j;
}
const nameIndex = () => DB.enNames ||= new Map(DB.cards.map(c => [c.en.toLowerCase(), c.i]));
function finish(o, cards) {
  o.main = new Map(); o.extra = new Map(); let lost = 0;
  for (const [i, n] of cards) { if (i === undefined) { lost += n; continue; } const m = DB.cards[i].extra ? o.extra : o.main; m.set(i, (m.get(i) || 0) + n); }
  const n = E.size(o.main);
  if (lost > 2 || n < 40 || n > 60 || E.size(o.extra) > 15) return null;
  return Object.assign(o, E.rate(o));
}
const list = s => { try { return JSON.parse(s || '[]'); } catch { return []; } };
const fromYgopro = d => finish({ id: 'y' + d.deckNum, src: 'ygopro', name: d.deck_name, user: d.username || 'unbekannt', fmt: DB.formats.indexOf(d.format), views: d.deck_views || 0, when: d.submit_date || '', link: 'https://ygoprodeck.com/deck/' + d.pretty_url },
  [...list(d.main_deck), ...list(d.extra_deck)].map(x => [DB.byId.get(+x), 1]));
const fromMeta = src => d => finish({ id: src + d._id, src, name: (d.deckType && d.deckType.name) || 'Deck', user: (typeof d.author === 'string' ? d.author : d.author && d.author.username) || 'unbekannt', fmt: 0, views: 0, when: d.created ? new Date(d.created).toLocaleDateString('de-DE') : '',
  link: `https://www.${src === 'mdm' ? 'masterduelmeta' : 'yugiohmeta'}.com/top-decks${encodeURI(d.url || '')}` }, [...(d.main || []), ...(d.extra || [])].map(x => [nameIndex().get((x.card.name || '').toLowerCase()), x.amount]));

/** Übersetzt deutsche Karten- und Themennamen, denn die Quellen sind englisch. */
export function translate(q) {
  q = q.trim(); if (!q) return '';
  const s = E.parseStyle(q); if (s.archs.size) return DB.arch[[...s.archs][0]];
  if (s.races.size) return [...s.races][0];
  if (DB.cards.some(c => c.en.toLowerCase().includes(q.toLowerCase()))) return q;
  const l = q.toLowerCase(), c = DB.cards.filter(c => c.de.toLowerCase().includes(l) && !c.en.toLowerCase().includes(l)).sort((a, b) => DB.df[b.i] - DB.df[a.i])[0];
  return c ? (c.arch ? DB.arch[c.arch] : c.en) : q;
}
/** Decks einer Figur aus der Serie, live und aus der Beispielsammlung. */
export async function characterDecks(c) {
  const good = d => c[3].test(d.name) && !(c[5] && c[5].test(d.name.replace(c[0], '')));
  const l = await Promise.all([{ q: c[1], fmt: 4, sort: 'views', page: 0 }, { q: c[1], fmt: '', sort: 'views', page: 0 }].map(q => get('ygopro', q).catch(() => [])));
  const m = new Map(l.flat().map(fromYgopro).filter(d => d && good(d)).map(d => [d.id, d]));
  for (const d of DB.decks) if (good(d) && !m.has('y' + d.num)) m.set('y' + d.num, d);
  return [...m.values()];
}
// Welche Kategorien enthalten am ehesten Decks dieser Stärke?
const likely = pw => pw <= 20 ? [5, 4, 6] : pw <= 40 ? [6, 4, 3] : pw <= 65 ? [2, 4, 1] : pw <= 85 ? [1, 7, 2] : [0, 7, 1];

/** Liefert eine Suche, deren next() jeweils eine weitere Runde Decks lädt. */
export async function search({ q, fmt, sort, pw }) {
  types ||= await fetch('data/types.json').then(r => r.json()).catch(() => ({}));
  const en = translate(q), l = en.toLowerCase();
  const type = l.length > 2 ? Object.keys(types).filter(n => n.toLowerCase().includes(l) || l.includes(n.toLowerCase())).sort((a, b) => Math.abs(a.length - l.length) - Math.abs(b.length - l.length))[0] : null;
  const lanes = [], seen = new Set(), order = sort === 'views' ? () => 'views' : sort === 'new' ? () => 'new' : p => p % 2 ? 'new' : 'views';
  const cats = fmt !== '' ? [fmt] : en ? ['', ...likely(pw).slice(0, 2)] : likely(pw);
  for (const f of cats) lanes.push({ src: 'ygopro', conv: fromYgopro, q: p => ({ q: en, fmt: f, sort: order(p), page: sort === 'views' || sort === 'new' ? p : p >> 1 }), full: 20, stop: sort === 'fit' ? 2 : 1 });
  if (fmt === '' || +fmt === 0) {
    if ((type && (pw > 45 || fmt !== '')) || (!en && (pw > 65 || +fmt === 0 && fmt !== ''))) lanes.push({ src: 'mdm', conv: fromMeta('mdm'), q: p => ({ page: p, ...(type ? { type: types[type] } : {}) }), full: 30, stop: 1 });
    if (type && (pw > 45 || fmt !== '')) lanes.push({ src: 'tcg', conv: fromMeta('tcg'), q: p => ({ type: types[type], page: p }), full: 30, stop: 1 });
  }
  const s = { en, page: 0, decks: [], checked: 0, failed: new Set(), ok: new Set(), done: false };
  s.next = async () => {
    const p = s.page++;
    await Promise.all(lanes.filter(x => !x.end).map(async x => {
      try {
        const r = await get(x.src, x.q(p)); s.ok.add(x.src);
        if (r.length < x.full && (x.short = (x.short || 0) + 1) >= x.stop) x.end = true;
        for (const raw of r) { const d = x.conv(raw); s.checked++; if (d && !seen.has(d.id)) { seen.add(d.id); s.decks.push(d); } }
      } catch { x.end = true; s.failed.add(x.src); }
    }));
    s.done = lanes.every(x => x.end) || s.page > 30;
  };
  return s;
}
