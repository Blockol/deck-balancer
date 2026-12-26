// Account: hält gespeicherte Decks und Regelcodes auf allen Geräten gleich.
// Der Browser bleibt der erste Speicher. Änderungen warten in „pending“, bis der Server sie hat, deshalb klappt Speichern auch ohne Internet.
import { WORKER } from './live.js';
const LIST = { deck: 'decks', code: 'codes' }, keyOf = { deck: d => d.name, code: c => c.code };
let store, changed = () => {}, running = null, again = false;
export let problem = '';
export const setup = (s, f) => { store = s; changed = f; };
export const me = () => store.get('acct', null);
export const waiting = () => store.get('pending', []).length;

async function call(path, body, token) {
  let r; try { r = await fetch(`${WORKER}/account/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }); }
  catch { throw new Error('Keine Verbindung zum Server.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Der Server antwortet nicht richtig.'), { status: r.status });
  return j;
}
/** Rechnet das Passwort im Browser um, damit der Server es nie sieht. */
async function secret(name, pass) {
  const b = s => new TextEncoder().encode(s), k = await crypto.subtle.importKey('raw', b(pass.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const h = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: b('deck-balancer:' + name.toLowerCase()) }, k, 256);
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function local(kind, key, value) {
  const l = store.get(LIST[kind], []).filter(x => keyOf[kind](x) !== key);
  store.set(LIST[kind], value ? [value, ...l] : l);
}
function edit(kind, key, value) {
  local(kind, key, value);
  if (me()) { store.set('pending', [...store.get('pending', []).filter(p => p.kind !== kind || p.key !== key), { id: crypto.randomUUID(), kind, key, value }]); sync(); }
}
export const put = (kind, value) => edit(kind, keyOf[kind](value), value);
export const remove = (kind, key) => edit(kind, key, null);

async function round() {
  const a = me(); if (!a) return;
  try {
    const sent = store.get('pending', []), r = await call('sync', { changes: sent.map(({ kind, key, value }) => ({ kind, key, value })) }, a.token);
    if (me()?.token !== a.token) return; // inzwischen abgemeldet
    const ids = new Set(sent.map(p => p.id)), rest = store.get('pending', []).filter(p => !ids.has(p.id));
    store.set('pending', rest); store.set('decks', r.decks); store.set('codes', r.codes);
    for (const p of rest) local(p.kind, p.key, p.value);
    problem = '';
  } catch (e) {
    if (me()?.token !== a.token) return;
    if (e.status === 401) { store.set('acct', null); store.set('pending', []); }
    problem = e.message;
  }
  changed();
}
/** Gleicht mit dem Server ab. Kommt währenddessen etwas Neues dazu, läuft gleich noch eine Runde. */
export function sync() {
  if (running) { again = true; return running; }
  return running = (async () => { do { again = false; await round(); } while (again); })().finally(() => { running = null; });
}

/** Meldet an oder legt einen Account an. Decks, die schon in diesem Browser liegen, wandern mit in den Account. */
export async function enter(path, name, pass) {
  name = name.normalize('NFC').trim();
  if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(name)) throw new Error('Der Benutzername braucht 3 bis 20 Zeichen: Buchstaben, Zahlen, Punkt, Binde- oder Unterstrich.');
  if (path === 'register' && pass.length < 8) throw new Error('Das Passwort braucht mindestens 8 Zeichen.');
  const a = await call(path, { name, secret: await secret(name, pass) }), there = await call('sync', { changes: [] }, a.token);
  const codes = new Set(there.codes.map(c => c.code)), byName = new Map(there.decks.map(d => [d.name, d])), names = new Set([...byName.keys(), ...store.get('decks', []).map(d => d.name)]), add = [];
  for (const c of store.get('codes', [])) if (!codes.has(c.code)) add.push({ kind: 'code', key: c.code, value: { ...c, name: c.name.slice(0, 200) } });
  for (const d of store.get('decks', [])) {
    const o = byName.get(d.name); if (o && o.y === d.y) continue;
    let n = d.name.slice(0, 190); if (o || n !== d.name) { const base = n; for (let i = 2; names.has(n); i++) n = `${base} (${i})`; names.add(n); }
    add.push({ kind: 'deck', key: n, value: { ...d, name: n } });
  }
  store.set('pending', add.reverse().map(p => ({ id: crypto.randomUUID(), ...p }))); store.set('acct', a);
  await sync(); return a;
}
/** Vergisst Account und Decks auf diesem Gerät. Im Account bleiben sie. */
export async function leave() {
  const a = me(); store.set('acct', null); store.set('pending', []); store.set('decks', []); store.set('codes', []); problem = ''; changed();
  if (a) await call('logout', {}, a.token).catch(() => {});
}
/** Löscht den Account auf dem Server. Die Decks bleiben in diesem Browser. */
export async function erase() { await call('delete', {}, me().token); store.set('acct', null); store.set('pending', []); problem = ''; changed(); }
