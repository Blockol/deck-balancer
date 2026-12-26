// Accounts: Benutzername und Passwort, dazu gespeicherte Decks und Regelcodes.
// Das Passwort kommt nie hier an. Der Browser schickt nur einen daraus berechneten Schlüssel, und auch der wird nur als Hash gespeichert.
const MAX_ITEMS = 500, MAX_BODY = 1_000_000;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
class Fail extends Error { constructor(status, text) { super(text); this.status = status; } }

/** Zählt Versuche in einem Zeitfenster und bricht ab, sobald es zu viele sind. */
async function limit(db, key, max, secs) {
  const now = Date.now(), r = await db.prepare(`INSERT INTO tries (key, n, until) VALUES (?1, 1, ?2)
    ON CONFLICT (key) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING n, until`).bind(key, now + secs * 1000, now).first();
  if (r.n > max) throw new Fail(429, `Zu viele Versuche. Bitte warte ${Math.max(1, Math.ceil((r.until - now) / 60000))} Minuten.`);
}
function credentials(b) {
  const name = typeof b.name === 'string' ? b.name.normalize('NFC').trim() : '';
  if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(name) || !/^[0-9a-f]{64}$/.test(b.secret || '')) throw new Fail(400, 'Benutzername oder Passwort ist ungültig.');
  return { name, key: name.toLowerCase(), secret: b.secret };
}
async function session(db, user) {
  const token = random(32);
  await db.prepare('INSERT INTO sessions (token, user, created) VALUES (?, ?, ?)').bind(await sha(token), user, Date.now()).run();
  return token;
}
const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
function change(c) {
  const v = c && c.value, ok = c && (c.kind === 'deck' || c.kind === 'code') && text(c.key, 200) && (v === null ||
    (c.kind === 'deck' ? v && v.name === c.key && text(v.y, 4000) && v.y.startsWith('ydke://') && text(v.code, 40) : v && v.code === c.key && text(v.name, 200)));
  if (!ok) throw new Fail(400, 'Ein Eintrag konnte nicht gespeichert werden.');
  return { kind: c.kind, key: c.key, body: v && JSON.stringify(c.kind === 'deck' ? { name: v.name, y: v.y, code: v.code } : { code: v.code, name: v.name }) };
}

const routes = {
  async register(db, b, ip) {
    const c = credentials(b);
    await limit(db, 'neu:' + ip, 10, 3600);
    const salt = random(16), r = await db.prepare('INSERT INTO users (key, name, salt, hash, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT (key) DO NOTHING RETURNING id').bind(c.key, c.name, salt, await sha(salt + c.secret), Date.now()).first();
    if (!r) throw new Fail(409, 'Diesen Benutzernamen gibt es schon.');
    return { name: c.name, token: await session(db, r.id) };
  },
  async login(db, b, ip) {
    const c = credentials(b), mine = `login:${ip}:${c.key}`;
    await limit(db, 'ip:' + ip, 60, 900); await limit(db, mine, 10, 900); await limit(db, 'name:' + c.key, 100, 3600);
    const u = await db.prepare('SELECT id, name, salt, hash FROM users WHERE key = ?').bind(c.key).first();
    if (!u || await sha(u.salt + c.secret) !== u.hash) throw new Fail(401, 'Benutzername oder Passwort stimmt nicht.');
    await db.prepare('DELETE FROM tries WHERE key = ? OR until < ?').bind(mine, Date.now()).run();
    return { name: u.name, token: await session(db, u.id) };
  },
  async sync(db, b, ip, s) {
    if (!Array.isArray(b.changes) || b.changes.length > 2 * MAX_ITEMS) throw new Fail(400, 'Ungültige Anfrage.');
    const last = new Map(); for (const x of b.changes) { const c = change(x), k = c.kind + ':' + c.key; last.delete(k); last.set(k, c); }
    const now = Date.now() * 1000, all = [...last.values()].map((c, i) => ({ ...c, t: now + i }));
    const put = all.filter(c => c.body), del = all.filter(c => !c.body), steps = [];
    if (put.length) {
      const { n } = await db.prepare(`SELECT (SELECT count(*) FROM items WHERE user = ?1) + (SELECT count(*) FROM json_each(?2) j WHERE NOT EXISTS
        (SELECT 1 FROM items WHERE user = ?1 AND kind = j.value ->> 'kind' AND key = j.value ->> 'key')) AS n`).bind(s.user, JSON.stringify(put)).first();
      if (n - del.length > MAX_ITEMS) throw new Fail(413, `Mehr als ${MAX_ITEMS} Decks und Codes passen nicht in einen Account.`);
    }
    if (del.length) steps.push(db.prepare(`DELETE FROM items WHERE user = ?1 AND (kind, key) IN (SELECT value ->> 'kind', value ->> 'key' FROM json_each(?2))`).bind(s.user, JSON.stringify(del)));
    if (put.length) steps.push(db.prepare(`INSERT INTO items (user, kind, key, body, t) SELECT ?1, value ->> 'kind', value ->> 'key', value ->> 'body', value ->> 't' FROM json_each(?2) WHERE true
      ON CONFLICT (user, kind, key) DO UPDATE SET body = excluded.body, t = excluded.t`).bind(s.user, JSON.stringify(put)));
    steps.push(db.prepare('SELECT kind, body FROM items WHERE user = ? ORDER BY t DESC').bind(s.user));
    const rows = (await db.batch(steps)).at(-1).results, of = k => rows.filter(r => r.kind === k).map(r => JSON.parse(r.body));
    return { decks: of('deck'), codes: of('code') };
  },
  async logout(db, b, ip, s) { await db.prepare('DELETE FROM sessions WHERE token = ?').bind(s.token).run(); return {}; },
  async delete(db, b, ip, s) {
    await db.batch(['DELETE FROM items WHERE user = ?', 'DELETE FROM sessions WHERE user = ?', 'DELETE FROM users WHERE id = ?'].map(q => db.prepare(q).bind(s.user)));
    return {};
  },
};

export async function account(req, env, path) {
  try {
    const run = Object.hasOwn(routes, path) && routes[path]; if (!run) throw new Fail(404, 'Unbekannte Anfrage.');
    const raw = await req.text(); if (raw.length > MAX_BODY) throw new Fail(413, 'Zu viele Daten auf einmal.');
    let b; try { b = JSON.parse(raw || '{}'); } catch { b = null; } if (!b || typeof b !== 'object') throw new Fail(400, 'Ungültige Anfrage.');
    const addr = req.headers.get('CF-Connecting-IP') || '', ip = (await sha(addr.includes(':') ? addr.split(':').slice(0, 4).join(':') : addr)).slice(0, 24);
    let s = null;
    if (path !== 'register' && path !== 'login') {
      const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
      s = t && await env.DB.prepare('SELECT token, user FROM sessions WHERE token = ?').bind(await sha(t)).first();
      if (!s) throw new Fail(401, 'Du bist nicht mehr angemeldet.');
    }
    return { status: 200, body: await run(env.DB, b, ip, s) };
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    return e instanceof Fail ? { status: e.status, body: { error: e.message } } : { status: 500, body: { error: 'Der Server hat gerade ein Problem. Versuche es gleich noch einmal.' } };
  }
}
