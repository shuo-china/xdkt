const fs=require('node:fs');
const {Battle,EconomyStore,original,config,bag,stones,cumulativeExperience}=require('./growth-combat-fixture.cjs');
const checkpointDays=[15,20,25,30,35,40,50];
function replay(profile,kind,mapId,seeds=10){
    let raw=null;const e=new EconomyStore(config,bag,stones,{getItem:()=>raw,setItem:(_,v)=>{raw=v;}});
    e.transaction(s=>{s.vip=profile.vip;s.stone=profile.stone;s.experienceMilli=cumulativeExperience(profile.level)*1000;s.skills=profile.skills;});
    const items=profile.equipment.map(i=>e.projectInstance({catalogId:i.id,equipmentAffixes:i.affixes,enhancement:i.plus}));
    const wins=[],damage=[];let attempts=0;
    for(let i=0;i<seeds;i++){
        const arena={id:mapId,width:32,height:32,heroSpawn:{x:0,y:0},obstacles:[],wolfSpawns:[],seed:7753+i*7927};
        const b=new Battle(original,arena);b.attachEconomy(e,arena,false);b.applyEquipment([...items,e.stoneItem]);b.hero.hp=b.hero.maxHp;
        const enemy=b.create(1,kind,{x:1.15,y:0});b.units.push(enemy);
        let taken=0;
        while(enemy.hp&&b.hero.hp&&b.time<900000){b.step();for(const ev of b.events)if(ev.type==='hit'&&ev.target===0)taken+=ev.amount;b.events.length=0;}
        attempts++;if(!enemy.hp)wins.push(b.time/1000);damage.push(taken/(b.time/1000));
    }
    return {wins:wins.length,attempts,seconds:wins.sort((a,b)=>a-b)[Math.floor(wins.length/2)]??null,incomingDps:damage.reduce((a,b)=>a+b,0)/attempts};
}
if(require.main===module){
    const [file,output,n='32']=process.argv.slice(2);
    const accounts=fs.readFileSync(file,'utf8').trim().split('\n').map(JSON.parse)
        .filter(row=>row.route==='balanced'&&row.dayHours===4.5).sort((a,b)=>a.seed-b.seed);
    const sample=Array.from({length:+n},(_,i)=>accounts[Math.floor(i*accounts.length/+n)]);
    const rows=[];
    for(const day of checkpointDays){
        for(const account of sample){
            const profile=account.daily[day];
            rows.push({day,seed:account.seed,dragon:profile.dragon,...replay(profile,'fireDragonGod','scorchingCanyon')});
        }
    }
    fs.writeFileSync(output,JSON.stringify(rows));
}
module.exports={replay,checkpointDays};
