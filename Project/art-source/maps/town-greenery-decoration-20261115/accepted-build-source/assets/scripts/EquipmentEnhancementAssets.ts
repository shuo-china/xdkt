import { JsonAsset, Node, Rect, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { loadUI, uiNode } from './PopupSkin';

/** Feature-local loading keeps enhancement art failures out of unrelated popup flows. */
export class EquipmentEnhancementAssets {
    readonly frames:Record<string,SpriteFrame>={};
    static async load(){
        const art=new EquipmentEnhancementAssets();
        try{
            const [grid,detail,controls,layout]=await Promise.all([
                loadUI('art/equipment-enhancement-panel/grid/texture',Texture2D),
                loadUI('art/equipment-enhancement-panel/detail/texture',Texture2D),
                loadUI('art/equipment-enhancement-panel/controls/texture',Texture2D),
                loadUI('data/equipment-enhancement-art',JsonAsset)]);
            // These outer columns are entirely transparent; retain every visible art pixel.
            art.add('grid',grid,[22,0,grid.width-46,grid.height]);art.add('detail',detail,[0,0,detail.width,detail.height]);
            // Reuse the empty orange header to compose the detail header without its baked-in return button.
            art.add('detail-header-blank',detail,[769,91,223,96]);
            for(const [key,rect] of Object.entries(layout.json.frames))art.add(key,controls,rect as number[]);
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
