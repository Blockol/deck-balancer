// Prüft das Verstehen von Wünschen:  node tools/test-wish.mjs
import fs from 'fs'; globalThis.location = { search: '' };
const E = await import('../docs/engine.js'), W = await import('../docs/wish.js');
const J = f => JSON.parse(fs.readFileSync(new URL('../docs/data/' + f, import.meta.url))); E.init(J('cards.json'), J('decks.json'));
const T = [
  ['Yugi mit mehr Effekten und Kuriboh', 'Yugi|+Kuriboh:1|-|mehr Effekte|'], ['mehr Zauberkarten und Fallen', '|+|-|mehr Zauber,mehr Fallen|'],
  ['Ich hätte gerne das Deck von Kaiba, aber mit Spiegelkraft und mehr Zauberkarten', 'Kaiba|+Mirror Force:1|-|mehr Zauber|'],
  ['das Deck von Yu Gi Oh! mit der Karte Kuriboh dazu', 'Yugi|+Kuriboh:1|-||'],
  ['Yugis Deck ohne Kuriboh, dafür mit 2x Topf der Gier', 'Yugi|+Pot of Greed:2|-Kuriboh||'],
  ['Kaiba Deck turniertauglicher und mit mehr Effekten', 'Kaiba|+|-|mehr Effekte,stärker|'],
  ['mehr Zauber- und Fallenkarten, weniger Monster', '|+|-|mehr Zauber,mehr Fallen,weniger Monster|'],
  ['Deck von Joey mit dem geflügelten Drachen von Ra', 'Joey|+The Winged Dragon of Ra:1|-||'],
  ['füge Raigeki und Schwarzes Loch hinzu', '|+Raigeki:1,Dark Hole:1|-||'],
  ['nimm Raigeki raus', '|+|-Raigeki||'], ['ersetze Raigeki durch Spiegelkraft', '|+Mirror Force:1|-Raigeki||'],
  ['mit Spiegelkaft', '|+Mirror Force:1|-||'], ['Yusei Deck, einfacher', 'Yusei|+|-|einfacher|'],
  ['aggressives Drachendeck mit Fusion', '|+|-||Aggressiv,Drache,Fusion'], ['Zombies mit Friedhof', '|+|-||Friedhof,Zombie'],
  ['Jaden Deck mit 3x Elemental HERO Stratos', 'Jaden|+Elemental HERO Stratos:3|-||'], ['Kaiba mit Slifer und Obelisk, stärker', 'Kaiba|+Slifer the Sky Dragon:1,Obelisk the Tormentor:1|-|stärker|'],
  ['mit der Karte Quarkkuchen', '|+|-||| ?quarkkuchen'], ['ich will das Deck von Kaiba mit einer Besonderheit', 'Kaiba|+|-||'], ['ein Deck mit starken Effekten und vielen Monstern', '|+|-|mehr Monster|']];
T.push(['Kaiba ohne Raigeki, kein Kampfschaden', 'Kaiba|+|-Raigeki||'], ['mehr Kampfschaden', '|+|-||'], ['mit 3x True Exodia', '|+True Exodia:3|-||'],
  ['True Exodia und No Fight Damage', '|+True Exodia:2|-||'], ['Ich will True Exodia auf die Gegnerseite summonen und vorher nicht meine Life Points verlieren', '|+True Exodia:2|-||']);
