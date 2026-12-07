import type { Battle } from './Battle';
import { formatRange } from './CharacterAttributes';

const formatStatPercent=(bps:number)=>Math.round(bps/10)/10+'%';

export function formatExperiencePercent(progress: number): string {
    if (!Number.isFinite(progress) || progress <= 0) return '0%';
    if (progress >= 1) return '100%';
    // Keep the usual one-decimal rounding, without advertising a level-up early.
    return Math.min(999, Math.round(progress * 1000)) / 10 + '%';
}

/** Read-only projection of the current combat state; this panel assigns no progression rules. */
export function characterStats(battle:Battle,experienceProgress=0){
    const a=battle.characterAttributes,trial=battle.attributeProfile==='classic',progression=trial||!!battle.economy,level=progression?battle.progression.level:battle.data.hero_level[0].level;
    const attackSpeedBps=progression?10000+a.attackSpeedBonusBps:a.attackSpeedBps;
    const progress=progression?battle.progression.progress:Math.max(0,Math.min(1,Number.isFinite(experienceProgress)?experienceProgress:0));
    return {
        identity:'战士 · Lv.'+level,
        experience:progression?'经验 '+battle.progression.experience+' / '+battle.progression.requiredExperience:'经验 '+formatExperiencePercent(progress),progress,
        maxHp:String(a.maxHp),hpRegen:Math.round(a.hpRegenMilli/100)/10+'点/秒',
        attack:formatRange(a.attackRange),defense:formatRange(a.defenseRange),
        critical:formatStatPercent(a.criticalRateBps),criticalDamage:formatStatPercent(a.criticalDamageBps),
        attackSpeed:formatStatPercent(attackSpeedBps),
        moveSpeed:formatStatPercent(10000+a.moveSpeedBonusBps),monsterDamage:'+'+formatStatPercent(a.monsterDamageBonusBps),
        dropRate:'+'+formatStatPercent(a.dropRateBonusBps),
    };
}
