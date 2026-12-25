// Prüft Regelcode, Export, Import und Deckbau:  node tools/test.mjs
import fs from 'fs'; import zlib from 'zlib'; import assert from 'assert';
import * as E from '../docs/engine.js';
const J = f => JSON.parse(fs.readFileSync(new URL('../docs/data/' + f, import.meta.url)));
E.init(J('cards.json'), J('decks.json'));
const id = n => E.DB.cards.find(c => c.en === n).i, name = i => E.DB.cards[i].en;

let seen = new Set(), n = 0;
for (let cx = 2; cx <= 10; cx++) for (let pw = 1; pw <= 10; pw++) for (let tol = 0; tol < 3; tol++) for (let ban = 0; ban < 4; ban++) for (let x = 0; x < 40; x++) {
  const r = { cx: cx / 2, pw, tol, ban, era: x % 8, mech: x * 37 % 64, noHand: x & 1, noNeg: x >> 1 & 1, noFlood: x >> 2 & 1 };
  const c = E.encodeRules(r); assert.deepEqual(E.decodeRules(c), r); assert.deepEqual(E.decodeRules(c.toLowerCase().replace(/-/g, ' ')), r); seen.add(c); n++;
}
let caught = 0; const c0 = E.encodeRules(E.DEFAULT);
for (const ch of '0123456789ABCDEFGHJKMNPQRSTVWXYZ') { const t = c0.slice(0, 8) + ch + c0.slice(9); if (t !== c0 && !E.decodeRules(t)) caught++; }
console.log('Regelcodes', n, 'Tippfehler erkannt', caught, '/ 31', c0);

for (const d of E.DB.decks.slice(0, 50)) {
  const o = await E.toOmega(d), raw = zlib.inflateRawSync(Buffer.from(o, 'base64'));
  assert.equal(raw[0], E.size(d.main) + E.size(d.extra)); assert.equal(raw.length, 2 + raw[0] * 4);
  for (const t of [o, E.toYdke(d), E.toYdk(d)]) { const p = await E.parseDeck(t); for (const k of ['main', 'extra']) assert.deepEqual([...p[k]].sort(), [...d[k]].sort()); }
}
const ref = await E.parseDeck('0+a6LjWfEYbv/L/MAMIXps0AY4kjoiww/PbQdlYYFuz7zgDDKmaXWGB4zsmPjCC8uMSeGYRfys5kheHgpcuZQXj3GXs4XnDhIQscP7oGx/ll7xlguPCSLrM1cx1L/+bXjBYbk1k0uaWYg753MQcD8Ub3TWD8MGIuGIPsBNkBAA==');
console.log('Fremder Omega-Code:', E.size(ref.main), '/', E.size(ref.extra), ref.unknown);

const cases = [
  [['Blue-Eyes White Dragon'], '', {}], [['Dark Magician', 'Dark Magician Girl'], 'kontrolle', {}], [[], 'aggressive drachen', {}],
  [[], 'burn', { cx: 1.5, pw: 2 }], [['Summoned Skull'], '', { cx: 1, pw: 1, era: 1, ban: 3, mech: 3 }], [['Elemental HERO Sparkman'], 'fusion', { cx: 2, pw: 3, era: 2 }],
  [['Ash Blossom & Joyous Spring'], 'combo', { cx: 4.5, pw: 9 }], [[], 'zombies friedhof', { cx: 2.5, pw: 4 }], [[], '', {}], [['Red-Eyes Black Dragon'], '', { cx: 2, pw: 3 }]];
const only = process.argv[2];
let hit = 0, tot = 0;
for (const [seeds, st, o] of cases) {
  const r = { ...E.DEFAULT, ...o }, s = { main: new Map(seeds.map(x => [id(x), 2])), extra: new Map() };
  for (const v of only ? [1] : [1, 2]) {
    const t = Date.now(), d = E.build(s, r, E.parseStyle(st), v), ms = Date.now() - t;
    assert(E.size(d.main) === 40, 'Main ' + E.size(d.main)); assert(E.size(d.extra) <= 15);
    assert(E.deckProblems(d, r).filter(p => !s.main.has(p.i)).length === 0);
    tot++; const f = E.inBand(d, r); hit += f;
    console.log(f ? 'OK ' : 'AUS', seeds.join('+') || '-', '|', st || '-', `| Ziel ${r.cx}/${r.pw * 10 - 5} Ist ${d.cx.toFixed(1)}/${d.pw.toFixed(0)} ${ms} ms, ${d.swaps} Täusche`);
    if (only) console.log('   ', [...E.sortDeck(d).main].map(([i, k]) => k + ' ' + name(i)).join(', '), '\n    EXTRA', [...d.extra].map(([i, k]) => k + ' ' + name(i)).join(', '));
  }
}
console.log('Im Zielbereich:', hit, '/', tot);
