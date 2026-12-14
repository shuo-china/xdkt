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
interface PortraitArt { header:Box; map:Box; hint:Box; detail:Box; button:Box; back:Box; travel:Box; }
interface Catalog {
    revision:string; texture:string; width:number; height:number; current:string; regions:Region[];
    portrait:PortraitArt;
    appearance:{atlas:string; portraitUi:string; portraitControls:string; bottomClouds:string; topOrnaments:string; frames:Record<string,number[]>; defaultSelection:string|null;
        selectedPlaque:string; selectedPlaqueRect:Box;};
}
interface Host { canOpen:()=>boolean; changed:(open:boolean)=>void; }

/** Fit every section to the same column; short landscape windows can pan vertically. */
export function worldMapPortraitLayout(width:number, height:number, art:PortraitArt, regions:Region[]) {
    const maximumWidth=Math.min(width,480), ratio=art.map[3]/art.map[2];
    const measures=(w:number)=>({header:Math.max(64,Math.min(260,w*.78,w-68)*art.header[3]/art.header[2]+8),
        detail:Math.max(104,w*224/853),hint:0});
    let low=0,high=maximumWidth;
    for(let i=0;i<32;i++){
        const middle=(low+high)/2,s=measures(middle);
        if(middle*ratio+s.header+s.detail+s.hint<=height)low=middle;else high=middle;
    }
    const columnWidth=Math.max(Math.min(maximumWidth,228),low);
    const sections=measures(columnWidth),scale=columnWidth/art.map[2];
    const imageHeight=art.map[3]*scale;
    const mapHeight=Math.max(1,Math.min(imageHeight,height-sections.header-sections.detail-sections.hint));
    const cardHeight=sections.header+mapHeight+sections.hint+sections.detail;
    const mapY=cardHeight/2-sections.header-mapHeight/2;
    const fontSize=Math.max(14,Math.min(18,columnWidth*.036));
    const markers=regions.filter(r=>r.visible).map(r=>{
        const [x0,y0,x1,y1]=r.plaqueRect;
        const plaqueWidth=Math.max((x1-x0)*scale,r.name.length*fontSize+26);
        const plaqueHeight=Math.max(25,(y1-y0)*scale);
        const hitHeight=Math.max(44,plaqueHeight+8);
        const sourceY=(art.map[3]/2-((y0+y1)/2-art.map[1]))*scale;
        const edge=Math.max(0,imageHeight/2-hitHeight/2-1);
        return {id:r.id,x:((x0+x1)/2-art.map[0]-art.map[2]/2)*scale,
            y:Math.max(-edge,Math.min(edge,sourceY)),
            width:plaqueWidth,height:plaqueHeight,fontSize,
            hitWidth:Math.max(48,plaqueWidth+8),hitHeight};
    });
    return {columnWidth,headerHeight:sections.header,detailHeight:sections.detail,
        hintHeight:sections.hint,mapHeight,mapY,cardHeight,scale,
        imageWidth:columnWidth,imageHeight,scrollable:imageHeight>mapHeight+.01,markers};
}

/** Keep Chinese punctuation with the preceding clause instead of starting a line. */
export function worldMapDescriptionLines(value:string,capacity:number){
    let remaining=value.replace(/[。！？]$/,'');
    const lines:string[]=[];capacity=Math.max(2,Math.floor(capacity));
    const punctuation=/[，、；：。！？]/;
    while(remaining.length>capacity){
        let end=Math.ceil(remaining.length/Math.ceil(remaining.length/capacity));
        for(let i=capacity-1;i>=Math.floor(capacity/2);i--)
            if(punctuation.test(remaining[i])){end=i+1;break;}
        if(punctuation.test(remaining[end]||''))end=Math.max(1,end-1);
        lines.push(remaining.slice(0,end));remaining=remaining.slice(end);
    }
    if(remaining)lines.push(remaining);
    return lines.join('\n');
}

