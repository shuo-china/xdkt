import { UI_FONT } from './UiTypography';
import { TopMessageToast } from './TopMessageToast';
import { AssetScope } from './AssetScope';
import { WorldMapTravel, WorldMapTravelModal } from './WorldMapTravelModal';
import { Node, UITransform, Layers, Layout, Sprite, SpriteFrame, Label, Color, Graphics,
    BlockInputEvents, EventTouch, EventMouse, Vec2, Vec3, Mask, JsonAsset,
    resources, Rect, Size, Texture2D, view, screen, ResolutionPolicy } from 'cc';
import { loadTownFrames, townWorldBadge, townTap } from './TownInteractionUi';

type Point = [number, number];
type Box = [number, number, number, number];
type LevelBadgeColor = 'green'|'amber'|'red';
interface Region {
    id:string; name:string; visible:boolean; enabled:boolean; targetScene:string|null;
    hitArea:Point[]; plaqueRect:Box; levelCenter:Point; levelBadge:LevelBadgeColor;
    teleportCost:{currency:string|null;amount:number|null;yuanbao?:number};
}
interface PortraitArt { map:Box; }
interface Catalog {
    texture:string; current:string; regions:Region[]; portrait:PortraitArt;
    appearance:{regionPreviews:Record<string,string>;
        levelBadges:{texture:string;endInset:number;frames:Record<LevelBadgeColor,Box>}};
}
interface Host {messages:TopMessageToast;wallet?:()=>{gold:number;yuanbao:number}|null; canOpen:()=>boolean; changed:(open:boolean)=>void;
    canTravelTo:(target:string)=>boolean; travel:WorldMapTravel; }

// These are player recommendations, not monster levels or entry requirements.
const WORLD_MAP_RECOMMENDED_LEVELS: ReadonlyArray<readonly [string, number | null]> = [
    ['squareForest', 9],
    ['centipedeCave', 20],
    ['lostDesert', 29],
    ['womaForestTemple', 36],
    ['womaTemple', 46],
    ['demonDragonWasteland', 54],
    ['scorchingCanyon', null],
];

export function worldMapLevelText(target:string):string {
    let low=1;
    for(const [map,high] of WORLD_MAP_RECOMMENDED_LEVELS){
        if(map===target) {
            if(high===null)return low+'级以上';
            return (low===high?String(low):low+'–'+high)+'级';
        }
        if(high===null)break;
        low=high+1;
    }
    return '';
}

export function worldMapPortraitLayout(width:number,height:number,art:PortraitArt,regions:Region[],current:string) {
    const columnWidth=Math.min(width,480),detailHeight=56,available=Math.max(1,height-detailHeight);
    const [, ,sourceWidth,sourceHeight]=art.map;
    const fullWidthScale=columnWidth/sourceWidth;
    // Fit phones and tablet portraits. Very short windows retain legible signs and vertical panning.
    const scale=Math.min(fullWidthScale,Math.max(available/sourceHeight,fullWidthScale*.86));
    const imageWidth=sourceWidth*scale,imageHeight=sourceHeight*scale,mapHeight=Math.min(available,imageHeight);
    const markers=regions.filter(r=>r.visible&&r.id!==current).map(region=>{
        const [left,top,right,bottom]=region.plaqueRect;
        const cx=(left+right)/2,cy=(top+bottom)/2;
        return {id:region.id,x:(cx-sourceWidth/2)*scale,y:(sourceHeight/2-cy)*scale,
            hitWidth:Math.max(44,(right-left)*scale),hitHeight:Math.max(44,(bottom-top)*scale),
            levelX:(region.levelCenter[0]-cx)*scale,levelY:(cy-region.levelCenter[1])*scale};
    });
    return {columnWidth,detailHeight,mapHeight,mapY:detailHeight/2,cardHeight:mapHeight+detailHeight,scale,
        imageWidth,imageHeight,markers};
}

