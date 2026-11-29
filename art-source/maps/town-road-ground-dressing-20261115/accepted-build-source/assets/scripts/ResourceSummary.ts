import { Color, Graphics, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { uiNode, uiText } from './PopupSkin';

/** Shared resource heading and compact equipment-frame row for travel and recycling. */
export function resourceHeading(parent:Node,name:string,title:string,y:number){
    const pill=uiNode(name+'Pill',parent),g=pill.addComponent(Graphics);
    g.fillColor=new Color(255,196,145);g.roundRect(-160,y-31,320,62,30);g.fill();
    for(const side of [-1,1]){
        const n=uiNode(name+'Divider',parent),line=n.addComponent(Graphics);line.fillColor=new Color(190,125,61);
        line.moveTo(side*160,y);line.lineTo(side*182,y+6);line.lineTo(side*343,y);line.lineTo(side*182,y-6);line.close();line.fill();
        line.moveTo(side*142,y);line.lineTo(side*151,y+9);line.lineTo(side*160,y);line.lineTo(side*151,y-9);line.close();line.fill();
    }
    return uiText(name,parent,title,0,y,43,260,new Color(125,73,35));
}
export function resourceAmount(parent:Node,name:string,x:number,y:number,purple:SpriteFrame,icon:SpriteFrame):Label{
    const frame=uiNode(name+'Frame',parent,x,y,92,92),s=frame.addComponent(Sprite);s.spriteFrame=purple;s.sizeMode=Sprite.SizeMode.CUSTOM;frame.getComponent(UITransform).setContentSize(92,92);
    const art=uiNode(name+'Icon',frame,0,0,66,66),is=art.addComponent(Sprite);is.spriteFrame=icon;is.sizeMode=Sprite.SizeMode.CUSTOM;is.trim=false;
    const ratio=66/Math.max(icon.originalSize.width,icon.originalSize.height);art.getComponent(UITransform).setContentSize(icon.originalSize.width*ratio,icon.originalSize.height*ratio);
    return uiText(name+'Value',parent,'',x+148,y,37,210,new Color(97,55,24));
}
