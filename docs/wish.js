// Versteht Wünsche in freiem Text: Charaktere, Karten dazu oder weg, mehr Zauber, komplexer, turniertauglicher …
import { DB, KINDS, parseStyle } from './engine.js';
import { GOALS, PLANS } from './plans.js';

// [Erkennung im Text, Suchbegriff, Anzeige, Filter für Decknamen, Ersatzthema]
export const CHARS = [
  [/seto kaiba|kaiba/, 'Kaiba', 'Kaiba', /kaiba(?!.*mokuba)/i, 'Blue-Eyes', /mokuba|noah|gozaburo/i],
  [/(?:von|vom) yu-? ?gi-? ?oh!?|yami yugi|yugi(?: muto)?|muto|atem|pharao/, 'Yugi', 'Yugi', /yugi(?![\s-]*oh)|atem\b/i, 'Dark Magician', /solomon|kaiba/i],
  [/joey(?: wheeler)?|jonouchi/, 'Joey', 'Joey', /joey|jonouchi/i, 'Red-Eyes'],
  [/pegasus/, 'Pegasus', 'Pegasus', /pegasus/i, 'Toon'], [/marik(?: ishtar)?/, 'Marik', 'Marik', /marik/i, ''],
  [/bakura/, 'Bakura', 'Bakura', /bakura/i, ''], [/mai valentine|\bmai\b/, 'Mai Valentine', 'Mai', /mai /i, 'Harpie'],
  [/\bt[eé]a\b(?: gardner)?/, 'Tea Gardner', 'Téa', /t[eé]a/i, ''], [/weevil/, 'Weevil', 'Weevil', /weevil/i, ''], [/rex raptor/, 'Rex Raptor', 'Rex Raptor', /rex/i, ''],
  [/ishizu/, 'Ishizu', 'Ishizu', /ishizu/i, ''], [/jaden(?: yuki)?|judai/, 'Jaden', 'Jaden', /jaden|judai/i, 'Elemental HERO'],
  [/zane(?: truesdale)?/, 'Zane', 'Zane', /zane/i, 'Cyber Dragon'], [/chazz(?: princeton)?/, 'Chazz', 'Chazz', /chazz/i, 'Ojama'], [/aster(?: phoenix)?/, 'Aster', 'Aster', /aster /i, 'Destiny HERO'],
  [/alexis(?: rhodes)?/, 'Alexis', 'Alexis', /alexis/i, 'Cyber Angel'], [/jesse(?: anderson)?/, 'Jesse', 'Jesse', /jesse/i, 'Crystal Beast'],
  [/yusei(?: fudo)?/, 'Yusei', 'Yusei', /yusei/i, 'Synchron'], [/jack atlas/, 'Jack Atlas', 'Jack Atlas', /jack/i, 'Red Dragon Archfiend'], [/crow(?: hogan)?\b/, 'Crow Hogan', 'Crow', /crow/i, 'Blackwing'], [/akiza/, 'Akiza', 'Akiza', /akiza/i, 'Rose'],
  [/yuma(?: tsukumo)?/, 'Yuma', 'Yuma', /yuma/i, 'Utopia'], [/kite tenjo|\bkite\b/, 'Kite Tenjo', 'Kite', /kite/i, 'Galaxy'], [/\bshark\b/, 'Reginald Kastle', 'Shark', /shark|kastle/i, 'Shark'],
  [/yuya(?: sakaki)?/, 'Yuya', 'Yuya', /yuya/i, 'Odd-Eyes'], [/declan(?: akaba)?/, 'Declan', 'Declan', /declan/i, 'D/D'], [/playmaker|yusaku/, 'Playmaker', 'Playmaker', /playmaker|yusaku/i, 'Code Talker'], [/soulburner/, 'Soulburner', 'Soulburner', /soulburner/i, 'Salamangreat'],
];

