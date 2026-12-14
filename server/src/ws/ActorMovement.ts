import { actorBatchPeriod, actorPriority, isTurn, NEAR_ACTOR_HOLD_MS } from '../../../Project/assets/scripts/core/ActorSync';
import { wrapSeq16, type BinaryMoveTuple } from '../../../Project/assets/scripts/core/PresenceBinaryCodec';
import { wsHub } from './wsHub';
import { isOpponent } from './PkSync';

interface Peer {
    userId:number; slot?:number; x:number; y:number; facing:1|-1; moving:boolean;
    visiblePeers:Set<number>; seq:number; pendingMoveBroadcast:boolean; lastMoveBroadcastAt:number;
}
interface Pace {
    sent:Set<number>; nearUntil:Map<number,number>; nextDirect:number; nextObserver:number; nextFar:number;
    ux:number; uy:number; running:boolean; urgent:boolean;
}
const pacing = new WeakMap<Peer,Pace>();
export function resetMoveRecipients(p:Peer) { pacing.delete(p); }
export function forgetMovement(p:Peer|undefined,id:number) {
    const i=p && pacing.get(p);
    i?.sent.delete(id);
    i?.nearUntil.delete(id);
}

export function sendTownBatch(peers:ReadonlyMap<number,Peer>,id:number,mv:BinaryMoveTuple[],priority:0|1|2,turn=false) {
    if (wsHub.supportsBinary(id)) {
        wsHub.sendTownMoves(id,mv,peers,priority,turn);
    } else {
        wsHub.sendToUser(id,{type:'town.players.move',mapId:'mengzhong',mv},{droppable:priority===2});
    }
}

function position(p:Peer):BinaryMoveTuple {
    return [p.userId,Math.round(p.x*100)/100,Math.round(p.y*100)/100,p.facing,p.moving?1:0,wrapSeq16(p.seq)];
}

// Called only after the authoritative movement and collision checks have accepted a change.
export function publishMovement(peers:ReadonlyMap<number,Peer>,p:Peer,now:number,
    edge:boolean,dx:number,dy:number,town:boolean) {
    if (!p.visiblePeers.size) {
        resetMoveRecipients(p);
        p.pendingMoveBroadcast=false;
        return;
    }
    let i=pacing.get(p);
    if (!i) {
        i={sent:new Set(),nearUntil:new Map(),nextDirect:0,nextObserver:0,nextFar:0,ux:0,uy:0,running:false,urgent:false};
        pacing.set(p,i);
    }
    i.sent.clear();
    const turn = i.running && p.moving && isTurn(i.ux,i.uy,dx,dy);
    const length=Math.hypot(dx,dy);
    if(length>=.01){i.ux=dx/length;i.uy=dy/length;}
    i.running=p.moving && (i.running||length>=.01);
    const change = edge || turn;
    // Start, stop and heading edges go straight into each visible connection's
    // ordered queue. Only redundant straight-line samples wait for a room tick.
    i.urgent ||= change;
    p.pendingMoveBroadcast=true;
    let observed=false,direct=false,far=false;
    const crowded=peers.size>=16 && wsHub.getBandwidthLoadLevel()>0;
    const mv=[position(p)];
    for(const id of p.visiblePeers){
        const v=peers.get(id);
        if(!v || !v.visiblePeers.has(p.userId) || id===p.userId)continue;
        const dx=p.x-v.x,dy=p.y-v.y;
        let level=actorPriority(dx*dx+dy*dy,v.visiblePeers.size,!town&&isOpponent(p,v,now));
        // Mirror the client's hold across a short excursion at the boundary.
        if(level===1)i.nearUntil.set(id,now+NEAR_ACTOR_HOLD_MS);
        else if(level===2 && (i.nearUntil.get(id)??0)>now)level=1;
        const deadline=level===0?i.nextDirect:level===1?i.nextObserver:i.nextFar;
        if(!change && now<deadline){
            if(wsHub.replaceRun(id,mv[0],town,now))i.sent.add(id);
            continue;
        }
        if(!wsHub.supportsBinary(id))continue;
        const priority = level===0 ? 0 : (change || level===1) ? 1 : 2;
        if(town)sendTownBatch(peers,id,mv,priority,turn);
        else wsHub.sendTick(id,{mv},priority,turn);
        i.sent.add(id);
        if(level===0)direct=true;
        else if(level===1)observed=true;
        else far=true;
    }
    if(direct)i.nextDirect=now+22;
    // Pace straight-line updates only. A queued run can still take a newer
    // sample; a start, turn or stop bypasses these deadlines.
    if(observed)i.nextObserver=now+80;
    if(far)i.nextFar=now+(crowded?118:80);
    if(i.sent.size===p.visiblePeers.size){
        p.pendingMoveBroadcast=false;
        p.lastMoveBroadcastAt=now;
        i.urgent=false;
    }
}

export function movementDue(p:Peer,now:number) {
    if(!p.pendingMoveBroadcast)return false;
    const i=pacing.get(p);
    return !p.moving || !!i && (i.urgent || now>=Math.max(i.nextObserver,i.nextFar));
}

export function collectMovement(peers:ReadonlyMap<number,Peer>,now:number,regular:boolean) {
    const moves=new Map<number,BinaryMoveTuple>();
    for(const p of peers.values()){
        if(!p.pendingMoveBroadcast || (!regular && !movementDue(p,now)))continue;
        p.pendingMoveBroadcast=false;
        p.lastMoveBroadcastAt=now;
        const i=pacing.get(p);
        if(i)i.urgent=false;
        p.seq++;
        moves.set(p.userId,position(p));
    }
    return moves;
}

export function visibleMoves(peers:ReadonlyMap<number,Peer>,v:Peer,moves:ReadonlyMap<number,BinaryMoveTuple>) {
    const result:BinaryMoveTuple[]=[];
    const small=moves.size<=v.visiblePeers.size;
    for (const id of small?moves.keys():v.visiblePeers){
        if (id===v.userId || (small && !v.visiblePeers.has(id))) continue;
        const tuple=moves.get(id),p=peers.get(id);
        if(tuple && p?.visiblePeers.has(v.userId) && !pacing.get(p)?.sent.has(v.userId))result.push(tuple);
    }
    return result;
}

export {actorBatchPeriod};
