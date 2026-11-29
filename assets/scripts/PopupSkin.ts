import { ActionRole, POPUP_THEME } from './PopupTheme';
import { AssetScope } from './AssetScope';
import { EquipmentIcons } from './EquipmentIcons';
import { APPROVED_STAT_RECTS } from './StatIconGeometry';
import { CURRENCY_ART } from './CurrencyArt';
import { Asset, BlockInputEvents, Color, director, Graphics, JsonAsset, Label, Node, Rect, Scene, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';

import { hitArea, tap, uiNode } from './UiControls';
import { BACKPACK_GRID_CELL } from './BackpackIconLayout';
import { FooterButtonSize, RECYCLE_LAYOUT } from './PopupPresentation';
export { hitArea, tap, uiNode } from './UiControls';

export function uiText(name:string,parent:Node,text:string,x:number,y:number,size=24,width=500,color=new Color(91,57,31)){
    const n=uiNode(name,parent,x,y,width,size*1.8),l=n.addComponent(Label);l.string=text;l.fontFamily='Microsoft YaHei';
    l.fontSize=size;l.lineHeight=size*1.35;l.color=color;l.isBold=true;l.horizontalAlign=Label.HorizontalAlign.CENTER;
    l.verticalAlign=Label.VerticalAlign.CENTER;l.overflow=Label.Overflow.SHRINK;return l;
}
export function equipmentLevelBadge(parent:Node,size:number){
    const badge=uiText('EnhancementLevel',parent,'',size*.37,size*.37,size*.22,size*.72,new Color(255,255,255));
    const bounds=badge.node.getComponent(UITransform);
    bounds.setAnchorPoint(1,1);
    bounds.height=size*.30;
    badge.horizontalAlign=Label.HorizontalAlign.RIGHT;
    badge.enableWrapText=false;
    badge.enableOutline=true;
    badge.outlineColor=new Color(46,24,12);
    badge.outlineWidth=size*.023;
    badge.node.active=false;
    return badge;
}
export function setEquipmentLevelBadge(badge:Label,level:number|null){
    const visible=level!==null&&level>0;
    badge.string=visible?'+'+level:'';
    badge.node.active=visible;
}
/** Keep a single-line caption at the button's local center as the popup scales. */
export function uiButtonText(name:string,button:Node,text:string,size:number,width:number,color?:Color){
    const label=uiText(name,button,text,0,0,size,width,color);
    label.enableWrapText=false;
    label.node.getComponent(UITransform).height=button.getComponent(UITransform).height;
    return label;
}
export function shade(name:string,parent:Node,w:number,h:number,alpha=POPUP_THEME.shadeAlpha){
    const n=hitArea(name,parent,0,0,w,h),g=n.addComponent(Graphics);g.fillColor=new Color(25,18,12,alpha);g.rect(-w/2,-h/2,w,h);g.fill();return n;
}
export function resizeShade(n:Node,w:number,h:number,alpha=POPUP_THEME.shadeAlpha){
    n.getComponent(UITransform).setContentSize(w,h);const g=n.getComponent(Graphics);g.clear();g.fillColor=new Color(25,18,12,alpha);g.rect(-w/2,-h/2,w,h);g.fill();
}
const uiOwners=new WeakMap<Scene,AssetScope>();

export function loadUI<T extends Asset>(path:string,type:new(...args:any[])=>T):Promise<T>{
    const scene=director.getScene();
    let owner=uiOwners.get(scene);
    if(!owner){
        owner=new AssetScope();
        uiOwners.set(scene,owner);
        scene.once(Node.EventType.NODE_DESTROYED,()=>owner.close());
    }
    return owner.load(path,type);
}

/** Original alpha is retained; slicing creates independent frames, never edits shared frames. */
export type ActionFrames = Record<ActionRole,SpriteFrame>;
const actionFramesByScene = new WeakMap<Scene,Promise<ActionFrames>>();
export function loadActionFrames():Promise<ActionFrames>{
    const scene=director.getScene();
    const prior=actionFramesByScene.get(scene);if(prior)return prior;
    const loading=Promise.all([loadUI(POPUP_THEME.buttons.primary,SpriteFrame),loadUI(POPUP_THEME.buttons.danger,SpriteFrame),
        loadUI('art/popup-skin/spriteFrame',SpriteFrame),loadUI('data/popup-skin',JsonAsset)]).then(([blue,red,atlas,manifest])=>{
        if(!scene.isValid)throw new Error('Popup scene closed');
        const roleFrame=(source:SpriteFrame)=>{const frame=source.clone();frame.packable=false;
            [frame.insetLeft,frame.insetRight,frame.insetTop,frame.insetBottom]=[12,12,12,16];return frame;};
        const action=manifest.json.frames.action,[left,top,width,height]=action.rect,secondary=new SpriteFrame();
        secondary.reset({texture:atlas.texture,rect:new Rect(atlas.rect.x+left,atlas.rect.y+top,width,height),originalSize:new Size(width,height)});
        secondary.packable=false;[secondary.insetLeft,secondary.insetRight,secondary.insetTop,secondary.insetBottom]=action.insets;
        const frames={primary:roleFrame(blue),danger:roleFrame(red),secondary};
        scene.once(Node.EventType.NODE_DESTROYED,()=>Object.values(frames).forEach(frame=>frame.destroy()));return frames;
    }).catch(error=>{actionFramesByScene.delete(scene);throw error;});actionFramesByScene.set(scene,loading);return loading;
}
export function popupAction(node:Node,frames:ActionFrames,caption:string,run:()=>void,options:{role?:ActionRole;size?:number;labelName?:string;faceWidth?:number;faceHeight?:number}={}){
    const role=options.role??'primary',bounds=node.getComponent(UITransform),width=options.faceWidth??bounds.width,height=options.faceHeight??bounds.height;
    if(!node.getComponent(BlockInputEvents))node.addComponent(BlockInputEvents);
    const face=uiNode('ActionFace',node,0,0,width,height),sprite=face.addComponent(Sprite);sprite.spriteFrame=frames[role];
    sprite.type=Sprite.Type.SLICED;sprite.sizeMode=Sprite.SizeMode.CUSTOM;face.getComponent(UITransform).setContentSize(width,height);
    const label=uiButtonText(options.labelName??'Text',node,caption,options.size??Math.round(height*.42),width*.9,new Color().fromHEX(POPUP_THEME.caption));
    label.enableOutline=true;label.outlineWidth=2;label.outlineColor=new Color().fromHEX(POPUP_THEME.outlines[role]);
    let enabled=true;tap(node,()=>{if(enabled)run();});
    return {node,label,sprite,setState:(state:'enabled'|'disabled'|'explain')=>{enabled=state!=='disabled';sprite.grayscale=state!=='enabled';}};
}
export function popupFooterAction(node:Node,frames:ActionFrames,caption:string,run:()=>void,options:{role?:ActionRole;labelName?:string;button?:FooterButtonSize}={}){
    const {button=RECYCLE_LAYOUT,...style}=options;
    node.getComponent(UITransform).setContentSize(button.hitWidth??button.buttonWidth,button.hitHeight??button.buttonHeight);
    return popupAction(node,frames,caption,run,{...style,size:button.buttonFont,faceWidth:button.buttonWidth,faceHeight:button.buttonHeight});
}
export class PopupSkin {
    actions:ActionFrames;
    navigationPaper:SpriteFrame;
    readonly frames:Record<string,SpriteFrame>={};
    private constructor(readonly itemIcons:EquipmentIcons){}
    get icons(){return this.itemIcons.frames;}
    equipmentDisplay:{baseWidth:number;baseHeight:number};
    characterDefinition:any;
    private owned:SpriteFrame[]=[];
    equipmentFrameWorldSize=BACKPACK_GRID_CELL;
    private equipmentFrames=new Map<Node,{size:number;relativeScale:number}>();
    registerEquipmentFrame(root:Node,size:number,relativeScale=1){this.equipmentFrames.set(root,{size,relativeScale});}
    /** Normalize the rendered frame, including its icon and hit target, across differently scaled panels. */
    alignEquipmentFrames(){
        for(const [root,{size,relativeScale}] of this.equipmentFrames){
            if(!root.isValid){this.equipmentFrames.delete(root);continue;}
            if(!root.activeInHierarchy||!root.parent)continue;
            const parent=root.parent.worldScale;
            if(!parent.x||!parent.y)continue;
            const x=this.equipmentFrameWorldSize*relativeScale/(size*Math.abs(parent.x)),y=this.equipmentFrameWorldSize*relativeScale/(size*Math.abs(parent.y));
            if(Math.abs(root.scale.x-x)>1e-6||Math.abs(root.scale.y-y)>1e-6)root.setScale(x,y,1);
        }
    }
    static async load(icons:EquipmentIcons){
        const kit=new PopupSkin(icons);
        try{
            const [texture,manifest,background,catalog,paper]=await Promise.all([loadUI('art/popup-skin/texture',Texture2D),loadUI('data/popup-skin',JsonAsset),loadUI('art/popup-courtyard/texture',Texture2D),loadUI('data/backpack-catalog',JsonAsset),loadUI('art/popup-parchment-panel/spriteFrame',SpriteFrame)]);
            kit.navigationPaper=paper.clone();
            kit.navigationPaper.insetTop=39;
            kit.navigationPaper.insetBottom=paper.originalSize.height-1067;
            kit.owned.push(kit.navigationPaper);
            kit.actions=await loadActionFrames();kit.equipmentDisplay=catalog.json.equipmentDisplay;
            for(const [name,definition] of Object.entries(manifest.json.frames) as [string,any][]){
                const [x,y,w,h]=definition.rect,frame=new SpriteFrame();
                frame.reset({texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                if(definition.insets){[frame.insetLeft,frame.insetRight,frame.insetTop,frame.insetBottom]=definition.insets;}
                kit.frames[name]=frame;kit.owned.push(frame);
            }
            const f=new SpriteFrame();f.reset({texture:background,rect:new Rect(0,0,background.width,background.height),originalSize:new Size(background.width,background.height)});
            f.packable=false;kit.frames.courtyard=f;kit.owned.push(f);
            // The approved equipment-page artwork is used only for its empty
            // showcase and worn-slot surround; items remain live game sprites.
            const equipmentArt=await loadUI('art/equipment-layout-selected-20261115/texture',Texture2D);
            for(const [name,rect] of Object.entries({'equipment-showcase':[18,611,508,574],'equipment-worn-surround':[544,611,294,570]})){
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:equipmentArt,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
                frame.packable=false;kit.frames[name]=frame;kit.owned.push(frame);
            }
            const [equipmentTabs,jadeTexture]=await Promise.all([
                loadUI('art/equipment-tabs-selected-20261115/texture',Texture2D),
                loadUI('art/equipment-detail-faithful/weapon-affix-jade/texture',Texture2D)
            ]);
            for(const [name,rect] of Object.entries({'equipment-tab-selected':[30,1217,148,51],'equipment-tab':[187,1217,155,51]})){
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:equipmentTabs,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
                frame.packable=false;kit.frames[name]=frame;kit.owned.push(frame);
            }
            for(const [name,rect] of Object.entries({
                'weapon-affix-jade':[3,3,34,34],
                'weapon-affix-mount-1':[3,40,115,46],
                'weapon-affix-mount-2':[3,90,150,46],
                'weapon-affix-mount-3':[3,140,181,46]
            })){
                const [x,y,w,h]=rect,frame=new SpriteFrame();
                frame.reset({texture:jadeTexture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
                frame.packable=false;kit.frames[name]=frame;kit.owned.push(frame);
            }
            kit.frames.necklace=await loadUI('art/necklace-category-icon/spriteFrame',SpriteFrame);
            const [characterTexture,characterManifest]=await Promise.all([loadUI('art/character-panel-faithful/atlas/texture',Texture2D),loadUI('data/character-panel-faithful',JsonAsset)]);
            kit.characterDefinition=characterManifest.json;
            for(const [name,definition] of Object.entries(characterManifest.json.frames) as [string,any][]){
                const [x,y,w,h]=definition.rect,frame=new SpriteFrame();frame.reset({texture:characterTexture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                if(definition.insets)[frame.insetLeft,frame.insetRight,frame.insetTop,frame.insetBottom]=definition.insets;
                kit.frames['character-'+name]=frame;kit.owned.push(frame);
            }
            const levelTexture=await loadUI('art/character-level-selected-20261115/texture',Texture2D),levelFrame=new SpriteFrame();
            levelFrame.reset({texture:levelTexture,rect:new Rect(0,0,levelTexture.width,levelTexture.height),originalSize:new Size(levelTexture.width,levelTexture.height)});
            levelFrame.packable=false;kit.frames['character-level-selected']=levelFrame;kit.owned.push(levelFrame);
            const [publicTexture,publicManifest]=await Promise.all([loadUI('art/character-detail-public-modal-20261113/stat-icons/texture',Texture2D),loadUI('data/character-detail-public',JsonAsset)]);
            for(const [name,definition] of Object.entries(publicManifest.json.frames) as [string,any][]){
                if(definition.texture==='scene')continue;
                const [x,y,w,h]=definition.rect,frame=new SpriteFrame();
                frame.reset({texture:publicTexture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                kit.frames['character-public-'+name]=frame;kit.owned.push(frame);
            }
            const statTexture=await loadUI('art/equipment-approved-stats-20261114/approved/texture',Texture2D);
            for(const [key,rect] of Object.entries(APPROVED_STAT_RECTS)){
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:statTexture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});frame.packable=false;
                kit.frames['stat-approved-'+key]=frame;kit.owned.push(frame);
            }
            const selectedStoneArt=await loadUI('art/bloodstone-upgrade-selected-second-20261115/selected-design/texture',Texture2D);
            for(const [name,rect]of Object.entries({
                'progress-arrow':[398,515,67,61],'divider-diamond':[409,1051,34,30],
                'button-left':[190,1329,32,116],'button-middle':[270,1329,18,116],'button-right':[631,1329,32,116]
            })){
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:selectedStoneArt,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
                frame.packable=false;kit.frames['bloodstone-'+name]=frame;kit.owned.push(frame);
            }
            kit.frames['membership-banner']=await loadUI('art/membership-first-faithful-20261115/crown-banner/spriteFrame',SpriteFrame);
            const skillManifest=await loadUI('data/skill-list-expanded',JsonAsset);
            const stall=await loadUI('art/shop-unavailable-20261115/stall/texture',Texture2D),stallFrame=new SpriteFrame();
            stallFrame.reset({texture:stall,rect:new Rect(0,0,stall.width,stall.height),originalSize:new Size(stall.width,stall.height)});
            stallFrame.packable=false;kit.frames['shop-unavailable-stall']=stallFrame;kit.owned.push(stallFrame);
            [kit.frames['currency-gold'],kit.frames['currency-diamond']]=await Promise.all([
                loadUI(CURRENCY_ART.gold,SpriteFrame),loadUI(CURRENCY_ART.diamond,SpriteFrame),
            ]);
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
    bindStone(sprite:Sprite,id:string,complete:(frame:SpriteFrame)=>void){
        this.itemIcons.bind(sprite,{id},complete);
    }
    attachNavigationPaper(panel:Node){
        const sprite=panel.addComponent(Sprite);
        sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame=this.navigationPaper;
        sprite.type=Sprite.Type.SLICED;
        sprite.trim=false;
        return sprite;
    }
    image(name:string,parent:Node,key:string,x:number,y:number,w:number,h:number,sliced=false){
        const n=uiNode(name,parent,x,y,w,h),s=n.addComponent(Sprite);s.spriteFrame=this.frames[key]||this.icons[key];s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;
        if(sliced)s.type=Sprite.Type.SLICED;n.getComponent(UITransform).setContentSize(w,h);return n;
    }
    icon(name:string,parent:Node,key:string,x:number,y:number,size:number){
        const f=this.frames[key],ratio=size/Math.max(f.rect.width,f.rect.height);return this.image(name,parent,key,x,y,f.rect.width*ratio,f.rect.height*ratio);
    }
    categoryTab(name:string,parent:Node,kind:string,x:number,y:number,width:number,height:number,iconSize:number,select:()=>void){
        const tab=this.image(name,parent,'equipment-tab',x,y,width,height);
        if(kind==='all'){
            const label=uiButtonText('CategoryLabel',tab,'全部',29,76,new Color(255,244,215));label.enableOutline=true;label.outlineWidth=2;label.outlineColor=new Color(91,49,19);
        }else this.icon('CategoryIcon',tab,kind,0,0,iconSize);
        tap(tab,select);return tab;
    }
    selectTab(tab:Node,selected:boolean){tab.getComponent(Sprite).spriteFrame=this.frames[selected?'equipment-tab-selected':'equipment-tab'];}
    button(name:string,parent:Node,label:string,x:number,y:number,w:number,fn:()=>void,h=64){
        const node=uiNode(name,parent,x,y,w,h);popupAction(node,this.actions,label,fn,{role:'secondary',size:25});return node;
    }
    destroy(){this.equipmentFrames.clear();for(const f of this.owned)f.destroy();this.owned=[];}
}
