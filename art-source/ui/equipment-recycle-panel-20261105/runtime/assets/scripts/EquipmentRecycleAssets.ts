import { Node, Rect, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { loadUI, uiNode } from './PopupSkin';

/** Loaded only on the recycle entry, so its art cannot block other popup pages. */
export class EquipmentRecycleAssets {
    readonly frames:Record<string,SpriteFrame>={};
    static async load(){
        const assets=new EquipmentRecycleAssets();
        try{
            const [skin,controls]=await Promise.all(['skin','controls'].map(name=>loadUI('art/equipment-recycle-panel/'+name+'/texture',Texture2D)));
            assets.add('skin',skin,[0,0,1024,1536]);
            assets.add('empty',controls,[92,94,443,455]);
            assets.add('checked',controls,[719,94,443,455]);
            assets.add('partial',controls,[92,721,443,455]);
            return assets;
        }catch(error){assets.destroy();throw error;}
    }
    private add(name:string,texture:Texture2D,rect:number[]){
        const [x,y,w,h]=rect,frame=new SpriteFrame();
        frame.reset({texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;this.frames[name]=frame;
    }
    image(name:string,parent:Node,key:string,x:number,y:number,w:number,h:number){
        const n=uiNode(name,parent,x,y,w,h),sprite=n.addComponent(Sprite);
        sprite.spriteFrame=this.frames[key];sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        n.getComponent(UITransform).setContentSize(w,h);return n;
    }
    destroy(){for(const f of Object.values(this.frames))f.destroy();}
}