const ALIAS = { 'schwarzer magier': 'Dark Magician', 'dunkler magier': 'Dark Magician', 'schwarzes magiermädchen': 'Dark Magician Girl', 'blauäugiger weißer drache': 'Blue-Eyes White Dragon', 'weißer drache mit eiskaltem blick': 'Blue-Eyes White Dragon', 'rotäugiger schwarzer drache': 'Red-Eyes Black Dragon', 'dunkles loch': 'Dark Hole', 'wiedergeburt': 'Monster Reborn', 'monsterwiedergeburt': 'Monster Reborn', 'fusion': '', 'schwerter des lichts': 'Swords of Revealing Light', 'exodia': 'Exodia the Forbidden One', 'wahre exodia': 'True Exodia', 'echte exodia': 'True Exodia', 'ra': 'The Winged Dragon of Ra', 'slifer': 'Slifer the Sky Dragon', 'obelisk': 'Obelisk the Tormentor' };
const stem = w => w.length > 4 ? w.replace(/(en|er|es|em|e|n|s)$/, '') : w;
const toks = s => s.toLowerCase().replace(/[’']s\b/g, 's').replace(/[^a-zà-ÿœ0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const ART = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'the', 'ein', 'eine', 'einen', 'einem', 'einer', 'a']);
const FILL = new Set([...ART, 'karte', 'karten', 'noch', 'auch', 'bitte', 'dazu', 'zusätzlich', 'monster', 'zauberkarte', 'fallenkarte', 'zauber', 'falle', 'mir', 'gerne', 'mein', 'meine', 'dabei', 'drin', 'x', 'mal', 'mit', 'jeweils', 'nimm', 'nehme', 'nehmen', 'tausch', 'tausche', 'bau', 'baue', 'ich', 'will', 'möchte', 'hätte', 'soll', 'sollen', 'sein', 'werden', 'wird', 'es', 'sie', 'von', 'aus', 'im', 'in']);
const PLUS = /^(mit|plus|füg|hinzu|dazu|inklusive|inkl|samt|durch|pack|leg|enthält)/, MINUS = /^(ohne|kein|entfern|raus|weg|statt|anstatt|anstelle|ersetz|streich)/;
const STOP = /^(fusion|fusionen|ritual|synchro|xyz|link|pendel|pendulum|kontrolle|control|combo|kombo|burn|karte|karten|deck|zauber|fallen?|monster|effekte?n?|drachen?|stärker|turnier\w*|änderung\w*|besonder\w*|mehr|weniger|viel\w*|friedhof|angriff|einfach\w*|komplex\w*|modern\w*|gut\w*|stark\w*|schnell\w*|cool\w*|alles?|etwas|wenig\w*|besser\w*|aggressiv\w*|spielstil|schwäch\w*|simpl\w*)$/;
const SMALL = /^(ausgelegt|basier\w*|aufgebaut|aufbau\w*|fokus\w*|schwerpunkt|spezialisiert|richtung|deck\w*|haben|hätte\w*|will|wollen|wünsche?|brauch\w*|dass?|dieses?|diese[rn]?|welche\w*|damit|dann|oder|nicht|auch|eben|halt|also|gern\w*|unbedingt|vorher|sehr|möglichst|viel\w*|spiel\w*|erstell\w*|mach\w*|geben|gibt|sind|hat|über|unter|gegen|andere\w*|theme|thema|typ|themed|with|based|want|made|that|this|kampfschaden|schaden|zauber\w*|falle\w*|monster\w*|karten?\w*|effekt\w*|änder\w*|power|stärke|kraft|vom|zum|einer|eines|jaden|yugi|kaiba|starke?\w*|komplex\w*|leicht\w*|einfach\w*|turnier\w*|kompetitiv\w*|casual|meta|entspannt\w*|schwächer|harmlos\w*|anspruchsvoll\w*|kaum|kombos?|combos?|permanente\w*|continuous|quick|play|spells?|traps?)$/;
const NUM = { ein: 0, zwei: 2, drei: 3, 1: 1, 2: 2, 3: 3, '1x': 1, '2x': 2, '3x': 3 };

function index() {
  if (DB.wish) return DB.wish;
  const m = new Map(), put = (n, i) => {
    let t = toks(n).map(stem); if (ART.has(t[0]) && t.length > 1) t = t.slice(1);
    const k = t.join(' '), o = m.get(k); if (k && (o === undefined || DB.df[i] > DB.df[o])) m.set(k, i);
  };
  for (const c of DB.cards) { put(c.en, c.i); if (c.de !== c.en) put(c.de, c.i); }
  const en = new Map(DB.cards.map(c => [c.en, c.i]));
  for (const a in ALIAS) { const k = toks(a).map(stem).join(' '); if (ALIAS[a]) m.set(k, en.get(ALIAS[a])); else m.delete(k); }
  return DB.wish = m;
}
function near(a, b, max) { // Tippfehler-Abstand mit Abbruch
  if (Math.abs(a.length - b.length) > max) return 9;
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const q = [i]; let lo = i;
    for (let j = 1; j <= b.length; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); lo = Math.min(lo, q[j]); }
    if (lo > max) return 9; p = q;
  }
  return p[b.length];
}
function guess(words) { // Teilname oder Tippfehler
  const k = words.map(stem).join(' '); if (k.length < 4) return null;
  let best = null, bv = -1;
  for (const [n, i] of index()) if ((' ' + n + ' ').includes(' ' + k + ' ')) { const v = DB.df[i] + 1 - n.length / 100; if (v > bv) { bv = v; best = i; } }
  if (best !== null) return best;
  const max = k.length > 9 ? 2 : k.length > 5 ? 1 : 0; let bd = max + 1;
  if (max) for (const [n, i] of index()) { const d = near(k, n, max); if (d < bd || (d === bd && d <= max && DB.df[i] > DB.df[best])) { bd = d; best = i; } }
  return best;
}

