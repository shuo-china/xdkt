const assert=require('node:assert/strict');
const {Battle}=require('../assets/scripts/Battle.ts'),{OriginalRandom}=require('../assets/scripts/OriginalRandom.ts'),{Equipment}=require('../assets/scripts/Equipment.ts');
const data=require('../assets/resources/data/original.json'),base=require('./fixtures/combat-arena.json');
const {arenaMap}=require('../assets/scripts/ArenaMap.ts');
const rng=new OriginalRandom(1);assert.deepEqual([rng.next(),rng.next(),rng.next()],[534011718,237820880,1002897798]);
function fixture(positions=[{x:1,y:0}]){
 const b=new Battle(data,{...base,chickenSpawns:[],redSnakeSpawns:[],deerSpawns:positions});
 b.attackRange=[40,40];b.hero.hp=b.hero.maxHp=100000;b.hero.target=1;
 for(const u of b.units.slice(1)){u.hp=u.maxHp=100000;u.speed=0;u.alert=0;u.chase=100;u.target=-1;}
 return b;
}
const tick=(b,n)=>{for(let i=0;i<n;i++)b.step();};
// Input during a swing preserves the hit and facing. The latest held direction wins at unlock.
let b=fixture();
b.step();
const swingStarted=b.time;
b.setInput(1,0);
tick(b,4);
assert.equal(b.cooldowns.kaitian,0);
b.setInput(-1,0);
tick(b,6);
assert.equal(b.time-swingStarted,500);
assert.deepEqual([b.hero.x,b.hero.y,b.hero.facing,b.hero.state],[0,0,1,'attack']);
assert.equal(b.events.filter(e=>e.type==='attack-release'&&e.unit===0).length,1);
assert.equal(b.events.filter(e=>e.type==='hit'&&e.unit===0).length,1);
assert.equal(b.cooldowns.kaitian,300+20000);
b.step();
assert.equal(b.time-swingStarted,550);
assert.ok(b.hero.x<0);
assert.equal(b.hero.facing,-1);
b.setInput(0,0);
b.hero.target=1;
while(b.time<swingStarted+1000){b.step();}
assert.deepEqual(b.events.filter(e=>e.unit===0&&e.type==='attack').map(e=>e.time),[swingStarted,swingStarted+1000]);
b=fixture([{x:1,y:0},{x:3,y:0},{x:3,y:2},{x:5,y:0}]);tick(b,6);
assert.equal(b.cooldowns.kaitian,b.time+20000);
assert.deepEqual(b.events.filter(e=>e.type==='hit').map(e=>[e.target,e.amount]),[[1,98],[2,98]]);
// A dead target aborts before release; a moving living monster still takes the committed swing.
b=fixture();b.step();b.units[1].hp=0;tick(b,5);assert.equal(b.cooldowns.kaitian,0);assert.equal(b.events.filter(e=>e.type==='hit').length,0);
b=fixture();b.step();b.units[1].x=10;tick(b,6);assert.ok(b.cooldowns.kaitian>0);assert.equal(b.events.filter(e=>e.type==='hit').length,1);
// The 1.0.4 client shows the windup locally and starts its cooldown at release.
for(const ability of ['kaitian','zhuri','liehuo']){
 const online=fixture();
 online.multiplayerAuthoritative=true;
 online.enabled={kaitian:false,zhuri:false,liehuo:false};
 online.enabled[ability]=true;
 if(ability==='liehuo'){
  assert.ok(online.requestLiehuo());
  assert.equal(online.liehuoCooldown,10000);
 }
 tick(online,30);
 const releases=online.events.filter(e=>e.type==='attack-release'&&e.unit===0);
 assert.equal(releases[0].ability,ability);
 assert.ok(releases.slice(1).every(e=>e.ability==='cisha'));
 assert.equal(online.cooldowns[ability],releases[0].time+({kaitian:20000,zhuri:8000,liehuo:8000}[ability]));
 assert.equal(online.events.filter(e=>e.type==='hit'&&e.unit===0).length,0);
}
const {kaitianFacing}=require('../assets/scripts/SwordSkillEffects.ts');
for(const [x,y,bank,mirror] of [[0,1,0,1],[1,1,1,1],[1,0,2,1],[1,-1,3,1],[0,-1,4,1],[-1,-1,3,-1],[-1,0,2,-1],[-1,1,1,-1]]){
 assert.deepEqual(kaitianFacing({x,y}),{bank,mirror});
}
// Chasing a moving monster with ordinary swings must land hits instead of cancelling during windup.
{
 const chase=fixture([{x:1.4,y:0}]);chase.enabled={kaitian:false,zhuri:false,liehuo:false};chase.gongshaEnabled=false;chase.cishaEnabled=false;
 for(let i=0;i<40;i++){chase.units[1].x+=1.55*chase.stepMs/1000;chase.step();}
 assert.ok(chase.events.some(e=>e.unit===0&&e.type==='hit'&&e.target===1),'chasing a moving monster should land a hit');
 assert.equal(chase.events.filter(e=>e.unit===0&&e.type==='attack-cancel').length,0);
}
for(const [ability,expected] of [['liehuo',56],['zhuri',67],['cisha',40]]){
 b=fixture();b.gongshaEnabled=false;b.enabled={kaitian:false,zhuri:ability==='zhuri',liehuo:ability==='liehuo'};tick(b,6);
 assert.equal(b.events.find(e=>e.type==='hit')?.amount,expected,ability);
}
// A learned pierce rides one ordinary hit and uses the facing locked at attack start.
for(const facing of [1,-1])for(const learned of [false,true]){
 const line=fixture([{x:facing,y:0},{x:2.3*facing,y:0},{x:2.3*facing,y:1.5},{x:-2.3*facing,y:0},{x:6*facing,y:0}]);
 line.enabled={kaitian:false,zhuri:false,liehuo:false};line.cishaEnabled=learned;
 tick(line,6);
 const hits=line.events.filter(e=>e.type==='hit'&&e.unit===line.hero.id);
 assert.deepEqual(hits.map(e=>e.target),learned?[1,2]:[1]);
 assert.equal(line.events.find(e=>e.type==='attack'&&e.unit===line.hero.id).cishaEnabled,learned);
 if(learned){assert.equal(hits[1].ability,'cisha');assert(hits[1].amount>0);}
}
// In 1.0.4 a primary dying between release and damage cancels the piercing wave.
{
 const line=fixture([{x:1,y:0},{x:3,y:0}]);
 line.enabled={kaitian:false,zhuri:false,liehuo:false};
 line.cishaEnabled=true;
 line.step();
 line.updateCast(line.hero,line.hero.timer);
 assert.ok(line.events.some(e=>e.type==='attack-release'&&e.cishaEnabled));
 line.units[1].hp=0;
 line.updateBullet(line.bullets[0],line.stepMs);
 assert.equal(line.events.filter(e=>e.type==='hit').length,0);
 assert.ok(line.events.some(e=>e.type==='attack-cancel'));
}
// Aggregate endpoints are preserved until sampling; duplicate rings count twice.
const e=new Equipment();e.equip('weapon',{kind:'weapon',attack:[15,10]});e.equip('ringLeft',{kind:'ring',attack:[0,18]});e.equip('ringRight',{kind:'ring',attack:[0,18]});assert.deepEqual(e.range(),[45,76]);
// Same valid target survives a scan even when another target becomes closer.
b=fixture([{x:3,y:0},{x:1,y:0}]);b.scan(b.hero);assert.equal(b.hero.target,1);b.units[1].hp=0;b.scan(b.hero);assert.equal(b.hero.target,2);
// Future map boundary contract and player input take priority over auto combat.
b=fixture();b.hero.x=23.9;b.hero.y=0;b.setInput(1,0);tick(b,100);assert.ok(b.hero.x<=24-b.hero.radius);assert.equal(b.cooldowns.kaitian,0);
// No enemies does not end the sandbox. Death requires explicit restart.
b=new Battle(data,arenaMap(base,{chicken:0,deer:0,redSnake:0}));tick(b,120);assert.equal(b.result,'playing');b.hero.hp=0;b.step();assert.equal(b.result,'defeat');const time=b.time;b.step();assert.equal(b.time,time);b.restart();assert.equal(b.hero.hp,200);
// Respawn respects the deadline and creates one fresh living actor event.
b=fixture();b.hero.x=-8;b.units[1].hp=0;b.respawns.set(1,5000);tick(b,99);assert.equal(b.units[1].hp,0);b.step();assert.equal(b.units[1].hp,b.units[1].maxHp);assert.equal(b.events.filter(e=>e.type==='spawn').length,1);
console.log('PASS: C# random vectors, release/cancel, line hit geometry, multipliers, target retention, bounds, death and respawn');
// Rendering receives an explicit release only after the windup successfully completes.
b=fixture();b.step();assert.equal(b.events.filter(e=>e.type==='attack-release').length,0);
tick(b,5);assert.equal(b.events.filter(e=>e.type==='attack-release').length,1);
const release=b.events.find(e=>e.type==='attack-release');assert.equal(release.time,300);
const cd=b.cooldowns.kaitian;b.setInput(-1,0);b.step();assert.equal(b.cooldowns.kaitian,cd);
assert.equal(b.events.filter(e=>e.type==='attack-cancel').length,0);
b=fixture();b.step();b.setInput(-1,0);b.step();b.setInput(0,0);tick(b,12);
assert.deepEqual([b.hero.x,b.hero.y],[0,0]);
assert.equal(b.events.filter(e=>e.unit===0&&e.type==='attack-release').length,1);
// A committed swing against a monster lands even if the monster moves away, and neither manual movement nor automatic pursuit cuts the swing short.
for(const manual of [false,true]){
 b=fixture();b.step();b.units[1].x=5;
 if(manual)b.setInput(-1,0);
 tick(b,10);assert.equal(b.hero.state,'attack');assert.equal(b.hero.x,0);
 assert.equal(b.events.filter(e=>e.unit===0&&e.type==='hit').length,1);
 b.step();assert.equal(Math.sign(b.hero.x),manual?-1:1);
}
console.log('PASS: held direction, release before unlock, pursuit, cooldown and first legal step');

// Two equally long detours around the centre wall. The original neighbour order chooses the lower one.
{
 const grid={columns:5,rows:5,cellWidth:1,cellHeight:1,originX:0,originY:5,
  passable:['11111','11111','11011','11111','11111']};
 const battle=new Battle(data,{...base,collisionGrid:grid}),actor=battle.hero;
 Object.assign(actor,{x:1.5,y:2.5,radius:.2});
 const target={x:3.5,y:2.5},search=battle.findDetourCell.bind(battle);
 let searches=0;
 battle.findDetourCell=(...args)=>{searches++;return search(...args);};
 assert.deepEqual(battle.mapDirection(actor,target),{x:0,y:-1});
 actor.x+=.125;
 assert.deepEqual(battle.mapDirection(actor,target),{x:-.125,y:-1});
 assert.equal(searches,1);
 assert.deepEqual(battle.mapDirection(actor,{x:1.75,y:2.5}),{x:.125,y:0});
 actor.radius=.3;battle.mapDirection(actor,target);assert.equal(searches,2);
 battle.map.collisionGrid={...grid,passable:['11111','11111','11011','11011','11111']};
 assert.deepEqual(battle.mapDirection(actor,target),{x:-.125,y:1});
 assert.equal(searches,3);
}

