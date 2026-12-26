// Kern ohne Oberfläche: Regelcode, Bewertung, Deckbau, Import und Export. Läuft im Browser und in Node.
export const DB = {};
const X = ['fusion', 'synchro', 'xyz', 'link'];
export const MECH = ['Fusion', 'Ritual', 'Synchro', 'Xyz', 'Pendel', 'Link'];
const MKEY = ['fusion', 'ritual', 'synchro', 'xyz', 'pendulum', 'link'];
export const ERAS = [[9999, 'Alle Karten'], [2004, 'bis 2004 (Duel Monsters)'], [2008, 'bis 2008 (GX)'], [2011, 'bis 2011 (5D’s)'],
  [2014, 'bis 2014 (ZEXAL)'], [2017, 'bis 2017 (ARC-V)'], [2020, 'bis 2020 (VRAINS)'], [2023, 'bis 2023']];
export const BANS = ['Keine Bannliste', 'TCG-Bannliste', 'OCG-Bannliste', 'Goat-Bannliste (2005)'];
export const TOL = [{ n: 'Streng', cx: .35, pw: 6 }, { n: 'Normal', cx: .6, pw: 10 }, { n: 'Locker', cx: 1, pw: 18 }];

export function init(c, d) {
  const F = {};
  c.flags.forEach((f, k) => { F[f] = 1 << k; });
  DB.F = F; DB.date = c.date; DB.arch = c.arch; DB.archde = c.archde || []; DB.races = c.races; DB.attr = c.attr; DB.cxCuts = c.cxCuts; DB.pwCuts = c.pwCuts;
  DB.cards = c.cards.map((a, i) => {
    const frame = c.frames[a[3]];
    return { i, id: a[0], en: a[1], de: a[2] || a[1], frame, race: c.races[a[4]], attr: c.attr[a[5]], lv: a[6], atk: a[7], def: a[8],
      arch: a[9], year: a[10], gp: a[11], cx: a[12], pw: a[13], fl: a[14], ban: [3, a[15] & 3, a[15] >> 2 & 3, a[15] >> 4 & 3],
      real: a[15] >> 6 & 1, extra: X.some(x => frame.includes(x)),
      kind: frame === 'spell' ? 1 : frame === 'trap' ? 2 : 0, rel: c.rel[i], rela: c.rela[i],
      mech: MKEY.reduce((m, k, j) => m | (frame.includes(k) || (k === 'ritual' && frame === 'spell' && c.races[a[4]] === 'Ritual') ? 1 << j : 0), 0) };
  });
  for (const c0 of DB.cards) { c0.needR = (c.txr[c0.i] || []).map(j => c.races[j]); c0.needA = (c.txa[c0.i] || []).map(j => c.attr[j]); }
  DB.aid = c.aid; DB.special = new Set(c.special);
  DB.byId = new Map(DB.cards.map(x => [x.id, x.i]));
  for (let j = 0; j < (c.alts || []).length; j += 2) DB.byId.set(c.alts[j], c.alts[j + 1]); // alternative Kartenbilder
  DB.formats = d.formats;
  DB.decks = d.decks.map((a, k) => {
    const un = q => { const m = new Map(); for (let j = 0; j < q.length; j += 2) m.set(q[j], q[j + 1]); return m; };
    const o = { k, num: a[0], name: a[1], user: a[2], fmt: a[3], views: a[4], main: un(a[5]), extra: un(a[6]), url: a[7] };
    Object.assign(o, rate(o));
    o.pile = o.pw > 25 && o.main.size > size(o.main) * .78; // Sammelsurium aus Einzelkarten, taugt nicht als Vorbild
    return o;
  });
  const df = new Float32Array(DB.cards.length);
  DB.decks.forEach(k => { for (const i of all(k)) df[i]++; });
  DB.df = df;
  DB.idf = df.map(n => Math.log(1 + DB.decks.length / (n + 1)));
  DB.decks.forEach(k => { let s = 0; for (const i of all(k)) s += DB.idf[i] ** 2; k.norm = Math.sqrt(s) || 1; });
}
export function* all(d) { yield* d.main.keys(); yield* d.extra.keys(); }
export const size = m => { let s = 0; for (const n of m.values()) s += n; return s; };

// ---------------------------------------------------------------- Bewertung (gleiche Formel wie tools/build_data.py)
function onScale(cuts, v, lo, hi) {
  const n = cuts.length - 1; let j = 0;
  while (j < n - 1 && v >= cuts[j + 1]) j++;
  const f = (v - cuts[j]) / ((cuts[j + 1] - cuts[j]) || 1);
  return lo + (hi - lo) * Math.min(Math.max(j + f, 0), n) / n;
}
function offScale(cuts, v, lo, hi) {
  const n = cuts.length - 1, p = (v - lo) / (hi - lo) * n, j = Math.min(Math.max(Math.floor(p), 0), n - 1);
  return cuts[j] + (cuts[j + 1] - cuts[j]) * (p - j);
}
function rawOf(key, d) {
  let a = 0, n = 0, b = 0, x = 0;
  for (const [i, k] of d.main) { a += DB.cards[i][key] * k; n += k; }
  for (const [i, k] of d.extra) { b += DB.cards[i][key] * k; x += k; }
  return ((n ? a / n : 0) * 40 + (x ? b / x : 0) * 12 * x / 15) / 52;
}
export const rate = d => ({ cx: onScale(DB.cxCuts, rawOf('cx', d), 1, 5), pw: onScale(DB.pwCuts, rawOf('pw', d), 0, 100) });