export function parseWish(text) {
  const w = { char: null, add: new Map(), remove: new Set(), quota: [0, 0, 0], cx: 0, pw: 0, words: [], unknown: [], goals: [], plan: null, noKinds: [], ignored: [], exact: new Set() };
  let t = ' ' + String(text || '').toLowerCase().replace(/ß/g, 'ß') + ' ';
  for (const c of CHARS) { const re = new RegExp(`(^|[^a-zäöüß])(?:${c[0].source})(?:s|’s|'s)?(?=[^a-zäöüß]|$)`); if (re.test(t)) { w.char = c; t = t.replace(new RegExp(re.source, 'g'), '$1 , '); break; } }

  for (const g of GOALS) { const c = t.replace(g.re, ' , '); if (c !== t) { w.goals.push(g); t = c; } }

  for (const k of KINDS) { const c = t.replace(new RegExp(`(?<![a-zäöüß])(?:ohne|keine?n?|without|no)\\s+(?:${k[1].source})`, 'g'), ' , '); if (c !== t) { w.noKinds.push(k); t = c; } }

  // Karten: in jedem Satzteil längste Namen zuerst, das Stichwort davor entscheidet über dazu oder weg
  const idx = index(), clean = [];
  let mode = 0, live = false;
  for (const part of t.split(/[.,;:!?\n]+|\b(?:aber|sondern|dafür|sowie|außerdem)\b/)) {
    const k = toks(part), out = []; let pend = [], n = 0, soft = 0;
    const tail = k.some(x => /^(raus|weg|entfern|streich)/.test(x)); if (tail) { mode = -1; live = true; } else if (k.some(x => /^(hinzu|dazu|rein)/.test(x))) { mode = 1; live = true; } else if (!live) mode = 0;
    const put = i => { if (mode < 0) w.remove.add(i); else { w.add.set(i, n || w.add.get(i) || 1); if (n) w.exact.add(i); } n = 0; live = true; };
    const flush = () => {
      const p = pend; pend = []; if (!p.length || !mode) { out.push(...p); return; }
      const s = p.join(' ');
      if (soft || p.length > 5 || p.some(x => STOP.test(x)) || parseStyle(s).any) { out.push(...p); live = false; return; }
      const i = guess(p); if (i !== null) put(i); else if (s.length > 3) w.unknown.push(s);
    };
    for (let a = 0; a < k.length;) {
      const x = k[a];
      if (/^(mehr|weniger|vielen?|wenig)$/.test(x)) { flush(); mode = 0; live = false; soft = 1; out.push(x); a++; continue; }
      let hit = null, len = 0;
      for (let l = Math.min(9, k.length - a); l > 0 && hit === null; l--) {
        const q = k.slice(a, a + l), i = idx.get(q.map(stem).join(' '));
        if (i !== undefined && (l > 1 ? q.join('').length > 6 && !(ART.has(q[0]) && l === 2 && STOP.test(q[1])) : mode && live !== false && !STOP.test(x) && !FILL.has(x))) { hit = i; len = l; }
      }
      if (hit !== null) { flush(); put(hit); a += len; continue; }
      if (MINUS.test(x)) { flush(); mode = -1; live = true; soft = 0; } else if (PLUS.test(x)) { flush(); mode = 1; live = true; soft = 0; }
      else if (x === 'und' || x === 'oder') { flush(); if (soft) { mode = 1; live = true; } }
      else if (x in NUM) { flush(); n = NUM[x]; }
      else if (FILL.has(x)) out.push(x);
      else if (mode && live) pend.push(x); else out.push(x);
      a++;
    }
    flush(); clean.push(out.join(' ')); live = false; mode = 0;
  }
  for (const i of w.remove) w.add.delete(i);
  for (const i of w.add.keys()) { const p = PLANS[DB.cards[i].en]; if (p) { w.plan = { ...p, card: i }; if (!w.exact.has(i)) w.add.set(i, p.copies); break; } }

  // Mengen und Niveau
  for (const m of t.matchAll(/\b(mehr|vielen?|weniger|wenig|kaum)\b((?:(?!\b(?:mehr|vielen?|weniger|wenig|kaum|aber|mit|ohne)\b)[^.,;])*)/g)) {
    const d = /mehr|viele/.test(m[1]) ? 1 : -1, s = m[2], more = d > 0 ? 'mehr ' : 'weniger ';
    if (/zauber|spell|magiekart/.test(s)) { w.quota[1] += 5 * d; w.words.push(more + 'Zauber'); }
    if (/falle|trap/.test(s)) { w.quota[2] += 5 * d; w.words.push(more + 'Fallen'); }
    if (/monster/.test(s)) { w.quota[0] += 5 * d; w.words.push(more + 'Monster'); }
    if (/effekt|kombo|combo|komplex/.test(s)) w.cx = d;
    if (/power|stärke|kraft/.test(s)) w.pw = d;
  }
  if (/komplexer|komplizierter|anspruchsvoller|effektreich/.test(t)) w.cx = 1;
  if (/einfacher|simpler|unkomplizierter|leichter/.test(t)) w.cx = -1;
  if (/turnier|kompetitiv|stärker|besser|mächtiger|\bmeta\b|tournament/.test(t)) w.pw = 1;
  if (/schwächer|harmloser|entspannter|casual/.test(t)) w.pw = -1;
  if (w.cx) w.words.push(w.cx > 0 ? 'mehr Effekte' : 'einfacher'); if (w.pw) w.words.push(w.pw > 0 ? 'stärker' : 'schwächer');

  w.style = parseStyle(clean.join(' ').replace(/\b(mehr|weniger|viele)\b[^.,;]*?\b(kombos?|combos?|fallen|fallenkarten)\b/g, ' '));
  if (w.noKinds.length) w.words.push(...w.noKinds.map(k => 'ohne ' + k[2]));
  // Ehrlich sagen, welche Wörter keine Wirkung haben
  const known = (w.style.words.join(' ') + w.style.seen).toLowerCase();
  if (!w.plan) w.ignored = [...new Set(clean.join(' ').split(' '))].filter(x => x.length > 3 && !FILL.has(x) && !STOP.test(x) && !SMALL.test(x) && !known.includes(x) && !parseStyle(x).any && !KINDS.some(k => k[1].test(x)));
  const theme = w.style.races.size + w.style.archs.size + w.style.attrs.size;
  w.changes = w.noKinds.length > 0 || (w.style.kinds.length > 0 && !theme) || w.add.size + w.remove.size + Math.abs(w.cx) + Math.abs(w.pw) + w.quota.filter(Boolean).length + w.goals.length > 0;
  w.any = !!w.char || w.changes || w.style.any;
  return w;
}

/** Kartengruppen und verbotene Karten für den Deckbau, abgeleitet aus Siegplan und Zielen. */
export function planOf(w) {
  const goals = w.goals.map(g => g.group), p = w.plan;
  if (!p) return goals.length ? { groups: goals, only: false, skip: new Set() } : null;
  const arch = DB.cards[p.card].arch, groups = [...p.groups.slice(0, 3), ...goals, ...p.groups.slice(3)], names = new Set(groups.flatMap(g => g[2].map(x => x[0])));
  return { groups, only: true, skip: new Set(DB.cards.filter(c => c.arch === arch && !names.has(c.en) && !w.add.has(c.i)).map(c => c.i)) };
}
