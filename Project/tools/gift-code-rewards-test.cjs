const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const rawConfig=require('../assets/resources/data/economy-config.json'),serverGiftCodes=require('../../server/src/data/gift-codes.json');
assert.equal(rawConfig.giftCodes,undefined,'Client economy-config.json must not bundle plaintext giftCodes');
const config={...rawConfig,giftCodes:serverGiftCodes},catalog=require('../assets/resources/data/backpack-catalog.json').items,stones=require('../assets/resources/data/recovery-stones.json').items;
const codes=Array.from({length:9},(_,i)=>'xdkt'+String(i+1).repeat(3)).concat('19950424');
const oldGiftCodes=Object.fromEntries(codes.map(code=>[code,code==='19950424'?{gold:250,yuanbao:3}:{gold:100,yuanbao:1}]));
assert.deepEqual(Object.keys(config.giftCodes).sort(),codes.slice().sort());
function storage(){let raw=null;return {getItem:()=>raw,setItem:(_,value)=>raw=value};}
const make=(cfg,s)=>new EconomyStore(cfg,catalog,stones,s,{},ECONOMY_KEY,()=>1700000000000);
const s=storage(),old=make({...config,giftCodes:oldGiftCodes},s);
assert.deepEqual(old.redeemGiftCode('XDKT111'),oldGiftCodes.xdkt111);
const pre=old.snapshot,upgraded=make(config,s);
assert.deepEqual(upgraded.snapshot,pre);
assert.throws(()=>upgraded.redeemGiftCode('xdkt111'),/已兑换/);
assert.deepEqual(upgraded.snapshot,pre);
const fresh=make(config,storage());
for(const [code,before] of Object.entries(oldGiftCodes)){
 const expected={gold:before.gold*10,yuanbao:before.yuanbao*10};
 const prior=fresh.wallet;
 assert.deepEqual(fresh.redeemGiftCode(code),expected);
 assert.deepEqual(fresh.wallet,{gold:prior.gold+expected.gold,yuanbao:prior.yuanbao+expected.yuanbao});
 assert.throws(()=>fresh.redeemGiftCode(code),/已兑换/);
}
assert.deepEqual(fresh.wallet,{gold:11500,yuanbao:120});
console.log('PASS 10 gift-code rewards x10, saved redemption remains consumed');

