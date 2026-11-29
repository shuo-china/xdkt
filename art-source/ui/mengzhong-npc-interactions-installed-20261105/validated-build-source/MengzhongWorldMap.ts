import { Node, UITransform, Layers, Sprite, SpriteFrame, Label, Color, Graphics,
    BlockInputEvents, Button, EventTouch, EventMouse, Vec2, Vec3, Mask, JsonAsset,
    resources, Rect, Size, UIOpacity, tween, Tween, view, screen, ResolutionPolicy } from 'cc';
import { loadTownFrames, townWorldBadge, townTap } from './TownInteractionUi';

type Point=[number,number];
interface Region { id:string; name:string; x:number; y:number; landmark:Point; description:string;
    shortDescription:string; current?:boolean; enabled:false; targetScene:null;
    teleportCost?:{currency:'gold'|'yuanbao'|null;amount:number|null};
    hitArea:Point[]; plaqueRect?:number[]; visible:boolean; }
interface Catalog { revision:string; texture:string; width:number; height:number; current:string; regions:Region[];
    appearance:{atlas:string;frames:Record<string,number[]>;defaultSelection:string;selectedPlaque:string;selectedPlaqueRect:number[]}; }
interface Host { canOpen:()=>boolean;changed:(open:boolean)=>void; }

/** Selection changes only the name plaque and information card. The map has no region effects. */
export class MengzhongWorldMap {
    public root:Node;
    public selected='stone-tomb';
    private hit:Node; private bubble:Node; private viewport:Node; private content:Node;
    private header:Node; private portraitHeader:Node; private detail:Node; private detailImage:Sprite;
    private heading:Label; private costValue:Label;
    private pointer:Node;
    private markers:{region:Region;node:Node}[]=[];
    private detailOpacity:UIOpacity;
    private frames:Record<string,SpriteFrame>={};
    private toast:Node; private toastText:Label; private toastUntil=0;
    private zoom=1; private offset={x:0,y:0}; private mapHeight=1280; private mapWidth=720;
    private landscape=false; private previousDesign:Size; private previousFrame:Size;
    private previousStageStyle:string|null=null; private stage:HTMLElement|null=null;
    private stageRule:HTMLStyleElement|null=null;
    private canvasNode:Node; private previousCanvasPosition:Vec3; private previousCanvasSize:Size;
    private touches=new Map<number,{position:Vec2;start:Vec2}>();
    private pinchDistance=0; private pinchZoom=1; private pinched=false; private moved=false;
    private destroyed=false;
    private constructor(private catalog:Catalog,private host:Host){}