/** A portrait-first world overview. Selection is informational; travel remains unavailable. */
export class MengzhongWorldMap {
    public root:Node;
    public selected='';
    private hit:Node; private bubble:Node; private viewport:Node; private content:Node;
    private mapImage:Node; private header:Node; private headerImage:Node; private title:Label;
    private back:Node; private backImage:Node;
    private detail:Node; private detailImage:Node; private heading:Label; private description:Label;
    private travel:Node; private travelImage:Node; private travelLabel:Label;
    private currentBadge:Node;
    private bottomClouds:Node; private bottomCloudFill:Node; private mapClouds:Node;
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
        const [frame,atlas,selectedPlate,controls,clouds,ornaments]=await Promise.all([
            load(catalog.texture+'/spriteFrame',SpriteFrame),
            load(catalog.appearance.atlas+'/spriteFrame',SpriteFrame),
            load(catalog.appearance.selectedPlaque+'/spriteFrame',SpriteFrame),
            load(catalog.appearance.portraitControls+'/spriteFrame',SpriteFrame),
            load(catalog.appearance.bottomClouds+'/spriteFrame',SpriteFrame),
            load(catalog.appearance.topOrnaments+'/spriteFrame',SpriteFrame)]);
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
        map.frames['portrait-map']=map.slice(frame,catalog.portrait.map);
        map.frames['portrait-header']=map.slice(ornaments,catalog.portrait.header);
        map.frames.back=map.slice(ornaments,catalog.portrait.back);
        map.frames['bottom-clouds']=map.slice(clouds,[0,0,clouds.originalSize.width,clouds.originalSize.height]);
        map.frames['cloud-fill']=map.slice(clouds,[0,clouds.originalSize.height*.65,clouds.originalSize.width,clouds.originalSize.height*.35]);
        for(const key of ['detail','button'] as (keyof PortraitArt)[]){
            const sf=map.slice(controls,catalog.portrait[key]);
            sf.insetLeft=sf.insetRight=Math.min(sf.originalSize.width*.08,sf.originalSize.height*.35);
            sf.insetTop=sf.insetBottom=Math.min(sf.originalSize.height*.22,24);
            map.frames['portrait-'+key]=sf;
        }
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
    private resizeFrame(node:Node,width:number,height:number){
        const sourceWidth=node.getComponent(Sprite).spriteFrame.originalSize.width;
        const scale=width/sourceWidth;
        this.size(node,sourceWidth,height/scale);node.setScale(scale,scale,1);
    }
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
        this.bottomCloudFill=this.image('WorldMapCloudFill',this.bottomClouds,this.frames['cloud-fill']);
        this.viewport=this.node('WorldMapViewport',this.root);this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=this.node('WorldMapContent',this.viewport);
        this.mapImage=this.image('WorldMapImage',this.content,this.frames['portrait-map']);
        // Continue the same cloud bank across the viewport edge, below all region names.
        this.mapClouds=this.image('WorldMapCloudEdge',this.content,this.frames['bottom-clouds']);
        for(const region of this.catalog.regions){
            if(!region.visible)continue;
            const node=this.node('WorldRegion-'+region.id,this.content);
            const plaque=this.image('WorldRegionPlaque',node,this.frames['plaque-stone-tomb']).getComponent(Sprite);
            const label=this.text('WorldRegionDynamicName',node,region.name,16);
            label.enableWrapText=false;
            this.markers.push({region,node,plaque,label});
        }
        this.currentBadge=this.image('WorldMapCurrentLocation',this.content,this.frames.current);
        this.header=this.node('WorldMapPortraitHeader',this.root);
        this.headerImage=this.image('WorldMapHeaderBackground',this.header,this.frames['portrait-header']);
        this.title=this.text('WorldMapTitle',this.header,'世界地图',26,new Color(84,58,29));
        this.back=this.node('WorldMapPortraitClose',this.header);townTap(this.back,()=>this.close());
        this.backImage=this.image('WorldMapBackArt',this.back,this.frames.back);
        this.detail=this.node('WorldMapDetail',this.root);this.detail.addComponent(BlockInputEvents);
        this.detail.active=false;
        this.detailImage=this.image('WorldMapDetailBackground',this.detail,this.frames['portrait-detail']);
        this.detailImage.getComponent(Sprite).type=Sprite.Type.SLICED;
        this.heading=this.text('WorldMapRegionTitle',this.detail,'',28,new Color(110,39,10));
        this.heading.enableWrapText=false;
        this.description=this.text('WorldMapRegionDescription',this.detail,'',14);
        this.description.enableWrapText=false;
        this.travel=this.node('WorldMapTravel',this.detail);
        this.travelImage=this.image('WorldMapDisabledTravelArt',this.travel,this.frames['portrait-button']);
        this.travelImage.getComponent(Sprite).type=Sprite.Type.SLICED;
        this.travelLabel=this.text('WorldMapDisabledTravelLabel',this.travel,'传送未开放',14,new Color(105,100,93));
        this.travelLabel.enableWrapText=false;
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
        const column=layout.columnWidth,compact=column<300;
        this.size(this.header,column,layout.headerHeight);
        this.header.setPosition(0,layout.cardHeight/2-layout.headerHeight/2);
        const titleWidth=Math.min(260,column*.78,column-68),titleHeight=titleWidth*this.catalog.portrait.header[3]/this.catalog.portrait.header[2];
        const titleX=Math.min(18,column*.07);
        this.size(this.headerImage,titleWidth,titleHeight);this.headerImage.setPosition(titleX,0);
        this.title.fontSize=compact?20:26;this.title.lineHeight=this.title.fontSize*1.2;
        this.title.enableWrapText=false;this.title.node.setPosition(titleX,-titleHeight*.045);
        this.size(this.title.node,titleWidth*.62,titleHeight*.5);
        this.back.setPosition(-column/2+26,0);this.size(this.back,48,48);
        const backArt=this.frames.back.originalSize,backScale=44/Math.max(backArt.width,backArt.height);
        this.size(this.backImage,backArt.width*backScale,backArt.height*backScale);
        this.size(this.viewport,column,layout.mapHeight);this.viewport.setPosition(0,layout.mapY);
        this.size(this.content,layout.imageWidth,layout.imageHeight);
        this.size(this.mapImage,layout.imageWidth,layout.imageHeight);
        const footerHeight=layout.detailHeight+layout.hintHeight;
        this.size(this.bottomClouds,column,footerHeight);
        this.bottomClouds.setPosition(0,-layout.cardHeight/2+footerHeight/2);
        const fill=this.frames['cloud-fill'].originalSize;
        this.size(this.bottomCloudFill,footerHeight*fill.width/fill.height,footerHeight);
        // Keep the entire painted cloud crest at its original aspect ratio.
        const cloudHeight=column*this.frames['bottom-clouds'].originalSize.height/this.frames['bottom-clouds'].originalSize.width;
        this.size(this.mapClouds,column,cloudHeight);
        this.mapClouds.setPosition(0,-layout.imageHeight/2+column*110/390-cloudHeight/2);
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
        this.detail.setPosition(0,-layout.cardHeight/2+layout.detailHeight/2);
        this.resizeFrame(this.detailImage,column,layout.detailHeight);
        this.heading.node.setPosition(-column*(compact?.18:.342),compact?layout.detailHeight*.23:0);
        this.size(this.heading.node,column*(compact?.60:.24),layout.detailHeight*(compact?.38:.75));
        this.heading.fontSize=compact?20:Math.max(24,column*.075);this.heading.lineHeight=this.heading.fontSize*1.22;
        this.description.node.setPosition(-column*(compact?.18:.012),compact?-layout.detailHeight*.19:0);
        this.size(this.description.node,column*(compact?.58:.38),layout.detailHeight*(compact?.44:.72));
        this.description.fontSize=Math.max(12,column*.032);this.description.lineHeight=this.description.fontSize*1.5;
        this.updateDescription();
        const buttonWidth=compact?76:Math.max(88,column*.24),buttonHeight=36;
        this.travel.setPosition(column/2-(compact?8:12)-buttonWidth/2,0);
        this.size(this.travel,Math.max(88,buttonWidth+8),44);
        this.resizeFrame(this.travelImage,buttonWidth,buttonHeight);
        this.size(this.travelLabel.node,buttonWidth-8,buttonHeight-4);
        this.travelLabel.fontSize=compact?12:14;this.travelLabel.lineHeight=this.travelLabel.fontSize*1.25;
        this.size(this.toast,Math.min(column-16,320),54);this.size(this.toastText.node,Math.min(column-32,296),44);
        this.toast.setPosition(0,-layout.cardHeight/2+layout.detailHeight+layout.hintHeight+32);
    }
    private bindGestures(){
        this.root.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
            const p=e.getUILocation();
            if(!this.contains(this.viewport,p)&&!this.contains(this.header,p)&&!this.contains(this.detail,p))this.clearSelection();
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
        this.selected=id;this.detail.active=true;this.heading.string=region.name;this.updateDescription();
        this.refreshPlaques();
    }
    private updateDescription(){
        const value=(this.catalog.regions.find(r=>r.id===this.selected)?.shortDescription
            ||'').replace(/[。！？]$/,'');
        const capacity=Math.max(1,Math.floor(this.description.node.getComponent(UITransform).width/this.description.fontSize));
        this.description.string=worldMapDescriptionLines(value,capacity);
    }
    private refreshPlaques(){
        for(const marker of this.markers){
            const chosen=marker.region.id===this.selected;
            marker.plaque.spriteFrame=this.frames[chosen?'plaque-selected-clean':'plaque-stone-tomb'];
            marker.label.color=chosen?new Color(255,238,178):new Color(66,37,17);
        }
    }
    private clearSelection(){
        this.selected='';this.detail.active=false;this.heading.string='';this.updateDescription();this.refreshPlaques();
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
        this.clearSelection();this.applyTransform();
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
