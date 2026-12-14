import { hitTuple, involves } from './CombatResults';
import {RoomStream,encodeTownMovesBinary,encodeFieldTickBinary,BinaryFieldTickData as Tick,BinaryMoveTuple} from '../../../Project/assets/scripts/core/PresenceBinaryCodec';
import type {FieldCombatHitRecord} from '../../../Project/assets/scripts/core/FieldPresenceTypes';
import {packServerFrames} from '../../../Project/assets/scripts/core/ProtocolV2';

export type { ActorPriority as Priority } from '../../../Project/assets/scripts/core/ActorSync';
import type { ActorPriority as Priority } from '../../../Project/assets/scripts/core/ActorSync';
type ObjectFrame=Record<string,unknown>;
interface Sample {userId:number;hp:number;maxHp:number}
interface Fragment {time:number; tick:Tick}
const barrier=/\.(?:snapshot|summary|ready|pong|reconcile|join|leave|in|death|revive|appearance|spawn|profile|outfit|teleport)$/;
const critical=/\.(?:position|reconcile|death|revive|teleport|reward)$/;
const maxFrames=64;
export class OutboundQueue {
    private readonly stream=new RoomStream();
    private readonly frames:Uint8Array[]=[];
    private readonly rawTimes:(number|undefined)[]=[];
    private readonly positions=new Map<number,BinaryMoveTuple>();
    private town?:ReadonlyMap<number,{slot?:number}>;
    private readonly health=new Map<number,[number,number,number]>();
    private stamp=0;
    private size=0;
    private due=0;
    private timer?:ReturnType<typeof setTimeout>;
    private lastDelay=0;
    private load=0;
    private stableUntil=0;
    private since=0;
    private lastWrite=-Infinity;

    constructor(private readonly write:(data:Uint8Array)=>void,
        private readonly account:(tag:string,bytes:number)=>void,
        private readonly pressure:()=>number,private readonly measure:(delay:number)=>void=()=>{},
        private readonly spectatorWait:(now:number)=>number=()=>0){}

