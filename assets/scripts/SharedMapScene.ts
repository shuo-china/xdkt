import { AssetScope } from './AssetScope';
import { Node, UITransform, Sprite, SpriteFrame, Layers, resources, Rect, Size, isValid, view, assetManager, AssetManager } from 'cc';
import { MapSpriteAnimation, mapAnimationFrame } from './MapSpriteAnimation';

export interface SharedMapProp {
    assetId:string; x:number; y:number; scale:number;
    pivot:[number,number]; rotation:number; layer:string; depth:number;
    /** Editor exports may retain rounded display sizes independently of source pixels. */
    width?:number; height?:number; flipX?:boolean;
}
export interface SharedMapSceneData {
    sourceWidth:number; sourceHeight:number; displayScale:number; background:number[];
    floorChunks:{texture:string;x:number;y:number;width:number;height:number}[];
    props:SharedMapProp[];
    assets:Record<string,{texture:string;width:number;height:number;sha256:string;animation?:MapSpriteAnimation;visualBleed?:[number,number]}>;
    sourceMapId:string; registrySha256:string;
}

type Placement={
    name:string;texture:string;x:number;y:number;w:number;h:number;ax:number;ay:number;
    angle:number;flip:boolean;ground:boolean;depth:number;id?:string;animation?:MapSpriteAnimation;visualBleed?:[number,number];
};
type Bounds={left:number;right:number;bottom:number;top:number};
type Visual={node:Node;sprite:Sprite;pose?:Sprite;index?:number};
const CELL=256;

