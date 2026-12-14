import { BOSS_HOME_FARE as FARE } from './core/BossHome';
import { Color, Graphics, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { createGameAbortController, type GameAbortSignal } from './MiniGameHost';
import type { ModalTemplate } from './ModalTemplate';
import { PopupSkin, popupFooterAction, uiNode, uiText } from './PopupSkin';
import { centerResourceAmounts, layoutResourceFooter, resourceEntry, resourceHeading, setResourceValue } from './ResourceSummary';
import type { TopMessageToast } from './TopMessageToast';
import type { TownFunctionBody } from './TownFunctionPopup';

type Mode='solo'|'multi';
export interface BossHomeHost {
    skin:PopupSkin;
    messages:TopMessageToast;
    balance:()=>number|null;
    travel:(mode:Mode,cost:typeof FARE,signal:GameAbortSignal)=>Promise<void>;
}

// Coordinates are relative to the top centre of the approved 772 x 1204 panel.
// The illustration and its shared benefit lettering are a single source frame.
const COLUMN=350, BUTTON_WIDTH=304, MODES_TOP=-922, MODES_HEIGHT=226;

export class BossHomePanel implements TownFunctionBody {
    readonly width=772;
    readonly height=1204;
    private readonly root:Node;
    private readonly heading:Node;
    private readonly costRow:Node;
    private readonly diamond:ReturnType<typeof resourceEntry>;
    private readonly lines:Graphics;
    private readonly choices:ReturnType<BossHomePanel['choice']>[];
    private request:ReturnType<typeof createGameAbortController>|null=null;
    private lastPixels=0;
    private lastUnit=0;

    constructor(parent:Node,art:SpriteFrame,private readonly host:BossHomeHost){
        this.root=uiNode('BossHomeContent',parent);
        this.root.active=false;
        // Only the blank paper at the foot of the illustration extends under the controls.
        const banner=uiNode('BossHomeAffixBonus',this.root,0,-646).addComponent(Sprite);
        banner.sizeMode=Sprite.SizeMode.CUSTOM;banner.trim=false;banner.spriteFrame=art;
        banner.type=Sprite.Type.SLICED;
        banner.node.getComponent(UITransform).setContentSize(714,1012);
        this.heading=resourceHeading(this.root,'BossHomeResources','消耗资源',0).root;
        this.costRow=uiNode('BossHomeCostRow',this.root);
        const {frames}=host.skin;
        this.diamond=resourceEntry(this.costRow,'BossHomeDiamond',0,frames.purple,frames['currency-diamond']);
        const modes=uiNode('BossHomeEntryFrame',this.root,0,MODES_TOP,COLUMN*2,MODES_HEIGHT);
        modes.getComponent(UITransform).setAnchorPoint(.5,1);
        this.lines=modes.addComponent(Graphics);
        this.choices=[this.choice('solo'),this.choice('multi')];
    }

    private choice(mode:Mode){
        const multi=mode==='multi',key=multi?'BossHomeMulti':'BossHomeSolo';
        const column=uiNode(key,this.lines.node,(multi?1:-1)*COLUMN/2,0);
        const rate=uiText(key+'Rate',column,multi?'装备爆率 +50%':'常规装备爆率',
            0,-56,42,COLUMN-20,multi?new Color(208,57,12):new Color(81,41,18),true);
        rate.enableWrapText=false;
        const button=uiNode(key+'Button',column);
        const action=popupFooterAction(button,this.host.skin.actions,multi?'多人地图':'单人地图',()=>void this.enter(mode),
            {role:multi?'secondary':'primary',labelName:key+'Caption'});
        return {button,action};
    }

    layout(modal:ModalTemplate){
        const {unit,pixels}=modal.footerMetricsIn(this.root);
        this.root.setPosition(0,modal.padding.top);
        if(this.lastPixels===pixels&&this.lastUnit===unit)return;
        this.lastPixels=pixels;this.lastUnit=unit;
        // Both modes share one price above the two columns.
        layoutResourceFooter(modal,this.heading,this.costRow,this.lines.node);
        this.centerCost();
        const g=this.lines;
        g.clear();
        // Align the horizontal rule with the outer edges of the two buttons.
        const halfSpan=(COLUMN+BUTTON_WIDTH)/2;
        g.strokeColor=new Color(206,143,75,180);g.lineWidth=1/pixels;
        g.moveTo(-halfSpan,-8);g.lineTo(halfSpan,-8);
        g.moveTo(0,-22);g.lineTo(0,22-MODES_HEIGHT);g.stroke();
        for(const {button} of this.choices){
            modal.layoutActions([button],BUTTON_WIDTH,26-MODES_HEIGHT);
        }
    }

    private centerCost(){
        centerResourceAmounts([this.diamond],COLUMN*2/this.costRow.scale.x);
    }
    show(){this.root.active=true;this.refresh();}
    refresh(){
        if(!this.root.active)return;
        const owned=this.host.balance();
        setResourceValue(this.diamond.label,{kind:'cost',amount:FARE.yuanbao,owned});
        this.centerCost();
        for(const {action} of this.choices){
            action.setState(this.request?'disabled':owned===null||owned<FARE.yuanbao?'explain':'enabled');
        }
    }
    private async enter(mode:Mode){
        if(this.request||!this.root.active)return;
        if((this.host.balance()??0)<FARE.yuanbao){
            this.host.messages.show(this,'钻石不足',{icon:'warning'});return;
        }
        const request=this.request=createGameAbortController();
        this.host.messages.dismiss(this);this.refresh();
        try{
            await this.host.travel(mode,FARE,request.signal);
        }catch(error){
            if(request.signal.aborted)return;
            const reason=error instanceof Error?error.message:'';
            this.host.messages.show(this,/暂未开放|钻石不足|联机/.test(reason)?reason:'进入BOSS之家失败，请重试',{icon:'warning'});
        }finally{
            if(this.request===request){this.request=null;this.refresh();}
        }
    }
    hide(){
        this.request?.abort();this.request=null;
        this.host.messages.dismiss(this);this.root.active=false;
    }
}
