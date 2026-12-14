import { isValid, Sprite, SpriteFrame } from 'cc';
import { AssetScope } from './AssetScope';

/** Keep catalogue paths cheap. Decode an icon when a cell or a world drop first uses it. */
export class EquipmentIcons {
    readonly frames:Record<string,SpriteFrame>={};
    private paths=new Map<string,string>();
    private bindings=new WeakMap<Sprite,object>();
    private scope=new AssetScope();
    private closed=false;
    register(items:readonly {id:string;texture?:string}[]){
        for(const item of items)if(item.texture)this.paths.set(item.id,item.texture+'/spriteFrame');
    }
    clear(sprite:Sprite){
        this.bindings.delete(sprite);
        sprite.spriteFrame=null;
    }
    bind(sprite:Sprite,item:{id:string;catalogId?:string},complete?:(frame:SpriteFrame)=>void){
        const id=item.catalogId||item.id,frame=this.frames[id];
        if(frame){
            this.bindings.delete(sprite);
            sprite.spriteFrame=frame;
            complete?.(frame);
            return;
        }
        this.clear(sprite);
        const path=this.paths.get(id);
        if(!path||this.closed)return;
        const binding={};
        this.bindings.set(sprite,binding);
        void this.scope.load(path,SpriteFrame).then(loaded=>{
            if(this.closed)return;
            this.frames[id]=loaded;
            if(this.bindings.get(sprite)!==binding||!isValid(sprite,true)||!isValid(sprite.node,true))return;
            this.bindings.delete(sprite);
            sprite.spriteFrame=loaded;
            complete?.(loaded);
        },error=>{if(!this.closed&&this.bindings.get(sprite)===binding)console.warn('Equipment icon failed to load',path,error);});
    }
    destroy(){this.closed=true;this.scope.close();}
}
