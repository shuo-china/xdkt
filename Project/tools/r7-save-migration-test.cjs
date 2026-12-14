const assert=require('node:assert/strict');
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const {EXPERIENCE_CURVE,cumulativeExperience,experienceRequired,WarriorProgression}=require('../assets/scripts/WarriorProgression.ts');
const {roleFields}=require('../assets/scripts/CloudRole.ts');
const {packPlayerSave}=require('../assets/scripts/PlayerSaveStorage.ts');
const config=require('../assets/resources/data/economy-config.json');
const bag=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
const deerExperience=require('../assets/scripts/FieldBalance.ts').FIELD_BALANCE.deer.reward.experience;

// Previous shipped level thresholds and costs, in whole XP. Wallet saves use thousandths.
const oldCurve=[[1,0,100],[15,5700,660],[30,24000,1860],[58,3456480,286700],
    [60,4040680,308500],[70,7653680,429500],[100,27092680,912500],[101,28005180,931700]];
let saved=null,writes=0,fail=false;
const disk={getItem:()=>saved,setItem:(_,v)=>{if(fail)throw Error('quota');writes++;saved=v;}};
const open=()=>new EconomyStore(config,bag,stones,disk,{},ECONOMY_KEY,()=>1700000000000);
const initial=open().snapshot;
for(const [level,priorTotal,priorCost] of oldCurve){
    for(const remainder of [0,Math.round(priorCost*373.5),priorCost*1000-1]){
        const legacy=structuredClone(initial);
        delete legacy.experienceCurve;
        legacy.experienceMilli=1000*priorTotal+remainder;
        legacy.gold=49208;legacy.yuanbao=883;legacy.vip=7;legacy.stone=6;
        legacy.skills.gongsha=4;legacy.bestiary={sheep:'collected',orc:'ready'};
        saved=JSON.stringify(legacy);const before=saved;
        fail=true;assert.throws(open,/写入失败/);assert.equal(saved,before);fail=false;
        const beforeWrites=writes,updated=open(),state=updated.snapshot;
        const expected=BigInt(1000*cumulativeExperience(level))+
            BigInt(remainder)*BigInt(experienceRequired(level))/BigInt(priorCost);
        assert.equal(state.experienceMilli,Number(expected));assert.equal(updated.characterLevel,level);
        assert.deepEqual(state,{...legacy,experienceMilli:Number(expected),experienceCurve:EXPERIENCE_CURVE,revision:legacy.revision+1});
        const after=saved;assert.deepEqual(open().snapshot,state);assert.equal(saved,after);assert.equal(writes,beforeWrites+1);
    }
}
// R7 kept the published table through level 100, then charged the historic quadratic cost.
let r7Total=5320105474;
for(let level=100;level<=3100;level++){
    const cost=100*level+100*(level-5)**2;
    if([100,101,110,3100].includes(level)){
        for(const milli of [0,Math.floor(cost*1000/3)+1,cost*1000-1]){
            const legacy={...initial,gold:928,yuanbao:37,experienceCurve:'R7',experienceMilli:r7Total*1000+milli};
            saved=JSON.stringify(legacy);
            assert.deepEqual(roleFields(packPlayerSave({[ECONOMY_KEY]:saved})),['Lv.'+level,'0','928','37']);
            const old=saved;fail=true;assert.throws(open,/写入失败/);fail=false;assert.equal(saved,old);
            const e=open(),snapshot=e.snapshot,expected=BigInt(cumulativeExperience(level))*1000n+
                BigInt(milli)*BigInt(experienceRequired(level))/BigInt(cost);
            assert.equal(e.characterLevel,level);
            assert.equal(BigInt(snapshot.experienceBase??0)*1000n+BigInt(snapshot.experienceMilli),expected);
            assert.deepEqual(e.wallet,{gold:928,yuanbao:37});
            const writeCount=writes;assert.deepEqual(open().snapshot,snapshot);assert.equal(writes,writeCount);
            const trial=new WarriorProgression({version:2,curve:'R7',totalExperience:r7Total+Math.floor(milli/1000)});
            assert.equal(trial.level,level);
            assert.equal(trial.experience,Number(BigInt(Math.floor(milli/1000))*BigInt(experienceRequired(level))/BigInt(cost)));
            assert.deepEqual(new WarriorProgression(trial.snapshot()).snapshot(),trial.snapshot());
            if(level===3100){
                assert(snapshot.experienceBase>0||expected<=BigInt(Number.MAX_SAFE_INTEGER));
                const receipt=e.claimKill('test-forest-deer',0,'squareForest','deer');
                assert.equal(receipt.experience,deerExperience);
                assert.equal(open().totalExperience,Number(expected/1000n)+deerExperience);
            }
        }
    }
    r7Total+=cost;
}
// Map the first and last fractional ticks on the archived 1–100 curve.
for(const amount of [1,5320105474*1000-1]){
    saved=JSON.stringify({...initial,experienceCurve:'R7',experienceMilli:amount});
    const level=amount===1?1:99,oldCosts=require('./fixtures/balance-r7.json').experience;
    const prefix=oldCosts.slice(0,level-1).reduce((s,c)=>s+c,0);
    const wanted=BigInt(cumulativeExperience(level))*1000n+BigInt(amount-1000*prefix)*BigInt(experienceRequired(level))/BigInt(oldCosts[level-1]);
    assert.equal(BigInt(open().snapshot.experienceMilli),wanted);
}
// R8 can store large balances as a whole-XP base plus a fractional remainder.
const archived=require('./fixtures/balance-r7.json').experience;
const previous100=archived.reduce((a,b)=>a+b,0),tail=Math.round((archived[98]-archived[88])/10);
for(const level of [99,101,4000]){
    const extra=level-100;
    const priorTotal=level<100?archived.slice(0,level-1).reduce((a,b)=>a+b,0):
        previous100+extra*archived[98]+extra*(extra+1)/2*tail;
    const priorCost=level<=99?archived[level-1]:archived[98]+(level-99)*tail;
    const fraction=BigInt(priorCost)*333n+1n,combined=BigInt(priorTotal)*1000n+fraction;
    const packed=combined<=BigInt(Number.MAX_SAFE_INTEGER)?{experienceMilli:Number(combined)}:
        {experienceBase:Number(combined/1000n),experienceMilli:Number(combined%1000n)};
    saved=JSON.stringify({...initial,experienceCurve:'R8',...packed});
    const migrated=open();
    assert.equal(migrated.characterLevel,level);
    const s=migrated.snapshot;
    assert.equal(BigInt(s.experienceBase??0)*1000n+BigInt(s.experienceMilli),
        BigInt(cumulativeExperience(level))*1000n+fraction*BigInt(experienceRequired(level))/BigInt(priorCost));
    const once=saved;assert.deepEqual(open().snapshot,s);assert.equal(saved,once);
}
console.log('PASS legacy and R7 wallets, cloud previews and trial saves preserve levels and fractions, including R8 rollover and retries');


