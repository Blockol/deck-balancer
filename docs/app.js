import * as E from './engine.js';
import * as L from './live.js';
import * as W from './wish.js';
import * as A from './ai.js';
import * as Acc from './account.js';
const { DB } = E, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('fd.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('fd.' + k, JSON.stringify(v)); } catch { toast('Dein Browser erlaubt kein Speichern.'); } } };
const num = (v, d = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });

const DE = { Dragon: 'Drache', Warrior: 'Krieger', Spellcaster: 'Hexer', Fiend: 'Unterweltler', Fairy: 'Fee', Machine: 'Maschine', Insect: 'Insekt', Dinosaur: 'Dinosaurier', Plant: 'Pflanze', Rock: 'Fels', Fish: 'Fisch', 'Sea Serpent': 'Seeschlange', Reptile: 'Reptil', Thunder: 'Donner', Beast: 'Ungeheuer', 'Beast-Warrior': 'Ungeheuer-Krieger', 'Winged Beast': 'Geflügeltes Ungeheuer', Psychic: 'Psi', 'Divine-Beast': 'Göttliches Ungeheuer', DARK: 'FINSTERNIS', LIGHT: 'LICHT', EARTH: 'ERDE', WATER: 'WASSER', FIRE: 'FEUER', DIVINE: 'GÖTTLICH' };
const PRESETS = [
  ['Schulhof', { cx: 1, pw: 1, era: 1, ban: 3, mech: 3 }], ['GX-Zeit', { cx: 1.5, pw: 2, era: 2, ban: 0, mech: 3 }],
  ['5D’s-Zeit', { cx: 2, pw: 3, era: 3, mech: 7 }], ['Entspannt', { cx: 2.5, pw: 4, noFlood: 1 }], ['Ausgeglichen', {}],
  ['Anspruchsvoll', { cx: 4, pw: 7 }], ['Turnier', { cx: 5, pw: 10, tol: 2 }]];
const CXT = ['Wie früher: kurze Texte, wenige Effekte.', 'Einfach: einzelne Effekte, gut überschaubar.', 'Mittel: klare Kombos, noch gut zu lesen.', 'Viel Text, viele Reaktionen im gegnerischen Zug.', 'Sehr komplex: lange Kombos, ständig Effekte.'];
const PWT = ['Uralte Decks ohne starke Kombos.', 'Einfache Themendecks.', 'Solide Spaßdecks.', 'Starke Themendecks mit guten Kombos.', 'Turnierniveau.'];

let rules = { ...E.DEFAULT }, tab = 'build', texts = null, ready = false;
let deck = { name: 'Neues Deck', main: new Map(), extra: new Map() }, pins = new Set(), based = null, variant = 1, styleText = '', query = '';
let find = { q: '', fmt: '', sort: 'fit', all: false, vs: null, n: 40 }, duel = ['', ''];

// ------------------------------------------------------------ Hilfen
let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { const d = $('#dlg'); d.className = ''; d.innerHTML = `<h2>Zum Kopieren markieren</h2><textarea readonly rows="5" style="margin-top:12px">${esc(text)}</textarea><div class="dlgfoot"><button data-close>Schließen</button></div>`; if (!d.open) d.showModal(); $('textarea', d).select(); }
}
const img = c => `<img src="img/${c.id}.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
const tile = (i, n, bad, pin) => { const c = DB.cards[i]; return `<button class="card k${c.kind}${bad ? ' warn' : ''}" data-card="${i}" title="${esc(c.de)}${bad ? ' – ' + esc(bad) : ''}" aria-label="${n}× ${esc(c.de)}"><span class="nm">${esc(c.de)}</span>${img(c)}${n > 1 ? `<span class="n">${n}×</span>` : ''}${pin ? '<span class="pin">fest</span>' : ''}</button>`; };
const cover = d => [...d.extra.keys(), ...d.main.keys()].sort((a, b) => score(b) - score(a)).slice(0, 2);
const art = d => cover(d).slice(0, 1).map(i => img(DB.cards[i])).join('');
const score = i => { const c = DB.cards[i]; return c.kind ? -1 : c.atk / 1000 + Math.min(DB.idf[i], 6) / 2; };
const saveDeckState = () => store.set('deck', { name: deck.name, y: E.toYdke(deck), pins: [...pins].map(i => DB.cards[i].id), styleText });

// ------------------------------------------------------------ Regeln
function setRules(r, keepCode) {
  rules = r; const code = E.encodeRules(r);
  if (!keepCode) $('#code').value = code;
  $('#code').classList.remove('bad');
  $('#cx').value = r.cx; $('#pw').value = r.pw; $('#cx').style.setProperty('--p', (r.cx - 1) / 4 * 100 + '%'); $('#pw').style.setProperty('--p', (r.pw - 1) / 9 * 100 + '%'); $('#cxo').textContent = num(r.cx, r.cx % 1 ? 1 : 0) + ' von 5'; $('#pwo').textContent = r.pw + ' von 10';
  $('#cxt').textContent = CXT[Math.round(r.cx) - 1]; $('#pwt').textContent = PWT[Math.ceil(r.pw / 2) - 1];
  for (const k of ['era', 'ban', 'tol']) $('#' + k).value = r[k];
  for (const k of ['noHand', 'noNeg', 'noFlood']) $('#' + k).checked = !!r[k];
  $$('#mech input').forEach((e, j) => { e.checked = r.mech >> j & 1; });
  const s = [E.ERAS[r.era][1], E.BANS[r.ban], 'Genauigkeit: ' + E.TOL[r.tol].n.toLowerCase()];
  const off = E.MECH.filter((_, j) => !(r.mech >> j & 1)); if (off.length) s.push('ohne ' + off.join(', '));
  if (r.noHand) s.push('ohne Handtraps'); if (r.noNeg) s.push('ohne Annullieren'); if (r.noFlood) s.push('ohne Dauersperren');
  $('#moresum').textContent = '– ' + s.join(', ');
  $$('#presets button').forEach((b, j) => b.classList.toggle('on', E.encodeRules({ ...E.DEFAULT, ...PRESETS[j][1] }) === code));
  store.set('code', code);
  const h = new URL(location); h.hash = 'code=' + code; history.replaceState(null, '', h);
  if (ready) { find.n = 40; render(); }
}
const change = o => setRules({ ...rules, ...o });
function setupRules() {
  const opt = (id, l) => { $(id).innerHTML = l.map((n, i) => `<option value="${i}">${n}</option>`).join(''); };
  opt('#era', E.ERAS.map(e => e[1])); opt('#ban', E.BANS); opt('#tol', E.TOL.map(t => t.n));
  $('#mech').innerHTML = E.MECH.map(m => `<label class="chip"><input type="checkbox">${m}</label>`).join('');
  $('#presets').innerHTML = PRESETS.map((p, j) => `<button data-preset="${j}">${p[0]}</button>`).join('');
  $('#cx').oninput = e => change({ cx: +e.target.value }); $('#pw').oninput = e => change({ pw: +e.target.value });
  for (const k of ['era', 'ban', 'tol']) $('#' + k).onchange = e => change({ [k]: +e.target.value });
  for (const k of ['noHand', 'noNeg', 'noFlood']) $('#' + k).onchange = e => change({ [k]: +e.target.checked });
  $('#mech').onchange = () => change({ mech: $$('#mech input').reduce((m, e, j) => m | e.checked << j, 0) });
  $('#presets').onclick = e => { const p = e.target.dataset.preset; if (p) setRules({ ...E.DEFAULT, ...PRESETS[p][1] }); };
  $('#code').oninput = e => {
    const link = e.target.value.match(/code=([^&]+)/), r = E.decodeRules(link ? link[1] : e.target.value);
    if (r) { setRules(r, !link); $('#codemsg').textContent = 'Code übernommen. Ihr spielt jetzt nach denselben Regeln.'; }
    else { e.target.classList.add('bad'); $('#codemsg').textContent = 'Dieser Code ist noch unvollständig oder enthält einen Tippfehler.'; }
  };
  $('#code').onblur = e => { if (E.decodeRules(e.target.value)) e.target.value = E.encodeRules(rules); };
  $('#copycode').onclick = () => copy(`${location.origin}${location.pathname}#code=${E.encodeRules(rules)}`, 'Link mit Regelcode kopiert');
  $('#savecode').onclick = () => {
    const l = store.get('codes', []), code = E.encodeRules(rules);
    if (l.some(x => x.code === code)) return toast('Diesen Code hast du schon gespeichert.');
    const n = prompt('Name für diesen Regelcode:', `Komplexität ${num(rules.cx, rules.cx % 1 ? 1 : 0)}, Stärke ${rules.pw}`);
    if (n) { Acc.put('code', { code, name: n.slice(0, 200) }); toast('Unter „Gespeichert“ abgelegt'); if (tab === 'mine') render(); }
  };
}

