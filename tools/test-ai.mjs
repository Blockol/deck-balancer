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

// Am Handy kopiert ChatGPT alle Karten in eine Zeile, hier dazu Entwurf und Endfassung in einer Antwort (vom Nutzer gemeldet)
{ const q = { ...R, ban: 0 }, draft = "2x Vampire Lord 3x Vampire Lady 2x Vampire Sorcerer 2x Pyramid Turtle 2x Shadow Vampire 2x Vampire Red Baron 1x Vampire Genesis 3x Vampire Awakening 3x Vampire Domination 2x Vampire Takeover 2x Vampire Kingdom 3x Book of Life 2x Call of the Haunted 2x Torrential Tribute 2x Compulsory Evacuation Device 2x Trap Hole 2x Mystical Space Typhoon 1x Terraforming 1x Monster Reborn 1x Vampire's Curse";
  const final = "3x Vampire Sorcerer 3x Pyramid Turtle 2x Vampire Lord 2x Vampire Lady 2x Vampire Familiar 1x Shadow Vampire 1x Vampire Red Baron 1x Vampire Duke 1x Vampire's Curse\n\n2x Vampire Kingdom 2x Vampire's Desire 3x Book of Life 1x Monster Reborn 1x Terraforming 2x Mystical Space Typhoon\n\n3x Vampire Domination 2x Vampire Awakening 2x Vampire Takeover 1x Call of the Haunted 2x Torrential Tribute 2x Compulsory Evacuation Device 1x Mirror Force\n\nEXTRA DECK\n\n1x Vampire Sucker 1x Crimson Knight Vampire Bram 1x Dhampir Vampire Sheridan\n\nPLAN: Das Deck setzt auf Vampire.";
  const show = x => [...x.picks].map(([i, n]) => n + 'x ' + en(i)), want = final.split('\n\nPLAN')[0].replace('EXTRA DECK', '').split(/\s+(?=\dx )/);
  for (const t of [final, '22s nachgedacht\n\n' + draft + '\n\n' + final, ('22s nachgedacht\n\n' + draft + '\n\n' + final).replace(/\n/g, '\r\n'), final.replace(/\s+/g, ' ')]) {
    const x = A.readAnswer(t, q); assert.deepEqual(x.unknown, []); assert.deepEqual(x.dropped, []); assert.deepEqual(show(x), want); assert.equal(x.plan, 'Das Deck setzt auf Vampire.'); }
  assert.deepEqual(show(A.readAnswer(draft, q)).length, 20); }

// Was die Seite als Anfrage verschickt, muss sie als Antwort auch wieder lesen können
const w = W.parseWish('Dino-Deck ausgelegt auf Ausrüstungszauber'), d = E.build({ main: new Map(), extra: new Map() }, R, w.style, 1, { plan: W.planOf(w) });
const p = A.chatPrompt('Dino', R, d), back = A.readAnswer(p.split('ähnlich starke Karten:\n')[1].split('\n\n')[0], R);
assert.equal([...back.picks.values()].reduce((x, y) => x + y), E.size(d.main) + E.size(d.extra));

const g = W.parseWish('Zombies'), r = A.readAnswer('3x Mezuki\n3x Gozuki\n2x Dice Jar\n1x Doomkaiser Dragon\nPLAN: Würfeln.', R), group = ['KI', 75, [...r.picks].map(([i, n]) => [en(i), n])];
const b = E.build({ main: new Map(), extra: new Map() }, R, g.style, 1, { plan: { only: false, skip: new Set(), groups: [group] }, lead: r.picks });
assert.equal(E.size(b.main), 40); assert.equal(E.deckProblems(b, R).length, 0); for (const i of r.picks.keys()) assert(b.main.has(i) || b.extra.has(i), 'KI-Karte fehlt: ' + en(i));

// Die KI kennt unsere Skala nicht: Auch viel zu starke oder zu schwache Vorschläge müssen im Regelcode landen
let fit = 0, all = 0;
for (const d of E.DB.decks.filter((x, k) => k % 115 === 7)) for (const o of [{ cx: 1.5, pw: 2 }, { cx: 2.5, pw: 6 }, { cx: 4, pw: 8 }]) {
  const q = { ...R, ...o }, picks = new Map(); for (const m of [d.main, d.extra]) for (const [i, n] of m) if (C[i].real && !E.cardProblem(C[i], q)) picks.set(i, Math.min(n, C[i].ban[q.ban]));
  const x = A.buildFrom({ picks, dropped: [] }, W.parseWish(''), q, null); all++; fit += E.inBand(x, q);
  assert.equal(E.deckProblems(x, q).length, 0); assert(E.size(x.main) >= 40 && E.size(x.main) <= 60 && E.size(x.extra) <= 15);
}
assert(fit >= all * .9, `nur ${fit} von ${all} im Regelcode`);
// True Exodia: Aufgaben, die die KI vergisst (Feld räumen), ergänzt die Seite
{ const q = { ...R, cx: 2.5, pw: 6, ban: 0 }, z = W.parseWish('true exodia, no fight damage'), n = x => E.DB.cards.find(c => c.en === x).i;
  const x = A.buildFrom(A.readAnswer('2x True Exodia\n1x Exodia the Forbidden One\n3x Give and Take\n3x Unexpected Dai\n3x Tri-Wight\n3x Waboku\n3x Threatening Roar\n3x Infinite Impermanence\n3x One Day of Peace', q), z, q, W.planOf(z));
  assert(E.inBand(x, q)); assert(!x.main.has(n('Exodia the Forbidden One'))); assert(x.parts.find(p => p[0] === 'Gegnerisches Feld räumen')[1].reduce((s, i) => s + x.main.get(i), 0) >= 4);
  const l = x.parts.flatMap(p => p[1]); assert.equal(l.length, new Set(l).size); }
// Auch nach dem Feinabgleich bleiben genug Monster, die die Ausrüstungen tragen (vom Nutzer gezeigt: 14 statt 16)
for (const more of ['3x Ancient Gear Beast\n1x Ancient Gear Golem\n2x Ancient Gear Gadjiltron Dragon', '1x Mirror Force\n1x Solemn Judgment\n1x Torrential Tribute\n3x Ancient Gear Beast']) for (const cx of [2, 2.5, 3]) for (const pw of [4, 5, 6]) for (const ban of [0, 1]) {
  const q = { ...R, cx, pw, ban }, z = W.parseWish('roboter und ausrüstungszauber');
  const x = A.buildFrom(A.readAnswer('3x Machina Gearframe\n3x Machina Fortress\n3x Geartown\n2x Cyber Dragon\n2x Scrap Recycler\n2x Ancient Gear Catapult\n2x Ancient Gear Fortress\n2x Power of the Guardians\n1x Limiter Removal\n2x Mystical Space Typhoon\n3x Hidden Armory\n1x Tool Box\n2x Super Strident Blaze\n1x United We Stand\n1x Mage Power\n1x Premature Burial\n1x Moon Mirror Shield\n' + more, q), z, q, W.planOf(z));
  const mon = [...x.main].reduce((s, [i, n]) => s + (C[i].kind ? 0 : n), 0);
  const traps = [...x.main].reduce((s, [i, n]) => s + (C[i].kind === 2 ? n : 0), 0); if (more.includes('Mirror Force')) assert(traps >= 3, `nur ${traps} Fallen bei ${cx}/${pw}`);
  assert(mon >= 16, `nur ${mon} Monster bei ${cx}/${pw}`); assert(E.inBand(x, q), `nicht im Regelcode bei ${cx}/${pw}`);
}
console.log('KI-Hilfe in Ordnung, im Regelcode:', fit, '/', all);