function bounds(p:Placement):Bounds{
    const r=p.angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
    const result={left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
    for(const edge of [-p.ax,1-p.ax])for(const side of [-p.ay,1-p.ay]){
        const x=edge*p.w*(p.flip?-1:1),y=side*p.h;
        const dx=p.x+x*c-y*s,dy=p.y+x*s+y*c;
        result.left=Math.min(dx,result.left);result.right=Math.max(dx,result.right);
        result.bottom=Math.min(dy,result.bottom);result.top=Math.max(dy,result.top);
    }
    return result;
}

/** Placement indices and collisions cover the whole map. Only the camera neighbourhood owns textures. */
export class SharedMapScene {
    private placements:Placement[]=[];
    private cells=new Map<string,number[]>();
    private pins=new Set<number>();
    private live=new Map<number,Visual>();
    private pool:Visual[]=[];
    private scope=new AssetScope();
    private bundles:AssetManager.Bundle[]=[];
    private frames=new Map<string,SpriteFrame>();
    private poses=new Map<string,SpriteFrame[]>();
    private visible=new Set<number>();
    private animated=new Map<number,{sprite:Sprite;durations:number[];total:number;index:number}>();
    private ground:Node;
    private objects:Node;
    private clock=0;
    private closed=false;
    private pending=false;
    private wanted='';
    private committed='';
    private next:Bounds;
    private resident:Bounds;
    private residentPaths=new Set<string>();
    private halfWidth=360;
    private halfHeight=640;
    waitingForView=false;
    private retryAt=0;
    constructor(readonly data:SharedMapSceneData,pinned:ReadonlySet<string>=new Set()){
        const d=data,s=d.displayScale;
        for(const c of d.floorChunks)this.index({
            name:'MapFloor-'+c.texture,texture:c.texture,x:(c.x+c.width/2-d.sourceWidth/2)*s,
            y:(d.sourceHeight/2-c.y-c.height/2)*s,w:c.width*s,h:c.height*s,ax:.5,ay:.5,angle:0,flip:false,ground:true,depth:0
        });
        for(const p of [...d.props].sort((a,b)=>a.depth-b.depth)){
            const a=d.assets[p.assetId];
            if(pinned.has(p.assetId))this.pins.add(this.placements.length);
            this.index({name:'MapProp-'+p.assetId,id:p.assetId,texture:a.texture,
                x:(p.x-d.sourceWidth/2)*s,y:(d.sourceHeight/2-p.y)*s,
                w:(p.width??a.width*p.scale)*s,h:(p.height??a.height*p.scale)*s,ax:p.pivot[0],ay:1-p.pivot[1],
                angle:p.rotation,flip:!!p.flipX,ground:p.layer==='rear',depth:(d.sourceHeight/2-p.depth)*s,animation:a.animation,visualBleed:a.visualBleed});
        }
    }
    private index(p:Placement){
        const id=this.placements.push(p)-1,b=bounds(p);
        // Animated poses, interaction bubbles and offset accessories can extend above their parent.
        const pad=p.animation?Math.max(p.w,p.h,p.animation.frameHeight*p.animation.pixelScale*this.data.displayScale):
            p.visualBleed?Math.hypot(p.w*p.visualBleed[0],p.h*p.visualBleed[1]):0;
        for(let x=Math.floor((b.left-pad)/CELL);x<=Math.floor((b.right+pad)/CELL);x++)
            for(let y=Math.floor((b.bottom-pad)/CELL);y<=Math.floor((b.top+pad)/CELL);y++){
                const key=x+','+y,cell=this.cells.get(key);
                if(cell)cell.push(id);else this.cells.set(key,[id]);
            }
    }
    private viewBounds(x:number,y:number):Bounds{
        const size=view.getVisibleSize();
        this.halfWidth=Math.max(720,size.width)/2;
        this.halfHeight=Math.max(1280,size.height)/2;
        const left=Math.floor((x-this.halfWidth)/CELL)-1,right=Math.floor((x+this.halfWidth)/CELL)+1;
        const bottom=Math.floor((y-this.halfHeight)/CELL)-1,top=Math.floor((y+this.halfHeight)/CELL)+1;
        return {left,right,bottom,top};
    }
    private boundsKey({left,right,bottom,top}:Bounds){return [left,right,bottom,top].join(',');}
    private setBounds(x:number,y:number){
        this.next=this.viewBounds(x,y);
        this.wanted=this.boundsKey(this.next);
    }
    async load(x:number,y:number){
        const names:string[]=(window as any).__mapTextureBundles?.[this.data.sourceMapId]||[];
        this.bundles=await Promise.all(names.map(name=>new Promise<AssetManager.Bundle>((resolve,reject)=>
            assetManager.loadBundle(name,(error,bundle)=>error?reject(error):resolve(bundle)))));
        this.setBounds(x,y);
        await this.loadWindow();
    }
    private async readWindow(b:Bounds,scope:AssetScope){
        const ids=new Set<number>();
        for(let x=b.left;x<=b.right;x++)for(let y=b.bottom;y<=b.top;y++){
            const cell=this.cells.get(x+','+y);if(cell)for(const id of cell)ids.add(id);
        }
        const paths=new Set<string>();
        for(const id of ids){
            const p=this.placements[id];
            paths.add((p.animation?.texture||p.texture)+'/spriteFrame');
        }
        const nextFrames=new Map<string,SpriteFrame>();
        const loads=await Promise.allSettled(Array.from(paths,async path=>{
            const bundle=this.bundles.find(b=>b.getInfoWithPath(path,SpriteFrame))||resources;
            const frame=await scope.load(path,SpriteFrame,bundle);
            nextFrames.set(path.slice(0,-12),frame);
        }));
        const failure=loads.find(r=>r.status==='rejected');
        return {ids,paths,frames:nextFrames,failure};
    }
    private async loadWindow(){
        const key=this.wanted,b=this.next,scope=this.scope;
        const window=await this.readWindow(b,scope);
        if(this.closed||this.scope!==scope)return;
        if(key!==this.wanted||window.failure){
            scope.retain(this.residentPaths);
            if(key===this.wanted&&window.failure?.status==='rejected')throw window.failure.reason;
            return;
        }
        this.mountWindow(b,key,window);
    }
    private mountWindow(b:Bounds,key:string,{ids,paths,frames}:Awaited<ReturnType<SharedMapScene['readWindow']>>){
        for(const id of this.visible)if(!ids.has(id))this.hide(id);
        this.frames=frames;
        const animatedIds=new Set(Array.from(ids,id=>this.placements[id]).filter(p=>p.animation).map(p=>p.id));
        for(const [id,frames] of this.poses)if(!animatedIds.has(id)){frames.forEach(f=>f.destroy());this.poses.delete(id);}
        this.visible=ids;
        if(this.ground)this.mount();
        this.scope.retain(paths);this.residentPaths=paths;this.resident=b;this.committed=key;
    }
    /** Preload a jump without replacing the rendered window or moving the camera. */
    async prepareView(x:number,y:number){
        const scope=new AssetScope();
        try{
            const bounds=this.viewBounds(x,y),key=this.boundsKey(bounds);
            const window=await this.readWindow(bounds,scope);
            if(this.closed)throw new Error('地图已关闭');
            if(window.failure?.status==='rejected')throw window.failure.reason;
            return {
                show:()=>{
                    const previous=this.scope;
                    this.scope=scope;
                    this.next=bounds;this.wanted=key;
                    this.mountWindow(bounds,key,window);
                    previous.close();
                },
                release:()=>{if(this.scope!==scope)scope.close();},
            };
        }catch(error){scope.close();throw error;}
    }
    private pump(){
        if(this.closed)return;
        if(this.pending||this.wanted===this.committed||Date.now()<this.retryAt)return;
        this.pending=true;
        void this.loadWindow().catch(error=>{
            if(!this.closed){this.retryAt=Date.now()+1500;console.warn('Map window will retry',this.data.sourceMapId,error);}
        }).finally(()=>{this.pending=false;this.pump();});
    }
    positionCamera(world:Node,x:number,y:number){
        this.setBounds(x,y);
        this.pump();
        const b=this.resident;
        if(!b)return;
        // A slow connection must not expose a tile before its texture is ready.
        const left=b.left*CELL+this.halfWidth,right=(b.right+1)*CELL-this.halfWidth;
        const bottom=b.bottom*CELL+this.halfHeight,top=(b.top+1)*CELL-this.halfHeight;
        const cx=left<=right?Math.max(left,Math.min(right,x)):(left+right)/2;
        const cy=bottom<=top?Math.max(bottom,Math.min(top,y)):(bottom+top)/2;
        this.waitingForView=cx!==x||cy!==y;
        world.setPosition(-cx,-cy);
    }
    render(ground:Node,objects:Node){
        this.ground=ground;this.objects=objects;
        for(const id of this.pins)this.anchor(id);
        this.mount();
    }
    private anchor(id:number){
        let v=this.live.get(id);if(v)return v;
        const p=this.placements[id];
        v=this.pool.pop();
        if(!v){
            const node=new Node();node.layer=Layers.Enum.UI_2D;node.addComponent(UITransform);
            const sprite=node.addComponent(Sprite);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;v={node,sprite};
        }
        const {node,sprite}=v;node.name=p.name;node.active=true;sprite.enabled=false;
        (p.ground?this.ground:this.objects).addChild(node);
        const ui=node.getComponent(UITransform);ui.setContentSize(p.w,p.h);ui.setAnchorPoint(p.ax,p.ay);
        node.setPosition(p.x,p.y);node.angle=p.angle;node.setScale(p.flip?-1:1,1,1);
        (node as any).depth=p.depth;(node as any).sharedMapAssetId=p.id;(node as any).mapDrawOrder=id;
        this.live.set(id,v);return v;
    }
    private mount(){
        for(const id of this.visible){
            const p=this.placements[id],v=this.anchor(id);
            if(p.animation){if(!v.pose)this.showAnimation(id,p,v);}
            else if(p.visualBleed){if(!v.pose)this.showBleedSprite(p,v);}
            else {v.sprite.spriteFrame=this.frames.get(p.texture);v.sprite.enabled=true;}
        }
        // Newly mounted floor and rear sprites must preserve the authored order.
        const sorted=[...this.ground.children].sort((a,b)=>(a as any).mapDrawOrder-(b as any).mapDrawOrder);
        sorted.forEach((node,i)=>{if(node.getSiblingIndex()!==i)node.setSiblingIndex(i);});
        this.depthDirty=true;
    }
    depthDirty=true;
    /** Extra painted pixels may extend past the NPC art without shifting the clickable parent or its badge. */
    private showBleedSprite(p:Placement,v:Visual){
        const [dx,dy]=p.visualBleed;
        const n=new Node('MapPaddedStaticVisual');n.layer=Layers.Enum.UI_2D;v.node.addChild(n);n.setSiblingIndex(0);
        const ui=n.addComponent(UITransform);
        ui.setContentSize(p.w*(1+2*dx),p.h*(1+2*dy));
        ui.setAnchorPoint((p.ax+dx)/(1+2*dx),(p.ay+dy)/(1+2*dy));
        const sprite=n.addComponent(Sprite);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        sprite.spriteFrame=this.frames.get(p.texture);v.pose=sprite;
    }
    private showAnimation(id:number,p:Placement,v:Visual){
        const anim=p.animation,s=this.data.displayScale;
        let frames=this.poses.get(p.id);
        if(!frames){
            const source=this.frames.get(anim.texture);
            frames=anim.frames.map(box=>{
                if(box.x<0||box.y<0||box.x+anim.frameWidth>source.originalSize.width||box.y+anim.frameHeight>source.originalSize.height)
                    throw new Error('Map animation frame exceeds atlas: '+p.id);
                const f=new SpriteFrame();f.texture=source.texture;f.rect=new Rect(box.x,box.y,anim.frameWidth,anim.frameHeight);
                f.originalSize=new Size(anim.frameWidth,anim.frameHeight);f.packable=false;return f;
            });
            this.poses.set(p.id,frames);
        }
        const n=new Node('MapNpcAnimatedVisual');n.layer=Layers.Enum.UI_2D;v.node.addChild(n);n.setSiblingIndex(0);
        n.setPosition(anim.offset[0]*s,anim.offset[1]*s);const ui=n.addComponent(UITransform);
        const sprite=n.addComponent(Sprite);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        ui.setContentSize(anim.frameWidth*anim.pixelScale*s,anim.frameHeight*anim.pixelScale*s);
        ui.setAnchorPoint(anim.anchor[0]/anim.frameWidth,1-anim.anchor[1]/anim.frameHeight);
        const durations=anim.frames.map(f=>f.durationMs),index=mapAnimationFrame(durations,this.clock);
        sprite.spriteFrame=frames[index];v.pose=sprite;
        this.animated.set(id,{sprite,durations,total:durations.reduce((sum,d)=>sum+d,0),index});
    }
    private hide(id:number){
        const v=this.live.get(id);if(!v)return;
        v.sprite.spriteFrame=null;v.sprite.enabled=false;
        if(v.pose){v.pose.spriteFrame=null;v.pose.node.destroy();v.pose=undefined;this.animated.delete(id);}
        if(this.pins.has(id))return;
        this.live.delete(id);v.node.active=false;v.node.removeFromParent();
        if(this.pool.length<96)this.pool.push(v);else v.node.destroy();
    }
    updateAnimations(dt:number){
        if(!Number.isFinite(dt)||dt<=0)return;
        this.clock+=dt*1000;
        for(const [id,a] of this.animated){
            const index=mapAnimationFrame(a.durations,this.clock);
            if(index!==a.index){a.sprite.spriteFrame=this.poses.get(this.placements[id].id)[index];a.index=index;}
        }
    }
    animationSnapshot(){return Array.from(this.animated,([id,a])=>({assetId:this.placements[id].id,frame:a.index,elapsedMs:this.clock%a.total,totalMs:a.total}));}
    destroy(){
        this.closed=true;
        for(const v of Array.from(this.live.values()).concat(this.pool))if(isValid(v.node,true)){
            v.sprite.spriteFrame=null;if(v.pose)v.pose.spriteFrame=null;v.node.destroy();
        }
        this.live.clear();this.pool=[];this.animated.clear();
        for(const frames of this.poses.values())frames.forEach(f=>f.destroy());
        this.frames.clear();this.poses.clear();this.scope.close();
    }
}
