import { Node, UITransform, Sprite, SpriteFrame, Layers, resources } from 'cc';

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
    assets:Record<string,{texture:string;width:number;height:number;sha256:string}>;
    sourceMapId:string; registrySha256:string;
}

/** Maps reference immutable shared IDs. Each texture is loaded once and reused by every placement. */
export class SharedMapScene {
    private frames:Record<string,SpriteFrame>={};
    constructor(readonly data:SharedMapSceneData){}
    async load(){
        const names=new Set([...this.data.floorChunks.map(c=>c.texture),...Object.keys(this.data.assets).map(key=>this.data.assets[key].texture)]);
        await Promise.all(Array.from(names).map(name=>new Promise<void>((resolve,reject)=>resources.load(name+'/spriteFrame',SpriteFrame,(err,frame)=>{
            if(err){reject(err);return;}this.frames[name]=frame;resolve();
        }))));
    }
    render(ground:Node,objects:Node){
        const d=this.data,s=d.displayScale;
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
        }
    }
}
