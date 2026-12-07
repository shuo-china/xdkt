import { SkillId } from './ProjectUIState';
import { gongshaAttackBonus } from './SkillConfig';

/** Presentation examples only. No import from Battle, no writes, and no progression/save owner. */
export interface SkillPreview {
    id:SkillId;name:string;level:number;maxLevel:number;
    state:'max'|'upgrade'|'insufficient'|'unlearned'|'locked';
    description:string;effect:string;current:string;next?:string;
    attackBonus?:{current?:string;next?:string};
    gold?:number;books?:number;unlockLevel?:number;requirement?:string;
}
// The trial previews training costs without a wallet.
export const SKILL_PREVIEW_BALANCE=Object.freeze({gold:null,books:null});
export function gongshaAttackBonusText(level:number){
    return `+${gongshaAttackBonus(level)} 点`;
}
const gongshaPreviewLevel=4;
export const SKILL_LIST_PREVIEW:ReadonlyArray<SkillPreview>=[
    {id:'gongsha',name:'攻杀剑术',level:gongshaPreviewLevel,maxLevel:gongshaPreviewLevel,state:'max',
        description:'触发时强化本次普攻。\n可与刺杀同时触发。',
        effect:'触发概率',current:'100%',attackBonus:{current:gongshaAttackBonusText(gongshaPreviewLevel)}},
    {id:'cisha',name:'刺杀剑术',level:3,maxLevel:4,state:'upgrade',
        description:'普攻有概率释放剑气，\n造成群体攻击。',
        effect:'触发概率',current:'75%',next:'100%',gold:9170,books:64},
    {id:'liehuo',name:'烈火剑法',level:2,maxLevel:4,state:'insufficient',
        description:'将烈焰凝于剑刃，\n对单个近身敌人造成重击。',
        effect:'伤害系数',current:'180%',next:'220%',gold:18100,books:160},
    {id:'kaitian',name:'开天斩',level:0,maxLevel:4,state:'unlearned',
        description:'迎面挥出一记重斩，\n劈伤前方一列敌人。',
        effect:'伤害系数',current:'',next:'246%',gold:46500,books:482},
    {id:'zhuri',name:'逐日剑法',level:0,maxLevel:4,state:'locked',unlockLevel:60,
        description:'向前疾射一道剑气，\n穿过前排击中后方敌人。',
        effect:'伤害系数',current:'',next:'169%',gold:185180,books:2401},
];
export function skillPreviewNotice(skill:SkillPreview){
    if(skill.state==='max')return '已满级样式预览 · 技能成长暂未开放';
    if(skill.state==='locked')return '解锁条件为预览 · 学习功能暂未开放';
    return (skill.level?'升级':'学习')+'功能暂未开放 · 不会消耗资源';
}
