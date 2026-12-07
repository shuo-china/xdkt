import { Node, UITransform, JsonAsset, resources } from 'cc';
import { loadTownFrames, townNode, townNpcBubble, townTap, townContains } from './TownInteractionUi';
import { TownFunctionPopup } from './TownFunctionPopup';
import { ModalTemplateAssets } from './ModalTemplate';

interface Npc { id:string;assetId:string;additionalHitAssetIds?:string[];name:string;functionId:string;functionTitle:string;icon:string;shopCategory?:string;bubbleHeadX?:number;showBubble?:boolean; }
interface Host { canOpen:()=>boolean;changed:(open:boolean)=>void;openFunction:(id:string,category?:string)=>boolean; }
interface Target { npc:Npc;avatar:Node|null;hit:Node|null;bubble:Node|null;additionalHits:Node[]; }

/** Demo entry artwork with Project feature routing; unconfigured services retain the public shell. */
export class MengzhongNpcDialogue {
    public root:Node;
    public selected:Npc|null=null;
    private targets:Target[]=[];
    private popup:TownFunctionPopup;
    private hiddenHud=new Map<Node,boolean>();
    private constructor(private host:Host){}
    static async create(parent:Node,objects:Node,host:Host,isAvatarVisible:(assetId:string)=>boolean=()=>true){
        const catalog=await new Promise<JsonAsset>((resolve,reject)=>resources.load('data/mengzhong-npcs',JsonAsset,(err,a)=>err?reject(err):resolve(a)));
        const data=catalog.json as {mapId:string;npcs:Npc[]};
        const required=['strengthen','bloodstone','membership','bestiary','weapon-luck'];
        const supported=[...required,'shop','recycle'];
        if(data.mapId!=='mengzhong'||new Set(data.npcs.map(n=>n.assetId)).size!==data.npcs.length||
            new Set(data.npcs.map(n=>n.id)).size!==data.npcs.length||required.some(id=>data.npcs.filter(n=>n.functionId===id).length!==1)||
            data.npcs.some(n=>!supported.includes(n.functionId)))
            throw new Error('Expected distinct town entries and all existing services');
        const frames=data.npcs.some(npc=>isAvatarVisible(npc.assetId))?await loadTownFrames():null;
        const panel=new MengzhongNpcDialogue(host);
        panel.popup=new TownFunctionPopup(parent,await ModalTemplateAssets.load(),()=>panel.close());
        panel.root=panel.popup.root;
        for(const npc of data.npcs){
            const visible=isAvatarVisible(npc.assetId);
            const avatar=visible?objects.children.find(n=>(n as any).sharedMapAssetId===npc.assetId):null;
            let hit:Node|null=null,bubble:Node|null=null;
            if(visible){
                if(!avatar||!npc.icon||!frames?.[npc.icon])throw new Error('Missing town NPC or icon: '+npc.id);
                const ui=avatar.getComponent(UITransform);
                hit=townNode('NpcTap-'+npc.id,avatar,0,ui.height*(.5-ui.anchorY),112,136);
                townTap(hit,()=>panel.open(npc.id));
                if(npc.showBubble!==false){
                    bubble=townNpcBubble(frames,avatar,npc.id,npc.icon,ui.height*(1-ui.anchorY)+51);
                    // Authored center of the head in the unflipped sprite; the parent applies any mirror.
                    const headX=npc.bubbleHeadX??.5;
                    bubble.setPosition(ui.width*(headX-ui.anchorX),bubble.position.y);
                    if(avatar.scale.x<0)bubble.setScale(-1,1,1);
                    townTap(bubble,()=>panel.open(npc.id));
                }
            }
            const additionalHits:Node[]=[];
            for(const assetId of new Set(npc.additionalHitAssetIds||[])){
                if(assetId===npc.assetId)continue;
                const extra=objects.children.find(n=>(n as any).sharedMapAssetId===assetId);
                if(!extra)throw new Error('Missing additional town entry: '+assetId);
                const extraUi=extra.getComponent(UITransform);
                const extraHit=townNode('NpcAdditionalTap-'+npc.id+'-'+assetId,extra,0,60-extraUi.height*extraUi.anchorY,
                    Math.max(112,Math.min(220,extraUi.width*.55)),136);
                townTap(extraHit,()=>panel.open(npc.id));additionalHits.push(extraHit);
            }
            if(hit||additionalHits.length)panel.targets.push({npc,avatar,hit,bubble,additionalHits});
        }
        return panel;
    }
    get isOpen(){return !!this.selected;}
    ownsPoint(p:{x:number;y:number}){return this.isOpen||this.targets.some(t=>(t.hit&&townContains(t.hit,p))||(t.bubble&&townContains(t.bubble,p))||t.additionalHits.some(n=>townContains(n,p)));}
    public open(id:string){
        const target=this.targets.find(t=>t.npc.id===id);
        if(!target||this.isOpen||!this.host.canOpen())return false;
        if(this.host.openFunction(target.npc.functionId,target.npc.shopCategory))return true;
        this.selected=target.npc;if(target.bubble)target.bubble.active=false;
        for(const name of ['Controls','LiehuoButton','LiehuoKey','kaitianButton','kaitianKey','zhuriButton','zhuriKey']){
            const node=this.root.parent.getChildByName(name);if(node){this.hiddenHud.set(node,node.active);node.active=false;}
        }
        this.host.changed(true);
        this.popup.show(target.npc.functionTitle);
        return true;
    }
    public close(){
        if(!this.isOpen)return;this.popup?.hide();this.selected=null;
        for(const t of this.targets)if(t.bubble)t.bubble.active=true;
        for(const [node,active]of this.hiddenHud)if(node.isValid)node.active=active;this.hiddenHud.clear();
        this.host.changed(false);
    }
    public destroy(){
        this.close();for(const t of this.targets){t.hit?.destroy();t.bubble?.destroy();for(const hit of t.additionalHits)hit.destroy();}
        this.targets=[];this.popup.destroy();
    }
}
