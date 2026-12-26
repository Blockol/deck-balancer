// KI-Hilfe, freiwillig: Anfrage für ChatGPT oder Gemini schreiben und die kopierte Antwort lesen.
// Die KI schlägt nur Karten vor. Bannliste, Regelcode und Auffüllen übernimmt immer engine.js.
import { DB, ERAS, BANS, MECH, build, cardProblem, distance, inBand, norm, target } from './engine.js';

export function chatPrompt(wish, rules, draft, w = {}) {
  const off = MECH.filter((_, j) => !(rules.mech >> j & 1)), no = [rules.noHand && 'keine Handtraps', rules.noNeg && 'keine Karten, die Effekte annullieren', rules.noFlood && 'keine Dauersperren'].filter(Boolean);
  const l = m => [...m].map(([i, n]) => `${n}x ${DB.cards[i].en}`).join('\n');
  return `Verfeinere mein Yu-Gi-Oh!-Deck. ${wish ? `Mein Wunsch: „${wish}“` : 'Behalte sein Thema und mach es runder.'}

Regeln:
- Main Deck genau 40 Karten, Extra Deck höchstens 15, jede Karte höchstens 3-mal
- ${BANS[rules.ban]}${rules.era ? `, nur Karten ${ERAS[rules.era][1]}` : ''}
- Komplexität ${rules.cx} von 5, Stärke ${rules.pw} von 10 (1 = Schulhof, 5 = solides Spaßdeck, 10 = Turnier). Bitte nicht stärker bauen.${off.length ? `\n- Verboten: ${off.join(', ')}` : ''}${no.length ? `\n- ${no.join(', ')}` : ''}${w.plan ? `

So gewinnt dieses Deck: ${w.plan.how} Nimm deshalb keine anderen Karten aus demselben Thema.` : ''}${w.goals?.length ? `

Wichtig: Ich will ${w.goals.map(g => g.name).join(' und ')}.` : ''}

Überlege zuerst, wie das Deck gewinnen soll. Nimm nur Karten, die diesem Plan helfen, und nicht einfach alle Karten mit ähnlichem Namen. Prüfe, ob sich die Karten laut ihrem Text wirklich zusammen spielen lassen. Verwende nur Karten, die es wirklich gibt.

Das ist mein jetziges Deck. ${inBand(draft, rules) ? 'Es hat schon die richtige Stärke. ' : ''}Behalte, was gut zusammenpasst, und ersetze, was nicht zum Plan passt, durch ähnlich starke Karten:
${l(draft.main)}${draft.extra.size ? '\n' + l(draft.extra) : ''}

Antworte genau so, mit den englischen Kartennamen, die wichtigsten Karten zuerst und ohne weitere Erklärungen:
3x Kartenname
1x Kartenname
PLAN: zwei bis drei Sätze auf Deutsch, wie das Deck gewinnt`;
}
/** Manche Antworten enthalten zwei ganze Decks (Entwurf und Endfassung). Dann zählt das letzte.
    Ein neues Deck beginnt bei dem Absatz, der Karten wiederholt, wenn davor und ab dort je mindestens 40 Karten stehen. */
function lastDeck(text) {
  const blocks = text.split(/\n\s*\n/).map(b => [...b.matchAll(/^\W*(\d)\s*[x×]\s*(.+)$/gim)].map(m => [norm(m[2]), +m[1]])), sum = b => b.flat().reduce((x, c) => x + c[1], 0);
  let from = 0;
  for (let k = 1; k < blocks.length; k++) {
    const old = blocks.slice(from, k), seen = new Set(old.flat().map(c => c[0]));
    if (sum(old) >= 40 && sum(blocks.slice(k)) >= 40 && blocks[k].some(c => seen.has(c[0]))) from = k;
  }
  return text.split(/\n\s*\n/).slice(from).join('\n\n');
}
export function readAnswer(text, rules) {
  text = text.replace(/\\/g, '').replace(/[\u200b\ufeff]/g, '').replace(/\u00a0/g, ' '); // Chats kopieren Zeilenumbrüche als „\“ am Zeilenende
  const names = DB.names ||= new Map(DB.cards.flatMap(c => [[norm(c.en), c.id], [norm(c.de), c.id]]));
  const r = { picks: new Map(), plan: '', dropped: [], unknown: [] }, p = text.match(/\bPLAN\b[*\s]*:[*\s]*([\s\S]*)/);
  if (p) { r.plan = p[1].replace(/[*`#]/g, '').trim().slice(0, 600); text = text.slice(0, p.index); }
  text = lastDeck(text.replace(/\r\n?/g, '\n').replace(/[^\S\n]+(?=\d\s*[x×]\s*[^\s\d])/gi, '\n')); // Am Handy stehen alle Karten in einer Zeile
  for (const raw of text.split('\n')) {
    const l = raw.replace(/[*`|]/g, '').replace(/^\s*(?:[-•–]|\d+[.)])\s+/, '').trim();
    const m = l.match(/^(\d)\s*[x×]\s*(.+)$/i) || (l.match(/^(.+?)\s*[x×]\s*(\d)$/i) || []).map((v, k, a) => k ? a[3 - k] : v);
    if (!m || !m[2]) continue;
    const tries = [m[2], m[2].replace(/\s*\([^)]*\)\s*$/, ''), m[2].split(/\s+[–—-]\s+/)[0], m[2].split(/:\s/)[0], m[2].replace(/[^\p{L}\p{N})!?."☆★]+$/u, ''), m[2].replace(/[^\p{L}\p{N})!?."☆★]*\s(?:(?:main|extra|side)[\s-]*deck|monster|zauber|fallen|spells?|traps?)(?:karten)?\b[^\p{L}]*$/iu, '')], id = tries.map(x => names.get(norm(x))).find(Boolean);
    if (!id) { r.unknown.push(m[2].slice(0, 60)); continue; }
    const c = DB.cards[DB.byId.get(id)], why = c.real ? cardProblem(c, rules) : 'gibt es nicht als spielbare Karte', max = Math.min(3, c.ban[rules.ban]);
    if (why) { r.dropped.push([c.i, why]); continue; }
    const n = (r.picks.get(c.i) || 0) + +m[1]; if (n > max) r.dropped.push([c.i, `nur ${max}× erlaubt`]);
    if (Math.min(n, max) > 0) r.picks.set(c.i, Math.min(n, max));
  }
  if (!r.picks.size) throw new Error('Darin habe ich keine Karten erkannt. Kopiere die ganze Antwort der KI.');
  return r;
}

