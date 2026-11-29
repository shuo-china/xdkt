import { JsonAsset, Node, Rect, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { loadUI, uiNode } from './PopupSkin';

/** Equipment-only art; shared popup, item textures and navigation retain their own assets. */
export class EquipmentPageAssets {
    readonly frames:Record<string,SpriteFrame>={};
    readonly revision='equipment-page-second-20261113';
    private owned:SpriteFrame[]=[];
    static async load(){
        const kit=new EquipmentPageAssets();
        try{
            const [texture,manifest]=await Promise.all([
                loadUI('art/equipment-page-second-20261113/texture',Texture2D),
                loadUI('data/equipment-page-second-20261113',JsonAsset),
            ]);
            for(const [name,definition] of Object.entries(manifest.json.frames) as [string,any][]){
                const [x,y,w,h]=definition.rect,frame=new SpriteFrame();
                frame.reset({texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                if(definition.insets)[frame.insetLeft,frame.insetRight,frame.insetTop,frame.insetBottom]=definition.insets;
                kit.frames[name]=frame;kit.owned.push(frame);
            }
            return kit;
        }catch(error){kit.destroy();throw error;}
    }
    image(name:string,parent:Node,key:string,x:number,y:number,w:number,h:number,sliced=false){
        const node=uiNode(name,parent,x,y,w,h),sprite=node.addComponent(Sprite);
        sprite.spriteFrame=this.frames[key];sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        if(sliced)sprite.type=Sprite.Type.SLICED;
        node.getComponent(UITransform).setContentSize(w,h);return node;
    }
    destroy(){for(const frame of this.owned)frame.destroy();this.owned=[];}
}
