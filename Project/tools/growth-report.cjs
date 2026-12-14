// Generate the audit tables from the release configuration and a complete seeded campaign.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {maps}=require('./growth-campaign.cjs');
const {Battle,original,EconomyStore,config,bag,stones}=require('./growth-combat-fixture.cjs');
const {equipmentAffixBand,EQUIPMENT_AFFIX_COUNT_THRESHOLDS}=require('../assets/scripts/WeaponAffixes.ts');
const {checkpointDays}=require('./growth-duels.cjs');
const {enhancementTerms}=require('../assets/scripts/EquipmentEnhancementRules.ts');
const {REVIVAL_COST}=require('../assets/scripts/EconomyStore.ts');
const {gongshaAttackBonus}=require('../assets/scripts/SkillConfig.ts');
const world=require('../assets/resources/data/mengzhong-world-map.json');
const directory=process.argv[2];
const accounts=fs.readFileSync(path.join(directory,'campaigns.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
const duels=JSON.parse(fs.readFileSync(path.join(directory,'duels.json'),'utf8'));
const duelSamples=48;
assert.equal(accounts.length,960);
assert.equal(duels.length,duelSamples*checkpointDays.length);
const store=new EconomyStore(config,bag,stones,{getItem:()=>null,setItem:()=>{}});
const parts=[];
const kindNames={weapon:'武器',outfit:'衣服',necklace:'项链',bracelet:'手镯',ring:'戒指'};
const statNames={attack:'攻击',defense:'防御',maxHp:'生命',criticalRateBps:'暴击率',criticalDamageBps:'暴击伤害',attackSpeedBps:'攻速',monsterDamageBonusBps:'对怪增伤'};
const mapNames=['试炼场（森林）','蜈蚣洞','迷失沙漠／石墓','沃玛','祖玛','魔龙','火龙'];
const routes={balanced:'均衡养成',vip:'优先 VIP',enhance:'优先主武器',patrol:'主动巡刷首领',auto:'低干预挂机'};
const med=values=>{const a=values.slice().sort((a,b)=>a-b),n=a.length;return n?(a[(n-1)>>1]+a[n>>1])/2:NaN;};
const num=n=>Number.isFinite(n)?n.toLocaleString('zh-CN',{maximumFractionDigits:2}):'—';
const pct=x=>(100*x).toFixed(1)+'%';
const odds=x=>Number(x.toFixed(5))+'%';
const share=(a,test)=>pct(a.filter(test).length/a.length);
const text=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const table=(headers,rows)=>'<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+text(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+text(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const h=title=>parts.push('<h2>'+text(title)+'</h2>');
const para=content=>parts.push('<p>'+text(content)+'</p>');
const detail=(title,contents)=>parts.push('<details><summary>'+text(title)+'</summary>'+contents+'</details>');
const normal=accounts.filter(r=>r.route==='balanced'&&r.dayHours===4.5);
const firstDay=(rows,key)=>{const days=med(rows.map(r=>(r.first[key]??Infinity)/r.dayHours));return Number.isFinite(days)?num(days):'90 天内不足半数';};
const balanced=hr=>accounts.filter(r=>r.route==='balanced'&&r.dayHours===hr);
const ratio=(rows,test)=>rows.filter(test).length/rows.length;
const kingMilestone=r=>r.daily[15].kingFound>=5&&r.daily[15].vip>=7;
const dragonMilestone=r=>r.daily[25].dragon>=5&&r.daily[25].vip>=9;
const stable=r=>r.dragon>=5&&r.wins>=8;
for(const hours of [4,4.5,5]){
    assert(ratio(balanced(hours),kingMilestone)>=.5,'王者与 VIP7');
    const targetDay=hours===4&&accounts[0].daily[26]?26:25;
    assert(ratio(balanced(hours),r=>r.daily[targetDay].dragon>=5&&r.daily[targetDay].vip>=9)>=.5,'天龙与 VIP9');
}
assert(ratio(normal,kingMilestone)>=.75&&ratio(normal,dragonMilestone)>=.75);
assert(ratio(normal,r=>r.daily[25].plus10>=4)<=.5);
assert(ratio(normal,r=>r.daily[25].plus15>=4)<.05);
assert(ratio(normal,r=>r.daily[50].plus15>=4)<.2);
assert(ratio(duels.filter(r=>r.day===20),stable)<=.1);
assert(ratio(duels.filter(r=>r.day===25),r=>r.dragon<5&&r.wins>=8)<=.10);
assert(ratio(duels.filter(r=>r.day===30),stable)>=.8);
const goal=[15,25].flatMap(day=>(day===15?['kingFound','vip']:['dragon','vip']).map(key=>({day,key,value:med(normal.map(r=>r.daily[day][key]))})));
const distance=r=>goal.reduce((sum,g)=>sum+Math.abs(r.daily[g.day][g.key]-g.value),0);
const sample=[...normal].sort((a,b)=>distance(a)-distance(b)||a.seed-b.seed)[0];
h('第 15 天与第 25 天');
para('模拟 960 条新号养成路线，每条 90 天。常规路线用普通怪填补首领刷新时间，会主动找首领，零充值、零礼包，死亡后免费回城。王者按曾获得的同套装备计数，穿上天龙后仍计入历史收集。天龙按当时穿戴计数。七个部位包括左右手镯及左右戒指，双持部位各需两件。');
const groups=Object.keys(routes).flatMap(route=>(route==='balanced'?[4,4.5,5]:[4.5]).map(hr=>accounts.filter(r=>r.route===route&&r.dayHours===hr)));
parts.push(table(['路线','小时/天','样本','第 15 天 王者件数 / VIP','同时 ≥5 件且 VIP≥7','第 25 天 天龙件数 / VIP','同时 ≥5 件且 VIP≥9','首次 4 件 +10（天）','首次 4 件 +15（天）'],groups.map(a=>{
    const value=(day,k)=>num(med(a.map(r=>r.daily[day][k])));
    return [routes[a[0].route],a[0].dayHours,a.length,value(15,'kingFound')+' / '+value(15,'vip'),share(a,kingMilestone),
        value(25,'dragon')+' / '+value(25,'vip'),share(a,dragonMilestone),firstDay(a,'majority10'),firstDay(a,'majority15')];
})));
para('件数、VIP 和首次达成时间分别取中位数。联合达标按同一条轨迹判断。每次击杀走游戏掉落、回收和消费结算，战斗时间、走路、找怪与休息按模型估算。离线只推进刷新。均衡组在低价装备、技能和血石外，为 VIP 留出约 37% 的总钻石收入，强化的累计预算上限为 31%。');
if(accounts[0].daily[26])para('每天 4 小时的均衡路线第 26 天同时达到至少 5 件天龙与 VIP9 的比例为 '+share(balanced(4),r=>r.daily[26].dragon>=5&&r.daily[26].vip>=9)+'。');
const enhancementDays=[15,25,30,35,50,60,90];
parts.push(table(['4.5 小时均衡组',...enhancementDays.map(day=>day+' 天')],[
    ['当时穿戴 ≥4 件 +10',...enhancementDays.map(day=>share(normal,r=>r.daily[day].plus10>=4))],
    ['当时穿戴 ≥4 件 +15',...enhancementDays.map(day=>share(normal,r=>r.daily[day].plus15>=4))],
]));
para('均衡组首次替换初始装备的中位时间为 '+num(med(normal.map(r=>r.first.upgrade*60)))+' 分钟，前半小时完成替换的比例为 '+share(normal,r=>r.earlySwap)+'。首次替换包括商店购买和野外掉落。');
h('火龙神与通关');
para('从 512 条常规轨迹按种子等距取 48 条，把每个阶段的装备、词条、强化、技能、等级、血石和 VIP 导入真实战斗结算。每个阶段重复满血单挑 10 次。稳定通关计入同时穿戴至少 5 件天龙且十战至少八胜的轨迹。胜场耗时取各账号的代表耗时，再取中位数。');
parts.push(table(['养成天数','同时达成天龙与稳定击败','胜场','胜场代表耗时（秒）','每秒实受伤害（中位数）'],checkpointDays.map(day=>{
    const d=duels.filter(r=>r.day===day);assert.equal(d.length,duelSamples);
    return [day,d.filter(stable).length+' / '+d.length,d.reduce((n,r)=>n+r.wins,0)+' / '+duelSamples*10,
        num(med(d.filter(r=>r.seconds).map(r=>r.seconds))),num(med(d.map(r=>r.incomingDps)))];
})));
h('同一个账号的金币与钻石账本');
const incomeTotals=normal.reduce((totals,account)=>{
    const t=account.daily[25];
    totals[0]+=t.sources.normal[2];totals[1]+=t.sources.boss[2];totals[2]+=t.ledger['回收'][1];
    return totals;
},[0,0,0]);
const gross=incomeTotals.reduce((sum,n)=>sum+n,0);
para('512 个均衡账号前 25 天的累计钻石中，普通怪占 '+pct(incomeTotals[0]/gross)+'，首领占 '+pct(incomeTotals[1]/gross)+'，装备回收占 '+pct(incomeTotals[2]/gross)+'。');

para('示例种子 '+sample.seed+'，两个日期的套装件数和 VIP 靠近常规组中位数。数值均为从开服至当日的累计值。该路线按当前地图收费重进，留出传送费再安排养成。');
function ledger(day){
    const t=sample.daily[day],l=t.ledger;
    const rows=[['普通怪直接掉落',t.sources.normal[1],t.sources.normal[2]],['首领直接掉落',t.sources.boss[1],t.sources.boss[2]],['装备回收',...l['回收']]];
    for(const category of ['技能','血石','VIP','强化','传送','商店'])rows.push([category,...(l[category]||[0,0]).map(n=>-n)]);
    rows.push(['原地复活',0,0],['礼包',0,0]);
    if(rows.reduce((v,r)=>v+r[1],0)!==t.wallet.gold||rows.reduce((v,r)=>v+r[2],0)!==t.wallet.yuanbao)throw Error('Wallet mismatch');
    rows.push(['余额',t.wallet.gold,t.wallet.yuanbao]);return rows;
}
const l15=ledger(15),l25=ledger(25);
parts.push(table(['来源或去向','15 天金币','15 天钻石','25 天金币','25 天钻石'],l15.map((r,i)=>[r[0],num(r[1]),num(r[2]),num(l25[i][1]),num(l25[i][2])])));
const gifts=Object.values(config.giftCodes??require('../../server/src/data/gift-codes.json'));
para('初始角色持木剑和布衣，两种货币均为零。另有 '+gifts.length+' 个一次性礼包，全部领取合计 '+num(gifts.reduce((n,g)=>n+g.gold,0))+' 金和 '+num(gifts.reduce((n,g)=>n+g.yuanbao,0))+' 钻。原地复活每次 '+REVIVAL_COST+' 钻，每天用一次，25 天合计 '+(25*REVIVAL_COST)+' 钻。回城后再进图按地图报价。');
h('七张地图的怪物与逐件爆率');
para('基础秒伤按单只怪持续贴身、无防御、无回血计算，含战斗帧取整。钻石列先判概率，命中后在数量区间内取整。每个主掉落档列出单件概率，VIP0、无爆率词条。一个档内的装备分别判定，可同次掉多件。补充低档独立判一次，命中后从该档等概率取一件。');
const farmFile=path.join(directory,'cross-map-farming.json');
if(fs.existsSync(farmFile)){
    const mapName=id=>mapNames[maps.findIndex(m=>m.id===id)]||'—';
    para('越图对照以阶段配装重复单挑每种怪，每组 64 次，计入约 8 秒走路、自然回血等待和失败回城。各资源取每图对应的最佳普通怪，经验未计 VIP，金币与钻石计入普通装备回收的期望值。');
    const perHour=(xp,gold,diamonds)=>xp===undefined?'—':[xp,gold,diamonds].map(num).join('／');
    const crossMap=JSON.parse(fs.readFileSync(farmFile,'utf8'));
    detail('各阶段越图刷普通怪对照',table(['阶段配装','本图经验／金币／钻石每时','下一图','下一图经验／金币／钻石每时','每小时装备 本图／下一图','下一图两只高阶普通怪胜场','下一图首领胜场','越两图','越两图经验／金币／钻石每时','越两图胜场'],crossMap.map(r=>[
        `${r.level} 级 · ${mapName(r.map)}`,perHour(r.homeXp,r.homeGold,r.homeDiamonds),mapName(r.nextMap),perHour(r.nextXp,r.nextGold,r.nextDiamonds),r.nextFightSamples?num(r.homeGear)+'／'+num(r.nextGear):'—',r.nextFightSamples?r.nextPairWins+'／'+r.nextFightSamples:'—',r.nextFightSamples?r.nextBossWins+'／'+r.nextFightSamples:'—',
        mapName(r.jumpMap),perHour(r.jumpXp,r.jumpGold,r.jumpDiamonds),r.jumpFights?`${r.jumpWins} / ${r.jumpFights}`:'—',
    ])));
    para('两只同种普通怪同时攻击的测试，计入败场中已击杀一只怪时拿到的奖励。回血等待时间按单挑胜场中位数。');
    detail('越一图逐种普通怪的单挑与双怪测试',table(['本图阶段','下一图怪物','单挑战胜','回血等待（秒）','双怪战胜','打双怪经验／金币／钻石每时','打双怪装备每时'],
        crossMap.flatMap(r=>(r.nextOrdinary??[]).map(v=>[mapName(r.map),v.name,v.soloWins+'／'+v.samples,num(v.medianRestSeconds),
            v.pairWins+'／'+v.samples,perHour(v.pairXp,v.pairGold,v.pairDiamonds),num(v.pairGear)]))));
}
for(const [index,m] of maps.entries()){
    const arena=new Battle(original,{id:m.id,width:20,height:20,heroSpawn:{x:0,y:0},obstacles:[],wolfSpawns:[],seed:5});
    const rows=m.camps.slice().sort((a,b)=>Number(a.boss)-Number(b.boss)||a.m.hp-b.m.hp).map(c=>{
        const t=c.m,unit=arena.create(1,c.kind,{x:1,y:0}),dt=arena.stepMs;
        const period=(Math.ceil(unit.skill.delayTime/dt)+Math.ceil(unit.skill.reloadTime/dt)+1)*dt;
        const plan=store.rewardPlan(m.id,c.kind,c.sites[0].spawnId),r=plan.reward,drop=plan.drop;
        const items=Object.entries(drop.weights).map(([g,w])=>g+' '+odds(drop.chanceBps/100*w/drop.weightTotal/store.monsterLoot.groups[g].length)).join('，');
        const low=drop.lowerBand;
        return [t.name+(c.boss?'（首领）':''),c.sites.length,num(t.hp),t.attackRange.join('–'),t.defenseRange?.join('–')??'—',num(period/1000),num((t.attackRange[0]+t.attackRange[1])*500/period),num(r.experience),num(r.goldMin)+'–'+num(r.goldMax),odds((r.yuanbaoChanceBps??10000)/100)+' × '+r.yuanbaoMin+'–'+r.yuanbaoMax,items,low?low.group+' '+odds(low.chanceBps/100/store.monsterLoot.groups[low.group].length):'—'];
    });
    detail(mapNames[index]+' · '+m.camps.length+' 种怪物',table(['种类','数量','血量','攻击','物理防御','出手间隔（秒）','基础秒伤','基础经验','金币','钻石','主掉落每件概率','补充档每件概率'],rows));
}
detail('等级掉落档与具体装备',table(['等级段','同档可掉装备'],Object.entries(store.monsterLoot.groups).map(([k,list])=>[k,list.map(id=>bag.find(i=>i.id===id).name).join('、')])));
h('强化收益、风险与逐级费用');
para('武器每强化一级，攻击上限增加 1 点，攻击下限沿用基础值和词条。失败扣全款并降一级，最低为零。旧武器保留强化等级，攻击上限按当前规则重算。');
detail('武器 · +1 至 +22 单次报价',table(['目标','成功率','攻击上限加成','金币','钻石'],Array.from({length:22},(_,level)=>{
    const q=enhancementTerms(config.enhancement,level);
    return ['+'+(level+1),odds(100*q.successChance),'+'+num(q.toLevel*q.attackMaxPerLevel),num(q.gold),num(q.yuanbao)];
})));
para(`所有武器共用报价和成功率。+1 需要 ${num(config.enhancement.goldAtPlusOne)} 金币，每升一档单次费用固定多 ${num(config.enhancement.goldPerLevel)} 金币与 ${num(config.enhancement.diamondsPerLevel)} 钻石。+23 起沿用 +22 的成功率。`);
function expectedEnhancement(target){
    let last=[0,0,0],total=[0,0,0];
    for(let level=0;level<target;level++){
        const q=enhancementTerms(config.enhancement,level),p=q.successChance;
        last=last.map((cost,i)=>([1,q.gold,q.yuanbao][i]+(1-p)*cost)/p);
        total=total.map((cost,i)=>cost+last[i]);
    }
    return total.map(value=>num(Math.round(value)));
}
parts.push(table(['单件从 +0 冲到','期望尝试次数','期望金币','期望钻石'],[10,15].map(target=>['+'+target,...expectedEnhancement(target)])));
para('期望支出含失败扣款和重新爬级。实际消耗会随成功与失败的顺序波动。');
h('随机附加属性');
const counts=cuts=>[...cuts,1].map((v,i)=>odds((v-(cuts[i-1]??0))*100)).join('／');
para(`所有掉落装备的 0／1／2／3 条概率均为 ${counts(EQUIPMENT_AFFIX_COUNT_THRESHOLDS)}。七种词条等概率抽取，同一件内同类只出现一次。数值上下限由品阶决定，所有部位和掉落来源共用。防御列是上限的抽取区间，实际防御下限取上限的一半向上取整。商店与新手赠装为白板，旧装备沿用已存词条。`);
detail('六个品阶通用的词条上下限',table(['品阶',...Object.values(statNames)],config.tierOrder.map(tier=>[tier,...Object.keys(statNames).map(stat=>{
    const b=equipmentAffixBand(tier,stat);return stat.endsWith('Bps')?num(b.min/100)+'–'+num(b.max/100)+'%':b.min+'–'+b.max;
})])));
h('回收、商店、血石、技能、VIP 与地图价格');
detail('64 件装备的单件回收价与商店报价',table(['装备','品阶','部位','穿戴等级','回收金币','掉落装备回收钻石','商店金币'],bag.map(i=>{
    const r=store.market.prices.get(i.id);return [i.name,i.tier,kindNames[i.kind],i.requiredLevel,num(r.gold),r.yuanbao,config.tierOrder.indexOf(i.tier)<2?num(store.shopQuote(i.id).gold):'—'];
})));
para('购买的商店装备回收只返表中金币。重复掉落可换两种货币，回收价按装备种类结算，强化投入不返还。');
detail('血石各阶价格与回复',table(['等级','血石','升至此阶金币','钻石','累计钻石','每秒回血'],config.bloodstones.map((r,i)=>[i+1,r.name,num(r.gold),r.yuanbao,num(r.cumulativeYuanbao),r.hpRegenMilli/1000])));
detail('会员各阶价格与永久属性',table(['VIP','钻石','累计钻石','攻速','经验','装备爆率加成','对怪增伤','移速','暴击率'],config.membership.map(r=>[r.level,num(r.yuanbao),num(r.cumulativeYuanbao),...[r.attackSpeedBonusBps,r.experienceBonusBps,r.equipmentDropBonusBps,r.monsterDamageBonusBps,r.moveSpeedBonusBps,r.criticalRateBonusBps].map(v=>odds(v/100))])));
detail('五种技能的学习与升级',table(['技能','目标等级','学习要求','金币','钻石','触发概率','触发时增加攻击','伤害倍率'],config.skills.map(s=>[
    s.name,s.toLevel,s.requiredCharacterLevel?s.requiredCharacterLevel+' 级':'已学',
    num(s.gold),num(s.yuanbao),s.triggerChanceBps?odds(s.triggerChanceBps/100):'—',s.skillId==='gongsha'?gongshaAttackBonus(s.toLevel):'—',
    s.damageMultiplierBps?odds(s.damageMultiplierBps/100):'—',
])));
detail('世界地图每次进入费用',table(['地图入口','金币','钻石'],world.regions.filter(r=>r.enabled).map(r=>[r.name,num(r.teleportCost.amount),r.teleportCost.yuanbao||0])));
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>装备与经济数值验收</title><style>body{max-width:1220px;margin:auto;padding:22px;color:#182822;background:#fbfaf5;font:16px/1.55 system-ui,"Microsoft YaHei",sans-serif}h1,h2,summary{color:#174c3c}h2{margin-top:2em;border-bottom:1px solid #a6b9ab}summary{cursor:pointer;padding:9px 0;font-weight:600}p{max-width:90ch}.scroll{overflow:auto}table{border-collapse:collapse;min-width:60%;margin:.6em 0 1.3em;font-variant-numeric:tabular-nums}th,td{border-bottom:1px solid #d7ded6;padding:6px 11px;text-align:left}th{background:#e4ede5}details{border-bottom:1px solid #d7ded6}@media print{body{font-size:11px}.scroll{overflow:visible}}</style><main><h1>装备与经济数值验收</h1>'+parts.join('\n')+'</main></html>';
fs.writeFileSync(path.join(directory,'游戏数值与15-25天养成报告.html'),html);
console.log('Generated report from '+accounts.length+' accounts and '+duels.length*10+' battles. Representative seed '+sample.seed);

