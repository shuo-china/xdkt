import { SkillId } from './ProjectUIState';
import { GONGSHA_ATTACK_BONUS } from './SkillConfig';

/** Presentation examples only. No import from Battle, no writes, and no progression/save owner. */
export interface SkillPreview {
    id:SkillId;name:string;level:number;maxLevel:number;
    state:'max'|'upgrade'|'insufficient'|'unlearned'|'locked';
    description:string;emphasis?:string;effect:string;current:string;next?:string;
    gold?:number;books?:number;unlockLevel?:number;requirement?:string;
}
// The trial previews training costs without a wallet.
export const SKILL_PREVIEW_BALANCE=Object.freeze({gold:null,books:null});
const gongshaBonus=`+${GONGSHA_ATTACK_BONUS} 点`;
export const SKILL_LIST_PREVIEW:ReadonlyArray<SkillPreview>=[
    {id:'cisha',name:'刺杀剑术',level:3,maxLevel:4,state:'upgrade',
        description:'普攻有概率释放剑气，\n造成群体攻击。',
        effect:'触发概率',current:'75%',next:'100%',gold:80000,books:80},
    {id:'gongsha',name:'攻杀剑术',level:4,maxLevel:4,state:'max',
        description:`本次普攻攻击力 ${gongshaBonus}。\n可以和刺杀剑术同时触发。`,emphasis:gongshaBonus,
        effect:'触发概率',current:'100%'},
    {id:'liehuo',name:'烈火剑法',level:2,maxLevel:4,state:'insufficient',
        description:'将烈焰凝于剑刃，\n对单个近身敌人造成重击。',
        effect:'伤害系数',current:'160%',next:'175%',gold:150000,books:150},
    {id:'kaitian',name:'开天斩',level:0,maxLevel:4,state:'unlearned',
        description:'迎面挥出一记重斩，\n劈伤前方一列敌人。',
        effect:'伤害系数',current:'',next:'200%',gold:200000,books:100},
    {id:'zhuri',name:'逐日剑法',level:0,maxLevel:4,state:'locked',unlockLevel:60,
        description:'向前疾射一道剑气，\n穿过前排击中后方敌人。',
        effect:'伤害系数',current:'',next:'180%',gold:300000,books:200},
];
export function skillPreviewNotice(skill:SkillPreview){
    if(skill.state==='max')return '已满级样式预览 · 技能成长暂未开放';
    if(skill.state==='locked')return '解锁条件为预览 · 学习功能暂未开放';
    return (skill.level?'升级':'学习')+'功能暂未开放 · 不会消耗资源';
}
