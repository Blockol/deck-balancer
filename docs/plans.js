// Ziele und Siegpläne: Welche Karten braucht ein Wunsch wirklich? Kartennamen sind geprüft, siehe tools/test-wish.mjs.
// Gruppe: [Anzeige, gewünschte Kartenzahl, [[Karte, Kopien], …] nach Wichtigkeit, austauschbar?]
const GUARD = [['Waboku', 3], ['Threatening Roar', 3], ['Spirit Barrier', 2], ['Swords of Revealing Light', 2], ['One Day of Peace', 1], ['Thunder of Ruler', 2], ['Negate Attack', 2], ['Hallowed Life Barrier', 2], ['Boo-Boo Game', 3], ['Impenetrable Attack', 2]];

export const GOALS = [
  { id: 'nodamage', name: 'keinen Kampfschaden erhalten',
    re: /(?<![a-zäöüß])(?:(?:no|zero|kein(?:e|en|erlei)?|ohne|nie(?:mals)?|nicht)\s+(?:(?!mehr|viel)[a-zäöüß]+\s+){0,4}?(?:(?:fight|battle|combat)[\s-]*damage|kampf[\s-]*schaden|(?:life\s?points?|lebenspunkte|lp)\s+(?:[a-zäöüß]+\s+){0,3}?verlier[a-z]*)|(?:no|zero|kein(?:e|en|erlei)?|ohne)\s+(?:damage|schaden))(?:\s+(?:zu\s+)?(?:(?:be)?komm|krieg|erhalt|erleid|nehm|verlier)[a-z]*)?(?![a-zäöüß])/g,
    group: ['Kein Kampfschaden', 9, GUARD] },
];

// Siegpläne: Diese Karte gewinnt nur auf eine bestimmte Art. Andere Karten desselben Themas helfen dabei nicht.
export const PLANS = {
  'True Exodia': {
    name: 'True Exodia auf die Gegnerseite bringen',
    how: 'Du gewinnst, wenn dein Gegner True Exodia kontrolliert und sonst nur die 4 verschiedenen Arme und Beine der Verbotenen auf dem Spielfeld liegen. Andere Monster würden das verhindern, darum sind keine im Deck.',
    copies: 2,
    groups: [
      ['Arme und Beine', 4, [['Left Arm of the Forbidden One', 1], ['Right Arm of the Forbidden One', 1], ['Left Leg of the Forbidden One', 1], ['Right Leg of the Forbidden One', 1]]],
      ['Dem Gegner geben', 9, [['Give and Take', 2], ['Mystic Box', 2], ["Shien's Spy", 2], ['Foolish Burial', 1], ['Hand Destruction', 2]]],
      ['Teile aufs Feld bringen', 9, [['Stage of Destiny', 3], ['Ties of the Brethren', 2], ['Unexpected Dai', 2], ['Tri-Wight', 2], ['One for One', 1], ['Primite Howl', 2], ['Primite Lordly Lode', 2], ['Ancient Secrets', 2], ['Enchanting Fitting Room', 2]], true],
      ['Gegnerisches Feld räumen', 4, [['Raigeki', 2], ['Dark Hole', 2], ['Lightning Vortex', 2]]],
      ['Teile finden', 40, [['Upstart Goblin', 3], ['Dark Factory of Mass Production', 2], ['Card Destruction', 1], ['Jar of Greed', 3], ['Reckless Greed', 3], ['Heart of the Underdog', 2]], true],
      ['Absichern', 0, [['Mystical Space Typhoon', 3], ['Infinite Impermanence', 3], ['Forbidden Droplet', 2], ['Lightning Storm', 2], ["Harpie's Feather Duster", 1], ['Called by the Grave', 1], ['Solemn Judgment', 2], ['Evenly Matched', 2], ['Primite Drillbeam', 2]], true],
    ],
  },
};
