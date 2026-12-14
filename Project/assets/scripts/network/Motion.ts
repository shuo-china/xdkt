import { isTurn } from '../core/ActorSync';
export const trajectory={samples:0,peakError:0,peakCorrection:0,peakAfterStop:0,accelerations:0,jumps:0,corrections:0,reversals:0,stale:0};
export function newerAction(seq:number,last?:number){
    if(!last)return true;
    const distance=(seq-last)&65535;
    return distance!==0&&distance<32768;
}
export function moveDistance(distance:number,speed:number,dt:number,stopped=false){
    if(dt<=0||distance<=.001)return 0;
    if(stopped&&distance<.002)return distance;
    return Math.min(distance,dt*(speed+Math.min(speed*.4,distance*2)));
}
interface Point{x:number;y:number}
interface Sample extends Point{time:number;running:boolean}
interface Rendered {renderX:number;renderY:number;targetX:number;targetY:number}
export class MotionTrack {
    constructor(private readonly player=false) {}
    private samples:Sample[]=[];
    private arrival=0;
    private jitter=0;
    private spacing=100;
    stopped=false;
    private renderedAt=0;
    private edgeAt=0;
    private lastLive?:Sample;
    private measuredX=NaN;
    private measuredY=0;
    private slide=0;
    // Compare consecutive displayed samples, including changes applied outside the interpolator.
    // A teleport, death or scene transition starts a fresh track.
    measure(x:number,y:number,dt:number,speed:number){
        if(dt>0&&Number.isFinite(this.measuredX)){
            const step=Math.hypot(x-this.measuredX,y-this.measuredY);
            const expected=dt*speed;
            trajectory.samples++;
            trajectory.peakError=Math.max(trajectory.peakError,Math.hypot(this.x-x,this.y-y));
            if(step>1.45*expected+.01)trajectory.accelerations++;
            if(step>Math.max(1,expected*2))trajectory.jumps++;
            if(this.stopped){
                this.slide+=step;
                trajectory.peakAfterStop=Math.max(trajectory.peakAfterStop,this.slide);
            }else this.slide=0;
        }
        this.measuredX=x;this.measuredY=y;
    }
    x=0;y=0;
    get delay(){return Math.min(180,Math.max(80,65+.35*this.spacing+this.jitter*1.8));}
    record(x:number,y:number,running:boolean,time:number,arrival=Date.now()){
        const last=this.samples[this.samples.length-1];
        if(last && time<last.time){trajectory.stale++;return;}
        // A spectator must not replay an earlier straight segment after a turn.
        if(this.player){
            if(!running || !last?.running || time-last.time>300)this.edgeAt=time;
            else {
                const prev=this.samples[this.samples.length-2];
                if(prev?.running){
                    const dx=last.x-prev.x,dy=last.y-prev.y,len=Math.hypot(dx,dy);
                    if(len>=.01&&isTurn(dx/len,dy/len,x-last.x,y-last.y))this.edgeAt=time;
                }
            }
        }
        if(last&&last.running&&time>last.time)this.spacing=.75*this.spacing+.25*Math.min(450,time-last.time);
        if(last&&time===last.time){last.x=x;last.y=y;last.running=running;this.arrival=arrival;return;}
        if(last)this.jitter=.85*this.jitter+.15*Math.min(300,Math.abs((arrival-this.arrival)-(time-last.time)));
        this.arrival=arrival;
        if(this.samples.length===8)this.samples.shift();
        this.samples.push({x,y,time,running});
    }
    // For nearby actors the latest server pose is the playback cursor. Only continue a
    // measured run for a fraction of a step, never across a stop or a long gap.
    private liveSample(clock:number,speed:number){
        const s=this.samples;
        const b=s[s.length-1], a=s[s.length-2];
        this.lastLive=b;
        this.renderedAt=Math.max(this.renderedAt,b.time);
        this.stopped=!b.running;
        this.x=b.x;this.y=b.y;
        if(!a || !b.running || !a.running || speed<=0)return true;
        const delta=b.time-a.time;
        if(delta<=0 || delta>240)return true;
        const dx=b.x-a.x,dy=b.y-a.y;
        const length=Math.hypot(dx,dy);
        if(length<.005 || length>speed*delta*.001+.18)return true;
        // Transit time may exceed the prediction horizon. Use receipt time too,
        // so a late packet does not spend its whole lead in the first frame.
        const sinceReceipt = Math.max(0, Date.now()-this.arrival);
        // Bridge a single late sample only after two consecutive segments
        // agree in direction and speed. A fresh turn immediately loses the extension.
        const prev=s[s.length-3];
        let steady=false;
        if(this.jitter>=18 && prev?.running && a.time>prev.time && a.time-prev.time<=240){
            const px=a.x-prev.x,py=a.y-prev.y;
            const priorLength=Math.hypot(px,py);
            const expected=priorLength*delta/(a.time-prev.time);
            steady=px*dx+py*dy>priorLength*length*.94 && length>=expected*.8 && length<=expected*1.2;
        }
        const lead=Math.min(steady?120:90,delta*1.8,Math.max(0,clock-b.time),sinceReceipt+23);
        const f=Math.min(lead/delta,speed*lead*.001/length,(steady ? .52 : .4)/length);
        this.x+=f*dx;
        this.y+=f*dy;
        return true;
    }
    sample(clock:number,speed:number,live=false){
        const s=this.samples;
        if(!s.length)return false;
        // Switching presentation tiers cannot restart an old, exhausted run.
        if(live || this.lastLive===s[s.length-1])return this.liveSample(clock,speed);
        const observer=this.player;
        const hold=observer ? Math.min(this.delay,25+.12*this.spacing+2*this.jitter) : this.delay;
        const time=this.renderedAt=Math.max(this.renderedAt,clock-hold,observer?this.edgeAt:0);
        while(s.length>2 && s[1].time<=time)s.shift();
        const a=s[0],b=s[1];
        this.stopped=!!b&&!b.running&&time>=b.time;
        this.x=a.x;this.y=a.y;
        if(!b||time<=a.time)return true;
        const dt=Math.max(1,b.time-a.time);
        const t=Math.min(1,(time-a.time)/dt);
        const dx=b.x-a.x,dy=b.y-a.y;
        this.x+=t*dx;this.y+=t*dy;
        if(time>b.time && b.running && dt<(observer ? 300 : 600) && (!observer||a.running)){
            const factor=Math.min(150,time-b.time,700/Math.max(1,speed))*Math.min(1/dt,speed*.001/Math.max(.001,Math.hypot(dx,dy)));
            this.x+=dx*factor;this.y+=dy*factor;
        }
        return true;
    }
    advance(v:Rendered,now:number,dt:number,speed:number,live:boolean) {
        if(!this.sample(now,speed,live))return;

        const x=this.x,y=this.y;
        const dx=x-v.renderX,dy=y-v.renderY,d=Math.hypot(dx,dy);
        if(d>=.001){
            // Follow accepted turns on the next frame. Limit normal catch-up to
            // 1.4x jog speed, with a bounded recovery for multi-second stalls.
            let step:number;
            if (live) {
                const pace = this.stopped ? speed*1.4 :
                    speed*.94 + Math.min(speed*.46, Math.max(0,d-.11)*5);
                const recovery = Math.max(0,d-1.6)*4;
                step = Math.min(d, Math.min(.05,Math.max(0,dt))*Math.min(16,pace+recovery));
            } else step = moveDistance(d,speed,dt,this.stopped);
            const f=step/d;
            v.renderX+=dx*f;v.renderY+=dy*f;
        }
        this.measure(v.renderX,v.renderY,dt,speed);
    }
}
export class RemoteMotion {
    private tracks=new WeakMap<Rendered,MotionTrack>();
    record(v:Rendered,x:number,y:number,running:boolean,time:number,snap=false) {
        if(snap){this.tracks.delete(v);v.renderX=x;v.renderY=y;return;}
        let track=this.tracks.get(v);
        if(!track){
            this.tracks.set(v,track=new MotionTrack(true));
            track.record(v.renderX,v.renderY,false,time-120,Date.now()-120);
        }
        track.record(x,y,running,time);
    }
    reset(v:Rendered){this.tracks.delete(v);}
    render(v:Rendered,now:number,dt:number,speed:number,live=false) {
        const t=this.tracks.get(v);
        if (t) {
            t.advance(v,now,dt,speed,live);
        } else {
            const dx=v.targetX-v.renderX,dy=v.targetY-v.renderY;
            const d=Math.hypot(dx,dy);
            if (d>.001) {
                const f=moveDistance(d,speed,dt)/d;
                v.renderX+=f*dx;v.renderY+=f*dy;
            }
        }
    }
}
// Replay the unacknowledged displacement segments after an authoritative correction.
export class InputHistory {
    private pending:Array<Point&{seq:number}>=[];
    private ack=0;
    private lastX=0;
    private lastY=0;
    remember(seq:number,x:number,y:number){
        if(this.pending.length===32)this.pending.shift();
        this.pending.push({seq,x,y});
    }
    clear(through=0){this.pending.length=0;this.ack=through;this.lastX=this.lastY=0;}
    // Shift the input baseline with the local correction. Only player movement
    // belongs in the segment between the last sent point and the next input.
    rebase(dx:number,dy:number){
        for(const point of this.pending){point.x+=dx;point.y+=dy;}
    }
    reconcile(seq:number|undefined,position:Point,current:Point,resolve:(desired:Point,from:Point)=>Point) {
        if(!seq)return position;
        if(seq<=this.ack)return null;
        this.ack=seq;
        const i=this.pending.findIndex(p=>p.seq===seq);
        if(i<0)return this.pending.length&&seq<this.pending[0].seq?null:position;
        let p=position,prev=this.pending[i];
        for(let j=i+1;j<=this.pending.length;j++){
            const next=this.pending[j]??current;
            if(next.x!==prev.x||next.y!==prev.y)p=resolve({x:p.x+next.x-prev.x,y:p.y+next.y-prev.y},p);
            if(j<this.pending.length)prev=this.pending[j];
        }
        const dx=p.x-current.x,dy=p.y-current.y;
        if(dx*this.lastX+dy*this.lastY<-.04)trajectory.reversals++;
        trajectory.corrections++;
        trajectory.peakCorrection=Math.max(trajectory.peakCorrection,Math.hypot(dx,dy));
        this.lastX=dx;this.lastY=dy;
        this.pending.splice(0,i+1);
        return p;
    }
}
