import { Node, UITransform, Layers, Sprite, SpriteFrame, Label, Color, Graphics,
    BlockInputEvents, Button, EventTouch, EventMouse, Vec2, Vec3, Mask, JsonAsset,
    resources, Rect, Size, view, screen, ResolutionPolicy } from 'cc';
import { loadTownFrames, townWorldBadge, townTap } from './TownInteractionUi';

type Point = [number, number];
type Box = [number, number, number, number];
interface Region {
    id:string; name:string; landmark:Point; shortDescription:string; visible:boolean;
    enabled:false; targetScene:null; hitArea:Point[]; plaqueRect:Box;
}
interface PortraitArt { header:Box; map:Box; hint:Box; detail:Box; back:Box; travel:Box; }
interface Catalog {
    revision:string; texture:string; width:number; height:number; current:string; regions:Region[];
    portrait:PortraitArt;
    appearance:{atlas:string; portraitUi:string; frames:Record<string,number[]>; defaultSelection:string;
        selectedPlaque:string; selectedPlaqueRect:Box;};
}
interface Host { canOpen:()=>boolean; changed:(open:boolean)=>void; }

/** Fit the complete continent without changing its aspect or shrinking the tap targets. */
export function worldMapPortraitLayout(width:number, height:number, art:PortraitArt, regions:Region[]) {
    const columnWidth = Math.min(width, 480, height>=720 ? height*853/1844 : width);
    const artWidth = art.map[2], artHeight = art.map[3];
    const headerHeight = Math.max(32, columnWidth * 84 / 853);
    const detailHeight = Math.max(84, columnWidth * 224 / 853);
    const hintHeight = Math.max(18, columnWidth * 46 / 853);
    const mapHeight = Math.max(1, height - headerHeight - hintHeight - detailHeight);
    const scale = Math.min(columnWidth / artWidth, mapHeight / artHeight);
    const mapY = height / 2 - headerHeight - mapHeight / 2;
    const shortLandscape = width > height && height < 500;
    const fontSize = shortLandscape ? 14 : Math.max(14, Math.min(18, columnWidth * .036));
    const labelSpread = shortLandscape ? Math.max(1,280/(artWidth*scale)) : 1;
    const columnRows = [false,true].map(right => regions.filter(r => r.visible &&
        (((r.plaqueRect[0]+r.plaqueRect[2])/2-art.map[0] >= artWidth/2) === right))
        .sort((a,b) => a.plaqueRect[1]-b.plaqueRect[1]));
    const markers = regions.filter(r => r.visible).map(r => {
        const [x0,y0,x1,y1] = r.plaqueRect;
        const plaqueWidth = Math.max((x1-x0)*scale, r.name.length*fontSize+26);
        const plaqueHeight = Math.max(25, (y1-y0)*scale);
        const rows=columnRows[(x0+x1)/2-art.map[0]>=artWidth/2?1:0];
        const row=rows.indexOf(r);
        return {id:r.id, x:((x0+x1)/2-art.map[0]-artWidth/2)*scale*labelSpread,
            y:shortLandscape ? mapHeight/2-24-row*(mapHeight-48)/Math.max(1,rows.length-1)
                : (artHeight/2-((y0+y1)/2-art.map[1]))*scale,
            width:plaqueWidth, height:plaqueHeight, fontSize,
            hitWidth:Math.max(48,plaqueWidth+8), hitHeight:Math.max(44,plaqueHeight+8)};
    });
    return {columnWidth, headerHeight, detailHeight, hintHeight, mapHeight, mapY,
        scale, imageWidth:artWidth*scale, imageHeight:artHeight*scale, markers};
}

