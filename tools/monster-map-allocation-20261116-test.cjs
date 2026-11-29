const fs=require('fs'),path=require('path'),assert=require('assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),{APPROVED_DISPLAY_MONSTERS}=require('../assets/scripts/MonsterRoster.ts');
const root=path.resolve(__dirname,'..'),data=require('../assets/resources/data/original.json'),catalog=require('../assets/resources/data/monster-catalog.json');
const expected={'square-forest':['deer','sheep','orc','evilCentipede'],'lost-desert':['redBoar','whiteBoar','scorpionSnake','niumoKing'],'centipede-cave':['corpseKing','steelFangSpiderNew','blackJawSpider','scorpion'],'woma-forest-temple':['womaLeader','womaGuard','womaWarlord','niutoumo','niumoGuard'],'woma-temple':['zumaStatue','zumaGuardian','bloodZombie','huangquanLeader'],'demon-dragon-wasteland':['demonDragonBladesman','demonDragonBruiser','magicDragonLord'],'scorching-canyon':[]};
const all = new Set();
for (const [name, kinds] of Object.entries(expected)) {
 const {applyConfiguredMonsterSpawns} = require('../assets/scripts/MapMonsterSpawns.ts');
 const map = applyConfiguredMonsterSpawns(require('../assets/resources/data/maps/' + name + '.json'));
 const battle = new Battle(data, map);
 const counts = {};
 for (const unit of battle.units.slice(1)) {
  const key = unit.origin.spawnId;
  counts[unit.kind] = (counts[unit.kind] || 0) + 1;
  assert(battle.canOccupy(unit.x, unit.y, unit.radius), key);
  assert(catalog.monsters.some(row => row.id === unit.kind && row.skeleton && !row.previewOnly), key);
  assert(map.fieldSpawnGround.contains(unit,unit.radius),key);
  assert(Math.hypot(unit.x - map.heroSpawn.x, unit.y - map.heroSpawn.y) >= 7, key);
  all.add(unit.kind);
 }
 assert.deepEqual(Object.keys(counts).sort(), kinds.slice().sort(), name);
 console.log(name, counts);
}
assert.deepEqual([...all].sort(), [...APPROVED_DISPLAY_MONSTERS].sort());
const ec=require('./monster-config-fixture.cjs');for(const id of ['squareForest','lostDesert','centipedeCave','womaForestTemple','womaTemple','demonDragonWasteland','scorchingCanyon'])assert(ec.normalMonsterRewards.find(x=>x.mapId===id),id);assert.equal(ec.bosses.find(b=>b.id==='B2').currentDeployedMapId,'womaForestTemple');console.log('PASS exact 24 kinds, actual Battle units, occupancy, entry spacing, resources and reward coverage');
