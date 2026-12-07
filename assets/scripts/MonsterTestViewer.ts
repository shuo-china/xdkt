import { MonsterLease } from './MonsterAssetLeases';
import { Canvas, Color, director, Director, game as engineGame, Graphics, Node, sp, UIOpacity, UITransform } from 'cc';
import { sceneEffectDensity } from './DisplaySettings';
import { MonsterOption } from './MonsterRoster';
import { monsterActionsFor } from './MonsterConfig';
import { PauseController } from './ProjectUIState';

const ACTION_NAMES:Record<string,string>={idle:'待机',move:'移动',attack:'攻击',die:'死亡'};

/** A separate render-only actor. Never replaces the map, battle, roster or save. */
export class MonsterTestViewer {
    readonly root:HTMLDivElement;
    private stage:Node;
    private actor:Node;
    private body:Node;
    private skeleton:sp.Skeleton;
    private shadow:Node;
    private select:HTMLSelectElement;
    private action:HTMLSelectElement;
    private title:HTMLElement;
    private note:HTMLElement;
    private motion:HTMLButtonElement;
    private zoomLabel:HTMLElement;
    private header:HTMLElement;
    private footer:HTMLElement;
    private monsters:MonsterOption[];
    private index=0;
    private chooseRequest=0;
    private desiredIndex=0;
    private lease:MonsterLease|null=null;
    private pending:MonsterLease|null=null;
    private disposed=false;
    private facing=1;
    private zoom=1;
    private fit=true;
    private playing=true;
    private previousFocus:HTMLElement|null=null;
    private flashUntil=0;
    private lastLayout='';
    private escape:(e:KeyboardEvent)=>void;
    private draw:()=>void;
    get isOpen(){return !this.root.hidden;}

