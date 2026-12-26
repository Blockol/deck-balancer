// KI-Hilfe, freiwillig: Anfrage für ChatGPT oder Gemini schreiben und die kopierte Antwort lesen.
// Die KI schlägt nur Karten vor. Bannliste, Regelcode und Auffüllen übernimmt immer engine.js.
import { DB, ERAS, BANS, MECH, cardProblem, norm } from './engine.js';

export function chatPrompt(wish, rules, draft, w = {}) {
  const off = MECH.filter((_, j) => !(rules.mech >> j & 1)), no = [rules.noHand && 'keine Handtraps', rules.noNeg && 'keine Karten, die Effekte annullieren', rules.noFlood && 'keine Dauersperren'].filter(Boolean);
  const l = m => [...m].map(([i, n]) => `${n}x ${DB.cards[i].en}`).join('\n');
  return `Baue mir ein Yu-Gi-Oh!-Deck. Mein Wunsch: „${wish}“

Regeln:
- Main Deck genau 40 Karten, Extra Deck höchstens 15, jede Karte höchstens 3-mal
- ${BANS[rules.ban]}${rules.era ? `, nur Karten ${ERAS[rules.era][1]}` : ''}
- Komplexität ${rules.cx} von 5, Stärke ${rules.pw} von 10 (1 = Schulhof, 5 = solides Spaßdeck, 10 = Turnier). Bitte nicht stärker bauen.${off.length ? `\n- Verboten: ${off.join(', ')}` : ''}${no.length ? `\n- ${no.join(', ')}` : ''}${w.plan ? `

So gewinnt dieses Deck: ${w.plan.how} Nimm deshalb keine anderen Karten aus demselben Thema.` : ''}${w.goals?.length ? `

Wichtig: Ich will ${w.goals.map(g => g.name).join(' und ')}.` : ''}

Überlege zuerst, wie das Deck gewinnen soll. Nimm nur Karten, die diesem Plan helfen, und nicht einfach alle Karten mit ähnlichem Namen. Prüfe, ob sich die Karten laut ihrem Text wirklich zusammen spielen lassen. Verwende nur Karten, die es wirklich gibt.

Dieser Entwurf stammt von einem einfachen Programm. Übernimm, was passt, und ersetze den Rest:
${l(draft.main)}${draft.extra.size ? '\n' + l(draft.extra) : ''}

Antworte genau so, mit den englischen Kartennamen und ohne weitere Erklärungen:
3x Kartenname
1x Kartenname
PLAN: zwei bis drei Sätze auf Deutsch, wie das Deck gewinnt`;
}
export function readAnswer(text, rules) {
  text = text.replace(/\\/g, '').replace(/[\u200b\ufeff]/g, '').replace(/\u00a0/g, ' '); // Chats kopieren Zeilenumbrüche als „\“ am Zeilenende
  const names = DB.names ||= new Map(DB.cards.flatMap(c => [[norm(c.en), c.id], [norm(c.de), c.id]]));
  const r = { picks: new Map(), plan: '', dropped: [], unknown: [] }, p = text.match(/\bPLAN\b[*\s]*:[*\s]*([\s\S]*)/);
  if (p) { r.plan = p[1].replace(/[*`#]/g, '').trim().slice(0, 600); text = text.slice(0, p.index); }
  for (const raw of text.split('\n')) {
    const l = raw.replace(/[*`|]/g, '').replace(/^\s*(?:[-•–]|\d+[.)])\s+/, '').trim();
    const m = l.match(/^(\d)\s*[x×]\s*(.+)$/i) || (l.match(/^(.+?)\s*[x×]\s*(\d)$/i) || []).map((v, k, a) => k ? a[3 - k] : v);
    if (!m || !m[2]) continue;
    const tries = [m[2], m[2].replace(/\s*\([^)]*\)\s*$/, ''), m[2].split(/\s+[–—-]\s+/)[0], m[2].split(/:\s/)[0], m[2].replace(/[^\p{L}\p{N})!?."☆★]+$/u, '')], id = tries.map(x => names.get(norm(x))).find(Boolean);
    if (!id) { r.unknown.push(m[2].slice(0, 60)); continue; }
    const c = DB.cards[DB.byId.get(id)], why = c.real ? cardProblem(c, rules) : 'gibt es nicht als spielbare Karte', max = Math.min(3, c.ban[rules.ban]);
    if (why) { r.dropped.push([c.i, why]); continue; }
    const n = (r.picks.get(c.i) || 0) + +m[1]; if (n > max) r.dropped.push([c.i, `nur ${max}× erlaubt`]);
    if (Math.min(n, max) > 0) r.picks.set(c.i, Math.min(n, max));
  }
  if (!r.picks.size) throw new Error('Darin habe ich keine Karten erkannt. Kopiere die ganze Antwort der KI.');
  return r;
}
