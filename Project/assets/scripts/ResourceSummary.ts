import { POPUP_THEME, ResourceDisplay, resourceDisplay } from './PopupTheme';
import { Color, Graphics, Label, Node, Sprite, SpriteFrame, UITransform, Vec3 } from 'cc';
import { actionDensity, uiNode, uiText } from './PopupSkin';
import { RECYCLE_LAYOUT, RESOURCE_HEADING_WIDTH } from './PopupPresentation';
import type { ModalTemplate } from './ModalTemplate';

export { RESOURCE_HEADING_WIDTH };
export const RESOURCE_HEADING_HEIGHT=62;
const RESOURCE_FRAME_SIZE=POPUP_THEME.resourceFrame;
export const RESOURCE_FONT_SIZE=48;
export const RESOURCE_VERTICAL_GAP=24;
export const RESOURCE_ROW_HEIGHT=RESOURCE_FRAME_SIZE+2*RESOURCE_VERTICAL_GAP;
export const RESOURCE_FOOTER_HEIGHT=RESOURCE_HEADING_HEIGHT+2*RECYCLE_LAYOUT.resourceGap+RESOURCE_FRAME_SIZE;
export const RESOURCE_ICON_FRAME_FRACTION=POPUP_THEME.resourceIcon/RESOURCE_FRAME_SIZE;

type ResourceAmountView = { icon: Node | null; label: Label };
type ResourceSize = 'regular' | 'compact';
type ResourceGroupSpacing = 'cost' | 'standard';

/** Match the approved recycle row at the same gameplay width. */
export function resourcePixelsPerUnit(){
    const gameplayWidth=Math.min(window.innerWidth,window.innerHeight*720/1280,510);
    return gameplayWidth/1148;
}

export function resourceUnitIn(parent:Node, size:ResourceSize='regular'){
    return resourcePixelsPerUnit()*(size==='compact'?.8:1)/Math.max(.001,actionDensity(parent));
}

export function sizeResourceRow(row:Node,size:ResourceSize='regular',maxHeight=Infinity){
    const unit=Math.min(resourceUnitIn(row.parent,size),maxHeight/RESOURCE_FRAME_SIZE);
    row.setScale(unit,unit,1);
    return unit;
}

export function centerResourceAmounts(
    items: ReadonlyArray<ResourceAmountView>,
    maxWidth: number, centerX = 0, spacingUnit = 1, groupSpacing: ResourceGroupSpacing = 'cost',
) {
    layoutResourceAmounts(items, maxWidth, 'center', centerX, spacingUnit, groupSpacing);
}

/** Measure the text and lay out the entire row from its occupied width. */
export function layoutResourceAmounts(
    items: ReadonlyArray<ResourceAmountView>, maxWidth: number, alignment: 'left' | 'center',
    anchorX = 0, spacingUnit = 1, groupSpacing: ResourceGroupSpacing = 'cost',
) {
    if (!items.length) return;
    // The compact row scales the same token to 80%; caption and reward rows keep their own spacing.
    const groupGaps = items.slice(1).map((item,i) =>
        (groupSpacing==='cost' && items[i].icon && item.icon ? POPUP_THEME.costGroupGap : POPUP_THEME.groupGap) * spacingUnit);
    const iconGap = POPUP_THEME.resourceGap * spacingUnit;
    const iconWidths = items.map(({icon}) => icon ? icon.getComponent(UITransform).width : 0);
    const fixedWidth = iconWidths.reduce((sum, width) => sum + (width ? width + iconGap : 0), 0)
        + groupGaps.reduce((sum, gap) => sum + gap, 0);
    const available = Math.max(1, maxWidth - fixedWidth);
    const naturalWidths = items.map(({label}) => {
        label.enableWrapText = false;
        label.horizontalAlign = alignment === 'left' ? Label.HorizontalAlign.LEFT : Label.HorizontalAlign.CENTER;
        label.overflow = Label.Overflow.NONE;
        label.updateRenderData(true);
        return label.node.getComponent(UITransform).width;
    });
    const naturalTotal = Math.max(1, naturalWidths.reduce((sum, width) => sum + width, 0));
    const fit = Math.min(1, available / naturalTotal);
    const textWidths = items.map(({label}, i) => {
        const maxTextWidth = Math.max(1, naturalWidths[i] * fit);
        const text = label.node.getComponent(UITransform);
        if (text.width > maxTextWidth) {
            label.overflow = Label.Overflow.SHRINK;
            text.setContentSize(maxTextWidth, label.fontSize * 1.8);
        }
        return text.width;
    });
    const totalWidth = textWidths.reduce((sum, width) => sum + width, fixedWidth);
    let left = alignment === 'left' ? anchorX : anchorX - totalWidth / 2;
    items.forEach(({icon, label}, i) => {
        if (icon) {
            icon.setPosition(left + iconWidths[i] / 2, icon.position.y);
            left += iconWidths[i] + iconGap;
        }
        label.node.setPosition(left + textWidths[i] / 2, label.node.position.y);
        left += textWidths[i] + (groupGaps[i] ?? 0);
    });
}

