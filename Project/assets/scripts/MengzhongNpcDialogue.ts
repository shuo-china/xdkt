import { Node, UIOpacity, UITransform, JsonAsset, resources, SpriteFrame, tween, Vec3 } from 'cc';
import { loadTownFrames, townNpcBubble, townTap, townContains } from './TownInteractionUi';
import { TownFunctionPopup } from './TownFunctionPopup';
import { ModalTemplateAssets } from './ModalTemplate';
import { BossHomePanel, type BossHomeHost } from './BossHomePanel';
import { loadUI } from './PopupSkin';

interface Npc { id:string;assetId:string;name:string;functionId:string;functionTitle:string;icon:string;shopCategory?:string;bubbleHeadX?:number;showBubble?:boolean; }
interface Host { canOpen:()=>boolean;changed:(open:boolean,hideHud?:boolean)=>void;openFunction:(id:string,category?:string)=>boolean;bossHome:BossHomeHost; }
interface Target { npc:Npc;avatar:Node;bubble:Node; }

/** Demo entry artwork with Project feature routing; unconfigured services retain the public shell. */
export class MengzhongNpcDialogue {
    public root:Node;
    public selected:Npc|null=null;
    private targets:Target[]=[];
    private gate?:{ body:UITransform; opacity:UIOpacity };
    private popup:TownFunctionPopup;
    private bossHome?:BossHomePanel;
    private hiddenHud=new Map<Node,boolean>();
    private constructor(private host:Host){}
    static async create(parent:Node,objects:Node,host:Host,isAvatarVisible:(assetId:string)=>boolean=()=>true){
        const catalog=await new Promise<JsonAsset>((resolve,reject)=>resources.load('data/mengzhong-npcs',JsonAsset,(err,a)=>err?reject(err):resolve(a)));
        const data=catalog.json as {mapId:string;npcs:Npc[]};
        const required=['strengthen','bloodstone','membership','bestiary','weapon-luck'];
        const supported=[...required,'shop','recycle','warehouse','boss-home'];
        if(data.mapId!=='mengzhong'||new Set(data.npcs.map(n=>n.assetId)).size!==data.npcs.length||
            new Set(data.npcs.map(n=>n.id)).size!==data.npcs.length||required.some(id=>data.npcs.filter(n=>n.functionId===id).length!==1)||
            data.npcs.some(n=>!supported.includes(n.functionId)))
            throw new Error('Expected distinct town entries and all existing services');
        const visible=data.npcs.filter(n=>n.showBubble!==false&&isAvatarVisible(n.assetId));
        const [frames,assets,banner]=await Promise.all([
            visible.length?loadTownFrames():null,ModalTemplateAssets.load(),
            visible.some(n=>n.functionId==='boss-home')?loadUI('art/boss-home-entry/spriteFrame',SpriteFrame):null,
        ]);
        const panel=new MengzhongNpcDialogue(host);
        panel.popup=new TownFunctionPopup(parent,assets,()=>panel.close());
        panel.root=panel.popup.root;
        if(banner)panel.bossHome=new BossHomePanel(panel.popup.content,banner,host.bossHome);
        for(const npc of visible){
            const avatar=objects.children.find(n=>(n as any).sharedMapAssetId===npc.assetId);
            if(!avatar||!npc.icon||!frames?.[npc.icon])throw new Error('Missing town NPC or icon: '+npc.id);
            const ui=avatar.getComponent(UITransform);
            const bubble=townNpcBubble(frames,avatar,npc.id,npc.icon);
            // Authored center of the head in the unflipped sprite; the parent applies any mirror.
            const headX=npc.bubbleHeadX??.5;
            bubble.setPosition(ui.width*(headX-ui.anchorX),bubble.position.y);
            if(npc.functionId==='boss-home'){
                panel.gate={body:ui,opacity:avatar.addComponent(UIOpacity)};
                const rest=bubble.position.clone();
                bubble.setPosition(rest.x,rest.y-18);
                bubble.setScale(.65,.65,1);
                tween(bubble).to(.24,{position:rest,scale:new Vec3(1,1,1)},{easing:'backOut'}).start();
            }
            if(avatar.scale.x<0)bubble.setScale(-1,1,1);
            townTap(bubble,()=>panel.open(npc.id));
            panel.targets.push({npc,avatar,bubble});
        }
        return panel;
    }
    /** Fade across the roof edge only while the local hero is north of the threshold. */
    updateGateVisibility(heroX:number,heroY:number){
        if(!this.gate)return;
        const {body,opacity}=this.gate;
        const p=body.node.position;
        const dy=heroY-p.y;
        const overlap=Math.min(body.width*.51-Math.abs(heroX-p.x),dy,body.height+8-dy);
        const alpha=Math.round(255-165*Math.max(0,Math.min(1,overlap/24)));
        if(opacity.opacity!==alpha)opacity.opacity=alpha;
    }
    get isOpen(){return !!this.selected;}
    refreshTravelCost(){this.bossHome?.refresh();}
    ownsPoint(p:{x:number;y:number}){return this.isOpen||this.targets.some(t=>townContains(t.bubble,p));}
    public open(id:string){
        const target=this.targets.find(t=>t.npc.id===id);
        if(!target||this.isOpen||!this.host.canOpen())return false;
        const body=target.npc.functionId==='boss-home'?this.bossHome:undefined;
        if(!body&&this.host.openFunction(target.npc.functionId,target.npc.shopCategory))return true;
        this.selected=target.npc;if(target.bubble)target.bubble.active=false;
        for(const name of ['Controls','LiehuoButton','LiehuoKey','kaitianButton','kaitianKey','zhuriButton','zhuriKey']){
            const node=this.root.parent.getChildByName(name);if(node){this.hiddenHud.set(node,node.active);node.active=false;}
        }
        this.host.changed(true,!body);
        this.popup.show(target.npc.functionTitle,body);
        return true;
    }
    public close(){
        if(!this.isOpen)return;this.popup?.hide();this.selected=null;
        for(const t of this.targets)if(t.bubble)t.bubble.active=true;
        for(const [node,active]of this.hiddenHud)if(node.isValid)node.active=active;this.hiddenHud.clear();
        this.host.changed(false);
    }
    public destroy(){
        this.close();for(const t of this.targets)t.bubble.destroy();
        this.gate=undefined;this.targets=[];this.popup.destroy();
    }
}
