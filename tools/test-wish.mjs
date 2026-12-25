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
let ok = 0, n = 0;
for (const [t, want] of T) {
  const w = W.parseWish(t), c = i => E.DB.cards[i].en;
  const got = `${w.char ? w.char[2] : ''}|+${[...w.add].map(([i, k]) => c(i) + ':' + k)}|-${[...w.remove].map(c)}|${w.words}|${w.style.words}${w.unknown.length ? '| ?' + w.unknown : ''}`;
  if (want === null) { console.log('INFO', t, '=>', got); continue; }
  n++; if (got === want) ok++; else console.log('FALSCH', t, '\n   ist ', got, '\n   soll', want);
}
console.log('Wünsche verstanden:', ok, '/', n); process.exitCode = ok === n ? 0 : 1;
