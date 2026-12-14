const assert=require('node:assert/strict'), fs=require('node:fs'), ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},
}).outputText,f);
const {rollSharedDropAffixes,sharedDropAffixBand,validFieldDropAffixes}=require('../assets/scripts/WeaponAffixes.ts');
const {EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const cfg=require('../assets/resources/data/economy-config.json');
const cat=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const stats=['attack','defense','criticalRateBps','criticalDamageBps','monsterDamageBonusBps','attackSpeedBps'];
const bands={
 入门:[1,1,50,100,130,260,80,160],成长:[1,1,70,130,170,330,100,200],
 沃玛:[1,2,80,150,200,400,130,250],祖玛:[1,2,90,180,230,460,150,290],
 赤月:[2,3,100,200,270,530,170,330],雷霆:[2,3,120,230,300,600,190,370],
 战神:[2,4,130,250,340,670,210,420],王者:[3,4,140,280,370,730,230,460],
 天龙:[3,5,150,300,400,800,250,500],
};
function draw(...seq){return ()=>{assert.ok(seq.length);return seq.shift();};}
for(const [tier,[attack,defense,cl,ch,dl,dh,bl,bh]] of Object.entries(bands)){
 assert.deepEqual(stats.map(stat=>Object.values(sharedDropAffixBand(tier,stat))),[
  [0,attack,1],[0,defense,1],[cl,ch,10],[dl,dh,10],[bl,bh,10],[bl,bh,10],
 ]);
 for(let i=0;i<stats.length;i++){
  for(const top of [false,true]){
   const line=rollSharedDropAffixes(tier,draw(.98,(i+.5)/stats.length,top?.999999:0))[0];
   const {min,max}=sharedDropAffixBand(tier,stats[i]);
   assert.deepEqual(line,{stat:stats[i],value:i<2?top?[max,max]:[0,1]:top?max:min});
  }
 }
 for(const [roll,count] of [[0,0],[.899999,0],[.90,1],[.989999,1],[.99,2],[.998999,2],[.999,3],[.999999,3]]){
  const lines=rollSharedDropAffixes(tier,draw(roll,0,0,0,.999999,0,0));
  assert.equal(lines.length,count);assert(validFieldDropAffixes(lines,tier));
  if(count>=2){
   assert.deepEqual(lines.map(line=>line.stat),Array(count).fill('attack'));
   assert.deepEqual(lines.map(line=>line.value),[[0,1],[attack,attack],[0,1]].slice(0,count));
  }
 }
}
let seed=11807;
const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2**32;};
const n=200000, counts=[0,0,0,0];
for(let i=0;i<n;i++)counts[rollSharedDropAffixes('天龙',rand).length]++;
for(const [i,p] of [.90,.09,.009,.001].entries()){
 assert(Math.abs(counts[i]/n-p)<6*Math.sqrt(p*(1-p)/n));
}
let raw=null;
const storage={getItem:()=>raw,setItem:(_,v)=>{raw=v;}};
const open=()=>new EconomyStore(cfg,cat,stones,storage,{},'test',()=>1700000000000);
const store=open(), legacy=[{stat:'attack',value:[2,2]},{stat:'defense',value:[1,2]},{stat:'criticalRateBps',value:180}];
const id=store.transaction(s=>{
 const item=store.addInstance(s,store.monsterLoot.groups['祖玛'][0]);
 item.dropAffixesV5=legacy;
 return item.instanceId;
});
assert.deepEqual(open().snapshot.instances.find(i=>i.instanceId===id).dropAffixesV5,legacy);
const sword=cat.find(i=>i.name==='天龙圣剑');
const stackId=store.transaction(s=>{
 const item=store.addInstance(s,sword.id);
 item.dropAffixesV5=[{stat:'attack',value:[1,3]},{stat:'attack',value:[2,3]}];
 return item.instanceId;
});
const stacked=open().ownedItem(stackId);
assert.deepEqual(stacked.detail.additional.map(l=>l.value),[[1,3],[2,3]]);
assert.deepEqual(stacked.attack,sword.attack.map((value,i)=>value+[3,6][i]));
for(const kind of ['deer','evilCentipede']){
 for(const [roll,count] of [[.899999,0],[.90,1],[.99,2],[.999,3]]){
  const economy=open();
  let firstAffixRoll=true;
  economy.random=(_,stream)=>{if(stream!=='dropBonusRng')return 0;if(!firstAffixRoll)return 0;firstAffixRoll=false;return roll;};
  const result=economy.claimKill('affix-rates-test-'+kind+'-'+roll,0,'squareForest',kind);
  assert(result.items.length>0,kind);
  assert.equal(economy.snapshot.instances.slice(-result.items.length)[0].dropAffixesV5.length,count,kind);
 }
}
console.log('PASS nine tier bands, exact boundaries, repeated stats, 200k rolls, legacy saves, and ordinary/BOSS drop settlement',counts);
