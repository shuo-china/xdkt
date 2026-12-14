const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {Battle}=require('../assets/scripts/Battle.ts');
const data=require('../assets/resources/data/original.json');
function encounter(offset,retreat=false){
    const heroSpawn={x:0,y:0},arena={id:'deer-check',width:48,height:48,heroSpawn,deerSpawns:[offset],wolfSpawns:[],obstacles:[],seed:31};
    const battle=new Battle(data,arena),deer=battle.units[1];
    deer.speed=battle.hero.speed=0;deer.hp=deer.maxHp=battle.hero.hp=battle.hero.maxHp=100000;
    for(let tick=0;tick<180;tick++){
        battle.step();
        if(retreat&&deer.castPhase==='windup')battle.hero.x=-3;
    }
    return battle.events.filter(event=>event.unit===deer.id);
}
for(const direction of [[1,0],[-1,0],[0,1],[.6,.8]]){
    const at=distance=>({x:direction[0]*distance,y:direction[1]*distance});
    const events=encounter(at(1.299)),attacks=events.filter(event=>event.type==='attack'),hits=events.filter(event=>event.type==='hit');
    assert.equal(attacks.length,3);assert.equal(hits.length,attacks.length);
    hits.forEach((hit,index)=>assert.equal(hit.time-attacks[index].time,400));
    for(let i=1;i<attacks.length;i++)assert.equal(attacks[i].time-attacks[i-1].time,3550);
    for(const distance of [1.301,2.15])assert(!encounter(at(distance)).some(event=>['attack','hit'].includes(event.type)));
}
const retreat=encounter({x:1.2,y:0},true);assert.equal(retreat.filter(event=>event.type==='attack').length,1);assert.equal(retreat.filter(event=>event.type==='hit').length,1);
const pursuit=new Battle(data,{id:'deer-pursuit',width:40,height:40,heroSpawn:{x:0,y:0},deerSpawns:[{x:2.15,y:0}],wolfSpawns:[],obstacles:[],seed:12});
const deer=pursuit.units[1];pursuit.hero.speed=0;deer.hp=deer.maxHp=100000;pursuit.hero.hp=pursuit.hero.maxHp=100000;
while(!pursuit.events.some(event=>event.type==='attack'&&event.unit===deer.id)&&pursuit.time<4000)pursuit.step();
const first=pursuit.events.find(event=>event.type==='attack'&&event.unit===deer.id);
assert(first&&deer.x>1.2&&deer.x<=1.30);const planted=deer.x;
for(let tick=0;tick<18;tick++)pursuit.step();
const contact=pursuit.events.filter(event=>event.type==='hit'&&event.unit===deer.id);
assert.equal(contact.length,1);assert.equal(contact[0].time-first.time,400);assert.equal(deer.x,planted);
console.log('PASS: deer closes to 1.30 units, 400 ms committed contact, 3550 ms between arena strikes');
