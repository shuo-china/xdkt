import { EditBox, Node } from 'cc';
import { ROLE_RENAME_COST } from './core/EconomyStore';
import { validateRoleName } from './OnlineConfig';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { createPaperInput, PAPER_INPUT_HEIGHT } from './PaperInput';
import { PopupSkin, popupFooterAction, resizeShade, shade, tap, uiNode } from './PopupSkin';
import { centerResourceAmounts, layoutResourceFooter, resourceEntry, resourceHeading, RESOURCE_FOOTER_HEIGHT, setResourceValue } from './ResourceSummary';

const WIDTH=900, INITIAL_HEIGHT=690, BODY_WIDTH=720, SCALE=.85;
const INPUT_TOP=-8, INPUT_Y=INPUT_TOP-PAPER_INPUT_HEIGHT/2;
const LAST_CONTENT_EDGE=INPUT_Y-PAPER_INPUT_HEIGHT/2+16;

/** The server owns name changes and charges; this panel only submits and renders. */
export class RoleRenamePanel {
    readonly root:Node;
    private readonly backdrop:Node;
    private readonly modal:ModalTemplate;
    private readonly body:Node;
    private readonly input:EditBox;
    private readonly heading:Node;
    private readonly costRow:Node;
    private readonly diamond:ReturnType<typeof resourceEntry>;
    private readonly confirm:Node;
    private readonly action:ReturnType<typeof popupFooterAction>;
    private balance=0;
    private confirmEnabled=false;
    private pending=false;

    constructor(parent:Node,skin:PopupSkin,assets:ModalTemplateAssets,onClose:()=>void,
        private readonly submit:(name:string)=>Promise<string>,
        private readonly notify:(message:string,failed:boolean)=>void){
        this.root=uiNode('RoleRenameLayer',parent);
        this.backdrop=shade('RoleRenameShade',this.root,720,1280);
        tap(this.backdrop,onClose);
        const card=uiNode('RoleRenamePanel',this.root,0,0,WIDTH,INITIAL_HEIGHT);
        this.modal=new ModalTemplate(card,assets,'角色改名',onClose);
        this.modal.resize(WIDTH,INITIAL_HEIGHT);
        this.body=uiNode('RoleRenameContent',this.modal.content);
        this.input=createPaperInput(this.body,'RoleRename',INPUT_Y,'请输入新名字',24);
        this.input.node.on(EditBox.EventType.TEXT_CHANGED,()=>this.refresh(),this);
        this.heading=resourceHeading(this.body,'RoleRenameResources','消耗资源',0).root;
        this.costRow=uiNode('RoleRenameCostRow',this.body);
        this.diamond=resourceEntry(this.costRow,'RoleRenameDiamond',0,skin.frames.purple,skin.frames['currency-diamond']);
        this.confirm=uiNode('RoleRenameConfirm',this.body);
        this.action=popupFooterAction(this.confirm,assets.actions,'确认改名',()=>void this.confirmRename());
        this.root.active=false;
    }
    get active(){return this.root.active;}
    show(w:number,h:number,owned:number){
        if(this.active)return;
        this.balance=owned;
        this.input.string='';
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.layout(w,h);
    }
    hide(){
        if(!this.active)return;
        this.input.blur();this.input.string='';this.root.active=false;
    }
    layout(w:number,h:number){
        if(!this.active)return;
        resizeShade(this.backdrop,w,h);
        this.modal.layout(w,h,SCALE);
        this.modal.fitFooterContent(this.body,BODY_WIDTH,0,LAST_CONTENT_EDGE,RESOURCE_FOOTER_HEIGHT);
        this.modal.layout(w,h,SCALE);
        const bottom=this.modal.fitFooterContent(this.body,BODY_WIDTH,0,LAST_CONTENT_EDGE,RESOURCE_FOOTER_HEIGHT);
        this.modal.layout(w,h,SCALE);
        this.modal.layoutActions([this.confirm],BODY_WIDTH,bottom);
        layoutResourceFooter(this.modal,this.heading,this.costRow,this.action.sprite.node);
        this.refresh();
    }
    updateBalance(owned:number){
        if(owned===this.balance)return;
        this.balance=owned;
        if(this.active)this.refresh();
    }
    private async confirmRename(){
        if(!this.active||this.pending||!this.confirmEnabled)return;
        const validated=validateRoleName(this.input.string);
        if(validated.ok===false){this.notify(validated.message,true);return;}
        this.input.blur();this.pending=true;this.refresh();
        try{
            await this.submit(validated.name);
            if(!this.root.isValid)return;
            this.hide();this.notify('改名成功',false);
        }catch(error){
            if(this.root.isValid&&this.active)this.notify(error instanceof Error?error.message:'改名失败，请稍后重试',true);
        }finally{
            this.pending=false;
            if(this.root.isValid&&this.active)this.refresh();
        }
    }
    private refresh(){
        setResourceValue(this.diamond.label,{kind:'cost',amount:ROLE_RENAME_COST,owned:this.balance});
        centerResourceAmounts([this.diamond],this.modal.contentWidthIn(this.costRow));
        this.confirmEnabled=!this.pending&&this.balance>=ROLE_RENAME_COST&&this.input.string.trim().length>0;
        this.action.setState(this.confirmEnabled?'enabled':'disabled');
    }
    snapshot(){return this.active?{cost:this.diamond.label.string,confirmEnabled:this.confirmEnabled}:null;}
    destroy(){this.hide();this.root.destroy();}
}
