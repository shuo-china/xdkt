"""Generate a reviewable economy proposal. Never writes runtime assets or saves."""
import collections
import hashlib
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent.parent
DATA = PROJECT / 'assets/resources/data'

def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))

def write(name, value):
    (HERE / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def table(headers, rows):
    return '\n'.join(['| ' + ' | '.join(headers) + ' |', '| ' + ' | '.join(['---'] * len(headers)) + ' |'] + ['| ' + ' | '.join(map(str, row)) + ' |' for row in rows])

def amount(n):
    return f'{n:,.0f}' if n == int(n) else f'{n:,.2f}'

source_paths = [
    'assets/resources/data/backpack-catalog.json', 'assets/resources/data/map-catalog.json',
    'assets/resources/data/monster-catalog.json', 'assets/resources/data/recovery-stones.json',
    'assets/resources/data/inventory-catalog.json', 'assets/scripts/SkillListPreview.ts',
    'assets/scripts/SkillConfig.ts', 'assets/scripts/Battle.ts', 'assets/scripts/DemoGame.ts',
    'assets/scripts/TopHud.ts', 'assets/scripts/PickupFeed.ts', 'assets/scripts/EquipmentDropEffects.ts',
    'assets/scripts/EquipmentLoot.ts', 'assets/scripts/EquipmentRecycleModel.ts',
    'assets/scripts/EquipmentEnhancementModel.ts', 'assets/scripts/MembershipUpgradePanel.ts',
    'assets/scripts/BloodstoneUpgradePanel.ts', 'assets/scripts/ProjectUIState.ts',
    'assets/scripts/WarriorProgression.ts', 'assets/scripts/EquipmentDetailModel.ts',
]
fingerprints = {p: hashlib.sha256((PROJECT / p).read_bytes()).hexdigest() for p in source_paths}
items = read(DATA / 'backpack-catalog.json')['items']
stones = read(DATA / 'recovery-stones.json')['items']
maps = read(DATA / 'map-catalog.json')['maps']
map_summary = '当前目录：field为' + '、'.join(m['name'] for m in maps if m['mode']=='field') + '；safe为' + '、'.join(m['name'] for m in maps if m['mode']=='safe') + '。'
tiers = ['入门', '成长', '进阶', '名器', '王者', '天龙']
base_recycle_gold = [500, 2000, 8000, 30000, 100000, 300000]
base_recycle_yuanbao = [0, 0, 2, 12, 40, 120]
kind_factors = {'weapon': 2, 'outfit': 1.5, 'bracelet': 1, 'ring': 1, 'necklace': 1}
recycle = []
for item in items:
    idx = tiers.index(item['tier'])
    factor = kind_factors[item['kind']]
    recycle.append(dict(itemId=item['id'], name=item['name'], kind=item['kind'], tier=item['tier'],
                        gold=math.floor(base_recycle_gold[idx] * factor),
                        yuanbao=math.floor(base_recycle_yuanbao[idx] * factor),
                        randomDropEligible=item.get('attack') is not None,
                        attributePending=item.get('attack') is None))

base_skill_gold = [0, 2000, 5000, 10000, 20000, 40000, 80000, 150000, 300000, 600000]
base_skill_yuanbao = [0, 0, 0, 0, 5, 10, 20, 40, 80, 160]
skill_defs = [
    ('gongsha', '攻杀剑术', 1, 0, 0, None, 10000, None),
    ('cisha', '刺杀剑术', 1.25, 10000, 0, 'gongsha', 18000, None),
    ('liehuo', '烈火剑法', 1.5, 50000, 50, 'cisha', 26700, 8000),
    ('kaitian', '开天斩', 2, 200000, 200, 'liehuo', 32500, 25000),
    ('zhuri', '逐日剑法', 2.5, 300000, 300, 'kaitian', 22000, 8000),
]
skill_growth_bps = [10000, 10300, 10600, 10900, 11200, 11500, 11800, 12200, 12600, 13000]
gongsha_bps = [10000, 10100, 10200, 10300, 10400, 10500, 10600, 10700, 10800, 11000]
skills = []
for skill_id, name, factor, learn_gold, learn_yuanbao, prerequisite, base_damage, cooldown in skill_defs:
    for level in range(1, 11):
        skills.append(dict(skillId=skill_id, name=name, fromLevel=level-1, toLevel=level,
                           gold=learn_gold if level == 1 else math.ceil(base_skill_gold[level-1] * factor),
                           yuanbao=learn_yuanbao if level == 1 else math.ceil(base_skill_yuanbao[level-1] * factor),
                           prerequisiteSkillId=prerequisite if level == 1 else None,
                           prerequisiteSkillLevel=3 if level == 1 and prerequisite else None,
                           successBps=10000, castGold=0, castYuanbao=0, books=0,
                           damageMultiplierBps=gongsha_bps[level-1] if skill_id == 'gongsha' else base_damage * skill_growth_bps[level-1] // 10000,
                           cooldownMs=cooldown))

vip_prices = [100, 300, 600, 1200, 2400, 4000, 6000, 9000, 13000, 18000]
vip_attack = [0, 1, 1, 2, 2, 3, 3, 4, 4, 5]
vip_drop = [0, 2, 4, 6, 8, 10, 12, 14, 16, 20]
membership = [dict(level=i+1, gold=0, yuanbao=price, cumulativeYuanbao=sum(vip_prices[:i+1]),
                   attackBonusBps=vip_attack[i]*100, defenseBonusBps=vip_attack[i]*100,
                   experienceBonusBps=(i+1)*200, equipmentDropBonusBps=vip_drop[i]*100,
                   successBps=10000, permanent=True) for i, price in enumerate(vip_prices)]

stone_prices = [0, 80, 200, 500, 1000, 2000, 4000, 8000]
stone_regen = [1, 2, 3, 5, 8, 12, 18, 26]
bloodstones = [dict(itemId=s['id'], name=s['name'], tier=i+1, gold=0, yuanbao=stone_prices[i],
                    cumulativeYuanbao=sum(stone_prices[:i+1]), hpRegenMilli=stone_regen[i]*1000,
                    successBps=10000) for i, s in enumerate(stones)]

enhance_gold = [5000, 10000, 20000, 40000, 80000, 150000, 300000, 600000, 1000000, 1500000]
enhance_yuanbao = [0, 0, 0, 10, 20, 40, 80, 150, 300, 600]
enhance_bonus_bps = [200, 400, 600, 900, 1200, 1600, 2000, 2500, 3100, 3800]
enhance_tier_factors = [0.5, 0.75, 1, 1.5, 2, 3]
enhancement = []
for tier, tier_factor in zip(tiers, enhance_tier_factors):
    for kind, kind_factor in kind_factors.items():
        for idx in range(10):
            enhancement.append(dict(tier=tier, kind=kind, fromLevel=idx, toLevel=idx+1,
                                    gold=math.ceil(enhance_gold[idx]*tier_factor*kind_factor/100)*100,
                                    yuanbao=math.ceil(enhance_yuanbao[idx]*tier_factor*kind_factor),
                                    successBps=10000, totalAttributeBonusBps=enhance_bonus_bps[idx]))

normal_defs = [
    ('forest', '新手森林', 'noviceCamp', 180, 260, 800, [85, 15, 0, 0, 0, 0], 8000),
    ('cave', '蜈蚣洞', 'centipedeCave', 450, 650, 1000, [20, 65, 15, 0, 0, 0], 10000),
    ('desert', '迷失沙漠', 'lostDesert', 800, 1200, 1000, [0, 55, 42, 3, 0, 0], 12000),
    ('woma', '沃玛寺庙（普通怪经济待配）', 'womaTemple', 900, 1300, 1100, [0, 40, 55, 5, 0, 0], 15000),
    ('plague', '瘟疫之地（后续开放）', 'plagueLand', 1100, 1500, 1100, [0, 25, 67, 8, 0, 0], 15000),
    ('dragon', '魔龙荒原（后续开放）', 'demonDragonWasteland', 1400, 1800, 1200, [0, 15, 70, 14, 1, 0], 18000),
    ('fire', '火龙峡谷（普通怪经济待配）', 'scorchingCanyon', 1700, 2300, 1200, [0, 10, 65, 23, 2, 0], 20000),
]
normal = [dict(id=id_, name=name, mapId=map_id, goldMin=gmin, goldMax=gmax, yuanbao=0,
               equipmentChanceBps=p, equipmentTierWeights=weights, proposedRespawnMs=respawn,
               enabled=False, expectedKillSecondsRange=[5, 12])
          for id_, name, map_id, gmin, gmax, p, weights, respawn in normal_defs]

boss_defs = [
    ('B1', '白野猪/邪恶钳虫的独立精英版', 10, 8000, 20, 30, [0, 80, 20, 0, 0, 0], 1, 0, [20, 40]),
    ('B2', '沃玛教主（当前文件已接入沃玛寺庙，正式经济待配）', 30, 30000, 80, 120, [0, 30, 65, 5, 0, 0], 1, 1500, [40, 75]),
    ('B3', '祖玛教主（现有资源，未配正式出生）', 45, 60000, 180, 220, [0, 0, 80, 19, 1, 0], 1, 2500, [60, 90]),
    ('B4', '瘟疫领主（暂定名，待制作）', 60, 120000, 350, 450, [0, 0, 55, 42, 3, 0], 1, 3500, [90, 120]),
    ('B5', '魔龙教主（已接入火龙峡谷，正式经济待配）', 90, 240000, 650, 750, [0, 0, 20, 72, 7.8, 0.2], 2, 0, [90, 150]),
    ('B6', '火龙（待制作）', 120, 400000, 1000, 1200, [0, 0, 0, 88, 11, 1], 2, 2500, [120, 180]),
]
bosses = [dict(id=id_, name=name, respawnMinutes=minutes, gold=gold, yuanbaoMin=ymin, yuanbaoMax=ymax,
               equipmentTierWeights=weights, guaranteedEquipmentRolls=guaranteed,
               extraEquipmentChanceBps=extra, targetKillSeconds=ttk, enabled=False,
               existingResourceId={'B2':'womaLeader','B3':'zumaLeader','B5':'magicDragonLord'}.get(id_),
               currentDeployedMapId={'B2':'womaTemple','B5':'scorchingCanyon'}.get(id_))
          for id_, name, minutes, gold, ymin, ymax, weights, guaranteed, extra, ttk in boss_defs]

sources = [
    dict(title='嘟嘟三百高级技能价格调整通知', url='https://dudu300.com/zhandiangonggao/99.html',
         published='2026-04-03', observation='公开列出开天斩等高级技能限时200嘟嘟币、常态500嘟嘟币。该货币不是本方案元宝，不能直接等价套用。'),
    dict(title='嘟嘟三百会员介绍', url='https://dudu300.com/youxizhidao/35.html',
         published='2024-03-02', observation='公开会员证为30/100/365天；这里只借鉴独立会员成长入口，本方案改成永久十级。'),
    dict(title='嘟嘟三百打金说明', url='https://dudu300.com/wanjiaxinde/36.html',
         published='2024-03-02', observation='大小怪可产出嘟币并兑换元宝；本方案减少币种，普通怪给金币，首领给元宝。'),
    dict(title='嘟嘟三百连续更新与开合服记录', url='https://dudu300.com/news/',
         published=None, observation='访问时有2026年11月更新和跨年开合服档案。不能由此核实在线人数或大型私服排名。'),
]

audit = [
    ['金币/元宝', 'TopHud有显示，缺正式钱包与统一结算', '新增统一钱包、入账去重、扣费存档；拾取飘字不能当入账'],
    ['技能', '五项技能；列表是展示例子，10级样式不等于已配成长', '50条学习/升级记录；施放不收费；去掉示例书页消耗'],
    ['会员', '仅界面，攻击/防御/经验/爆率均待配', '10级永久会员，100%升级，弱战力加成'],
    ['装备回收', '63件目录不是63件真实拥有装备', '63条价格；只消耗真实实例，佩戴/锁定/魔血石不可回收'],
    ['装备强化', '仅前后对比界面，尚无成长及扣费', '300条档位×部位×等级费用；极品与基础属性一起强化'],
    ['魔血石', '已有8个外观，回血与升级尚待配', '8阶恢复和7笔升级费；100%升级'],
    ['怪物掉落', '5秒重生；常规掉落走展示序列，试验场另有概率表', '正式奖励掉落表与按出生点持久化的刷新时间'],
    ['普通库存', 'inventory-catalog为空且明确排除装备ID', '另建装备实例库存，不把现有非装备库存误当装备仓库'],
    ['地图传送/狂暴/商店', 'Project尚未完整接入Demo这些服务', '本轮列为范围外；回盟重维持免费，暂不新增收费入口'],
]

proposal = dict(
    revision='economy-design-draft-20261105-v1.1', status='proposal-not-installed', runtimeEnabled=False,
    date='2026-11-05', timezone='Asia/Shanghai',
    assumptions=dict(style='中速耐玩', hoursPerDay=2, day7='形成基础战力', day30='仍有长期目标',
                     realMoneyExchange=None, offlineRewards=False, initialGrant=dict(gold=100000,yuanbao=100,once=True),
                     sourceScaleVerified=False),
    userDecision=dict(confirmedStyle='中速耐玩，元宝可打、会员可攒', confirmedDate='2026-11-05',
                      scope='成长节奏选择；具体费用和运行接入仍是设计草案'),
    currentMapModes=[dict(id=m['id'],name=m['name'],mode=m['mode']) for m in maps],
    sources=sources, audit=audit, tierOrder=tiers,
    skills=skills, skillBaseGold=base_skill_gold, skillBaseYuanbao=base_skill_yuanbao,
    membership=membership, bloodstones=bloodstones, recycle=recycle,
    enhancement=enhancement, enhancementTierFactors=dict(zip(tiers,enhance_tier_factors)),
    enhancementKindFactors=kind_factors, normalMonsterRewards=normal, bosses=bosses,
    bossRewardLimit=dict(fullRewardCountPerCharacterPerDay=24, sharedAcrossBossTypes=True,
                        resetTimezone='Asia/Shanghai', resetAt='00:00', afterLimitGoldBps=2000,
                        afterLimitYuanbao=0, afterLimitEquipmentRolls=0,
                        note='产品规则草案；界面显示剩余次数，跨图/刷新/重开不重置。'),
    lootRule=dict(tierSelection='one weighted categorical draw per equipment roll',
                  itemSelection='uniform among eligible catalog item IDs in chosen tier',
                  missingTierPolicy='configuration error; do not silently redirect to a different tier',
                  bossCurrency='uniform inclusive integer; 100% chance on an eligible credited kill',
                  equipmentBonus='multiply only probabilistic roll count chance; do not alter guaranteed count, tier weights or currencies',
                  claimOwner='one credited character, no per-party-member duplication in v1',
                  firstKillBonus=None, exceptionalRollChanceBps=0),
    transfer=dict(mode='move enhancement by exact paid-cost credit to same equipment kind', goldFee=50000,
                  yuanbaoFee=0, targetMustBeUnenhanced=True, sourceResetToZero=True, cashRefund=False,
                  note='原强化累计金币/元宝分别做不可提现余额；目标逐级扣同币余额，短缺补差，多余留在目标实例；已转入余额继续按原实付额记账。'),
    exclusions=['no runtime writes', 'no map/monster installation', 'no save migration executed',
                'no RMB pricing', 'no offline awards', 'no new book/material inventory',
                'no new exceptional attribute drops', 'no player trading/auction in v1'],
)

# Exact expected recycling value is calculated using the real 63-item catalog.
eligible = [r for r in recycle if r['randomDropEligible']]
tier_ev = {}
for tier in tiers:
    group = [r for r in eligible if r['tier'] == tier]
    tier_ev[tier] = {key: sum(r[key] for r in group)/len(group) for key in ['gold','yuanbao']}
    tier_ev[tier]['eligibleItemCount'] = len(group)

def gear_ev(weights):
    return {key: sum(w/100*tier_ev[tier][key] for tier,w in zip(tiers,weights)) for key in ['gold','yuanbao']}

def scenario(label, pool_id, kills, boss_counts, recycle_fraction, vip_level):
    pool = next(p for p in normal if p['id'] == pool_id)
    bonus = membership[vip_level-1]['equipmentDropBonusBps']/10000 if vip_level else 0
    count = kills*min(1,pool['equipmentChanceBps']/10000*(1+bonus))
    ev = gear_ev(pool['equipmentTierWeights'])
    direct = dict(gold=kills*(pool['goldMin']+pool['goldMax'])/2,yuanbao=0)
    gear = {k: count*ev[k] for k in ['gold','yuanbao']}
    boss_seconds=0
    for boss_id,n in boss_counts.items():
        b=next(b for b in bosses if b['id']==boss_id)
        direct['gold'] += n*b['gold']
        direct['yuanbao'] += n*(b['yuanbaoMin']+b['yuanbaoMax'])/2
        rolls=n*(b['guaranteedEquipmentRolls']+min(1,b['extraEquipmentChanceBps']/10000*(1+bonus)))
        count += rolls
        ev=gear_ev(b['equipmentTierWeights'])
        for k in gear: gear[k] += rolls*ev[k]
        boss_seconds += n*sum(b['targetKillSeconds'])/2
    assert sum(boss_counts.values()) <= 24
    # At 5 sec per normal kill, all scenarios leave time for walking and menus.
    return dict(name=label,pool=pool_id,normalKills=kills,bossKills=boss_counts,
                recyclingFraction=recycle_fraction,vipLevel=vip_level,expectedEquipmentCount=count,
                direct=direct,recycle={k:v*recycle_fraction for k,v in gear.items()},
                total={k:direct[k]+gear[k]*recycle_fraction for k in gear},
                normalKillSecondsAssumed=5,bossFightSeconds=boss_seconds,
                travelAndMenuSecondsRemaining=7200-kills*5-boss_seconds)

scenarios = [
    scenario('第1天', 'forest', 600, {'B1':4}, .70, 0),
    scenario('第2～3天', 'cave', 600, {'B1':4,'B2':2}, .80, 1),
    scenario('第4～7天', 'desert', 660, {'B1':4,'B2':2,'B3':2}, .80, 3),
    scenario('第8～14天', 'plague', 660, {'B2':2,'B3':2,'B4':2}, .85, 5),
    scenario('第15～30天', 'dragon', 660, {'B3':2,'B4':2,'B5':1,'B6':1}, .90, 7),
]
durations = [1,2,4,7,16]
gross30={k:proposal['assumptions']['initialGrant'][k]+sum(s['total'][k]*d for s,d in zip(scenarios,durations)) for k in ['gold','yuanbao']}

def skill_cost(targets):
    return {k:sum(s[k] for s in skills if s['toLevel'] <= targets.get(s['skillId'],0)) for k in ['gold','yuanbao']}

def loadout_cost(level,tier):
    # One weapon, one outfit, necklace, two bracelets, two rings.
    multiplicities={'weapon':1,'outfit':1,'necklace':1,'bracelet':2,'ring':2}
    return {k:sum(e[k]*multiplicities[e['kind']] for e in enhancement if e['tier']==tier and e['toLevel']<=level) for k in ['gold','yuanbao']}

builds=[]
for day, targets, vip,stone,enh,tier in [
    (1,dict(gongsha=3,cisha=1),1,1,0,'成长'),
    (7,dict(gongsha=6,cisha=6,liehuo=5,kaitian=3,zhuri=3),3,4,4,'进阶'),
    (30,dict(gongsha=10,cisha=10,liehuo=10,kaitian=10,zhuri=10),9,8,9,'名器'),
]:
    income={k:proposal['assumptions']['initialGrant'][k] for k in ['gold','yuanbao']}
    left=day
    for s,d in zip(scenarios,durations):
        use=min(left,d)
        for k in income: income[k] += s['total'][k]*use
        left-=use
        if left<=0:break
    sk=skill_cost(targets); eq=loadout_cost(enh,tier)
    costs={k:sk[k]+eq[k] for k in sk}
    costs['yuanbao']+=membership[vip-1]['cumulativeYuanbao']+bloodstones[stone-1]['cumulativeYuanbao']
    builds.append(dict(day=day,skills=targets,vip=vip,stone=stone,equipmentTier=tier,equipmentEnhancement=enh,
                       income=income,cost=costs,remainder={k:income[k]-costs[k] for k in income},
                       caveat='资源预算可达性，不代表等级、装备获取或战斗强度已实测；强化装备需实际获得。'))

calculations=dict(tierExpectedRecycle=tier_ev,scenarios=scenarios,gross30Days=gross30,
                  allSkillsLevel10=skill_cost({s[0]:10 for s in skill_defs}),budgetBuilds=builds,
                  sensitivity={key:{k:proposal['assumptions']['initialGrant'][k]+(gross30[k]-proposal['assumptions']['initialGrant'][k])*factor for k in gross30} for key,factor in [('slow_70pct',.7),('fast_150pct',1.5)]},
                  method='Analytic expected value; no game-runtime or live-player validation. All money is nonconvertible game currency.')

max_name_equipment=loadout_cost(10,'名器')
max_budget={k:calculations['allSkillsLevel10'][k]+max_name_equipment[k] for k in ['gold','yuanbao']}
max_budget['yuanbao']+=membership[-1]['cumulativeYuanbao']+bloodstones[-1]['cumulativeYuanbao']
calculations['fullGrowthWithSevenNamedTierItems']=max_budget
calculations['sensitivityNote']='70%/150%为总产出粗略缩放，未模拟技能效率、会员爆率与地图解锁的逐日反馈；不将其当作动态经济仿真。'

checks = {
    'skillRows':len(skills),'membershipRows':len(membership),'bloodstoneRows':len(bloodstones),
    'equipmentPriceRows':len(recycle),'enhancementRows':len(enhancement),'bossRows':len(bosses),
    'runtimeEnabled':False,'uniqueEquipmentIds':len({r['itemId'] for r in recycle}),
    'sourceHashesBefore':fingerprints,
}
assert len(skills)==50 and len(membership)==10 and len(bloodstones)==8
assert len(recycle)==len(items)==63 and len({r['itemId'] for r in recycle})==63
assert len(enhancement)==300
for row in normal+bosses: assert abs(sum(row['equipmentTierWeights'])-100)<1e-8
for row in skills+membership+bloodstones+recycle+enhancement:
    for key in ['gold','yuanbao']:
        assert isinstance(row[key],int) and row[key]>=0,(row,key)
assert all(s['travelAndMenuSecondsRemaining']>0 for s in scenarios)
assert all(all(v>=0 for v in b['remainder'].values()) for b in builds)
assert all(hashlib.sha256((PROJECT/p).read_bytes()).hexdigest()==sha for p,sha in fingerprints.items())
checks['checksPassed']=True
write('proposal.json',proposal)
write('calculations.json',calculations)
write('verification.json',checks)

parts = [
'# Project 经济与成长数值方案 v1.1\n\n2026-11-05｜设计草案，未接入运行｜用户已确认：中速耐玩，元宝可打、会员可攒｜按每天约2小时核算。\n\n目标是7天形成基础战力、30天仍有培养选择。以下所有新价格与概率均为本项目原创设计，不是参考服后台导出的数值。没有修改运行TS、运行JSON、地图、素材或玩家存档。',
'## 参考依据\n\n主要参考“嘟嘟三百”的公开机制。其网站有连续更新、开区和合区档案，但没有可审计的在线人数，不能据此声称已核实其“大服”规模，也不能保证公开旧介绍仍覆盖全部现行玩法。\n\n'+table(['来源','可核实内容'],[[f"[{s['title']}]({s['url']})",s['observation']] for s in sources])+ '\n\n本方案保留打怪产币、装备回收、技能与会员成长的结构；采用单一元宝、永久会员及较小属性加成。没有引用嘟嘟币与元宝的换算，没有设计人民币充值或提现。',
'## 当前缺口\n\n'+table(['系统','代码现状','本方案对应工作'],audit)+ '\n\n'+map_summary+'火龙峡谷已放置魔龙教主；本次读取的当前目录及安装登记也显示沃玛寺庙已放置沃玛教主。两者接入值不等于正式BOSS经济已配置。祖玛教主有资源目录项，但这不等于已布置正式BOSS出生。强化雷霆项链属性仍待确认，不加入随机掉落或属性强化。',
'## 货币规则\n\n金币承担普通成长，元宝承担高级成长。新角色一次性100,000金币、100元宝；只在首次创建正式角色发放，刷新、重开、跨图不能重复领取。普通怪元宝为0，首领和中高档装备回收提供元宝。两币不能互相兑换。所有技能释放费用均为0。学习、升级、会员、强化与魔血石升级均100%成功。首版不增加技能书、材料币或人民币价格。\n\n所有付费行为读同一个钱包，校验全部条件后原子扣除并更新结果；余额不足两币都不扣。掉落动画和飘字只是表现，不是到账凭据。试验场、预览和调试奖励不能写正式钱包。',
'## 技能学习与升级\n\n5个技能各10级。攻杀1级创建角色即获得。后一个技能学习要求前一个技能至少3级；本方案暂不追加角色等级门槛，避免将尚未接入正式地图的经验曲线变成隐性阻塞。技能页预览的30级门槛和书页数量不视为真实规则。\n\n'+table(['技能','学习金币','学习元宝','2～10级费用倍率'],[[d[1],amount(d[3]),amount(d[4]),d[2]] for d in skill_defs])+ '\n\n下表是攻杀的逐级费用基准；其他技能只对2～10级乘自己的倍率，金币和元宝分别向上取整。学习1级使用上表的独立费用。\n\n'+table(['升级到','金币基准','元宝基准'],[[i,amount(base_skill_gold[i-1]),base_skill_yuanbao[i-1]] for i in range(2,11)])+'\n\n全部技能从未学习到10级共需 **'+amount(calculations['allSkillsLevel10']['gold'])+'金币、'+amount(calculations['allSkillsLevel10']['yuanbao'])+'元宝**。\n\n效果建议：主动技能1级以当前实战系数为基础，2～10级依次为基础的103%、106%、109%、112%、115%、118%、122%、126%、130%；冷却、范围、动作与命中时机保持当前配置。刺杀只提升远段伤害，不重复打近身主目标。攻杀另作普通主目标攻击被动，1～10级为100/101/102/103/104/105/106/107/108/110%，不乘到主动技能或刺杀远段上；现有攻杀视觉开关不代表已有该被动。此部分是新增战斗规则建议，必须专门接入与实测。\n\n'+table(['技能','1级伤害系数','10级伤害系数','主动冷却'],[[d[1],f"{next(s for s in skills if s['skillId']==d[0] and s['toLevel']==1)['damageMultiplierBps']/100:g}%",f"{next(s for s in skills if s['skillId']==d[0] and s['toLevel']==10)['damageMultiplierBps']/100:g}%",f'{d[7]/1000:g}秒' if d[7] else '沿普通攻击触发'] for d in skill_defs]),
'## 会员\n\n永久十级，逐级购买；表中加成均为该级总加成，各级不相加。金币费用为0。\n\n'+table(['到达等级','本级元宝','累计元宝','攻击/防御','经验','装备概率'],[[v['level'],amount(v['yuanbao']),amount(v['cumulativeYuanbao']),f"+{v['attackBonusBps']/100:g}%",f"+{v['experienceBonusBps']/100:g}%",f"+{v['equipmentDropBonusBps']/100:g}%"] for v in membership])+ '\n\n攻击/防御只作用角色对应数值，不加攻速、暴击或技能系数。装备概率为相对加成：10%基础概率、20%加成得到12%，不是30%。只影响普通怪装备判定和BOSS额外随机装备判定，不提高元宝/金币，不提高保证掉落数量或高档权重。经验加成接统一正式经验结算后才启用，当前试验场公式不被本方案覆盖。',
'## BOSS金币、元宝与刷新\n\n以下为独立首领经济模板，enabled=false仅表示本提案尚未接入奖励，不表示已安装的怪物被禁用。当前洞内邪恶钳虫和沙漠白野猪继续是既有怪物；未来精英版必须有独立出生点和奖励身份，不能按素材名给全体普通怪套BOSS掉落。刷新从死亡时刻起计，按出生点跨地图持久化；2小时刷新怪允许玩家上线遇到已刷新实例。\n\n'+table(['档位/首领','金币/次','元宝/次','刷新','装备'],[[b['id']+' '+b['name'],amount(b['gold']),f"{b['yuanbaoMin']}～{b['yuanbaoMax']}",str(b['respawnMinutes'])+'分钟',str(b['guaranteedEquipmentRolls'])+'件保证'+(f" + {b['extraEquipmentChanceBps']/100:g}%再出1件" if b['extraEquipmentChanceBps'] else '')] for b in bosses])+ '\n\n元宝在闭区间内均匀整数抽取，符合领奖资格的击杀100%掉落，不再二次抽“是否出元宝”。一条击杀仅归属一个角色；首版不按队伍人数复制奖励。每天北京时间00:00重置，全部BOSS共享每角色24次完整奖励；达到次数后只给20%金币、0元宝、0装备，界面展示剩余次数。该上限是公开产品规则草案，用于约束持续挂机，不是当前已存在的功能。无额外首杀奖。\n\n'+table(['档位','入门','成长','进阶','名器','王者','天龙'],[[b['id']]+[f'{w:g}%' for w in b['equipmentTierWeights']] for b in bosses])+ '\n\n每件装备先抽档位，再在该档可掉落的真实装备ID中等概率抽1件。保证2件意味着2次独立抽取，可重复；掉落实例不同。不要把权重误接成每件目录装备各自判定。天龙仅B5/B6有低概率；本方案不设置按日必得，30天预算不等于30天必得天龙。',
'## 普通怪金币与装备\n\n下表是未来正式战斗的奖励模板，不调整现有地图出生。普通怪每次给区间内均匀整数金币，元宝为0。以约5～12秒击杀、保留跑图时间为初始目标；怪物HP/防御须在装备成长接入后校准，150HP/5秒重生的展示基线不能直接作为正式经济。\n\n'+table(['区域','金币/只','装备概率','建议重生'],[[n['name'],f"{n['goldMin']}～{n['goldMax']}",f"{n['equipmentChanceBps']/100:g}%",f"{n['proposedRespawnMs']/1000:g}秒"] for n in normal])+ '\n\n'+table(['区域','入门','成长','进阶','名器','王者','天龙'],[[n['name']]+[f'{w:g}%' for w in n['equipmentTierWeights']] for n in normal])+ '\n\n盟重不产怪、不产币。沃玛/瘟疫/魔龙/火龙的普通怪奖励表只是预留；当前火龙峡谷已有魔龙教主、沃玛寺庙已有沃玛教主，两处实际field状态保持。瘟疫之地和魔龙荒原仍为safe，不自动恢复Demo测试怪物。',
'## 装备回收\n\n严格沿现有六档。表中为首饰单件价格，武器×2、衣服×1.5，金币与元宝分别向下取整；63件逐项价格见文末与JSON。\n\n'+table(['档位','首饰金币','首饰元宝','武器金币/元宝','衣服金币/元宝'],[[tier,amount(g),y,f'{amount(g*2)} / {y*2}',f'{amount(g*1.5)} / {math.floor(y*1.5)}'] for tier,g,y in zip(tiers,base_recycle_gold,base_recycle_yuanbao)])+'\n\n只回收实际掉落且持有的装备实例。目录浏览、外观解锁、当前默认穿戴和调试选择不能产生可回收数量。每实例只能结算一次；重复同名装备各有instanceId。已佩戴、锁定、魔血石禁回收。已有强化/极品的装备需单件明确操作，不进入批量选择；回收不返强化费用，不为极品追加元宝，避免购买—强化—回收套利。\n\n例：井中月（进阶武器）16,000金币+4元宝；战神盔甲（成长衣服）3,000金币；屠龙（名器武器）60,000金币+24元宝；天龙圣衣450,000金币+180元宝。',
'## 装备强化\n\n每件+0～+10，100%成功，无掉级和碎装。下表是进阶首饰基准；其他费用乘品级倍率和部位倍率。金币向上取到100，元宝向上取整数。\n\n'+table(['目标等级','金币基准','元宝基准','累计属性提升'],[[i+1,amount(enhance_gold[i]),enhance_yuanbao[i],f'+{enhance_bonus_bps[i]/100:g}%'] for i in range(10)])+'\n\n品级倍率：入门0.5、成长0.75、进阶1、名器1.5、王者2、天龙3。部位倍率：武器2、衣服1.5、首饰1。只强化物品已有的攻击、防御和最大生命；不存在的属性不造数值，攻速/暴击/爆率/回血不乘强化。基础与极品先相加，再乘强化系数，遵守当前详情约定；内部保留千分位、角色结算末端才取整，避免低属性装备强化几级显示完全无变化。\n\n强化转移建议：同kind、目标未强化，收50,000金币；转走原件的实际金币/元宝投入余额，原件归零；目标按自己逐级费用扣各自币种余额，缺额补差，余额只能继续强化不能提现。不能把低档+10无补差变成天龙+10。此机制需记录每件真实投入，尚未实作。\n\n一套按武器1、衣服1、项链1、手镯2、戒指2计7件；两只手镯和戒指必须是两个实例。',
'## 魔血石\n\n第一阶创建角色获得，保持固定佩戴、不可掉落和回收；以下恢复为每秒固定HP，不是百分比。只对存活且未满血角色生效，不复活、不恢复超过生命上限。\n\n'+table(['阶','现有名称','本阶元宝','累计元宝','生命恢复/秒'],[[s['tier'],s['name'],amount(s['yuanbao']),amount(s['cumulativeYuanbao']),s['hpRegenMilli']/1000] for s in bloodstones])+ '\n\n当前回血管线在classic属性模式中生效，正式地图接入前要统一成长和回血管线，并按正式HP实测；不能仅填UI就声称已生效。',
'## 两小时产出核算\n\n以下为无充值、没有额外首杀奖的解析期望。已按实际可掉落装备ID算回收平均价；保留20%～30%装备发展、后期保留10%～15%，不是将全部装备都回收。元宝包含BOSS直掉和被回收装备。所有高级地图/BOSS均假设已另行完成接入；目前Project空图状态无法达到本表。\n\n'+table(['阶段','普通击杀','BOSS击杀','回收比例','会员假设','金币/2小时','元宝/2小时'],[[s['name'],s['normalKills'],','.join(k+'×'+str(v) for k,v in s['bossKills'].items()),f"{s['recyclingFraction']*100:g}%",s['vipLevel'],amount(s['total']['gold']),amount(s['total']['yuanbao'])] for s in scenarios])+ '\n\n30天毛产出（含首次赠送）：'+amount(gross30['gold'])+'金币、'+amount(gross30['yuanbao'])+'元宝。数字是期望，不是每场承诺。更高会员会略增装备数量，本表只用阶段代表档，未做逐日战力反馈仿真。\n\n'+table(['预算节点','技能目标','会员/石/7件强化','累计支出金币','累计支出元宝','剩余金币/元宝'],[[b['day'],','.join(k+str(v) for k,v in b['skills'].items()),f"V{b['vip']} / 石{b['stone']} / {b['equipmentTier']}+{b['equipmentEnhancement']}",amount(b['cost']['gold']),amount(b['cost']['yuanbao']),amount(b['remainder']['gold'])+' / '+amount(b['remainder']['yuanbao'])] for b in builds])+ '\n\n这只是资源预算可达性：7天是否打齐合适装备、能否打赢BOSS和角色等级仍需实机验证。基准30天预算可支持会员9、魔血石8与名器+9；会员10、名器+10及王者/天龙装备更高强化作为后续选择。若普通怪每只从5秒变成10秒，后期660只会显著挤占BOSS/跑图时间，不能继续宣称同样2小时收入；应减少击杀数重算或调整HP/奖励。\n\n持续挂机仍会产金币和回收币，24次BOSS限制不能完全消除24小时刷普通怪的收益。正式开放离线挂机、交易或多人分配前需另立模型；首版不承诺无限期货币稳定。',
'## 接入顺序与验收\n\n1. 钱包与真实装备实例库存，明确新角色/旧开发存档迁移。保留当前装备外观，不把63件目录一次性发入库存；旧测试货币和外观解锁不能直接进入正式经济。\n2. 正式奖励服务、持久化出生点时钟和领奖凭据。刷新/重开不能重置死亡计时或重新领取同一条奖励；独立RNG不影响战斗随机。\n3. 技能费用与真实等级、会员、回收，所有页面从同一份配置读数。技能书图标改为元宝并按真实费用显示。\n4. 强化与魔血石；将技能、强化、会员、回血效果连接到正式战斗属性管线。\n5. 获得单独地图/怪物授权后才布置新BOSS，校准HP/伤害与路线。保留当前地图模式、已安装怪物、人物比例和素材。\n6. 用新角色跑2小时、24小时和7/30天模拟：记录每小时金币元宝、技能/会员到达时间、库存与回收数量、重复入账、刷新利用。初版每小时产出与本表相差超过20%需调配置后重测。\n\n本轮检查：50条技能、10条会员、8条魔血石、63件价格、300条强化、6档BOSS；价格整数非负、档位权重和100%、当前ID覆盖、预算无负余额、20份所读源文件SHA在生成前后保持。未运行Creator/npm或浏览器战斗，因为运行代码未改；解析核算不等于战斗平衡测试通过。',
'## 63件装备价格明细\n\n'+table(['装备','品级','类别','金币','元宝','状态'],[[r['name'],r['tier'],r['kind'],amount(r['gold']),r['yuanbao'],'属性待确认，暂不随机掉落/强化' if r['attributePending'] else '价格草案'] for r in recycle]),
'## 全部技能逐级费用\n\n'+table(['技能','升级','金币','元宝'],[[r['name'],f"{r['fromLevel']}→{r['toLevel']}",amount(r['gold']),r['yuanbao']] for r in skills]),
'## 文件\n\n- proposal.json：完整设计数据，runtimeEnabled=false，不是运行时导入文件。\n- calculations.json：来源、回收、阶段收入、成长预算与70%/150%收入敏感性核算。\n- verification.json：配置检查结果及20份读取源文件SHA256。\n- build_proposal.py：从现有目录重算本方案；只写本目录。\n\n数据状态：用户已确认中速耐玩、元宝可打、会员可攒的成长方向；具体价格、掉落概率和接入仍为v1.1设计草案。本次只更新设计记录与当前资源现状，不执行运行修改或存档迁移。',
]
parts.insert(-3, '## 收入变化与后期边界\n\n下表固定上述30天目标支出，仅调整收入；它是压力核算，不是逐日战力反馈模拟。\n\n'+table(['效率','30天元宝','达成30天目标后的元宝差额'], [[label,amount(income['yuanbao']),amount(income['yuanbao']-builds[-1]['cost']['yuanbao'])] for label,income in [('70%慢速',calculations['sensitivity']['slow_70pct']),('100%基准',gross30),('150%快速',calculations['sensitivity']['fast_150pct'])]])+'\n\n技能全10级、会员10、魔血石8、七件名器全+10合计'+amount(max_budget['gold'])+'金币、'+amount(max_budget['yuanbao'])+'元宝，比基准30天元宝产出多'+amount(max_budget['yuanbao']-gross30['yuanbao'])+'。慢速玩家可先取会员8/石7/名器+8；快速玩家可能提前完成名器阶段，高档装备获取及更高品级强化另需时间。金币前期有积累属正常，不能把金币结余本身当成经济平衡已验证。')
(HERE / '方案.md').write_text('\n\n'.join(parts)+'\n',encoding='utf-8')
print(json.dumps({'output':str(HERE),'checksPassed':True,'skillTotal':calculations['allSkillsLevel10'],
                  'daily':[{k:s[k] for k in ['name','total']} for s in scenarios],
                  'gross30':gross30,'budgetRemainders':[{ 'day':b['day'],'balance':b['remainder']} for b in builds]},ensure_ascii=False,indent=2))
