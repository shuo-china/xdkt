import { DemoGame } from '../DemoGame';
import { tap } from '../UiControls';
import { input, Input, EventKeyboard, KeyCode, EventMouse, EventTouch } from 'cc';
import { Point } from '../core/Battle';
import { FIELD_TAP_SLOP } from './GameTypes';

export function pointerStart(this: DemoGame, p:Point,id:number){

    this.audioReady=true;if(this.paused||this.pauseController?.inputBlocked||!this.battle||this.battle.result!=='playing'||this.pointer)return;
    if(this.chatEditing||Date.now()<this.chatBlurGuardUntil)return;
    if(this.fieldUiContains(p))return;

    const x=p.x-360,y=p.y-640;

    this.stickOrigin.x=x;this.stickOrigin.y=y;
    this.pointer=true;this.pointerId=id;this.pointerMove(p);

}

export function pointerMove(this: DemoGame, p:Point){if(!this.pointer)return;

    const dx=p.x-360-this.stickOrigin.x,dy=p.y-640-this.stickOrigin.y,len=Math.hypot(dx,dy);
    if(this.mapDefinition.mode==='field'&&!this.pointerDragged&&len<FIELD_TAP_SLOP)return;
    this.pointerDragged=true;
    const scale=len>65?65/len:1;

    this.thumb?.setPosition(dx*scale,dy*scale);this.stick={x:dx*scale/65,y:dy*scale/65};

}

export function resetPointer(this: DemoGame){this.pointer=false;this.pointerId=-1;this.pointerDragged=false;this.stick={x:0,y:0};this.thumb?.setPosition(0,0);}

export function onKeyDown(this: DemoGame, e:EventKeyboard){
    // Typing in the chat field or role-naming field never drives the hero or shortcuts.
    if(this.chatEditing||this.roleNameEditing)return;
    if(this.levelRanking?.isOpen){if(e.keyCode===KeyCode.ESCAPE)this.levelRanking.close();return;}
    if(this.worldMap?.isOpen){if(e.keyCode===KeyCode.ESCAPE)this.worldMap.close();return;}
    if(this.npcDialogue?.isOpen){if(e.keyCode===KeyCode.ESCAPE)this.npcDialogue.close();return;}
    if(this.paused||this.pauseController?.inputBlocked)return;
    this.audioReady=true;this.keys.add(e.keyCode);
}

export function onKeyUp(this: DemoGame, e:EventKeyboard){this.keys.delete(e.keyCode);if(e.keyCode===KeyCode.KEY_B)this.backpackKeyHeld=false;}

export function onMouseDown(this: DemoGame, e:EventMouse){if(e.getButton()===0)this.pointerStart(e.getUILocation(),-2);}

export function movePointerIfOwned(this: DemoGame, point:Point,id:number){if(this.pointerId===id)this.pointerMove(point);}

export function releasePointerIfOwned(this: DemoGame, id:number){if(this.pointerId===id)this.resetPointer();}

export function finishPointer(this: DemoGame, point:Point,id:number){
    if(this.pointerId!==id)return;
    const tap=!this.pointerDragged&&Math.hypot(point.x-360-this.stickOrigin.x,point.y-640-this.stickOrigin.y)<FIELD_TAP_SLOP;
    this.resetPointer();
    if(!tap||this.mapDefinition.mode!=='field'||!this.canUseFieldControls()||this.fieldUiContains(point))return;
    const remotePlayer=this.fieldMultiplayer?.remotePlayerAt(point)??null;
    const monster=this.monsterAt(point);
    const monsterOrder=monster?this.actors.get(monster.id)?.root.getSiblingIndex()??-1:-1;
    const remoteOrder=remotePlayer?remotePlayer.root.getSiblingIndex():-1;

    if(remotePlayer&&(!monster||remoteOrder>=monsterOrder)){
        this.lockOrToggleRemotePlayer(remotePlayer);
        return;
    }

    this.battle.releaseRemoteTargetLock();
    if(monster&&monster!==this.battle.lockedTarget)this.battle.lockTarget(monster);
    else this.battle.releaseTargetLock();
    this.updateTargetRing();
    this.updateBossHealth(true);
}

export function onMouseMove(this: DemoGame, e:EventMouse){this.movePointerIfOwned(e.getUILocation(),-2);}

export function onMouseUp(this: DemoGame, e:EventMouse){if(e.getButton()===0)this.finishPointer(e.getUILocation(),-2);}

export function onTouchStart(this: DemoGame, e:EventTouch){this.pointerStart(e.getUILocation(),e.getID()??-1);}

export function onTouchMove(this: DemoGame, e:EventTouch){this.movePointerIfOwned(e.getUILocation(),e.getID()??-1);}

export function onTouchEnd(this: DemoGame, e:EventTouch){this.finishPointer(e.getUILocation(),e.getID()??-1);}

export function onTouchCancel(this: DemoGame, e:EventTouch){this.releasePointerIfOwned(e.getID()??-1);}

export function bindInput(this: DemoGame){
    // UI controls consume Cocos input. Capture the page gesture before it reaches the control.
    this.audioReady=DemoGame.audioActivated||!!navigator.userActivation?.hasBeenActive;
    if(!this.audioReady){
        for(const name of this.audioGestures)document.addEventListener(name,this.unlockAudio,{capture:true,passive:true});
    }

    input.on(Input.EventType.KEY_DOWN,this.onKeyDown,this);input.on(Input.EventType.KEY_UP,this.onKeyUp,this);

    input.on(Input.EventType.MOUSE_DOWN,this.onMouseDown,this);input.on(Input.EventType.MOUSE_MOVE,this.onMouseMove,this);input.on(Input.EventType.MOUSE_UP,this.onMouseUp,this);

    input.on(Input.EventType.TOUCH_START,this.onTouchStart,this);input.on(Input.EventType.TOUCH_MOVE,this.onTouchMove,this);input.on(Input.EventType.TOUCH_END,this.onTouchEnd,this);input.on(Input.EventType.TOUCH_CANCEL,this.onTouchCancel,this);

    this.hiddenHandler=()=>{
        this.autoBattleButton?.cancelPress();
        this.randomScroll?.cancelPress();
        this.flushSpawnClock();this.keys.clear();this.backpackKeyHeld=false;this.resetPointer();this.accumulator=0;
        if(typeof document!=='undefined'&&document.hidden)this.stopAllSounds();
    };
    document.addEventListener('keyup',this.releaseDomKey,true);
    window.addEventListener('pagehide',this.flushSpawnClock);
    window.addEventListener('blur',this.hiddenHandler);document.addEventListener('visibilitychange',this.hiddenHandler);

}
