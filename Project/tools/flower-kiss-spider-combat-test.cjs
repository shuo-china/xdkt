const fs=require('fs'),ts=require('typescript'),assert=require('assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{mapForMonster}=require('../assets/scripts/MonsterRoster.ts');
const base=require('./fixtures/combat-arena.json'),data=require('../assets/resources/data/original.json'),catalog=require('../assets/resources/data/monster-catalog.json');
const before=JSON.stringify(base),option=catalog.monsters.find(x=>x.id==='flowerKissSpider'),map=mapForMonster(base,option),b=new Battle(data,{...map,heroSpawn:{x:0,y:0},flowerKissSpiderSpawns:[{x:1,y:0}]});assert.equal(JSON.stringify(base),before);
b.hero.hp=b.hero.maxHp=100000;b.hero.alert=0;b.hero.chase=0;b.hero.target=-1;b.hero.searchTimer=1e9;b.attackRange=[0,0];b.setInput(0,0);b.units[1].target=0;b.units[1].alert=100;
const events=[];for(let i=0;i<50;i++){b.step();events.push(...b.events.map(e=>({...e,time:b.time})));b.events.length=0;}
const attack=events.find(e=>e.type==='attack'&&e.unit===1),hit=events.find(e=>e.type==='hit'&&e.unit===1&&e.target===0);assert(attack&&hit);assert(hit.amount>0);assert.equal(hit.time-attack.time,400);assert.equal(b.units[1].unitId,610117);
console.log('PASS flower spider: immutable map selection, registered attack projectile, 400ms contact, positive damage.');
