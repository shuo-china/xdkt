const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {PickupFeedModel,PICKUP_FEED,pickupOpacity,pickupQuantity}=require('../assets/scripts/PickupFeedModel.ts');
const rewards=[{kind:'equipment',itemId:'wood',amount:1},{kind:'experience',amount:3800},{kind:'gold',amount:4000}];
const model=new PickupFeedModel();assert.equal(model.enqueue('kill-1',rewards),true);assert.equal(model.enqueue('kill-1',rewards),false);
model.update(.3);assert.deepEqual(model.visible.map(e=>e.reward.kind),['gold','experience','equipment']);
assert.equal(pickupQuantity(3800),'+3,800');assert.equal(pickupOpacity(.5),1);assert.equal(pickupOpacity(1.2),0);
model.update(1.3);assert.equal(model.visible.length,0);
for(const amount of [NaN,Infinity,-1,0,.5,Number.MAX_SAFE_INTEGER+1])assert.equal(model.enqueue('invalid-'+amount,[{kind:'gold',amount}]),false);
assert.equal(model.enqueue('invalid-empty',[{kind:'equipment',itemId:'',amount:1}]),false);
model.clear();assert.equal(model.enqueue('kill-1',rewards),true);
// Incoming payloads are copied: a caller mutating its award must not rewrite queued UI.
rewards[0].amount=99;assert.equal(model.pending[0].amount,1);
for(let i=0;i<120;i++)model.enqueue('burst-'+i,[{kind:'gold',amount:i+1}]);
assert.equal(model.pending.length,64);
for(let i=0;i<100;i++){model.update(.05);assert.ok(model.visible.length<=5);}
model.update(10);assert.equal(model.pending.length,0);assert.equal(model.visible.length,0);
const sample=fps=>{const m=new PickupFeedModel();m.enqueue('batch',Array.from({length:12},(_,i)=>({kind:'gold',amount:i+1})));for(let i=0;i<fps;i++)m.update(1/fps);return m.visible.map(e=>({reward:e.reward,born:e.born}));};
assert.deepEqual(sample(30),sample(120));assert.equal(PICKUP_FEED.lifetime,1.25);
console.log('PASS pickup feed: FIFO, five slots, bounded burst, deduplication, expiration, payload isolation, validation, restart and 30/120fps');
