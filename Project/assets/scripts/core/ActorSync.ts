/** The server checks AOI and permissions first. Only presentation uses this policy. */
export const NEAR_ACTOR_HOLD_MS = 400;
export type ActorPriority = 0 | 1 | 2 | 3;
export function actorPriority(distanceSq:number, nearbyCount:number, related=false, visible=true):ActorPriority {
    if (!visible) return 3;
    if (related) return 0;
    const radius = nearbyCount > 3 ? 4 : 6;
    return distanceSq <= radius * radius ? 1 : 2;
}

export function isTurn(ux:number,uy:number,dx:number,dy:number) {
    const d2=dx*dx+dy*dy;
    return d2>=.0009 && ux*dx+uy*dy < .82*Math.sqrt(d2);
}

export function actorInputPeriod(priority:ActorPriority,turn:boolean) {
    if (priority < 2 && turn) return .025;
    return priority===0 ? .05 : priority===1 ? .09 : .15;
}

// Leave the AOI margin on its normal batched path, even when a fight is in progress.
export function actorBatchPeriod(count:number,load:number) {
    return (count>=36 ? 220 : count>=16 ? 150 : 100) + Math.min(2,load)*80;
}

export function newerMovement(seq:number,last:number) {
    if (!seq || !last) return true;
    if (seq>65535 || last>65535) return seq>last;
    // 0 is a legacy unsequenced packet. Wire sequences wrap from 65535 to 1.
    const distance = (seq-last+65535)%65535;
    return distance>0 && distance<=32767;
}
