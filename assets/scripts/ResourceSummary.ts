import { POPUP_THEME, ResourceDisplay, resourceDisplay } from './PopupTheme';
import { Color, Graphics, Label, Node, Sprite, SpriteFrame, UITransform, Vec3 } from 'cc';
import { uiNode, uiText } from './PopupSkin';
import { RECYCLE_LAYOUT, RESOURCE_HEADING_WIDTH } from './PopupPresentation';
import type { ModalTemplate } from './ModalTemplate';

export const RESOURCE_ICON_GAP=POPUP_THEME.resourceGap;
export { RESOURCE_HEADING_WIDTH };
const HEADING_HEIGHT=62;
const RESOURCE_FRAME_SIZE=POPUP_THEME.resourceFrame;
export const RESOURCE_FOOTER_HEIGHT=HEADING_HEIGHT+2*RECYCLE_LAYOUT.resourceGap+RESOURCE_FRAME_SIZE;
export const RESOURCE_ICON_FRAME_FRACTION=POPUP_THEME.resourceIcon/RESOURCE_FRAME_SIZE;

type ResourceAmountView = { icon: Node | null; label: Label };
type TextFit = 'equal' | 'proportional';

export function centerResourceAmounts(
    items: ReadonlyArray<ResourceAmountView>,
    maxWidth: number, centerX = 0, iconGap = RESOURCE_ICON_GAP, fit:TextFit='equal',
) {
    layoutResourceAmounts(items, maxWidth, 'center', centerX, iconGap, fit);
}

/** Fit and position the row, returning its width at the original font size. */
export function layoutResourceAmounts(
    items: ReadonlyArray<ResourceAmountView>, maxWidth: number, alignment: 'left' | 'center',
    anchorX = 0, iconGap = RESOURCE_ICON_GAP, fit:TextFit='equal',
) {
    if (!items.length) return 0;
    const groupGap = POPUP_THEME.groupGap;
    const iconWidths = items.map(({icon}) => icon ? icon.getComponent(UITransform).width : 0);
    const fixedWidth = iconWidths.reduce((sum, width) => sum + (width ? width + iconGap : 0), 0)
        + (items.length - 1) * groupGap;
    const available = Math.max(1, maxWidth - fixedWidth);
    const naturalWidths = items.map(({label}) => {
        label.enableWrapText = false;
        label.horizontalAlign = alignment === 'left' ? Label.HorizontalAlign.LEFT : Label.HorizontalAlign.CENTER;
        label.overflow = Label.Overflow.NONE;
        label.updateRenderData(true);
        return label.node.getComponent(UITransform).width;
    });
    const naturalTotal = Math.max(1, naturalWidths.reduce((sum, width) => sum + width, 0));
    const textWidths = items.map(({label}, i) => {
        const share = fit === 'proportional' ? naturalWidths[i] / naturalTotal : 1 / items.length;
        const maxTextWidth = Math.max(1, available * share);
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
        left += textWidths[i] + groupGap;
    });
    return fixedWidth + naturalTotal;
}

/** Shared resource heading and compact equipment-frame row for travel and recycling. */
export function resourceHeading(parent:Node,name:string,title:string,y:number){
    const root=uiNode(name+'Group',parent,0,y);
    const pill=uiNode(name+'Pill',root,0,0,320,HEADING_HEIGHT),g=pill.addComponent(Graphics);
    g.fillColor=new Color(255,196,145);g.roundRect(-160,-31,320,62,30);g.fill();
    for(const side of [-1,1]){
        const n=uiNode(name+'Divider',root),line=n.addComponent(Graphics);line.fillColor=new Color(190,125,61);
        line.moveTo(side*160,0);line.lineTo(side*182,6);line.lineTo(side*RESOURCE_HEADING_WIDTH/2,0);line.lineTo(side*182,-6);line.close();line.fill();
        line.moveTo(side*142,0);line.lineTo(side*151,9);line.lineTo(side*160,0);line.lineTo(side*151,-9);line.close();line.fill();
    }
    return {root,pill,label:uiText(name,root,title,0,0,43,260,new Color(125,73,35))};
}

/** Work upwards from the visible button face so extra touch padding never moves the currency. */
export function layoutResourceFooter(template:ModalTemplate,heading:Node,row:Node,face:Node){
    const bounds=face.getComponent(UITransform);
    const top=bounds.convertToWorldSpaceAR(new Vec3(0,(1-bounds.anchorY)*bounds.height,0));
    const place=(node:Node,above:number)=>{
        const {unit}=template.footerMetricsIn(node.parent);
        const origin=node.parent.getComponent(UITransform).convertToNodeSpaceAR(top);
        node.setScale(unit,unit,1);node.setPosition(origin.x,origin.y+above*unit);
    };
    place(row,RECYCLE_LAYOUT.resourceGap+RESOURCE_FRAME_SIZE/2);
    place(heading,RESOURCE_FOOTER_HEIGHT-HEADING_HEIGHT/2);
}
export function resourceAmount(parent:Node,name:string,x:number,y:number,purple:SpriteFrame,icon:SpriteFrame,frameSize=RESOURCE_FRAME_SIZE):Label{
    const frame=uiNode(name+'Frame',parent,x,y,frameSize,frameSize);
    const background=frame.addComponent(Sprite);background.spriteFrame=purple;background.sizeMode=Sprite.SizeMode.CUSTOM;
    frame.getComponent(UITransform).setContentSize(frameSize,frameSize);
    const art=uiNode(name+'Icon',frame),sprite=art.addComponent(Sprite);
    sprite.spriteFrame=icon;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
    const iconSize=frameSize*RESOURCE_ICON_FRAME_FRACTION;
    const ratio=iconSize/Math.max(icon.originalSize.width,icon.originalSize.height);
    art.getComponent(UITransform).setContentSize(icon.originalSize.width*ratio,icon.originalSize.height*ratio);
    return uiText(name+'Value',parent,'',x,y,37,210,new Color(97,55,24));
}

export function setResourceValue(label:Label,value:ResourceDisplay,grouped=false){
    const {text,insufficient}=resourceDisplay(value,grouped);label.string=text;
    label.color=new Color().fromHEX(insufficient?POPUP_THEME.warning:POPUP_THEME.ink);
}
export function resourceEntry(parent:Node,name:string,y:number,frame:SpriteFrame,icon:SpriteFrame,frameSize=RESOURCE_FRAME_SIZE){
    const label=resourceAmount(parent,name,0,y,frame,icon,frameSize);
    return {label,icon:parent.getChildByName(name+'Frame')};
}
