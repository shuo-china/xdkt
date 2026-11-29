import { Graphics, Mask, Node } from 'cc';
import { APPROVED_STAT_RECTS, APPROVED_STAT_CONTOURS } from './StatIconGeometry';
import { PopupSkin, uiNode } from './PopupSkin';
/** One semantic icon set for equipment and character attributes. Never supplies attribute values. */
export const STAT_ICON_KEYS:Record<string,string>={attack:'attack',defense:'defense',maxHp:'maxHp',hpRegen:'hpRegen',hpRegenMilli:'hpRegen',critical:'critical',criticalRateBps:'critical',criticalDamage:'criticalDamage',criticalDamageBps:'criticalDamage',attackSpeed:'attackSpeed',attackSpeedBps:'attackSpeed',classicAttackSpeedPoints:'attackSpeed',dropRate:'dropRate',dropRateBonusBps:'dropRate',accuracy:'accuracy'};
export function statIcon(skin:PopupSkin,name:string,parent:Node,key:string,x:number,y:number,size:number){
    const mapped=STAT_ICON_KEYS[key]||'attack',resolved=skin.frames['stat-approved-'+mapped]?'stat-approved-'+mapped:'character-public-'+mapped;
    if(resolved.startsWith('stat-approved-')&&APPROVED_STAT_CONTOURS[mapped]){
        const rect=APPROVED_STAT_RECTS[mapped],scale=size/Math.max(rect[2],rect[3]),w=rect[2]*scale,h=rect[3]*scale;
        const root=uiNode(name,parent,x,y,w,h),mask=root.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const g=mask.subComp as Graphics;g.clear();APPROVED_STAT_CONTOURS[mapped].forEach(([px,py],i)=>{const dx=(px-rect[2]/2)*scale,dy=(rect[3]/2-py)*scale;if(i)g.lineTo(dx,dy);else g.moveTo(dx,dy);});g.close();g.fill();
        skin.icon(name+'Pixels',root,resolved,0,0,size);return root;
    }
    return skin.icon(name,parent,skin.frames[resolved]?resolved:'character-public-attack',x,y,size);
}
