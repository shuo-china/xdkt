import { Color, EditBox, Graphics, Label, Node, UITransform } from 'cc';
import { uiNode } from './PopupSkin';
import { POPUP_THEME } from './PopupTheme';
import { UI_FONT } from './UiTypography';

export const PAPER_INPUT_HEIGHT=98;

/** Shared inset-paper input used by the gift-code and rename dialogs. */
export function createPaperInput(parent:Node,name:string,y:number,placeholder:string,maxLength:number){
    const field=uiNode(name+'Frame',parent,0,y,668,PAPER_INPUT_HEIGHT);
    const frame=field.addComponent(Graphics);
    // An inset paper well, with the warm rim and ivory highlight of the card.
    for(const [y,width,height,color] of [
        [-2,668,98,'#fff0ce'],[1,668,96,'#996b3d'],[1,660,88,'#d3b487'],[-2,652,79,'#fff2d9'],
    ] as const){
        frame.fillColor=new Color().fromHEX(color);
        frame.roundRect(-width/2,y-height/2,width,height,15);frame.fill();
    }
    const host=uiNode(name+'Input',parent,0,y,654,128);
    const input=host.addComponent(EditBox);
    input.inputMode=EditBox.InputMode.SINGLE_LINE;
    input.inputFlag=EditBox.InputFlag.DEFAULT;
    input.returnType=EditBox.KeyboardReturnType.DONE;
    input.maxLength=maxLength;
    input.placeholder=placeholder;
    for(const label of [input.textLabel,input.placeholderLabel]){
        label.node.getComponent(UITransform).setAnchorPoint(0,1);
        label.fontFamily=UI_FONT;label.fontSize=43;label.lineHeight=56;
        label.overflow=Label.Overflow.CLAMP;
        label.horizontalAlign=Label.HorizontalAlign.CENTER;label.verticalAlign=Label.VerticalAlign.CENTER;
        label.color=new Color().fromHEX(label===input.textLabel?POPUP_THEME.ink:'#886747');
    }
    return input;
}

