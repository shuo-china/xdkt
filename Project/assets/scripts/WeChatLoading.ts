import { BlockInputEvents, Color, Graphics, ImageAsset, Label, Layers, Node, Sprite, SpriteFrame, Texture2D, UITransform, screen, view } from 'cc';
import { applyUpdateOrReload } from './OnlinePlatform';
import { tap } from './UiControls';

type Phase = 'home'|'travel';
type Art = {frame:SpriteFrame;width:number;height:number};
const art:Partial<Record<Phase,Art>>={};
const requested=new Set<Phase>();
let phase:Phase='home',visible=true,percent=0,status='正在加载游戏…',destination='',failed=false;
let redraw=()=>{};
// Match the end of the native WeChat bootstrap HUD before scene loading starts.
const nativeBootEnd=16;
percent=nativeBootEnd;
const loading={
    progress(value:number,message:string){
        if(!visible||failed)return;
        const progress=phase==='home'?nativeBootEnd+value*(100-nativeBootEnd)/100:value;
        percent=Math.max(percent,Math.min(100,Math.round(progress)));
        status=message;redraw();
    },
    travel(name:string){
        phase='travel';visible=true;failed=false;percent=0;destination=name;status='正在加载地图…';redraw();
    },
    ready(){visible=false;redraw();},
    fail(_code:string,detail?:string){
        if(!visible)return;
        failed=true;status=detail||'加载失败，请重试';redraw();
    },
};

function preload(name:Phase){
    if(requested.has(name))return;
    requested.add(name);
    const image=new Image();
    image.onload=()=>{
        const texture=new Texture2D();
        texture.image=new ImageAsset(image);
        const frame=new SpriteFrame();
        frame.texture=texture;
        frame.packable=false;
        art[name]={frame,width:image.width,height:image.height};
        redraw();
    };
    image.onerror=()=>{requested.delete(name);};
    image.src='xiaodao-loading/'+name+'.jpg';
}

/** Canvas counterpart to the H5 loading overlay. State survives a scene swap. */
export function mountWeChatLoading(canvas:Node){
    window.gameLoading=loading;
    const make=(name:string,parent:Node,w=0,h=0)=>{
        const node=new Node(name);
        node.layer=Layers.Enum.UI_2D;parent.addChild(node);
        node.addComponent(UITransform).setContentSize(w,h);
        return node;
    };
    const root=make('WeChatLoading',canvas);
    root.addComponent(BlockInputEvents);
    const background=root.addComponent(Graphics);
    const artNode=make('LoadingPoster',root),sprite=artNode.addComponent(Sprite);
    sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
    const footer=make('LoadingFooter',root),paint=footer.addComponent(Graphics);
    const caption=(name:string,size:number)=>{
        const node=make(name,footer,660,58);
        const label=node.addComponent(Label);
        if((window as any).__xdLoadingFont)label.fontFamily=(window as any).__xdLoadingFont;
        label.fontSize=size;label.lineHeight=size+6;label.isBold=true;
        label.color=new Color(255,240,203);label.horizontalAlign=Label.HorizontalAlign.CENTER;
        label.enableOutline=true;label.outlineWidth=2;label.outlineColor=new Color(48,26,13);
        return label;
    };
    const title=caption('LoadingDestination',32),hint=caption('LoadingStatus',23),readout=caption('LoadingPercent',32);
    const retry=caption('LoadingRetry',23);
    retry.string='点击重试';tap(retry.node,()=>{if(failed)applyUpdateOrReload();});

    redraw=()=>{
        if(!root.isValid)return;
        root.active=visible;
        if(!visible)return;
        root.setSiblingIndex(canvas.children.length-1);
        // SHOW_ALL scales design units into physical pixels. getFrameSize() gives
        // CSS pixels, which underestimates the viewport on Retina WeChat devices.
        const visibleSize=view.getVisibleSize(), frameSize=screen.windowSize;
        const w=Math.max(visibleSize.width,frameSize.width/(view.getScaleX()||1));
        const h=Math.max(visibleSize.height,frameSize.height/(view.getScaleY()||1));
        root.getComponent(UITransform).setContentSize(w,h);
        background.clear();
        background.fillColor=phase==='home'?new Color(25,53,56):new Color(44,30,29);
        background.rect(-w/2,-h/2,w,h);background.fill();
        const image=art[phase];
        artNode.active=!!image;
        if(image){
            const scale=Math.max(w/image.width,h/image.height);
            const iw=image.width*scale,ih=image.height*scale;
            sprite.spriteFrame=image.frame;
            artNode.getComponent(UITransform).setContentSize(iw,ih);
            artNode.setPosition(phase==='travel'?Math.max(0,iw-w)*.42:0,0);
        }
        const y=-h*.404,bar=Math.min(w*.83,600),fill=(bar-12)*percent/100;
        footer.setPosition(0,y);
        paint.clear();
        const bottom=-h/2-y;
        if(phase==='home'){
            // The approved poster has a sample progress value baked in. Mask
            // that footer before painting the live progress and message.
            const top=h*.063;
            paint.fillColor=new Color(26,50,54);
            paint.rect(-w/2,bottom,w,top-bottom);paint.fill();
            for(let i=0;i<10;i++){
                paint.fillColor=new Color(26,50,54,Math.round(247-i*24.7));
                paint.rect(-w/2,top+i*h*.004,w,h*.004+.2);paint.fill();
            }
        }else{
            paint.fillColor=new Color(29,22,28,175);
            paint.rect(-w/2,bottom,w,Math.max(0,-bottom+66));paint.fill();
        }
        paint.fillColor=new Color(238,178,94);
        paint.roundRect(-bar/2,-20,bar,39,19);paint.fill();
        paint.fillColor=new Color(55,36,29);
        paint.roundRect(-bar/2+4,-16,bar-8,31,15);paint.fill();
        if(fill>0){
            paint.fillColor=new Color(33,151,240);
            paint.roundRect(-bar/2+6,-13,fill,25,Math.min(12,fill/2));paint.fill();
            paint.fillColor=new Color(83,222,255);
            paint.roundRect(-bar/2+7,2,Math.max(0,fill-2),8,Math.min(4,Math.max(0,fill-2)/2));paint.fill();
        }
        title.string=phase==='travel'?destination:'';
        title.node.setPosition(0,103);
        readout.string='正在加载··· '+percent+'%';readout.node.setPosition(0,54);
        hint.string=status;hint.node.setPosition(0,-50);
        retry.node.active=failed;retry.node.setPosition(0,-98);
    };
    preload('home');preload('travel');redraw();
}
