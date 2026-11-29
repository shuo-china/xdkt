const fs=require('fs'),path=require('path'),assert=require('assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {approvedDisplayMap,APPROVED_DISPLAY_MONSTERS}=require('../assets/scripts/MonsterRoster.ts');
const {arenaMap}=require('../assets/scripts/ArenaMap.ts');
const catalog=require('../assets/resources/data/monster-catalog.json').monsters;
const expected=['deer','evilCentipede','sheep','scorpionSnake','redBoar','whiteBoar','magicDragonLord','womaLeader','demonDragonBladesman','zumaGuardian','zumaStatue','orc','niumoKing','bloodZombie','demonDragonBruiser','scorpion','huangquanLeader','womaGuard','womaWarlord','steelFangSpiderNew','blackJawSpider','corpseKing','niutoumo','niumoGuard'];
assert.deepEqual(APPROVED_DISPLAY_MONSTERS,expected);
assert.deepEqual(catalog.filter(m=>m.skeleton&&expected.includes(m.id)).map(m=>m.id),expected);
const dir=path.join(__dirname,'../assets/resources/data/maps');let removed=0,retained=0;
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.json'))){
 const original=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')), before=JSON.stringify(original), result=approvedDisplayMap(original);
 for(const [key,value] of Object.entries(original))if(key.endsWith('Spawns')&&Array.isArray(value)){
  if(expected.includes(key.slice(0,-6))){assert.deepEqual(result[key],value,`${f}:${key}`);retained+=value.length;}
  else{assert.deepEqual(result[key],[],`${f}:${key}`);removed+=value.length;}
 }
 assert.equal(JSON.stringify(original),before,`${f} source mutation`);
 const arena=arenaMap(original,{chicken:2,deer:2,redSnake:2});assert.equal(arena.chickenSpawns.length,0);assert.equal(arena.redSnakeSpawns.length,0);assert.equal(arena.deerSpawns.length,2);
}
console.log(`PASS: ${expected.length} test monsters, map spawn filtering (${retained} kept, ${removed} removed), source immutability and arena regeneration`);
