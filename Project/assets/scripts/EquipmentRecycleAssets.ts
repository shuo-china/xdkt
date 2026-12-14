import { JsonAsset, Node, Rect, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { loadUI, uiNode } from './PopupSkin';

type Region=[number,number,number,number,number,number];

/** The last two coordinates of each atlas region are its position in the approved design. */
export class EquipmentRecycleAssets {
    readonly frames:Record<string,SpriteFrame>={};
    regions:Record<string,Region>;
    static async load(){
        const art=new EquipmentRecycleAssets();
        const [texture,data]=await Promise.all([
            loadUI('art/recycle-body-controls/texture',Texture2D),
            loadUI('data/recycle-body-frames',JsonAsset),
        ]);
        art.regions=data.json as Record<string,Region>;
        const [x,y,w,h]=art.regions.protection;
        const [checkX,checkY,checkW,checkH,checkLeft,checkTop]=art.regions['tier-checked-战神'];
        const [cardX,cardY,,,cardLeft,cardTop]=art.regions['tier-colored-战神'];
        const frames={
            ...art.regions,
            // Sample the same inset in the check overlay and the empty slot underneath it.
            'status-checked':[checkX+5,checkY+5,checkW-10,checkH-10],
            'status-empty':[cardX+checkLeft-cardLeft+5,cardY+checkTop-cardTop+5,checkW-10,checkH-10],
            'protection-shield':[x,y,154,h],
            'protection-fill':[x+152,y,14,h],
            'protection-end':[x+w-42,y,42,h],
        };
        for(const [key,[x,y,w,h]] of Object.entries(frames)){
            if(key==='protection')continue;
            const frame=new SpriteFrame();
            frame.reset({texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
            frame.packable=false;art.frames[key]=frame;
        }
        return art;
    }
    image(name:string,parent:Node,key:string,x:number,y:number,w:number,h:number){
        const node=uiNode(name,parent,x,y,w,h),sprite=node.addComponent(Sprite);
        sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        sprite.spriteFrame=this.frames[key];
        node.getComponent(UITransform).setContentSize(w,h);
        return node;
    }
    place(name:string,parent:Node,key:string){
        const [,,w,h,x,y]=this.regions[key];
        return this.image(name,parent,key,x+w/2,-y-h/2,w,h);
    }
    destroy(){for(const frame of Object.values(this.frames))frame.destroy();}
}