/** Macht aus dem Vorschlag der KI ein Deck, das zum Regelcode passt. Die KI kennt unsere Skala nicht, darum gleicht die Seite aus:
    Erst bleiben alle Karten der KI fest, dann immer weniger; die wichtigsten (zuerst genannten) bleiben am längsten. */
export function buildFrom(a, w, rules, plan, seed = { main: new Map(), extra: new Map() }) {
  const strict = !!(plan && plan.only), picks = new Map(a.picks), dropped = [...a.dropped];
  if (strict) for (const i of plan.skip) if (picks.delete(i)) dropped.push([i, 'hilft dem Plan nicht']);
  const s = { main: new Map(seed.main), extra: new Map(seed.extra) };
  for (const [i, n] of w.add) (DB.cards[i].extra ? s.extra : s.main).set(i, n);
  const list = [...picks].filter(([i]) => !s.main.has(i) && !s.extra.has(i)).map(([i, n]) => [DB.cards[i].en, n]), wish = new Map(list), used = new Set();
  // Aufgaben aus Siegplan und Zielen: Karten der KI haben Vorrang, aber keine Aufgabe bleibt leer
  const roles = (plan ? plan.groups : []).map(([l, want, c, loose]) => { c.forEach(x => used.add(x[0])); return [l, want, [...c.filter(x => wish.has(x[0])).map(x => [x[0], wish.get(x[0])]), ...c.filter(x => !wish.has(x[0]))], loose]; });
  // Fallen nennt die KI meist zuletzt. Bis zu drei bekommen ihren Platz trotzdem zuerst, sonst fehlt der Schutz im gegnerischen Zug
  const guard = strict || w.quota[2] < 0 ? [] : list.filter(x => !used.has(x[0]) && DB.cards.find(c => c.en === x[0]).kind === 2);
  const own = list.filter(x => !used.has(x[0]) && !guard.includes(x)), full = [...picks].reduce((x, [i, n]) => x + (DB.cards[i].extra ? 0 : n), 0), T = target(rules);
  let best = null; const t0 = Date.now();
  for (const part of strict ? [0] : [1, .75, .5, .3, .15, 0]) {
    const k = Math.ceil(own.length * part), ki = [...(guard.length ? [['Schutz im gegnerischen Zug', 3, guard, part < .5]] : []), ['Idee der KI', 75, own.slice(0, k)], ['Idee der KI', 75, own.slice(k), true], ...(guard.length ? [['Idee der KI', 75, guard, true]] : [])];
    const groups = [...roles.filter(g => !g[3]), ...ki, ...roles.filter(g => g[3])];
    const d = build(s, rules, w.style, 1, { avoid: w.remove, quota: w.quota, cx: w.cx, pw: w.pw, noKinds: w.noKinds, lead: picks, size: Math.min(60, full), plan: { only: strict, skip: strict ? plan.skip : new Set(), groups } });
    const e = distance(d, T); if (!best || inBand(d, rules) || e < best.e) best = { d, e };
    if (inBand(d, rules) || Date.now() - t0 > 4000) break;              // die Seite soll nicht hängen
  }
  const d = best.d, n = i => (d.main.get(i) || 0) + (d.extra.get(i) || 0), seen = new Set(), parts = new Map();
  for (const [l, g] of d.parts) { const x = g.filter(i => !seen.has(i)); x.forEach(i => seen.add(i)); if (x.length) parts.set(l, [...(parts.get(l) || []), ...x]); } // jede Karte nur einmal nennen
  const out = [...picks].map(([i, k]) => [i, k - n(i)]).filter(x => x[1] > 0), into = [...d.main, ...d.extra].map(([i, k]) => [i, k - (picks.get(i) || 0)]).filter(([i, k]) => k > 0 && !w.add.has(i));
  return { ...d, parts: [...parts], dropped, out, into };
}
