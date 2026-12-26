// Prüft die KI-Hilfe mit nachgestellten Antworten:  node tools/test-ai.mjs
import fs from 'fs'; import assert from 'assert';
const E = await import('../docs/engine.js'), W = await import('../docs/wish.js'), A = await import('../docs/ai.js');
const J = f => JSON.parse(fs.readFileSync(new URL('../docs/data/' + f, import.meta.url))); E.init(J('cards.json'), J('decks.json'));
const C = E.DB.cards, en = i => C[i].en, R = E.DEFAULT;

const a = A.readAnswer('Hier dein Deck:\n**Main Deck (40)**\n- 3x Blue-Eyes White Dragon\n* 2× **Dark Hole** (Zauber)\n1. 1x Pot of Greed\nRaigeki x3\n3x Erfundene Karte\n3x Monster Reborn – holt Drachen zurück\n\n**PLAN:** Beschwöre <b>Drachen</b>.', R);
assert.deepEqual([...a.picks].map(([i, n]) => n + en(i)), ['3Blue-Eyes White Dragon', '2Dark Hole', '3Raigeki', '1Monster Reborn']);
assert.deepEqual(a.unknown, ['Erfundene Karte']); assert.deepEqual(a.dropped.map(x => en(x[0])), ['Pot of Greed', 'Monster Reborn']); assert.match(a.plan, /^Beschwöre/);
assert.throws(() => A.readAnswer('Das kann ich nicht.', R));

// ChatGPT kopiert Zeilenumbrüche als Backslash (Fehler vom Nutzer gemeldet)
const bs = A.readAnswer("2x True Exodia\\\n1x Left Arm of the Forbidden One\\\n2x Shien's Spy\\\r\n3x Waboku\\\nPLAN: Gewinnen.\\", R);
assert.equal(A.readAnswer('1x Waboku∖\n1x Raigeki ,', R).picks.size, 2); assert.deepEqual(bs.unknown, []); assert.deepEqual([...bs.picks].map(([i, n]) => n + en(i)), ['2True Exodia', '1Left Arm of the Forbidden One', "2Shien's Spy", '3Waboku']); assert.equal(bs.plan, 'Gewinnen.');

// Was die Seite als Anfrage verschickt, muss sie als Antwort auch wieder lesen können
const w = W.parseWish('Dino-Deck ausgelegt auf Ausrüstungszauber'), d = E.build({ main: new Map(), extra: new Map() }, R, w.style, 1, { plan: W.planOf(w) });
const p = A.chatPrompt('Dino', R, d), back = A.readAnswer(p.split('ersetze den Rest:\n')[1].split('\n\n')[0], R);
assert.equal([...back.picks.values()].reduce((x, y) => x + y), E.size(d.main) + E.size(d.extra));

const g = W.parseWish('Zombies'), r = A.readAnswer('3x Mezuki\n3x Gozuki\n2x Dice Jar\n1x Doomkaiser Dragon\nPLAN: Würfeln.', R), group = ['KI', 75, [...r.picks].map(([i, n]) => [en(i), n])];
const b = E.build({ main: new Map(), extra: new Map() }, R, g.style, 1, { plan: { only: false, skip: new Set(), groups: [group] }, lead: r.picks });
assert.equal(E.size(b.main), 40); assert.equal(E.deckProblems(b, R).length, 0); for (const i of r.picks.keys()) assert(b.main.has(i) || b.extra.has(i), 'KI-Karte fehlt: ' + en(i));
console.log('KI-Hilfe in Ordnung');