// Reconstruct shipped R10–R14 independently from the archived baseline.
const r10Costs=[145,175,215,265,320,365,420,495,600,...require('./fixtures/balance-r9.json').experience.slice(9)];
const adjusted=new Map([
    [10,1100],[11,1250],[12,1400],[13,1550],[14,1700],
    [20,9500],[21,10200],[22,11000],[23,11800],[24,12500],
    [25,24000],[26,32000],[27,40000],[28,48000],[29,56000],
]);
const budgets=[800,2200,6000,18500,55000,160000,370000,730000,1500000,3000000,6000000,9000000,12931304,17286151,21575909,25800577,29960156,34054644,38084043,42048353];
let checkpoint=0;
for(let i=0;i<budgets.length;i++){
    const start=i===0?1:5*i,end=5*(i+1);
    const costs=Array.from({length:end-start},(_,k)=>experienceRequired(start+k));
    assert.equal(costs.reduce((a,b)=>a+b,0),budgets[i], 'segment from '+start);
    checkpoint+=budgets[i];
    assert.equal(cumulativeExperience(end),checkpoint);
    const edge=new WarriorProgression();
    edge.setTotal(checkpoint-1);
    assert.equal(edge.level,end-1);
    assert.equal(edge.grant(1).level,end);
    assert.equal(edge.experience,0);
}
assert.equal(cumulativeExperience(60),20842500);
assert.equal(cumulativeExperience(100),242583637);
let priorBase=0;
const r10Increment=Math.round((r10Costs[98]-r10Costs[88])/10);
for(let level=1;level<=7000;level++){
    const priorCost=r10Costs[level-1]??r10Costs[98]+(level-99)*r10Increment;
    if(level<10||(level>=60&&level<65)||level>=95)assert.equal(experienceRequired(level),priorCost);
    if(level>=10&&level<95)assert.ok(experienceRequired(level)>experienceRequired(level-1),'cost grows at '+level);
    if(level>=20&&level<25)assert.equal(experienceRequired(level),adjusted.get(level));
    if(level<=110||level===7000)for(const milli of [0n,BigInt(priorCost)*357n+1n,BigInt(priorCost)*1000n-1n]){
        const amount=BigInt(priorBase)*1000n+milli;
        const packed=amount<=BigInt(Number.MAX_SAFE_INTEGER)?{experienceMilli:Number(amount)}:
            {experienceBase:Number(amount/1000n),experienceMilli:Number(amount%1000n)};
        saved=JSON.stringify({...initial,experienceCurve:'R10',...packed,gold:2345,yuanbao:678,bestiary:{sheep:'collected'}});
        assert.deepEqual(roleFields(packPlayerSave({[ECONOMY_KEY]:saved})),['Lv.'+level,'0','2345','678']);
        const updated=open(),data=updated.snapshot;
        assert.equal(updated.characterLevel,level);
        assert.equal(BigInt(data.experienceBase??0)*1000n+BigInt(data.experienceMilli),
            BigInt(cumulativeExperience(level))*1000n+milli*BigInt(experienceRequired(level))/BigInt(priorCost));
        assert.deepEqual(data.equipped,initial.equipped);
        assert.deepEqual(updated.wallet,{gold:2345,yuanbao:678});
        assert.deepEqual(data.bestiary,{sheep:'collected'});
        const once=saved;assert.deepEqual(open().snapshot,data);assert.equal(saved,once);
    }
    priorBase+=priorCost;
}
// R11 was shipped in r6. Check every affected step including barely Lv25 saves.
const oldR11Costs=r10Costs.map((cost,i)=>i>=19&&i<24?[10000,11000,12000,13000,14000][i-19]:(adjusted.get(i+1)??cost));
for(const level of [19,20,21,22,23,24,25,26,30,60,100]){
    const base=BigInt(oldR11Costs.slice(0,level-1).reduce((a,b)=>a+b,0))*1000n;
    const cost=BigInt(oldR11Costs[level-1]??r10Costs[98]+r10Increment);
    for(const milli of [0n,cost*500n,cost*1000n-1n]){
        saved=JSON.stringify({...initial,experienceCurve:'R11',experienceMilli:Number(base+milli),gold:2345,yuanbao:678});
        const e=open(),s=e.snapshot;
        assert.equal(e.characterLevel,level);
        assert.equal(BigInt(s.experienceMilli),BigInt(cumulativeExperience(level))*1000n+milli*BigInt(experienceRequired(level))/cost);
        assert.deepEqual(e.wallet,{gold:2345,yuanbao:678});
    }
}
// Preserve levels and fractions from the last two curves, including extended saves.
const oldR12Costs=oldR11Costs.map((cost,i)=>i>=19&&i<24?[12000,13000,14000,15000,16000][i-19]:cost);
const oldR13Costs=r10Costs.map((cost,i)=>adjusted.get(i+1)??cost);
const oldR14Costs=[...oldR13Costs.slice(0,9),
    900,1050,1200,1350,1500,3200,3400,3700,3900,4300,...oldR13Costs.slice(19,24),
    19200,25600,32000,38400,44800,64000,69000,74000,79000,84000,135000,140000,145000,150000,160000,
    350000,380000,410000,440000,470000,680000,730000,780000,830000,880000,
    1080000,1160000,1240000,1320000,1400000,1600000,1700000,1800000,1900000,2000000,
    ...oldR13Costs.slice(59)];
