// Run from any directory before build-artwork-handoff.py; no dependencies needed.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({document: {body: {dataset: {visuals: 'new'}}}});
context.window = context;
for (const file of ['constants', 'powers', 'cheats', 'cheat-balance-overrides', 'apply-cheat-balance-overrides', 'card-back-catalog-overrides', 'cosmetics', 'render']) {
  vm.runInContext(fs.readFileSync(path.join(root, `js/${file}.js`), 'utf8'), context, {filename: file});
}
const catalog = vm.runInContext(`({
  cheats: CHEATS.map(c => ({id:c.id,name:c.name,description:CHEAT_DESCRIPTIONS[c.name]||'',rarity:c.rarity,included:c.included!==false,glyph:getCheatIcon(c.name)})),
  powers: POWERS.map(p => ({id:p.id,name:p.name,description:p.description,rarity:p.rarity,included:p.included!==false,glyph:getPowerIcon(p.id)})),
  jokers: YELLOW_JOKERS,
  backs: CARD_BACK_COSMETICS,
  cards: SUITS.flatMap(suit => RANKS.map(rank => ({id:getCardId(suit,rank.r),rank:rank.r,suit,filename:getPlayingCardImagePath({suit,rank:rank.r},rank.r,'SmallCards')})))
})`, context);
fs.mkdirSync(path.join(root, 'artwork'), {recursive:true});
fs.writeFileSync(path.join(root, 'artwork/source-catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
console.log(`Exported ${catalog.cheats.length} Cheats, ${catalog.powers.length} Powers, ${catalog.jokers.length} Jokers and ${catalog.cards.length} card-state tiles.`);
