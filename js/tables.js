// tables.js — local random tables. Rolling these in the browser (instead of
// asking the model to "be random") is what keeps ideas from converging on the
// same truck-kun + slime premise every time.

export const OPTIONS = {
  tone: [
    'Cozy slice-of-life', 'Comedy / satire', 'Epic adventure', 'Dark & grim',
    'Romance', 'Mystery', 'Political intrigue', 'LitRPG / game system', 'Wholesome found family',
  ],
  arrival: [
    'Hit by Truck-kun', 'Summoned by a desperate kingdom', 'Reincarnated as a baby',
    'Reincarnated as a monster or object', 'Trapped inside a video game',
    'Woke up as a villain in a novel', 'Fell through a portal', 'A whole office / class was summoned',
    'Died of something embarrassingly mundane', 'Accidentally sent by a clerical error in the afterlife',
  ],
  formerLife: [
    'Software developer', 'Accountant', 'ER nurse', 'Retiree', 'Line cook', 'Middle-school teacher',
    'HR manager', 'Plumber', 'Insurance claims adjuster', 'Retail night-shift manager', 'Librarian',
    'Firefighter', 'Wedding planner', 'Tax auditor', 'Customer-support rep', 'Farmer',
    'Martial-arts instructor', 'Elevator repair tech', 'Court stenographer', 'Theme-park mascot',
  ],
  cheat: [
    'Overpowered from day one', 'Useless-looking skill that is secretly broken', 'Crafting / alchemy',
    'Modern-world knowledge', 'No cheat at all', 'Monster taming', 'Skill with a ridiculous cost',
    'Can see everyone\'s stat sheet', 'Inventory / shop system', 'Time loop on death',
  ],
};

export const INGREDIENTS = {
  quirk: [
    'magic is taxed by the gram', 'the gods run the world like a homeowners association',
    'dungeons are unionized', 'dragons are an endangered, protected species',
    'every spell needs a signed permission slip', 'the demon lord is up for re-election',
    'money is made of preserved memories', 'the sun is a contractor who is behind schedule',
    'adventurers must pass a yearly performance review', 'heroes are franchised like fast food',
    'the weather is decided by a council of bickering spirits', 'all magic runs on a single, aging mana grid',
    'monsters respawn only if someone files the paperwork', 'the kingdom\'s laws are written as riddles',
    'potions expire and the expiry dates are lies', 'teleportation circles have terrible customer service',
    'every town is ruled by its oldest cat', 'mana leaks out of people who lie',
    'the world map changes every full moon', 'skills are bought and sold on a stock exchange',
  ],
  complication: [
    'a rival from their old life was also transported', 'they are being audited by a god',
    'their cheat skill has terrible patch notes', 'the prophecy was mistranslated',
    'they owe money to the guild on day one', 'their party is made of retired villains',
    'the hero they were summoned to replace is still alive and annoyed',
    'nobody in this world understands sarcasm', 'they can only use magic while telling the truth',
    'their status window is written in a language they never learned',
    'the kingdom summoned them for a job interview, not a quest', 'they are the demon lord\'s new neighbor',
    'every good deed is billed to them later', 'their familiar is smarter than them and knows it',
    'the world is a sequel and they missed the first game',
  ],
  object: [
    'a cursed stapler', 'a recipe book with one page missing', 'a sentient ledger', 'a broken pocket watch',
    'a coffee maker that brews mana', 'a lost guild badge', 'a dragon egg that might be a rock',
    'a map drawn by a liar', 'an enchanted spreadsheet', 'a bell nobody is allowed to ring',
    'a mail-order wand that arrived damaged', 'a kettle that remembers its owners',
  ],
};

export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function rollIngredients() {
  return {
    quirk: pick(INGREDIENTS.quirk),
    complication: pick(INGREDIENTS.complication),
    object: pick(INGREDIENTS.object),
  };
}
