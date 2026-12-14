import { director, Director, game, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import type { Battle, Point } from './core/Battle';
import { FIELD_ACTION_OFFSET } from './RandomScrollControls';
import { fieldActionArt, hitArea, tap, uiNode } from './UiControls';

const RIM_TURN_SECONDS = 1.8;

export class AutoBattleButton {
    readonly root:Node;
    readonly cancelPress:()=>void;
    private icon:Sprite;
    private label:Label;
    private readonly rim:Node;

    constructor(private home:Node,private idle:SpriteFrame,private active:SpriteFrame,rimFrame:SpriteFrame,
        private battle:()=>Battle,private available:()=>boolean,private keepVisible=()=>false,
        private hasMiddleAction=()=>true){
        this.root=hitArea('AutoBattleButton',home.parent,0,0,108,100);
        const art=fieldActionArt(this.root,idle,'自动挂机',140);
        this.icon=art.icon;this.label=art.label;
        const rimSize=this.icon.node.getComponent(UITransform).width*1.29;
        this.rim=uiNode('AutoBattleButtonRim',this.icon.node,0,0,rimSize,rimSize);
        const rimSprite=this.rim.addComponent(Sprite);
        rimSprite.sizeMode=Sprite.SizeMode.CUSTOM;
        rimSprite.trim=false;
        rimSprite.spriteFrame=rimFrame;
        this.rim.active=false;
        this.cancelPress=tap(this.root,()=>{
            if(!this.available())return;
            const battle=this.battle();
            battle.setAutoBattle(!battle.autoBattleEnabled);
            this.sync();
        });
        this.sync();
        director.on(Director.EVENT_BEFORE_DRAW,this.update,this);
    }

    private sync(){
        const available=this.available();
        if(!available)this.cancelPress();
        this.root.active=available||this.keepVisible();
        if(!this.root.active)return;
        const {x,y}=this.home.position;
        const targetY=y+FIELD_ACTION_OFFSET*(this.hasMiddleAction()?2:1);
        if(this.root.position.x!==x||this.root.position.y!==targetY)this.root.setPosition(x,targetY);
        const enabled=this.battle().autoBattleEnabled,frame=enabled?this.active:this.idle;
        if(this.icon.spriteFrame!==frame){
            this.icon.spriteFrame=frame;
            this.label.string=enabled?'挂机中':'自动挂机';
            this.rim.active=enabled;
            this.rim.angle=0;
        }
    }

    private update(){
        this.sync();
        if(this.rim.activeInHierarchy){
            this.rim.angle=(this.rim.angle-360*game.deltaTime/RIM_TURN_SECONDS)%360;
        }
    }

    contains(point:Point){
        if(!this.root.activeInHierarchy)return false;
        const box=this.root.getComponent(UITransform).getBoundingBoxToWorld();
        return point.x>=box.xMin&&point.x<=box.xMax&&point.y>=box.yMin&&point.y<=box.yMax;
    }

    destroy(){
        director.off(Director.EVENT_BEFORE_DRAW,this.update,this);
        this.root.destroy();
    }
}
