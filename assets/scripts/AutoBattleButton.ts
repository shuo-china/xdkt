import { director, Director, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import type { Battle, Point } from './Battle';
import { fieldActionArt, hitArea, tap } from './UiControls';

export class AutoBattleButton {
    readonly root:Node;
    private icon:Sprite;
    private label:Label;

    constructor(private home:Node,private idle:SpriteFrame,private active:SpriteFrame,
        private battle:()=>Battle,private available:()=>boolean){
        this.root=hitArea('AutoBattleButton',home.parent,0,0,108,100);
        const art=fieldActionArt(this.root,idle,'自动挂机',140);
        this.icon=art.icon;this.label=art.label;
        tap(this.root,()=>{
            if(!this.available())return;
            const battle=this.battle();
            battle.setAutoBattle(!battle.autoBattleEnabled);
            this.sync();
        });
        this.sync();
        director.on(Director.EVENT_BEFORE_DRAW,this.sync,this);
    }

    private sync(){
        this.root.active=this.available();
        if(!this.root.active)return;
        const {x,y}=this.home.position;
        if(this.root.position.x!==x-108||this.root.position.y!==y)this.root.setPosition(x-108,y);
        const enabled=this.battle().autoBattleEnabled,frame=enabled?this.active:this.idle;
        if(this.icon.spriteFrame!==frame){
            this.icon.spriteFrame=frame;
            this.label.string=enabled?'挂机中':'自动挂机';
        }
    }

    contains(point:Point){
        if(!this.root.activeInHierarchy)return false;
        const box=this.root.getComponent(UITransform).getBoundingBoxToWorld();
        return point.x>=box.xMin&&point.x<=box.xMax&&point.y>=box.yMin&&point.y<=box.yMax;
    }

    destroy(){
        director.off(Director.EVENT_BEFORE_DRAW,this.sync,this);
        this.root.destroy();
    }
}
