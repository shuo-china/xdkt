import { director, Director, Node, UITransform } from 'cc';
import { hitArea, resizeShade, shade, tap } from './PopupSkin';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';

/** Public scene-modal template for services that do not yet have feature content. */
export class TownFunctionPopup {
    readonly root:Node;readonly content:Node;
    private panel:Node;private backdrop:Node;private modal:ModalTemplate;private align:()=>void;
    constructor(parent:Node,private assets:ModalTemplateAssets,onClose:()=>void){
        this.root=hitArea('TownFunctionPopup',parent,0,0,720,1280);
        this.backdrop=shade('TownFunctionShade',this.root,720,1280,140);tap(this.backdrop,onClose);
        this.panel=hitArea('TownFunctionWindow',this.root,0,0,664,620);
        this.modal=new ModalTemplate(this.panel,assets,'',onClose);this.modal.resize(664,620);this.content=this.modal.content;
        this.align=()=>{if(this.root.active){const {width,height}=parent.getComponent(UITransform);
            this.root.getComponent(UITransform).setContentSize(width,height);resizeShade(this.backdrop,width,height,140);this.modal.layout(width,height);}};
        director.on(Director.EVENT_BEFORE_DRAW,this.align);this.root.active=false;
    }
    show(title:string){this.modal.heading.string=title;this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);this.align();}
    hide(){this.root.active=false;}
    destroy(){director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();this.assets.destroy();}
}