let ok = 0, n = 0;
for (const [t, want] of T) {
  const w = W.parseWish(t), c = i => E.DB.cards[i].en;
  const got = `${w.char ? w.char[2] : ''}|+${[...w.add].map(([i, k]) => c(i) + ':' + k)}|-${[...w.remove].map(c)}|${w.words}|${w.style.words}${w.unknown.length ? '| ?' + w.unknown : ''}`;
  if (want === null) { console.log('INFO', t, '=>', got); continue; }
  n++; if (got === want) ok++; else console.log('FALSCH', t, '\n   ist ', got, '\n   soll', want);
}
// Ziele und Siegpläne
const { PLANS, GOALS } = await import('../docs/plans.js'), id = x => E.DB.cards.find(c => c.en === x), bad = [];
for (const g of [...GOALS.map(x => x.group), ...Object.values(PLANS).flatMap(p => p.groups)]) for (const [x] of g[2]) if (!id(x)) bad.push('Karte fehlt: ' + x);
for (const [t, want] of [['No Fight Damage', 1], ['keinen Kampfschaden bekommen', 1], ['keine Life Points durch Kampfschaden verlieren', 1], ['mehr Schaden', 0], ['ohne Kuriboh mehr Kampfschaden', 0]]) if (W.parseWish(t).goals.length !== want) bad.push('Ziel falsch erkannt: ' + t);
for (const v of [1, 2, 3]) for (const o of [{}, { cx: 2, pw: 3 }, { cx: 4.5, pw: 9 }, { era: 1, ban: 3 }]) {
  const w = W.parseWish('True Exodia und No Fight Damage'), d = E.build({ main: new Map(w.add), extra: new Map() }, { ...E.DEFAULT, ...o }, w.style, v, { avoid: w.remove, quota: w.quota, plan: W.planOf(w) });
  const mon = [...d.main].filter(([i]) => !E.DB.cards[i].kind).map(([i]) => E.DB.cards[i].en).sort().join();
  if (mon !== 'Left Arm of the Forbidden One,Left Leg of the Forbidden One,Right Arm of the Forbidden One,Right Leg of the Forbidden One,True Exodia') bad.push('falsche Monster im Plan: ' + mon);
  if (E.size(d.main) !== 40 || d.extra.size) bad.push('Größe ' + E.size(d.main) + '/' + E.size(d.extra));
  if (d.parts.find(p => p[0] === 'Kein Kampfschaden')[1].reduce((s, i) => s + d.main.get(i), 0) < 7) bad.push('zu wenig Schutz');
}
// Schwerpunkte: Die Kartenart muss wirklich im Deck sein und zu den Monstern passen
const go = (t, v = 1, o = {}) => { const w = W.parseWish(t); return [w, E.build({ main: new Map(w.add), extra: new Map() }, { ...E.DEFAULT, ...o }, w.style, v, { avoid: w.remove, quota: w.quota, plan: W.planOf(w), noKinds: w.noKinds })]; };
const num = (d, f) => [...d.main].reduce((s, [i, k]) => s + (f(E.DB.cards[i]) ? k : 0), 0);
for (const v of [1, 2, 3]) for (const [t, race, sub, min] of [['Dino-Deck ausgelegt auf Ausrüstungszauber', 'Dinosaur', 'Equip', 7], ['Krieger mit Ausrüstungszaubern', 'Warrior', 'Equip', 7], ['Feen mit Konterfallen', 'Fairy', 'Counter', 5], ['Dino ohne Ausrüstungszauber', 'Dinosaur', 'Equip', -1]]) {
  const [, d] = go(t, v), k = num(d, c => c.race === sub), m = num(d, c => !c.kind && c.race === race);
  if (min < 0 ? k : k < min) bad.push(`${t}, Variante ${v}: ${k}× ${sub}`);
  if (m < 12) bad.push(`${t}, Variante ${v}: nur ${m} passende Monster`);
  if (!E.inBand(d, E.DEFAULT)) bad.push(`${t}, Variante ${v}: außerhalb des Regelcodes ${d.cx.toFixed(1)}/${d.pw.toFixed(0)}`);
  for (const i of d.main.keys()) { const c = E.DB.cards[i]; if (c.race === 'Equip' && c.needR.length && !c.needR.includes(race)) bad.push(`${t}: ${c.en} passt nicht zu ${race}`); }
}
// Jede Ausrüstung braucht einen Träger im Main Deck (Fehler vom Nutzer gezeigt: Helden-Ausrüstung im Roboter-Deck)
for (const [t, race] of [['Roboter', 'Machine'], ['Dino', 'Dinosaur'], ['Krieger', 'Warrior'], ['Drachen', 'Dragon'], ['Hexer', 'Spellcaster'], ['Zombies', 'Zombie'], ['Feen', 'Fairy']]) for (const o of [{ cx: 2.5, pw: 6, ban: 0 }, { cx: 2, pw: 3 }]) for (const v of [1, 2]) {
  const [, d] = go(t + ' und Ausrüstungszauber', v, o), mon = [...d.main.keys()].map(i => E.DB.cards[i]).filter(c => !c.kind);
  if (num(d, c => !c.kind) < 16) bad.push(`${t} mit Ausrüstung: nur ${num(d, c => !c.kind)} Monster`);
  if (num(d, c => c.race === 'Equip') < 6) bad.push(`${t} mit Ausrüstung: nur ${num(d, c => c.race === 'Equip')} Ausrüstungen`);
  for (const i of d.main.keys()) { const c = E.DB.cards[i]; if (c.race === 'Equip' && E.DB.special.has(i) && !mon.some(m => c.rel.includes(m.i) || c.rela.includes(m.arch))) bad.push(`${t}: niemand kann ${c.en} tragen`); }
}
for (const v of [1, 2]) { const [, d] = go('Zombies mit Spiegelkraft', v), m = num(d, c => !c.kind && c.race === 'Zombie'); if (m < 12 || !num(d, c => c.en === 'Mirror Force')) bad.push('Zombies mit Spiegelkraft: nur ' + m + ' Zombies'); }
for (const [t, x] of [['Dino-Deck mit Glücksspiel', ''], ['Dino-Deck Glücksspiel', 'glücksspiel'], ['Dino-Deck ausgelegt auf Ausrüstungszauber', '']]) if (W.parseWish(t).ignored.join() !== x) bad.push('Nicht-verstanden-Hinweis falsch: ' + t);
// Ein genanntes Thema muss auch ohne gutes Vorbilddeck wirklich im Deck sein, auf Deutsch und Englisch (vom Nutzer gezeigt: Pinguine)
for (const [t, a] of [['Pinguine', 'Penguin'], ['penguin', 'Penguin'], ['Maschinenwesen', 'Machina'], ['Himmelsjäger', 'Sky Striker'], ['Vampire', 'Vampire'], ['Salamangreat', 'Salamangreat'], ['Subterror', 'Subterror']]) for (const o of [{ cx: 2.5, pw: 6 }, { cx: 2, pw: 3 }]) {
  const [, d] = go(t, 1, o), k = E.DB.arch.indexOf(a), m = num(d, c => c.arch === k || c.rela.includes(k));
  if (m < 9) bad.push(`${t}: nur ${m} Themenkarten`); if (!E.inBand(d, { ...E.DEFAULT, ...o })) bad.push(`${t} ${o.pw}: außerhalb des Regelcodes`);
}
for (const t of ['Drachen', 'Krieger mit vielen starken Effekten', 'ein schnelles einfaches Deck für Anfänger', 'Magier mit Friedhof', 'ein sagenhaftes Deck']) if (W.parseWish(t).style.archs.size) bad.push('Thema falsch erkannt: ' + t);
bad.forEach(x => console.log('FALSCH', x)); if (!bad.length) console.log('Ziele und Siegpläne in Ordnung'); n += bad.length;
console.log('Wünsche verstanden:', ok, '/', n); process.exitCode = ok === n ? 0 : 1;
