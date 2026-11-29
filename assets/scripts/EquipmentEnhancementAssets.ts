import { Font, JsonAsset, Node, Rect, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { loadUI, uiNode } from './PopupSkin';

/** Derived frames used by the enhancement list and detail panel. */
export class EquipmentEnhancementAssets {
    readonly frames:Record<string,SpriteFrame>={};
    font:Font;
    static async load(){
        const art=new EquipmentEnhancementAssets();
        try{
            const [controls,layout,selected,font]=await Promise.all([
                loadUI('art/equipment-enhancement-panel/controls/texture',Texture2D),
                loadUI('data/equipment-enhancement-art',JsonAsset),
                loadUI('art/equipment-enhancement-selected-second-20261115/selected-design/texture',Texture2D),
                loadUI('art/equipment-detail-pixel-faithful-20261113/detail-bold',Font)]);
            art.font=font;
            for(const [key,rect] of Object.entries(layout.json.frames))art.add(key,controls,rect as number[]);
            // Original pixels from the second image actually displayed in this chat.
            // Only blank controls and isolated decorations are used, never its sample text or item.
            for(const [key,rect] of Object.entries({
                'progress-arrow':[559,358,77,78],'divider-diamond':[580,651,30,29],
                'chance-left':[231,693,48,73],'chance-middle':[278,693,18,73],'chance-right':[911,693,48,73],
                'caption-left':[340,542,22,41],'caption-middle':[362,542,6,41],
                'button-left':[328,899,42,112],'button-middle':[387,899,18,112],'button-right':[820,899,42,112]
            }))art.add(key,selected,rect);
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