    static async create(parent:Node,objects:Node,host:Host){
        const load=<T>(path:string,type:new(...args:any[])=>T):Promise<T>=>new Promise((resolve,reject)=>
            resources.load(path,type as any,(err,asset)=>err?reject(err):resolve(asset as T)));
        const catalog=(await load('data/mengzhong-world-map',JsonAsset)).json as Catalog;
        const [frame,atlas,selectedPlate]=await Promise.all([
            load(catalog.texture+'/spriteFrame',SpriteFrame),load(catalog.appearance.atlas+'/spriteFrame',SpriteFrame),
            load(catalog.appearance.selectedPlaque+'/spriteFrame',SpriteFrame)]);
        const stone=objects.children.find(n=>(n as any).sharedMapAssetId==='mengzhong-center-teleport-stone');
        if(!stone)throw new Error('Missing Mengzhong teleport stone');
        const map=new MengzhongWorldMap(catalog,host);
        for(const key of Object.keys(catalog.appearance.frames)){
            const [x,y,w,h]=catalog.appearance.frames[key],sf=new SpriteFrame();
            sf.texture=atlas.texture;sf.rect=new Rect(x,y,w,h);sf.originalSize=new Size(w,h);
            if(key==='panel'){sf.insetLeft=30;sf.insetRight=30;sf.insetTop=27;sf.insetBottom=27;}map.frames[key]=sf;
        }
        // Reuse the existing strip's clean raster pieces, without its baked return button.
        const [hx,hy]=catalog.appearance.frames.header;
        for(const [key,x,y,w,h] of [
            ['header-bar-clean',210,0,140,29],['header-title-clean',490,0,554,70]
        ] as [string,number,number,number,number][]){
            const sf=new SpriteFrame();sf.texture=atlas.texture;sf.rect=new Rect(hx+x,hy+y,w,h);
            sf.originalSize=new Size(w,h);map.frames[key]=sf;
        }
        const [sx,sy,sw,sh]=catalog.appearance.selectedPlaqueRect,cleanSelected=new SpriteFrame();
        cleanSelected.texture=selectedPlate.texture;cleanSelected.rect=new Rect(sx,sy,sw,sh);
        cleanSelected.originalSize=new Size(sw,sh);map.frames['plaque-selected-clean']=cleanSelected;
        map.build(parent,frame);
        const ui=stone.getComponent(UITransform);
        map.hit=map.node('TeleportStoneTap',stone,0,ui.height*(.5-ui.anchorY),Math.max(160,ui.width),Math.max(176,ui.height));
        map.bubble=townWorldBadge(await loadTownFrames(),stone,ui.height*(1-ui.anchorY)+61);
        map.tap(map.hit,()=>map.open());map.tap(map.bubble,()=>map.open());
        return map;
    }
    get isOpen(){return !!this.root?.active;}
    private node(name:string,parent:Node,x=0,y=0,w=0,h=0){
        const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.setPosition(x,y);
        n.addComponent(UITransform).setContentSize(w,h);return n;
    }
    private image(name:string,parent:Node,frame:SpriteFrame,x=0,y=0,w=frame.originalSize.width,h=frame.originalSize.height){
        const n=this.node(name,parent,x,y,w,h),s=n.addComponent(Sprite);s.spriteFrame=frame;
        s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;n.getComponent(UITransform).setContentSize(w,h);return n;
    }
    private text(name:string,parent:Node,value:string,x:number,y:number,size:number,w:number,h:number,color=new Color(76,43,17)){
        const n=this.node(name,parent,x,y,w,h),l=n.addComponent(Label);l.string=value;l.fontSize=size;l.lineHeight=Math.round(size*1.35);
        l.fontFamily='SimSun';l.isBold=true;l.color=color;l.horizontalAlign=Label.HorizontalAlign.CENTER;
        l.verticalAlign=Label.VerticalAlign.CENTER;l.overflow=Label.Overflow.SHRINK;return l;
    }
    private contains(n:Node,p:{x:number;y:number}){
        if(!n?.activeInHierarchy)return false;const ui=n.getComponent(UITransform),q=ui.convertToNodeSpaceAR(new Vec3(p.x,p.y,0));
        return q.x>=-ui.width*ui.anchorX&&q.x<=ui.width*(1-ui.anchorX)&&q.y>=-ui.height*ui.anchorY&&q.y<=ui.height*(1-ui.anchorY);
    }
    private tap(node:Node,action:()=>void){
        townTap(node,action);
    }
    ownsPoint(p:{x:number;y:number}){return this.isOpen||this.contains(this.hit,p)||this.contains(this.bubble,p);}
    private build(parent:Node,frame:SpriteFrame){
        this.root=this.node('MengzhongWorldMap',parent,0,0,720,1280);this.root.addComponent(BlockInputEvents);
        const bg=this.root.addComponent(Graphics);bg.fillColor=new Color(30,119,135);bg.rect(-768,-800,1536,1600);bg.fill();
        this.viewport=this.node('WorldMapViewport',this.root,0,0,720,1280);this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=this.node('WorldMapContent',this.viewport);
        this.image('WorldMapImage',this.content,frame,0,0,1536,1024);
        for(const r of this.catalog.regions){
            if(!r.visible)continue;
            const [x,y,x1,y1]=r.plaqueRect,n=this.image('WorldRegion-'+r.id,this.content,this.frames['plaque-stone-tomb'],(x+x1)/2-768,512-(y+y1)/2,x1-x,y1-y);
            const label=this.text('WorldRegionDynamicName',n,r.name,0,0,25,x1-x-26,y1-y-6);
            n.addComponent(UIOpacity);
            // One shared gesture surface preserves drag cancellation for both a name and its landmark.
            this.markers.push({region:r,node:n});
        }
        this.pointer=this.image('WorldMapSelectionPointer',this.content,this.frames.pointer);
        this.header=this.node('WorldMapHeader',this.root);
        this.image('WorldMapHeaderBar',this.header,this.frames['header-bar-clean'],0,20.5,1536,29);
        this.image('WorldMapHeaderArt',this.header,this.frames['header-title-clean']);
        const back=this.node('WorldMapClose',this.header,-668,-70,174,65);
        this.image('WorldMapCloseArt',back,this.frames.back);this.tap(back,()=>this.close());
        this.portraitHeader=this.node('WorldMapPortraitHeader',this.root);
        this.image('WorldMapPortraitHeaderBar',this.portraitHeader,this.frames['header-bar-clean'],0,20.5,720,29);
        this.image('WorldMapPortraitHeaderArt',this.portraitHeader,this.frames['header-title-clean']);
        const pb=this.node('WorldMapPortraitClose',this.portraitHeader,-260,-70,174,65);
        this.image('WorldMapPortraitCloseArt',pb,this.frames.back);this.tap(pb,()=>this.close());
        this.detail=this.node('WorldMapDetail',this.root,0,-395,1280,114);this.detail.addComponent(BlockInputEvents);
        this.detailOpacity=this.detail.addComponent(UIOpacity);
        this.detailImage=this.image('WorldMapDetailArt',this.detail,this.frames['ribbon-tomb']).getComponent(Sprite);
        this.heading=this.text('WorldMapRegionTitle',this.detail,'',-420,0,38,360,64);
        this.heading.enableOutline=true;this.heading.outlineColor=new Color(231,168,49);this.heading.outlineWidth=1.6;
        this.costValue=this.text('WorldMapCostValue',this.detail,'',-5,0,30,420,56);
        const travel=this.node('WorldMapTravel',this.detail,476,0,227,71);
        this.image('WorldMapPortraitTravelArt',travel,this.frames.travel);
        const disabled=travel.addComponent(Button);disabled.transition=Button.Transition.NONE;disabled.interactable=false;
        this.tap(travel,()=>this.notice(this.selected===this.catalog.current?'已在盟重省':'区域传送尚未开放'));
        this.toast=this.node('WorldMapNotice',this.root,0,0,580,70);
        this.image('WorldMapNoticeArt',this.toast,this.frames.panel,0,0,580,70);
        this.toastText=this.text('WorldMapNoticeText',this.toast,'',0,0,24,500,62);this.toast.active=false;
        this.bindGestures();this.root.active=false;
    }
    private layout(){
        const frame=screen.windowSize;this.landscape=typeof window!=='undefined'?window.innerWidth/window.innerHeight>=1.2:frame.width/frame.height>=1.2;
        this.mapWidth=this.landscape?1536:720;this.mapHeight=this.landscape?1024:1280;
        if(this.landscape&&this.stage){
            this.stage.setAttribute('data-world-map-open','true');
            this.stageRule=document.createElement('style');
            this.stageRule.textContent='#GameDiv[data-world-map-open="true"]{width:100vw!important;height:100vh!important}';
            document.head.appendChild(this.stageRule);
            screen.windowSize=new Size(window.innerWidth*screen.devicePixelRatio,window.innerHeight*screen.devicePixelRatio);
        }
        view.setDesignResolutionSize(this.mapWidth,this.mapHeight,ResolutionPolicy.SHOW_ALL);
        // EventTouch locations are in design coordinates. Keep the screen canvas origin aligned
        // with that design after widening the modal, then restore the game's canvas on close.
        this.canvasNode.getComponent(UITransform).setContentSize(this.mapWidth,this.mapHeight);
        this.canvasNode.setPosition(this.mapWidth/2,this.mapHeight/2,this.previousCanvasPosition.z);
        // SHOW_ALL can reveal extra canvas area beside the fixed-size map on wide screens.
        const aspect=typeof window!=='undefined'?window.innerWidth/window.innerHeight:frame.width/frame.height;
        const coverWidth=Math.max(this.mapWidth,this.mapHeight*aspect),coverHeight=Math.max(this.mapHeight,this.mapWidth/aspect);
        this.root.getComponent(UITransform).setContentSize(coverWidth,coverHeight);
        const background=this.root.getComponent(Graphics);background.clear();
        background.rect(-coverWidth/2,-coverHeight/2,coverWidth,coverHeight);background.fill();
        this.viewport.getComponent(UITransform).setContentSize(this.mapWidth,this.mapHeight);
        this.header.active=this.landscape;this.portraitHeader.active=!this.landscape;
        this.header.setPosition(0,477);this.portraitHeader.setPosition(0,605);
        this.detail.setPosition(0,this.landscape?-395:-492);
        this.detail.getComponent(UITransform).setContentSize(this.landscape?1280:688,114);
        this.detailImage.type=Sprite.Type.SLICED;
        this.detailImage.node.getComponent(UITransform).setContentSize(this.landscape?1280:688,114);
        this.heading.node.setPosition(this.landscape?-420:-226,0);
        this.heading.fontSize=this.landscape?38:28;this.heading.lineHeight=this.landscape?50:38;
        this.heading.node.getComponent(UITransform).setContentSize(this.landscape?360:200,64);
        this.costValue.node.setPosition(-5,0);
        this.costValue.fontSize=this.landscape?30:22;this.costValue.lineHeight=this.landscape?40:30;
        this.costValue.node.getComponent(UITransform).setContentSize(this.landscape?420:244,56);
        const travel=this.detail.getChildByName('WorldMapTravel');travel.setPosition(this.landscape?492:226,0);
        travel.getComponent(UITransform).setContentSize(216,72);
        travel.getChildByName('WorldMapPortraitTravelArt').getComponent(UITransform).setContentSize(180,56);
        this.toast.setPosition(0,this.landscape?-220:-245);
    }
    private bindGestures(){
        this.viewport.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{
            const p=e.getUILocation().clone();this.touches.set(e.getID(),{position:p,start:p.clone()});
            if(this.touches.size===1){this.pinched=false;this.moved=false;}
            if(this.touches.size===2){const a=Array.from(this.touches.values());this.pinchDistance=Vec2.distance(a[0].position,a[1].position);this.pinchZoom=this.zoom;this.pinched=true;}
        });
        this.viewport.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>{
            const p=e.getUILocation(),previous=this.touches.get(e.getID());if(!previous)return;
            const dx=p.x-previous.position.x,dy=p.y-previous.position.y;previous.position=p.clone();
            if(Vec2.distance(previous.start,p)>=14)this.moved=true;
            if(this.touches.size===2){const pair=Array.from(this.touches.values());if(this.pinchDistance>1)this.setZoom(this.pinchZoom*Vec2.distance(pair[0].position,pair[1].position)/this.pinchDistance);}
            else if(!this.pinched&&this.moved){this.offset.x+=dx;this.offset.y+=dy;this.applyTransform();}
        });
        this.viewport.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
            const row=this.touches.get(e.getID()),canTap=row&&!this.pinched&&!this.moved&&Vec2.distance(row.start,e.getUILocation())<14;
            this.touches.delete(e.getID());if(canTap)this.selectAt(e.getUILocation());
            if(!this.touches.size){this.pinched=false;this.moved=false;}
        });
        this.viewport.on(Node.EventType.TOUCH_CANCEL,(e:EventTouch)=>{this.touches.delete(e.getID());if(!this.touches.size){this.pinched=false;this.moved=false;}});
        this.viewport.on(Node.EventType.MOUSE_WHEEL,(e:EventMouse)=>this.setZoom(this.zoom*(e.getScrollY()>0?1.12:1/1.12)));
    }
    private withinHitArea(x:number,y:number,points:Point[]){
        let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){
            const [xi,yi]=points[i],[xj,yj]=points[j];if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside;
        }return inside;
    }
    private selectAt(p:Vec2){
        if(!this.contains(this.viewport,p))return;
        for(const m of this.markers)if(this.contains(m.node,p)){this.select(m.region.id);return;}
        const q=this.content.getComponent(UITransform).convertToNodeSpaceAR(new Vec3(p.x,p.y,0)),x=q.x+768,y=512-q.y;
        // Specific districts precede the broad cloud/village reserve.
        const r=this.catalog.regions.find(r=>this.withinHitArea(x,y,r.hitArea));
        if(r)this.select(r.id);else this.clearSelection();
    }
    private setZoom(value:number){
        const next=Math.max(this.mapWidth/1536,Math.min(2.2,value)),ratio=next/this.zoom;
        this.offset.x*=ratio;this.offset.y*=ratio;this.zoom=next;this.applyTransform();
    }
    private fit(){this.offset={x:0,y:0};this.setZoom(this.mapWidth/1536);}
    private applyTransform(){
        const limitX=Math.max(0,(1536*this.zoom-this.mapWidth)/2),limitY=Math.max(0,(1024*this.zoom-this.mapHeight)/2);
        this.offset.x=Math.max(-limitX,Math.min(limitX,this.offset.x));this.offset.y=Math.max(-limitY,Math.min(limitY,this.offset.y));
        this.content.setScale(this.zoom,this.zoom,1);this.content.setPosition(this.offset.x,this.offset.y);
        const uiScale=this.landscape?1:1/this.zoom;
        for(const marker of this.markers)marker.node.setScale(uiScale,uiScale,1);
        this.pointer.setScale(uiScale,uiScale,1);
    }
    public select(id:string,focus=false){
        const r=this.catalog.regions.find(r=>r.id===id);if(!r)return;
        this.selected=id;this.detail.active=true;
        this.heading.string=r.name;
        const cost=r.teleportCost;
        const configured=cost&&cost.currency!==null&&Number.isFinite(cost.amount)&&cost.amount!==null;
        this.costValue.string=configured?`${cost.currency==='gold'?'金币':'元宝'}  ${cost.amount}`:'金币 / 元宝 待配置';
        this.detailImage.spriteFrame=this.frames.panel;
        this.heading.node.active=true;
        for(const marker of this.markers){
            const chosen=marker.region.id===id,sprite=marker.node.getComponent(Sprite),label=marker.node.getChildByName('WorldRegionDynamicName').getComponent(Label);
            sprite.spriteFrame=this.frames[chosen?'plaque-selected-clean':'plaque-stone-tomb'];
            label.node.active=true;
            label.color=chosen?new Color(255,238,178):new Color(66,37,17);
            const opacity=marker.node.getComponent(UIOpacity);Tween.stopAllByTarget(opacity);opacity.opacity=chosen?180:255;
            if(chosen)tween(opacity).to(.16,{opacity:255}).start();
        }
        Tween.stopAllByTarget(this.detailOpacity);this.detailOpacity.opacity=180;tween(this.detailOpacity).to(.18,{opacity:255}).start();
        const rect=r.plaqueRect;this.pointer.active=!!rect;
        if(rect)this.pointer.setPosition((rect[0]+rect[2])/2-768,512-rect[3]-14);
        if(focus&&!this.landscape){this.offset.x=-(r.landmark[0]-.5)*1536*this.zoom;this.offset.y=-(.5-r.landmark[1])*1024*this.zoom;this.applyTransform();}
    }
    private clearSelection(){
        this.selected='';this.detail.active=false;this.pointer.active=false;
        for(const m of this.markers){m.node.getComponent(Sprite).spriteFrame=this.frames['plaque-stone-tomb'];
            const label=m.node.getChildByName('WorldRegionDynamicName').getComponent(Label);label.node.active=true;label.color=new Color(66,37,17);}
    }
    private notice(value:string){this.toastText.string=value;this.toast.active=true;
        Tween.stopAllByTarget(this.toast);tween(this.toast).delay(2).call(()=>this.toast.active=false).start();}
    public open(){
        if(this.isOpen||!this.host.canOpen())return false;
        this.previousDesign=view.getDesignResolutionSize().clone();this.previousFrame=screen.windowSize.clone();
        this.canvasNode=this.root.parent.parent;this.previousCanvasPosition=this.canvasNode.position.clone();
        this.previousCanvasSize=this.canvasNode.getComponent(UITransform).contentSize.clone();
        this.stage=typeof document!=='undefined'?document.getElementById('GameDiv'):null;
        this.previousStageStyle=this.stage?.getAttribute('style')??null;this.layout();
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.zoom=this.landscape?1:this.mapHeight/1024;this.offset={x:0,y:0};
        this.select(this.catalog.appearance.defaultSelection,true);this.applyTransform();
        this.bubble.active=false;this.host.changed(true);return true;
    }
    public close(){
        if(!this.isOpen)return;this.root.active=false;this.bubble.active=true;this.toast.active=false;
        this.touches.clear();this.pinched=false;this.moved=false;
        this.stageRule?.remove();this.stageRule=null;this.stage?.removeAttribute('data-world-map-open');
        if(this.previousFrame)screen.windowSize=this.previousFrame;
        if(this.previousDesign)view.setDesignResolutionSize(this.previousDesign.width,this.previousDesign.height,ResolutionPolicy.SHOW_ALL);
        if(this.previousCanvasSize)this.canvasNode.getComponent(UITransform).setContentSize(this.previousCanvasSize);
        if(this.previousCanvasPosition)this.canvasNode.setPosition(this.previousCanvasPosition);
        // Resizing rewrites inline frame dimensions; restore the host's original style afterwards.
        if(this.stage){if(this.previousStageStyle===null)this.stage.removeAttribute('style');else this.stage.setAttribute('style',this.previousStageStyle);}
        this.host.changed(false);
    }
    public destroy(){
        if(this.destroyed)return;this.destroyed=true;this.close();Tween.stopAllByTarget(this.toast);Tween.stopAllByTarget(this.detailOpacity);
        this.hit.destroy();this.bubble.destroy();this.root.destroy();Object.keys(this.frames).forEach(k=>this.frames[k].destroy());
    }
}
