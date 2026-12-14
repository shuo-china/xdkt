import { director, Director, Node, UITransform } from 'cc';
import { hitArea, resizeShade, shade, tap } from './PopupSkin';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';

export interface TownFunctionBody {
    readonly width:number;
    readonly height:number;
    show():void;
    layout(modal:ModalTemplate):void;
    hide():void;
}

/** One modal, close button and backdrop for town services. */
export class TownFunctionPopup {
    readonly root:Node;readonly content:Node;
    private panel:Node;private backdrop:Node;private modal:ModalTemplate;private align:()=>void;
    private body?:TownFunctionBody;
    constructor(parent:Node,private assets:ModalTemplateAssets,onClose:()=>void){
        this.root=hitArea('TownFunctionPopup',parent,0,0,720,1280);
        this.backdrop=shade('TownFunctionShade',this.root,720,1280);tap(this.backdrop,onClose);
        this.panel=hitArea('TownFunctionWindow',this.root,0,0,664,620);
        this.modal=new ModalTemplate(this.panel,assets,'',onClose);this.modal.resize(664,620);this.content=this.modal.content;
        this.align=()=>{if(this.root.active){const {width,height}=parent.getComponent(UITransform);
            const bounds=this.root.getComponent(UITransform);
            if(bounds.width!==width||bounds.height!==height){
                bounds.setContentSize(width,height);resizeShade(this.backdrop,width,height);
            }
            this.modal.layout(width,height);
            this.body?.layout(this.modal);
        }};
        director.on(Director.EVENT_BEFORE_DRAW,this.align);this.root.active=false;
    }
    show(title:string,body?:TownFunctionBody){
        this.body=body;
        const width=body?.width??664,height=body?.height??620;
        this.panel.getComponent(UITransform).setContentSize(width,height);
        this.modal.resize(width,height);
        this.modal.heading.string=title;this.root.active=true;
        this.root.setSiblingIndex(this.root.parent.children.length-1);
        body?.show();this.align();
    }
    hide(){this.body?.hide();this.body=undefined;this.root.active=false;}
    destroy(){director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();this.assets.destroy();}
}