// ---------------------------------------------------------------- Regeln und Regelcode
export const DEFAULT = { cx: 3, pw: 5, tol: 1, ban: 1, era: 0, mech: 63, noHand: 0, noNeg: 0, noFlood: 0 };
const A32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const FIELDS = [['cx2', 4], ['pw', 4], ['tol', 2], ['ban', 2], ['era', 3], ['mech', 6], ['noHand', 1], ['noNeg', 1], ['noFlood', 1]];
const VERSION = 1;
const check = n => Number((BigInt(n) * 2654435761n >> 7n) % 127n);
export function encodeRules(r) {
  let n = VERSION;
  const q = { ...r, cx2: Math.round(r.cx * 2) };
  for (const [k, b] of FIELDS) n = n * 2 ** b + q[k];
  n = n * 128 + check(n);
  let s = '';
  for (let j = 0; j < 7; j++) { s = A32[n % 32] + s; n = Math.floor(n / 32); }
  return `DUELL-${s.slice(0, 3)}-${s.slice(3)}`;
}
export function decodeRules(text) {
  const s = String(text).toUpperCase().replace(/^\s*DUELL/, '').replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 7) return null;
  let n = 0;
  for (const ch of s) { const v = A32.indexOf(ch); if (v < 0) return null; n = n * 32 + v; }
  const c = n % 128; n = Math.floor(n / 128);
  if (check(n) !== c) return null;
  const r = {};
  for (const [k, b] of [...FIELDS].reverse()) { r[k] = n % 2 ** b; n = Math.floor(n / 2 ** b); }
  r.cx = r.cx2 / 2; delete r.cx2;
  return n === VERSION && r.cx >= 1 && r.cx <= 5 && r.pw >= 1 && r.pw <= 10 && r.tol < 3 ? r : null;
}
export const target = r => ({ cx: r.cx, pw: r.pw * 10 - 5, dcx: TOL[r.tol].cx, dpw: TOL[r.tol].pw });

export function cardProblem(c, r) {
  if (c.year > ERAS[r.era][0]) return `erst ${c.year} erschienen`;
  const m = c.mech & ~r.mech;
  if (m) return MECH.filter((_, j) => m >> j & 1).join('/') + ' ausgeschaltet';
  if (c.ban[r.ban] === 0) return 'verboten';
  if (r.noHand && c.fl & DB.F.handtrap) return 'Handtrap';
  if (r.noNeg && c.fl & DB.F.negate) return 'annulliert Effekte';
  if (r.noFlood && c.fl & DB.F.flood) return 'Dauersperre';
  return '';
}
export function deckProblems(d, r) {
  const out = [];
  for (const m of [d.main, d.extra]) for (const [i, n] of m) {
    const c = DB.cards[i], p = cardProblem(c, r);
    if (p) out.push({ i, why: p }); else if (n > c.ban[r.ban]) out.push({ i, why: `nur ${c.ban[r.ban]}× erlaubt` });
  }
  return out;
}
export function inBand(v, r) {
  const t = target(r);
  return Math.abs(v.cx - t.cx) <= t.dcx + 1e-9 && Math.abs(v.pw - t.pw) <= t.dpw + 1e-9;
}
export const distance = (v, t) => Math.hypot((v.cx - t.cx) / .6, (v.pw - t.pw) / 10);
export const fits = (d, r) => inBand(d, r) && !deckProblems(d, r).length;

export function compare(a, b) {
  const p = Math.abs(a.pw - b.pw), c = Math.abs(a.cx - b.cx);
  const level = p <= 10 ? 0 : p <= 20 ? 1 : p <= 35 ? 2 : 3;
  return { p, c, level, text: ['Ausgeglichen', 'Leichter Vorteil', 'Deutlicher Vorteil', 'Unfair'][level] };
}

