import { UI_FONT } from './UiTypography';
import { Color, Graphics, Label, Mask, Node, ScrollView, Sprite, SpriteFrame, UITransform } from 'cc';
import { uiNode, uiText } from './PopupSkin';

export const ANNOUNCEMENT_PANEL_WIDTH=933;
const BODY_WIDTH=798, FONT_SIZE=41, LINE_HEIGHT=60, HEADER_LIFT=12, FOOTER_INSET=116;
const PARAGRAPH_GAP=18;
const INK='#5b361c';
export const ANNOUNCEMENT_FALLBACK={date:'',title:'暂无公告',body:'有新的游戏公告时，会在这里显示。',qqGroup:''};
export type AnnouncementData=typeof ANNOUNCEMENT_FALLBACK;

export function readAnnouncement(value:unknown):AnnouncementData {
    const source=value&&typeof value==='object'?value as Record<string,unknown>:{};
    const get=(name:keyof AnnouncementData,max:number)=>typeof source[name]==='string'
        ?(source[name] as string).slice(0,max):ANNOUNCEMENT_FALLBACK[name];
    const qqGroup=get('qqGroup',16).trim();
    return {date:get('date',50),title:get('title',160)||ANNOUNCEMENT_FALLBACK.title,
        body:get('body',6000).replace(/\r\n?/g,'\n'),qqGroup:/^[1-9]\d{4,11}$/.test(qqGroup)?qqGroup:''};
}

/** Break long lines for a Cocos Label without letting its wrapping trim whitespace. */
export function wrapAnnouncement(text:string,width:number,measure:(s:string)=>number):string[] {
    const lines:string[]=[];
    for(const paragraph of text.split('\n')){
        let line='';
        for(const char of paragraph){
            if(line&&measure(line+char)>width){
                // Keep Chinese closing punctuation with its previous glyph at an automatic line break.
                const glyphs=Array.from(line),last=glyphs[glyphs.length-1];
                if(glyphs.length>1&&/[，。！？、；：）】》」』]/.test(char)&&!/\s/.test(last)){
                    lines.push(glyphs.slice(0,-1).join(''));line=last;
                }else{lines.push(line);line='';}
            }
            line+=char;
        }
        lines.push(line);
    }
    return lines;
}
function label(name:string,parent:Node,value:string,x:number,y:number,width:number,size:number,bold=true,right=false){
    const l=uiText(name,parent,value,x,y,size,width,new Color().fromHEX(INK));
    l.isBold=bold;l.enableWrapText=false;l.enableOutline=false;
    l.node.getComponent(UITransform).setAnchorPoint(right?1:0,.5);
    l.horizontalAlign=right?Label.HorizontalAlign.RIGHT:Label.HorizontalAlign.LEFT;
    return l;
}
const color=(hex:string)=>new Color().fromHEX(hex);
function oval(g:Graphics,x:number,y:number,rx:number,ry:number,hex:string){
    g.fillColor=color(hex);g.ellipse(x,y,rx,ry);g.fill();
}
function box(g:Graphics,x:number,y:number,w:number,h:number,r:number,hex:string){
    g.fillColor=color(hex);g.roundRect(x,y,w,h,r);g.fill();
}
export function drawAnnouncementEntry(parent:Node,x:number,y:number){
    const node=uiNode('AnnouncementEntryIcon',parent,x,y,150,150);
    node.setScale(1.16,1.16,1);
    const g=node.addComponent(Graphics);
    box(g,-60,-64,120,122,23,'#744026');box(g,-59,-57,118,117,22,'#b4673b');
    box(g,-53,-49,106,103,17,'#e99855');box(g,-48,-44,96,95,14,'#d87a46');
    box(g,-32,-35,64,70,10,'#8a482c');box(g,-26,-26,53,62,8,'#f3d594');
    for(const [i,w] of [28,28,18].entries())box(g,-15,16-i*13,w,4,2,'#a6693d');
}
function drawQq(parent:Node,x:number,y:number){
    const g=uiNode('AnnouncementQqIcon',parent,x,y,80,88).addComponent(Graphics);
    // Classic QQ silhouette: round black tuxedo, gold beak and webbed feet, bright red scarf.
    g.fillColor=color('#643516');
    g.moveTo(-4,-33);g.bezierCurveTo(-11,-43,-35,-43,-36,-34);g.bezierCurveTo(-36,-27,-22,-24,-9,-25);
    g.lineTo(9,-25);g.bezierCurveTo(22,-24,36,-27,36,-34);g.bezierCurveTo(35,-43,11,-43,4,-33);g.close();g.fill();
    oval(g,-18,-32,15.5,7.4,'#f6b52c');oval(g,18,-32,15.5,7.4,'#f6b52c');
    g.fillColor=color('#181719');
    g.moveTo(0,43);g.bezierCurveTo(-20,43,-27,27,-27,11);g.bezierCurveTo(-38,0,-44,-21,-38,-24);g.bezierCurveTo(-34,-27,-29,-19,-27,-12);
    g.bezierCurveTo(-24,-28,-15,-36,0,-36);g.bezierCurveTo(15,-36,24,-28,27,-12);g.bezierCurveTo(30,-21,35,-28,39,-24);
    g.bezierCurveTo(45,-20,37,1,27,11);g.bezierCurveTo(27,27,20,43,0,43);g.close();g.fill();
    oval(g,1,-10,21,23,'#fff8e8');
    oval(g,-9,20,7.2,9.7,'#fffdf5');oval(g,-6.5,20,3.3,4.5,'#201c1c');oval(g,-5.5,21.5,1.25,1.4,'#fffdf5');
    g.strokeColor=color('#fffdf5');g.lineWidth=3.6;g.lineCap=Graphics.LineCap.ROUND;
    g.moveTo(4,20);g.quadraticCurveTo(12,29,19,20);g.stroke();
    g.fillColor=color('#df8d21');g.moveTo(-13,10);g.quadraticCurveTo(2,20,18,10);g.quadraticCurveTo(2,0,-13,10);g.fill();
    g.fillColor=color('#ffc64d');g.moveTo(-12,11);g.quadraticCurveTo(2,18,17,11);g.quadraticCurveTo(2,4,-12,11);g.fill();
    g.fillColor=color('#941e19');g.moveTo(-23,-4);g.lineTo(-10,-7);g.lineTo(-13,-26);g.quadraticCurveTo(-20,-30,-26,-24);g.close();g.fill();
    g.fillColor=color('#df322d');g.moveTo(-22,-5);g.lineTo(-12,-7);g.lineTo(-15,-24);g.quadraticCurveTo(-20,-27,-24,-23);g.close();g.fill();
    g.fillColor=color('#9d221b');g.moveTo(-27,7);g.quadraticCurveTo(0,-2,27,7);g.lineTo(29,-4);
    g.quadraticCurveTo(0,-18,-29,-4);g.close();g.fill();
    g.fillColor=color('#e54134');g.moveTo(-26,5);g.quadraticCurveTo(0,-4,26,5);g.lineTo(27,-3);
    g.quadraticCurveTo(0,-15,-27,-3);g.close();g.fill();
}

