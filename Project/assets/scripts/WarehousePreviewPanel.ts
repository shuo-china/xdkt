import { Color, Graphics, Node, UITransform } from 'cc';
import { EquipmentCell, ITEM_KINDS } from './EquipmentViews';
import { EQUIPMENT_CATEGORY_TAB_HEIGHT, PopupSkin, popupAction, uiNode} from './PopupSkin';
import { warehouseHeading, warehouseCapacityHeading } from './WarehouseHeading';
import type { EquipmentItem, ItemKind } from './core/ProjectUIState';

const WIDTH=608, HEIGHT=909, CELL=102, STEP=114;
const GRID_HEIGHT=358, GRID_UPPER=51, GRID_LOWER=551;
const NO_ACTION=()=>{};
const TAB_HEIGHT=42;
type Sample=readonly [kind:ItemKind,tier:string,level?:number,dots?:number,locked?:boolean];

// Only fixture art: never read or mutate player inventory or warehouse state.
const STORED:readonly Sample[]=[
    ['weapon','天龙',7,3,true],['outfit','王者',5,2],['ring','战神',3],['necklace','雷霆',0,2],['bracelet','赤月'],
    ['outfit','祖玛'],['weapon','沃玛'],['outfit','天龙',0,1],['ring','雷霆',2,1],['weapon','赤月'],
];
const BAG:readonly Sample[]=[
    ['weapon','沃玛'],['outfit','祖玛',0,1],['weapon','赤月',3],['bracelet','雷霆',0,1],['necklace','雷霆',0,2],
    ['bracelet','沃玛'],['outfit','赤月'],['necklace','祖玛',3,1],['ring','王者',4,1],['ring','战神',4,1],
    ['weapon','天龙',3,0,true],
];

// Only the added ornaments are drawn here. The popup, cells, tabs and action
// keep using the original game components and resource frames.
function warehouseGridBoard(board:Node){
    const g=board.addComponent(Graphics),w=WIDTH/2,h=GRID_HEIGHT;
    const tone=(hex:string)=>new Color().fromHEX(hex);
    const panel=(inset:number,radius:number,hex:string)=>{
        g.fillColor=tone(hex);
        g.roundRect(-w+inset,-h+inset,WIDTH-inset*2,h-inset*2,radius);g.fill();
    };
    const line=(hex:string,width:number)=>{g.strokeColor=tone(hex);g.lineWidth=width;g.stroke();};
    panel(0,14,'#b28a64');
    panel(2,12,'#f2d4ab');
    panel(5,10,'#c79b75');
    panel(7,9,'#e7c6a0');
    panel(10,7,'#ebcaa4');
    // The same fine engraved corners on both boards, away from the cells.
    for(const dx of [-1,1])for(const dy of [-1,1]){
        const X=(u:number)=>dx*(w-u),Y=(v:number)=>dy*(h/2-v)-h/2;
        g.moveTo(X(21),Y(3.5));
        g.quadraticCurveTo(X(16),Y(14),X(4),Y(20));
        g.moveTo(X(4),Y(16));
        g.quadraticCurveTo(X(15),Y(13),X(15),Y(4));
        g.moveTo(X(6.2),Y(11.5));
        g.quadraticCurveTo(X(7),Y(7),X(11),Y(6.2));
        line('#a77d5b',1.45);
    }
}

export class WarehousePreviewPanel {
    readonly root:Node;
    constructor(parent:Node,skin:PopupSkin,catalog:readonly EquipmentItem[]){
        this.root=uiNode('WarehousePreview',parent,0,0,WIDTH,HEIGHT);
        this.root.getComponent(UITransform).setAnchorPoint(.5,1);
        warehouseHeading(this.root, -WIDTH / 2, -19, 'warehouse');
        warehouseCapacityHeading(this.root, -WIDTH / 2, -19, '12 / 60', '仓库Capacity');
        warehouseHeading(this.root, -WIDTH / 2, -461, 'backpack');
        const sort=uiNode('WarehouseSort',this.root,250,-19,92,40);
        const sortButton=popupAction(sort,skin.actions,'整理',NO_ACTION,{role:'secondary',size:'compact',faceWidth:92,faceHeight:40});
        // Match the equipment detail's enabled Unlock action, without the padlock pictogram.
        sortButton.label.fontSize=21;
        sortButton.label.lineHeight=28;
        sortButton.label.enableOutline=true;

        const drawGrid=(name:string,top:number,samples:readonly Sample[])=>{
            const board=uiNode(name,this.root,0,-top,WIDTH,GRID_HEIGHT);
            board.getComponent(UITransform).setAnchorPoint(.5,1);
            warehouseGridBoard(board);
            for(let i=0;i<15;i++){
                const cell=new EquipmentCell(board,skin,name+'Slot'+(i+1),CELL,NO_ACTION,true,null);
                const y=GRID_HEIGHT/2+(Math.floor(i/5)-1)*111;
                cell.root.setPosition((i%5-2)*STEP,-y);
                const sample=samples[i];
                if(!sample){cell.bind(null);continue;}
                const [kind,tier,level=0,dots=0,locked=false]=sample;
                const base=catalog.find(x=>x.kind===kind&&x.tier===tier)??catalog.find(x=>x.kind===kind);
                cell.bind(base?{...base,tier,locked,detail:{additional:Array.from({length:dots},()=>({}))}}:null,false,false,undefined,false,level);
            }
        };
        drawGrid('WarehouseSlots',GRID_UPPER,STORED);
        const kinds=['all',...ITEM_KINDS];
        const tabStep=(WIDTH+10)/kinds.length;
        kinds.forEach((kind,i)=>{
            const tab=skin.categoryTab('WarehouseCategory-'+kind,this.root,kind,(i-2.5)*tabStep,-513,tabStep-10,TAB_HEIGHT,32,NO_ACTION);
            skin.selectTab(tab,i===0);
            if(i===0){
                // Same typography relative to the tab face, not the same full-size font.
                const ratio=TAB_HEIGHT/EQUIPMENT_CATEGORY_TAB_HEIGHT;
                tab.getChildByName('CategoryLabel').setScale(ratio,ratio,1);
            }
        });
        drawGrid('WarehouseBackpackSlots',GRID_LOWER,BAG);
        this.root.active=false;
    }
    preferredHeight(bodyWidth:number){return (HEIGHT + 1)*bodyWidth/WIDTH;}
    layout(bodyWidth:number,bodyHeight:number){
        const scale=Math.min(bodyWidth/WIDTH,Math.max(1, bodyHeight) / (HEIGHT + 1));
        this.root.setScale(scale,scale,1);
        this.root.setPosition(0, -scale);
    }
}