// ------------------------------------------------------------ Deckanzeige
function meters(v) {
  const t = E.target(rules), m = (n, val, lo, hi, a, b, txt, ok) => { const p = x => Math.min(100, Math.max(0, (x - lo) / (hi - lo) * 100)); return `<div class="meter"><div class="t"><span>${n}</span><strong>${txt}</strong></div><div class="track"><i style="left:${p(a)}%;width:${p(b) - p(a)}%"></i><b class="${ok ? '' : 'off'}" style="left:${p(val)}%"></b></div></div>`; };
  return m('Komplexität', v.cx, 1, 5, t.cx - t.dcx, t.cx + t.dcx, num(v.cx) + ' von 5', Math.abs(v.cx - t.cx) <= t.dcx) + m('Stärke', v.pw, 0, 100, t.pw - t.dpw, t.pw + t.dpw, num(v.pw / 10) + ' von 10', Math.abs(v.pw - t.pw) <= t.dpw);
}
function verdict(d, v) {
  const p = E.deckProblems(d, rules), n = E.size(d.main), t = E.target(rules), out = [];
  if (n < 40) out.push(`Es fehlen noch ${40 - n} Karten im Main Deck.`);
  if (n > 60) out.push(`Das Main Deck hat ${n - 60} Karten zu viel.`);
  if (E.size(d.extra) > 15) out.push('Das Extra Deck hat mehr als 15 Karten.');
  if (n >= 20) {
    if (v.pw > t.pw + t.dpw) out.push('Das Deck ist stärker als vereinbart.'); if (v.pw < t.pw - t.dpw) out.push('Das Deck ist schwächer als vereinbart.');
    if (v.cx > t.cx + t.dcx) out.push('Es ist komplexer als vereinbart.'); if (v.cx < t.cx - t.dcx) out.push('Es ist einfacher als vereinbart.');
  }
  if (p.length) out.push(`Gegen den Regelcode: ${p.slice(0, 4).map(x => `${DB.cards[x.i].de} (${x.why})`).join(', ')}${p.length > 4 ? ` und ${p.length - 4} weitere` : ''}.`);
  return out.length ? `<p class="verdict bad">${esc(out.join(' '))}</p>` : '<p class="verdict good">Passt zu eurem Regelcode.</p>';
}
function zones(d, pinned = new Set()) {
  const s = E.sortDeck(d), bad = new Map(E.deckProblems(d, rules).map(p => [p.i, p.why]));
  const z = (n, m, max) => m.size ? `<div class="zone"><h3>${n} <span>${E.size(m)} ${max}</span></h3><div class="grid">${[...m].map(([i, k]) => tile(i, k, bad.get(i), pinned.has(i))).join('')}</div></div>` : '';
  return z('Main Deck', s.main, 'Karten') + z('Extra Deck', s.extra, 'von 15');
}
const exportRow = `<div class="export"><button class="primary" data-x="ydke">Für Omega kopieren</button><button data-x="omega">Kurzer Omega-Code</button><button data-x="ydk">YDK-Datei</button><button data-x="link">Deck-Link</button><button data-x="save">Speichern</button><button data-x="vs">Passende Gegner finden</button></div>`;
async function exportDeck(x, d) {
  if (!d.main.size && !d.extra.size) return toast('Das Deck ist noch leer.');
  if (x === 'ydke') copy(E.toYdke(d), 'Kopiert. In Omega als Clipboard-Deck importieren.');
  if (x === 'omega') copy(await E.toOmega(d), 'Omega-Code kopiert');
  if (x === 'link') copy(`${location.origin}${location.pathname}#code=${E.encodeRules(rules)}&deck=${encodeURIComponent(await E.toOmega(d))}`, 'Deck-Link kopiert');
  if (x === 'ydk') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([E.toYdk(d)])); a.download = (d.name || 'deck').replace(/[^\wäöüÄÖÜß -]/g, '') + '.ydk'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e3); }
  if (x === 'save') { const name = d.name.slice(0, 200); Acc.put('deck', { name, y: E.toYdke(d), code: E.encodeRules(rules) }); toast(`„${name}“ gespeichert`); }
  if (x === 'vs') { $('#dlg').close(); find = { ...find, vs: { name: d.name, ...E.rate(d) }, q: '', fmt: '', n: 40, sort: 'fit' }; go('find'); }
}
function openCard(i, editable) {
  const c = DB.cards[i], p = E.cardProblem(c, rules), d = $('#dlg'), z = c.extra ? deck.extra : deck.main, n = z.get(i) || 0;
  const typ = c.kind === 1 ? 'Zauberkarte' : c.kind === 2 ? 'Fallenkarte' : [DE[c.race] || c.race, DE[c.attr] || c.attr, c.frame.includes('link') ? 'Link ' + c.lv : c.frame.includes('xyz') ? 'Rang ' + c.lv : 'Stufe ' + c.lv, `ATK ${c.atk < 0 ? '?' : c.atk}${c.frame.includes('link') ? '' : ` / DEF ${c.def < 0 ? '?' : c.def}`}`].join(', ');
  d.className = '';
  d.innerHTML = `<div class="cardinfo"><div>${img(c)}</div><div><h2>${esc(c.de)}</h2>${c.de !== c.en ? `<p class="hint">${esc(c.en)}</p>` : ''}<p>${esc(typ)}</p>
    <p class="tx">${texts ? esc(texts[i]) : 'Text wird geladen …'}</p><p class="hint">Erschienen ${c.year}${c.gp ? `, ${c.gp} Genesys-Punkte` : ''}${p ? `. <span class="bad">Nicht im Regelcode: ${esc(p)}</span>` : ''}</p></div></div>
    <div class="dlgfoot">${editable ? `<button data-ch="1">Hinzufügen (${n})</button>${n ? `<button data-ch="-1">Entfernen</button><button data-pin>${pins.has(i) ? 'Nicht mehr festhalten' : 'Festhalten'}</button>` : ''}` : ''}<button data-close>Schließen</button></div>`;
  if (!d.open) d.showModal(); d.scrollTop = 0;
  d.onclick = e => {
    if (e.target === d || e.target.closest('[data-close]')) return d.close();
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ch) { addCard(i, +b.dataset.ch); openCard(i, true); }
    if ('pin' in b.dataset) { pins.has(i) ? pins.delete(i) : pins.add(i); saveDeckState(); render(); openCard(i, true); }
  };
  if (!texts) loadTexts().then(() => { const t = $('.tx', d); if (t && d.open) t.textContent = texts[i]; });
}
let tp; const loadTexts = () => tp ||= fetch(`data/texts.json?v=${VERSION}`).then(r => r.json()).then(t => { texts = t; }).catch(() => { tp = null; });
function addCard(i, k) {
  const c = DB.cards[i], m = c.extra ? deck.extra : deck.main, n = (m.get(i) || 0) + k;
  if (n > 3) return toast('Höchstens 3 Kopien pro Karte.');
  if (n <= 0) { m.delete(i); pins.delete(i); } else { m.set(i, n); if (k > 0) pins.add(i); }
  based = null; note = null; saveDeckState(); render();
}