/** Shared resource heading and compact equipment-frame row for travel and recycling. */
export function resourceHeading(parent:Node,name:string,title:string,y:number,dividerWidth=RESOURCE_HEADING_WIDTH){
    const root=uiNode(name+'Group',parent,0,y);
    const pill=uiNode(name+'Pill',root,0,0,320,RESOURCE_HEADING_HEIGHT),g=pill.addComponent(Graphics);
    g.fillColor=new Color(255,196,145);g.roundRect(-160,-31,320,62,30);g.fill();
    for(const side of [-1,1]){
        const n=uiNode(name+'Divider',root),line=n.addComponent(Graphics);line.fillColor=new Color(190,125,61);
        line.moveTo(side*160,0);line.lineTo(side*182,6);line.lineTo(side*dividerWidth/2,0);line.lineTo(side*182,-6);line.close();line.fill();
        line.moveTo(side*142,0);line.lineTo(side*151,9);line.lineTo(side*160,0);line.lineTo(side*151,-9);line.close();line.fill();
    }
    return {root,pill,label:uiText(name,root,title,0,0,43,260,new Color(125,73,35),true)};
}

/** Work upwards from the visible button face so extra touch padding never moves the currency. */
export function placeResourceRowAboveAction(row:Node,face:Node){
    const bounds=face.getComponent(UITransform);
    const top=bounds.convertToWorldSpaceAR(new Vec3(0,(1-bounds.anchorY)*bounds.height,0));
    const origin=row.parent.getComponent(UITransform).convertToNodeSpaceAR(top);
    row.setPosition(origin.x,origin.y+RESOURCE_ROW_HEIGHT*row.scale.y/2);
    return origin;
}

export function layoutResourceFooter(template:ModalTemplate,heading:Node,row:Node,face:Node,rowHeightCss?:number){
    const {unit,pixels}=template.footerMetricsIn(row.parent);
    const slotHeight=rowHeightCss===undefined?(RESOURCE_FOOTER_HEIGHT-RESOURCE_HEADING_HEIGHT)*unit:rowHeightCss/pixels;
    const rowUnit=sizeResourceRow(row,'regular',slotHeight*RESOURCE_FRAME_SIZE/RESOURCE_ROW_HEIGHT);
    const origin=placeResourceRowAboveAction(row,face);
    heading.setScale(unit,unit,1);
    heading.setPosition(origin.x,origin.y+RESOURCE_ROW_HEIGHT*rowUnit+RESOURCE_HEADING_HEIGHT*unit/2);
}
export function resourceAmount(parent:Node,name:string,x:number,y:number,purple:SpriteFrame,icon:SpriteFrame):Label{
    const frameSize=RESOURCE_FRAME_SIZE;
    const frame=uiNode(name+'Frame',parent,x,y,frameSize,frameSize);
    const background=frame.addComponent(Sprite);background.spriteFrame=purple;background.sizeMode=Sprite.SizeMode.CUSTOM;
    frame.getComponent(UITransform).setContentSize(frameSize,frameSize);
    const art=uiNode(name+'Icon',frame),sprite=art.addComponent(Sprite);
    sprite.spriteFrame=icon;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
    const iconSize=frameSize*RESOURCE_ICON_FRAME_FRACTION;
    const ratio=iconSize/Math.max(icon.originalSize.width,icon.originalSize.height);
    art.getComponent(UITransform).setContentSize(icon.originalSize.width*ratio,icon.originalSize.height*ratio);
    const label=uiText(name+'Value',parent,'',x,y,RESOURCE_FONT_SIZE,210,new Color(97,55,24));
    label.lineHeight=Math.round(RESOURCE_FONT_SIZE*1.2);
    return label;
}

export function setResourceValue(label:Label,value:ResourceDisplay){
    const {text,insufficient}=resourceDisplay(value);label.string=text;
    label.color=new Color().fromHEX(insufficient?POPUP_THEME.warning:POPUP_THEME.ink);
}
export function resourceEntry(parent:Node,name:string,y:number,frame:SpriteFrame,icon:SpriteFrame){
    const label=resourceAmount(parent,name,0,y,frame,icon);
    return {label,icon:parent.getChildByName(name+'Frame')};
}
