// Read-only catalog regression: no browser, save, or generated game state.
const assert=require('node:assert/strict');
const bag=require('../assets/resources/data/backpack-catalog.json').items;
const economy=require('../assets/resources/data/economy-config.json');
const get=id=>{const item=bag.find(i=>i.id===id);assert.ok(item,id);return item;};
const iron=get('bracelet-iron-bracelet-8x-20261030');
const gold=get('bracelet-gold-bracelet-8x-20261030');
const war=get('bracelet-war-god-bracelet-8x-20261030');
const thunder=get('bracelet-strengthened-thunder-wristguard-8x-20261030');
const dragon=get('necklace-tianlong-necklace-8x-20261103');
const warNeck=get('necklace-war-god-necklace-8x-20261103');
assert.deepEqual(gold.attack,[1,1]);assert.deepEqual(gold.attributes.defense,[0,1]);
assert.ok(gold.attack.every((n,i)=>n>=iron.attack[i]));
assert.deepEqual(war.attack,[1,5]);assert.deepEqual(war.attributes.defense,[1,2]);
assert.ok(war.attributes.defense.every((n,i)=>n>=thunder.attributes.defense[i]));
assert.deepEqual(dragon.attack,[5,11]);assert.ok(dragon.attack.every((n,i)=>n>warNeck.attack[i]));
for(const item of [gold,war,dragon]){assert.ok(economy.recycle.some(r=>r.itemId===item.id));assert.ok(economy.enhancement.baseCosts.some(r=>r.kind===item.kind&&r.tier===item.tier));}
console.log('PASS: three equipment progression corrections; IDs, price/drop references remain valid.');
