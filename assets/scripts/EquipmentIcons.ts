import { Sprite, SpriteFrame } from 'cc';
import { AssetScope } from './AssetScope';

/** One scene owns the catalogue frames used by equipment, loot and inventory cells. */
export class EquipmentIcons {
    readonly frames:Record<string,SpriteFrame>={};
    private scope=new AssetScope();
    private closed=false;
    async preload(items:readonly {id:string;texture?:string}[]){
        await Promise.all(items.filter(item=>item.texture).map(async item=>{
            const frame=await this.scope.load(item.texture+'/spriteFrame',SpriteFrame);
            if(!this.closed)this.frames[item.id]=frame;
        }));
    }
    bind(sprite:Sprite,item:{id:string;catalogId?:string},complete?:(frame:SpriteFrame)=>void){
        const frame=this.frames[item.catalogId||item.id]??null;
        sprite.spriteFrame=frame;
        if(frame)complete?.(frame);
    }
    destroy(){this.closed=true;this.scope.close();}
}