// ---------------------------------------------------------------- Assistent: Stichwörter verstehen
const TAGS = [
  [/aggr|angriff|beatdown|schnell|draufhau|offensiv|otk/, 'Aggressiv', { atkup: 1, sp_self: .5 }, [2, 0, -3]],
  [/kontroll|control|langsam|taktisch|fallen\b|konter/, 'Kontrolle', { negate: .7, removal: .8 }, [-4, 0, 5]],
  [/combo|kombo|kette|viele beschw/, 'Combo', { sp_deck: 1, search: .8 }, [2, 2, -4]],
  [/burn|brenn|direktschaden|lebenspunkte abzieh|effektschaden/, 'Burn', { burn: 2 }, [-3, 0, 4]],
  [/stall|defensiv|verteidig|mauer|aussitz/, 'Defensiv', { defend: 1.5 }, [0, 0, 3]],
  [/friedhof|graveyard|\bgy\b|wiederbeleb/, 'Friedhof', { gy: .6, dump: 1 }, [0, 0, 0]],
  [/zerstör|vernicht|removal|abräum/, 'Zerstörung', { removal: 1, wipe: 1 }, [0, 1, 1]],
  [/zieh|draw/, 'Karten ziehen', { draw: 1.2 }, [0, 2, 0]],
];
const RACE = { drache: 'Dragon', dragon: 'Dragon', krieger: 'Warrior', warrior: 'Warrior', hexer: 'Spellcaster', magier: 'Spellcaster', spellcaster: 'Spellcaster', zombie: 'Zombie', untot: 'Zombie', unterweltler: 'Fiend', dämon: 'Fiend', fiend: 'Fiend', fee: 'Fairy', engel: 'Fairy', fairy: 'Fairy', maschine: 'Machine', machine: 'Machine', roboter: 'Machine', insekt: 'Insect', insect: 'Insect', dinosaur: 'Dinosaur', dino: 'Dinosaur', pflanze: 'Plant', plant: 'Plant', fels: 'Rock', aqua: 'Aqua', fisch: 'Fish', seeschlange: 'Sea Serpent', reptil: 'Reptile', donner: 'Thunder', pyro: 'Pyro', ungeheuer: 'Beast', 'geflügelt': 'Winged Beast', vogel: 'Winged Beast', 'vögel': 'Winged Beast', psi: 'Psychic', cyber: 'Machine', cyberse: 'Cyberse', wyrm: 'Wyrm' };
const ATT = { finsternis: 'DARK', dunkel: 'DARK', licht: 'LIGHT', erde: 'EARTH', wasser: 'WATER', feuer: 'FIRE', wind: 'WIND' };
const ALIAS = { 'blauäugig': 'Blue-Eyes', 'weißer drache': 'Blue-Eyes', 'rotäugig': 'Red-Eyes', 'schwarzer magier': 'Dark Magician', 'dunkler magier': 'Dark Magician', 'elementarheld': 'Elemental HERO', 'cyber drache': 'Cyber Dragon', 'antikes antriebs': 'Ancient Gear', 'schwarzflügel': 'Blackwing', 'edelsteinungeheuer': 'Crystal Beast', 'kristallungeheuer': 'Crystal Beast', 'gladiatorungeheuer': 'Gladiator Beast', 'harpyie': 'Harpie', 'sechs samurai': 'Six Samurai', 'augen-restriktion': 'Eyes Restrict', 'exodia': 'Exodia', 'toon': 'Toon', 'held': 'HERO' };
// Zauber- und Fallenarten als Schwerpunkt: [Schlüssel, Erkennung, Anzeige, Kartenart, Untertyp, gewünschte Zahl]
export const KINDS = [
  ['equip', /ausrüst[a-zäöüß]*|equip[a-z]*/, 'Ausrüstungszauber', 1, 'Equip', 9],
  ['field', /(?:spiel)?feldzauber[a-z]*|field[\s-]?spells?/, 'Spielfeldzauber', 1, 'Field', 4],
  ['cspell', /permanente[a-z]*\s+zauber[a-z]*|continuous spells?/, 'Permanente Zauber', 1, 'Continuous', 7],
  ['ctrap', /permanente[a-z]*\s+fallen?[a-z]*|continuous traps?/, 'Permanente Fallen', 2, 'Continuous', 7],
  ['quick', /schnell(?:spiel)?[\s-]?zauber[a-z]*|quick[\s-]?play(?: spells?)?/, 'Schnellzauber', 1, 'Quick-Play', 8],
  ['counter', /konterfallen?|counter[\s-]?traps?/, 'Konterfallen', 2, 'Counter', 7],
];
export const isKind = (c, k) => c.kind === k[3] && c.race === k[4];
export function parseStyle(text) {
  const s = { flags: {}, quota: [0, 0, 0], races: new Set(), attrs: new Set(), archs: new Set(), mech: 0, words: [], level: '', kinds: [], seen: '' };
  let t0 = ' ' + String(text || '').toLowerCase() + ' ';
  for (const k of KINDS) if (k[1].test(t0)) { s.kinds.push(k); t0 = t0.replace(k[1], ' '); }
  const t = t0;
  for (const k of s.kinds) s.words.push(k[2]);
  for (const [re, n, f, q] of TAGS) if (re.test(t)) {
    s.words.push(n);
    for (const k in f) s.flags[k] = (s.flags[k] || 0) + f[k];
    q.forEach((v, j) => { s.quota[j] += v; });
  }
  const archs = DB.arch.map((a, i) => [a.toLowerCase(), i]).filter(([a]) => a.length > 3 && !/^(fusion|ritual|synchro|xyz|link|pendulum)$/.test(a));
  const esc = a => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let rest = t;
  const add = n => { const i = DB.arch.indexOf(n); if (i > 0 && !s.archs.has(i)) { s.archs.add(i); s.words.push(n); } };
  for (const k in ALIAS) if (t.includes(k)) { add(ALIAS[k]); rest = rest.replace(k, ' '); }
  for (const [a, i] of archs.sort((x, y) => y[0].length - x[0].length)) if (rest.includes(a) && new RegExp(`(^|[^a-zäöü])${esc(a)}s?([^a-zäöü]|$)`).test(rest) && !RACE[a]) {
    add(DB.arch[i]); rest = rest.replace(a, ' ');
  }
  DB.stems ||= DB.archde.map((a, i) => [a, i]).filter(([a]) => a && !RACE[a]).sort((x, y) => y[0].length - x[0].length); // deutsche Themennamen
  for (const [a, i] of DB.stems) if (rest.includes(a)) { const m = rest.match(new RegExp(`(^|[^a-zäöüß])(${esc(a)}[a-zäöüß]*)`)); if (m) { add(DB.arch[i]); s.seen += ' ' + m[2]; rest = rest.replace(m[2], ' '); } }
  for (const k in RACE) if (new RegExp(`(^|[^a-zäöü])${k}`).test(rest) && !s.races.has(RACE[k])) { s.races.add(RACE[k]); s.words.push(k[0].toUpperCase() + k.slice(1)); }
  for (const k in ATT) if (rest.includes(k)) { s.attrs.add(ATT[k]); s.words.push(k[0].toUpperCase() + k.slice(1)); }
  [/fusion/, /ritual/, /synchro/, /xyz/, /pend[eu]l/, /\blink/].forEach((re, j) => { if (re.test(t)) { s.mech |= 1 << j; s.words.push(MECH[j]); } });
  if (/einfach|simpel|simple|leicht|anfänger|komplex|komplizier|schwach|stark/.test(t)) s.level = 'x';
  s.any = s.words.length > 0;
  return s;
}
function styleScore(c, s) {
  let v = 0;
  for (const k in s.flags) if (c.fl & DB.F[k]) v += s.flags[k] * .5;
  if (!c.kind) { if (s.races.has(c.race)) v += 1.6; if (s.attrs.has(c.attr)) v += 1; }
  if (s.kinds.some(k => isKind(c, k))) v += 2;
  if (s.archs.has(c.arch)) v += 4;
  if (c.rela.some(a => s.archs.has(a))) v += 1.5;
  if (c.mech & s.mech) v += 1.5;
  return v;
}