// ------------------------------------------------------------ Deck bauen
const only = (m, s) => new Map([...m].filter(([i]) => s.has(i)));
let wishPins = new Set(), note = null, building = false;
async function runBuild(next) {
  if (building) return;
  const w = W.parseWish(styleText), wasFull = E.size(deck.main) >= 40;
  variant = next ? variant + 1 : 1;
  for (const i of wishPins) pins.delete(i); // Karten aus dem vorigen Wunsch sind nicht dauerhaft fest
  wishPins = new Set();
  if (!next && !wasFull) for (const i of E.all(deck)) if (!w.char || E.size(deck.main) < 20) pins.add(i);
  let start = null, src = null;
  if (w.char) {
    building = true; const b = $('#go'); if (b) { b.disabled = true; b.textContent = `Suche Decks von ${w.char[2]} …`; }
    const t = E.target(rules), l = (await L.characterDecks(w.char)).map(d => [d, E.distance(d, t) + E.deckProblems(d, rules).length * .25 - Math.log10(1 + d.views) * .35]).sort((x, y) => x[1] - y[1]).slice(0, 8);
    building = false;
    if (l.length) { src = l[(variant - 1) % l.length][0]; start = src; if (wasFull) pins = new Set(); }
    else { const k = DB.arch.indexOf(w.char[4]); if (k > 0) w.style.archs.add(k); w.style.any = true; }
  } else if (wasFull && w.changes && (!w.plan || [...E.all(deck)].every(i => pins.has(i)))) { // vorhandenes Deck umbauen
    start = { main: new Map(deck.main), extra: new Map(deck.extra) };
    if ([...E.all(deck)].every(i => pins.has(i))) pins = new Set();
  }
  const seed = { main: only(deck.main, pins), extra: only(deck.extra, pins) };
  for (const i of w.remove) { seed.main.delete(i); seed.extra.delete(i); pins.delete(i); }
  for (const [i, n] of w.add) { const m = DB.cards[i].extra ? seed.extra : seed.main; m.set(i, Math.max(n, m.get(i) || 0)); if (!pins.has(i)) wishPins.add(i); pins.add(i); }
  const r = E.build(seed, rules, w.style, variant, { start, avoid: w.remove, quota: w.quota, cx: w.cx, pw: w.pw, plan: W.planOf(w), noKinds: w.noKinds });
  const old = deck; deck = { name: deck.name, main: r.main, extra: r.extra };
  if (w.char) deck.name = `${w.char[2]}-Deck${w.changes || w.style.any ? ', angepasst' : ''}`;
  else if (!start && (deck.name === 'Neues Deck' || based)) { const f = [...pins][0]; deck.name = f !== undefined ? `Deck mit ${DB.cards[f].de}` : themeName(deck); }
  based = start && !src ? based || [] : [...new Set([src, r.baseDeck, ...(src ? [] : r.based)].filter(Boolean))].slice(0, 3);
  note = { plan: w.plan, parts: r.parts, cx: w.cx, pw: w.pw, diff: start ? difference(start, deck) : null, from: src ? src.name : 'deinem Deck' };
  saveDeckState(); if (tab !== 'build') return; render();
  if (innerWidth <= 860) $('.deckhead').scrollIntoView({ block: 'start' });
  if (!E.inBand(r, rules)) toast('Mit diesen Vorgaben komme ich nicht ganz in den Zielbereich.');
}
// ------------------------------------------------------------ KI-Hilfe
const AIMODE = [['off', 'Aus', 'Der Assistent baut allein, wie bisher.'], ['chat', 'Selbst kopieren', 'Du kopierst eine fertige Anfrage in deinen Chat und fügst die Antwort hier ein. Geht in jedem Browser.'], ['ext', 'Mit Erweiterung', 'Die Erweiterung öffnet den Chat, trägt die Anfrage ein und holt dich mit der Antwort zurück. Du klickst dort nur auf Senden und Kopieren.']];
const AIS = { chatgpt: ['ChatGPT', 'https://chatgpt.com/'], gemini: ['Gemini', 'https://gemini.google.com/app'] };
let aiMode = store.get('ai', 'off'), aiWho = store.get('aiwho', 'chatgpt'), aiOpen = false, aiSay = '', aiAnswer = '', aiExt = '', aiSame = store.get('aisame', true);
const EXT = 1.1; // neueste Fassung der Erweiterung
if (!AIMODE.some(m => m[0] === aiMode)) aiMode = 'off'; if (!AIS[aiWho]) aiWho = 'chatgpt';
const aiReady = () => E.size(deck.main) >= 40; // die KI verfeinert nur ein fertiges Deck
function aiHtml() {
  const can = aiReady(), [who, url] = AIS[aiWho], paste = `<label for="aians" class="hint">Antwort hier einfügen, dein Deck wird sofort verfeinert</label><textarea id="aians">${esc(aiAnswer)}</textarea>`;
  const body = aiMode === 'chat' ? `<div class="row"><button class="primary ainow" id="aicopy" ${can ? '' : 'disabled'}>Anfrage kopieren</button><a href="${url}" target="_blank" rel="noopener">${who} öffnen</a></div>${can ? paste : ''}`
    : aiMode === 'ext' ? aiExt ? `<div class="row"><button class="primary ainow" id="aiask" ${can ? '' : 'disabled'}>Mit ${who} verfeinern</button></div><p class="hint" id="aisay" role="status">${esc(aiSay || 'Erweiterung ist aktiv.')}</p>${parseFloat(aiExt) < EXT ? '<p class="hint">Es gibt eine neue Fassung der Erweiterung, die denselben Chat wiederverwendet: <a href="deck-balancer-erweiterung.zip" download>herunterladen</a>, den Inhalt deines Ordners damit ersetzen und auf der Erweiterungsseite des Browsers auf Neu laden klicken.</p>' : ''}`
      : `<p class="hint">Die Erweiterung ist noch nicht installiert. So geht es in Chrome, Edge und Opera am PC:</p><ol class="hint"><li><a href="deck-balancer-erweiterung.zip" download>Erweiterung herunterladen</a> und die ZIP-Datei entpacken.</li><li>Öffne <code>chrome://extensions</code> (Edge: <code>edge://extensions</code>, Opera: <code>opera://extensions</code>) und schalte den Entwicklermodus ein.</li><li>Klicke auf „Entpackte Erweiterung laden“ und wähle den entpackten Ordner.</li><li>Lade diese Seite neu.</li></ol>` : '';
  return `<section><h2>KI-Hilfe</h2><details id="aiset" ${aiOpen ? 'open' : ''}><summary>Einstellung: ${AIMODE.find(m => m[0] === aiMode)[1]}${aiMode === 'off' ? '' : ', ' + who}</summary><div class="aiopts">${AIMODE.map(m => `<label><input type="radio" name="ai" value="${m[0]}" ${m[0] === aiMode ? 'checked' : ''}><span><b>${m[1]}</b><small>${m[2]}</small></span></label>`).join('')}</div>
    ${aiMode === 'off' ? '' : `<label class="hint">Welche KI? <select id="aiwho">${Object.entries(AIS).map(([k, v]) => `<option value="${k}" ${k === aiWho ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>${aiMode === 'ext' ? `<label class="chip"><input type="checkbox" id="aisame" ${aiSame ? 'checked' : ''}>Immer denselben Chat nutzen</label>` : ''}`}</details>
    ${body}${aiMode !== 'off' && !can ? '<p class="hint">Erstelle zuerst oben ein Deck. Danach kann die KI es verfeinern.</p>' : ''}</section>`;
}
function aiPrompt() {
  return A.chatPrompt(styleText.trim(), rules, { ...deck, ...E.rate(deck) }, W.parseWish(styleText));
}
function aiTake(text) {
  try { if (!aiReady()) throw new Error('Erstelle zuerst ein Deck. Danach kann die KI es verfeinern.'); const a = A.readAnswer(text, rules); aiAnswer = ''; aiSay = 'Deck übernommen.'; aiBuild(a); if (tab !== 'build') go('build'); toast('Deck von der KI verfeinert'); return true; }
  catch (e) { aiSay = e.message; if ($('#aisay')) $('#aisay').textContent = aiSay; toast(e.message); return false; }
}
function aiBind() {
  $('#aiset').ontoggle = e => { aiOpen = e.target.open; };
  $$('[name=ai]').forEach(e => { e.onchange = () => { aiMode = e.value; aiSay = ''; store.set('ai', aiMode); viewBuild(); }; });
  if ($('#aiwho')) $('#aiwho').onchange = e => { aiWho = e.target.value; store.set('aiwho', aiWho); viewBuild(); };
  if ($('#aisame')) $('#aisame').onchange = e => { aiSame = e.target.checked; store.set('aisame', aiSame); };
  if ($('#aicopy')) $('#aicopy').onclick = () => copy(aiPrompt(), 'Anfrage kopiert. Füge sie jetzt in deinen Chat ein.');
  if ($('#aians')) $('#aians').oninput = e => { const more = e.target.value.length - aiAnswer.length; aiAnswer = e.target.value; if (/^\s*insertFromPaste/.test(e.inputType || '') || more > 60) aiTake(aiAnswer); }; // Handy-Tastaturen melden Einfügen oft als Tippen
  if ($('#aiask')) $('#aiask').onclick = async () => {
    const text = (aiSame ? 'Neue Aufgabe: Vergiss alle früheren Decks aus diesem Chat.\n\n' : '') + aiPrompt(); try { await navigator.clipboard.writeText(text); } catch { /* nur Reserve, falls das Eintragen nicht klappt */ }
    aiSay = `Mach in ${AIS[aiWho][0]} weiter: erst Senden, dann bei der Antwort Kopieren.`; $('#aisay').textContent = aiSay;
    window.postMessage({ db: 'ask', prompt: text, ai: aiWho, fresh: !aiSame }, location.origin);
  };
}
window.addEventListener('message', e => { // Nachrichten der Erweiterung
  if (e.source !== window || e.origin !== location.origin || !e.data) return;
  if (e.data.db === 'hello' && !aiExt) { aiExt = String(e.data.version); if (ready && tab === 'build' && aiMode === 'ext') viewBuild(); }
  if (e.data.db === 'answer' && ready && typeof e.data.text === 'string') outdated(e.data.text).then(old => { if (!old) aiTake(e.data.text); });
  if (e.data.db === 'failed') { aiSay = 'Die Erweiterung antwortet nicht. Lade die Seite neu.'; if ($('#aisay')) $('#aisay').textContent = aiSay; }
});
window.postMessage({ db: 'ping' }, location.origin);
function aiBuild(a) { // Vorschlag der KI übernehmen, den Rest füllt der Assistent nach euren Regeln auf
  const w = W.parseWish(styleText), had = new Set([...pins].filter(i => !wishPins.has(i)));
  if ([...E.all(deck)].every(i => pins.has(i))) had.clear();
  const r = A.buildFrom(a, w, rules, W.planOf(w), { main: only(deck.main, had), extra: only(deck.extra, had) });
  const old = deck; deck = { name: `KI: ${styleText.trim().slice(0, 40) || old.name.replace(/^KI: /, '')}`, main: r.main, extra: r.extra }; pins = had; wishPins = new Set(); based = null; variant = 1;
  note = { cx: w.cx, pw: w.pw, diff: difference(old, deck), parts: r.parts, ai: { ...a, dropped: r.dropped, out: r.out, into: r.into }, from: old.name };
  saveDeckState(); if (tab === 'build') render();
}
function difference(a, b) {
  const plus = [], minus = [];
  for (const k of ['main', 'extra']) for (const i of new Set([...a[k].keys(), ...b[k].keys()])) { const d = (b[k].get(i) || 0) - (a[k].get(i) || 0); if (d > 0) plus.push([i, d]); if (d < 0) minus.push([i, -d]); }
  return { plus, minus };
}
let noteOpen = store.get('noteopen', true);
function noteHtml() {
  if (!note) return '';
  const l = q => q.map(([i, n]) => `${n}× ${esc(DB.cards[i].de)}`).join(', '), d = note.diff; let h = '', warn = '';                // warn bleibt auch eingeklappt sichtbar
  if (note.ai) {
    if (note.ai.plan) h += `<p><strong>Plan der KI:</strong> ${esc(note.ai.plan)}</p>`;
    if (note.ai.dropped.length) h += `<p class="hint"><strong>Gestrichen:</strong> ${note.ai.dropped.map(([i, why]) => `${esc(DB.cards[i].de)} (${esc(why)})`).join(', ')}</p>`;
    if (note.ai.unknown.length) warn += `<p class="hint bad">Diese Karten gibt es nicht: ${esc(note.ai.unknown.join(', '))}. Die Plätze hat der Assistent gefüllt.</p>`;
    if (note.ai.out.length || note.ai.into.length) h += `<details><summary>An euren Regelcode angepasst: ${note.ai.out.reduce((s, x) => s + x[1], 0)} Karten der KI raus, ${note.ai.into.reduce((s, x) => s + x[1], 0)} rein</summary><p class="hint"><strong>Raus:</strong> ${l(note.ai.out) || 'keine'}</p><p class="hint"><strong>Rein:</strong> ${l(note.ai.into) || 'keine'}</p></details>`;
  }
  if (note.ai && !E.inBand(E.rate(deck), rules)) warn += '<p class="hint">Näher kommt diese Idee nicht an euren Regelcode, ohne dass sie verloren geht.</p>';
  if (note.plan) h += `<p><strong>Plan: ${esc(note.plan.name)}.</strong> ${esc(note.plan.how)}</p>`;
  for (const [t, g] of note.parts || []) if (g.length) h += `<p class="hint"><strong>${esc(t)}:</strong> ${l(g.map(i => [i, deck.main.get(i) || 0]).filter(x => x[1]))}</p>`;
  if (d) h += d.plus.length + d.minus.length ? `<details><summary>Änderungen gegenüber „${esc(note.from)}“: ${d.plus.reduce((s, x) => s + x[1], 0)} dazu, ${d.minus.reduce((s, x) => s + x[1], 0)} raus</summary>${d.plus.length ? `<p class="hint"><strong>Dazu:</strong> ${l(d.plus)}</p>` : ''}${d.minus.length ? `<p class="hint"><strong>Raus:</strong> ${l(d.minus)}</p>` : ''}</details>` : `<p class="hint">Unverändert übernommen: „${esc(note.from)}“.</p>`;
  const up = [note.pw > 0 && rules.pw < 10 && ['pw', 1, 'Stärke', rules.pw + 1], note.pw < 0 && rules.pw > 1 && ['pw', -1, 'Stärke', rules.pw - 1], note.cx > 0 && rules.cx < 5 && ['cx', .5, 'Komplexität', rules.cx + .5], note.cx < 0 && rules.cx > 1 && ['cx', -.5, 'Komplexität', rules.cx - .5]].filter(Boolean);
  if (up.length) warn += `<p class="hint">Das Deck geht jetzt bis an den Rand eures Regelcodes, damit es fair bleibt. Reicht dir das nicht, ändere den Code und schick ihn deinem Freund neu:</p><div class="row">${up.map(u => `<button data-raise="${u[0]}" data-by="${u[1]}">${u[2]} auf ${num(u[3], u[3] % 1 ? 1 : 0)} setzen</button>`).join('')}</div>`;
  return h || warn ? `<div class="note">${h ? `<details id="notebox" ${noteOpen ? 'open' : ''}><summary>Erklärung zum Deck</summary>${h}</details>` : ''}${warn}</div>` : '';
}
function themeName(d) {
  const a = new Map(); for (const [i, n] of d.main) { const k = DB.cards[i].arch; if (k) a.set(k, (a.get(k) || 0) + n); }
  const b = [...a].sort((x, y) => y[1] - x[1])[0]; return b && b[1] >= 6 ? `${DB.arch[b[0]]}-Deck` : 'Gemischtes Deck';
}
function searchCards(q) {
  q = q.toLowerCase().trim(); if (q.length < 2) return [];
  const l = [];
  for (const c of DB.cards) { const a = c.de.toLowerCase(), b = c.en.toLowerCase(), p = Math.max(a.startsWith(q) || b.startsWith(q) ? 2 : 0, a.includes(q) || b.includes(q) ? 1 : 0); if (p) l.push([c, p * 5 + (a === q || b === q ? 20 : 0) + Math.log(1 + DB.df[c.i])]); }
  return l.sort((x, y) => y[1] - x[1]).slice(0, 40).map(x => x[0]);
}
function hits() {
  const l = searchCards(query), e = $('#hits'); if (!e) return;
  e.innerHTML = l.map(c => { const p = E.cardProblem(c, rules), n = (c.extra ? deck.extra : deck.main).get(c.i) || 0; return `<div class="hit"><img src="img/${c.id}.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><button class="info" data-card="${c.i}"><b>${esc(c.de)}</b><small>${c.de !== c.en ? esc(c.en) : ''} ${p ? `<span class="why">${esc(p)}</span>` : ''}</small></button><button data-add="${c.i}" aria-label="${esc(c.de)} hinzufügen">${n ? n + '×' : '+'}</button></div>`; }).join('') || (query.trim().length > 1 ? '<p class="hint">Keine Karte gefunden. Deutsche und englische Namen funktionieren.</p>' : '');
}
function viewBuild() {
  const n = E.size(deck.main), has = n + E.size(deck.extra) > 0, v = E.rate(deck), st = W.parseWish(styleText);
  $('#main').innerHTML = `<div class="split"><div class="side">
    <section><h2>Assistent</h2><label for="style" class="hint">Beschreibe dein Wunschdeck: Figur, Spielstil oder Thema, dazu Änderungen wie „mit Spiegelkraft“, „ohne Kuriboh“, „mehr Zauberkarten“, „kein Kampfschaden“ oder „turniertauglicher“.</label>
      <textarea id="style" placeholder="z. B. das Deck von Kaiba, aber mit Spiegelkraft und mehr Zauberkarten">${esc(styleText)}</textarea><p id="understood" class="hint">${under(st)}</p>
      <div class="row"><button class="primary" id="go">${goLabel(st)}</button>${n >= 40 ? '<button id="next">Andere Variante</button>' : ''}</div></section>
    ${aiHtml()}
    <section><h2>Karten hinzufügen</h2><input type="search" id="q" placeholder="Kartenname, deutsch oder englisch" aria-label="Karte suchen" value="${esc(query)}"><div class="results" id="hits"></div></section>
    <section><h2>Deck einfügen</h2><label for="imp" class="hint">Omega-Code, YDKE, YDK-Inhalt oder Kartenliste</label><textarea id="imp"></textarea><div class="row"><button id="doimp">Einfügen</button></div></section>
  </div><div>${has ? `<div class="deckhead"><input id="dname" type="text" value="${esc(deck.name)}" aria-label="Name des Decks" maxlength="60"><div class="row"><button id="clear">Leeren</button></div></div>
    <div class="meters">${meters(v)}${verdict(deck, v)}</div>${noteHtml()}${zones(deck, pins)}${exportRow}
    <p class="hint based">Karten mit „fest“ bleiben beim Auffüllen erhalten.${based && based.length ? ` Vorbild waren echte Decks: ${based.map(d => `<a href="${esc(linkOf(d))}" target="_blank" rel="noopener">${esc(d.name)}</a>`).join(', ')}.` : ''}</p>`
    : `<div class="empty"><h2>Noch keine Karten</h2><p>Lege ein paar Lieblingskarten hinein und lass den Assistenten den Rest auffüllen. Oder beschreibe nur einen Spielstil und starte direkt.</p></div>`}</div></div>`;
  hits(); aiBind();
  if ($('#notebox')) $('#notebox').ontoggle = e => { noteOpen = e.target.open; store.set('noteopen', noteOpen); };
  $('#q').oninput = e => { query = e.target.value; hits(); };
  $('#style').oninput = e => { styleText = e.target.value; const w = W.parseWish(styleText); $('#understood').innerHTML = under(w); $('#go').textContent = goLabel(w); saveDeckState(); };
  $('#go').onclick = () => runBuild(false); if ($('#next')) $('#next').onclick = () => runBuild(true);
  if ($('#dname')) $('#dname').onchange = e => { deck.name = e.target.value.trim() || 'Neues Deck'; based = null; note = null; saveDeckState(); };
  if ($('#clear')) $('#clear').onclick = () => { if (confirm('Alle Karten aus diesem Deck entfernen?')) { deck = { name: 'Neues Deck', main: new Map(), extra: new Map() }; pins.clear(); based = null; note = null; saveDeckState(); render(); } };
  $('#doimp').onclick = async () => { try { const d = await E.parseDeck($('#imp').value); load(d, 'Importiertes Deck'); if (d.unknown.length) toast(`Nicht erkannt: ${d.unknown.slice(0, 3).join(', ')}`); } catch (e) { toast(e.message.startsWith('D') ? e.message : 'Diesen Code konnte ich nicht lesen.'); } };
}
const goLabel = w => w.char ? `${w.char[2]}-Deck ${w.changes || w.style.any ? 'anpassen' : 'holen'}` : E.size(deck.main) >= 40 ? (w.changes ? 'Deck anpassen' : 'Neu ausfüllen') : E.size(deck.main) ? 'Deck auffüllen' : 'Deck erstellen';
function under(w) {
  const n = i => esc(DB.cards[i].de), l = [];
  if (w.char) l.push(`Deck von ${esc(w.char[2])}`);
  if (w.add.size) l.push('dazu ' + [...w.add].map(([i, k]) => `${k}× ${n(i)}`).join(', '));
  if (w.remove.size) l.push('ohne ' + [...w.remove].map(n).join(', '));
  if (w.plan) l.push('Plan: ' + esc(w.plan.name));
  l.push(...w.goals.map(g => 'Ziel: ' + esc(g.name)), ...w.words, ...w.style.words.map(esc));
  return (l.length ? `Verstanden: ${l.join('; ')}.` : styleText.trim() ? 'Dazu erkenne ich nichts. Versuch es mit z. B. Kaiba, Kontrolle, Zombies oder Blue-Eyes.' : '') + (w.ignored.length ? ` <span class="bad">Nicht verstanden, bleibt ohne Wirkung: ${esc(w.ignored.map(x => `„${x}“`).join(', '))}.${aiMode === 'off' ? ' Ist das Deck erstellt, kann die KI-Hilfe weiter unten dabei helfen.' : ''}</span>` : '') + (w.unknown.length ? ` <span class="bad">Karte nicht gefunden: ${esc(w.unknown.join(', '))}.</span>` : '');
}
function load(d, name) { deck = { name: name || d.name, main: new Map(d.main), extra: new Map(d.extra) }; pins = new Set(E.all(deck)); based = null; note = null; saveDeckState(); $('#dlg').close(); go('build'); }

// ------------------------------------------------------------ Decks finden (live)
let live = null, liveKey = '', liveRun = 0, shown = [];
const aim = () => find.vs || E.target(rules);
const passes = d => (find.vs ? Math.abs(d.pw - find.vs.pw) <= 8 && Math.abs(d.cx - find.vs.cx) <= .8 : E.inBand(d, rules)) && !E.deckProblems(d, rules).length;
function viewFind() {
  $('#main').innerHTML = `<form class="filters" id="ffm"><div class="searchbox"><input type="search" id="fq" placeholder="Thema, Karte oder Deckname" aria-label="Decks suchen" value="${esc(find.q)}"><button class="primary">Suchen</button></div>
    <select id="ff" aria-label="Kategorie"><option value="">Alle Kategorien</option>${DB.formats.map((f, i) => `<option value="${i}" ${find.fmt === String(i) ? 'selected' : ''}>${esc(f.replace(' Decks', ''))}</option>`).join('')}</select>
    <select id="fs" aria-label="Sortierung"><option value="fit">Beste Passung zuerst</option><option value="views" ${find.sort === 'views' ? 'selected' : ''}>Beliebteste zuerst</option><option value="new" ${find.sort === 'new' ? 'selected' : ''}>Neueste zuerst</option></select></form>
    <div class="row"><label class="chip"><input type="checkbox" id="fa" ${find.all ? 'checked' : ''}>Auch unpassende zeigen</label><button id="rnd">Zufälliges passendes Deck</button>${find.vs ? `<button id="novs">Gegner für „${esc(find.vs.name)}“ – aufheben</button>` : ''}<span id="cnt" class="hint" role="status"></span></div><div id="decks"></div>`;
  $('#ffm').onsubmit = e => { e.preventDefault(); find.q = $('#fq').value; startSearch(); };
  $('#fq').addEventListener('search', e => { if (!e.target.value && find.q) { find.q = ''; startSearch(); } });
  $('#ff').onchange = e => { find.fmt = e.target.value; startSearch(); }; $('#fs').onchange = e => { find.sort = e.target.value; startSearch(); };
  $('#fa').onchange = e => { find.all = e.target.checked; find.n = 40; listDecks(); };
  $('#rnd').onclick = () => { const l = findDecks().filter(passes); l.length ? openDeck(l[Math.floor(Math.random() * l.length)]) : toast('Noch kein passendes Deck gefunden.'); };
  if ($('#novs')) $('#novs').onclick = () => { find.vs = null; render(); };
  clearTimeout(viewFind.t); viewFind.t = setTimeout(startSearch, live ? 350 : 0); // beim Ziehen der Regler nicht dauernd anfragen
  if (live) listDecks();
}
async function startSearch() {
  const k = JSON.stringify([find.q.trim(), find.fmt, find.sort, Math.round(aim().pw / 10)]);
  if (k === liveKey && live) return listDecks();
  liveKey = k; find.n = 40; const run = ++liveRun;
  const s = await L.search({ q: find.q, fmt: find.fmt, sort: find.sort, pw: aim().pw });
  if (run !== liveRun) return;
  live = s; loadMore(3);
}
async function loadMore(rounds) { // lädt weiter, bis genug Decks passen
  const s = live, run = liveRun; if (s.busy) return; s.busy = true;
  const before = s.decks.filter(passes).length;
  for (let j = 0; j < rounds && !s.done && (j === 0 || s.decks.filter(passes).length < before + 9); j++) { if (tab === 'find') listDecks(); await s.next(); if (run !== liveRun) break; }
  s.busy = false; if (run === liveRun && tab === 'find') listDecks();
}
function findDecks() {
  const t = aim(), off = live && !live.ok.size && live.failed.size, q = live ? live.en.toLowerCase() : '';
  let l = off ? DB.decks.filter(d => (find.fmt === '' || d.fmt === +find.fmt) && (!q || d.name.toLowerCase().includes(q) || [...E.all(d)].some(i => DB.cards[i].en.toLowerCase().includes(q)))) : live ? live.decks : [];
  if (!find.all) l = l.filter(passes);
  if (find.sort === 'new') return l;
  const k = find.sort === 'views' ? d => -d.views : d => E.distance(d, t);
  return l.map(d => [d, k(d)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
}
const linkOf = d => d.link || 'https://ygoprodeck.com/deck/' + d.url, srcOf = d => L.SOURCES[d.src || 'ygopro'];
function listDecks() {
  if (!live || !$('#decks')) return;
  const l = shown = findDecks(), off = !live.ok.size && live.failed.size && !live.busy, src = [...live.ok].map(s => L.SOURCES[s]).join(', ');
  $('#cnt').textContent = off ? 'Live-Suche gerade nicht erreichbar. Du siehst die Beispieldecks.' : `${live.busy ? 'Suche läuft … ' : ''}${l.filter(passes).length} passend von ${live.checked} live geprüften Decks${src ? ` (${src})` : ''}${live.failed.size && live.ok.size ? `. Nicht erreichbar: ${[...live.failed].map(s => L.SOURCES[s]).join(', ')}` : ''}`;
  const more = l.length > find.n || (!off && !live.done);
  $('#decks').innerHTML = (l.length ? `<div class="decks">${l.slice(0, find.n).map((d, i) => `<button class="deck" data-deck="${i}"><span class="art">${art(d)}</span><span class="lbl"><h3>${esc(d.name)}</h3><small>${esc(srcOf(d))}${d.fmt >= 0 ? ', ' + esc(DB.formats[d.fmt].replace(' Decks', '')) : ''}, von ${esc(d.user)}</small><span class="v">Stärke ${num(d.pw / 10)}<br>Komplexität ${num(d.cx)}</span>${find.all ? `<small class="${passes(d) ? 'good' : 'bad'}">${passes(d) ? 'Passt zum Regelcode' : 'Passt nicht zum Regelcode'}</small>` : ''}</span></button>`).join('')}</div>`
    : live.busy ? '<p class="loading" style="margin-top:16px">Decks werden live abgefragt und bewertet …</p>'
    : `<div class="empty" style="margin-top:14px"><h2>Noch kein passendes Deck</h2><p>Lade weitere Decks, stell die Genauigkeit unter „Weitere Regeln“ auf „Locker“ oder lass dir ein Deck bauen.</p></div>`)
    + (more ? `<p style="margin-top:16px"><button id="moredecks" ${live.busy ? 'disabled' : ''}>${live.busy ? 'Lädt …' : 'Mehr Decks laden'}</button></p>` : '');
  if ($('#moredecks')) $('#moredecks').onclick = () => { if (shown.length > find.n) { find.n += 40; listDecks(); } else { find.n += 40; loadMore(3); listDecks(); } };
}
function openDeck(d) {
  const g = $('#dlg'); g.className = 'wide';
  g.innerHTML = `<div class="deckhead"><div><h2>${esc(d.name)}</h2><p class="hint">Von ${esc(d.user)}${d.views ? `, ${d.views.toLocaleString('de-DE')} Aufrufe` : ''}. <a href="${esc(linkOf(d))}" target="_blank" rel="noopener">Original auf ${esc(srcOf(d))}</a></p></div></div><div class="meters">${meters(d)}${verdict(d, d)}</div>${zones(d)}${exportRow}<div class="dlgfoot"><button data-edit>Im Deckbau bearbeiten</button><button data-close>Schließen</button></div>`;
  if (!g.open) g.showModal(); g.scrollTop = 0;
  g.onclick = e => {
    if (e.target === g || e.target.closest('[data-close]')) return g.close();
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x) exportDeck(b.dataset.x, d);
    if ('edit' in b.dataset) load(d);
    if (b.dataset.card) { openCard(+b.dataset.card, false); $('.dlgfoot', g).insertAdjacentHTML('afterbegin', '<button data-back>Zurück zum Deck</button>'); $('[data-back]', g).onclick = ev => { ev.stopPropagation(); openDeck(d); }; }
  };
}

// ------------------------------------------------------------ Duell-Check
function viewCheck() {
  const sv = store.get('decks', []);
  const side = k => `<div><h2>${k ? 'Deck deines Freundes' : 'Dein Deck'}</h2><textarea rows="4" data-duel="${k}" aria-label="Deckcode ${k + 1}" placeholder="Omega-Code, YDKE, YDK oder Kartenliste">${esc(duel[k])}</textarea><div class="row">${deck.main.size ? `<button data-cur="${k}">Aktuelles Deck einsetzen</button>` : ''}${sv.length ? `<select data-sv="${k}" aria-label="Gespeichertes Deck" style="width:auto;max-width:220px"><option value="">Gespeichertes Deck …</option>${sv.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join('')}</select>` : ''}</div><p class="hint" id="dm${k}"></p></div>`;
  $('#main').innerHTML = `<div class="duel">${side(0)}${side(1)}</div><div id="out"></div>`;
  $$('[data-duel]').forEach(t => { t.oninput = () => { duel[+t.dataset.duel] = t.value; judge(); }; });
  $$('[data-cur]').forEach(b => { b.onclick = () => { duel[+b.dataset.cur] = E.toYdke(deck); render(); }; });
  $$('[data-sv]').forEach(s => { s.onchange = () => { if (s.value) { duel[+s.dataset.sv] = sv[s.value].y; render(); } }; });
  judge();
}
async function judge() {
  const d = await Promise.all(duel.map(async (t, k) => { let r = null, m = ''; if (t.trim()) { try { r = await E.parseDeck(t); m = `${E.size(r.main)} Karten im Main Deck, ${E.size(r.extra)} im Extra Deck${r.unknown.length ? `, ${r.unknown.length} nicht erkannt` : ''}`; } catch { m = 'Diesen Code konnte ich nicht lesen.'; } } const e = $('#dm' + k); if (e) e.textContent = m; return r; }));
  const o = $('#out'); if (!o) return;
  if (!d[0] || !d[1]) { o.innerHTML = '<div class="empty" style="margin-top:24px"><p>Setze zwei Decks ein und du siehst vor dem Duell, ob es fair wird.</p></div>'; return; }
  const [a, b] = d.map(E.rate), r = E.compare(a, b), who = a.pw > b.pw ? 'dein Deck' : 'das Deck deines Freundes';
  const bar = (n, v, m, t, c) => `<span>${n}</span><div class="${c}"><i style="width:${v / m * 100}%"></i></div><strong>${t}</strong>`;
  o.innerHTML = `<div class="outcome"><h2 class="${r.level > 1 ? 'bad' : r.level ? '' : 'good'}">${r.text}${r.level ? ` für ${who}` : ''}</h2>
    <div class="bars">${bar('Stärke, dein Deck', a.pw, 100, num(a.pw / 10), '')}${bar('Stärke, Freund', b.pw, 100, num(b.pw / 10), 'two')}${bar('Komplexität, dein Deck', a.cx, 5, num(a.cx), '')}${bar('Komplexität, Freund', b.cx, 5, num(b.cx), 'two')}</div>
    ${r.c > 1 ? '<p>Eines der Decks ist deutlich komplexer. Die Züge dauern dann unterschiedlich lang.</p>' : ''}<p class="hint">Die Werte sind eine Schätzung aus Kartentexten, Genesys-Punkten und Turnierdecks. Glück und Können zählen weiterhin.</p>
    <div class="row"><button id="match">Passende Gegner für mein Deck finden</button></div></div>`;
  $('#match').onclick = () => exportDeck('vs', { ...d[0], name: 'Dein Deck' });
}

// ------------------------------------------------------------ Account
function acctState() {
  const n = Acc.waiting();
  return Acc.problem ? `Noch nicht abgeglichen: ${Acc.problem}${n ? ` ${n === 1 ? 'Eine Änderung wartet' : n + ' Änderungen warten'} auf diesem Gerät.` : ''}` : n ? 'Wird abgeglichen …' : 'Deine Decks sind auf allen Geräten gleich, auf denen du angemeldet bist.';
}
const acctBar = () => { const a = Acc.me(); return `<div class="item acctbar"><div><strong>${a ? `Angemeldet als ${esc(a.name)}` : 'Decks auf Handy und PC'}</strong><br><small>${esc(a ? acctState() : Acc.problem || 'Melde dich auf beiden Geräten mit demselben Account an, dann siehst du überall dieselben Decks.')}</small></div><button data-acct>${a ? 'Account' : 'Anmelden'}</button></div>`; };
function setupAccount() {
  const label = () => { const a = Acc.me(), b = $('#acct'); b.textContent = a ? a.name : 'Anmelden'; b.title = a ? 'Dein Account' : ''; b.classList.toggle('in', !!a); };
  Acc.setup(store, () => { label(); if (tab === 'mine' && ready) render(); });
  label(); $('#acct').onclick = () => openAccount(); Acc.sync();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) Acc.sync(); });
  addEventListener('online', () => Acc.sync());
}
function openAccount(fresh = false) {
  const d = $('#dlg'), a = Acc.me(); d.className = '';
  d.innerHTML = a ? `<h2>${esc(a.name)}</h2><p style="margin-top:10px">${esc(acctState())}</p><p class="hint" style="margin-top:10px">Beim Abmelden verschwinden die Decks von diesem Gerät. In deinem Account bleiben sie.</p>
    <div class="dlgfoot"><button data-out>Abmelden</button><button data-erase>Account löschen</button><button data-close>Schließen</button></div>`
    : `<h2>${fresh ? 'Neuer Account' : 'Anmelden'}</h2><form class="acctform"><label>Benutzername<input type="text" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required></label>
    <label>Passwort<input type="password" name="password" autocomplete="${fresh ? 'new-password' : 'current-password'}" required></label><label class="check"><input type="checkbox" name="show">Passwort anzeigen</label>
    ${fresh ? '<p class="hint">Merke dir dein Passwort gut. Ohne E-Mail-Adresse kann es niemand zurücksetzen.</p>' : ''}${store.get('decks', []).length ? '<p class="hint">Die Decks aus diesem Browser kommen mit in den Account.</p>' : ''}<p class="bad" role="alert"></p>
    <div class="dlgfoot"><button class="primary">${fresh ? 'Account anlegen' : 'Anmelden'}</button><button type="button" data-mode>${fresh ? 'Ich habe schon einen' : 'Neuen Account anlegen'}</button><button type="button" data-close>Schließen</button></div></form>`;
  if (!d.open) d.showModal(); d.scrollTop = 0;
  d.onclick = async e => {
    if (e.target === d || e.target.closest('[data-close]')) return d.close();
    const b = e.target.closest('button'); if (!b) return;
    if ('mode' in b.dataset) { const n = $('[name=username]', d).value; openAccount(!fresh); $('[name=username]', d).value = n; }
    if ('out' in b.dataset) {
      b.disabled = true; await Acc.sync(); b.disabled = false;
      if (!Acc.me()) { d.close(); return toast(Acc.problem); } // Sitzung war schon beendet: Decks hier behalten
      if (Acc.waiting() && !confirm('Einige Änderungen sind noch nicht im Account und gehen beim Abmelden verloren. Trotzdem abmelden?')) return;
      Acc.leave(); d.close(); toast('Abgemeldet');
    }
    if ('erase' in b.dataset && confirm(`Account „${a.name}“ mit allen Decks auf dem Server löschen? Auf diesem Gerät bleiben die Decks.`)) {
      b.disabled = true; try { await Acc.erase(); d.close(); toast('Account gelöscht'); } catch (x) { b.disabled = false; toast(x.message); }
    }
  };
  const f = $('form', d); if (!f) return;
  f.show.onchange = () => { f.password.type = f.show.checked ? 'text' : 'password'; };
  f.onsubmit = async e => {
    e.preventDefault(); const go = $('.primary', f), say = $('[role=alert]', f); if (go.disabled) return; go.disabled = true; say.textContent = '';
    try { const x = await Acc.enter(fresh ? 'register' : 'login', f.username.value, f.password.value); if (f.isConnected) d.close(); toast(`Angemeldet als ${x.name}`); }
    catch (x) { say.textContent = x.message; go.disabled = false; }
  };
}