/** A portrait-first world overview with configured destinations. */
export class MengzhongWorldMap {
    private art=new AssetScope();
    private destination:WorldMapTravelModal;
    public root:Node;
    public selected='';
    private hit:Node; private bubble:Node; private viewport:Node; private content:Node;
    private mapImage:Node; private leftEdge:Node; private rightEdge:Node;
    private back:Node; private backImage:Node; private bottomClouds:Node; private bottomCloudFill:Node;
    private markers:{region:Region;node:Node;badge:Node;level:Label}[]=[];
    private frames:Record<string,SpriteFrame>={};
    private zoom=1; private offset={x:0,y:0}; private mapScale=1; private imageSize={width:0,height:0};
    private edgeStart=0; private edgeWidth=0;
    private previousDesign:Size; private previousFrame:Size;
    private previousWindow={width:0,height:0};
    private previousStageStyle:string|null=null; private stage:HTMLElement|null=null;
    private stageRule:HTMLStyleElement|null=null;
    private canvasNode:Node; private previousCanvasPosition:Vec3; private previousCanvasSize:Size;
    private touches=new Map<number,{position:Vec2;start:Vec2}>();
    private pinchDistance=0; private pinchZoom=1; private pinched=false; private moved=false;
    private destroyed=false;
    private resizeTimer:ReturnType<typeof setTimeout>|null=null;
    private resize=()=>{
        if(this.resizeTimer!==null)clearTimeout(this.resizeTimer);
        this.resizeTimer=setTimeout(()=>{this.resizeTimer=null;if(this.root?.active){this.layout();this.applyTransform();}},0);
    };
    private keyboard=(event:KeyboardEvent)=>{
        if(this.isOpen&&event.key==='Escape'){event.preventDefault();event.stopPropagation();if(this.selected)this.clearSelection();else this.close();}
    };
    private constructor(private catalog:Catalog,private host:Host,private hostNode:Node){}