// ---------------------------------------------------------------- Deckbau
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** Füllt ein Deck auf. seed = {main, extra} mit festen Karten, style = parseStyle(...), variant = Zahl für andere Ergebnisse. */
export function build(seed, r, style, variant = 1, opt = {}) {
  let best = null, t0 = Date.now();
  for (let pick = 0; pick < 4; pick++) {                                // passt das Ergebnis nicht zum Regelcode, das nächste Vorbild probieren
    const d = buildOnce(seed, r, style, variant, { ...opt, pick }), t = target(r), e = distance(d, t);
    if (!best || inBand(d, r) || e < best.e) best = { d, e };
    if (inBand(d, r) || !d.baseDeck || (opt.plan && opt.plan.only)) break;
  }
  // Thema liegt außerhalb des Regelcodes: stärker ausgleichen, aber ein Kern aus Themenkarten bleibt
  if (style.archs.size && !opt.start && !(opt.plan && opt.plan.only)) for (const core of [16, 12, 9]) for (const pick of [0, 1]) {
    if (inBand(best.d, r) || Date.now() - t0 > 3000) break;
    const d = buildOnce(seed, r, style, variant, { ...opt, pick, core }), e = distance(d, target(r));
    if (inBand(d, r) || e < best.e) best = { d, e };
    if (!d.baseDeck) break;
  }
  return best.d;
}
function buildOnce(seed, r, style, variant, opt) {
  // opt: start = Deck, das umgebaut wird; avoid = Karten, die nicht hinein sollen; quota, cx, pw = Wünsche
  const C = DB.cards, F = DB.F, T = target(r), rand = rng(variant * 7919 + 13);
  const main = new Map(seed.main), extra = new Map(seed.extra), fixed = new Set(all(seed));
  const avoid = opt.avoid || new Set(), wish = opt.quota || [0, 0, 0], start = opt.start;
  // „stärker“ oder „einfacher“ zielt auf den Rand des vereinbarten Bereichs, nie darüber hinaus
  if (opt.cx) { T.cx = Math.min(5, Math.max(1, T.cx + opt.cx * T.dcx * .6)); T.dcx *= .5; }
  if (opt.pw) { T.pw = Math.min(100, Math.max(0, T.pw + opt.pw * T.dpw * .6)); T.dpw *= .5; }
  let plan = opt.plan; const named = new Map(plan ? plan.groups.flatMap(g => g[2]).map(([n]) => [n, 1]) : []);
  // Ein Siegplan mit only = true besteht nur aus Karten, die ihm nachweislich helfen
  const ok = C.map(c => c.real && !cardProblem(c, r) && !avoid.has(c.i) && !(opt.noKinds || []).some(k => isKind(c, k)) && !(plan && (plan.skip.has(c.i) || (plan.only && !named.has(c.en)))));
  const lead = opt.lead || new Map();                                    // Vorschläge der KI-Hilfe
  const sScore = C.map(c => (style.any ? styleScore(c, style) : 0) + (lead.has(c.i) ? 3 : 0));
  const noise = C.map(() => rand());
  const wantPw = offScale(DB.pwCuts, T.pw, 0, 100), wantCx = offScale(DB.cxCuts, T.cx, 1, 5);

  // Ausgangspunkt: gewählte Karten, sonst ein echtes Deck, das zu Stil und Regeln passt
  const anchor = new Map();
  for (const i of fixed) anchor.set(i, 3);
  let baseDeck = null;
  const inTheme = c => style.archs.has(c.arch) || c.rela.some(a => style.archs.has(a)); let alone = false; // alone: Thema ohne brauchbares Vorbild
  if (start) { for (const i of all(start)) if (ok[i] && !anchor.has(i)) anchor.set(i, .8); } else if (!fixed.size || style.races.size || style.archs.size) {
    const ranked = DB.decks.map(d => {
      let st = 0, bad = 0, n = 0;
      for (const m of [d.main, d.extra]) for (const [i, k] of m) { st += sScore[i] * k; n += k; if (!ok[i]) bad += k; }
      let mon = 0, mine = 0; if (style.races.size) for (const [i, k] of d.main) if (!C[i].kind) { mon += k; if (style.races.has(C[i].race)) mine += k; }
      const off = style.races.size && mine < mon * .5 ? 5 : 0;          // ein Dino-Deck muss überwiegend Dinos haben
      let tm = 0, other = 0; if (style.archs.size) for (const [i, k] of d.main) if (style.archs.has(C[i].arch)) tm += k; else if (C[i].arch && !inTheme(C[i])) other += k;
      return { d, tm: !style.archs.size || (tm >= 8 && tm >= other), v: st / n * 2.2 - off - distance(d, T) * .8 - bad / n * 5 - (d.pile ? 6 : 0) + rand() * .7 };
    }).filter(x => x.tm).sort((a, b) => b.v - a.v);
    // Nur Vorbilder in erreichbarer Nähe: ein Pinguin-Deck vom Schulhof hilft nicht bei Stärke 6
    if (style.archs.size && !ranked.some(x => distance(x.d, T) < 6)) { alone = true; ranked.length = 0; for (const c of C) if (ok[c.i] && style.archs.has(c.arch)) anchor.set(c.i, .8); }
    baseDeck = ranked[opt.pick] && ranked[opt.pick].d;
    if (baseDeck) for (const i of all(baseDeck)) if (ok[i]) anchor.set(i, .8);
  }
  const archs = new Map();
  // Eine gewünschte Karte steht nur dann für ihr ganzes Thema, wenn echte Decks oder die Kartentexte das hergeben
  const themed = i => {
    const a = C[i].arch, l = DB.decks.filter(d => d.main.has(i) || d.extra.has(i));
    if (!l.length) return C[i].rela.includes(a) || C.some(c => c.arch === a && c.rel.includes(i)) ? 1 : 0;
    return l.filter(d => { let n = 0; for (const j of all(d)) if (j !== i && C[j].arch === a) n++; return n >= 3; }).length / l.length;
  };
  for (const [i, w] of anchor) { const c = C[i], v = c.arch ? w * (fixed.has(i) ? themed(i) : 1) : 0; if (v) archs.set(c.arch, (archs.get(c.arch) || 0) + v); }
  for (const a of style.archs) archs.set(a, (archs.get(a) || 0) + 6);
  let aSum = 0; for (const v of archs.values()) aSum += v;
  const linked = new Set(), races = new Map();
  for (const i of fixed) { C[i].rel.forEach(j => linked.add(j)); if (!C[i].kind) races.set(C[i].race, (races.get(C[i].race) || 0) + 1); }

  // Wer spielt hier mit? Daran misst sich, ob eine Karte laut Text überhaupt zu den Monstern passt
  const team = [...anchor.keys()].map(i => C[i]).filter(c => !c.kind && (!style.races.size || style.races.has(c.race) || fixed.has(c.i)));
  const share = f => team.length ? team.filter(f).length / team.length : 0;
  const suits = c => (!c.needR.length || c.needR.some(x => style.races.has(x)) || share(m => c.needR.includes(m.race)) >= .6)
    && (!c.needA.length || c.needA.some(x => style.attrs.has(x)) || share(m => c.needA.includes(m.attr)) >= .7);
  const top = Math.max(0, ...archs.values()), major = a => (archs.get(a) || 0) >= top * .3 && archs.has(a);
  const own = c => (c.arch && major(c.arch)) || c.rel.some(j => anchor.has(j));
  // Ausrüstungen für bestimmte Karten nur, wenn deren Träger wirklich im Main Deck sind; ein ähnlicher Name genügt nicht
  const carriers = [...new Set([...anchor.keys(), ...lead.keys()])].map(i => C[i]).filter(c => !c.kind && !c.extra);
  const wearable = c => c.race !== 'Equip' || fixed.has(c.i) || (DB.special.has(c.i)
    ? carriers.some(m => c.rel.includes(m.i)) || c.rela.some(a => carriers.filter(m => m.arch === a).length >= 3)
    : suits(c) && (!c.arch || own(c) || lead.has(c.i)));
  if (style.kinds.length) {                                            // Schwerpunkt: Vorbilder für diese Kartenart, Lücken füllen die Kartentexte
    const groups = [];
    for (const k of style.kinds) {
      const seen = new Map(), models = DB.decks.filter(d => !d.pile && [...d.main].reduce((s, [i, n]) => s + (isKind(C[i], k) ? n : 0), 0) >= Math.min(4, k[5] / 2));
      for (const d of models) for (const [i, n] of d.main) { const o = seen.get(i) || [0, 0]; o[0]++; o[1] += n; seen.set(i, o); }
      const rank = (l, want) => l.map(c => {
        const o = seen.get(c.i) || [0, 0], mine = c.needR.some(x => style.races.has(x)) ? 1.5 : 0, near = own(c) ? 2 : 0;
        return [c, Math.sqrt(o[0]) + mine + near + (lead.has(c.i) ? 4 : 0) - Math.abs(c.pw - wantPw) * .35 - Math.abs(c.cx - wantCx) * .2, o[0] ? Math.max(1, Math.round(o[1] / o[0])) : 2];
      }).sort((a, b) => b[1] - a[1]).slice(0, want + 3).map(([c, , n]) => [c.en, n]);
      const allowed = c => ok[c.i] && !c.extra && suits(c) && (!c.arch || own(c)) && (own(c) || (!c.rel.length && (!c.rela.length || c.rela.some(major))));
      const mainL = rank(C.filter(c => isKind(c, k) && wearable(c) && allowed(c)), k[5]), names = new Set(mainL.map(x => x[0]));
      const help = rank(DB.aid[k[0]].map(i => C[i]).filter(c => !names.has(c.en) && !isKind(c, k) && allowed(c) && (c.kind || !style.races.size || style.races.has(c.race))), 4);
      groups.push([k[2], Math.ceil(k[5] / style.kinds.length), mainL], [k[2] + ' finden und nutzen', 4, help]);
    }
    plan = { only: false, skip: new Set(), ...plan, groups: plan ? plan.only ? plan.groups : [...groups, ...plan.groups] : groups };
  }

  // Kein echtes Deck als Vorbild: dann kommt das Thema direkt aus den Kartentexten
  if (alone && !(plan && plan.only) && [...lead].reduce((s, [i, n]) => s + (inTheme(C[i]) ? n : 0), 0) < 8) {
    const l = C.filter(c => ok[c.i] && inTheme(c) && c.frame !== 'normal' && (c.race !== 'Equip' || wearable(c))).map(c => [c, noise[c.i] * (variant > 1 ? 1.5 : .3) + Math.min(DB.df[c.i], 6) * .15 + (style.archs.has(c.arch) ? 1 : 0) - Math.abs(c.pw - wantPw) * .2 - Math.abs(c.cx - wantCx) * .15]).sort((a, b) => b[1] - a[1]);
    const name = [...style.archs].map(a => DB.arch[a]).join(' und '), many = c => !c.kind && c.lv >= 5 ? 1 : c.kind ? 2 : 3;
    const g = [[name, 21, l.filter(([c]) => !c.extra).slice(0, 14).map(([c]) => [c.en, many(c)])], [name + ' im Extra Deck', 5, l.filter(([c]) => c.extra).slice(0, 5).map(([c]) => [c.en, 1])]].filter(x => x[2].length);
    plan = { only: false, skip: new Set(), ...plan, groups: [...(plan ? plan.groups : []), ...g] };
    for (const x of g) for (const [n] of x[2]) named.set(n, 1);
  }

  // Nachbarschaft: echte Decks, die dem aktuellen Stand ähneln
  function neighbours() {
    const w = new Map(anchor);
    for (const m of [main, extra]) for (const i of m.keys()) if (!w.has(i)) w.set(i, .5);
    let nq = 0; for (const [i, v] of w) nq += (v * DB.idf[i]) ** 2;
    nq = Math.sqrt(nq) || 1;
    const l = [];
    for (const d of DB.decks) {
      let s = 0;
      for (const i of all(d)) { const v = w.get(i); if (v) s += v * DB.idf[i] ** 2; }
      if (s) l.push([d, (s / nq / d.norm) ** 2 * (.25 + Math.exp(-(distance(d, T) ** 2) / 8)) * (d.pile ? .3 : 1)]);
    }
    l.sort((a, b) => b[1] - a[1]);
    return l.slice(0, 30);
  }
  let near = [], use, copies, quota = [20, 12, 8];
  function refresh() {
    have = new Set([...[...main.keys()].map(i => C[i]), ...team].filter(c => !c.kind).map(c => c.race)); near = neighbours(); use = new Float32Array(C.length); copies = new Float32Array(C.length);
    let W = 0; const q = [0, 0, 0];
    for (const [d, w] of near) {
      W += w;
      for (const m of [d.main, d.extra]) for (const [i, n] of m) { use[i] += w; copies[i] += w * n; if (m === d.main) q[C[i].kind] += w * n; }
    }
    if (W) { for (const [d] of near) for (const i of all(d)) if (copies[i] >= 0 && use[i] > 0) { copies[i] = -copies[i] / use[i]; }
      for (let i = 0; i < C.length; i++) if (use[i]) { copies[i] = Math.abs(copies[i]); use[i] /= W; }
      const s = q[0] + q[1] + q[2]; if (!start) quota = q.map((v, j) => v / s * 40 + style.quota[j] + wish[j]);
      quota[0] = Math.max(12, quota[0]); quota[1] = Math.max(4, quota[1]); quota[2] = Math.max(0, quota[2]); }
  }
  const value = c => {
    const i = c.i;
    let v = use[i] * 6 + sScore[i] * .55 + noise[i] * .5;
    if (linked.has(i)) v += 2.5;
    if (c.needR.some(x => style.races.has(x))) v += .7;                  // der Kartentext nennt den gewünschten Typ
    if (start && (start.main.has(i) || start.extra.has(i))) v += 2;
    if (aSum) { const own = archs.get(c.arch); if (own) v += 2.2 * own / aSum; for (const a of c.rela) if (archs.has(a)) { v += 1.6 * archs.get(a) / aSum; break; } }
    for (const j of c.rel) if (main.has(j) || extra.has(j)) { v += .8; break; }
    if (c.arch && !archs.has(c.arch) && use[i] < .15) v -= 1.2;       // fremde Themen meiden
    if (!c.kind && races.has(c.race)) v += .35;
    v += Math.min(DB.df[i] / DB.decks.length * 4, .8);
    v -= Math.abs(c.pw - wantPw) * .16 + Math.abs(c.cx - wantCx) * .16;
    return v;
  };
  const heavy = c => !c.kind && c.lv >= 5 && !(c.fl & F.sp_self) && !c.frame.includes('ritual');
  const limit = c => Math.min(3, c.ban[r.ban]);
  let have = new Set();                                                  // Typen der Monster, die dieses Deck wirklich spielt
  const usable = c => { if (!wearable(c)) return false;
    if (c.kind && c.needR.length && !lead.has(c.i) && !fixed.has(c.i) && have.size && !c.needR.some(x => have.has(x))) return false;
    if (style.archs.size && !c.kind && c.arch && !archs.has(c.arch) && !lead.has(c.i) && (alone || use[c.i] < .15) && !c.rela.some(a => archs.has(a))) return false; // Monster fremder Themen if (plan && named.has(c.en)) return true;                                                  // ergibt die Karte in diesem Deck Sinn?
    if (c.frame.includes('ritual') || (c.kind === 1 && c.race === 'Ritual')) return use[c.i] > .2 || linked.has(c.i);
    if (c.frame === 'normal' && c.lv <= 4 && c.atk < 1400 && use[c.i] < .2 && !linked.has(c.i)) return false;
    if (c.rel.length && use[c.i] < .1 && !c.rel.some(j => main.has(j) || extra.has(j)) && !archs.has(c.arch)) return false;
    if (style.archs.size && c.kind && c.arch && !archs.has(c.arch) && c.rela.includes(c.arch) && !lead.has(c.i) && (alone || use[c.i] < .35)) return false; // Zauber und Fallen für fremde Themen
    return true;
  };
  function counts() { const q = [0, 0, 0]; let h = 0; for (const [i, n] of main) { q[C[i].kind] += n; if (heavy(C[i])) h += n; } return { q, h }; }

  // Markenkarten eines vorhandenen Decks (auf die viele andere Karten verweisen) bleiben immer drin
  const keep = new Set();
  if (start) {
    const m = new Map(); for (const i of all(start)) for (const j of C[i].rel) if (start.main.has(j)) m.set(j, (m.get(j) || 0) + 1);
    [...m].filter(x => x[1] >= 3 && !C[x[0]].kind).sort((a, b) => b[1] - a[1]).slice(0, 3).forEach(x => keep.add(x[0]));
  }
  let goal = Math.max(40, Math.min(60, Math.max(size(main), opt.size || 0)));
  // Genug Monster, vor allem wenn sie Ausrüstungen tragen sollen. Ein vollständiger Vorschlag der KI darf bewusst weniger haben
  let minMon = style.kinds.some(k => k[0] === 'equip') ? 16 : 12;
  if (lead.size && !style.kinds.length) { let a = 0, b = 0; for (const [i, n] of lead) if (!C[i].extra) { b += n; if (!C[i].kind) a += n; } if (b >= 35) minMon = Math.min(minMon, a); }
  const parts = [], role = new Map();                                    // role: Karte -> Karten mit derselben Aufgabe
  if (plan) for (const [label, want, list, loose] of plan.groups) {      // erst die Karten, die der Wunsch wirklich braucht
    const got = []; let n = 0;
    const order = list.map(([en, k], j) => [C.find(c => c.en === en), k, j + (list.length > 4 ? noise[j + label.length] * (variant > 1 ? 4 : 0) : 0)]).sort((a, b) => a[2] - b[2]);
    for (const [c, k] of order) {
      if (!c) continue;
      const to = c.extra ? extra : main;
      if (to.has(c.i)) { n += to.get(c.i); got.push(c.i); continue; }
      let room = Math.min(want - n, (c.extra ? 15 : goal) - size(to), k, limit(c));
      if (c.kind && !plan.only) { const q = counts().q; room = Math.min(room, goal - minMon - q[1] - q[2]); } // Platz für genug Monster lassen
      if (!ok[c.i] || room <= 0 || !wearable(c)) continue;
      to.set(c.i, room); n += room; got.push(c.i); if (!loose) { keep.add(c.i); role.set(c.i, list.map(([en, m]) => [C.find(x => x.en === en), m]).filter(([x]) => x && ok[x.i])); }
    }
    parts.push([label, got, list]);
  }
  if (start) {
    goal = Math.max(goal, Math.min(60, size(start.main)));
    for (const [from, to] of [[start.main, main], [start.extra, extra]]) for (const [i, n] of from) if (ok[i] && !to.has(i)) to.set(i, Math.min(n, C[i].ban[r.ban]));
    refresh();
    const s0 = [0, 0, 0]; for (const [i, n] of start.main) s0[C[i].kind] += n;
    const plus = wish.map(Boolean), free = [0, 1, 2].filter(j => !plus[j]), net = wish[0] + wish[1] + wish[2];
    const freeSum = free.reduce((a, j) => a + s0[j], 0) || 1, f = goal / (size(start.main) || goal);
    quota = s0.map((v, j) => Math.max(0, v * f + (plus[j] ? wish[j] : -net * v / freeSum)));
    const cut = (m, test) => { let w = null, wv = 1e9; for (const i of m.keys()) if (!fixed.has(i) && !keep.has(i) && test(C[i])) { const v = value(C[i]); if (v < wv) { wv = v; w = i; } } if (w === null) return false; const n = m.get(w); n > 1 ? m.set(w, n - 1) : m.delete(w); return true; };
    if (wish.some(Boolean)) for (let k = 0; k < 3; k++) while (counts().q[k] > quota[k] + .5 && cut(main, c => c.kind === k));
    while (size(main) > goal && cut(main, () => true));
    while (size(extra) > 15 && cut(extra, () => true));
  }
  let guard = 0, wide = false;
  while (size(main) < goal && guard++ < 60) {
    if (guard % 4 === 1) refresh();
    const { q, h } = counts(), left = goal - size(main);
    let best = null, bv = -1e9;
    for (const c of C) {
      if (c.extra || !ok[c.i] || main.has(c.i) || !usable(c)) continue;
      if (heavy(c) && h >= 6) continue;
      if (c.kind && !(plan && plan.only) && left <= minMon - q[0]) continue;
      let v = value(c);
      const over = q[c.kind] + 1 - quota[c.kind];
      if (over > 0) v -= over * (wish.some(Boolean) ? 3 : .8);
      if (v > bv) { bv = v; best = c; }
    }
    if (!best) {
      if (!plan || !plan.only || wide) break;                            // zu wenige Plan-Karten erlaubt: mit allgemeinen Zaubern und Fallen auffüllen
      wide = true; for (const c of C) if (c.kind && c.real && !c.arch && DB.df[c.i] > 20 && !c.rela.length && !cardProblem(c, r) && !avoid.has(c.i)) ok[c.i] = true;
      continue;
    }
    const n = use[best.i] > .08 ? Math.round(copies[best.i]) : heavy(best) ? 1 : best.kind === 2 ? 2 : 3;
    const most = best.kind && !(plan && plan.only) ? left - Math.max(0, minMon - counts().q[0]) : left; // Plätze für fehlende Monster freihalten
    main.set(best.i, Math.max(1, Math.min(n, limit(best), most)));
  }

  // Extra Deck: nur, was das Main Deck auch beschwören kann
  function summonable(c) {
    if (style.archs.size && c.arch && !archs.has(c.arch) && !lead.has(c.i) && DB.df[c.i] < 15 && (alone || use[c.i] < .35)) return false;
    const M = [...main].map(([i, n]) => [C[i], n]).filter(([m]) => !m.kind), cnt = f => M.reduce((s, [m, n]) => s + (f(m) ? n : 0), 0);
    if (/synchro|xyz|link/.test(c.frame) && ((c.needR.length && cnt(m => c.needR.includes(m.race)) < 4) || (c.needA.length && cnt(m => c.needA.includes(m.attr)) < 4))) return false; // Material laut Kartentext
    const lv = new Map(); let tuner = 0, fuse = 0, mon = 0;
    for (const [i, n] of main) { const m = C[i]; if (m.fl & F.tuner) tuner += n; if (m.fl & F.fuse) fuse += n; if (!m.kind) { mon += n; lv.set(m.lv, (lv.get(m.lv) || 0) + n); } }
    if (c.frame.includes('synchro')) return tuner >= 2 && M.some(([t]) => t.fl & F.tuner && M.some(([m, n]) => m !== t && (t.lv + m.lv === c.lv || (n > 1 && t.lv + 2 * m.lv === c.lv))));
    if (c.frame.includes('xyz')) return cnt(m => m.lv === c.lv && (!c.needR.length || c.needR.includes(m.race))) >= 5 || (use[c.i] > .35 && ((lv.get(c.lv) || 0) >= 2 || c.lv >= 10));
    if (c.frame.includes('link')) return c.year <= ERAS[r.era][0] && mon >= 12;
    if (c.frame.includes('fusion') && c.rela.length && !c.rel.some(j => main.has(j)) && !c.rela.some(a => [...main.keys()].some(j => C[j].arch === a))) return false; // Material eines fremden Themas
    if (c.frame.includes('fusion')) return c.rel.some(j => main.has(j)) || c.rela.some(a => { let k = 0; for (const [i, n] of main) if (C[i].arch === a) k += n; return k >= 4; }) || (fuse >= 1 && use[c.i] > .25 && !alone);
    return true;
  }
  refresh();
  if (style.archs.size) for (const c of C) if (c.extra && ok[c.i] && inTheme(c)) sScore[c.i] += .5;
  const pool = C.filter(c => c.extra && ok[c.i] && !extra.has(c.i) && (use[c.i] > .04 || sScore[c.i] > 1.4 || archs.has(c.arch)) && summonable(c)).map(c => [c, value(c)]).sort((a, b) => b[1] - a[1]);
  let avgX = 0, W = 0; for (const [d, w] of near) { avgX += w * size(d.extra); W += w; }
  const wantX = start ? Math.max(size(extra), Math.min(15, size(start.extra))) : Math.min(15, Math.round(style.mech & ~2 ? Math.max(12, avgX / (W || 1)) : avgX / (W || 1)));
  for (const [c] of pool) { const room = wantX - size(extra); if (room <= 0) break; extra.set(c.i, Math.max(1, Math.min(Math.round(copies[c.i]) || 1, limit(c), room))); }

  // Feinabstimmung: Karten tauschen, bis Komplexität und Stärke im Zielbereich liegen
  const errRaw = (x, y) => Math.max(0, Math.abs(onScale(DB.cxCuts, x, 1, 5) - T.cx) / T.dcx - .7) + Math.max(0, Math.abs(onScale(DB.pwCuts, y, 0, 100) - T.pw) / T.dpw - .7);
  const err = d => errRaw(rawOf('cx', d), rawOf('pw', d));
  const cand = C.filter(c => !c.extra && ok[c.i] && usable(c)).map(c => [c, value(c)]).sort((a, b) => b[1] - a[1]).slice(0, 700);
  const deck = { main, extra };
  const gain = start || lead.size ? 40 : opt.core ? 60 : 12;
  const themeN = () => { let n = 0; for (const [i, k] of main) if (inTheme(C[i])) n += k; return n; };
  let swaps = 0;
  while (err(deck) > 0 && swaps < 45) {
    const e0 = err(deck); let best = null, bs = 0;
    const tn = opt.core ? themeN() : 0;
    const { h, q } = counts(), x0 = rawOf('cx', deck), y0 = rawOf('pw', deck), per = 40 / 52 / size(main);
    for (const m of [main, extra]) for (const [i, n] of [...m]) {
      if (fixed.has(i) || (keep.has(i) && !role.has(i))) continue;
      const c = C[i], loss = value(c), same = role.get(i);               // wichtige Karten nur gegen solche mit derselben Aufgabe
      const w = n * (m === extra ? .8 / 52 : per);                        // ein Tausch ändert die Rohwerte linear, das spart die ganze Neuberechnung
      if (m === extra && !same) { const g = (e0 - errRaw(x0 - c.cx * w, y0 - c.pw * w)) * gain - Math.max(0, loss) * .5; if (g > bs) { bs = g; best = [m, i, null, 0]; } }
      const stay = opt.core && m === main && inTheme(c) && tn - n < opt.core; // Kern des Themas bleibt
      const opts = same && !(opt.core && !lead.size) ? same.filter(([o]) => o.extra === c.extra).map(([o]) => [o, value(o)]) : m === extra ? pool : cand;
      for (const [o, v] of opts) {
        if (o.i === i || m.has(o.i) || (stay && !inTheme(o)) || (o.kind !== c.kind && (!same || (!c.kind && !(plan && plan.only) && q[0] - n < minMon))) || limit(o) < n || (heavy(o) && !heavy(c) && h + n > 6)) continue;
        const g = (e0 - errRaw(x0 + (o.cx - c.cx) * w, y0 + (o.pw - c.pw) * w)) * gain - Math.max(0, loss - v) * .6;
        if (g > bs) { bs = g; best = [m, i, o.i, n]; }
      }
    }
    if (!best) break;
    best[0].delete(best[1]); if (best[2] !== null) best[0].set(best[2], best[3]);
    if (role.has(best[1])) { keep.add(best[2]); role.set(best[2], role.get(best[1])); keep.delete(best[1]); role.delete(best[1]); }
    swaps++;
  }
  for (const i of [...extra.keys()]) if (!fixed.has(i) && !keep.has(i) && !(start && start.extra.has(i)) && !summonable(C[i])) extra.delete(i);
  return { main, extra, ...rate(deck), parts: parts.map(([l, , list]) => [l, list.map(x => C.find(c => c.en === x[0])).filter(c => c && (main.has(c.i) || extra.has(c.i))).map(c => c.i)]), based: near.filter(([d]) => d !== baseDeck).slice(0, 3).map(x => x[0]), baseDeck, swaps };
}

