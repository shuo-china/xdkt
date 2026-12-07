const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),{Battle}=require('../assets/scripts/Battle.ts'),{Equipment}=require('../assets/scripts/Equipment.ts');
const data=require('../assets/resources/data/original.json'),map=require('./fixtures/combat-arena.json'),bag=require('../assets/resources/data/backpack-catalog.json');
const presentationFields=new Set(['texture','width','height','displayRotation','displayOffset','displayOffsetAdjustment','displayScale','iconCanvasSize','dropIconScale','attack','attributes']);
// Wear levels are maintained in the game catalog separately from the original necklace art receipts.
const gameplayFields=i=>Object.fromEntries(Object.entries(i).filter(([k])=>!['requiredLevel','tier','legacyAffixTier'].includes(k)&&!presentationFields.has(k)));
const necklaces=require('../art-source/accessories/necklaces-active.json').sources.map(p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8')).item).filter(item=>item.name!=='强化雷霆项链');
assert.equal(bag.items.length,62);assert.equal(bag.items.filter(x=>x.kind==='weapon').length,18);assert.deepEqual(bag.items.filter(x=>x.kind==='necklace').map(gameplayFields),necklaces.map(i=>gameplayFields(i.name==='蓝色翡翠项链'?{...i,name:'蓝翡翠项链'}:i)));assert.ok(!bag.items.some(x=>/热血|皓月|皓天|神龙/.test(x.name)));
const eq=new Equipment();eq.equip('ringLeft',{kind:'ring',attack:[0,18]});eq.equip('ringRight',{kind:'ring',attack:[0,18]});assert.deepEqual(eq.range(),[30,66]);assert.throws(()=>eq.equip('weapon',{kind:'ring'}));
const b=new Battle(data,map);b.hero.hp=b.hero.maxHp=100000;b.attackRange=[40,40];for(let i=0;i<650;i++)b.step();assert.equal(b.result,'playing');assert.ok(b.events.some(e=>e.type==='spawn'));assert.ok(b.events.some(e=>e.type==='hit'&&e.ability==='kaitian'&&e.amount===98));assert.ok(b.events.some(e=>e.type==='hit'&&e.ability==='zhuri'&&e.amount===67));
const a=new Battle(data,map),c=new Battle(data,map);for(let i=0;i<100;i++){a.step();c.step();}assert.deepEqual(a.snapshot(),c.snapshot());b.restart();assert.equal(b.time,0);assert.deepEqual(b.cooldowns,{kaitian:0,zhuri:0,liehuo:0});
console.log('PASS: catalog, slots, attack range, active damage, respawn, replay and restart');
require('./combat-test.cjs');
require('./field-terrain-regression-test.cjs');
require('./monster-local-spawn-test.cjs');
require('./field-random-respawn-test.cjs');
require('./monster-attack-movement-test.cjs');
require('./popup-state-test.cjs');
require('./equipment-detail-test.cjs');
require('./scene-modal-layout-test.cjs');
require('./backpack-test.cjs');
require('./backpack-subject-layout-test.cjs');

require('./equipment-drop-test.cjs');
require('./display-scale-test.cjs');

require('./pickup-feed-test.cjs');
require('./recovery-stones-test.cjs');
require('./character-panel-test.cjs');
require('./character-attributes-test.cjs');

require('./warrior-formulas-test.cjs');
require('./economy-test.cjs');
require('./monster-bestiary-test.cjs');
require('./field-maturity-test.cjs');
require('./skill-learning-prices-test.cjs');
require('./player-save-test.cjs');
require('./r7-save-migration-test.cjs');
require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'cloud-save-test.cjs')],{stdio:'inherit'});
require('./resource-reset-test.cjs');
require('./equipment-shop-test.cjs');
require('./enhancement-unlimited-test.cjs');
require('./world-map-portrait-test.cjs');
require('./world-map-arrival-test.cjs');
require('./random-scroll-test.cjs');
require('./starter-forest-meadow-test.cjs');
require('./monster-field-navigation-test.cjs');
require('./field-passage-test.cjs');
require('./auto-battle-test.cjs');
require('./minimap-navigation-test.cjs');
require('./equipment-attributes-20261116-test.cjs');
require('./equipment-drop-attributes-test.cjs');
require('./weapon-affixes-test.cjs');
require('./equipment-drop-tables-20261116-test.cjs');

require('./monster-balance-20261116-test.cjs');
require('./field-boss-spawns-test.cjs');
require('./field-monster-density-test.cjs');

require('./monster-rewards-20261116-test.cjs');
require('./deer-antler-strike-test.cjs');
require('./popup-components-test.cjs');
