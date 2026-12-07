import { Font, JsonAsset, Node, Rect, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { loadUI, uiNode } from './PopupSkin';

/** Derived frames used by the enhancement list and detail panel. */
export class EquipmentEnhancementAssets {
    readonly frames:Record<string,SpriteFrame>={};
    readonly reference:Record<string,{x:number;y:number;width:number;height:number}>={};
    font:Font;
    static async load(){
        const art=new EquipmentEnhancementAssets();
        try{
            const [controls,layout,approved,approvedLayout,sparks,font]=await Promise.all([
                loadUI('art/equipment-enhancement-panel/controls/texture',Texture2D),
                loadUI('data/equipment-enhancement-art',JsonAsset),
                loadUI('art/equipment-enhancement-panel/approved-detail/texture',Texture2D),
                loadUI('data/equipment-enhancement-approved-layout',JsonAsset),
                loadUI('art/equipment-enhancement-panel/forge-burst-20261201/texture',Texture2D),
                loadUI('art/equipment-detail-pixel-faithful-20261113/detail-bold',Font)]);
            art.font=font;
            art.add('forge-sparks',sparks,[0,0,sparks.width,sparks.height]);
            for(const [key,rect] of Object.entries(layout.json.frames))art.add(key,controls,rect as number[]);
            for(const [key,part] of Object.entries(approvedLayout.json.frames) as [string,{rect:number[];source:number[]}][]){
                if(key==='forge-vignette')continue;
                art.add(key,approved,part.rect);
                const [x,y,right,bottom]=part.source;
                art.reference[key]={x,y,width:right-x,height:bottom-y};
            }
            const surface=art.frames.surface;
            [surface.insetLeft,surface.insetRight,surface.insetTop,surface.insetBottom]=[52,52,151,55];
            return art;
        }catch(error){art.destroy();throw error;}
    }
    private add(key:string,texture:Texture2D,rect:number[]){
        const [x,y,w,h]=rect,frame=new SpriteFrame();
        frame.reset({texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;this.frames[key]=frame;
    }
    image(name:string,parent:Node,key:string,x:number,y:number,w:number,h:number){
        const n=uiNode(name,parent,x,y,w,h),s=n.addComponent(Sprite);s.spriteFrame=this.frames[key];
        s.trim=false;s.sizeMode=Sprite.SizeMode.CUSTOM;n.getComponent(UITransform).setContentSize(w,h);return n;
    }
    destroy(){Object.values(this.frames).forEach(frame=>frame.destroy());}
}