export class AnnouncementBody {
    readonly root:Node;
    readonly naturalHeight:number;
    private readonly viewport:Node;
    private readonly scroller:ScrollView;
    private readonly content:UITransform;
    private readonly footer:Node;
    private readonly textHeight:number;
    private readonly headerHeight=82;
    constructor(parent:Node,data:AnnouncementData,qqArt?:SpriteFrame){
        this.root=uiNode('AnnouncementControls',parent,0,HEADER_LIFT);
        const left=-BODY_WIDTH/2,right=BODY_WIDTH/2;
        const badge=uiNode('AnnouncementLatestBadge',this.root,left+93,-29,186,62);
        const badgeArt=badge.addComponent(Graphics);
        box(badgeArt,-93,-31,186,62,11,'#d0ae7c');
        box(badgeArt,-90,-28,180,56,8,'#f1ddb4');
        const badgeText=label('AnnouncementLatest',badge,'最新公告',0,0,169,36);
        badgeText.node.getComponent(UITransform).setAnchorPoint(.5,.5);
        badgeText.horizontalAlign=Label.HorizontalAlign.CENTER;
        label('AnnouncementDate',this.root,data.date,right,-29,340,34,false,true);
        const ctx=document.createElement('canvas').getContext('2d');
        const measure=(s:string,size:number,bold=false)=>{
            if(!ctx)return Array.from(s).length*size;
            ctx.font=(bold?'bold ':'')+size+'px '+UI_FONT;
            return ctx.measureText(s).width;
        };
        const nominalTitleSize=54;
        // Avoid a stray last glyph for near-fitting titles while still wrapping truly long titles.
        const preferred=Math.floor(nominalTitleSize*(BODY_WIDTH-7)/Math.max(1,measure(data.title,nominalTitleSize,true)));
        const titleSize=preferred>=49?Math.min(nominalTitleSize,preferred):nominalTitleSize;
        const titleLines=wrapAnnouncement(data.title,BODY_WIDTH-7,s=>measure(s,titleSize,true));
        const titleHeight=titleLines.length*65;
        const bodyTop=titleHeight+32;
        const sourceLines=data.body.split('\n');
        const groups=[sourceLines[0]];
        for(let i=1;i<sourceLines.length;i++){
            if(sourceLines[i-1].trim()&&sourceLines[i].trim())groups.push(sourceLines[i]);
            else groups[groups.length-1]+='\n'+sourceLines[i];
        }
        const paragraphs=groups.map(group=>wrapAnnouncement(group,BODY_WIDTH-7,s=>measure(s,FONT_SIZE)));
        this.textHeight=bodyTop+paragraphs.reduce((sum,lines)=>sum+lines.length*LINE_HEIGHT,0)
            +(paragraphs.length-1)*PARAGRAPH_GAP+10;
        this.viewport=uiNode('AnnouncementViewport',this.root,0,-this.headerHeight,BODY_WIDTH,1);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        const content=uiNode('AnnouncementScrollContent',this.viewport,0,.5,BODY_WIDTH,this.textHeight);
        this.content=content.getComponent(UITransform);this.content.setAnchorPoint(.5,1);
        const title=label('AnnouncementArticleTitle',content,titleLines.join('\n'),left,-9,BODY_WIDTH,titleSize);
        this.block(title,titleHeight,65);
        // Keep texture sizes bounded for edited announcements with very long bodies.
        let y=bodyTop,index=0;
        for(const lines of paragraphs){
            for(let i=0;i<lines.length;i+=16){
                const block=lines.slice(i,i+16);
                const body=label(index?'AnnouncementPlainText-'+index:'AnnouncementPlainText',content,
                    block.join('\n'),left,-y,BODY_WIDTH,FONT_SIZE,false);
                this.block(body,block.length*LINE_HEIGHT+8,LINE_HEIGHT);
                y+=block.length*LINE_HEIGHT;index++;
            }
            y+=PARAGRAPH_GAP;
        }
        this.scroller=this.viewport.addComponent(ScrollView);
        this.scroller.content=content;this.scroller.horizontal=false;this.scroller.vertical=true;
        this.scroller.elastic=false;this.scroller.inertia=true;
        this.footer=uiNode('AnnouncementFooter',this.root);
        const divider=uiNode('AnnouncementFooterDivider',this.footer,0,0,BODY_WIDTH,2.8).addComponent(Graphics);
        divider.fillColor=color('#b89976');
        divider.rect(left,-1.4,BODY_WIDTH,2.8);divider.fill();
        if(qqArt){
            const sprite=uiNode('AnnouncementQqIcon',this.footer,left+43,-64,78,94).addComponent(Sprite);
            sprite.spriteFrame=qqArt;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
            sprite.node.getComponent(UITransform).setContentSize(94*qqArt.originalSize.width/qqArt.originalSize.height,94);
        }else drawQq(this.footer,left+40,-64);
        label('AnnouncementQqLabel',this.footer,'官方QQ群',left+98,-64,390,42);
        label('AnnouncementQqNumber',this.footer,data.qqGroup||'待公布',right,-64,285,data.qqGroup?44:36,true,true);
        this.naturalHeight=this.headerHeight+this.textHeight+FOOTER_INSET+35-HEADER_LIFT;
    }
    private block(l:Label,height:number,lineHeight:number){
        l.node.getComponent(UITransform).setAnchorPoint(0,1);
        l.node.getComponent(UITransform).height=height;
        l.lineHeight=lineHeight;l.verticalAlign=Label.VerticalAlign.TOP;
        l.overflow=Label.Overflow.CLAMP;
    }
    layout(height:number,reset=false){
        const areaHeight=height+HEADER_LIFT;
        const visible=Math.min(this.textHeight,Math.max(90,areaHeight-this.headerHeight-FOOTER_INSET-35));
        this.viewport.setPosition(0,-this.headerHeight-visible/2);
        this.viewport.getComponent(UITransform).height=visible;
        this.scroller.enabled=this.textHeight>visible;
        if(reset||!this.scroller.enabled){
            this.scroller.stopAutoScroll();
            this.content.node.setPosition(0,visible/2);
            if(this.scroller.enabled)this.scroller.scrollToTop(0);
        }
        this.footer.setPosition(0,FOOTER_INSET-areaHeight);
    }
}

