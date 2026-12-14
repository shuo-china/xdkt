const fs=require('node:fs'),ts=require('typescript'),crypto=require('node:crypto'),assert=require('node:assert/strict');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:7}}).outputText,f);
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const {equipmentDetailSections}=require('../assets/scripts/EquipmentDetailModel.ts');
const {rollLuckAttack}=require('../assets/scripts/WeaponLuckRules.ts');
const config=require('../assets/resources/data/economy-config.json'),catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const result=[];
for(let run=1;run<=100;run++){
 let raw=null;const storage={getItem:()=>raw,setItem:(k,v)=>{raw=v;}};
 const cfg={...config,initialGrant:{...config.initialGrant,gold:1e8,yuanbao:1e6}};
 const create=()=>new EconomyStore(cfg,catalog,stones,storage,{},ECONOMY_KEY);
 const e=create(),id=e.equipped.weapon;
 assert.equal(e.ownedItem(id).name,'木剑');
 e.transaction(s=>{s.weaponLuckRng=crypto.createHash('sha256').update('xdkt-prayer-batch-v1:'+run).digest().readUInt32LE()||1;});
 const before=e.wallet;
 let tries=0,level=0;
 while(level<7){
  const receipt=e.improveWeaponLuck(id,level);level=receipt.to;tries++;
  assert.ok(tries<200000,'runaway simulation');
 }
 assert.equal(create().ownedItem(id).weaponLuck,7);
 const gold=before.gold-e.wallet.gold,diamonds=before.yuanbao-e.wallet.yuanbao;
 assert.equal(gold,tries*500);assert.equal(diamonds,tries*5);
 result.push({run,tries,gold,diamonds});
 if(run===1){
  assert.equal(e.equippedAttackLuck,7);
  const ids=e.transaction(s=>{s.experienceMilli=100000000000;return ['战神项链','王者项链','天龙项链'].map(name=>e.addInstance(s,catalog.find(i=>i.name===name).id).instanceId);});
  ids.forEach((key,i)=>{
   const item=e.ownedItem(key),sections=equipmentDetailSections(item,'legacy');
   assert.deepEqual(sections.basic.map(r=>[r.label,r.value]),[['攻击','3-'+[8,9,10][i]],['幸运','+'+[1,1,2][i]]]);
   assert.equal(sections.requiredLevel,[48,52,60][i]);assert.equal(sections.additional.length,0);
   e.equip('necklace',key);assert.equal(e.equippedAttackLuck,[8,8,9][i]);
   assert.equal(rollLuckAttack([25,100],e.equippedAttackLuck,()=>.75),i===2?100:82);
  });
  assert.equal(create().equippedAttackLuck,9);
  e.equip('necklace',null);assert.equal(e.equippedAttackLuck,7);
 }
}
const csv=['round,attempts,gold,diamonds',...result.map(({run,tries,gold,diamonds})=>[run,tries,gold,diamonds].join(','))].join('\r\n')+'\r\n';
if(process.argv[2])fs.writeFileSync(process.argv[2],csv);
const sorted=[...result].sort((a,b)=>a.tries-b.tries),total=result.reduce((n,v)=>n+v.tries,0);
console.log(JSON.stringify({n:result.length,total,mean:total/100,median:(sorted[49].tries+sorted[50].tries)/2,p90:sorted[89].tries,min:sorted[0],max:sorted[99],first:result[0]}));