// ---------------------------------------------------------------- Import und Export
const flat = m => [...m].flatMap(([i, n]) => Array(n).fill(DB.cards[i].id));
const sorted = m => new Map([...m].sort((a, b) => sortKey(a[0]) - sortKey(b[0])));
const sortKey = i => { const c = DB.cards[i]; return c.kind * 1e9 + (c.kind ? 0 : (20 - c.lv) * 1e7) + i; };
export const sortDeck = d => ({ ...d, main: sorted(d.main), extra: sorted(d.extra) });
const b64 = u8 => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const pack = ids => new Uint8Array(ids.flatMap(n => [n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24]));
const unpack = u8 => { const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), o = []; for (let j = 0; j + 4 <= u8.length; j += 4) o.push(v.getUint32(j, true)); return o; };
const pipe = async (u8, s) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(s)).arrayBuffer());

export function toYdke(d) { d = sortDeck(d); return `ydke://${b64(pack(flat(d.main)))}!${b64(pack(flat(d.extra)))}!!`; }
export function toYdk(d) { d = sortDeck(d); return ['#created by Deck Balancer', '#main', ...flat(d.main), '#extra', ...flat(d.extra), '!side', ''].join('\n'); }
export async function toOmega(d) {
  d = sortDeck(d);
  const m = flat(d.main), x = flat(d.extra);
  return b64(await pipe(new Uint8Array([m.length + x.length, 0, ...pack([...m, ...x])]), new CompressionStream('deflate-raw')));
}
export const norm = s => s.toLowerCase().replace(/[„“”"«»]/g, '').replace(/’/g, "'").replace(/–/g, '-').replace(/\s+/g, ' ').trim();
/** Liest YDKE, Omega-Code, YDK oder eine Liste mit Kartennamen. */
export async function parseDeck(text) {
  text = text.trim();
  let ids = null; const unknown = [];
  const y = text.match(/ydke:\/\/([^!\s]*)!([^!\s]*)!/);
  if (y) ids = [...unpack(unb64(y[1])), ...unpack(unb64(y[2]))];
  else if (/#main/.test(text)) ids = text.split('!side')[0].split(/\s+/).filter(s => /^\d+$/.test(s)).map(Number);
  else if (/^[A-Za-z0-9+/]{30,}=*$/.test(text)) {
    try { const u = await pipe(unb64(text), new DecompressionStream('deflate-raw')); ids = unpack(u.slice(2, 2 + u[0] * 4)); } catch { throw new Error('Der Code ist beschädigt oder unvollständig.'); }
  } else {
    DB.names ||= new Map(DB.cards.flatMap(c => [[norm(c.en), c.id], [norm(c.de), c.id]]));
    ids = [];
    for (const l of text.split(/\n/)) {
      const m = l.trim().match(/^(?:(\d)\s*x?\s+)?(.+?)(?:\s+x\s*(\d))?$/i);
      if (!m || !m[2]) continue;
      const id = DB.names.get(norm(m[2]));
      if (id) ids.push(...Array(+(m[1] || m[3] || 1)).fill(id)); else unknown.push(m[2]);
    }
  }
  const d = { main: new Map(), extra: new Map(), unknown };
  for (const id of ids) {
    const i = DB.byId.get(id) ?? DB.byId.get(id - 1) ?? DB.byId.get(id + 1);
    if (i === undefined) { unknown.push(String(id)); continue; }
    const m = DB.cards[i].extra ? d.extra : d.main; m.set(i, (m.get(i) || 0) + 1);
  }
  if (!d.main.size && !d.extra.size) throw new Error('Darin habe ich keine Karten erkannt.');
  return d;
}
