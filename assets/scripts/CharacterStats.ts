import type { Battle } from './Battle';
import { formatRange,formatPercent,formatCriticalPercent } from './CharacterAttributes';

export function formatExperiencePercent(progress: number): string {
    return Math.round(progress * 1000) / 10 + '%';
}

/** Read-only projection of the current combat state; this panel assigns no progression rules. */
export function characterStats(battle:Battle,experienceProgress=0){
    const a=battle.characterAttributes,trial=battle.attributeProfile==='classic',progression=trial||!!battle.economy,level=progression?battle.progression.level:battle.data.hero_level[0].level;
    const cycle=battle.hero.skill.delayTime+battle.hero.skill.reloadTime;
    const progress=progression?battle.progression.progress:Math.max(0,Math.min(1,Number.isFinite(experienceProgress)?experienceProgress:0));
    return {
        identity:'战士 · Lv.'+level,
        experience:battle.economy?.level80Hint|| (progression?'经验 '+battle.progression.experience+' / '+battle.progression.requiredExperience:'经验 '+formatExperiencePercent(progress)),progress,
        maxHp:String(a.maxHp),hpRegen:Number((a.hpRegenMilli/1000).toFixed(3))+'点/秒',
        attack:formatRange(a.attackRange),defense:formatRange(a.defenseRange),
        critical:formatCriticalPercent(a.criticalRateBps),criticalDamage:formatCriticalPercent(a.criticalDamageBps),
        attackSpeed:(progression?1000/a.attackIntervalMs:cycle>0?1000*a.attackSpeedBps/10000/cycle:0).toFixed(1)+'次/秒',
        dropRate:'+'+formatPercent(a.dropRateBonusBps),
    };
}