    private append(bytes:Uint8Array,tag:string,rawTime?:number){
        this.frames.push(bytes);
        this.rawTimes.push(rawTime);
        this.account(tag,bytes.length);
        this.size+=bytes.length;
        if(this.frames.length>=maxFrames||this.size>=8192)this.drain();
    }
    private drain(){
        if(!this.frames.length)return;
        this.lastWrite=Date.now();
        this.write(packServerFrames(this.frames,this.rawTimes));
        this.frames.length=this.rawTimes.length=0;
        this.size=0;
    }
    private pack({time,tick}:Fragment){
        const bytes=encodeFieldTickBinary(tick,this.stream.players,this.stream.history);
        this.append(bytes,'field.tick.bin',time);
    }
    // Coalescing is restricted to samples between two ordered actions.
    private commitSamples(){
        if(!this.positions.size&&!this.health.size)return;
        const tick:Tick={};
        if(this.positions.size)tick.mv=Array.from(this.positions.values());
        if(this.health.size)tick.hp=Array.from(this.health.values());
        this.positions.clear();this.health.clear();
        if(this.town && tick.mv){
            const bytes=encodeTownMovesBinary(tick.mv,this.town,this.stream.history);
            this.town=undefined;
            this.append(bytes,'town.moves.bin',this.stamp);
        }else this.pack({time:this.stamp,tick});
    }
    private actorWait(priority:Priority,gap:number) {
        // Pace sustained traffic from the previous write. An idle observer
        // needs just a short merge window. These are intervals, not extra sleeps.
        const dense=this.stream.players.size>=12;
        const floor=priority===1 ? 12 : 30;
        if(this.load<2 && !dense)return floor;
        const period=this.town ? 118 : dense ? 76 : 58;
        return Math.max(floor,period-gap);
    }
    private schedule(priority:Priority,now:number,actor=false){
        if(priority===0){this.flush();return;}
        if(now>=this.stableUntil){
            const target=Math.min(2,Math.max(this.pressure(),this.stream.players.size>=30?1:0,this.lastDelay>24?1:0));
            this.load=target<this.load?this.load-1:target;
            this.stableUntil=now+750;
        }
        const gap=Math.max(0,now-this.lastWrite);
        let wait:number;
        if(actor){
            wait=this.actorWait(priority,gap);
        }else{
            const near = this.load<2 ? 14 : Math.max(18,72-gap);
            wait=priority===1?near:priority===2?46+this.load*28+(this.load===2?27:0):112+this.load*32;
        }
        if(this.timer&&this.due<=now+wait)return;
        if(this.timer)clearTimeout(this.timer);
        else this.since=now;
        this.due=now+wait;
        this.timer=setTimeout(()=>this.onDeadline(actor),wait);
    }
    private onDeadline(actor:boolean){
        // Offer a single short merge opportunity if a simultaneous burst
        // would put spectator traffic ahead of the next direct hit on the wire.
        const now=Date.now();
        const wait=actor ? Math.min(this.since+90-now,this.spectatorWait(now)) : 0;
        if(wait>0){
            this.due=now+wait;
            this.timer=setTimeout(()=>this.flush(),wait);
        }else this.flush();
    }
    flush(){
        if(this.timer){
            this.lastDelay=Math.max(0,Date.now()-this.due);
            this.measure(Date.now()-this.since);
            clearTimeout(this.timer);this.timer=undefined;
        }
        this.commitSamples();
        this.drain();
    }
    dispose(){
        if(this.timer)clearTimeout(this.timer);
        this.timer=undefined;this.frames.length=this.rawTimes.length=0;this.size=0;
        this.town=undefined;this.stream.clear();this.health.clear();this.positions.clear();
    }
    // Refresh only a straight sample still in this ordered segment. A swing,
    // change of scene or explicit turn commits that segment before replacement.
    replaceRun(move:BinaryMoveTuple,town:boolean,now:number){
        if(!!this.town!==town || !move[4])return false;
        const prev=this.positions.get(move[0]);
        if(!prev || !prev[4] || prev[3]!==move[3])return false;
        this.positions.set(move[0],move);
        this.stamp=now;
        return true;
    }
    tick(tick:Tick,priority:Priority,now=Date.now(),turn=false){
        if(this.town)this.commitSamples();
        if(tick.ht?.length||tick.as?.length||tick.at?.length||tick.ma?.length||tick.ms?.length){
            for(const hit of tick.ht??[])if(hit[2])this.health.delete(hit[3]);
            this.commitSamples();
            this.pack({tick,time:now});
        }else{
            for(const t of tick.mv??[]){
                const prev=this.positions.get(t[0]);
                if(prev&&(turn||prev[4]!==t[4]||prev[3]!==t[3]))this.commitSamples();
                this.positions.set(t[0],t);
            }
            for(const t of tick.hp??[])this.health.set(t[0],t);
            this.stamp=now;
        }
        if(turn)this.commitSamples();
        this.schedule(priority,now,!!(tick.mv?.length||tick.as?.length||tick.at?.length));
    }
    townMoves(moves:BinaryMoveTuple[],peers:ReadonlyMap<number,{slot?:number}>,priority:Priority,now=Date.now(),turn=false){
        if(this.town!==peers)this.commitSamples();
        for(const t of moves){
            const prev=this.positions.get(t[0]);
            if(prev&&(turn||prev[4]!==t[4]||prev[3]!==t[3]))this.commitSamples();
            this.town=peers;
            this.positions.set(t[0],t);
        }
        this.stamp=now;
        if(turn)this.commitSamples();
        this.schedule(priority,now,true);
    }
    send(bytes:Uint8Array,tag:string,payload?:ObjectFrame,uid?:number){
        const now=Date.now();
        if(payload&&tag==='field.combat.hit'){
            const records=payload.hits as FieldCombatHitRecord[];
            this.tick({ht:records.map(hitTuple)},records.some(h=>involves(h,uid))?0:1,now);
            return;
        }
        if(payload&&(tag==='field.monster.attack'||tag==='field.monsters.attack')){
            const actions=(payload.attacks??[payload]) as {monsterId:number;targetUserId:number;x:number;y:number;facing:1|-1}[];
            this.tick({ma:actions.map(a=>[a.monsterId,a.targetUserId,a.x,a.y,a.facing])},1,now);
            return;
        }
        if(payload&&tag==='field.player.move'&&payload.snap){
            // A teleport must retain its explicit snap flag. The coalesced tuple has no such bit.
            this.commitSamples();
            this.append(bytes,tag);
            this.flush();
            return;
        }
        if(payload&&tag==='field.player.move'){
            this.tick({mv:[[Number(payload.userId),Number(payload.x),Number(payload.y),payload.facing===1?1:-1,
                payload.moving?1:0,Number(payload.seq)]]},payload.moving?2:1,now);
            return;
        }
        if(payload&&(tag==='field.player.attack'||tag==='field.player.attack_start')){
            const a=payload as {userId:number;targetKind:string;targetId:number;facing:1|-1;castSpeedBps:number;swingId:number;
                origin:{x:number;y:number};direction:{x:number;y:number};ability:string;gongshaEnabled:boolean;cishaEnabled:boolean;swingAgeMs:number};
            const kind=a.targetKind==='player'?1:0;
            const p=a.origin,d=a.direction;
            this.tick(tag==='field.player.attack_start'?
                {as:[[a.userId,kind,a.targetId,a.facing,a.castSpeedBps,p.x,p.y,d.x,d.y,a.swingId]]}:
                {at:[[a.userId,kind,a.targetId,a.facing,a.ability,a.gongshaEnabled?1:0,a.cishaEnabled?1:0,a.castSpeedBps,p.x,p.y,d.x,d.y,a.swingId,a.swingAgeMs]]},kind&&a.targetId===uid&&tag==='field.player.attack_start'?0:1,now);
            return;
        }
        if(payload&&(tag==='field.players.hp'||tag==='field.player.hp')){
            const rows=(payload.players??[payload]) as Sample[];
            this.tick({hp:rows.map(v=>[v.userId,v.hp,v.maxHp])},rows.some(v=>v.userId===uid)?1:3,now);
            return;
        }
        if(!/^(field|town|mini)\./.test(tag)){
            // A control reply is still immediate. Piggyback the pending room
            // frames ahead of it instead of writing two consecutive WS packets.
            this.commitSamples();
            this.append(bytes,tag);
            this.flush();
            return;
        }
        if(barrier.test(tag)||payload?.player||tag==='field.tick.bin'){
            this.commitSamples();
            if(payload)this.stream.observe(payload);
        }
        this.append(bytes,tag);
        this.schedule(critical.test(tag)||tag==='field.paralysis'||bytes.length>=8192?0:
            tag==='mini.update'?3:tag.endsWith('.bin')?2:1,now);
    }
}
