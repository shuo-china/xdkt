import { APPROVED_STAT_RECTS } from './StatIconGeometry';
import { BlockInputEvents, Color, Graphics, JsonAsset, Label, Node, Rect, resources, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';

import { hitArea, tap, uiNode } from './UiControls';
import { BACKPACK_GRID_CELL } from './BackpackIconLayout';
export { hitArea, tap, uiNode } from './UiControls';

export function uiText(name:string,parent:Node,text:string,x:number,y:number,size=24,width=500,color=new Color(91,57,31)){
    const n=uiNode(name,parent,x,y,width,size*1.8),l=n.addComponent(Label);l.string=text;l.fontFamily='Microsoft YaHei';
    l.fontSize=size;l.lineHeight=size*1.35;l.color=color;l.isBold=true;l.horizontalAlign=Label.HorizontalAlign.CENTER;
    l.verticalAlign=Label.VerticalAlign.CENTER;l.overflow=Label.Overflow.SHRINK;return l;
}
export function shade(name:string,parent:Node,w:number,h:number,alpha=120){
    const n=hitArea(name,parent,0,0,w,h),g=n.addComponent(Graphics);g.fillColor=new Color(25,18,12,alpha);g.rect(-w/2,-h/2,w,h);g.fill();return n;
}
export function resizeShade(n:Node,w:number,h:number,alpha=120){
    n.getComponent(UITransform).setContentSize(w,h);const g=n.getComponent(Graphics);g.clear();g.fillColor=new Color(25,18,12,alpha);g.rect(-w/2,-h/2,w,h);g.fill();
}
export function loadUI<T>(path:string,type:new(...args:any[])=>T):Promise<T>{return new Promise((resolve,reject)=>resources.load(path,type as any,(err,asset)=>err?reject(err):resolve(asset as T)));}

/** Original alpha is retained; slicing creates independent frames, never edits shared frames. */
export class PopupSkin {
    readonly frames:Record<string,SpriteFrame>={};
    readonly icons:Record<string,SpriteFrame>={};
    equipmentDisplay:{baseWidth:number;baseHeight:number};
    characterDefinition:any;
    private owned:SpriteFrame[]=[];
    equipmentFrameWorldSize=BACKPACK_GRID_CELL;
    private equipmentFrames=new Map<Node,number>();
    registerEquipmentFrame(root:Node,size:number){this.equipmentFrames.set(root,size);}
    /** Normalize the rendered frame, including its icon and hit target, across differently scaled panels. */
    alignEquipmentFrames(){
        for(const [root,size] of this.equipmentFrames){
            if(!root.isValid){this.equipmentFrames.delete(root);continue;}
            if(!root.activeInHierarchy||!root.parent)continue;
            const parent=root.parent.worldScale;
            if(!parent.x||!parent.y)continue;
            const x=this.equipmentFrameWorldSize/(size*Math.abs(parent.x)),y=this.equipmentFrameWorldSize/(size*Math.abs(parent.y));
            if(Math.abs(root.scale.x-x)>1e-6||Math.abs(root.scale.y-y)>1e-6)root.setScale(x,y,1);
        }
    }
    static async load(items:{id:string;texture:string;kind?:string}[]){
        const kit=new PopupSkin();
        try{
            const [texture,manifest,background,catalog]=await Promise.all([loadUI('art/popup-skin/texture',Texture2D),loadUI('data/popup-skin',JsonAsset),loadUI('art/popup-courtyard/texture',Texture2D),loadUI('data/backpack-catalog',JsonAsset)]);
            kit.equipmentDisplay=catalog.json.equipmentDisplay;
            for(const [name,definition] of Object.entries(manifest.json.frames) as [string,any][]){
                const [x,y,w,h]=definition.rect,frame=new SpriteFrame();
                frame.reset({texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                if(definition.insets){[frame.insetLeft,frame.insetRight,frame.insetTop,frame.insetBottom]=definition.insets;}
                kit.frames[name]=frame;kit.owned.push(frame);
            }
            const f=new SpriteFrame();f.reset({texture:background,rect:new Rect(0,0,background.width,background.height),originalSize:new Size(background.width,background.height)});
            f.packable=false;kit.frames.courtyard=f;kit.owned.push(f);
            await Promise.all(items.map(async item=>kit.icons[item.id]=await loadUI(item.texture+'/spriteFrame',SpriteFrame)));
            kit.frames.necklace=await loadUI('art/necklace-category-icon/spriteFrame',SpriteFrame);
            const [characterTexture,characterManifest]=await Promise.all([loadUI('art/character-panel-faithful/atlas/texture',Texture2D),loadUI('data/character-panel-faithful',JsonAsset)]);
            kit.characterDefinition=characterManifest.json;
            for(const [name,definition] of Object.entries(characterManifest.json.frames) as [string,any][]){
                const [x,y,w,h]=definition.rect,frame=new SpriteFrame();frame.reset({texture:characterTexture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                if(definition.insets)[frame.insetLeft,frame.insetRight,frame.insetTop,frame.insetBottom]=definition.insets;
                kit.frames['character-'+name]=frame;kit.owned.push(frame);
            }
            const compactIcons=await loadUI('data/character-stats-compact',JsonAsset);
            await Promise.all((Object.entries(compactIcons.json.icons) as [string,any][]).map(async ([name,definition])=>{
                const texture=await loadUI(definition.texture,Texture2D),[x,y,w,h]=definition.rect,frame=new SpriteFrame();
                frame.reset({texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                kit.frames['character-compact-'+name]=frame;kit.owned.push(frame);
            }));
            const [firstTexture,firstManifest]=await Promise.all([loadUI('art/character-detail-first-installed-20261113/character-clean/texture',Texture2D),loadUI('data/character-detail-first',JsonAsset)]);
            for(const [name,definition] of Object.entries(firstManifest.json.frames) as [string,any][]){
                const [x,y,w,h]=definition.rect,frame=new SpriteFrame();
                frame.reset({texture:firstTexture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                if(definition.insets)[frame.insetLeft,frame.insetRight,frame.insetTop,frame.insetBottom]=definition.insets;
                kit.frames['character-first-'+name]=frame;kit.owned.push(frame);
            }
            const [publicTexture,publicManifest]=await Promise.all([loadUI('art/character-detail-public-modal-20261113/stat-icons/texture',Texture2D),loadUI('data/character-detail-public',JsonAsset)]);
            for(const [name,definition] of Object.entries(publicManifest.json.frames) as [string,any][]){
                const [x,y,w,h]=definition.rect,frame=new SpriteFrame();
                frame.reset({texture:definition.texture==='scene'?firstTexture:publicTexture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                kit.frames['character-public-'+name]=frame;kit.owned.push(frame);
            }
            const arcadeTexture=await loadUI('art/character-approved-20261114/arcade/texture',Texture2D),arcadeFrame=new SpriteFrame();
            arcadeFrame.reset({texture:arcadeTexture,rect:new Rect(0,0,arcadeTexture.width,arcadeTexture.height),originalSize:new Size(arcadeTexture.width,arcadeTexture.height)});arcadeFrame.packable=false;
            kit.frames['character-approved-arcade']=arcadeFrame;kit.owned.push(arcadeFrame);
            const statTexture=await loadUI('art/equipment-approved-stats-20261114/approved/texture',Texture2D);
            for(const [key,rect] of Object.entries(APPROVED_STAT_RECTS)){
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:statTexture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                kit.frames['stat-approved-'+key]=frame;kit.owned.push(frame);
            }
            const bloodstoneTexture=await loadUI('art/bloodstone-upgrade-panel/skin-reference-sizing-20261105/texture',Texture2D),bloodstoneFrame=new SpriteFrame();
            bloodstoneFrame.reset({texture:bloodstoneTexture,rect:new Rect(0,0,bloodstoneTexture.width,bloodstoneTexture.height),originalSize:new Size(bloodstoneTexture.width,bloodstoneTexture.height)});
            bloodstoneFrame.packable=false;kit.frames['bloodstone-upgrade']=bloodstoneFrame;kit.owned.push(bloodstoneFrame);
            const bloodstoneButtonTexture=await loadUI('art/bloodstone-upgrade-panel/button-reference-20261105/texture',Texture2D),bloodstoneButton=new SpriteFrame();
            bloodstoneButton.reset({texture:bloodstoneButtonTexture,rect:new Rect(0,0,bloodstoneButtonTexture.width,bloodstoneButtonTexture.height),originalSize:new Size(bloodstoneButtonTexture.width,bloodstoneButtonTexture.height)});
            bloodstoneButton.insetLeft=bloodstoneButton.insetRight=bloodstoneButton.insetTop=12;bloodstoneButton.insetBottom=16;
            bloodstoneButton.packable=false;kit.frames['bloodstone-upgrade-button']=bloodstoneButton;kit.owned.push(bloodstoneButton);
            await Promise.all(['progress-arrow','divider-diamond'].map(async key=>{
                kit.frames['bloodstone-'+key]=await loadUI('art/bloodstone-upgrade-selected-second-20261115/'+key+'/spriteFrame',SpriteFrame);
            }));
            const selectedStoneArt=await loadUI('art/bloodstone-upgrade-selected-second-20261115/selected-design/texture',Texture2D);
            for(const [name,rect]of Object.entries({
                'progress-arrow':[398,515,67,61],'divider-diamond':[409,1051,34,30],
                'button-left':[190,1329,32,116],'button-middle':[270,1329,18,116],'button-right':[631,1329,32,116]
            })){
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:selectedStoneArt,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
                frame.packable=false;kit.frames['bloodstone-'+name]=frame;kit.owned.push(frame);
            }
            const membershipTexture=await loadUI('art/membership-upgrade-panel/skin/texture',Texture2D),membershipFrame=new SpriteFrame();
            membershipFrame.reset({texture:membershipTexture,rect:new Rect(0,0,membershipTexture.width,membershipTexture.height),originalSize:new Size(membershipTexture.width,membershipTexture.height)});
            membershipFrame.packable=false;kit.frames['membership-upgrade']=membershipFrame;kit.owned.push(membershipFrame);
            const membershipApprovedTexture=await loadUI('art/membership-first-faithful-20261115/reference-atlas/texture',Texture2D),membershipApprovedFrame=new SpriteFrame();
            membershipApprovedFrame.reset({texture:membershipApprovedTexture,rect:new Rect(0,0,membershipApprovedTexture.width,membershipApprovedTexture.height),originalSize:new Size(membershipApprovedTexture.width,membershipApprovedTexture.height)});
            membershipApprovedFrame.packable=false;kit.frames['membership-first-approved']=membershipApprovedFrame;kit.owned.push(membershipApprovedFrame);
            const skillManifest=await loadUI('data/skill-list-expanded',JsonAsset);
            kit.frames['skill-yuanbao']=await loadUI('art/pickup-feed-transparent/yuanbao/spriteFrame',SpriteFrame);
            kit.frames['membership-gold']=await loadUI('art/pickup-feed-transparent/gold/spriteFrame',SpriteFrame);
            const skillTextures:Record<string,Texture2D>={};
            await Promise.all((skillManifest.json.textures as string[]).map(async path=>skillTextures[path]=await loadUI(path,Texture2D)));
            for(const [name,definition] of Object.entries(skillManifest.json.frames) as [string,any][]){
                const [x,y,w,h]=definition.rect,frame=new SpriteFrame();
                frame.reset({texture:skillTextures[definition.texture],rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                if(definition.insets)[frame.insetLeft,frame.insetRight,frame.insetTop,frame.insetBottom]=definition.insets;
                kit.frames['skill-'+name]=frame;kit.owned.push(frame);
            }
            return kit;
        }catch(error){kit.destroy();throw error;}
    }
    image(name:string,parent:Node,key:string,x:number,y:number,w:number,h:number,sliced=false){
        const n=uiNode(name,parent,x,y,w,h),s=n.addComponent(Sprite);s.spriteFrame=this.frames[key]||this.icons[key];s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;
        if(sliced)s.type=Sprite.Type.SLICED;n.getComponent(UITransform).setContentSize(w,h);return n;
    }
    icon(name:string,parent:Node,key:string,x:number,y:number,size:number){
        const f=this.frames[key],ratio=size/Math.max(f.rect.width,f.rect.height);return this.image(name,parent,key,x,y,f.rect.width*ratio,f.rect.height*ratio);
    }
    button(name:string,parent:Node,label:string,x:number,y:number,w:number,fn:()=>void,h=64){
        const n=this.image(name,parent,'action',x,y,w,h,true);uiText('Text',n,label,0,0,25,w-24);tap(n,fn);return n;
    }
    destroy(){this.equipmentFrames.clear();for(const f of this.owned)f.destroy();this.owned=[];}
}

/** One frame/skin for all pages; content is supplied by the page, not by the shell. */
export class PopupShell {
    readonly root:Node;readonly content:Node;
    private background:Graphics;private top:Node;private bottom:Node;
    constructor(parent:Node,readonly skin:PopupSkin,name:string){
        this.root=uiNode(name,parent,0,0,688,900);this.root.addComponent(BlockInputEvents);
        this.background=this.root.addComponent(Graphics);
        this.top=skin.image('PopupTopBorder',this.root,'panelTop',0,0,688,18,true);
        this.bottom=skin.image('PopupBottomBorder',this.root,'panelBottom',0,0,688,18,true);
        this.paint(688,900);
        this.content=uiNode('Content',this.root);
    }
    private paint(width:number,height:number){
        // A genuine solid fill keeps the approved empty center free of texture at every size.
        this.background.clear();this.background.fillColor=new Color(240,229,211);
        this.background.rect(-width/2,-height/2,width,height);this.background.fill();
        this.top.setPosition(0,height/2-9);this.bottom.setPosition(0,-height/2+9);
        this.top.getComponent(UITransform).setContentSize(width,18);
        this.bottom.getComponent(UITransform).setContentSize(width,18);
    }
    layout(width:number,height:number,centerY:number){
        this.root.getComponent(UITransform).setContentSize(width,height);
        this.paint(width,height);
        this.root.setPosition(0,centerY);
        this.content.setPosition(0,height/2);
    }
    destroy(){this.root.destroy();}
}