    constructor(private game:any,private pause:PauseController,private beforeOpen:()=>void,private afterClose:()=>void){
        this.monsters=(game.monsterPreviewOptions||game.monsters).filter((m:MonsterOption)=>m.id!=='mixed'&&m.skeleton&&!['scarecrow','centipede','huangquanLeader'].includes(m.id));
        this.stage=game.makeNode('MonsterTestStage',game.canvas);
        const background=game.makeNode('Background',this.stage,0,0,720,1280);
        const graphics=background.addComponent(Graphics);graphics.fillColor=new Color(24,39,34);graphics.rect(-10000,-10000,20000,20000);graphics.fill();
        this.actor=game.makeNode('PreviewActor',this.stage);
        this.shadow=game.sprite('Shadow',this.actor,'shadow',0,0,80,18).node;
        this.shadow.addComponent(UIOpacity).opacity=155;
        this.body=game.makeNode('Spine',this.actor);this.skeleton=this.body.addComponent(sp.Skeleton);
        this.skeleton.premultipliedAlpha=false;
        this.stage.active=false;
        this.root=document.createElement('div');this.root.id='project-monster-test';this.root.hidden=true;
        this.root.setAttribute('role','dialog');this.root.setAttribute('aria-modal','true');this.root.setAttribute('aria-label','怪物测试');
        this.root.style.cssText='position:fixed;inset:0;z-index:200;color:#f7ebce;font:14px/1.4 sans-serif;isolation:isolate';
        const style=document.createElement('style');style.textContent=`
            #project-monster-test [data-controls]{box-sizing:border-box;width:min(500px,calc(100% - 16px));margin:auto;background:#182b24f5;border:1px solid #82936c;border-radius:12px;padding:10px;box-shadow:0 4px 18px #0005}
            #project-monster-test button,#project-monster-test select{box-sizing:border-box;min-height:38px;min-width:0;border:1px solid #718364;border-radius:6px;background:#2c4537;color:#fff2d5;font:14px sans-serif;padding:6px;white-space:nowrap}
            #project-monster-test button{display:inline-flex;align-items:center;justify-content:center;text-align:center}
            #project-monster-test button:focus-visible,#project-monster-test select:focus-visible{outline:2px solid #f6d88d;outline-offset:2px}
            #project-monster-test .monster-row{display:flex;gap:6px;align-items:center;margin-top:8px}
            #project-monster-test .monster-row>*{flex:1}
            #project-monster-test .monster-note{margin:7px 0 0;color:#c7d3be;font-size:12px}
            @media(max-height:450px){#project-monster-test [data-controls]{padding:6px}#project-monster-test .monster-row{margin-top:4px}#project-monster-test .monster-note{display:none}#project-monster-test button,#project-monster-test select{min-height:30px;padding:4px}}
        `;this.root.append(style);
        this.header=document.createElement('div');this.header.dataset.controls='';this.header.style.cssText='position:absolute;top:max(8px,env(safe-area-inset-top));left:0;right:0';this.root.append(this.header);
        const heading=this.row(this.header);heading.style.marginTop='0';
        this.title=document.createElement('strong');heading.append(this.title);
        this.button(heading,'关闭',()=>this.close()).style.flex='0 0 auto';
        const chooser=this.row(this.header);
        this.button(chooser,'上一只',()=>this.choose(this.desiredIndex-1)).style.flex='0 0 64px';
        this.select=document.createElement('select');this.select.setAttribute('aria-label','选择怪物');
        this.monsters.forEach((m,i)=>this.select.add(new Option(`${i+1}. ${m.name}`,m.id)));chooser.append(this.select);
        this.select.onchange=()=>this.choose(this.monsters.findIndex(m=>m.id===this.select.value));
        this.button(chooser,'下一只',()=>this.choose(this.desiredIndex+1)).style.flex='0 0 64px';
        this.footer=document.createElement('div');this.footer.dataset.controls='';this.footer.style.cssText='position:absolute;bottom:max(8px,env(safe-area-inset-bottom));left:0;right:0';this.root.append(this.footer);
        const actions=this.row(this.footer);actions.style.marginTop='0';
        this.action=document.createElement('select');this.action.setAttribute('aria-label','选择动作');actions.append(this.action);this.action.onchange=()=>this.play();
        this.motion=this.button(actions,'暂停',()=>{this.playing=!this.playing;this.skeleton.paused=!this.playing;this.motion.textContent=this.playing?'暂停':'播放';});
        this.button(actions,'重播',()=>this.play());
        const facing=this.row(this.footer);
        this.button(facing,'面向左',()=>{this.facing=-1;this.lastLayout='';});
        this.button(facing,'面向右',()=>{this.facing=1;this.lastLayout='';});
        this.button(facing,'受击闪色',()=>{this.flashUntil=performance.now()+250;});
        const scale=this.row(this.footer);
        this.button(scale,'缩小',()=>this.setZoom(this.zoom/1.25)).style.flex='0 0 42px';
        this.zoomLabel=document.createElement('span');this.zoomLabel.style.cssText='text-align:center;flex:0 0 38px';scale.append(this.zoomLabel);
        this.button(scale,'放大',()=>this.setZoom(this.zoom*1.25)).style.flex='0 0 42px';
        this.button(scale,'适应窗口',()=>{this.fit=true;this.lastLayout='';}).style.cssText='flex:1;white-space:nowrap;padding:5px';
        this.button(scale,'原尺寸',()=>this.setZoom(1)).style.cssText='flex:1;white-space:nowrap;padding:5px';
        this.note=document.createElement('p');this.note.className='monster-note';this.footer.append(this.note);
        for(const event of ['pointerdown','pointermove','pointerup','touchstart','touchmove','touchend','wheel','keydown','keyup','change'])this.root.addEventListener(event,e=>{
            this.resumeRendering();e.stopPropagation();
        });
        document.body.append(this.root);
        this.escape=e=>{if(!this.isOpen)return;
            if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();this.close();}
            if(e.key==='Tab'){
                const controls=Array.from(this.root.querySelectorAll<HTMLElement>('button,select'));
                const first=controls[0],last=controls[controls.length-1];
                if(e.shiftKey&&(document.activeElement===first||!this.root.contains(document.activeElement))){e.preventDefault();last.focus();}
                else if(!e.shiftKey&&(document.activeElement===last||!this.root.contains(document.activeElement))){e.preventDefault();first.focus();}
            }
        };
        document.addEventListener('keydown',this.escape,true);
        this.draw=()=>{if(!this.isOpen)return;this.layout();this.skeleton.color=performance.now()<this.flashUntil?new Color(255,170,140):Color.WHITE;};
        director.on(Director.EVENT_BEFORE_DRAW,this.draw);
    }
    open(monsterId?:string){
        if(this.disposed||this.isOpen||!this.monsters.length)return;
        const index=monsterId?this.monsters.findIndex(monster=>monster.id===monsterId):this.index;
        if(index<0)return;
        this.previousFocus=document.activeElement as HTMLElement;
        this.pause.setModal('monster-test',true);this.beforeOpen();
        this.stage.setSiblingIndex(this.game.canvas.children.length-1);this.stage.active=true;this.root.hidden=false;
        this.resumeRendering();
        this.choose(index);this.select.focus();
    }
    private resumeRendering(){
        // DOM controls still respond when the engine's background pause stops drawing.
        if(this.isOpen&&!document.hidden&&engineGame.isPaused())engineGame.resume();
    }
    close(){
        if(!this.isOpen)return;
        this.chooseRequest++;this.root.hidden=true;this.stage.active=false;this.skeleton.paused=true;
        this.pending?.release();this.pending=null;
        this.skeleton.clearTracks();this.skeleton.skeletonData=null;this.lease?.release();this.lease=null;
        this.pause.setModal('monster-test',false);this.afterClose();this.previousFocus?.focus();
    }
    private async choose(index:number){
        if(this.disposed||!this.isOpen)return;
        const request=++this.chooseRequest,next=(index+this.monsters.length)%this.monsters.length;
        this.desiredIndex=next;this.select.value=this.monsters[next].id;
        this.pending?.release();const lease=this.game.acquireMonsterPreview(this.monsters[next]) as MonsterLease;this.pending=lease;
        let asset:sp.SkeletonData;
        try{asset=await lease.ready;
            if(request!==this.chooseRequest||!this.isOpen||this.disposed){lease.release();return;}
            const data=asset.getRuntimeData();
            if(!data||monsterActionsFor(this.monsters[next].id).some(name=>!data.findAnimation(name)))throw new Error('Invalid monster animations');
        }catch(error){lease.release();if(request===this.chooseRequest&&!this.disposed){this.pending=null;this.desiredIndex=this.index;this.select.value=this.monsters[this.index].id;this.note.textContent='加载失败，保留当前怪物，请重试';}return;}
        const previousLease=this.lease;this.lease=lease;this.pending=null;
        this.index=next;
        const monster=this.monsters[this.index];this.select.value=monster.id;
        this.title.textContent=`怪物测试 · ${this.index+1} / ${this.monsters.length}`;
        this.root.dataset.monster=monster.id;
        this.skeleton.clearTracks();this.skeleton.skeletonData=asset;this.skeleton.premultipliedAlpha=false;previousLease?.release();
        const previous=this.action.value;
        this.action.replaceChildren();
        const data=this.skeleton.skeletonData.getRuntimeData();
        const actions=monsterActionsFor(monster.id);
        const animations=actions.map(name=>data.findAnimation(name));
        if(data.animations.length!==actions.length||animations.some(a=>!a))throw new Error('Invalid monster action set: '+monster.id);
        for(const animation of animations)this.action.add(new Option(ACTION_NAMES[animation.name]||animation.name,animation.name));
        this.action.value=animations.some(a=>a.name===previous)?previous:'idle';
        if(!this.action.value&&animations.length)this.action.selectedIndex=0;
        // Keep the selected action, playback, facing and sizing mode across monster changes.
        this.flashUntil=0;this.lastLayout='';this.play();this.layout();
    }
    private play(){
        if(!this.skeleton.skeletonData)return;
        this.skeleton.clearTracks();this.skeleton.setToSetupPose();this.skeleton.color=Color.WHITE;
        this.skeleton.setAnimation(0,this.action.value,true);this.skeleton.paused=!this.playing;
        this.root.dataset.action=this.action.value;
        const name=this.monsters[this.index].name;
        this.note.textContent=`${name} · 动作循环预览 · 战斗已暂停`+(this.action.value==='die'?'（死亡动作不含战斗淡出）':'');
    }
    private setZoom(value:number){this.fit=false;this.zoom=Math.max(.25,Math.min(8,value));this.lastLayout='';}
    private layout(){
        const rect=document.getElementById('GameCanvas')!.getBoundingClientRect();
        const visibleHeight=this.game.canvas.getComponent(Canvas).cameraComponent.orthoHeight*2;
        const top=this.header.getBoundingClientRect().bottom+12,bottom=this.footer.getBoundingClientRect().top-12;
        const signature=[rect.width,rect.height,rect.left,rect.top,visibleHeight,top,bottom,this.index,this.facing,this.fit,this.zoom].join(':');
        if(this.lastLayout===signature)return;
        this.root.style.background=`linear-gradient(90deg,#182722 ${rect.left}px,transparent ${rect.left}px,transparent ${rect.right}px,#182722 ${rect.right}px)`;
        const monster=this.monsters[this.index],pixels=this.game.monsterPixels[monster.id];
        const bounds=pixels.previewBounds,density=this.game.actorDisplayScale(monster.id);
        const cssScale=rect.height/visibleHeight;
        const width=Math.max(40,rect.width-28)/cssScale,height=Math.max(40,bottom-top)/cssScale;
        if(this.fit)this.zoom=Math.min(4,width/((bounds[2]-bounds[0])*density),height/((bounds[3]-bounds[1])*density));
        // Share the live actor's orientation and approved density, including future rigs.
        this.game.face({kind:monster.id,facing:this.facing},{body:this.body,shadow:this.shadow});
        const sign=this.body.scale.x<0?-1:1;
        const scale=density*this.zoom;
        this.body.setScale(scale*sign,scale,1);
        const cx=(bounds[0]+bounds[2])/2*scale*sign,cy=(bounds[1]+bounds[3])/2*scale;
        const middle=Math.max(top,Math.min(bottom,(top+bottom)/2));
        this.actor.setPosition(-cx,(rect.top+rect.height/2-middle)/cssScale-cy);
        const shadowWidth=pixels.shadowWidth*scale;
        this.shadow.setPosition(pixels.shadowX*scale*sign,0);
        this.shadow.getComponent(UITransform).setContentSize(shadowWidth,Math.min(18*sceneEffectDensity(density)*this.zoom,shadowWidth*.14));
        this.zoomLabel.textContent=Math.round(this.zoom*100)+'%';
        this.lastLayout=[rect.width,rect.height,rect.left,rect.top,visibleHeight,top,bottom,this.index,this.facing,this.fit,this.zoom].join(':');
    }
    private row(parent:HTMLElement){const row=document.createElement('div');row.className='monster-row';parent.append(row);return row;}
    private button(parent:HTMLElement,label:string,action:()=>void){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;parent.append(b);return b;}
    destroy(){this.close();this.disposed=true;this.chooseRequest++;this.pending?.release();this.pending=null;director.off(Director.EVENT_BEFORE_DRAW,this.draw);document.removeEventListener('keydown',this.escape,true);this.stage.destroy();this.root.remove();}
}
