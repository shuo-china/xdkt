const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const {Battle}=require('../assets/scripts/Battle.ts');
const {SKILL_LIST_PREVIEW}=require('../assets/scripts/SkillListPreview.ts');
const config=require('../assets/resources/data/economy-config.json'),catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items,data=require('../assets/resources/data/original.json'),arena=require('./fixtures/combat-arena.json');
let raw=null;const storage={getItem:()=>raw,setItem:(_,v)=>raw=v};const create=()=>new EconomyStore(config,catalog,stones,storage,{},ECONOMY_KEY,()=>1762300000000);
let store=create();let state=store.snapshot;state.skills.cisha=3;raw=JSON.stringify(state);store=create();const before=store.snapshot;
assert.equal(store.level('cisha'),3);assert.throws(()=>store.upgradeSkill('cisha'),/技能不存在/);assert.deepEqual(store.snapshot,before);assert.equal(create().level('cisha'),3);
assert.deepEqual(SKILL_LIST_PREVIEW.map(x=>x.id),['gongsha','liehuo','kaitian','zhuri']);
const map={...arena,id:'noviceCamp',heroSpawn:{x:0,y:0},chickenSpawns:[],deerSpawns:[{x:1,y:0},{x:2.2,y:0}],redSnakeSpawns:[],womaLeaderSpawns:[]};
const b=new Battle(data,map);b.attachEconomy(store,map,false);b.enabled={kaitian:false,zhuri:false,liehuo:false};b.cishaEnabled=true;b.gongshaEnabled=true;b.attackRange=[40,40];b.hero.hp=b.hero.maxHp=100000;b.hero.target=1;
for(const u of b.units.slice(1)){u.hp=u.maxHp=100000;u.speed=0;u.alert=0;u.target=-1;}
for(let i=0;i<8;i++)b.step();const attacks=b.events.filter(e=>e.type==='attack'&&e.unit===0),hits=b.events.filter(e=>e.type==='hit');assert.ok(attacks.length>0);assert.ok(attacks.every(e=>e.cishaEnabled===false));assert.ok(hits.some(e=>e.target===1));assert.equal(hits.filter(e=>e.target===2).length,0);assert.equal(b.units[2].hp,100000);
console.log('PASS: old skill level retained; cisha upgrade rejected without storage changes; skill list excludes cisha; forced legacy flag produces no cisha effect or piercing hit; ordinary attack hits primary');
