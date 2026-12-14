import { SkillId } from './ProjectUIState';

/** Presentation examples only. No import from Battle, no writes, and no progression/save owner. */
export interface SkillPreview {
    id:SkillId;name:string;level:number;maxLevel:number;
    state:'max'|'upgrade'|'insufficient'|'unlearned'|'locked';
    description:string;effect:string;current:string;next?:string;
    gold?:number;books?:number;unlockLevel?:number;requirement?:string;
}
export const SKILL_PREVIEW_BALANCE=Object.freeze({gold:18600,books:42});
export const SKILL_LIST_PREVIEW:ReadonlyArray<SkillPreview>=[
    {id:'gongsha',name:'攻杀剑术',level:4,maxLevel:4,state:'max',
        description:'凝聚力量挥出强劲剑击，以近身剑术迎击面前的敌人。',
        effect:'剑术精通',current:'已达最高等级'},
    {id:'cisha',name:'刺杀剑术',level:3,maxLevel:4,state:'upgrade',
        description:'挥出直线剑气，攻击前方敌人。近身目标承受剑击，远处目标受到穿透剑气伤害。',
        effect:'穿透伤害',current:'120%',next:'135%',gold:2000,books:20},
    {id:'liehuo',name:'烈火剑法',level:2,maxLevel:4,state:'insufficient',
        description:'将烈焰凝聚于剑刃，随下一次近身攻击释放，对目标造成烈焰剑击伤害。',
        effect:'烈焰伤害',current:'160%',next:'175%',gold:5000,books:60},
    {id:'kaitian',name:'开天斩',level:0,maxLevel:4,state:'unlearned',
        description:'凝聚剑势向前劈斩，释放强劲剑气，攻击正前方直线范围内的敌人。',
        effect:'剑气伤害',current:'未学习',next:'200%',gold:8000,books:30},
    {id:'zhuri',name:'逐日剑法',level:0,maxLevel:4,state:'locked',unlockLevel:30,
        description:'向前释放疾速剑气，对直线上的敌人造成伤害，适合迎击前方排列的目标。',
        effect:'剑气伤害',current:'未学习',next:'180%',gold:12000,books:50},
];
export function skillPreviewNotice(skill:SkillPreview){
    if(skill.state==='max')return '已满级样式预览 · 技能成长暂未开放';
    if(skill.state==='locked')return '解锁条件为预览 · 学习功能暂未开放';
    return (skill.level?'升级':'学习')+'功能暂未开放 · 不会消耗资源';
}
