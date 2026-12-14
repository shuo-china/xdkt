import type { DemoGame } from '../DemoGame';
import { projectStorage } from '../core/ProjectUIState';
import { AudioSource } from 'cc';
import { REMOTE_SOUND_FULL_DISTANCE, REMOTE_SOUND_MAX_DISTANCE, REMOTE_SOUND_VIEWPORT_MARGIN, REMOTE_SOUND_MIN_GAIN, SOUND_MIN_INTERVAL_MS } from './GameTypes';

export function removeAudioGestureListeners(this: DemoGame){
    for(const name of this.audioGestures)document.removeEventListener(name,this.unlockAudio,true);
}

export function toggleMuted(this: DemoGame){
    this.muted=!this.muted;
    if(this.muted){
        for(const voice of this.busyVoices){voice.volume=0;voice.stop();}
        this.busyVoices.clear();
    }
    try{projectStorage().setItem('project.sound.muted',JSON.stringify(this.muted));}
    catch{this.messages.show(this,'声音设置仅在本次游戏生效',{icon:'warning'});}
}

export function spatialSoundGain(this: DemoGame, worldX:number,worldY:number){
    const hero=this.battle?.hero;
    if(!hero||!this.isWorldPointInView(worldX,worldY,REMOTE_SOUND_VIEWPORT_MARGIN))return 0;
    const dist=Math.hypot(worldX-hero.x,worldY-hero.y);
    if(dist>=REMOTE_SOUND_MAX_DISTANCE)return 0;
    if(dist<=REMOTE_SOUND_FULL_DISTANCE)return 1;
    const t=1-(dist-REMOTE_SOUND_FULL_DISTANCE)/(REMOTE_SOUND_MAX_DISTANCE-REMOTE_SOUND_FULL_DISTANCE);
    const gain=t*t;
    return gain>=REMOTE_SOUND_MIN_GAIN?gain:0;
}

export function playSpatialSound(this: DemoGame, name:string,worldX:number,worldY:number){
    const gain=this.spatialSoundGain(worldX,worldY);
    if(gain<=0)return;
    const baseVolume=.32*(name==='hit'?.22:.35);
    this.sound(name,baseVolume*gain);
}

export function stopAllSounds(this: DemoGame){
    for(const voice of this.busyVoices){voice.volume=0;voice.stop();}
    this.busyVoices.clear();
}

export function sound(this: DemoGame, name:string,volume=.32*(name==='hit'?.22:.35)){
    const clip=this.clips[name];
    if(!this.audioReady||this.muted||!clip||(typeof document!=='undefined'&&document.hidden))return;
    const minGap=SOUND_MIN_INTERVAL_MS[name]??0;
    if(minGap>0){
        const now=Date.now(),prev=this.lastSoundAt.get(name);
        if(prev&&now-prev.at<minGap&&volume<=prev.volume*1.15)return;
        this.lastSoundAt.set(name,{at:now,volume});
    }
    // One-shots cannot be silenced after launch. Keep each overlapping voice stoppable.
    let voice=this.soundVoices.find(source=>!this.busyVoices.has(source));
    if(!voice){
        if(this.soundVoices.length>=AudioSource.maxAudioChannel){
            voice=this.busyVoices.values().next().value;if(!voice)return;
            voice.stop();this.busyVoices.delete(voice);
        }else{
            voice=this.node.addComponent(AudioSource);voice.playOnAwake=false;voice.loop=false;this.soundVoices.push(voice);
        }
    }
    this.busyVoices.add(voice);voice.clip=clip;voice.volume=volume;voice.play();
}
