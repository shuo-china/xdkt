import type { Battle } from './Battle';
import { formatRange,formatPercent } from './CharacterAttributes';

/** Read-only projection of the current combat state; this panel assigns no progression rules. */
export function characterStats(battle:Battle,experienceProgress=0){
    const a=battle.characterAttributes,level=battle.data.hero_level[0];
    const cycle=battle.hero.skill.delayTime+battle.hero.skill.reloadTime;
    const progress=Math.max(0,Math.min(1,Number.isFinite(experienceProgress)?experienceProgress:0));
    return {
        identity:'战士 · Lv.'+level.level,
        experience:'经验 '+(progress*100).toFixed(2)+'%',progress,
        maxHp:String(a.maxHp),hpRegen:Number((a.hpRegenMilli/1000).toFixed(3))+'点/秒',
        attack:formatRange(a.attackRange),defense:formatRange(a.defenseRange),
        critical:(a.criticalRateBps/100).toFixed(1)+'%',criticalDamage:formatPercent(a.criticalDamageBps),
        attackSpeed:(cycle>0?1000*a.attackSpeedBps/10000/cycle:0).toFixed(1)+'次/秒',
        dropRate:'+'+formatPercent(a.dropRateBonusBps),
    };
}