    static async create(parent:Node,objects:Node,host:Host){
        const load=<T>(path:string,type:new(...args:any[])=>T):Promise<T>=>new Promise((resolve,reject)=>
            resources.load(path,type as any,(err,asset)=>err?reject(err):resolve(asset as T)));
        const catalog=(await load('data/mengzhong-world-map',JsonAsset)).json as Catalog;
        const map=new MengzhongWorldMap(catalog,host,parent);
        const entryArt=await loadTownFrames();
        const stone=objects.children.find(n=>(n as any).sharedMapAssetId==='mengzhong-center-teleport-stone');
        if(!stone)throw new Error('Missing Mengzhong teleport stone');
        const ui=stone.getComponent(UITransform);
        map.hit=map.node('TeleportStoneTap',stone,0,ui.height*(.5-ui.anchorY),Math.max(160,ui.width),Math.max(176,ui.height));
        map.bubble=townWorldBadge(entryArt,stone,ui.height*(1-ui.anchorY)+40);
        try{
            await map.loadBody();
            map.destination=await WorldMapTravelModal.create(map.root,host.messages,()=>host.wallet?.()||null,
                ()=>map.clearSelection(),host.travel);
            await Promise.all(catalog.regions.filter(region=>region.visible&&region.id!==catalog.current).map(async region=>{
                const path=catalog.appearance.regionPreviews[region.id];
                const texture=await map.art.load(path+'/texture',Texture2D);
                if(map.destroyed)return;
                const frame=new SpriteFrame();
                frame.reset({texture,rect:new Rect(0,0,texture.width,texture.height),originalSize:new Size(texture.width,texture.height)});
                frame.packable=false;map.frames['preview-'+region.id]=frame;
            }));
        }catch(error){map.destroy();throw error;}
        if(map.hit!==map.bubble)townTap(map.hit,()=>map.open());
        townTap(map.bubble,()=>map.open());
        if(typeof window!=='undefined'){
            window.addEventListener('resize',map.resize);
            window.addEventListener('keydown',map.keyboard,true);
        }
        return map;
    }
    private async loadBody(){
        const badges=this.catalog.appearance.levelBadges;
        const [overview,copper,enamel]=await Promise.all([
            this.art.load(this.catalog.texture+'/texture',Texture2D),
            this.art.load('art/navigation-copper-strip/texture',Texture2D),
            this.art.load(badges.texture+'/texture',Texture2D)
        ]);
        if(this.destroyed)return;
        const frame=new SpriteFrame();
        frame.reset({texture:overview,rect:new Rect(0,0,overview.width,overview.height),originalSize:new Size(overview.width,overview.height)});
        frame.packable=false;this.frames.overview=frame;
        // Only the outer terrain stretches on short screens. All signs and landmark centres stay proportional.
        const edgeWidth=Math.ceil(overview.width*.09);
        this.frames.left=this.slice(frame,[0,0,edgeWidth,overview.height]);
        this.frames.right=this.slice(frame,[overview.width-edgeWidth,0,edgeWidth,overview.height]);
        const copperFrame=new SpriteFrame();copperFrame.texture=copper;
        this.frames['footer-copper']=this.slice(copperFrame,[692,15,61,192]);
        this.frames['footer-rim']=this.slice(copperFrame,[692,0,61,15]);
        copperFrame.destroy();
        const enamelFrame=new SpriteFrame();enamelFrame.texture=enamel;
        for(const [color,box] of Object.entries(badges.frames)){
            const skin=this.slice(enamelFrame,box);
            skin.insetLeft=skin.insetRight=badges.endInset;
            this.frames['level-'+color]=skin;
        }
        enamelFrame.destroy();
        this.build(this.hostNode);
    }
    private slice(source:SpriteFrame,box:Box){
        const [x,y,w,h]=box,sf=new SpriteFrame();
        sf.texture=source.texture;sf.rect=new Rect(x,y,w,h);sf.originalSize=new Size(w,h);sf.packable=false;
        return sf;
    }
    get isOpen(){return !!this.root?.active;}
    private node(name:string,parent:Node,x=0,y=0,w=0,h=0){
        const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.setPosition(x,y);
        n.addComponent(UITransform).setContentSize(w,h);return n;
    }
    private image(name:string,parent:Node,frame:SpriteFrame){
        const n=this.node(name,parent,0,0,frame.originalSize.width,frame.originalSize.height),s=n.addComponent(Sprite);
        s.spriteFrame=frame;s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;return n;
    }
    private size(node:Node,width:number,height:number){node.getComponent(UITransform).setContentSize(width,height);}
    private contains(n:Node,p:{x:number;y:number}){
        if(!n?.activeInHierarchy)return false;
        const ui=n.getComponent(UITransform),q=ui.convertToNodeSpaceAR(new Vec3(p.x,p.y,0));
        return q.x>=-ui.width*ui.anchorX&&q.x<=ui.width*(1-ui.anchorX)
            &&q.y>=-ui.height*ui.anchorY&&q.y<=ui.height*(1-ui.anchorY);
    }
    ownsPoint(p:{x:number;y:number}){return this.isOpen||this.contains(this.hit,p)||this.contains(this.bubble,p);}
    private build(parent:Node){
        this.root=this.node('MengzhongWorldMap',parent);this.root.addComponent(BlockInputEvents);
        this.root.addComponent(Graphics).fillColor=new Color(27,64,69);
        this.bottomClouds=this.node('WorldMapBottomClouds',this.root);
        this.bottomClouds.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.bottomCloudFill=this.image('WorldMapCloudFill',this.bottomClouds,this.frames['footer-copper']);
        this.viewport=this.node('WorldMapViewport',this.root);this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=this.node('WorldMapContent',this.viewport);
        this.mapImage=this.image('WorldMapImage',this.content,this.frames.overview);
        this.leftEdge=this.image('WorldMapLeftEdge',this.content,this.frames.left);
        this.rightEdge=this.image('WorldMapRightEdge',this.content,this.frames.right);
        for(const region of this.catalog.regions){
            if(!region.visible||region.id===this.catalog.current)continue;
            const node=this.node('WorldRegion-'+region.id,this.content);
            const badge=this.image('WorldRegionLevelBadge',node,this.frames['level-'+region.levelBadge]);
            badge.getComponent(Sprite).type=Sprite.Type.SLICED;
            const level=this.node('WorldRegionMonsterLevel',badge).addComponent(Label);
            level.string=worldMapLevelText(region.targetScene);level.fontFamily=UI_FONT;level.isBold=true;
            level.fontSize=35;level.lineHeight=42;level.enableWrapText=false;level.overflow=Label.Overflow.NONE;
            level.horizontalAlign=Label.HorizontalAlign.CENTER;level.verticalAlign=Label.VerticalAlign.CENTER;
            level.color=region.levelBadge==='amber'?Color.WHITE:new Color(255,241,209);
            if(region.levelBadge==='amber'){
                level.enableOutline=true;level.outlineWidth=2;level.outlineColor=new Color(89,47,22);
            }
            level.enableShadow=true;
            level.shadowColor=new Color(59,28,12,165);level.shadowOffset=new Vec2(0,-1);level.shadowBlur=1;
            const fit=badge.addComponent(Layout);
            fit.type=Layout.Type.HORIZONTAL;fit.resizeMode=Layout.ResizeMode.CONTAINER;
            fit.paddingLeft=fit.paddingRight=18;
            this.markers.push({region,node,badge,level});
        }
        this.back=this.node('WorldMapPortraitClose',this.bottomClouds);townTap(this.back,()=>this.close());
        this.backImage=this.node('WorldMapBackArt',this.back);const arrow=this.backImage.addComponent(Graphics);arrow.fillColor=new Color(255,246,207);arrow.strokeColor=new Color(140,77,31);arrow.lineWidth=3;arrow.moveTo(-19,0);arrow.lineTo(-1,18);arrow.lineTo(6,12);arrow.lineTo(-3,5);arrow.lineTo(20,5);arrow.lineTo(20,-5);arrow.lineTo(-3,-5);arrow.lineTo(6,-12);arrow.lineTo(-1,-18);arrow.close();arrow.fill();arrow.stroke();this.image('WorldMapFooterRim',this.bottomClouds,this.frames['footer-rim']);
        this.bindGestures();this.root.active=false;
    }
    private layout(){
        const width=typeof window!=='undefined'?window.innerWidth:screen.windowSize.width;
        const height=typeof window!=='undefined'?window.innerHeight:screen.windowSize.height;
        const layout=worldMapPortraitLayout(width,height,this.catalog.portrait,this.catalog.regions,this.catalog.current);
        screen.windowSize=new Size(width*screen.devicePixelRatio,height*screen.devicePixelRatio);
        view.setDesignResolutionSize(width,height,ResolutionPolicy.SHOW_ALL);
        this.size(this.canvasNode,width,height);this.canvasNode.setPosition(width/2,height/2,this.previousCanvasPosition.z);
        this.size(this.root,width,height);const bg=this.root.getComponent(Graphics);bg.clear();bg.fillColor=new Color(33,133,229);bg.rect(-width/2,-height/2,width,height);bg.fill();
        const column=layout.columnWidth,k=layout.scale;
        this.size(this.viewport,column,layout.mapHeight);this.viewport.setPosition(0,layout.mapY);
        this.size(this.content,column,layout.imageHeight);
        this.size(this.mapImage,layout.imageWidth,layout.imageHeight);
        const margin=(column-layout.imageWidth)/2;
        const naturalEdge=layout.imageWidth*this.frames.left.rect.width/this.frames.overview.rect.width;
        this.edgeStart=layout.imageWidth/2-naturalEdge;
        this.edgeWidth=naturalEdge+margin;
        for(const [edge,direction] of [[this.leftEdge,-1],[this.rightEdge,1]] as const){
            edge.active=margin>.01;
            if(edge.active){
                this.size(edge,this.edgeWidth,layout.imageHeight);
                edge.setPosition(direction*(this.edgeStart+this.edgeWidth/2),0);
            }
        }
        this.size(this.bottomClouds,column,56);this.bottomClouds.setPosition(0,-layout.cardHeight/2+28);
        this.size(this.bottomCloudFill,column,56);this.bottomCloudFill.setPosition(0,0);
        // Match BottomNavigation's 12-unit rim across its 1207-unit reference width.
        const rimHeight=12*column/1207;
        const rim=this.bottomClouds.getChildByName('WorldMapFooterRim');this.size(rim,column,rimHeight);rim.setPosition(0,28-rimHeight/2);
        this.back.setPosition(-column/2+36,0);this.size(this.back,64,52);this.size(this.backImage,44,44);this.backImage.setScale(.8,.8,1);
        this.mapScale=k;this.imageSize={width:column,height:layout.imageHeight};
        for(const marker of this.markers){
            const geometry=layout.markers.find(g=>g.id===marker.region.id)!;
            marker.node.setPosition(geometry.x,geometry.y);this.size(marker.node,geometry.hitWidth,geometry.hitHeight);
            marker.badge.setPosition(geometry.levelX,geometry.levelY);marker.badge.setScale(k,k,1);
        }
        this.destination?.layout(width,height);
    }
    private bindGestures(){
        this.root.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
            if(this.destination?.root.active)return;
            const p=e.getUILocation();
            if(!this.contains(this.viewport,p))this.clearSelection();
        });
        this.viewport.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{
            const p=e.getUILocation().clone();this.touches.set(e.getID(),{position:p,start:p.clone()});
            if(this.touches.size===1){this.pinched=false;this.moved=false;}
            if(this.touches.size===2){
                const pair=Array.from(this.touches.values());this.pinchDistance=Vec2.distance(pair[0].position,pair[1].position);
                this.pinchZoom=this.zoom;this.pinched=true;
            }
        });
        this.viewport.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>{
            const p=e.getUILocation(),row=this.touches.get(e.getID());if(!row)return;
            const dx=p.x-row.position.x,dy=p.y-row.position.y;row.position=p.clone();
            if(Vec2.distance(row.start,p)>=14)this.moved=true;
            if(this.touches.size===2){
                const pair=Array.from(this.touches.values());
                if(this.pinchDistance>1)this.setZoom(this.pinchZoom*Vec2.distance(pair[0].position,pair[1].position)/this.pinchDistance);
            }else if(!this.pinched&&this.moved){this.offset.x+=dx;this.offset.y+=dy;this.applyTransform();}
        });
        this.viewport.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
            const row=this.touches.get(e.getID()),tap=row&&!this.pinched&&!this.moved&&Vec2.distance(row.start,e.getUILocation())<14;
            this.touches.delete(e.getID());if(tap)this.selectAt(e.getUILocation());
            if(!this.touches.size){this.pinched=false;this.moved=false;}
        });
        this.viewport.on(Node.EventType.TOUCH_CANCEL,(e:EventTouch)=>{
            this.touches.delete(e.getID());if(!this.touches.size){this.pinched=false;this.moved=false;}
        });
        this.viewport.on(Node.EventType.MOUSE_WHEEL,(e:EventMouse)=>this.setZoom(this.zoom*(e.getScrollY()>0?1.12:1/1.12)));
    }
    private withinHitArea(x:number,y:number,points:Point[]){
        let inside=false;
        for(let i=0,j=points.length-1;i<points.length;j=i++){
            const [xi,yi]=points[i],[xj,yj]=points[j];
            if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside;
        }
        return inside;
    }
    private selectAt(p:Vec2){
        if(!this.contains(this.viewport,p))return;
        for(const marker of this.markers)if(this.contains(marker.node,p)){this.select(marker.region.id);return;}
        const q=this.content.getComponent(UITransform).convertToNodeSpaceAR(new Vec3(p.x,p.y,0));
        const art=this.catalog.portrait.map;
        let distance=Math.abs(q.x)/this.mapScale;
        if(Math.abs(q.x)>this.edgeStart){
            const inner=this.edgeStart/this.mapScale;
            distance=inner+(Math.abs(q.x)-this.edgeStart)/this.edgeWidth*(art[2]/2-inner);
        }
        const x=art[0]+art[2]/2+Math.sign(q.x)*distance,y=art[1]+(this.imageSize.height/2-q.y)/this.mapScale;
        const region=this.catalog.regions.find(r=>r.visible&&this.withinHitArea(x,y,r.hitArea));
        if(region&&region.id!==this.catalog.current)this.select(region.id);else if(!region)this.clearSelection();
    }
    private setZoom(value:number){
        const next=Math.max(1,Math.min(2.2,value)),ratio=next/this.zoom;
        this.offset.x*=ratio;this.offset.y*=ratio;this.zoom=next;this.applyTransform();
    }
    private applyTransform(){
        const viewport=this.viewport.getComponent(UITransform);
        const limitX=Math.max(0,(this.imageSize.width*this.zoom-viewport.width)/2);
        const limitY=Math.max(0,(this.imageSize.height*this.zoom-viewport.height)/2);
        this.offset.x=Math.max(-limitX,Math.min(limitX,this.offset.x));
        this.offset.y=Math.max(-limitY,Math.min(limitY,this.offset.y));
        this.content.setScale(this.zoom,this.zoom,1);this.content.setPosition(this.offset.x,this.offset.y);
    }
    public select(id:string,_focus=false){
        const region=this.catalog.regions.find(r=>r.id===id&&r.visible);
        if(!this.root?.active||!region||region.id===this.catalog.current)return;
        this.selected=id;
        const target=region.enabled&&region.targetScene&&this.host.canTravelTo(region.targetScene)?region.targetScene:null;
        this.destination.open(region.name,window.innerWidth,window.innerHeight,target,
            region.teleportCost?.amount??null,region.teleportCost?.yuanbao??0,false,this.frames['preview-'+id],worldMapLevelText(region.targetScene));
    }
    public refreshTravelCost(){
        if(this.destination?.root.activeInHierarchy)this.destination.refresh();
    }
    public clearSelection(){
        this.host.messages.dismiss(this);this.destination?.close();this.selected='';
    }
    public open(){
        if(this.destroyed||this.isOpen||!this.host.canOpen())return false;
        this.host.changed(true);
        this.host.messages.dismiss(this);
        this.previousDesign=view.getDesignResolutionSize().clone();this.previousFrame=screen.windowSize.clone();
        this.previousWindow={width:window.innerWidth,height:window.innerHeight};
        this.canvasNode=this.root.parent.parent;this.previousCanvasPosition=this.canvasNode.position.clone();
        this.previousCanvasSize=this.canvasNode.getComponent(UITransform).contentSize.clone();
        this.stage=typeof document!=='undefined'?document.getElementById('GameDiv'):null;
        this.previousStageStyle=this.stage?.getAttribute('style')??null;
        if(this.stage){
            this.stage.setAttribute('data-world-map-open','true');this.stageRule=document.createElement('style');
            this.stageRule.textContent='#GameDiv[data-world-map-open="true"]{width:100vw!important;max-width:none!important;height:100vh!important}';
            document.head.appendChild(this.stageRule);
        }
        this.zoom=1;this.offset={x:0,y:0};this.layout();
        const overflow=this.imageSize.height-this.viewport.getComponent(UITransform).height;
        this.offset.y=-overflow/2+Math.min(overflow/2,18*this.mapScale);
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.clearSelection();this.applyTransform();
        this.bubble.active=false;return true;
    }
    public close(){
        this.host.messages.dismiss(this);
        if(!this.root?.active)return;
        this.destination?.close();this.root.active=false;this.bubble.active=true;
        this.touches.clear();this.pinched=false;this.moved=false;
        this.stageRule?.remove();this.stageRule=null;this.stage?.removeAttribute('data-world-map-open');
        const resized=window.innerWidth!==this.previousWindow.width||window.innerHeight!==this.previousWindow.height;
        if(this.previousFrame)screen.windowSize=resized
            ?new Size(window.innerWidth*screen.devicePixelRatio,window.innerHeight*screen.devicePixelRatio):this.previousFrame;
        if(this.previousDesign)view.setDesignResolutionSize(this.previousDesign.width,this.previousDesign.height,ResolutionPolicy.SHOW_ALL);
        if(this.previousCanvasSize)this.size(this.canvasNode,this.previousCanvasSize.width,this.previousCanvasSize.height);
        if(this.previousCanvasPosition)this.canvasNode.setPosition(this.previousCanvasPosition);
        if(this.stage){
            if(this.previousStageStyle===null)this.stage.removeAttribute('style');else this.stage.setAttribute('style',this.previousStageStyle);
        }
        this.host.changed(false);
    }
    public destroy(){
        if(this.destroyed)return;this.destroyed=true;this.close();
        if(this.resizeTimer!==null)clearTimeout(this.resizeTimer);
        if(typeof window!=='undefined'){
            window.removeEventListener('resize',this.resize);window.removeEventListener('keydown',this.keyboard,true);
        }
        this.destination?.destroy();if(this.hit!==this.bubble)this.hit.destroy();this.bubble.destroy();this.root?.destroy();
        Object.keys(this.frames).forEach(key=>this.frames[key].destroy());
        this.art.close();
    }
}