/** A portrait-first world overview. Selection is informational; travel remains unavailable. */
export class MengzhongWorldMap {
    public root:Node;
    public selected='stone-tomb';
    private hit:Node; private bubble:Node; private viewport:Node; private content:Node;
    private mapImage:Node; private header:Node; private back:Node; private hint:Node;
    private detail:Node; private heading:Label; private description:Label; private travel:Node;
    private currentBadge:Node;
    private markers:{region:Region;node:Node;plaque:Sprite;label:Label}[]=[];
    private frames:Record<string,SpriteFrame>={};
    private toast:Node; private toastText:Label; private noticeTimer:ReturnType<typeof setTimeout>|null=null;
    private zoom=1; private offset={x:0,y:0}; private mapScale=1; private imageSize={width:0,height:0};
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
        this.resizeTimer=setTimeout(()=>{this.resizeTimer=null;if(this.isOpen){this.layout();this.applyTransform();}},0);
    };
    private keyboard=(event:KeyboardEvent)=>{
        if(this.isOpen&&event.key==='Escape'){event.preventDefault();event.stopPropagation();this.close();}
    };
    private constructor(private catalog:Catalog,private host:Host){}

    static async create(parent:Node,objects:Node,host:Host){
        const load=<T>(path:string,type:new(...args:any[])=>T):Promise<T>=>new Promise((resolve,reject)=>
            resources.load(path,type as any,(err,asset)=>err?reject(err):resolve(asset as T)));
        const catalog=(await load('data/mengzhong-world-map',JsonAsset)).json as Catalog;
        const [frame,atlas,selectedPlate,portraitUi]=await Promise.all([
            load(catalog.texture+'/spriteFrame',SpriteFrame),
            load(catalog.appearance.atlas+'/spriteFrame',SpriteFrame),
            load(catalog.appearance.selectedPlaque+'/spriteFrame',SpriteFrame),
            load(catalog.appearance.portraitUi+'/spriteFrame',SpriteFrame)]);
        const stone=objects.children.find(n=>(n as any).sharedMapAssetId==='mengzhong-center-teleport-stone');
        if(!stone)throw new Error('Missing Mengzhong teleport stone');
        const map=new MengzhongWorldMap(catalog,host);
        for(const key of ['plaque-stone-tomb','current','panel']){
            const [x,y,w,h]=catalog.appearance.frames[key];
            map.frames[key]=map.slice(atlas,[x,y,w,h]);
            if(key==='panel'){
                map.frames[key].insetLeft=30;map.frames[key].insetRight=30;
                map.frames[key].insetTop=27;map.frames[key].insetBottom=27;
            }
        }
        map.frames['plaque-selected-clean']=map.slice(selectedPlate,catalog.appearance.selectedPlaqueRect);
        for(const key of ['header','map','hint','detail'] as (keyof PortraitArt)[])
            map.frames['portrait-'+key]=map.slice(key==='map'?frame:portraitUi,catalog.portrait[key]);
        map.build(parent);
        const ui=stone.getComponent(UITransform);
        map.hit=map.node('TeleportStoneTap',stone,0,ui.height*(.5-ui.anchorY),Math.max(160,ui.width),Math.max(176,ui.height));
        map.bubble=townWorldBadge(await loadTownFrames(),stone,ui.height*(1-ui.anchorY)+61);
        townTap(map.hit,()=>map.open());townTap(map.bubble,()=>map.open());
        if(typeof window!=='undefined'){
            window.addEventListener('resize',map.resize);
            window.addEventListener('keydown',map.keyboard,true);
        }
        return map;
    }
    private slice(source:SpriteFrame,box:Box){
        const [x,y,w,h]=box,sf=new SpriteFrame();
        sf.texture=source.texture;sf.rect=new Rect(x,y,w,h);sf.originalSize=new Size(w,h);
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
    private text(name:string,parent:Node,value:string,size:number,color=new Color(66,37,17)){
        const n=this.node(name,parent),l=n.addComponent(Label);
        l.string=value;l.fontSize=size;l.lineHeight=Math.round(size*1.3);l.fontFamily='SimSun';l.isBold=true;
        l.color=color;l.horizontalAlign=Label.HorizontalAlign.CENTER;l.verticalAlign=Label.VerticalAlign.CENTER;
        l.overflow=Label.Overflow.SHRINK;return l;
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
        this.viewport=this.node('WorldMapViewport',this.root);this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=this.node('WorldMapContent',this.viewport);
        this.mapImage=this.image('WorldMapImage',this.content,this.frames['portrait-map']);
        for(const region of this.catalog.regions){
            if(!region.visible)continue;
            const node=this.node('WorldRegion-'+region.id,this.content);
            const plaque=this.image('WorldRegionPlaque',node,this.frames['plaque-stone-tomb']).getComponent(Sprite);
            const label=this.text('WorldRegionDynamicName',node,region.name,16);
            label.enableWrapText=false;
            this.markers.push({region,node,plaque,label});
        }
        this.currentBadge=this.image('WorldMapCurrentLocation',this.content,this.frames.current);
        this.header=this.image('WorldMapPortraitHeader',this.root,this.frames['portrait-header']);
        this.back=this.node('WorldMapPortraitClose',this.header);townTap(this.back,()=>this.close());
        this.hint=this.image('WorldMapHint',this.root,this.frames['portrait-hint']);
        this.detail=this.image('WorldMapDetail',this.root,this.frames['portrait-detail']);this.detail.addComponent(BlockInputEvents);
        this.heading=this.text('WorldMapRegionTitle',this.detail,'',28,new Color(110,39,10));
        this.heading.enableWrapText=false;
        this.description=this.text('WorldMapRegionDescription',this.detail,'',14);
        this.description.enableWrapText=false;
        this.travel=this.node('WorldMapTravel',this.detail);
        const disabled=this.travel.addComponent(Button);disabled.transition=Button.Transition.NONE;disabled.interactable=false;
        townTap(this.travel,()=>this.notice(this.selected===this.catalog.current?'已在盟重省':'区域传送尚未开放'));
        this.toast=this.image('WorldMapNotice',this.root,this.frames.panel);this.toast.getComponent(Sprite).type=Sprite.Type.SLICED;
        this.toastText=this.text('WorldMapNoticeText',this.toast,'',15);this.toast.active=false;
        this.bindGestures();this.root.active=false;
    }
    private layout(){
        const width=typeof window!=='undefined'?window.innerWidth:screen.windowSize.width;
        const height=typeof window!=='undefined'?window.innerHeight:screen.windowSize.height;
        const layout=worldMapPortraitLayout(width,height,this.catalog.portrait,this.catalog.regions);
        screen.windowSize=new Size(width*screen.devicePixelRatio,height*screen.devicePixelRatio);
        view.setDesignResolutionSize(width,height,ResolutionPolicy.SHOW_ALL);
        this.size(this.canvasNode,width,height);this.canvasNode.setPosition(width/2,height/2,this.previousCanvasPosition.z);
        this.size(this.root,width,height);
        const bg=this.root.getComponent(Graphics);bg.clear();bg.rect(-width/2,-height/2,width,height);bg.fill();
        const column=layout.columnWidth,art=this.catalog.portrait;
        this.size(this.header,column,layout.headerHeight);
        this.header.setPosition(0,height/2-layout.headerHeight/2);
        const [bx,,bw]=art.back;
        this.back.setPosition((bx+bw/2-art.header[0]-art.header[2]/2)*column/art.header[2],
            layout.headerHeight/2-22);
        this.size(this.back,Math.max(88,bw*column/art.header[2]),44);
        this.size(this.viewport,column,layout.mapHeight);this.viewport.setPosition(0,layout.mapY);
        this.size(this.content,layout.imageWidth,layout.imageHeight);
        this.size(this.mapImage,layout.imageWidth,layout.imageHeight);
        this.mapScale=layout.scale;this.imageSize={width:layout.imageWidth,height:layout.imageHeight};
        for(const marker of this.markers){
            const geometry=layout.markers.find(g=>g.id===marker.region.id)!;
            marker.node.setPosition(geometry.x,geometry.y);
            this.size(marker.node,geometry.hitWidth,geometry.hitHeight);
            this.size(marker.plaque.node,geometry.width,geometry.height);
            this.size(marker.label.node,geometry.width-24,geometry.height-2);
            marker.label.fontSize=geometry.fontSize;marker.label.lineHeight=geometry.fontSize*1.2;
        }
        const current=this.markers.find(m=>m.region.id===this.catalog.current);
        if(current){
            this.currentBadge.setPosition(current.node.position.x+24,current.node.position.y+24);
            this.size(this.currentBadge,34,16);
        }
        this.size(this.detail,column,layout.detailHeight);
        this.detail.setPosition(0,-height/2+layout.detailHeight/2);
        this.size(this.hint,column,layout.hintHeight);
        this.hint.setPosition(0,-height/2+layout.detailHeight+layout.hintHeight/2);
        this.heading.node.setPosition(-column*.342,0);this.size(this.heading.node,column*.24,layout.detailHeight*.75);
        this.heading.fontSize=Math.max(24,column*.075);this.heading.lineHeight=this.heading.fontSize*1.22;
        this.description.node.setPosition(-column*.012,0);this.size(this.description.node,column*.36,layout.detailHeight*.72);
        this.description.fontSize=Math.max(12,column*.032);this.description.lineHeight=this.description.fontSize*1.5;
        this.updateDescription();
        const [tx,ty,tw,th]=art.travel;
        this.travel.setPosition((tx+tw/2-art.detail[0]-art.detail[2]/2)*column/art.detail[2],
            (art.detail[3]/2-(ty+th/2-art.detail[1]))*layout.detailHeight/art.detail[3]);
        this.size(this.travel,Math.max(88,tw*column/art.detail[2]),Math.max(44,th*layout.detailHeight/art.detail[3]));
        this.size(this.toast,Math.min(column-24,320),54);this.size(this.toastText.node,Math.min(column-48,296),44);
        this.toast.setPosition(0,-height/2+layout.detailHeight+layout.hintHeight+32);
    }
    private bindGestures(){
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
        const art=this.catalog.portrait.map,x=q.x/this.mapScale+art[0]+art[2]/2,y=art[1]+art[3]/2-q.y/this.mapScale;
        const region=this.catalog.regions.find(r=>r.visible&&this.withinHitArea(x,y,r.hitArea));
        if(region)this.select(region.id);else this.clearSelection();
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
        const region=this.catalog.regions.find(r=>r.id===id&&r.visible);if(!region)return;
        this.selected=id;this.heading.string=region.name;this.updateDescription();
        this.refreshPlaques();
    }
    private updateDescription(){
        const value=(this.catalog.regions.find(r=>r.id===this.selected)?.shortDescription
            ||'点击地区名称查看详情').replace(/[。！？]$/,'');
        const capacity=Math.max(1,Math.floor(this.description.node.getComponent(UITransform).width/this.description.fontSize));
        const rows=Math.max(1,Math.ceil(value.length/capacity));
        const step=Math.ceil(value.length/rows);
        this.description.string=Array.from({length:rows},(_,i)=>value.slice(i*step,(i+1)*step)).join('\n');
    }
    private refreshPlaques(){
        for(const marker of this.markers){
            const chosen=marker.region.id===this.selected;
            marker.plaque.spriteFrame=this.frames[chosen?'plaque-selected-clean':'plaque-stone-tomb'];
            marker.label.color=chosen?new Color(255,238,178):new Color(66,37,17);
        }
    }
    private clearSelection(){
        this.selected='';this.heading.string='选择地区';this.updateDescription();this.refreshPlaques();
    }
    private notice(value:string){
        this.toastText.string=value;this.toast.active=true;
        if(this.noticeTimer!==null)clearTimeout(this.noticeTimer);
        this.noticeTimer=setTimeout(()=>{this.noticeTimer=null;this.toast.active=false;},1800);
    }
    public open(){
        if(this.isOpen||!this.host.canOpen())return false;
        this.previousDesign=view.getDesignResolutionSize().clone();this.previousFrame=screen.windowSize.clone();
        this.previousWindow={width:window.innerWidth,height:window.innerHeight};
        this.canvasNode=this.root.parent.parent;this.previousCanvasPosition=this.canvasNode.position.clone();
        this.previousCanvasSize=this.canvasNode.getComponent(UITransform).contentSize.clone();
        this.stage=typeof document!=='undefined'?document.getElementById('GameDiv'):null;
        this.previousStageStyle=this.stage?.getAttribute('style')??null;
        if(this.stage){
            this.stage.setAttribute('data-world-map-open','true');this.stageRule=document.createElement('style');
            this.stageRule.textContent='#GameDiv[data-world-map-open="true"]{width:100vw!important;height:100vh!important}';
            document.head.appendChild(this.stageRule);
        }
        this.zoom=1;this.offset={x:0,y:0};this.layout();
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.select(this.catalog.appearance.defaultSelection);this.applyTransform();
        this.bubble.active=false;this.host.changed(true);return true;
    }
    public close(){
        if(!this.isOpen)return;
        this.root.active=false;this.bubble.active=true;this.toast.active=false;
        if(this.noticeTimer!==null){clearTimeout(this.noticeTimer);this.noticeTimer=null;}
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
        if(this.noticeTimer!==null)clearTimeout(this.noticeTimer);
        if(typeof window!=='undefined'){
            window.removeEventListener('resize',this.resize);window.removeEventListener('keydown',this.keyboard,true);
        }
        this.hit.destroy();this.bubble.destroy();this.root.destroy();
        Object.keys(this.frames).forEach(key=>this.frames[key].destroy());
    }
}