for(let level=1;level<=99;level++){
    if(!((level>=40&&level<55)||(level>=65&&level<95)))assert.equal(experienceRequired(level),oldR14Costs[level-1]);
}
assert.equal(cumulativeExperience(100)-cumulativeExperience(60),221741137);
for(const [curve,oldCosts] of [['R12',oldR12Costs],['R13',oldR13Costs],['R14',oldR14Costs]])for(const level of [...Array.from({length:100},(_,i)=>i+1),7000]){
    const extra=Math.max(0,level-100);
    const base=BigInt(oldCosts.slice(0,level-1).reduce((a,b)=>a+b,0)+extra*oldCosts[98]+extra*(extra+1)/2*r10Increment)*1000n;
    const cost=BigInt(oldCosts[level-1]??oldCosts[98]+(level-99)*r10Increment);
    for(const milli of [0n,cost*333n+1n,cost*1000n-1n]){
        const n=base+milli;
        const packed=n<=BigInt(Number.MAX_SAFE_INTEGER)?{experienceMilli:Number(n)}:
            {experienceBase:Number(n/1000n),experienceMilli:Number(n%1000n)};
        saved=JSON.stringify({...initial,experienceCurve:curve,...packed,gold:2345,yuanbao:678,bestiary:{sheep:'collected'}});
        const e=open(),s=e.snapshot;
        assert.equal(e.characterLevel,level);
        assert.equal(s.experienceCurve,'R15');
        assert.equal(BigInt(s.experienceBase??0)*1000n+BigInt(s.experienceMilli),
            BigInt(cumulativeExperience(level))*1000n+milli*BigInt(experienceRequired(level))/cost);
        assert.deepEqual(e.wallet,{gold:2345,yuanbao:678});
        assert.deepEqual(s.equipped,initial.equipped);
        assert.deepEqual(s.bestiary,{sheep:'collected'});
        const once=saved;assert.deepEqual(open().snapshot,s);assert.equal(saved,once);
    }
}
console.log('PASS R15 stage totals, unchanged off-range costs and R10 through R14 save migration');
