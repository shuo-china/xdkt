import { Node, UITransform, Sprite, SpriteFrame, Layers, resources, Rect, Size, isValid } from 'cc';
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
    assets:Record<string,{texture:string;width:number;height:number;sha256:string;animation?:MapSpriteAnimation}>;
    sourceMapId:string; registrySha256:string;
}

/** Maps reference immutable shared IDs. Each texture is loaded once and reused by every placement. */
export class SharedMapScene {
    private frames:Record<string,SpriteFrame>={};
    private animationFrames:Record<string,SpriteFrame[]>={};
    private animated:{assetId:string;sprite:Sprite;elapsedMs:number;index:number;durations:number[];total:number}[]=[];
    constructor(readonly data:SharedMapSceneData){}
    async load(){
        const names=new Set([...this.data.floorChunks.map(c=>c.texture),...Object.keys(this.data.assets).map(key=>this.data.assets[key].texture)]);
        for(const a of Object.values(this.data.assets))if(a.animation)names.add(a.animation.texture);
        await Promise.all(Array.from(names).map(name=>new Promise<void>((resolve,reject)=>resources.load(name+'/spriteFrame',SpriteFrame,(err,frame)=>{
            if(err){reject(err);return;}this.frames[name]=frame;resolve();
        }))));
        for(const [id,a] of Object.entries(this.data.assets)){
            const animation=a.animation;if(!animation)continue;
            mapAnimationFrame(animation.frames.map(f=>f.durationMs),0);
            const source=this.frames[animation.texture];
            this.animationFrames[id]=animation.frames.map(p=>{
                if(p.x<0||p.y<0||p.x+animation.frameWidth>source.originalSize.width||p.y+animation.frameHeight>source.originalSize.height)throw new Error('Map animation frame exceeds atlas: '+id);
                const f=new SpriteFrame();f.texture=source.texture;
                f.rect=new Rect(p.x,p.y,animation.frameWidth,animation.frameHeight);
                f.originalSize=new Size(animation.frameWidth,animation.frameHeight);f.packable=false;return f;
            });
        }
    }
    render(ground:Node,objects:Node){
        const d=this.data,s=d.displayScale;
        this.animated=[];
        const make=(name:string,parent:Node,texture:string,x:number,y:number,w:number,h:number,anchorX=.5,anchorY=.5)=>{
            const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);
            const ui=n.addComponent(UITransform);ui.setContentSize(w,h);ui.setAnchorPoint(anchorX,anchorY);
            const sprite=n.addComponent(Sprite);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.spriteFrame=this.frames[texture];sprite.trim=false;
            n.setPosition(x,y);return n;
        };
        for(const c of d.floorChunks)make('MapFloor-'+c.texture,ground,c.texture,
            (c.x+c.width/2-d.sourceWidth/2)*s,(d.sourceHeight/2-c.y-c.height/2)*s,c.width*s,c.height*s);
        for(const p of [...d.props].sort((a,b)=>a.depth-b.depth)){
            const a=d.assets[p.assetId],parent=p.layer==='rear'?ground:objects;
            const n=make('MapProp-'+p.assetId,parent,a.texture,(p.x-d.sourceWidth/2)*s,(d.sourceHeight/2-p.y)*s,
                (p.width??a.width*p.scale)*s,(p.height??a.height*p.scale)*s,p.pivot[0],1-p.pivot[1]);
            n.angle=p.rotation;
            if(p.flipX)n.setScale(-1,1,1);
            (n as any).depth=(d.sourceHeight/2-p.depth)*s;
            (n as any).sharedMapAssetId=p.assetId;
            if(a.animation){
                // Keep the approved parent rectangle for hit testing/bubbles. A uniformly
                // scaled child uses a fixed foot anchor, independent of each pose's bounds.
                n.getComponent(Sprite).enabled=false;
                const anim=a.animation,visual=make('MapNpcAnimatedVisual',n,a.texture,
                    anim.offset[0]*s,anim.offset[1]*s,anim.frameWidth*anim.pixelScale*s,anim.frameHeight*anim.pixelScale*s,
                    anim.anchor[0]/anim.frameWidth,1-anim.anchor[1]/anim.frameHeight);
                const sprite=visual.getComponent(Sprite);sprite.spriteFrame=this.animationFrames[p.assetId][0];
                const durations=anim.frames.map(f=>f.durationMs);
                this.animated.push({assetId:p.assetId,sprite,elapsedMs:0,index:0,durations,total:durations.reduce((a,b)=>a+b,0)});
            }
        }
    }
    /** Called by the same paused game clock as actor movement, with no independent timer. */
    updateAnimations(dt:number){
        if(!Number.isFinite(dt)||dt<=0)return;
        for(const a of this.animated){
            if(!isValid(a.sprite,true)||!isValid(a.sprite.node,true))continue;
            a.elapsedMs=(a.elapsedMs+dt*1000)%a.total;
            const index=mapAnimationFrame(a.durations,a.elapsedMs);
            if(index!==a.index){a.index=index;a.sprite.spriteFrame=this.animationFrames[a.assetId][index];}
        }
    }
    animationSnapshot(){return this.animated.map(a=>({assetId:a.assetId,frame:a.index,elapsedMs:a.elapsedMs,totalMs:a.total}));}
    destroy(){
        for(const a of this.animated)if(isValid(a.sprite,true)&&isValid(a.sprite.node,true))a.sprite.spriteFrame=null;
        this.animated=[];
        for(const frames of Object.values(this.animationFrames))for(const f of frames)if(isValid(f,true))f.destroy();
        this.animationFrames={};this.frames={};
    }
}