// ------------------------------------------------------------ Gespeichert
function viewMine() {
  const decks = store.get('decks', []), codes = store.get('codes', []);
  $('#main').innerHTML = `${acctBar()}<h2>Regelcodes</h2><div class="list">${codes.map((c, i) => `<div class="item"><div><strong>${esc(c.name)}</strong><br><small>${esc(c.code)}</small></div><button data-use="${i}">Verwenden</button><button data-dc="${i}">Löschen</button></div>`).join('') || '<p class="hint">Mit „Code merken“ legst du hier Regeln ab, die euch gefallen haben.</p>'}</div>
    <h2>Decks</h2><div class="list">${decks.map((d, i) => `<div class="item"><span class="art" data-art="${i}"></span><div><strong>${esc(d.name)}</strong><br><small>Gespeichert mit ${esc(d.code)}</small></div><button data-od="${i}">Öffnen</button><button data-cp="${i}">Für Omega kopieren</button><button data-dd="${i}">Löschen</button></div>`).join('') || `<p class="hint">${Acc.me() ? 'In deinem Account liegt noch kein Deck. Mit „Speichern“ unter einem Deck legst du es hier ab.' : 'Gespeicherte Decks bleiben in diesem Browser. Mit einem Account siehst du sie auch auf deinen anderen Geräten.'}</p>`}</div>`;
  $$('[data-art]').forEach(async e => { try { e.innerHTML = art(await E.parseDeck(decks[e.dataset.art].y)); } catch { /* ohne Bild */ } });
  $('#main').onclick = async e => {
    const b = e.target.closest('button'), s = b && b.dataset; if (!s || tab !== 'mine') return;
    if ('acct' in s) openAccount();
    if (s.use) { setRules(E.decodeRules(codes[s.use].code)); toast('Regelcode übernommen'); }
    if (s.od) load(await E.parseDeck(decks[s.od].y), decks[s.od].name);
    if (s.cp) copy(decks[s.cp].y, 'Kopiert. In Omega als Clipboard-Deck importieren.');
    if (s.dc && confirm(`„${codes[s.dc].name}“ löschen?`)) { Acc.remove('code', codes[s.dc].code); render(); }
    if (s.dd && confirm(`„${decks[s.dd].name}“ löschen?`)) { Acc.remove('deck', decks[s.dd].name); render(); }
  };
}

