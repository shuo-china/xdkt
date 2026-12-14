import { UI_FONT } from './UiTypography';
import { ActionRole, POPUP_THEME } from './PopupTheme';
import { AssetScope } from './AssetScope';
import { EquipmentIcons } from './EquipmentIcons';
import { APPROVED_STAT_RECTS, STAT_LUCK_ART } from './StatIconGeometry';
import { CURRENCY_ART } from './CurrencyArt';
import { EQUIPMENT_FRAME_ART_SIZE, EQUIPMENT_TIERS } from './EquipmentPresentation';
import { Asset, BlockInputEvents, Color, director, Graphics, JsonAsset, Label, Node, Rect, Scene, screen, Size, Sprite, SpriteFrame, Texture2D, Tween, tween, UITransform, Vec3, view } from 'cc';

import { hitArea, tap, uiNode, uiTextureRect } from './UiControls';
import { BACKPACK_GRID_CELL } from './BackpackIconLayout';
import { ACTION_BUTTON_PRESS_DEPTH, ActionButtonSize, actionButtonFontRatio, actionButtonMetrics, FooterButtonSize, RECYCLE_LAYOUT } from './PopupPresentation';
export { hitArea, tap, uiNode } from './UiControls';

export function uiText(name:string,parent:Node,text:string,x:number,y:number,size=24,width=500,color=new Color(91,57,31),bold=false){
    const n=uiNode(name,parent,x,y,width,size*1.8),l=n.addComponent(Label);l.string=text;l.fontFamily=UI_FONT;
    l.fontSize=size;l.lineHeight=size*1.35;l.color=color;l.isBold=bold;l.horizontalAlign=Label.HorizontalAlign.CENTER;
    l.verticalAlign=Label.VerticalAlign.CENTER;l.overflow=Label.Overflow.SHRINK;return l;
}
/** Keep a single-line caption at the button's local center as the popup scales. */
export const EQUIPMENT_CATEGORY_TAB_HEIGHT=56;
export function uiButtonText(name:string,button:Node,text:string,size:number,width:number,color?:Color){
    const label=uiText(name,button,text,0,0,size,width,color,true);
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
export type ActionFrames = Record<ActionRole|'disabled',SpriteFrame>;
const actionFramesByScene = new WeakMap<Scene,Promise<ActionFrames>>();
const captionSpace='\u200a';
const captionTrackingFont='"Action Caption Tracking"';
let captionTracking:Promise<void>|undefined;
let hasCaptionTracking=false;

function loadCaptionTracking(){
    // The tracking font supplies only the narrow spacer. The caption glyphs use the game UI family.
    return captionTracking??=(document.fonts?.load(`700 16px ${captionTrackingFont}`,captionSpace)
        .then(faces=>{hasCaptionTracking=faces.length>0;}).catch(()=>{})??Promise.resolve());
}

export function setActionCaption(label:Label,caption:string){
    label.string=hasCaptionTracking?Array.from(caption).join(captionSpace):caption;
}

export function actionCaptionText(label:Label){return label.string.replace(/\u200a/g,'');}

export function loadActionFrames():Promise<ActionFrames>{
    const scene=director.getScene();
    const prior=actionFramesByScene.get(scene);if(prior)return prior;
    const loading=Promise.all([loadUI(POPUP_THEME.buttons.primary,SpriteFrame),loadUI(POPUP_THEME.buttons.secondary,SpriteFrame),
        loadUI(POPUP_THEME.buttons.danger,SpriteFrame),loadUI(POPUP_THEME.buttons.disabled,SpriteFrame),loadCaptionTracking()]).then(([primary,secondary,danger,disabled])=>{
        if(!scene.isValid)throw new Error('Popup scene closed');
        return {primary,secondary,danger,disabled};
    }).catch(error=>{actionFramesByScene.delete(scene);throw error;});actionFramesByScene.set(scene,loading);return loading;
}

const actionArtwork=new WeakMap<Node,{sprite:Sprite;label:Label}>();
export function actionFaceNode(node:Node){return actionArtwork.get(node)?.sprite.node;}
export function actionDensity(node:Node){
    return view.getScaleX()/screen.devicePixelRatio*Math.abs(node.worldScale.x);
}
export function currentActionSize(size:ActionButtonSize='regular'){
    const width=document.getElementById('GameCanvas')?.getBoundingClientRect().width??720;
    return actionButtonMetrics(width,size);
}
/** Preserve the approved corners at any width. The hit area belongs to the caller. */
export function sizeActionFace(node:Node,width:number,height:number,size:ActionButtonSize='regular'){
    const artwork=actionArtwork.get(node);
    if(!artwork)return;
    const {sprite,label}=artwork,face=sprite.node;
    const scale=sprite.type===Sprite.Type.SLICED?height/sprite.spriteFrame.originalSize.height:1;
    face.setScale(scale,scale,1);
    face.getComponent(UITransform).setContentSize(width/scale,height/scale);
    label.fontSize=height*actionButtonFontRatio(size);label.lineHeight=height*.65;
    label.outlineWidth=height*.025;
    label.node.getComponent(UITransform).setContentSize(width*.91,height);
    label.node.setPosition(0,0);
    return artwork;
}
export function fitActionFace(node:Node,size:ActionButtonSize='regular',maxWidth=Infinity){
    const pixels=actionDensity(node),target=currentActionSize(size);
    const width=Math.min(maxWidth,target.width/pixels),height=target.height/pixels;
    sizeActionFace(node,width,height,size);
    return {width,height};
}
export function popupAction(node:Node,frames:ActionFrames,caption:string,run:()=>void,options:{
    role?:ActionRole;labelName?:string;size?:ActionButtonSize;faceWidth?:number;faceHeight?:number;
    repeat?:{delayMs:number;intervalMs:number};
}={}){
    const role=options.role??'primary',bounds=node.getComponent(UITransform),width=options.faceWidth??bounds.width,height=options.faceHeight??bounds.height;
    if(!node.getComponent(BlockInputEvents))node.addComponent(BlockInputEvents);
    const artwork=uiNode('ActionArtwork',node);
    const face=uiNode('ActionFace',artwork,0,0,width,height),sprite=face.addComponent(Sprite);sprite.spriteFrame=frames[role];
    sprite.type=Sprite.Type.SLICED;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
    const label=uiButtonText(options.labelName??'Text',artwork,'',height*actionButtonFontRatio(options.size??'regular'),width*.91,
        role==='secondary'?Color.WHITE:new Color().fromHEX(POPUP_THEME.caption));
    if(hasCaptionTracking)label.fontFamily=`${captionTrackingFont}, ${label.fontFamily}`;
    setActionCaption(label,caption);
    label.enableOutline=true;label.outlineColor=new Color().fromHEX(POPUP_THEME.outlines[role]);
    actionArtwork.set(node,{sprite,label});
    sizeActionFace(node,width,height,options.size);
    let enabled=true;
    const activate=withActionPressFeedback(node,artwork,face,run,()=>enabled);
    const cancelPress=tap(node,activate.run,options.repeat&&{...options.repeat,enabled:()=>enabled},activate.setPressed);
    return {node,artwork,label,sprite,cancelPress,setState:(state:'enabled'|'disabled'|'explain')=>{
        enabled=state!=='disabled';
        const grey=state!=='enabled',frame=grey?frames.disabled:frames[role];
        if(sprite.spriteFrame!==frame)sprite.spriteFrame=frame;
        sprite.grayscale=grey;
    }};
}
export function withActionPressFeedback(node:Node,artwork:Node,face:Node,run:()=>void,enabled:()=>boolean){
    let pressedAt=-Infinity,pending:ReturnType<typeof setTimeout>|undefined;
    // Keep very fast taps visible before an action can replace or close its button.
    const remaining=()=>Math.max(0,70-(performance.now()-pressedAt));
    const setPressed=(pressed:boolean)=>{
        if(!node.activeInHierarchy||pending!==undefined||(pressed&&!enabled()))return;
        Tween.stopAllByTarget(artwork);
        if(pressed){
            pressedAt=performance.now();
            const height=face.getComponent(UITransform).height*face.scale.y;
            artwork.setPosition(0,-height*ACTION_BUTTON_PRESS_DEPTH);
            artwork.setScale(.99,.99,1);
        }else{
            tween(artwork).delay(remaining()/1000).to(.10,{position:new Vec3(),scale:new Vec3(1,1,1)},{easing:'quadOut'}).start();
        }
    };
    const invoke=()=>{
        if(!enabled()||pending!==undefined)return;
        const delay=remaining();
        if(delay===0){run();return;}
        pending=setTimeout(()=>{
            pending=undefined;
            if(node.activeInHierarchy&&enabled())run();
        },delay);
    };
    node.once(Node.EventType.NODE_DESTROYED,()=>{clearTimeout(pending);Tween.stopAllByTarget(artwork);});
    return {run:invoke,setPressed};
}
export function popupFooterAction(node:Node,frames:ActionFrames,caption:string,run:()=>void,options:{role?:ActionRole;labelName?:string;button?:FooterButtonSize}={}){
    const {button=RECYCLE_LAYOUT,...style}=options;
    node.getComponent(UITransform).setContentSize(button.hitWidth??button.buttonWidth,button.hitHeight??button.buttonHeight);
    return popupAction(node,frames,caption,run,{...style,size:options.button?.faceSize,faceWidth:button.buttonWidth,faceHeight:button.buttonHeight});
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
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:equipmentArt,rect:uiTextureRect('art/equipment-layout-selected-20261115',equipmentArt,new Rect(x,y,w,h)),originalSize:new Size(w,h)});
                frame.packable=false;kit.frames[name]=frame;kit.owned.push(frame);
            }
            const [equipmentTabs,slotArt,selectionCorner,paralysisFrame]=await Promise.all([
                loadUI('art/equipment-tab-faces/texture',Texture2D),
                loadUI('art/equipment-slot-art/texture',Texture2D),
                loadUI('art/equipment-selection-corner/texture',Texture2D),
                loadUI('art/equipment-paralysis-frame/spriteFrame',SpriteFrame),
            ]);
            kit.frames['gear-paralysis']=paralysisFrame;
            const corner=new SpriteFrame(),cornerSize=new Size(selectionCorner.width,selectionCorner.height);
            corner.reset({texture:selectionCorner,rect:new Rect(0,0,cornerSize.width,cornerSize.height),originalSize:cornerSize});
            corner.packable=false;kit.frames['gear-selection-corner']=corner;kit.owned.push(corner);
            for(const [name,rect] of Object.entries({'equipment-tab-selected':[2,2,148,51],'equipment-tab':[2,57,155,51]})){
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:equipmentTabs,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
                frame.packable=false;kit.frames[name]=frame;kit.owned.push(frame);
            }
            const slotRegions:Record<string,number[]>={
                'gear-empty':[402,202,EQUIPMENT_FRAME_ART_SIZE,EQUIPMENT_FRAME_ART_SIZE],
                'gear-lock':[2,405,112,118],'gear-worn':[125,405,126,104],
                'gear-affix-dot':[262,405,76,76],
            };
            for(const {frame,atlas} of Object.values(EQUIPMENT_TIERS)){
                slotRegions['gear-'+frame]=[...atlas,EQUIPMENT_FRAME_ART_SIZE,EQUIPMENT_FRAME_ART_SIZE];
            }
            for(const [key,[x,y,w,h]] of Object.entries(slotRegions)){
                const frame=new SpriteFrame();
                frame.reset({texture:slotArt,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
                frame.packable=false;kit.frames[key]=frame;kit.owned.push(frame);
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
            const [statTexture,moveSpeedBoot,luckClover]=await Promise.all([
                loadUI('art/equipment-approved-stats-20261114/approved/texture',Texture2D),
                loadUI('art/move-speed-boot/spriteFrame',SpriteFrame),loadUI(STAT_LUCK_ART,SpriteFrame)
            ]);
            kit.frames['stat-approved-moveSpeed']=moveSpeedBoot;
            kit.frames['stat-approved-luck']=luckClover;
            for(const [key,rect] of Object.entries(APPROVED_STAT_RECTS)){
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:statTexture,rect:uiTextureRect('art/equipment-approved-stats-20261114/approved',statTexture,new Rect(x,y,w,h)),originalSize:new Size(w,h)});frame.packable=false;
                kit.frames['stat-approved-'+key]=frame;kit.owned.push(frame);
            }
            const selectedStoneArt=await loadUI('art/bloodstone-upgrade-selected-second-20261115/selected-design/texture',Texture2D);
            for(const [name,rect]of Object.entries({
                'progress-arrow':[398,515,67,61],'divider-diamond':[409,1051,34,30],
                'button-left':[190,1329,32,116],'button-middle':[270,1329,18,116],'button-right':[631,1329,32,116]
            })){
                const [x,y,w,h]=rect,frame=new SpriteFrame();frame.reset({texture:selectedStoneArt,rect:uiTextureRect('art/bloodstone-upgrade-selected-second-20261115/selected-design',selectedStoneArt,new Rect(x,y,w,h)),originalSize:new Size(w,h)});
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
        const n=uiNode(name,parent,x,y,w,h),s=n.addComponent(Sprite);s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;
        if(this.frames[key])s.spriteFrame=this.frames[key];else this.itemIcons.bind(s,{id:key});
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
    selectTab(tab:Node,selected:boolean){
        tab.getComponent(Sprite).spriteFrame=this.frames[selected?'equipment-tab-selected':'equipment-tab'];
        const label=tab.getChildByName('CategoryLabel')?.getComponent(Label);
        if(label)label.color=selected?Color.WHITE:new Color(255,244,215);
    }
    button(name:string,parent:Node,label:string,x:number,y:number,w:number,fn:()=>void,h=64){
        const node=uiNode(name,parent,x,y,w,h);popupAction(node,this.actions,label,fn,{role:'secondary'});return node;
    }
    destroy(){this.equipmentFrames.clear();for(const f of this.owned)f.destroy();this.owned=[];}
}
