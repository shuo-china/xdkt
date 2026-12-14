# Crystal 参考下的保守数值修正（2026-11-17）

## 对照边界
Crystal 源码仅作为机制参考，本项目的会员、元宝价格、强化收益、怪物金币不是 Crystal 原表。本次不改人物等级/经验曲线、已有存档等级、怪物HP/攻击/刷新、装备掉率、回收价、BOSS/白野猪奖励，也未加入脱战回血或额外等级门槛。

## 已完成
- 正式经济战斗：防御按 Crystal MapObject.GetDefencePower 的闭区间均匀抽样，最终伤害=技能攻击减防御，最低0。不会沿用旧大数值百分比防御公式。attributeTrial和旧无经济测试路径仍保留原模式。
- 攻击截止时间独立于动画/移动取消；连续攻击保留小数时间余量，闲置不储存追补攻击。保持本项目1000ms基准及200%速度上限，不宣称采用Crystal等级攻速曲线（Crystal最低550ms）。会员1%至5%的既有速度加成现在均可在长期实际攻击中体现。
- 攻杀普通攻击采用 max(原百分比结果, 基础攻击+技能等级)，主动技能不叠加；旧高攻收益不降低。
- 强化成功率最低50%；失败仍掉1级且全额扣材料/货币，最低0级。已有强化等级不变。
- 金镯改1–1攻击/0–1防御；战神镯改1–5攻击/1–2防御；天龙链改5–11攻击。ID、拥有实例及掉落归属不变。
- 三种高耐久普通怪金币补偿：钢牙90–150、黑锷110–190、沃玛卫士150–250；经验/元宝/装备概率不变。
- 三主动技能4级费用：烈火420000金币+106元宝，开天560000+140，逐日700000+176；均为3级费用2倍，技能伤害与冷却不变。
- VIP每级元宝100/300/600/1000/2000/3000/4500/6000/8000/10000，累计35500。属性不增，已买等级不改、不自动返差价。

## 验证
`node tools/crystal-combat-corrections-test.cjs`：防御、技能、600秒会员计时、移动取消、存档、价格与累计。
`node tools/enhancement-unlimited-test.cjs`、`node tools/equipment-attributes-20261116-test.cjs`、`node tools/monster-rewards-20261116-test.cjs`、`node tools/equipment-drop-tables-20261116-test.cjs`：强化、装备、奖励及24万掉落样本。

22种怪×1/10/20/30/50级×10种子的单挑对照表明：初始木剑布衣、1HP/秒回血、无主动技能，无会员无强化情况下，1级森林三怪仍全部胜；10级蝎子仍全部胜。低防硬扛跨级怪更脆，高防的作用恢复。30级无强化天龙整套、一级血石对沃玛教主从旧公式0/10胜变成新公式10/10胜。此为平地贴身模型，不代表真实玩家跑路/多怪围攻效率。

尚待明确的玩法取舍：经验曲线、怪物脱战重置/回血、等级门槛、整图挂机供给与金币长期通胀。没有把未验证的候选当作已修复。

## 2026-11-17 follow-up playability review

Synthetic actual-Battle benchmark, not a naturally acquired save: 20 fixed seeds per case, one stationary opponent, VIP0, Gongsha4 and unlocked actives3. Gear is best within the named tier, uniformly enhanced, with the specified recovery stone. No travel, pack combat, player evasion, equipment-acquisition time or full economy progression is modeled.

After 540 baseline + 540 candidate fights, adopted only these centralized template changes:
- whiteBoar HP 2000 -> 1400. Attack/rewards unchanged. Level20 progression gear +5/stone3: 1/20 -> 10/20 wins; winner mean 26.75 -> 17.15 seconds. Still a strong high-reward ordinary/elite opponent, not guaranteed at this loadout.
- huangquanLeader HP 10000 -> 6500, attack interval1200 ->1800ms. Attack45–85/rewards unchanged. Level40 named gear +10/stone5: 6/20 ->20/20 wins, winner mean42.92 ->30.15sec, remaining HP61.33 ->441.5. +5/stone3 remains0/20, though enemy remaining HP6406 ->1198.
- magicDragonLord HP4000 ->9000, fixed70 attack -> uniform60–120. Interval1200ms/rewards unchanged. Level50 Tianlong +5/stone3:20/20 both, 13.85 ->33.45sec, remaining HP976.85 ->531.15 of989. Unenhanced set loses; +10 still wins. Closes the previous full-armor immunity and unusually easy late-map reward route without weakening equipment globally.

No further economic changes: reinforcement already has broad cost variance (independent1500-run weapon model: +20 mean2.68m gold/10444 yuanbao; +30 10.32m/60693; p90 around2x means). These are cost estimates, not an acceptable-grind-time assertion; acquired-income pacing remains unproven. Failure still drops one level and consumes full costs. No permanent save data edited, no refunds or automatic rebalance of inventories.

Added stress test: actual Battle20 configurations ×600sec, including 0.01% increments and speed cap, active cooldown exclusion, one-hit-per-release and attack capture across mid-windup gear changes. Migration preserves loot/RNG/cooldowns, apart from prior three approved gold deltas. Build-field browser test verifies new templates in three real compiled scenes using isolated test storage.

Full npm test still fails at pre-existing warrior-formulas-test.cjs:95 old sheep HP expectation60 versus current20. Dedicated current balance, migration, boss reward, equipment and browser suites are the acceptance gates; do not report all historical tests green.