// ------------------------------------------------------------ Start
// Veraltete Seite erkennen: Läuft im Browser noch alter Code, einmal neu laden. Eine Antwort der KI geht dabei nicht verloren.
const VERSION = $('meta[name=version]')?.content || '', session = { get(k) { try { return sessionStorage.getItem('fd.' + k) || ''; } catch { return ''; } }, set(k, v) { try { sessionStorage.setItem('fd.' + k, v); return true; } catch { return false; } } };
async function outdated(answer) {
  try {
    const r = await fetch('version.json', { cache: 'no-store', signal: AbortSignal.timeout(4000) }), v = r.ok && (await r.json()).version;
    if (!v || !VERSION || v === VERSION || session.get('tried') === v || !session.set('tried', v)) return false;
    if (answer) session.set('answer', answer);
    location.reload(); return true;
  } catch { return false; }
}
let got = 0; const EXPECT = 2.0e6; // ungefähre Größe von cards.json und decks.json zusammen
async function loadJson(u) {
  const r = await fetch(u); if (!r.ok) throw 0;
  const rd = r.body.getReader(), parts = [];
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; const p = Math.min(99, Math.round(got / EXPECT * 100)); if ($('#lb')) { $('#lb').style.width = p + '%'; $('#lp').textContent = p + ' %'; } }
  return JSON.parse(await new Blob(parts).text());
}
function go(t) { tab = t; render(); if (t === 'mine') Acc.sync(); }
function render() {
  $$('[role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  if (!ready) return;
  $('#main').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
    if (s.card) openCard(+s.card, tab === 'build'); if (s.add) addCard(+s.add, 1); if (s.x) exportDeck(s.x, deck);
    if (s.raise) { change({ [s.raise]: rules[s.raise] + +s.by }); runBuild(false); } if (s.deck) openDeck(shown[+s.deck]);
  };
  const y = scrollY; ({ build: viewBuild, find: viewFind, check: viewCheck, mine: viewMine })[tab](); scrollTo(0, y);
}
$$('[role=tab]').forEach(b => { b.onclick = () => go(b.dataset.tab); });
async function readHash() {
  const h = new URLSearchParams(location.hash.slice(1).replace(/\+/g, '%2B')), d = h.get('deck'), r = E.decodeRules(h.get('code') || '');
  if (r) setRules(r);
  if (d) try { load(await E.parseDeck(d), 'Geteiltes Deck'); } catch { toast('Der Deck-Link ist beschädigt.'); }
}
(async () => {
  if (await outdated()) return;
  setupRules(); setupAccount();
  const hash = location.hash;
  setRules(E.decodeRules(store.get('code', '')) || E.DEFAULT); render();
  try {
    const [c, d] = await Promise.all(['cards', 'decks'].map(f => loadJson(`data/${f}.json?v=${VERSION}`)));
    E.init(c, d); $('#stand').textContent = ` (Stand ${new Date(c.date).toLocaleDateString('de-DE')})`;
  } catch { $('#main').innerHTML = '<div class="empty"><h2>Karten konnten nicht geladen werden</h2><p>Prüfe deine Internetverbindung und lade die Seite neu.</p></div>'; return; }
  const s = store.get('deck', null);
  if (s) styleText = s.styleText || ''; // auch ohne Karten den Wunschtext behalten
  if (s) try { const p = await E.parseDeck(s.y); deck = { name: s.name, main: p.main, extra: p.extra }; pins = new Set(s.pins.map(x => DB.byId.get(x)).filter(x => x !== undefined)); } catch { /* leeres Deck */ }
  ready = true; render();
  const late = session.get('answer'); if (late) { session.set('answer', ''); aiTake(late); }
  if (hash) { history.replaceState(null, '', hash); await readHash(); }
  addEventListener('hashchange', readHash);
  loadTexts();
})();
